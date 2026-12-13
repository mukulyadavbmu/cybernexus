import type { Json } from "@/lib/supabase";
import type {
  IngestionDuplicateCandidate,
  StagedBatchRowPreview,
} from "@/modules/ingestion/types/ingestion.types";
import { normalizeCanonicalUrl } from "@/modules/resources/utilities/urlSecurity";

/**
 * Pure client-side duplicate detector across staged batch rows so administrators see
 * within-batch collisions immediately during JSON/CSV upload preview before contacting DB.
 */
export function detectWithinBatchDuplicates(
  rows: StagedBatchRowPreview[]
): StagedBatchRowPreview[] {
  const seenConceptsBySlug = new Map<string, number>();
  const seenConceptsByTitle = new Map<string, number>();
  const seenResourcesBySlug = new Map<string, number>();
  const seenResourcesByUrl = new Map<string, number>();
  const seenResourcesByTitle = new Map<string, number>();

  return rows.map((row) => {
    const dups: IngestionDuplicateCandidate[] = [...row.duplicateCandidates];
    const normTitle = row.titlePreview.trim().toLowerCase();

    if (row.targetType === "concept") {
      if (row.slug) {
        const prior = seenConceptsBySlug.get(row.slug);
        if (prior !== undefined) {
          dups.push({
            source: "batch_row",
            entity_id: null,
            slug: row.slug,
            label: `Row #${String(prior + 1)} (same slug)`,
            status: "staged_in_batch",
            match_reason: "within_batch_slug",
          });
        } else {
          seenConceptsBySlug.set(row.slug, row.rowIndex);
        }
      }
      if (normTitle.length >= 2) {
        const prior = seenConceptsByTitle.get(normTitle);
        if (prior !== undefined) {
          dups.push({
            source: "batch_row",
            entity_id: null,
            slug: row.slug,
            label: `Row #${String(prior + 1)} (same concept name)`,
            status: "staged_in_batch",
            match_reason: "within_batch_title",
          });
        } else {
          seenConceptsByTitle.set(normTitle, row.rowIndex);
        }
      }
    } else {
      if (row.slug) {
        const prior = seenResourcesBySlug.get(row.slug);
        if (prior !== undefined) {
          dups.push({
            source: "batch_row",
            entity_id: null,
            slug: row.slug,
            label: `Row #${String(prior + 1)} (same slug)`,
            status: "staged_in_batch",
            match_reason: "within_batch_slug",
          });
        } else {
          seenResourcesBySlug.set(row.slug, row.rowIndex);
        }
      }

      if (row.submittedUrl) {
        const canUrl = normalizeCanonicalUrl(row.submittedUrl);
        if (canUrl) {
          const prior = seenResourcesByUrl.get(canUrl);
          if (prior !== undefined) {
            dups.push({
              source: "batch_row",
              entity_id: null,
              slug: row.slug,
              label: `Row #${String(prior + 1)} (same canonical URL)`,
              status: "staged_in_batch",
              match_reason: "within_batch_url",
            });
          } else {
            seenResourcesByUrl.set(canUrl, row.rowIndex);
          }
        }
      }

      if (normTitle.length >= 2) {
        const prior = seenResourcesByTitle.get(normTitle);
        if (prior !== undefined) {
          dups.push({
            source: "batch_row",
            entity_id: null,
            slug: row.slug,
            label: `Row #${String(prior + 1)} (same resource title)`,
            status: "staged_in_batch",
            match_reason: "within_batch_title",
          });
        } else {
          seenResourcesByTitle.set(normTitle, row.rowIndex);
        }
      }
    }

    return {
      ...row,
      duplicateCandidates: dups,
    };
  });
}

/**
 * Parses `duplicate_candidates` JSONB safely into typed duplicate candidate records.
 */
export function parseDuplicateCandidatesJson(raw: Json | undefined): IngestionDuplicateCandidate[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const out: IngestionDuplicateCandidate[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const label = typeof obj.label === "string" ? obj.label : "Potential duplicate";
    const status = typeof obj.status === "string" ? obj.status : "unknown";
    const matchReason = typeof obj.match_reason === "string" ? obj.match_reason : "match";
    const sourceRaw = obj.source;
    const source: IngestionDuplicateCandidate["source"] =
      sourceRaw === "canonical_concept" ||
      sourceRaw === "concept_alias" ||
      sourceRaw === "canonical_resource" ||
      sourceRaw === "batch_row"
        ? sourceRaw
        : "canonical_resource";

    out.push({
      source,
      entity_id: typeof obj.entity_id === "string" ? obj.entity_id : null,
      slug: typeof obj.slug === "string" ? obj.slug : null,
      label,
      canonical_id: typeof obj.canonical_id === "string" ? obj.canonical_id : null,
      status,
      match_reason: matchReason,
    });
  }
  return out;
}
