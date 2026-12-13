import { BookOpen, History, Link2, Plus, Search, ShieldCheck, Trash2 } from "lucide-react";
import { useState } from "react";
import type { ResourceStatus } from "@/lib/supabase";
import { AdminConceptSelector } from "@/modules/admin/components/AdminConceptSelector";
import { ResourceEditorForm } from "@/modules/admin/components/ResourceEditorForm";
import {
  ResourceAssociationBadge,
  ResourceStatusBadge,
} from "@/modules/resources/components/ResourceBadges";
import {
  useAdminResourceDetailQuery,
  useAdminResourcesPaginatedQuery,
  useAssociateConceptResourceMutation,
  useRemoveConceptResourceMutation,
  useResourceCategoriesQuery,
  useVerifyResourceMutation,
} from "@/modules/resources/hooks/useResourceQueries";
import {
  ALLOWED_RESOURCE_TRANSITIONS,
  RESOURCE_ASSOCIATION_LABELS,
  RESOURCE_ASSOCIATION_TYPE_VALUES,
  RESOURCE_STATUS_VALUES,
  type ResourceAssociationType,
  type ResourceSortOption,
} from "@/modules/resources/schemas/resource.schemas";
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

type QueueMode = "all" | "unverified" | "needs_review" | "broken" | "overdue";

const VERIFY_ACTION_LABELS: Record<ResourceStatus, string> = {
  unverified: "Return to Unverified",
  verified: "Verify Resource",
  needs_review: "Flag Needs Review",
  broken: "Flag Broken Link",
  archived: "Archive Resource",
};

/**
 * Administrator workspace uniting resource directory CRUD, verification queue,
 * verification history, immutable metadata revisions, and concept associations.
 */
export function ResourceAdminPanel(): React.JSX.Element {
  const [queueMode, setQueueMode] = useState<QueueMode>("all");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sortBy, setSortBy] = useState<ResourceSortOption>("title_asc");
  const [searchTerm, setSearchTerm] = useState("");
  const [page, setPage] = useState(1);

  const [selectedResourceId, setSelectedResourceId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  const [verificationNotes, setVerificationNotes] = useState("");
  const [httpStatusInput, setHttpStatusInput] = useState("");
  const [nextReviewDate, setNextReviewDate] = useState("");
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const [assocConceptId, setAssocConceptId] = useState("");
  const [assocType, setAssocType] = useState<ResourceAssociationType>("primary_reference");
  const [assocDesc, setAssocDesc] = useState("");
  const [assocOrder, setAssocOrder] = useState("0");
  const [assocError, setAssocError] = useState<string | null>(null);

  const categoriesQuery = useResourceCategoriesQuery();
  const resourcesQuery = useAdminResourcesPaginatedQuery({
    queueMode,
    resourceTypeKey: categoryFilter || undefined,
    status: queueMode === "all" && statusFilter ? statusFilter : undefined,
    sortBy,
    search: searchTerm,
    page,
    pageSize: 25,
  });
  const detailQuery = useAdminResourceDetailQuery(isCreating ? null : selectedResourceId);

  const verifyMutation = useVerifyResourceMutation();
  const associateMutation = useAssociateConceptResourceMutation();
  const removeAssociationMutation = useRemoveConceptResourceMutation();

  if (categoriesQuery.isLoading || resourcesQuery.isLoading) {
    return <LoadingState label="Loading resource administration workspace..." />;
  }

  if (categoriesQuery.isError || resourcesQuery.isError) {
    return (
      <ErrorState
        message="Unable to load administrative resource data."
        onRetry={() => {
          void categoriesQuery.refetch();
          void resourcesQuery.refetch();
        }}
      />
    );
  }

  const categories = categoriesQuery.data ?? [];
  const paginatedResources = resourcesQuery.data;
  const resources = paginatedResources?.items ?? [];
  const totalResourcesCount = paginatedResources?.totalCount ?? resources.length;
  const totalPages = paginatedResources?.totalPages ?? 1;
  const categoryMap = new Map(categories.map((c) => [c.key, c.label]));
  const selectedDetail = detailQuery.data ?? null;

  const handleTransitionStatus = async (targetStatus: ResourceStatus) => {
    if (!selectedDetail) return;
    setVerifyError(null);

    const trimmedCode = httpStatusInput.trim();
    const parsedHttp = trimmedCode.length > 0 ? Number.parseInt(trimmedCode, 10) : undefined;
    if (parsedHttp !== undefined && Number.isNaN(parsedHttp)) {
      setVerifyError("Observed HTTP status code must be a valid number between 100 and 599.");
      return;
    }

    try {
      await verifyMutation.mutateAsync({
        resourceId: selectedDetail.resource.id,
        targetStatus,
        verificationMethod:
          selectedDetail.resource.status === "archived"
            ? "archival_restore"
            : "manual_admin_review",
        verificationNotes: verificationNotes.trim(),
        httpStatus: parsedHttp,
        checkOutcome:
          targetStatus === "broken"
            ? "http_error"
            : parsedHttp !== undefined && parsedHttp >= 200 && parsedHttp < 400
              ? "ok"
              : "manual",
        nextReviewAt: nextReviewDate ? `${nextReviewDate}T00:00:00Z` : null,
      });
      setVerificationNotes("");
      setHttpStatusInput("");
      await detailQuery.refetch();
    } catch (error) {
      setVerifyError(error instanceof Error ? error.message : "Verification transition failed.");
    }
  };

  const handleAssociateConcept = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedDetail || !assocConceptId) return;
    setAssocError(null);

    const parsedOrder = Number.parseInt(assocOrder.trim(), 10);
    if (Number.isNaN(parsedOrder) || parsedOrder < 0) {
      setAssocError("Display order must be a non-negative integer.");
      return;
    }

    try {
      await associateMutation.mutateAsync({
        conceptId: assocConceptId,
        resourceId: selectedDetail.resource.id,
        associationType: assocType,
        relevanceDescription: assocDesc,
        displayOrder: parsedOrder,
      });
      setAssocConceptId("");
      setAssocDesc("");
      setAssocOrder("0");
      await detailQuery.refetch();
    } catch (error) {
      setAssocError(error instanceof Error ? error.message : "Failed to associate concept.");
    }
  };

  const queueButtons: { id: QueueMode; label: string }[] = [
    { id: "all", label: "All Resources" },
    { id: "unverified", label: "Unverified Queue" },
    { id: "needs_review", label: "Needs Review" },
    { id: "broken", label: "Broken Links" },
    { id: "overdue", label: "Overdue Review" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border p-3">
        <div className="flex flex-wrap gap-1.5">
          {queueButtons.map((q) => (
            <Button
              key={q.id}
              type="button"
              size="sm"
              variant={queueMode === q.id ? "default" : "outline"}
              onClick={() => {
                setQueueMode(q.id);
                setPage(1);
              }}
            >
              {q.label}
            </Button>
          ))}
        </div>

        <Button
          type="button"
          size="sm"
          onClick={() => {
            setIsCreating(true);
            setSelectedResourceId(null);
            setVerifyError(null);
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          New Resource
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <BookOpen className="h-4 w-4 text-primary" aria-hidden="true" />
              Resources ({totalResourcesCount})
            </CardTitle>
            <CardDescription>
              Filter by category or status and select a resource to edit, verify, or link.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                aria-label="Search admin resources"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter resources by title, slug, or URL..."
                className="h-8 pl-8 text-xs"
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-3">
              <select
                aria-label="Filter admin resources by category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                className="flex h-8 rounded-md border border-input bg-transparent px-2 text-xs"
              >
                <option value="">All Categories</option>
                {categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {c.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter admin resources by status"
                value={statusFilter}
                disabled={queueMode !== "all"}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="flex h-8 rounded-md border border-input bg-transparent px-2 text-xs disabled:opacity-50"
              >
                <option value="">All Statuses</option>
                {RESOURCE_STATUS_VALUES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort admin resources"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as ResourceSortOption);
                  setPage(1);
                }}
                className="flex h-8 rounded-md border border-input bg-transparent px-2 text-xs"
              >
                <option value="title_asc">Title A–Z</option>
                <option value="newest">Newest</option>
                <option value="verified_recent">Last Verified</option>
              </select>
            </div>

            {resources.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title="No resources match queue filter"
                description="Create a new canonical resource or clear queue filters."
              />
            ) : (
              <>
                <div className="max-h-[600px] space-y-2 overflow-y-auto">
                  {resources.map((res) => {
                    const active = !isCreating && selectedResourceId === res.id;
                    return (
                      <button
                        key={res.id}
                        type="button"
                        onClick={() => {
                          setIsCreating(false);
                          setSelectedResourceId(res.id);
                          setVerifyError(null);
                          setAssocError(null);
                        }}
                        className={`w-full rounded-md border p-2.5 text-left text-xs transition-colors ${
                          active
                            ? "border-primary bg-primary/10"
                            : "border-border hover:bg-accent/50"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <span className="font-semibold text-foreground">{res.title}</span>
                          <ResourceStatusBadge status={res.status} />
                        </div>
                        <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">
                          {categoryMap.get(res.resource_type_key) ?? res.resource_type_key} ·{" "}
                          {res.canonical_url}
                        </p>
                      </button>
                    );
                  })}
                </div>

                {totalPages > 1 ? (
                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2 text-xs">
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
                    <span className="text-muted-foreground">
                      Page {page} of {totalPages}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={page >= totalPages}
                      onClick={() => {
                        setPage((p) => Math.min(totalPages, p + 1));
                      }}
                    >
                      Next
                    </Button>
                  </div>
                ) : null}
              </>
            )}
          </CardContent>
        </Card>

        <div className="space-y-4 lg:col-span-7">
          {isCreating ? (
            <ResourceEditorForm
              key="create-resource"
              initialResource={null}
              categories={categories}
              onSaved={(created) => {
                setIsCreating(false);
                setSelectedResourceId(created.id);
              }}
              onCancel={() => {
                setIsCreating(false);
              }}
            />
          ) : !selectedResourceId ? (
            <EmptyState
              icon={ShieldCheck}
              title="Select a resource to inspect or verify"
              description="Choose a resource from the directory or queue on the left, or click New Resource."
            />
          ) : detailQuery.isLoading ? (
            <LoadingState label="Loading resource governance record..." />
          ) : detailQuery.isError ? (
            <ErrorState
              message={
                detailQuery.error instanceof Error
                  ? detailQuery.error.message
                  : "Failed to load resource detail."
              }
              onRetry={() => {
                void detailQuery.refetch();
              }}
            />
          ) : selectedDetail ? (
            <>
              <Card>
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                        Verification &amp; Lifecycle Controls
                      </CardTitle>
                      <CardDescription>
                        Manual administrator verification active (automated HTTP probing deferred).
                        Marking Verified, Broken, or Needs Review requires verification notes.
                      </CardDescription>
                    </div>
                    <ResourceStatusBadge status={selectedDetail.resource.status} />
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1 sm:col-span-2">
                      <label htmlFor="verify-notes" className="text-xs font-medium">
                        Verification Notes
                      </label>
                      <Input
                        id="verify-notes"
                        value={verificationNotes}
                        onChange={(e) => {
                          setVerificationNotes(e.target.value);
                        }}
                        placeholder="Record publisher authority check, link status, or reason..."
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="verify-http" className="text-xs font-medium">
                        Observed HTTP Status (Optional)
                      </label>
                      <Input
                        id="verify-http"
                        type="number"
                        min={100}
                        max={599}
                        value={httpStatusInput}
                        onChange={(e) => {
                          setHttpStatusInput(e.target.value);
                        }}
                        placeholder="e.g. 200 or 404 (leave blank if manual)"
                      />
                    </div>
                    <div className="space-y-1">
                      <label htmlFor="verify-next-review" className="text-xs font-medium">
                        Next Review Date (Optional)
                      </label>
                      <Input
                        id="verify-next-review"
                        type="date"
                        value={nextReviewDate}
                        onChange={(e) => {
                          setNextReviewDate(e.target.value);
                        }}
                      />
                    </div>
                  </div>

                  {verifyError ? (
                    <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
                      {verifyError}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap gap-2">
                    {ALLOWED_RESOURCE_TRANSITIONS[
                      selectedDetail.resource.status as ResourceStatus
                    ].map((targetStatus) => (
                      <Button
                        key={targetStatus}
                        type="button"
                        size="sm"
                        variant={targetStatus === "verified" ? "default" : "outline"}
                        disabled={verifyMutation.isPending}
                        onClick={() => {
                          void handleTransitionStatus(targetStatus);
                        }}
                      >
                        {VERIFY_ACTION_LABELS[targetStatus]}
                      </Button>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <ResourceEditorForm
                key={`edit-${selectedDetail.resource.id}-${selectedDetail.resource.updated_at}`}
                initialResource={selectedDetail.resource}
                categories={categories}
                onSaved={() => {
                  void detailQuery.refetch();
                }}
              />

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <Link2 className="h-4 w-4 text-primary" aria-hidden="true" />
                    Concept Associations ({selectedDetail.concepts.length})
                  </CardTitle>
                  <CardDescription>
                    Removing a concept association preserves the canonical resource record.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {selectedDetail.concepts.length === 0 ? (
                    <p className="text-xs text-muted-foreground">Not linked to any concepts yet.</p>
                  ) : (
                    <div className="space-y-2">
                      {selectedDetail.concepts.map(({ association, concept }) => (
                        <div
                          key={concept.id}
                          className="flex items-center justify-between gap-2 rounded border border-border px-3 py-2 text-xs"
                        >
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <ResourceAssociationBadge
                                associationType={association.association_type}
                              />
                              <span className="font-semibold">{concept.name}</span>
                              <Badge variant="outline">{concept.status}</Badge>
                            </div>
                            {association.relevance_description ? (
                              <p className="mt-1 text-muted-foreground">
                                {association.relevance_description}
                              </p>
                            ) : null}
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            aria-label={`Remove association with ${concept.name}`}
                            onClick={() => {
                              void removeAssociationMutation
                                .mutateAsync({
                                  conceptId: concept.id,
                                  resourceId: selectedDetail.resource.id,
                                })
                                .then(() => detailQuery.refetch());
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-rose-500" aria-hidden="true" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}

                  <form
                    onSubmit={(e) => {
                      void handleAssociateConcept(e);
                    }}
                    className="grid gap-2 border-t border-border pt-3 sm:grid-cols-3"
                  >
                    <div className="sm:col-span-3">
                      <AdminConceptSelector
                        ariaLabel="Concept to associate"
                        value={assocConceptId}
                        onChange={(nextId) => {
                          setAssocConceptId(nextId);
                        }}
                      />
                    </div>

                    <select
                      aria-label="Association relevance type"
                      value={assocType}
                      onChange={(e) => {
                        setAssocType(e.target.value as ResourceAssociationType);
                      }}
                      className="flex h-9 rounded-md border border-input bg-transparent px-2 text-xs"
                    >
                      {RESOURCE_ASSOCIATION_TYPE_VALUES.map((typeKey) => (
                        <option key={typeKey} value={typeKey}>
                          {RESOURCE_ASSOCIATION_LABELS[typeKey]}
                        </option>
                      ))}
                    </select>

                    <Input
                      aria-label="Association display order"
                      type="number"
                      min={0}
                      value={assocOrder}
                      onChange={(e) => {
                        setAssocOrder(e.target.value);
                      }}
                      placeholder="Order (0)"
                    />

                    <Input
                      aria-label="Relevance description"
                      value={assocDesc}
                      onChange={(e) => {
                        setAssocDesc(e.target.value);
                      }}
                      placeholder="Why this resource is relevant to the concept..."
                      className="sm:col-span-2"
                    />

                    <Button
                      type="submit"
                      size="sm"
                      variant="outline"
                      disabled={!assocConceptId || associateMutation.isPending}
                    >
                      Attach Concept
                    </Button>
                  </form>

                  {assocError ? (
                    <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
                      {assocError}
                    </p>
                  ) : null}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <History className="h-4 w-4 text-primary" aria-hidden="true" />
                    Verification History ({selectedDetail.verifications.length}) &amp; Metadata
                    Revisions ({selectedDetail.revisions.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 text-xs">
                  <div className="space-y-1.5">
                    <h4 className="font-semibold text-muted-foreground">Verification Events</h4>
                    {selectedDetail.verifications.map((evt) => (
                      <div
                        key={evt.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5"
                      >
                        <div>
                          <span className="font-medium">
                            {evt.from_status ?? "none"} &rarr; {evt.to_status}
                          </span>{" "}
                          <span className="text-muted-foreground">({evt.verification_method})</span>
                          {evt.http_status !== null ? (
                            <Badge variant="outline" className="ml-1.5 text-[10px]">
                              HTTP {evt.http_status}
                            </Badge>
                          ) : null}
                          {evt.verification_notes ? (
                            <p className="text-muted-foreground">{evt.verification_notes}</p>
                          ) : null}
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {new Date(evt.checked_at).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5 border-t border-border pt-3">
                    <h4 className="font-semibold text-muted-foreground">Metadata Revisions</h4>
                    {selectedDetail.revisions.map((rev) => (
                      <div
                        key={rev.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-border px-2.5 py-1.5"
                      >
                        <div>
                          <span className="font-medium">
                            v{String(rev.revision_number)} &mdash; {rev.title}
                          </span>
                          <p className="text-muted-foreground">
                            {rev.change_summary || "No change summary"}
                          </p>
                        </div>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {new Date(rev.created_at).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
