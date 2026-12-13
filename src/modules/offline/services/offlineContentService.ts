import type { DomainRow, ResourceRow } from "@/lib/supabase";
import { knowledgeService } from "@/modules/knowledge/services/knowledgeService";
import type { ConceptDetailData, ConceptTreeNode } from "@/modules/knowledge/types/knowledge.types";
import {
  clearAllOfflineStores,
  deleteOfflineContentByKey,
  estimateOfflineStorageSummary,
  getOfflineContentByKey,
  getOfflinePreferences,
  listOfflineMetadata,
  putOfflineContentAndMetadata,
  saveOfflinePreferences,
  updateOfflineMetadataAndSync,
} from "@/modules/offline/db/offlineDb";
import {
  buildOfflineKey,
  DEFAULT_OFFLINE_PREFERENCES,
  OFFLINE_SCHEMA_VERSION,
  sanitizeConceptSnapshotForOffline,
  sanitizeDomainSnapshotForOffline,
  sanitizeResourceSnapshotForOffline,
} from "@/modules/offline/schemas/offline.schemas";
import type {
  OfflineConceptSnapshot,
  OfflineContentMetadataRecord,
  OfflineContentRecord,
  OfflineDomainSnapshot,
  OfflineEntityType,
  OfflinePreferencesRecord,
  OfflineResourceSnapshot,
  OfflineStorageEstimate,
  OfflineSyncMetadataRecord,
} from "@/modules/offline/types/offline.types";
import { resourceService } from "@/modules/resources/services/resourceService";
import type {
  ConceptAttachedResource,
  ResourceDetailData,
} from "@/modules/resources/types/resource.types";
import { ROUTES } from "@/shared/constants/navigation";

function computeUtf8Bytes(value: unknown): number {
  const json = JSON.stringify(value);
  return new TextEncoder().encode(json).byteLength;
}

export function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${String(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function isCachedSnapshotOlderThanDays(
  cachedAtIso: string,
  days = DEFAULT_OFFLINE_PREFERENCES.freshnessWarningDays,
  nowMs = Date.now()
): boolean {
  const cachedMs = Date.parse(cachedAtIso);
  if (Number.isNaN(cachedMs)) return true;
  const maxAgeMs = days * 24 * 60 * 60 * 1000;
  return nowMs - cachedMs > maxAgeMs;
}

export async function saveConceptForOffline(
  detail: ConceptDetailData,
  attachedResources: ConceptAttachedResource[],
  idbOverride?: IDBFactory | null
): Promise<OfflineContentMetadataRecord> {
  const sanitized = sanitizeConceptSnapshotForOffline({
    kind: "concept",
    detail,
    attachedResources,
  });

  const rev = sanitized.detail.publishedRevision;
  const nowIso = new Date().toISOString();
  const key = buildOfflineKey("concept", sanitized.detail.concept.slug);
  const title = rev?.title || sanitized.detail.concept.name;
  const versionLabel = `Rev #${String(rev?.revision_number ?? 1)}`;
  const updatedAt = rev?.published_at ?? sanitized.detail.concept.updated_at;

  const contentRecord: OfflineContentRecord = {
    key,
    schemaVersion: OFFLINE_SCHEMA_VERSION,
    entityType: "concept",
    entityId: sanitized.detail.concept.id,
    slug: sanitized.detail.concept.slug,
    title,
    route: ROUTES.CONCEPT_DETAIL(sanitized.detail.concept.slug),
    versionLabel,
    updatedAt,
    cachedAt: nowIso,
    snapshot: sanitized,
  };

  const estimatedBytes = computeUtf8Bytes(contentRecord);
  const metadataRecord: OfflineContentMetadataRecord = {
    key,
    schemaVersion: OFFLINE_SCHEMA_VERSION,
    entityType: "concept",
    entityId: sanitized.detail.concept.id,
    slug: sanitized.detail.concept.slug,
    title,
    summary: rev?.summary || sanitized.detail.concept.short_description,
    route: ROUTES.CONCEPT_DETAIL(sanitized.detail.concept.slug),
    versionLabel,
    updatedAt,
    cachedAt: nowIso,
    estimatedBytes,
    syncStatus: "synchronized",
    lastCheckedAt: nowIso,
  };

  const syncRecord: OfflineSyncMetadataRecord = {
    key,
    entityKey: key,
    entityType: "concept",
    slug: sanitized.detail.concept.slug,
    localVersion: versionLabel,
    serverVersion: versionLabel,
    syncStatus: "synchronized",
    lastAttemptAt: nowIso,
    lastSyncedAt: nowIso,
    statusMessage: "Saved published concept snapshot.",
  };

  await putOfflineContentAndMetadata(contentRecord, metadataRecord, syncRecord, idbOverride);
  return metadataRecord;
}

export async function saveDomainForOffline(
  domain: DomainRow,
  tree: ConceptTreeNode[],
  totalCount: number,
  verifiedResources: ResourceRow[],
  idbOverride?: IDBFactory | null
): Promise<OfflineContentMetadataRecord> {
  const sanitized = sanitizeDomainSnapshotForOffline({
    kind: "domain",
    domain,
    tree,
    totalCount,
    verifiedResources,
  });

  const nowIso = new Date().toISOString();
  const key = buildOfflineKey("domain", sanitized.domain.slug);
  const versionLabel = `Domain · ${String(sanitized.totalCount)} concepts`;

  const contentRecord: OfflineContentRecord = {
    key,
    schemaVersion: OFFLINE_SCHEMA_VERSION,
    entityType: "domain",
    entityId: sanitized.domain.id,
    slug: sanitized.domain.slug,
    title: sanitized.domain.name,
    route: ROUTES.DOMAIN_DETAIL(sanitized.domain.slug),
    versionLabel,
    updatedAt: sanitized.domain.updated_at,
    cachedAt: nowIso,
    snapshot: sanitized,
  };

  const estimatedBytes = computeUtf8Bytes(contentRecord);
  const metadataRecord: OfflineContentMetadataRecord = {
    key,
    schemaVersion: OFFLINE_SCHEMA_VERSION,
    entityType: "domain",
    entityId: sanitized.domain.id,
    slug: sanitized.domain.slug,
    title: sanitized.domain.name,
    summary: sanitized.domain.description,
    route: ROUTES.DOMAIN_DETAIL(sanitized.domain.slug),
    versionLabel,
    updatedAt: sanitized.domain.updated_at,
    cachedAt: nowIso,
    estimatedBytes,
    syncStatus: "synchronized",
    lastCheckedAt: nowIso,
  };

  const syncRecord: OfflineSyncMetadataRecord = {
    key,
    entityKey: key,
    entityType: "domain",
    slug: sanitized.domain.slug,
    localVersion: versionLabel,
    serverVersion: versionLabel,
    syncStatus: "synchronized",
    lastAttemptAt: nowIso,
    lastSyncedAt: nowIso,
    statusMessage: "Saved published domain hierarchy snapshot.",
  };

  await putOfflineContentAndMetadata(contentRecord, metadataRecord, syncRecord, idbOverride);
  return metadataRecord;
}

export async function saveResourceForOffline(
  detail: ResourceDetailData,
  idbOverride?: IDBFactory | null
): Promise<OfflineContentMetadataRecord> {
  const sanitized = sanitizeResourceSnapshotForOffline({
    kind: "resource",
    detail,
  });

  const nowIso = new Date().toISOString();
  const key = buildOfflineKey("resource", sanitized.detail.resource.slug);
  const versionLabel = `Verified · ${sanitized.detail.resource.updated_at.slice(0, 10)}`;

  const contentRecord: OfflineContentRecord = {
    key,
    schemaVersion: OFFLINE_SCHEMA_VERSION,
    entityType: "resource",
    entityId: sanitized.detail.resource.id,
    slug: sanitized.detail.resource.slug,
    title: sanitized.detail.resource.title,
    route: ROUTES.RESOURCE_DETAIL(sanitized.detail.resource.slug),
    versionLabel,
    updatedAt: sanitized.detail.resource.updated_at,
    cachedAt: nowIso,
    snapshot: sanitized,
  };

  const estimatedBytes = computeUtf8Bytes(contentRecord);
  const metadataRecord: OfflineContentMetadataRecord = {
    key,
    schemaVersion: OFFLINE_SCHEMA_VERSION,
    entityType: "resource",
    entityId: sanitized.detail.resource.id,
    slug: sanitized.detail.resource.slug,
    title: sanitized.detail.resource.title,
    summary: sanitized.detail.resource.description,
    route: ROUTES.RESOURCE_DETAIL(sanitized.detail.resource.slug),
    versionLabel,
    updatedAt: sanitized.detail.resource.updated_at,
    cachedAt: nowIso,
    estimatedBytes,
    syncStatus: "synchronized",
    lastCheckedAt: nowIso,
  };

  const syncRecord: OfflineSyncMetadataRecord = {
    key,
    entityKey: key,
    entityType: "resource",
    slug: sanitized.detail.resource.slug,
    localVersion: versionLabel,
    serverVersion: versionLabel,
    syncStatus: "synchronized",
    lastAttemptAt: nowIso,
    lastSyncedAt: nowIso,
    statusMessage: "Saved verified resource metadata.",
  };

  await putOfflineContentAndMetadata(contentRecord, metadataRecord, syncRecord, idbOverride);
  return metadataRecord;
}

export async function getSavedConceptOffline(
  slug: string,
  idbOverride?: IDBFactory | null
): Promise<{ record: OfflineContentRecord; snapshot: OfflineConceptSnapshot } | null> {
  const record = await getOfflineContentByKey(buildOfflineKey("concept", slug), idbOverride);
  if (!record || record.snapshot.kind !== "concept") return null;
  return { record, snapshot: record.snapshot };
}

export async function getSavedDomainOffline(
  slug: string,
  idbOverride?: IDBFactory | null
): Promise<{ record: OfflineContentRecord; snapshot: OfflineDomainSnapshot } | null> {
  const record = await getOfflineContentByKey(buildOfflineKey("domain", slug), idbOverride);
  if (!record || record.snapshot.kind !== "domain") return null;
  return { record, snapshot: record.snapshot };
}

export async function getSavedResourceOffline(
  slug: string,
  idbOverride?: IDBFactory | null
): Promise<{ record: OfflineContentRecord; snapshot: OfflineResourceSnapshot } | null> {
  const record = await getOfflineContentByKey(buildOfflineKey("resource", slug), idbOverride);
  if (!record || record.snapshot.kind !== "resource") return null;
  return { record, snapshot: record.snapshot };
}

export async function listSavedOfflineMetadata(
  idbOverride?: IDBFactory | null
): Promise<OfflineContentMetadataRecord[]> {
  return listOfflineMetadata(idbOverride);
}

export async function removeSavedOfflineItem(
  entityType: OfflineEntityType,
  slug: string,
  idbOverride?: IDBFactory | null
): Promise<void> {
  await deleteOfflineContentByKey(buildOfflineKey(entityType, slug), idbOverride);
}

export async function clearAllOfflineData(idbOverride?: IDBFactory | null): Promise<void> {
  await clearAllOfflineStores(idbOverride);
}

export async function getOfflineStorageSummary(
  idbOverride?: IDBFactory | null
): Promise<OfflineStorageEstimate> {
  return estimateOfflineStorageSummary(idbOverride);
}

export async function loadOfflinePreferences(
  idbOverride?: IDBFactory | null
): Promise<OfflinePreferencesRecord> {
  return getOfflinePreferences(idbOverride);
}

export async function updateOfflinePreferences(
  freshnessWarningDays: number,
  showOfflineHints: boolean,
  idbOverride?: IDBFactory | null
): Promise<OfflinePreferencesRecord> {
  const next: OfflinePreferencesRecord = {
    key: "user_preferences",
    freshnessWarningDays,
    showOfflineHints,
    updatedAt: new Date().toISOString(),
  };
  await saveOfflinePreferences(next, idbOverride);
  return next;
}

/**
 * Checks freshness of an individual cached entry against live Supabase when online.
 * Distinguishes synchronized, stale (newer server revision/update), and unavailable
 * (unpublished/unverified) states cleanly without complex conflict writes.
 */
export async function checkAndSyncSavedItem(
  item: OfflineContentMetadataRecord,
  refreshIfStale = false,
  idbOverride?: IDBFactory | null
): Promise<OfflineContentMetadataRecord> {
  const nowIso = new Date().toISOString();

  if (item.entityType === "concept") {
    const remote = await knowledgeService.getConceptDetailBySlug(item.slug);
    if (!remote || !remote.publishedRevision || remote.concept.status !== "published") {
      const updatedMeta: OfflineContentMetadataRecord = {
        ...item,
        syncStatus: "unavailable",
        lastCheckedAt: nowIso,
      };
      await updateOfflineMetadataAndSync(
        updatedMeta,
        {
          key: item.key,
          entityKey: item.key,
          entityType: item.entityType,
          slug: item.slug,
          localVersion: item.versionLabel,
          serverVersion: null,
          syncStatus: "unavailable",
          lastAttemptAt: nowIso,
          lastSyncedAt: null,
          statusMessage: "Concept is no longer published or was removed on server.",
        },
        idbOverride
      );
      return updatedMeta;
    }

    const remoteVersion = `Rev #${String(remote.publishedRevision.revision_number)}`;
    const remoteUpdatedAt = remote.publishedRevision.published_at ?? remote.concept.updated_at;
    const isUpToDate = remoteVersion === item.versionLabel && remoteUpdatedAt === item.updatedAt;

    if (!isUpToDate && refreshIfStale) {
      const attached = await resourceService.listResourcesForConcept(remote.concept.id);
      return saveConceptForOffline(remote, attached, idbOverride);
    }

    const updatedMeta: OfflineContentMetadataRecord = {
      ...item,
      syncStatus: isUpToDate ? "synchronized" : "stale",
      lastCheckedAt: nowIso,
    };
    await updateOfflineMetadataAndSync(
      updatedMeta,
      {
        key: item.key,
        entityKey: item.key,
        entityType: item.entityType,
        slug: item.slug,
        localVersion: item.versionLabel,
        serverVersion: remoteVersion,
        syncStatus: updatedMeta.syncStatus,
        lastAttemptAt: nowIso,
        lastSyncedAt: isUpToDate ? nowIso : item.lastCheckedAt,
        statusMessage: isUpToDate
          ? "Cached snapshot matches latest published revision."
          : `Newer server revision (${remoteVersion}) available.`,
      },
      idbOverride
    );
    return updatedMeta;
  }

  if (item.entityType === "domain") {
    const remoteDomain = await knowledgeService.getDomainBySlug(item.slug);
    if (!remoteDomain || remoteDomain.status !== "published") {
      const updatedMeta: OfflineContentMetadataRecord = {
        ...item,
        syncStatus: "unavailable",
        lastCheckedAt: nowIso,
      };
      await updateOfflineMetadataAndSync(
        updatedMeta,
        {
          key: item.key,
          entityKey: item.key,
          entityType: item.entityType,
          slug: item.slug,
          localVersion: item.versionLabel,
          serverVersion: null,
          syncStatus: "unavailable",
          lastAttemptAt: nowIso,
          lastSyncedAt: null,
          statusMessage: "Domain is no longer published on server.",
        },
        idbOverride
      );
      return updatedMeta;
    }

    const isUpToDate = remoteDomain.updated_at === item.updatedAt;
    if (!isUpToDate && refreshIfStale) {
      const [treeRes, resourcesRes] = await Promise.all([
        knowledgeService.listConceptsForDomain(remoteDomain.id),
        resourceService.listResourcesForDomain(remoteDomain.id, { pageSize: 50 }),
      ]);
      return saveDomainForOffline(
        remoteDomain,
        treeRes.tree,
        treeRes.totalCount,
        resourcesRes.items,
        idbOverride
      );
    }

    const updatedMeta: OfflineContentMetadataRecord = {
      ...item,
      syncStatus: isUpToDate ? "synchronized" : "stale",
      lastCheckedAt: nowIso,
    };
    await updateOfflineMetadataAndSync(
      updatedMeta,
      {
        key: item.key,
        entityKey: item.key,
        entityType: item.entityType,
        slug: item.slug,
        localVersion: item.versionLabel,
        serverVersion: remoteDomain.updated_at,
        syncStatus: updatedMeta.syncStatus,
        lastAttemptAt: nowIso,
        lastSyncedAt: isUpToDate ? nowIso : item.lastCheckedAt,
        statusMessage: isUpToDate
          ? "Domain snapshot up to date."
          : "Domain hierarchy updated online.",
      },
      idbOverride
    );
    return updatedMeta;
  }

  // Verified resource
  const remoteResource = await resourceService.getVerifiedResourceBySlug(item.slug);
  if (!remoteResource || remoteResource.resource.status !== "verified") {
    const updatedMeta: OfflineContentMetadataRecord = {
      ...item,
      syncStatus: "unavailable",
      lastCheckedAt: nowIso,
    };
    await updateOfflineMetadataAndSync(
      updatedMeta,
      {
        key: item.key,
        entityKey: item.key,
        entityType: item.entityType,
        slug: item.slug,
        localVersion: item.versionLabel,
        serverVersion: null,
        syncStatus: "unavailable",
        lastAttemptAt: nowIso,
        lastSyncedAt: null,
        statusMessage: "Resource is no longer verified on server.",
      },
      idbOverride
    );
    return updatedMeta;
  }

  const isUpToDate = remoteResource.resource.updated_at === item.updatedAt;
  if (!isUpToDate && refreshIfStale) {
    return saveResourceForOffline(remoteResource, idbOverride);
  }

  const updatedMeta: OfflineContentMetadataRecord = {
    ...item,
    syncStatus: isUpToDate ? "synchronized" : "stale",
    lastCheckedAt: nowIso,
  };
  await updateOfflineMetadataAndSync(
    updatedMeta,
    {
      key: item.key,
      entityKey: item.key,
      entityType: item.entityType,
      slug: item.slug,
      localVersion: item.versionLabel,
      serverVersion: remoteResource.resource.updated_at,
      syncStatus: updatedMeta.syncStatus,
      lastAttemptAt: nowIso,
      lastSyncedAt: isUpToDate ? nowIso : item.lastCheckedAt,
      statusMessage: isUpToDate
        ? "Resource metadata matches verified server record."
        : "Updated resource metadata available online.",
    },
    idbOverride
  );
  return updatedMeta;
}
