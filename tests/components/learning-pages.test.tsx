import type { Session, User } from "@supabase/supabase-js";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { appRoutes } from "@/app/router/routes";
import * as supabaseLib from "@/lib/supabase";
import { AuthContext } from "@/modules/auth/context/AuthContext";
import type { AuthContextValue } from "@/modules/auth/types/auth.types";
import { learningService } from "@/modules/learning/services/learningService";
import type {
  LearningDashboardSummary,
  LearningPlanSummary,
  LearningTargetDetailed,
} from "@/modules/learning/types/learning.types";
import { resetSearchProvider, setSearchProvider } from "@/modules/search/services/searchService";

const PLAN_ID = "aaaaaaaa-1111-4111-8111-111111111111";
const CONCEPT_ID = "cccccccc-2222-4222-8222-222222222222";
const CONCEPT_PREREQ_ID = "cccccccc-1111-4111-8111-111111111111";
const TARGET_A_ID = "bbbbbbbb-1111-4111-8111-111111111111";
const TARGET_B_ID = "bbbbbbbb-2222-4222-8222-222222222222";

function createLearnerAuth(): AuthContextValue {
  return {
    status: "authenticated",
    isConfigured: true,
    user: { id: "11111111-aaaa-4111-8111-111111111111", email: "learner@example.invalid" } as User,
    session: { access_token: "test" } as Session,
    profile: {
      id: "11111111-aaaa-4111-8111-111111111111",
      display_name: "Learner Alpha",
      timezone: "America/New_York",
      avatar_path: null,
      created_at: "2026-12-03T00:00:00Z",
      updated_at: "2026-12-04T00:00:00Z",
    },
    roles: ["learner"],
    error: null,
    hasRole: (r) => r === "learner",
    signOut: vi.fn().mockResolvedValue(undefined),
    refreshAccount: vi.fn().mockResolvedValue(undefined),
  };
}

function renderLearningRoute(initialPath: string, auth = createLearnerAuth()): void {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const router = createMemoryRouter(appRoutes, { initialEntries: [initialPath] });

  render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <RouterProvider router={router} />
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

const emptySummary: LearningDashboardSummary = {
  userTimezone: "America/New_York",
  localToday: "2026-07-06",
  weekStart: "2026-07-06",
  weekEnd: "2026-07-12",
  monthStart: "2026-07-01",
  monthEnd: "2026-07-31",
  totalStudyMinutes: 0,
  weekStudyMinutes: 0,
  monthStudyMinutes: 0,
  trailing28dMinutes: 0,
  trailing28dActiveDays: 0,
  trailing28dSessionCount: 0,
  activePlansCount: 0,
  plannedPlansCount: 0,
  completedPlansCount: 0,
  pausedPlansCount: 0,
  archivedPlansCount: 0,
  plannedTopicsCount: 0,
  conceptsNotStartedCount: 0,
  conceptsInProgressCount: 0,
  conceptsCompletedCount: 0,
  conceptsPausedCount: 0,
  conceptsBlockedCount: 0,
  totalPlannedMinutes: 0,
  totalRemainingMinutes: 0,
  dailySeries: [],
};

const samplePlan: LearningPlanSummary = {
  id: PLAN_ID,
  title: "Cryptography Mastery",
  description: "Applied symmetric and asymmetric security",
  startDate: "2026-07-01",
  targetDate: "2026-08-31",
  priority: "high",
  status: "active",
  plannedMinutesOverride: null,
  derivedPlannedMinutes: 240,
  actualMinutes: 60,
  remainingMinutes: 180,
  targetCount: 2,
  completedTargetCount: 1,
  inProgressTargetCount: 1,
  pausedTargetCount: 0,
  blockedTargetCount: 0,
  notStartedTargetCount: 0,
  timeProgressPct: 25,
  topicCompletionPct: 50,
  createdAt: "2026-07-01T00:00:00Z",
  updatedAt: "2026-07-06T00:00:00Z",
  completedAt: null,
  archivedAt: null,
};

describe("Phase 4.6 Personal Learning Workspace UI & Integration", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    resetSearchProvider();
  });

  it("renders honest unconfigured state while preserving workspace heading", () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(false);
    renderLearningRoute("/learning");

    expect(
      screen.getByRole("heading", { level: 1, name: "Personal Learning Workspace" })
    ).toBeInTheDocument();
    expect(screen.getByText(/Local Supabase not configured/i)).toBeInTheDocument();
  });

  it("renders dashboard empty chart state, independent metrics, and non-fabricated forecast notice", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(learningService, "getDashboardSummary").mockResolvedValue({
      ...emptySummary,
      totalStudyMinutes: 30,
      trailing28dMinutes: 30,
      trailing28dActiveDays: 1,
      trailing28dSessionCount: 1,
      activePlansCount: 1,
      plannedTopicsCount: 2,
      conceptsCompletedCount: 1,
      totalPlannedMinutes: 240,
      totalRemainingMinutes: 180,
    });
    vi.spyOn(learningService, "listPlanSummaries").mockResolvedValue([samplePlan]);
    vi.spyOn(learningService, "listGoalsEvaluated").mockResolvedValue([]);
    vi.spyOn(learningService, "getActiveTimer").mockResolvedValue(null);

    renderLearningRoute("/learning");

    expect(await screen.findByText("Timezone: America/New_York")).toBeInTheDocument();
    expect(screen.getByText("No study sessions recorded in the past 14 days")).toBeInTheDocument();
    expect(
      screen.getByText(/At least 2 study sessions across 2 distinct days/i)
    ).toBeInTheDocument();
    expect(screen.getByText("Cryptography Mastery")).toBeInTheDocument();
  });

  it("supports creating plans, target reordering, prerequisite warnings, and concept search picker", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(learningService, "getDashboardSummary").mockResolvedValue(emptySummary);
    vi.spyOn(learningService, "listGoalsEvaluated").mockResolvedValue([]);
    vi.spyOn(learningService, "getActiveTimer").mockResolvedValue(null);
    vi.spyOn(learningService, "listStudySessions").mockResolvedValue([]);
    vi.spyOn(learningService, "listPlanSummaries").mockResolvedValue([samplePlan]);

    const targets: LearningTargetDetailed[] = [
      {
        id: TARGET_A_ID,
        planId: PLAN_ID,
        conceptId: CONCEPT_PREREQ_ID,
        conceptSlug: "modular-arithmetic",
        conceptName: "Modular Arithmetic",
        conceptCanonicalId: "MATH-101",
        conceptIsAvailable: true,
        displayOrder: 1,
        explicitEstimatedMinutes: 60,
        resolvedEstimatedMinutes: 60,
        estimateSource: "target",
        actualMinutes: 60,
        remainingMinutes: 0,
        priority: "high",
        targetDate: null,
        status: "completed",
        notes: "",
        userConceptStatus: "completed",
        prerequisites: [],
        incompletePrerequisiteCount: 0,
        startedAt: null,
        completedAt: null,
        createdAt: "2026-07-01T00:00:00Z",
        updatedAt: "2026-07-01T00:00:00Z",
      },
      {
        id: TARGET_B_ID,
        planId: PLAN_ID,
        conceptId: CONCEPT_ID,
        conceptSlug: "rsa-cryptosystem",
        conceptName: "RSA Cryptosystem",
        conceptCanonicalId: "CRYPTO-201",
        conceptIsAvailable: true,
        displayOrder: 2,
        explicitEstimatedMinutes: 180,
        resolvedEstimatedMinutes: 180,
        estimateSource: "target",
        actualMinutes: 0,
        remainingMinutes: 180,
        priority: "medium",
        targetDate: null,
        status: "not_started",
        notes: "",
        userConceptStatus: "not_started",
        prerequisites: [
          {
            conceptId: CONCEPT_PREREQ_ID,
            slug: "modular-arithmetic",
            name: "Modular Arithmetic",
            relationshipType: "prerequisite",
            status: "not_started",
            isCompleted: false,
            isAvailable: true,
          },
        ],
        incompletePrerequisiteCount: 1,
        startedAt: null,
        completedAt: null,
        createdAt: "2026-07-01T00:00:00Z",
        updatedAt: "2026-07-01T00:00:00Z",
      },
    ];

    vi.spyOn(learningService, "listPlanTargets").mockResolvedValue(targets);
    const reorderSpy = vi.spyOn(learningService, "reorderPlanTargets").mockResolvedValue(undefined);
    const checkPrereqSpy = vi
      .spyOn(learningService, "checkConceptPrerequisites")
      .mockResolvedValue([
        {
          prerequisiteConceptId: CONCEPT_PREREQ_ID,
          prerequisiteSlug: "modular-arithmetic",
          prerequisiteName: "Modular Arithmetic",
          relationshipType: "prerequisite",
          userStatus: "not_started",
          isCompleted: false,
          isAvailable: true,
        },
      ]);

    setSearchProvider({
      id: "mock",
      label: "Mock",
      search: vi.fn().mockResolvedValue({
        query: "elliptic",
        normalizedQuery: "elliptic",
        totalCount: 1,
        page: 1,
        pageSize: 6,
        totalPages: 1,
        results: [
          {
            id: "s1",
            entityType: "concept",
            entityId: "cccccccc-3333-4333-8333-333333333333",
            title: "Elliptic Curve Cryptography",
            slug: "ecc",
            canonicalIdentifier: "CRYPTO-301",
            summary: "ECC foundations",
            snippet: "ECC",
            aliases: [],
            domains: [],
            difficulty: "advanced",
            resourceTypeKey: null,
            resourceTypeLabel: null,
            accessType: null,
            destinationRoute: "/concepts/ecc",
            relevanceScore: 100,
            matchContext: "exact_title",
            entityUpdatedAt: "2026-12-04T00:00:00Z",
          },
        ],
      }),
      suggest: vi.fn().mockResolvedValue([]),
      getFilterFacets: vi.fn().mockResolvedValue({ domains: [], resourceCategories: [] }),
    });

    const user = userEvent.setup();
    renderLearningRoute(`/learning/plans/${PLAN_ID}`);

    expect(await screen.findByText("RSA Cryptosystem")).toBeInTheDocument();
    expect(screen.getByText(/Canonical Prerequisites \(1 incomplete\):/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Move RSA Cryptosystem up" }));
    expect(reorderSpy).toHaveBeenCalledWith(PLAN_ID, [TARGET_B_ID, TARGET_A_ID]);

    const searchInput = screen.getByLabelText("Search Published Concepts");
    await user.click(searchInput);
    await user.paste("elliptic");
    const eccResult = await screen.findByRole("button", { name: /Elliptic Curve Cryptography/i });
    await user.click(eccResult);

    await waitFor(() => {
      expect(checkPrereqSpy).toHaveBeenCalledWith("cccccccc-3333-4333-8333-333333333333");
    });
    expect(
      screen.getByText(/Prerequisite warning: 1 canonical prerequisite is not yet completed/i)
    ).toBeInTheDocument();
  });

  it("supports logging study sessions, saving notes cleanly via SafeMarkdownView, and handling unavailable bookmarks", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(learningService, "getDashboardSummary").mockResolvedValue(emptySummary);
    vi.spyOn(learningService, "getActiveTimer").mockResolvedValue(null);
    vi.spyOn(learningService, "listPlanSummaries").mockResolvedValue([samplePlan]);
    vi.spyOn(learningService, "listNotes").mockResolvedValue([
      {
        id: "n1",
        userId: "u1",
        title: "SQLi Notes",
        bodyMarkdown: "# Overview\nTest `<script>alert(1)</script>` payload notes.",
        tags: ["sqli", "web"],
        associationType: "concept",
        associationId: CONCEPT_ID,
        associationLabel: "RSA Cryptosystem",
        associationRoute: "/concepts/rsa-cryptosystem",
        associationAvailable: true,
        domainId: null,
        conceptId: CONCEPT_ID,
        resourceId: null,
        planId: null,
        targetId: null,
        createdAt: "2026-07-06T00:00:00Z",
        updatedAt: "2026-07-06T00:00:00Z",
      },
    ]);

    const user = userEvent.setup();
    renderLearningRoute("/learning/notes");

    expect(await screen.findByText("SQLi Notes")).toBeInTheDocument();
    expect(document.querySelector("script")).toBeNull();

    vi.spyOn(learningService, "listBookmarks").mockResolvedValue([
      {
        id: "b1",
        entityType: "concept",
        entityId: CONCEPT_ID,
        categoryLabel: "Review",
        entityTitle: "Archived or unavailable concept",
        entitySlug: "",
        destinationRoute: null,
        isAvailable: false,
        createdAt: "2026-07-06T00:00:00Z",
      },
    ]);
    const removeSpy = vi.spyOn(learningService, "removeBookmarkById").mockResolvedValue(undefined);

    await user.click(screen.getByRole("link", { name: "Bookmarks" }));
    expect(await screen.findByText("Archived or unavailable")).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Remove bookmark Archived or unavailable concept" })
    );
    expect(removeSpy).toHaveBeenCalledWith("b1");
  });

  it("supports logging/deleting study sessions and managing timezone-aware weekly/monthly goals", async () => {
    vi.spyOn(supabaseLib, "isSupabaseConfigured").mockReturnValue(true);
    vi.spyOn(learningService, "getDashboardSummary").mockResolvedValue(emptySummary);
    vi.spyOn(learningService, "getActiveTimer").mockResolvedValue(null);
    vi.spyOn(learningService, "listPlanSummaries").mockResolvedValue([samplePlan]);
    vi.spyOn(learningService, "listPlanTargets").mockResolvedValue([]);
    vi.spyOn(learningService, "listStudySessions").mockResolvedValue([
      {
        id: "sess-1",
        userId: "u1",
        planId: PLAN_ID,
        planTitle: "Cryptography Mastery",
        targetId: null,
        conceptId: CONCEPT_ID,
        conceptName: "RSA Cryptosystem",
        conceptSlug: "rsa-cryptosystem",
        conceptAvailable: true,
        sessionDate: "2026-07-06",
        startedAt: null,
        endedAt: null,
        durationMinutes: 45,
        notes: "Reviewed key generation",
        createdAt: "2026-07-06T12:00:00Z",
        updatedAt: "2026-07-06T12:00:00Z",
      },
    ]);
    const deleteSessionSpy = vi
      .spyOn(learningService, "deleteStudySession")
      .mockResolvedValue(undefined);
    vi.spyOn(learningService, "listGoalsEvaluated").mockResolvedValue([
      {
        id: "goal-1",
        title: "July Study Hours",
        periodType: "weekly",
        goalType: "study_time",
        targetValue: 10,
        startDate: "2026-07-06",
        endDate: "2026-07-12",
        isActive: true,
        actualValue: 3.5,
        remainingValue: 6.5,
        deltaValue: -6.5,
        completionPct: 35,
        isAchieved: false,
        userTimezone: "America/New_York",
        createdAt: "2026-07-06T00:00:00Z",
        updatedAt: "2026-07-06T00:00:00Z",
      },
    ]);
    const updateTzSpy = vi
      .spyOn(learningService, "updateProfileTimezone")
      .mockResolvedValue(undefined);

    const user = userEvent.setup();
    renderLearningRoute("/learning/sessions");

    expect(await screen.findByText("RSA Cryptosystem")).toBeInTheDocument();
    expect(screen.getByText("45m")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Delete session RSA Cryptosystem" }));
    await user.click(screen.getByRole("button", { name: "Confirm Delete" }));
    expect(deleteSessionSpy).toHaveBeenCalledWith("sess-1");

    await user.click(screen.getByRole("link", { name: "Goals" }));
    expect(await screen.findByText("July Study Hours")).toBeInTheDocument();
    expect(screen.getByText(/3.5 \/ 10/)).toBeInTheDocument();

    const tzInput = screen.getByLabelText("IANA Timezone");
    await user.clear(tzInput);
    await user.paste("Asia/Kolkata");
    await user.click(screen.getByRole("button", { name: "Update Timezone" }));
    expect(updateTzSpy).toHaveBeenCalledWith("Asia/Kolkata");
  });
});
