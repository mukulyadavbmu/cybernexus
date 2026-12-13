import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ConceptRow, DomainRow, ResourceRow } from "@/lib/supabase";
import { knowledgeService } from "@/modules/knowledge/services/knowledgeService";
import type { ConceptDetailData } from "@/modules/knowledge/types/knowledge.types";
import {
  OFFLINE_DB_NAME,
  OFFLINE_DB_VERSION,
  OFFLINE_STORES,
  type OfflineStorageError,
  getOfflineContentByKey,
  putOfflineContentAndMetadata,
  upgradeOfflineDatabaseSchema,
} from "@/modules/offline/db/offlineDb";
import { parseValidatedOfflineContentRecord } from "@/modules/offline/schemas/offline.schemas";
import {
  checkAndSyncSavedItem,
  clearAllOfflineData,
  formatByteSize,
  getOfflineStorageSummary,
  getSavedConceptOffline,
  getSavedDomainOffline,
  getSavedResourceOffline,
  isCachedSnapshotOlderThanDays,
  listSavedOfflineMetadata,
  loadOfflinePreferences,
  removeSavedOfflineItem,
  saveConceptForOffline,
  saveDomainForOffline,
  saveResourceForOffline,
  updateOfflinePreferences,
} from "@/modules/offline/services/offlineContentService";
import { resourceService } from "@/modules/resources/services/resourceService";
import type {
  ConceptAttachedResource,
  ResourceDetailData,
} from "@/modules/resources/types/resource.types";

interface MockStoreSchema {
  keyPath: string;
  indexes: { name: string; keyPath: string; unique: boolean }[];
  records: Map<string, unknown>;
}

interface MockFactoryOptions {
  failOnPut?: Error;
}

function createMockIdbFactory(options: MockFactoryOptions = {}): {
  factory: IDBFactory;
  stores: Map<string, MockStoreSchema>;
} {
  const stores = new Map<string, MockStoreSchema>();
  let dbVersion = 0;

  function makeDb(): IDBDatabase {
    const objectStoreNames = {
      get length() {
        return stores.size;
      },
      contains(name: string) {
        return stores.has(name);
      },
      item(index: number) {
        return Array.from(stores.keys())[index] ?? null;
      },
      [Symbol.iterator]() {
        return stores.keys();
      },
    } as unknown as DOMStringList;

    const db = {
      name: OFFLINE_DB_NAME,
      get version() {
        return dbVersion;
      },
      objectStoreNames,
      createObjectStore(name: string, opts?: IDBObjectStoreParameters) {
        const keyPath = typeof opts?.keyPath === "string" ? opts.keyPath : "key";
        const schema: MockStoreSchema = {
          keyPath,
          indexes: [],
          records: new Map<string, unknown>(),
        };
        stores.set(name, schema);
        return {
          name,
          keyPath,
          createIndex(indexName: string, indexKeyPath: string, indexOpts?: IDBIndexParameters) {
            schema.indexes.push({
              name: indexName,
              keyPath: indexKeyPath,
              unique: Boolean(indexOpts?.unique),
            });
            return {} as IDBIndex;
          },
        } as unknown as IDBObjectStore;
      },
      transaction() {
        const tx: {
          error: DOMException | null;
          oncomplete: ((ev: Event) => void) | null;
          onerror: ((ev: Event) => void) | null;
          onabort: ((ev: Event) => void) | null;
          objectStore: (storeName: string) => IDBObjectStore;
        } = {
          error: null,
          oncomplete: null,
          onerror: null,
          onabort: null,
          objectStore: (storeName: string) => {
            const schema = stores.get(storeName);
            if (!schema) {
              throw new Error(`Object store not found: ${storeName}`);
            }
            return {
              put(value: Record<string, unknown>) {
                return runRequest(() => {
                  if (options.failOnPut) {
                    throw options.failOnPut;
                  }
                  const key = String(value[schema.keyPath]);
                  schema.records.set(key, structuredClone(value));
                  return key;
                });
              },
              get(key: string) {
                return runRequest(() => {
                  const hit = schema.records.get(key);
                  return hit === undefined ? undefined : structuredClone(hit);
                });
              },
              getAll() {
                return runRequest(() =>
                  Array.from(schema.records.values()).map((v) => structuredClone(v))
                );
              },
              delete(key: string) {
                return runRequest(() => {
                  schema.records.delete(key);
                  return undefined;
                });
              },
              clear() {
                return runRequest(() => {
                  schema.records.clear();
                  return undefined;
                });
              },
            } as unknown as IDBObjectStore;
          },
        };
        let pendingOps = 0;
        let scheduled = false;
        let failed = false;

        const scheduleComplete = () => {
          if (scheduled || failed) return;
          scheduled = true;
          queueMicrotask(() => {
            if (!failed && pendingOps === 0 && tx.oncomplete) {
              tx.oncomplete(new Event("complete"));
            }
          });
        };

        const runRequest = <T>(executor: () => T): IDBRequest<T> => {
          pendingOps += 1;
          const req: {
            result: T | undefined;
            error: DOMException | null;
            onsuccess: ((ev: Event) => void) | null;
            onerror: ((ev: Event) => void) | null;
          } = {
            result: undefined,
            error: null,
            onsuccess: null,
            onerror: null,
          };

          queueMicrotask(() => {
            try {
              req.result = executor();
              pendingOps -= 1;
              req.onsuccess?.(new Event("success"));
              if (pendingOps === 0 && !failed) {
                tx.oncomplete?.(new Event("complete"));
              }
            } catch (err) {
              failed = true;
              pendingOps -= 1;
              req.error = err as DOMException;
              tx.error = req.error;
              req.onerror?.(new Event("error"));
              tx.onerror?.(new Event("error"));
            }
          });

          return req as unknown as IDBRequest<T>;
        };

        scheduleComplete();
        return tx as unknown as IDBTransaction;
      },
      close() {
        // No-op in memory mock
      },
    };

    return db as unknown as IDBDatabase;
  }

  const factory = {
    open(_name: string, version?: number) {
      const targetVersion = version ?? 1;
      const req: {
        result: IDBDatabase | undefined;
        error: DOMException | null;
        onupgradeneeded: ((ev: IDBVersionChangeEvent) => void) | null;
        onsuccess: ((ev: Event) => void) | null;
        onerror: ((ev: Event) => void) | null;
        onblocked: ((ev: Event) => void) | null;
      } = {
        result: undefined,
        error: null,
        onupgradeneeded: null,
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };

      queueMicrotask(() => {
        const db = makeDb();
        req.result = db;
        const prevVersion = dbVersion;
        if (prevVersion < targetVersion) {
          dbVersion = targetVersion;
          req.onupgradeneeded?.({
            oldVersion: prevVersion,
            newVersion: targetVersion,
          } as IDBVersionChangeEvent);
        }
        req.onsuccess?.(new Event("success"));
      });

      return req as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;

  return { factory, stores };
}

function makeSampleDomain(status: DomainRow["status"] = "published"): DomainRow {
  return {
    id: "dom-appsec",
    slug: "application-security",
    name: "Application Security",
    description: "Secure software engineering and vulnerability classes.",
    status,
    display_order: 1,
    icon: null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-04T10:00:00Z",
    created_by: null,
    updated_by: null,
  };
}

function makeSampleConcept(status: ConceptRow["status"] = "published"): ConceptRow {
  return {
    id: "con-xss",
    canonical_id: "cn.appsec.xss",
    slug: "cross-site-scripting",
    name: "Cross-Site Scripting (XSS)",
    short_description: "Injection of untrusted script content into web document contexts.",
    status,
    difficulty: "intermediate",
    estimated_minutes: 25,
    primary_domain_id: "dom-appsec",
    parent_concept_id: null,
    published_revision_id: status === "published" ? "rev-xss-1" : null,
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-04T12:00:00Z",
    created_by: null,
    updated_by: null,
  };
}

function makeConceptDetail(
  conceptStatus: ConceptRow["status"] = "published",
  revNumber = 2,
  includePublishedRev = true
): ConceptDetailData {
  return {
    concept: makeSampleConcept(conceptStatus),
    publishedRevision: includePublishedRev
      ? {
          id: `rev-xss-${String(revNumber)}`,
          concept_id: "con-xss",
          revision_number: revNumber,
          title: "Cross-Site Scripting (XSS)",
          summary: "Contextual output encoding and CSP defenses.",
          body_markdown: "## Overview\nEncode output strictly by HTML/JS/attribute context.",
          learning_objectives: ["Identify stored, reflected, and DOM XSS"],
          sections: [],
          examples: [],
          difficulty: "intermediate",
          estimated_minutes: 25,
          change_summary: "Added CSP section",
          status: "published",
          author_id: "admin-1",
          reviewed_by: "admin-1",
          published_by: "admin-1",
          submitted_by: "admin-1",
          review_notes: "",
          submitted_at: "2026-12-04T11:00:00Z",
          reviewed_at: "2026-12-04T11:30:00Z",
          published_at: `2026-12-04T12:0${String(revNumber)}:00Z`,
          based_on_revision_id: null,
          created_at: "2026-12-04T11:00:00Z",
        }
      : null,
    ancestors: [
      {
        id: "con-xss",
        slug: "cross-site-scripting",
        name: "Cross-Site Scripting (XSS)",
        parent_concept_id: null,
        status: conceptStatus,
        depth: 0,
      },
    ],
    children: [],
    domains: [
      {
        domain: makeSampleDomain("published"),
        membershipType: "primary",
      },
    ],
    aliases: [
      {
        id: "al-1",
        concept_id: "con-xss",
        alias: "XSS",
        normalized_alias: "xss",
        alias_type: "abbreviation",
        created_by: null,
        created_at: "2026-12-01T00:00:00Z",
      },
    ],
    relationships: [],
  };
}

function makeSampleResource(
  status: ResourceRow["status"] = "verified",
  url = "https://owasp.org/www-community/attacks/xss/"
): ResourceRow {
  return {
    id: "res-owasp-xss",
    slug: "owasp-xss-guide",
    title: "OWASP Cross-Site Scripting Guide",
    url,
    canonical_url: url,
    description: "Comprehensive reference for XSS prevention rules.",
    resource_type_key: "documentation",
    access_type: "free",
    status,
    difficulty: "intermediate",
    language: "en",
    estimated_minutes: 30,
    author: "OWASP Foundation",
    publisher: "OWASP",
    publication_date: "2025-01-01",
    license: "CC BY-SA 4.0",
    normalized_doi: null,
    normalized_isbn: null,
    normalized_repo_key: null,
    source_updated_at: null,
    thumbnail_url: null,
    last_http_status: 200,
    last_verification_method: "manual_admin_review",
    last_verification_notes: "Verified against OWASP Cheat Sheet Series.",
    last_verified_at: status === "verified" ? "2026-12-04T09:00:00Z" : null,
    last_verified_by: status === "verified" ? "admin-1" : null,
    next_review_at: null,
    current_revision_id: null,
    type_metadata: {},
    created_by: "admin-1",
    updated_by: "admin-1",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-04T09:00:00Z",
  };
}

describe("Phase 11 Offline IndexedDB schema, storage, security, sync & PWA artifacts", () => {
  it("creates all 4 IndexedDB v1 stores and indexes during upgradeOfflineDatabaseSchema", async () => {
    const { factory, stores } = createMockIdbFactory();
    await loadOfflinePreferences(factory);

    expect(stores.has(OFFLINE_STORES.CONTENT)).toBe(true);
    expect(stores.has(OFFLINE_STORES.METADATA)).toBe(true);
    expect(stores.has(OFFLINE_STORES.PREFERENCES)).toBe(true);
    expect(stores.has(OFFLINE_STORES.SYNC)).toBe(true);

    const contentIndexes = stores.get(OFFLINE_STORES.CONTENT)?.indexes.map((i) => i.name) ?? [];
    expect(contentIndexes).toEqual(["by_entity_type", "by_slug", "by_cached_at"]);

    const syncIndexes = stores.get(OFFLINE_STORES.SYNC)?.indexes.map((i) => i.name) ?? [];
    expect(syncIndexes).toEqual(["by_entity_key", "by_sync_status"]);
    expect(typeof upgradeOfflineDatabaseSchema).toBe("function");
    expect(OFFLINE_DB_VERSION).toBe(1);
  });

  it("saves, reads, lists, estimates storage, removes, and clears Concept, Domain, and Resource snapshots", async () => {
    const { factory } = createMockIdbFactory();

    const attached: ConceptAttachedResource[] = [
      {
        association: {
          concept_id: "con-xss",
          resource_id: "res-owasp-xss",
          association_type: "primary",
          display_order: 1,
          relevance_description: "Core mitigation reference",
          created_by: "admin-1",
          created_at: "2026-12-04T00:00:00Z",
        },
        resource: makeSampleResource("verified"),
        categoryLabel: "Documentation",
      },
      {
        association: {
          concept_id: "con-xss",
          resource_id: "res-unverified",
          association_type: "supporting",
          display_order: 2,
          relevance_description: "Should be stripped",
          created_by: "admin-1",
          created_at: "2026-12-04T00:00:00Z",
        },
        resource: {
          ...makeSampleResource("pending_review", "https://example.org/draft"),
          id: "res-unverified",
        },
        categoryLabel: "Article",
      },
    ];

    const conceptMeta = await saveConceptForOffline(makeConceptDetail(), attached, factory);
    expect(conceptMeta.entityType).toBe("concept");
    expect(conceptMeta.versionLabel).toBe("Rev #2");

    const loadedConcept = await getSavedConceptOffline("cross-site-scripting", factory);
    expect(loadedConcept).not.toBeNull();
    expect(loadedConcept?.snapshot.detail.concept.slug).toBe("cross-site-scripting");
    expect(loadedConcept?.snapshot.attachedResources).toHaveLength(1);
    expect(loadedConcept?.snapshot.attachedResources[0]?.resource.status).toBe("verified");

    const domainMeta = await saveDomainForOffline(
      makeSampleDomain("published"),
      [],
      1,
      [makeSampleResource("verified")],
      factory
    );
    expect(domainMeta.entityType).toBe("domain");

    const loadedDomain = await getSavedDomainOffline("application-security", factory);
    expect(loadedDomain?.snapshot.domain.name).toBe("Application Security");

    const resourceDetail: ResourceDetailData = {
      resource: makeSampleResource("verified"),
      category: null,
      concepts: [],
    };
    const resourceMeta = await saveResourceForOffline(resourceDetail, factory);
    expect(resourceMeta.entityType).toBe("resource");

    const loadedResource = await getSavedResourceOffline("owasp-xss-guide", factory);
    expect(loadedResource?.snapshot.detail.resource.title).toBe("OWASP Cross-Site Scripting Guide");

    const listed = await listSavedOfflineMetadata(factory);
    expect(listed).toHaveLength(3);

    const summary = await getOfflineStorageSummary(factory);
    expect(summary.itemCount).toBe(3);
    expect(summary.estimatedCachedBytes).toBeGreaterThan(200);
    expect(formatByteSize(summary.estimatedCachedBytes)).toMatch(/B|KB|MB/);

    await removeSavedOfflineItem("domain", "application-security", factory);
    expect(await listSavedOfflineMetadata(factory)).toHaveLength(2);

    await clearAllOfflineData(factory);
    expect(await listSavedOfflineMetadata(factory)).toHaveLength(0);
  });

  it("enforces strict security boundaries against drafts, unverified resources, unsafe URLs, and corrupted records", async () => {
    const { factory, stores } = createMockIdbFactory();

    await expect(
      saveConceptForOffline(makeConceptDetail("draft", 1, true), [], factory)
    ).rejects.toThrow(/published concepts/i);

    await expect(
      saveConceptForOffline(makeConceptDetail("published", 1, false), [], factory)
    ).rejects.toThrow(/published revision/i);

    await expect(
      saveDomainForOffline(makeSampleDomain("draft"), [], 0, [], factory)
    ).rejects.toThrow(/published domains/i);

    await expect(
      saveResourceForOffline(
        { resource: makeSampleResource("pending_review"), category: null, concepts: [] },
        factory
      )
    ).rejects.toThrow(/verified resources/i);

    await expect(
      saveResourceForOffline(
        {
          resource: makeSampleResource("verified", "javascript:alert(1)"),
          category: null,
          concepts: [],
        },
        factory
      )
    ).rejects.toThrow(/safety/i);

    await loadOfflinePreferences(factory);
    stores.get(OFFLINE_STORES.CONTENT)?.records.set("concept:tampered", {
      key: "concept:tampered",
      schemaVersion: 1,
      entityType: "concept",
      entityId: "con-bad",
      slug: "tampered",
      title: "Tampered",
      route: "/concepts/tampered",
      versionLabel: "Rev #1",
      updatedAt: "2026-12-01T00:00:00Z",
      cachedAt: "2026-12-01T00:00:00Z",
      snapshot: {
        kind: "concept",
        detail: makeConceptDetail("draft", 1, true),
        attachedResources: [],
      },
    });
    expect(await getOfflineContentByKey("concept:tampered", factory)).toBeNull();
    expect(parseValidatedOfflineContentRecord({ invalid: true })).toBeNull();
  });

  it("classifies QuotaExceededError cleanly into OfflineStorageError", async () => {
    const quotaErr = new DOMException("Storage quota exceeded", "QuotaExceededError");
    const { factory } = createMockIdbFactory({ failOnPut: quotaErr });

    await expect(saveConceptForOffline(makeConceptDetail(), [], factory)).rejects.toMatchObject({
      name: "OfflineStorageError",
      code: "QUOTA_EXCEEDED",
    } satisfies Partial<OfflineStorageError>);

    await expect(
      putOfflineContentAndMetadata(
        parseValidatedOfflineContentRecord({}) as never,
        {} as never,
        {} as never,
        null
      )
    ).rejects.toThrow();
  });

  it("tracks preferences, freshness threshold age, and server sync status transitions", async () => {
    const { factory } = createMockIdbFactory();
    const initialPrefs = await loadOfflinePreferences(factory);
    expect(initialPrefs.freshnessWarningDays).toBe(7);

    const updatedPrefs = await updateOfflinePreferences(14, true, factory);
    expect(updatedPrefs.freshnessWarningDays).toBe(14);
    expect(
      isCachedSnapshotOlderThanDays("2026-11-01T00:00:00Z", 7, Date.parse("2026-12-05T00:00:00Z"))
    ).toBe(true);
    expect(
      isCachedSnapshotOlderThanDays("2026-12-04T00:00:00Z", 7, Date.parse("2026-12-05T00:00:00Z"))
    ).toBe(false);

    const savedMeta = await saveConceptForOffline(makeConceptDetail("published", 2), [], factory);

    const getConceptSpy = vi
      .spyOn(knowledgeService, "getConceptDetailBySlug")
      .mockResolvedValue(makeConceptDetail("published", 2));
    const listResourcesSpy = vi
      .spyOn(resourceService, "listResourcesForConcept")
      .mockResolvedValue([]);

    const synced = await checkAndSyncSavedItem(savedMeta, false, factory);
    expect(synced.syncStatus).toBe("synchronized");

    getConceptSpy.mockResolvedValue(makeConceptDetail("published", 3));
    const stale = await checkAndSyncSavedItem(savedMeta, false, factory);
    expect(stale.syncStatus).toBe("stale");

    const refreshed = await checkAndSyncSavedItem(stale, true, factory);
    expect(refreshed.syncStatus).toBe("synchronized");
    expect(refreshed.versionLabel).toBe("Rev #3");

    getConceptSpy.mockResolvedValue(null);
    const unavailable = await checkAndSyncSavedItem(refreshed, true, factory);
    expect(unavailable.syncStatus).toBe("unavailable");

    getConceptSpy.mockRestore();
    listResourcesSpy.mockRestore();
  });

  it("verifies PWA manifest and Service Worker cache exclusion contracts", () => {
    const manifestPath = path.resolve(process.cwd(), "public/manifest.webmanifest");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8")) as {
      name: string;
      short_name: string;
      display: string;
      start_url: string;
      icons: { src: string; sizes: string; type: string }[];
    };

    expect(manifest.name).toContain("CyberNexus");
    expect(manifest.display).toBe("standalone");
    expect(manifest.start_url).toBe("/");
    expect(manifest.icons.some((i) => i.sizes === "192x192" && i.type === "image/png")).toBe(true);
    expect(manifest.icons.some((i) => i.sizes === "512x512" && i.type === "image/png")).toBe(true);

    const swPath = path.resolve(process.cwd(), "public/sw.js");
    const swSource = fs.readFileSync(swPath, "utf8");
    expect(swSource).toContain("/offline-fallback.html");
    expect(swSource).toContain("/rest/v1/");
    expect(swSource).toContain("/auth/v1/");
    expect(swSource).toContain("/storage/v1/");
    expect(swSource).toContain("/functions/v1/");
    expect(swSource).toContain('"/admin"');
    expect(swSource).toContain("CLEAR_RUNTIME_CACHES");
    expect(swSource).toContain("SKIP_WAITING");
  });
});
