import type { Json } from "@/lib/supabase";
import {
  INGESTION_MAX_BATCH_ITEMS,
  stagedConceptPayloadSchema,
  stagedResourcePayloadSchema,
} from "@/modules/ingestion/schemas/ingestion.schemas";
import type {
  IngestionTargetType,
  StagedBatchRowPreview,
} from "@/modules/ingestion/types/ingestion.types";
import { slugify } from "@/shared/utilities/slug";

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeJsonRecord(value: unknown): Record<string, Json> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  const clean: Record<string, Json> = {};
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) {
      continue;
    }
    clean[k] = sanitizeJsonValue(v);
  }
  return clean;
}

function sanitizeJsonValue(value: unknown): Json {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonValue(item));
  }
  if (typeof value === "object") {
    return sanitizeJsonRecord(value);
  }
  return typeof value === "bigint" || typeof value === "symbol" ? String(value) : "";
}

function splitDelimitedList(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw
      .map((item) => (typeof item === "string" ? item.trim() : ""))
      .filter((item) => item.length > 0);
  }
  if (typeof raw === "string") {
    return raw
      .split(/[|;,]/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }
  return [];
}

function parseOptionalInt(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw)) {
    return Math.trunc(raw);
  }
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (/^\d+$/.test(trimmed)) {
      return Number.parseInt(trimmed, 10);
    }
  }
  return null;
}

function normalizeCandidateRow(
  rawObj: Record<string, Json>,
  rowIndex: number,
  defaultTargetType: IngestionTargetType
): StagedBatchRowPreview {
  const rawTarget =
    typeof rawObj.target_type === "string" ? rawObj.target_type.trim().toLowerCase() : "";
  const targetType: IngestionTargetType =
    rawTarget === "concept" || rawTarget === "resource" ? rawTarget : defaultTargetType;

  const rawTitle =
    (typeof rawObj.name === "string" && rawObj.name.trim()) ||
    (typeof rawObj.title === "string" && rawObj.title.trim()) ||
    "";
  const rawSlug =
    typeof rawObj.slug === "string" && rawObj.slug.trim() ? rawObj.slug.trim() : slugify(rawTitle);

  if (targetType === "concept") {
    const candidate = {
      target_type: "concept" as const,
      name: rawTitle,
      slug: rawSlug,
      canonical_id: typeof rawObj.canonical_id === "string" ? rawObj.canonical_id : null,
      primary_domain_id:
        typeof rawObj.primary_domain_id === "string" && rawObj.primary_domain_id.trim()
          ? rawObj.primary_domain_id.trim()
          : null,
      primary_domain_slug:
        typeof rawObj.primary_domain_slug === "string" && rawObj.primary_domain_slug.trim()
          ? rawObj.primary_domain_slug.trim().toLowerCase()
          : null,
      parent_concept_slug:
        typeof rawObj.parent_concept_slug === "string" ? rawObj.parent_concept_slug : null,
      short_description:
        typeof rawObj.short_description === "string" ? rawObj.short_description : "",
      difficulty:
        typeof rawObj.difficulty === "string" && rawObj.difficulty.trim()
          ? rawObj.difficulty.trim().toLowerCase()
          : null,
      estimated_minutes: parseOptionalInt(rawObj.estimated_minutes),
      revision_title: typeof rawObj.revision_title === "string" ? rawObj.revision_title : null,
      summary: typeof rawObj.summary === "string" ? rawObj.summary : "",
      body_markdown: typeof rawObj.body_markdown === "string" ? rawObj.body_markdown : "",
      learning_objectives: splitDelimitedList(rawObj.learning_objectives),
      secondary_domain_slugs: splitDelimitedList(rawObj.secondary_domain_slugs).map((s) =>
        s.toLowerCase()
      ),
      aliases: Array.isArray(rawObj.aliases) ? rawObj.aliases : splitDelimitedList(rawObj.aliases),
      change_summary: typeof rawObj.change_summary === "string" ? rawObj.change_summary : "",
    };

    const parsed = stagedConceptPayloadSchema.safeParse(candidate);
    if (!parsed.success) {
      return {
        rowIndex,
        targetType: "concept",
        titlePreview: rawTitle || `Invalid Concept Row #${String(rowIndex + 1)}`,
        slug: rawSlug,
        submittedUrl: null,
        rawPayload: rawObj,
        normalizedPayload: sanitizeJsonRecord(candidate),
        validationErrors: parsed.error.issues.map(
          (issue) => `${issue.path.join(".") || "row"}: ${issue.message}`
        ),
        duplicateCandidates: [],
        isValid: false,
      };
    }

    return {
      rowIndex,
      targetType: "concept",
      titlePreview: parsed.data.name,
      slug: parsed.data.slug,
      submittedUrl: null,
      rawPayload: rawObj,
      normalizedPayload: sanitizeJsonRecord(parsed.data),
      validationErrors: [],
      duplicateCandidates: [],
      isValid: true,
    };
  }

  const candidate = {
    target_type: "resource" as const,
    title: rawTitle,
    slug: rawSlug,
    url: typeof rawObj.url === "string" ? rawObj.url.trim() : "",
    resource_type_key:
      typeof rawObj.resource_type_key === "string" && rawObj.resource_type_key.trim()
        ? rawObj.resource_type_key.trim().toLowerCase()
        : "article_blog",
    description: typeof rawObj.description === "string" ? rawObj.description : "",
    publisher: typeof rawObj.publisher === "string" ? rawObj.publisher : null,
    author: typeof rawObj.author === "string" ? rawObj.author : null,
    difficulty:
      typeof rawObj.difficulty === "string" && rawObj.difficulty.trim()
        ? rawObj.difficulty.trim().toLowerCase()
        : null,
    access_type:
      typeof rawObj.access_type === "string" && rawObj.access_type.trim()
        ? rawObj.access_type.trim().toLowerCase()
        : "unknown",
    language:
      typeof rawObj.language === "string" && rawObj.language.trim() ? rawObj.language.trim() : "en",
    estimated_minutes: parseOptionalInt(rawObj.estimated_minutes),
    license: typeof rawObj.license === "string" ? rawObj.license : null,
    thumbnail_url: typeof rawObj.thumbnail_url === "string" ? rawObj.thumbnail_url : null,
    doi: typeof rawObj.doi === "string" ? rawObj.doi : null,
    isbn: typeof rawObj.isbn === "string" ? rawObj.isbn : null,
    repository_url: typeof rawObj.repository_url === "string" ? rawObj.repository_url : null,
    concept_slugs: splitDelimitedList(rawObj.concept_slugs).map((s) => s.toLowerCase()),
    concept_ids: splitDelimitedList(rawObj.concept_ids),
  };

  const parsed = stagedResourcePayloadSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      rowIndex,
      targetType: "resource",
      titlePreview: rawTitle || `Invalid Resource Row #${String(rowIndex + 1)}`,
      slug: rawSlug,
      submittedUrl: null,
      rawPayload: rawObj,
      normalizedPayload: sanitizeJsonRecord(candidate),
      validationErrors: parsed.error.issues.map(
        (issue) => `${issue.path.join(".") || "row"}: ${issue.message}`
      ),
      duplicateCandidates: [],
      isValid: false,
    };
  }

  return {
    rowIndex,
    targetType: "resource",
    titlePreview: parsed.data.title,
    slug: parsed.data.slug,
    submittedUrl: parsed.data.url,
    rawPayload: rawObj,
    normalizedPayload: sanitizeJsonRecord(parsed.data),
    validationErrors: [],
    duplicateCandidates: [],
    isValid: true,
  };
}

export interface BatchParseResult {
  rows: StagedBatchRowPreview[];
  fatalError: string | null;
}

/**
 * Parses uploaded or pasted JSON ingestion payloads safely, returning per-row validation
 * errors without dropping valid items when individual rows fail validation.
 */
export function parseIngestionJsonContent(
  rawText: string,
  defaultTargetType: IngestionTargetType = "resource"
): BatchParseResult {
  const trimmed = rawText.trim();
  if (trimmed.length === 0) {
    return { rows: [], fatalError: "JSON content is empty." };
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(trimmed);
  } catch {
    return { rows: [], fatalError: "Invalid JSON syntax. Fix malformed JSON before staging." };
  }

  let itemArray: unknown[] | null = null;
  if (Array.isArray(parsedRaw)) {
    itemArray = parsedRaw;
  } else if (
    parsedRaw &&
    typeof parsedRaw === "object" &&
    Array.isArray((parsedRaw as { items?: unknown }).items)
  ) {
    itemArray = (parsedRaw as { items: unknown[] }).items;
  }

  if (!itemArray) {
    return {
      rows: [],
      fatalError: 'JSON payload must be an array of records or an object with an "items" array.',
    };
  }

  if (itemArray.length === 0) {
    return { rows: [], fatalError: "Ingestion batch contains 0 items." };
  }

  if (itemArray.length > INGESTION_MAX_BATCH_ITEMS) {
    return {
      rows: [],
      fatalError: `Batch exceeds maximum of ${String(INGESTION_MAX_BATCH_ITEMS)} items per job.`,
    };
  }

  const rows: StagedBatchRowPreview[] = itemArray.map((entry, idx) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return {
        rowIndex: idx,
        targetType: defaultTargetType,
        titlePreview: `Invalid Row #${String(idx + 1)}`,
        slug: "",
        submittedUrl: null,
        rawPayload: { raw: sanitizeJsonValue(entry) },
        normalizedPayload: {},
        validationErrors: ["row: Expected a JSON object record."],
        duplicateCandidates: [],
        isValid: false,
      };
    }
    return normalizeCandidateRow(sanitizeJsonRecord(entry), idx, defaultTargetType);
  });

  return { rows, fatalError: null };
}

/**
 * RFC-4180 compliant CSV parser handling quoted values, embedded commas/newlines,
 * escaped quotes (""), and optional UTF-8 BOM.
 */
export function parseRfc4180Csv(rawText: string): string[][] {
  const input = rawText.startsWith("\uFEFF") ? rawText.slice(1) : rawText;
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i] ?? "";

    if (inQuotes) {
      if (ch === '"') {
        const next = input[i + 1];
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      currentRow.push(currentField);
      currentField = "";
    } else if (ch === "\r") {
      if (input[i + 1] === "\n") {
        i += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else if (ch === "\n") {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = "";
    } else {
      currentField += ch;
    }
  }

  if (inQuotes) {
    throw new Error("Malformed CSV: unterminated quoted string.");
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  return rows.filter((row) => row.some((cell) => cell.trim().length > 0));
}

function neutralizeCsvFormulaPrefix(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) return "";
  if (/^[=@\t\r]/.test(trimmed)) {
    return trimmed.slice(1).trim();
  }
  return trimmed;
}

/**
 * Parses CSV header + rows into normalized staged preview rows, isolating per-row errors.
 */
export function parseIngestionCsvContent(
  rawText: string,
  defaultTargetType: IngestionTargetType = "resource"
): BatchParseResult {
  let table: string[][];
  try {
    table = parseRfc4180Csv(rawText);
  } catch (err) {
    return {
      rows: [],
      fatalError: err instanceof Error ? err.message : "Failed to parse CSV file.",
    };
  }

  if (table.length < 2) {
    return {
      rows: [],
      fatalError: "CSV file must include a header row and at least one data row.",
    };
  }

  const headerRow = table[0] ?? [];
  const headers = headerRow.map((h) => h.trim().toLowerCase().replace(/\s+/g, "_"));

  if (headers.some((h) => FORBIDDEN_KEYS.has(h) || h.length === 0)) {
    return {
      rows: [],
      fatalError: "CSV header contains empty or disallowed column names.",
    };
  }

  const dataRows = table.slice(1);
  if (dataRows.length > INGESTION_MAX_BATCH_ITEMS) {
    return {
      rows: [],
      fatalError: `CSV exceeds maximum of ${String(INGESTION_MAX_BATCH_ITEMS)} rows per job.`,
    };
  }

  const parsedRows: StagedBatchRowPreview[] = dataRows.map((cells, idx) => {
    const record: Record<string, Json> = {};
    for (let colIdx = 0; colIdx < headers.length; colIdx += 1) {
      const key = headers[colIdx];
      if (!key) continue;
      record[key] = neutralizeCsvFormulaPrefix(cells[colIdx] ?? "");
    }
    return normalizeCandidateRow(record, idx, defaultTargetType);
  });

  return { rows: parsedRows, fatalError: null };
}

/**
 * Computes lowercase SHA-256 hex digest via Web Crypto when available for import provenance.
 */
export async function computeSha256Hex(rawText: string): Promise<string | null> {
  if (typeof globalThis.crypto.subtle === "undefined") {
    return null;
  }
  const bytes = new TextEncoder().encode(rawText);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}
