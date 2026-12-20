-- Phase 5D: reviewer evidence and limited assignment lifecycle access.
-- Explicit PENDING permits an analyst to reset a previous assessment without
-- mutating historical evidence; only VALID satisfies the existing state guard.
ALTER TYPE public.document_status ADD VALUE IF NOT EXISTS 'PENDING';

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creditflow_runtime') THEN
    GRANT SELECT, INSERT ON public.review_assignments, public.document_validations, public.evaluations TO creditflow_runtime;
    GRANT UPDATE (ended_at, end_reason) ON public.review_assignments TO creditflow_runtime;
  END IF;
END $$;
