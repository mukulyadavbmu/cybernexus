import {
  AlertTriangle,
  Check,
  CheckCheck,
  History,
  Layers,
  RotateCcw,
  Send,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import {
  IngestionItemStatusBadge,
  IngestionJobStatusBadge,
  IngestionSourceBadge,
} from "@/modules/ingestion/components/IngestionStatusBadges";
import {
  useIngestionItemsQuery,
  useIngestionJobEventsQuery,
  useIngestionJobsQuery,
  usePublishIngestionItemsMutation,
  useReviewIngestionItemsMutation,
} from "@/modules/ingestion/hooks/useIngestionQueries";
import {
  INGESTION_ITEM_STATUS_VALUES,
  INGESTION_SOURCE_LABELS,
  INGESTION_SOURCE_TYPE_VALUES,
  INGESTION_STATUS_LABELS,
} from "@/modules/ingestion/schemas/ingestion.schemas";
import type {
  IngestionBatchPublishResult,
  IngestionItemWorkflowStatus,
  IngestionSourceType,
} from "@/modules/ingestion/types/ingestion.types";
import { parseDuplicateCandidatesJson } from "@/modules/ingestion/utilities/duplicateDetector";
import { EmptyState } from "@/shared/components/empty-state";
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

interface IngestionReviewQueueProps {
  selectedJobId: string | null;
  onSelectJobId: (jobId: string | null) => void;
}

function getStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((entry): entry is string => typeof entry === "string");
}

/**
 * Staged ingestion queue and job monitor supporting individual & batch review,
 * rejection history, duplicate override confirmation, partial-success reporting,
 * and gated canonical publication.
 */
export function IngestionReviewQueue({
  selectedJobId,
  onSelectJobId,
}: IngestionReviewQueueProps): React.JSX.Element {
  const [statusFilter, setStatusFilter] = useState<
    IngestionItemWorkflowStatus | "all" | "pending_or_failed"
  >("all");
  const [sourceFilter, setSourceFilter] = useState<IngestionSourceType | "all">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [reviewNotes, setReviewNotes] = useState("");
  const [ignoreDuplicates, setIgnoreDuplicates] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [publishReport, setPublishReport] = useState<IngestionBatchPublishResult | null>(null);

  const jobsQuery = useIngestionJobsQuery();
  const itemsQuery = useIngestionItemsQuery({
    jobId: selectedJobId ?? undefined,
    workflowStatus: statusFilter,
    sourceType: sourceFilter,
  });
  const eventsQuery = useIngestionJobEventsQuery(selectedJobId);

  const reviewMutation = useReviewIngestionItemsMutation();
  const publishMutation = usePublishIngestionItemsMutation();

  if (jobsQuery.isLoading || itemsQuery.isLoading) {
    return <LoadingState label="Loading staged ingestion queue..." />;
  }

  if (jobsQuery.isError || itemsQuery.isError) {
    return (
      <ErrorState
        message="Failed to load ingestion jobs and staged items."
        onRetry={() => {
          void jobsQuery.refetch();
          void itemsQuery.refetch();
        }}
      />
    );
  }

  const jobs = jobsQuery.data ?? [];
  const items = itemsQuery.data ?? [];
  const events = eventsQuery.data ?? [];

  const visibleIdSet = new Set(items.map((item) => item.id));
  const activeSelectedIds = selectedIds.filter((id) => visibleIdSet.has(id));
  const selectedRows = items.filter((item) => activeSelectedIds.includes(item.id));
  const anySelectedHasDuplicate = selectedRows.some((item) => item.has_duplicates);

  function toggleRow(id: string): void {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleBatchReview(
    ids: string[],
    decision: "approved" | "rejected" | "awaiting_review"
  ): Promise<void> {
    if (ids.length === 0) return;
    setActionError(null);
    setPublishReport(null);
    try {
      await reviewMutation.mutateAsync({
        itemIds: ids,
        decision,
        reviewNotes,
      });
      setSelectedIds([]);
      if (decision === "rejected") {
        setReviewNotes("");
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to update staged items.");
    }
  }

  async function handleBatchPublish(
    ids: string[],
    destinationMode: "published" | "draft_only"
  ): Promise<void> {
    if (ids.length === 0) return;
    setActionError(null);
    setPublishReport(null);
    try {
      const res = await publishMutation.mutateAsync({
        itemIds: ids,
        destinationMode,
        ignoreDuplicates,
      });
      setPublishReport(res);
      setSelectedIds([]);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Failed to publish approved items.");
    }
  }

  const approvedSelectedIds = selectedRows
    .filter((row) => row.workflow_status === "approved")
    .map((row) => row.id);
  const reviewableSelectedIds = selectedRows
    .filter((row) => row.workflow_status !== "published" && row.validation_status === "valid")
    .map((row) => row.id);
  const rejectableSelectedIds = selectedRows
    .filter((row) => row.workflow_status !== "published")
    .map((row) => row.id);

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-4">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Layers className="h-4 w-4 text-primary" aria-hidden="true" />
              Ingestion Jobs ({jobs.length})
            </CardTitle>
            {selectedJobId ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  onSelectJobId(null);
                }}
              >
                Show All
              </Button>
            ) : null}
          </div>
          <CardDescription>
            Batch & URL submission provenance with validation and publication counts.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {jobs.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No ingestion jobs yet"
              description="Submit a JSON/CSV import or controlled URL to stage content for review."
            />
          ) : (
            <div className="max-h-[34rem] space-y-2 overflow-y-auto pr-1">
              {jobs.map((job) => {
                const isSelected = job.id === selectedJobId;
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => {
                      onSelectJobId(isSelected ? null : job.id);
                    }}
                    className={`w-full rounded-md border p-3 text-left text-xs transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/10"
                        : "border-border hover:bg-accent/50"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="truncate font-medium">
                        {job.source_name || job.source_type}
                      </span>
                      <IngestionJobStatusBadge status={job.status} />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      <IngestionSourceBadge sourceType={job.source_type} />
                      {job.ai_provider_label ? (
                        <Badge variant="outline">{job.ai_provider_label}</Badge>
                      ) : null}
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(job.created_at).toLocaleString()}
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-3 gap-1 font-mono text-[11px] text-muted-foreground">
                      <span>Total: {job.total_items}</span>
                      <span>Valid: {job.valid_items}</span>
                      <span>Failed: {job.failed_items}</span>
                      <span>Appr: {job.approved_items}</span>
                      <span>Rej: {job.rejected_items}</span>
                      <span>Pub: {job.published_items}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {selectedJobId && events.length > 0 ? (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="flex items-center gap-1.5 text-xs font-semibold">
                <History className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Job Event Log ({events.length})
              </p>
              <div className="max-h-44 space-y-1.5 overflow-y-auto text-[11px]">
                {events.map((evt) => (
                  <div key={evt.id} className="rounded border border-border px-2 py-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{evt.event_type}</span>
                      <span className="font-mono text-muted-foreground">
                        {evt.from_status ? `${evt.from_status} -> ` : ""}
                        {evt.to_status}
                      </span>
                    </div>
                    <span className="text-muted-foreground">
                      {new Date(evt.created_at).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="lg:col-span-8">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">
            Staged Review & Publication Queue ({items.length})
          </CardTitle>
          <CardDescription>
            Review staged records, inspect duplicate candidates and validation errors, approve or
            reject batches, and explicitly publish approved items into canonical tables.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label htmlFor="queue-status-filter" className="text-xs font-medium">
                Workflow Status Filter
              </label>
              <select
                id="queue-status-filter"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(
                    event.target.value as IngestionItemWorkflowStatus | "all" | "pending_or_failed"
                  );
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="all">All Staged Items</option>
                <option value="pending_or_failed">
                  Actionable (Awaiting, Approved, Rejected, Failed)
                </option>
                {INGESTION_ITEM_STATUS_VALUES.map((st) => (
                  <option key={st} value={st}>
                    {INGESTION_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="queue-source-filter" className="text-xs font-medium">
                Source Type Filter
              </label>
              <select
                id="queue-source-filter"
                value={sourceFilter}
                onChange={(event) => {
                  setSourceFilter(event.target.value as IngestionSourceType | "all");
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-xs shadow-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="all">All Sources</option>
                {INGESTION_SOURCE_TYPE_VALUES.map((src) => (
                  <option key={src} value={src}>
                    {INGESTION_SOURCE_LABELS[src]}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-3 rounded-md border border-border bg-muted/20 p-3">
            <div className="grid gap-3 md:grid-cols-12">
              <div className="space-y-1 md:col-span-6">
                <label htmlFor="batch-review-notes" className="text-xs font-medium">
                  Review / Rejection Notes
                </label>
                <Input
                  id="batch-review-notes"
                  value={reviewNotes}
                  onChange={(event) => {
                    setReviewNotes(event.target.value);
                  }}
                  placeholder="Optional approval rationale or rejection reason..."
                />
              </div>

              <div className="flex flex-wrap items-end gap-2 md:col-span-6">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const selectable = items
                      .filter((i) => i.workflow_status !== "published")
                      .map((i) => i.id);
                    setSelectedIds(
                      activeSelectedIds.length === selectable.length ? [] : selectable
                    );
                  }}
                >
                  {activeSelectedIds.length > 0 ? "Clear Selection" : "Select Non-Published"}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  disabled={reviewableSelectedIds.length === 0 || reviewMutation.isPending}
                  onClick={() => {
                    void handleBatchReview(reviewableSelectedIds, "approved");
                  }}
                >
                  <CheckCheck className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Approve ({reviewableSelectedIds.length})
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={rejectableSelectedIds.length === 0 || reviewMutation.isPending}
                  onClick={() => {
                    void handleBatchReview(rejectableSelectedIds, "rejected");
                  }}
                >
                  <XCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  Reject ({rejectableSelectedIds.length})
                </Button>
              </div>
            </div>

            {approvedSelectedIds.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
                {anySelectedHasDuplicate ? (
                  <label className="flex items-center gap-2 text-xs text-amber-600 dark:text-amber-400">
                    <input
                      type="checkbox"
                      checked={ignoreDuplicates}
                      onChange={(event) => {
                        setIgnoreDuplicates(event.target.checked);
                      }}
                      className="h-4 w-4 rounded border-input"
                    />
                    Override flagged duplicate warning for selected items
                  </label>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Approved items ready for canonical creation:
                  </span>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={publishMutation.isPending}
                    onClick={() => {
                      void handleBatchPublish(approvedSelectedIds, "draft_only");
                    }}
                  >
                    Create Draft / Unverified ({approvedSelectedIds.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={publishMutation.isPending}
                    onClick={() => {
                      void handleBatchPublish(approvedSelectedIds, "published");
                    }}
                  >
                    <Send className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                    Publish Live ({approvedSelectedIds.length})
                  </Button>
                </div>
              </div>
            ) : null}
          </div>

          {actionError ? (
            <p role="alert" className="text-xs font-medium text-destructive">
              {actionError}
            </p>
          ) : null}

          {publishReport ? (
            <div className="rounded-md border border-border bg-muted/30 p-3 text-xs">
              <p className="font-medium">
                Publication Batch Summary: {publishReport.succeededIds.length} succeeded,{" "}
                {publishReport.failedItems.length} failed.
              </p>
              {publishReport.failedItems.length > 0 ? (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-destructive">
                  {publishReport.failedItems.map((fail) => (
                    <li key={fail.id}>
                      <strong>{fail.title}:</strong> {fail.error}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}

          {items.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="No staged items match filter"
              description="Submit a URL or JSON/CSV import, or adjust workflow/source filters."
            />
          ) : (
            <div className="space-y-3">
              {items.map((item) => {
                const isChecked = activeSelectedIds.includes(item.id);
                const valErrors = getStringArray(item.validation_errors);
                const duplicates = parseDuplicateCandidatesJson(item.duplicate_candidates);

                return (
                  <div key={item.id} className="rounded-md border border-border p-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          aria-label={`Select ${item.title_preview}`}
                          disabled={item.workflow_status === "published"}
                          checked={isChecked}
                          onChange={() => {
                            toggleRow(item.id);
                          }}
                          className="mt-0.5 h-4 w-4 rounded border-input"
                        />
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold">{item.title_preview}</span>
                            <Badge variant="outline">{item.target_type}</Badge>
                            <IngestionItemStatusBadge status={item.workflow_status} />
                            <IngestionSourceBadge sourceType={item.source_type} />
                          </div>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Row #{item.row_index + 1} · slug: {item.slug_candidate ?? "—"}
                            {item.submitted_url ? ` · ${item.submitted_url}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.workflow_status === "awaiting_review" &&
                        item.validation_status === "valid" ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                void handleBatchReview([item.id], "approved");
                              }}
                            >
                              <Check className="mr-1 h-3 w-3" aria-hidden="true" />
                              Approve
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              onClick={() => {
                                void handleBatchReview([item.id], "rejected");
                              }}
                            >
                              Reject
                            </Button>
                          </>
                        ) : null}

                        {item.workflow_status === "rejected" &&
                        item.validation_status === "valid" ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              void handleBatchReview([item.id], "awaiting_review");
                            }}
                          >
                            <RotateCcw className="mr-1 h-3 w-3" aria-hidden="true" />
                            Reopen
                          </Button>
                        ) : null}

                        {item.workflow_status === "approved" ? (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                void handleBatchPublish([item.id], "draft_only");
                              }}
                            >
                              Draft / Unverified
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                void handleBatchPublish([item.id], "published");
                              }}
                            >
                              Publish Live
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </div>

                    {valErrors.length > 0 ? (
                      <div className="mt-2 rounded bg-destructive/10 p-2 text-destructive">
                        <p className="font-medium">Validation Errors:</p>
                        <ul className="list-disc pl-4">
                          {valErrors.map((err, i) => (
                            <li key={i}>{err}</li>
                          ))}
                        </ul>
                      </div>
                    ) : null}

                    {duplicates.length > 0 ? (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 rounded bg-amber-500/10 p-2 text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Duplicate candidates:{" "}
                          {duplicates.map((d) => `${d.label} [${d.match_reason}]`).join("; ")}
                        </span>
                      </div>
                    ) : null}

                    {item.review_notes ? (
                      <p className="mt-2 text-muted-foreground">
                        <strong>Review note:</strong> {item.review_notes}
                      </p>
                    ) : null}

                    {item.publish_error ? (
                      <p className="mt-2 text-destructive">
                        <strong>Publication error:</strong> {item.publish_error}
                      </p>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
