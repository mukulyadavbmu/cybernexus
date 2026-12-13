import type { DomainRow, ResourceRow } from "@/lib/supabase";
import type { ConceptDetailData, ConceptTreeNode } from "@/modules/knowledge/types/knowledge.types";
import type {
  ConceptAttachedResource,
  ResourceDetailData,
} from "@/modules/resources/types/resource.types";

export type OfflineEntityType = "concept" | "domain" | "resource";

export type OfflineSyncStatus = "synchronized" | "stale" | "pending" | "unavailable";

export type PwaLifecycleStatus =
  "unsupported" | "registering" | "ready" | "update_available" | "error";

export interface OfflineConceptSnapshot {
  kind: "concept";
  detail: ConceptDetailData;
  attachedResources: ConceptAttachedResource[];
}

export interface OfflineDomainSnapshot {
  kind: "domain";
  domain: DomainRow;
  tree: ConceptTreeNode[];
  totalCount: number;
  verifiedResources: ResourceRow[];
}

export interface OfflineResourceSnapshot {
  kind: "resource";
  detail: ResourceDetailData;
}

export type OfflineEntitySnapshot =
  OfflineConceptSnapshot | OfflineDomainSnapshot | OfflineResourceSnapshot;

export interface OfflineContentRecord {
  key: string;
  schemaVersion: number;
  entityType: OfflineEntityType;
  entityId: string;
  slug: string;
  title: string;
  route: string;
  versionLabel: string;
  updatedAt: string;
  cachedAt: string;
  snapshot: OfflineEntitySnapshot;
}

export interface OfflineContentMetadataRecord {
  key: string;
  schemaVersion: number;
  entityType: OfflineEntityType;
  entityId: string;
  slug: string;
  title: string;
  summary: string;
  route: string;
  versionLabel: string;
  updatedAt: string;
  cachedAt: string;
  estimatedBytes: number;
  syncStatus: OfflineSyncStatus;
  lastCheckedAt: string | null;
}

export interface OfflinePreferencesRecord {
  key: "user_preferences";
  freshnessWarningDays: number;
  showOfflineHints: boolean;
  updatedAt: string;
}

export interface OfflineSyncMetadataRecord {
  key: string;
  entityKey: string;
  entityType: OfflineEntityType;
  slug: string;
  localVersion: string;
  serverVersion: string | null;
  syncStatus: OfflineSyncStatus;
  lastAttemptAt: string | null;
  lastSyncedAt: string | null;
  statusMessage: string;
}

export interface OfflineStorageEstimate {
  itemCount: number;
  estimatedCachedBytes: number;
  browserUsageBytes: number | null;
  browserQuotaBytes: number | null;
}
