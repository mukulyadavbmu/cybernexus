import { BookOpen, ExternalLink } from "lucide-react";
import { Link } from "react-router";
import {
  ResourceAccessBadge,
  ResourceAssociationBadge,
} from "@/modules/resources/components/ResourceBadges";
import { useConceptResourcesQuery } from "@/modules/resources/hooks/useResourceQueries";
import type { ConceptAttachedResource } from "@/modules/resources/types/resource.types";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";
import { ROUTES } from "@/shared/constants/navigation";

interface ConceptResourcesSectionProps {
  conceptId: string;
  offlineResources?: ConceptAttachedResource[];
}

/**
 * Displays verified learning resources attached to a published concept (explicitly stating when none are attached per SRS FR-042).
 */
export function ConceptResourcesSection({
  conceptId,
  offlineResources,
}: ConceptResourcesSectionProps): React.JSX.Element {
  const resourcesQuery = useConceptResourcesQuery(conceptId);
  const usingOfflineSnapshot = offlineResources !== undefined;
  const resolvedResources = offlineResources ?? resourcesQuery.data ?? [];

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
          Verified Learning Resources
        </CardTitle>
        <CardDescription>
          Human-verified external documentation, papers, courses, labs, and repositories for this
          concept.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!usingOfflineSnapshot && resourcesQuery.isLoading ? (
          <LoadingState label="Loading verified concept resources..." />
        ) : !usingOfflineSnapshot && resourcesQuery.isError ? (
          <ErrorState
            message={
              resourcesQuery.error instanceof Error
                ? resourcesQuery.error.message
                : "Unable to load concept resources."
            }
            onRetry={() => {
              void resourcesQuery.refetch();
            }}
          />
        ) : resolvedResources.length === 0 ? (
          <p className="rounded-md border border-dashed border-border p-4 text-sm text-muted-foreground">
            No verified learning resources are currently linked to this concept. CyberNexus
            withholds unverified or unreviewed URLs by default.
          </p>
        ) : (
          <div className="space-y-3">
            {resolvedResources.map(({ association, resource, categoryLabel }) => {
              const safeUrl = validateExternalResourceUrl(resource.url).valid;
              return (
                <div
                  key={resource.id}
                  className="flex flex-col gap-2 rounded-md border border-border bg-background/50 p-3 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ResourceAssociationBadge associationType={association.association_type} />
                      <Badge variant="outline">{categoryLabel ?? resource.resource_type_key}</Badge>
                      <ResourceAccessBadge accessType={resource.access_type} />
                    </div>
                    <Link
                      to={ROUTES.RESOURCE_DETAIL(resource.slug)}
                      className="block text-sm font-semibold text-foreground hover:text-primary hover:underline"
                    >
                      {resource.title}
                    </Link>
                    {association.relevance_description ? (
                      <p className="text-xs text-muted-foreground">
                        {association.relevance_description}
                      </p>
                    ) : resource.description ? (
                      <p className="line-clamp-2 text-xs text-muted-foreground">
                        {resource.description}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {safeUrl ? (
                      <Button variant="outline" size="sm" asChild>
                        <a href={resource.url} target="_blank" rel="noopener noreferrer">
                          Open
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      </Button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
