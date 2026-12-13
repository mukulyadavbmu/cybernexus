import { z } from "zod";
import { CONCEPT_DIFFICULTY_VALUES } from "@/modules/knowledge/schemas/knowledge.schemas";
import {
  RESOURCE_ACCESS_TYPE_VALUES,
  RESOURCE_DIFFICULTY_VALUES,
} from "@/modules/resources/schemas/resource.schemas";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";

export const INGESTION_SOURCE_TYPE_VALUES = [
  "manual",
  "json_import",
  "csv_import",
  "url_submission",
  "ai_generated",
] as const;

export const INGESTION_TARGET_TYPE_VALUES = ["concept", "resource"] as const;

export const INGESTION_ITEM_STATUS_VALUES = [
  "submitted",
  "validating",
  "awaiting_review",
  "approved",
  "rejected",
  "published",
  "failed",
] as const;

export const INGESTION_JOB_STATUS_VALUES = [
  "submitted",
  "validating",
  "awaiting_review",
  "partially_approved",
  "completed",
  "partial_success",
  "failed",
  "rejected",
  "archived",
] as const;

export const INGESTION_MAX_FILE_BYTES = 2 * 1024 * 1024;
export const INGESTION_MAX_BATCH_ITEMS = 250;

export const INGESTION_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const INGESTION_SOURCE_LABELS: Record<
  (typeof INGESTION_SOURCE_TYPE_VALUES)[number],
  string
> = {
  manual: "Manual Entry",
  json_import: "JSON Import",
  csv_import: "CSV Import",
  url_submission: "URL Submission",
  ai_generated: "AI-Generated Draft",
};

export const INGESTION_STATUS_LABELS: Record<
  (typeof INGESTION_ITEM_STATUS_VALUES)[number],
  string
> = {
  submitted: "Submitted",
  validating: "Validating",
  awaiting_review: "Awaiting Review",
  approved: "Approved",
  rejected: "Rejected",
  published: "Published",
  failed: "Failed",
};

export const INGESTION_JOB_STATUS_LABELS: Record<
  (typeof INGESTION_JOB_STATUS_VALUES)[number],
  string
> = {
  submitted: "Submitted",
  validating: "Validating",
  awaiting_review: "Awaiting Review",
  partially_approved: "Partially Approved",
  completed: "Completed",
  partial_success: "Partial Success",
  failed: "Failed",
  rejected: "Rejected",
  archived: "Archived",
};

const safeExternalUrlSchema = z
  .string()
  .trim()
  .min(1, { error: "Destination URL is required." })
  .max(2048, { error: "Destination URL must be 2048 characters or fewer." })
  .superRefine((val, ctx) => {
    const check = validateExternalResourceUrl(val);
    if (!check.valid) {
      ctx.addIssue({
        code: "custom",
        message: check.reason ?? "Destination URL failed external SSRF validation.",
      });
    }
  });

const optionalSafeUrlSchema = z
  .string()
  .trim()
  .nullish()
  .transform((val) => (val && val.length > 0 ? val : null))
  .superRefine((val, ctx) => {
    if (val !== null) {
      const check = validateExternalResourceUrl(val);
      if (!check.valid) {
        ctx.addIssue({
          code: "custom",
          message: check.reason ?? "URL failed external safety validation.",
        });
      }
    }
  });

export const stagedConceptPayloadSchema = z
  .object({
    target_type: z.literal("concept").default("concept"),
    name: z
      .string()
      .trim()
      .min(2, { error: "Concept name must be at least 2 characters." })
      .max(160, { error: "Concept name must be 160 characters or fewer." }),
    slug: z.string().trim().toLowerCase().regex(INGESTION_SLUG_REGEX, {
      error: "Concept slug must use lowercase letters, numbers, and hyphens only.",
    }),
    canonical_id: z
      .string()
      .trim()
      .max(100)
      .nullish()
      .transform((val) => (val && val.length > 0 ? val : null)),
    primary_domain_id: z.uuid({ error: "primary_domain_id must be a valid UUID." }).nullish(),
    primary_domain_slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(INGESTION_SLUG_REGEX, { error: "primary_domain_slug must be valid kebab-case." })
      .nullish(),
    parent_concept_slug: z
      .string()
      .trim()
      .toLowerCase()
      .nullish()
      .transform((val) => (val && val.length > 0 ? val : null)),
    short_description: z.string().trim().max(1000).default(""),
    difficulty: z.enum(CONCEPT_DIFFICULTY_VALUES).nullish().default(null),
    estimated_minutes: z.number().int().min(0).max(100_000).nullish().default(null),
    revision_title: z
      .string()
      .trim()
      .max(200)
      .nullish()
      .transform((val) => (val && val.length > 0 ? val : null)),
    summary: z.string().trim().max(2000).default(""),
    body_markdown: z.string().max(100_000).default(""),
    learning_objectives: z.array(z.string().trim().min(1).max(300)).default([]),
    secondary_domain_slugs: z.array(z.string().trim().toLowerCase().min(1)).default([]),
    aliases: z
      .array(
        z.union([
          z.string().trim().min(1).max(120),
          z.object({
            alias: z.string().trim().min(1).max(120),
            alias_type: z
              .enum(["acronym", "abbreviation", "synonym", "former_name", "common_term"])
              .default("synonym"),
          }),
        ])
      )
      .default([]),
    change_summary: z.string().trim().max(500).default(""),
  })
  .superRefine((data, ctx) => {
    if (!data.primary_domain_id && !data.primary_domain_slug) {
      ctx.addIssue({
        code: "custom",
        path: ["primary_domain_slug"],
        message: "Provide primary_domain_slug or primary_domain_id.",
      });
    }
  });

export const stagedResourcePayloadSchema = z.object({
  target_type: z.literal("resource").default("resource"),
  title: z
    .string()
    .trim()
    .min(2, { error: "Resource title must be at least 2 characters." })
    .max(250, { error: "Resource title must be 250 characters or fewer." }),
  slug: z.string().trim().toLowerCase().regex(INGESTION_SLUG_REGEX, {
    error: "Resource slug must use lowercase letters, numbers, and hyphens only.",
  }),
  url: safeExternalUrlSchema,
  resource_type_key: z
    .string()
    .trim()
    .min(2, { error: "Resource category key is required." })
    .max(50),
  description: z.string().trim().max(5000).default(""),
  publisher: z
    .string()
    .trim()
    .max(160)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : null)),
  author: z
    .string()
    .trim()
    .max(160)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : null)),
  difficulty: z.enum(RESOURCE_DIFFICULTY_VALUES).nullish().default(null),
  access_type: z.enum(RESOURCE_ACCESS_TYPE_VALUES).default("unknown"),
  language: z.string().trim().max(24).default("en"),
  estimated_minutes: z.number().int().min(0).max(100_000).nullish().default(null),
  license: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : null)),
  thumbnail_url: optionalSafeUrlSchema,
  doi: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : null)),
  isbn: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : null)),
  repository_url: optionalSafeUrlSchema,
  concept_slugs: z.array(z.string().trim().toLowerCase().min(1)).default([]),
  concept_ids: z.array(z.uuid()).default([]),
});

export const urlSubmissionFormSchema = z.object({
  url: safeExternalUrlSchema,
  title: z
    .string()
    .trim()
    .min(2, { error: "Resource title must be at least 2 characters." })
    .max(250),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(INGESTION_SLUG_REGEX, { error: "Use lowercase letters, numbers, and hyphens." }),
  resourceTypeKey: z.string().trim().min(2),
  description: z.string().trim().max(5000).default(""),
  publisher: z.string().trim().max(160).default(""),
  author: z.string().trim().max(160).default(""),
  accessType: z.enum(RESOURCE_ACCESS_TYPE_VALUES).default("unknown"),
  difficulty: z.enum(RESOURCE_DIFFICULTY_VALUES).nullable().default(null),
  conceptSlugsRaw: z.string().trim().max(500).default(""),
  isAiAssisted: z.boolean().default(false),
  aiProviderLabel: z.string().trim().max(120).default(""),
});

export const ingestionFileUploadMetaSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(255)
    .refine(
      (name) => /\.(json|csv)$/i.test(name),
      "Only .json or .csv ingestion files are supported."
    ),
  mimeType: z
    .string()
    .max(120)
    .refine(
      (mime) =>
        mime === "" ||
        [
          "application/json",
          "text/json",
          "text/csv",
          "application/csv",
          "application/vnd.ms-excel",
          "text/plain",
        ].includes(mime.toLowerCase()),
      "Unsupported file MIME type. Upload a UTF-8 JSON or CSV file."
    ),
  sizeBytes: z
    .number()
    .int()
    .min(1, { error: "Uploaded file is empty." })
    .max(INGESTION_MAX_FILE_BYTES, {
      error: "File exceeds maximum allowed size of 2 MiB.",
    }),
});

export type StagedConceptPayload = z.infer<typeof stagedConceptPayloadSchema>;
export type StagedResourcePayload = z.infer<typeof stagedResourcePayloadSchema>;
export type UrlSubmissionFormInput = z.infer<typeof urlSubmissionFormSchema>;
