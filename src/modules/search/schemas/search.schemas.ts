import { z } from "zod";
import type {
  SearchEntityType,
  SearchFilters,
  SearchSortOption,
} from "@/modules/search/types/search.types";

export const SEARCH_ENTITY_TYPE_VALUES = ["domain", "concept", "resource"] as const;
export const SEARCH_SORT_VALUES = ["relevance", "alphabetical", "recent"] as const;
export const SEARCH_DIFFICULTY_VALUES = [
  "beginner",
  "intermediate",
  "advanced",
  "research",
  "expert",
] as const;
export const SEARCH_ACCESS_TYPE_VALUES = [
  "free",
  "paid",
  "freemium",
  "subscription",
  "unknown",
] as const;

export const SEARCH_QUERY_MAX_LENGTH = 200;
export const SUGGEST_QUERY_MIN_LENGTH = 2;
export const SUGGEST_QUERY_MAX_LENGTH = 120;
export const SEARCH_PAGE_SIZE_DEFAULT = 12;
export const SEARCH_PAGE_SIZE_MAX = 50;

/**
 * Normalizes whitespace around a user query while preserving technical punctuation
 * such as `C++`, `C#`, `.NET`, `CVE-2026-9999`, `HTTP/2`, `../`, `--`, and `&&`.
 */
export function normalizeSearchText(raw: string): string {
  return raw.trim().replace(/\s+/g, " ");
}

export const searchFiltersSchema = z.object({
  entityTypes: z.array(z.enum(SEARCH_ENTITY_TYPE_VALUES)).default([]),
  domainIds: z.array(z.uuid({ error: "Domain filter must use valid UUIDs." })).default([]),
  difficulty: z.array(z.enum(SEARCH_DIFFICULTY_VALUES)).default([]),
  resourceTypes: z
    .array(
      z
        .string()
        .trim()
        .regex(/^[a-z][a-z0-9_]{1,49}$/, { error: "Invalid resource category key." })
    )
    .default([]),
  accessTypes: z.array(z.enum(SEARCH_ACCESS_TYPE_VALUES)).default([]),
});

export const searchQuerySchema = z.object({
  query: z
    .string()
    .transform(normalizeSearchText)
    .refine((val) => val.length >= 1, {
      error: "Enter a search keyword, technical identifier, or topic.",
    })
    .refine((val) => val.length <= SEARCH_QUERY_MAX_LENGTH, {
      error: `Search queries must be ${String(SEARCH_QUERY_MAX_LENGTH)} characters or fewer.`,
    }),
  filters: searchFiltersSchema.partial().optional(),
  sortBy: z.enum(SEARCH_SORT_VALUES).default("relevance"),
  page: z.number().int().min(1).max(1000).default(1),
  pageSize: z.number().int().min(1).max(SEARCH_PAGE_SIZE_MAX).default(SEARCH_PAGE_SIZE_DEFAULT),
});

export const suggestQuerySchema = z.object({
  query: z
    .string()
    .transform(normalizeSearchText)
    .refine((val) => val.length >= SUGGEST_QUERY_MIN_LENGTH, {
      error: `Enter at least ${String(SUGGEST_QUERY_MIN_LENGTH)} characters for suggestions.`,
    })
    .refine((val) => val.length <= SUGGEST_QUERY_MAX_LENGTH, {
      error: `Suggestion query must be ${String(SUGGEST_QUERY_MAX_LENGTH)} characters or fewer.`,
    }),
  limit: z.number().int().min(1).max(12).default(8),
});

export function buildEmptySearchFilters(): SearchFilters {
  return {
    entityTypes: [],
    domainIds: [],
    difficulty: [],
    resourceTypes: [],
    accessTypes: [],
  };
}

export function isValidSearchEntityType(value: string): value is SearchEntityType {
  return (SEARCH_ENTITY_TYPE_VALUES as readonly string[]).includes(value);
}

export function isValidSearchSortOption(value: string): value is SearchSortOption {
  return (SEARCH_SORT_VALUES as readonly string[]).includes(value);
}
