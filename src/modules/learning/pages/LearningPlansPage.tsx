import { Archive, ArrowRight, CheckCircle2, Pause, Play, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { LearningSubnav } from "@/modules/learning/components/LearningSubnav";
import { IndependentMetricBar } from "@/modules/learning/components/StudyCharts";
import {
  useLearningPlanMutations,
  useLearningPlansQuery,
} from "@/modules/learning/hooks/useLearningQueries";
import {
  LEARNING_PLAN_STATUS_VALUES,
  LEARNING_PRIORITY_VALUES,
  learningPlanInputSchema,
} from "@/modules/learning/schemas/learning.schemas";
import type { LearningPlanStatus, LearningPriority } from "@/modules/learning/types/learning.types";
import { formatStudyMinutes } from "@/modules/learning/utilities/learningCalculations";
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

export function LearningPlansPage(): React.JSX.Element {
  useDocumentTitle("Learning Plans");
  const configured = isSupabaseConfigured();
  const plansQuery = useLearningPlansQuery();
  const { createPlan, updatePlan, deletePlan } = useLearningPlanMutations();

  const [statusFilter, setStatusFilter] = useState<"all" | LearningPlanStatus>("all");
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [priority, setPriority] = useState<LearningPriority>("medium");
  const [status, setStatus] = useState<LearningPlanStatus>("active");
  const [plannedHours, setPlannedHours] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleCreateSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    const parsedHours = plannedHours.trim().length > 0 ? Number.parseFloat(plannedHours) : null;
    if (parsedHours !== null && (!Number.isFinite(parsedHours) || parsedHours < 0)) {
      setFormError("Planned hours must be a positive number.");
      return;
    }

    const parsed = learningPlanInputSchema.safeParse({
      title,
      description,
      startDate: startDate || null,
      targetDate: targetDate || null,
      priority,
      status,
      plannedMinutes: parsedHours !== null ? Math.round(parsedHours * 60) : null,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Check learning plan inputs.");
      return;
    }

    try {
      await createPlan.mutateAsync(parsed.data);
      setTitle("");
      setDescription("");
      setStartDate("");
      setTargetDate("");
      setPlannedHours("");
      setShowCreateForm(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create learning plan.");
    }
  };

  if (!configured) {
    return (
      <div className="space-y-6">
        <PageHeader title="Learning Plans" description="Manage your personal study roadmaps." />
        <EmptyState
          title="Local Supabase not configured"
          description="Set local Supabase env vars to manage learning plans."
        />
      </div>
    );
  }

  const allPlans = plansQuery.data ?? [];
  const filteredPlans =
    statusFilter === "all" ? allPlans : allPlans.filter((p) => p.status === statusFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Learning Plans"
        description="Organize your technical tracks into personal ordered study plans with independent effort and topic completion metrics."
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setShowCreateForm((prev) => !prev);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showCreateForm ? "Close Form" : "New Learning Plan"}
          </Button>
        }
      />

      <LearningSubnav />

      {showCreateForm ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Create Personal Learning Plan</CardTitle>
            <CardDescription>
              Example tracks: Web Application Security, Network Security Fundamentals, Cryptography.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={(e) => {
                void handleCreateSubmit(e);
              }}
              className="space-y-4"
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <label htmlFor="plan-title" className="text-xs font-medium text-muted-foreground">
                    Plan Name
                  </label>
                  <Input
                    id="plan-title"
                    required
                    value={title}
                    maxLength={160}
                    placeholder="e.g. Web Application Security"
                    onChange={(e) => {
                      setTitle(e.target.value);
                    }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label
                      htmlFor="plan-priority"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Priority
                    </label>
                    <select
                      id="plan-priority"
                      value={priority}
                      onChange={(e) => {
                        setPriority(e.target.value as LearningPriority);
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
                      htmlFor="plan-status"
                      className="text-xs font-medium text-muted-foreground"
                    >
                      Initial Status
                    </label>
                    <select
                      id="plan-status"
                      value={status}
                      onChange={(e) => {
                        setStatus(e.target.value as LearningPlanStatus);
                      }}
                      className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
                    >
                      {LEARNING_PLAN_STATUS_VALUES.filter((s) => s !== "archived").map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-1">
                <label htmlFor="plan-desc" className="text-xs font-medium text-muted-foreground">
                  Description
                </label>
                <textarea
                  id="plan-desc"
                  rows={2}
                  maxLength={4000}
                  value={description}
                  placeholder="Scope, goals, and core focus areas..."
                  onChange={(e) => {
                    setDescription(e.target.value);
                  }}
                  className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label htmlFor="plan-start" className="text-xs font-medium text-muted-foreground">
                    Start Date (Optional)
                  </label>
                  <Input
                    id="plan-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="plan-target"
                    className="text-xs font-medium text-muted-foreground"
                  >
                    Target Completion Date (Optional)
                  </label>
                  <Input
                    id="plan-target"
                    type="date"
                    value={targetDate}
                    onChange={(e) => {
                      setTargetDate(e.target.value);
                    }}
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="plan-hours" className="text-xs font-medium text-muted-foreground">
                    Initial Planned Hours (Optional)
                  </label>
                  <Input
                    id="plan-hours"
                    type="number"
                    step="0.5"
                    min={0}
                    placeholder="Derived once concepts added"
                    value={plannedHours}
                    onChange={(e) => {
                      setPlannedHours(e.target.value);
                    }}
                  />
                </div>
              </div>

              {formError ? (
                <p role="alert" className="text-xs text-destructive">
                  {formError}
                </p>
              ) : null}

              <div className="flex justify-end gap-2">
                <Button type="submit" size="sm" disabled={createPlan.isPending}>
                  {createPlan.isPending ? "Creating..." : "Create Plan"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <div role="tablist" aria-label="Filter plans by status" className="flex flex-wrap gap-2">
        {(["all", ...LEARNING_PLAN_STATUS_VALUES] as const).map((tab) => (
          <Button
            key={tab}
            type="button"
            role="tab"
            size="sm"
            aria-selected={statusFilter === tab}
            variant={statusFilter === tab ? "default" : "outline"}
            onClick={() => {
              setStatusFilter(tab);
            }}
            className="capitalize"
          >
            {tab}
          </Button>
        ))}
      </div>

      {plansQuery.isLoading ? (
        <LoadingState label="Loading your learning plans..." />
      ) : plansQuery.isError ? (
        <ErrorState
          title="Unable to load learning plans"
          message={plansQuery.error.message}
          onRetry={() => {
            void plansQuery.refetch();
          }}
        />
      ) : filteredPlans.length === 0 ? (
        <EmptyState
          title="No learning plans match this view"
          description="Create a personal learning plan to organize concepts, set deadlines, and monitor study time."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredPlans.map((plan) => (
            <Card key={plan.id}>
              <CardHeader className="space-y-2 pb-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={plan.status === "active" ? "default" : "secondary"}
                      className="capitalize"
                    >
                      {plan.status}
                    </Badge>
                    <Badge variant="outline" className="capitalize">
                      {plan.priority} priority
                    </Badge>
                  </div>
                  {plan.targetDate ? (
                    <span className="text-xs text-muted-foreground">Target: {plan.targetDate}</span>
                  ) : null}
                </div>

                <CardTitle>
                  <Link
                    to={ROUTES.LEARNING_PLAN_DETAIL(plan.id)}
                    className="inline-flex items-center gap-1.5 hover:text-primary"
                  >
                    <span>{plan.title}</span>
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Link>
                </CardTitle>
                {plan.description ? <CardDescription>{plan.description}</CardDescription> : null}
              </CardHeader>

              <CardContent className="space-y-4">
                <IndependentMetricBar
                  label="Time Progress"
                  percentage={plan.timeProgressPct}
                  detailText={`${formatStudyMinutes(plan.actualMinutes)} / ${formatStudyMinutes(plan.derivedPlannedMinutes)}`}
                  emptyLabel="Not estimated"
                />
                <IndependentMetricBar
                  label="Topic Completion"
                  percentage={plan.topicCompletionPct}
                  detailText={`${String(plan.completedTargetCount)} / ${String(plan.targetCount)} targets`}
                  emptyLabel="No targets"
                  accentClass="bg-emerald-500"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex flex-wrap gap-1.5">
                    {plan.status !== "active" && plan.status !== "archived" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void updatePlan.mutateAsync({
                            planId: plan.id,
                            input: { status: "active" },
                          });
                        }}
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Resume / Activate
                      </Button>
                    ) : null}

                    {plan.status === "active" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void updatePlan.mutateAsync({
                            planId: plan.id,
                            input: { status: "paused" },
                          });
                        }}
                      >
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        Pause
                      </Button>
                    ) : null}

                    {plan.status !== "completed" && plan.status !== "archived" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void updatePlan.mutateAsync({
                            planId: plan.id,
                            input: { status: "completed" },
                          });
                        }}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Complete
                      </Button>
                    ) : null}

                    {plan.status !== "archived" ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          void updatePlan.mutateAsync({
                            planId: plan.id,
                            input: { status: "archived" },
                          });
                        }}
                      >
                        <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                        Archive
                      </Button>
                    ) : null}
                  </div>

                  {confirmDeleteId === plan.id ? (
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          void deletePlan.mutateAsync(plan.id).then(() => {
                            setConfirmDeleteId(null);
                          });
                        }}
                      >
                        Confirm Delete
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setConfirmDeleteId(null);
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Delete ${plan.title}`}
                      onClick={() => {
                        setConfirmDeleteId(plan.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
