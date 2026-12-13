-- Phase 4.2 Database & RLS Verification Tests (pgTAP)
-- Run locally with: npx supabase test db

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(27);

-- 1. Schema & RLS presence
SELECT has_table('public', 'profiles', 'profiles table exists');
SELECT has_table('public', 'roles', 'roles table exists');
SELECT has_table('public', 'user_roles', 'user_roles table exists');
SELECT has_table('public', 'audit_events', 'audit_events table exists');

SELECT results_eq(
  $$ SELECT key FROM public.roles ORDER BY key $$,
  $$ VALUES ('administrator'::text), ('learner'::text) $$,
  'only SRS initial roles (administrator, learner) are seeded'
);

-- 2. Create two isolated synthetic auth users (trigger initializes profiles + learner role + audit)
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    '11111111-1111-1111-1111-111111111111',
    'authenticated',
    'authenticated',
    'learner-test@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Test Learner"}'::jsonb,
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '22222222-2222-2222-2222-222222222222',
    'authenticated',
    'authenticated',
    'admin-test@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Test Admin"}'::jsonb,
    now(),
    now()
  );

-- Promote second synthetic user to administrator via privileged migration/postgres context
INSERT INTO public.user_roles (user_id, role_id, assigned_by)
SELECT '22222222-2222-2222-2222-222222222222', r.id, NULL
FROM public.roles r
WHERE r.key = 'administrator';

-- 3. Verify automatic profile creation & default learner role assignment
SELECT results_eq(
  $$ SELECT display_name FROM public.profiles WHERE id = '11111111-1111-1111-1111-111111111111' $$,
  $$ VALUES ('Test Learner'::text) $$,
  'new auth user receives initialized profile with display_name'
);

SELECT results_eq(
  $$ SELECT r.key FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id WHERE ur.user_id = '11111111-1111-1111-1111-111111111111' $$,
  $$ VALUES ('learner'::text) $$,
  'new auth user automatically receives learner role only'
);

-- 4. Duplicate role prevention
SELECT throws_ok(
  $$ INSERT INTO public.user_roles (user_id, role_id)
     SELECT '11111111-1111-1111-1111-111111111111', r.id FROM public.roles r WHERE r.key = 'learner' $$,
  '23505',
  NULL,
  'duplicate user_roles assignment is rejected by unique constraint'
);

-- 5. Anonymous context checks
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{}', true);

SELECT throws_ok(
  $$ SELECT count(*) FROM public.profiles $$,
  '42501',
  NULL,
  'anon cannot read profiles'
);

SELECT throws_ok(
  $$ SELECT count(*) FROM public.user_roles $$,
  '42501',
  NULL,
  'anon cannot read user_roles'
);

SELECT throws_ok(
  $$ SELECT count(*) FROM public.audit_events $$,
  '42501',
  NULL,
  'anon cannot read audit_events'
);

SELECT throws_ok(
  $$ SELECT count(*) FROM public.roles $$,
  '42501',
  NULL,
  'anon cannot read roles'
);

-- 6. Authenticated learner context checks
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

SELECT results_eq(
  $$ SELECT id FROM public.profiles $$,
  $$ VALUES ('11111111-1111-1111-1111-111111111111'::uuid) $$,
  'learner can read only their own profile'
);

SELECT lives_ok(
  $$ UPDATE public.profiles SET display_name = 'Updated Learner' WHERE id = '11111111-1111-1111-1111-111111111111' $$,
  'learner can update own permitted profile fields'
);

SELECT results_eq(
  $$ UPDATE public.profiles SET display_name = 'Hijacked' WHERE id = '22222222-2222-2222-2222-222222222222' RETURNING id $$,
  $$ SELECT id FROM public.profiles WHERE false $$,
  'learner cannot update another user profile'
);

SELECT throws_ok(
  $$ INSERT INTO public.user_roles (user_id, role_id)
     SELECT '11111111-1111-1111-1111-111111111111', r.id FROM public.roles r WHERE r.key = 'administrator' $$,
  '42501',
  NULL,
  'learner cannot self-assign administrator role'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.audit_events $$,
  $$ VALUES (0) $$,
  'learner cannot read administrative audit_events'
);

SELECT results_eq(
  $$ SELECT private.current_user_has_role('administrator') $$,
  $$ VALUES (false) $$,
  'role helper returns false for learner checking administrator role'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.user_roles WHERE user_id = '22222222-2222-2222-2222-222222222222' $$,
  $$ VALUES (0) $$,
  'learner cannot read another user role assignments'
);

SELECT throws_ok(
  $$ INSERT INTO public.profiles (id, display_name) VALUES ('33333333-3333-3333-3333-333333333333', 'Fake') $$,
  '42501',
  NULL,
  'learner cannot insert arbitrary profiles'
);

SELECT throws_ok(
  $$ UPDATE public.profiles SET id = '33333333-3333-3333-3333-333333333333' WHERE id = '11111111-1111-1111-1111-111111111111' $$,
  '42501',
  NULL,
  'learner cannot update profile identity column'
);

SELECT throws_ok(
  $$ INSERT INTO public.roles (key, name) VALUES ('superadmin', 'Super Admin') $$,
  '42501',
  NULL,
  'learner cannot insert new role definitions'
);

SELECT throws_ok(
  $$ INSERT INTO public.audit_events (action, entity_type) VALUES ('forged.event', 'profile') $$,
  '42501',
  NULL,
  'learner cannot insert forged audit_events'
);

-- 7. Authenticated administrator context checks
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}', true);

SELECT results_eq(
  $$ SELECT private.current_user_has_role('administrator') $$,
  $$ VALUES (true) $$,
  'role helper returns true for administrator user'
);

SELECT ok(
  (SELECT count(*) >= 2 FROM public.user_roles),
  'administrator can read user_roles across accounts'
);

SELECT ok(
  (SELECT count(*) >= 3 FROM public.audit_events),
  'administrator can read audit_events'
);

SELECT throws_ok(
  $$ DELETE FROM public.audit_events $$,
  '42501',
  NULL,
  'even administrator cannot delete audit_events via authenticated API'
);

SELECT * FROM finish();

ROLLBACK;
