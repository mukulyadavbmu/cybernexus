-- CyberNexus SafeUpdate Compatibility Fix for full search rebuild RPC
-- Ensures PostgREST sessions running with pg_safeupdate enabled can invoke
-- public.rebuild_search_documents() safely without requiring unrestricted DELETE.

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
