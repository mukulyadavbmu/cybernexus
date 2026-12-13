import { CheckCircle2, Globe2, Plus, Target, Trash2 } from "lucide-react";
import { useState } from "react";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import { LearningSubnav } from "@/modules/learning/components/LearningSubnav";
import { IndependentMetricBar } from "@/modules/learning/components/StudyCharts";
import {
  useLearningDashboardQuery,
  useLearningGoalMutations,
  useLearningGoalsQuery,
  useUpdateProfileTimezoneMutation,
} from "@/modules/learning/hooks/useLearningQueries";
import {
  LEARNING_GOAL_PERIOD_VALUES,
  LEARNING_GOAL_TYPE_VALUES,
  learningGoalInputSchema,
} from "@/modules/learning/schemas/learning.schemas";
import type { LearningGoalPeriod, LearningGoalType } from "@/modules/learning/types/learning.types";
import {
  getLocalCalendarMonthRange,
  getLocalDateString,
  getLocalIsoWeekRange,
} from "@/modules/learning/utilities/learningCalculations";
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
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

const GOAL_TYPE_LABELS: Record<LearningGoalType, string> = {
  study_time: "Study Hours",
  concept_completion: "Completed Concepts",
  study_days: "Distinct Study Days",
  plan_completion: "Completed Plans",
};

const CURATED_TIMEZONES = [
  "UTC",
  "America/New_York",
  "America/Chicago",
  "America/Denver",
  "America/Los_Angeles",
  "Europe/London",
  "Europe/Berlin",
  "Asia/Kolkata",
  "Asia/Tokyo",
  "Australia/Sydney",
];

export function LearningGoalsPage(): React.JSX.Element {
  useDocumentTitle("Learning Goals");
  const configured = isSupabaseConfigured();
  const { profile } = useAuth();
  const summaryQuery = useLearningDashboardQuery();
  const goalsQuery = useLearningGoalsQuery();
  const { createGoal, updateGoal, deleteGoal } = useLearningGoalMutations();
  const updateTimezoneMutation = useUpdateProfileTimezoneMutation();

  const currentTz = profile?.timezone ?? summaryQuery.data?.userTimezone ?? "UTC";
  const localToday = summaryQuery.data?.localToday ?? getLocalDateString(new Date(), currentTz);
  const defaultWeek = getLocalIsoWeekRange(localToday);

  const [tzInput, setTzInput] = useState(currentTz);
  const [tzStatus, setTzStatus] = useState<string | null>(null);
  const [tzError, setTzError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [periodType, setPeriodType] = useState<LearningGoalPeriod>("weekly");
  const [goalType, setGoalType] = useState<LearningGoalType>("study_time");
  const [targetValue, setTargetValue] = useState("10");
  const [startDate, setStartDate] = useState(defaultWeek.startDate);
  const [endDate, setEndDate] = useState(defaultWeek.endDate);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  if (!configured) {
    return (
      <div className="space-y-6">
        <PageHeader title="Weekly & Monthly Goals" description="Define timezone-aware goals." />
        <EmptyState
          title="Local Supabase not configured"
          description="Configure local Supabase env vars to manage weekly and monthly goals."
        />
      </div>
    );
  }

  const handlePeriodChange = (nextPeriod: LearningGoalPeriod) => {
    setPeriodType(nextPeriod);
    const range =
      nextPeriod === "weekly"
        ? getLocalIsoWeekRange(localToday)
        : getLocalCalendarMonthRange(localToday);
    setStartDate(range.startDate);
    setEndDate(range.endDate);
  };

  const handleSaveTimezone = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTzStatus(null);
    setTzError(null);
    try {
      await updateTimezoneMutation.mutateAsync(tzInput);
      setTzStatus(`Saved timezone "${tzInput}". Calendar boundaries updated cleanly.`);
    } catch (err) {
      setTzError(err instanceof Error ? err.message : "Failed to save timezone.");
    }
  };

  const handleCreateGoal = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);
    const numericTarget = Number.parseFloat(targetValue);
    const parsed = learningGoalInputSchema.safeParse({
      title,
      periodType,
      goalType,
      targetValue: numericTarget,
      startDate,
      endDate,
      isActive: true,
    });

    if (!parsed.success) {
      setFormError(parsed.error.issues[0]?.message ?? "Invalid goal parameters.");
      return;
    }

    try {
      await createGoal.mutateAsync(parsed.data);
      setTitle("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to create learning goal.");
    }
  };

  const goals = goalsQuery.data ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Weekly & Monthly Goals"
        description="Define distinct time, concept-completion, and consistency targets calculated strictly in your local IANA calendar timezone."
        badge={`Calendar: ${currentTz}`}
      />

      <LearningSubnav />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Globe2 className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Profile Calendar Timezone</span>
          </CardTitle>
          <CardDescription>
            Weekly (Monday–Sunday) and monthly goal windows evaluate session timestamps using this
            IANA timezone, accounting for Daylight Saving transitions without modifying past session
            instants.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              void handleSaveTimezone(e);
            }}
            className="flex flex-wrap items-end gap-3"
          >
            <div className="w-full space-y-1 sm:w-72">
              <label
                htmlFor="profile-timezone"
                className="text-xs font-medium text-muted-foreground"
              >
                IANA Timezone
              </label>
              <Input
                id="profile-timezone"
                list="iana-timezone-list"
                value={tzInput}
                onChange={(e) => {
                  setTzInput(e.target.value);
                }}
              />
              <datalist id="iana-timezone-list">
                {CURATED_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz} />
                ))}
              </datalist>
            </div>
            <Button type="submit" size="sm" disabled={updateTimezoneMutation.isPending}>
              {updateTimezoneMutation.isPending ? "Saving..." : "Update Timezone"}
            </Button>
          </form>
          {tzStatus ? (
            <p role="status" className="mt-2 text-xs text-emerald-500">
              {tzStatus}
            </p>
          ) : null}
          {tzError ? (
            <p role="alert" className="mt-2 text-xs text-destructive">
              {tzError}
            </p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Plus className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Create Weekly or Monthly Goal</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              void handleCreateGoal(e);
            }}
            className="space-y-4"
          >
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1">
                <label htmlFor="goal-title" className="text-xs font-medium text-muted-foreground">
                  Goal Title
                </label>
                <Input
                  id="goal-title"
                  required
                  value={title}
                  placeholder="e.g. Study 10 hours this week"
                  onChange={(e) => {
                    setTitle(e.target.value);
                  }}
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="goal-period" className="text-xs font-medium text-muted-foreground">
                  Period
                </label>
                <select
                  id="goal-period"
                  value={periodType}
                  onChange={(e) => {
                    handlePeriodChange(e.target.value as LearningGoalPeriod);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
                >
                  {LEARNING_GOAL_PERIOD_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor="goal-type" className="text-xs font-medium text-muted-foreground">
                  Metric
                </label>
                <select
                  id="goal-type"
                  value={goalType}
                  onChange={(e) => {
                    setGoalType(e.target.value as LearningGoalType);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
                >
                  {LEARNING_GOAL_TYPE_VALUES.map((val) => (
                    <option key={val} value={val}>
                      {GOAL_TYPE_LABELS[val]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="goal-target-val"
                  className="text-xs font-medium text-muted-foreground"
                >
                  Target Value
                </label>
                <Input
                  id="goal-target-val"
                  type="number"
                  step={goalType === "study_time" ? "0.5" : "1"}
                  min="0.5"
                  value={targetValue}
                  onChange={(e) => {
                    setTargetValue(e.target.value);
                  }}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <label htmlFor="goal-start" className="text-xs font-medium text-muted-foreground">
                  Start Date
                </label>
                <Input
                  id="goal-start"
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                  }}
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="goal-end" className="text-xs font-medium text-muted-foreground">
                  End Date
                </label>
                <Input
                  id="goal-end"
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                  }}
                />
              </div>
            </div>

            {formError ? (
              <p role="alert" className="text-xs text-destructive">
                {formError}
              </p>
            ) : null}

            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={createGoal.isPending}>
                {createGoal.isPending ? "Saving..." : "Save Goal"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {goalsQuery.isLoading ? (
        <LoadingState label="Evaluating learning goals..." />
      ) : goalsQuery.isError ? (
        <ErrorState
          title="Unable to load learning goals"
          message={goalsQuery.error.message}
          onRetry={() => {
            void goalsQuery.refetch();
          }}
        />
      ) : goals.length === 0 ? (
        <EmptyState
          title="No weekly or monthly goals defined yet"
          description="Set a study-hour, concept-completion, study-day, or plan-completion goal above."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {goals.map((goal) => (
            <Card key={goal.id}>
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Target className="h-4 w-4 text-primary" aria-hidden="true" />
                    <CardTitle className="text-base">{goal.title}</CardTitle>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant="outline" className="capitalize">
                      {goal.periodType}
                    </Badge>
                    <Badge variant={goal.isAchieved ? "default" : "secondary"}>
                      {goal.isAchieved ? "Achieved" : goal.isActive ? "Active" : "Paused"}
                    </Badge>
                  </div>
                </div>
                <CardDescription>
                  {GOAL_TYPE_LABELS[goal.goalType]} · {goal.startDate} to {goal.endDate} (
                  {goal.userTimezone})
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3">
                <IndependentMetricBar
                  label="Goal Achievement"
                  percentage={goal.completionPct}
                  detailText={`${String(goal.actualValue)} / ${String(goal.targetValue)} (${goal.deltaValue >= 0 ? `+${String(goal.deltaValue)} vs target` : `${String(goal.remainingValue)} remaining`})`}
                  accentClass={goal.isAchieved ? "bg-emerald-500" : "bg-primary"}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      void updateGoal.mutateAsync({
                        goalId: goal.id,
                        updates: { isActive: !goal.isActive },
                      });
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {goal.isActive ? "Pause Goal" : "Activate Goal"}
                  </Button>

                  {confirmDeleteId === goal.id ? (
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          void deleteGoal.mutateAsync(goal.id).then(() => {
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
                      aria-label={`Delete goal ${goal.title}`}
                      onClick={() => {
                        setConfirmDeleteId(goal.id);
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
