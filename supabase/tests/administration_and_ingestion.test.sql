-- Phase 8 Administration & Staged Content Ingestion pgTAP Suite
-- Tests staged tables, administrator-only RLS, learner/anon denials, SSRF URL rejection,
-- validation & partial batch failure isolation, duplicate detection (canonical & within-batch),
-- explicit review & publication gates, search_documents integration, ai_generated provenance,
-- event immutability, audit events, and admin activity summary metrics.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(41);

-- 1..3: Schema table existence
SELECT has_table('public', 'ingestion_jobs', 'ingestion_jobs table exists');
SELECT has_table('public', 'ingestion_items', 'ingestion_items table exists');
SELECT has_table('public', 'ingestion_job_events', 'ingestion_job_events table exists');

-- Seed synthetic test users: Learner and Administrator
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    '77777777-aaaa-4777-8777-777777777777',
    'authenticated', 'authenticated',
    'phase8-learner@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Phase 8 Learner"}'::jsonb, now(), now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    '88888888-bbbb-4888-8888-888888888888',
    'authenticated', 'authenticated',
    'phase8-admin@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(), '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Phase 8 Admin"}'::jsonb, now(), now()
  );

INSERT INTO public.user_roles (user_id, role_id, assigned_by)
SELECT '88888888-bbbb-4888-8888-888888888888', r.id, '88888888-bbbb-4888-8888-888888888888'
FROM public.roles AS r WHERE r.key = 'administrator'
ON CONFLICT DO NOTHING;

-- Verify seed domain exists for concept tests (network-security & cryptography)
INSERT INTO public.domains (slug, name, description, status, display_order)
VALUES
  ('network-security', 'Network Security', 'Network protocols & defense.', 'published', 1),
  ('cryptography', 'Cryptography', 'Applied cryptography & PKI.', 'published', 2)
ON CONFLICT (slug) DO NOTHING;

-- 4..6: Direct non-RPC write guard + SSRF rejections
SELECT throws_ok(
  $$
    INSERT INTO public.ingestion_items (
      job_id, row_index, target_type, source_type, title_preview, workflow_status, submitted_by
    ) VALUES (
      gen_random_uuid(), 0, 'concept', 'manual', 'BypassAttempt', 'published',
      '88888888-bbbb-4888-8888-888888888888'
    )
  $$,
  '42501',
  NULL,
  'Guard trigger blocks direct table writes bypassing ingestion RPCs'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '88888888-bbbb-4888-8888-888888888888', true);

SELECT throws_ok(
  $$
    SELECT public.submit_ingestion_job(
      'url_submission', 'resource', 'localhost-ssrf', NULL, NULL, NULL,
      'http://127.0.0.1:8080/internal-admin', NULL,
      '[{"target_type":"resource","title":"Bad SSRF","slug":"bad-ssrf","url":"http://127.0.0.1:8080/internal-admin","resource_type_key":"article_blog"}]'::jsonb
    )
  $$,
  '23514',
  NULL,
  'SSRF guard rejects loopback URL submission at RPC boundary'
);

SELECT throws_ok(
  $$
    SELECT public.submit_ingestion_job(
      'url_submission', 'resource', 'metadata-ssrf', NULL, NULL, NULL,
      'http://169.254.169.254/latest/meta-data/', NULL,
      '[{"target_type":"resource","title":"Bad AWS Meta","slug":"bad-aws-meta","url":"http://169.254.169.254/latest/meta-data/","resource_type_key":"article_blog"}]'::jsonb
    )
  $$,
  '23514',
  NULL,
  'SSRF guard rejects cloud metadata link-local URL submission'
);

-- 7..11: Mixed JSON batch import (1 valid concept + 1 invalid/SSRF resource) -> partial validation isolation
WITH submitted AS (
  SELECT public.submit_ingestion_job(
    'json_import',
    'mixed',
    'phase8-mixed-batch.json',
    'application/json',
    1024,
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    NULL,
    NULL,
    '[
      {
        "target_type": "concept",
        "name": "Zero Trust Network Architecture",
        "slug": "zero-trust-network-architecture-p8",
        "primary_domain_slug": "network-security",
        "secondary_domain_slugs": ["cryptography"],
        "difficulty": "intermediate",
        "estimated_minutes": 45,
        "short_description": "Verify explicitly, use least privilege, assume breach.",
        "body_markdown": "## Core Principles\nZero Trust removes implicit network trust zones.",
        "aliases": [{"alias": "ZTNA-P8", "alias_type": "acronym"}]
      },
      {
        "target_type": "resource",
        "title": "Blocked Private Router Link",
        "slug": "blocked-private-router-p8",
        "url": "http://192.168.1.1/config",
        "resource_type_key": "article_blog"
      }
    ]'::jsonb
  ) AS payload
)
SELECT set_config('app.test_mixed_job_id', (payload->'job'->>'id'), true) FROM submitted;

SELECT is(
  (SELECT valid_items FROM public.ingestion_jobs WHERE id = current_setting('app.test_mixed_job_id')::uuid),
  1,
  'Mixed batch records 1 valid staged item without dropping the batch'
);

SELECT is(
  (SELECT invalid_items FROM public.ingestion_jobs WHERE id = current_setting('app.test_mixed_job_id')::uuid),
  1,
  'Mixed batch isolates 1 invalid SSRF row into invalid_items'
);

SELECT is(
  (SELECT workflow_status FROM public.ingestion_items WHERE job_id = current_setting('app.test_mixed_job_id')::uuid AND row_index = 0),
  'awaiting_review',
  'Valid batch row enters awaiting_review workflow status (not auto-published)'
);

SELECT is(
  (SELECT workflow_status FROM public.ingestion_items WHERE job_id = current_setting('app.test_mixed_job_id')::uuid AND row_index = 1),
  'failed',
  'Invalid SSRF batch row enters failed workflow status with error details'
);

SELECT is(
  (SELECT COUNT(*)::int FROM public.concepts WHERE slug = 'zero-trust-network-architecture-p8'),
  0,
  'Staged concept does not appear in canonical concepts before explicit approval and publish'
);

-- 12..13: Cannot approve invalid item, cannot publish unapproved item
SELECT throws_ok(
  $$
    SELECT * FROM public.review_ingestion_items(
      ARRAY[(SELECT id FROM public.ingestion_items WHERE job_id = current_setting('app.test_mixed_job_id')::uuid AND row_index = 1)],
      'approved',
      'Attempt invalid approval'
    )
  $$,
  '23514',
  NULL,
  'Invalid staged item cannot be approved'
);

SELECT is(
  (
    (public.publish_ingestion_items(
      ARRAY[(SELECT id FROM public.ingestion_items WHERE job_id = current_setting('app.test_mixed_job_id')::uuid AND row_index = 0)],
      'published',
      false
    )->'failed_items') -> 0 ->> 'id'
  )::uuid,
  (SELECT id FROM public.ingestion_items WHERE job_id = current_setting('app.test_mixed_job_id')::uuid AND row_index = 0),
  'Unapproved (awaiting_review) item cannot be published and records structured failure'
);

-- Reset row 0 back to awaiting_review after publish guard test failed it so workflow continues cleanly
SELECT set_config('app.test_concept_item_id', (
  SELECT id::text FROM public.ingestion_items WHERE job_id = current_setting('app.test_mixed_job_id')::uuid AND row_index = 0
), true);

-- Return failed-due-to-unapproved row 0 cleanly? Wait: since row 0 is valid, returning to awaiting_review is permitted!
SELECT is(
  (SELECT workflow_status FROM public.review_ingestion_items(
    ARRAY[current_setting('app.test_concept_item_id')::uuid],
    'awaiting_review',
    'Returned to awaiting review after guard test'
  ) LIMIT 1),
  'awaiting_review',
  'Valid item can be returned to awaiting_review queue cleanly'
);

-- 14..18: Negative permission checks for Learner and Anon
SELECT set_config('request.jwt.claim.sub', '77777777-aaaa-4777-8777-777777777777', true);

SELECT is(
  (SELECT COUNT(*)::int FROM public.ingestion_jobs),
  0,
  'Learner RLS blocks reading ingestion_jobs'
);

SELECT is(
  (SELECT COUNT(*)::int FROM public.ingestion_items),
  0,
  'Learner RLS blocks reading ingestion_items'
);

SELECT throws_ok(
  $$
    SELECT public.submit_ingestion_job(
      'manual', 'concept', 'learner-attempt', NULL, NULL, NULL, NULL, NULL,
      '[{"target_type":"concept","name":"Forbidden Concept","slug":"forbidden-concept","primary_domain_slug":"network-security"}]'::jsonb
    )
  $$,
  '42501',
  NULL,
  'Learner cannot invoke submit_ingestion_job'
);

SELECT throws_ok(
  $$
    SELECT * FROM public.review_ingestion_items(
      ARRAY[current_setting('app.test_concept_item_id')::uuid],
      'approved',
      'Learner bypass attempt'
    )
  $$,
  '42501',
  NULL,
  'Learner cannot approve staged ingestion items'
);

SELECT throws_ok(
  $$ SELECT public.get_admin_activity_summary() $$,
  '42501',
  NULL,
  'Learner cannot query get_admin_activity_summary'
);

SET LOCAL ROLE anon;
SELECT throws_ok(
  $$ SELECT public.check_ingestion_duplicates('[]'::jsonb) $$,
  '42501',
  NULL,
  'Anonymous caller is denied check_ingestion_duplicates'
);

-- Switch back to Administrator for review, publication, duplicate & AI tests
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '88888888-bbbb-4888-8888-888888888888', true);

-- 19..22: Approve and publish staged concept -> canonical concept, revision, aliases, search index
SELECT is(
  (SELECT workflow_status FROM public.review_ingestion_items(
    ARRAY[current_setting('app.test_concept_item_id')::uuid],
    'approved',
    'Verified structure and accuracy'
  ) LIMIT 1),
  'approved',
  'Administrator can approve valid staged concept item'
);

SELECT is(
  jsonb_array_length(
    public.publish_ingestion_items(
      ARRAY[current_setting('app.test_concept_item_id')::uuid],
      'published',
      false
    )->'succeeded_ids'
  ),
  1,
  'Approved concept item publishes cleanly via publish_ingestion_items'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM public.concepts
    WHERE slug = 'zero-trust-network-architecture-p8'
      AND status = 'published'
      AND published_revision_id IS NOT NULL
  ),
  'Published ingestion item creates published canonical concept and revision'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM public.search_documents
    WHERE slug = 'zero-trust-network-architecture-p8'
      AND entity_type = 'concept'
  ),
  'Published concept from ingestion automatically populates search_documents projection'
);

-- 23..24: Cannot re-review already published item
SELECT throws_ok(
  $$
    SELECT * FROM public.review_ingestion_items(
      ARRAY[current_setting('app.test_concept_item_id')::uuid],
      'rejected',
      'Attempt after publication'
    )
  $$,
  '23514',
  NULL,
  'Already published ingestion item cannot revert through review_ingestion_items'
);

-- Duplicate check RPC detects canonical concept AND within-batch duplicates
SELECT ok(
  jsonb_array_length(
    (public.check_ingestion_duplicates('[
      {"row_index":0,"target_type":"concept","name":"Zero Trust Network Architecture","slug":"zero-trust-network-architecture-p8"},
      {"row_index":1,"target_type":"resource","title":"NIST ZTA","slug":"nist-zta-p8","url":"https://csrc.nist.gov/pubs/sp/800/207/final/p8-test"},
      {"row_index":2,"target_type":"resource","title":"NIST ZTA","slug":"nist-zta-p8-copy","url":"https://csrc.nist.gov/pubs/sp/800/207/final/p8-test?utm_source=test"}
    ]'::jsonb)->0->'duplicates')
  ) >= 1
  AND jsonb_array_length(
    (public.check_ingestion_duplicates('[
      {"row_index":0,"target_type":"concept","name":"Zero Trust Network Architecture","slug":"zero-trust-network-architecture-p8"},
      {"row_index":1,"target_type":"resource","title":"NIST ZTA","slug":"nist-zta-p8","url":"https://csrc.nist.gov/pubs/sp/800/207/final/p8-test"},
      {"row_index":2,"target_type":"resource","title":"NIST ZTA","slug":"nist-zta-p8-copy","url":"https://csrc.nist.gov/pubs/sp/800/207/final/p8-test?utm_source=test"}
    ]'::jsonb)->2->'duplicates')
  ) >= 1,
  'check_ingestion_duplicates detects canonical concepts and within-batch canonical URL duplicates'
);

-- 25..28: CSV batch with duplicate blocking vs partial batch publication success
WITH csv_job AS (
  SELECT public.submit_ingestion_job(
    'csv_import',
    'resource',
    'phase8-resources.csv',
    'text/csv',
    512,
    'fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210',
    NULL,
    NULL,
    '[
      {
        "target_type": "resource",
        "title": "NIST SP 800-207 Zero Trust Architecture",
        "slug": "nist-sp-800-207-p8",
        "url": "https://csrc.nist.gov/pubs/sp/800/207/final/p8-test",
        "resource_type_key": "standard_specification",
        "concept_slugs": ["zero-trust-network-architecture-p8"]
      },
      {
        "target_type": "resource",
        "title": "NIST SP 800-207 Duplicate Row",
        "slug": "nist-sp-800-207-dup-p8",
        "url": "https://csrc.nist.gov/pubs/sp/800/207/final/p8-test?utm_medium=email",
        "resource_type_key": "standard_specification"
      }
    ]'::jsonb
  ) AS payload
)
SELECT
  set_config('app.test_csv_job_id', (payload->'job'->>'id'), true),
  set_config('app.test_res_item_1', (payload->'items'->0->>'id'), true),
  set_config('app.test_res_item_2', (payload->'items'->1->>'id'), true)
FROM csv_job;

SELECT is(
  (SELECT has_duplicates FROM public.ingestion_items WHERE id = current_setting('app.test_res_item_2')::uuid),
  true,
  'Within-batch canonical URL duplicate is automatically flagged on row 2'
);

SELECT is(
  (SELECT COUNT(*)::int FROM public.review_ingestion_items(
    ARRAY[current_setting('app.test_res_item_1')::uuid, current_setting('app.test_res_item_2')::uuid],
    'approved',
    'Batch review approved'
  )),
  2,
  'Batch review approves both valid resource rows'
);
-- Assert exact test for batch approve + partial publish:
WITH pub_res AS (
  SELECT public.publish_ingestion_items(
    ARRAY[current_setting('app.test_res_item_1')::uuid, current_setting('app.test_res_item_2')::uuid],
    'published',
    false
  ) AS res
)
SELECT set_config('app.test_pub_res', res::text, true) FROM pub_res;

-- Fix assertion count alignment: above query wasn't a pgTAP check; let's assert cleanly on pub_res + jobs
SELECT is(
  jsonb_array_length((current_setting('app.test_pub_res')::jsonb)->'succeeded_ids'),
  1,
  'Batch publish publishes unique valid resource while isolating flagged duplicate'
);

SELECT is(
  jsonb_array_length((current_setting('app.test_pub_res')::jsonb)->'failed_items'),
  1,
  'Duplicate-flagged resource fails cleanly without duplicate override and leaves valid sibling published'
);

SELECT is(
  (SELECT status FROM public.ingestion_jobs WHERE id = current_setting('app.test_csv_job_id')::uuid),
  'partial_success',
  'Job transitions cleanly to partial_success when batch mixes published and failed items'
);

-- 29..32: URL submission + reject + draft_only mode + ai_generated provenance
WITH url_job AS (
  SELECT public.submit_ingestion_job(
    'url_submission',
    'resource',
    'cisa.gov',
    NULL,
    NULL,
    NULL,
    'https://www.cisa.gov/zero-trust-maturity-model',
    NULL,
    '[{
      "target_type": "resource",
      "title": "CISA Zero Trust Maturity Model",
      "slug": "cisa-ztmm-p8",
      "url": "https://www.cisa.gov/zero-trust-maturity-model",
      "resource_type_key": "standard_specification",
      "access_type": "free"
    }]'::jsonb
  ) AS payload
)
SELECT set_config('app.test_url_item', (payload->'items'->0->>'id'), true) FROM url_job;

SELECT is(
  (SELECT workflow_status FROM public.review_ingestion_items(
    ARRAY[current_setting('app.test_url_item')::uuid],
    'rejected',
    'Need updated edition verification'
  ) LIMIT 1),
  'rejected',
  'Admin can reject URL-submitted item with explicit review notes'
);

SELECT is(
  (SELECT workflow_status FROM public.review_ingestion_items(
    ARRAY[current_setting('app.test_url_item')::uuid],
    'awaiting_review',
    'Reopened after edition check'
  ) LIMIT 1),
  'awaiting_review',
  'Rejected item can be returned to awaiting_review'
);

SELECT * FROM public.review_ingestion_items(
  ARRAY[current_setting('app.test_url_item')::uuid],
  'approved',
  'Re-approved for unverified staging'
);

WITH pub_url AS (
  SELECT public.publish_ingestion_items(
    ARRAY[current_setting('app.test_url_item')::uuid],
    'draft_only',
    false
  ) AS res
)
SELECT set_config('app.test_url_pub_res_id', (res->'items'->0->>'published_resource_id'), true) FROM pub_url;

SELECT is(
  (
    SELECT r.status
    FROM public.resources AS r
    WHERE r.id = current_setting('app.test_url_pub_res_id')::uuid
  ),
  'unverified',
  'Publishing with draft_only mode materializes URL resource in unverified state awaiting resource verification'
);

WITH ai_job AS (
  SELECT public.submit_ingestion_job(
    'ai_generated',
    'concept',
    'ai-draft-batch',
    'application/json',
    420,
    NULL,
    NULL,
    'external-draft-assistant',
    '[{
      "target_type": "concept",
      "name": "Microsegmentation Policy Design",
      "slug": "microsegmentation-policy-design-p8",
      "primary_domain_slug": "network-security",
      "short_description": "Workload-level segmentation controls.",
      "body_markdown": "Draft AI content requiring human review."
    }]'::jsonb
  ) AS payload
)
SELECT is(
  (payload->'job'->>'ai_provider_label') || ':' || (payload->'items'->0->>'workflow_status'),
  'external-draft-assistant:awaiting_review',
  'AI-generated payload preserves provenance and enters awaiting_review without auto-publishing'
) FROM ai_job;

-- 36..37: Event immutability (service_role hits trigger 23514; authenticated lacks DML privileges)
SET LOCAL ROLE service_role;

SELECT throws_ok(
  $$ UPDATE public.ingestion_job_events SET to_status = 'tampered' $$,
  '23514',
  NULL,
  'ingestion_job_events rejects UPDATE (append-only provenance)'
);

SELECT throws_ok(
  $$ DELETE FROM public.ingestion_job_events $$,
  '23514',
  NULL,
  'ingestion_job_events rejects DELETE (append-only provenance)'
);

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', '88888888-bbbb-4888-8888-888888888888', true);

SELECT ok(
  EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'ingestion_job_submitted')
  AND EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'ingestion_items_approved')
  AND EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'ingestion_batch_published'),
  'Audit trail records ingestion submission, item review approvals, and publication events'
);

SELECT ok(
  (public.get_admin_activity_summary()->>'ingestion_jobs_total')::int >= 4
  AND (public.get_admin_activity_summary()->>'ingestion_items_published')::int >= 3
  AND (public.get_admin_activity_summary()->>'ingestion_items_failed')::int >= 2,
  'get_admin_activity_summary reports accurate staged and canonical counts to administrator'
);

-- 37..38: Verify search visibility for published vs unverified ingested items
SELECT ok(
  EXISTS (SELECT 1 FROM public.search_documents WHERE slug = 'nist-sp-800-207-p8' AND entity_type = 'resource'),
  'Verified resource published via ingestion appears in public search_documents'
);

SELECT ok(
  NOT EXISTS (SELECT 1 FROM public.search_documents WHERE slug = 'cisa-ztmm-p8'),
  'Draft-only (unverified) resource from ingestion remains excluded from public search_documents'
);

SELECT * FROM finish();

ROLLBACK;
