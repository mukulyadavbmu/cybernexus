import { GitCompare, History, Pencil, Plus, RotateCcw } from "lucide-react";
import { useState } from "react";
import type { ConceptRevisionRow, RevisionStatus } from "@/lib/supabase";
import { RevisionDiffViewer } from "@/modules/content/components/RevisionDiffViewer";
import { RevisionEditorForm } from "@/modules/content/components/RevisionEditorForm";
import {
  useConceptRevisionsQuery,
  usePublishRevisionMutation,
  useRevisionWorkflowEventsQuery,
  useRollbackRevisionMutation,
  useTransitionRevisionStatusMutation,
} from "@/modules/content/hooks/useContentQueries";
import { ALLOWED_REVISION_TRANSITIONS } from "@/modules/content/schemas/content.schemas";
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
import { Input } from "@/shared/components/ui/input";

interface RevisionHistoryPanelProps {
  conceptId: string;
  conceptName: string;
  publishedRevisionId: string | null;
}

const EDITABLE_STATUSES = new Set<RevisionStatus>(["draft", "needs_updating", "rejected"]);

const TRANSITION_LABELS: Record<RevisionStatus, string> = {
  draft: "Return to Draft",
  under_review: "Submit for Review",
  verified: "Verify",
  published: "Publish",
  needs_updating: "Mark Needs Updating",
  rejected: "Reject",
  archived: "Archive",
};

/**
 * Displays concept revisions, editorial workflow transitions, diff comparison, rollback, and workflow events.
 */
export function RevisionHistoryPanel({
  conceptId,
  conceptName,
  publishedRevisionId,
}: RevisionHistoryPanelProps): React.JSX.Element {
  const revisionsQuery = useConceptRevisionsQuery(conceptId);
  const eventsQuery = useRevisionWorkflowEventsQuery(conceptId);

  const transitionMutation = useTransitionRevisionStatusMutation();
  const publishMutation = usePublishRevisionMutation();
  const rollbackMutation = useRollbackRevisionMutation();

  const [editorMode, setEditorMode] = useState<
    | { kind: "closed" }
    | { kind: "create"; basedOn: ConceptRevisionRow | null }
    | { kind: "edit"; revision: ConceptRevisionRow }
  >({ kind: "closed" });

  const [commentInput, setCommentInput] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<{ baseId: string; targetId: string } | null>(null);

  if (revisionsQuery.isLoading) {
    return <LoadingState label="Loading revision history..." />;
  }

  if (revisionsQuery.isError) {
    return (
      <ErrorState
        message={
          revisionsQuery.error instanceof Error
            ? revisionsQuery.error.message
            : "Unable to load concept revisions."
        }
        onRetry={() => void revisionsQuery.refetch()}
      />
    );
  }

  const revisions = revisionsQuery.data ?? [];
  const defaultBase = revisions[1] ?? revisions[0] ?? null;
  const defaultTarget = revisions[0] ?? null;

  const activeBaseId = compareIds?.baseId ?? defaultBase?.id ?? "";
  const activeTargetId = compareIds?.targetId ?? defaultTarget?.id ?? "";
  const baseRevision = revisions.find((rev) => rev.id === activeBaseId) ?? null;
  const targetRevision = revisions.find((rev) => rev.id === activeTargetId) ?? null;

  const isMutating =
    transitionMutation.isPending || publishMutation.isPending || rollbackMutation.isPending;

  const handleTransition = async (revisionId: string, targetStatus: RevisionStatus) => {
    setActionError(null);
    try {
      if (targetStatus === "published") {
        await publishMutation.mutateAsync({
          revisionId,
          conceptId,
          comment: commentInput.trim() || undefined,
        });
      } else {
        await transitionMutation.mutateAsync({
          revisionId,
          conceptId,
          targetStatus,
          comment: commentInput.trim(),
        });
      }
      setCommentInput("");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Workflow transition failed.");
    }
  };

  const handleRollback = async (sourceRevision: ConceptRevisionRow) => {
    setActionError(null);
    try {
      await rollbackMutation.mutateAsync({
        sourceRevisionId: sourceRevision.id,
        conceptId,
        changeSummary:
          commentInput.trim() ||
          `Rollback draft created from v${String(sourceRevision.revision_number)}`,
      });
      setCommentInput("");
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Rollback failed.");
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <History className="h-4 w-4 text-sky-600" aria-hidden="true" />
                Revisions &amp; Publication Workflow ({conceptName})
              </CardTitle>
              <CardDescription>
                Author drafts, transition through editorial verification, publish verified
                revisions, compare diffs, or roll back via new draft revisions.
              </CardDescription>
            </div>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditorMode({
                  kind: "create",
                  basedOn: revisions[0] ?? null,
                });
              }}
            >
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              New Draft Revision
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="workflow-comment"
              className="text-xs font-medium text-slate-600 dark:text-slate-300"
            >
              Review / Transition Note (optional)
            </label>
            <Input
              id="workflow-comment"
              value={commentInput}
              onChange={(e) => {
                setCommentInput(e.target.value);
              }}
              placeholder="Reason for verification, rejection, publication, or rollback..."
            />
          </div>

          {actionError ? (
            <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
              {actionError}
            </p>
          ) : null}

          {editorMode.kind !== "closed" ? (
            <RevisionEditorForm
              key={
                editorMode.kind === "edit"
                  ? `edit-${editorMode.revision.id}`
                  : `create-${editorMode.basedOn?.id ?? "new"}`
              }
              conceptId={conceptId}
              conceptName={conceptName}
              editingRevision={editorMode.kind === "edit" ? editorMode.revision : null}
              basedOnRevision={editorMode.kind === "create" ? editorMode.basedOn : null}
              onSaved={() => {
                setEditorMode({ kind: "closed" });
              }}
              onCancel={() => {
                setEditorMode({ kind: "closed" });
              }}
            />
          ) : null}

          {revisions.length === 0 ? (
            <p className="text-sm text-slate-500">
              No revisions authored yet. Click &ldquo;New Draft Revision&rdquo; to create v1.
            </p>
          ) : (
            <div className="space-y-3">
              {revisions.map((revision) => {
                const statusKey = revision.status as RevisionStatus;
                const isLive = publishedRevisionId === revision.id || statusKey === "published";
                const isEditable = EDITABLE_STATUSES.has(statusKey);
                const allowedTargets = ALLOWED_REVISION_TRANSITIONS[statusKey];

                return (
                  <div
                    key={revision.id}
                    className="rounded-md border border-slate-200 p-3 dark:border-slate-800"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">
                            v{revision.revision_number} &mdash; {revision.title}
                          </span>
                          <Badge variant={isLive ? "default" : "outline"}>{statusKey}</Badge>
                          {isLive ? <Badge variant="secondary">Live Published</Badge> : null}
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {revision.change_summary || "No change summary recorded."}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {isEditable ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setEditorMode({ kind: "edit", revision });
                            }}
                          >
                            <Pencil className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                            Edit
                          </Button>
                        ) : null}

                        {allowedTargets.map((targetStatus) => (
                          <Button
                            key={targetStatus}
                            type="button"
                            size="sm"
                            variant={targetStatus === "published" ? "default" : "outline"}
                            disabled={isMutating}
                            onClick={() => void handleTransition(revision.id, targetStatus)}
                          >
                            {TRANSITION_LABELS[targetStatus]}
                          </Button>
                        ))}

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isMutating}
                          onClick={() => void handleRollback(revision)}
                          title={`Create new draft copying v${String(revision.revision_number)}`}
                        >
                          <RotateCcw className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                          Rollback to v{revision.revision_number}
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {revisions.length >= 2 && baseRevision && targetRevision ? (
            <div className="space-y-3 pt-2">
              <div className="flex flex-wrap items-center gap-3 rounded-md border border-slate-200 p-3 text-sm dark:border-slate-800">
                <span className="flex items-center gap-1.5 font-medium">
                  <GitCompare className="h-4 w-4 text-sky-600" aria-hidden="true" />
                  Compare Revisions
                </span>
                <label className="flex items-center gap-1.5 text-xs">
                  Base:
                  <select
                    aria-label="Base revision for comparison"
                    value={activeBaseId}
                    onChange={(e) => {
                      setCompareIds({ baseId: e.target.value, targetId: activeTargetId });
                    }}
                    className="rounded border border-slate-200 bg-transparent px-2 py-1 dark:border-slate-800"
                  >
                    {revisions.map((rev) => (
                      <option key={rev.id} value={rev.id}>
                        v{rev.revision_number} ({rev.status})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5 text-xs">
                  Target:
                  <select
                    aria-label="Target revision for comparison"
                    value={activeTargetId}
                    onChange={(e) => {
                      setCompareIds({ baseId: activeBaseId, targetId: e.target.value });
                    }}
                    className="rounded border border-slate-200 bg-transparent px-2 py-1 dark:border-slate-800"
                  >
                    {revisions.map((rev) => (
                      <option key={rev.id} value={rev.id}>
                        v{rev.revision_number} ({rev.status})
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <RevisionDiffViewer baseRevision={baseRevision} targetRevision={targetRevision} />
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Workflow Transition Events</CardTitle>
        </CardHeader>
        <CardContent>
          {eventsQuery.isLoading ? (
            <LoadingState label="Loading workflow events..." />
          ) : (eventsQuery.data ?? []).length === 0 ? (
            <p className="text-xs text-slate-500">No workflow events recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {(eventsQuery.data ?? []).map((evt) => (
                <li
                  key={evt.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2 dark:border-slate-800"
                >
                  <div>
                    <span className="font-medium">{evt.event_type}</span>:{" "}
                    <span>{evt.from_status ?? "none"}</span> &rarr;{" "}
                    <span className="font-medium">{evt.to_status}</span>
                    {evt.comment ? (
                      <span className="text-slate-500"> &mdash; {evt.comment}</span>
                    ) : null}
                  </div>
                  <span className="font-mono text-[11px] text-slate-500">
                    {new Date(evt.created_at).toLocaleString()}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
