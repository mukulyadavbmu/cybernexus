-- Roadmap Phase 8: Administration Workspace & Staged Content Ingestion Pipeline
-- Preserves strict SRS v1.0 roles ('learner', 'administrator'), SSRF safeguards,
-- explicit human approval before canonical publication, partial batch failure handling,
-- canonical concept/resource/search integration, and immutable audit provenance.

-- 1. Staged Ingestion Tables

CREATE TABLE public.ingestion_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type TEXT NOT NULL CHECK (
    source_type IN ('manual', 'json_import', 'csv_import', 'url_submission', 'ai_generated')
  ),
  target_entity_type TEXT NOT NULL CHECK (target_entity_type IN ('concept', 'resource', 'mixed')),
  source_name TEXT NOT NULL DEFAULT '' CHECK (char_length(source_name) <= 255),
  source_mime_type TEXT NULL CHECK (source_mime_type IS NULL OR char_length(source_mime_type) <= 120),
  source_size_bytes INTEGER NULL CHECK (
    source_size_bytes IS NULL OR (source_size_bytes >= 0 AND source_size_bytes <= 5242880)
  ),
  source_checksum_sha256 TEXT NULL CHECK (
    source_checksum_sha256 IS NULL OR source_checksum_sha256 ~ '^[0-9a-f]{64}$'
  ),
  submitted_url TEXT NULL CHECK (submitted_url IS NULL OR private.is_safe_external_url(submitted_url)),
  ai_provider_label TEXT NULL CHECK (ai_provider_label IS NULL OR char_length(ai_provider_label) <= 120),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    status IN (
      'submitted',
      'validating',
      'awaiting_review',
      'partially_approved',
      'completed',
      'partial_success',
      'failed',
      'rejected',
      'archived'
    )
  ),
  total_items INTEGER NOT NULL DEFAULT 0 CHECK (total_items >= 0),
  valid_items INTEGER NOT NULL DEFAULT 0 CHECK (valid_items >= 0),
  invalid_items INTEGER NOT NULL DEFAULT 0 CHECK (invalid_items >= 0),
  approved_items INTEGER NOT NULL DEFAULT 0 CHECK (approved_items >= 0),
  rejected_items INTEGER NOT NULL DEFAULT 0 CHECK (rejected_items >= 0),
  published_items INTEGER NOT NULL DEFAULT 0 CHECK (published_items >= 0),
  failed_items INTEGER NOT NULL DEFAULT 0 CHECK (failed_items >= 0),
  error_summary TEXT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reviewed_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE TABLE public.ingestion_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.ingestion_jobs(id) ON DELETE CASCADE,
  row_index INTEGER NOT NULL CHECK (row_index >= 0),
  target_type TEXT NOT NULL CHECK (target_type IN ('concept', 'resource')),
  source_type TEXT NOT NULL CHECK (
    source_type IN ('manual', 'json_import', 'csv_import', 'url_submission', 'ai_generated')
  ),
  title_preview TEXT NOT NULL CHECK (char_length(pg_catalog.btrim(title_preview)) BETWEEN 1 AND 250),
  slug_candidate TEXT NULL CHECK (slug_candidate IS NULL OR char_length(slug_candidate) <= 160),
  submitted_url TEXT NULL CHECK (submitted_url IS NULL OR private.is_safe_external_url(submitted_url)),
  canonical_url TEXT NULL,
  raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  normalized_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  validation_status TEXT NOT NULL DEFAULT 'pending' CHECK (
    validation_status IN ('pending', 'valid', 'invalid')
  ),
  validation_errors JSONB NOT NULL DEFAULT '[]'::jsonb,
  duplicate_candidates JSONB NOT NULL DEFAULT '[]'::jsonb,
  has_duplicates BOOLEAN NOT NULL DEFAULT false,
  workflow_status TEXT NOT NULL DEFAULT 'submitted' CHECK (
    workflow_status IN (
      'submitted',
      'validating',
      'awaiting_review',
      'approved',
      'rejected',
      'published',
      'failed'
    )
  ),
  submitted_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reviewed_by UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ NULL,
  review_notes TEXT NOT NULL DEFAULT '' CHECK (char_length(review_notes) <= 2000),
  published_concept_id UUID NULL REFERENCES public.concepts(id) ON DELETE SET NULL,
  published_revision_id UUID NULL REFERENCES public.concept_revisions(id) ON DELETE SET NULL,
  published_resource_id UUID NULL REFERENCES public.resources(id) ON DELETE SET NULL,
  published_at TIMESTAMPTZ NULL,
  publish_error TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  UNIQUE (job_id, row_index)
);

CREATE TABLE public.ingestion_job_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES public.ingestion_jobs(id) ON DELETE CASCADE,
  item_id UUID NULL REFERENCES public.ingestion_items(id) ON DELETE CASCADE,
  actor_id UUID NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (
    event_type IN (
      'job_submitted',
      'validation_completed',
      'duplicate_detected',
      'item_approved',
      'item_rejected',
      'item_published',
      'item_failed',
      'item_returned_to_review',
      'job_archived'
    )
  ),
  from_status TEXT NULL,
  to_status TEXT NOT NULL,
  details JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

CREATE INDEX idx_ingestion_jobs_status_created
  ON public.ingestion_jobs (status, created_at DESC);

CREATE INDEX idx_ingestion_jobs_source_type_created
  ON public.ingestion_jobs (source_type, created_at DESC);

CREATE INDEX idx_ingestion_items_job_row
  ON public.ingestion_items (job_id, row_index ASC);

CREATE INDEX idx_ingestion_items_workflow_created
  ON public.ingestion_items (workflow_status, created_at DESC);

CREATE INDEX idx_ingestion_items_has_duplicates
  ON public.ingestion_items (has_duplicates, workflow_status);

CREATE INDEX idx_ingestion_job_events_job_created
  ON public.ingestion_job_events (job_id, created_at DESC);

CREATE TRIGGER set_ingestion_jobs_updated_at
  BEFORE UPDATE ON public.ingestion_jobs
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

CREATE TRIGGER set_ingestion_items_updated_at
  BEFORE UPDATE ON public.ingestion_items
  FOR EACH ROW
  EXECUTE FUNCTION private.set_updated_at();

-- 2. Private Guard & Trigger Helpers (pinned empty search_path)

CREATE OR REPLACE FUNCTION private.protect_ingestion_events()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    RAISE EXCEPTION 'ingestion_job_events records are append-only and immutable.'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.protect_ingestion_events() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_protect_ingestion_events
  BEFORE UPDATE OR DELETE ON public.ingestion_job_events
  FOR EACH ROW
  EXECUTE FUNCTION private.protect_ingestion_events();

CREATE OR REPLACE FUNCTION private.enforce_ingestion_item_guards()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_in_rpc TEXT := pg_catalog.current_setting('app.in_ingestion_rpc', true);
BEGIN
  IF COALESCE(v_in_rpc, '') <> '1' THEN
    RAISE EXCEPTION 'Ingestion items must be staged, reviewed, and published through approved ingestion RPCs.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.workflow_status IN ('approved', 'published') AND NEW.validation_status <> 'valid' THEN
    RAISE EXCEPTION 'Invalid staged items cannot be approved or published.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.workflow_status = 'published' AND NEW.workflow_status <> 'published' THEN
    RAISE EXCEPTION 'Published ingestion items are finalized and cannot revert.'
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.enforce_ingestion_item_guards() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_enforce_ingestion_item_guards
  BEFORE INSERT OR UPDATE ON public.ingestion_items
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_ingestion_item_guards();

CREATE OR REPLACE FUNCTION private.recompute_ingestion_job_status(p_job_id UUID)
RETURNS public.ingestion_jobs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total INTEGER := 0;
  v_valid INTEGER := 0;
  v_invalid INTEGER := 0;
  v_approved INTEGER := 0;
  v_rejected INTEGER := 0;
  v_published INTEGER := 0;
  v_failed INTEGER := 0;
  v_pending INTEGER := 0;
  v_new_status TEXT;
  v_job public.ingestion_jobs;
BEGIN
  SELECT
    COUNT(*)::INTEGER,
    COUNT(*) FILTER (WHERE validation_status = 'valid')::INTEGER,
    COUNT(*) FILTER (WHERE validation_status = 'invalid')::INTEGER,
    COUNT(*) FILTER (WHERE workflow_status = 'approved')::INTEGER,
    COUNT(*) FILTER (WHERE workflow_status = 'rejected')::INTEGER,
    COUNT(*) FILTER (WHERE workflow_status = 'published')::INTEGER,
    COUNT(*) FILTER (WHERE workflow_status = 'failed')::INTEGER,
    COUNT(*) FILTER (WHERE workflow_status IN ('submitted', 'validating', 'awaiting_review'))::INTEGER
  INTO v_total, v_valid, v_invalid, v_approved, v_rejected, v_published, v_failed, v_pending
  FROM public.ingestion_items
  WHERE job_id = p_job_id;

  SELECT status INTO v_new_status FROM public.ingestion_jobs WHERE id = p_job_id;
  IF v_new_status = 'archived' THEN
    UPDATE public.ingestion_jobs
       SET total_items = v_total,
           valid_items = v_valid,
           invalid_items = v_invalid,
           approved_items = v_approved,
           rejected_items = v_rejected,
           published_items = v_published,
           failed_items = v_failed
     WHERE id = p_job_id
     RETURNING * INTO v_job;
    RETURN v_job;
  END IF;

  IF v_total = 0 THEN
    v_new_status := 'failed';
  ELSIF v_pending > 0 THEN
    IF v_approved > 0 OR v_published > 0 THEN
      v_new_status := 'partially_approved';
    ELSE
      v_new_status := 'awaiting_review';
    END IF;
  ELSIF v_published > 0 AND v_failed = 0 AND v_invalid = 0 THEN
    v_new_status := 'completed';
  ELSIF v_published > 0 THEN
    v_new_status := 'partial_success';
  ELSIF v_approved > 0 THEN
    v_new_status := 'partially_approved';
  ELSIF v_rejected > 0 AND v_failed = 0 AND v_invalid = 0 THEN
    v_new_status := 'rejected';
  ELSE
    v_new_status := 'failed';
  END IF;

  UPDATE public.ingestion_jobs
     SET total_items = v_total,
         valid_items = v_valid,
         invalid_items = v_invalid,
         approved_items = v_approved,
         rejected_items = v_rejected,
         published_items = v_published,
         failed_items = v_failed,
         status = v_new_status
   WHERE id = p_job_id
   RETURNING * INTO v_job;

  RETURN v_job;
END;
$$;

REVOKE ALL ON FUNCTION private.recompute_ingestion_job_status(UUID) FROM PUBLIC, anon, authenticated;

-- Internal duplicate finder for a single item (checks canonical concepts/resources + batch predecessors)
CREATE OR REPLACE FUNCTION private.find_item_duplicate_candidates(
  p_target_type TEXT,
  p_payload JSONB,
  p_prior_keys JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_candidates JSONB := '[]'::jsonb;
  v_slug TEXT := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_payload->>'slug', ''))), '');
  v_title TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_payload->>'name', p_payload->>'title', '')), '');
  v_canonical_id TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_payload->>'canonical_id', '')), '');
  v_url TEXT := NULLIF(pg_catalog.btrim(COALESCE(p_payload->>'url', '')), '');
  v_canonical_url TEXT;
  v_meta JSONB := COALESCE(p_payload->'type_metadata', '{}'::jsonb);
  v_doi TEXT := private.normalize_doi(COALESCE(p_payload->>'doi', v_meta->>'doi'));
  v_isbn TEXT := private.normalize_isbn(COALESCE(p_payload->>'isbn', v_meta->>'isbn'));
  v_repo TEXT;
  v_rec RECORD;
BEGIN
  IF p_target_type = 'concept' THEN
    IF v_slug IS NOT NULL OR v_canonical_id IS NOT NULL OR v_title IS NOT NULL THEN
      FOR v_rec IN
        SELECT
          c.id,
          c.slug,
          c.name,
          c.canonical_id,
          c.status,
          CASE
            WHEN v_slug IS NOT NULL AND c.slug = v_slug THEN 'slug'
            WHEN v_canonical_id IS NOT NULL AND pg_catalog.upper(c.canonical_id) = pg_catalog.upper(v_canonical_id) THEN 'canonical_id'
            ELSE 'name'
          END AS match_reason
        FROM public.concepts c
        WHERE (v_slug IS NOT NULL AND c.slug = v_slug)
           OR (v_canonical_id IS NOT NULL AND pg_catalog.upper(c.canonical_id) = pg_catalog.upper(v_canonical_id))
           OR (v_title IS NOT NULL AND pg_catalog.lower(c.name) = pg_catalog.lower(v_title))
        LIMIT 5
      LOOP
        v_candidates := v_candidates || pg_catalog.jsonb_build_array(
          pg_catalog.jsonb_build_object(
            'source', 'canonical_concept',
            'entity_id', v_rec.id,
            'slug', v_rec.slug,
            'label', v_rec.name,
            'canonical_id', v_rec.canonical_id,
            'status', v_rec.status,
            'match_reason', v_rec.match_reason
          )
        );
      END LOOP;

      IF v_title IS NOT NULL THEN
        FOR v_rec IN
          SELECT c.id, c.slug, c.name, ca.alias, c.status
          FROM public.concept_aliases ca
          JOIN public.concepts c ON c.id = ca.concept_id
          WHERE ca.normalized_alias = pg_catalog.lower(v_title)
          LIMIT 3
        LOOP
          v_candidates := v_candidates || pg_catalog.jsonb_build_array(
            pg_catalog.jsonb_build_object(
              'source', 'concept_alias',
              'entity_id', v_rec.id,
              'slug', v_rec.slug,
              'label', v_rec.name || ' (alias: ' || v_rec.alias || ')',
              'status', v_rec.status,
              'match_reason', 'alias'
            )
          );
        END LOOP;
      END IF;
    END IF;
  ELSE
    IF v_url IS NOT NULL AND private.is_safe_external_url(v_url) THEN
      v_canonical_url := private.normalize_canonical_url(v_url);
      v_repo := private.normalize_repo_key(v_url, v_meta);
    END IF;

    FOR v_rec IN
      SELECT
        r.id,
        r.slug,
        r.title,
        r.canonical_url,
        r.status,
        CASE
          WHEN v_canonical_url IS NOT NULL AND r.canonical_url = v_canonical_url THEN 'canonical_url'
          WHEN v_slug IS NOT NULL AND r.slug = v_slug THEN 'slug'
          WHEN v_doi IS NOT NULL AND r.normalized_doi = v_doi THEN 'doi'
          WHEN v_isbn IS NOT NULL AND r.normalized_isbn = v_isbn THEN 'isbn'
          WHEN v_repo IS NOT NULL AND r.normalized_repo_key = v_repo THEN 'repository'
          ELSE 'title'
        END AS match_reason
      FROM public.resources r
      WHERE (v_canonical_url IS NOT NULL AND r.canonical_url = v_canonical_url)
         OR (v_slug IS NOT NULL AND r.slug = v_slug)
         OR (v_doi IS NOT NULL AND r.normalized_doi = v_doi)
         OR (v_isbn IS NOT NULL AND r.normalized_isbn = v_isbn)
         OR (v_repo IS NOT NULL AND r.normalized_repo_key = v_repo)
         OR (v_title IS NOT NULL AND pg_catalog.lower(r.title) = pg_catalog.lower(v_title))
      LIMIT 5
    LOOP
      v_candidates := v_candidates || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'source', 'canonical_resource',
          'entity_id', v_rec.id,
          'slug', v_rec.slug,
          'label', v_rec.title,
          'status', v_rec.status,
          'match_reason', v_rec.match_reason
        )
      );
    END LOOP;
  END IF;

  -- Check matching staged records within the same batch
  IF pg_catalog.jsonb_typeof(p_prior_keys) = 'array' AND pg_catalog.jsonb_array_length(p_prior_keys) > 0 THEN
    FOR v_rec IN
      SELECT
        elem->>'row_index' AS prior_row,
        elem->>'label' AS prior_label,
        elem->>'slug' AS prior_slug,
        elem->>'canonical_url' AS prior_canonical_url
      FROM pg_catalog.jsonb_array_elements(p_prior_keys) AS elem
      WHERE (elem->>'target_type') = p_target_type
        AND (
          (v_slug IS NOT NULL AND (elem->>'slug') = v_slug)
          OR (v_canonical_url IS NOT NULL AND (elem->>'canonical_url') = v_canonical_url)
          OR (v_title IS NOT NULL AND pg_catalog.lower(COALESCE(elem->>'label', '')) = pg_catalog.lower(v_title))
        )
      LIMIT 3
    LOOP
      v_candidates := v_candidates || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object(
          'source', 'batch_row',
          'entity_id', NULL,
          'slug', v_rec.prior_slug,
          'label', 'Row #' || (COALESCE(v_rec.prior_row, '0')::INTEGER + 1) || ': ' || COALESCE(v_rec.prior_label, ''),
          'status', 'staged_in_batch',
          'match_reason', 'within_batch_duplicate'
        )
      );
    END LOOP;
  END IF;

  RETURN v_candidates;
END;
$$;

REVOKE ALL ON FUNCTION private.find_item_duplicate_candidates(TEXT, JSONB, JSONB) FROM PUBLIC, anon, authenticated;

-- 3. Public Administrator RPCs (SECURITY DEFINER, strict admin checks)

CREATE OR REPLACE FUNCTION public.check_ingestion_duplicates(p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_results JSONB := '[]'::jsonb;
  v_prior JSONB := '[]'::jsonb;
  v_item JSONB;
  v_idx INTEGER;
  v_target TEXT;
  v_dups JSONB;
  v_url TEXT;
  v_can_url TEXT;
  v_slug TEXT;
  v_label TEXT;
BEGIN
  IF NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Administrator role required to check ingestion duplicates.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF pg_catalog.jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'p_items must be a JSON array.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF pg_catalog.jsonb_array_length(p_items) > 250 THEN
    RAISE EXCEPTION 'Duplicate precheck accepts at most 250 items per request.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  FOR v_idx IN 0 .. pg_catalog.jsonb_array_length(p_items) - 1 LOOP
    v_item := p_items->v_idx;
    v_target := CASE WHEN (v_item->>'target_type') = 'concept' THEN 'concept' ELSE 'resource' END;
    v_dups := private.find_item_duplicate_candidates(v_target, v_item, v_prior);

    v_url := NULLIF(pg_catalog.btrim(COALESCE(v_item->>'url', '')), '');
    v_can_url := CASE
      WHEN v_url IS NOT NULL AND private.is_safe_external_url(v_url) THEN private.normalize_canonical_url(v_url)
      ELSE NULL
    END;
    v_slug := NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(v_item->>'slug', ''))), '');
    v_label := COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_item->>'name', v_item->>'title', '')), ''), 'Untitled');

    v_results := v_results || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'row_index', COALESCE((v_item->>'row_index')::INTEGER, v_idx),
        'duplicates', v_dups
      )
    );

    v_prior := v_prior || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'row_index', v_idx,
        'target_type', v_target,
        'slug', v_slug,
        'canonical_url', v_can_url,
        'label', v_label
      )
    );
  END LOOP;

  RETURN v_results;
END;
$$;

CREATE OR REPLACE FUNCTION public.submit_ingestion_job(
  p_source_type TEXT,
  p_target_entity_type TEXT,
  p_source_name TEXT DEFAULT '',
  p_source_mime_type TEXT DEFAULT NULL,
  p_source_size_bytes INTEGER DEFAULT NULL,
  p_source_checksum_sha256 TEXT DEFAULT NULL,
  p_submitted_url TEXT DEFAULT NULL,
  p_ai_provider_label TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_job public.ingestion_jobs;
  v_idx INTEGER;
  v_raw JSONB;
  v_target TEXT;
  v_errors JSONB;
  v_norm JSONB;
  v_slug TEXT;
  v_title TEXT;
  v_url TEXT;
  v_can_url TEXT;
  v_safe_url TEXT;
  v_domain_slug TEXT;
  v_domain_id UUID;
  v_res_type TEXT;
  v_dups JSONB;
  v_prior JSONB := '[]'::jsonb;
  v_item_row public.ingestion_items;
  v_inserted_items JSONB := '[]'::jsonb;
  v_thumb_url TEXT;
  v_can_id TEXT;
BEGIN
  IF v_uid IS NULL OR NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Administrator role required to submit ingestion jobs.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_source_type NOT IN ('manual', 'json_import', 'csv_import', 'url_submission', 'ai_generated') THEN
    RAISE EXCEPTION 'Unsupported ingestion source type: %', p_source_type USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_target_entity_type NOT IN ('concept', 'resource', 'mixed') THEN
    RAISE EXCEPTION 'Invalid target entity type: %', p_target_entity_type USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_submitted_url IS NOT NULL AND NOT private.is_safe_external_url(p_submitted_url) THEN
    RAISE EXCEPTION 'Submitted URL rejected by SSRF / external HTTP(S) policy.'
      USING ERRCODE = 'check_violation';
  END IF;

  IF pg_catalog.jsonb_typeof(p_items) <> 'array' THEN
    RAISE EXCEPTION 'Ingestion items payload must be a JSON array.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF pg_catalog.jsonb_array_length(p_items) < 1 OR pg_catalog.jsonb_array_length(p_items) > 250 THEN
    RAISE EXCEPTION 'Ingestion batches must contain between 1 and 250 items.'
      USING ERRCODE = 'invalid_parameter_value';
  END IF;

  PERFORM pg_catalog.set_config('app.in_ingestion_rpc', '1', true);

  INSERT INTO public.ingestion_jobs (
    source_type,
    target_entity_type,
    source_name,
    source_mime_type,
    source_size_bytes,
    source_checksum_sha256,
    submitted_url,
    ai_provider_label,
    status,
    submitted_by
  )
  VALUES (
    p_source_type,
    p_target_entity_type,
    COALESCE(NULLIF(pg_catalog.btrim(p_source_name), ''), p_source_type),
    NULLIF(pg_catalog.btrim(COALESCE(p_source_mime_type, '')), ''),
    p_source_size_bytes,
    NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(p_source_checksum_sha256, ''))), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_submitted_url, '')), ''),
    NULLIF(pg_catalog.btrim(COALESCE(p_ai_provider_label, '')), ''),
    'validating',
    v_uid
  )
  RETURNING * INTO v_job;

  INSERT INTO public.ingestion_job_events (
    job_id,
    actor_id,
    event_type,
    from_status,
    to_status,
    details
  )
  VALUES (
    v_job.id,
    v_uid,
    'job_submitted',
    NULL,
    'submitted',
    pg_catalog.jsonb_build_object(
      'source_type', p_source_type,
      'target_entity_type', p_target_entity_type,
      'item_count', pg_catalog.jsonb_array_length(p_items)
    )
  );

  FOR v_idx IN 0 .. pg_catalog.jsonb_array_length(p_items) - 1 LOOP
    v_raw := p_items->v_idx;
    v_errors := '[]'::jsonb;
    v_safe_url := NULL;
    v_can_url := NULL;
    v_dups := '[]'::jsonb;

    v_target := pg_catalog.lower(pg_catalog.btrim(COALESCE(v_raw->>'target_type', '')));
    IF v_target NOT IN ('concept', 'resource') THEN
      IF p_target_entity_type IN ('concept', 'resource') THEN
        v_target := p_target_entity_type;
      ELSE
        v_target := 'resource';
        v_errors := v_errors || pg_catalog.jsonb_build_array('Invalid or missing target_type (expected concept or resource).');
      END IF;
    END IF;

    v_title := pg_catalog.btrim(COALESCE(v_raw->>'name', v_raw->>'title', ''));
    IF pg_catalog.char_length(v_title) < 2 OR pg_catalog.char_length(v_title) > 250 THEN
      v_errors := v_errors || pg_catalog.jsonb_build_array('Title/name must be between 2 and 250 characters.');
      IF v_title = '' THEN
        v_title := 'Invalid Row #' || (v_idx + 1);
      END IF;
    END IF;

    v_slug := pg_catalog.lower(pg_catalog.btrim(COALESCE(v_raw->>'slug', '')));
    IF v_slug = '' OR v_slug !~ '^[a-z0-9]+(?:-[a-z0-9]+)*$' THEN
      v_errors := v_errors || pg_catalog.jsonb_build_array('Slug must be lowercase kebab-case (a-z, 0-9, hyphens).');
    END IF;

    IF v_target = 'concept' THEN
      v_domain_slug := pg_catalog.lower(pg_catalog.btrim(COALESCE(v_raw->>'primary_domain_slug', '')));
      v_domain_id := NULL;

      IF NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'primary_domain_id', '')), '') IS NOT NULL THEN
        BEGIN
          v_domain_id := (v_raw->>'primary_domain_id')::UUID;
        EXCEPTION WHEN invalid_text_representation THEN
          v_domain_id := NULL;
          v_errors := v_errors || pg_catalog.jsonb_build_array('primary_domain_id is not a valid UUID.');
        END;
      END IF;

      IF v_domain_id IS NULL AND v_domain_slug <> '' THEN
        SELECT id INTO v_domain_id FROM public.domains WHERE slug = v_domain_slug LIMIT 1;
      ELSIF v_domain_id IS NOT NULL THEN
        PERFORM 1 FROM public.domains WHERE id = v_domain_id;
        IF NOT FOUND THEN
          v_domain_id := NULL;
        END IF;
      END IF;

      IF v_domain_id IS NULL THEN
        v_errors := v_errors || pg_catalog.jsonb_build_array('Primary domain could not be resolved to an existing domain.');
      END IF;

      IF NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'difficulty', '')), '') IS NOT NULL
         AND pg_catalog.lower(pg_catalog.btrim(v_raw->>'difficulty')) NOT IN ('beginner', 'intermediate', 'advanced', 'research') THEN
        v_errors := v_errors || pg_catalog.jsonb_build_array('Concept difficulty must be beginner, intermediate, advanced, or research.');
      END IF;

      v_can_id := NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'canonical_id', '')), '');
      IF v_can_id IS NULL AND v_slug <> '' THEN
        v_can_id := 'CON-' || pg_catalog.left(pg_catalog.upper(pg_catalog.replace(v_slug, '-', '_')), 58);
      END IF;

      v_norm := pg_catalog.jsonb_build_object(
        'target_type', 'concept',
        'name', v_title,
        'slug', v_slug,
        'canonical_id', v_can_id,
        'short_description', COALESCE(v_raw->>'short_description', ''),
        'primary_domain_id', v_domain_id,
        'primary_domain_slug', v_domain_slug,
        'parent_concept_slug', NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(v_raw->>'parent_concept_slug', ''))), ''),
        'difficulty', NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(v_raw->>'difficulty', ''))), ''),
        'estimated_minutes', CASE
          WHEN (v_raw->>'estimated_minutes') ~ '^\d+$' THEN (v_raw->>'estimated_minutes')::INTEGER
          ELSE NULL
        END,
        'title', COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'revision_title', '')), ''), v_title),
        'summary', COALESCE(v_raw->>'summary', v_raw->>'short_description', ''),
        'body_markdown', COALESCE(v_raw->>'body_markdown', ''),
        'sections', CASE
          WHEN pg_catalog.jsonb_typeof(v_raw->'sections') = 'array' THEN v_raw->'sections'
          ELSE '[]'::jsonb
        END,
        'learning_objectives', CASE
          WHEN pg_catalog.jsonb_typeof(v_raw->'learning_objectives') = 'array' THEN v_raw->'learning_objectives'
          ELSE '[]'::jsonb
        END,
        'examples', CASE
          WHEN pg_catalog.jsonb_typeof(v_raw->'examples') = 'array' THEN v_raw->'examples'
          ELSE '[]'::jsonb
        END,
        'aliases', CASE
          WHEN pg_catalog.jsonb_typeof(v_raw->'aliases') = 'array' THEN v_raw->'aliases'
          ELSE '[]'::jsonb
        END,
        'secondary_domain_slugs', CASE
          WHEN pg_catalog.jsonb_typeof(v_raw->'secondary_domain_slugs') = 'array' THEN v_raw->'secondary_domain_slugs'
          ELSE '[]'::jsonb
        END,
        'change_summary', COALESCE(
          NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'change_summary', '')), ''),
          'Staged via ' || p_source_type
        )
      );
    ELSE
      v_url := NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'url', '')), '');
      IF v_url IS NULL OR NOT private.is_safe_external_url(v_url) THEN
        v_errors := v_errors || pg_catalog.jsonb_build_array('Destination URL is missing or rejected by SSRF/external HTTP(S) validation.');
      ELSE
        v_safe_url := v_url;
        v_can_url := private.normalize_canonical_url(v_url);
      END IF;

      v_thumb_url := NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'thumbnail_url', '')), '');
      IF v_thumb_url IS NOT NULL AND NOT private.is_safe_external_url(v_thumb_url) THEN
        v_errors := v_errors || pg_catalog.jsonb_build_array('Thumbnail URL rejected by external URL safety validation.');
      END IF;

      v_res_type := pg_catalog.lower(pg_catalog.btrim(COALESCE(v_raw->>'resource_type_key', 'other')));
      PERFORM 1 FROM public.resource_categories WHERE key = v_res_type AND is_active = true;
      IF NOT FOUND THEN
        v_errors := v_errors || pg_catalog.jsonb_build_array('Unknown or inactive resource_type_key: ' || v_res_type);
      END IF;

      IF NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'difficulty', '')), '') IS NOT NULL
         AND pg_catalog.lower(pg_catalog.btrim(v_raw->>'difficulty')) NOT IN ('beginner', 'intermediate', 'advanced', 'expert') THEN
        v_errors := v_errors || pg_catalog.jsonb_build_array('Resource difficulty must be beginner, intermediate, advanced, or expert.');
      END IF;

      IF NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'access_type', '')), '') IS NOT NULL
         AND pg_catalog.lower(pg_catalog.btrim(v_raw->>'access_type')) NOT IN ('free', 'paid', 'freemium', 'subscription', 'unknown') THEN
        v_errors := v_errors || pg_catalog.jsonb_build_array('access_type must be free, paid, freemium, subscription, or unknown.');
      END IF;

      v_norm := pg_catalog.jsonb_build_object(
        'target_type', 'resource',
        'title', v_title,
        'slug', v_slug,
        'url', v_safe_url,
        'resource_type_key', v_res_type,
        'description', COALESCE(v_raw->>'description', ''),
        'publisher', NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'publisher', '')), ''),
        'author', NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'author', '')), ''),
        'difficulty', NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(v_raw->>'difficulty', ''))), ''),
        'access_type', COALESCE(NULLIF(pg_catalog.lower(pg_catalog.btrim(COALESCE(v_raw->>'access_type', ''))), ''), 'unknown'),
        'language', COALESCE(NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'language', '')), ''), 'en'),
        'estimated_minutes', CASE
          WHEN (v_raw->>'estimated_minutes') ~ '^\d+$' THEN (v_raw->>'estimated_minutes')::INTEGER
          ELSE NULL
        END,
        'license', NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'license', '')), ''),
        'thumbnail_url', CASE
          WHEN v_thumb_url IS NOT NULL AND private.is_safe_external_url(v_thumb_url) THEN v_thumb_url
          ELSE NULL
        END,
        'type_metadata', CASE
          WHEN pg_catalog.jsonb_typeof(v_raw->'type_metadata') = 'object' THEN v_raw->'type_metadata'
          ELSE pg_catalog.jsonb_strip_nulls(
            pg_catalog.jsonb_build_object(
              'doi', NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'doi', '')), ''),
              'isbn', NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'isbn', '')), ''),
              'repository_url', NULLIF(pg_catalog.btrim(COALESCE(v_raw->>'repository_url', '')), '')
            )
          )
        END,
        'concept_slugs', CASE
          WHEN pg_catalog.jsonb_typeof(v_raw->'concept_slugs') = 'array' THEN v_raw->'concept_slugs'
          ELSE '[]'::jsonb
        END,
        'concept_ids', CASE
          WHEN pg_catalog.jsonb_typeof(v_raw->'concept_ids') = 'array' THEN v_raw->'concept_ids'
          ELSE '[]'::jsonb
        END
      );
    END IF;

    v_dups := private.find_item_duplicate_candidates(v_target, v_norm, v_prior);

    INSERT INTO public.ingestion_items (
      job_id,
      row_index,
      target_type,
      source_type,
      title_preview,
      slug_candidate,
      submitted_url,
      canonical_url,
      raw_payload,
      normalized_payload,
      validation_status,
      validation_errors,
      duplicate_candidates,
      has_duplicates,
      workflow_status,
      submitted_by
    )
    VALUES (
      v_job.id,
      v_idx,
      v_target,
      p_source_type,
      pg_catalog.left(v_title, 250),
      NULLIF(v_slug, ''),
      v_safe_url,
      v_can_url,
      v_raw,
      v_norm,
      CASE WHEN pg_catalog.jsonb_array_length(v_errors) = 0 THEN 'valid' ELSE 'invalid' END,
      v_errors,
      v_dups,
      pg_catalog.jsonb_array_length(v_dups) > 0,
      CASE WHEN pg_catalog.jsonb_array_length(v_errors) = 0 THEN 'awaiting_review' ELSE 'failed' END,
      v_uid
    )
    RETURNING * INTO v_item_row;

    IF v_item_row.has_duplicates THEN
      INSERT INTO public.ingestion_job_events (
        job_id, item_id, actor_id, event_type, from_status, to_status, details
      )
      VALUES (
        v_job.id,
        v_item_row.id,
        v_uid,
        'duplicate_detected',
        'validating',
        v_item_row.workflow_status,
        pg_catalog.jsonb_build_object('candidate_count', pg_catalog.jsonb_array_length(v_dups))
      );
    END IF;

    v_prior := v_prior || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'row_index', v_idx,
        'target_type', v_target,
        'slug', NULLIF(v_slug, ''),
        'canonical_url', v_can_url,
        'label', v_title
      )
    );

    v_inserted_items := v_inserted_items || pg_catalog.jsonb_build_array(pg_catalog.to_jsonb(v_item_row));
  END LOOP;

  v_job := private.recompute_ingestion_job_status(v_job.id);

  INSERT INTO public.ingestion_job_events (
    job_id,
    actor_id,
    event_type,
    from_status,
    to_status,
    details
  )
  VALUES (
    v_job.id,
    v_uid,
    'validation_completed',
    'validating',
    v_job.status,
    pg_catalog.jsonb_build_object(
      'total_items', v_job.total_items,
      'valid_items', v_job.valid_items,
      'invalid_items', v_job.invalid_items
    )
  );

  INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    'ingestion_job_submitted',
    'ingestion_job',
    v_job.id,
    pg_catalog.jsonb_build_object(
      'source_type', v_job.source_type,
      'source_name', v_job.source_name,
      'status', v_job.status,
      'total_items', v_job.total_items,
      'valid_items', v_job.valid_items,
      'invalid_items', v_job.invalid_items,
      'ai_provider_label', v_job.ai_provider_label
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'job', pg_catalog.to_jsonb(v_job),
    'items', v_inserted_items
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.review_ingestion_items(
  p_item_ids UUID[],
  p_decision TEXT,
  p_review_notes TEXT DEFAULT ''
)
RETURNS SETOF public.ingestion_items
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_item public.ingestion_items;
  v_updated public.ingestion_items;
  v_job_ids UUID[] := ARRAY[]::UUID[];
  v_jid UUID;
  v_notes TEXT := pg_catalog.btrim(COALESCE(p_review_notes, ''));
BEGIN
  IF v_uid IS NULL OR NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Administrator role required to review ingestion items.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected', 'awaiting_review') THEN
    RAISE EXCEPTION 'Invalid review decision: %', p_decision USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_item_ids IS NULL OR COALESCE(pg_catalog.array_length(p_item_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'At least one ingestion item ID is required.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  PERFORM pg_catalog.set_config('app.in_ingestion_rpc', '1', true);

  FOR v_item IN
    SELECT * FROM public.ingestion_items
    WHERE id = ANY (p_item_ids)
    ORDER BY row_index ASC
    FOR UPDATE
  LOOP
    IF v_item.workflow_status = 'published' THEN
      RAISE EXCEPTION 'Published item "%" cannot be reviewed again.', v_item.title_preview
        USING ERRCODE = 'check_violation';
    END IF;

    IF p_decision = 'approved' AND v_item.validation_status <> 'valid' THEN
      RAISE EXCEPTION 'Invalid item "%" failed validation and cannot be approved.', v_item.title_preview
        USING ERRCODE = 'check_violation';
    END IF;

    IF p_decision = 'awaiting_review' AND v_item.validation_status <> 'valid' THEN
      RAISE EXCEPTION 'Invalid item "%" must pass validation before returning to awaiting review.', v_item.title_preview
        USING ERRCODE = 'check_violation';
    END IF;

    UPDATE public.ingestion_items
       SET workflow_status = p_decision,
           reviewed_by = v_uid,
           reviewed_at = pg_catalog.now(),
           review_notes = CASE WHEN v_notes <> '' THEN v_notes ELSE review_notes END
     WHERE id = v_item.id
     RETURNING * INTO v_updated;

    INSERT INTO public.ingestion_job_events (
      job_id,
      item_id,
      actor_id,
      event_type,
      from_status,
      to_status,
      details
    )
    VALUES (
      v_updated.job_id,
      v_updated.id,
      v_uid,
      CASE
        WHEN p_decision = 'approved' THEN 'item_approved'
        WHEN p_decision = 'rejected' THEN 'item_rejected'
        ELSE 'item_returned_to_review'
      END,
      v_item.workflow_status,
      v_updated.workflow_status,
      pg_catalog.jsonb_build_object('review_notes', v_updated.review_notes)
    );

    IF NOT (v_updated.job_id = ANY (v_job_ids)) THEN
      v_job_ids := v_job_ids || v_updated.job_id;
    END IF;

    RETURN NEXT v_updated;
  END LOOP;

  FOREACH v_jid IN ARRAY v_job_ids LOOP
    PERFORM private.recompute_ingestion_job_status(v_jid);
    UPDATE public.ingestion_jobs SET reviewed_by = v_uid WHERE id = v_jid;
  END LOOP;

  INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    CASE
      WHEN p_decision = 'approved' THEN 'ingestion_items_approved'
      WHEN p_decision = 'rejected' THEN 'ingestion_items_rejected'
      ELSE 'ingestion_items_requeued'
    END,
    'ingestion_job',
    v_job_ids[1],
    pg_catalog.jsonb_build_object(
      'item_count', pg_catalog.array_length(p_item_ids, 1),
      'decision', p_decision,
      'notes', v_notes
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.publish_ingestion_items(
  p_item_ids UUID[],
  p_destination_mode TEXT DEFAULT 'published',
  p_ignore_duplicates BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_item public.ingestion_items;
  v_updated public.ingestion_items;
  v_succeeded_ids UUID[] := ARRAY[]::UUID[];
  v_failed_items JSONB := '[]'::jsonb;
  v_out_items JSONB := '[]'::jsonb;
  v_job_ids UUID[] := ARRAY[]::UUID[];
  v_jid UUID;
  v_norm JSONB;
  v_concept public.concepts;
  v_revision public.concept_revisions;
  v_resource public.resources;
  v_parent_id UUID;
  v_domain_id UUID;
  v_sec_slug TEXT;
  v_sec_domain_id UUID;
  v_alias_elem JSONB;
  v_concept_ids UUID[];
  v_c_slug TEXT;
  v_cid UUID;
  v_sections JSONB;
  v_objectives JSONB;
  v_examples JSONB;
  v_err_msg TEXT;
BEGIN
  IF v_uid IS NULL OR NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Administrator role required to publish ingestion items.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_destination_mode NOT IN ('draft_only', 'published') THEN
    RAISE EXCEPTION 'Invalid destination mode: %', p_destination_mode USING ERRCODE = 'invalid_parameter_value';
  END IF;

  IF p_item_ids IS NULL OR COALESCE(pg_catalog.array_length(p_item_ids, 1), 0) = 0 THEN
    RAISE EXCEPTION 'At least one approved ingestion item ID is required.' USING ERRCODE = 'invalid_parameter_value';
  END IF;

  PERFORM pg_catalog.set_config('app.in_ingestion_rpc', '1', true);

  FOR v_item IN
    SELECT * FROM public.ingestion_items
    WHERE id = ANY (p_item_ids)
    ORDER BY row_index ASC
    FOR UPDATE
  LOOP
    IF NOT (v_item.job_id = ANY (v_job_ids)) THEN
      v_job_ids := v_job_ids || v_item.job_id;
    END IF;

    BEGIN
      IF v_item.validation_status <> 'valid' THEN
        RAISE EXCEPTION 'Item "%" failed schema validation.', v_item.title_preview USING ERRCODE = 'check_violation';
      END IF;

      IF v_item.workflow_status <> 'approved' THEN
        RAISE EXCEPTION 'Item "%" must be in approved state before publication (current: %).', v_item.title_preview, v_item.workflow_status
          USING ERRCODE = 'check_violation';
      END IF;

      IF v_item.has_duplicates AND NOT p_ignore_duplicates THEN
        RAISE EXCEPTION 'Duplicate candidate detected for "%". Review duplicates and enable override if intentional.', v_item.title_preview
          USING ERRCODE = 'unique_violation';
      END IF;

      v_norm := v_item.normalized_payload;

      IF v_item.target_type = 'concept' THEN
        v_domain_id := (v_norm->>'primary_domain_id')::UUID;
        v_parent_id := NULL;
        IF NULLIF(COALESCE(v_norm->>'parent_concept_slug', ''), '') IS NOT NULL THEN
          SELECT id INTO v_parent_id FROM public.concepts WHERE slug = (v_norm->>'parent_concept_slug') LIMIT 1;
          IF v_parent_id IS NULL THEN
            RAISE EXCEPTION 'Parent concept slug "%" does not exist.', (v_norm->>'parent_concept_slug');
          END IF;
        END IF;

        INSERT INTO public.concepts (
          canonical_id,
          slug,
          name,
          short_description,
          parent_concept_id,
          primary_domain_id,
          difficulty,
          estimated_minutes,
          status,
          created_by,
          updated_by
        )
        VALUES (
          COALESCE(NULLIF(v_norm->>'canonical_id', ''), 'CON-' || pg_catalog.left(pg_catalog.upper(pg_catalog.replace(v_norm->>'slug', '-', '_')), 58)),
          v_norm->>'slug',
          v_norm->>'name',
          COALESCE(v_norm->>'short_description', ''),
          v_parent_id,
          v_domain_id,
          NULLIF(v_norm->>'difficulty', ''),
          CASE WHEN NULLIF(v_norm->>'estimated_minutes', '') IS NOT NULL THEN (v_norm->>'estimated_minutes')::INTEGER ELSE NULL END,
          'draft',
          v_uid,
          v_uid
        )
        RETURNING * INTO v_concept;

        -- Optional secondary domains
        IF pg_catalog.jsonb_typeof(v_norm->'secondary_domain_slugs') = 'array' THEN
          FOR v_sec_slug IN SELECT pg_catalog.jsonb_array_elements_text(v_norm->'secondary_domain_slugs') LOOP
            SELECT id INTO v_sec_domain_id FROM public.domains WHERE slug = pg_catalog.lower(pg_catalog.btrim(v_sec_slug)) LIMIT 1;
            IF v_sec_domain_id IS NOT NULL AND v_sec_domain_id <> v_domain_id THEN
              INSERT INTO public.concept_domain_memberships (concept_id, domain_id, membership_type)
              VALUES (v_concept.id, v_sec_domain_id, 'secondary')
              ON CONFLICT (concept_id, domain_id) DO NOTHING;
            END IF;
          END LOOP;
        END IF;

        -- Optional aliases
        IF pg_catalog.jsonb_typeof(v_norm->'aliases') = 'array' THEN
          FOR v_alias_elem IN SELECT pg_catalog.jsonb_array_elements(v_norm->'aliases') LOOP
            IF pg_catalog.jsonb_typeof(v_alias_elem) = 'string' THEN
              INSERT INTO public.concept_aliases (concept_id, alias, alias_type)
              VALUES (v_concept.id, pg_catalog.btrim(v_alias_elem #>> '{}'), 'synonym')
              ON CONFLICT DO NOTHING;
            ELSIF pg_catalog.jsonb_typeof(v_alias_elem) = 'object' AND NULLIF(pg_catalog.btrim(COALESCE(v_alias_elem->>'alias', '')), '') IS NOT NULL THEN
              INSERT INTO public.concept_aliases (concept_id, alias, alias_type)
              VALUES (
                v_concept.id,
                pg_catalog.btrim(v_alias_elem->>'alias'),
                CASE
                  WHEN (v_alias_elem->>'alias_type') IN ('acronym', 'abbreviation', 'synonym', 'former_name', 'common_term') THEN (v_alias_elem->>'alias_type')
                  ELSE 'synonym'
                END
              )
              ON CONFLICT DO NOTHING;
            END IF;
          END LOOP;
        END IF;

        v_sections := COALESCE(v_norm->'sections', '[]'::jsonb);
        v_objectives := COALESCE(v_norm->'learning_objectives', '[]'::jsonb);
        v_examples := COALESCE(v_norm->'examples', '[]'::jsonb);

        v_revision := public.create_concept_revision(
          p_concept_id := v_concept.id,
          p_title := COALESCE(NULLIF(v_norm->>'title', ''), v_concept.name),
          p_summary := COALESCE(v_norm->>'summary', ''),
          p_body_markdown := COALESCE(v_norm->>'body_markdown', ''),
          p_sections := v_sections,
          p_learning_objectives := v_objectives,
          p_examples := v_examples,
          p_difficulty := v_concept.difficulty,
          p_estimated_minutes := v_concept.estimated_minutes,
          p_change_summary := COALESCE(v_norm->>'change_summary', 'Ingested via ' || v_item.source_type) || ' [Job ' || v_item.job_id::TEXT || ']'
        );

        IF p_destination_mode = 'published' THEN
          PERFORM public.transition_revision_status(v_revision.id, 'under_review', 'Submitted via approved ingestion item');
          PERFORM public.transition_revision_status(v_revision.id, 'verified', 'Verified via approved ingestion publication');
          v_revision := public.publish_concept_revision(v_revision.id, 'Published from approved ingestion queue [Job ' || v_item.job_id::TEXT || ']');
        END IF;

        UPDATE public.ingestion_items
           SET workflow_status = 'published',
               published_concept_id = v_concept.id,
               published_revision_id = v_revision.id,
               published_at = pg_catalog.now(),
               publish_error = NULL
         WHERE id = v_item.id
         RETURNING * INTO v_updated;

      ELSE
        v_concept_ids := ARRAY[]::UUID[];
        IF pg_catalog.jsonb_typeof(v_norm->'concept_ids') = 'array' THEN
          FOR v_c_slug IN SELECT pg_catalog.jsonb_array_elements_text(v_norm->'concept_ids') LOOP
            BEGIN
              v_cid := v_c_slug::UUID;
              PERFORM 1 FROM public.concepts WHERE id = v_cid;
              IF FOUND AND NOT (v_cid = ANY (v_concept_ids)) THEN
                v_concept_ids := v_concept_ids || v_cid;
              END IF;
            EXCEPTION WHEN invalid_text_representation THEN
              NULL;
            END;
          END LOOP;
        END IF;

        IF pg_catalog.jsonb_typeof(v_norm->'concept_slugs') = 'array' THEN
          FOR v_c_slug IN SELECT pg_catalog.jsonb_array_elements_text(v_norm->'concept_slugs') LOOP
            SELECT id INTO v_cid FROM public.concepts WHERE slug = pg_catalog.lower(pg_catalog.btrim(v_c_slug)) LIMIT 1;
            IF v_cid IS NOT NULL AND NOT (v_cid = ANY (v_concept_ids)) THEN
              v_concept_ids := v_concept_ids || v_cid;
            END IF;
          END LOOP;
        END IF;

        v_resource := public.create_resource(
          p_slug := v_norm->>'slug',
          p_url := v_norm->>'url',
          p_resource_type_key := COALESCE(v_norm->>'resource_type_key', 'other'),
          p_title := v_norm->>'title',
          p_description := COALESCE(v_norm->>'description', ''),
          p_publisher := NULLIF(v_norm->>'publisher', ''),
          p_author := NULLIF(v_norm->>'author', ''),
          p_difficulty := NULLIF(v_norm->>'difficulty', ''),
          p_access_type := COALESCE(NULLIF(v_norm->>'access_type', ''), 'unknown'),
          p_language := NULLIF(v_norm->>'language', ''),
          p_estimated_minutes := CASE WHEN NULLIF(v_norm->>'estimated_minutes', '') IS NOT NULL THEN (v_norm->>'estimated_minutes')::INTEGER ELSE NULL END,
          p_publication_date := NULL,
          p_source_updated_at := NULL,
          p_license := NULLIF(v_norm->>'license', ''),
          p_thumbnail_url := NULLIF(v_norm->>'thumbnail_url', ''),
          p_type_metadata := COALESCE(v_norm->'type_metadata', '{}'::jsonb),
          p_concept_ids := v_concept_ids
        );

        IF p_destination_mode = 'published' THEN
          v_resource := public.verify_resource(
            p_resource_id := v_resource.id,
            p_target_status := 'verified',
            p_verification_method := 'manual_admin_review',
            p_verification_notes := 'Published & verified from approved ingestion queue [Job ' || v_item.job_id::TEXT || ']',
            p_check_outcome := 'manual'
          );
        END IF;

        UPDATE public.ingestion_items
           SET workflow_status = 'published',
               published_resource_id = v_resource.id,
               published_at = pg_catalog.now(),
               publish_error = NULL
         WHERE id = v_item.id
         RETURNING * INTO v_updated;
      END IF;

      INSERT INTO public.ingestion_job_events (
        job_id,
        item_id,
        actor_id,
        event_type,
        from_status,
        to_status,
        details
      )
      VALUES (
        v_updated.job_id,
        v_updated.id,
        v_uid,
        'item_published',
        'approved',
        'published',
        pg_catalog.jsonb_build_object(
          'destination_mode', p_destination_mode,
          'concept_id', v_updated.published_concept_id,
          'revision_id', v_updated.published_revision_id,
          'resource_id', v_updated.published_resource_id
        )
      );

      v_succeeded_ids := v_succeeded_ids || v_updated.id;
      v_out_items := v_out_items || pg_catalog.jsonb_build_array(pg_catalog.to_jsonb(v_updated));

    EXCEPTION WHEN OTHERS THEN
      GET STACKED DIAGNOSTICS v_err_msg = MESSAGE_TEXT;

      PERFORM pg_catalog.set_config('app.in_ingestion_rpc', '1', true);

      UPDATE public.ingestion_items
         SET workflow_status = 'failed',
             publish_error = v_err_msg
       WHERE id = v_item.id
       RETURNING * INTO v_updated;

      INSERT INTO public.ingestion_job_events (
        job_id,
        item_id,
        actor_id,
        event_type,
        from_status,
        to_status,
        details
      )
      VALUES (
        v_updated.job_id,
        v_updated.id,
        v_uid,
        'item_failed',
        v_item.workflow_status,
        'failed',
        pg_catalog.jsonb_build_object('error', v_err_msg)
      );

      v_failed_items := v_failed_items || pg_catalog.jsonb_build_array(
        pg_catalog.jsonb_build_object('id', v_updated.id, 'title', v_updated.title_preview, 'error', v_err_msg)
      );
      v_out_items := v_out_items || pg_catalog.jsonb_build_array(pg_catalog.to_jsonb(v_updated));
    END;
  END LOOP;

  FOREACH v_jid IN ARRAY v_job_ids LOOP
    PERFORM private.recompute_ingestion_job_status(v_jid);
  END LOOP;

  INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    'ingestion_batch_published',
    'ingestion_job',
    v_job_ids[1],
    pg_catalog.jsonb_build_object(
      'destination_mode', p_destination_mode,
      'succeeded_count', COALESCE(pg_catalog.array_length(v_succeeded_ids, 1), 0),
      'failed_count', pg_catalog.jsonb_array_length(v_failed_items)
    )
  );

  RETURN pg_catalog.jsonb_build_object(
    'succeeded_ids', pg_catalog.to_jsonb(v_succeeded_ids),
    'failed_items', v_failed_items,
    'items', v_out_items
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_activity_summary()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Administrator role required to view admin metrics.'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN pg_catalog.jsonb_build_object(
    'domains_published', (SELECT COUNT(*)::INTEGER FROM public.domains WHERE status = 'published'),
    'concepts_published', (SELECT COUNT(*)::INTEGER FROM public.concepts WHERE status = 'published'),
    'concepts_draft', (SELECT COUNT(*)::INTEGER FROM public.concepts WHERE status = 'draft'),
    'revisions_pending', (SELECT COUNT(*)::INTEGER FROM public.concept_revisions WHERE status IN ('draft', 'under_review', 'verified', 'needs_updating')),
    'resources_verified', (SELECT COUNT(*)::INTEGER FROM public.resources WHERE status = 'verified'),
    'resources_unverified', (SELECT COUNT(*)::INTEGER FROM public.resources WHERE status IN ('unverified', 'needs_review', 'broken')),
    'ingestion_jobs_total', (SELECT COUNT(*)::INTEGER FROM public.ingestion_jobs WHERE status <> 'archived'),
    'ingestion_items_awaiting_review', (SELECT COUNT(*)::INTEGER FROM public.ingestion_items WHERE workflow_status = 'awaiting_review'),
    'ingestion_items_approved', (SELECT COUNT(*)::INTEGER FROM public.ingestion_items WHERE workflow_status = 'approved'),
    'ingestion_items_rejected', (SELECT COUNT(*)::INTEGER FROM public.ingestion_items WHERE workflow_status = 'rejected'),
    'ingestion_items_failed', (SELECT COUNT(*)::INTEGER FROM public.ingestion_items WHERE workflow_status = 'failed'),
    'ingestion_items_published', (SELECT COUNT(*)::INTEGER FROM public.ingestion_items WHERE workflow_status = 'published')
  );
END;
$$;

-- 4. Least-Privilege Grants & Strict Administrator-Only RLS

ALTER TABLE public.ingestion_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingestion_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingestion_job_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.ingestion_jobs FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ingestion_jobs TO authenticated;
GRANT ALL ON TABLE public.ingestion_jobs TO service_role;

CREATE POLICY ingestion_jobs_admin_select
  ON public.ingestion_jobs
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

REVOKE ALL ON TABLE public.ingestion_items FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ingestion_items TO authenticated;
GRANT ALL ON TABLE public.ingestion_items TO service_role;

CREATE POLICY ingestion_items_admin_select
  ON public.ingestion_items
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

REVOKE ALL ON TABLE public.ingestion_job_events FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.ingestion_job_events TO authenticated;
GRANT ALL ON TABLE public.ingestion_job_events TO service_role;

CREATE POLICY ingestion_job_events_admin_select
  ON public.ingestion_job_events
  FOR SELECT
  TO authenticated
  USING (private.current_user_has_role('administrator'));

REVOKE ALL ON FUNCTION public.check_ingestion_duplicates(JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_ingestion_duplicates(JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_ingestion_job(TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_ingestion_job(TEXT, TEXT, TEXT, TEXT, INTEGER, TEXT, TEXT, TEXT, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.review_ingestion_items(UUID[], TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_ingestion_items(UUID[], TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.publish_ingestion_items(UUID[], TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.publish_ingestion_items(UUID[], TEXT, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.get_admin_activity_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_activity_summary() TO authenticated;
