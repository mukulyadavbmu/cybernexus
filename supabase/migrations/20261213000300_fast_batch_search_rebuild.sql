-- CyberNexus M12.3 Set-Based Search Rebuild Optimization
-- Replaces N+1 row-by-row PL/pgSQL refresh loops (~8.5s at 1,675 docs, exceeding the 8s
-- PostgREST authenticated role statement_timeout) with 3 set-based INSERT ... SELECT queries
-- plus set-based search_document_domains projection.

CREATE OR REPLACE FUNCTION private.rebuild_all_search_documents_internal()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  DELETE FROM public.search_documents WHERE TRUE;

  -- 1. Published Domains (set-based)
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
  SELECT
    'domain',
    d.id,
    NULL,
    private.sanitize_search_text(d.name),
    d.slug,
    d.slug,
    '',
    '[]'::jsonb,
    private.sanitize_search_text(d.description),
    '',
    'Knowledge Domain',
    NULL,
    NULL,
    NULL,
    NULL,
    pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object('id', d.id, 'slug', d.slug, 'name', d.name)
    ),
    '/domains/' || d.slug,
    private.build_search_vector(
      private.sanitize_search_text(d.name),
      d.slug,
      d.slug,
      '',
      private.sanitize_search_text(d.description),
      'Knowledge Domain',
      ''
    ),
    d.updated_at,
    pg_catalog.now()
  FROM public.domains AS d
  WHERE d.status = 'published';

  INSERT INTO public.search_document_domains (search_document_id, domain_id)
  SELECT sd.id, sd.entity_id
  FROM public.search_documents AS sd
  WHERE sd.entity_type = 'domain'
  ON CONFLICT (search_document_id, domain_id) DO NOTHING;

  -- 2. Published Concepts with Published Revisions (set-based)
  WITH alias_agg AS (
    SELECT
      ca.concept_id,
      COALESCE(pg_catalog.string_agg(ca.alias, ' ' ORDER BY ca.alias), '') AS aliases_raw,
      COALESCE(pg_catalog.jsonb_agg(ca.alias ORDER BY ca.alias), '[]'::jsonb) AS aliases_json
    FROM public.concept_aliases AS ca
    GROUP BY ca.concept_id
  ),
  domain_agg AS (
    SELECT
      cdm.concept_id,
      COALESCE(pg_catalog.string_agg(d.name, ' ' ORDER BY d.display_order, d.name), '') AS domain_names_raw,
      COALESCE(
        pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object('id', d.id, 'slug', d.slug, 'name', d.name)
          ORDER BY d.display_order, d.name
        ),
        '[]'::jsonb
      ) AS domain_labels
    FROM public.concept_domain_memberships AS cdm
    INNER JOIN public.domains AS d ON d.id = cdm.domain_id
    WHERE d.status = 'published'
    GROUP BY cdm.concept_id
  ),
  concept_docs AS (
    SELECT
      c.id AS concept_id,
      rev.id AS revision_id,
      private.sanitize_search_text(COALESCE(NULLIF(pg_catalog.btrim(rev.title), ''), c.name)) AS title_clean,
      c.slug,
      c.canonical_id,
      private.sanitize_search_text(COALESCE(aa.aliases_raw, '')) AS aliases_clean,
      COALESCE(aa.aliases_json, '[]'::jsonb) AS aliases_json,
      private.strip_markdown_for_search(
        COALESCE(NULLIF(pg_catalog.btrim(rev.summary), ''), c.short_description)
      ) AS summary_clean,
      private.strip_markdown_for_search(
        COALESCE(rev.body_markdown, '') || ' ' ||
        COALESCE((
          SELECT pg_catalog.string_agg(
            COALESCE(s->>'heading', '') || ' ' || COALESCE(s->>'bodyMarkdown', ''),
            ' '
          )
          FROM pg_catalog.jsonb_array_elements(COALESCE(rev.sections, '[]'::jsonb)) AS s
        ), '') || ' ' ||
        COALESCE((
          SELECT pg_catalog.string_agg(o, ' ')
          FROM pg_catalog.jsonb_array_elements_text(COALESCE(rev.learning_objectives, '[]'::jsonb)) AS o
        ), '')
      ) AS body_clean,
      COALESCE(rev.difficulty, c.difficulty) AS diff_val,
      private.sanitize_search_text(
        COALESCE(da.domain_names_raw, '') || ' ' || COALESCE(COALESCE(rev.difficulty, c.difficulty), '')
      ) AS meta_clean,
      COALESCE(da.domain_labels, '[]'::jsonb) AS domain_labels,
      GREATEST(c.updated_at, COALESCE(rev.published_at, c.updated_at)) AS updated_ts
    FROM public.concepts AS c
    INNER JOIN public.concept_revisions AS rev
      ON rev.id = c.published_revision_id
     AND rev.status = 'published'
    LEFT JOIN alias_agg AS aa ON aa.concept_id = c.id
    LEFT JOIN domain_agg AS da ON da.concept_id = c.id
    WHERE c.status = 'published'
      AND c.published_revision_id IS NOT NULL
  )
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
  SELECT
    'concept',
    cd.concept_id,
    cd.revision_id,
    cd.title_clean,
    cd.slug,
    cd.canonical_id,
    cd.aliases_clean,
    cd.aliases_json,
    cd.summary_clean,
    cd.body_clean,
    cd.meta_clean,
    cd.diff_val,
    NULL,
    NULL,
    NULL,
    cd.domain_labels,
    '/concepts/' || cd.slug,
    private.build_search_vector(
      cd.title_clean,
      cd.slug,
      cd.canonical_id,
      cd.aliases_clean,
      cd.summary_clean,
      cd.meta_clean,
      cd.body_clean
    ),
    cd.updated_ts,
    pg_catalog.now()
  FROM concept_docs AS cd;

  INSERT INTO public.search_document_domains (search_document_id, domain_id)
  SELECT DISTINCT sd.id, cdm.domain_id
  FROM public.search_documents AS sd
  INNER JOIN public.concept_domain_memberships AS cdm ON cdm.concept_id = sd.entity_id
  INNER JOIN public.domains AS d ON d.id = cdm.domain_id
  WHERE sd.entity_type = 'concept'
    AND d.status = 'published'
  ON CONFLICT (search_document_id, domain_id) DO NOTHING;

  -- 3. Verified Resources (set-based)
  WITH res_concepts AS (
    SELECT
      cr.resource_id,
      COALESCE(pg_catalog.string_agg(DISTINCT c.name, ' ' ORDER BY c.name), '') AS concept_names_raw
    FROM public.concept_resources AS cr
    INNER JOIN public.concepts AS c ON c.id = cr.concept_id
    WHERE c.status = 'published'
      AND c.published_revision_id IS NOT NULL
    GROUP BY cr.resource_id
  ),
  res_domains AS (
    SELECT
      sub.resource_id,
      COALESCE(pg_catalog.string_agg(sub.name, ' ' ORDER BY sub.display_order, sub.name), '') AS domain_names_raw,
      COALESCE(
        pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_object('id', sub.id, 'slug', sub.slug, 'name', sub.name)
          ORDER BY sub.display_order, sub.name
        ),
        '[]'::jsonb
      ) AS domain_labels
    FROM (
      SELECT DISTINCT cr.resource_id, d.id, d.slug, d.name, d.display_order
      FROM public.concept_resources AS cr
      INNER JOIN public.concepts AS c ON c.id = cr.concept_id
      INNER JOIN public.concept_domain_memberships AS cdm ON cdm.concept_id = c.id
      INNER JOIN public.domains AS d ON d.id = cdm.domain_id
      WHERE c.status = 'published'
        AND c.published_revision_id IS NOT NULL
        AND d.status = 'published'
    ) AS sub
    GROUP BY sub.resource_id
  ),
  resource_docs AS (
    SELECT
      r.id AS resource_id,
      r.current_revision_id,
      private.sanitize_search_text(r.title) AS title_clean,
      r.slug,
      COALESCE(
        r.normalized_doi,
        r.normalized_isbn,
        r.normalized_repo_key,
        NULLIF(pg_catalog.btrim(COALESCE(r.type_metadata->>'standard_identifier', '')), ''),
        r.slug
      ) AS canon_ident,
      COALESCE(r.normalized_doi, '') || ' ' || COALESCE(r.normalized_isbn, '') AS aliases_raw,
      private.sanitize_search_text(r.description) AS summary_clean,
      private.sanitize_search_text(
        COALESCE(rc.label, r.resource_type_key) || ' ' ||
        COALESCE(r.publisher, '') || ' ' ||
        COALESCE(r.author, '') || ' ' ||
        COALESCE(r.normalized_doi, '') || ' ' ||
        COALESCE(r.normalized_isbn, '') || ' ' ||
        COALESCE(r.normalized_repo_key, '') || ' ' ||
        COALESCE(r.type_metadata->>'venue', '') || ' ' ||
        COALESCE(r.type_metadata->>'platform', '') || ' ' ||
        COALESCE(r.type_metadata->>'issuing_organization', '') || ' ' ||
        COALESCE(r.type_metadata->>'standard_identifier', '') || ' ' ||
        COALESCE(r.type_metadata->>'primary_language', '') || ' ' ||
        COALESCE(rcon.concept_names_raw, '') || ' ' ||
        COALESCE(rdom.domain_names_raw, '')
      ) AS meta_clean,
      r.difficulty,
      r.resource_type_key,
      COALESCE(rc.label, r.resource_type_key) AS cat_label,
      r.access_type,
      COALESCE(rdom.domain_labels, '[]'::jsonb) AS domain_labels,
      r.updated_at
    FROM public.resources AS r
    LEFT JOIN public.resource_categories AS rc ON rc.key = r.resource_type_key
    LEFT JOIN res_concepts AS rcon ON rcon.resource_id = r.id
    LEFT JOIN res_domains AS rdom ON rdom.resource_id = r.id
    WHERE r.status = 'verified'
  )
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
  SELECT
    'resource',
    rd.resource_id,
    rd.current_revision_id,
    rd.title_clean,
    rd.slug,
    rd.canon_ident,
    rd.aliases_raw,
    '[]'::jsonb,
    rd.summary_clean,
    '',
    rd.meta_clean,
    rd.difficulty,
    rd.resource_type_key,
    rd.cat_label,
    rd.access_type,
    rd.domain_labels,
    '/resources/' || rd.slug,
    private.build_search_vector(
      rd.title_clean,
      rd.slug,
      rd.canon_ident,
      '',
      rd.summary_clean,
      rd.meta_clean,
      ''
    ),
    rd.updated_at,
    pg_catalog.now()
  FROM resource_docs AS rd;

  INSERT INTO public.search_document_domains (search_document_id, domain_id)
  SELECT DISTINCT sd.id, cdm.domain_id
  FROM public.search_documents AS sd
  INNER JOIN public.concept_resources AS cr ON cr.resource_id = sd.entity_id
  INNER JOIN public.concepts AS c ON c.id = cr.concept_id
  INNER JOIN public.concept_domain_memberships AS cdm ON cdm.concept_id = c.id
  INNER JOIN public.domains AS d ON d.id = cdm.domain_id
  WHERE sd.entity_type = 'resource'
    AND c.status = 'published'
    AND c.published_revision_id IS NOT NULL
    AND d.status = 'published'
  ON CONFLICT (search_document_id, domain_id) DO NOTHING;

  SELECT pg_catalog.count(*)::INTEGER INTO v_count FROM public.search_documents;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION private.rebuild_all_search_documents_internal() FROM PUBLIC, anon, authenticated;
