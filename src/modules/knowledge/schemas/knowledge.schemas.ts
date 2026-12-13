import { z } from "zod";

export const DOMAIN_STATUS_VALUES = ["draft", "published", "archived"] as const;
export const CONCEPT_STATUS_VALUES = [
  "draft",
  "under_review",
  "verified",
  "published",
  "needs_updating",
  "archived",
] as const;
export const CONCEPT_DIFFICULTY_VALUES = [
  "beginner",
  "intermediate",
  "advanced",
  "research",
] as const;
export const ALIAS_TYPE_VALUES = [
  "acronym",
  "abbreviation",
  "synonym",
  "former_name",
  "common_term",
] as const;
export const RELATIONSHIP_TYPE_VALUES = [
  "prerequisite",
  "related_to",
  "parent_context",
  "part_of",
  "implements",
  "depends_on",
  "alternative_to",
  "extends",
] as const;

export const RELATIONSHIP_LABELS: Record<(typeof RELATIONSHIP_TYPE_VALUES)[number], string> = {
  prerequisite: "Prerequisite",
  related_to: "Related Concept",
  parent_context: "Parent / Context",
  part_of: "Part Of",
  implements: "Implements",
  depends_on: "Depends On",
  alternative_to: "Alternative To",
  extends: "Extends",
};

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const canonicalIdRegex = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{1,99}$/;

export const domainInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, { error: "Domain name must be at least 2 characters." })
    .max(120, { error: "Domain name must be 120 characters or fewer." }),
  slug: z
    .string()
    .trim()
    .regex(slugRegex, { error: "Slug must be lowercase letters, numbers, and hyphens." }),
  description: z.string().trim().max(2000).default(""),
  icon: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  displayOrder: z.number().int().min(0).default(0),
  status: z.enum(DOMAIN_STATUS_VALUES).default("draft"),
});

export const conceptInputSchema = z.object({
  canonicalId: z.string().trim().regex(canonicalIdRegex, {
    error: "Canonical ID must be 2–100 alphanumeric, dot, underscore, colon, or hyphen characters.",
  }),
  slug: z
    .string()
    .trim()
    .regex(slugRegex, { error: "Slug must be lowercase letters, numbers, and hyphens." }),
  name: z
    .string()
    .trim()
    .min(2, { error: "Concept name must be at least 2 characters." })
    .max(160, { error: "Concept name must be 160 characters or fewer." }),
  shortDescription: z.string().trim().max(1000).default(""),
  parentConceptId: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : null)),
  primaryDomainId: z.uuid({ error: "Select a valid primary domain." }),
  difficulty: z.enum(CONCEPT_DIFFICULTY_VALUES).nullable().default(null),
  estimatedMinutes: z.number().int().min(0).max(100_000).nullable().default(null),
  status: z.enum(CONCEPT_STATUS_VALUES).default("draft"),
});

export const aliasInputSchema = z.object({
  conceptId: z.uuid({ error: "Valid concept ID is required." }),
  alias: z
    .string()
    .trim()
    .min(1, { error: "Alias is required." })
    .max(120, { error: "Alias must be 120 characters or fewer." }),
  aliasType: z.enum(ALIAS_TYPE_VALUES).default("synonym"),
});

export const relationshipInputSchema = z
  .object({
    sourceConceptId: z.uuid({ error: "Select a valid source concept." }),
    targetConceptId: z.uuid({ error: "Select a valid target concept." }),
    relationshipType: z.enum(RELATIONSHIP_TYPE_VALUES),
    description: z.string().trim().max(500).default(""),
  })
  .refine((data) => data.sourceConceptId !== data.targetConceptId, {
    path: ["targetConceptId"],
    error: "A concept cannot have a relationship with itself.",
  });

export type DomainInput = z.infer<typeof domainInputSchema>;
export type ConceptInput = z.infer<typeof conceptInputSchema>;
export type AliasInput = z.infer<typeof aliasInputSchema>;
export type RelationshipInput = z.infer<typeof relationshipInputSchema>;
