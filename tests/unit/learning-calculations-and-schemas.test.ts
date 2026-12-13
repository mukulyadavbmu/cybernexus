import { describe, expect, it, vi } from "vitest";
import type { TypedSupabaseClient } from "@/lib/supabase";
import {
  bookmarkInputSchema,
  learningGoalInputSchema,
  learningPlanInputSchema,
  normalizeNoteTags,
  profileTimezoneSchema,
  studySessionInputSchema,
  userNoteInputSchema,
} from "@/modules/learning/schemas/learning.schemas";
import { createLearningService } from "@/modules/learning/services/learningService";
import {
  calculateTimeProgressPct,
  calculateTopicCompletionPct,
  computeLearningForecast,
  formatStudyMinutes,
  getLocalCalendarMonthRange,
  getLocalDateString,
  getLocalIsoWeekRange,
} from "@/modules/learning/utilities/learningCalculations";

describe("Learning calculations, timezone boundaries, and forecast guards", () => {
  it("guards zero denominators cleanly without NaN or Infinity", () => {
    expect(calculateTimeProgressPct(0, 0)).toBeNull();
    expect(calculateTimeProgressPct(120, 0)).toBeNull();
    expect(calculateTimeProgressPct(90, 120)).toBe(75);
    expect(calculateTimeProgressPct(180, 120)).toBe(150);

    expect(calculateTopicCompletionPct(0, 0)).toBeNull();
    expect(calculateTopicCompletionPct(3, 4)).toBe(75);
    expect(formatStudyMinutes(135)).toBe("2h 15m");
  });

  it("handles DST and local IANA timezone week/month boundaries without UTC leakage", () => {
    // 2026-03-08 23:15 America/New_York (EDT, after spring-forward) = 2026-03-09 03:15 UTC
    const dstInstant = new Date("2026-03-09T03:15:00.000Z");
    const nyDate = getLocalDateString(dstInstant, "America/New_York");
    const utcDate = getLocalDateString(dstInstant, "UTC");

    expect(nyDate).toBe("2026-03-08");
    expect(utcDate).toBe("2026-03-09");
    expect(getLocalIsoWeekRange(nyDate)).toEqual({
      startDate: "2026-03-02",
      endDate: "2026-03-08",
    });
    expect(getLocalCalendarMonthRange("2026-02-15")).toEqual({
      startDate: "2026-02-01",
      endDate: "2026-02-28",
    });
  });

  it("refuses to fabricate completion forecasts when estimates or history are insufficient", () => {
    const noEstimates = computeLearningForecast({
      remainingMinutes: 0,
      totalPlannedMinutes: 0,
      trailing28dMinutes: 300,
      trailing28dActiveDays: 4,
      trailing28dSessionCount: 4,
      localToday: "2026-07-06",
    });
    expect(noEstimates.status).toBe("no_estimates");
    expect(noEstimates.forecastCompletionDate).toBeNull();

    const insufficient = computeLearningForecast({
      remainingMinutes: 600,
      totalPlannedMinutes: 660,
      trailing28dMinutes: 60,
      trailing28dActiveDays: 1,
      trailing28dSessionCount: 1,
      localToday: "2026-07-06",
      activeWeeklyGoalHours: 5,
    });
    expect(insufficient.status).toBe("insufficient_history");
    expect(insufficient.forecastCompletionDate).toBeNull();
    expect(insufficient.goalOnlyProjectedDate).toBe("2026-07-20");

    const reliable = computeLearningForecast({
      remainingMinutes: 600, // 10h remaining
      totalPlannedMinutes: 900,
      trailing28dMinutes: 1200, // 20h over 4 weeks = 5h/week
      trailing28dActiveDays: 5,
      trailing28dSessionCount: 6,
      localToday: "2026-07-06",
      targetDate: "2026-07-14",
      activeWeeklyGoalHours: 5,
    });
    expect(reliable.status).toBe("reliable");
    expect(reliable.recentWeeklyPaceHours).toBe(5);
    expect(reliable.estimatedRemainingWeeks).toBe(2);
    expect(reliable.forecastCompletionDate).toBe("2026-07-20");
    expect(reliable.exceedsTargetDeadline).toBe(true);
    expect(reliable.exceedsAvailableGoalCapacity).toBe(true);
  });
});

describe("Learning Zod validation schemas", () => {
  it("validates plan dates, session duration & timestamp spans, goals, notes, and timezones", () => {
    expect(
      learningPlanInputSchema.safeParse({
        title: "Network Security",
        startDate: "2026-08-10",
        targetDate: "2026-08-01",
      }).success
    ).toBe(false);

    expect(
      studySessionInputSchema.safeParse({
        conceptId: "11111111-1111-4111-8111-111111111111",
        sessionDate: "2026-07-06",
        durationMinutes: 0,
      }).success
    ).toBe(false);

    expect(
      studySessionInputSchema.safeParse({
        conceptId: "11111111-1111-4111-8111-111111111111",
        sessionDate: "2026-07-06",
        startedAt: "2026-07-06T10:00:00Z",
        endedAt: "2026-07-06T10:20:00Z",
        durationMinutes: 90,
      }).success
    ).toBe(false);

    expect(
      studySessionInputSchema.safeParse({
        conceptId: "11111111-1111-4111-8111-111111111111",
        sessionDate: "2026-07-06",
        startedAt: "2026-07-06T10:00:00Z",
        endedAt: "2026-07-06T10:45:00Z",
        durationMinutes: 45,
      }).success
    ).toBe(true);

    expect(
      learningGoalInputSchema.safeParse({
        title: "Weekly Hours",
        periodType: "weekly",
        goalType: "study_time",
        targetValue: 0,
        startDate: "2026-07-06",
        endDate: "2026-07-12",
      }).success
    ).toBe(false);

    expect(normalizeNoteTags([" TLS ", "rfc", "tls", ""])).toEqual(["tls", "rfc"]);
    expect(
      userNoteInputSchema.safeParse({
        title: "Concept Note",
        bodyMarkdown: "# Heading",
        associationType: "concept",
        associationId: null,
      }).success
    ).toBe(false);

    expect(
      bookmarkInputSchema.safeParse({
        entityType: "concept",
        entityId: "11111111-1111-4111-8111-111111111111",
      }).success
    ).toBe(true);

    expect(profileTimezoneSchema.safeParse({ timezone: "America/New_York" }).success).toBe(true);
    expect(profileTimezoneSchema.safeParse({ timezone: "Invalid/Zone_123" }).success).toBe(false);
  });

  it("maps PostgreSQL overlap and unique-constraint errors cleanly in learningService", async () => {
    const mockClient = {
      from: vi.fn().mockReturnValue({
        insert: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            single: vi.fn().mockResolvedValue({
              data: null,
              error: { message: "Overlapping timed study session exists for this interval." },
            }),
          }),
        }),
      }),
    } as unknown as TypedSupabaseClient;

    const svc = createLearningService(() => mockClient);
    await expect(
      svc.createStudySession({
        conceptId: "11111111-1111-4111-8111-111111111111",
        planId: null,
        targetId: null,
        sessionDate: "2026-07-06",
        startedAt: "2026-07-06T10:00:00Z",
        endedAt: "2026-07-06T11:00:00Z",
        durationMinutes: 60,
        notes: "",
      })
    ).rejects.toThrow(/overlaps an existing logged session/i);
  });
});
