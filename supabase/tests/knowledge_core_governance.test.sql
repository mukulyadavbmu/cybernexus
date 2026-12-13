-- Phase 4.3 Database & RLS Verification Tests (pgTAP)
-- Tests domains, recursive concepts, hierarchy cycle prevention, cross-domain memberships,
-- aliases, typed relationships, prerequisite cycle prevention, immutable revisions,
-- governance workflow transitions, rollback, RLS boundaries, and audit integrity.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(44);

-- 1. Schema & initial 30 SRS domains
SELECT has_table('public', 'domains', 'domains table exists');
SELECT has_table('public', 'concepts', 'concepts table exists');
SELECT has_table('public', 'concept_domain_memberships', 'concept_domain_memberships table exists');
SELECT has_table('public', 'concept_aliases', 'concept_aliases table exists');
SELECT has_table('public', 'concept_relationships', 'concept_relationships table exists');
SELECT has_table('public', 'concept_revisions', 'concept_revisions table exists');
SELECT has_table('public', 'revision_workflow_events', 'revision_workflow_events table exists');

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.domains WHERE status = 'published' $$,
  $$ VALUES (30) $$,
  'all 30 initial SRS domains are seeded as published'
);

-- 2. Create synthetic learner and administrator accounts
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    'aaaaaaaa-1111-1111-1111-111111111111',
    'authenticated',
    'authenticated',
    'phase43-learner@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Phase 4.3 Learner"}'::jsonb,
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'bbbbbbbb-2222-2222-2222-222222222222',
    'authenticated',
    'authenticated',
    'phase43-admin@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Phase 4.3 Admin"}'::jsonb,
    now(),
    now()
  );

INSERT INTO public.user_roles (user_id, role_id, assigned_by)
SELECT 'bbbbbbbb-2222-2222-2222-222222222222', r.id, NULL
FROM public.roles r
WHERE r.key = 'administrator';

-- 3. Switch to administrator context to exercise admin authoring & governance flows
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-2222-2222-222222222222","role":"authenticated"}', true);

-- Create an extensible 31st domain and a draft domain
SELECT lives_ok(
  $$ INSERT INTO public.domains (id, name, slug, description, display_order, status)
     VALUES
       ('d0000000-0000-0000-0000-000000000031', 'Space Systems Security', 'space-systems-security', 'Orbital and ground segment security.', 31, 'published'),
       ('d0000000-0000-0000-0000-000000000032', 'Unpublished Sandbox Domain', 'unpublished-sandbox-domain', 'Draft domain.', 32, 'draft') $$,
  'administrator can create extensible domains beyond the initial 30'
);

-- Create a 4-level recursive concept hierarchy + an independent prerequisite concept + draft concept
INSERT INTO public.concepts (
  id, canonical_id, slug, name, short_description, parent_concept_id, primary_domain_id, status, difficulty, estimated_minutes
)
SELECT
  'c0000000-0000-0000-0000-000000000001',
  'CNX-OS-ROOT',
  'linux-kernel',
  'Linux Kernel',
  'Core Linux operating system kernel.',
  NULL,
  d.id,
  'draft',
  'intermediate',
  45
FROM public.domains d WHERE d.slug = 'operating-systems-internals';

INSERT INTO public.concepts (
  id, canonical_id, slug, name, short_description, parent_concept_id, primary_domain_id, status, difficulty, estimated_minutes
)
SELECT
  'c0000000-0000-0000-0000-000000000002',
  'CNX-OS-MEM',
  'memory-management',
  'Memory Management',
  'Kernel virtual and physical memory management.',
  'c0000000-0000-0000-0000-000000000001',
  d.id,
  'draft',
  'intermediate',
  60
FROM public.domains d WHERE d.slug = 'operating-systems-internals';

INSERT INTO public.concepts (
  id, canonical_id, slug, name, short_description, parent_concept_id, primary_domain_id, status, difficulty, estimated_minutes
)
SELECT
  'c0000000-0000-0000-0000-000000000003',
  'CNX-OS-PAG',
  'paging',
  'Paging',
  'Hardware-assisted virtual memory paging.',
  'c0000000-0000-0000-0000-000000000002',
  d.id,
  'draft',
  'advanced',
  40
FROM public.domains d WHERE d.slug = 'operating-systems-internals';

INSERT INTO public.concepts (
  id, canonical_id, slug, name, short_description, parent_concept_id, primary_domain_id, status, difficulty, estimated_minutes
)
SELECT
  'c0000000-0000-0000-0000-000000000004',
  'CNX-OS-PTE',
  'page-table-permissions',
  'Page Table Permissions',
  'Read/write/execute page protection bits.',
  'c0000000-0000-0000-0000-000000000003',
  d.id,
  'draft',
  'advanced',
  30
FROM public.domains d WHERE d.slug = 'operating-systems-internals';

INSERT INTO public.concepts (
  id, canonical_id, slug, name, short_description, parent_concept_id, primary_domain_id, status, difficulty, estimated_minutes
)
SELECT
  'c0000000-0000-0000-0000-000000000005',
  'CNX-UNPUB-01',
  'secret-draft-concept',
  'Secret Draft Concept',
  'Unpublished draft concept.',
  NULL,
  d.id,
  'draft',
  'beginner',
  15
FROM public.domains d WHERE d.slug = 'computer-science-fundamentals';

-- Verify primary domain membership was synchronized automatically
SELECT results_eq(
  $$ SELECT membership_type FROM public.concept_domain_memberships
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' $$,
  $$ VALUES ('primary'::text) $$,
  'concept creation automatically registers primary domain membership'
);

-- Add secondary cross-domain membership
SELECT lives_ok(
  $$ INSERT INTO public.concept_domain_memberships (concept_id, domain_id, membership_type)
     SELECT 'c0000000-0000-0000-0000-000000000004', d.id, 'secondary'
     FROM public.domains d WHERE d.slug = 'exploit-development' $$,
  'concept can belong to multiple domains without duplicating canonical record'
);

-- Reject deleting primary domain membership directly
SELECT throws_ok(
  $$ DELETE FROM public.concept_domain_memberships
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND membership_type = 'primary' $$,
  '23514',
  NULL,
  'direct deletion of primary domain membership is rejected'
);

-- Test recursive ancestor traversal depth
SELECT results_eq(
  $$ SELECT count(*)::int FROM public.get_concept_ancestors('c0000000-0000-0000-0000-000000000004') $$,
  $$ VALUES (4) $$,
  'recursive ancestor query resolves arbitrary 4-level hierarchy'
);

-- Test hierarchy cycle prevention (self-parent and descendant-as-parent)
SELECT throws_ok(
  $$ UPDATE public.concepts SET parent_concept_id = id WHERE id = 'c0000000-0000-0000-0000-000000000001' $$,
  '23514',
  NULL,
  'self-parenting is rejected by check constraint and cycle trigger'
);

SELECT throws_ok(
  $$ UPDATE public.concepts SET parent_concept_id = 'c0000000-0000-0000-0000-000000000004'
     WHERE id = 'c0000000-0000-0000-0000-000000000001' $$,
  '23514',
  NULL,
  'hierarchy ancestor cycle is rejected at database boundary'
);

-- Test alias uniqueness and resolution
INSERT INTO public.concept_aliases (concept_id, alias, alias_type)
VALUES
  ('c0000000-0000-0000-0000-000000000004', 'PTE Permissions', 'abbreviation'),
  ('c0000000-0000-0000-0000-000000000005', 'Draft Secret Alias', 'acronym');

SELECT throws_ok(
  $$ INSERT INTO public.concept_aliases (concept_id, alias, alias_type)
     VALUES ('c0000000-0000-0000-0000-000000000004', '  pte permissions ', 'synonym') $$,
  '23505',
  NULL,
  'normalized duplicate alias on the same concept is rejected'
);

-- Test typed relationships, self-reference prevention, duplicate edge prevention, and prerequisite cycle prevention
SELECT lives_ok(
  $$ INSERT INTO public.concept_relationships (source_concept_id, target_concept_id, relationship_type)
     VALUES
       ('c0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000003', 'prerequisite'),
       ('c0000000-0000-0000-0000-000000000003', 'c0000000-0000-0000-0000-000000000002', 'prerequisite'),
       ('c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', 'implements') $$,
  'valid typed relationships are created'
);

SELECT throws_ok(
  $$ INSERT INTO public.concept_relationships (source_concept_id, target_concept_id, relationship_type)
     VALUES ('c0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000004', 'related_to') $$,
  '23514',
  NULL,
  'self-referencing relationship is rejected'
);

SELECT throws_ok(
  $$ INSERT INTO public.concept_relationships (source_concept_id, target_concept_id, relationship_type)
     VALUES ('c0000000-0000-0000-0000-000000000004', 'c0000000-0000-0000-0000-000000000003', 'prerequisite') $$,
  '23505',
  NULL,
  'duplicate equivalent relationship edge is rejected'
);

SELECT throws_ok(
  $$ INSERT INTO public.concept_relationships (source_concept_id, target_concept_id, relationship_type)
     VALUES ('c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000004', 'prerequisite') $$,
  '23514',
  NULL,
  'prerequisite cycle (004 -> 003 -> 002 -> 004) is rejected'
);

-- 4. Test revision creation, workflow enforcement, publication, immutability, and rollback
SELECT lives_ok(
  $$ SELECT public.create_concept_revision(
       'c0000000-0000-0000-0000-000000000004',
       'Page Table Permissions v1',
       'Controls R/W/X access on memory pages.',
       '## Overview\nPage table entries enforce memory isolation.',
       '[{"id":"sec-1","heading":"Protection Bits","bodyMarkdown":"NX, R/W, U/S flags.","order":1}]'::jsonb,
       '["Explain NX bit enforcement"]'::jsonb,
       '[]'::jsonb,
       'advanced',
       30,
       'Initial draft'
     ) $$,
  'administrator can create draft revision 1 via RPC'
);

-- Cannot publish directly from draft (must follow Draft -> Under Review -> Verified -> Published)
SELECT throws_ok(
  $$ SELECT public.publish_concept_revision(id, 'Skip review')
     FROM public.concept_revisions
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1 $$,
  '23514',
  NULL,
  'publishing directly from draft without review and verification is rejected'
);

-- Cannot bypass publish_concept_revision() via direct UPDATE
SELECT throws_ok(
  $$ UPDATE public.concept_revisions SET status = 'published'
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1 $$,
  '23514',
  NULL,
  'direct transition from draft to published is rejected'
);

-- Execute valid workflow: Draft -> Under Review -> Verified -> Published
SELECT results_eq(
  $$ SELECT (public.transition_revision_status(id, 'under_review', 'Ready for review')).status
     FROM public.concept_revisions
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1 $$,
  $$ VALUES ('under_review'::text) $$,
  'draft revision transitions to under_review'
);

-- Cannot mutate content while under_review
SELECT throws_ok(
  $$ UPDATE public.concept_revisions SET title = 'Tampered Under Review'
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1 $$,
  '23514',
  NULL,
  'revision content is immutable once submitted for review'
);

SELECT results_eq(
  $$ SELECT (public.transition_revision_status(id, 'verified', 'Technically accurate')).status
     FROM public.concept_revisions
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1 $$,
  $$ VALUES ('verified'::text) $$,
  'under_review revision transitions to verified'
);

SELECT results_eq(
  $$ SELECT (public.publish_concept_revision(id, 'Publish rev 1')).status
     FROM public.concept_revisions
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1 $$,
  $$ VALUES ('published'::text) $$,
  'verified revision publishes atomically'
);

-- Published revision cannot be edited or deleted
SELECT throws_ok(
  $$ UPDATE public.concept_revisions SET body_markdown = 'Silent overwrite'
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1 $$,
  '23514',
  NULL,
  'published revision cannot be silently overwritten'
);

SELECT throws_ok(
  $$ DELETE FROM public.concept_revisions
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1 $$,
  '42501',
  NULL,
  'revisions cannot be deleted'
);

-- Create revision 2, publish it, then verify revision 1 is preserved (archived) and rollback creates revision 3
SELECT public.create_concept_revision(
  'c0000000-0000-0000-0000-000000000004',
  'Page Table Permissions v2',
  'Updated summary v2',
  'Updated body v2',
  '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'advanced', 35, 'Second version'
);
SELECT public.transition_revision_status(id, 'under_review', 'Review v2')
FROM public.concept_revisions WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 2;
SELECT public.transition_revision_status(id, 'verified', 'Verify v2')
FROM public.concept_revisions WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 2;
SELECT public.publish_concept_revision(id, 'Publish v2')
FROM public.concept_revisions WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 2;

SELECT results_eq(
  $$ SELECT status FROM public.concept_revisions
     WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1 $$,
  $$ VALUES ('archived'::text) $$,
  'previous published revision 1 is preserved as archived when revision 2 publishes'
);

SELECT results_eq(
  $$ SELECT revision_number, status, title FROM public.rollback_concept_revision(
       (SELECT id FROM public.concept_revisions WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 1),
       'Rollback to v1'
     ) $$,
  $$ VALUES (3, 'draft'::text, 'Page Table Permissions v1'::text) $$,
  'rollback creates a new draft revision copying historical revision 1 without deleting revision 2'
);

SELECT set_config(
  'test.rev3_id',
  (SELECT id::text FROM public.concept_revisions WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' AND revision_number = 3),
  true
);

-- 5. Learner visibility, negative permission & RLS checks
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"aaaaaaaa-1111-1111-1111-111111111111","role":"authenticated"}', true);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.domains WHERE slug = 'unpublished-sandbox-domain' $$,
  $$ VALUES (0) $$,
  'learner cannot view draft domains'
);

SELECT results_eq(
  $$ SELECT slug FROM public.concepts WHERE id IN (
    'c0000000-0000-0000-0000-000000000001',
    'c0000000-0000-0000-0000-000000000002',
    'c0000000-0000-0000-0000-000000000003',
    'c0000000-0000-0000-0000-000000000004'
  ) ORDER BY slug $$,
  $$ VALUES ('page-table-permissions'::text) $$,
  'learner sees only published concepts and never sees draft concepts'
);

SELECT results_eq(
  $$ SELECT revision_number FROM public.concept_revisions WHERE concept_id = 'c0000000-0000-0000-0000-000000000004' $$,
  $$ VALUES (2) $$,
  'learner sees only the currently published revision (rev 2), not archived rev 1 or draft rev 3'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.resolve_concept_by_alias('Draft Secret Alias') $$,
  $$ VALUES (0) $$,
  'alias resolution does not expose unpublished concepts to learners'
);

SELECT results_eq(
  $$ SELECT slug FROM public.resolve_concept_by_alias('pte permissions') $$,
  $$ VALUES ('page-table-permissions'::text) $$,
  'alias resolution returns canonical published concept case-insensitively'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.concept_relationships WHERE source_concept_id IN (
    'c0000000-0000-0000-0000-000000000001',
    'c0000000-0000-0000-0000-000000000002',
    'c0000000-0000-0000-0000-000000000003',
    'c0000000-0000-0000-0000-000000000004'
  ) $$,
  $$ VALUES (0) $$,
  'relationships pointing to unpublished concepts (003/002/001 are draft) are hidden from learners'
);

SELECT throws_ok(
  $$ INSERT INTO public.domains (name, slug, status) VALUES ('Rogue Domain', 'rogue-domain', 'published') $$,
  '42501',
  NULL,
  'learner cannot create domains'
);

SELECT throws_ok(
  $$ SELECT public.create_concept_revision('c0000000-0000-0000-0000-000000000004', 'Rogue Edit') $$,
  '42501',
  NULL,
  'learner cannot create concept revisions via RPC'
);

SELECT throws_ok(
  $$ SELECT public.publish_concept_revision(current_setting('test.rev3_id')::uuid, 'Rogue publish') $$,
  '42501',
  NULL,
  'learner cannot publish revisions even with known revision UUID'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.revision_workflow_events $$,
  $$ VALUES (0) $$,
  'learner cannot read governance revision_workflow_events'
);

-- 6. Anonymous access check (published readable, unpublished hidden, writes denied)
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{}', true);

SELECT results_eq(
  $$ SELECT slug FROM public.concepts WHERE id IN (
    'c0000000-0000-0000-0000-000000000001',
    'c0000000-0000-0000-0000-000000000002',
    'c0000000-0000-0000-0000-000000000003',
    'c0000000-0000-0000-0000-000000000004'
  ) $$,
  $$ VALUES ('page-table-permissions'::text) $$,
  'anonymous reader can view published concepts'
);

SELECT throws_ok(
  $$ SELECT count(*) FROM public.revision_workflow_events $$,
  '42501',
  NULL,
  'anonymous reader cannot access revision_workflow_events'
);

-- 7. Verify administrator audit trail recorded key governance events
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"bbbbbbbb-2222-2222-2222-222222222222","role":"authenticated"}', true);

SELECT ok(
  (SELECT count(*) >= 4 FROM public.audit_events WHERE action IN ('concept.created', 'revision.published', 'revision.rollback_created', 'concept_relationship.added')),
  'audit_events records concept, relationship, publication, and rollback governance actions'
);

SELECT * FROM finish();

ROLLBACK;
