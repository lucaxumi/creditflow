-- Phase 5F: the runtime may read notifications and audit evidence, and may only
-- change read_at. Audit evidence stays append-only.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creditflow_runtime') THEN
    GRANT SELECT ON public.notifications, public.audit_events TO creditflow_runtime;
    GRANT UPDATE (read_at) ON public.notifications TO creditflow_runtime;
  END IF;
END $$;
