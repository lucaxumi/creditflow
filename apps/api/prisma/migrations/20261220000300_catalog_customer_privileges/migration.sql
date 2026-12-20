-- Phase 5B: grant only the operations needed by the new modules.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creditflow_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON public.customers, public.advisor_assignments TO creditflow_runtime;
    GRANT SELECT, INSERT ON public.credit_products, public.rule_versions, public.document_requirements TO creditflow_runtime;
    GRANT SELECT, INSERT, UPDATE ON public.product_versions TO creditflow_runtime;
  END IF;
END $$;
