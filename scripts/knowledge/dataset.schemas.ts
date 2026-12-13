import crypto from "node:crypto";
import { z } from "zod";
import { validateExternalResourceUrl } from "../../src/modules/resources/utilities/urlSecurity.ts";

export const DATASET_PROVENANCE_PREFIX = "[cnx-dataset:";
export const DATASET_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const DATASET_CANONICAL_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{1,99}$/;

export const DATASET_WAVE_VALUES = ["m12.1", "m12.2", "m12.3"] as const;
export const CONCEPT_DIFFICULTY_VALUES = [
  "beginner",
  "intermediate",
  "advanced",
  "research",
] as const;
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

export const RESOURCE_CATEGORY_KEYS = [
  "official_documentation",
  "book",
  "research_paper",
  "online_course",
  "video_lecture",
  "article_blog",
  "tutorial",
  "interactive_lab",
  "repository",
  "tool_reference",
  "standard_specification",
  "rfc_document",
  "cve_reference",
  "security_advisory",
  "other",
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

export const RESOURCE_ASSOCIATION_TYPE_VALUES = [
  "primary_reference",
  "supplemental",
  "deep_dive",
  "hands_on_lab",
  "specification",
  "tutorial",
] as const;

export const LEDGER_TARGET_STATUS_VALUES = [
  "verified",
  "needs_review",
  "unverified",
  "broken",
  "archived",
] as const;

export const LEDGER_VERIFICATION_METHOD_VALUES = [
  "manual_admin_review",
  "automated_http_check",
  "scheduled_review",
] as const;

export const LEDGER_CHECK_OUTCOME_VALUES = [
  "manual",
  "ok",
  "http_error",
  "timeout",
  "unreachable",
  "blocked_ssrf",
  "invalid_url",
] as const;

const PLACEHOLDER_HOST_RE =
  /(^|\.)(example\.(com|org|net|edu)|localhost\.localdomain|invalid|placeholder\.test)$/i;
const TRACKING_PARAMS = new Set(["fbclid", "gclid", "mc_cid", "mc_eid", "ref_src"]);

function validateSafeAuthoritativeUrl(val: string, ctx: z.RefinementCtx): void {
  const safety = validateExternalResourceUrl(val);
  if (!safety.valid) {
    ctx.addIssue({
      code: "custom",
      message: safety.reason ?? "URL failed CyberNexus external SSRF check.",
    });
    return;
  }
  try {
    const parsed = new URL(val);
    if (PLACEHOLDER_HOST_RE.test(parsed.hostname)) {
      ctx.addIssue({
        code: "custom",
        message: `Placeholder hostname '${parsed.hostname}' is forbidden in authoritative resource catalogs.`,
      });
    }
  } catch {
    ctx.addIssue({
      code: "custom",
      message: "Invalid URL syntax.",
    });
  }
}

export const datasetExternalUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .superRefine(validateSafeAuthoritativeUrl);

export const optionalDatasetExternalUrlSchema = z
  .string()
  .trim()
  .nullish()
  .transform((val) => (val && val.length > 0 ? val : null))
  .superRefine((val, ctx) => {
    if (val !== null) {
      validateSafeAuthoritativeUrl(val, ctx);
    }
  });

const optionalDateSchema = z
  .string()
  .trim()
  .nullish()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || /^\d{4}-\d{2}-\d{2}$/.test(val), {
    error: "Date must use YYYY-MM-DD format.",
  });

const optionalShortString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined));

export const bookTypeMetadataSchema = z.object({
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
      { error: "ISBN must contain 10 or 13 characters." }
    ),
  edition: optionalShortString(60),
  series: optionalShortString(120),
  page_count: z.number().int().positive().max(20_000).optional(),
});

export const researchPaperTypeMetadataSchema = z.object({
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
      { error: "DOI must match standard 10.xxxx/... format." }
    ),
  venue: optionalShortString(160),
  volume: optionalShortString(40),
  issue: optionalShortString(40),
  pages: optionalShortString(40),
  arxiv_id: optionalShortString(40),
});

export const onlineCourseTypeMetadataSchema = z.object({
  platform: optionalShortString(120),
  instructor: optionalShortString(120),
  duration_hours: z.number().positive().max(2000).optional(),
  certificate_available: z.boolean().optional(),
});

export const repositoryTypeMetadataSchema = z.object({
  host: optionalShortString(80),
  owner: optionalShortString(120),
  repository_name: optionalShortString(120),
  primary_language: optionalShortString(60),
  default_branch: optionalShortString(60),
});

export const toolReferenceTypeMetadataSchema = z.object({
  official_website: optionalDatasetExternalUrlSchema.transform((val) => val ?? undefined),
  documentation_url: optionalDatasetExternalUrlSchema.transform((val) => val ?? undefined),
  installation_url: optionalDatasetExternalUrlSchema.transform((val) => val ?? undefined),
  supported_platforms: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
});

export const standardSpecificationTypeMetadataSchema = z.object({
  issuing_organization: optionalShortString(120),
  standard_identifier: optionalShortString(80),
  version: optionalShortString(40),
});

export function validateDatasetTypeMetadata(
  categoryKey: (typeof RESOURCE_CATEGORY_KEYS)[number],
  raw: Record<string, unknown>
): Record<string, unknown> {
  const compact = Object.fromEntries(
    Object.entries(raw).filter(([, val]) => val !== undefined && val !== null && val !== "")
  );

  let parsed: Record<string, unknown>;
  switch (categoryKey) {
    case "book":
      parsed = bookTypeMetadataSchema.parse(compact);
      break;
    case "research_paper":
      parsed = researchPaperTypeMetadataSchema.parse(compact);
      break;
    case "online_course":
      parsed = onlineCourseTypeMetadataSchema.parse(compact);
      break;
    case "repository":
      parsed = repositoryTypeMetadataSchema.parse(compact);
      break;
    case "tool_reference":
      parsed = toolReferenceTypeMetadataSchema.parse(compact);
      break;
    case "standard_specification":
    case "rfc_document":
      parsed = standardSpecificationTypeMetadataSchema.parse(compact);
      break;
    default:
      parsed = z
        .record(
          z.string().trim().min(1).max(60),
          z.union([z.string().max(1000), z.number(), z.boolean(), z.array(z.string().max(100))])
        )
        .parse(compact);
      break;
  }

  return Object.fromEntries(Object.entries(parsed).filter(([, val]) => val !== undefined));
}

export const datasetDomainRefSchema = z.object({
  slug: z.string().trim().regex(DATASET_SLUG_REGEX),
  code: z.string().trim().min(2).max(12),
  displayOrder: z.number().int().min(1),
  wave: z.enum(DATASET_WAVE_VALUES),
});

export const datasetManifestSchema = z.object({
  datasetVersion: z.string().trim().min(1).max(40),
  schemaVersion: z.literal(1),
  milestone: z.string().trim().min(1).max(40),
  domains: z.array(datasetDomainRefSchema).min(1),
  conceptFiles: z.array(z.string().trim().min(1)),
  relationshipFiles: z.array(z.string().trim().min(1)),
  resourceFiles: z.array(z.string().trim().min(1)),
  verificationLedgerPath: z.string().trim().min(1),
});

export const datasetRevisionSectionSchema = z.object({
  id: z.string().trim().min(1).max(80),
  heading: z.string().trim().min(1).max(160),
  bodyMarkdown: z.string().trim().min(1).max(50_000),
  order: z.number().int().min(0),
});

export const datasetRevisionExampleSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(5_000).default(""),
  code: z.string().max(20_000).default(""),
  language: z.string().trim().max(40).default("text"),
});

export const datasetConceptAliasSchema = z.object({
  alias: z.string().trim().min(1).max(120),
  aliasType: z.enum(ALIAS_TYPE_VALUES),
});

export const datasetConceptRevisionSchema = z.object({
  title: z.string().trim().min(2).max(200),
  summary: z.string().trim().min(10).max(2_000),
  bodyMarkdown: z.string().trim().min(40).max(100_000),
  learningObjectives: z.array(z.string().trim().min(5).max(300)).min(2).max(10),
  sections: z.array(datasetRevisionSectionSchema).min(2).max(12),
  examples: z.array(datasetRevisionExampleSchema).default([]),
  changeSummary: z.string().trim().min(1).max(350),
});

export const datasetConceptEntrySchema = z.object({
  canonicalId: z.string().trim().regex(DATASET_CANONICAL_ID_REGEX),
  slug: z.string().trim().regex(DATASET_SLUG_REGEX),
  name: z.string().trim().min(2).max(160),
  parentSlug: z.string().trim().regex(DATASET_SLUG_REGEX).nullable().default(null),
  shortDescription: z.string().trim().min(10).max(1_000),
  secondaryDomainSlugs: z.array(z.string().trim().regex(DATASET_SLUG_REGEX)).default([]),
  difficulty: z.enum(CONCEPT_DIFFICULTY_VALUES),
  estimatedMinutes: z.number().int().min(1).max(100_000),
  aliases: z.array(datasetConceptAliasSchema).default([]),
  revision: datasetConceptRevisionSchema,
});

export const datasetConceptShardSchema = z.object({
  domainSlug: z.string().trim().regex(DATASET_SLUG_REGEX),
  wave: z.enum(DATASET_WAVE_VALUES),
  concepts: z.array(datasetConceptEntrySchema),
});

export const datasetRelationshipEntrySchema = z
  .object({
    sourceSlug: z.string().trim().regex(DATASET_SLUG_REGEX),
    targetSlug: z.string().trim().regex(DATASET_SLUG_REGEX),
    relationshipType: z.enum(RELATIONSHIP_TYPE_VALUES),
    description: z.string().trim().min(4).max(500),
    wave: z.enum(DATASET_WAVE_VALUES).optional(),
  })
  .refine((item) => item.sourceSlug !== item.targetSlug, {
    error: "Self-referencing concept relationships are invalid.",
  });

export const datasetRelationshipFileSchema = z.object({
  relationships: z.array(datasetRelationshipEntrySchema),
});

export const datasetConceptResourceLinkSchema = z.object({
  conceptSlug: z.string().trim().regex(DATASET_SLUG_REGEX),
  associationType: z.enum(RESOURCE_ASSOCIATION_TYPE_VALUES).default("primary_reference"),
  relevanceDescription: z.string().trim().min(5).max(1_000),
  displayOrder: z.number().int().min(0).default(0),
});

export const datasetResourceEntrySchema = z
  .object({
    slug: z.string().trim().regex(DATASET_SLUG_REGEX),
    wave: z.enum(DATASET_WAVE_VALUES).optional(),
    title: z.string().trim().min(2).max(240),
    url: datasetExternalUrlSchema,
    resourceTypeKey: z.enum(RESOURCE_CATEGORY_KEYS),
    description: z.string().trim().min(15).max(4_000),
    publisher: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
    author: z
      .string()
      .trim()
      .max(200)
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null)),
    difficulty: z.enum(RESOURCE_DIFFICULTY_VALUES).nullable(),
    accessType: z.enum(RESOURCE_ACCESS_TYPE_VALUES),
    language: z.string().trim().min(2).max(20).default("en"),
    estimatedMinutes: z.number().int().min(1).max(100_000).nullable().default(null),
    publicationDate: optionalDateSchema.default(null),
    sourceUpdatedAt: optionalDateSchema.default(null),
    license: z
      .string()
      .trim()
      .max(120)
      .nullable()
      .transform((val) => (val && val.length > 0 ? val : null))
      .default(null),
    thumbnailUrl: optionalDatasetExternalUrlSchema.default(null),
    typeMetadata: z.record(z.string(), z.unknown()).default({}),
    conceptLinks: z.array(datasetConceptResourceLinkSchema).min(1),
  })
  .superRefine((item, ctx) => {
    if (!item.publisher && !item.author) {
      ctx.addIssue({
        code: "custom",
        path: ["publisher"],
        message: "At least one authentic publisher or author is required.",
      });
    }
    try {
      validateDatasetTypeMetadata(item.resourceTypeKey, item.typeMetadata);
    } catch (error) {
      ctx.addIssue({
        code: "custom",
        path: ["typeMetadata"],
        message: error instanceof Error ? error.message : "Invalid resource typeMetadata.",
      });
    }
  });

export const datasetResourceFileSchema = z.object({
  resources: z.array(datasetResourceEntrySchema),
});

export const datasetVerificationLedgerEntrySchema = z
  .object({
    resourceSlug: z.string().trim().regex(DATASET_SLUG_REGEX),
    url: datasetExternalUrlSchema,
    canonicalUrl: datasetExternalUrlSchema.optional(),
    targetStatus: z.enum(LEDGER_TARGET_STATUS_VALUES),
    verificationMethod: z.enum(LEDGER_VERIFICATION_METHOD_VALUES),
    checkOutcome: z.enum(LEDGER_CHECK_OUTCOME_VALUES),
    httpStatus: z.number().int().min(100).max(599).nullable(),
    resolvedUrl: optionalDatasetExternalUrlSchema.default(null),
    observedTitle: z.string().trim().max(300).nullable().default(null),
    authorityVerified: z.boolean().default(false),
    relevanceConfirmed: z.boolean().default(false),
    checkedAt: z.iso.datetime({ offset: true }),
    nextReviewAt: optionalDateSchema.default(null),
    verificationNotes: z.string().trim().min(10).max(1_000),
  })
  .superRefine((entry, ctx) => {
    if (entry.targetStatus === "verified") {
      if (!entry.authorityVerified || !entry.relevanceConfirmed) {
        ctx.addIssue({
          code: "custom",
          path: ["targetStatus"],
          message:
            "Resources cannot be marked verified solely from an HTTP probe; authorityVerified and relevanceConfirmed must both be true.",
        });
      }
      if (entry.checkOutcome !== "ok" && entry.verificationMethod !== "manual_admin_review") {
        ctx.addIssue({
          code: "custom",
          path: ["verificationMethod"],
          message:
            "Verified status with non-ok automated checkOutcome requires explicit manual_admin_review.",
        });
      }
    }
    if (
      entry.checkOutcome === "http_error" &&
      entry.httpStatus === 403 &&
      entry.targetStatus === "broken"
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["targetStatus"],
        message:
          "Blocked automated requests (HTTP 403) must not automatically mark legitimate resources broken; use needs_review.",
      });
    }
  });

export const datasetVerificationLedgerFileSchema = z.object({
  entries: z.array(datasetVerificationLedgerEntrySchema),
});

/**
 * Normalizes a URL conservatively matching PostgreSQL private.canonicalize_external_url().
 */
export function canonicalizeDatasetUrl(rawUrl: string): string {
  const parsed = new URL(rawUrl.trim());
  parsed.hash = "";
  parsed.protocol = parsed.protocol.toLowerCase();
  parsed.hostname = parsed.hostname.toLowerCase();
  if (
    (parsed.protocol === "https:" && parsed.port === "443") ||
    (parsed.protocol === "http:" && parsed.port === "80")
  ) {
    parsed.port = "";
  }
  if (parsed.pathname.length > 1) {
    parsed.pathname = parsed.pathname.replace(/\/+$/, "");
  }
  const keptParams: [string, string][] = [];
  for (const [key, val] of parsed.searchParams.entries()) {
    const lower = key.toLowerCase();
    if (lower.startsWith("utm_") || TRACKING_PARAMS.has(lower)) {
      continue;
    }
    keptParams.push([key, val]);
  }
  keptParams.sort(([aKey, aVal], [bKey, bVal]) =>
    aKey === bKey ? aVal.localeCompare(bVal) : aKey.localeCompare(bKey)
  );
  parsed.search = "";
  for (const [k, v] of keptParams) {
    parsed.searchParams.append(k, v);
  }
  return parsed.toString();
}

export function normalizeDoiKey(rawDoi: unknown): string | null {
  if (typeof rawDoi !== "string" || rawDoi.trim().length === 0) return null;
  return rawDoi
    .trim()
    .replace(/^(https?:\/\/(dx\.)?doi\.org\/|doi:\s*)/i, "")
    .trim()
    .toLowerCase();
}

export function normalizeIsbnKey(rawIsbn: unknown): string | null {
  if (typeof rawIsbn !== "string" || rawIsbn.trim().length === 0) return null;
  const clean = rawIsbn.replace(/[^0-9xX]/g, "").toUpperCase();
  return clean.length === 10 || clean.length === 13 ? clean : null;
}

export function normalizeRepoIdentityKey(
  rawUrl: string,
  typeMetadata: Record<string, unknown>
): string | null {
  const metaHost = typeof typeMetadata.host === "string" ? typeMetadata.host.toLowerCase() : null;
  const metaOwner =
    typeof typeMetadata.owner === "string" ? typeMetadata.owner.toLowerCase() : null;
  const metaRepo =
    typeof typeMetadata.repository_name === "string"
      ? typeMetadata.repository_name.toLowerCase()
      : null;
  if (metaHost && metaOwner && metaRepo) {
    return `${metaHost}/${metaOwner}/${metaRepo.replace(/\.git$/i, "")}`;
  }
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    if (host === "github.com" || host === "gitlab.com") {
      const segs = parsed.pathname.split("/").filter(Boolean);
      if (segs.length >= 2 && segs[0] && segs[1]) {
        return `${host}/${segs[0].toLowerCase()}/${segs[1].toLowerCase().replace(/\.git$/i, "")}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function stableSortJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stableSortJson);
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    return Object.fromEntries(entries.map(([k, v]) => [k, stableSortJson(v)]));
  }
  return value;
}

export function computeConceptPayloadHash(
  concept: z.infer<typeof datasetConceptEntrySchema>
): string {
  const normalized = stableSortJson({
    canonicalId: concept.canonicalId,
    slug: concept.slug,
    name: concept.name,
    parentSlug: concept.parentSlug,
    shortDescription: concept.shortDescription,
    difficulty: concept.difficulty,
    estimatedMinutes: concept.estimatedMinutes,
    revision: {
      title: concept.revision.title,
      summary: concept.revision.summary,
      bodyMarkdown: concept.revision.bodyMarkdown,
      learningObjectives: concept.revision.learningObjectives,
      sections: concept.revision.sections,
      examples: concept.revision.examples,
    },
  });
  return crypto.createHash("sha256").update(JSON.stringify(normalized)).digest("hex").slice(0, 12);
}

export function computeResourcePayloadHash(
  resource: z.infer<typeof datasetResourceEntrySchema>
): string {
  const cleanMeta = validateDatasetTypeMetadata(resource.resourceTypeKey, resource.typeMetadata);
  const normalized = stableSortJson({
    slug: resource.slug,
    url: canonicalizeDatasetUrl(resource.url),
    resourceTypeKey: resource.resourceTypeKey,
    title: resource.title,
    description: resource.description,
    publisher: resource.publisher,
    author: resource.author,
    difficulty: resource.difficulty,
    accessType: resource.accessType,
    language: resource.language,
    estimatedMinutes: resource.estimatedMinutes,
    publicationDate: resource.publicationDate,
    sourceUpdatedAt: resource.sourceUpdatedAt,
    license: resource.license,
    thumbnailUrl: resource.thumbnailUrl,
    typeMetadata: cleanMeta,
  });
  return crypto.createHash("sha256").update(JSON.stringify(normalized)).digest("hex").slice(0, 12);
}

export function buildDatasetChangeSummary(humanSummary: string, hash: string): string {
  const tag = `${DATASET_PROVENANCE_PREFIX}${hash}]`;
  const trimmed = humanSummary.trim();
  const maxHumanLen = 480 - tag.length - 1;
  const prefix = trimmed.length > maxHumanLen ? `${trimmed.slice(0, maxHumanLen - 3)}...` : trimmed;
  return `${prefix} ${tag}`;
}

export function extractDatasetHashFromText(text: string | null | undefined): string | null {
  if (!text) return null;
  const match = text.match(/\[cnx-dataset:([a-f0-9]{12})\]/);
  return match?.[1] ?? null;
}

export function hasDatasetProvenanceMarker(text: string | null | undefined): boolean {
  if (!text) return false;
  return text.includes(DATASET_PROVENANCE_PREFIX);
}

export type DatasetManifest = z.infer<typeof datasetManifestSchema>;
export type DatasetConceptEntry = z.infer<typeof datasetConceptEntrySchema>;
export type DatasetConceptShard = z.infer<typeof datasetConceptShardSchema>;
export type DatasetRelationshipEntry = z.infer<typeof datasetRelationshipEntrySchema>;
export type DatasetResourceEntry = z.infer<typeof datasetResourceEntrySchema>;
export type DatasetVerificationLedgerEntry = z.infer<typeof datasetVerificationLedgerEntrySchema>;
