import { CheckCircle2, FileDiff } from "lucide-react";
import { useState } from "react";
import { AdminConceptSelector } from "@/modules/admin/components/AdminConceptSelector";
import { RevisionHistoryPanel } from "@/modules/content/components/RevisionHistoryPanel";
import { useGovernanceQueueQuery } from "@/modules/content/hooks/useContentQueries";
import { useAdminConceptDetailQuery } from "@/modules/knowledge/hooks/useKnowledgeQueries";
import { EmptyState } from "@/shared/components/empty-state";
import { ErrorState } from "@/shared/components/error-state";
import { LoadingState } from "@/shared/components/loading-state";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

interface GovernanceQueuePanelProps {
  initialConceptId?: string | null;
}

/**
 * Editorial queue and revision workspace for reviewing, publishing, comparing, and rolling back concept revisions.
 */
export function GovernanceQueuePanel({
  initialConceptId = null,
}: GovernanceQueuePanelProps): React.JSX.Element {
  const queueQuery = useGovernanceQueueQuery();
  const [selectedConceptId, setSelectedConceptId] = useState<string | null>(initialConceptId);
  const effectiveConceptId = selectedConceptId ?? queueQuery.data?.[0]?.revision.concept_id ?? null;
  const conceptDetailQuery = useAdminConceptDetailQuery(effectiveConceptId);

  if (queueQuery.isLoading) {
    return <LoadingState label="Loading governance review queue..." />;
  }

  if (queueQuery.isError) {
    return (
      <ErrorState
        message="Failed to load content governance queue."
        onRetry={() => {
          void queueQuery.refetch();
        }}
      />
    );
  }

  const queueItems = queueQuery.data ?? [];
  const activeConcept = conceptDetailQuery.data?.concept ?? null;

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" />
              Governance Queue ({queueItems.length})
            </CardTitle>
            <CardDescription>
              Revisions in draft, under review, verified, or needing update.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {queueItems.length === 0 ? (
              <EmptyState
                icon={FileDiff}
                title="Queue is clear"
                description="No pending draft or review revisions. Select any concept below to author a revision or inspect history."
              />
            ) : (
              <div className="space-y-2">
                {queueItems.map((item) => {
                  const isActive = activeConcept?.id === item.revision.concept_id;
                  return (
                    <button
                      key={item.revision.id}
                      type="button"
                      onClick={() => {
                        setSelectedConceptId(item.revision.concept_id);
                      }}
                      className={`w-full rounded-md border p-2.5 text-left text-xs transition-colors ${
                        isActive
                          ? "border-primary bg-primary/10"
                          : "border-border hover:bg-accent/60"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          {item.concept?.name ?? item.revision.title}
                        </span>
                        <Badge variant="outline">{item.revision.status}</Badge>
                      </div>
                      <p className="mt-1 text-muted-foreground">
                        v{item.revision.revision_number} &mdash;{" "}
                        {item.revision.change_summary || "No change summary"}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-1.5 border-t border-border pt-3">
              <label htmlFor="governance-concept-picker" className="text-xs font-medium">
                Inspect Any Concept&apos;s Revisions
              </label>
              <AdminConceptSelector
                id="governance-concept-picker"
                ariaLabel="Inspect concept revisions"
                value={effectiveConceptId ?? ""}
                onChange={(nextId) => {
                  setSelectedConceptId(nextId || null);
                }}
              />
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-8">
          {activeConcept ? (
            <RevisionHistoryPanel
              key={activeConcept.id}
              conceptId={activeConcept.id}
              conceptName={activeConcept.name}
              publishedRevisionId={activeConcept.published_revision_id}
            />
          ) : (
            <EmptyState
              icon={FileDiff}
              title="No concepts available"
              description="Create a concept in the Concepts tab before authoring content revisions."
            />
          )}
        </div>
      </div>
    </div>
  );
}
