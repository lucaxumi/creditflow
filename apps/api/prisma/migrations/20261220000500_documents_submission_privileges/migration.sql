-- Phase 5C.2: document metadata is append-only; only the current draft
-- revision's pointer may change, with the Phase 3 guards still active.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creditflow_runtime') THEN
    GRANT SELECT, INSERT ON public.documents, public.document_versions, public.revision_documents TO creditflow_runtime;
    GRANT UPDATE (document_version_no) ON public.revision_documents TO creditflow_runtime;
  END IF;
END $$;
