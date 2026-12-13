-- Phase 4.4: Canonical Resource Management, Concept Associations, Duplicate Prevention & Verification History
-- Follows approved SRS v1.0 roles ('learner', 'administrator') and Phase 4.2/4.3 security patterns.

-- 1. Extensible controlled resource categories catalog (allows adding categories without table DDL changes)
CREATE TABLE public.resource_categories (
  key TEXT PRIMARY KEY CHECK (key ~ '^[a-z][a-z0-9_]{1,49}$'),
  label TEXT NOT NULL CHECK (char_length(btrim(label)) BETWEEN 2 AND 100),
  description TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

INSERT INTO public.resource_categories (key, label, description, display_order, is_active)
VALUES
  ('official_documentation', 'Official Documentation', 'Authoritative vendor, protocol, language, or project documentation.', 1, true),
  ('book', 'Books', 'Published technical textbooks, handbooks, and reference monographs.', 2, true),
  ('research_paper', 'Research Papers & Publications', 'Peer-reviewed papers, preprints, academic proceedings, and technical reports.', 3, true),
  ('online_course', 'Online Courses', 'Structured multi-module courses and guided curriculum programs.', 4, true),
  ('video_lecture', 'Video Tutorials & Lectures', 'Recorded conference talks, university lectures, and technical walkthroughs.', 5, true),
  ('article_blog', 'Articles & Technical Blogs', 'In-depth engineering write-ups, post-mortems, and architecture essays.', 6, true),
  ('tutorial', 'Tutorials & Guides', 'Step-by-step instructional guides for practicing a focused topic.', 7, true),
  ('interactive_lab', 'Labs & Practical Exercises', 'Hands-on sandboxes, CTF challenges, and interactive training environments.', 8, true),
  ('repository', 'GitHub & Source Repositories', 'Open-source codebases, reference implementations, and curated repositories.', 9, true),
  ('tool_reference', 'External Tools & Software', 'Authoritative cybersecurity tool homepages, docs, and project manuals.', 10, true),
  ('standard_specification', 'Standards & Frameworks', 'Published security frameworks, compliance controls, and engineering specifications.', 11, true),
  ('rfc_document', 'RFC & Internet Standards', 'IETF RFCs and internet protocol specification documents.', 12, true),
  ('cve_reference', 'CVE & Vulnerability References', 'Canonical vulnerability advisories and CVE records.', 13, true),
  ('security_advisory', 'Security Advisories', 'Vendor security bulletins, CERT alerts, and mitigation notices.', 14, true),
  ('other', 'Other Learning Resources', 'Additional verified educational references outside standard categories.', 15, true)
ON CONFLICT (key) DO NOTHING;

-- 2. Private URL security & canonical normalization helpers (pinned empty search_path, schema-qualified)

CREATE OR REPLACE FUNCTION private.is_safe_external_url(raw_url TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_trimmed TEXT;
  v_rest TEXT;
  v_authority TEXT;
  v_host TEXT;
  v_o1 INTEGER;
  v_o2 INTEGER;
  v_octets TEXT[];
BEGIN
  IF raw_url IS NULL THEN
    RETURN FALSE;
  END IF;

  v_trimmed := pg_catalog.btrim(raw_url);
  IF v_trimmed = '' OR pg_catalog.char_length(v_trimmed) > 2048 THEN
    RETURN FALSE;
  END IF;

  IF v_trimmed ~ '[\x00-\x20]' THEN
    RETURN FALSE;
  END IF;

  IF v_trimmed !~* '^https?://' THEN
    RETURN FALSE;
  END IF;

  v_rest := pg_catalog.regexp_replace(v_trimmed, '^https?://', '', 'i');
  v_authority := pg_catalog.split_part(
    pg_catalog.split_part(
      pg_catalog.split_part(v_rest, '/', 1),
      '?',
      1
    ),
    '#',
    1
  );

  IF v_authority = '' OR v_authority ~ '@' THEN
    RETURN FALSE;
  END IF;

  IF v_authority LIKE '[%' THEN
    IF v_authority !~ '^\[[0-9a-fA-F:]+\](:\d+)?$' THEN
      RETURN FALSE;
    END IF;
    v_host := pg_catalog.lower(
      pg_catalog.regexp_replace(v_authority, '^\[([^\]]+)\](:\d+)?$', '\1')
    );
    -- Block loopback, unspecified, ULA (fc00::/7), link-local (fe80::/10), IPv4-mapped (::ffff:)
    IF v_host IN ('::', '::1', '0:0:0:0:0:0:0:1', '0:0:0:0:0:0:0:0')
       OR v_host ~ '^(fc|fd|fe[89ab]|::ffff:|(0+:)+ffff:)' THEN
      RETURN FALSE;
    END IF;
    RETURN TRUE;
  END IF;

  IF v_authority ~ ':\d+$' THEN
    IF pg_catalog.regexp_replace(v_authority, '^.*:(\d+)$', '\1')::INTEGER NOT BETWEEN 1 AND 65535 THEN
      RETURN FALSE;
    END IF;
  ELSIF v_authority ~ ':' THEN
    RETURN FALSE;
  END IF;

  v_host := pg_catalog.lower(pg_catalog.regexp_replace(v_authority, ':\d+$', ''));
  v_host := pg_catalog.regexp_replace(v_host, '\.+$', '');

  IF v_host = '' OR v_host !~ '\.' THEN
    RETURN FALSE;
  END IF;

  IF v_host = 'localhost' OR v_host ~ '\.(localhost|local|internal|arpa|home|lan|corp)$' THEN
    RETURN FALSE;
  END IF;

  -- Reject integer, hex, or octal IP obfuscations
  IF v_host ~ '^\d+$' OR v_host ~* '^0x[0-9a-f]+$' OR v_host ~ '^0[0-7]+\.' THEN
    RETURN FALSE;
  END IF;

  IF v_host ~ '^\d{1,3}(\.\d{1,3}){3}$' THEN
    v_octets := pg_catalog.string_to_array(v_host, '.');
    v_o1 := v_octets[1]::INTEGER;
    v_o2 := v_octets[2]::INTEGER;
    IF v_o1 > 255 OR v_o2 > 255 OR v_octets[3]::INTEGER > 255 OR v_octets[4]::INTEGER > 255 THEN
      RETURN FALSE;
    END IF;
    -- Block 0/8, 10/8, 100.64/10 (CGNAT), 127/8 (loopback), 169.254/16 (link-local & cloud metadata),
    -- 172.16/12, 192.168/16, 224/4+ (multicast/reserved)
    IF v_o1 IN (0, 10, 127)
       OR v_o1 >= 224
       OR (v_o1 = 100 AND v_o2 BETWEEN 64 AND 127)
       OR (v_o1 = 169 AND v_o2 = 254)
       OR (v_o1 = 172 AND v_o2 BETWEEN 16 AND 31)
       OR (v_o1 = 192 AND v_o2 = 168) THEN
      RETURN FALSE;
    END IF;
  END IF;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION private.is_safe_external_url(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.is_safe_external_url(TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.normalize_canonical_url(raw_url TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_trimmed TEXT;
  v_scheme TEXT;
  v_rest TEXT;
  v_fragment TEXT := '';
  v_query TEXT := '';
  v_before_query TEXT;
  v_authority TEXT;
  v_path TEXT;
  v_host TEXT;
  v_port TEXT := '';
  v_params TEXT[];
  v_kept TEXT[] := ARRAY[]::TEXT[];
  v_pair TEXT;
  v_param_key TEXT;
BEGIN
  IF raw_url IS NULL THEN
    RETURN NULL;
  END IF;

  v_trimmed := pg_catalog.btrim(raw_url);
  IF v_trimmed = '' THEN
    RETURN '';
  END IF;

  v_scheme := pg_catalog.lower(pg_catalog.split_part(v_trimmed, '://', 1));
  v_rest := pg_catalog.regexp_replace(v_trimmed, '^https?://', '', 'i');

  IF pg_catalog.strpos(v_rest, '#') > 0 THEN
    v_fragment := pg_catalog.substr(v_rest, pg_catalog.strpos(v_rest, '#') + 1);
    v_rest := pg_catalog.substr(v_rest, 1, pg_catalog.strpos(v_rest, '#') - 1);
  END IF;

  IF pg_catalog.strpos(v_rest, '?') > 0 THEN
    v_query := pg_catalog.substr(v_rest, pg_catalog.strpos(v_rest, '?') + 1);
    v_before_query := pg_catalog.substr(v_rest, 1, pg_catalog.strpos(v_rest, '?') - 1);
  ELSE
    v_before_query := v_rest;
  END IF;

  IF pg_catalog.strpos(v_before_query, '/') > 0 THEN
    v_authority := pg_catalog.substr(v_before_query, 1, pg_catalog.strpos(v_before_query, '/') - 1);
    v_path := pg_catalog.substr(v_before_query, pg_catalog.strpos(v_before_query, '/'));
  ELSE
    v_authority := v_before_query;
    v_path := '/';
  END IF;

  IF v_authority LIKE '[%' THEN
    v_host := pg_catalog.lower(pg_catalog.regexp_replace(v_authority, '^(\[[^\]]+\])(:\d+)?$', '\1'));
    IF v_authority ~ '^\[[^\]]+\]:\d+$' THEN
      v_port := pg_catalog.regexp_replace(v_authority, '^\[[^\]]+\](:\d+)$', '\1');
    END IF;
  ELSE
    v_host := pg_catalog.lower(pg_catalog.regexp_replace(v_authority, ':\d+$', ''));
    v_host := pg_catalog.regexp_replace(v_host, '\.+$', '');
    IF v_authority ~ ':\d+$' THEN
      v_port := pg_catalog.regexp_replace(v_authority, '^.*(:\d+)$', '\1');
    END IF;
  END IF;

  IF (v_scheme = 'http' AND v_port = ':80') OR (v_scheme = 'https' AND v_port = ':443') THEN
    v_port := '';
  END IF;

  -- Trim conservative redundant trailing slash on non-root path
  v_path := pg_catalog.regexp_replace(v_path, '/{2,}', '/', 'g');
  IF pg_catalog.char_length(v_path) > 1 THEN
    v_path := pg_catalog.regexp_replace(v_path, '/+$', '');
  END IF;
  IF v_path = '' THEN
    v_path := '/';
  END IF;

  -- Preserve all meaningful query parameters; strip only known harmless analytics tracking params
  IF v_query <> '' THEN
    v_params := pg_catalog.string_to_array(v_query, '&');
    FOREACH v_pair IN ARRAY v_params LOOP
      IF v_pair = '' THEN
        CONTINUE;
      END IF;
      v_param_key := pg_catalog.lower(pg_catalog.split_part(v_pair, '=', 1));
      IF v_param_key ~ '^utm_' OR v_param_key IN ('fbclid', 'gclid', 'mc_cid', 'mc_eid', 'ref_src') THEN
        CONTINUE;
      END IF;
      v_kept := pg_catalog.array_append(v_kept, v_pair);
    END LOOP;
    IF COALESCE(pg_catalog.array_length(v_kept, 1), 0) > 0 THEN
      SELECT pg_catalog.string_agg(p, '&' ORDER BY p)
      INTO v_query
      FROM pg_catalog.unnest(v_kept) AS p;
    ELSE
      v_query := '';
    END IF;
  END IF;

  RETURN v_scheme
    || '://'
    || v_host
    || v_port
    || v_path
    || CASE WHEN v_query <> '' THEN '?' || v_query ELSE '' END
    || CASE WHEN v_fragment <> '' THEN '#' || v_fragment ELSE '' END;
END;
$$;

REVOKE ALL ON FUNCTION private.normalize_canonical_url(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.normalize_canonical_url(TEXT) TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.normalize_doi(raw_doi TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT NULLIF(
    pg_catalog.lower(
      pg_catalog.regexp_replace(
        pg_catalog.btrim(COALESCE(raw_doi, '')),
        '^(https?://(dx\.)?doi\.org/|doi:\s*)',
        '',
        'i'
      )
    ),
    ''
  );
$$;

REVOKE ALL ON FUNCTION private.normalize_doi(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.normalize_doi(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.normalize_isbn(raw_isbn TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_clean TEXT;
BEGIN
  IF raw_isbn IS NULL OR pg_catalog.btrim(raw_isbn) = '' THEN
    RETURN NULL;
  END IF;
  v_clean := pg_catalog.upper(pg_catalog.regexp_replace(raw_isbn, '[^0-9xX]', '', 'g'));
  IF pg_catalog.char_length(v_clean) NOT IN (10, 13) THEN
    RAISE EXCEPTION 'Invalid ISBN format: expected 10 or 13 digits/X.';
  END IF;
  RETURN v_clean;
END;
$$;

REVOKE ALL ON FUNCTION private.normalize_isbn(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.normalize_isbn(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.normalize_repo_key(raw_url TEXT, raw_meta JSONB)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_host TEXT;
  v_owner TEXT;
  v_repo TEXT;
  v_matches TEXT[];
BEGIN
  v_host := pg_catalog.lower(pg_catalog.btrim(COALESCE(raw_meta->>'host', '')));
  v_owner := pg_catalog.lower(pg_catalog.btrim(COALESCE(raw_meta->>'owner', '')));
  v_repo := pg_catalog.lower(
    pg_catalog.regexp_replace(pg_catalog.btrim(COALESCE(raw_meta->>'repository_name', '')), '\.git$', '', 'i')
  );

  IF v_host <> '' AND v_owner <> '' AND v_repo <> '' THEN
    RETURN v_host || '/' || v_owner || '/' || v_repo;
  END IF;

  IF raw_url ~* '^https?://(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)/[^/?#]+/[^/?#]+' THEN
    v_matches := pg_catalog.regexp_match(
      raw_url,
      '^https?://(github\.com|gitlab\.com|bitbucket\.org|codeberg\.org)/([^/?#]+)/([^/?#]+)',
      'i'
    );
    IF v_matches IS NOT NULL THEN
      RETURN pg_catalog.lower(
        v_matches[1] || '/' || v_matches[2] || '/' || pg_catalog.regexp_replace(v_matches[3], '\.git$', '', 'i')
      );
    END IF;
  END IF;

  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION private.normalize_repo_key(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.normalize_repo_key(TEXT, JSONB) TO authenticated, service_role;

-- 3. Canonical resources table
CREATE TABLE public.resources (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  url TEXT NOT NULL CHECK (private.is_safe_external_url(url)),
  canonical_url TEXT NOT NULL UNIQUE,
  resource_type_key TEXT NOT NULL REFERENCES public.resource_categories(key) ON DELETE RESTRICT,
  current_revision_id UUID NULL,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 240),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 4000),
  publisher TEXT NULL CHECK (publisher IS NULL OR char_length(btrim(publisher)) BETWEEN 1 AND 200),
  author TEXT NULL CHECK (author IS NULL OR char_length(btrim(author)) BETWEEN 1 AND 200),
  difficulty TEXT NULL CHECK (
    difficulty IS NULL OR difficulty IN ('beginner', 'intermediate', 'advanced', 'expert')
  ),
  access_type TEXT NOT NULL DEFAULT 'unknown' CHECK (
    access_type IN ('free', 'paid', 'freemium', 'subscription', 'unknown')
  ),
  language TEXT NULL CHECK (language IS NULL OR char_length(btrim(language)) BETWEEN 2 AND 40),
  estimated_minutes INTEGER NULL CHECK (estimated_minutes IS NULL OR estimated_minutes >= 0),
  publication_date DATE NULL,
  source_updated_at DATE NULL,
  license TEXT NULL CHECK (license IS NULL OR char_length(btrim(license)) BETWEEN 1 AND 120),
  thumbnail_url TEXT NULL CHECK (thumbnail_url IS NULL OR private.is_safe_external_url(thumbnail_url)),
  type_metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(type_metadata) = 'object'),
  normalized_doi TEXT NULL,
  normalized_isbn TEXT NULL,
  normalized_repo_key TEXT NULL,
  status TEXT NOT NULL DEFAULT 'unverified' CHECK (
    status IN ('unverified', 'verified', 'needs_review', 'broken', 'archived')
  ),
  last_verified_at TIMESTAMPTZ NULL,
  last_verified_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  last_verification_method TEXT NULL CHECK (
    last_verification_method IS NULL OR last_verification_method IN (
      'manual_admin_review',
      'url_change_invalidation',
      'automated_http_check',
      'scheduled_review',
      'archival_restore'
    )
  ),
  last_verification_notes TEXT NOT NULL DEFAULT '',
  last_http_status INTEGER NULL CHECK (last_http_status IS NULL OR last_http_status BETWEEN 100 AND 599),
  next_review_at TIMESTAMPTZ NULL,
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE UNIQUE INDEX resources_normalized_doi_unique_idx
  ON public.resources (normalized_doi)
  WHERE normalized_doi IS NOT NULL;

CREATE UNIQUE INDEX resources_normalized_isbn_unique_idx
  ON public.resources (normalized_isbn)
  WHERE normalized_isbn IS NOT NULL;

CREATE UNIQUE INDEX resources_normalized_repo_key_unique_idx
  ON public.resources (normalized_repo_key)
  WHERE normalized_repo_key IS NOT NULL AND resource_type_key = 'repository';

CREATE INDEX resources_repo_key_lookup_idx
  ON public.resources (normalized_repo_key)
  WHERE normalized_repo_key IS NOT NULL;

CREATE INDEX resources_discovery_filter_idx
  ON public.resources (status, resource_type_key, difficulty, access_type, updated_at DESC);

CREATE INDEX resources_title_idx
  ON public.resources (title);

CREATE INDEX resources_next_review_idx
  ON public.resources (next_review_at)
  WHERE status IN ('verified', 'needs_review') AND next_review_at IS NOT NULL;

-- 4. Immutable resource metadata revisions table
CREATE TABLE public.resource_revisions (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE RESTRICT,
  revision_number INTEGER NOT NULL CHECK (revision_number >= 1),
  url TEXT NOT NULL,
  canonical_url TEXT NOT NULL,
  resource_type_key TEXT NOT NULL REFERENCES public.resource_categories(key) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  publisher TEXT NULL,
  author TEXT NULL,
  difficulty TEXT NULL CHECK (
    difficulty IS NULL OR difficulty IN ('beginner', 'intermediate', 'advanced', 'expert')
  ),
  access_type TEXT NOT NULL DEFAULT 'unknown' CHECK (
    access_type IN ('free', 'paid', 'freemium', 'subscription', 'unknown')
  ),
  language TEXT NULL,
  estimated_minutes INTEGER NULL,
  publication_date DATE NULL,
  source_updated_at DATE NULL,
  license TEXT NULL,
  thumbnail_url TEXT NULL,
  type_metadata JSONB NOT NULL DEFAULT '{}'::jsonb CHECK (pg_catalog.jsonb_typeof(type_metadata) = 'object'),
  change_summary TEXT NOT NULL DEFAULT '',
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT resource_revisions_unique_num UNIQUE (resource_id, revision_number)
);

CREATE INDEX resource_revisions_resource_idx
  ON public.resource_revisions (resource_id, revision_number DESC);

ALTER TABLE public.resources
  ADD CONSTRAINT resources_current_revision_fkey
  FOREIGN KEY (current_revision_id)
  REFERENCES public.resource_revisions(id)
  ON DELETE RESTRICT
  DEFERRABLE INITIALLY DEFERRED;

-- 5. Many-to-many canonical concept <-> resource associations
CREATE TABLE public.concept_resources (
  concept_id UUID NOT NULL REFERENCES public.concepts(id) ON DELETE CASCADE,
  resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
  association_type TEXT NOT NULL DEFAULT 'primary_reference' CHECK (
    association_type IN (
      'primary_reference',
      'supplemental',
      'deep_dive',
      'hands_on_lab',
      'specification',
      'tutorial'
    )
  ),
  relevance_description TEXT NOT NULL DEFAULT '' CHECK (char_length(relevance_description) <= 1000),
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  created_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  PRIMARY KEY (concept_id, resource_id)
);

CREATE INDEX concept_resources_resource_idx ON public.concept_resources (resource_id, concept_id);
CREATE INDEX concept_resources_concept_order_idx ON public.concept_resources (concept_id, display_order, created_at);

-- 6. Append-only resource verification history table
CREATE TABLE public.resource_verifications (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  resource_id UUID NOT NULL REFERENCES public.resources(id) ON DELETE CASCADE,
  from_status TEXT NULL CHECK (
    from_status IS NULL OR from_status IN ('unverified', 'verified', 'needs_review', 'broken', 'archived')
  ),
  to_status TEXT NOT NULL CHECK (
    to_status IN ('unverified', 'verified', 'needs_review', 'broken', 'archived')
  ),
  verification_method TEXT NOT NULL CHECK (
    verification_method IN (
      'manual_admin_review',
      'url_change_invalidation',
      'automated_http_check',
      'scheduled_review',
      'archival_restore'
    )
  ),
  checked_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  checked_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  verification_notes TEXT NOT NULL DEFAULT '',
  http_status INTEGER NULL CHECK (http_status IS NULL OR http_status BETWEEN 100 AND 599),
  check_outcome TEXT NOT NULL DEFAULT 'manual' CHECK (
    check_outcome IN ('manual', 'ok', 'http_error', 'timeout', 'unreachable', 'blocked_ssrf', 'invalid_url')
  ),
  next_review_at TIMESTAMPTZ NULL
);

CREATE INDEX resource_verifications_resource_idx
  ON public.resource_verifications (resource_id, checked_at DESC);

-- 7. Resource integrity, immutability, actor stamping & audit triggers

CREATE TRIGGER resources_set_updated_at
  BEFORE UPDATE ON public.resources
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER resources_stamp_actors
  BEFORE INSERT OR UPDATE ON public.resources
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_actor_columns();

CREATE TRIGGER resource_revisions_stamp_creator
  BEFORE INSERT ON public.resource_revisions
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_created_by_only();

CREATE TRIGGER concept_resources_stamp_creator
  BEFORE INSERT ON public.concept_resources
  FOR EACH ROW
  EXECUTE FUNCTION private.stamp_created_by_only();

CREATE OR REPLACE FUNCTION private.protect_append_only_resource_tables()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  RAISE EXCEPTION 'Rows in public.% are immutable append-only history records.', TG_TABLE_NAME;
END;
$$;

REVOKE ALL ON FUNCTION private.protect_append_only_resource_tables() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER resource_revisions_immutable
  BEFORE UPDATE OR DELETE ON public.resource_revisions
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_append_only_resource_tables();

CREATE TRIGGER resource_verifications_immutable
  BEFORE UPDATE OR DELETE ON public.resource_verifications
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_append_only_resource_tables();

CREATE OR REPLACE FUNCTION private.enforce_resource_invariants()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_in_verify_rpc BOOLEAN := pg_catalog.current_setting('app.in_resource_verify_rpc', true) = '1';
  v_in_resource_rpc BOOLEAN := pg_catalog.current_setting('app.in_resource_rpc', true) = '1';
  v_url_changed BOOLEAN := FALSE;
BEGIN
  -- Always compute conservative canonical URL & normalized identifiers
  NEW.url := pg_catalog.btrim(NEW.url);
  NEW.canonical_url := private.normalize_canonical_url(NEW.url);
  NEW.normalized_doi := private.normalize_doi(NEW.type_metadata->>'doi');
  NEW.normalized_isbn := private.normalize_isbn(NEW.type_metadata->>'isbn');
  NEW.normalized_repo_key := private.normalize_repo_key(NEW.canonical_url, NEW.type_metadata);

  IF TG_OP = 'INSERT' THEN
    -- Rule #1: New resources must ALWAYS start as Unverified without verification stamps
    NEW.status := 'unverified';
    NEW.last_verified_at := NULL;
    NEW.last_verified_by := NULL;
    NEW.last_verification_method := NULL;
    NEW.last_verification_notes := '';
    NEW.last_http_status := NULL;
    NEW.next_review_at := NULL;
    RETURN NEW;
  END IF;

  -- UPDATE protection
  IF v_in_verify_rpc THEN
    RETURN NEW;
  END IF;

  -- Preserve verification metadata columns outside verify_resource RPC
  NEW.last_verified_at := OLD.last_verified_at;
  NEW.last_verified_by := OLD.last_verified_by;
  NEW.last_verification_method := OLD.last_verification_method;
  NEW.last_verification_notes := OLD.last_verification_notes;
  NEW.last_http_status := OLD.last_http_status;
  NEW.next_review_at := OLD.next_review_at;

  v_url_changed := (NEW.canonical_url IS DISTINCT FROM OLD.canonical_url)
    OR (NEW.url IS DISTINCT FROM OLD.url);

  IF v_url_changed THEN
    -- Rule #3: URL changes invalidate Verified state and require fresh verification
    IF OLD.status = 'verified' THEN
      NEW.status := 'needs_review';
      NEW.last_verification_method := 'url_change_invalidation';
      NEW.last_verification_notes := 'Destination URL modified; re-verification required.';
    ELSIF NEW.status IS DISTINCT FROM OLD.status AND NOT v_in_resource_rpc THEN
      RAISE EXCEPTION 'Use verify_resource() to transition resource verification status.';
    END IF;
    RETURN NEW;
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status THEN
    RAISE EXCEPTION 'Direct verification status modification is prohibited; use verify_resource().';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_resource_invariants() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER resources_enforce_invariants
  BEFORE INSERT OR UPDATE ON public.resources
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_resource_invariants();

CREATE OR REPLACE FUNCTION private.record_resource_url_invalidation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF pg_catalog.current_setting('app.in_resource_verify_rpc', true) = '1' THEN
    RETURN NEW;
  END IF;

  IF (NEW.canonical_url IS DISTINCT FROM OLD.canonical_url OR NEW.url IS DISTINCT FROM OLD.url) THEN
    IF OLD.status = 'verified' AND NEW.status = 'needs_review' THEN
      INSERT INTO public.resource_verifications (
        resource_id,
        from_status,
        to_status,
        verification_method,
        checked_by,
        verification_notes,
        check_outcome
      )
      VALUES (
        NEW.id,
        OLD.status,
        'needs_review',
        'url_change_invalidation',
        auth.uid(),
        'Destination URL modified; verification status moved from verified to needs_review.',
        'manual'
      );
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.record_resource_url_invalidation() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER resources_record_url_invalidation
  AFTER UPDATE ON public.resources
  FOR EACH ROW
  EXECUTE FUNCTION private.record_resource_url_invalidation();

-- 8. Resource & association audit triggers
CREATE OR REPLACE FUNCTION private.audit_resource_changes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_actor UUID;
  v_action TEXT;
  v_entity_id UUID;
  v_meta JSONB;
BEGIN
  IF pg_catalog.current_setting('app.skip_resource_audit', true) = '1' THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  v_actor := auth.uid();

  IF TG_TABLE_NAME = 'resources' THEN
    v_entity_id := COALESCE(NEW.id, OLD.id);
    IF TG_OP = 'INSERT' THEN
      v_action := 'resource.created';
      v_meta := pg_catalog.jsonb_build_object(
        'slug', NEW.slug,
        'resource_type_key', NEW.resource_type_key,
        'status', NEW.status
      );
    ELSIF NEW.canonical_url IS DISTINCT FROM OLD.canonical_url OR NEW.url IS DISTINCT FROM OLD.url THEN
      v_action := 'resource.url_changed';
      v_meta := pg_catalog.jsonb_build_object(
        'slug', NEW.slug,
        'old_status', OLD.status,
        'new_status', NEW.status
      );
    ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
      v_action := CASE
        WHEN NEW.status = 'verified' THEN 'resource.verified'
        WHEN NEW.status = 'broken' THEN 'resource.flagged_broken'
        WHEN NEW.status = 'needs_review' THEN 'resource.needs_review'
        WHEN NEW.status = 'archived' THEN 'resource.archived'
        WHEN OLD.status = 'archived' THEN 'resource.restored'
        ELSE 'resource.status_changed'
      END;
      v_meta := pg_catalog.jsonb_build_object(
        'slug', NEW.slug,
        'from_status', OLD.status,
        'to_status', NEW.status
      );
    ELSE
      v_action := 'resource.updated';
      v_meta := pg_catalog.jsonb_build_object(
        'slug', NEW.slug,
        'resource_type_key', NEW.resource_type_key,
        'status', NEW.status
      );
    END IF;
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, 'resource', v_entity_id, v_meta);
  ELSIF TG_TABLE_NAME = 'concept_resources' THEN
    v_entity_id := COALESCE(NEW.resource_id, OLD.resource_id);
    v_action := CASE
      WHEN TG_OP = 'INSERT' THEN 'concept_resource.associated'
      WHEN TG_OP = 'DELETE' THEN 'concept_resource.removed'
      ELSE 'concept_resource.updated'
    END;
    v_meta := pg_catalog.jsonb_build_object(
      'concept_id', COALESCE(NEW.concept_id, OLD.concept_id),
      'resource_id', COALESCE(NEW.resource_id, OLD.resource_id),
      'association_type', COALESCE(NEW.association_type, OLD.association_type)
    );
    INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
    VALUES (v_actor, v_action, 'concept_resource', v_entity_id, v_meta);
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION private.audit_resource_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER resources_audit_changes
  AFTER INSERT OR UPDATE ON public.resources
  FOR EACH ROW
  EXECUTE FUNCTION private.audit_resource_changes();

CREATE TRIGGER concept_resources_audit_changes
  AFTER INSERT OR UPDATE OR DELETE ON public.concept_resources
  FOR EACH ROW
  EXECUTE FUNCTION private.audit_resource_changes();

-- 9. Administrator & Discovery RPCs

CREATE OR REPLACE FUNCTION public.create_resource(
  p_slug TEXT,
  p_url TEXT,
  p_resource_type_key TEXT,
  p_title TEXT,
  p_description TEXT DEFAULT '',
  p_publisher TEXT DEFAULT NULL,
  p_author TEXT DEFAULT NULL,
  p_difficulty TEXT DEFAULT NULL,
  p_access_type TEXT DEFAULT 'unknown',
  p_language TEXT DEFAULT 'en',
  p_estimated_minutes INTEGER DEFAULT NULL,
  p_publication_date DATE DEFAULT NULL,
  p_source_updated_at DATE DEFAULT NULL,
  p_license TEXT DEFAULT NULL,
  p_thumbnail_url TEXT DEFAULT NULL,
  p_type_metadata JSONB DEFAULT '{}'::jsonb,
  p_concept_ids UUID[] DEFAULT ARRAY[]::UUID[]
)
RETURNS public.resources
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_resource public.resources;
  v_revision public.resource_revisions;
  v_concept_id UUID;
BEGIN
  IF v_uid IS NULL OR NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Only administrators can create resources.' USING ERRCODE = '42501';
  END IF;

  PERFORM pg_catalog.set_config('app.in_resource_rpc', '1', true);

  INSERT INTO public.resources (
    slug,
    url,
    canonical_url,
    resource_type_key,
    title,
    description,
    publisher,
    author,
    difficulty,
    access_type,
    language,
    estimated_minutes,
    publication_date,
    source_updated_at,
    license,
    thumbnail_url,
    type_metadata,
    status
  )
  VALUES (
    pg_catalog.btrim(p_slug),
    pg_catalog.btrim(p_url),
    private.normalize_canonical_url(p_url),
    p_resource_type_key,
    pg_catalog.btrim(p_title),
    COALESCE(p_description, ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_publisher, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_author, '')), ''),
    p_difficulty,
    COALESCE(p_access_type, 'unknown'),
    NULLIF(pg_catalog.btrim(COALESCE(p_language, '')), ''),
    p_estimated_minutes,
    p_publication_date,
    p_source_updated_at,
    NULLIF(pg_catalog.btrim(COALESCE(p_license, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_thumbnail_url, '')), ''),
    COALESCE(p_type_metadata, '{}'::jsonb),
    'unverified'
  )
  RETURNING * INTO v_resource;

  INSERT INTO public.resource_revisions (
    resource_id,
    revision_number,
    url,
    canonical_url,
    resource_type_key,
    title,
    description,
    publisher,
    author,
    difficulty,
    access_type,
    language,
    estimated_minutes,
    publication_date,
    source_updated_at,
    license,
    thumbnail_url,
    type_metadata,
    change_summary,
    created_by
  )
  VALUES (
    v_resource.id,
    1,
    v_resource.url,
    v_resource.canonical_url,
    v_resource.resource_type_key,
    v_resource.title,
    v_resource.description,
    v_resource.publisher,
    v_resource.author,
    v_resource.difficulty,
    v_resource.access_type,
    v_resource.language,
    v_resource.estimated_minutes,
    v_resource.publication_date,
    v_resource.source_updated_at,
    v_resource.license,
    v_resource.thumbnail_url,
    v_resource.type_metadata,
    'Initial resource creation',
    v_uid
  )
  RETURNING * INTO v_revision;

  PERFORM pg_catalog.set_config('app.skip_resource_audit', '1', true);
  UPDATE public.resources
  SET current_revision_id = v_revision.id
  WHERE id = v_resource.id
  RETURNING * INTO v_resource;
  PERFORM pg_catalog.set_config('app.skip_resource_audit', '0', true);
  PERFORM pg_catalog.set_config('app.in_resource_rpc', '0', true);

  INSERT INTO public.resource_verifications (
    resource_id,
    from_status,
    to_status,
    verification_method,
    checked_by,
    verification_notes,
    check_outcome
  )
  VALUES (
    v_resource.id,
    NULL,
    'unverified',
    'manual_admin_review',
    v_uid,
    'Initial submission created with unverified status.',
    'manual'
  );

  IF p_concept_ids IS NOT NULL AND pg_catalog.array_length(p_concept_ids, 1) > 0 THEN
    FOREACH v_concept_id IN ARRAY p_concept_ids LOOP
      INSERT INTO public.concept_resources (concept_id, resource_id, created_by)
      VALUES (v_concept_id, v_resource.id, v_uid)
      ON CONFLICT (concept_id, resource_id) DO NOTHING;
    END LOOP;
  END IF;

  RETURN v_resource;
END;
$$;

REVOKE ALL ON FUNCTION public.create_resource(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, DATE, DATE, TEXT, TEXT, JSONB, UUID[]
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_resource(
  TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, DATE, DATE, TEXT, TEXT, JSONB, UUID[]
) TO authenticated;

CREATE OR REPLACE FUNCTION public.update_resource_metadata(
  p_resource_id UUID,
  p_slug TEXT,
  p_url TEXT,
  p_resource_type_key TEXT,
  p_title TEXT,
  p_description TEXT DEFAULT '',
  p_publisher TEXT DEFAULT NULL,
  p_author TEXT DEFAULT NULL,
  p_difficulty TEXT DEFAULT NULL,
  p_access_type TEXT DEFAULT 'unknown',
  p_language TEXT DEFAULT 'en',
  p_estimated_minutes INTEGER DEFAULT NULL,
  p_publication_date DATE DEFAULT NULL,
  p_source_updated_at DATE DEFAULT NULL,
  p_license TEXT DEFAULT NULL,
  p_thumbnail_url TEXT DEFAULT NULL,
  p_type_metadata JSONB DEFAULT '{}'::jsonb,
  p_change_summary TEXT DEFAULT 'Metadata updated'
)
RETURNS public.resources
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_old public.resources;
  v_updated public.resources;
  v_next_rev INTEGER;
  v_revision public.resource_revisions;
BEGIN
  IF v_uid IS NULL OR NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Only administrators can update resource metadata.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_old
  FROM public.resources
  WHERE id = p_resource_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Resource % not found.', p_resource_id USING ERRCODE = 'P0002';
  END IF;

  PERFORM pg_catalog.set_config('app.in_resource_rpc', '1', true);

  UPDATE public.resources
  SET
    slug = pg_catalog.btrim(p_slug),
    url = pg_catalog.btrim(p_url),
    resource_type_key = p_resource_type_key,
    title = pg_catalog.btrim(p_title),
    description = COALESCE(p_description, ''),
    publisher = NULLIF(pg_catalog.btrim(COALESCE(p_publisher, '')), ''),
    author = NULLIF(pg_catalog.btrim(COALESCE(p_author, '')), ''),
    difficulty = p_difficulty,
    access_type = COALESCE(p_access_type, 'unknown'),
    language = NULLIF(pg_catalog.btrim(COALESCE(p_language, '')), ''),
    estimated_minutes = p_estimated_minutes,
    publication_date = p_publication_date,
    source_updated_at = p_source_updated_at,
    license = NULLIF(pg_catalog.btrim(COALESCE(p_license, '')), ''),
    thumbnail_url = NULLIF(pg_catalog.btrim(COALESCE(p_thumbnail_url, '')), ''),
    type_metadata = COALESCE(p_type_metadata, '{}'::jsonb)
  WHERE id = p_resource_id
  RETURNING * INTO v_updated;

  SELECT COALESCE(MAX(revision_number), 0) + 1
  INTO v_next_rev
  FROM public.resource_revisions
  WHERE resource_id = p_resource_id;

  INSERT INTO public.resource_revisions (
    resource_id,
    revision_number,
    url,
    canonical_url,
    resource_type_key,
    title,
    description,
    publisher,
    author,
    difficulty,
    access_type,
    language,
    estimated_minutes,
    publication_date,
    source_updated_at,
    license,
    thumbnail_url,
    type_metadata,
    change_summary,
    created_by
  )
  VALUES (
    v_updated.id,
    v_next_rev,
    v_updated.url,
    v_updated.canonical_url,
    v_updated.resource_type_key,
    v_updated.title,
    v_updated.description,
    v_updated.publisher,
    v_updated.author,
    v_updated.difficulty,
    v_updated.access_type,
    v_updated.language,
    v_updated.estimated_minutes,
    v_updated.publication_date,
    v_updated.source_updated_at,
    v_updated.license,
    v_updated.thumbnail_url,
    v_updated.type_metadata,
    COALESCE(NULLIF(pg_catalog.btrim(p_change_summary), ''), 'Metadata updated'),
    v_uid
  )
  RETURNING * INTO v_revision;

  PERFORM pg_catalog.set_config('app.skip_resource_audit', '1', true);
  UPDATE public.resources
  SET current_revision_id = v_revision.id
  WHERE id = v_updated.id
  RETURNING * INTO v_updated;
  PERFORM pg_catalog.set_config('app.skip_resource_audit', '0', true);
  PERFORM pg_catalog.set_config('app.in_resource_rpc', '0', true);

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.update_resource_metadata(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, DATE, DATE, TEXT, TEXT, JSONB, TEXT
) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_resource_metadata(
  UUID, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, INTEGER, DATE, DATE, TEXT, TEXT, JSONB, TEXT
) TO authenticated;

CREATE OR REPLACE FUNCTION public.verify_resource(
  p_resource_id UUID,
  p_target_status TEXT,
  p_verification_method TEXT DEFAULT 'manual_admin_review',
  p_verification_notes TEXT DEFAULT '',
  p_http_status INTEGER DEFAULT NULL,
  p_check_outcome TEXT DEFAULT 'manual',
  p_next_review_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS public.resources
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_res public.resources;
  v_updated public.resources;
  v_notes TEXT;
  v_allowed BOOLEAN := FALSE;
BEGIN
  IF v_uid IS NULL OR NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Only administrators can verify or transition resource lifecycle status.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_res
  FROM public.resources
  WHERE id = p_resource_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Resource % not found.', p_resource_id USING ERRCODE = 'P0002';
  END IF;

  IF p_target_status NOT IN ('unverified', 'verified', 'needs_review', 'broken', 'archived') THEN
    RAISE EXCEPTION 'Unsupported target resource status: %', p_target_status;
  END IF;

  v_allowed := CASE v_res.status
    WHEN 'unverified' THEN p_target_status IN ('verified', 'needs_review', 'broken', 'archived')
    WHEN 'verified' THEN p_target_status IN ('verified', 'needs_review', 'broken', 'archived')
    WHEN 'needs_review' THEN p_target_status IN ('verified', 'broken', 'archived')
    WHEN 'broken' THEN p_target_status IN ('needs_review', 'verified', 'archived')
    WHEN 'archived' THEN p_target_status IN ('unverified', 'needs_review')
    ELSE FALSE
  END;

  IF NOT v_allowed THEN
    RAISE EXCEPTION 'Invalid resource status transition from % to %.', v_res.status, p_target_status;
  END IF;

  v_notes := pg_catalog.btrim(COALESCE(p_verification_notes, ''));
  IF p_target_status IN ('verified', 'broken', 'needs_review') AND v_notes = '' THEN
    RAISE EXCEPTION 'Verification notes are required when setting status to %.', p_target_status;
  END IF;

  IF v_notes = '' THEN
    v_notes := CASE
      WHEN p_target_status = 'archived' THEN 'Resource archived by administrator.'
      WHEN v_res.status = 'archived' THEN 'Resource restored from archive for verification review.'
      ELSE 'Resource status transitioned.'
    END;
  END IF;

  PERFORM pg_catalog.set_config('app.in_resource_verify_rpc', '1', true);

  INSERT INTO public.resource_verifications (
    resource_id,
    from_status,
    to_status,
    verification_method,
    checked_by,
    verification_notes,
    http_status,
    check_outcome,
    next_review_at
  )
  VALUES (
    v_res.id,
    v_res.status,
    p_target_status,
    p_verification_method,
    v_uid,
    v_notes,
    p_http_status,
    COALESCE(p_check_outcome, 'manual'),
    p_next_review_at
  );

  UPDATE public.resources
  SET
    status = p_target_status,
    last_verified_at = CASE
      WHEN p_target_status IN ('verified', 'broken', 'needs_review') THEN pg_catalog.now()
      ELSE last_verified_at
    END,
    last_verified_by = v_uid,
    last_verification_method = p_verification_method,
    last_verification_notes = v_notes,
    last_http_status = p_http_status,
    next_review_at = CASE
      WHEN p_target_status = 'archived' THEN NULL
      ELSE COALESCE(p_next_review_at, next_review_at)
    END
  WHERE id = v_res.id
  RETURNING * INTO v_updated;

  PERFORM pg_catalog.set_config('app.in_resource_verify_rpc', '0', true);

  RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_resource(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TIMESTAMPTZ) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.verify_resource(UUID, TEXT, TEXT, TEXT, INTEGER, TEXT, TIMESTAMPTZ) TO authenticated;

CREATE OR REPLACE FUNCTION public.find_resource_duplicate_candidates(
  p_url TEXT,
  p_title TEXT DEFAULT '',
  p_doi TEXT DEFAULT NULL,
  p_isbn TEXT DEFAULT NULL,
  p_repo_host TEXT DEFAULT NULL,
  p_repo_owner TEXT DEFAULT NULL,
  p_repo_name TEXT DEFAULT NULL,
  p_exclude_resource_id UUID DEFAULT NULL
)
RETURNS TABLE (
  resource_id UUID,
  slug TEXT,
  title TEXT,
  url TEXT,
  canonical_url TEXT,
  status TEXT,
  resource_type_key TEXT,
  match_reason TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_norm_url TEXT := NULL;
  v_host_path TEXT := NULL;
  v_norm_doi TEXT;
  v_norm_isbn TEXT;
  v_norm_repo TEXT;
  v_norm_title TEXT;
BEGIN
  IF auth.uid() IS NULL OR NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Only administrators can inspect duplicate candidates.' USING ERRCODE = '42501';
  END IF;

  IF p_url IS NOT NULL AND pg_catalog.btrim(p_url) <> '' AND private.is_safe_external_url(p_url) THEN
    v_norm_url := private.normalize_canonical_url(p_url);
    v_host_path := pg_catalog.regexp_replace(
      pg_catalog.split_part(pg_catalog.split_part(v_norm_url, '?', 1), '#', 1),
      '^https?://',
      '',
      'i'
    );
  END IF;

  v_norm_doi := private.normalize_doi(p_doi);
  v_norm_isbn := CASE
    WHEN p_isbn IS NULL OR pg_catalog.btrim(p_isbn) = '' THEN NULL
    ELSE NULLIF(pg_catalog.upper(pg_catalog.regexp_replace(p_isbn, '[^0-9xX]', '', 'g')), '')
  END;
  v_norm_repo := private.normalize_repo_key(
    COALESCE(v_norm_url, p_url),
    pg_catalog.jsonb_build_object(
      'host', COALESCE(p_repo_host, ''),
      'owner', COALESCE(p_repo_owner, ''),
      'repository_name', COALESCE(p_repo_name, '')
    )
  );
  v_norm_title := pg_catalog.lower(pg_catalog.btrim(COALESCE(p_title, '')));

  RETURN QUERY
  SELECT
    r.id AS resource_id,
    r.slug,
    r.title,
    r.url,
    r.canonical_url,
    r.status,
    r.resource_type_key,
    CASE
      WHEN v_norm_url IS NOT NULL AND r.canonical_url = v_norm_url THEN 'exact_canonical_url'
      WHEN v_norm_doi IS NOT NULL AND r.normalized_doi = v_norm_doi THEN 'same_doi'
      WHEN v_norm_isbn IS NOT NULL AND r.normalized_isbn = v_norm_isbn THEN 'same_isbn'
      WHEN v_norm_repo IS NOT NULL AND r.normalized_repo_key = v_norm_repo THEN 'same_repository'
      WHEN v_host_path IS NOT NULL
        AND pg_catalog.regexp_replace(
              pg_catalog.split_part(pg_catalog.split_part(r.canonical_url, '?', 1), '#', 1),
              '^https?://',
              '',
              'i'
            ) = v_host_path THEN 'same_host_path'
      ELSE 'similar_title'
    END AS match_reason
  FROM public.resources AS r
  WHERE (p_exclude_resource_id IS NULL OR r.id <> p_exclude_resource_id)
    AND (
      (v_norm_url IS NOT NULL AND r.canonical_url = v_norm_url)
      OR (v_norm_doi IS NOT NULL AND r.normalized_doi = v_norm_doi)
      OR (v_norm_isbn IS NOT NULL AND r.normalized_isbn = v_norm_isbn)
      OR (v_norm_repo IS NOT NULL AND r.normalized_repo_key = v_norm_repo)
      OR (
        v_host_path IS NOT NULL
        AND pg_catalog.regexp_replace(
          pg_catalog.split_part(pg_catalog.split_part(r.canonical_url, '?', 1), '#', 1),
          '^https?://',
          '',
          'i'
        ) = v_host_path
      )
      OR (
        pg_catalog.char_length(v_norm_title) >= 4
        AND pg_catalog.lower(pg_catalog.btrim(r.title)) = v_norm_title
      )
    )
  ORDER BY
    CASE
      WHEN v_norm_url IS NOT NULL AND r.canonical_url = v_norm_url THEN 1
      WHEN v_norm_doi IS NOT NULL AND r.normalized_doi = v_norm_doi THEN 2
      WHEN v_norm_isbn IS NOT NULL AND r.normalized_isbn = v_norm_isbn THEN 3
      WHEN v_norm_repo IS NOT NULL AND r.normalized_repo_key = v_norm_repo THEN 4
      WHEN v_host_path IS NOT NULL THEN 5
      ELSE 6
    END,
    r.title ASC
  LIMIT 25;
END;
$$;

REVOKE ALL ON FUNCTION public.find_resource_duplicate_candidates(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.find_resource_duplicate_candidates(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, UUID) TO authenticated;

CREATE OR REPLACE FUNCTION public.log_resource_duplicate_resolution(
  p_resource_id UUID,
  p_candidate_resource_id UUID,
  p_resolution TEXT,
  p_notes TEXT DEFAULT ''
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Only administrators can record duplicate resolution decisions.' USING ERRCODE = '42501';
  END IF;

  IF p_resolution NOT IN ('confirmed_distinct', 'superseded_archived', 'kept_existing') THEN
    RAISE EXCEPTION 'Invalid duplicate resolution outcome: %', p_resolution;
  END IF;

  INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    'resource.duplicate_resolved',
    'resource',
    p_resource_id,
    pg_catalog.jsonb_build_object(
      'candidate_resource_id', p_candidate_resource_id,
      'resolution', p_resolution,
      'notes', COALESCE(pg_catalog.btrim(p_notes), '')
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.log_resource_duplicate_resolution(UUID, UUID, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.log_resource_duplicate_resolution(UUID, UUID, TEXT, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.list_domain_resources(
  p_domain_id UUID,
  p_resource_type TEXT DEFAULT NULL,
  p_difficulty TEXT DEFAULT NULL,
  p_access_type TEXT DEFAULT NULL,
  p_limit INTEGER DEFAULT 12,
  p_offset INTEGER DEFAULT 0
)
RETURNS TABLE (
  id UUID,
  slug TEXT,
  url TEXT,
  canonical_url TEXT,
  resource_type_key TEXT,
  title TEXT,
  description TEXT,
  publisher TEXT,
  author TEXT,
  difficulty TEXT,
  access_type TEXT,
  language TEXT,
  estimated_minutes INTEGER,
  status TEXT,
  last_verified_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ,
  total_count BIGINT
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  WITH matched AS (
    SELECT DISTINCT
      r.id,
      r.slug,
      r.url,
      r.canonical_url,
      r.resource_type_key,
      r.title,
      r.description,
      r.publisher,
      r.author,
      r.difficulty,
      r.access_type,
      r.language,
      r.estimated_minutes,
      r.status,
      r.last_verified_at,
      r.updated_at
    FROM public.resources AS r
    INNER JOIN public.concept_resources AS cr ON cr.resource_id = r.id
    INNER JOIN public.concepts AS c ON c.id = cr.concept_id
    INNER JOIN public.concept_domain_memberships AS cdm ON cdm.concept_id = c.id
    INNER JOIN public.domains AS d ON d.id = cdm.domain_id
    WHERE cdm.domain_id = p_domain_id
      AND d.status = 'published'
      AND c.status = 'published'
      AND c.published_revision_id IS NOT NULL
      AND r.status = 'verified'
      AND (p_resource_type IS NULL OR r.resource_type_key = p_resource_type)
      AND (p_difficulty IS NULL OR r.difficulty = p_difficulty)
      AND (p_access_type IS NULL OR r.access_type = p_access_type)
  ),
  counted AS (
    SELECT pg_catalog.count(*) AS total_count FROM matched
  )
  SELECT
    m.id,
    m.slug,
    m.url,
    m.canonical_url,
    m.resource_type_key,
    m.title,
    m.description,
    m.publisher,
    m.author,
    m.difficulty,
    m.access_type,
    m.language,
    m.estimated_minutes,
    m.status,
    m.last_verified_at,
    m.updated_at,
    c.total_count
  FROM matched AS m
  CROSS JOIN counted AS c
  ORDER BY m.title ASC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 12), 100))
  OFFSET GREATEST(0, COALESCE(p_offset, 0));
$$;

REVOKE ALL ON FUNCTION public.list_domain_resources(UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.list_domain_resources(UUID, TEXT, TEXT, TEXT, INTEGER, INTEGER) TO anon, authenticated, service_role;

-- 10. Least-privilege grants & strict RLS policies

ALTER TABLE public.resource_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.concept_resources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resource_verifications ENABLE ROW LEVEL SECURITY;

-- resource_categories
REVOKE ALL ON TABLE public.resource_categories FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.resource_categories TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.resource_categories TO authenticated;
GRANT ALL ON TABLE public.resource_categories TO service_role;

CREATE POLICY resource_categories_select_active
  ON public.resource_categories
  FOR SELECT
  TO anon, authenticated
  USING (is_active = true);

CREATE POLICY resource_categories_select_admin
  ON public.resource_categories
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

CREATE POLICY resource_categories_write_admin
  ON public.resource_categories
  FOR ALL
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

-- resources (public read restricted to Verified only; mutations restricted to administrators)
REVOKE ALL ON TABLE public.resources FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.resources TO anon, authenticated;
GRANT INSERT, UPDATE ON TABLE public.resources TO authenticated;
GRANT ALL ON TABLE public.resources TO service_role;

CREATE POLICY resources_select_verified
  ON public.resources
  FOR SELECT
  TO anon, authenticated
  USING (status = 'verified');

CREATE POLICY resources_select_admin
  ON public.resources
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

CREATE POLICY resources_insert_admin
  ON public.resources
  FOR INSERT
  TO authenticated
  WITH CHECK (private.current_user_has_role('administrator'));

CREATE POLICY resources_update_admin
  ON public.resources
  FOR UPDATE
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

-- resource_revisions (administrator-only read; RPC-controlled insert)
REVOKE ALL ON TABLE public.resource_revisions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.resource_revisions TO authenticated;
GRANT SELECT, INSERT ON TABLE public.resource_revisions TO service_role;

CREATE POLICY resource_revisions_select_admin
  ON public.resource_revisions
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

-- concept_resources (learners see associations ONLY when both concept is published AND resource is verified)
REVOKE ALL ON TABLE public.concept_resources FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.concept_resources TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON TABLE public.concept_resources TO authenticated;
GRANT ALL ON TABLE public.concept_resources TO service_role;

CREATE POLICY concept_resources_select_public
  ON public.concept_resources
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.concepts AS c
      WHERE c.id = concept_resources.concept_id
        AND c.status = 'published'
        AND c.published_revision_id IS NOT NULL
    )
    AND EXISTS (
      SELECT 1
      FROM public.resources AS r
      WHERE r.id = concept_resources.resource_id
        AND r.status = 'verified'
    )
  );

CREATE POLICY concept_resources_select_admin
  ON public.concept_resources
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

CREATE POLICY concept_resources_write_admin
  ON public.concept_resources
  FOR ALL
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

-- resource_verifications (append-only, administrator-only read, RPC/trigger write)
REVOKE ALL ON TABLE public.resource_verifications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.resource_verifications TO authenticated;
GRANT SELECT, INSERT ON TABLE public.resource_verifications TO service_role;

CREATE POLICY resource_verifications_select_admin
  ON public.resource_verifications
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));
