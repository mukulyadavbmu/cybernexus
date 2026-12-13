import type { TablesUpdate } from "@/lib/supabase/database.types";
import { requireSupabaseClient, type Json, type TypedSupabaseClient } from "@/lib/supabase";
import {
  bookmarkInputSchema,
  learningEstimateInputSchema,
  learningGoalInputSchema,
  learningPlanInputSchema,
  learningTargetInputSchema,
  profileTimezoneSchema,
  studySessionInputSchema,
  userNoteInputSchema,
  type BookmarkInput,
  type LearningEstimateInput,
  type LearningGoalInput,
  type LearningPlanInput,
  type LearningTargetInput,
  type StudySessionInput,
  type UserNoteInput,
} from "@/modules/learning/schemas/learning.schemas";
import type {
  ActiveStudyTimerWithDetails,
  BookmarkEntityType,
  ConceptPrerequisiteCheck,
  DailyStudyPoint,
  EstimateSource,
  LearningDashboardSummary,
  LearningGoalEvaluation,
  LearningGoalPeriod,
  LearningGoalType,
  LearningPlanStatus,
  LearningPlanSummary,
  LearningPriority,
  LearningTargetDetailed,
  LearningTargetStatus,
  NoteAssociationType,
  StudySessionWithDetails,
  TargetPrerequisiteInfo,
  UserBookmarkItem,
  UserNoteWithEntity,
  UserProgressStatus,
} from "@/modules/learning/types/learning.types";
import { ROUTES } from "@/shared/constants/navigation";

function asNullableString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asNullableNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function asNumber(value: unknown, fallback = 0): number {
  return asNullableNumber(value) ?? fallback;
}

function parseDailySeries(raw: Json): DailyStudyPoint[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const points: DailyStudyPoint[] = [];
  for (const item of raw) {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const rec = item as Record<string, Json | undefined>;
      if (typeof rec.date === "string") {
        points.push({
          date: rec.date,
          minutes: asNumber(rec.minutes, 0),
        });
      }
    }
  }
  return points;
}

function parsePrerequisites(raw: Json): TargetPrerequisiteInfo[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  const items: TargetPrerequisiteInfo[] = [];
  for (const item of raw) {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const rec = item as Record<string, Json | undefined>;
      if (typeof rec.conceptId === "string" && typeof rec.name === "string") {
        items.push({
          conceptId: rec.conceptId,
          slug: asString(rec.slug),
          name: rec.name,
          relationshipType: asString(rec.relationshipType, "prerequisite"),
          status: parseUserProgressStatus(asString(rec.status, "not_started")),
          isCompleted: Boolean(rec.isCompleted),
          isAvailable: Boolean(rec.isAvailable),
        });
      }
    }
  }
  return items;
}

function parsePlanStatus(raw: string): LearningPlanStatus {
  if (
    raw === "planned" ||
    raw === "active" ||
    raw === "paused" ||
    raw === "completed" ||
    raw === "archived"
  ) {
    return raw;
  }
  return "planned";
}

function parsePriority(raw: string): LearningPriority {
  if (raw === "low" || raw === "medium" || raw === "high" || raw === "critical") {
    return raw;
  }
  return "medium";
}

function parseTargetStatus(raw: string): LearningTargetStatus {
  if (
    raw === "not_started" ||
    raw === "in_progress" ||
    raw === "completed" ||
    raw === "paused" ||
    raw === "blocked"
  ) {
    return raw;
  }
  return "not_started";
}

function parseUserProgressStatus(raw: string): UserProgressStatus {
  if (raw === "not_started" || raw === "in_progress" || raw === "completed" || raw === "paused") {
    return raw;
  }
  return "not_started";
}

function parseEstimateSource(raw: string): EstimateSource {
  if (
    raw === "target" ||
    raw === "user_estimate" ||
    raw === "concept_default" ||
    raw === "unestimated"
  ) {
    return raw;
  }
  return "unestimated";
}

function parseGoalPeriod(raw: string): LearningGoalPeriod {
  return raw === "monthly" ? "monthly" : "weekly";
}

function parseGoalType(raw: string): LearningGoalType {
  if (
    raw === "study_time" ||
    raw === "concept_completion" ||
    raw === "study_days" ||
    raw === "plan_completion"
  ) {
    return raw;
  }
  return "study_time";
}

function parseBookmarkEntityType(raw: string): BookmarkEntityType {
  if (raw === "domain" || raw === "resource") {
    return raw;
  }
  return "concept";
}

function mapLearningError(message: string, fallback: string): Error {
  const lower = message.toLowerCase();
  if (
    lower.includes("learning_targets_plan_concept_unique") ||
    (lower.includes("duplicate key") && lower.includes("learning_targets"))
  ) {
    return new Error("This concept is already part of the selected learning plan.");
  }
  if (
    lower.includes("bookmarks_unique_user_entity") ||
    (lower.includes("duplicate key") && lower.includes("bookmarks"))
  ) {
    return new Error("This item is already saved in your bookmarks.");
  }
  if (lower.includes("active_study_timers") && lower.includes("duplicate key")) {
    return new Error(
      "Another study timer is already active. Stop or cancel it before starting a new timer."
    );
  }
  if (lower.includes("overlapping timed study session")) {
    return new Error(
      "This timed study interval overlaps an existing logged session. Adjust start/end timestamps to prevent double counting."
    );
  }
  if (lower.includes("invalid iana timezone")) {
    return new Error("Select a valid IANA timezone identifier (such as UTC or America/New_York).");
  }
  if (
    lower.includes("42501") ||
    lower.includes("permission denied") ||
    lower.includes("access denied")
  ) {
    return new Error(
      "Access denied: personal learning data belongs strictly to the owning account."
    );
  }
  return new Error(message.length > 0 ? message : fallback);
}

async function requireAuthenticatedUserId(client: TypedSupabaseClient): Promise<string> {
  const { data, error } = await client.auth.getUser();
  if (error) {
    throw new Error("Sign in to manage personal learning records.");
  }
  return data.user.id;
}

function extractConceptSummary(value: unknown): { id: string; name: string; slug: string } | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const rec = value as Record<string, unknown>;
  if (typeof rec.id === "string" && typeof rec.name === "string" && typeof rec.slug === "string") {
    return { id: rec.id, name: rec.name, slug: rec.slug };
  }
  return null;
}

function extractPlanTitle(value: unknown): string | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }
  const rec = value as Record<string, unknown>;
  return typeof rec.title === "string" ? rec.title : null;
}

export interface StudySessionFilter {
  planId?: string;
  conceptId?: string;
  fromDate?: string;
  toDate?: string;
  limit?: number;
}

export interface LearningService {
  updateProfileTimezone: (timezone: string) => Promise<void>;
  getDashboardSummary: () => Promise<LearningDashboardSummary>;
  listPlanSummaries: () => Promise<LearningPlanSummary[]>;
  createPlan: (input: LearningPlanInput) => Promise<{ id: string }>;
  updatePlan: (planId: string, input: Partial<LearningPlanInput>) => Promise<void>;
  deletePlan: (planId: string) => Promise<void>;
  listPlanTargets: (planId: string) => Promise<LearningTargetDetailed[]>;
  checkConceptPrerequisites: (conceptId: string) => Promise<ConceptPrerequisiteCheck[]>;
  addTargetToPlan: (input: LearningTargetInput) => Promise<{ id: string }>;
  updateTarget: (
    targetId: string,
    updates: {
      status?: LearningTargetStatus;
      priority?: LearningPriority;
      estimatedMinutes?: number | null;
      targetDate?: string | null;
      notes?: string;
    }
  ) => Promise<void>;
  deleteTarget: (targetId: string) => Promise<void>;
  reorderPlanTargets: (planId: string, targetIds: string[]) => Promise<void>;
  upsertConceptEstimate: (input: LearningEstimateInput) => Promise<void>;
  upsertConceptProgress: (conceptId: string, status: UserProgressStatus) => Promise<void>;
  listStudySessions: (filter?: StudySessionFilter) => Promise<StudySessionWithDetails[]>;
  createStudySession: (input: StudySessionInput) => Promise<{ id: string }>;
  updateStudySession: (sessionId: string, input: StudySessionInput) => Promise<void>;
  deleteStudySession: (sessionId: string) => Promise<void>;
  getActiveTimer: () => Promise<ActiveStudyTimerWithDetails | null>;
  startActiveTimer: (params: {
    conceptId: string;
    planId?: string | null;
    targetId?: string | null;
    notes?: string;
  }) => Promise<void>;
  discardActiveTimer: () => Promise<void>;
  listGoalsEvaluated: () => Promise<LearningGoalEvaluation[]>;
  createGoal: (input: LearningGoalInput) => Promise<{ id: string }>;
  updateGoal: (goalId: string, updates: Partial<LearningGoalInput>) => Promise<void>;
  deleteGoal: (goalId: string) => Promise<void>;
  listNotes: () => Promise<UserNoteWithEntity[]>;
  createNote: (input: UserNoteInput) => Promise<{ id: string }>;
  updateNote: (noteId: string, input: UserNoteInput) => Promise<void>;
  deleteNote: (noteId: string) => Promise<void>;
  listBookmarks: (entityType?: BookmarkEntityType) => Promise<UserBookmarkItem[]>;
  addBookmark: (input: BookmarkInput) => Promise<{ id: string }>;
  removeBookmarkByEntity: (entityType: BookmarkEntityType, entityId: string) => Promise<void>;
  removeBookmarkById: (bookmarkId: string) => Promise<void>;
}

function toNoteEntityColumns(
  associationType: NoteAssociationType,
  associationId: string | null
): {
  domain_id: string | null;
  concept_id: string | null;
  resource_id: string | null;
  plan_id: string | null;
  target_id: string | null;
} {
  return {
    domain_id: associationType === "domain" ? associationId : null,
    concept_id: associationType === "concept" ? associationId : null,
    resource_id: associationType === "resource" ? associationId : null,
    plan_id: associationType === "plan" ? associationId : null,
    target_id: associationType === "target" ? associationId : null,
  };
}

export function createLearningService(
  getClient: () => TypedSupabaseClient = requireSupabaseClient
): LearningService {
  return {
    async updateProfileTimezone(timezone: string): Promise<void> {
      const parsed = profileTimezoneSchema.safeParse({ timezone });
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid timezone.");
      }
      const client = getClient();
      const userId = await requireAuthenticatedUserId(client);
      const { error } = await client
        .from("profiles")
        .update({ timezone: parsed.data.timezone })
        .eq("id", userId);
      if (error) {
        throw mapLearningError(error.message, "Failed to update timezone.");
      }
    },

    async getDashboardSummary(): Promise<LearningDashboardSummary> {
      const client = getClient();
      const { data, error } = await client.rpc("get_learning_dashboard_summary");
      if (error) {
        throw mapLearningError(error.message, "Failed to load learning dashboard summary.");
      }

      const row = data[0];
      if (!row) {
        return {
          userTimezone: "UTC",
          localToday: new Date().toISOString().slice(0, 10),
          weekStart: new Date().toISOString().slice(0, 10),
          weekEnd: new Date().toISOString().slice(0, 10),
          monthStart: new Date().toISOString().slice(0, 10),
          monthEnd: new Date().toISOString().slice(0, 10),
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
      }

      return {
        userTimezone: asString(row.user_timezone, "UTC"),
        localToday: asString(row.local_today),
        weekStart: asString(row.week_start),
        weekEnd: asString(row.week_end),
        monthStart: asString(row.month_start),
        monthEnd: asString(row.month_end),
        totalStudyMinutes: asNumber(row.total_study_minutes),
        weekStudyMinutes: asNumber(row.week_study_minutes),
        monthStudyMinutes: asNumber(row.month_study_minutes),
        trailing28dMinutes: asNumber(row.trailing_28d_minutes),
        trailing28dActiveDays: asNumber(row.trailing_28d_active_days),
        trailing28dSessionCount: asNumber(row.trailing_28d_session_count),
        activePlansCount: asNumber(row.active_plans_count),
        plannedPlansCount: asNumber(row.planned_plans_count),
        completedPlansCount: asNumber(row.completed_plans_count),
        pausedPlansCount: asNumber(row.paused_plans_count),
        archivedPlansCount: asNumber(row.archived_plans_count),
        plannedTopicsCount: asNumber(row.planned_topics_count),
        conceptsNotStartedCount: asNumber(row.concepts_not_started_count),
        conceptsInProgressCount: asNumber(row.concepts_in_progress_count),
        conceptsCompletedCount: asNumber(row.concepts_completed_count),
        conceptsPausedCount: asNumber(row.concepts_paused_count),
        conceptsBlockedCount: asNumber(row.concepts_blocked_count),
        totalPlannedMinutes: asNumber(row.total_planned_minutes),
        totalRemainingMinutes: asNumber(row.total_remaining_minutes),
        dailySeries: parseDailySeries(row.daily_series),
      };
    },

    async listPlanSummaries(): Promise<LearningPlanSummary[]> {
      const client = getClient();
      const { data, error } = await client.rpc("list_learning_plan_summaries");
      if (error) {
        throw mapLearningError(error.message, "Failed to load learning plans.");
      }

      return data.map((row) => ({
        id: row.id,
        title: asString(row.title),
        description: asString(row.description),
        startDate: asNullableString(row.start_date),
        targetDate: asNullableString(row.target_date),
        priority: parsePriority(row.priority),
        status: parsePlanStatus(row.status),
        plannedMinutesOverride: asNullableNumber(row.planned_minutes_override),
        derivedPlannedMinutes: asNumber(row.derived_planned_minutes),
        actualMinutes: asNumber(row.actual_minutes),
        remainingMinutes: asNumber(row.remaining_minutes),
        targetCount: asNumber(row.target_count),
        completedTargetCount: asNumber(row.completed_target_count),
        inProgressTargetCount: asNumber(row.in_progress_target_count),
        pausedTargetCount: asNumber(row.paused_target_count),
        blockedTargetCount: asNumber(row.blocked_target_count),
        notStartedTargetCount: asNumber(row.not_started_target_count),
        timeProgressPct: asNullableNumber(row.time_progress_pct),
        topicCompletionPct: asNullableNumber(row.topic_completion_pct),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
        completedAt: asNullableString(row.completed_at),
        archivedAt: asNullableString(row.archived_at),
      }));
    },

    async createPlan(input: LearningPlanInput): Promise<{ id: string }> {
      const parsed = learningPlanInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid learning plan details.");
      }
      const client = getClient();
      const { data, error } = await client
        .from("learning_plans")
        .insert({
          title: parsed.data.title,
          description: parsed.data.description,
          start_date: parsed.data.startDate,
          target_date: parsed.data.targetDate,
          priority: parsed.data.priority,
          status: parsed.data.status,
          planned_minutes: parsed.data.plannedMinutes,
        })
        .select("id")
        .single();

      if (error) {
        throw mapLearningError(error.message, "Failed to create learning plan.");
      }
      return { id: data.id };
    },

    async updatePlan(planId: string, input: Partial<LearningPlanInput>): Promise<void> {
      const client = getClient();
      const patch: TablesUpdate<"learning_plans"> = {};
      if (input.title !== undefined) patch.title = input.title.trim();
      if (input.description !== undefined) patch.description = input.description.trim();
      if (input.startDate !== undefined) patch.start_date = input.startDate || null;
      if (input.targetDate !== undefined) patch.target_date = input.targetDate || null;
      if (input.priority !== undefined) patch.priority = input.priority;
      if (input.status !== undefined) patch.status = input.status;
      if (input.plannedMinutes !== undefined) patch.planned_minutes = input.plannedMinutes;

      const { error } = await client.from("learning_plans").update(patch).eq("id", planId);
      if (error) {
        throw mapLearningError(error.message, "Failed to update learning plan.");
      }
    },

    async deletePlan(planId: string): Promise<void> {
      const client = getClient();
      const { error } = await client.from("learning_plans").delete().eq("id", planId);
      if (error) {
        throw mapLearningError(error.message, "Failed to delete learning plan.");
      }
    },

    async listPlanTargets(planId: string): Promise<LearningTargetDetailed[]> {
      const client = getClient();
      const { data, error } = await client.rpc("list_plan_targets_detailed", {
        p_plan_id: planId,
      });
      if (error) {
        throw mapLearningError(error.message, "Failed to load learning targets.");
      }

      return data.map((row) => ({
        id: row.id,
        planId: row.plan_id,
        conceptId: row.concept_id,
        conceptSlug: asString(row.concept_slug),
        conceptName: asString(row.concept_name),
        conceptCanonicalId: asString(row.concept_canonical_id),
        conceptIsAvailable: row.concept_is_available,
        displayOrder: asNumber(row.display_order),
        explicitEstimatedMinutes: asNullableNumber(row.explicit_estimated_minutes),
        resolvedEstimatedMinutes: asNumber(row.resolved_estimated_minutes),
        estimateSource: parseEstimateSource(row.estimate_source),
        actualMinutes: asNumber(row.actual_minutes),
        remainingMinutes: asNumber(row.remaining_minutes),
        priority: parsePriority(row.priority),
        targetDate: asNullableString(row.target_date),
        status: parseTargetStatus(row.status),
        notes: asString(row.notes),
        userConceptStatus: parseUserProgressStatus(row.user_concept_status),
        prerequisites: parsePrerequisites(row.prerequisites),
        incompletePrerequisiteCount: asNumber(row.incomplete_prerequisite_count),
        startedAt: asNullableString(row.started_at),
        completedAt: asNullableString(row.completed_at),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    },

    async checkConceptPrerequisites(conceptId: string): Promise<ConceptPrerequisiteCheck[]> {
      const client = getClient();
      const { data, error } = await client.rpc("check_concept_prerequisites", {
        p_concept_id: conceptId,
      });
      if (error) {
        throw mapLearningError(error.message, "Failed to check concept prerequisites.");
      }

      return data.map((row) => ({
        prerequisiteConceptId: row.prerequisite_concept_id,
        prerequisiteSlug: asNullableString(row.prerequisite_slug),
        prerequisiteName: asString(row.prerequisite_name),
        relationshipType: asString(row.relationship_type, "prerequisite"),
        userStatus: parseUserProgressStatus(row.user_status),
        isCompleted: row.is_completed,
        isAvailable: row.is_available,
      }));
    },

    async addTargetToPlan(input: LearningTargetInput): Promise<{ id: string }> {
      const parsed = learningTargetInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid learning target input.");
      }
      const client = getClient();

      const { data: existingTargets, error: countError } = await client
        .from("learning_targets")
        .select("display_order")
        .eq("plan_id", parsed.data.planId)
        .order("display_order", { ascending: false })
        .limit(1);

      if (countError) {
        throw mapLearningError(countError.message, "Failed to inspect plan target sequence.");
      }

      const maxOrder = existingTargets[0]?.display_order ?? 0;

      const { data, error } = await client
        .from("learning_targets")
        .insert({
          plan_id: parsed.data.planId,
          concept_id: parsed.data.conceptId,
          display_order: maxOrder + 1,
          estimated_minutes: parsed.data.estimatedMinutes,
          priority: parsed.data.priority,
          target_date: parsed.data.targetDate,
          status: parsed.data.status,
          notes: parsed.data.notes,
        })
        .select("id")
        .single();

      if (error) {
        throw mapLearningError(error.message, "Failed to add concept to learning plan.");
      }
      return { id: data.id };
    },

    async updateTarget(
      targetId: string,
      updates: {
        status?: LearningTargetStatus;
        priority?: LearningPriority;
        estimatedMinutes?: number | null;
        targetDate?: string | null;
        notes?: string;
      }
    ): Promise<void> {
      const client = getClient();
      const patch: TablesUpdate<"learning_targets"> = {};
      if (updates.status !== undefined) patch.status = updates.status;
      if (updates.priority !== undefined) patch.priority = updates.priority;
      if (updates.estimatedMinutes !== undefined)
        patch.estimated_minutes = updates.estimatedMinutes;
      if (updates.targetDate !== undefined) patch.target_date = updates.targetDate || null;
      if (updates.notes !== undefined) patch.notes = updates.notes.trim();

      const { error } = await client.from("learning_targets").update(patch).eq("id", targetId);
      if (error) {
        throw mapLearningError(error.message, "Failed to update learning target.");
      }
    },

    async deleteTarget(targetId: string): Promise<void> {
      const client = getClient();
      const { error } = await client.from("learning_targets").delete().eq("id", targetId);
      if (error) {
        throw mapLearningError(error.message, "Failed to remove learning target.");
      }
    },

    async reorderPlanTargets(planId: string, targetIds: string[]): Promise<void> {
      const client = getClient();
      const { error } = await client.rpc("reorder_learning_targets", {
        p_plan_id: planId,
        p_target_ids: targetIds,
      });
      if (error) {
        throw mapLearningError(error.message, "Failed to reorder learning sequence.");
      }
    },

    async upsertConceptEstimate(input: LearningEstimateInput): Promise<void> {
      const parsed = learningEstimateInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid estimate value.");
      }
      const client = getClient();
      const userId = await requireAuthenticatedUserId(client);
      const { error } = await client.from("learning_estimates").upsert(
        {
          user_id: userId,
          concept_id: parsed.data.conceptId,
          estimated_minutes: parsed.data.estimatedMinutes,
          source: "user",
        },
        { onConflict: "user_id,concept_id" }
      );
      if (error) {
        throw mapLearningError(error.message, "Failed to save concept estimate.");
      }
    },

    async upsertConceptProgress(conceptId: string, status: UserProgressStatus): Promise<void> {
      const client = getClient();
      const userId = await requireAuthenticatedUserId(client);
      const { error } = await client.from("user_progress").upsert(
        {
          user_id: userId,
          concept_id: conceptId,
          status,
        },
        { onConflict: "user_id,concept_id" }
      );
      if (error) {
        throw mapLearningError(error.message, "Failed to update concept progress.");
      }
    },

    async listStudySessions(filter: StudySessionFilter = {}): Promise<StudySessionWithDetails[]> {
      const client = getClient();
      let query = client
        .from("study_sessions")
        .select(
          `
          *,
          concept:concepts(id, name, slug),
          plan:learning_plans(id, title)
        `
        )
        .order("session_date", { ascending: false })
        .order("created_at", { ascending: false })
        .limit(filter.limit ?? 100);

      if (filter.planId) {
        query = query.eq("plan_id", filter.planId);
      }
      if (filter.conceptId) {
        query = query.eq("concept_id", filter.conceptId);
      }
      if (filter.fromDate) {
        query = query.gte("session_date", filter.fromDate);
      }
      if (filter.toDate) {
        query = query.lte("session_date", filter.toDate);
      }

      const { data, error } = await query;
      if (error) {
        throw mapLearningError(error.message, "Failed to load study sessions.");
      }

      return data.map((row) => {
        const concept = extractConceptSummary(row.concept);
        const planTitle = extractPlanTitle(row.plan);
        return {
          id: row.id,
          userId: row.user_id,
          planId: row.plan_id,
          planTitle,
          targetId: row.target_id,
          conceptId: row.concept_id,
          conceptName: concept ? concept.name : "Archived or unavailable concept",
          conceptSlug: concept ? concept.slug : "",
          conceptAvailable: Boolean(concept),
          sessionDate: row.session_date,
          startedAt: row.started_at,
          endedAt: row.ended_at,
          durationMinutes: row.duration_minutes,
          notes: row.notes,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    },

    async createStudySession(input: StudySessionInput): Promise<{ id: string }> {
      const parsed = studySessionInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid study session input.");
      }
      const client = getClient();
      const { data, error } = await client
        .from("study_sessions")
        .insert({
          concept_id: parsed.data.conceptId,
          plan_id: parsed.data.planId,
          target_id: parsed.data.targetId,
          session_date: parsed.data.sessionDate,
          started_at: parsed.data.startedAt,
          ended_at: parsed.data.endedAt,
          duration_minutes: parsed.data.durationMinutes,
          notes: parsed.data.notes,
        })
        .select("id")
        .single();

      if (error) {
        throw mapLearningError(error.message, "Failed to log study session.");
      }
      return { id: data.id };
    },

    async updateStudySession(sessionId: string, input: StudySessionInput): Promise<void> {
      const parsed = studySessionInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid study session update.");
      }
      const client = getClient();
      const { error } = await client
        .from("study_sessions")
        .update({
          concept_id: parsed.data.conceptId,
          plan_id: parsed.data.planId,
          target_id: parsed.data.targetId,
          session_date: parsed.data.sessionDate,
          started_at: parsed.data.startedAt,
          ended_at: parsed.data.endedAt,
          duration_minutes: parsed.data.durationMinutes,
          notes: parsed.data.notes,
        })
        .eq("id", sessionId);

      if (error) {
        throw mapLearningError(error.message, "Failed to update study session.");
      }
    },

    async deleteStudySession(sessionId: string): Promise<void> {
      const client = getClient();
      const { error } = await client.from("study_sessions").delete().eq("id", sessionId);
      if (error) {
        throw mapLearningError(error.message, "Failed to delete study session.");
      }
    },

    async getActiveTimer(): Promise<ActiveStudyTimerWithDetails | null> {
      const client = getClient();
      const { data, error } = await client
        .from("active_study_timers")
        .select(
          `
          *,
          concept:concepts(id, name, slug),
          plan:learning_plans(id, title)
        `
        )
        .maybeSingle();

      if (error) {
        throw mapLearningError(error.message, "Failed to inspect active study timer.");
      }
      if (!data) {
        return null;
      }

      const concept = extractConceptSummary(data.concept);
      const planTitle = extractPlanTitle(data.plan);

      return {
        userId: data.user_id,
        conceptId: data.concept_id,
        conceptName: concept ? concept.name : "Archived or unavailable concept",
        conceptSlug: concept ? concept.slug : "",
        planId: data.plan_id,
        planTitle,
        targetId: data.target_id,
        startedAt: data.started_at,
        notes: data.notes,
        createdAt: data.created_at,
      };
    },

    async startActiveTimer(params: {
      conceptId: string;
      planId?: string | null;
      targetId?: string | null;
      notes?: string;
    }): Promise<void> {
      const client = getClient();
      const userId = await requireAuthenticatedUserId(client);
      const { error } = await client.from("active_study_timers").insert({
        user_id: userId,
        concept_id: params.conceptId,
        plan_id: params.planId ?? null,
        target_id: params.targetId ?? null,
        notes: params.notes?.trim() ?? "",
      });
      if (error) {
        throw mapLearningError(error.message, "Failed to start active study timer.");
      }
    },

    async discardActiveTimer(): Promise<void> {
      const client = getClient();
      const userId = await requireAuthenticatedUserId(client);
      const { error } = await client.from("active_study_timers").delete().eq("user_id", userId);
      if (error) {
        throw mapLearningError(error.message, "Failed to clear active study timer.");
      }
    },

    async listGoalsEvaluated(): Promise<LearningGoalEvaluation[]> {
      const client = getClient();
      const { data, error } = await client.rpc("evaluate_learning_goals");
      if (error) {
        throw mapLearningError(error.message, "Failed to evaluate learning goals.");
      }

      return data.map((row) => ({
        id: row.id,
        title: asString(row.title),
        periodType: parseGoalPeriod(row.period_type),
        goalType: parseGoalType(row.goal_type),
        targetValue: asNumber(row.target_value),
        startDate: asString(row.start_date),
        endDate: asString(row.end_date),
        isActive: row.is_active,
        actualValue: asNumber(row.actual_value),
        remainingValue: asNumber(row.remaining_value),
        deltaValue: asNumber(row.delta_value),
        completionPct: asNullableNumber(row.completion_pct),
        isAchieved: row.is_achieved,
        userTimezone: asString(row.user_timezone, "UTC"),
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      }));
    },

    async createGoal(input: LearningGoalInput): Promise<{ id: string }> {
      const parsed = learningGoalInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid learning goal details.");
      }
      const client = getClient();
      const { data, error } = await client
        .from("learning_goals")
        .insert({
          title: parsed.data.title,
          period_type: parsed.data.periodType,
          goal_type: parsed.data.goalType,
          target_value: parsed.data.targetValue,
          start_date: parsed.data.startDate,
          end_date: parsed.data.endDate,
          is_active: parsed.data.isActive,
        })
        .select("id")
        .single();

      if (error) {
        throw mapLearningError(error.message, "Failed to create learning goal.");
      }
      return { id: data.id };
    },

    async updateGoal(goalId: string, updates: Partial<LearningGoalInput>): Promise<void> {
      const client = getClient();
      const patch: TablesUpdate<"learning_goals"> = {};
      if (updates.title !== undefined) patch.title = updates.title.trim();
      if (updates.periodType !== undefined) patch.period_type = updates.periodType;
      if (updates.goalType !== undefined) patch.goal_type = updates.goalType;
      if (updates.targetValue !== undefined) patch.target_value = updates.targetValue;
      if (updates.startDate !== undefined) patch.start_date = updates.startDate;
      if (updates.endDate !== undefined) patch.end_date = updates.endDate;
      if (updates.isActive !== undefined) patch.is_active = updates.isActive;

      const { error } = await client.from("learning_goals").update(patch).eq("id", goalId);
      if (error) {
        throw mapLearningError(error.message, "Failed to update learning goal.");
      }
    },

    async deleteGoal(goalId: string): Promise<void> {
      const client = getClient();
      const { error } = await client.from("learning_goals").delete().eq("id", goalId);
      if (error) {
        throw mapLearningError(error.message, "Failed to delete learning goal.");
      }
    },

    async listNotes(): Promise<UserNoteWithEntity[]> {
      const client = getClient();
      const { data, error } = await client
        .from("user_notes")
        .select(
          `
          *,
          domain:domains(id, name, slug),
          concept:concepts(id, name, slug),
          resource:resources(id, title, slug),
          plan:learning_plans(id, title),
          target:learning_targets(id, plan_id, concept:concepts(id, name, slug))
        `
        )
        .order("updated_at", { ascending: false });

      if (error) {
        throw mapLearningError(error.message, "Failed to load personal notes.");
      }

      return data.map((row) => {
        let associationType: NoteAssociationType = "none";
        let associationId: string | null = null;
        let associationLabel: string | null = null;
        let associationRoute: string | null = null;
        let associationAvailable = true;

        if (row.domain_id) {
          associationType = "domain";
          associationId = row.domain_id;
          associationLabel = row.domain ? row.domain.name : "Archived or unavailable domain";
          associationRoute = row.domain ? ROUTES.DOMAIN_DETAIL(row.domain.slug) : null;
          associationAvailable = Boolean(row.domain);
        } else if (row.concept_id) {
          associationType = "concept";
          associationId = row.concept_id;
          associationLabel = row.concept ? row.concept.name : "Archived or unavailable concept";
          associationRoute = row.concept ? ROUTES.CONCEPT_DETAIL(row.concept.slug) : null;
          associationAvailable = Boolean(row.concept);
        } else if (row.resource_id) {
          associationType = "resource";
          associationId = row.resource_id;
          associationLabel = row.resource ? row.resource.title : "Unavailable resource";
          associationRoute = row.resource ? ROUTES.RESOURCE_DETAIL(row.resource.slug) : null;
          associationAvailable = Boolean(row.resource);
        } else if (row.plan_id) {
          associationType = "plan";
          associationId = row.plan_id;
          associationLabel = row.plan ? row.plan.title : "Deleted learning plan";
          associationRoute = row.plan ? ROUTES.LEARNING_PLAN_DETAIL(row.plan.id) : null;
          associationAvailable = Boolean(row.plan);
        } else if (row.target_id) {
          associationType = "target";
          associationId = row.target_id;
          associationLabel = row.target?.concept ? row.target.concept.name : "Learning target";
          associationRoute = row.target ? ROUTES.LEARNING_PLAN_DETAIL(row.target.plan_id) : null;
          associationAvailable = Boolean(row.target);
        }

        return {
          id: row.id,
          userId: row.user_id,
          title: row.title,
          bodyMarkdown: row.body_markdown,
          tags: row.tags,
          associationType,
          associationId,
          associationLabel,
          associationRoute,
          associationAvailable,
          domainId: row.domain_id,
          conceptId: row.concept_id,
          resourceId: row.resource_id,
          planId: row.plan_id,
          targetId: row.target_id,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        };
      });
    },

    async createNote(input: UserNoteInput): Promise<{ id: string }> {
      const parsed = userNoteInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid personal note input.");
      }
      const client = getClient();
      const entityCols = toNoteEntityColumns(
        parsed.data.associationType,
        parsed.data.associationId
      );

      const { data, error } = await client
        .from("user_notes")
        .insert({
          title: parsed.data.title,
          body_markdown: parsed.data.bodyMarkdown,
          tags: parsed.data.tags,
          ...entityCols,
        })
        .select("id")
        .single();

      if (error) {
        throw mapLearningError(error.message, "Failed to create personal note.");
      }
      return { id: data.id };
    },

    async updateNote(noteId: string, input: UserNoteInput): Promise<void> {
      const parsed = userNoteInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid personal note update.");
      }
      const client = getClient();
      const entityCols = toNoteEntityColumns(
        parsed.data.associationType,
        parsed.data.associationId
      );

      const { error } = await client
        .from("user_notes")
        .update({
          title: parsed.data.title,
          body_markdown: parsed.data.bodyMarkdown,
          tags: parsed.data.tags,
          ...entityCols,
        })
        .eq("id", noteId);

      if (error) {
        throw mapLearningError(error.message, "Failed to update personal note.");
      }
    },

    async deleteNote(noteId: string): Promise<void> {
      const client = getClient();
      const { error } = await client.from("user_notes").delete().eq("id", noteId);
      if (error) {
        throw mapLearningError(error.message, "Failed to delete personal note.");
      }
    },

    async listBookmarks(entityType?: BookmarkEntityType): Promise<UserBookmarkItem[]> {
      const client = getClient();
      const args: { p_entity_type?: string } = {};
      if (entityType) {
        args.p_entity_type = entityType;
      }
      const { data, error } = await client.rpc("list_user_bookmarks", args);
      if (error) {
        throw mapLearningError(error.message, "Failed to load saved bookmarks.");
      }

      return data.map((row) => ({
        id: row.id,
        entityType: parseBookmarkEntityType(row.entity_type),
        entityId: row.entity_id,
        categoryLabel: asString(row.category_label),
        entityTitle: asString(row.entity_title, "Unavailable item"),
        entitySlug: asString(row.entity_slug),
        destinationRoute: asNullableString(row.destination_route),
        isAvailable: row.is_available,
        createdAt: row.created_at,
      }));
    },

    async addBookmark(input: BookmarkInput): Promise<{ id: string }> {
      const parsed = bookmarkInputSchema.safeParse(input);
      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Invalid bookmark input.");
      }
      const client = getClient();
      const { data, error } = await client
        .from("bookmarks")
        .insert({
          entity_type: parsed.data.entityType,
          entity_id: parsed.data.entityId,
          category_label: parsed.data.categoryLabel,
        })
        .select("id")
        .single();

      if (error) {
        throw mapLearningError(error.message, "Failed to save bookmark.");
      }
      return { id: data.id };
    },

    async removeBookmarkByEntity(entityType: BookmarkEntityType, entityId: string): Promise<void> {
      const client = getClient();
      const { error } = await client
        .from("bookmarks")
        .delete()
        .eq("entity_type", entityType)
        .eq("entity_id", entityId);
      if (error) {
        throw mapLearningError(error.message, "Failed to remove bookmark.");
      }
    },

    async removeBookmarkById(bookmarkId: string): Promise<void> {
      const client = getClient();
      const { error } = await client.from("bookmarks").delete().eq("id", bookmarkId);
      if (error) {
        throw mapLearningError(error.message, "Failed to remove bookmark.");
      }
    },
  };
}

export const learningService: LearningService = createLearningService();
