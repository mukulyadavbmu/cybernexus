import { z } from "zod";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";

export const RESOURCE_DIFFICULTY_VALUES = [
  "beginner",
  "intermediate",
  "advanced",
  "expert",
] as const;

export const RESOURCE_ACCESS_TYPE_VALUES = [
  "free",
  "paid",
  "freemium",
  "subscription",
  "unknown",
] as const;

export const RESOURCE_STATUS_VALUES = [
  "unverified",
  "verified",
  "needs_review",
  "broken",
  "archived",
] as const;

export const RESOURCE_ASSOCIATION_TYPE_VALUES = [
  "primary_reference",
  "supplemental",
  "deep_dive",
  "hands_on_lab",
  "specification",
  "tutorial",
] as const;

export const VERIFICATION_METHOD_VALUES = [
  "manual_admin_review",
  "url_change_invalidation",
  "automated_http_check",
  "scheduled_review",
  "archival_restore",
] as const;

export const CHECK_OUTCOME_VALUES = [
  "manual",
  "ok",
  "http_error",
  "timeout",
  "unreachable",
  "blocked_ssrf",
  "invalid_url",
] as const;

export const DUPLICATE_RESOLUTION_VALUES = [
  "confirmed_distinct",
  "superseded_archived",
  "kept_existing",
] as const;

export const RESOURCE_ASSOCIATION_LABELS: Record<
  (typeof RESOURCE_ASSOCIATION_TYPE_VALUES)[number],
  string
> = {
  primary_reference: "Primary Reference",
  supplemental: "Supplemental Reading",
  deep_dive: "Deep Dive",
  hands_on_lab: "Hands-on Lab",
  specification: "Technical Specification",
  tutorial: "Guided Tutorial",
};

export const RESOURCE_STATUS_LABELS: Record<(typeof RESOURCE_STATUS_VALUES)[number], string> = {
  unverified: "Unverified",
  verified: "Verified",
  needs_review: "Needs Review",
  broken: "Broken",
  archived: "Archived",
};

export const RESOURCE_ACCESS_LABELS: Record<(typeof RESOURCE_ACCESS_TYPE_VALUES)[number], string> =
  {
    free: "Free",
    paid: "Paid",
    freemium: "Freemium",
    subscription: "Subscription",
    unknown: "Unknown",
  };

export const ALLOWED_RESOURCE_TRANSITIONS: Record<
  (typeof RESOURCE_STATUS_VALUES)[number],
  readonly (typeof RESOURCE_STATUS_VALUES)[number][]
> = {
  unverified: ["verified", "needs_review", "broken", "archived"],
  verified: ["verified", "needs_review", "broken", "archived"],
  needs_review: ["verified", "broken", "archived"],
  broken: ["needs_review", "verified", "archived"],
  archived: ["needs_review", "unverified"],
};

const safeExternalUrlSchema = z
  .string()
  .trim()
  .superRefine((val, ctx) => {
    const check = validateExternalResourceUrl(val);
    if (!check.valid) {
      ctx.addIssue({
        code: "custom",
        message: check.reason ?? "Enter a valid public HTTP or HTTPS URL.",
      });
    }
  });

const optionalSafeUrlSchema = z
  .string()
  .trim()
  .nullish()
  .transform((val) => (val && val.length > 0 ? val : null))
  .superRefine((val, ctx) => {
    if (val === null) return;
    const check = validateExternalResourceUrl(val);
    if (!check.valid) {
      ctx.addIssue({
        code: "custom",
        message: check.reason ?? "URL must be a safe public HTTP/HTTPS address.",
      });
    }
  });

const optionalShortString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined));

export const bookMetadataSchema = z.object({
  isbn: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined))
    .refine(
      (val) => {
        if (!val) return true;
        const clean = val.replace(/[^0-9xX]/g, "");
        return clean.length === 10 || clean.length === 13;
      },
      { error: "ISBN must contain 10 or 13 digits (or trailing X)." }
    ),
  edition: optionalShortString(60),
  series: optionalShortString(120),
  page_count: z.number().int().positive().max(20_000).optional(),
});

export const researchPaperMetadataSchema = z.object({
  doi: z
    .string()
    .trim()
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined))
    .refine(
      (val) => {
        if (!val) return true;
        const stripped = val.replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, "").trim();
        return /^10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+$/.test(stripped);
      },
      { error: "DOI must match standard 10.xxxx/... identifier format." }
    ),
  venue: optionalShortString(160),
  volume: optionalShortString(40),
  issue: optionalShortString(40),
  pages: optionalShortString(40),
  arxiv_id: optionalShortString(40),
});

export const onlineCourseMetadataSchema = z.object({
  platform: optionalShortString(120),
  instructor: optionalShortString(120),
  duration_hours: z.number().positive().max(2000).optional(),
  certificate_available: z.boolean().optional(),
});

export const repositoryMetadataSchema = z.object({
  host: optionalShortString(80),
  owner: optionalShortString(120),
  repository_name: optionalShortString(120),
  primary_language: optionalShortString(60),
  default_branch: optionalShortString(60),
});

export const toolReferenceMetadataSchema = z.object({
  official_website: optionalSafeUrlSchema.transform((val) => val ?? undefined),
  documentation_url: optionalSafeUrlSchema.transform((val) => val ?? undefined),
  installation_url: optionalSafeUrlSchema.transform((val) => val ?? undefined),
  supported_platforms: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});

export const standardSpecificationMetadataSchema = z.object({
  issuing_organization: optionalShortString(120),
  standard_identifier: optionalShortString(80),
  version: optionalShortString(40),
});

/**
 * Strips null/undefined keys and validates structured category-specific metadata without inventing fields.
 */
export function validateResourceTypeMetadata(
  categoryKey: string,
  raw: Record<string, unknown>
): Record<string, unknown> {
  const cleanedEntries = Object.entries(raw).filter(
    ([, val]) => val !== undefined && val !== null && val !== ""
  );
  const compact = Object.fromEntries(cleanedEntries);

  switch (categoryKey) {
    case "book":
      return stripUndefined(bookMetadataSchema.parse(compact));
    case "research_paper":
      return stripUndefined(researchPaperMetadataSchema.parse(compact));
    case "online_course":
      return stripUndefined(onlineCourseMetadataSchema.parse(compact));
    case "repository":
      return stripUndefined(repositoryMetadataSchema.parse(compact));
    case "tool_reference":
      return stripUndefined(toolReferenceMetadataSchema.parse(compact));
    case "standard_specification":
    case "rfc_document":
      return stripUndefined(standardSpecificationMetadataSchema.parse(compact));
    default: {
      const generic = z
        .record(
          z.string().trim().min(1).max(60),
          z.union([z.string().max(1000), z.number(), z.boolean(), z.array(z.string().max(100))])
        )
        .parse(compact);
      return generic;
    }
  }
}

function stripUndefined(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(obj).filter(([, val]) => val !== undefined));
}

const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const optionalDateString = z
  .string()
  .trim()
  .nullish()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || /^\d{4}-\d{2}-\d{2}$/.test(val), {
    error: "Date must use YYYY-MM-DD format.",
  });

export const resourceInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .regex(slugRegex, { error: "Slug must contain lowercase letters, numbers, and hyphens." }),
  url: safeExternalUrlSchema,
  resourceTypeKey: z
    .string()
    .trim()
    .regex(/^[a-z][a-z0-9_]{1,49}$/, { error: "Select a valid resource category." }),
  title: z
    .string()
    .trim()
    .min(2, { error: "Resource title must be at least 2 characters." })
    .max(240, { error: "Resource title must be 240 characters or fewer." }),
  description: z.string().trim().max(4000).default(""),
  publisher: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : null)),
  author: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : null)),
  difficulty: z.enum(RESOURCE_DIFFICULTY_VALUES).nullable().default(null),
  accessType: z.enum(RESOURCE_ACCESS_TYPE_VALUES).default("unknown"),
  language: z
    .string()
    .trim()
    .max(40)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : null)),
  estimatedMinutes: z.number().int().min(0).max(200_000).nullable().default(null),
  publicationDate: optionalDateString,
  sourceUpdatedAt: optionalDateString,
  license: z
    .string()
    .trim()
    .max(120)
    .nullish()
    .transform((val) => (val && val.length > 0 ? val : null)),
  thumbnailUrl: optionalSafeUrlSchema,
  typeMetadata: z.record(z.string(), z.unknown()).default({}),
  conceptIds: z.array(z.uuid()).default([]),
  changeSummary: z.string().trim().max(500).default("Metadata updated"),
});

export const conceptResourceAssociationSchema = z.object({
  conceptId: z.uuid({ error: "Select a valid concept." }),
  resourceId: z.uuid({ error: "Valid resource ID is required." }),
  associationType: z.enum(RESOURCE_ASSOCIATION_TYPE_VALUES).default("primary_reference"),
  relevanceDescription: z.string().trim().max(1000).default(""),
  displayOrder: z.number().int().min(0).default(0),
});

export const verifyResourceInputSchema = z
  .object({
    resourceId: z.uuid(),
    targetStatus: z.enum(RESOURCE_STATUS_VALUES),
    verificationMethod: z.enum(VERIFICATION_METHOD_VALUES).default("manual_admin_review"),
    verificationNotes: z.string().trim().max(2000).default(""),
    httpStatus: z.number().int().min(100).max(599).nullable().optional(),
    checkOutcome: z.enum(CHECK_OUTCOME_VALUES).default("manual"),
    nextReviewAt: z
      .string()
      .trim()
      .nullish()
      .transform((val) => (val && val.length > 0 ? val : null)),
  })
  .refine(
    (val) => {
      if (
        val.targetStatus === "verified" ||
        val.targetStatus === "broken" ||
        val.targetStatus === "needs_review"
      ) {
        return val.verificationNotes.trim().length > 0;
      }
      return true;
    },
    {
      path: ["verificationNotes"],
      error: "Verification notes are required when marking Verified, Broken, or Needs Review.",
    }
  );

export const resourceDiscoveryFilterSchema = z.object({
  resourceTypeKey: z.string().optional(),
  difficulty: z.enum(RESOURCE_DIFFICULTY_VALUES).optional(),
  accessType: z.enum(RESOURCE_ACCESS_TYPE_VALUES).optional(),
  sortBy: z.enum(["title_asc", "title_desc", "newest", "verified_recent"]).default("title_asc"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(50).default(12),
});

export type ResourceInput = z.infer<typeof resourceInputSchema>;
export type ConceptResourceAssociationInput = z.infer<typeof conceptResourceAssociationSchema>;
export type VerifyResourceInput = z.infer<typeof verifyResourceInputSchema>;
export type ResourceDiscoveryFilter = z.infer<typeof resourceDiscoveryFilterSchema>;
export type ResourceAssociationType = (typeof RESOURCE_ASSOCIATION_TYPE_VALUES)[number];
export type ResourceSortOption = ResourceDiscoveryFilter["sortBy"];
export type VerificationMethod = (typeof VERIFICATION_METHOD_VALUES)[number];
export type CheckOutcome = (typeof CHECK_OUTCOME_VALUES)[number];
export type DuplicateResolution = (typeof DUPLICATE_RESOLUTION_VALUES)[number];
