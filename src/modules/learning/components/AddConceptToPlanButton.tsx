import { AlertTriangle, ListPlus } from "lucide-react";
import { useState } from "react";
import { Link, useLocation } from "react-router";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import {
  useConceptPrerequisitesQuery,
  useLearningPlanMutations,
  useLearningPlansQuery,
  useLearningTargetMutations,
} from "@/modules/learning/hooks/useLearningQueries";
import { LEARNING_PRIORITY_VALUES } from "@/modules/learning/schemas/learning.schemas";
import type { LearningPriority } from "@/modules/learning/types/learning.types";
import { Badge } from "@/shared/components/ui/badge";
import { Button } from "@/shared/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import { Input } from "@/shared/components/ui/input";
import { ROUTES } from "@/shared/constants/navigation";

export interface AddConceptToPlanButtonProps {
  conceptId: string;
  conceptName: string;
  defaultEstimatedMinutes?: number | null;
}

/**
 * Allows learners on a canonical ConceptDetailPage to add the concept directly to an existing
 * or new learning plan, displaying non-blocking warnings when canonical prerequisites are incomplete.
 */
export function AddConceptToPlanButton({
  conceptId,
  conceptName,
  defaultEstimatedMinutes = null,
}: AddConceptToPlanButtonProps): React.JSX.Element {
  const configured = isSupabaseConfigured();
  const { status } = useAuth();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  const plansQuery = useLearningPlansQuery();
  const prereqQuery = useConceptPrerequisitesQuery(open ? conceptId : undefined);
  const { createPlan } = useLearningPlanMutations();
  const { addTarget } = useLearningTargetMutations();

  const [mode, setMode] = useState<"existing" | "new">("existing");
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [newPlanTitle, setNewPlanTitle] = useState("");
  const [estimatedMinutes, setEstimatedMinutes] = useState(
    defaultEstimatedMinutes !== null ? String(defaultEstimatedMinutes) : ""
  );
  const [priority, setPriority] = useState<LearningPriority>("medium");
  const [notes, setNotes] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  if (!configured) {
    return <></>;
  }

  if (status !== "authenticated") {
    return (
      <Button variant="outline" size="sm" asChild>
        <Link to={`${ROUTES.LOGIN}?redirect=${encodeURIComponent(location.pathname)}`}>
          <ListPlus className="h-4 w-4" aria-hidden="true" />
          Sign in to Add to Plan
        </Link>
      </Button>
    );
  }

  const availablePlans = (plansQuery.data ?? []).filter((p) => p.status !== "archived");
  const effectivePlanId = selectedPlanId || (availablePlans[0]?.id ?? "");
  const incompletePrereqs = (prereqQuery.data ?? []).filter((p) => !p.isCompleted);

  const handleSubmit = async (event: React.SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const parsedEst =
      estimatedMinutes.trim().length > 0 ? Number.parseInt(estimatedMinutes, 10) : null;
    if (parsedEst !== null && (!Number.isFinite(parsedEst) || parsedEst < 0)) {
      setErrorMessage("Estimated minutes must be zero or a positive integer.");
      return;
    }

    try {
      let targetPlanId = effectivePlanId;
      if (mode === "new" || availablePlans.length === 0) {
        const cleanTitle = newPlanTitle.trim();
        if (cleanTitle.length < 2) {
          setErrorMessage("Enter a new learning plan title (at least 2 characters).");
          return;
        }
        const created = await createPlan.mutateAsync({
          title: cleanTitle,
          description: "",
          startDate: null,
          targetDate: null,
          priority,
          status: "active",
          plannedMinutes: null,
        });
        targetPlanId = created.id;
      } else if (!targetPlanId) {
        setErrorMessage("Select a learning plan.");
        return;
      }

      await addTarget.mutateAsync({
        planId: targetPlanId,
        conceptId,
        estimatedMinutes: parsedEst,
        priority,
        targetDate: null,
        status: "not_started",
        notes,
      });

      setSuccessMessage(`Added "${conceptName}" to your learning plan.`);
      setNewPlanTitle("");
      setNotes("");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Unable to add concept to plan.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="default" size="sm">
          <ListPlus className="h-4 w-4" aria-hidden="true" />
          Add to Learning Plan
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Concept to Learning Plan</DialogTitle>
          <DialogDescription>
            Schedule <strong>{conceptName}</strong> inside a personal study plan.
          </DialogDescription>
        </DialogHeader>

        {incompletePrereqs.length > 0 ? (
          <div
            role="note"
            className="space-y-1 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
          >
            <div className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
              <span>Incomplete prerequisites detected (non-blocking)</span>
            </div>
            <ul className="list-disc pl-5 text-muted-foreground">
              {incompletePrereqs.map((pre) => (
                <li key={pre.prerequisiteConceptId}>
                  {pre.prerequisiteName}{" "}
                  <Badge variant="outline" className="ml-1 text-[10px]">
                    {pre.userStatus}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-4"
        >
          {availablePlans.length > 0 ? (
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={mode === "existing" ? "default" : "outline"}
                onClick={() => {
                  setMode("existing");
                }}
              >
                Existing Plan
              </Button>
              <Button
                type="button"
                size="sm"
                variant={mode === "new" ? "default" : "outline"}
                onClick={() => {
                  setMode("new");
                }}
              >
                New Plan
              </Button>
            </div>
          ) : null}

          {mode === "existing" && availablePlans.length > 0 ? (
            <div className="space-y-1">
              <label
                htmlFor="add-to-plan-select"
                className="text-xs font-medium text-muted-foreground"
              >
                Target Learning Plan
              </label>
              <select
                id="add-to-plan-select"
                value={effectivePlanId}
                onChange={(e) => {
                  setSelectedPlanId(e.target.value);
                }}
                className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm text-foreground"
              >
                {availablePlans.map((plan) => (
                  <option key={plan.id} value={plan.id}>
                    {plan.title} ({plan.status})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-1">
              <label htmlFor="new-plan-title" className="text-xs font-medium text-muted-foreground">
                New Learning Plan Title
              </label>
              <Input
                id="new-plan-title"
                value={newPlanTitle}
                placeholder="e.g. Web Application Security Mastery"
                onChange={(e) => {
                  setNewPlanTitle(e.target.value);
                }}
              />
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="target-est-mins"
                className="text-xs font-medium text-muted-foreground"
              >
                Estimated Minutes (Optional)
              </label>
              <Input
                id="target-est-mins"
                type="number"
                min={0}
                max={100_000}
                value={estimatedMinutes}
                placeholder="Default from concept"
                onChange={(e) => {
                  setEstimatedMinutes(e.target.value);
                }}
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="target-priority"
                className="text-xs font-medium text-muted-foreground"
              >
                Priority
              </label>
              <select
                id="target-priority"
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
          </div>

          <div className="space-y-1">
            <label
              htmlFor="target-notes-input"
              className="text-xs font-medium text-muted-foreground"
            >
              Study Notes / Focus (Optional)
            </label>
            <Input
              id="target-notes-input"
              value={notes}
              maxLength={2000}
              placeholder="Specific labs or subsections to prioritize..."
              onChange={(e) => {
                setNotes(e.target.value);
              }}
            />
          </div>

          {errorMessage ? (
            <p role="alert" className="text-xs text-destructive">
              {errorMessage}
            </p>
          ) : null}

          {successMessage ? (
            <p role="status" className="text-xs text-emerald-500">
              {successMessage}{" "}
              <Link to={ROUTES.LEARNING_PLANS} className="underline">
                View Learning Plans
              </Link>
            </p>
          ) : null}

          <DialogFooter>
            <Button type="submit" size="sm" disabled={createPlan.isPending || addTarget.isPending}>
              {createPlan.isPending || addTarget.isPending ? "Saving..." : "Add Target"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
