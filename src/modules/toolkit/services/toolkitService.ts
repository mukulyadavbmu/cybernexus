import { isSupabaseConfigured } from "@/lib/supabase";
import { getSearchProvider } from "@/modules/search/services/searchService";
import type { SearchResult } from "@/modules/search/types/search.types";
import { EXTERNAL_TOOLS_CATALOG } from "@/modules/toolkit/data/externalToolsCatalog";
import { BUILT_IN_UTILITIES_CATALOG } from "@/modules/toolkit/data/utilitiesCatalog";
import {
  BUILTIN_UTILITY_CATEGORY_LABELS,
  EXTERNAL_TOOL_CATEGORY_LABELS,
} from "@/modules/toolkit/schemas/toolkit.schemas";
import type {
  BuiltInUtilityCategory,
  BuiltInUtilityMeta,
  ExternalToolCategory,
  ExternalToolEntry,
  ToolkitSearchMatch,
} from "@/modules/toolkit/types/toolkit.types";

export interface ToolkitRelatedKnowledge {
  concepts: SearchResult[];
  resources: SearchResult[];
}

function matchesSearchTerms(terms: string[], haystackParts: readonly string[]): boolean {
  if (terms.length === 0) return true;
  const combined = haystackParts.join(" ").toLowerCase();
  return terms.every((term) => combined.includes(term));
}

function scoreToolkitEntry(
  normalizedQuery: string,
  title: string,
  keywords: readonly string[],
  description: string
): number {
  const lowerTitle = title.toLowerCase();
  if (lowerTitle === normalizedQuery) return 100;
  if (lowerTitle.startsWith(normalizedQuery)) return 80;
  if (lowerTitle.includes(normalizedQuery)) return 65;
  if (keywords.some((k) => k.toLowerCase() === normalizedQuery)) return 55;
  if (keywords.some((k) => k.toLowerCase().includes(normalizedQuery))) return 40;
  if (description.toLowerCase().includes(normalizedQuery)) return 25;
  return 0;
}

export function listBuiltInUtilities(
  category: BuiltInUtilityCategory | "all" = "all",
  rawQuery = ""
): BuiltInUtilityMeta[] {
  const terms = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0);

  return BUILT_IN_UTILITIES_CATALOG.filter((item) => {
    if (category !== "all" && item.category !== category) return false;
    return matchesSearchTerms(terms, [
      item.title,
      item.slug,
      item.shortDescription,
      BUILTIN_UTILITY_CATEGORY_LABELS[item.category],
      ...item.relatedConcepts,
      ...item.searchKeywords,
    ]);
  });
}

export function getBuiltInUtilityBySlug(slug: string): BuiltInUtilityMeta | undefined {
  return BUILT_IN_UTILITIES_CATALOG.find((item) => item.slug === slug);
}

export function listExternalTools(
  category: ExternalToolCategory | "all" = "all",
  rawQuery = ""
): ExternalToolEntry[] {
  const terms = rawQuery
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((t) => t.length > 0);

  return EXTERNAL_TOOLS_CATALOG.filter((tool) => {
    if (category !== "all" && tool.category !== category) return false;
    return matchesSearchTerms(terms, [
      tool.name,
      tool.slug,
      tool.shortDescription,
      tool.primaryPurpose,
      EXTERNAL_TOOL_CATEGORY_LABELS[tool.category],
      ...tool.supportedOperatingSystems,
      ...tool.relatedConcepts,
      ...tool.searchKeywords,
    ]);
  });
}

export function getExternalToolBySlug(slug: string): ExternalToolEntry | undefined {
  return EXTERNAL_TOOLS_CATALOG.find((tool) => tool.slug === slug);
}

/**
 * Instant local search across both built-in utilities and external directory entries
 * for `/tools` filtering and `/search` global integration.
 */
export function searchToolkitCatalog(rawQuery: string, limit = 8): ToolkitSearchMatch[] {
  const normalized = rawQuery.trim().toLowerCase();
  if (!normalized) return [];

  const terms = normalized.split(/\s+/).filter((t) => t.length > 0);
  const scored: { score: number; match: ToolkitSearchMatch }[] = [];

  for (const util of BUILT_IN_UTILITIES_CATALOG) {
    if (
      !matchesSearchTerms(terms, [
        util.title,
        util.slug,
        util.shortDescription,
        ...util.relatedConcepts,
        ...util.searchKeywords,
      ])
    ) {
      continue;
    }
    scored.push({
      score: Math.max(
        scoreToolkitEntry(
          normalized,
          util.title,
          [...util.searchKeywords, ...util.relatedConcepts],
          util.shortDescription
        ),
        10
      ),
      match: {
        kind: "utility",
        slug: util.slug,
        title: util.title,
        description: util.shortDescription,
        categoryLabel: BUILTIN_UTILITY_CATEGORY_LABELS[util.category],
        executionType: util.executionType,
        route: `/tools/utilities/${util.slug}`,
      },
    });
  }

  for (const tool of EXTERNAL_TOOLS_CATALOG) {
    if (
      !matchesSearchTerms(terms, [
        tool.name,
        tool.slug,
        tool.shortDescription,
        ...tool.relatedConcepts,
        ...tool.searchKeywords,
      ])
    ) {
      continue;
    }
    scored.push({
      score: Math.max(
        scoreToolkitEntry(
          normalized,
          tool.name,
          [...tool.searchKeywords, ...tool.relatedConcepts],
          tool.shortDescription
        ),
        10
      ),
      match: {
        kind: "external_tool",
        slug: tool.slug,
        title: tool.name,
        description: tool.shortDescription,
        categoryLabel: EXTERNAL_TOOL_CATEGORY_LABELS[tool.category],
        executionType: tool.executionType,
        route: `/tools/directory/${tool.slug}`,
      },
    });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.match.title.localeCompare(b.match.title))
    .slice(0, limit)
    .map((entry) => entry.match);
}

/**
 * Queries existing CyberNexus public search index (which strictly enforces published concepts
 * and verified resources at PostgreSQL boundary) for matching knowledge links.
 */
export async function fetchRelatedKnowledgeForTool(
  conceptKeywords: readonly string[],
  searchKeywords: readonly string[]
): Promise<ToolkitRelatedKnowledge> {
  if (!isSupabaseConfigured()) {
    return { concepts: [], resources: [] };
  }

  const conceptTerms = conceptKeywords.slice(0, 3);
  const resourceTerms = [...conceptKeywords.slice(0, 2), ...searchKeywords.slice(0, 1)];

  const conceptMap = new Map<string, SearchResult>();
  const resourceMap = new Map<string, SearchResult>();

  try {
    const provider = getSearchProvider();
    const conceptResponses = await Promise.all(
      conceptTerms.map((term) =>
        provider.search({
          query: term,
          filters: { entityTypes: ["concept"] },
          pageSize: 3,
          page: 1,
          sortBy: "relevance",
        })
      )
    );

    for (const res of conceptResponses) {
      for (const item of res.results) {
        if (item.entityType === "concept" && !conceptMap.has(item.entityId)) {
          conceptMap.set(item.entityId, item);
        }
      }
    }

    const resourceResponses = await Promise.all(
      resourceTerms.map((term) =>
        provider.search({
          query: term,
          filters: { entityTypes: ["resource"] },
          pageSize: 3,
          page: 1,
          sortBy: "relevance",
        })
      )
    );

    for (const res of resourceResponses) {
      for (const item of res.results) {
        if (item.entityType === "resource" && !resourceMap.has(item.entityId)) {
          resourceMap.set(item.entityId, item);
        }
      }
    }
  } catch {
    return { concepts: [], resources: [] };
  }

  return {
    concepts: Array.from(conceptMap.values()).slice(0, 6),
    resources: Array.from(resourceMap.values()).slice(0, 6),
  };
}
