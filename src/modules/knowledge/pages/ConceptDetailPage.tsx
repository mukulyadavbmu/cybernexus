import { ArrowLeft, BookOpenCheck, Clock, Layers, Tag } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { parseConceptRevision } from "@/modules/content/services/contentService";
import { ConceptRelationshipsPanel } from "@/modules/knowledge/components/ConceptRelationshipsPanel";
import { useConceptDetailQuery } from "@/modules/knowledge/hooks/useKnowledgeQueries";
import { AddConceptToPlanButton } from "@/modules/learning/components/AddConceptToPlanButton";
import { BookmarkControlButton } from "@/modules/learning/components/BookmarkControlButton";
import { OfflineSaveButton } from "@/modules/offline/components/OfflineSaveButton";
import {
  OfflineSnapshotBanner,
  OfflineUnavailableCard,
} from "@/modules/offline/components/OfflineStatusBanner";
import { useOffline } from "@/modules/offline/hooks/useOffline";
import {
  getSavedConceptOffline,
  saveConceptForOffline,
} from "@/modules/offline/services/offlineContentService";
import type {
  OfflineConceptSnapshot,
  OfflineContentRecord,
} from "@/modules/offline/types/offline.types";
import { ConceptResourcesSection } from "@/modules/resources/components/ConceptResourcesSection";
import { resourceService } from "@/modules/resources/services/resourceService";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { PageHeader } from "@/shared/components/page-header";
import { SafeMarkdownView } from "@/shared/components/safe-markdown-view";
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
 * Canonical concept learning page rendering the current published revision,
 * recursive parent breadcrumbs, child concepts, aliases, domain memberships, and relationships.
 */
export function ConceptDetailPage(): React.JSX.Element {
  const { conceptSlug = "" } = useParams<{ conceptSlug: string }>();
  const configured = isSupabaseConfigured();
  const { isOnline, savedItems } = useOffline();
  const detailQuery = useConceptDetailQuery(conceptSlug);
  const [offlineLookup, setOfflineLookup] = useState<{
    slug: string;
    resolved: boolean;
    result: { record: OfflineContentRecord; snapshot: OfflineConceptSnapshot } | null;
  }>({ slug: "", resolved: false, result: null });

  useEffect(() => {
    let active = true;
    if (!conceptSlug) return;
    void getSavedConceptOffline(conceptSlug)
      .then((res) => {
        if (!active) return;
        setOfflineLookup({ slug: conceptSlug, resolved: true, result: res });
      })
      .catch(() => {
        if (!active) return;
        setOfflineLookup({ slug: conceptSlug, resolved: true, result: null });
      });
    return () => {
      active = false;
    };
  }, [conceptSlug]);

  const offlineMatch =
    offlineLookup.slug === conceptSlug && offlineLookup.resolved ? offlineLookup.result : null;
  const offlineCheckDone = offlineLookup.slug === conceptSlug && offlineLookup.resolved;
  const liveData = detailQuery.data?.publishedRevision ? detailQuery.data : null;
  const cachedRecord = !liveData && offlineMatch ? offlineMatch : null;
  const viewingOfflineCache = cachedRecord !== null;
  const activeData = liveData ?? cachedRecord?.snapshot.detail ?? null;
  const offlineResources = cachedRecord ? cachedRecord.snapshot.attachedResources : undefined;
  const savedMeta = savedItems.find(
    (item) => item.entityType === "concept" && item.slug === conceptSlug
  );

  useDocumentTitle(activeData?.publishedRevision?.title ?? activeData?.concept.name ?? "Concept");

  if (!configured && !activeData) {
    if (!offlineCheckDone && !isOnline) {
      return <LoadingState label="Checking offline cache..." />;
    }
    if (!isOnline) {
      return <OfflineUnavailableCard title={conceptSlug || "Concept"} entityLabel="concept" />;
    }
    return (
      <EmptyState
        title="Local Supabase not configured"
        description="Configure local Supabase environment variables to read published concepts."
        action={
          <Button variant="outline" size="sm" asChild>
            <Link to={ROUTES.EXPLORE}>Back to Explore</Link>
          </Button>
        }
      />
    );
  }

  if (!activeData && detailQuery.isLoading && isOnline) {
    return <LoadingState label="Loading concept page..." />;
  }

  if (!activeData && !isOnline) {
    if (!offlineCheckDone) {
      return <LoadingState label="Checking offline cache..." />;
    }
    return <OfflineUnavailableCard title={conceptSlug || "Concept"} entityLabel="concept" />;
  }

  if (!activeData && detailQuery.isError) {
    if (!offlineCheckDone) {
      return <LoadingState label="Checking offline cache..." />;
    }
    return (
      <ErrorState
        title="Unable to load concept"
        message={detailQuery.error.message}
        onRetry={() => {
          void detailQuery.refetch();
        }}
      />
    );
  }

  const data = activeData;
  if (!data || !data.publishedRevision) {
    return (
      <EmptyState
        title="Concept not found"
        description="This concept either does not exist or does not yet have a published revision."
        action={
          <Button variant="outline" size="sm" asChild>
            <Link to={ROUTES.EXPLORE}>Back to Explore</Link>
          </Button>
        }
      />
    );
  }

  const parsedRevision = parseConceptRevision(data.publishedRevision);
  const title = parsedRevision.raw.title || data.concept.name;

  return (
    <div className="space-y-6">
      {cachedRecord ? (
        <OfflineSnapshotBanner
          cachedAt={cachedRecord.record.cachedAt}
          versionLabel={cachedRecord.record.versionLabel}
          syncStatus={savedMeta?.syncStatus}
        />
      ) : null}

      {data.ancestors.length > 1 ? (
        <nav
          aria-label="Concept hierarchy path"
          className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground"
        >
          {data.ancestors.map((ancestor, idx) => {
            const isCurrent = ancestor.id === data.concept.id;
            return (
              <span key={ancestor.id} className="flex items-center gap-1.5">
                {idx > 0 ? <span aria-hidden="true">/</span> : null}
                {isCurrent ? (
                  <span className="font-medium text-foreground">{ancestor.name}</span>
                ) : (
                  <Link
                    to={ROUTES.CONCEPT_DETAIL(ancestor.slug)}
                    className="hover:text-foreground hover:underline"
                  >
                    {ancestor.name}
                  </Link>
                )}
              </span>
            );
          })}
        </nav>
      ) : null}

      <PageHeader
        title={title}
        description={parsedRevision.raw.summary || data.concept.short_description}
        badge={`Rev #${String(parsedRevision.raw.revision_number)} · Published`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!viewingOfflineCache ? (
              <>
                <OfflineSaveButton
                  entityType="concept"
                  slug={data.concept.slug}
                  onSave={async () => {
                    const attached = await resourceService.listResourcesForConcept(data.concept.id);
                    return saveConceptForOffline(data, attached);
                  }}
                />
                <AddConceptToPlanButton
                  conceptId={data.concept.id}
                  conceptName={title}
                  defaultEstimatedMinutes={
                    parsedRevision.raw.estimated_minutes ?? data.concept.estimated_minutes
                  }
                />
                <BookmarkControlButton entityType="concept" entityId={data.concept.id} />
              </>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <Link to={ROUTES.EXPLORE}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Explore
              </Link>
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="outline">{data.concept.canonical_id}</Badge>
        {(parsedRevision.raw.difficulty ?? data.concept.difficulty) ? (
          <Badge variant="secondary" className="capitalize">
            {parsedRevision.raw.difficulty ?? data.concept.difficulty}
          </Badge>
        ) : null}
        <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 text-muted-foreground">
          <Clock className="h-3 w-3" aria-hidden="true" />
          {formatEstimatedMinutes(
            parsedRevision.raw.estimated_minutes ?? data.concept.estimated_minutes
          )}
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          {parsedRevision.learningObjectives.length > 0 ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <BookOpenCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                  Learning Objectives
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                  {parsedRevision.learningObjectives.map((objective) => (
                    <li key={objective}>{objective}</li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Technical Explanation</CardTitle>
            </CardHeader>
            <CardContent>
              <SafeMarkdownView markdown={parsedRevision.raw.body_markdown} />
            </CardContent>
          </Card>

          {parsedRevision.sections.map((section) => (
            <Card key={section.id}>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{section.heading}</CardTitle>
              </CardHeader>
              <CardContent>
                <SafeMarkdownView markdown={section.bodyMarkdown} />
              </CardContent>
            </Card>
          ))}

          {parsedRevision.examples.length > 0 ? (
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Examples</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {parsedRevision.examples.map((example, index) => (
                  <div
                    key={`${example.title}-${String(index)}`}
                    className="space-y-2 rounded-md border border-border bg-background/60 p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-sm font-semibold text-foreground">{example.title}</h4>
                      <Badge variant="outline" className="font-mono text-[10px]">
                        {example.language}
                      </Badge>
                    </div>
                    {example.description ? (
                      <p className="text-xs text-muted-foreground">{example.description}</p>
                    ) : null}
                    {example.code ? (
                      <pre className="overflow-x-auto rounded border border-border bg-background p-3 font-mono text-xs text-foreground">
                        <code>{example.code}</code>
                      </pre>
                    ) : null}
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          <ConceptRelationshipsPanel relationships={data.relationships} />
          <ConceptResourcesSection
            conceptId={data.concept.id}
            offlineResources={offlineResources}
          />
        </div>

        <aside className="space-y-5">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
                Domain Memberships
              </CardTitle>
              <CardDescription>Disciplines referencing this canonical concept.</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              {data.domains.map(({ domain, membershipType }) => (
                <Link
                  key={domain.id}
                  to={ROUTES.DOMAIN_DETAIL(domain.slug)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background/60 px-2.5 py-1 text-xs hover:border-primary/50"
                >
                  <span>{domain.name}</span>
                  <Badge
                    variant={membershipType === "primary" ? "default" : "outline"}
                    className="text-[10px]"
                  >
                    {membershipType}
                  </Badge>
                </Link>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-sm font-medium">
                <Tag className="h-4 w-4 text-primary" aria-hidden="true" />
                Aliases & Terminology
              </CardTitle>
            </CardHeader>
            <CardContent>
              {data.aliases.length === 0 ? (
                <p className="text-xs text-muted-foreground">No aliases recorded.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {data.aliases.map((alias) => (
                    <Badge key={alias.id} variant="secondary" title={alias.alias_type}>
                      {alias.alias}
                    </Badge>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-medium">Sub-Concepts</CardTitle>
              <CardDescription>Direct published children under this concept.</CardDescription>
            </CardHeader>
            <CardContent>
              {data.children.length === 0 ? (
                <p className="text-xs text-muted-foreground">No published child concepts.</p>
              ) : (
                <ul className="space-y-1.5">
                  {data.children.map((child) => (
                    <li key={child.id}>
                      <Link
                        to={ROUTES.CONCEPT_DETAIL(child.slug)}
                        className="block rounded-md border border-border px-3 py-2 text-sm font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                      >
                        {child.name}
                      </Link>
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
