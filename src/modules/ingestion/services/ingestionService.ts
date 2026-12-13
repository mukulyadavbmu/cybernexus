import {
  getSupabaseClient,
  requireSupabaseClient,
  type IngestionItemRow,
  type IngestionJobEventRow,
  type IngestionJobRow,
  type Json,
  type TypedSupabaseClient,
} from "@/lib/supabase";
import { urlSubmissionFormSchema } from "@/modules/ingestion/schemas/ingestion.schemas";
import type {
  AdminActivitySummary,
  IngestionBatchPublishFailure,
  IngestionBatchPublishResult,
  IngestionDestinationMode,
  IngestionDuplicateCandidate,
  IngestionItemWorkflowStatus,
  IngestionJobTargetType,
  IngestionJobWithItems,
  IngestionSourceType,
  StagedBatchRowPreview,
} from "@/modules/ingestion/types/ingestion.types";
import { parseDuplicateCandidatesJson } from "@/modules/ingestion/utilities/duplicateDetector";

export interface SubmitIngestionJobPayload {
  sourceType: IngestionSourceType;
  targetEntityType: IngestionJobTargetType;
  sourceName: string;
  sourceMimeType?: string | null;
  sourceSizeBytes?: number | null;
  sourceChecksumSha256?: string | null;
  submittedUrl?: string | null;
  aiProviderLabel?: string | null;
  items: Json[];
}

export interface ListIngestionItemsFilter {
  jobId?: string;
  workflowStatus?: IngestionItemWorkflowStatus | "all" | "pending_or_failed";
  sourceType?: IngestionSourceType | "all";
}

function mapIngestionError(message: string, fallback: string): Error {
  const normalized = message.trim();
  if (/administrator role required|42501|insufficient_privilege/i.test(normalized)) {
    return new Error("Administrator privileges are required for ingestion operations.");
  }
  if (/ssrf|external http/i.test(normalized)) {
    return new Error("Submitted URL rejected by external SSRF security validation.");
  }
  if (/duplicate candidate detected/i.test(normalized)) {
    return new Error(normalized);
  }
  return new Error(normalized || fallback);
}

function parseJsonObject(val: unknown): Record<string, unknown> | null {
  if (!val || typeof val !== "object" || Array.isArray(val)) {
    return null;
  }
  return val as Record<string, unknown>;
}

function parseNumberField(obj: Record<string, unknown>, key: string): number {
  const val = obj[key];
  return typeof val === "number" && Number.isFinite(val) ? val : 0;
}

export function createIngestionService(clientOverride?: TypedSupabaseClient | null) {
  function requireClient(): TypedSupabaseClient {
    return clientOverride ?? requireSupabaseClient();
  }

  function optionalClient(): TypedSupabaseClient | null {
    return clientOverride ?? getSupabaseClient();
  }

  return {
    async getAdminActivitySummary(): Promise<AdminActivitySummary | null> {
      const client = optionalClient();
      if (!client) return null;

      const { data, error } = await client.rpc("get_admin_activity_summary");
      if (error) {
        throw mapIngestionError(error.message, "Failed to load admin summary metrics.");
      }

      const obj = parseJsonObject(data);
      if (!obj) return null;

      return {
        domains_published: parseNumberField(obj, "domains_published"),
        concepts_published: parseNumberField(obj, "concepts_published"),
        concepts_draft: parseNumberField(obj, "concepts_draft"),
        revisions_pending: parseNumberField(obj, "revisions_pending"),
        resources_verified: parseNumberField(obj, "resources_verified"),
        resources_unverified: parseNumberField(obj, "resources_unverified"),
        ingestion_jobs_total: parseNumberField(obj, "ingestion_jobs_total"),
        ingestion_items_awaiting_review: parseNumberField(obj, "ingestion_items_awaiting_review"),
        ingestion_items_approved: parseNumberField(obj, "ingestion_items_approved"),
        ingestion_items_rejected: parseNumberField(obj, "ingestion_items_rejected"),
        ingestion_items_failed: parseNumberField(obj, "ingestion_items_failed"),
        ingestion_items_published: parseNumberField(obj, "ingestion_items_published"),
      };
    },

    async listJobs(limit = 50): Promise<IngestionJobRow[]> {
      const client = requireClient();
      const { data, error } = await client
        .from("ingestion_jobs")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);

      if (error) {
        throw mapIngestionError(error.message, "Failed to load ingestion jobs.");
      }
      return data;
    },

    async listItems(filter: ListIngestionItemsFilter = {}): Promise<IngestionItemRow[]> {
      const client = requireClient();
      let query = client
        .from("ingestion_items")
        .select("*")
        .order("created_at", { ascending: false })
        .order("row_index", { ascending: true })
        .limit(250);

      if (filter.jobId) {
        query = query.eq("job_id", filter.jobId);
      }

      if (filter.sourceType && filter.sourceType !== "all") {
        query = query.eq("source_type", filter.sourceType);
      }

      if (filter.workflowStatus === "pending_or_failed") {
        query = query.in("workflow_status", ["awaiting_review", "approved", "rejected", "failed"]);
      } else if (filter.workflowStatus && filter.workflowStatus !== "all") {
        query = query.eq("workflow_status", filter.workflowStatus);
      }

      const { data, error } = await query;
      if (error) {
        throw mapIngestionError(error.message, "Failed to load staged ingestion items.");
      }
      return data;
    },

    async listJobEvents(jobId: string): Promise<IngestionJobEventRow[]> {
      const client = requireClient();
      const { data, error } = await client
        .from("ingestion_job_events")
        .select("*")
        .eq("job_id", jobId)
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        throw mapIngestionError(error.message, "Failed to load ingestion job events.");
      }
      return data;
    },

    async checkDuplicatesForPreview(
      rows: StagedBatchRowPreview[]
    ): Promise<Map<number, IngestionDuplicateCandidate[]>> {
      const client = requireClient();
      const rpcItems: Json[] = rows.map((row) => ({
        row_index: row.rowIndex,
        target_type: row.targetType,
        slug: row.slug,
        name: row.titlePreview,
        title: row.titlePreview,
        url: row.submittedUrl,
        ...row.normalizedPayload,
      }));

      const { data, error } = await client.rpc("check_ingestion_duplicates", {
        p_items: rpcItems,
      });

      if (error) {
        throw mapIngestionError(error.message, "Failed to verify duplicate candidates.");
      }

      const resultMap = new Map<number, IngestionDuplicateCandidate[]>();
      if (Array.isArray(data)) {
        for (const entry of data) {
          const obj = parseJsonObject(entry);
          if (!obj) continue;
          const idx = typeof obj.row_index === "number" ? obj.row_index : -1;
          if (idx < 0) continue;
          const candidates = parseDuplicateCandidatesJson(obj.duplicates as Json | undefined);
          resultMap.set(idx, candidates);
        }
      }
      return resultMap;
    },

    async submitIngestionJob(payload: SubmitIngestionJobPayload): Promise<IngestionJobWithItems> {
      const client = requireClient();
      const { data, error } = await client.rpc("submit_ingestion_job", {
        p_source_type: payload.sourceType,
        p_target_entity_type: payload.targetEntityType,
        p_source_name: payload.sourceName,
        p_source_mime_type: payload.sourceMimeType ?? undefined,
        p_source_size_bytes: payload.sourceSizeBytes ?? undefined,
        p_source_checksum_sha256: payload.sourceChecksumSha256 ?? undefined,
        p_submitted_url: payload.submittedUrl ?? undefined,
        p_ai_provider_label: payload.aiProviderLabel ?? undefined,
        p_items: payload.items,
      });

      if (error) {
        throw mapIngestionError(error.message, "Failed to submit ingestion job.");
      }

      const obj = parseJsonObject(data);
      const job = obj?.job as IngestionJobRow | undefined;
      const items = Array.isArray(obj?.items) ? (obj.items as IngestionItemRow[]) : [];

      if (!job) {
        throw new Error("Unexpected response from submit_ingestion_job RPC.");
      }

      return { job, items };
    },

    async submitControlledUrl(input: unknown): Promise<IngestionJobWithItems> {
      const parsed = urlSubmissionFormSchema.parse(input);
      const conceptSlugs = parsed.conceptSlugsRaw
        .split(/[,|;]/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0);

      let hostLabel = "url-submission";
      try {
        hostLabel = new URL(parsed.url).hostname;
      } catch {
        hostLabel = "url-submission";
      }

      const itemPayload: Record<string, Json> = {
        target_type: "resource",
        title: parsed.title,
        slug: parsed.slug,
        url: parsed.url,
        resource_type_key: parsed.resourceTypeKey,
        description: parsed.description,
        publisher: parsed.publisher || null,
        author: parsed.author || null,
        access_type: parsed.accessType,
        difficulty: parsed.difficulty,
        concept_slugs: conceptSlugs,
      };

      return this.submitIngestionJob({
        sourceType: parsed.isAiAssisted ? "ai_generated" : "url_submission",
        targetEntityType: "resource",
        sourceName: hostLabel,
        submittedUrl: parsed.url,
        aiProviderLabel: parsed.isAiAssisted
          ? parsed.aiProviderLabel.trim() || "manual-ai-paste"
          : null,
        items: [itemPayload],
      });
    },

    async reviewItems(
      itemIds: string[],
      decision: "approved" | "rejected" | "awaiting_review",
      reviewNotes = ""
    ): Promise<IngestionItemRow[]> {
      const client = requireClient();
      const { data, error } = await client.rpc("review_ingestion_items", {
        p_item_ids: itemIds,
        p_decision: decision,
        p_review_notes: reviewNotes,
      });

      if (error) {
        throw mapIngestionError(error.message, "Failed to update staged item review status.");
      }
      return data;
    },

    async publishApprovedItems(
      itemIds: string[],
      destinationMode: IngestionDestinationMode = "published",
      ignoreDuplicates = false
    ): Promise<IngestionBatchPublishResult> {
      const client = requireClient();
      const { data, error } = await client.rpc("publish_ingestion_items", {
        p_item_ids: itemIds,
        p_destination_mode: destinationMode,
        p_ignore_duplicates: ignoreDuplicates,
      });

      if (error) {
        throw mapIngestionError(error.message, "Failed to publish approved ingestion items.");
      }

      const obj = parseJsonObject(data);
      const rawSucceeded = Array.isArray(obj?.succeeded_ids) ? obj.succeeded_ids : [];
      const succeededIds = rawSucceeded.filter((id): id is string => typeof id === "string");

      const rawFailed = Array.isArray(obj?.failed_items) ? obj.failed_items : [];
      const failedItems: IngestionBatchPublishFailure[] = [];
      for (const entry of rawFailed) {
        const failObj = parseJsonObject(entry);
        if (!failObj) continue;
        failedItems.push({
          id: typeof failObj.id === "string" ? failObj.id : "",
          title: typeof failObj.title === "string" ? failObj.title : "Staged Item",
          error: typeof failObj.error === "string" ? failObj.error : "Publication failed.",
        });
      }

      const items = Array.isArray(obj?.items) ? (obj.items as IngestionItemRow[]) : [];
      return { succeededIds, failedItems, items };
    },
  };
}

export const ingestionService = createIngestionService();
