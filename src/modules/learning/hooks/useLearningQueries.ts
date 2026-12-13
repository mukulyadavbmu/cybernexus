import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isSupabaseConfigured } from "@/lib/supabase";
import { useAuth } from "@/modules/auth/hooks/useAuth";
import type {
  BookmarkInput,
  LearningEstimateInput,
  LearningGoalInput,
  LearningPlanInput,
  LearningTargetInput,
  StudySessionInput,
  UserNoteInput,
} from "@/modules/learning/schemas/learning.schemas";
import {
  learningService,
  type StudySessionFilter,
} from "@/modules/learning/services/learningService";
import type {
  BookmarkEntityType,
  LearningPriority,
  LearningTargetStatus,
  UserProgressStatus,
} from "@/modules/learning/types/learning.types";

export const learningKeys = {
  all: ["learning"] as const,
  dashboard: () => [...learningKeys.all, "dashboard"] as const,
  plans: () => [...learningKeys.all, "plans"] as const,
  planTargets: (planId: string) => [...learningKeys.all, "plan-targets", planId] as const,
  prerequisites: (conceptId: string) => [...learningKeys.all, "prerequisites", conceptId] as const,
  sessions: (filter: StudySessionFilter) => [...learningKeys.all, "sessions", filter] as const,
  activeTimer: () => [...learningKeys.all, "active-timer"] as const,
  goals: () => [...learningKeys.all, "goals"] as const,
  notes: () => [...learningKeys.all, "notes"] as const,
  bookmarks: (entityType?: BookmarkEntityType) =>
    [...learningKeys.all, "bookmarks", entityType ?? "all"] as const,
};

function useCanQueryPersonalLearning(): boolean {
  const configured = isSupabaseConfigured();
  const { status } = useAuth();
  return configured && status === "authenticated";
}

export function useLearningDashboardQuery() {
  const enabled = useCanQueryPersonalLearning();
  return useQuery({
    queryKey: learningKeys.dashboard(),
    queryFn: () => learningService.getDashboardSummary(),
    enabled,
  });
}

export function useLearningPlansQuery() {
  const enabled = useCanQueryPersonalLearning();
  return useQuery({
    queryKey: learningKeys.plans(),
    queryFn: () => learningService.listPlanSummaries(),
    enabled,
  });
}

export function usePlanTargetsQuery(planId: string | undefined) {
  const enabled = useCanQueryPersonalLearning();
  return useQuery({
    queryKey: learningKeys.planTargets(planId ?? ""),
    queryFn: () => learningService.listPlanTargets(planId ?? ""),
    enabled: enabled && Boolean(planId),
  });
}

export function useConceptPrerequisitesQuery(conceptId: string | undefined) {
  const enabled = useCanQueryPersonalLearning();
  return useQuery({
    queryKey: learningKeys.prerequisites(conceptId ?? ""),
    queryFn: () => learningService.checkConceptPrerequisites(conceptId ?? ""),
    enabled: enabled && Boolean(conceptId),
  });
}

export function useStudySessionsQuery(filter: StudySessionFilter = {}) {
  const enabled = useCanQueryPersonalLearning();
  return useQuery({
    queryKey: learningKeys.sessions(filter),
    queryFn: () => learningService.listStudySessions(filter),
    enabled,
  });
}

export function useActiveTimerQuery() {
  const enabled = useCanQueryPersonalLearning();
  return useQuery({
    queryKey: learningKeys.activeTimer(),
    queryFn: () => learningService.getActiveTimer(),
    enabled,
  });
}

export function useLearningGoalsQuery() {
  const enabled = useCanQueryPersonalLearning();
  return useQuery({
    queryKey: learningKeys.goals(),
    queryFn: () => learningService.listGoalsEvaluated(),
    enabled,
  });
}

export function useUserNotesQuery() {
  const enabled = useCanQueryPersonalLearning();
  return useQuery({
    queryKey: learningKeys.notes(),
    queryFn: () => learningService.listNotes(),
    enabled,
  });
}

export function useUserBookmarksQuery(entityType?: BookmarkEntityType) {
  const enabled = useCanQueryPersonalLearning();
  return useQuery({
    queryKey: learningKeys.bookmarks(entityType),
    queryFn: () => learningService.listBookmarks(entityType),
    enabled,
  });
}

export function useUpdateProfileTimezoneMutation() {
  const queryClient = useQueryClient();
  const { refreshAccount } = useAuth();
  return useMutation({
    mutationFn: (timezone: string) => learningService.updateProfileTimezone(timezone),
    onSuccess: async () => {
      await refreshAccount();
      await queryClient.invalidateQueries({ queryKey: learningKeys.all });
    },
  });
}

export function useLearningPlanMutations() {
  const queryClient = useQueryClient();
  const invalidateAll = async () => {
    await queryClient.invalidateQueries({ queryKey: learningKeys.all });
  };

  return {
    createPlan: useMutation({
      mutationFn: (input: LearningPlanInput) => learningService.createPlan(input),
      onSuccess: invalidateAll,
    }),
    updatePlan: useMutation({
      mutationFn: ({ planId, input }: { planId: string; input: Partial<LearningPlanInput> }) =>
        learningService.updatePlan(planId, input),
      onSuccess: invalidateAll,
    }),
    deletePlan: useMutation({
      mutationFn: (planId: string) => learningService.deletePlan(planId),
      onSuccess: invalidateAll,
    }),
  };
}

export function useLearningTargetMutations(planId?: string) {
  const queryClient = useQueryClient();
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: learningKeys.all });
    if (planId) {
      await queryClient.invalidateQueries({ queryKey: learningKeys.planTargets(planId) });
    }
  };

  return {
    addTarget: useMutation({
      mutationFn: (input: LearningTargetInput) => learningService.addTargetToPlan(input),
      onSuccess: invalidate,
    }),
    updateTarget: useMutation({
      mutationFn: ({
        targetId,
        updates,
      }: {
        targetId: string;
        updates: {
          status?: LearningTargetStatus;
          priority?: LearningPriority;
          estimatedMinutes?: number | null;
          targetDate?: string | null;
          notes?: string;
        };
      }) => learningService.updateTarget(targetId, updates),
      onSuccess: invalidate,
    }),
    deleteTarget: useMutation({
      mutationFn: (targetId: string) => learningService.deleteTarget(targetId),
      onSuccess: invalidate,
    }),
    reorderTargets: useMutation({
      mutationFn: ({ targetPlanId, targetIds }: { targetPlanId: string; targetIds: string[] }) =>
        learningService.reorderPlanTargets(targetPlanId, targetIds),
      onSuccess: invalidate,
    }),
    upsertEstimate: useMutation({
      mutationFn: (input: LearningEstimateInput) => learningService.upsertConceptEstimate(input),
      onSuccess: invalidate,
    }),
    upsertProgress: useMutation({
      mutationFn: ({ conceptId, status }: { conceptId: string; status: UserProgressStatus }) =>
        learningService.upsertConceptProgress(conceptId, status),
      onSuccess: invalidate,
    }),
  };
}

export function useStudySessionMutations() {
  const queryClient = useQueryClient();
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: learningKeys.all });
  };

  return {
    createSession: useMutation({
      mutationFn: (input: StudySessionInput) => learningService.createStudySession(input),
      onSuccess: invalidate,
    }),
    updateSession: useMutation({
      mutationFn: ({ sessionId, input }: { sessionId: string; input: StudySessionInput }) =>
        learningService.updateStudySession(sessionId, input),
      onSuccess: invalidate,
    }),
    deleteSession: useMutation({
      mutationFn: (sessionId: string) => learningService.deleteStudySession(sessionId),
      onSuccess: invalidate,
    }),
    startTimer: useMutation({
      mutationFn: (params: {
        conceptId: string;
        planId?: string | null;
        targetId?: string | null;
        notes?: string;
      }) => learningService.startActiveTimer(params),
      onSuccess: invalidate,
    }),
    discardTimer: useMutation({
      mutationFn: () => learningService.discardActiveTimer(),
      onSuccess: invalidate,
    }),
  };
}

export function useLearningGoalMutations() {
  const queryClient = useQueryClient();
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: learningKeys.all });
  };

  return {
    createGoal: useMutation({
      mutationFn: (input: LearningGoalInput) => learningService.createGoal(input),
      onSuccess: invalidate,
    }),
    updateGoal: useMutation({
      mutationFn: ({ goalId, updates }: { goalId: string; updates: Partial<LearningGoalInput> }) =>
        learningService.updateGoal(goalId, updates),
      onSuccess: invalidate,
    }),
    deleteGoal: useMutation({
      mutationFn: (goalId: string) => learningService.deleteGoal(goalId),
      onSuccess: invalidate,
    }),
  };
}

export function useUserNoteMutations() {
  const queryClient = useQueryClient();
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: learningKeys.notes() });
  };

  return {
    createNote: useMutation({
      mutationFn: (input: UserNoteInput) => learningService.createNote(input),
      onSuccess: invalidate,
    }),
    updateNote: useMutation({
      mutationFn: ({ noteId, input }: { noteId: string; input: UserNoteInput }) =>
        learningService.updateNote(noteId, input),
      onSuccess: invalidate,
    }),
    deleteNote: useMutation({
      mutationFn: (noteId: string) => learningService.deleteNote(noteId),
      onSuccess: invalidate,
    }),
  };
}

export function useBookmarkMutations() {
  const queryClient = useQueryClient();
  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: [...learningKeys.all, "bookmarks"] });
  };

  return {
    addBookmark: useMutation({
      mutationFn: (input: BookmarkInput) => learningService.addBookmark(input),
      onSuccess: invalidate,
    }),
    removeByEntity: useMutation({
      mutationFn: ({
        entityType,
        entityId,
      }: {
        entityType: BookmarkEntityType;
        entityId: string;
      }) => learningService.removeBookmarkByEntity(entityType, entityId),
      onSuccess: invalidate,
    }),
    removeById: useMutation({
      mutationFn: (bookmarkId: string) => learningService.removeBookmarkById(bookmarkId),
      onSuccess: invalidate,
    }),
  };
}
