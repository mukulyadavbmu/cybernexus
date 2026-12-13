import { ArrowLeft, Calendar, CheckCircle2, Clock, ExternalLink, Layers } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { BookmarkControlButton } from "@/modules/learning/components/BookmarkControlButton";
import { OfflineSaveButton } from "@/modules/offline/components/OfflineSaveButton";
import {
  NetworkRequirementNotice,
  OfflineSnapshotBanner,
  OfflineUnavailableCard,
} from "@/modules/offline/components/OfflineStatusBanner";
import { useOffline } from "@/modules/offline/hooks/useOffline";
import {
  getSavedResourceOffline,
  saveResourceForOffline,
} from "@/modules/offline/services/offlineContentService";
import type {
  OfflineContentRecord,
  OfflineResourceSnapshot,
} from "@/modules/offline/types/offline.types";
import {
  ResourceAccessBadge,
  ResourceAssociationBadge,
  ResourceStatusBadge,
} from "@/modules/resources/components/ResourceBadges";
import { ResourceTypeMetadataView } from "@/modules/resources/components/ResourceTypeMetadataView";
import { useVerifiedResourceDetailQuery } from "@/modules/resources/hooks/useResourceQueries";
import { validateExternalResourceUrl } from "@/modules/resources/utilities/urlSecurity";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { PageHeader } from "@/shared/components/page-header";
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
import { useDocumentTitle } from "@/shared/hooks/use-document-title";
import { formatEstimatedMinutes } from "@/shared/utilities/slug";

/**
 * Learner-facing detail view for a Verified external learning resource and its published concept associations.
 */
export function ResourceDetailPage(): React.JSX.Element {
  const { resourceSlug = "" } = useParams<{ resourceSlug: string }>();
  const configured = isSupabaseConfigured();
  const { isOnline, savedItems } = useOffline();
  const detailQuery = useVerifiedResourceDetailQuery(resourceSlug);
  const [offlineLookup, setOfflineLookup] = useState<{
    slug: string;
    resolved: boolean;
    result: { record: OfflineContentRecord; snapshot: OfflineResourceSnapshot } | null;
  }>({ slug: "", resolved: false, result: null });

  useEffect(() => {
    let active = true;
    if (!resourceSlug) return;
    void getSavedResourceOffline(resourceSlug)
      .then((res) => {
        if (!active) return;
        setOfflineLookup({ slug: resourceSlug, resolved: true, result: res });
      })
      .catch(() => {
        if (!active) return;
        setOfflineLookup({ slug: resourceSlug, resolved: true, result: null });
      });
    return () => {
      active = false;
    };
  }, [resourceSlug]);

  const offlineMatch =
    offlineLookup.slug === resourceSlug && offlineLookup.resolved ? offlineLookup.result : null;
  const offlineCheckDone = offlineLookup.slug === resourceSlug && offlineLookup.resolved;
  const liveData = detailQuery.data ?? null;
  const cachedRecord = !liveData && offlineMatch ? offlineMatch : null;
  const viewingOfflineCache = cachedRecord !== null;
  const activeData = liveData ?? cachedRecord?.snapshot.detail ?? null;
  const savedMeta = savedItems.find(
    (item) => item.entityType === "resource" && item.slug === resourceSlug
  );

  useDocumentTitle(activeData?.resource.title ?? "Resource Detail");

  if (!configured && !activeData) {
    if (!offlineCheckDone && !isOnline) {
      return <LoadingState label="Checking offline cache..." />;
    }
    if (!isOnline) {
      return <OfflineUnavailableCard title={resourceSlug || "Resource"} entityLabel="resource" />;
    }
    return (
      <EmptyState
        title="Local Supabase not configured"
        description="Configure local Supabase environment variables to view verified learning resource details."
        action={
          <Button variant="outline" size="sm" asChild>
            <Link to={ROUTES.RESOURCES}>Back to Resources</Link>
          </Button>
        }
      />
    );
  }

  if (!activeData && detailQuery.isLoading && isOnline) {
    return <LoadingState label="Loading resource details..." />;
  }

  if (!activeData && !isOnline) {
    if (!offlineCheckDone) {
      return <LoadingState label="Checking offline cache..." />;
    }
    return <OfflineUnavailableCard title={resourceSlug || "Resource"} entityLabel="resource" />;
  }

  if (!activeData && detailQuery.isError) {
    if (!offlineCheckDone) {
      return <LoadingState label="Checking offline cache..." />;
    }
    return (
      <ErrorState
        title="Unable to load resource"
        message={
          detailQuery.error instanceof Error
            ? detailQuery.error.message
            : "Failed to load resource detail."
        }
        onRetry={() => {
          void detailQuery.refetch();
        }}
      />
    );
  }

  const data = activeData;
  if (!data) {
    return (
      <EmptyState
        title="Resource not found"
        description="This resource either does not exist or is not currently Verified for learner access."
        action={
          <Button variant="outline" size="sm" asChild>
            <Link to={ROUTES.RESOURCES}>Back to Resources</Link>
          </Button>
        }
      />
    );
  }

  const { resource, category, concepts } = data;
  const safeDestination = validateExternalResourceUrl(resource.url).valid;

  return (
    <div className="space-y-6">
      {cachedRecord ? (
        <OfflineSnapshotBanner
          cachedAt={cachedRecord.record.cachedAt}
          versionLabel={cachedRecord.record.versionLabel}
          syncStatus={savedMeta?.syncStatus}
        />
      ) : null}

      <NetworkRequirementNotice
        featureName="External Destination URL"
        description="CyberNexus caches verified metadata and study guidance offline, while external websites still require active internet access."
      />

      <PageHeader
        title={resource.title}
        description={resource.description || "Human-verified external technical learning resource."}
        badge={category?.label ?? resource.resource_type_key}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!viewingOfflineCache ? (
              <>
                <OfflineSaveButton
                  entityType="resource"
                  slug={resource.slug}
                  onSave={() => saveResourceForOffline(data)}
                />
                <BookmarkControlButton entityType="resource" entityId={resource.id} />
              </>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <Link to={ROUTES.RESOURCES}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Resources
              </Link>
            </Button>
            {safeDestination ? (
              <Button size="sm" asChild>
                <a href={resource.url} target="_blank" rel="noopener noreferrer">
                  Open External Resource
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                </a>
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <ResourceStatusBadge status={resource.status} />
        <ResourceAccessBadge accessType={resource.access_type} />
        {resource.difficulty ? (
          <Badge variant="secondary" className="capitalize">
            {resource.difficulty}
          </Badge>
        ) : null}
        {resource.language ? <Badge variant="outline">Lang: {resource.language}</Badge> : null}
        {resource.estimated_minutes !== null ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-muted-foreground">
            <Clock className="h-3 w-3" aria-hidden="true" />
            {formatEstimatedMinutes(resource.estimated_minutes)}
          </span>
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Attribution &amp; Verification</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">Publisher</dt>
                  <dd className="mt-0.5 font-medium">{resource.publisher ?? "Unspecified"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">Author / Creator</dt>
                  <dd className="mt-0.5 font-medium">{resource.author ?? "Unspecified"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">Publication Date</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
                    <span>{resource.publication_date ?? "Unspecified"}</span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">Last Verified</dt>
                  <dd className="mt-0.5 flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                    <span>
                      {resource.last_verified_at
                        ? new Date(resource.last_verified_at).toLocaleDateString()
                        : "Pending timestamp"}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">License</dt>
                  <dd className="mt-0.5">{resource.license ?? "Unspecified"}</dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-muted-foreground">External URL</dt>
                  <dd className="mt-0.5 break-all font-mono text-xs text-muted-foreground">
                    {resource.url}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Category-Specific Metadata</CardTitle>
              <CardDescription>
                Structured attributes validated for {category?.label ?? resource.resource_type_key}.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ResourceTypeMetadataView metadata={resource.type_metadata} />
              {Object.keys(
                typeof resource.type_metadata === "object" && !Array.isArray(resource.type_metadata)
                  ? resource.type_metadata
                  : {}
              ).length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No category-specific supplemental metadata recorded.
                </p>
              ) : null}
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
                Related Published Concepts ({concepts.length})
              </CardTitle>
              <CardDescription>
                Concepts in CyberNexus backed by this resource. Unpublished drafts are hidden.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {concepts.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No published concepts are currently mapped to this resource.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {concepts.map(({ association, concept }) => (
                    <li
                      key={concept.id}
                      className="rounded-md border border-border bg-background/60 p-3 text-xs"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <ResourceAssociationBadge associationType={association.association_type} />
                      </div>
                      <Link
                        to={ROUTES.CONCEPT_DETAIL(concept.slug)}
                        className="block text-sm font-semibold text-foreground hover:text-primary hover:underline"
                      >
                        {concept.name}
                      </Link>
                      {association.relevance_description ? (
                        <p className="mt-1 text-muted-foreground">
                          {association.relevance_description}
                        </p>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </aside>
      </div>
    </div>
  );
}
