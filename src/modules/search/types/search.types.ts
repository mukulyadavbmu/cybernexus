import type { SearchEntityType, SearchMatchContext, SearchSortOption } from "@/lib/supabase";

export type { SearchEntityType, SearchMatchContext, SearchSortOption };

export interface SearchDomainBadge {
  id: string;
  slug: string;
  name: string;
}

export interface SearchFilters {
  entityTypes: SearchEntityType[];
  domainIds: string[];
  difficulty: string[];
  resourceTypes: string[];
  accessTypes: string[];
}

export interface SearchQuery {
  query: string;
  filters?: Partial<SearchFilters>;
  sortBy?: SearchSortOption;
  page?: number;
  pageSize?: number;
}

export interface SearchResult {
  id: string;
  entityType: SearchEntityType;
  entityId: string;
  title: string;
  slug: string;
  canonicalIdentifier: string | null;
  summary: string;
  snippet: string;
  aliases: string[];
  domains: SearchDomainBadge[];
  difficulty: string | null;
  resourceTypeKey: string | null;
  resourceTypeLabel: string | null;
  accessType: string | null;
  destinationRoute: string;
  relevanceScore: number;
  matchContext: SearchMatchContext;
  entityUpdatedAt: string;
}

export interface SearchSuggestion {
  entityType: SearchEntityType;
  entityId: string;
  title: string;
  slug: string;
  subtitle: string;
  destinationRoute: string;
  matchKind: string;
}

export interface SearchResponse {
  query: string;
  normalizedQuery: string;
  results: SearchResult[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface SearchFilterDomainOption {
  id: string;
  slug: string;
  name: string;
}

export interface SearchFilterCategoryOption {
  key: string;
  label: string;
}

export interface SearchFilterFacets {
  domains: SearchFilterDomainOption[];
  resourceCategories: SearchFilterCategoryOption[];
}

export interface SearchProvider {
  readonly id: string;
  readonly label: string;
  search: (input: SearchQuery) => Promise<SearchResponse>;
  suggest: (query: string, limit?: number) => Promise<SearchSuggestion[]>;
  getFilterFacets: () => Promise<SearchFilterFacets>;
  rebuildIndex?: () => Promise<number>;
}
