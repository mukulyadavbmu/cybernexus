export type LearningPlanStatus = "planned" | "active" | "paused" | "completed" | "archived";
export type LearningPriority = "low" | "medium" | "high" | "critical";
export type LearningTargetStatus =
  "not_started" | "in_progress" | "completed" | "paused" | "blocked";
export type UserProgressStatus = "not_started" | "in_progress" | "completed" | "paused";
export type LearningGoalPeriod = "weekly" | "monthly";
export type LearningGoalType =
  "study_time" | "concept_completion" | "study_days" | "plan_completion";
export type EstimateSource = "target" | "user_estimate" | "concept_default" | "unestimated";
export type BookmarkEntityType = "domain" | "concept" | "resource";
export type NoteAssociationType = "none" | "domain" | "concept" | "resource" | "plan" | "target";

export interface DailyStudyPoint {
  date: string;
  minutes: number;
}

export interface LearningDashboardSummary {
  userTimezone: string;
  localToday: string;
  weekStart: string;
  weekEnd: string;
  monthStart: string;
  monthEnd: string;
  totalStudyMinutes: number;
  weekStudyMinutes: number;
  monthStudyMinutes: number;
  trailing28dMinutes: number;
  trailing28dActiveDays: number;
  trailing28dSessionCount: number;
  activePlansCount: number;
  plannedPlansCount: number;
  completedPlansCount: number;
  pausedPlansCount: number;
  archivedPlansCount: number;
  plannedTopicsCount: number;
  conceptsNotStartedCount: number;
  conceptsInProgressCount: number;
  conceptsCompletedCount: number;
  conceptsPausedCount: number;
  conceptsBlockedCount: number;
  totalPlannedMinutes: number;
  totalRemainingMinutes: number;
  dailySeries: DailyStudyPoint[];
}

export interface LearningPlanSummary {
  id: string;
  title: string;
  description: string;
  startDate: string | null;
  targetDate: string | null;
  priority: LearningPriority;
  status: LearningPlanStatus;
  plannedMinutesOverride: number | null;
  derivedPlannedMinutes: number;
  actualMinutes: number;
  remainingMinutes: number;
  targetCount: number;
  completedTargetCount: number;
  inProgressTargetCount: number;
  pausedTargetCount: number;
  blockedTargetCount: number;
  notStartedTargetCount: number;
  timeProgressPct: number | null;
  topicCompletionPct: number | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  archivedAt: string | null;
}

export interface TargetPrerequisiteInfo {
  conceptId: string;
  slug: string;
  name: string;
  relationshipType: string;
  status: UserProgressStatus;
  isCompleted: boolean;
  isAvailable: boolean;
}

export interface LearningTargetDetailed {
  id: string;
  planId: string;
  conceptId: string;
  conceptSlug: string;
  conceptName: string;
  conceptCanonicalId: string;
  conceptIsAvailable: boolean;
  displayOrder: number;
  explicitEstimatedMinutes: number | null;
  resolvedEstimatedMinutes: number;
  estimateSource: EstimateSource;
  actualMinutes: number;
  remainingMinutes: number;
  priority: LearningPriority;
  targetDate: string | null;
  status: LearningTargetStatus;
  notes: string;
  userConceptStatus: UserProgressStatus;
  prerequisites: TargetPrerequisiteInfo[];
  incompletePrerequisiteCount: number;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConceptPrerequisiteCheck {
  prerequisiteConceptId: string;
  prerequisiteSlug: string | null;
  prerequisiteName: string;
  relationshipType: string;
  userStatus: UserProgressStatus;
  isCompleted: boolean;
  isAvailable: boolean;
}

export interface StudySessionWithDetails {
  id: string;
  userId: string;
  planId: string | null;
  planTitle: string | null;
  targetId: string | null;
  conceptId: string;
  conceptName: string;
  conceptSlug: string;
  conceptAvailable: boolean;
  sessionDate: string;
  startedAt: string | null;
  endedAt: string | null;
  durationMinutes: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActiveStudyTimerWithDetails {
  userId: string;
  conceptId: string;
  conceptName: string;
  conceptSlug: string;
  planId: string | null;
  planTitle: string | null;
  targetId: string | null;
  startedAt: string;
  notes: string;
  createdAt: string;
}

export interface LearningGoalEvaluation {
  id: string;
  title: string;
  periodType: LearningGoalPeriod;
  goalType: LearningGoalType;
  targetValue: number;
  startDate: string;
  endDate: string;
  isActive: boolean;
  actualValue: number;
  remainingValue: number;
  deltaValue: number;
  completionPct: number | null;
  isAchieved: boolean;
  userTimezone: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserNoteWithEntity {
  id: string;
  userId: string;
  title: string;
  bodyMarkdown: string;
  tags: string[];
  associationType: NoteAssociationType;
  associationId: string | null;
  associationLabel: string | null;
  associationRoute: string | null;
  associationAvailable: boolean;
  domainId: string | null;
  conceptId: string | null;
  resourceId: string | null;
  planId: string | null;
  targetId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserBookmarkItem {
  id: string;
  entityType: BookmarkEntityType;
  entityId: string;
  categoryLabel: string;
  entityTitle: string;
  entitySlug: string;
  destinationRoute: string | null;
  isAvailable: boolean;
  createdAt: string;
}

export type ForecastReliabilityStatus =
  "reliable" | "complete" | "no_estimates" | "insufficient_history";

export interface LearningForecastResult {
  status: ForecastReliabilityStatus;
  label: string;
  explanation: string;
  remainingEstimatedHours: number;
  recentWeeklyPaceHours: number | null;
  goalWeeklyCapacityHours: number | null;
  estimatedRemainingWeeks: number | null;
  forecastCompletionDate: string | null;
  goalOnlyProjectedDate: string | null;
  exceedsTargetDeadline: boolean | null;
  exceedsAvailableGoalCapacity: boolean | null;
  requiredWeeklyHoursForTargetDate: number | null;
}
