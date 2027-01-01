-- RF18/RF19: the API process raises deadline alerts and delivers test mail.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creditflow_runtime') THEN
    GRANT SELECT, INSERT ON public.sla_alerts TO creditflow_runtime;
    GRANT SELECT, INSERT, UPDATE ON public.outbox_messages TO creditflow_runtime;
  END IF;
END $$;
