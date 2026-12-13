import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  buildEmptySearchFilters,
  normalizeSearchText,
  SEARCH_PAGE_SIZE_DEFAULT,
  SUGGEST_QUERY_MIN_LENGTH,
} from "@/modules/search/schemas/search.schemas";
import { getSearchProvider } from "@/modules/search/services/searchService";
import type { SearchFilters, SearchSortOption } from "@/modules/search/types/search.types";

export const searchKeys = {
  all: ["search"] as const,
  facets: () => [...searchKeys.all, "facets"] as const,
  results: (
    query: string,
    filters: SearchFilters,
    sortBy: SearchSortOption,
    page: number,
    pageSize: number
  ) => [...searchKeys.all, "results", { query, filters, sortBy, page, pageSize }] as const,
  suggestions: (query: string, limit: number) =>
    [...searchKeys.all, "suggestions", { query, limit }] as const,
};

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState<T>(value);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);

    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);

  return debounced;
}

export interface UseSearchQueryParams {
  query: string;
  filters?: Partial<SearchFilters>;
  sortBy?: SearchSortOption;
  page?: number;
  pageSize?: number;
}

export function useSearchQuery({
  query,
  filters,
  sortBy = "relevance",
  page = 1,
  pageSize = SEARCH_PAGE_SIZE_DEFAULT,
}: UseSearchQueryParams) {
  const configured = isSupabaseConfigured();
  const normalizedQuery = normalizeSearchText(query);
  const resolvedFilters: SearchFilters = {
    ...buildEmptySearchFilters(),
    ...filters,
  };

  return useQuery({
    queryKey: searchKeys.results(normalizedQuery, resolvedFilters, sortBy, page, pageSize),
    queryFn: () =>
      getSearchProvider().search({
        query: normalizedQuery,
        filters: resolvedFilters,
        sortBy,
        page,
        pageSize,
      }),
    enabled: configured && normalizedQuery.length >= 1,
    staleTime: 30_000,
    placeholderData: (previousData) => previousData,
  });
}

export function useSearchSuggestionsQuery(query: string, limit = 8) {
  const configured = isSupabaseConfigured();
  const debouncedQuery = useDebouncedValue(normalizeSearchText(query), 220);

  return useQuery({
    queryKey: searchKeys.suggestions(debouncedQuery, limit),
    queryFn: () => getSearchProvider().suggest(debouncedQuery, limit),
    enabled: configured && debouncedQuery.length >= SUGGEST_QUERY_MIN_LENGTH,
    staleTime: 30_000,
  });
}

export function useSearchFilterFacetsQuery() {
  const configured = isSupabaseConfigured();

  return useQuery({
    queryKey: searchKeys.facets(),
    queryFn: () => getSearchProvider().getFilterFacets(),
    enabled: configured,
    staleTime: 5 * 60_000,
  });
}

export function useRebuildSearchIndexMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => {
      const provider = getSearchProvider();
      if (!provider.rebuildIndex) {
        throw new Error("Active search provider does not expose a manual rebuild operation.");
      }
      return provider.rebuildIndex();
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: searchKeys.all });
    },
  });
}
