-- Phase 4.6 Personal Learning Workspace pgTAP Suite
-- Tests schema, timezone validation & DST/week boundaries, plan/target ownership,
-- duplicate target prevention, prerequisite visibility, session validation & anti-double-counting,
-- active timer concurrency, weekly/monthly goals, progress/zero-denominator checks,
-- private notes, bookmarks (with archival), archived plan preservation, and cross-user/admin RLS isolation.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(44);

-- 1..9: Verify all 9 Phase 4.6 tables exist
SELECT has_table('public', 'learning_plans', 'learning_plans table exists');
SELECT has_table('public', 'learning_targets', 'learning_targets table exists');
SELECT has_table('public', 'user_progress', 'user_progress table exists');
SELECT has_table('public', 'learning_estimates', 'learning_estimates table exists');
SELECT has_table('public', 'study_sessions', 'study_sessions table exists');
SELECT has_table('public', 'active_study_timers', 'active_study_timers table exists');
SELECT has_table('public', 'learning_goals', 'learning_goals table exists');
SELECT has_table('public', 'user_notes', 'user_notes table exists');
SELECT has_table('public', 'bookmarks', 'bookmarks table exists');

-- Seed synthetic users: Learner A, Learner B, and Admin (supervision test)
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-aaaa-4111-8111-111111111111',
    'authenticated', 'authenticated',
    'phase46-learner-a@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Learner Alpha"}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-bbbb-4222-8222-222222222222',
    'authenticated', 'authenticated',
    'phase46-learner-b@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Learner Beta"}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '33333333-cccc-4333-8333-333333333333',
    'authenticated', 'authenticated',
    'phase46-admin@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Phase 4.6 Admin"}'::jsonb, now(), now()
  );

INSERT INTO public.user_roles (user_id, role_id, assigned_by)
SELECT '33333333-cccc-4333-8333-333333333333', r.id, '33333333-cccc-4333-8333-333333333333'
FROM public.roles AS r WHERE r.key = 'administrator'
ON CONFLICT DO NOTHING;

-- Seed canonical published & draft concepts + prerequisite + verified resource via Admin role
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '33333333-cccc-4333-8333-333333333333', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

DO $$
DECLARE
  v_dom_id UUID;
  v_c_root UUID := 'c4600000-0000-4000-8000-000000000001';
  v_c_child UUID := 'c4600000-0000-4000-8000-000000000002';
  v_c_draft UUID := 'c4600000-0000-4000-8000-000000000003';
  v_c_arch UUID := 'c4600000-0000-4000-8000-000000000004';
  v_rev_id UUID;
  v_r_id UUID := 'd4600000-0000-4000-8000-000000000001';
BEGIN
  SELECT id INTO v_dom_id FROM public.domains WHERE slug = 'web-and-api-security';

  INSERT INTO public.concepts (
    id, canonical_id, slug, name, short_description, primary_domain_id, difficulty, estimated_minutes, status
  )
  VALUES
    (v_c_root, 'P46-HTTP', 'http-protocol-basics', 'HTTP Protocol Basics', 'Foundational HTTP semantics.', v_dom_id, 'beginner', 120, 'draft'),
    (v_c_child, 'P46-SMUGGLE', 'http-request-smuggling', 'HTTP Request Smuggling', 'Desynchronization vulnerabilities.', v_dom_id, 'advanced', 180, 'draft'),
    (v_c_draft, 'P46-DRAFT', 'unpublished-p46-draft', 'Unpublished Draft Concept', 'Hidden draft.', v_dom_id, 'beginner', 60, 'draft'),
    (v_c_arch, 'P46-ARCH', 'archive-target-concept', 'Archive Lifecycle Concept', 'Will be archived later.', v_dom_id, 'beginner', 90, 'draft');

  -- Publish v_c_root
  INSERT INTO public.concept_revisions (concept_id, revision_number, title, summary, body_markdown, estimated_minutes, status)
  VALUES (v_c_root, 1, 'HTTP Protocol Basics', 'Foundational HTTP', 'Messages, headers, framing.', 120, 'draft')
  RETURNING id INTO v_rev_id;
  UPDATE public.concept_revisions SET status = 'under_review' WHERE id = v_rev_id;
  UPDATE public.concept_revisions SET status = 'verified' WHERE id = v_rev_id;
  PERFORM public.publish_concept_revision(v_rev_id, 'Publish p46 root');

  -- Publish v_c_child
  INSERT INTO public.concept_revisions (concept_id, revision_number, title, summary, body_markdown, estimated_minutes, status)
  VALUES (v_c_child, 1, 'HTTP Request Smuggling', 'Desync mechanics', 'TE.CL and CL.TE framing attacks.', 180, 'draft')
  RETURNING id INTO v_rev_id;
  UPDATE public.concept_revisions SET status = 'under_review' WHERE id = v_rev_id;
  UPDATE public.concept_revisions SET status = 'verified' WHERE id = v_rev_id;
  PERFORM public.publish_concept_revision(v_rev_id, 'Publish p46 child');

  -- Publish v_c_arch (will be archived later for graceful handling test)
  INSERT INTO public.concept_revisions (concept_id, revision_number, title, summary, body_markdown, estimated_minutes, status)
  VALUES (v_c_arch, 1, 'Archive Lifecycle Concept', 'Archive check', 'Used to test archival gracefully.', 90, 'draft')
  RETURNING id INTO v_rev_id;
  UPDATE public.concept_revisions SET status = 'under_review' WHERE id = v_rev_id;
  UPDATE public.concept_revisions SET status = 'verified' WHERE id = v_rev_id;
  PERFORM public.publish_concept_revision(v_rev_id, 'Publish p46 arch');

  -- Link prerequisite: HTTP Request Smuggling requires HTTP Protocol Basics
  INSERT INTO public.concept_relationships (source_concept_id, target_concept_id, relationship_type, description)
  VALUES (v_c_child, v_c_root, 'prerequisite', 'Understand HTTP framing first.');

  -- Verified resource
  INSERT INTO public.resources (
    id, slug, url, canonical_url, resource_type_key, title, description, publisher, difficulty, access_type
  )
  VALUES (
    v_r_id,
    'plw-fixture-http-smuggling-guide',
    'https://portswigger.net/web-security/request-smuggling?fixture=plw-pgtap',
    'https://portswigger.net/web-security/request-smuggling?fixture=plw-pgtap',
    'tutorial',
    'PortSwigger Request Smuggling Guide',
    'Hands-on reference for HTTP desynchronization.',
    'PortSwigger',
    'advanced',
    'free'
  );
  PERFORM public.verify_resource(v_r_id, 'verified', 'manual_admin_review', 'Verified for P46 tests');
END;
$$;

-- 10..11: Timezone validation on profiles
SELECT set_config('request.jwt.claim.sub', '11111111-aaaa-4111-8111-111111111111', true);

SELECT throws_ok(
  $$ UPDATE public.profiles SET timezone = 'Mars/Olympus_Mons' WHERE id = '11111111-aaaa-4111-8111-111111111111' $$,
  '23514',
  NULL,
  'invalid IANA timezone string is rejected by database trigger'
);

SELECT lives_ok(
  $$ UPDATE public.profiles SET timezone = 'America/New_York' WHERE id = '11111111-aaaa-4111-8111-111111111111' $$,
  'valid IANA timezone America/New_York is saved to profile'
);

-- 12..13: Anonymous rejection on personal learning tables & RPCs
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub', '', true);

SELECT throws_ok(
  $$ SELECT * FROM public.get_learning_dashboard_summary() $$,
  '42501',
  NULL,
  'anonymous callers cannot invoke get_learning_dashboard_summary'
);

SELECT throws_ok(
  $$ SELECT count(*) FROM public.learning_plans $$,
  '42501',
  NULL,
  'anonymous callers have no select privilege on learning_plans'
);

-- Switch to Learner Alpha
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '11111111-aaaa-4111-8111-111111111111', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

-- 14: Learner A creates 3 plans (Plan A active with targets, Plan B planned sharing c_root, Plan C empty unestimated)
SELECT lives_ok(
  $$
    INSERT INTO public.learning_plans (id, title, description, start_date, target_date, priority, status)
    VALUES
      ('a4600000-0000-4000-8000-000000000001', 'Web Request Security Path', 'Deep dive into HTTP', '2026-07-01', '2026-08-31', 'high', 'active'),
      ('a4600000-0000-4000-8000-000000000002', 'Protocol Fundamentals Review', 'Cross-plan duplicate prevention test', '2026-07-01', '2026-09-30', 'medium', 'planned'),
      ('a4600000-0000-4000-8000-000000000003', 'Zero Denominator Empty Plan', 'Unestimated plan guard test', NULL, NULL, 'low', 'planned');

    INSERT INTO public.learning_targets (id, plan_id, concept_id, display_order, priority, status, notes)
    VALUES
      ('b4600000-0000-4000-8000-000000000001', 'a4600000-0000-4000-8000-000000000001', 'c4600000-0000-4000-8000-000000000001', 1, 'high', 'in_progress', 'Start with RFC 9110'),
      ('b4600000-0000-4000-8000-000000000002', 'a4600000-0000-4000-8000-000000000001', 'c4600000-0000-4000-8000-000000000002', 2, 'high', 'not_started', 'Check CL.TE'),
      ('b4600000-0000-4000-8000-000000000003', 'a4600000-0000-4000-8000-000000000002', 'c4600000-0000-4000-8000-000000000001', 1, 'medium', 'not_started', 'Shared concept in Plan B');
  $$,
  'learner creates plans and concept targets cleanly'
);

-- 15: Duplicate concept in same plan rejected
SELECT throws_ok(
  $$
    INSERT INTO public.learning_targets (plan_id, concept_id, display_order)
    VALUES ('a4600000-0000-4000-8000-000000000001', 'c4600000-0000-4000-8000-000000000001', 3)
  $$,
  '23505',
  NULL,
  'duplicate concept target in the same learning plan is rejected'
);

-- 16: Draft concept rejected in learning_targets
SELECT throws_ok(
  $$
    INSERT INTO public.learning_targets (plan_id, concept_id, display_order)
    VALUES ('a4600000-0000-4000-8000-000000000001', 'c4600000-0000-4000-8000-000000000003', 3)
  $$,
  '23514',
  NULL,
  'draft unpublished concepts cannot be attached to learning targets'
);

-- 17: Prerequisite incomplete count warning before root concept is completed
SELECT results_eq(
  $$
    SELECT incomplete_prerequisite_count
    FROM public.list_plan_targets_detailed('a4600000-0000-4000-8000-000000000001')
    WHERE id = 'b4600000-0000-4000-8000-000000000002'
  $$,
  $$ VALUES (1) $$,
  'target with incomplete prerequisite reports incomplete_prerequisite_count = 1 without blocking creation'
);

-- 18..19: Target reordering validation & atomic reorder
SELECT throws_ok(
  $$
    SELECT public.reorder_learning_targets(
      'a4600000-0000-4000-8000-000000000001',
      ARRAY['b4600000-0000-4000-8000-000000000001']::UUID[]
    )
  $$,
  '23514',
  NULL,
  'reorder_learning_targets rejects partial target ID arrays'
);

SELECT public.reorder_learning_targets(
  'a4600000-0000-4000-8000-000000000001',
  ARRAY[
    'b4600000-0000-4000-8000-000000000002',
    'b4600000-0000-4000-8000-000000000001'
  ]::UUID[]
);

SELECT results_eq(
  $$
    SELECT id::text, display_order
    FROM public.list_plan_targets_detailed('a4600000-0000-4000-8000-000000000001')
  $$,
  $$
    VALUES
      ('b4600000-0000-4000-8000-000000000002', 1),
      ('b4600000-0000-4000-8000-000000000001', 2)
  $$,
  'reorder_learning_targets updates target display sequence atomically'
);

-- 20: Completing root target syncs user_progress and clears prerequisite warning on child target
UPDATE public.learning_targets
SET status = 'completed'
WHERE id = 'b4600000-0000-4000-8000-000000000001';

SELECT results_eq(
  $$
    SELECT lt.incomplete_prerequisite_count, up.status
    FROM public.list_plan_targets_detailed('a4600000-0000-4000-8000-000000000001') AS lt
    INNER JOIN public.user_progress AS up
      ON up.user_id = '11111111-aaaa-4111-8111-111111111111'
     AND up.concept_id = 'c4600000-0000-4000-8000-000000000001'
    WHERE lt.id = 'b4600000-0000-4000-8000-000000000002'
  $$,
  $$ VALUES (0, 'completed'::text) $$,
  'completing root concept syncs user_progress and clears child incomplete_prerequisite_count'
);

-- 21..25: Study session validation constraints & overlap guard
SELECT throws_ok(
  $$
    INSERT INTO public.study_sessions (concept_id, session_date, duration_minutes)
    VALUES ('c4600000-0000-4000-8000-000000000001', '2026-07-05', 0)
  $$,
  '23514',
  NULL,
  'zero-duration study session is rejected'
);

SELECT throws_ok(
  $$
    INSERT INTO public.study_sessions (concept_id, session_date, duration_minutes)
    VALUES ('c4600000-0000-4000-8000-000000000001', '2026-07-05', 721)
  $$,
  '23514',
  NULL,
  'excessive >720 minute single study session is rejected'
);

SELECT throws_ok(
  $$
    INSERT INTO public.study_sessions (concept_id, session_date, started_at, ended_at, duration_minutes)
    VALUES ('c4600000-0000-4000-8000-000000000001', '2026-07-05', '2026-07-05 15:00:00+00', '2026-07-05 14:00:00+00', 60)
  $$,
  '23514',
  NULL,
  'ended_at earlier than started_at is rejected'
);

SELECT throws_ok(
  $$
    INSERT INTO public.study_sessions (concept_id, session_date, started_at, ended_at, duration_minutes)
    VALUES ('c4600000-0000-4000-8000-000000000001', '2026-07-05', '2026-07-05 14:00:00+00', '2026-07-05 14:15:00+00', 90)
  $$,
  '23514',
  NULL,
  'mismatched duration_minutes vs elapsed timestamp span is rejected'
);

-- Insert valid sessions (Sunday night 22:30 EDT = 02:30 UTC Monday + Monday morning EDT + un-planned session)
SELECT lives_ok(
  $$
    INSERT INTO public.study_sessions (
      plan_id, target_id, concept_id, session_date, started_at, ended_at, duration_minutes, notes
    )
    VALUES
      -- 2026-07-05 22:30..23:30 America/New_York (= 2026-07-06 02:30..03:30 UTC) -> Sunday July 5 local week
      ('a4600000-0000-4000-8000-000000000001', 'b4600000-0000-4000-8000-000000000001', 'c4600000-0000-4000-8000-000000000001', '2026-07-05', '2026-07-06 02:30:00+00', '2026-07-06 03:30:00+00', 60, 'Sunday late-night study in EDT'),
      -- 2026-07-06 10:00..11:30 America/New_York -> Monday July 6 local week
      ('a4600000-0000-4000-8000-000000000001', 'b4600000-0000-4000-8000-000000000002', 'c4600000-0000-4000-8000-000000000002', '2026-07-06', '2026-07-06 14:00:00+00', '2026-07-06 15:30:00+00', 90, 'Monday study in Plan A'),
      -- Un-planned manual session on c_child (Plan A target_id null, plan_id null)
      (NULL, NULL, 'c4600000-0000-4000-8000-000000000002', '2026-07-06', NULL, NULL, 30, 'Independent manual reading')
  $$,
  'valid timed and manual study sessions insert cleanly'
);

-- 26: Overlapping timed session across Plan B rejected (prevents double counting across plans)
SELECT throws_ok(
  $$
    INSERT INTO public.study_sessions (
      plan_id, target_id, concept_id, session_date, started_at, ended_at, duration_minutes
    )
    VALUES (
      'a4600000-0000-4000-8000-000000000002',
      'b4600000-0000-4000-8000-000000000003',
      'c4600000-0000-4000-8000-000000000001',
      '2026-07-06',
      '2026-07-06 14:30:00+00',
      '2026-07-06 15:00:00+00',
      30
    )
  $$,
  '23514',
  NULL,
  'overlapping timed session across a second plan is rejected'
);

-- 27..28: Timezone local calendar boundary (EDT Sunday vs UTC Monday)
SELECT results_eq(
  $$
    SELECT local_today::text, week_start::text, week_study_minutes, total_study_minutes
    FROM public.get_learning_dashboard_summary('2026-07-06 03:45:00+00'::timestamptz)
  $$,
  $$ VALUES ('2026-07-05', '2026-06-29', 60, 180) $$,
  'local EDT Sunday night (03:45 UTC Monday) keeps week_start at 2026-06-29 and includes only Sunday session'
);

SELECT results_eq(
  $$
    SELECT local_today::text, week_start::text, week_study_minutes, total_study_minutes
    FROM public.get_learning_dashboard_summary('2026-07-06 18:00:00+00'::timestamptz)
  $$,
  $$ VALUES ('2026-07-06', '2026-07-06', 120, 180) $$,
  'local EDT Monday week_start 2026-07-06 counts Monday 90m + 30m = 120m without double counting'
);

-- 29: DST Spring-Forward boundary check (2026-03-08 02:00 EST -> 03:00 EDT in America/New_York)
INSERT INTO public.study_sessions (
  concept_id, session_date, started_at, ended_at, duration_minutes, notes
)
VALUES (
  'c4600000-0000-4000-8000-000000000001',
  '2026-03-08',
  -- 2026-03-08 23:15 EDT = 2026-03-09 03:15 UTC (still Sunday in NY on DST transition day)
  '2026-03-09 03:15:00+00',
  '2026-03-09 03:45:00+00',
  30,
  'DST Sunday evening study'
);

SELECT results_eq(
  $$
    SELECT week_study_minutes
    FROM public.get_learning_dashboard_summary('2026-03-09 03:50:00+00'::timestamptz)
  $$,
  $$ VALUES (30) $$,
  'DST transition evening session in America/New_York stays within week ending 2026-03-08 instead of leaking into next UTC week'
);

-- 30..31: Cross-plan scoping (no double counting) + zero-denominator guard + user estimate source
SELECT results_eq(
  $$
    SELECT
      id::text,
      actual_minutes,
      (time_progress_pct IS NULL) AS time_pct_is_null,
      (topic_completion_pct IS NULL) AS topic_pct_is_null
    FROM public.list_learning_plan_summaries()
    ORDER BY id
  $$,
  $$
    VALUES
      ('a4600000-0000-4000-8000-000000000001', 150, false, false),
      ('a4600000-0000-4000-8000-000000000002', 0, false, false),
      ('a4600000-0000-4000-8000-000000000003', 0, true, true)
  $$,
  'plan summaries keep actual minutes scoped to plan_id without double counting and return NULL percentages for unestimated empty plan'
);

INSERT INTO public.learning_estimates (concept_id, estimated_minutes, source)
VALUES ('c4600000-0000-4000-8000-000000000002', 240, 'user');

SELECT results_eq(
  $$
    SELECT resolved_estimated_minutes, estimate_source, actual_minutes, remaining_minutes
    FROM public.list_plan_targets_detailed('a4600000-0000-4000-8000-000000000001')
    WHERE id = 'b4600000-0000-4000-8000-000000000002'
  $$,
  $$ VALUES (240, 'user_estimate'::text, 90, 150) $$,
  'user-provided estimate overrides concept default and computes remaining minutes distinct from actuals'
);

-- 32: Single active timer concurrency guard
SELECT throws_ok(
  $$
    INSERT INTO public.active_study_timers (concept_id)
    VALUES ('c4600000-0000-4000-8000-000000000001');
    INSERT INTO public.active_study_timers (concept_id)
    VALUES ('c4600000-0000-4000-8000-000000000002');
  $$,
  '23505',
  NULL,
  'second concurrent active timer for same user is rejected by PK constraint'
);

-- 33: Weekly/monthly learning goals evaluate distinct days & non-inflated study hours
INSERT INTO public.learning_goals (id, title, period_type, goal_type, target_value, start_date, end_date)
VALUES
  ('94600000-0000-4000-8000-000000000001', 'July Week 1 Hours', 'weekly', 'study_time', 10, '2026-07-06', '2026-07-12'),
  ('94600000-0000-4000-8000-000000000002', 'July Study Days', 'monthly', 'study_days', 5, '2026-07-01', '2026-07-31');

SELECT results_eq(
  $$
    SELECT eg.id::text, eg.actual_value::numeric
    FROM public.evaluate_learning_goals() AS eg
    WHERE eg.id IN (
      '94600000-0000-4000-8000-000000000001',
      '94600000-0000-4000-8000-000000000002'
    )
    ORDER BY eg.id
  $$,
  $$
    VALUES
      ('94600000-0000-4000-8000-000000000001', 2.00::numeric),
      ('94600000-0000-4000-8000-000000000002', 2::numeric)
  $$,
  'learning goals compute distinct local study hours and study days without overlapping inflation'
);

-- 34..35: User notes constraints (<= 1 linked entity, no draft concept link)
SELECT throws_ok(
  $$
    INSERT INTO public.user_notes (title, body_markdown, concept_id, resource_id)
    VALUES ('Invalid Multi-Link', 'Body', 'c4600000-0000-4000-8000-000000000001', 'd4600000-0000-4000-8000-000000000001')
  $$,
  '23514',
  NULL,
  'user_notes rejects linking more than one canonical entity per note'
);

SELECT throws_ok(
  $$
    INSERT INTO public.user_notes (title, body_markdown, concept_id)
    VALUES ('Invalid Draft Note', 'Body', 'c4600000-0000-4000-8000-000000000003')
  $$,
  '23514',
  NULL,
  'user_notes rejects linking unpublished draft concepts'
);

-- 36..37: Bookmarks uniqueness + graceful archived entity handling
INSERT INTO public.user_notes (id, title, body_markdown, tags, concept_id)
VALUES ('f4600000-0000-4000-8000-000000000001', 'Alpha HTTP Note', '<script>alert(1)</script> private study note', ARRAY['HTTP', 'RFC', 'HTTP'], 'c4600000-0000-4000-8000-000000000001');

INSERT INTO public.bookmarks (id, entity_type, entity_id, category_label)
VALUES
  ('e4600000-0000-4000-8000-000000000001', 'concept', 'c4600000-0000-4000-8000-000000000004', 'To Review'),
  ('e4600000-0000-4000-8000-000000000002', 'resource', 'd4600000-0000-4000-8000-000000000001', 'Reading');

SELECT throws_ok(
  $$
    INSERT INTO public.bookmarks (entity_type, entity_id)
    VALUES ('concept', 'c4600000-0000-4000-8000-000000000004')
  $$,
  '23505',
  NULL,
  'duplicate bookmark for same user and entity is rejected'
);

-- Admin archives c_arch -> Learner A's bookmark survives cleanly as unavailable without crashing
SELECT set_config('request.jwt.claim.sub', '33333333-cccc-4333-8333-333333333333', true);
UPDATE public.concepts SET status = 'archived' WHERE id = 'c4600000-0000-4000-8000-000000000004';
SELECT set_config('request.jwt.claim.sub', '11111111-aaaa-4111-8111-111111111111', true);

SELECT results_eq(
  $$
    SELECT is_available, entity_title, (destination_route IS NULL) AS no_route
    FROM public.list_user_bookmarks('concept')
    WHERE entity_id = 'c4600000-0000-4000-8000-000000000004'
  $$,
  $$ VALUES (false, 'Archived or unavailable concept'::text, true) $$,
  'archived bookmarked concept remains removable with graceful unavailable label'
);

-- 38..42: Cross-user isolation (Learner B) & Admin privacy isolation
SELECT set_config('request.jwt.claim.sub', '22222222-bbbb-4222-8222-222222222222', true);

SELECT results_eq(
  $$
    SELECT (
      (SELECT count(*) FROM public.learning_plans)
      + (SELECT count(*) FROM public.learning_targets)
      + (SELECT count(*) FROM public.study_sessions)
      + (SELECT count(*) FROM public.learning_goals)
      + (SELECT count(*) FROM public.user_notes)
      + (SELECT count(*) FROM public.bookmarks)
      + (SELECT count(*) FROM public.user_progress)
      + (SELECT count(*) FROM public.learning_estimates)
    )::int
  $$,
  $$ VALUES (0) $$,
  'Learner B sees zero private learning records belonging to Learner A across all tables'
);

SELECT throws_ok(
  $$
    INSERT INTO public.learning_plans (user_id, title)
    VALUES ('11111111-aaaa-4111-8111-111111111111', 'Spoofed Plan')
  $$,
  '42501',
  NULL,
  'Learner B cannot insert a learning plan spoofing Learner A user_id'
);

SELECT results_eq(
  $$
    WITH attempted AS (
      DELETE FROM public.user_notes WHERE id = 'f4600000-0000-4000-8000-000000000001' RETURNING id
    )
    SELECT count(*)::int FROM attempted
  $$,
  $$ VALUES (0) $$,
  'Learner B cannot delete Learner A private notes'
);

SELECT throws_ok(
  $$ SELECT * FROM public.list_plan_targets_detailed('a4600000-0000-4000-8000-000000000001') $$,
  '42501',
  NULL,
  'Learner B cannot inspect Learner A plan targets via aggregate RPC'
);

-- Switch to Administrator: administrators do NOT get silent access to learners' private notes or sessions
SELECT set_config('request.jwt.claim.sub', '33333333-cccc-4333-8333-333333333333', true);

SELECT results_eq(
  $$
    SELECT (
      (SELECT count(*) FROM public.user_notes)
      + (SELECT count(*) FROM public.study_sessions)
      + (SELECT count(*) FROM public.learning_plans)
    )::int
  $$,
  $$ VALUES (0) $$,
  'administrator cannot read another learner private notes, study sessions, or plans under strict RLS'
);

-- 43..44: Archive Plan A -> active_plans_count drops while historical study_sessions remain preserved
SELECT set_config('request.jwt.claim.sub', '11111111-aaaa-4111-8111-111111111111', true);

UPDATE public.learning_plans
SET status = 'archived'
WHERE id = 'a4600000-0000-4000-8000-000000000001';

SELECT results_eq(
  $$
    SELECT (lp.archived_at IS NOT NULL), d.active_plans_count, d.total_study_minutes
    FROM public.learning_plans AS lp
    CROSS JOIN public.get_learning_dashboard_summary('2026-07-06 18:00:00+00'::timestamptz) AS d
    WHERE lp.id = 'a4600000-0000-4000-8000-000000000001'
  $$,
  $$ VALUES (true, 0, 210) $$,
  'archiving a plan stamps archived_at, removes it from active plans, and preserves historical study minutes'
);

-- Verify non-empty normalized tags stored on Learner A note
SELECT results_eq(
  $$ SELECT tags FROM public.user_notes WHERE id = 'f4600000-0000-4000-8000-000000000001' $$,
  $$ VALUES (ARRAY['http', 'rfc']::text[]) $$,
  'user_notes normalizes and deduplicates lowercase tags cleanly'
);

SELECT * FROM finish();

ROLLBACK;
