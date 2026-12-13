import type { IngestionItemRow, IngestionJobEventRow, IngestionJobRow, Json } from "@/lib/supabase";

export type IngestionSourceType =
  "manual" | "json_import" | "csv_import" | "url_submission" | "ai_generated";

export type IngestionTargetType = "concept" | "resource";
export type IngestionJobTargetType = "concept" | "resource" | "mixed";

export type IngestionItemWorkflowStatus =
  "submitted" | "validating" | "awaiting_review" | "approved" | "rejected" | "published" | "failed";

export type IngestionJobStatus =
  | "submitted"
  | "validating"
  | "awaiting_review"
  | "partially_approved"
  | "completed"
  | "partial_success"
  | "failed"
  | "rejected"
  | "archived";

export type IngestionDestinationMode = "draft_only" | "published";

export interface IngestionDuplicateCandidate {
  source: "canonical_concept" | "concept_alias" | "canonical_resource" | "batch_row";
  entity_id: string | null;
  slug: string | null;
  label: string;
  canonical_id?: string | null;
  status: string;
  match_reason: string;
}

export interface StagedBatchRowPreview {
  rowIndex: number;
  targetType: IngestionTargetType;
  titlePreview: string;
  slug: string;
  submittedUrl: string | null;
  rawPayload: Record<string, Json>;
  normalizedPayload: Record<string, Json>;
  validationErrors: string[];
  duplicateCandidates: IngestionDuplicateCandidate[];
  isValid: boolean;
}

export interface IngestionJobWithItems {
  job: IngestionJobRow;
  items: IngestionItemRow[];
}

export interface IngestionBatchPublishFailure {
  id: string;
  title: string;
  error: string;
}

export interface IngestionBatchPublishResult {
  succeededIds: string[];
  failedItems: IngestionBatchPublishFailure[];
  items: IngestionItemRow[];
}

export interface AdminActivitySummary {
  domains_published: number;
  concepts_published: number;
  concepts_draft: number;
  revisions_pending: number;
  resources_verified: number;
  resources_unverified: number;
  ingestion_jobs_total: number;
  ingestion_items_awaiting_review: number;
  ingestion_items_approved: number;
  ingestion_items_rejected: number;
  ingestion_items_failed: number;
  ingestion_items_published: number;
}

export type IngestionJobEventRecord = IngestionJobEventRow;
export type IngestionJobRecord = IngestionJobRow;
export type IngestionItemRecord = IngestionItemRow;
