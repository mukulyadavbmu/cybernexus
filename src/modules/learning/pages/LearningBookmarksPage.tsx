import { ArrowUpRight, Bookmark, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { LearningSubnav } from "@/modules/learning/components/LearningSubnav";
import {
  useBookmarkMutations,
  useUserBookmarksQuery,
} from "@/modules/learning/hooks/useLearningQueries";
import { BOOKMARK_ENTITY_TYPE_VALUES } from "@/modules/learning/schemas/learning.schemas";
import type { BookmarkEntityType } from "@/modules/learning/types/learning.types";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { PageHeader } from "@/shared/components/page-header";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

export function LearningBookmarksPage(): React.JSX.Element {
  useDocumentTitle("Saved Bookmarks");
  const configured = isSupabaseConfigured();

  const [entityTypeFilter, setEntityTypeFilter] = useState<"all" | BookmarkEntityType>("all");
  const bookmarksQuery = useUserBookmarksQuery(
    entityTypeFilter === "all" ? undefined : entityTypeFilter
  );
  const { removeById } = useBookmarkMutations();

  if (!configured) {
    return (
      <div className="space-y-6">
        <PageHeader title="Saved Bookmarks" description="Access saved knowledge items." />
        <EmptyState
          title="Local Supabase not configured"
          description="Set local Supabase env vars to manage bookmarks."
        />
      </div>
    );
  }

  const bookmarks = bookmarksQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Saved Bookmarks"
        description="Quick access to your bookmarked domains, canonical concepts, and verified resources."
        badge="Personal Library"
      />

      <LearningSubnav />

      <div
        role="tablist"
        aria-label="Filter bookmarks by entity type"
        className="flex flex-wrap gap-2"
      >
        {(["all", ...BOOKMARK_ENTITY_TYPE_VALUES] as const).map((tab) => (
          <Button
            key={tab}
            type="button"
            role="tab"
            size="sm"
            aria-selected={entityTypeFilter === tab}
            variant={entityTypeFilter === tab ? "default" : "outline"}
            onClick={() => {
              setEntityTypeFilter(tab);
            }}
            className="capitalize"
          >
            {tab === "all" ? "All Bookmarks" : `${tab}s`}
          </Button>
        ))}
      </div>

      {bookmarksQuery.isLoading ? (
        <LoadingState label="Loading saved bookmarks..." />
      ) : bookmarksQuery.isError ? (
        <ErrorState
          title="Unable to load bookmarks"
          message={bookmarksQuery.error.message}
          onRetry={() => {
            void bookmarksQuery.refetch();
          }}
        />
      ) : bookmarks.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved bookmarks yet"
          description="Use the Bookmark button on any Domain, Concept, or Verified Resource detail page to save items here."
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {bookmarks.map((item) => (
            <Card key={item.id}>
              <CardContent className="flex items-start justify-between gap-3 pt-5">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="capitalize">
                      {item.entityType}
                    </Badge>
                    {item.categoryLabel ? (
                      <Badge variant="secondary">{item.categoryLabel}</Badge>
                    ) : null}
                    {!item.isAvailable ? (
                      <Badge variant="destructive">Archived or unavailable</Badge>
                    ) : null}
                  </div>

                  {item.isAvailable && item.destinationRoute ? (
                    <Link
                      to={item.destinationRoute}
                      className="inline-flex items-center gap-1 font-semibold text-foreground hover:text-primary"
                    >
                      <span className="truncate">{item.entityTitle}</span>
                      <ArrowUpRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                    </Link>
                  ) : (
                    <p className="font-semibold text-muted-foreground">{item.entityTitle}</p>
                  )}

                  <p className="text-xs text-muted-foreground">
                    Saved {new Date(item.createdAt).toLocaleDateString()}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Remove bookmark ${item.entityTitle}`}
                  disabled={removeById.isPending}
                  onClick={() => {
                    void removeById.mutateAsync(item.id);
                  }}
                >
                  <Trash2 className="h-4 w-4 text-destructive" aria-hidden="true" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
