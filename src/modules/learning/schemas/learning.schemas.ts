import { z } from "zod";

export const LEARNING_PLAN_STATUS_VALUES = [
  "planned",
  "active",
  "paused",
  "completed",
  "archived",
] as const;

export const LEARNING_PRIORITY_VALUES = ["low", "medium", "high", "critical"] as const;

export const LEARNING_TARGET_STATUS_VALUES = [
  "not_started",
  "in_progress",
  "completed",
  "paused",
  "blocked",
] as const;

export const USER_PROGRESS_STATUS_VALUES = [
  "not_started",
  "in_progress",
  "completed",
  "paused",
] as const;

export const LEARNING_GOAL_PERIOD_VALUES = ["weekly", "monthly"] as const;

export const LEARNING_GOAL_TYPE_VALUES = [
  "study_time",
  "concept_completion",
  "study_days",
  "plan_completion",
] as const;

export const BOOKMARK_ENTITY_TYPE_VALUES = ["domain", "concept", "resource"] as const;

export const NOTE_ASSOCIATION_TYPE_VALUES = [
  "none",
  "domain",
  "concept",
  "resource",
  "plan",
  "target",
] as const;

export const STUDY_SESSION_MAX_MINUTES = 720;

const dateStringRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalDateSchema = z
  .string()
  .trim()
  .nullish()
  .transform((val) => (val && val.length > 0 ? val : null))
  .refine((val) => val === null || dateStringRegex.test(val), {
    error: "Use YYYY-MM-DD date format.",
  });

const optionalPositiveMinutesSchema = z
  .number()
  .int()
  .min(0, { error: "Minutes cannot be negative." })
  .max(100_000, { error: "Estimated minutes must be 100,000 or fewer." })
  .nullish()
  .transform((val) => val ?? null);

export const learningPlanInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, { error: "Plan title must be at least 2 characters." })
      .max(160, { error: "Plan title must be 160 characters or fewer." }),
    description: z.string().trim().max(4000).default(""),
    startDate: optionalDateSchema.default(null),
    targetDate: optionalDateSchema.default(null),
    priority: z.enum(LEARNING_PRIORITY_VALUES).default("medium"),
    status: z.enum(LEARNING_PLAN_STATUS_VALUES).default("planned"),
    plannedMinutes: z
      .number()
      .int()
      .min(0)
      .max(1_000_000)
      .nullish()
      .transform((val) => val ?? null),
  })
  .refine((data) => !data.startDate || !data.targetDate || data.targetDate >= data.startDate, {
    path: ["targetDate"],
    error: "Target completion date must be on or after the start date.",
  });

export const learningTargetInputSchema = z.object({
  planId: z.uuid({ error: "Select a valid learning plan." }),
  conceptId: z.uuid({ error: "Select a valid published concept." }),
  estimatedMinutes: optionalPositiveMinutesSchema.default(null),
  priority: z.enum(LEARNING_PRIORITY_VALUES).default("medium"),
  targetDate: optionalDateSchema.default(null),
  status: z.enum(LEARNING_TARGET_STATUS_VALUES).default("not_started"),
  notes: z.string().trim().max(2000).default(""),
});

export const studySessionInputSchema = z
  .object({
    conceptId: z.uuid({ error: "Select the canonical concept studied." }),
    planId: z
      .uuid({ error: "Select a valid learning plan." })
      .nullish()
      .transform((val) => val ?? null),
    targetId: z
      .uuid({ error: "Select a valid learning target." })
      .nullish()
      .transform((val) => val ?? null),
    sessionDate: z
      .string()
      .trim()
      .regex(dateStringRegex, { error: "Session date must use YYYY-MM-DD format." }),
    startedAt: z
      .string()
      .trim()
      .nullish()
      .transform((val) => (val && val.length > 0 ? val : null)),
    endedAt: z
      .string()
      .trim()
      .nullish()
      .transform((val) => (val && val.length > 0 ? val : null)),
    durationMinutes: z
      .number()
      .int({ error: "Duration must be a whole number of minutes." })
      .min(1, { error: "Duration must be at least 1 minute." })
      .max(STUDY_SESSION_MAX_MINUTES, {
        error: `A single session cannot exceed ${String(STUDY_SESSION_MAX_MINUTES)} minutes (12 hours).`,
      }),
    notes: z.string().trim().max(4000).default(""),
  })
  .superRefine((data, ctx) => {
    const hasStart = data.startedAt !== null;
    const hasEnd = data.endedAt !== null;
    if (hasStart !== hasEnd) {
      ctx.addIssue({
        code: "custom",
        path: [hasStart ? "endedAt" : "startedAt"],
        message:
          "Provide both start and end timestamps, or leave both blank for duration-only logs.",
      });
      return;
    }

    if (data.startedAt && data.endedAt) {
      const startMs = Date.parse(data.startedAt);
      const endMs = Date.parse(data.endedAt);
      if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
        ctx.addIssue({
          code: "custom",
          path: ["startedAt"],
          message: "Start and end timestamps must be valid ISO date-time values.",
        });
        return;
      }
      if (endMs <= startMs) {
        ctx.addIssue({
          code: "custom",
          path: ["endedAt"],
          message: "End time must be strictly after start time.",
        });
        return;
      }
      const elapsedMinutes = Math.round((endMs - startMs) / 60_000);
      if (elapsedMinutes < 1 || elapsedMinutes > STUDY_SESSION_MAX_MINUTES) {
        ctx.addIssue({
          code: "custom",
          path: ["endedAt"],
          message: `Timed interval must be between 1 and ${String(STUDY_SESSION_MAX_MINUTES)} minutes.`,
        });
        return;
      }
      if (Math.abs(data.durationMinutes - elapsedMinutes) > 1) {
        ctx.addIssue({
          code: "custom",
          path: ["durationMinutes"],
          message: `Duration (${String(data.durationMinutes)}m) must match elapsed time (${String(elapsedMinutes)}m).`,
        });
      }
    }
  });

export const learningGoalInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(2, { error: "Goal title must be at least 2 characters." })
      .max(160, { error: "Goal title must be 160 characters or fewer." }),
    periodType: z.enum(LEARNING_GOAL_PERIOD_VALUES),
    goalType: z.enum(LEARNING_GOAL_TYPE_VALUES),
    targetValue: z
      .number({ error: "Target value must be numeric." })
      .positive({ error: "Target value must be greater than zero." })
      .max(10_000, { error: "Target value cannot exceed 10,000." }),
    startDate: z
      .string()
      .trim()
      .regex(dateStringRegex, { error: "Start date must use YYYY-MM-DD format." }),
    endDate: z
      .string()
      .trim()
      .regex(dateStringRegex, { error: "End date must use YYYY-MM-DD format." }),
    isActive: z.boolean().default(true),
  })
  .refine((data) => data.endDate >= data.startDate, {
    path: ["endDate"],
    error: "Goal end date must be on or after the start date.",
  });

export const learningEstimateInputSchema = z.object({
  conceptId: z.uuid({ error: "Valid concept ID is required." }),
  estimatedMinutes: z
    .number()
    .int()
    .min(0, { error: "Estimate cannot be negative." })
    .max(100_000, { error: "Estimate must be 100,000 minutes or fewer." }),
});

export function normalizeNoteTags(rawTags: readonly string[]): string[] {
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const tag of rawTags) {
    const normalized = tag.trim().toLowerCase();
    if (normalized.length > 0 && normalized.length <= 40 && !seen.has(normalized)) {
      seen.add(normalized);
      clean.push(normalized);
    }
    if (clean.length >= 15) {
      break;
    }
  }
  return clean;
}

export const userNoteInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, { error: "Note title is required." })
      .max(200, { error: "Note title must be 200 characters or fewer." }),
    bodyMarkdown: z.string().max(50_000, { error: "Note body cannot exceed 50,000 characters." }),
    tags: z.array(z.string()).default([]).transform(normalizeNoteTags),
    associationType: z.enum(NOTE_ASSOCIATION_TYPE_VALUES).default("none"),
    associationId: z
      .uuid({ error: "Select a valid associated entity." })
      .nullish()
      .transform((val) => val ?? null),
  })
  .refine((data) => data.associationType === "none" || data.associationId !== null, {
    path: ["associationId"],
    error: "Select the specific item to link with this note.",
  });

export const bookmarkInputSchema = z.object({
  entityType: z.enum(BOOKMARK_ENTITY_TYPE_VALUES),
  entityId: z.uuid({ error: "Valid entity ID is required." }),
  categoryLabel: z.string().trim().max(64).default(""),
});

export function isSupportedIanaTimezone(tz: string): boolean {
  const trimmed = tz.trim();
  if (trimmed.length === 0 || trimmed.length > 100) {
    return false;
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: trimmed });
    return true;
  } catch {
    return false;
  }
}

export const profileTimezoneSchema = z.object({
  timezone: z
    .string()
    .trim()
    .min(1, { error: "Timezone is required." })
    .max(100)
    .refine(isSupportedIanaTimezone, {
      error: "Select a valid IANA timezone identifier (e.g. UTC or America/New_York).",
    }),
});

export type LearningPlanInput = z.infer<typeof learningPlanInputSchema>;
export type LearningTargetInput = z.infer<typeof learningTargetInputSchema>;
export type StudySessionInput = z.infer<typeof studySessionInputSchema>;
export type LearningGoalInput = z.infer<typeof learningGoalInputSchema>;
export type LearningEstimateInput = z.infer<typeof learningEstimateInputSchema>;
export type UserNoteInput = z.infer<typeof userNoteInputSchema>;
export type BookmarkInput = z.infer<typeof bookmarkInputSchema>;
