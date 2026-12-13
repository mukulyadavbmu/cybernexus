import { ArrowLeft, FolderTree } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { ConceptTree } from "@/modules/knowledge/components/ConceptTree";
import {
  useDomainBySlugQuery,
  useDomainConceptTreeQuery,
} from "@/modules/knowledge/hooks/useKnowledgeQueries";
import { knowledgeService } from "@/modules/knowledge/services/knowledgeService";
import { BookmarkControlButton } from "@/modules/learning/components/BookmarkControlButton";
import { OfflineSaveButton } from "@/modules/offline/components/OfflineSaveButton";
import {
  OfflineSnapshotBanner,
  OfflineUnavailableCard,
} from "@/modules/offline/components/OfflineStatusBanner";
import { useOffline } from "@/modules/offline/hooks/useOffline";
import {
  getSavedDomainOffline,
  saveDomainForOffline,
} from "@/modules/offline/services/offlineContentService";
import type {
  OfflineContentRecord,
  OfflineDomainSnapshot,
} from "@/modules/offline/types/offline.types";
import { DomainResourcesSection } from "@/modules/resources/components/DomainResourcesSection";
import { resourceService } from "@/modules/resources/services/resourceService";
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
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

/**
 * Domain detail view rendering the recursive arbitrary-depth concept hierarchy for a domain.
 */
export function DomainDetailPage(): React.JSX.Element {
  const { domainSlug = "" } = useParams<{ domainSlug: string }>();
  const configured = isSupabaseConfigured();
  const { isOnline, savedItems } = useOffline();

  const domainQuery = useDomainBySlugQuery(domainSlug);
  const treeQuery = useDomainConceptTreeQuery(domainQuery.data?.id);
  const [offlineLookup, setOfflineLookup] = useState<{
    slug: string;
    resolved: boolean;
    result: { record: OfflineContentRecord; snapshot: OfflineDomainSnapshot } | null;
  }>({ slug: "", resolved: false, result: null });

  useEffect(() => {
    let active = true;
    if (!domainSlug) return;
    void getSavedDomainOffline(domainSlug)
      .then((res) => {
        if (!active) return;
        setOfflineLookup({ slug: domainSlug, resolved: true, result: res });
      })
      .catch(() => {
        if (!active) return;
        setOfflineLookup({ slug: domainSlug, resolved: true, result: null });
      });
    return () => {
      active = false;
    };
  }, [domainSlug]);

  const offlineMatch =
    offlineLookup.slug === domainSlug && offlineLookup.resolved ? offlineLookup.result : null;
  const offlineCheckDone = offlineLookup.slug === domainSlug && offlineLookup.resolved;
  const liveDomain = domainQuery.data ?? null;
  const cachedRecord = !liveDomain && offlineMatch ? offlineMatch : null;
  const viewingOfflineCache = cachedRecord !== null;
  const domain = liveDomain ?? cachedRecord?.snapshot.domain ?? null;
  const resolvedTree = cachedRecord ? cachedRecord.snapshot.tree : (treeQuery.data?.tree ?? []);
  const resolvedTotalCount = cachedRecord
    ? cachedRecord.snapshot.totalCount
    : (treeQuery.data?.totalCount ?? 0);
  const offlineResources = cachedRecord ? cachedRecord.snapshot.verifiedResources : undefined;
  const savedMeta = savedItems.find(
    (item) => item.entityType === "domain" && item.slug === domainSlug
  );

  useDocumentTitle(domain?.name ?? "Domain");

  if (!configured && !domain) {
    if (!offlineCheckDone && !isOnline) {
      return <LoadingState label="Checking offline cache..." />;
    }
    if (!isOnline) {
      return <OfflineUnavailableCard title={domainSlug || "Domain"} entityLabel="domain" />;
    }
    return (
      <EmptyState
        title="Local Supabase not configured"
        description="Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to view domain hierarchies."
        action={
          <Button variant="outline" size="sm" asChild>
            <Link to={ROUTES.EXPLORE}>Back to Explore</Link>
          </Button>
        }
      />
    );
  }

  if (!domain && domainQuery.isLoading && isOnline) {
    return <LoadingState label="Loading domain..." />;
  }

  if (!domain && !isOnline) {
    if (!offlineCheckDone) {
      return <LoadingState label="Checking offline cache..." />;
    }
    return <OfflineUnavailableCard title={domainSlug || "Domain"} entityLabel="domain" />;
  }

  if (!domain && domainQuery.isError) {
    if (!offlineCheckDone) {
      return <LoadingState label="Checking offline cache..." />;
    }
    return (
      <ErrorState
        title="Unable to load domain"
        message={domainQuery.error.message}
        onRetry={() => {
          void domainQuery.refetch();
        }}
      />
    );
  }

  if (!domain) {
    return (
      <EmptyState
        title="Domain not found"
        description="This domain does not exist or is not currently published."
        action={
          <Button variant="outline" size="sm" asChild>
            <Link to={ROUTES.EXPLORE}>Back to Explore</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      {cachedRecord ? (
        <OfflineSnapshotBanner
          cachedAt={cachedRecord.record.cachedAt}
          versionLabel={cachedRecord.record.versionLabel}
          syncStatus={savedMeta?.syncStatus}
        />
      ) : null}

      <PageHeader
        title={domain.name}
        description={domain.description || "Domain knowledge hierarchy."}
        badge={`${String(resolvedTotalCount)} published concepts`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!viewingOfflineCache ? (
              <>
                <OfflineSaveButton
                  entityType="domain"
                  slug={domain.slug}
                  onSave={async () => {
                    const [treeRes, resourcesRes] = await Promise.all([
                      treeQuery.data
                        ? Promise.resolve(treeQuery.data)
                        : knowledgeService.listConceptsForDomain(domain.id),
                      resourceService.listResourcesForDomain(domain.id, { pageSize: 50 }),
                    ]);
                    return saveDomainForOffline(
                      domain,
                      treeRes.tree,
                      treeRes.totalCount,
                      resourcesRes.items
                    );
                  }}
                />
                <BookmarkControlButton entityType="domain" entityId={domain.id} />
              </>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <Link to={ROUTES.EXPLORE}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                All Domains
              </Link>
            </Button>
          </div>
        }
      />

      {!viewingOfflineCache && treeQuery.isLoading ? (
        <LoadingState label="Building recursive concept hierarchy..." />
      ) : !viewingOfflineCache && treeQuery.isError ? (
        <ErrorState
          title="Unable to load concept hierarchy"
          message={treeQuery.error.message}
          onRetry={() => {
            void treeQuery.refetch();
          }}
        />
      ) : resolvedTree.length === 0 ? (
        <EmptyState
          icon={FolderTree}
          title="No published concepts in this domain yet"
          description="Published concepts assigned to this domain (primary or cross-domain) will appear here in their recursive hierarchy."
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <FolderTree className="h-4 w-4 text-primary" aria-hidden="true" />
              Concept Hierarchy
            </CardTitle>
            <CardDescription>
              Expand nodes to navigate nested sub-concepts at any depth.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ConceptTree nodes={resolvedTree} />
          </CardContent>
        </Card>
      )}

      <DomainResourcesSection
        domainId={domain.id}
        domainName={domain.name}
        offlineResources={offlineResources}
      />
    </div>
  );
}
