import { AlertTriangle, CalendarCheck2, Clock } from "lucide-react";
import type { LearningForecastResult } from "@/modules/learning/types/learning.types";
import { Badge } from "@/shared/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/components/ui/card";

export interface ForecastSummaryCardProps {
  forecast: LearningForecastResult;
  title?: string;
  targetDate?: string | null;
}

/**
 * Displays completion forecast projections strictly labeled as estimates rather than guarantees.
 * Guards insufficient history cleanly and warns when planned workload exceeds weekly capacity.
 */
export function ForecastSummaryCard({
  forecast,
  title = "Completion Forecast (Estimate Only)",
  targetDate,
}: ForecastSummaryCardProps): React.JSX.Element {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarCheck2 className="h-4 w-4 text-primary" aria-hidden="true" />
            <span>{title}</span>
          </CardTitle>
          <Badge variant={forecast.status === "reliable" ? "default" : "outline"}>
            {forecast.status === "reliable"
              ? "Estimated Pace Projection"
              : forecast.status === "complete"
                ? "Complete"
                : "Estimate Not Guaranteed"}
          </Badge>
        </div>
        <CardDescription>{forecast.explanation}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-3 text-sm">
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-md border border-border bg-background/50 p-3">
            <dt className="text-xs text-muted-foreground">Remaining Estimated Effort</dt>
            <dd className="mt-1 font-semibold text-foreground">
              {String(forecast.remainingEstimatedHours)}h
            </dd>
          </div>

          <div className="rounded-md border border-border bg-background/50 p-3">
            <dt className="text-xs text-muted-foreground">Recent 28-Day Pace</dt>
            <dd className="mt-1 font-semibold text-foreground">
              {forecast.recentWeeklyPaceHours !== null
                ? `${String(forecast.recentWeeklyPaceHours)}h / week`
                : "Insufficient history"}
            </dd>
          </div>

          <div className="rounded-md border border-border bg-background/50 p-3">
            <dt className="text-xs text-muted-foreground">Estimated Remaining Weeks</dt>
            <dd className="mt-1 font-semibold text-foreground">
              {forecast.estimatedRemainingWeeks !== null
                ? `${String(forecast.estimatedRemainingWeeks)} weeks`
                : "Unavailable"}
            </dd>
          </div>

          <div className="rounded-md border border-border bg-background/50 p-3">
            <dt className="text-xs text-muted-foreground">Projected Date (Estimate)</dt>
            <dd className="mt-1 font-semibold text-foreground">
              {forecast.forecastCompletionDate ?? "Not available"}
            </dd>
          </div>
        </dl>

        {forecast.status === "insufficient_history" && forecast.goalOnlyProjectedDate ? (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Goal-only reference at {String(forecast.goalWeeklyCapacityHours)}h/week:{" "}
              <strong>{forecast.goalOnlyProjectedDate}</strong> (awaiting session history to form a
              reliable pace forecast).
            </span>
          </p>
        ) : null}

        {forecast.exceedsAvailableGoalCapacity && forecast.requiredWeeklyHoursForTargetDate ? (
          <div
            role="note"
            className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            <span>
              Planned workload ({String(forecast.requiredWeeklyHoursForTargetDate)}h/week needed
              {targetDate ? ` by ${targetDate}` : ""}) exceeds your active weekly study-hour goal (
              {String(forecast.goalWeeklyCapacityHours)}h/week). Consider adjusting estimates,
              target dates, or weekly goals.
            </span>
          </div>
        ) : null}

        {forecast.exceedsTargetDeadline && targetDate && forecast.forecastCompletionDate ? (
          <div
            role="note"
            className="flex items-start gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-foreground"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
            <span>
              At your recent study pace, estimated completion ({forecast.forecastCompletionDate})
              falls after your planned target date ({targetDate}).
            </span>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
