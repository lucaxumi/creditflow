-- Phase 5E: immutable human decisions, including a reverse constraint so a
-- decision inserted without its terminal transition cannot commit.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'creditflow_runtime') THEN
    GRANT SELECT, INSERT ON public.decisions TO creditflow_runtime;
  END IF;
END $$;

CREATE FUNCTION public.check_decision_bundle() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM public.applications a
      JOIN public.state_history h ON h.application_id=a.id AND h.version_after=a.version
      JOIN public.evaluations e ON e.id=NEW.evaluation_id
      JOIN public.review_assignments r ON r.id=e.assignment_id
    WHERE a.id=NEW.application_id AND a.current_revision_no=NEW.revision_no
      AND a.status::text=CASE NEW.outcome WHEN 'APPROVE' THEN 'APROBADA' ELSE 'RECHAZADA' END
      AND h.command::text=NEW.outcome::text AND h.from_status='LISTA_DECISION'
      AND h.to_status=a.status AND h.revision_no=NEW.revision_no
      AND h.actor_id=NEW.supervisor_id AND h.audit_event_id=NEW.audit_event_id
      AND h.reason=NEW.reason AND r.ended_at IS NOT NULL AND r.end_reason='DECIDED'
  ) THEN
    RAISE EXCEPTION 'Decision must commit with matching terminal history and closed assignment'
      USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END $$;
REVOKE ALL ON FUNCTION public.check_decision_bundle() FROM PUBLIC;
CREATE CONSTRAINT TRIGGER decision_bundle_guard AFTER INSERT ON public.decisions
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.check_decision_bundle();
