# CyberNexus — Phase 4.6 Personal Learning Workspace Architecture

This document records the implemented architecture, relational data model, ownership and RLS boundaries, timezone/calendar boundary rules, progress and forecast formulas, and module integrations for **Phase 4.6 — Personal Learning Workspace** (`supabase/migrations/20261204000200_personal_learning_workspace.sql` and `src/modules/learning/`).

---

## 1. Data Model & User Ownership (`20261204000200_personal_learning_workspace.sql`)

| Table | Purpose | Key Constraints & Design Rules |
| --- | --- | --- |
| `public.learning_plans` | Personal ordered study plans owned by one user (`planned`, `active`, `paused`, `completed`, `archived`) | `user_id` defaults cleanly to `auth.uid()` and cannot be transferred on `UPDATE`. Optional `planned_minutes` fallback; actual study hours NEVER stored redundantly to avoid drift (`CONF-011`). Archival stamps `archived_at` and preserves historical sessions. |
| `public.learning_targets` | Ordered concept targets inside a plan (`CONF-010`) | References canonical `public.concepts(id)` (`ON DELETE RESTRICT`). `UNIQUE (plan_id, concept_id)` prevents duplicate concept targets in the same plan. Statuses: `not_started`, `in_progress`, `completed`, `paused`, `blocked`. Atomic sequence updates via `reorder_learning_targets`. |
| `public.user_progress` | Canonical per-user, per-concept mastery (`not_started`, `in_progress`, `completed`, `paused`) | Composite primary key `(user_id, concept_id)`. Synchronized automatically on target completion/status transitions and powers canonical prerequisite readiness checks. |
| `public.learning_estimates` | User-provided per-concept effort estimates (`estimated_minutes`) distinct from actuals | `UNIQUE (user_id, concept_id)`. Precedence for target resolution: explicit `learning_targets.estimated_minutes` -> `learning_estimates.estimated_minutes` -> published revision / canonical concept `estimated_minutes`. |
| `public.study_sessions` | Completed/manual study logs (`session_date`, nullable `started_at`/`ended_at`, `duration_minutes`, optional `plan_id` & `target_id`) | Strictly `1 <= duration_minutes <= 720`. When `started_at`/`ended_at` are set, requires `ended_at > started_at`, aligns `duration_minutes` within `+-1` min of elapsed interval, rejects overlapping intervals for the same user (preventing double counting across plans), and prevents `target_id`/`plan_id`/`concept_id` mismatches. |
| `public.active_study_timers` | Optional single running study timer (`PRIMARY KEY (user_id)`) | Enforces at most one concurrent active timer per user across browser refreshes. Time is NEVER added to study aggregates until explicitly stopped, reviewed, and saved to `study_sessions`. |
| `public.learning_goals` | Weekly and monthly targets (`study_time`, `concept_completion`, `study_days`, `plan_completion`) | Evaluated strictly over local calendar `[start_date, end_date]` bounds without double counting across overlapping goals. |
| `public.user_notes` | Private personal Markdown notes (`title`, `body_markdown`, normalized lowercase `tags[]`) | `num_nonnulls(domain_id, concept_id, resource_id, plan_id, target_id) <= 1`. Rendered strictly via pure-React `SafeMarkdownView` (zero `dangerouslySetInnerHTML`) and never published or indexed into global search. |
| `public.bookmarks` | Personal saved entities (`domain`, `concept`, `resource`) | `UNIQUE (user_id, entity_type, entity_id)`. Validates published/verified target on `INSERT` and handles archived/removed canonical entities gracefully in `list_user_bookmarks()`. |

---

## 2. RLS & Security Model

- **Zero Cross-User Access:** All 9 learning tables enable RLS (`REVOKE ALL ... FROM PUBLIC, anon, authenticated; GRANT SELECT, INSERT, UPDATE, DELETE ... TO authenticated`) with owner-only policies (`USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())`).
- **Administrator Privacy Boundary (`DATABASE.md` §11):** Administrators are NOT granted implicit `SELECT` access to another learner's private notes, study sessions, learning plans, goals, or bookmarks.
- **Trigger-Based Ownership & FK Integrity:** `BEFORE INSERT OR UPDATE` triggers verify `plan_id`/`target_id` ownership matches `NEW.user_id`, prevent ownership transfer on `UPDATE`, and enforce that newly linked domains/concepts/resources are currently published/verified.
- **Aggregate RPC Safety:** Dashboard, plan summary, target prerequisite, goal evaluation, target reorder, and bookmark RPCs run as **`SECURITY INVOKER`** with `SET search_path = ''`, explicit `auth.uid()` checks (`42501` if anonymous), and `WHERE user_id = auth.uid()` filters.

---

## 3. Timezone & Daylight-Saving Calculation Approach (`DD-12`)

- Validated IANA timezones are stored on `public.profiles.timezone` (enforced by `private.validate_profile_timezone()` checking `pg_catalog.pg_timezone_names`).
- Session instants (`started_at`, `ended_at`, `completed_at`) are stored in UTC (`TIMESTAMPTZ`), while `session_date` stores the user-local `DATE`.
- Weekly reporting windows use ISO Monday–Sunday local calendar bounds (`date_trunc('week', local_today)` .. `+6 days`) and monthly windows use `date_trunc('month', local_today)` .. end-of-month.
- Converting window bounds via `(start_date::timestamp AT TIME ZONE v_tz)` and `((end_date + 1)::timestamp AT TIME ZONE v_tz)` accounts dynamically for spring-forward (23-hour) and fall-back (25-hour) DST days without fixed-offset drift or UTC date leakage, while keeping historical timestamps untouched if the user later changes `profiles.timezone`.

---

## 4. Metric Separation, Calculations & Forecasting Formulas

### Independent Metrics (Never Merged)

- **Time-Based Progress (%):** `(actual_minutes / derived_planned_minutes) * 100` (rounded to 1 decimal; returns `null` / `"Not estimated"` when `derived_planned_minutes <= 0`).
- **Topic Completion (%):** `(completed_targets / total_targets) * 100` (returns `null` / `"No targets"` when `total_targets <= 0`).
- **Cross-Plan Anti-Double-Counting (`CONF-011`):**
  - Dashboard total study minutes (`SUM(study_sessions.duration_minutes)`) sums each `study_sessions` row once regardless of how many plans reference a concept or how many overlapping goals cover a date range.
  - Plan actual minutes count strictly `study_sessions` explicitly tagged with `study_sessions.plan_id = plan.id`.
  - Target remaining minutes = `MAX(0, resolved_estimated_minutes - target_actual_minutes)` when `status <> 'completed'`, else `0`.

### Completion Forecasting (`computeLearningForecast`)

All forecasts are explicitly labelled as **estimates (not guarantees)**:

1. **`no_estimates`**: `totalPlannedMinutes === 0 && remainingMinutes === 0` -> no projected completion date.
2. **`complete`**: `remainingMinutes === 0 && totalPlannedMinutes > 0` -> workload complete.
3. **Historical Pace Window & Sufficiency (`DD-12`)**: Evaluates the trailing 28 local calendar days (`[localToday - 27, localToday]`). A reliable historical forecast requires **at least 2 sessions across at least 2 distinct study days AND >= 60 study minutes** (`trailing28dActiveDays >= 2 && trailing28dSessionCount >= 2 && trailing28dMinutes >= 60`).
   - Below this threshold -> returns `status: "insufficient_history"` and `forecastCompletionDate: null` (never fabricates a completion date; optionally shows a separate goal-only reference date if an active weekly hour goal exists).
   - At or above this threshold:
     - `recentWeeklyPaceHours = round((trailing28dMinutes / 60) / 4, 2)`
     - `estimatedRemainingWeeks = round(remainingEstimatedHours / recentWeeklyPaceHours, 2)`
     - `forecastCompletionDate = localToday + max(1, ceil(estimatedRemainingWeeks * 7)) days`
4. **Workload Overload Warning (`SRS FR-085`):** When `targetDate` is set and `requiredWeeklyHoursForTargetDate = remainingHours / max(1/7, daysUntilTarget / 7)` exceeds `activeWeeklyGoalHours`, UI flags that planned workload exceeds available study-time capacity.

---

## 5. Prerequisite Warnings & Cross-Module Integration

- Phase 4.3 `public.concept_relationships` (`relationship_type IN ('prerequisite', 'depends_on')` with `source_concept_id -> target_concept_id`) powers non-blocking prerequisite readiness checks via `check_concept_prerequisites(concept_id)` and `list_plan_targets_detailed(plan_id)`.
- Reuses Phase 4.5 `SearchProvider` (`ConceptSearchPicker`) inside target addition, session logging, active timers, and note linking without duplicating search infrastructure.
- Reuses Phase 4.4 `useConceptResourcesQuery` on `LearningPlanDetailPage` so learners open verified resources directly from any concept target.
- Integrates `BookmarkControlButton` (`DomainDetailPage`, `ConceptDetailPage`, `ResourceDetailPage`) and `AddConceptToPlanButton` (`ConceptDetailPage`), rendering `"Sign in to ..."` links cleanly for anonymous visitors.
