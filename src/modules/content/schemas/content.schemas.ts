import { z } from "zod";
import { CONCEPT_DIFFICULTY_VALUES } from "@/modules/knowledge/schemas/knowledge.schemas";

export const REVISION_STATUS_VALUES = [
  "draft",
  "under_review",
  "verified",
  "published",
  "needs_updating",
  "rejected",
  "archived",
] as const;

export const ALLOWED_REVISION_TRANSITIONS: Record<
  (typeof REVISION_STATUS_VALUES)[number],
  readonly (typeof REVISION_STATUS_VALUES)[number][]
> = {
  draft: ["under_review", "archived"],
  under_review: ["verified", "rejected", "draft", "archived"],
  verified: ["published", "rejected", "needs_updating", "archived"],
  published: ["needs_updating", "archived"],
  needs_updating: ["under_review", "archived"],
  rejected: ["draft", "under_review", "archived"],
  archived: [],
};

export const revisionSectionSchema = z.object({
  id: z.string().trim().min(1),
  heading: z.string().trim().min(1, { error: "Section heading is required." }).max(160),
  bodyMarkdown: z.string().max(50_000).default(""),
  order: z.number().int().min(0).default(0),
});

export const revisionExampleSchema = z.object({
  title: z.string().trim().min(1, { error: "Example title is required." }).max(160),
  description: z.string().max(5_000).default(""),
  code: z.string().max(20_000).default(""),
  language: z.string().trim().max(40).default("text"),
});

export const learningObjectivesSchema = z.array(z.string().trim().min(1).max(300));

export const revisionContentInputSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, { error: "Revision title must be at least 2 characters." })
    .max(200, { error: "Revision title must be 200 characters or fewer." }),
  summary: z.string().trim().max(2_000).default(""),
  bodyMarkdown: z.string().max(100_000).default(""),
  sections: z.array(revisionSectionSchema).default([]),
  learningObjectives: learningObjectivesSchema.default([]),
  examples: z.array(revisionExampleSchema).default([]),
  difficulty: z.enum(CONCEPT_DIFFICULTY_VALUES).nullable().default(null),
  estimatedMinutes: z.number().int().min(0).max(100_000).nullable().default(null),
  changeSummary: z.string().trim().max(500).default(""),
});

export const createRevisionInputSchema = revisionContentInputSchema.extend({
  conceptId: z.uuid({ error: "Valid concept ID is required." }),
  basedOnRevisionId: z.uuid().nullable().optional(),
});

export const transitionWorkflowInputSchema = z.object({
  revisionId: z.uuid(),
  targetStatus: z.enum(REVISION_STATUS_VALUES),
  comment: z.string().trim().max(1000).default(""),
});

export const rollbackRevisionInputSchema = z.object({
  sourceRevisionId: z.uuid(),
  changeSummary: z.string().trim().max(500).default(""),
});

export type RevisionSection = z.infer<typeof revisionSectionSchema>;
export type RevisionExample = z.infer<typeof revisionExampleSchema>;
export type RevisionContentInput = z.infer<typeof revisionContentInputSchema>;
export type CreateRevisionInput = z.infer<typeof createRevisionInputSchema>;
export type TransitionWorkflowInput = z.infer<typeof transitionWorkflowInputSchema>;
export type RollbackRevisionInput = z.infer<typeof rollbackRevisionInputSchema>;
