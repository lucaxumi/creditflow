-- Phase 5C.1: draft aggregates and transition receipts, not review/decision access.
-- The deferred constraint reads audit evidence, which must remain unreadable to
-- the runtime role. These existing trigger functions perform only checks.
ALTER FUNCTION public.check_transition_bundle() SECURITY DEFINER;
ALTER FUNCTION public.check_transition_bundle() SET search_path TO pg_catalog, public, pg_temp;
REVOKE EXECUTE ON FUNCTION public.check_transition_bundle() FROM PUBLIC;
ALTER FUNCTION public.guard_application() SECURITY DEFINER;
ALTER FUNCTION public.guard_application() SET search_path TO pg_catalog, public, pg_temp;
REVOKE EXECUTE ON FUNCTION public.guard_application() FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creditflow_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON public.applications, public.application_revisions, public.financial_snapshots TO creditflow_runtime;
    GRANT SELECT, INSERT ON public.state_history, public.idempotency_records TO creditflow_runtime;
    GRANT INSERT ON public.notifications TO creditflow_runtime;
  END IF;
END $$;
