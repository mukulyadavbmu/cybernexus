import { expect, test } from "@playwright/test";

test.describe("CyberNexus Phase 11 offline & PWA capabilities", () => {
  test("serves valid PWA manifest, registers Service Worker, and loads /offline management route", async ({
    page,
  }) => {
    await page.goto("/");

    const manifestResponse = await page.request.get("/manifest.webmanifest");
    expect(manifestResponse.ok()).toBe(true);
    const manifestJson = (await manifestResponse.json()) as {
      name: string;
      display: string;
      icons: { src: string }[];
    };
    expect(manifestJson.name).toContain("CyberNexus");
    expect(manifestJson.display).toBe("standalone");
    expect(manifestJson.icons.length).toBeGreaterThanOrEqual(2);

    const swRegistered = await page.evaluate(async () => {
      if (!("serviceWorker" in navigator)) return false;
      const registration = await navigator.serviceWorker.ready;
      return Boolean(registration.active);
    });
    expect(swRegistered).toBe(true);

    await page.goto("/offline");
    await expect(
      page.getByRole("heading", { level: 1, name: "Offline Library & Cache Management" })
    ).toBeVisible();
    await expect(page.getByText(/No offline items saved yet/i)).toBeVisible();
  });

  test("reads saved IndexedDB concept snapshots while browser context is offline", async ({
    page,
    context,
  }) => {
    await page.goto("/offline");
    await expect(
      page.getByRole("heading", { level: 1, name: "Offline Library & Cache Management" })
    ).toBeVisible();

    // Seed published concept snapshot into browser IndexedDB matching cybernexus_offline v1 schema
    await page.evaluate(async () => {
      await new Promise<void>((resolve, reject) => {
        const req = indexedDB.open("cybernexus_offline", 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains("offline_content")) {
            const s = db.createObjectStore("offline_content", { keyPath: "key" });
            s.createIndex("by_entity_type", "entityType", { unique: false });
            s.createIndex("by_slug", "slug", { unique: false });
            s.createIndex("by_cached_at", "cachedAt", { unique: false });
          }
          if (!db.objectStoreNames.contains("offline_content_metadata")) {
            const s = db.createObjectStore("offline_content_metadata", { keyPath: "key" });
            s.createIndex("by_entity_type", "entityType", { unique: false });
            s.createIndex("by_sync_status", "syncStatus", { unique: false });
            s.createIndex("by_cached_at", "cachedAt", { unique: false });
          }
          if (!db.objectStoreNames.contains("offline_preferences")) {
            db.createObjectStore("offline_preferences", { keyPath: "key" });
          }
          if (!db.objectStoreNames.contains("sync_metadata")) {
            const s = db.createObjectStore("sync_metadata", { keyPath: "key" });
            s.createIndex("by_entity_key", "entityKey", { unique: false });
            s.createIndex("by_sync_status", "syncStatus", { unique: false });
          }
        };
        req.onerror = () => {
          reject(req.error ?? new Error("IndexedDB open failed."));
        };
        req.onsuccess = () => {
          const db = req.result;
          const tx = db.transaction(
            ["offline_content", "offline_content_metadata", "sync_metadata"],
            "readwrite"
          );
          const nowIso = new Date().toISOString();
          const conceptDetail = {
            concept: {
              id: "con-e2e-tls",
              canonical_id: "cn.net.tls",
              slug: "tls-offline-demo",
              name: "Transport Layer Security (Offline E2E)",
              short_description: "Cryptographic transport protocol cached in IndexedDB.",
              status: "published",
              difficulty: "intermediate",
              estimated_minutes: 20,
              primary_domain_id: "dom-net",
              parent_concept_id: null,
              published_revision_id: "rev-e2e-1",
              created_at: nowIso,
              updated_at: nowIso,
              created_by: null,
              updated_by: null,
            },
            publishedRevision: {
              id: "rev-e2e-1",
              concept_id: "con-e2e-tls",
              revision_number: 1,
              title: "Transport Layer Security (Offline E2E)",
              summary: "Cryptographic transport protocol cached in IndexedDB.",
              body_markdown:
                "## Offline E2E Verified\nThis concept renders directly from IndexedDB.",
              learning_objectives: ["Verify TLS certificate chains offline"],
              sections: [],
              examples: [],
              difficulty: "intermediate",
              estimated_minutes: 20,
              change_summary: "Initial",
              status: "published",
              author_id: "admin",
              reviewed_by: "admin",
              published_by: "admin",
              review_notes: "",
              submitted_at: nowIso,
              reviewed_at: nowIso,
              published_at: nowIso,
              based_on_revision_id: null,
              created_at: nowIso,
            },
            ancestors: [
              {
                id: "con-e2e-tls",
                slug: "tls-offline-demo",
                name: "Transport Layer Security (Offline E2E)",
                parent_concept_id: null,
                status: "published",
                depth: 0,
              },
            ],
            children: [],
            domains: [
              {
                domain: {
                  id: "dom-net",
                  slug: "network-security",
                  name: "Network Security",
                  description: "Network defense",
                  status: "published",
                  sort_order: 1,
                  created_at: nowIso,
                  updated_at: nowIso,
                  created_by: null,
                  updated_by: null,
                },
                membershipType: "primary",
              },
            ],
            aliases: [],
            relationships: [],
          };

          tx.objectStore("offline_content").put({
            key: "concept:tls-offline-demo",
            schemaVersion: 1,
            entityType: "concept",
            entityId: "con-e2e-tls",
            slug: "tls-offline-demo",
            title: "Transport Layer Security (Offline E2E)",
            route: "/concepts/tls-offline-demo",
            versionLabel: "Rev #1",
            updatedAt: nowIso,
            cachedAt: nowIso,
            snapshot: {
              kind: "concept",
              detail: conceptDetail,
              attachedResources: [],
            },
          });

          tx.objectStore("offline_content_metadata").put({
            key: "concept:tls-offline-demo",
            schemaVersion: 1,
            entityType: "concept",
            entityId: "con-e2e-tls",
            slug: "tls-offline-demo",
            title: "Transport Layer Security (Offline E2E)",
            summary: "Cryptographic transport protocol cached in IndexedDB.",
            route: "/concepts/tls-offline-demo",
            versionLabel: "Rev #1",
            updatedAt: nowIso,
            cachedAt: nowIso,
            estimatedBytes: 2048,
            syncStatus: "synchronized",
            lastCheckedAt: nowIso,
          });

          tx.objectStore("sync_metadata").put({
            key: "concept:tls-offline-demo",
            entityKey: "concept:tls-offline-demo",
            entityType: "concept",
            slug: "tls-offline-demo",
            localVersion: "Rev #1",
            serverVersion: "Rev #1",
            syncStatus: "synchronized",
            lastAttemptAt: nowIso,
            lastSyncedAt: nowIso,
            statusMessage: "Cached locally.",
          });

          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => {
            reject(tx.error ?? new Error("IndexedDB transaction failed."));
          };
        };
      });
    });

    await page.evaluate(async () => {
      if ("serviceWorker" in navigator) {
        await navigator.serviceWorker.ready;
      }
    });
    await page.reload();
    await expect(page.getByText("Transport Layer Security (Offline E2E)")).toBeVisible();

    // Switch browser context offline and navigate between cached /concepts/... and /offline
    await context.setOffline(true);
    await page.getByRole("link", { name: "Transport Layer Security (Offline E2E)" }).click();

    await expect(
      page.getByRole("heading", { level: 1, name: "Transport Layer Security (Offline E2E)" })
    ).toBeVisible();
    await expect(page.getByText(/Viewing Offline Cached Copy/i)).toBeVisible();
    await expect(page.getByText(/This concept renders directly from IndexedDB/i)).toBeVisible();

    // Navigate to browser-local toolkit while offline
    await page.goto("/tools");
    await expect(
      page.getByRole("heading", { level: 1, name: "Practical Cybersecurity Toolkit" })
    ).toBeVisible();

    await context.setOffline(false);
  });
});
