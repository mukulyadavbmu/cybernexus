import {
  ArrowRight,
  BookOpenCheck,
  Clock,
  Database,
  FolderKanban,
  PauseCircle,
  PlayCircle,
  Target,
} from "lucide-react";
import { Link } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { ForecastSummaryCard } from "@/modules/learning/components/ForecastSummaryCard";
import { LearningSubnav } from "@/modules/learning/components/LearningSubnav";
import { DailyStudyChart, IndependentMetricBar } from "@/modules/learning/components/StudyCharts";
import {
  useLearningDashboardQuery,
  useLearningGoalsQuery,
  useLearningPlansQuery,
} from "@/modules/learning/hooks/useLearningQueries";
import {
  calculateTimeProgressPct,
  calculateTopicCompletionPct,
  computeLearningForecast,
  formatStudyMinutes,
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
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

/**
 * Authenticated personal learning overview dashboard combining study-time metrics,
 * weekly/monthly goal comparisons, plan progress, charts, and estimated forecasts.
 */
export function LearningDashboardPage(): React.JSX.Element {
  useDocumentTitle("Personal Learning Workspace");
  const configured = isSupabaseConfigured();

  const summaryQuery = useLearningDashboardQuery();
  const plansQuery = useLearningPlansQuery();
  const goalsQuery = useLearningGoalsQuery();

  if (!configured) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Personal Learning Workspace"
          description="Plan topics, set timezone-aware weekly and monthly goals, track study time, and monitor completion forecasts."
          badge="Private Learner Workspace"
        />
        <EmptyState
          icon={Database}
          title="Local Supabase not configured"
          description="Configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to view and manage your private learning workspace."
        />
      </div>
    );
  }

  if (summaryQuery.isLoading || plansQuery.isLoading || goalsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Personal Learning Workspace"
          description="Plan topics, set timezone-aware weekly and monthly goals, track study time, and monitor completion forecasts."
          badge="Private Learner Workspace"
        />
        <LearningSubnav />
        <LoadingState label="Calculating timezone-aware learning analytics..." />
      </div>
    );
  }

  if (summaryQuery.isError) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Personal Learning Workspace"
          description="Plan topics, set timezone-aware weekly and monthly goals, track study time, and monitor completion forecasts."
          badge="Private Learner Workspace"
        />
        <LearningSubnav />
        <ErrorState
          title="Unable to load learning dashboard"
          message={summaryQuery.error.message}
          onRetry={() => {
            void summaryQuery.refetch();
          }}
        />
      </div>
    );
  }

  const summary = summaryQuery.data;
  const plans = plansQuery.data ?? [];
  const goals = goalsQuery.data ?? [];

  if (!summary) {
    return <></>;
  }

  const activeWeeklyTimeGoal = goals.find(
    (g) => g.isActive && g.periodType === "weekly" && g.goalType === "study_time"
  );
  const activeGoals = goals.filter((g) => g.isActive);
  const activePlans = plans.filter((p) => p.status === "active");

  const actualAcrossNonArchivedMins = plans
    .filter((p) => p.status === "planned" || p.status === "active" || p.status === "paused")
    .reduce((acc, p) => acc + p.actualMinutes, 0);

  const timeProgressPct = calculateTimeProgressPct(
    actualAcrossNonArchivedMins,
    summary.totalPlannedMinutes
  );
  const topicCompletionPct = calculateTopicCompletionPct(
    summary.conceptsCompletedCount,
    summary.plannedTopicsCount
  );

  const forecast = computeLearningForecast({
    remainingMinutes: summary.totalRemainingMinutes,
    totalPlannedMinutes: summary.totalPlannedMinutes,
    trailing28dMinutes: summary.trailing28dMinutes,
    trailing28dActiveDays: summary.trailing28dActiveDays,
    trailing28dSessionCount: summary.trailing28dSessionCount,
    localToday: summary.localToday,
    activeWeeklyGoalHours: activeWeeklyTimeGoal?.targetValue ?? null,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Personal Learning Workspace"
        description="Track study hours, personal learning plans, timezone-aware weekly and monthly goals, estimates, private notes, and bookmarks."
        badge={`Timezone: ${summary.userTimezone}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" asChild>
              <Link to={ROUTES.LEARNING_PLANS}>Manage Plans</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to={ROUTES.LEARNING_SESSIONS}>Log Study Session</Link>
            </Button>
          </div>
        }
      />

      <LearningSubnav />

      <section
        aria-label="Learning summary metrics"
        className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Total Study Hours</span>
              <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            </CardDescription>
            <CardTitle className="text-2xl">
              {formatStudyMinutes(summary.totalStudyMinutes)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Recorded across all logged sessions
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Study Hours This Week</CardDescription>
            <CardTitle className="text-2xl">
              {formatStudyMinutes(summary.weekStudyMinutes)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {summary.weekStart} to {summary.weekEnd}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Study Hours This Month</CardDescription>
            <CardTitle className="text-2xl">
              {formatStudyMinutes(summary.monthStudyMinutes)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {summary.monthStart} to {summary.monthEnd}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="text-xs">Estimated Remaining Effort</CardDescription>
            <CardTitle className="text-2xl">
              {formatStudyMinutes(summary.totalRemainingMinutes)}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Across planned, active, &amp; paused plans
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Active Learning Plans</span>
              <FolderKanban className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            </CardDescription>
            <CardTitle className="text-2xl">{String(summary.activePlansCount)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {String(summary.plannedPlansCount)} planned · {String(summary.completedPlansCount)}{" "}
            completed
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Concepts In Progress</span>
              <PlayCircle className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            </CardDescription>
            <CardTitle className="text-2xl">{String(summary.conceptsInProgressCount)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Currently active topics
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Completed Concepts</span>
              <BookOpenCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
            </CardDescription>
            <CardTitle className="text-2xl">{String(summary.conceptsCompletedCount)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            Distinct mastered concepts
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs">
              <span>Paused / Blocked</span>
              <PauseCircle className="h-3.5 w-3.5 text-muted-foreground" aria-hidden="true" />
            </CardDescription>
            <CardTitle className="text-2xl">{String(summary.conceptsPausedCount)}</CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-muted-foreground">
            {String(summary.conceptsBlockedCount)} blocked targets
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Daily Study Time (Last 14 Days)</CardTitle>
            <CardDescription>
              Calendar boundaries evaluated in {summary.userTimezone} ({summary.localToday}).
            </CardDescription>
          </CardHeader>
          <CardContent>
            <DailyStudyChart points={summary.dailySeries} timezone={summary.userTimezone} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Effort vs. Topic Completion</CardTitle>
            <CardDescription>
              Time progress and concept completion are tracked independently without score blending.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <IndependentMetricBar
              label="Time-Based Progress (Planned vs. Actual)"
              percentage={timeProgressPct}
              detailText={`${formatStudyMinutes(actualAcrossNonArchivedMins)} / ${formatStudyMinutes(summary.totalPlannedMinutes)}`}
              emptyLabel="No planned estimates"
            />
            <IndependentMetricBar
              label="Concept Completion (Distinct Planned Topics)"
              percentage={topicCompletionPct}
              detailText={`${String(summary.conceptsCompletedCount)} / ${String(summary.plannedTopicsCount)} topics`}
              emptyLabel="No planned topics"
              accentClass="bg-emerald-500"
            />
          </CardContent>
        </Card>
      </div>

      <ForecastSummaryCard forecast={forecast} />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Weekly &amp; Monthly Learning Goals</CardTitle>
              <CardDescription>Evaluated cleanly without overlapping inflation.</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to={ROUTES.LEARNING_GOALS}>All Goals</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeGoals.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No active weekly or monthly goals defined yet.{" "}
                <Link to={ROUTES.LEARNING_GOALS} className="text-primary underline">
                  Set your first learning target
                </Link>
                .
              </p>
            ) : (
              activeGoals.slice(0, 4).map((goal) => (
                <div
                  key={goal.id}
                  className="space-y-1.5 rounded-md border border-border bg-background/50 p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5 font-medium text-foreground">
                      <Target className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                      <span>{goal.title}</span>
                    </div>
                    <Badge variant={goal.isAchieved ? "default" : "outline"} className="capitalize">
                      {goal.periodType}
                    </Badge>
                  </div>
                  <IndependentMetricBar
                    label={`${goal.startDate} to ${goal.endDate}`}
                    percentage={goal.completionPct}
                    detailText={`${String(goal.actualValue)} / ${String(goal.targetValue)}`}
                    accentClass={goal.isAchieved ? "bg-emerald-500" : "bg-primary"}
                  />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Active Learning Plans</CardTitle>
              <CardDescription>Ordered concept paths and live study totals.</CardDescription>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link to={ROUTES.LEARNING_PLANS}>View All ({String(plans.length)})</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {activePlans.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No active plans right now.{" "}
                <Link to={ROUTES.LEARNING_PLANS} className="text-primary underline">
                  Create or activate a learning plan
                </Link>
                .
              </p>
            ) : (
              activePlans.slice(0, 4).map((plan) => (
                <div
                  key={plan.id}
                  className="space-y-2 rounded-md border border-border bg-background/50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      to={ROUTES.LEARNING_PLAN_DETAIL(plan.id)}
                      className="inline-flex items-center gap-1 text-sm font-medium text-foreground hover:text-primary"
                    >
                      <span>{plan.title}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                    <Badge variant="outline" className="capitalize">
                      {plan.priority}
                    </Badge>
                  </div>
                  <IndependentMetricBar
                    label="Plan Topics"
                    percentage={plan.topicCompletionPct}
                    detailText={`${String(plan.completedTargetCount)} / ${String(plan.targetCount)} done · ${formatStudyMinutes(plan.actualMinutes)} logged`}
                    emptyLabel="No targets"
                  />
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
