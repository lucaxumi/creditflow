-- RF02: the runtime may create reset tokens and only mark them as used.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creditflow_runtime') THEN
    GRANT SELECT, INSERT ON public.password_reset_tokens TO creditflow_runtime;
    GRANT UPDATE (used_at) ON public.password_reset_tokens TO creditflow_runtime;
  END IF;
END $$;
