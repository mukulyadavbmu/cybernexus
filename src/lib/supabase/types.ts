import type { Database, Json, Tables } from "@/lib/supabase/database.types";

export type AppRoleKey = "learner" | "administrator";

export type DomainStatus = "draft" | "published" | "archived";
export type ConceptStatus =
  "draft" | "under_review" | "verified" | "published" | "needs_updating" | "archived";
export type RevisionStatus =
  "draft" | "under_review" | "verified" | "published" | "needs_updating" | "rejected" | "archived";
export type ConceptDifficulty = "beginner" | "intermediate" | "advanced" | "research";
export type MembershipType = "primary" | "secondary";
export type AliasType = "acronym" | "abbreviation" | "synonym" | "former_name" | "common_term";
export type RelationshipType =
  | "prerequisite"
  | "related_to"
  | "parent_context"
  | "part_of"
  | "implements"
  | "depends_on"
  | "alternative_to"
  | "extends";
export type ResourceDifficulty = "beginner" | "intermediate" | "advanced" | "expert";
export type ResourceAccessType = "free" | "paid" | "freemium" | "subscription" | "unknown";
export type ResourceStatus = "unverified" | "verified" | "needs_review" | "broken" | "archived";
export type SearchEntityType = "domain" | "concept" | "resource";
export type SearchSortOption = "relevance" | "alphabetical" | "recent";
export type SearchMatchContext =
  | "exact_title"
  | "exact_identifier"
  | "exact_alias"
  | "title_match"
  | "full_text"
  | "metadata_match"
  | "fuzzy_match";

export type ProfileRow = Tables<"profiles">;
export type RoleRow = Tables<"roles">;
export type UserRoleRow = Tables<"user_roles">;
export type AuditEventRow = Tables<"audit_events">;
export type DomainRow = Tables<"domains">;
export type ConceptRow = Tables<"concepts">;
export type ConceptDomainMembershipRow = Tables<"concept_domain_memberships">;
export type ConceptAliasRow = Tables<"concept_aliases">;
export type ConceptRelationshipRow = Tables<"concept_relationships">;
export type ConceptRevisionRow = Tables<"concept_revisions">;
export type RevisionWorkflowEventRow = Tables<"revision_workflow_events">;
export type ResourceCategoryRow = Tables<"resource_categories">;
export type ResourceRow = Tables<"resources">;
export type ResourceRevisionRow = Tables<"resource_revisions">;
export type ConceptResourceRow = Tables<"concept_resources">;
export type ResourceVerificationRow = Tables<"resource_verifications">;
export type SearchDocumentRow = Tables<"search_documents">;
export type SearchDocumentDomainRow = Tables<"search_document_domains">;
export type SearchRankingConfigRow = Tables<"search_ranking_config">;
export type LearningPlanRow = Tables<"learning_plans">;
export type LearningTargetRow = Tables<"learning_targets">;
export type UserProgressRow = Tables<"user_progress">;
export type LearningEstimateRow = Tables<"learning_estimates">;
export type StudySessionRow = Tables<"study_sessions">;
export type ActiveStudyTimerRow = Tables<"active_study_timers">;
export type LearningGoalRow = Tables<"learning_goals">;
export type UserNoteRow = Tables<"user_notes">;
export type BookmarkRow = Tables<"bookmarks">;
export type IngestionJobRow = Tables<"ingestion_jobs">;
export type IngestionItemRow = Tables<"ingestion_items">;
export type IngestionJobEventRow = Tables<"ingestion_job_events">;

export type { Database, Json };
