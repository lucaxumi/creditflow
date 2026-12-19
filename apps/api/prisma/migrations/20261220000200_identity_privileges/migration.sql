-- Phase 5A: expose only identity persistence to the dedicated local API role.
-- Database-only CI uses a disposable owner, so the role may not exist there.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creditflow_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON public.users, public.auth_sessions TO creditflow_runtime;
    GRANT INSERT ON public.audit_events TO creditflow_runtime;
    -- UUIDs are generated in the API; audit inserts do not request RETURNING.
  END IF;
END $$;
