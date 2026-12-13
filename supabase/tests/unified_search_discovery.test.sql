-- Phase 4.5 Database, Index Sync, Ranking & RLS Search Tests (pgTAP)
-- Tests search_documents projection, search_document_domains, pg_trgm, weighted FTS,
-- exact/alias/prefix/FTS/fuzzy ranking, technical queries (C++, C#, .NET, CVE-2026, ../, --, &&),
-- faceted filtering, pagination, autocomplete suggestions, sync triggers, and zero-leak RLS.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(38);

-- 1. Schema, extension & seeded domain backfill checks (1..5)
SELECT has_table('public', 'search_ranking_config', 'search_ranking_config table exists');
SELECT has_table('public', 'search_documents', 'search_documents table exists');
SELECT has_table('public', 'search_document_domains', 'search_document_domains table exists');
SELECT has_extension('extensions', 'pg_trgm', 'pg_trgm extension is installed in extensions schema');

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.search_documents WHERE entity_type = 'domain' $$,
  $$ VALUES (30) $$,
  'all 30 seeded published domains are indexed in search_documents immediately on migration'
);

-- 2. Create synthetic learner & administrator users
INSERT INTO auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (
    '00000000-0000-0000-0000-000000000000',
    'eeeeeeee-1111-1111-1111-111111111111',
    'authenticated',
    'authenticated',
    'phase45-learner@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Phase 4.5 Learner"}'::jsonb,
    now(),
    now()
  ),
  (
    '00000000-0000-0000-0000-000000000000',
    'ffffffff-2222-2222-2222-222222222222',
    'authenticated',
    'authenticated',
    'phase45-admin@example.invalid',
    '$2a$10$syntheticplaceholderhashforlocaltestonly',
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"display_name":"Phase 4.5 Admin"}'::jsonb,
    now(),
    now()
  );

INSERT INTO public.user_roles (user_id, role_id, assigned_by)
SELECT
  'ffffffff-2222-2222-2222-222222222222',
  r.id,
  'ffffffff-2222-2222-2222-222222222222'
FROM public.roles AS r
WHERE r.key = 'administrator'
ON CONFLICT DO NOTHING;

-- Switch to administrator session for seeding canonical concepts & resources
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub', 'ffffffff-2222-2222-2222-222222222222', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);

DO $$
DECLARE
  v_dom_web UUID;
  v_dom_appsec UUID;
  v_dom_crypto UUID;
  v_dom_draft UUID;
  v_c_bola UUID;
  v_c_xss UUID;
  v_c_cpp UUID;
  v_c_draft UUID;
  v_c_ver_unpub UUID;
  v_rev_id UUID;
  v_r_owasp UUID;
  v_r_book UUID;
  v_r_path UUID;
  v_r_unver UUID;
  v_r_broken UUID;
BEGIN
  SELECT id INTO v_dom_web FROM public.domains WHERE slug = 'web-and-api-security';
  SELECT id INTO v_dom_appsec FROM public.domains WHERE slug = 'application-security-engineering';
  SELECT id INTO v_dom_crypto FROM public.domains WHERE slug = 'cryptography-and-post-quantum-cryptography';

  INSERT INTO public.domains (name, slug, description, display_order, status)
  VALUES ('UnpubSentinelDomain45 Secret Draft Domain', 'secret-draft-domain', 'Should never be indexed', 99, 'draft')
  RETURNING id INTO v_dom_draft;

  -- Concept 1: BOLA (Published with multiple aliases)
  INSERT INTO public.concepts (canonical_id, slug, name, short_description, primary_domain_id, status)
  VALUES ('cn.bola', 'broken-object-level-authorization', 'Broken Object Level Authorization', 'Failure to validate object ownership checks across API endpoints.', v_dom_web, 'draft')
  RETURNING id INTO v_c_bola;

  INSERT INTO public.concept_domain_memberships (concept_id, domain_id, membership_type)
  VALUES (v_c_bola, v_dom_appsec, 'secondary'), (v_c_bola, v_dom_draft, 'secondary');

  INSERT INTO public.concept_aliases (concept_id, alias, alias_type)
  VALUES (v_c_bola, 'BOLA', 'acronym'), (v_c_bola, 'API1', 'acronym'), (v_c_bola, 'Broken Object Auth', 'synonym'), (v_c_bola, 'T45BOLA99', 'synonym');

  v_rev_id := (public.create_concept_revision(
    v_c_bola,
    'Broken Object Level Authorization',
    'APIs expose endpoints handling object identifiers without enforcing caller ownership.',
    'Always enforce server-side object authorization policies per record access. Previously tracked near IDOR.',
    '[{"id":"s1","heading":"Mitigation","bodyMarkdown":"Check session tenant ownership inside RLS and service layer.","order":1}]'::jsonb,
    '["Enforce per-object authorization checks"]'::jsonb,
    '[]'::jsonb,
    'intermediate',
    25,
    'v1'
  )).id;
  PERFORM public.transition_revision_status(v_rev_id, 'under_review', 'Review');
  PERFORM public.transition_revision_status(v_rev_id, 'verified', 'Verified');
  PERFORM public.publish_concept_revision(v_rev_id, 'Publish');

  -- Draft revision v2 must NOT overwrite searchable published content!
  PERFORM public.create_concept_revision(
    v_c_bola,
    'SECRET UNPUBLISHED BOLA TITLE',
    'SECRET DRAFT SUMMARY NEVER LEAK',
    'SECRET DRAFT BODY PHRASE ZZQQXX99',
    '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'advanced', 30, 'v2 draft'
  );

  -- Concept 2: Cross-Site Scripting (XSS)
  INSERT INTO public.concepts (canonical_id, slug, name, short_description, primary_domain_id, status)
  VALUES ('cn.xss', 'cross-site-scripting', 'Cross-Site Scripting', 'Injection of untrusted script payloads into rendered web documents.', v_dom_web, 'draft')
  RETURNING id INTO v_c_xss;
  INSERT INTO public.concept_aliases (concept_id, alias, alias_type)
  VALUES (v_c_xss, 'XSS', 'acronym');
  v_rev_id := (public.create_concept_revision(
    v_c_xss, 'Cross-Site Scripting', 'Script injection in browser contexts.', 'Escape untrusted output cleanly.', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'beginner', 20, 'v1'
  )).id;
  PERFORM public.transition_revision_status(v_rev_id, 'under_review', 'Review');
  PERFORM public.transition_revision_status(v_rev_id, 'verified', 'Verified');
  PERFORM public.publish_concept_revision(v_rev_id, 'Publish');

  -- Concept 3: C++ & C#/.NET Memory Safety (Technical punctuation test)
  INSERT INTO public.concepts (canonical_id, slug, name, short_description, primary_domain_id, status)
  VALUES ('CVE-2026-9999', 'cpp-memory-safety', 'C++ & C# .NET Memory Safety', 'Interoperability hazards between HTTP/2 native buffers and managed .NET runtimes.', v_dom_appsec, 'draft')
  RETURNING id INTO v_c_cpp;
  v_rev_id := (public.create_concept_revision(
    v_c_cpp, 'C++ & C# .NET Memory Safety', 'Native HTTP/2 buffers and memory corruption.', 'Avoid unsafe pointer casts and track HTTP/2 stream limits.', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'advanced', 40, 'v1'
  )).id;
  PERFORM public.transition_revision_status(v_rev_id, 'under_review', 'Review');
  PERFORM public.transition_revision_status(v_rev_id, 'verified', 'Verified');
  PERFORM public.publish_concept_revision(v_rev_id, 'Publish');

  -- Unpublished Concept 4 (Draft only + secret alias)
  INSERT INTO public.concepts (canonical_id, slug, name, short_description, primary_domain_id, status)
  VALUES ('cn.secret-draft', 'secret-draft-concept', 'UnpubSentinelConcept45 Secret Draft Concept', 'Hidden draft details', v_dom_web, 'draft')
  RETURNING id INTO v_c_draft;
  INSERT INTO public.concept_aliases (concept_id, alias, alias_type)
  VALUES (v_c_draft, 'SECRETALIAS', 'acronym');

  -- Verified-but-unpublished Concept 5
  INSERT INTO public.concepts (canonical_id, slug, name, short_description, primary_domain_id, status)
  VALUES ('cn.verified-unpub', 'verified-unpublished-concept', 'Verified Unpublished Concept', 'Verified revision not yet published', v_dom_web, 'verified')
  RETURNING id INTO v_c_ver_unpub;
  v_rev_id := (public.create_concept_revision(
    v_c_ver_unpub, 'Verified Unpublished Concept', 'Should not leak', 'Not yet live', '[]'::jsonb, '[]'::jsonb, '[]'::jsonb, 'beginner', 10, 'v1'
  )).id;
  PERFORM public.transition_revision_status(v_rev_id, 'under_review', 'Review');
  PERFORM public.transition_revision_status(v_rev_id, 'verified', 'Verified');

  -- Resource 1 (Verified, attached to BOLA)
  v_r_owasp := (public.create_resource(
    'owasp-api-top-10-bola',
    'https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/',
    'standard_specification',
    'OWASP API1:2023 BOLA Guide',
    'Official OWASP API Security guidance on object authorization checks.',
    'OWASP', 'OWASP Authors', 'intermediate', 'free', 'en', 30, NULL, NULL, NULL, NULL,
    '{"issuing_organization":"OWASP","standard_identifier":"API1:2023","version":"2023"}'::jsonb,
    ARRAY[v_c_bola, v_c_draft]
  )).id;
  PERFORM public.verify_resource(v_r_owasp, 'verified', 'manual_admin_review', 'Verified official OWASP API Top 10 URL.');

  -- Resource 2 (Verified Book with ISBN & paid access)
  v_r_book := (public.create_resource(
    'crypto-engineering-textbook',
    'https://example.org/books/cryptography-engineering-search',
    'book',
    'Cryptography Engineering Reference',
    'Comprehensive book on applied cryptographic primitives and implementation.',
    'Wiley', 'Niels Ferguson', 'advanced', 'paid', 'en', 600, NULL, NULL, NULL, NULL,
    '{"isbn":"978-0-470-47424-9","edition":"1st"}'::jsonb,
    ARRAY[]::uuid[]
  )).id;
  PERFORM public.verify_resource(v_r_book, 'verified', 'manual_admin_review', 'Verified textbook record.');

  -- Resource 3 (Verified article with special path traversal characters ../ and --)
  v_r_path := (public.create_resource(
    'path-traversal-patterns',
    'https://example.org/articles/path-traversal-dotdot-slash',
    'article_blog',
    'Path Traversal (../) and SQL Comments (-- &&)',
    'Recognizing dot-dot-slash ../ sequences and SQL -- && operators.',
    'Security Research Lab', 'Alex Security', 'beginner', 'free', 'en', 15, NULL, NULL, NULL, NULL,
    '{}'::jsonb,
    ARRAY[v_c_xss]
  )).id;
  PERFORM public.verify_resource(v_r_path, 'verified', 'manual_admin_review', 'Verified educational article.');

  -- Resource 4 (Unverified — must NOT appear)
  v_r_unver := (public.create_resource(
    'unverified-bola-blog',
    'https://example.org/unverified-bola-post',
    'article_blog',
    'PendingUnpubRes45 Draft Blog',
    'Do not expose before verification.',
    'Unknown', NULL, 'beginner', 'free'
  )).id;

  -- Resource 5 (Broken — must NOT appear)
  v_r_broken := (public.create_resource(
    'broken-xss-link',
    'https://example.org/broken-xss-404',
    'article_blog',
    'Broken XSS Link',
    'Dead 404 link.',
    'Old Blog', NULL, 'beginner', 'free'
  )).id;
  PERFORM public.verify_resource(v_r_broken, 'broken', 'manual_admin_review', 'Confirmed 404.', 404, 'http_error');

  PERFORM set_config('test.dom_web', v_dom_web::text, true);
  PERFORM set_config('test.dom_crypto', v_dom_crypto::text, true);
  PERFORM set_config('test.dom_draft', v_dom_draft::text, true);
  PERFORM set_config('test.c_bola', v_c_bola::text, true);
  PERFORM set_config('test.c_draft', v_c_draft::text, true);
  PERFORM set_config('test.r_owasp', v_r_owasp::text, true);
END;
$$;

-- Switch to LEARNER session for search & RLS isolation verification
SELECT set_config('request.jwt.claim.sub', 'eeeeeeee-1111-1111-1111-111111111111', true);

-- 3. Core FTS, domain, alias, and ranking checks (6..15)
SELECT ok(
  EXISTS (
    SELECT 1 FROM public.search_knowledge('Web and API Security')
    WHERE entity_type = 'domain' AND slug = 'web-and-api-security' AND destination_route = '/domains/web-and-api-security'
  ),
  'finds published domain by exact title and resolves canonical domain route'
);

SELECT is(
  (SELECT count(*)::int FROM public.search_knowledge('BOLA')
   WHERE entity_id IN (current_setting('test.c_bola')::uuid, current_setting('test.r_owasp')::uuid)),
  2,
  'returns canonical concept and verified resource for BOLA without duplicate concept rows for multiple aliases'
);

SELECT is(
  (SELECT entity_id FROM public.search_knowledge('BOLA')
   WHERE entity_id IN (current_setting('test.c_bola')::uuid, current_setting('test.r_owasp')::uuid)
   ORDER BY relevance_score DESC LIMIT 1),
  current_setting('test.c_bola')::uuid,
  'exact alias match ranks canonical concept BOLA above generic resource reference'
);

SELECT is(
  (SELECT match_context FROM public.search_knowledge('BOLA') WHERE entity_id = current_setting('test.c_bola')::uuid),
  'exact_alias',
  'records exact_alias match context on alias hit'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM public.search_knowledge('XSS')
    WHERE entity_id <> current_setting('test.r_owasp')::uuid
      AND slug = 'cross-site-scripting'
      AND destination_route = '/concepts/cross-site-scripting'
  ),
  'resolves XSS acronym directly to canonical Cross-Site Scripting concept'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM public.search_knowledge('Authorizaton')
    WHERE entity_id = current_setting('test.c_bola')::uuid
  ),
  'pg_trgm typo tolerance recovers concept on misspelled query Authorizaton'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM public.search_knowledge('9780470474249')
    WHERE entity_type = 'resource' AND slug = 'crypto-engineering-textbook'
  ),
  'matches verified book resource by normalized ISBN'
);

SELECT ok(
  EXISTS (
    SELECT 1 FROM public.search_knowledge('Niels Ferguson')
    WHERE entity_type = 'resource' AND slug = 'crypto-engineering-textbook'
  ),
  'matches verified resource by author metadata'
);

SELECT is(
  (SELECT entity_type FROM public.search_knowledge('Broken Object Level Authorization') ORDER BY relevance_score DESC LIMIT 1),
  'concept',
  'exact canonical title match ranks at the very top'
);

SELECT ok(
  NOT EXISTS (
    SELECT 1 FROM public.search_knowledge('Broken Object Level Authorization')
    WHERE domain_labels::text ILIKE '%Secret Draft Domain%'
  ),
  'unpublished domain never leaks into concept domain_labels badges'
);

-- 4. Technical terminology, punctuation, empty & SQL-injection-like safety checks (16..22)
SELECT ok(
  EXISTS (SELECT 1 FROM public.search_knowledge('C++') WHERE slug = 'cpp-memory-safety')
  AND EXISTS (SELECT 1 FROM public.search_knowledge('C#') WHERE slug = 'cpp-memory-safety')
  AND EXISTS (SELECT 1 FROM public.search_knowledge('.NET') WHERE slug = 'cpp-memory-safety')
  AND EXISTS (SELECT 1 FROM public.search_knowledge('HTTP/2') WHERE slug = 'cpp-memory-safety')
  AND EXISTS (SELECT 1 FROM public.search_knowledge('CVE-2026-9999') WHERE slug = 'cpp-memory-safety'),
  'handles C++, C#, .NET, HTTP/2, and CVE-2026-xxxx queries accurately'
);

SELECT ok(
  EXISTS (SELECT 1 FROM public.search_knowledge('../') WHERE slug = 'path-traversal-patterns')
  AND EXISTS (SELECT 1 FROM public.search_knowledge('--') WHERE slug = 'path-traversal-patterns')
  AND EXISTS (SELECT 1 FROM public.search_knowledge('&&') WHERE slug = 'path-traversal-patterns'),
  'handles ../, --, and && characters safely without SQL/tsquery errors'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.search_knowledge('   ') $$,
  $$ VALUES (0) $$,
  'empty or whitespace-only query returns zero rows cleanly'
);

SELECT lives_ok(
  $$ SELECT * FROM public.search_knowledge('''; DROP TABLE public.users; --') $$,
  'treats SQL-injection-shaped input safely as literal search text'
);

SELECT lives_ok(
  $$ SELECT * FROM public.search_knowledge(repeat('security ', 40)) $$,
  'safely bounds overly long search queries over 200 characters'
);

-- 5. Filters, domain + alias composition, sorting & pagination (21..25)
SELECT is(
  (SELECT count(*)::int FROM public.search_knowledge(
    'T45BOLA99',
    ARRAY['concept']::text[],
    ARRAY[current_setting('test.dom_web')::uuid],
    ARRAY['intermediate']::text[],
    NULL,
    NULL,
    'relevance',
    1,
    10
  )),
  1,
  'alias query combined with entity_type + domain + difficulty filter returns exact canonical concept'
);

SELECT is(
  (SELECT count(*)::int FROM public.search_knowledge(
    'Niels Ferguson',
    ARRAY['resource']::text[],
    NULL,
    ARRAY['advanced']::text[],
    ARRAY['book']::text[],
    ARRAY['paid']::text[],
    'alphabetical',
    1,
    10
  )),
  1,
  'resource category + difficulty + access_type filters compose cleanly'
);

SELECT is(
  (SELECT count(*)::int FROM public.search_knowledge(
    'Niels Ferguson',
    ARRAY['resource']::text[],
    NULL,
    NULL,
    ARRAY['book']::text[],
    ARRAY['free']::text[]
  )),
  0,
  'contradictory access filter returns empty intersection accurately'
);

SELECT ok(
  (SELECT id FROM public.search_knowledge('Security', NULL, NULL, NULL, NULL, NULL, 'alphabetical', 1, 1) LIMIT 1)
  <> (SELECT id FROM public.search_knowledge('Security', NULL, NULL, NULL, NULL, NULL, 'alphabetical', 2, 1) LIMIT 1),
  'server-side pagination returns distinct non-overlapping pages'
);

-- 6. Zero-leak guarantees across draft revisions, unpublished concepts, aliases, and unverified/broken resources (25..31)
SELECT results_eq(
  $$ SELECT (SELECT count(*)::int FROM public.search_knowledge('UnpubSentinelDomain45')) + (SELECT count(*)::int FROM public.search_knowledge('UnpubSentinelConcept45')) $$,
  $$ VALUES (0) $$,
  'draft domains and unpublished concepts do not appear in search results'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.search_knowledge('ZZQQXX99') $$,
  $$ VALUES (0) $$,
  'draft revision body text does not replace or leak before publication'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.search_knowledge('Verified Unpublished Concept') $$,
  $$ VALUES (0) $$,
  'verified-but-unpublished concept does not appear in learner search'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.search_knowledge('SECRETALIAS') $$,
  $$ VALUES (0) $$,
  'aliases belonging to unpublished concepts never leak concept existence'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.search_knowledge('PendingUnpubRes45') $$,
  $$ VALUES (0) $$,
  'unverified resources do not appear in learner search'
);

SELECT results_eq(
  $$ SELECT count(*)::int FROM public.search_knowledge('Broken XSS Link') $$,
  $$ VALUES (0) $$,
  'broken resources do not appear in learner search'
);

SELECT ok(
  EXISTS (SELECT 1 FROM public.suggest_knowledge('BOL') WHERE entity_id = current_setting('test.c_bola')::uuid)
  AND NOT EXISTS (SELECT 1 FROM public.suggest_knowledge('SECRETA')),
  'autocomplete suggests BOLA concept cleanly while hiding secret draft aliases'
);

-- 7. Security & index synchronization verification on updates (32..38)
SELECT throws_ok(
  $$ SELECT public.rebuild_search_documents() $$,
  '42501',
  NULL,
  'denies learner invocation of rebuild_search_documents()'
);

SELECT throws_ok(
  $$ DELETE FROM public.search_documents $$,
  '42501',
  NULL,
  'denies learner direct DELETE on search_documents'
);

-- Switch back to administrator to verify synchronous index updates on URL change, alias removal, association removal & rebuild
SELECT set_config('request.jwt.claim.sub', 'ffffffff-2222-2222-2222-222222222222', true);

-- Changing URL on verified OWASP resource moves status -> needs_review AND automatically deletes from search_documents!
SELECT lives_ok(
  format(
    'SELECT public.update_resource_metadata(%L::uuid, ''owasp-api-top-10-bola'', ''https://owasp.org/updated-bola-url'', ''standard_specification'', ''OWASP API1:2023 BOLA Guide'')',
    current_setting('test.r_owasp')
  ),
  'updating verified resource URL triggers verification invalidation'
);

SELECT is(
  (SELECT count(*)::int FROM public.search_documents WHERE entity_type = 'resource' AND entity_id = current_setting('test.r_owasp')::uuid),
  0,
  'verified resource invalidated by URL change is immediately excluded from search_documents'
);

-- Deleting alias removes alias search match immediately
DELETE FROM public.concept_aliases WHERE concept_id = current_setting('test.c_bola')::uuid AND normalized_alias = 'api1';

SELECT is(
  (SELECT count(*)::int FROM public.search_knowledge('API1') WHERE entity_id = current_setting('test.c_bola')::uuid),
  0,
  'deleted concept alias immediately ceases matching canonical concept'
);

-- Unpublishing concept removes it from search_documents
UPDATE public.concepts SET status = 'archived' WHERE id = current_setting('test.c_bola')::uuid;

SELECT is(
  (SELECT count(*)::int FROM public.search_documents WHERE entity_type = 'concept' AND entity_id = current_setting('test.c_bola')::uuid),
  0,
  'archived concept is immediately removed from search_documents'
);

SELECT ok(
  public.rebuild_search_documents() >= 30,
  'administrator can execute rebuild_search_documents() cleanly'
);

SELECT * FROM finish();
ROLLBACK;
