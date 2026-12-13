import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  Clock,
  Edit3,
  Plus,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  ConceptSearchPicker,
  type SelectedConceptOption,
} from "@/modules/learning/components/ConceptSearchPicker";
import { ForecastSummaryCard } from "@/modules/learning/components/ForecastSummaryCard";
import { LearningSubnav } from "@/modules/learning/components/LearningSubnav";
import { IndependentMetricBar } from "@/modules/learning/components/StudyCharts";
import { StudySessionForm } from "@/modules/learning/components/StudySessionForm";
import {
  useConceptPrerequisitesQuery,
  useLearningDashboardQuery,
  useLearningGoalsQuery,
  useLearningPlanMutations,
  useLearningPlansQuery,
  useLearningTargetMutations,
  usePlanTargetsQuery,
  useStudySessionMutations,
  useStudySessionsQuery,
} from "@/modules/learning/hooks/useLearningQueries";
import {
  LEARNING_PLAN_STATUS_VALUES,
  LEARNING_PRIORITY_VALUES,
  LEARNING_TARGET_STATUS_VALUES,
} from "@/modules/learning/schemas/learning.schemas";
import type {
  LearningPlanStatus,
  LearningPriority,
  LearningTargetDetailed,
  LearningTargetStatus,
} from "@/modules/learning/types/learning.types";
import {
  computeLearningForecast,
  formatStudyMinutes,
} from "@/modules/learning/utilities/learningCalculations";
import { useConceptResourcesQuery } from "@/modules/resources/hooks/useResourceQueries";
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
import { Input } from "@/shared/components/ui/input";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

function TargetResourcesPreview({ conceptId }: { conceptId: string }): React.JSX.Element {
  const resourcesQuery = useConceptResourcesQuery(conceptId);
  const items = resourcesQuery.data ?? [];

  if (resourcesQuery.isLoading) {
    return <p className="text-xs text-muted-foreground">Loading verified resources...</p>;
  }
  if (items.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No verified learning resources linked to this concept yet.
      </p>
    );
  }
  return (
    <ul className="space-y-1 text-xs">
      {items.map((item) => (
        <li key={item.resource.id} className="flex items-center justify-between gap-2">
          <Link
            to={ROUTES.RESOURCE_DETAIL(item.resource.slug)}
            className="text-primary underline-offset-4 hover:underline"
          >
            {item.resource.title}
          </Link>
          <Badge variant="outline" className="text-[10px]">
            {item.categoryLabel ?? item.resource.resource_type_key}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

export function LearningPlanDetailPage(): React.JSX.Element {
  const { planId = "" } = useParams<{ planId: string }>();
  const configured = isSupabaseConfigured();

  const summaryQuery = useLearningDashboardQuery();
  const plansQuery = useLearningPlansQuery();
  const targetsQuery = usePlanTargetsQuery(planId);
  const sessionsQuery = useStudySessionsQuery({ planId, limit: 25 });
  const goalsQuery = useLearningGoalsQuery();

  const { updatePlan } = useLearningPlanMutations();
  const { addTarget, updateTarget, deleteTarget, reorderTargets } =
    useLearningTargetMutations(planId);
  const { createSession } = useStudySessionMutations();

  const plan = (plansQuery.data ?? []).find((p) => p.id === planId);
  useDocumentTitle(plan ? `${plan.title} · Learning Plan` : "Learning Plan");

  const [editingPlan, setEditingPlan] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editStatus, setEditStatus] = useState<LearningPlanStatus>("active");
  const [editPriority, setEditPriority] = useState<LearningPriority>("medium");
  const [editTargetDate, setEditTargetDate] = useState("");

  const [newConcept, setNewConcept] = useState<SelectedConceptOption | null>(null);
  const [newEstMinutes, setNewEstMinutes] = useState("");
  const [newPriority, setNewPriority] = useState<LearningPriority>("medium");
  const [newNotes, setNewNotes] = useState("");
  const [addError, setAddError] = useState<string | null>(null);

  const [activeResourcesTargetId, setActiveResourcesTargetId] = useState<string | null>(null);
  const [loggingTarget, setLoggingTarget] = useState<LearningTargetDetailed | null>(null);
  const [confirmRemoveTargetId, setConfirmRemoveTargetId] = useState<string | null>(null);

  const prereqCheckQuery = useConceptPrerequisitesQuery(newConcept?.id);

  if (!configured) {
    return (
      <EmptyState
        title="Local Supabase not configured"
        description="Configure local Supabase env vars to view learning plans."
      />
    );
  }

  if (plansQuery.isLoading || targetsQuery.isLoading) {
    return <LoadingState label="Loading plan details and prerequisites..." />;
  }

  if (plansQuery.isError) {
    return (
      <ErrorState
        title="Unable to load learning plan"
        message={plansQuery.error.message}
        onRetry={() => {
          void plansQuery.refetch();
        }}
      />
    );
  }

  if (!plan) {
    return (
      <div className="space-y-4">
        <LearningSubnav />
        <EmptyState
          title="Learning plan not found"
          description="This plan either does not exist or belongs to another user."
          action={
            <Button variant="outline" size="sm" asChild>
              <Link to={ROUTES.LEARNING_PLANS}>Back to Learning Plans</Link>
            </Button>
          }
        />
      </div>
    );
  }

  const targets = targetsQuery.data ?? [];
  const sessions = sessionsQuery.data ?? [];
  const summary = summaryQuery.data;
  const userTimezone = summary?.userTimezone ?? "UTC";
  const localToday = summary?.localToday ?? new Date().toISOString().slice(0, 10);
  const activeWeeklyGoal = (goalsQuery.data ?? []).find(
    (g) => g.isActive && g.periodType === "weekly" && g.goalType === "study_time"
  );

  const forecast = computeLearningForecast({
    remainingMinutes: plan.remainingMinutes,
    totalPlannedMinutes: plan.derivedPlannedMinutes,
    trailing28dMinutes: summary?.trailing28dMinutes ?? 0,
    trailing28dActiveDays: summary?.trailing28dActiveDays ?? 0,
    trailing28dSessionCount: summary?.trailing28dSessionCount ?? 0,
    localToday,
    targetDate: plan.targetDate,
    activeWeeklyGoalHours: activeWeeklyGoal?.targetValue ?? null,
  });

  const incompleteNewPrereqs = (prereqCheckQuery.data ?? []).filter((p) => !p.isCompleted);

  const startEditPlan = () => {
    setEditTitle(plan.title);
    setEditDescription(plan.description);
    setEditStatus(plan.status);
    setEditPriority(plan.priority);
    setEditTargetDate(plan.targetDate ?? "");
    setEditingPlan(true);
  };

  const handleSavePlanEdit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    await updatePlan.mutateAsync({
      planId: plan.id,
      input: {
        title: editTitle,
        description: editDescription,
        status: editStatus,
        priority: editPriority,
        targetDate: editTargetDate || null,
      },
    });
    setEditingPlan(false);
  };

  const handleAddConcept = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setAddError(null);
    if (!newConcept) {
      setAddError("Search and select a published concept first.");
      return;
    }

    const est = newEstMinutes.trim().length > 0 ? Number.parseInt(newEstMinutes, 10) : null;
    if (est !== null && (!Number.isFinite(est) || est < 0)) {
      setAddError("Estimated minutes must be non-negative.");
      return;
    }

    try {
      await addTarget.mutateAsync({
        planId: plan.id,
        conceptId: newConcept.id,
        estimatedMinutes: est,
        priority: newPriority,
        targetDate: null,
        status: "not_started",
        notes: newNotes,
      });
      setNewConcept(null);
      setNewEstMinutes("");
      setNewNotes("");
    } catch (err) {
      setAddError(err instanceof Error ? err.message : "Failed to add target.");
    }
  };

  const handleMoveTarget = async (index: number, delta: -1 | 1) => {
    const swapIdx = index + delta;
    if (swapIdx < 0 || swapIdx >= targets.length) {
      return;
    }
    const ids = targets.map((t) => t.id);
    const currentId = ids[index];
    const targetId = ids[swapIdx];
    if (!currentId || !targetId) {
      return;
    }
    ids[index] = targetId;
    ids[swapIdx] = currentId;
    await reorderTargets.mutateAsync({ targetPlanId: plan.id, targetIds: ids });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={plan.title}
        description={plan.description || "Personal ordered concept sequence and progress."}
        badge={`${plan.status} · ${plan.priority} priority`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to={ROUTES.LEARNING_PLANS}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                All Plans
              </Link>
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={startEditPlan}>
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              Edit Plan
            </Button>
          </div>
        }
      />

      <LearningSubnav />

      {editingPlan ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Edit Learning Plan</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                void handleSavePlanEdit(e);
              }}
              className="space-y-3"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label
                    htmlFor="edit-plan-title"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Plan Name
                  </label>
                  <Input
                    id="edit-plan-title"
                    required
                    value={editTitle}
                    onChange={(e) => {
                      setEditTitle(e.target.value);
                    }}
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="edit-plan-status"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Status
                    </label>
                    <select
                      id="edit-plan-status"
                      value={editStatus}
                      onChange={(e) => {
                        setEditStatus(e.target.value as LearningPlanStatus);
                      }}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground"
                    >
                      {LEARNING_PLAN_STATUS_VALUES.map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="edit-plan-priority"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Priority
                    </label>
                    <select
                      id="edit-plan-priority"
                      value={editPriority}
                      onChange={(e) => {
                        setEditPriority(e.target.value as LearningPriority);
                      }}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-2 py-1 text-sm text-foreground"
                    >
                      {LEARNING_PRIORITY_VALUES.map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="edit-plan-date"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Target Date
                    </label>
                    <Input
                      id="edit-plan-date"
                      type="date"
                      value={editTargetDate}
                      onChange={(e) => {
                        setEditTargetDate(e.target.value);
                      }}
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="edit-plan-desc"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Description
                </label>
                <Input
                  id="edit-plan-desc"
                  value={editDescription}
                  onChange={(e) => {
                    setEditDescription(e.target.value);
                  }}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setEditingPlan(false);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={updatePlan.isPending}>
                  Save Changes
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Plan Progress Summary</CardTitle>
            <CardDescription>
              Actual time reflects only sessions attached directly to this plan (no double
              counting).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <IndependentMetricBar
              label="Time Progress"
              percentage={plan.timeProgressPct}
              detailText={`${formatStudyMinutes(plan.actualMinutes)} actual / ${formatStudyMinutes(plan.derivedPlannedMinutes)} planned`}
              emptyLabel="Not estimated"
            />
            <IndependentMetricBar
              label="Topic Completion"
              percentage={plan.topicCompletionPct}
              detailText={`${String(plan.completedTargetCount)} / ${String(plan.targetCount)} targets completed`}
              emptyLabel="No targets"
              accentClass="bg-emerald-500"
            />
          </CardContent>
        </Card>

        <ForecastSummaryCard
          forecast={forecast}
          title="Plan Forecast (Estimate Only)"
          targetDate={plan.targetDate}
        />
      </div>

      {loggingTarget ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Log Study Session for &ldquo;{loggingTarget.conceptName}&rdquo;
            </CardTitle>
          </CardHeader>
          <CardContent>
            <StudySessionForm
              userTimezone={userTimezone}
              presetPlanId={plan.id}
              presetTargetId={loggingTarget.id}
              presetConcept={{
                id: loggingTarget.conceptId,
                name: loggingTarget.conceptName,
                slug: loggingTarget.conceptSlug,
                canonicalIdentifier: loggingTarget.conceptCanonicalId || null,
              }}
              submitting={createSession.isPending}
              onSubmit={async (input) => {
                await createSession.mutateAsync(input);
                setLoggingTarget(null);
              }}
              onCancel={() => {
                setLoggingTarget(null);
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Add Canonical Concept Target</span>
          </CardTitle>
          <CardDescription>
            Search published CyberNexus concepts and add them to your ordered study sequence.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              void handleAddConcept(e);
            }}
            className="space-y-4"
          >
            <ConceptSearchPicker selectedConcept={newConcept} onSelect={setNewConcept} />

            {newConcept && incompleteNewPrereqs.length > 0 ? (
              <div
                role="note"
                className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
              >
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-amber-500"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <div className="font-medium">
                    Prerequisite warning: {String(incompleteNewPrereqs.length)} canonical{" "}
                    {incompleteNewPrereqs.length === 1 ? "prerequisite is" : "prerequisites are"}{" "}
                    not yet completed (you may still add this target).
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {incompleteNewPrereqs.map((pre) => (
                      <Badge key={pre.prerequisiteConceptId} variant="outline">
                        {pre.prerequisiteName} ({pre.userStatus})
                      </Badge>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1">
                <label
                  htmlFor="add-target-est"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Estimated Minutes (Optional)
                </label>
                <Input
                  id="add-target-est"
                  type="number"
                  min={0}
                  max={100_000}
                  value={newEstMinutes}
                  placeholder="Default from concept"
                  onChange={(e) => {
                    setNewEstMinutes(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="add-target-priority"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Priority
                </label>
                <select
                  id="add-target-priority"
                  value={newPriority}
                  onChange={(e) => {
                    setNewPriority(e.target.value as LearningPriority);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
                >
                  {LEARNING_PRIORITY_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="add-target-notes"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Target Note (Optional)
                </label>
                <Input
                  id="add-target-notes"
                  value={newNotes}
                  placeholder="Focus notes..."
                  onChange={(e) => {
                    setNewNotes(e.target.value);
                  }}
                />
              </div>
            </div>

            {addError ? (
              <p role="alert" className="text-xs text-destructive">
                {addError}
              </p>
            ) : null}

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={addTarget.isPending || !newConcept}>
                {addTarget.isPending ? "Adding..." : "Add Concept Target"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <section aria-label="Ordered learning targets" className="space-y-3">
        <h2 className="text-lg font-semibold text-foreground">
          Personal Learning Sequence ({String(targets.length)})
        </h2>

        {targets.length === 0 ? (
          <EmptyState
            title="No concept targets in this plan yet"
            description="Search for published concepts above to build your ordered study sequence."
          />
        ) : (
          <div className="space-y-3">
            {targets.map((target, index) => (
              <Card key={target.id}>
                <CardContent className="space-y-3 pt-5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="outline" className="font-mono">
                          #{String(index + 1)}
                        </Badge>
                        {target.conceptIsAvailable ? (
                          <Link
                            to={ROUTES.CONCEPT_DETAIL(target.conceptSlug)}
                            className="text-base font-semibold text-foreground hover:text-primary"
                          >
                            {target.conceptName}
                          </Link>
                        ) : (
                          <span className="text-base font-semibold text-muted-foreground">
                            {target.conceptName}
                          </span>
                        )}
                        {target.conceptCanonicalId ? (
                          <Badge variant="secondary" className="font-mono text-[10px]">
                            {target.conceptCanonicalId}
                          </Badge>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span>
                          Estimate:{" "}
                          <strong>{formatStudyMinutes(target.resolvedEstimatedMinutes)}</strong> (
                          {target.estimateSource.replace("_", " ")})
                        </span>
                        <span>·</span>
                        <span>
                          Logged: <strong>{formatStudyMinutes(target.actualMinutes)}</strong>
                        </span>
                        <span>·</span>
                        <span>
                          Remaining: <strong>{formatStudyMinutes(target.remainingMinutes)}</strong>
                        </span>
                      </div>

                      {target.notes ? (
                        <p className="text-xs text-muted-foreground">{target.notes}</p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === 0 || reorderTargets.isPending}
                        aria-label={`Move ${target.conceptName} up`}
                        onClick={() => {
                          void handleMoveTarget(index, -1);
                        }}
                      >
                        <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={index === targets.length - 1 || reorderTargets.isPending}
                        aria-label={`Move ${target.conceptName} down`}
                        onClick={() => {
                          void handleMoveTarget(index, 1);
                        }}
                      >
                        <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>

                      <select
                        aria-label={`Status for ${target.conceptName}`}
                        value={target.status}
                        onChange={(e) => {
                          void updateTarget.mutateAsync({
                            targetId: target.id,
                            updates: { status: e.target.value as LearningTargetStatus },
                          });
                        }}
                        className="h-8 rounded-md border border-input bg-background px-2 text-xs text-foreground"
                      >
                        {LEARNING_TARGET_STATUS_VALUES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setLoggingTarget(target);
                        }}
                      >
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        Log Session
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setActiveResourcesTargetId((prev) =>
                            prev === target.id ? null : target.id
                          );
                        }}
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        Resources
                      </Button>

                      {confirmRemoveTargetId === target.id ? (
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            void deleteTarget.mutateAsync(target.id).then(() => {
                              setConfirmRemoveTargetId(null);
                            });
                          }}
                        >
                          Confirm Remove
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          aria-label={`Remove ${target.conceptName} from plan`}
                          onClick={() => {
                            setConfirmRemoveTargetId(target.id);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                        </Button>
                      )}
                    </div>
                  </div>

                  {target.prerequisites.length > 0 ? (
                    <div className="space-y-1 rounded-md border border-border bg-background/40 p-2.5 text-xs">
                      <div className="flex items-center gap-1.5 font-medium text-foreground">
                        {target.incompletePrerequisiteCount > 0 ? (
                          <AlertTriangle
                            className="h-3.5 w-3.5 text-amber-500"
                            aria-hidden="true"
                          />
                        ) : null}
                        <span>
                          Canonical Prerequisites ({String(target.incompletePrerequisiteCount)}{" "}
                          incomplete):
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {target.prerequisites.map((pre) => (
                          <Badge
                            key={pre.conceptId}
                            variant={pre.isCompleted ? "default" : "outline"}
                          >
                            {pre.isAvailable && pre.slug ? (
                              <Link
                                to={ROUTES.CONCEPT_DETAIL(pre.slug)}
                                className="hover:underline"
                              >
                                {pre.name}
                              </Link>
                            ) : (
                              pre.name
                            )}{" "}
                            ({pre.status})
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {activeResourcesTargetId === target.id ? (
                    <div className="rounded-md border border-border bg-background/40 p-3">
                      <TargetResourcesPreview conceptId={target.conceptId} />
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sessions Recorded Against This Plan</CardTitle>
        </CardHeader>
        <CardContent>
          {sessions.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No sessions attributed to this plan yet.
            </p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {sessions.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <div>
                    <span className="font-medium text-foreground">{s.conceptName}</span>
                    {s.notes ? <p className="text-xs text-muted-foreground">{s.notes}</p> : null}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {s.sessionDate} · <strong>{formatStudyMinutes(s.durationMinutes)}</strong>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
