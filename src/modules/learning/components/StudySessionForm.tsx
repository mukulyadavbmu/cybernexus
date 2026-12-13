import { useState } from "react";
import {
  ConceptSearchPicker,
  type SelectedConceptOption,
} from "@/modules/learning/components/ConceptSearchPicker";
import {
  useLearningPlansQuery,
  usePlanTargetsQuery,
} from "@/modules/learning/hooks/useLearningQueries";
import {
  STUDY_SESSION_MAX_MINUTES,
  studySessionInputSchema,
  type StudySessionInput,
} from "@/modules/learning/schemas/learning.schemas";
import type { StudySessionWithDetails } from "@/modules/learning/types/learning.types";
import { getLocalDateString } from "@/modules/learning/utilities/learningCalculations";
import { Button } from "@/shared/components/ui/button";
import { Input } from "@/shared/components/ui/input";

export interface StudySessionFormProps {
  userTimezone: string;
  initialSession?: StudySessionWithDetails | null;
  presetPlanId?: string;
  presetTargetId?: string;
  presetConcept?: SelectedConceptOption | null;
  presetDurationMinutes?: number;
  presetStartedAtIso?: string;
  presetEndedAtIso?: string;
  submitting: boolean;
  submitLabel?: string;
  onSubmit: (input: StudySessionInput) => Promise<void>;
  onCancel?: () => void;
}

function toDatetimeLocalValue(isoTimestamp: string | null | undefined): string {
  if (!isoTimestamp) {
    return "";
  }
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${String(date.getFullYear())}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function StudySessionForm({
  userTimezone,
  initialSession,
  presetPlanId = "",
  presetTargetId = "",
  presetConcept = null,
  presetDurationMinutes,
  presetStartedAtIso,
  presetEndedAtIso,
  submitting,
  submitLabel = "Log Study Session",
  onSubmit,
  onCancel,
}: StudySessionFormProps): React.JSX.Element {
  const plansQuery = useLearningPlansQuery();

  const [selectedConcept, setSelectedConcept] = useState<SelectedConceptOption | null>(() => {
    if (initialSession) {
      return {
        id: initialSession.conceptId,
        name: initialSession.conceptName,
        slug: initialSession.conceptSlug,
        canonicalIdentifier: null,
      };
    }
    return presetConcept;
  });

  const [planId, setPlanId] = useState<string>(initialSession?.planId ?? presetPlanId);
  const [targetId, setTargetId] = useState<string>(initialSession?.targetId ?? presetTargetId);
  const [sessionDate, setSessionDate] = useState<string>(
    initialSession?.sessionDate ?? getLocalDateString(new Date(), userTimezone)
  );
  const [useExactTimes, setUseExactTimes] = useState<boolean>(
    Boolean(initialSession?.startedAt ?? presetStartedAtIso)
  );
  const [startLocal, setStartLocal] = useState<string>(() =>
    toDatetimeLocalValue(initialSession?.startedAt ?? presetStartedAtIso)
  );
  const [endLocal, setEndLocal] = useState<string>(() =>
    toDatetimeLocalValue(initialSession?.endedAt ?? presetEndedAtIso)
  );
  const [durationMinutes, setDurationMinutes] = useState<string>(
    String(initialSession?.durationMinutes ?? presetDurationMinutes ?? 45)
  );
  const [notes, setNotes] = useState<string>(initialSession?.notes ?? "");
  const [formError, setFormError] = useState<string | null>(null);

  const planTargetsQuery = usePlanTargetsQuery(planId || undefined);
  const plans = (plansQuery.data ?? []).filter((p) => p.status !== "archived" || p.id === planId);
  const planTargets = planTargetsQuery.data ?? [];

  const handlePlanChange = (nextPlanId: string) => {
    setPlanId(nextPlanId);
    setTargetId("");
  };

  const handleTargetChange = (nextTargetId: string) => {
    setTargetId(nextTargetId);
    const chosen = planTargets.find((t) => t.id === nextTargetId);
    if (chosen) {
      setSelectedConcept({
        id: chosen.conceptId,
        name: chosen.conceptName,
        slug: chosen.conceptSlug,
        canonicalIdentifier: chosen.conceptCanonicalId || null,
      });
    }
  };

  const syncDurationFromTimes = (nextStart: string, nextEnd: string) => {
    if (nextStart && nextEnd) {
      const sMs = Date.parse(nextStart);
      const eMs = Date.parse(nextEnd);
      if (Number.isFinite(sMs) && Number.isFinite(eMs) && eMs > sMs) {
        const computed = Math.max(
          1,
          Math.min(STUDY_SESSION_MAX_MINUTES, Math.round((eMs - sMs) / 60_000))
        );
        setDurationMinutes(String(computed));
        setSessionDate(getLocalDateString(new Date(sMs), userTimezone));
      }
    }
  };

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError(null);

    if (!selectedConcept) {
      setFormError("Select a canonical concept studied during this session.");
      return;
    }

    const parsedDuration = Number.parseInt(durationMinutes, 10);
    if (!Number.isFinite(parsedDuration)) {
      setFormError("Duration must be a valid whole number of minutes.");
      return;
    }

    let startedAt: string | null = null;
    let endedAt: string | null = null;
    if (useExactTimes) {
      if (!startLocal || !endLocal) {
        setFormError("Enter both start and end timestamps, or disable exact timestamps.");
        return;
      }
      const sDate = new Date(startLocal);
      const eDate = new Date(endLocal);
      if (Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime())) {
        setFormError("Provide valid start and end timestamps.");
        return;
      }
      startedAt = sDate.toISOString();
      endedAt = eDate.toISOString();
    }

    const candidate = {
      conceptId: selectedConcept.id,
      planId: planId || null,
      targetId: targetId || null,
      sessionDate,
      startedAt,
      endedAt,
      durationMinutes: parsedDuration,
      notes,
    };

    const validated = studySessionInputSchema.safeParse(candidate);
    if (!validated.success) {
      setFormError(validated.error.issues[0]?.message ?? "Check your study session values.");
      return;
    }

    try {
      await onSubmit(validated.data);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Failed to save study session.");
    }
  };

  return (
    <form
      onSubmit={(e) => {
        void handleSubmit(e);
      }}
      className="space-y-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label htmlFor="session-plan" className="text-xs font-medium text-muted-foreground">
            Learning Plan (Optional)
          </label>
          <select
            id="session-plan"
            value={planId}
            onChange={(e) => {
              handlePlanChange(e.target.value);
            }}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
          >
            <option value="">Independent study (no plan)</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1">
          <label htmlFor="session-target" className="text-xs font-medium text-muted-foreground">
            Plan Concept Target (Optional)
          </label>
          <select
            id="session-target"
            value={targetId}
            disabled={!planId}
            onChange={(e) => {
              handleTargetChange(e.target.value);
            }}
            className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground disabled:opacity-50"
          >
            <option value="">No specific plan target</option>
            {planTargets.map((t) => (
              <option key={t.id} value={t.id}>
                #{String(t.displayOrder)} {t.conceptName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ConceptSearchPicker
        label="Canonical Concept Studied"
        selectedConcept={selectedConcept}
        onSelect={(concept) => {
          setSelectedConcept(concept);
          if (!concept) {
            setTargetId("");
          }
        }}
      />

      <div className="flex items-center gap-2">
        <input
          id="session-use-times"
          type="checkbox"
          checked={useExactTimes}
          onChange={(e) => {
            setUseExactTimes(e.target.checked);
          }}
          className="h-4 w-4 rounded border-input"
        />
        <label htmlFor="session-use-times" className="text-xs font-medium text-foreground">
          Include exact start and end timestamps (prevents overlapping logs across plans)
        </label>
      </div>

      {useExactTimes ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label htmlFor="session-start" className="text-xs font-medium text-muted-foreground">
              Start Time
            </label>
            <Input
              id="session-start"
              type="datetime-local"
              value={startLocal}
              onChange={(e) => {
                setStartLocal(e.target.value);
                syncDurationFromTimes(e.target.value, endLocal);
              }}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="session-end" className="text-xs font-medium text-muted-foreground">
              End Time
            </label>
            <Input
              id="session-end"
              type="datetime-local"
              value={endLocal}
              onChange={(e) => {
                setEndLocal(e.target.value);
                syncDurationFromTimes(startLocal, e.target.value);
              }}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="session-duration" className="text-xs font-medium text-muted-foreground">
              Duration (minutes)
            </label>
            <Input
              id="session-duration"
              type="number"
              min={1}
              max={STUDY_SESSION_MAX_MINUTES}
              value={durationMinutes}
              onChange={(e) => {
                setDurationMinutes(e.target.value);
              }}
            />
          </div>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label htmlFor="session-date" className="text-xs font-medium text-muted-foreground">
              Session Date ({userTimezone})
            </label>
            <Input
              id="session-date"
              type="date"
              value={sessionDate}
              onChange={(e) => {
                setSessionDate(e.target.value);
              }}
            />
          </div>
          <div className="space-y-1">
            <label htmlFor="session-duration" className="text-xs font-medium text-muted-foreground">
              Duration (minutes, max {String(STUDY_SESSION_MAX_MINUTES)})
            </label>
            <Input
              id="session-duration"
              type="number"
              min={1}
              max={STUDY_SESSION_MAX_MINUTES}
              value={durationMinutes}
              onChange={(e) => {
                setDurationMinutes(e.target.value);
              }}
            />
          </div>
        </div>
      )}

      <div className="space-y-1">
        <label htmlFor="session-notes" className="text-xs font-medium text-muted-foreground">
          Session Notes
        </label>
        <textarea
          id="session-notes"
          rows={3}
          maxLength={4000}
          value={notes}
          placeholder="What concepts, labs, or papers did you cover?"
          onChange={(e) => {
            setNotes(e.target.value);
          }}
          className="flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-ring"
        />
      </div>

      {formError ? (
        <p role="alert" className="text-xs text-destructive">
          {formError}
        </p>
      ) : null}

      <div className="flex flex-wrap justify-end gap-2">
        {onCancel ? (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
        <Button type="submit" size="sm" disabled={submitting}>
          {submitting ? "Saving..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}
