import type { LearningForecastResult } from "@/modules/learning/types/learning.types";

const FORECAST_MIN_ACTIVE_DAYS_28D = 2;
const FORECAST_MIN_SESSION_COUNT_28D = 2;
const FORECAST_MIN_MINUTES_28D = 60;

export function roundToOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

export function roundToTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

export function minutesToHours(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return 0;
  }
  return roundToTwoDecimals(minutes / 60);
}

export function formatStudyMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) {
    return "0m";
  }
  const whole = Math.round(minutes);
  const hours = Math.floor(whole / 60);
  const mins = whole % 60;
  if (hours === 0) {
    return `${String(mins)}m`;
  }
  if (mins === 0) {
    return `${String(hours)}h`;
  }
  return `${String(hours)}h ${String(mins)}m`;
}

/**
 * Independent time-based completion percentage (`actual / planned * 100`).
 * Returns `null` when planned minutes <= 0 so callers never divide by zero or invent percentages.
 */
export function calculateTimeProgressPct(
  actualMinutes: number,
  plannedMinutes: number
): number | null {
  if (!Number.isFinite(plannedMinutes) || plannedMinutes <= 0) {
    return null;
  }
  if (!Number.isFinite(actualMinutes) || actualMinutes < 0) {
    return 0;
  }
  return roundToOneDecimal((actualMinutes / plannedMinutes) * 100);
}

/**
 * Independent topic completion percentage (`completed / total * 100`).
 * Returns `null` when planned topic count <= 0.
 */
export function calculateTopicCompletionPct(
  completedTopics: number,
  plannedTopics: number
): number | null {
  if (!Number.isFinite(plannedTopics) || plannedTopics <= 0) {
    return null;
  }
  if (!Number.isFinite(completedTopics) || completedTopics < 0) {
    return 0;
  }
  return roundToOneDecimal((completedTopics / plannedTopics) * 100);
}

/**
 * Formats an instant into YYYY-MM-DD using the user's configured IANA timezone.
 */
export function getLocalDateString(date: Date, timeZone: string): string {
  const safeTz = timeZone.trim() || "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: safeTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);

    const year = parts.find((p) => p.type === "year")?.value ?? "1970";
    const month = parts.find((p) => p.type === "month")?.value ?? "01";
    const day = parts.find((p) => p.type === "day")?.value ?? "01";
    return `${year}-${month}-${day}`;
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatInstantInUserTimezone(
  isoTimestamp: string,
  timeZone: string,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: "medium",
    timeStyle: "short",
  }
): string {
  const parsed = new Date(isoTimestamp);
  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }
  try {
    return new Intl.DateTimeFormat(undefined, {
      ...options,
      timeZone: timeZone.trim() || "UTC",
    }).format(parsed);
  } catch {
    return parsed.toLocaleString();
  }
}

export function addCalendarDays(isoDate: string, deltaDays: number): string {
  const parts = isoDate.split("-").map((v) => Number.parseInt(v, 10));
  const year = parts[0] ?? 1970;
  const month = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  const utc = new Date(Date.UTC(year, month, day + deltaDays));
  return utc.toISOString().slice(0, 10);
}

export function diffCalendarDays(startIsoDate: string, endIsoDate: string): number {
  const s = Date.parse(`${startIsoDate}T00:00:00Z`);
  const e = Date.parse(`${endIsoDate}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e)) {
    return 0;
  }
  return Math.round((e - s) / 86_400_000);
}

/**
 * Returns ISO Monday..Sunday local week boundaries matching PostgreSQL `date_trunc('week', ...)`.
 */
export function getLocalIsoWeekRange(localTodayIso: string): {
  startDate: string;
  endDate: string;
} {
  const parts = localTodayIso.split("-").map((v) => Number.parseInt(v, 10));
  const utc = new Date(Date.UTC(parts[0] ?? 1970, (parts[1] ?? 1) - 1, parts[2] ?? 1));
  const dow = utc.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  const offsetFromMonday = dow === 0 ? -6 : 1 - dow;
  const startDate = addCalendarDays(localTodayIso, offsetFromMonday);
  return {
    startDate,
    endDate: addCalendarDays(startDate, 6),
  };
}

/**
 * Returns local calendar month start..end YYYY-MM-DD bounds.
 */
export function getLocalCalendarMonthRange(localTodayIso: string): {
  startDate: string;
  endDate: string;
} {
  const parts = localTodayIso.split("-").map((v) => Number.parseInt(v, 10));
  const year = parts[0] ?? 1970;
  const monthIndex = (parts[1] ?? 1) - 1;
  const first = new Date(Date.UTC(year, monthIndex, 1)).toISOString().slice(0, 10);
  const last = new Date(Date.UTC(year, monthIndex + 1, 0)).toISOString().slice(0, 10);
  return { startDate: first, endDate: last };
}

export interface ForecastInputs {
  remainingMinutes: number;
  totalPlannedMinutes: number;
  trailing28dMinutes: number;
  trailing28dActiveDays: number;
  trailing28dSessionCount: number;
  localToday: string;
  targetDate?: string | null;
  activeWeeklyGoalHours?: number | null;
}

/**
 * Computes conservative, explicitly labelled estimated completion forecasts.
 * Never fabricates a completion date when estimates are missing or recent history is insufficient
 * (< 2 distinct study days, < 2 sessions, or < 60 study minutes in the trailing 28 local days).
 */
export function computeLearningForecast(input: ForecastInputs): LearningForecastResult {
  const remainingEstimatedHours = minutesToHours(Math.max(0, input.remainingMinutes));
  const goalWeeklyCapacityHours =
    input.activeWeeklyGoalHours && input.activeWeeklyGoalHours > 0
      ? roundToTwoDecimals(input.activeWeeklyGoalHours)
      : null;

  let requiredWeeklyHoursForTargetDate: number | null = null;
  if (input.targetDate && remainingEstimatedHours > 0) {
    const daysUntilTarget = diffCalendarDays(input.localToday, input.targetDate);
    const weeksUntilTarget = Math.max(1 / 7, daysUntilTarget / 7);
    requiredWeeklyHoursForTargetDate = roundToTwoDecimals(
      remainingEstimatedHours / weeksUntilTarget
    );
  }

  const exceedsAvailableGoalCapacity =
    requiredWeeklyHoursForTargetDate !== null && goalWeeklyCapacityHours !== null
      ? requiredWeeklyHoursForTargetDate > goalWeeklyCapacityHours
      : null;

  if (input.totalPlannedMinutes <= 0 && input.remainingMinutes <= 0) {
    return {
      status: "no_estimates",
      label: "Estimate Unavailable",
      explanation:
        "Add time estimates to planned concepts or plans before a completion forecast can be calculated.",
      remainingEstimatedHours: 0,
      recentWeeklyPaceHours: null,
      goalWeeklyCapacityHours,
      estimatedRemainingWeeks: null,
      forecastCompletionDate: null,
      goalOnlyProjectedDate: null,
      exceedsTargetDeadline: null,
      exceedsAvailableGoalCapacity: null,
      requiredWeeklyHoursForTargetDate: null,
    };
  }

  if (input.remainingMinutes <= 0 && input.totalPlannedMinutes > 0) {
    return {
      status: "complete",
      label: "Estimated Work Complete",
      explanation: "Remaining estimated study time across non-archived work is zero.",
      remainingEstimatedHours: 0,
      recentWeeklyPaceHours:
        input.trailing28dMinutes > 0 ? roundToTwoDecimals(input.trailing28dMinutes / 60 / 4) : null,
      goalWeeklyCapacityHours,
      estimatedRemainingWeeks: 0,
      forecastCompletionDate: null,
      goalOnlyProjectedDate: null,
      exceedsTargetDeadline: false,
      exceedsAvailableGoalCapacity: false,
      requiredWeeklyHoursForTargetDate: 0,
    };
  }

  const goalOnlyProjectedDate =
    goalWeeklyCapacityHours && goalWeeklyCapacityHours > 0
      ? addCalendarDays(
          input.localToday,
          Math.ceil((remainingEstimatedHours / goalWeeklyCapacityHours) * 7)
        )
      : null;

  const hasSufficientHistory =
    input.trailing28dActiveDays >= FORECAST_MIN_ACTIVE_DAYS_28D &&
    input.trailing28dSessionCount >= FORECAST_MIN_SESSION_COUNT_28D &&
    input.trailing28dMinutes >= FORECAST_MIN_MINUTES_28D;

  if (!hasSufficientHistory) {
    return {
      status: "insufficient_history",
      label: "Reliable Forecast Unavailable",
      explanation: `At least ${String(FORECAST_MIN_SESSION_COUNT_28D)} study sessions across ${String(FORECAST_MIN_ACTIVE_DAYS_28D)} distinct days and ${String(FORECAST_MIN_MINUTES_28D)} minutes within the last 28 days are required before projecting a completion date.`,
      remainingEstimatedHours,
      recentWeeklyPaceHours: null,
      goalWeeklyCapacityHours,
      estimatedRemainingWeeks: null,
      forecastCompletionDate: null,
      goalOnlyProjectedDate,
      exceedsTargetDeadline: null,
      exceedsAvailableGoalCapacity,
      requiredWeeklyHoursForTargetDate,
    };
  }

  const recentWeeklyPaceHours = roundToTwoDecimals(input.trailing28dMinutes / 60 / 4);
  if (recentWeeklyPaceHours <= 0) {
    return {
      status: "insufficient_history",
      label: "Reliable Forecast Unavailable",
      explanation: "Recent trailing 28-day study pace is zero.",
      remainingEstimatedHours,
      recentWeeklyPaceHours: 0,
      goalWeeklyCapacityHours,
      estimatedRemainingWeeks: null,
      forecastCompletionDate: null,
      goalOnlyProjectedDate,
      exceedsTargetDeadline: null,
      exceedsAvailableGoalCapacity,
      requiredWeeklyHoursForTargetDate,
    };
  }

  const estimatedRemainingWeeks = roundToTwoDecimals(
    remainingEstimatedHours / recentWeeklyPaceHours
  );
  const projectedDays = Math.max(1, Math.ceil(estimatedRemainingWeeks * 7));
  const forecastCompletionDate = addCalendarDays(input.localToday, projectedDays);
  const exceedsTargetDeadline = input.targetDate ? forecastCompletionDate > input.targetDate : null;

  return {
    status: "reliable",
    label: "Estimated Completion Forecast (Not a Guarantee)",
    explanation: `Projected from ${String(remainingEstimatedHours)}h remaining divided by trailing 28-day study pace (${String(recentWeeklyPaceHours)}h/week).`,
    remainingEstimatedHours,
    recentWeeklyPaceHours,
    goalWeeklyCapacityHours,
    estimatedRemainingWeeks,
    forecastCompletionDate,
    goalOnlyProjectedDate,
    exceedsTargetDeadline,
    exceedsAvailableGoalCapacity,
    requiredWeeklyHoursForTargetDate,
  };
}
