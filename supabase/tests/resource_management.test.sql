-- Phase 4.4 Database & RLS Verification Tests (pgTAP)
-- Tests resource_categories, URL/SSRF constraints, canonical URL/DOI/ISBN/repo duplicate prevention,
-- default Unverified status, verification history immutability, URL-change verification invalidation,
-- concept_resources many-to-many + unpublished concept hiding, RLS boundaries, and audit trail integrity.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(48);

-- 1. Schema & initial resource categories (1..6)
SELECT has_table('public', 'resource_categories', 'resource_categories table exists');
SELECT has_table('public', 'resources', 'resources table exists');
SELECT has_table('public', 'resource_revisions', 'resource_revisions table exists');
SELECT has_table('public', 'concept_resources', 'concept_resources table exists');
SELECT has_table('public', 'resource_verifications', 'resource_verifications table exists');

SELECT ok(
  (SELECT count(*)::int FROM public.resource_categories WHERE is_active = true) >= 15,
  'at least 15 active resource categories are seeded cleanly'
);

-- 2. URL safety & canonical URL normalization checks (7..14)
SELECT ok(
  private.is_safe_external_url('https://datatracker.ietf.org/doc/html/rfc8446'),
  'accepts public HTTPS URL'
);
SELECT ok(
  NOT private.is_safe_external_url('http://localhost:8080/admin'),
  'blocks localhost SSRF target'
);
SELECT ok(
  NOT private.is_safe_external_url('http://127.0.0.1/internal'),
  'blocks loopback IPv4 SSRF target'
);
SELECT ok(
  NOT private.is_safe_external_url('http://169.254.169.254/latest/meta-data/'),
  'blocks cloud metadata link-local SSRF target'
);
SELECT ok(
  NOT private.is_safe_external_url('http://192.168.1.10/router')
  AND NOT private.is_safe_external_url('http://10.0.0.5/')
  AND NOT private.is_safe_external_url('http://172.16.5.4/'),
  'blocks RFC1918 private IPv4 ranges'
);
SELECT ok(
  NOT private.is_safe_external_url('http://[::1]/secret')
  AND NOT private.is_safe_external_url('https://user:pass@example.org/')
  AND NOT private.is_safe_external_url('javascript:alert(1)'),
  'blocks IPv6 loopback, embedded credentials, and non-HTTP schemes'
);
SELECT is(
  private.normalize_canonical_url('https://Example.ORG:443/docs/?utm_source=x&page=2&v=9/'),
  'https://example.org/docs?page=2&v=9/',
  'preserves meaningful query parameters and normalizes host/port safely'
);
SELECT is(
  private.normalize_canonical_url('https://OWASP.org/www-project-top-ten/?utm_campaign=ref'),
  'https://owasp.org/www-project-top-ten',
  'strips trailing slash on path and removes tracking parameters conservatively'
);

-- 3. Synthetic learner & administrator accounts + Phase 4.3 concept fixtures
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    'cccccccc-1111-1111-1111-111111111111',
    'authenticated',
    'authenticated',
    'phase44-learner@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Phase 4.4 Learner"}'::jsonb,
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'dddddddd-2222-2222-2222-222222222222',
    'authenticated',
    'authenticated',
    'phase44-admin@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Phase 4.4 Admin"}'::jsonb,
    now(),
    now()
  );

INSERT INTO public.user_roles (user_id, role_id, assigned_by)
SELECT
  'dddddddd-2222-2222-2222-222222222222',
  r.id,
  'dddddddd-2222-2222-2222-222222222222'
FROM public.roles AS r
WHERE r.key = 'administrator'
ON CONFLICT DO NOTHING;

-- Switch to administrator session
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'dddddddd-2222-2222-2222-222222222222', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

-- Create 1 published concept (Domain A) and 1 draft concept (Domain B)
DO $$
DECLARE
  v_dom_a UUID;
  v_dom_b UUID;
  v_pub_concept_id UUID;
  v_draft_concept_id UUID;
  v_rev_id UUID;
BEGIN
  SELECT id INTO v_dom_a FROM public.domains WHERE slug = 'networking-and-network-security';
  SELECT id INTO v_dom_b FROM public.domains WHERE slug = 'application-security-engineering';

  INSERT INTO public.concepts (canonical_id, slug, name, short_description, primary_domain_id, status)
  VALUES ('cn.phase44-tls', 'phase44-tls', 'TLS 1.3 Protocol', 'Transport encryption', v_dom_a, 'draft')
  RETURNING id INTO v_pub_concept_id;

  v_rev_id := (public.create_concept_revision(
    v_pub_concept_id,
    'TLS 1.3 Protocol',
    'Transport encryption summary',
    '# TLS 1.3\nVerified concept.',
    '[]'::jsonb,
    '[]'::jsonb,
    '[]'::jsonb,
    'intermediate',
    20,
    'Initial'
  )).id;

  PERFORM public.transition_revision_status(v_rev_id, 'under_review', 'Review');
  PERFORM public.transition_revision_status(v_rev_id, 'verified', 'Verified');
  PERFORM public.publish_concept_revision(v_rev_id, 'Publish');

  INSERT INTO public.concepts (canonical_id, slug, name, short_description, primary_domain_id, status)
  VALUES ('cn.phase44-draft', 'phase44-draft', 'Unpublished Draft Concept', 'Draft only', v_dom_b, 'draft')
  RETURNING id INTO v_draft_concept_id;

  PERFORM set_config('test.dom_a', v_dom_a::text, true);
  PERFORM set_config('test.dom_b', v_dom_b::text, true);
  PERFORM set_config('test.pub_concept', v_pub_concept_id::text, true);
  PERFORM set_config('test.draft_concept', v_draft_concept_id::text, true);
END;
$$;

-- 4. Resource creation, default Unverified invariant & metadata revisions (15..20)
SELECT throws_ok(
  $$
    INSERT INTO public.resources (slug, url, canonical_url, resource_type_key, title, status)
    VALUES ('bad-local', 'http://127.0.0.1:8000/test', 'http://127.0.0.1:8000/test', 'article_blog', 'Local Test', 'unverified')
  $$,
  NULL,
  NULL,
  'rejects SSRF internal URL on direct resource insert'
);

-- Even if caller inserts status='verified', trigger forces status='unverified'
DO $$
DECLARE
  v_direct public.resources;
  v_res_rfc public.resources;
  v_res_paper public.resources;
  v_res_book public.resources;
  v_res_repo public.resources;
  v_res_broken public.resources;
BEGIN
  INSERT INTO public.resources (slug, url, canonical_url, resource_type_key, title, status)
  VALUES (
    'forced-unverified-test',
    'https://owasp.org/www-community/ForcedTest',
    'https://owasp.org/www-community/ForcedTest',
    'official_documentation',
    'Direct Insert Forced Unverified',
    'verified'
  )
  RETURNING * INTO v_direct;

  v_res_rfc := public.create_resource(
    'rfc-8446-tls-13',
    'https://datatracker.ietf.org/doc/html/rfc8446/',
    'rfc_document',
    'RFC 8446: TLS 1.3 Specification',
    'Authoritative IETF specification for Transport Layer Security 1.3.',
    'IETF',
    'E. Rescorla',
    'advanced',
    'free',
    'en',
    60,
    DATE '2018-08-01',
    NULL,
    'IETF Trust',
    NULL,
    '{"issuing_organization":"IETF","standard_identifier":"RFC 8446","version":"1.3"}'::jsonb,
    ARRAY[current_setting('test.pub_concept')::uuid, current_setting('test.draft_concept')::uuid]
  );

  v_res_paper := public.create_resource(
    'sok-tls-paper',
    'https://example.org/papers/tls-sok?id=42',
    'research_paper',
    'SoK: Security Analysis of TLS',
    'Research survey on TLS downgrade and formal proofs.',
    'IEEE S&P',
    'Security Authors',
    'expert',
    'free',
    'en',
    45,
    DATE '2020-05-01',
    NULL,
    NULL,
    NULL,
    '{"doi":"https://doi.org/10.1109/SP40000.2020.00010","venue":"IEEE S&P"}'::jsonb,
    ARRAY[current_setting('test.pub_concept')::uuid]
  );

  v_res_book := public.create_resource(
    'crypto-engineering-book',
    'https://example.org/books/cryptography-engineering',
    'book',
    'Cryptography Engineering',
    'Practical guide to applied cryptography.',
    'Wiley',
    'Ferguson, Schneier, Kohno',
    'intermediate',
    'paid',
    'en',
    600,
    DATE '2010-03-01',
    NULL,
    NULL,
    NULL,
    '{"isbn":"978-0-470-47424-2","edition":"1st"}'::jsonb,
    ARRAY[]::uuid[]
  );

  v_res_repo := public.create_resource(
    'owasp-asvs-fixture-repo',
    'https://github.com/OWASP/ASVS-Fixture.git',
    'repository',
    'OWASP ASVS Fixture Repository',
    'Application Security Verification Standard source repository.',
    'OWASP',
    'OWASP Contributors',
    'intermediate',
    'free',
    'en',
    120,
    NULL,
    NULL,
    'CC BY-SA 4.0',
    NULL,
    '{"host":"github.com","owner":"OWASP","repository_name":"ASVS-Fixture","primary_language":"Markdown"}'::jsonb,
    ARRAY[]::uuid[]
  );

  v_res_broken := public.create_resource(
    'dead-link-guide',
    'https://example.org/legacy/removed-guide',
    'article_blog',
    'Removed Legacy Guide',
    'Historical article whose link is broken.',
    'Example Press',
    NULL,
    'beginner',
    'free',
    'en',
    10,
    NULL,
    NULL,
    NULL,
    NULL,
    '{}'::jsonb,
    ARRAY[current_setting('test.pub_concept')::uuid]
  );

  PERFORM set_config('test.direct_id', v_direct.id::text, true);
  PERFORM set_config('test.rfc_id', v_res_rfc.id::text, true);
  PERFORM set_config('test.paper_id', v_res_paper.id::text, true);
  PERFORM set_config('test.book_id', v_res_book.id::text, true);
  PERFORM set_config('test.repo_id', v_res_repo.id::text, true);
  PERFORM set_config('test.broken_id', v_res_broken.id::text, true);
END;
$$;

SELECT is(
  (SELECT status FROM public.resources WHERE id = current_setting('test.direct_id')::uuid),
  'unverified',
  'direct insert attempting verified status is forced to unverified'
);
SELECT is(
  (SELECT status FROM public.resources WHERE id = current_setting('test.rfc_id')::uuid),
  'unverified',
  'create_resource defaults to unverified status'
);
SELECT is(
  (SELECT count(*)::int FROM public.resource_revisions WHERE resource_id = current_setting('test.rfc_id')::uuid),
  1,
  'create_resource creates initial immutable metadata revision #1'
);
SELECT is(
  (SELECT count(*)::int FROM public.resource_verifications WHERE resource_id = current_setting('test.rfc_id')::uuid),
  1,
  'create_resource records initial unverified verification event'
);
SELECT throws_ok(
  format('UPDATE public.resources SET status = ''verified'' WHERE id = %L', current_setting('test.rfc_id')),
  NULL,
  NULL,
  'forbids direct status bypass outside verify_resource()'
);

-- 5. Duplicate prevention across canonical URL, DOI, ISBN, and repository identity (21..26)
SELECT throws_ok(
  $$
    SELECT public.create_resource(
      'rfc-8446-dup-slash',
      'https://DATATRACKER.IETF.ORG/doc/html/rfc8446?utm_source=news',
      'rfc_document',
      'Duplicate RFC Link'
    )
  $$,
  '23505',
  NULL,
  'prevents duplicate normalized canonical URL despite case/trailing slash/utm param variations'
);
SELECT throws_ok(
  $$
    SELECT public.create_resource(
      'paper-dup-doi',
      'https://mirror.example.org/different-url-same-paper',
      'research_paper',
      'Same Paper Mirror',
      '',
      NULL, NULL, NULL, 'free', 'en', NULL, NULL, NULL, NULL, NULL,
      '{"doi":"10.1109/sp40000.2020.00010"}'::jsonb
    )
  $$,
  '23505',
  NULL,
  'prevents duplicate DOI across different mirror URLs'
);
SELECT throws_ok(
  $$
    SELECT public.create_resource(
      'book-dup-isbn',
      'https://bookstore.example.org/crypto-eng',
      'book',
      'Same Book Mirror',
      '',
      NULL, NULL, NULL, 'paid', 'en', NULL, NULL, NULL, NULL, NULL,
      '{"isbn":"9780470474242"}'::jsonb
    )
  $$,
  '23505',
  NULL,
  'prevents duplicate ISBN even when hyphenation differs'
);
SELECT throws_ok(
  $$
    SELECT public.create_resource(
      'repo-dup-identity',
      'https://github.com/owasp/asvs-fixture/',
      'repository',
      'Duplicate ASVS Repo'
    )
  $$,
  '23505',
  NULL,
  'prevents duplicate repository identity (.git and case normalization)'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.find_resource_duplicate_candidates(
      'https://example.org/unrelated',
      'Cryptography Engineering',
      NULL,
      '978-0-470-47424-2'
    )
    WHERE match_reason = 'same_isbn'
  ),
  'find_resource_duplicate_candidates surfaces matching ISBN candidates'
);
SELECT ok(
  EXISTS (
    SELECT 1
    FROM public.find_resource_duplicate_candidates(
      'https://github.com/owasp/asvs-fixture/blob/master/README.md',
      'ASVS README'
    )
    WHERE match_reason = 'same_repository'
  ),
  'find_resource_duplicate_candidates surfaces repository-subpath duplicates for curator review'
);

-- 6. Verification workflow, immutability, URL-change invalidation, archive/restore (27..35)
SELECT throws_ok(
  format('SELECT public.verify_resource(%L::uuid, ''verified'', ''manual_admin_review'', '''')', current_setting('test.rfc_id')),
  NULL,
  NULL,
  'requires non-empty verification notes when marking resource Verified'
);

SELECT is(
  (public.verify_resource(
    current_setting('test.rfc_id')::uuid,
    'verified',
    'manual_admin_review',
    'Confirmed official IETF RFC 8446 URL and metadata.'
  )).status,
  'verified',
  'administrator can mark resource verified with recorded reason'
);

SELECT is(
  (public.verify_resource(
    current_setting('test.broken_id')::uuid,
    'broken',
    'manual_admin_review',
    'Confirmed 404 from origin publisher.',
    404,
    'http_error'
  )).status,
  'broken',
  'administrator can flag broken link and retain HTTP failure metadata'
);

SELECT is(
  (public.verify_resource(
    current_setting('test.book_id')::uuid,
    'archived',
    'manual_admin_review',
    'Superseded edition archived.'
  )).status,
  'archived',
  'administrator can archive resource'
);

SELECT throws_ok(
  format('SELECT public.verify_resource(%L::uuid, ''verified'', ''archival_restore'', ''Skip review'')', current_setting('test.book_id')),
  NULL,
  NULL,
  'blocks restoring an archived resource directly to verified without fresh review'
);

SELECT is(
  (public.verify_resource(
    current_setting('test.book_id')::uuid,
    'needs_review',
    'archival_restore',
    'Restored for fresh review.'
  )).status,
  'needs_review',
  'restoring an archived resource transitions safely to needs_review'
);

-- Archive book back for learner visibility exclusion test
SELECT lives_ok(
  format('SELECT public.verify_resource(%L::uuid, ''archived'', ''manual_admin_review'', ''Re-archived for test.'')', current_setting('test.book_id')),
  'administrator re-archives book cleanly'
);

-- Rule #3: Changing URL on a Verified resource automatically invalidates status to needs_review and appends history
SELECT is(
  (public.update_resource_metadata(
    current_setting('test.rfc_id')::uuid,
    'rfc-8446-tls-13',
    'https://www.rfc-editor.org/rfc/rfc8446',
    'rfc_document',
    'RFC 8446: TLS 1.3 Specification',
    'Updated canonical URL to RFC Editor.',
    'IETF',
    'E. Rescorla',
    'advanced',
    'free',
    'en',
    60,
    DATE '2018-08-01',
    NULL,
    'IETF Trust',
    NULL,
    '{"issuing_organization":"IETF","standard_identifier":"RFC 8446","version":"1.3"}'::jsonb,
    'Moved URL to rfc-editor.org'
  )).status,
  'needs_review',
  'changing destination URL invalidates Verified status to needs_review automatically'
);

-- Re-verify RFC resource with updated URL for downstream learner visibility tests, plus verify Paper resource
SELECT lives_ok(
  format('SELECT public.verify_resource(%L::uuid, ''verified'', ''manual_admin_review'', ''Re-verified moved RFC Editor URL.'')', current_setting('test.rfc_id')),
  'administrator re-verifies RFC after URL change'
);

-- 7. Immutability of history tables & concept-resource integrity (36..40)
SELECT is(
  (SELECT count(*)::int FROM public.resource_revisions WHERE resource_id = current_setting('test.rfc_id')::uuid),
  2,
  'update_resource_metadata creates revision #2 while preserving revision #1'
);

SELECT throws_ok(
  format('UPDATE public.resource_revisions SET title = ''Tampered'' WHERE resource_id = %L', current_setting('test.rfc_id')),
  NULL,
  NULL,
  'forbids updating immutable resource_revisions rows'
);

SELECT throws_ok(
  format('DELETE FROM public.resource_verifications WHERE resource_id = %L', current_setting('test.rfc_id')),
  NULL,
  NULL,
  'forbids deleting immutable resource_verifications history'
);

SELECT throws_ok(
  format('INSERT INTO public.concept_resources (concept_id, resource_id) VALUES (%L::uuid, %L::uuid)', current_setting('test.pub_concept'), current_setting('test.rfc_id')),
  '23505',
  NULL,
  'prevents duplicate concept-resource association pair'
);

SELECT lives_ok(
  format('SELECT public.log_resource_duplicate_resolution(%L::uuid, %L::uuid, ''confirmed_distinct'', ''Distinct guide vs repo'')', current_setting('test.rfc_id'), current_setting('test.repo_id')),
  'administrator can record explicit duplicate resolution audit event'
);

-- 8. Verify learner RLS boundaries & unpublished concept protection (41..47)
SELECT set_config('request.jwt.claim.sub', 'cccccccc-1111-1111-1111-111111111111', true);

SELECT results_eq(
  format(
    'SELECT slug FROM public.resources WHERE id IN (%L::uuid, %L::uuid, %L::uuid, %L::uuid, %L::uuid, %L::uuid) ORDER BY slug',
    current_setting('test.direct_id'),
    current_setting('test.rfc_id'),
    current_setting('test.paper_id'),
    current_setting('test.book_id'),
    current_setting('test.repo_id'),
    current_setting('test.broken_id')
  ),
  $$ VALUES ('rfc-8446-tls-13') $$,
  'learner sees ONLY Verified resources (unverified, needs_review, broken, and archived hidden)'
);

SELECT is(
  (SELECT count(*)::int FROM public.concept_resources WHERE resource_id = current_setting('test.rfc_id')::uuid),
  1,
  'learner sees ONLY published concept association; unpublished draft concept association is hidden'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.resource_verifications $$,
  $$ VALUES (0) $$,
  'learner cannot read internal resource verification history'
);

SELECT is(
  (SELECT count(*)::int FROM public.list_domain_resources(current_setting('test.dom_b')::uuid)
   WHERE id = current_setting('test.rfc_id')::uuid),
  0,
  'list_domain_resources does not leak verified resources linked only to unpublished concepts'
);

SELECT throws_ok(
  $$ SELECT public.create_resource('learner-hack', 'https://example.org/hack', 'article_blog', 'Learner Hack') $$,
  '42501',
  NULL,
  'denies learner create_resource RPC invocation'
);

SELECT throws_ok(
  format('SELECT public.verify_resource(%L::uuid, ''broken'', ''manual_admin_review'', ''Sabotage'')', current_setting('test.paper_id')),
  '42501',
  NULL,
  'denies learner verify_resource RPC invocation'
);

-- 9. Anonymous read check & Audit trail integrity (47..48)
RESET ROLE;
SET LOCAL ROLE anon;

SELECT is(
  (SELECT count(*)::int FROM public.resources
   WHERE id IN (
     current_setting('test.direct_id')::uuid,
     current_setting('test.rfc_id')::uuid,
     current_setting('test.paper_id')::uuid,
     current_setting('test.book_id')::uuid,
     current_setting('test.repo_id')::uuid,
     current_setting('test.broken_id')::uuid
   )),
  1,
  'anonymous users can read only Verified resources'
);

SET LOCAL ROLE postgres;
SELECT ok(
  EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'resource.created')
  AND EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'resource.url_changed')
  AND EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'resource.verified')
  AND EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'resource.duplicate_resolved')
  AND EXISTS (SELECT 1 FROM public.audit_events WHERE action = 'concept_resource.associated'),
  'audit_events captures creation, URL invalidation, verification, duplicate resolution, and association changes'
);

SELECT * FROM finish();
ROLLBACK;
