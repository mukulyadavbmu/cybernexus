import { AlertTriangle, CalendarClock, Edit3, Plus, Square, Timer, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import {
  ConceptSearchPicker,
  type SelectedConceptOption,
} from "@/modules/learning/components/ConceptSearchPicker";
import { LearningSubnav } from "@/modules/learning/components/LearningSubnav";
import { StudySessionForm } from "@/modules/learning/components/StudySessionForm";
import {
  useActiveTimerQuery,
  useLearningDashboardQuery,
  useLearningPlansQuery,
  useStudySessionMutations,
  useStudySessionsQuery,
} from "@/modules/learning/hooks/useLearningQueries";
import { STUDY_SESSION_MAX_MINUTES } from "@/modules/learning/schemas/learning.schemas";
import type { StudySessionWithDetails } from "@/modules/learning/types/learning.types";
import {
  formatInstantInUserTimezone,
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
import { Input } from "@/shared/components/ui/input";
import { ROUTES } from "@/shared/constants/navigation";
import { useDocumentTitle } from "@/shared/hooks/use-document-title";

export function StudySessionsPage(): React.JSX.Element {
  useDocumentTitle("Study Sessions");
  const configured = isSupabaseConfigured();

  const summaryQuery = useLearningDashboardQuery();
  const plansQuery = useLearningPlansQuery();
  const timerQuery = useActiveTimerQuery();
  const [filterPlanId, setFilterPlanId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const sessionsQuery = useStudySessionsQuery({
    planId: filterPlanId || undefined,
    fromDate: fromDate || undefined,
    toDate: toDate || undefined,
    limit: 100,
  });

  const { createSession, updateSession, deleteSession, startTimer, discardTimer } =
    useStudySessionMutations();

  const [showLogForm, setShowLogForm] = useState(false);
  const [editingSession, setEditingSession] = useState<StudySessionWithDetails | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [timerConcept, setTimerConcept] = useState<SelectedConceptOption | null>(null);
  const [timerPlanId, setTimerPlanId] = useState("");
  const [timerError, setTimerError] = useState<string | null>(null);
  const [timerReviewData, setTimerReviewData] = useState<{
    concept: SelectedConceptOption;
    planId: string;
    startedAtIso: string;
    endedAtIso: string;
    durationMinutes: number;
    abandonedWarning: boolean;
  } | null>(null);

  if (!configured) {
    return (
      <div className="space-y-6">
        <PageHeader title="Study Sessions" description="Log and inspect study history." />
        <EmptyState
          title="Local Supabase not configured"
          description="Set local Supabase env vars to track study sessions."
        />
      </div>
    );
  }

  const userTimezone = summaryQuery.data?.userTimezone ?? "UTC";
  const activeTimer = timerQuery.data;
  const plans = plansQuery.data ?? [];
  const sessions = sessionsQuery.data ?? [];

  const handleStartTimer = async () => {
    setTimerError(null);
    if (!timerConcept) {
      setTimerError("Select a published concept before starting the study timer.");
      return;
    }
    try {
      await startTimer.mutateAsync({
        conceptId: timerConcept.id,
        planId: timerPlanId || null,
      });
      setTimerConcept(null);
      setTimerPlanId("");
    } catch (err) {
      setTimerError(err instanceof Error ? err.message : "Failed to start timer.");
    }
  };

  const handlePrepareStopTimer = () => {
    if (!activeTimer) {
      return;
    }
    const startMs = Date.parse(activeTimer.startedAt);
    const nowMs = Date.now();
    const rawElapsedMins = Math.max(1, Math.round((nowMs - startMs) / 60_000));
    const cappedMins = Math.min(STUDY_SESSION_MAX_MINUTES, rawElapsedMins);
    const endIso =
      rawElapsedMins > STUDY_SESSION_MAX_MINUTES
        ? new Date(startMs + STUDY_SESSION_MAX_MINUTES * 60_000).toISOString()
        : new Date(Math.max(nowMs, startMs + 60_000)).toISOString();

    setTimerReviewData({
      concept: {
        id: activeTimer.conceptId,
        name: activeTimer.conceptName,
        slug: activeTimer.conceptSlug,
        canonicalIdentifier: null,
      },
      planId: activeTimer.planId ?? "",
      startedAtIso: activeTimer.startedAt,
      endedAtIso: endIso,
      durationMinutes: cappedMins,
      abandonedWarning: rawElapsedMins > 240,
    });
    setShowLogForm(false);
    setEditingSession(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Study Sessions & History"
        description="Log manual study sessions or use a single persisted timer backed by server timestamps. Sessions are validated to prevent overlaps or double counting."
        badge={`Timezone: ${userTimezone}`}
        actions={
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingSession(null);
              setTimerReviewData(null);
              setShowLogForm((prev) => !prev);
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {showLogForm ? "Close Log Form" : "Log Manual Session"}
          </Button>
        }
      />

      <LearningSubnav />

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Timer className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Study Timer (Optional)</span>
          </CardTitle>
          <CardDescription>
            At most one timer can run per user. Elapsed time is never counted until you explicitly
            stop and save the session.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {activeTimer ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/40 bg-primary/5 p-3 text-sm">
              <div className="space-y-0.5">
                <div className="font-medium text-foreground">
                  Running: {activeTimer.conceptName}
                  {activeTimer.planTitle ? ` · ${activeTimer.planTitle}` : ""}
                </div>
                <div className="text-xs text-muted-foreground">
                  Started: {formatInstantInUserTimezone(activeTimer.startedAt, userTimezone)} (
                  {userTimezone})
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button type="button" size="sm" onClick={handlePrepareStopTimer}>
                  <Square className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                  Stop &amp; Review Session
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={discardTimer.isPending}
                  onClick={() => {
                    void discardTimer.mutateAsync();
                  }}
                >
                  Discard Timer
                </Button>
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
              <ConceptSearchPicker
                label="Concept for Timer"
                selectedConcept={timerConcept}
                onSelect={setTimerConcept}
              />
              <div className="space-y-1">
                <label htmlFor="timer-plan" className="text-xs font-medium text-muted-foreground">
                  Plan (Optional)
                </label>
                <select
                  id="timer-plan"
                  value={timerPlanId}
                  onChange={(e) => {
                    setTimerPlanId(e.target.value);
                  }}
                  className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
                >
                  <option value="">Independent study</option>
                  {plans
                    .filter((p) => p.status !== "archived")
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                </select>
              </div>
              <Button
                type="button"
                size="sm"
                disabled={startTimer.isPending || !timerConcept}
                onClick={() => {
                  void handleStartTimer();
                }}
              >
                <Timer className="h-4 w-4" aria-hidden="true" />
                {startTimer.isPending ? "Starting..." : "Start Timer"}
              </Button>
            </div>
          )}

          {timerError ? (
            <p role="alert" className="text-xs text-destructive">
              {timerError}
            </p>
          ) : null}
        </CardContent>
      </Card>

      {timerReviewData ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Review Stopped Timer Before Saving</CardTitle>
            {timerReviewData.abandonedWarning ? (
              <CardDescription className="flex items-center gap-1.5 text-amber-500">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>
                  This timer started over 4 hours ago. Adjust timestamps and duration if it was left
                  running while away.
                </span>
              </CardDescription>
            ) : null}
          </CardHeader>
          <CardContent>
            <StudySessionForm
              userTimezone={userTimezone}
              presetConcept={timerReviewData.concept}
              presetPlanId={timerReviewData.planId}
              presetDurationMinutes={timerReviewData.durationMinutes}
              presetStartedAtIso={timerReviewData.startedAtIso}
              presetEndedAtIso={timerReviewData.endedAtIso}
              submitting={createSession.isPending}
              submitLabel="Save Timed Study Session"
              onSubmit={async (input) => {
                await createSession.mutateAsync(input);
                await discardTimer.mutateAsync();
                setTimerReviewData(null);
              }}
              onCancel={() => {
                setTimerReviewData(null);
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      {showLogForm || editingSession ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {editingSession ? "Edit Study Session" : "Log Past Study Session"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <StudySessionForm
              key={editingSession?.id ?? "create"}
              userTimezone={userTimezone}
              initialSession={editingSession}
              submitting={createSession.isPending || updateSession.isPending}
              submitLabel={editingSession ? "Save Changes" : "Log Study Session"}
              onSubmit={async (input) => {
                if (editingSession) {
                  await updateSession.mutateAsync({ sessionId: editingSession.id, input });
                  setEditingSession(null);
                } else {
                  await createSession.mutateAsync(input);
                  setShowLogForm(false);
                }
              }}
              onCancel={() => {
                setShowLogForm(false);
                setEditingSession(null);
              }}
            />
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarClock className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>Filter Study History</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="history-plan" className="text-xs font-medium text-muted-foreground">
              Learning Plan
            </label>
            <select
              id="history-plan"
              value={filterPlanId}
              onChange={(e) => {
                setFilterPlanId(e.target.value);
              }}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
            >
              <option value="">All Plans &amp; Independent</option>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label htmlFor="history-from" className="text-xs font-medium text-muted-foreground">
              From Date
            </label>
            <Input
              id="history-from"
              type="date"
              value={fromDate}
              onChange={(e) => {
                setFromDate(e.target.value);
              }}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="history-to" className="text-xs font-medium text-muted-foreground">
              To Date
            </label>
            <Input
              id="history-to"
              type="date"
              value={toDate}
              onChange={(e) => {
                setToDate(e.target.value);
              }}
            />
          </div>
        </CardContent>
      </Card>

      {sessionsQuery.isLoading ? (
        <LoadingState label="Loading study history..." />
      ) : sessionsQuery.isError ? (
        <ErrorState
          title="Unable to load study sessions"
          message={sessionsQuery.error.message}
          onRetry={() => {
            void sessionsQuery.refetch();
          }}
        />
      ) : sessions.length === 0 ? (
        <EmptyState
          title="No study sessions recorded yet"
          description="Log a past study session or use the optional timer above to start tracking your study time."
        />
      ) : (
        <div className="space-y-3">
          {sessions.map((session) => (
            <Card key={session.id}>
              <CardContent className="flex flex-col gap-3 pt-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {session.conceptAvailable ? (
                      <Link
                        to={ROUTES.CONCEPT_DETAIL(session.conceptSlug)}
                        className="font-semibold text-foreground hover:text-primary"
                      >
                        {session.conceptName}
                      </Link>
                    ) : (
                      <span className="font-semibold text-muted-foreground">
                        {session.conceptName}
                      </span>
                    )}
                    <Badge variant="default">{formatStudyMinutes(session.durationMinutes)}</Badge>
                    {session.planTitle ? (
                      <Badge variant="outline">{session.planTitle}</Badge>
                    ) : (
                      <Badge variant="secondary">Independent</Badge>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    <span>Date: {session.sessionDate}</span>
                    {session.startedAt ? (
                      <span> · {formatInstantInUserTimezone(session.startedAt, userTimezone)}</span>
                    ) : null}
                  </div>
                  {session.notes ? (
                    <p className="text-xs text-muted-foreground">{session.notes}</p>
                  ) : null}
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label={`Edit session ${session.conceptName}`}
                    onClick={() => {
                      setShowLogForm(false);
                      setTimerReviewData(null);
                      setEditingSession(session);
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    Edit
                  </Button>

                  {confirmDeleteId === session.id ? (
                    <div className="flex items-center gap-1">
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          void deleteSession.mutateAsync(session.id).then(() => {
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
                      aria-label={`Delete session ${session.conceptName}`}
                      onClick={() => {
                        setConfirmDeleteId(session.id);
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
