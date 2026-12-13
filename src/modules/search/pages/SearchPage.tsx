import { Database, History, Search, SlidersHorizontal, Wrench, X } from "lucide-react";
import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { NetworkRequirementNotice } from "@/modules/offline/components/OfflineStatusBanner";
import { SearchResultCard } from "@/modules/search/components/SearchResultCard";
import { ExecutionTypeBadge } from "@/modules/toolkit/components/ToolkitBadges";
import { searchToolkitCatalog } from "@/modules/toolkit/services/toolkitService";
import { Badge } from "@/shared/components/ui/badge";
import {
  useSearchFilterFacetsQuery,
  useSearchQuery,
} from "@/modules/search/hooks/useSearchQueries";
import {
  isValidSearchEntityType,
  isValidSearchSortOption,
  normalizeSearchText,
  SEARCH_ACCESS_TYPE_VALUES,
  SEARCH_DIFFICULTY_VALUES,
  SEARCH_PAGE_SIZE_DEFAULT,
  SEARCH_QUERY_MAX_LENGTH,
  searchQuerySchema,
} from "@/modules/search/schemas/search.schemas";
import type { SearchEntityType, SearchSortOption } from "@/modules/search/types/search.types";
import {
  clearRecentSearches,
  getRecentSearches,
  recordRecentSearch,
} from "@/modules/search/utilities/recentSearches";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { PageHeader } from "@/shared/components/page-header";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/components/ui/card";
import { Input } from "@/shared/components/ui/input";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

const ENTITY_TABS: { id: "all" | SearchEntityType; label: string }[] = [
  { id: "all", label: "All Results" },
  { id: "domain", label: "Domains" },
  { id: "concept", label: "Concepts" },
  { id: "resource", label: "Resources" },
];

interface SearchInputBarProps {
  initialQuery: string;
  onSubmitQuery: (nextQuery: string) => void;
  onClearQuery: () => void;
}

function SearchInputBar({
  initialQuery,
  onSubmitQuery,
  onClearQuery,
}: SearchInputBarProps): React.JSX.Element {
  const [draftQuery, setDraftQuery] = useState(initialQuery);
  const [validationError, setValidationError] = useState<string | null>(null);

  const handleSubmit = (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const cleaned = normalizeSearchText(draftQuery);
    if (cleaned.length === 0) {
      setValidationError(null);
      onClearQuery();
      return;
    }

    const parsed = searchQuerySchema.safeParse({ query: cleaned });
    if (!parsed.success) {
      setValidationError(parsed.error.issues[0]?.message ?? "Enter a valid search query.");
      return;
    }

    setValidationError(null);
    onSubmitQuery(parsed.data.query);
  };

  return (
    <div className="space-y-2">
      <form onSubmit={handleSubmit} role="search" className="flex flex-col gap-2 sm:flex-row">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={draftQuery}
            maxLength={SEARCH_QUERY_MAX_LENGTH}
            aria-label="Search knowledge and resources"
            placeholder="Search domains, concepts, aliases (e.g. BOLA, XSS), CVEs, C++, or resources..."
            onChange={(event) => {
              setDraftQuery(event.target.value);
              if (validationError) {
                setValidationError(null);
              }
            }}
            className="pl-9 pr-9"
          />
          {draftQuery.length > 0 ? (
            <button
              type="button"
              aria-label="Clear search query"
              onClick={() => {
                setDraftQuery("");
                setValidationError(null);
                onClearQuery();
              }}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          ) : null}
        </div>
        <Button type="submit">Search</Button>
      </form>
      {validationError ? (
        <p role="alert" className="text-xs text-destructive">
          {validationError}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Full-page unified search workspace synchronized with URL query parameters.
 * Searches Domains, Concepts (published revisions & aliases), and Verified Resources
 * through the SearchProvider abstraction.
 */
export function SearchPage(): React.JSX.Element {
  useDocumentTitle("Global Search");
  const configured = isSupabaseConfigured();
  const [searchParams, setSearchParams] = useSearchParams();
  const [recentSearches, setRecentSearches] = useState<string[]>(() => getRecentSearches());

  const rawQuery = searchParams.get("q") ?? "";
  const activeQuery = normalizeSearchText(rawQuery);
  const typeParam = searchParams.get("type") ?? "";
  const selectedEntityType: "all" | SearchEntityType = isValidSearchEntityType(typeParam)
    ? typeParam
    : "all";
  const selectedDomainId = searchParams.get("domain") ?? "";
  const selectedDifficulty = searchParams.get("difficulty") ?? "";
  const selectedResourceType = searchParams.get("category") ?? "";
  const selectedAccessType = searchParams.get("access") ?? "";
  const sortParam = searchParams.get("sort") ?? "";
  const sortBy: SearchSortOption = isValidSearchSortOption(sortParam) ? sortParam : "relevance";
  const parsedPage = Number.parseInt(searchParams.get("page") ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1;

  const updateParams = (updates: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams);
    for (const [key, val] of Object.entries(updates)) {
      if (val === null || val.trim().length === 0) {
        next.delete(key);
      } else {
        next.set(key, val);
      }
    }
    if (resetPage) {
      next.delete("page");
    }
    setSearchParams(next);
  };

  const handleSubmitQuery = (nextQuery: string) => {
    const clean = normalizeSearchText(nextQuery);
    setRecentSearches(recordRecentSearch(clean));
    updateParams({ q: clean }, true);
  };

  const handleClearQuery = () => {
    updateParams({ q: null }, true);
  };

  const resetFilters = () => {
    updateParams(
      {
        type: null,
        domain: null,
        difficulty: null,
        category: null,
        access: null,
        sort: null,
      },
      true
    );
  };

  const hasActiveFilters =
    selectedEntityType !== "all" ||
    selectedDomainId.length > 0 ||
    selectedDifficulty.length > 0 ||
    selectedResourceType.length > 0 ||
    selectedAccessType.length > 0 ||
    sortBy !== "relevance";

  const facetsQuery = useSearchFilterFacetsQuery();
  const queryValidation =
    activeQuery.length > 0 ? searchQuerySchema.safeParse({ query: activeQuery }) : null;
  const queryIsValid = queryValidation?.success ?? false;

  const searchQuery = useSearchQuery({
    query: queryIsValid ? activeQuery : "",
    filters: {
      entityTypes: selectedEntityType === "all" ? [] : [selectedEntityType],
      domainIds: selectedDomainId.length > 0 ? [selectedDomainId] : [],
      difficulty: selectedDifficulty.length > 0 ? [selectedDifficulty] : [],
      resourceTypes: selectedResourceType.length > 0 ? [selectedResourceType] : [],
      accessTypes: selectedAccessType.length > 0 ? [selectedAccessType] : [],
    },
    sortBy,
    page,
    pageSize: SEARCH_PAGE_SIZE_DEFAULT,
  });

  const response = searchQuery.data;
  const toolkitMatches =
    queryIsValid && selectedEntityType === "all" ? searchToolkitCatalog(activeQuery, 6) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global Search"
        description="Search across knowledge domains, recursive concepts, canonical aliases, and verified learning resources."
        badge="FTS & pg_trgm"
      />

      <NetworkRequirementNotice
        featureName="Live Database Search"
        description="Full-text search across Supabase requires an internet connection. Offline browser-local toolkit matching above remains available for catalog utilities."
      />

      <Card>
        <CardContent className="space-y-4 pt-5">
          <SearchInputBar
            key={activeQuery}
            initialQuery={activeQuery}
            onSubmitQuery={handleSubmitQuery}
            onClearQuery={handleClearQuery}
          />

          {recentSearches.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1 text-muted-foreground">
                <History className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Recent:</span>
              </span>
              {recentSearches.map((term) => (
                <Button
                  key={term}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    handleSubmitQuery(term);
                  }}
                >
                  {term}
                </Button>
              ))}
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => {
                  setRecentSearches(clearRecentSearches());
                }}
              >
                Clear history
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {!configured ? (
        <EmptyState
          icon={Database}
          title="Local Supabase not configured"
          description="Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local to execute full-text and typo-tolerant search queries."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Filter by result entity type"
              className="flex flex-wrap gap-2"
            >
              {ENTITY_TABS.map((tab) => (
                <Button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={selectedEntityType === tab.id}
                  variant={selectedEntityType === tab.id ? "default" : "outline"}
                  size="sm"
                  onClick={() => {
                    updateParams({ type: tab.id === "all" ? null : tab.id }, true);
                  }}
                >
                  {tab.label}
                </Button>
              ))}
            </div>

            {hasActiveFilters ? (
              <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                Reset filters
              </Button>
            ) : null}
          </div>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <SlidersHorizontal className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
                <span>Refine &amp; Sort Results</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1">
                <label
                  htmlFor="search-filter-domain"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Knowledge Domain
                </label>
                <select
                  id="search-filter-domain"
                  value={selectedDomainId}
                  onChange={(event) => {
                    updateParams({ domain: event.target.value || null }, true);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs"
                >
                  <option value="">All Domains</option>
                  {(facetsQuery.data?.domains ?? []).map((dom) => (
                    <option key={dom.id} value={dom.id}>
                      {dom.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="search-filter-difficulty"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Difficulty
                </label>
                <select
                  id="search-filter-difficulty"
                  value={selectedDifficulty}
                  onChange={(event) => {
                    updateParams({ difficulty: event.target.value || null }, true);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs"
                >
                  <option value="">All Levels</option>
                  {SEARCH_DIFFICULTY_VALUES.map((level) => (
                    <option key={level} value={level}>
                      {level}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="search-filter-category"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Resource Category
                </label>
                <select
                  id="search-filter-category"
                  value={selectedResourceType}
                  onChange={(event) => {
                    updateParams({ category: event.target.value || null }, true);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs"
                >
                  <option value="">All Categories</option>
                  {(facetsQuery.data?.resourceCategories ?? []).map((cat) => (
                    <option key={cat.key} value={cat.key}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="search-filter-access"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Access Type
                </label>
                <select
                  id="search-filter-access"
                  value={selectedAccessType}
                  onChange={(event) => {
                    updateParams({ access: event.target.value || null }, true);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs"
                >
                  <option value="">All Access Types</option>
                  {SEARCH_ACCESS_TYPE_VALUES.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="search-sort-by"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Sort Order
                </label>
                <select
                  id="search-sort-by"
                  value={sortBy}
                  onChange={(event) => {
                    updateParams(
                      { sort: event.target.value === "relevance" ? null : event.target.value },
                      true
                    );
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground shadow-xs"
                >
                  <option value="relevance">Relevance</option>
                  <option value="alphabetical">Alphabetical (A–Z)</option>
                  <option value="recent">Recently Updated</option>
                </select>
              </div>
            </CardContent>
          </Card>

          {activeQuery.length === 0 ? (
            <EmptyState
              icon={Search}
              title="Enter a search query to discover CyberNexus"
              description="Try searching by domain name, concept title, alias (like BOLA or XSS), canonical ID (CVE-2026), programming keyword (C++, C#, .NET), or verified resource metadata."
            />
          ) : queryValidation && !queryValidation.success ? (
            <ErrorState
              title="Invalid search query"
              message={
                queryValidation.error.issues[0]?.message ??
                "Check your search query length and syntax."
              }
            />
          ) : searchQuery.isLoading ? (
            <LoadingState label="Searching domains, concepts, aliases, and verified resources..." />
          ) : searchQuery.isError ? (
            <ErrorState
              title="Search request failed"
              message={searchQuery.error.message}
              onRetry={() => {
                void searchQuery.refetch();
              }}
            />
          ) : !response || response.totalCount === 0 ? (
            <EmptyState
              icon={Search}
              title={`No published or verified matches for "${activeQuery}"`}
              description="Only published domains, published concepts, and verified resources appear in search. Check your spelling or loosen active filters."
              action={
                hasActiveFilters ? (
                  <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                    Clear active filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  Found <strong className="text-foreground">{String(response.totalCount)}</strong>{" "}
                  {response.totalCount === 1 ? "result" : "results"} for{" "}
                  <strong className="text-foreground">
                    &ldquo;{response.normalizedQuery}&rdquo;
                  </strong>
                  {searchQuery.isFetching ? " (updating...)" : ""}
                </span>
                <span>
                  Page {String(response.page)} of {String(response.totalPages)}
                </span>
              </div>

              <div className="space-y-3">
                {response.results.map((result) => (
                  <SearchResultCard key={result.id} result={result} />
                ))}
              </div>

              {response.totalPages > 1 ? (
                <nav
                  aria-label="Search results pagination"
                  className="flex items-center justify-between border-t border-border pt-4"
                >
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={response.page <= 1}
                    onClick={() => {
                      updateParams({ page: String(response.page - 1) }, false);
                    }}
                  >
                    Previous page
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    Page {String(response.page)} of {String(response.totalPages)}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={response.page >= response.totalPages}
                    onClick={() => {
                      updateParams({ page: String(response.page + 1) }, false);
                    }}
                  >
                    Next page
                  </Button>
                </nav>
              ) : null}
            </div>
          )}
        </>
      )}

      {toolkitMatches.length > 0 ? (
        <section aria-label="Toolkit matches" className="space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Wrench className="h-4 w-4 text-primary" aria-hidden="true" />
              Practical Toolkit Matches ({String(toolkitMatches.length)})
            </h2>
            <span className="text-xs text-muted-foreground">
              Browser utilities & external tool directory
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {toolkitMatches.map((entry) => (
              <Link
                key={`${entry.kind}-${entry.slug}`}
                to={entry.route}
                className="rounded-md border border-border bg-card p-3 text-xs transition-colors hover:border-primary/40 hover:bg-accent/30"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <Badge variant="secondary">{entry.categoryLabel}</Badge>
                  <ExecutionTypeBadge executionType={entry.executionType} />
                </div>
                <p className="mt-2 font-semibold text-foreground">{entry.title}</p>
                <p className="mt-1 line-clamp-2 text-muted-foreground">{entry.description}</p>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
