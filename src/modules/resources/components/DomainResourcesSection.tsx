import { BookOpen } from "lucide-react";
import { useState } from "react";
import type { ResourceRow } from "@/lib/supabase";
import { ResourceCard } from "@/modules/resources/components/ResourceCard";
import {
  useDomainResourcesQuery,
  useResourceCategoriesQuery,
} from "@/modules/resources/hooks/useResourceQueries";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

interface DomainResourcesSectionProps {
  domainId: string;
  domainName: string;
  offlineResources?: ResourceRow[];
}

/**
 * Displays verified learning resources mapped to published concepts within a domain.
 */
export function DomainResourcesSection({
  domainId,
  domainName,
  offlineResources,
}: DomainResourcesSectionProps): React.JSX.Element {
  const [page, setPage] = useState(1);
  const categoriesQuery = useResourceCategoriesQuery();
  const domainResourcesQuery = useDomainResourcesQuery(domainId, { page, pageSize: 6 });

  const categoryMap = new Map(
    (categoriesQuery.data ?? []).map((category) => [category.key, category.label])
  );

  const usingOfflineSnapshot = offlineResources !== undefined;
  const resolvedItems = offlineResources ?? domainResourcesQuery.data?.items ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
          Verified Resources in {domainName}
        </CardTitle>
        <CardDescription>
          Verified resources linked across published concepts in this domain.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {!usingOfflineSnapshot && domainResourcesQuery.isLoading ? (
          <LoadingState label="Loading domain resources..." />
        ) : !usingOfflineSnapshot && domainResourcesQuery.isError ? (
          <ErrorState
            message={
              domainResourcesQuery.error instanceof Error
                ? domainResourcesQuery.error.message
                : "Failed to load domain resources."
            }
            onRetry={() => {
              void domainResourcesQuery.refetch();
            }}
          />
        ) : resolvedItems.length === 0 ? (
          <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
            No verified resources are currently linked to published concepts in this domain.
          </p>
        ) : (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              {resolvedItems.map((resource) => (
                <ResourceCard
                  key={resource.id}
                  resource={resource}
                  categoryLabel={categoryMap.get(resource.resource_type_key)}
                />
              ))}
            </div>

            {!usingOfflineSnapshot &&
            domainResourcesQuery.data &&
            domainResourcesQuery.data.totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                <span>
                  Page {domainResourcesQuery.data.page} of {domainResourcesQuery.data.totalPages} (
                  {domainResourcesQuery.data.totalCount} verified)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1}
                    onClick={() => {
                      setPage((p) => Math.max(1, p - 1));
                    }}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= domainResourcesQuery.data.totalPages}
                    onClick={() => {
                      setPage((p) => p + 1);
                    }}
                  >
                    Next
                  </Button>
                </div>
              </div>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
  );
}
