import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Database } from "../../src/lib/supabase/database.types.ts";
import {
  buildDatasetChangeSummary,
  canonicalizeDatasetUrl,
  computeConceptPayloadHash,
  computeResourcePayloadHash,
  datasetConceptEntrySchema,
  datasetResourceEntrySchema,
  datasetVerificationLedgerEntrySchema,
} from "../../scripts/knowledge/dataset.schemas.ts";
import { loadAndValidateDataset } from "../../scripts/knowledge/datasetLoader.ts";
import { runDatasetImport } from "../../scripts/knowledge/importerEngine.ts";

const tempDirs: string[] = [];

function createTempDataset(files: Record<string, unknown>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "cybernexus-ds-"));
  tempDirs.push(dir);
  for (const [relPath, content] of Object.entries(files)) {
    const full = path.join(dir, relPath);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, JSON.stringify(content, null, 2), "utf8");
  }
  return dir;
}

function sampleConcept(slug: string, canonicalId: string, parentSlug: string | null = null) {
  return {
    canonicalId,
    slug,
    name: `Concept ${slug}`,
    parentSlug,
    shortDescription: "Detailed foundational security architecture concept summary.",
    secondaryDomainSlugs: [],
    difficulty: "beginner" as const,
    estimatedMinutes: 25,
    aliases: [{ alias: slug.toUpperCase(), aliasType: "acronym" as const }],
    revision: {
      title: `Concept ${slug}`,
      summary: "Concise executive summary of this cybersecurity foundational concept.",
      bodyMarkdown:
        "Comprehensive educational explanation detailing technical protocol mechanics, threat vectors, and defensive countermeasures.",
      learningObjectives: [
        "Explain core protocol architecture and invariants cleanly.",
        "Evaluate common attack vectors and mitigation controls.",
      ],
      sections: [
        {
          id: "mechanics",
          heading: "Technical Mechanics",
          bodyMarkdown: "Architectural explanation covering core behavior.",
          order: 0,
        },
        {
          id: "defenses",
          heading: "Security Controls",
          bodyMarkdown: "Recommended mitigation strategies and verification steps.",
          order: 1,
        },
      ],
      examples: [],
      changeSummary: "Initial curated entry.",
    },
  };
}

function sampleResource(slug: string, url: string, conceptSlug: string) {
  return {
    slug,
    title: `Authoritative Guide ${slug}`,
    url,
    resourceTypeKey: "official_documentation" as const,
    description: "Official vendor and standards documentation verified for learners.",
    publisher: "IETF RFC Editor",
    author: null,
    difficulty: "intermediate" as const,
    accessType: "free" as const,
    language: "en",
    estimatedMinutes: 30,
    publicationDate: null,
    sourceUpdatedAt: null,
    license: null,
    thumbnailUrl: null,
    typeMetadata: {},
    conceptLinks: [
      {
        conceptSlug,
        associationType: "specification" as const,
        relevanceDescription: "Primary canonical standard covering protocol semantics.",
        displayOrder: 0,
      },
    ],
  };
}

interface MockTableState {
  domains: Record<string, unknown>[];
  concepts: Record<string, unknown>[];
  conceptRevisions: Record<string, unknown>[];
  memberships: Record<string, unknown>[];
  aliases: Record<string, unknown>[];
  relationships: Record<string, unknown>[];
  resources: Record<string, unknown>[];
  resourceRevisions: Record<string, unknown>[];
  resourceVerifications: Record<string, unknown>[];
  conceptResources: Record<string, unknown>[];
  rpcCalls: { fn: string; args: Record<string, unknown> }[];
  writes: { table: string; op: string }[];
  failConceptSlugs?: Set<string>;
}

function createMockSupabaseClient(state: MockTableState): SupabaseClient<Database> {
  const makeQueryBuilder = (table: string) => {
    const filters: ((row: Record<string, unknown>) => boolean)[] = [];
    let selectedRows = [...getTableRows(table)];

    const getRows = () => selectedRows.filter((row) => filters.every((f) => f(row)));

    const builder = {
      select: () => builder,
      eq: (col: string, val: unknown) => {
        if (col === "roles.key") {
          filters.push(() => val === "administrator");
        } else {
          filters.push((row) => row[col] === val);
        }
        return builder;
      },
      in: (col: string, vals: unknown[]) => {
        filters.push((row) => vals.includes(row[col]));
        return builder;
      },
      order: () => builder,
      range: (from: number, to: number) => {
        const sliced = getRows().slice(from, to + 1);
        return Promise.resolve({ data: sliced, error: null });
      },
      then: (resolve: (val: { data: Record<string, unknown>[]; error: null }) => void) => {
        resolve({ data: getRows(), error: null });
      },
      maybeSingle: () => {
        const match = getRows()[0] ?? null;
        return Promise.resolve({ data: match, error: null });
      },
      single: () => {
        const match = getRows()[0] ?? null;
        return Promise.resolve({ data: match, error: match ? null : { message: "Not found" } });
      },
      insert: (payload: Record<string, unknown> | Record<string, unknown>[]) => {
        const arr = Array.isArray(payload) ? payload : [payload];
        state.writes.push({ table, op: "insert" });
        const inserted: Record<string, unknown>[] = [];
        for (const row of arr) {
          if (
            table === "concepts" &&
            typeof row.slug === "string" &&
            state.failConceptSlugs?.has(row.slug)
          ) {
            return {
              select: () => ({
                single: () =>
                  Promise.resolve({ data: null, error: { message: "Simulated concept failure" } }),
              }),
            };
          }
          const created = {
            id: `uuid-${table}-${String(getTableRows(table).length + inserted.length + 1)}`,
            created_at: "2026-12-13T00:00:00Z",
            updated_at: "2026-12-13T00:00:00Z",
            ...(table === "concept_aliases" && typeof row.alias === "string"
              ? { normalized_alias: row.alias.trim().toLowerCase() }
              : {}),
            ...row,
          };
          getTableRows(table).push(created);
          inserted.push(created);
        }
        selectedRows = inserted;
        return {
          select: () => ({
            single: () => Promise.resolve({ data: inserted[0], error: null }),
          }),
          then: (resolve: (val: { data: unknown; error: null }) => void) => {
            resolve({ data: inserted, error: null });
          },
        };
      },
      update: (payload: Record<string, unknown>) => {
        state.writes.push({ table, op: "update" });
        return {
          eq: (col: string, val: unknown) => {
            for (const row of getTableRows(table)) {
              if (row[col] === val) Object.assign(row, payload);
            }
            return Promise.resolve({ data: null, error: null });
          },
        };
      },
      upsert: (payload: Record<string, unknown>) => {
        state.writes.push({ table, op: "upsert" });
        const existing = state.conceptResources.find(
          (r) => r.concept_id === payload.concept_id && r.resource_id === payload.resource_id
        );
        if (existing) Object.assign(existing, payload);
        else state.conceptResources.push({ ...payload });
        return Promise.resolve({ data: [payload], error: null });
      },
    };
    return builder;
  };

  function getTableRows(table: string): Record<string, unknown>[] {
    switch (table) {
      case "domains":
        return state.domains;
      case "concepts":
        return state.concepts;
      case "concept_revisions":
        return state.conceptRevisions;
      case "concept_domain_memberships":
        return state.memberships;
      case "concept_aliases":
        return state.aliases;
      case "concept_relationships":
        return state.relationships;
      case "resources":
        return state.resources;
      case "resource_revisions":
        return state.resourceRevisions;
      case "resource_verifications":
        return state.resourceVerifications;
      case "concept_resources":
        return state.conceptResources;
      case "user_roles":
        return [{ role_id: "role-admin", user_id: "admin-uuid" }];
      default:
        return [];
    }
  }

  return {
    auth: {
      getUser: vi.fn().mockResolvedValue({
        data: { user: { id: "admin-uuid", email: "admin@cybernexus.local" } },
        error: null,
      }),
    },
    from: (table: string) => makeQueryBuilder(table),
    rpc: vi.fn((fn: string, args: Record<string, unknown> = {}) => {
      state.rpcCalls.push({ fn, args });
      if (fn === "create_concept_revision") {
        const rev = {
          id: `rev-${String(state.conceptRevisions.length + 1)}`,
          concept_id: args.p_concept_id,
          revision_number: 1,
          status: "draft",
          change_summary: args.p_change_summary,
        };
        state.conceptRevisions.push(rev);
        return Promise.resolve({ data: rev, error: null });
      }
      if (fn === "transition_revision_status") {
        const rev = state.conceptRevisions.find((r) => r.id === args.p_revision_id);
        if (rev) rev.status = args.p_target_status;
        return Promise.resolve({ data: rev ?? null, error: null });
      }
      if (fn === "publish_concept_revision") {
        const rev = state.conceptRevisions.find((r) => r.id === args.p_revision_id);
        if (rev) {
          rev.status = "published";
          const c = state.concepts.find((row) => row.id === rev.concept_id);
          if (c) {
            c.status = "published";
            c.published_revision_id = rev.id;
          }
        }
        return Promise.resolve({ data: rev ?? null, error: null });
      }
      if (fn === "find_resource_duplicate_candidates") {
        return Promise.resolve({ data: [], error: null });
      }
      if (fn === "create_resource") {
        const res = {
          id: `res-${String(state.resources.length + 1)}`,
          slug: args.p_slug,
          url: args.p_url,
          canonical_url: canonicalizeDatasetUrl(String(args.p_url)),
          status: "unverified",
          last_verification_notes: "Initial submission created with unverified status.",
        };
        state.resources.push(res);
        state.resourceRevisions.push({
          id: `rrev-${String(state.resourceRevisions.length + 1)}`,
          resource_id: res.id,
          change_summary: "Initial resource creation",
        });
        state.resourceVerifications.push({
          id: `rver-${String(state.resourceVerifications.length + 1)}`,
          resource_id: res.id,
          verification_notes: "Initial submission created with unverified status.",
        });
        return Promise.resolve({ data: res, error: null });
      }
      if (fn === "verify_resource") {
        const res = state.resources.find((r) => r.id === args.p_resource_id);
        if (res) {
          res.status = args.p_target_status;
          res.last_verification_notes = args.p_verification_notes;
          state.resourceVerifications.unshift({
            id: `rver-${String(state.resourceVerifications.length + 1)}`,
            resource_id: res.id,
            verification_notes: args.p_verification_notes,
          });
        }
        return Promise.resolve({ data: res ?? null, error: null });
      }
      if (fn === "rebuild_search_documents") {
        return Promise.resolve({ data: 5, error: null });
      }
      return Promise.resolve({ data: null, error: null });
    }),
  } as unknown as SupabaseClient<Database>;
}

describe("M12.1 dataset schemas, validation, verification rules, and idempotent importer", () => {
  afterEach(() => {
    for (const dir of tempDirs.splice(0, tempDirs.length)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("enforces separate concept vs resource difficulty enums and blocks SSRF/placeholder URLs", () => {
    const badConcept = datasetConceptEntrySchema.safeParse({
      ...sampleConcept("c-1", "CNX:NET:C1"),
      difficulty: "expert",
    });
    expect(badConcept.success).toBe(false);

    const badResource = datasetResourceEntrySchema.safeParse({
      ...sampleResource("r-1", "https://www.rfc-editor.org/rfc/rfc9110", "c-1"),
      difficulty: "research",
    });
    expect(badResource.success).toBe(false);

    const placeholderResource = datasetResourceEntrySchema.safeParse(
      sampleResource("r-placeholder", "https://example.org/docs", "c-1")
    );
    expect(placeholderResource.success).toBe(false);

    const ssrfResource = datasetResourceEntrySchema.safeParse(
      sampleResource("r-ssrf", "http://127.0.0.1/admin", "c-1")
    );
    expect(ssrfResource.success).toBe(false);
  });

  it("enforces resource verification ledger governance rules", () => {
    const autoOnlyVerified = datasetVerificationLedgerEntrySchema.safeParse({
      resourceSlug: "rfc-9110",
      url: "https://www.rfc-editor.org/rfc/rfc9110",
      targetStatus: "verified",
      verificationMethod: "automated_http_check",
      checkOutcome: "ok",
      httpStatus: 200,
      authorityVerified: false,
      relevanceConfirmed: true,
      checkedAt: "2026-12-13T00:00:00Z",
      verificationNotes: "HTTP 200 returned.",
    });
    expect(autoOnlyVerified.success).toBe(false);

    const blockedAsBroken = datasetVerificationLedgerEntrySchema.safeParse({
      resourceSlug: "cf-guide",
      url: "https://www.cloudflare.com/learning/security/what-is-https/",
      targetStatus: "broken",
      verificationMethod: "automated_http_check",
      checkOutcome: "http_error",
      httpStatus: 403,
      authorityVerified: false,
      relevanceConfirmed: false,
      checkedAt: "2026-12-13T00:00:00Z",
      verificationNotes: "Blocked by WAF HTTP 403.",
    });
    expect(blockedAsBroken.success).toBe(false);
  });

  it("detects parent cycles, prerequisite cycles, duplicate URLs/DOIs, and missing parents cleanly", () => {
    const dir = createTempDataset({
      "manifest.json": {
        datasetVersion: "1.0.0",
        schemaVersion: 1,
        milestone: "M12.1",
        domains: [
          { slug: "networking-and-network-security", code: "NET", displayOrder: 4, wave: "m12.1" },
        ],
        conceptFiles: ["concepts/net.json"],
        relationshipFiles: ["relationships/rels.json"],
        resourceFiles: ["resources/res.json"],
        verificationLedgerPath: "verifications/verified-ledger.json",
      },
      "concepts/net.json": {
        domainSlug: "networking-and-network-security",
        wave: "m12.1",
        concepts: [
          sampleConcept("cyc-a", "CNX:NET:CYC-A", "cyc-b"),
          sampleConcept("cyc-b", "CNX:NET:CYC-B", "cyc-a"),
          sampleConcept("orphan", "CNX:NET:ORPHAN", "missing-parent"),
        ],
      },
      "relationships/rels.json": {
        relationships: [
          {
            sourceSlug: "cyc-a",
            targetSlug: "cyc-b",
            relationshipType: "prerequisite",
            description: "Cycle part 1",
          },
          {
            sourceSlug: "cyc-b",
            targetSlug: "cyc-a",
            relationshipType: "depends_on",
            description: "Cycle part 2",
          },
        ],
      },
      "resources/res.json": {
        resources: [
          sampleResource(
            "res-one",
            "https://www.rfc-editor.org/rfc/rfc9110?utm_source=x",
            "orphan"
          ),
          sampleResource("res-two", "https://www.rfc-editor.org/rfc/rfc9110/", "orphan"),
        ],
      },
      "verifications/verified-ledger.json": { entries: [] },
    });

    const validation = loadAndValidateDataset(dir);
    const codes = new Set(validation.issues.map((i) => i.code));
    expect(codes.has("HIERARCHY_CYCLE")).toBe(true);
    expect(codes.has("MISSING_PARENT_CONCEPT")).toBe(true);
    expect(codes.has("PREREQUISITE_CYCLE")).toBe(true);
    expect(codes.has("DUPLICATE_CANONICAL_URL")).toBe(true);
  });

  it("supports dry-run, governance RPC workflows, repeat idempotency, existing admin preservation, and partial failure recovery", async () => {
    const parentConcept = sampleConcept("tcp", "CNX:NET:TCP", null);
    const childConcept = sampleConcept("tcp-handshake", "CNX:NET:TCP-HANDSHAKE", "tcp");
    const adminExistingConcept = sampleConcept("admin-owned", "CNX:NET:ADMIN-OWNED", null);
    const brokenRootConcept = sampleConcept("bad-root", "CNX:NET:BAD-ROOT", null);
    const blockedChildConcept = sampleConcept("bad-child", "CNX:NET:BAD-CHILD", "bad-root");

    const validRes = sampleResource("rfc-9293", "https://www.rfc-editor.org/rfc/rfc9293", "tcp");
    const adminRes = sampleResource(
      "admin-resource",
      "https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final",
      "tcp"
    );

    const dir = createTempDataset({
      "manifest.json": {
        datasetVersion: "1.0.0",
        schemaVersion: 1,
        milestone: "M12.1",
        domains: [
          { slug: "networking-and-network-security", code: "NET", displayOrder: 4, wave: "m12.1" },
        ],
        conceptFiles: ["concepts/net.json"],
        relationshipFiles: ["relationships/rels.json"],
        resourceFiles: ["resources/res.json"],
        verificationLedgerPath: "verifications/verified-ledger.json",
      },
      "concepts/net.json": {
        domainSlug: "networking-and-network-security",
        wave: "m12.1",
        concepts: [
          childConcept,
          parentConcept,
          adminExistingConcept,
          blockedChildConcept,
          brokenRootConcept,
        ],
      },
      "relationships/rels.json": {
        relationships: [
          {
            sourceSlug: "tcp",
            targetSlug: "tcp-handshake",
            relationshipType: "prerequisite",
            description: "Understanding TCP basics precedes handshake state machine.",
          },
        ],
      },
      "resources/res.json": {
        resources: [validRes, adminRes],
      },
      "verifications/verified-ledger.json": {
        entries: [
          {
            resourceSlug: "rfc-9293",
            url: "https://www.rfc-editor.org/rfc/rfc9293",
            targetStatus: "verified",
            verificationMethod: "automated_http_check",
            checkOutcome: "ok",
            httpStatus: 200,
            authorityVerified: true,
            relevanceConfirmed: true,
            checkedAt: "2026-12-13T00:00:00Z",
            verificationNotes: "IETF RFC 9293 verified live HTTP 200.",
          },
          {
            resourceSlug: "admin-resource",
            url: "https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final",
            targetStatus: "verified",
            verificationMethod: "automated_http_check",
            checkOutcome: "ok",
            httpStatus: 200,
            authorityVerified: true,
            relevanceConfirmed: true,
            checkedAt: "2026-12-13T00:00:00Z",
            verificationNotes: "NIST SP 800-53 verified live HTTP 200.",
          },
        ],
      },
    });

    const state: MockTableState = {
      domains: [
        {
          id: "dom-net",
          slug: "networking-and-network-security",
          name: "Networking and Network Security",
          status: "published",
        },
      ],
      concepts: [
        {
          id: "admin-concept-id",
          canonical_id: "CNX:NET:ADMIN-OWNED",
          slug: "admin-owned",
          name: "Existing Admin Custom Concept Title",
          short_description: "Admin edited this manually.",
          parent_concept_id: null,
          primary_domain_id: "dom-net",
          published_revision_id: "admin-rev-1",
          status: "published",
          difficulty: "advanced",
          estimated_minutes: 99,
        },
      ],
      conceptRevisions: [
        {
          id: "admin-rev-1",
          concept_id: "admin-concept-id",
          revision_number: 1,
          status: "published",
          change_summary: "Authored manually in admin panel",
        },
      ],
      memberships: [],
      aliases: [],
      relationships: [],
      resources: [
        {
          id: "admin-res-id",
          slug: "admin-resource",
          url: "https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final",
          canonical_url: "https://csrc.nist.gov/publications/detail/sp/800-53/rev-5/final",
          status: "verified",
          normalized_doi: null,
          normalized_isbn: null,
          normalized_repo_key: null,
          last_verification_notes: "Manual admin verification note without dataset tag",
        },
      ],
      resourceRevisions: [
        {
          id: "admin-rrev-1",
          resource_id: "admin-res-id",
          change_summary: "Edited manually by administrator",
        },
      ],
      resourceVerifications: [
        {
          id: "admin-rver-1",
          resource_id: "admin-res-id",
          verification_notes: "Manual admin verification note",
        },
      ],
      conceptResources: [],
      rpcCalls: [],
      writes: [],
      failConceptSlugs: new Set(["bad-root"]),
    };

    const client = createMockSupabaseClient(state);

    // 1. Dry-run executes 0 writes and 0 mutation RPCs
    const dryReport = await runDatasetImport(client, { baseDir: dir, dryRun: true });
    expect(dryReport.dryRun).toBe(true);
    expect(dryReport.concepts.created).toBe(4);
    expect(dryReport.concepts.conflictPreserved).toBe(1);
    expect(dryReport.resources.created).toBe(1);
    expect(dryReport.resources.conflictPreserved).toBe(1);
    expect(state.writes).toHaveLength(0);

    // 2. Real import: succeeds on valid records, preserves admin-owned concept & resource, isolates failure on bad-root + skips dependent bad-child
    const importReport = await runDatasetImport(client, { baseDir: dir, dryRun: false });
    expect(importReport.concepts.created).toBe(2); // tcp & tcp-handshake
    expect(importReport.concepts.conflictPreserved).toBe(1); // admin-owned preserved
    expect(importReport.concepts.rejected).toBe(2); // bad-root failed, bad-child skipped cleanly
    expect(importReport.resources.created).toBe(1); // rfc-9293
    expect(importReport.resources.verified).toBe(1);
    expect(importReport.resources.conflictPreserved).toBe(1); // admin-resource preserved
    expect(importReport.failures.some((f) => f.slug === "bad-root")).toBe(true);
    expect(importReport.failures.some((f) => f.slug === "bad-child")).toBe(true);

    // Confirm existing admin concept stayed completely unmodified
    expect(state.concepts[0]?.name).toBe("Existing Admin Custom Concept Title");

    // Confirm governance RPC workflow sequence fired
    const rpcNames = state.rpcCalls.map((c) => c.fn);
    expect(rpcNames).toContain("create_concept_revision");
    expect(rpcNames).toContain("transition_revision_status");
    expect(rpcNames).toContain("publish_concept_revision");
    expect(rpcNames).toContain("create_resource");
    expect(rpcNames).toContain("verify_resource");
    expect(rpcNames).toContain("rebuild_search_documents");

    // 3. Repeat import when bad-root is recovered/removed: existing records remain idempotent (skipped, 0 mutations)
    state.failConceptSlugs?.clear();
    state.writes.length = 0;
    state.rpcCalls.length = 0;

    // Verify hashes match deterministic buildDatasetChangeSummary cleanly
    const cHash = computeConceptPayloadHash(parentConcept);
    expect(buildDatasetChangeSummary("Initial", cHash)).toContain(`[cnx-dataset:${cHash}]`);
    const rHash = computeResourcePayloadHash(validRes);
    expect(buildDatasetChangeSummary("Note", rHash)).toContain(`[cnx-dataset:${rHash}]`);

    // Now re-run import: bad-root + bad-child get imported, while tcp, tcp-handshake, rfc-9293 are skipped idempotently
    const secondReport = await runDatasetImport(client, { baseDir: dir, dryRun: false });
    expect(secondReport.concepts.created).toBe(2);
    expect(secondReport.concepts.skipped).toBe(2);
    expect(secondReport.resources.skipped).toBe(1);

    // 4. Third run: pure no-op across the whole valid dataset (0 creates, 0 updates, 0 writes)
    state.writes.length = 0;
    state.rpcCalls.length = 0;
    const thirdReport = await runDatasetImport(client, { baseDir: dir, dryRun: false });
    expect(thirdReport.concepts.created).toBe(0);
    expect(thirdReport.concepts.updated).toBe(0);
    expect(thirdReport.concepts.skipped).toBe(4);
    expect(thirdReport.resources.created).toBe(0);
    expect(thirdReport.resources.skipped).toBe(1);
    expect(thirdReport.relationships.skipped).toBe(1);
    expect(state.writes).toHaveLength(0);
  });
});
