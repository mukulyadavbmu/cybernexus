BEGIN;
SELECT plan(30);

-- 1. Schema-wide RLS & SECURITY DEFINER Audit Invariants
SELECT is(
  (SELECT count(*)::INTEGER FROM pg_tables WHERE schemaname = 'public' AND rowsecurity = FALSE),
  0,
  'All public schema tables must have Row Level Security enabled'
);

SELECT is(
  (
    SELECT count(*)::INTEGER
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname IN ('public', 'private')
      AND p.prosecdef = TRUE
      AND NOT ('search_path=' = ANY(COALESCE(p.proconfig, ARRAY[]::TEXT[]))
               OR 'search_path=""' = ANY(COALESCE(p.proconfig, ARRAY[]::TEXT[])))
  ),
  0,
  'All SECURITY DEFINER functions in public and private must pin search_path'
);

SELECT is(
  (
    SELECT count(*)::INTEGER
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND pg_catalog.array_to_string(p.proacl, ',') ~ '(^|,)='
  ),
  0,
  'No public schema RPC should retain default PUBLIC execute grants'
);

-- 2. Hardened SSRF & URL Safety Bypass Tests
SELECT is(private.is_safe_external_url('http://127.1/admin'), FALSE, 'SSRF blocks shorthand loopback 127.1');
SELECT is(private.is_safe_external_url('http://10.1/internal'), FALSE, 'SSRF blocks shorthand RFC1918 10.1');
SELECT is(private.is_safe_external_url('http://192.168.1/router'), FALSE, 'SSRF blocks shorthand 192.168.1');
SELECT is(private.is_safe_external_url('http://0x7f.0.0.1/'), FALSE, 'SSRF blocks dotted hex IPv4');
SELECT is(private.is_safe_external_url('http://0177.0.0.1/'), FALSE, 'SSRF blocks leading-zero octal IPv4');
SELECT is(private.is_safe_external_url('http://127.000.000.001/'), FALSE, 'SSRF blocks zero-padded octets');
SELECT is(private.is_safe_external_url('http://2130706433/'), FALSE, 'SSRF blocks integer IP');
SELECT is(private.is_safe_external_url('http://[0000::1]/'), FALSE, 'SSRF blocks zero-padded IPv6 loopback 0000::1');
SELECT is(private.is_safe_external_url('http://[0:0::1]/'), FALSE, 'SSRF blocks zero-padded IPv6 loopback 0:0::1');
SELECT is(private.is_safe_external_url('http://[::ffff:7f00:1]/'), FALSE, 'SSRF blocks IPv4-mapped IPv6 ::ffff:');
SELECT is(private.is_safe_external_url('http://[fd00:ec2::254]/latest'), FALSE, 'SSRF blocks IPv6 AWS IMDS');
SELECT is(private.is_safe_external_url('http://[ff02::1]/'), FALSE, 'SSRF blocks IPv6 multicast');
SELECT is(private.is_safe_external_url('http://[fe80::1]/'), FALSE, 'SSRF blocks IPv6 link-local');
SELECT is(private.is_safe_external_url('http://metadata.goog/computeMetadata/v1/'), FALSE, 'SSRF blocks metadata.goog');
SELECT is(private.is_safe_external_url('http://100.100.100.200/latest'), FALSE, 'SSRF blocks CGNAT/cloud metadata');
SELECT is(private.is_safe_external_url('http://198.18.0.1/bench'), FALSE, 'SSRF blocks RFC2544 benchmarking net');
SELECT is(private.is_safe_external_url('https://example.com\@127.0.0.1/'), FALSE, 'SSRF blocks backslash/@ authority confusion');
SELECT is(private.is_safe_external_url('https://user:pass@owasp.org/'), FALSE, 'SSRF blocks embedded URL credentials');
SELECT is(private.is_safe_external_url('https://datatracker.ietf.org/doc/html/rfc8446'), TRUE, 'Allows safe HTTPS RFC documentation URL');
SELECT is(private.is_safe_external_url('https://[2606:4700:4700::1111]/'), TRUE, 'Allows valid public global unicast IPv6');

-- 3. End-to-end Role Isolation & Privilege Boundaries
INSERT INTO auth.users (id, email)
VALUES
  ('aaaaaaaa-1200-4000-8000-000000000001', 'p12-admin@example.com'),
  ('bbbbbbbb-1200-4000-8000-000000000002', 'p12-learner-a@example.com'),
  ('cccccccc-1200-4000-8000-000000000003', 'p12-learner-b@example.com');

INSERT INTO public.user_roles (user_id, role_id)
SELECT 'aaaaaaaa-1200-4000-8000-000000000001', id
FROM public.roles
WHERE key = 'administrator';

-- Learner A creates a private note
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-1200-4000-8000-000000000002","role":"authenticated"}', TRUE);
INSERT INTO public.user_notes (user_id, title, body_markdown)
VALUES ('bbbbbbbb-1200-4000-8000-000000000002', 'Learner A Private Note', 'Private cryptographic study secret');

-- Even an administrator cannot implicitly SELECT another learner''s private notes under RLS
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1200-4000-8000-000000000001","role":"authenticated"}', TRUE);
SELECT is(
  (SELECT count(*)::INTEGER FROM public.user_notes WHERE title = 'Learner A Private Note'),
  0,
  'Administrators cannot implicitly read private learner user_notes via RLS'
);

-- Learner cannot escalate privileges by inserting into public.user_roles
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-1200-4000-8000-000000000002","role":"authenticated"}', TRUE);
SELECT throws_ok(
  $$ INSERT INTO public.user_roles (user_id, role_id)
     SELECT 'bbbbbbbb-1200-4000-8000-000000000002', id FROM public.roles WHERE key = 'administrator' $$,
  '42501',
  NULL,
  'Learners cannot grant themselves administrator roles'
);

-- Learner sees 0 rows in audit_events under RLS
SELECT is(
  (SELECT count(*)::INTEGER FROM public.audit_events),
  0,
  'Learners see 0 rows in public.audit_events under RLS'
);

-- Anonymous users cannot invoke admin RPC rebuild_search_documents or submit_ingestion_job
RESET ROLE;
SET LOCAL ROLE anon;
SELECT throws_ok(
  $$ SELECT public.rebuild_search_documents() $$,
  '42501',
  NULL,
  'Anonymous role cannot call rebuild_search_documents'
);

SELECT throws_ok(
  $$ SELECT public.submit_ingestion_job(p_source_type => 'url_submission', p_target_entity_type => 'resource', p_submitted_url => 'https://example.org') $$,
  '42501',
  NULL,
  'Anonymous role cannot call submit_ingestion_job'
);

-- Learner cannot invoke admin-only ingestion or publication RPCs
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-1200-4000-8000-000000000002","role":"authenticated"}', TRUE);
SELECT throws_ok(
  $$ SELECT public.submit_ingestion_job(p_source_type => 'url_submission', p_target_entity_type => 'resource', p_submitted_url => 'https://example.org') $$,
  '42501',
  NULL,
  'Learner role cannot submit staged ingestion jobs'
);

SELECT throws_ok(
  $$ SELECT public.publish_concept_revision('00000000-0000-4000-8000-000000000001'::UUID) $$,
  '42501',
  NULL,
  'Learner role cannot call publish_concept_revision'
);

RESET ROLE;
SELECT * FROM finish();
ROLLBACK;
