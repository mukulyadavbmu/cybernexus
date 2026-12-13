import { BookOpen, Database } from "lucide-react";
import { useState } from "react";
import {
  isSupabaseConfigured,
  type ResourceAccessType,
  type ResourceDifficulty,
} from "@/lib/supabase";
import { ResourceCard } from "@/modules/resources/components/ResourceCard";
import {
  useResourceCategoriesQuery,
  useVerifiedResourcesQuery,
} from "@/modules/resources/hooks/useResourceQueries";
import {
  RESOURCE_ACCESS_LABELS,
  RESOURCE_ACCESS_TYPE_VALUES,
  RESOURCE_DIFFICULTY_VALUES,
  type ResourceSortOption,
} from "@/modules/resources/schemas/resource.schemas";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { PageHeader } from "@/shared/components/page-header";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

/**
 * Learner-facing resource discovery directory showing strictly Verified resources
 * with database-backed category, difficulty, access-type filtering, sorting, and pagination.
 */
export function ResourcesPage(): React.JSX.Element {
  useDocumentTitle("Learning Resources");
  const configured = isSupabaseConfigured();

  const [resourceTypeKey, setResourceTypeKey] = useState("");
  const [difficulty, setDifficulty] = useState<ResourceDifficulty | "">("");
  const [accessType, setAccessType] = useState<ResourceAccessType | "">("");
  const [sortBy, setSortBy] = useState<ResourceSortOption>("title_asc");
  const [page, setPage] = useState(1);

  const categoriesQuery = useResourceCategoriesQuery();
  const resourcesQuery = useVerifiedResourcesQuery({
    resourceTypeKey: resourceTypeKey || undefined,
    difficulty: difficulty || undefined,
    accessType: accessType || undefined,
    sortBy,
    page,
    pageSize: 12,
  });

  const categoryMap = new Map((categoriesQuery.data ?? []).map((cat) => [cat.key, cat.label]));

  const resetFilters = () => {
    setResourceTypeKey("");
    setDifficulty("");
    setAccessType("");
    setSortBy("title_asc");
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning Resources"
        description="Browse human-verified documentation, textbooks, research papers, RFCs, repositories, labs, and courses connected to CyberNexus concepts."
        badge="Verified Directory"
      />

      {!configured ? (
        <EmptyState
          icon={Database}
          title="Local Supabase not configured"
          description="Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env.local to browse verified resources from your local database."
        />
      ) : (
        <>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">Filter &amp; Sort Resources</CardTitle>
              <CardDescription>
                Showing Verified resources only. Filters and pagination execute against the
                database.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="space-y-1">
                <label
                  htmlFor="filter-resource-type"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Category
                </label>
                <select
                  id="filter-resource-type"
                  value={resourceTypeKey}
                  onChange={(e) => {
                    setResourceTypeKey(e.target.value);
                    setPage(1);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                >
                  <option value="">All Categories</option>
                  {(categoriesQuery.data ?? []).map((cat) => (
                    <option key={cat.key} value={cat.key}>
                      {cat.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="filter-resource-difficulty"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Difficulty
                </label>
                <select
                  id="filter-resource-difficulty"
                  value={difficulty}
                  onChange={(e) => {
                    setDifficulty(e.target.value as ResourceDifficulty | "");
                    setPage(1);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                >
                  <option value="">All Difficulties</option>
                  {RESOURCE_DIFFICULTY_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="filter-resource-access"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Access Type
                </label>
                <select
                  id="filter-resource-access"
                  value={accessType}
                  onChange={(e) => {
                    setAccessType(e.target.value as ResourceAccessType | "");
                    setPage(1);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                >
                  <option value="">All Access Types</option>
                  {RESOURCE_ACCESS_TYPE_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {RESOURCE_ACCESS_LABELS[val]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="sort-resources"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Sort Order
                </label>
                <select
                  id="sort-resources"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as ResourceSortOption);
                    setPage(1);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs"
                >
                  <option value="title_asc">Title (A &ndash; Z)</option>
                  <option value="title_desc">Title (Z &ndash; A)</option>
                  <option value="verified_recent">Recently Verified</option>
                  <option value="newest">Recently Added</option>
                </select>
              </div>

              <div className="flex items-end">
                <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                  Reset Filters
                </Button>
              </div>
            </CardContent>
          </Card>

          {resourcesQuery.isLoading ? (
            <LoadingState label="Loading verified learning resources..." />
          ) : resourcesQuery.isError ? (
            <ErrorState
              title="Unable to load learning resources"
              message={
                resourcesQuery.error instanceof Error
                  ? resourcesQuery.error.message
                  : "Failed to query resource directory."
              }
              onRetry={() => {
                void resourcesQuery.refetch();
              }}
            />
          ) : !resourcesQuery.data || resourcesQuery.data.items.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="No matching verified resources"
              description="No Verified learning resources match the active filters. Unverified, broken, and archived resources are excluded from learner discovery."
              action={
                resourceTypeKey || difficulty || accessType ? (
                  <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                    Clear Filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {resourcesQuery.data.items.map((resource) => (
                  <ResourceCard
                    key={resource.id}
                    resource={resource}
                    categoryLabel={categoryMap.get(resource.resource_type_key)}
                  />
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4 text-sm text-muted-foreground">
                <span>
                  Page {resourcesQuery.data.page} of {resourcesQuery.data.totalPages} (
                  {resourcesQuery.data.totalCount} verified resources)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage((prev) => Math.max(1, prev - 1));
                    }}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={page >= resourcesQuery.data.totalPages}
                    onClick={() => {
                      setPage((prev) => prev + 1);
                    }}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
