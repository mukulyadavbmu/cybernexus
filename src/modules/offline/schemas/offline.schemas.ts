import { z } from "zod";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";
import type {
  OfflineConceptSnapshot,
  OfflineContentMetadataRecord,
  OfflineContentRecord,
  OfflineDomainSnapshot,
  OfflineEntityType,
  OfflinePreferencesRecord,
  OfflineResourceSnapshot,
  OfflineSyncMetadataRecord,
} from "@/modules/offline/types/offline.types";

export const OFFLINE_SCHEMA_VERSION = 1;

export const OFFLINE_ENTITY_TYPE_VALUES = ["concept", "domain", "resource"] as const;
export const OFFLINE_SYNC_STATUS_VALUES = [
  "synchronized",
  "stale",
  "pending",
  "unavailable",
] as const;

export const DEFAULT_OFFLINE_PREFERENCES: OfflinePreferencesRecord = {
  key: "user_preferences",
  freshnessWarningDays: 7,
  showOfflineHints: true,
  updatedAt: "1970-01-01T00:00:00.000Z",
};

const safePublishedConceptStatus = z.literal("published");
const safeVerifiedResourceStatus = z.literal("verified");

export const offlineMetadataRecordSchema: z.ZodType<OfflineContentMetadataRecord> = z.object({
  key: z.string().min(3).max(220),
  schemaVersion: z.number().int().min(1),
  entityType: z.enum(OFFLINE_ENTITY_TYPE_VALUES),
  entityId: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: z.string(),
  route: z.string().startsWith("/"),
  versionLabel: z.string().min(1),
  updatedAt: z.string().min(1),
  cachedAt: z.string().min(1),
  estimatedBytes: z.number().int().min(0),
  syncStatus: z.enum(OFFLINE_SYNC_STATUS_VALUES),
  lastCheckedAt: z.string().nullable(),
});

export const offlinePreferencesSchema: z.ZodType<OfflinePreferencesRecord> = z.object({
  key: z.literal("user_preferences"),
  freshnessWarningDays: z.number().int().min(1).max(365),
  showOfflineHints: z.boolean(),
  updatedAt: z.string().min(1),
});

export const offlineSyncMetadataSchema: z.ZodType<OfflineSyncMetadataRecord> = z.object({
  key: z.string().min(1),
  entityKey: z.string().min(1),
  entityType: z.enum(OFFLINE_ENTITY_TYPE_VALUES),
  slug: z.string().min(1),
  localVersion: z.string().min(1),
  serverVersion: z.string().nullable(),
  syncStatus: z.enum(OFFLINE_SYNC_STATUS_VALUES),
  lastAttemptAt: z.string().nullable(),
  lastSyncedAt: z.string().nullable(),
  statusMessage: z.string(),
});

const publishedSnapshotEnvelopeSchema = z.object({
  key: z.string().min(3).max(220),
  schemaVersion: z.number().int().min(1),
  entityType: z.enum(OFFLINE_ENTITY_TYPE_VALUES),
  entityId: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  route: z.string().startsWith("/"),
  versionLabel: z.string().min(1),
  updatedAt: z.string().min(1),
  cachedAt: z.string().min(1),
  snapshot: z.discriminatedUnion("kind", [
    z.object({
      kind: z.literal("concept"),
      detail: z.object({
        concept: z
          .object({ id: z.string(), slug: z.string(), status: safePublishedConceptStatus })
          .loose(),
        publishedRevision: z.object({ id: z.string(), status: safePublishedConceptStatus }).loose(),
        ancestors: z.array(z.unknown()),
        children: z.array(z.unknown()),
        domains: z.array(z.unknown()),
        aliases: z.array(z.unknown()),
        relationships: z.array(z.unknown()),
      }),
      attachedResources: z.array(
        z.object({
          association: z.unknown(),
          resource: z.object({ id: z.string(), status: safeVerifiedResourceStatus }).loose(),
          categoryLabel: z.string().nullable(),
        })
      ),
    }),
    z.object({
      kind: z.literal("domain"),
      domain: z
        .object({ id: z.string(), slug: z.string(), status: z.literal("published") })
        .loose(),
      tree: z.array(z.unknown()),
      totalCount: z.number().int().min(0),
      verifiedResources: z.array(
        z.object({ id: z.string(), status: safeVerifiedResourceStatus }).loose()
      ),
    }),
    z.object({
      kind: z.literal("resource"),
      detail: z.object({
        resource: z
          .object({
            id: z.string(),
            slug: z.string(),
            url: z.string().refine((val) => validateExternalResourceUrl(val).valid, {
              error: "Resource URL failed external safety validation.",
            }),
            status: safeVerifiedResourceStatus,
          })
          .loose(),
        category: z.unknown().nullable(),
        concepts: z.array(z.unknown()),
      }),
    }),
  ]),
});

export function buildOfflineKey(entityType: OfflineEntityType, slug: string): string {
  return `${entityType}:${slug.trim().toLowerCase()}`;
}

/**
 * Strips any unpublished concepts or unverified resources before saving a Concept snapshot.
 * Throws if the target concept or its published revision is not strictly published.
 */
export function sanitizeConceptSnapshotForOffline(
  input: OfflineConceptSnapshot
): OfflineConceptSnapshot {
  const { detail, attachedResources } = input;
  if (detail.concept.status !== "published") {
    throw new Error("Only published concepts can be saved for offline access.");
  }
  if (!detail.publishedRevision || detail.publishedRevision.status !== "published") {
    throw new Error("Concept lacks an active published revision and cannot be cached offline.");
  }

  return {
    kind: "concept",
    detail: {
      ...detail,
      ancestors: detail.ancestors.filter((a) => a.status === "published"),
      children: detail.children.filter((c) => c.status === "published"),
      domains: detail.domains.filter((d) => d.domain.status === "published"),
      relationships: detail.relationships.filter((r) => r.relatedConcept.status === "published"),
    },
    attachedResources: attachedResources.filter(
      (entry) =>
        entry.resource.status === "verified" &&
        validateExternalResourceUrl(entry.resource.url).valid
    ),
  };
}

/**
 * Strips unpublished domains or non-verified resources before saving a Domain snapshot.
 */
export function sanitizeDomainSnapshotForOffline(
  input: OfflineDomainSnapshot
): OfflineDomainSnapshot {
  if (input.domain.status !== "published") {
    throw new Error("Only published domains can be saved for offline access.");
  }
  return {
    kind: "domain",
    domain: input.domain,
    tree: input.tree,
    totalCount: input.totalCount,
    verifiedResources: input.verifiedResources.filter(
      (res) => res.status === "verified" && validateExternalResourceUrl(res.url).valid
    ),
  };
}

/**
 * Validates that a Resource is verified and its destination URL is safe before offline storage.
 */
export function sanitizeResourceSnapshotForOffline(
  input: OfflineResourceSnapshot
): OfflineResourceSnapshot {
  if (input.detail.resource.status !== "verified") {
    throw new Error("Only Verified resources can be cached for offline reference.");
  }
  if (!validateExternalResourceUrl(input.detail.resource.url).valid) {
    throw new Error("Resource destination URL failed safety checks.");
  }
  return {
    kind: "resource",
    detail: {
      ...input.detail,
      concepts: input.detail.concepts.filter((c) => c.concept.status === "published"),
    },
  };
}

/**
 * Validates a read IndexedDB record cleanly, rejecting corrupted or tampered draft/unverified payloads.
 */
export function parseValidatedOfflineContentRecord(raw: unknown): OfflineContentRecord | null {
  const parsed = publishedSnapshotEnvelopeSchema.safeParse(raw);
  if (!parsed.success) {
    return null;
  }
  return parsed.data as unknown as OfflineContentRecord;
}
