import {
  getSupabaseClient,
  requireSupabaseClient,
  type ConceptRevisionRow,
  type Json,
  type RevisionWorkflowEventRow,
  type TypedSupabaseClient,
} from "@/lib/supabase";
import {
  createRevisionInputSchema,
  learningObjectivesSchema,
  revisionContentInputSchema,
  revisionExampleSchema,
  revisionSectionSchema,
  rollbackRevisionInputSchema,
  transitionWorkflowInputSchema,
  type CreateRevisionInput,
  type RevisionContentInput,
  type RevisionSection,
  type RollbackRevisionInput,
  type TransitionWorkflowInput,
} from "@/modules/content/schemas/content.schemas";
import type {
  FieldDiff,
  LineDiffSegment,
  ParsedConceptRevision,
  ReviewQueueItem,
  RevisionDiffResult,
} from "@/modules/content/types/content.types";
import { z } from "zod";

const sectionsArraySchema = z.array(revisionSectionSchema);
const examplesArraySchema = z.array(revisionExampleSchema);

/**
 * Safely parses JSONB revision fields into typed structured content.
 */
export function parseConceptRevision(revision: ConceptRevisionRow): ParsedConceptRevision {
  const sectionsParsed = sectionsArraySchema.safeParse(revision.sections);
  const objectivesParsed = learningObjectivesSchema.safeParse(revision.learning_objectives);
  const examplesParsed = examplesArraySchema.safeParse(revision.examples);

  const sections: RevisionSection[] = sectionsParsed.success
    ? [...sectionsParsed.data].sort((a, b) => a.order - b.order)
    : [];

  return {
    raw: revision,
    sections,
    learningObjectives: objectivesParsed.success ? objectivesParsed.data : [],
    examples: examplesParsed.success ? examplesParsed.data : [],
  };
}

/**
 * Computes line-level differences between two revision texts using LCS alignment.
 */
export function computeLineDiff(beforeText: string, afterText: string): LineDiffSegment[] {
  const a = beforeText.replace(/\r\n/g, "\n").split("\n");
  const b = afterText.replace(/\r\n/g, "\n").split("\n");

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i -= 1) {
    const row = dp[i];
    const nextRow = dp[i + 1];
    if (!row || !nextRow) continue;
    for (let j = n - 1; j >= 0; j -= 1) {
      if (a[i] === b[j]) {
        row[j] = 1 + (nextRow[j + 1] ?? 0);
      } else {
        row[j] = Math.max(nextRow[j] ?? 0, row[j + 1] ?? 0);
      }
    }
  }

  const segments: LineDiffSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      segments.push({ type: "unchanged", line: a[i] ?? "" });
      i += 1;
      j += 1;
    } else if ((dp[i + 1]?.[j] ?? 0) >= (dp[i]?.[j + 1] ?? 0)) {
      segments.push({ type: "removed", line: a[i] ?? "" });
      i += 1;
    } else {
      segments.push({ type: "added", line: b[j] ?? "" });
      j += 1;
    }
  }

  while (i < m) {
    segments.push({ type: "removed", line: a[i] ?? "" });
    i += 1;
  }
  while (j < n) {
    segments.push({ type: "added", line: b[j] ?? "" });
    j += 1;
  }

  return segments;
}

/**
 * Produces a comparison structure between two immutable revisions.
 */
export function computeRevisionDiff(
  baseRevision: ConceptRevisionRow,
  targetRevision: ConceptRevisionRow
): RevisionDiffResult {
  const parsedBase = parseConceptRevision(baseRevision);
  const parsedTarget = parseConceptRevision(targetRevision);

  const rawFields: Array<{ field: string; label: string; before: string; after: string }> = [
    { field: "title", label: "Title", before: baseRevision.title, after: targetRevision.title },
    {
      field: "summary",
      label: "Summary",
      before: baseRevision.summary,
      after: targetRevision.summary,
    },
    {
      field: "difficulty",
      label: "Difficulty",
      before: baseRevision.difficulty ?? "Unset",
      after: targetRevision.difficulty ?? "Unset",
    },
    {
      field: "estimated_minutes",
      label: "Estimated Minutes",
      before:
        baseRevision.estimated_minutes !== null ? String(baseRevision.estimated_minutes) : "Unset",
      after:
        targetRevision.estimated_minutes !== null
          ? String(targetRevision.estimated_minutes)
          : "Unset",
    },
    {
      field: "learning_objectives",
      label: "Learning Objectives",
      before: parsedBase.learningObjectives.join("\n"),
      after: parsedTarget.learningObjectives.join("\n"),
    },
    {
      field: "sections",
      label: "Structured Sections",
      before: parsedBase.sections.map((s) => `${s.heading}: ${s.bodyMarkdown}`).join("\n\n"),
      after: parsedTarget.sections.map((s) => `${s.heading}: ${s.bodyMarkdown}`).join("\n\n"),
    },
    {
      field: "examples",
      label: "Examples",
      before: parsedBase.examples.map((e) => `${e.title} (${e.language})`).join("\n"),
      after: parsedTarget.examples.map((e) => `${e.title} (${e.language})`).join("\n"),
    },
  ];

  const fieldDiffs: FieldDiff[] = rawFields.map((entry) => ({
    ...entry,
    changed: entry.before !== entry.after,
  }));

  const bodyLineDiffs = computeLineDiff(baseRevision.body_markdown, targetRevision.body_markdown);
  const bodyChanged = bodyLineDiffs.some((seg) => seg.type !== "unchanged");

  return {
    baseRevision,
    targetRevision,
    fieldDiffs,
    bodyLineDiffs,
    hasChanges: bodyChanged || fieldDiffs.some((f) => f.changed),
  };
}

export interface ContentService {
  listRevisionsForConcept: (conceptId: string) => Promise<ConceptRevisionRow[]>;
  listWorkflowEventsForConcept: (conceptId: string) => Promise<RevisionWorkflowEventRow[]>;
  listGovernanceQueue: () => Promise<ReviewQueueItem[]>;
  createRevision: (input: CreateRevisionInput) => Promise<ConceptRevisionRow>;
  updateDraftRevision: (
    revisionId: string,
    input: RevisionContentInput
  ) => Promise<ConceptRevisionRow>;
  transitionRevisionStatus: (input: TransitionWorkflowInput) => Promise<ConceptRevisionRow>;
  publishRevision: (revisionId: string, comment?: string) => Promise<ConceptRevisionRow>;
  rollbackRevision: (input: RollbackRevisionInput) => Promise<ConceptRevisionRow>;
}

export function createContentService(
  getClient: () => TypedSupabaseClient | null = getSupabaseClient
): ContentService {
  const requireClient = (): TypedSupabaseClient => {
    const client = getClient();
    return client ?? requireSupabaseClient();
  };

  return {
    async listRevisionsForConcept(conceptId: string): Promise<ConceptRevisionRow[]> {
      const client = requireClient();
      const { data, error } = await client
        .from("concept_revisions")
        .select("*")
        .eq("concept_id", conceptId)
        .order("revision_number", { ascending: false });

      if (error) {
        throw new Error(error.message || "Failed to load concept revisions.");
      }
      return data;
    },

    async listWorkflowEventsForConcept(conceptId: string): Promise<RevisionWorkflowEventRow[]> {
      const client = requireClient();
      const { data, error } = await client
        .from("revision_workflow_events")
        .select("*")
        .eq("concept_id", conceptId)
        .order("created_at", { ascending: false });

      if (error) {
        throw new Error(error.message || "Failed to load workflow events.");
      }
      return data;
    },

    async listGovernanceQueue(): Promise<ReviewQueueItem[]> {
      const client = requireClient();
      const { data: revisions, error } = await client
        .from("concept_revisions")
        .select("*")
        .in("status", ["draft", "under_review", "verified", "needs_updating", "rejected"])
        .order("created_at", { ascending: false })
        .limit(100);

      if (error) {
        throw new Error(error.message || "Failed to load governance review queue.");
      }

      const conceptIds = [...new Set(revisions.map((rev) => rev.concept_id))];
      const conceptMap = new Map<
        string,
        { id: string; slug: string; name: string; status: string }
      >();

      if (conceptIds.length > 0) {
        const { data: concepts } = await client
          .from("concepts")
          .select("id, slug, name, status")
          .in("id", conceptIds);
        for (const c of concepts ?? []) {
          conceptMap.set(c.id, c);
        }
      }

      return revisions.map((revision) => ({
        revision,
        concept: conceptMap.get(revision.concept_id) ?? null,
      }));
    },

    async createRevision(input: CreateRevisionInput): Promise<ConceptRevisionRow> {
      const parsed = createRevisionInputSchema.parse(input);
      const client = requireClient();
      const { data, error } = await client.rpc("create_concept_revision", {
        p_concept_id: parsed.conceptId,
        p_title: parsed.title,
        p_summary: parsed.summary,
        p_body_markdown: parsed.bodyMarkdown,
        p_sections: parsed.sections as unknown as Json,
        p_learning_objectives: parsed.learningObjectives as unknown as Json,
        p_examples: parsed.examples as unknown as Json,
        p_difficulty: parsed.difficulty ?? undefined,
        p_estimated_minutes: parsed.estimatedMinutes ?? undefined,
        p_change_summary: parsed.changeSummary,
        p_based_on_revision_id: parsed.basedOnRevisionId ?? undefined,
      });

      if (error) {
        throw new Error(error.message || "Failed to create draft revision.");
      }
      return data;
    },

    async updateDraftRevision(
      revisionId: string,
      input: RevisionContentInput
    ): Promise<ConceptRevisionRow> {
      const parsed = revisionContentInputSchema.parse(input);
      const client = requireClient();
      const { data, error } = await client
        .from("concept_revisions")
        .update({
          title: parsed.title,
          summary: parsed.summary,
          body_markdown: parsed.bodyMarkdown,
          sections: parsed.sections,
          learning_objectives: parsed.learningObjectives,
          examples: parsed.examples,
          difficulty: parsed.difficulty,
          estimated_minutes: parsed.estimatedMinutes,
          change_summary: parsed.changeSummary,
        })
        .eq("id", revisionId)
        .select("*")
        .single();

      if (error) {
        throw new Error(error.message || "Failed to update draft revision.");
      }
      return data;
    },

    async transitionRevisionStatus(input: TransitionWorkflowInput): Promise<ConceptRevisionRow> {
      const parsed = transitionWorkflowInputSchema.parse(input);
      const client = requireClient();
      const { data, error } = await client.rpc("transition_revision_status", {
        p_revision_id: parsed.revisionId,
        p_target_status: parsed.targetStatus,
        p_comment: parsed.comment,
      });

      if (error) {
        throw new Error(error.message || "Failed to transition revision status.");
      }
      return data;
    },

    async publishRevision(revisionId: string, comment = ""): Promise<ConceptRevisionRow> {
      const client = requireClient();
      const { data, error } = await client.rpc("publish_concept_revision", {
        p_revision_id: revisionId,
        p_comment: comment,
      });

      if (error) {
        throw new Error(error.message || "Failed to publish revision.");
      }
      return data;
    },

    async rollbackRevision(input: RollbackRevisionInput): Promise<ConceptRevisionRow> {
      const parsed = rollbackRevisionInputSchema.parse(input);
      const client = requireClient();
      const { data, error } = await client.rpc("rollback_concept_revision", {
        p_source_revision_id: parsed.sourceRevisionId,
        p_change_summary: parsed.changeSummary,
      });

      if (error) {
        throw new Error(error.message || "Failed to create rollback draft.");
      }
      return data;
    },
  };
}

export const contentService: ContentService = createContentService();
