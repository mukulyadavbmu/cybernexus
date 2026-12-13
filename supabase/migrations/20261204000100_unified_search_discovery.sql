-- Phase 4.5: Unified Search & Discovery (PostgreSQL FTS + pg_trgm behind SearchProvider contract)
-- Follows approved SRS v1.0 roles ('learner', 'administrator'), DATABASE.md §9 normalized projection,
-- and strict public/learner visibility boundaries (published domains/concepts & verified resources only).

-- 1. Enable trigram extension inside dedicated extensions schema
CREATE EXTENSION IF NOT EXISTS pg_trgm WITH SCHEMA extensions;

-- 2. Configurable ranking weights table (keeps ranking constants inspectable in one place)
CREATE TABLE public.search_ranking_config (
  config_key TEXT PRIMARY KEY DEFAULT 'default' CHECK (config_key = 'default'),
  exact_title_weight DOUBLE PRECISION NOT NULL DEFAULT 1000.0 CHECK (exact_title_weight >= 0),
  exact_identifier_or_slug_weight DOUBLE PRECISION NOT NULL DEFAULT 900.0 CHECK (exact_identifier_or_slug_weight >= 0),
  exact_alias_weight DOUBLE PRECISION NOT NULL DEFAULT 850.0 CHECK (exact_alias_weight >= 0),
  title_prefix_weight DOUBLE PRECISION NOT NULL DEFAULT 400.0 CHECK (title_prefix_weight >= 0),
  title_substring_weight DOUBLE PRECISION NOT NULL DEFAULT 250.0 CHECK (title_substring_weight >= 0),
  fts_weight DOUBLE PRECISION NOT NULL DEFAULT 120.0 CHECK (fts_weight >= 0),
  trigram_title_weight DOUBLE PRECISION NOT NULL DEFAULT 100.0 CHECK (trigram_title_weight >= 0),
  trigram_alias_weight DOUBLE PRECISION NOT NULL DEFAULT 90.0 CHECK (trigram_alias_weight >= 0),
  min_trigram_similarity DOUBLE PRECISION NOT NULL DEFAULT 0.25 CHECK (min_trigram_similarity BETWEEN 0.05 AND 1.0),
  recency_tiebreaker_weight DOUBLE PRECISION NOT NULL DEFAULT 0.01 CHECK (recency_tiebreaker_weight >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now()
);

INSERT INTO public.search_ranking_config (config_key)
VALUES ('default')
ON CONFLICT (config_key) DO NOTHING;

-- 3. Rebuildable search projection table (strictly learner-eligible public content ONLY)
CREATE TABLE public.search_documents (
  id UUID PRIMARY KEY DEFAULT pg_catalog.gen_random_uuid(),
  entity_type TEXT NOT NULL CHECK (entity_type IN ('domain', 'concept', 'resource')),
  entity_id UUID NOT NULL,
  published_revision_id UUID NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL,
  canonical_identifier TEXT NULL,
  aliases_text TEXT NOT NULL DEFAULT '',
  aliases_list JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (pg_catalog.jsonb_typeof(aliases_list) = 'array'),
  summary TEXT NOT NULL DEFAULT '',
  body_text TEXT NOT NULL DEFAULT '',
  metadata_text TEXT NOT NULL DEFAULT '',
  difficulty TEXT NULL CHECK (
    difficulty IS NULL OR difficulty IN ('beginner', 'intermediate', 'advanced', 'expert', 'research')
  ),
  resource_type_key TEXT NULL REFERENCES public.resource_categories(key) ON DELETE SET NULL,
  resource_type_label TEXT NULL,
  access_type TEXT NULL CHECK (
    access_type IS NULL OR access_type IN ('free', 'paid', 'freemium', 'subscription', 'unknown')
  ),
  domain_labels JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (pg_catalog.jsonb_typeof(domain_labels) = 'array'),
  destination_route TEXT NOT NULL,
  search_vector TSVECTOR NOT NULL,
  entity_updated_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  indexed_at TIMESTAMPTZ NOT NULL DEFAULT pg_catalog.now(),
  CONSTRAINT search_documents_unique_entity UNIQUE (entity_type, entity_id)
);

-- 4. Normalized domain associations for indexed search documents (DATABASE.md §9.2-9.3, CONF-005)
CREATE TABLE public.search_document_domains (
  search_document_id UUID NOT NULL REFERENCES public.search_documents(id) ON DELETE CASCADE,
  domain_id UUID NOT NULL REFERENCES public.domains(id) ON DELETE CASCADE,
  PRIMARY KEY (search_document_id, domain_id)
);

-- 5. Indexes for weighted FTS, trigram matching, exact/prefix lookup, and filtered sorting
CREATE INDEX search_documents_vector_gin_idx
  ON public.search_documents USING gin (search_vector);

CREATE INDEX search_documents_title_trgm_idx
  ON public.search_documents USING gin (lower(title) extensions.gin_trgm_ops);

CREATE INDEX search_documents_aliases_trgm_idx
  ON public.search_documents USING gin (lower(aliases_text) extensions.gin_trgm_ops);

CREATE INDEX search_documents_metadata_trgm_idx
  ON public.search_documents USING gin (lower(metadata_text) extensions.gin_trgm_ops);

CREATE INDEX search_documents_title_lower_pattern_idx
  ON public.search_documents (lower(title) text_pattern_ops);

CREATE INDEX search_documents_slug_lower_idx
  ON public.search_documents (lower(slug));

CREATE INDEX search_documents_slug_trgm_idx
  ON public.search_documents USING gin (lower(slug) extensions.gin_trgm_ops);

CREATE INDEX search_documents_canonical_id_lower_idx
  ON public.search_documents (lower(canonical_identifier))
  WHERE canonical_identifier IS NOT NULL;

CREATE INDEX search_documents_canonical_id_trgm_idx
  ON public.search_documents USING gin (lower(canonical_identifier) extensions.gin_trgm_ops);

CREATE INDEX search_documents_filter_idx
  ON public.search_documents (entity_type, difficulty, access_type, resource_type_key, entity_updated_at DESC);

CREATE INDEX search_document_domains_domain_idx
  ON public.search_document_domains (domain_id, search_document_id);

CREATE INDEX concept_aliases_normalized_trgm_idx
  ON public.concept_aliases USING gin (normalized_alias extensions.gin_trgm_ops);

-- 6. Private helper functions for text sanitization, vector building, and projection maintenance

CREATE OR REPLACE FUNCTION private.sanitize_search_text(raw_text TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT pg_catalog.btrim(
    pg_catalog.regexp_replace(
      pg_catalog.replace(
        pg_catalog.replace(COALESCE(raw_text, ''), '<<HL>>', ' '),
        '<</HL>>',
        ' '
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

REVOKE ALL ON FUNCTION private.sanitize_search_text(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.strip_markdown_for_search(raw_md TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT private.sanitize_search_text(
    pg_catalog.regexp_replace(
      pg_catalog.regexp_replace(
        pg_catalog.regexp_replace(COALESCE(raw_md, ''), '\[([^\]]+)\]\(([^)]+)\)', '\1', 'g'),
        '[#`*_~>|]+',
        ' ',
        'g'
      ),
      '\s+',
      ' ',
      'g'
    )
  );
$$;

REVOKE ALL ON FUNCTION private.strip_markdown_for_search(TEXT) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.build_search_vector(
  p_title TEXT,
  p_slug TEXT,
  p_canonical_identifier TEXT,
  p_aliases_text TEXT,
  p_summary TEXT,
  p_metadata_text TEXT,
  p_body_text TEXT
)
RETURNS TSVECTOR
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT
    pg_catalog.setweight(
      pg_catalog.to_tsvector(
        'simple',
        COALESCE(p_title, '') || ' ' || COALESCE(p_slug, '') || ' ' || COALESCE(p_canonical_identifier, '')
      ),
      'A'
    )
    || pg_catalog.setweight(pg_catalog.to_tsvector('english', COALESCE(p_title, '')), 'A')
    || pg_catalog.setweight(pg_catalog.to_tsvector('simple', COALESCE(p_aliases_text, '')), 'B')
    || pg_catalog.setweight(pg_catalog.to_tsvector('english', COALESCE(p_aliases_text, '')), 'B')
    || pg_catalog.setweight(
      pg_catalog.to_tsvector('english', COALESCE(p_summary, '') || ' ' || COALESCE(p_metadata_text, '')),
      'C'
    )
    || pg_catalog.setweight(pg_catalog.to_tsvector('english', COALESCE(p_body_text, '')), 'D');
$$;

REVOKE ALL ON FUNCTION private.build_search_vector(TEXT, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT)
  FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.refresh_domain_search_document(p_domain_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_dom public.domains;
  v_title TEXT;
  v_summary TEXT;
  v_doc_id UUID;
BEGIN
  IF p_domain_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_dom
  FROM public.domains
  WHERE id = p_domain_id;

  IF NOT FOUND OR v_dom.status <> 'published' THEN
    DELETE FROM public.search_documents
    WHERE entity_type = 'domain' AND entity_id = p_domain_id;
    RETURN;
  END IF;

  v_title := private.sanitize_search_text(v_dom.name);
  v_summary := private.sanitize_search_text(v_dom.description);

  INSERT INTO public.search_documents (
    entity_type,
    entity_id,
    published_revision_id,
    title,
    slug,
    canonical_identifier,
    aliases_text,
    aliases_list,
    summary,
    body_text,
    metadata_text,
    difficulty,
    resource_type_key,
    resource_type_label,
    access_type,
    domain_labels,
    destination_route,
    search_vector,
    entity_updated_at,
    indexed_at
  )
  VALUES (
    'domain',
    v_dom.id,
    NULL,
    v_title,
    v_dom.slug,
    v_dom.slug,
    '',
    '[]'::jsonb,
    v_summary,
    '',
    'Knowledge Domain',
    NULL,
    NULL,
    NULL,
    NULL,
    pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('id', v_dom.id, 'slug', v_dom.slug, 'name', v_dom.name)
    ),
    '/domains/' || v_dom.slug,
    private.build_search_vector(v_title, v_dom.slug, v_dom.slug, '', v_summary, 'Knowledge Domain', ''),
    v_dom.updated_at,
    pg_catalog.now()
  )
  ON CONFLICT (entity_type, entity_id)
  DO UPDATE SET
    title = EXCLUDED.title,
    slug = EXCLUDED.slug,
    canonical_identifier = EXCLUDED.canonical_identifier,
    summary = EXCLUDED.summary,
    metadata_text = EXCLUDED.metadata_text,
    domain_labels = EXCLUDED.domain_labels,
    destination_route = EXCLUDED.destination_route,
    search_vector = EXCLUDED.search_vector,
    entity_updated_at = EXCLUDED.entity_updated_at,
    indexed_at = pg_catalog.now()
  RETURNING id INTO v_doc_id;

  DELETE FROM public.search_document_domains
  WHERE search_document_id = v_doc_id AND domain_id <> v_dom.id;

  INSERT INTO public.search_document_domains (search_document_id, domain_id)
  VALUES (v_doc_id, v_dom.id)
  ON CONFLICT (search_document_id, domain_id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION private.refresh_domain_search_document(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.refresh_concept_search_document(p_concept_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_c public.concepts;
  v_rev public.concept_revisions;
  v_title TEXT;
  v_summary TEXT;
  v_sections_text TEXT := '';
  v_objectives_text TEXT := '';
  v_body_text TEXT;
  v_aliases_text TEXT := '';
  v_aliases_json JSONB := '[]'::jsonb;
  v_domain_names_text TEXT := '';
  v_domain_labels JSONB := '[]'::jsonb;
  v_difficulty TEXT;
  v_doc_id UUID;
BEGIN
  IF p_concept_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_c
  FROM public.concepts
  WHERE id = p_concept_id;

  IF NOT FOUND OR v_c.status <> 'published' OR v_c.published_revision_id IS NULL THEN
    DELETE FROM public.search_documents
    WHERE entity_type = 'concept' AND entity_id = p_concept_id;
    RETURN;
  END IF;

  SELECT * INTO v_rev
  FROM public.concept_revisions
  WHERE id = v_c.published_revision_id
    AND status = 'published';

  IF NOT FOUND THEN
    DELETE FROM public.search_documents
    WHERE entity_type = 'concept' AND entity_id = p_concept_id;
    RETURN;
  END IF;

  v_title := private.sanitize_search_text(COALESCE(NULLIF(pg_catalog.btrim(v_rev.title), ''), v_c.name));
  v_summary := private.strip_markdown_for_search(
    COALESCE(NULLIF(pg_catalog.btrim(v_rev.summary), ''), v_c.short_description)
  );

  SELECT COALESCE(
    pg_catalog.string_agg(
      COALESCE(s->>'heading', '') || ' ' || COALESCE(s->>'bodyMarkdown', ''),
      ' '
    ),
    ''
  )
  INTO v_sections_text
  FROM pg_catalog.jsonb_array_elements(COALESCE(v_rev.sections, '[]'::jsonb)) AS s;

  SELECT COALESCE(pg_catalog.string_agg(o, ' '), '')
  INTO v_objectives_text
  FROM pg_catalog.jsonb_array_elements_text(COALESCE(v_rev.learning_objectives, '[]'::jsonb)) AS o;

  v_body_text := private.strip_markdown_for_search(
    COALESCE(v_rev.body_markdown, '') || ' ' || v_sections_text || ' ' || v_objectives_text
  );

  SELECT
    COALESCE(pg_catalog.string_agg(ca.alias, ' ' ORDER BY ca.alias), ''),
    COALESCE(pg_catalog.jsonb_agg(ca.alias ORDER BY ca.alias), '[]'::jsonb)
  INTO v_aliases_text, v_aliases_json
  FROM public.concept_aliases AS ca
  WHERE ca.concept_id = v_c.id;

  -- Collect ONLY published domains so unpublished domains never leak into concept badges or search filters
  SELECT
    COALESCE(pg_catalog.string_agg(d.name, ' ' ORDER BY d.display_order, d.name), ''),
    COALESCE(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', d.id, 'slug', d.slug, 'name', d.name)
        ORDER BY d.display_order, d.name
      ),
      '[]'::jsonb
    )
  INTO v_domain_names_text, v_domain_labels
  FROM public.concept_domain_memberships AS cdm
  INNER JOIN public.domains AS d ON d.id = cdm.domain_id
  WHERE cdm.concept_id = v_c.id
    AND d.status = 'published';

  v_difficulty := COALESCE(v_rev.difficulty, v_c.difficulty);

  INSERT INTO public.search_documents (
    entity_type,
    entity_id,
    published_revision_id,
    title,
    slug,
    canonical_identifier,
    aliases_text,
    aliases_list,
    summary,
    body_text,
    metadata_text,
    difficulty,
    resource_type_key,
    resource_type_label,
    access_type,
    domain_labels,
    destination_route,
    search_vector,
    entity_updated_at,
    indexed_at
  )
  VALUES (
    'concept',
    v_c.id,
    v_rev.id,
    v_title,
    v_c.slug,
    v_c.canonical_id,
    private.sanitize_search_text(v_aliases_text),
    v_aliases_json,
    v_summary,
    v_body_text,
    private.sanitize_search_text(v_domain_names_text || ' ' || COALESCE(v_difficulty, '')),
    v_difficulty,
    NULL,
    NULL,
    NULL,
    v_domain_labels,
    '/concepts/' || v_c.slug,
    private.build_search_vector(
      v_title,
      v_c.slug,
      v_c.canonical_id,
      private.sanitize_search_text(v_aliases_text),
      v_summary,
      private.sanitize_search_text(v_domain_names_text || ' ' || COALESCE(v_difficulty, '')),
      v_body_text
    ),
    GREATEST(v_c.updated_at, COALESCE(v_rev.published_at, v_c.updated_at)),
    pg_catalog.now()
  )
  ON CONFLICT (entity_type, entity_id)
  DO UPDATE SET
    published_revision_id = EXCLUDED.published_revision_id,
    title = EXCLUDED.title,
    slug = EXCLUDED.slug,
    canonical_identifier = EXCLUDED.canonical_identifier,
    aliases_text = EXCLUDED.aliases_text,
    aliases_list = EXCLUDED.aliases_list,
    summary = EXCLUDED.summary,
    body_text = EXCLUDED.body_text,
    metadata_text = EXCLUDED.metadata_text,
    difficulty = EXCLUDED.difficulty,
    domain_labels = EXCLUDED.domain_labels,
    destination_route = EXCLUDED.destination_route,
    search_vector = EXCLUDED.search_vector,
    entity_updated_at = EXCLUDED.entity_updated_at,
    indexed_at = pg_catalog.now()
  RETURNING id INTO v_doc_id;

  DELETE FROM public.search_document_domains
  WHERE search_document_id = v_doc_id
    AND domain_id NOT IN (
      SELECT cdm.domain_id
      FROM public.concept_domain_memberships AS cdm
      INNER JOIN public.domains AS d ON d.id = cdm.domain_id
      WHERE cdm.concept_id = v_c.id AND d.status = 'published'
    );

  INSERT INTO public.search_document_domains (search_document_id, domain_id)
  SELECT v_doc_id, cdm.domain_id
  FROM public.concept_domain_memberships AS cdm
  INNER JOIN public.domains AS d ON d.id = cdm.domain_id
  WHERE cdm.concept_id = v_c.id AND d.status = 'published'
  ON CONFLICT (search_document_id, domain_id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION private.refresh_concept_search_document(UUID) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.refresh_resource_search_document(p_resource_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_r public.resources;
  v_cat_label TEXT;
  v_title TEXT;
  v_summary TEXT;
  v_meta_text TEXT;
  v_canon_ident TEXT;
  v_concept_names TEXT := '';
  v_domain_names TEXT := '';
  v_domain_labels JSONB := '[]'::jsonb;
  v_doc_id UUID;
BEGIN
  IF p_resource_id IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO v_r
  FROM public.resources
  WHERE id = p_resource_id;

  -- Exclude unverified, needs_review, broken, and archived resources from search projection
  IF NOT FOUND OR v_r.status <> 'verified' THEN
    DELETE FROM public.search_documents
    WHERE entity_type = 'resource' AND entity_id = p_resource_id;
    RETURN;
  END IF;

  SELECT label INTO v_cat_label
  FROM public.resource_categories
  WHERE key = v_r.resource_type_key;

  -- Aggregate ONLY published associated concepts and published domains
  SELECT COALESCE(pg_catalog.string_agg(DISTINCT c.name, ' ' ORDER BY c.name), '')
  INTO v_concept_names
  FROM public.concept_resources AS cr
  INNER JOIN public.concepts AS c ON c.id = cr.concept_id
  WHERE cr.resource_id = v_r.id
    AND c.status = 'published'
    AND c.published_revision_id IS NOT NULL;

  SELECT
    COALESCE(pg_catalog.string_agg(dom.name, ' ' ORDER BY dom.display_order, dom.name), ''),
    COALESCE(
      pg_catalog.jsonb_agg(
        pg_catalog.jsonb_build_object('id', dom.id, 'slug', dom.slug, 'name', dom.name)
        ORDER BY dom.display_order, dom.name
      ),
      '[]'::jsonb
    )
  INTO v_domain_names, v_domain_labels
  FROM (
    SELECT DISTINCT d.id, d.slug, d.name, d.display_order
    FROM public.concept_resources AS cr
    INNER JOIN public.concepts AS c ON c.id = cr.concept_id
    INNER JOIN public.concept_domain_memberships AS cdm ON cdm.concept_id = c.id
    INNER JOIN public.domains AS d ON d.id = cdm.domain_id
    WHERE cr.resource_id = v_r.id
      AND c.status = 'published'
      AND c.published_revision_id IS NOT NULL
      AND d.status = 'published'
  ) AS dom;

  v_title := private.sanitize_search_text(v_r.title);
  v_summary := private.sanitize_search_text(v_r.description);
  v_canon_ident := COALESCE(
    v_r.normalized_doi,
    v_r.normalized_isbn,
    v_r.normalized_repo_key,
    NULLIF(pg_catalog.btrim(COALESCE(v_r.type_metadata->>'standard_identifier', '')), ''),
    v_r.slug
  );

  v_meta_text := private.sanitize_search_text(
    COALESCE(v_cat_label, v_r.resource_type_key) || ' ' ||
    COALESCE(v_r.publisher, '') || ' ' ||
    COALESCE(v_r.author, '') || ' ' ||
    COALESCE(v_r.normalized_doi, '') || ' ' ||
    COALESCE(v_r.normalized_isbn, '') || ' ' ||
    COALESCE(v_r.normalized_repo_key, '') || ' ' ||
    COALESCE(v_r.type_metadata->>'venue', '') || ' ' ||
    COALESCE(v_r.type_metadata->>'platform', '') || ' ' ||
    COALESCE(v_r.type_metadata->>'issuing_organization', '') || ' ' ||
    COALESCE(v_r.type_metadata->>'standard_identifier', '') || ' ' ||
    COALESCE(v_r.type_metadata->>'primary_language', '') || ' ' ||
    v_concept_names || ' ' ||
    v_domain_names
  );

  INSERT INTO public.search_documents (
    entity_type,
    entity_id,
    published_revision_id,
    title,
    slug,
    canonical_identifier,
    aliases_text,
    aliases_list,
    summary,
    body_text,
    metadata_text,
    difficulty,
    resource_type_key,
    resource_type_label,
    access_type,
    domain_labels,
    destination_route,
    search_vector,
    entity_updated_at,
    indexed_at
  )
  VALUES (
    'resource',
    v_r.id,
    v_r.current_revision_id,
    v_title,
    v_r.slug,
    v_canon_ident,
    COALESCE(v_r.normalized_doi, '') || ' ' || COALESCE(v_r.normalized_isbn, ''),
    '[]'::jsonb,
    v_summary,
    '',
    v_meta_text,
    v_r.difficulty,
    v_r.resource_type_key,
    COALESCE(v_cat_label, v_r.resource_type_key),
    v_r.access_type,
    v_domain_labels,
    '/resources/' || v_r.slug,
    private.build_search_vector(
      v_title,
      v_r.slug,
      v_canon_ident,
      '',
      v_summary,
      v_meta_text,
      ''
    ),
    v_r.updated_at,
    pg_catalog.now()
  )
  ON CONFLICT (entity_type, entity_id)
  DO UPDATE SET
    published_revision_id = EXCLUDED.published_revision_id,
    title = EXCLUDED.title,
    slug = EXCLUDED.slug,
    canonical_identifier = EXCLUDED.canonical_identifier,
    aliases_text = EXCLUDED.aliases_text,
    summary = EXCLUDED.summary,
    metadata_text = EXCLUDED.metadata_text,
    difficulty = EXCLUDED.difficulty,
    resource_type_key = EXCLUDED.resource_type_key,
    resource_type_label = EXCLUDED.resource_type_label,
    access_type = EXCLUDED.access_type,
    domain_labels = EXCLUDED.domain_labels,
    destination_route = EXCLUDED.destination_route,
    search_vector = EXCLUDED.search_vector,
    entity_updated_at = EXCLUDED.entity_updated_at,
    indexed_at = pg_catalog.now()
  RETURNING id INTO v_doc_id;

  DELETE FROM public.search_document_domains
  WHERE search_document_id = v_doc_id
    AND domain_id NOT IN (
      SELECT DISTINCT cdm.domain_id
      FROM public.concept_resources AS cr
      INNER JOIN public.concepts AS c ON c.id = cr.concept_id
      INNER JOIN public.concept_domain_memberships AS cdm ON cdm.concept_id = c.id
      INNER JOIN public.domains AS d ON d.id = cdm.domain_id
      WHERE cr.resource_id = v_r.id
        AND c.status = 'published'
        AND c.published_revision_id IS NOT NULL
        AND d.status = 'published'
    );

  INSERT INTO public.search_document_domains (search_document_id, domain_id)
  SELECT DISTINCT v_doc_id, cdm.domain_id
  FROM public.concept_resources AS cr
  INNER JOIN public.concepts AS c ON c.id = cr.concept_id
  INNER JOIN public.concept_domain_memberships AS cdm ON cdm.concept_id = c.id
  INNER JOIN public.domains AS d ON d.id = cdm.domain_id
  WHERE cr.resource_id = v_r.id
    AND c.status = 'published'
    AND c.published_revision_id IS NOT NULL
    AND d.status = 'published'
  ON CONFLICT (search_document_id, domain_id) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION private.refresh_resource_search_document(UUID) FROM PUBLIC, anon, authenticated;

-- 7. Synchronization triggers on canonical tables (zero manual re-indexing needed after edits)

CREATE OR REPLACE FUNCTION private.sync_search_on_domain_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_domain_id UUID;
  v_c_id UUID;
  v_r_id UUID;
BEGIN
  v_domain_id := COALESCE(NEW.id, OLD.id);
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.search_documents WHERE entity_type = 'domain' AND entity_id = v_domain_id;
    RETURN OLD;
  END IF;

  PERFORM private.refresh_domain_search_document(v_domain_id);

  IF TG_OP = 'UPDATE' AND (
    NEW.status IS DISTINCT FROM OLD.status
    OR NEW.name IS DISTINCT FROM OLD.name
    OR NEW.slug IS DISTINCT FROM OLD.slug
  ) THEN
    FOR v_c_id IN
      SELECT DISTINCT concept_id FROM public.concept_domain_memberships WHERE domain_id = v_domain_id
    LOOP
      PERFORM private.refresh_concept_search_document(v_c_id);
    END LOOP;

    FOR v_r_id IN
      SELECT DISTINCT cr.resource_id
      FROM public.concept_resources AS cr
      INNER JOIN public.concept_domain_memberships AS cdm ON cdm.concept_id = cr.concept_id
      WHERE cdm.domain_id = v_domain_id
    LOOP
      PERFORM private.refresh_resource_search_document(v_r_id);
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_search_on_domain_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER domains_sync_search
  AFTER INSERT OR UPDATE OR DELETE ON public.domains
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_search_on_domain_change();

CREATE OR REPLACE FUNCTION private.sync_search_on_concept_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_concept_id UUID;
  v_r_id UUID;
BEGIN
  v_concept_id := COALESCE(NEW.id, OLD.id);
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.search_documents WHERE entity_type = 'concept' AND entity_id = v_concept_id;
    RETURN OLD;
  END IF;

  PERFORM private.refresh_concept_search_document(v_concept_id);

  IF TG_OP = 'UPDATE' AND (
    NEW.status IS DISTINCT FROM OLD.status
    OR NEW.published_revision_id IS DISTINCT FROM OLD.published_revision_id
    OR NEW.name IS DISTINCT FROM OLD.name
  ) THEN
    FOR v_r_id IN
      SELECT DISTINCT resource_id FROM public.concept_resources WHERE concept_id = v_concept_id
    LOOP
      PERFORM private.refresh_resource_search_document(v_r_id);
    END LOOP;
  END IF;

  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_search_on_concept_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concepts_sync_search
  AFTER INSERT OR UPDATE OR DELETE ON public.concepts
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_search_on_concept_change();

CREATE OR REPLACE FUNCTION private.sync_search_on_concept_domain_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_concept_id UUID := COALESCE(NEW.concept_id, OLD.concept_id);
  v_r_id UUID;
BEGIN
  PERFORM private.refresh_concept_search_document(v_concept_id);
  FOR v_r_id IN
    SELECT DISTINCT resource_id FROM public.concept_resources WHERE concept_id = v_concept_id
  LOOP
    PERFORM private.refresh_resource_search_document(v_r_id);
  END LOOP;
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION private.sync_search_on_concept_domain_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concept_domain_memberships_sync_search
  AFTER INSERT OR UPDATE OR DELETE ON public.concept_domain_memberships
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_search_on_concept_domain_change();

CREATE OR REPLACE FUNCTION private.sync_search_on_alias_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.refresh_concept_search_document(COALESCE(NEW.concept_id, OLD.concept_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION private.sync_search_on_alias_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concept_aliases_sync_search
  AFTER INSERT OR UPDATE OR DELETE ON public.concept_aliases
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_search_on_alias_change();

CREATE OR REPLACE FUNCTION private.sync_search_on_resource_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.search_documents WHERE entity_type = 'resource' AND entity_id = OLD.id;
    RETURN OLD;
  END IF;
  PERFORM private.refresh_resource_search_document(NEW.id);
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.sync_search_on_resource_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER resources_sync_search
  AFTER INSERT OR UPDATE OR DELETE ON public.resources
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_search_on_resource_change();

CREATE OR REPLACE FUNCTION private.sync_search_on_concept_resource_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  PERFORM private.refresh_resource_search_document(COALESCE(NEW.resource_id, OLD.resource_id));
  RETURN COALESCE(NEW, OLD);
END;
$$;

REVOKE ALL ON FUNCTION private.sync_search_on_concept_resource_change() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER concept_resources_sync_search
  AFTER INSERT OR UPDATE OR DELETE ON public.concept_resources
  FOR EACH ROW
  EXECUTE FUNCTION private.sync_search_on_concept_resource_change();

-- 8. Full rebuild function (internal + admin-gated RPC)

CREATE OR REPLACE FUNCTION private.rebuild_all_search_documents_internal()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_id UUID;
  v_count INTEGER;
BEGIN
  DELETE FROM public.search_documents;

  FOR v_id IN SELECT id FROM public.domains WHERE status = 'published' LOOP
    PERFORM private.refresh_domain_search_document(v_id);
  END LOOP;

  FOR v_id IN
    SELECT id FROM public.concepts WHERE status = 'published' AND published_revision_id IS NOT NULL
  LOOP
    PERFORM private.refresh_concept_search_document(v_id);
  END LOOP;

  FOR v_id IN SELECT id FROM public.resources WHERE status = 'verified' LOOP
    PERFORM private.refresh_resource_search_document(v_id);
  END LOOP;

  SELECT pg_catalog.count(*)::INTEGER INTO v_count FROM public.search_documents;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION private.rebuild_all_search_documents_internal() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.rebuild_search_documents()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_count INTEGER;
BEGIN
  IF v_uid IS NULL OR NOT private.current_user_has_role('administrator') THEN
    RAISE EXCEPTION 'Only administrators can rebuild the search index.' USING ERRCODE = '42501';
  END IF;

  v_count := private.rebuild_all_search_documents_internal();

  INSERT INTO public.audit_events (actor_id, action, entity_type, entity_id, metadata)
  VALUES (
    v_uid,
    'search.rebuilt',
    'search_index',
    NULL,
    pg_catalog.jsonb_build_object('indexed_documents', v_count)
  );

  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.rebuild_search_documents() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.rebuild_search_documents() TO authenticated, service_role;

-- 9. Learner-safe Unified Search, Suggestions & Facets RPCs

CREATE OR REPLACE FUNCTION public.search_knowledge(
  p_query TEXT,
  p_entity_types TEXT[] DEFAULT NULL,
  p_domain_ids UUID[] DEFAULT NULL,
  p_difficulty TEXT[] DEFAULT NULL,
  p_resource_types TEXT[] DEFAULT NULL,
  p_access_types TEXT[] DEFAULT NULL,
  p_sort_by TEXT DEFAULT 'relevance',
  p_page INTEGER DEFAULT 1,
  p_page_size INTEGER DEFAULT 12
)
RETURNS TABLE (
  id UUID,
  entity_type TEXT,
  entity_id UUID,
  title TEXT,
  slug TEXT,
  canonical_identifier TEXT,
  summary TEXT,
  snippet TEXT,
  aliases_list JSONB,
  domain_labels JSONB,
  difficulty TEXT,
  resource_type_key TEXT,
  resource_type_label TEXT,
  access_type TEXT,
  destination_route TEXT,
  relevance_score DOUBLE PRECISION,
  match_context TEXT,
  entity_updated_at TIMESTAMPTZ,
  total_count BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_clean_query TEXT;
  v_norm_query TEXT;
  v_escaped_like TEXT;
  v_web_tsquery TSQUERY := NULL;
  v_simple_tsquery TSQUERY := NULL;
  v_has_alnum BOOLEAN := FALSE;
  v_allow_fuzzy BOOLEAN := FALSE;
  v_page INTEGER := GREATEST(1, COALESCE(p_page, 1));
  v_page_size INTEGER := GREATEST(1, LEAST(COALESCE(p_page_size, 12), 50));
  v_offset INTEGER;
  v_cfg public.search_ranking_config;
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '3000', true);

  v_clean_query := pg_catalog.btrim(COALESCE(p_query, ''));
  IF pg_catalog.char_length(v_clean_query) = 0 THEN
    RETURN;
  END IF;

  IF pg_catalog.char_length(v_clean_query) > 200 THEN
    v_clean_query := pg_catalog.left(v_clean_query, 200);
  END IF;

  v_norm_query := pg_catalog.lower(v_clean_query);
  v_escaped_like := pg_catalog.regexp_replace(v_norm_query, '([%_\\])', '\\\1', 'g');
  v_has_alnum := v_norm_query ~ '[a-z0-9]';
  v_allow_fuzzy := pg_catalog.char_length(v_norm_query) >= 3 AND v_norm_query ~ '[a-z0-9]{2,}';
  v_offset := (v_page - 1) * v_page_size;

  SELECT * INTO v_cfg FROM public.search_ranking_config WHERE config_key = 'default';

  IF v_has_alnum THEN
    BEGIN
      v_web_tsquery := pg_catalog.websearch_to_tsquery('english', v_clean_query);
      IF v_web_tsquery::TEXT = '' THEN
        v_web_tsquery := NULL;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_web_tsquery := NULL;
    END;

    BEGIN
      v_simple_tsquery := pg_catalog.plainto_tsquery('simple', v_clean_query);
      IF v_simple_tsquery::TEXT = '' THEN
        v_simple_tsquery := NULL;
      END IF;
    EXCEPTION WHEN OTHERS THEN
      v_simple_tsquery := NULL;
    END;
  END IF;

  RETURN QUERY
  WITH candidate_aliases AS (
    SELECT
      ca.concept_id,
      pg_catalog.bool_or(ca.normalized_alias = v_norm_query) AS exact_alias_match,
      COALESCE(MAX(extensions.similarity(v_norm_query, ca.normalized_alias)), 0.0) AS max_alias_sim
    FROM public.concept_aliases AS ca
    WHERE ca.normalized_alias = v_norm_query
       OR (v_allow_fuzzy AND ca.normalized_alias OPERATOR(extensions.%) v_norm_query)
       OR (ca.normalized_alias LIKE ('%' || v_escaped_like || '%') ESCAPE '\')
    GROUP BY ca.concept_id
  ),
  matched_doc_ids AS (
    SELECT sd.id FROM public.search_documents AS sd WHERE pg_catalog.lower(sd.title) LIKE ('%' || v_escaped_like || '%') ESCAPE '\'
    UNION
    SELECT sd.id FROM public.search_documents AS sd WHERE pg_catalog.lower(sd.slug) LIKE ('%' || v_escaped_like || '%') ESCAPE '\'
    UNION
    SELECT sd.id FROM public.search_documents AS sd WHERE pg_catalog.lower(sd.canonical_identifier) LIKE ('%' || v_escaped_like || '%') ESCAPE '\'
    UNION
    SELECT sd.id FROM public.search_documents AS sd WHERE pg_catalog.lower(sd.metadata_text) LIKE ('%' || v_escaped_like || '%') ESCAPE '\'
    UNION
    SELECT sd.id FROM public.search_documents AS sd WHERE v_web_tsquery IS NOT NULL AND sd.search_vector @@ v_web_tsquery
    UNION
    SELECT sd.id FROM public.search_documents AS sd WHERE v_simple_tsquery IS NOT NULL AND sd.search_vector @@ v_simple_tsquery
    UNION
    SELECT sd.id FROM public.search_documents AS sd WHERE v_allow_fuzzy AND pg_catalog.lower(sd.title) OPERATOR(extensions.%) v_norm_query
    UNION
    SELECT sd.id FROM public.search_documents AS sd
    INNER JOIN candidate_aliases AS cal ON cal.concept_id = sd.entity_id
    WHERE sd.entity_type = 'concept'
  ),
  scored AS (
    SELECT
      sd.id,
      sd.entity_type,
      sd.entity_id,
      sd.title,
      sd.slug,
      sd.canonical_identifier,
      sd.summary,
      sd.aliases_list,
      sd.domain_labels,
      sd.difficulty,
      sd.resource_type_key,
      sd.resource_type_label,
      sd.access_type,
      sd.destination_route,
      sd.entity_updated_at,
      -- Ranking calculation combining exact, alias, FTS, and controlled trigram similarity
      (
        CASE WHEN pg_catalog.lower(sd.title) = v_norm_query THEN v_cfg.exact_title_weight ELSE 0.0 END
        + CASE
            WHEN pg_catalog.lower(sd.slug) = v_norm_query
              OR (sd.canonical_identifier IS NOT NULL AND pg_catalog.lower(sd.canonical_identifier) = v_norm_query)
            THEN v_cfg.exact_identifier_or_slug_weight
            ELSE 0.0
          END
        + CASE WHEN sd.entity_type = 'concept' AND COALESCE(cal.exact_alias_match, false) THEN v_cfg.exact_alias_weight ELSE 0.0 END
        + CASE
            WHEN pg_catalog.lower(sd.title) LIKE (v_escaped_like || '%') ESCAPE '\' THEN v_cfg.title_prefix_weight
            WHEN pg_catalog.lower(sd.title) LIKE ('%' || v_escaped_like || '%') ESCAPE '\' THEN v_cfg.title_substring_weight
            ELSE 0.0
          END
        + CASE
            WHEN v_web_tsquery IS NOT NULL AND sd.search_vector @@ v_web_tsquery
            THEN v_cfg.fts_weight * pg_catalog.ts_rank_cd('{0.1, 0.2, 0.4, 1.0}', sd.search_vector, v_web_tsquery, 32)
            WHEN v_simple_tsquery IS NOT NULL AND sd.search_vector @@ v_simple_tsquery
            THEN v_cfg.fts_weight * pg_catalog.ts_rank_cd('{0.1, 0.2, 0.4, 1.0}', sd.search_vector, v_simple_tsquery, 32)
            ELSE 0.0
          END
        + CASE
            WHEN v_allow_fuzzy AND extensions.similarity(pg_catalog.lower(sd.title), v_norm_query) >= v_cfg.min_trigram_similarity
            THEN v_cfg.trigram_title_weight * extensions.similarity(pg_catalog.lower(sd.title), v_norm_query)
            ELSE 0.0
          END
        + CASE
            WHEN sd.entity_type = 'concept' AND v_allow_fuzzy AND COALESCE(cal.max_alias_sim, 0.0) >= v_cfg.min_trigram_similarity
            THEN v_cfg.trigram_alias_weight * COALESCE(cal.max_alias_sim, 0.0)
            ELSE 0.0
          END
        + v_cfg.recency_tiebreaker_weight * LEAST(1.0, GREATEST(0.0, EXTRACT(EPOCH FROM sd.entity_updated_at) / 2000000000.0))
      )::DOUBLE PRECISION AS relevance_score,
      CASE
        WHEN pg_catalog.lower(sd.title) = v_norm_query THEN 'exact_title'
        WHEN pg_catalog.lower(sd.slug) = v_norm_query
          OR (sd.canonical_identifier IS NOT NULL AND pg_catalog.lower(sd.canonical_identifier) = v_norm_query) THEN 'exact_identifier'
        WHEN sd.entity_type = 'concept' AND COALESCE(cal.exact_alias_match, false) THEN 'exact_alias'
        WHEN pg_catalog.lower(sd.title) LIKE ('%' || v_escaped_like || '%') ESCAPE '\' THEN 'title_match'
        WHEN (v_web_tsquery IS NOT NULL AND sd.search_vector @@ v_web_tsquery)
          OR (v_simple_tsquery IS NOT NULL AND sd.search_vector @@ v_simple_tsquery) THEN 'full_text'
        WHEN pg_catalog.lower(sd.metadata_text) LIKE ('%' || v_escaped_like || '%') ESCAPE '\' THEN 'metadata_match'
        ELSE 'fuzzy_match'
      END AS match_context
    FROM matched_doc_ids AS m
    INNER JOIN public.search_documents AS sd ON sd.id = m.id
    LEFT JOIN candidate_aliases AS cal ON cal.concept_id = sd.entity_id AND sd.entity_type = 'concept'
    WHERE
      -- Visibility defense-in-depth directly against canonical source tables
      (
        (sd.entity_type = 'domain' AND EXISTS (
          SELECT 1 FROM public.domains AS d WHERE d.id = sd.entity_id AND d.status = 'published'
        ))
        OR (sd.entity_type = 'concept' AND EXISTS (
          SELECT 1 FROM public.concepts AS c
          WHERE c.id = sd.entity_id AND c.status = 'published' AND c.published_revision_id IS NOT NULL
        ))
        OR (sd.entity_type = 'resource' AND EXISTS (
          SELECT 1 FROM public.resources AS r WHERE r.id = sd.entity_id AND r.status = 'verified'
        ))
      )
      -- Composable faceted filters
      AND (p_entity_types IS NULL OR pg_catalog.array_length(p_entity_types, 1) IS NULL OR sd.entity_type = ANY(p_entity_types))
      AND (
        p_domain_ids IS NULL OR pg_catalog.array_length(p_domain_ids, 1) IS NULL
        OR EXISTS (
          SELECT 1
          FROM public.search_document_domains AS sdd
          WHERE sdd.search_document_id = sd.id
            AND sdd.domain_id = ANY(p_domain_ids)
        )
      )
      AND (
        p_difficulty IS NULL OR pg_catalog.array_length(p_difficulty, 1) IS NULL
        OR (sd.difficulty IS NOT NULL AND sd.difficulty = ANY(p_difficulty))
      )
      AND (
        p_resource_types IS NULL OR pg_catalog.array_length(p_resource_types, 1) IS NULL
        OR (sd.resource_type_key IS NOT NULL AND sd.resource_type_key = ANY(p_resource_types))
      )
      AND (
        p_access_types IS NULL OR pg_catalog.array_length(p_access_types, 1) IS NULL
        OR (sd.access_type IS NOT NULL AND sd.access_type = ANY(p_access_types))
      )
  ),
  counted AS (
    SELECT pg_catalog.count(*) AS total_count FROM scored
  ),
  paged AS (
    SELECT
      s.id,
      s.entity_type,
      s.entity_id,
      s.title,
      s.slug,
      s.canonical_identifier,
      s.summary,
      s.aliases_list,
      s.domain_labels,
      s.difficulty,
      s.resource_type_key,
      s.resource_type_label,
      s.access_type,
      s.destination_route,
      s.relevance_score,
      s.match_context,
      s.entity_updated_at,
      c.total_count
    FROM scored AS s
    CROSS JOIN counted AS c
    ORDER BY
      CASE WHEN COALESCE(p_sort_by, 'relevance') = 'relevance' THEN s.relevance_score END DESC NULLS LAST,
      CASE WHEN p_sort_by = 'alphabetical' THEN pg_catalog.lower(s.title) END ASC NULLS LAST,
      CASE WHEN p_sort_by = 'recent' THEN s.entity_updated_at END DESC NULLS LAST,
      s.relevance_score DESC,
      CASE s.entity_type WHEN 'domain' THEN 1 WHEN 'concept' THEN 2 ELSE 3 END ASC,
      pg_catalog.lower(s.title) ASC,
      s.id ASC
    LIMIT v_page_size
    OFFSET v_offset
  )
  SELECT
    p.id,
    p.entity_type,
    p.entity_id,
    p.title,
    p.slug,
    p.canonical_identifier,
    p.summary,
    CASE
      WHEN v_web_tsquery IS NOT NULL THEN
        pg_catalog.ts_headline(
          'english',
          COALESCE(NULLIF(sd.summary, ''), pg_catalog.left(sd.body_text, 600), sd.metadata_text, sd.title),
          v_web_tsquery,
          'StartSel=<<HL>>, StopSel=<</HL>>, MaxWords=26, MinWords=10, MaxFragments=1'
        )
      ELSE
        pg_catalog.left(COALESCE(NULLIF(sd.summary, ''), sd.body_text, sd.metadata_text, ''), 220)
    END AS snippet,
    p.aliases_list,
    p.domain_labels,
    p.difficulty,
    p.resource_type_key,
    p.resource_type_label,
    p.access_type,
    p.destination_route,
    p.relevance_score,
    p.match_context,
    p.entity_updated_at,
    p.total_count
  FROM paged AS p
  INNER JOIN public.search_documents AS sd ON sd.id = p.id
  ORDER BY
    CASE WHEN COALESCE(p_sort_by, 'relevance') = 'relevance' THEN p.relevance_score END DESC NULLS LAST,
    CASE WHEN p_sort_by = 'alphabetical' THEN pg_catalog.lower(p.title) END ASC NULLS LAST,
    CASE WHEN p_sort_by = 'recent' THEN p.entity_updated_at END DESC NULLS LAST,
    p.relevance_score DESC,
    CASE p.entity_type WHEN 'domain' THEN 1 WHEN 'concept' THEN 2 ELSE 3 END ASC,
    pg_catalog.lower(p.title) ASC,
    p.id ASC;
END;
$$;

REVOKE ALL ON FUNCTION public.search_knowledge(TEXT, TEXT[], UUID[], TEXT[], TEXT[], TEXT[], TEXT, INTEGER, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_knowledge(TEXT, TEXT[], UUID[], TEXT[], TEXT[], TEXT[], TEXT, INTEGER, INTEGER)
  TO anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.suggest_knowledge(
  p_query TEXT,
  p_limit INTEGER DEFAULT 8
)
RETURNS TABLE (
  entity_type TEXT,
  entity_id UUID,
  title TEXT,
  slug TEXT,
  subtitle TEXT,
  destination_route TEXT,
  match_kind TEXT
)
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_clean_query TEXT;
  v_norm_query TEXT;
  v_escaped_like TEXT;
  v_allow_fuzzy BOOLEAN := FALSE;
  v_limit INTEGER := GREATEST(1, LEAST(COALESCE(p_limit, 8), 10));
BEGIN
  PERFORM pg_catalog.set_config('statement_timeout', '1500', true);

  v_clean_query := pg_catalog.btrim(COALESCE(p_query, ''));
  IF pg_catalog.char_length(v_clean_query) < 2 THEN
    RETURN;
  END IF;

  IF pg_catalog.char_length(v_clean_query) > 120 THEN
    v_clean_query := pg_catalog.left(v_clean_query, 120);
  END IF;

  v_norm_query := pg_catalog.lower(v_clean_query);
  v_escaped_like := pg_catalog.regexp_replace(v_norm_query, '([%_\\])', '\\\1', 'g');
  v_allow_fuzzy := pg_catalog.char_length(v_norm_query) >= 3 AND v_norm_query ~ '[a-z0-9]{2,}';

  RETURN QUERY
  WITH alias_hits AS (
    SELECT
      ca.concept_id,
      MAX(CASE WHEN ca.normalized_alias = v_norm_query THEN 1 ELSE 0 END) AS exact_flag,
      (pg_catalog.array_agg(ca.alias ORDER BY (ca.normalized_alias = v_norm_query) DESC, pg_catalog.length(ca.alias) ASC))[1] AS best_alias,
      MAX(extensions.similarity(v_norm_query, ca.normalized_alias)) AS max_sim
    FROM public.concept_aliases AS ca
    WHERE ca.normalized_alias LIKE (v_escaped_like || '%') ESCAPE '\'
       OR (v_allow_fuzzy AND ca.normalized_alias OPERATOR(extensions.%) v_norm_query)
    GROUP BY ca.concept_id
  ),
  suggest_doc_ids AS (
    SELECT sd.id FROM public.search_documents AS sd WHERE pg_catalog.lower(sd.title) LIKE ('%' || v_escaped_like || '%') ESCAPE '\'
    UNION
    SELECT sd.id FROM public.search_documents AS sd WHERE pg_catalog.lower(sd.slug) LIKE (v_escaped_like || '%') ESCAPE '\'
    UNION
    SELECT sd.id FROM public.search_documents AS sd WHERE pg_catalog.lower(sd.canonical_identifier) LIKE (v_escaped_like || '%') ESCAPE '\'
    UNION
    SELECT sd.id FROM public.search_documents AS sd WHERE v_allow_fuzzy AND pg_catalog.lower(sd.title) OPERATOR(extensions.%) v_norm_query
    UNION
    SELECT sd.id FROM public.search_documents AS sd
    INNER JOIN alias_hits AS ah ON ah.concept_id = sd.entity_id
    WHERE sd.entity_type = 'concept'
  ),
  ranked AS (
    SELECT
      sd.entity_type,
      sd.entity_id,
      sd.title,
      sd.slug,
      CASE
        WHEN sd.entity_type = 'concept' AND ah.best_alias IS NOT NULL THEN 'Alias: ' || ah.best_alias
        WHEN sd.entity_type = 'resource' THEN COALESCE(sd.resource_type_label, 'Resource')
        WHEN sd.entity_type = 'domain' THEN 'Knowledge Domain'
        ELSE COALESCE(sd.canonical_identifier, 'Concept')
      END AS subtitle,
      sd.destination_route,
      CASE
        WHEN pg_catalog.lower(sd.title) = v_norm_query THEN 'exact_title'
        WHEN ah.exact_flag = 1 THEN 'exact_alias'
        WHEN pg_catalog.lower(sd.title) LIKE (v_escaped_like || '%') ESCAPE '\' THEN 'prefix_title'
        WHEN ah.concept_id IS NOT NULL THEN 'alias'
        ELSE 'match'
      END AS match_kind,
      (
        CASE WHEN pg_catalog.lower(sd.title) = v_norm_query THEN 1000.0 ELSE 0.0 END
        + CASE WHEN sd.entity_type = 'concept' AND COALESCE(ah.exact_flag, 0) = 1 THEN 850.0 ELSE 0.0 END
        + CASE
            WHEN pg_catalog.lower(sd.title) LIKE (v_escaped_like || '%') ESCAPE '\' THEN 400.0
            WHEN pg_catalog.lower(sd.title) LIKE ('%' || v_escaped_like || '%') ESCAPE '\' THEN 200.0
            ELSE 0.0
          END
        + CASE
            WHEN sd.entity_type = 'concept' AND ah.concept_id IS NOT NULL THEN 180.0 + COALESCE(ah.max_sim, 0.0) * 50.0
            ELSE 0.0
          END
        + CASE
            WHEN v_allow_fuzzy THEN extensions.similarity(pg_catalog.lower(sd.title), v_norm_query) * 80.0
            ELSE 0.0
          END
      ) AS score
    FROM suggest_doc_ids AS m
    INNER JOIN public.search_documents AS sd ON sd.id = m.id
    LEFT JOIN alias_hits AS ah ON ah.concept_id = sd.entity_id AND sd.entity_type = 'concept'
    WHERE (
      (sd.entity_type = 'domain' AND EXISTS (
        SELECT 1 FROM public.domains AS d WHERE d.id = sd.entity_id AND d.status = 'published'
      ))
      OR (sd.entity_type = 'concept' AND EXISTS (
        SELECT 1 FROM public.concepts AS c
        WHERE c.id = sd.entity_id AND c.status = 'published' AND c.published_revision_id IS NOT NULL
      ))
      OR (sd.entity_type = 'resource' AND EXISTS (
        SELECT 1 FROM public.resources AS r WHERE r.id = sd.entity_id AND r.status = 'verified'
      ))
    )
  )
  SELECT
    r.entity_type,
    r.entity_id,
    r.title,
    r.slug,
    r.subtitle,
    r.destination_route,
    r.match_kind
  FROM ranked AS r
  ORDER BY r.score DESC, pg_catalog.lower(r.title) ASC, r.entity_id ASC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.suggest_knowledge(TEXT, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.suggest_knowledge(TEXT, INTEGER) TO anon, authenticated, service_role;

-- 10. Least-privilege grants & strict RLS on search projection tables

ALTER TABLE public.search_ranking_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_document_domains ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.search_ranking_config FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.search_ranking_config TO anon, authenticated;
GRANT UPDATE ON TABLE public.search_ranking_config TO authenticated;
GRANT ALL ON TABLE public.search_ranking_config TO service_role;

CREATE POLICY search_ranking_config_select_all
  ON public.search_ranking_config
  FOR SELECT
  TO anon, authenticated
  USING (true);

CREATE POLICY search_ranking_config_update_admin
  ON public.search_ranking_config
  FOR UPDATE
  TO authenticated
  USING (private.current_user_has_role('administrator'))
  WITH CHECK (private.current_user_has_role('administrator'));

REVOKE ALL ON TABLE public.search_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.search_documents TO anon, authenticated;
GRANT ALL ON TABLE public.search_documents TO service_role;

CREATE POLICY search_documents_select_visible
  ON public.search_documents
  FOR SELECT
  TO anon, authenticated
  USING (
    (entity_type = 'domain' AND EXISTS (
      SELECT 1 FROM public.domains AS d WHERE d.id = search_documents.entity_id AND d.status = 'published'
    ))
    OR (entity_type = 'concept' AND EXISTS (
      SELECT 1 FROM public.concepts AS c
      WHERE c.id = search_documents.entity_id AND c.status = 'published' AND c.published_revision_id IS NOT NULL
    ))
    OR (entity_type = 'resource' AND EXISTS (
      SELECT 1 FROM public.resources AS r WHERE r.id = search_documents.entity_id AND r.status = 'verified'
    ))
  );

REVOKE ALL ON TABLE public.search_document_domains FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.search_document_domains TO anon, authenticated;
GRANT ALL ON TABLE public.search_document_domains TO service_role;

CREATE POLICY search_document_domains_select_visible
  ON public.search_document_domains
  FOR SELECT
  TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.domains AS d
      WHERE d.id = search_document_domains.domain_id AND d.status = 'published'
    )
    AND EXISTS (
      SELECT 1 FROM public.search_documents AS sd
      WHERE sd.id = search_document_domains.search_document_id
    )
  );

-- 11. Initial synchronous search projection backfill for all seeded domains and existing eligible rows
SELECT private.rebuild_all_search_documents_internal();
