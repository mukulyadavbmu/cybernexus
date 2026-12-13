import { requireSupabaseClient, type Json, type TypedSupabaseClient } from "@/lib/supabase";
import {
  buildEmptySearchFilters,
  searchQuerySchema,
  suggestQuerySchema,
} from "@/modules/search/schemas/search.schemas";
import type {
  SearchDomainBadge,
  SearchEntityType,
  SearchFilterFacets,
  SearchMatchContext,
  SearchProvider,
  SearchQuery,
  SearchResponse,
  SearchResult,
  SearchSuggestion,
} from "@/modules/search/types/search.types";

function asNullableNonEmptyString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asNonEmptyString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asFiniteNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return 0;
}

function parseEntityType(raw: string): SearchEntityType {
  if (raw === "domain" || raw === "resource") {
    return raw;
  }
  return "concept";
}

function parseMatchContext(raw: string): SearchMatchContext {
  switch (raw) {
    case "exact_title":
    case "exact_identifier":
    case "exact_alias":
    case "title_match":
    case "full_text":
    case "metadata_match":
    case "fuzzy_match":
      return raw;
    default:
      return "full_text";
  }
}

function parseAliasesList(raw: Json): string[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

function parseDomainBadges(raw: Json): SearchDomainBadge[] {
  if (!Array.isArray(raw)) {
    return [];
  }

  const badges: SearchDomainBadge[] = [];
  for (const item of raw) {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const record = item as Record<string, Json | undefined>;
      const id = record.id;
      const slug = record.slug;
      const name = record.name;
      if (typeof id === "string" && typeof slug === "string" && typeof name === "string") {
        badges.push({ id, slug, name });
      }
    }
  }
  return badges;
}

function mapSearchError(message: string, fallback: string): Error {
  const lower = message.toLowerCase();
  if (lower.includes("statement timeout")) {
    return new Error(
      "Search timed out because the query was too broad. Try adding more specific keywords or filters."
    );
  }
  if (lower.includes("administrator")) {
    return new Error("Only administrators can rebuild the global search projection.");
  }
  return new Error(message.length > 0 ? message : fallback);
}

export function createPostgresSearchProvider(
  getClient: () => TypedSupabaseClient = requireSupabaseClient
): SearchProvider {
  return {
    id: "postgres-fts-trgm",
    label: "PostgreSQL FTS & pg_trgm",

    async search(input: SearchQuery): Promise<SearchResponse> {
      const parsed = searchQuerySchema.safeParse(input);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        throw new Error(firstIssue?.message ?? "Invalid search query.");
      }

      const validated = parsed.data;
      const filters = {
        ...buildEmptySearchFilters(),
        ...validated.filters,
      };

      const client = getClient();
      const rpcArgs: {
        p_query: string;
        p_sort_by: string;
        p_page: number;
        p_page_size: number;
        p_entity_types?: string[];
        p_domain_ids?: string[];
        p_difficulty?: string[];
        p_resource_types?: string[];
        p_access_types?: string[];
      } = {
        p_query: validated.query,
        p_sort_by: validated.sortBy,
        p_page: validated.page,
        p_page_size: validated.pageSize,
      };

      if (filters.entityTypes.length > 0) {
        rpcArgs.p_entity_types = filters.entityTypes;
      }
      if (filters.domainIds.length > 0) {
        rpcArgs.p_domain_ids = filters.domainIds;
      }
      if (filters.difficulty.length > 0) {
        rpcArgs.p_difficulty = filters.difficulty;
      }
      if (filters.resourceTypes.length > 0) {
        rpcArgs.p_resource_types = filters.resourceTypes;
      }
      if (filters.accessTypes.length > 0) {
        rpcArgs.p_access_types = filters.accessTypes;
      }

      const { data, error } = await client.rpc("search_knowledge", rpcArgs);
      if (error) {
        throw mapSearchError(error.message, "Failed to execute search.");
      }

      const rows = data;
      const firstRow = rows[0];
      const totalCount = firstRow ? asFiniteNumber(firstRow.total_count) : 0;
      const totalPages = totalCount === 0 ? 0 : Math.ceil(totalCount / validated.pageSize);

      const results: SearchResult[] = rows.map((row) => ({
        id: row.id,
        entityType: parseEntityType(row.entity_type),
        entityId: row.entity_id,
        title: asNonEmptyString(row.title),
        slug: asNonEmptyString(row.slug),
        canonicalIdentifier: asNullableNonEmptyString(row.canonical_identifier),
        summary: asNonEmptyString(row.summary),
        snippet: asNonEmptyString(row.snippet),
        aliases: parseAliasesList(row.aliases_list),
        domains: parseDomainBadges(row.domain_labels),
        difficulty: asNullableNonEmptyString(row.difficulty),
        resourceTypeKey: asNullableNonEmptyString(row.resource_type_key),
        resourceTypeLabel: asNullableNonEmptyString(row.resource_type_label),
        accessType: asNullableNonEmptyString(row.access_type),
        destinationRoute: asNonEmptyString(row.destination_route, "/"),
        relevanceScore: Number.isFinite(row.relevance_score) ? row.relevance_score : 0,
        matchContext: parseMatchContext(row.match_context),
        entityUpdatedAt: row.entity_updated_at,
      }));

      return {
        query: input.query,
        normalizedQuery: validated.query,
        results,
        totalCount,
        page: validated.page,
        pageSize: validated.pageSize,
        totalPages,
      };
    },

    async suggest(query: string, limit = 8): Promise<SearchSuggestion[]> {
      const parsed = suggestQuerySchema.safeParse({ query, limit });
      if (!parsed.success) {
        return [];
      }

      const client = getClient();
      const { data, error } = await client.rpc("suggest_knowledge", {
        p_query: parsed.data.query,
        p_limit: parsed.data.limit,
      });

      if (error) {
        throw mapSearchError(error.message, "Failed to fetch search suggestions.");
      }

      return data.map((row) => ({
        entityType: parseEntityType(row.entity_type),
        entityId: row.entity_id,
        title: asNonEmptyString(row.title),
        slug: asNonEmptyString(row.slug),
        subtitle: asNonEmptyString(row.subtitle),
        destinationRoute: asNonEmptyString(row.destination_route, "/"),
        matchKind: asNonEmptyString(row.match_kind, "match"),
      }));
    },

    async getFilterFacets(): Promise<SearchFilterFacets> {
      const client = getClient();
      const [domainsRes, categoriesRes] = await Promise.all([
        client
          .from("domains")
          .select("id, slug, name")
          .eq("status", "published")
          .order("display_order", { ascending: true })
          .order("name", { ascending: true }),
        client
          .from("resource_categories")
          .select("key, label")
          .order("display_order", { ascending: true })
          .order("label", { ascending: true }),
      ]);

      if (domainsRes.error) {
        throw new Error(domainsRes.error.message || "Failed to load search domain filters.");
      }
      if (categoriesRes.error) {
        throw new Error(categoriesRes.error.message || "Failed to load resource category filters.");
      }

      return {
        domains: domainsRes.data,
        resourceCategories: categoriesRes.data,
      };
    },

    async rebuildIndex(): Promise<number> {
      const client = getClient();
      const { data, error } = await client.rpc("rebuild_search_documents");
      if (error) {
        throw mapSearchError(error.message, "Failed to rebuild global search projection.");
      }
      return asFiniteNumber(data);
    },
  };
}
