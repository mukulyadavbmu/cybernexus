-- CyberNexus M12.3 Scale Fix for Admin Full Search Index Rebuild
-- PostgREST / Supabase sets a default 8s statement_timeout for the `authenticated` role.
-- Rebuilding all 1,675+ search documents row-by-row across GIN FTS & pg_trgm indexes exceeds 8s
-- under normal multi-thousand-concept catalogues.
-- Keep public.rebuild_search_documents() strictly restricted to administrators, and scope the
-- elevated 60s execution window exclusively to private.rebuild_all_search_documents_internal().

CREATE OR REPLACE FUNCTION private.rebuild_all_search_documents_internal()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
SET statement_timeout = '60000'
AS $$
DECLARE
  v_id UUID;
  v_count INTEGER;
BEGIN
  DELETE FROM public.search_documents WHERE TRUE;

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
