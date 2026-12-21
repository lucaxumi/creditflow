\set ON_ERROR_STOP on
-- Integration checks on an isolated PostgreSQL database after migration + seed.
-- Fixtures are rolled back. These are SQL checks, not API authorization tests.
BEGIN;
CREATE FUNCTION pg_temp.expect_error(label text, statement text, expected text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE actual text;
BEGIN
  BEGIN EXECUTE statement;
  EXCEPTION WHEN OTHERS THEN
    GET STACKED DIAGNOSTICS actual=RETURNED_SQLSTATE;
    IF actual<>expected THEN RAISE EXCEPTION '% expected %, got %',label,expected,actual; END IF;
    RAISE NOTICE 'PASS % (%)', label, actual;
    RETURN;
  END;
  RAISE EXCEPTION '% unexpectedly succeeded',label;
END $$;
CREATE FUNCTION pg_temp.ensure(label text, condition boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF condition IS DISTINCT FROM true THEN RAISE EXCEPTION '% failed',label; END IF;
  RAISE NOTICE 'PASS %',label;
END $$;
-- Reduces boilerplate for test-only transition bundles; production uses NestJS.
CREATE FUNCTION pg_temp.bundle(app uuid, actor uuid, cmd workflow_command,
    prev application_status, dest application_status, ver integer, rev integer,
    event_id uuid DEFAULT gen_random_uuid(), eval_id uuid DEFAULT NULL, note text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO audit_events(id,actor_id,application_id,correlation_id,action,entity_type,entity_id,previous_status,next_status)
  VALUES(event_id,actor,app,gen_random_uuid(),cmd::text,'Application',app,prev,dest);
  INSERT INTO state_history(application_id,revision_no,command,from_status,to_status,version_after,actor_id,audit_event_id,evaluation_id,reason)
  VALUES(app,rev,cmd,prev,dest,ver,actor,event_id,eval_id,note);
  IF cmd<>'CREATE' THEN INSERT INTO notifications(audit_event_id,recipient_id,kind) VALUES(event_id,actor,'DEMO_TEST'); END IF;
  RETURN event_id;
END $$;
INSERT INTO users(id,email,password_hash,role) VALUES
 ('10000000-0000-4000-8000-000000000002','client-a@creditflow.invalid','DISABLED_SYNTHETIC_FIXTURE','CLIENT'),
 ('10000000-0000-4000-8000-000000000003','client-b@creditflow.invalid','DISABLED_SYNTHETIC_FIXTURE','CLIENT'),
 ('10000000-0000-4000-8000-000000000004','analyst-a@creditflow.invalid','DISABLED_SYNTHETIC_FIXTURE','ANALYST'),
 ('10000000-0000-4000-8000-000000000005','analyst-b@creditflow.invalid','DISABLED_SYNTHETIC_FIXTURE','ANALYST'),
 ('10000000-0000-4000-8000-000000000006','supervisor@creditflow.invalid','DISABLED_SYNTHETIC_FIXTURE','SUPERVISOR');
INSERT INTO customers(id,user_id,fictional_identifier,display_name,category) VALUES
 ('60000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','DEMO-A','Demo A','RURAL'),
 ('60000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','DEMO-B','Demo B','URBAN');

SELECT pg_temp.expect_error('duplicate customer identifier', $$INSERT INTO customers(fictional_identifier,display_name,category) VALUES ('DEMO-A','Duplicate','RURAL')$$,'23505');
SELECT pg_temp.expect_error('immutable published product', $$UPDATE product_versions SET annual_effective_rate=0.2 WHERE id='40000000-0000-4000-8000-000000000001'$$,'23514');
SELECT pg_temp.expect_error('immutable published requirement', $$UPDATE document_requirements SET required=false WHERE id='50000000-0000-4000-8000-000000000001'$$,'23514');
SELECT pg_temp.expect_error('immutable rules', $$UPDATE rule_versions SET sla_hours=100 WHERE id='20000000-0000-4000-8000-000000000001'$$,'23514');

INSERT INTO applications(id,customer_id,product_version_id,created_by) VALUES
 ('70000000-0000-4000-8000-000000000001','60000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002'),
 ('70000000-0000-4000-8000-000000000002','60000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000003');
INSERT INTO application_revisions(application_id,revision_no,amount,term_months,created_by) VALUES
 ('70000000-0000-4000-8000-000000000001',1,1200000,12,'10000000-0000-4000-8000-000000000002'),
 ('70000000-0000-4000-8000-000000000002',1,1000000,12,'10000000-0000-4000-8000-000000000003');
SELECT pg_temp.bundle('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','CREATE',NULL,'BORRADOR',0,1);
SELECT pg_temp.bundle('70000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000003','CREATE',NULL,'BORRADOR',0,1);
SELECT pg_temp.expect_error('amount outside product', $$UPDATE application_revisions SET amount=499999 WHERE application_id='70000000-0000-4000-8000-000000000001'$$,'23514');
SELECT pg_temp.expect_error('stale version', $$UPDATE applications SET version=0 WHERE id='70000000-0000-4000-8000-000000000001'$$,'23514');
SELECT pg_temp.expect_error('invalid direct approval', $$UPDATE applications SET status='APROBADA',version=1 WHERE id='70000000-0000-4000-8000-000000000001'$$,'23514');
SELECT pg_temp.expect_error('incomplete submission', $$UPDATE applications SET status='ENVIADA',version=1 WHERE id='70000000-0000-4000-8000-000000000001'$$,'23514');

SELECT pg_temp.expect_error('negative income', $$INSERT INTO financial_snapshots(application_id,revision_no,monthly_income,essential_expenses,existing_installments,captured_by)
VALUES ('70000000-0000-4000-8000-000000000001',1,-1,0,0,'10000000-0000-4000-8000-000000000002')$$,'23514');
SELECT pg_temp.expect_error('NaN income', $$INSERT INTO financial_snapshots(application_id,revision_no,monthly_income,essential_expenses,existing_installments,captured_by)
VALUES ('70000000-0000-4000-8000-000000000001',1,'NaN',0,0,'10000000-0000-4000-8000-000000000002')$$,'23514');
INSERT INTO financial_snapshots(application_id,revision_no,monthly_income,essential_expenses,existing_installments,captured_by)
VALUES ('70000000-0000-4000-8000-000000000001',1,2000000,1000000,300000,'10000000-0000-4000-8000-000000000002');
INSERT INTO documents(id,application_id,product_version_id,requirement_id)
VALUES ('80000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001','50000000-0000-4000-8000-000000000001');

SELECT pg_temp.expect_error('reject oversized document metadata', $$INSERT INTO document_versions(document_id,version_no,mime_type,size_bytes,sha256,display_name,uploaded_by)
VALUES ('80000000-0000-4000-8000-000000000001',1,'application/pdf',10485761,repeat('a',64),'demo.pdf','10000000-0000-4000-8000-000000000002')$$,'23514');
SELECT pg_temp.expect_error('reject unsupported MIME', $$INSERT INTO document_versions(document_id,version_no,mime_type,size_bytes,sha256,display_name,uploaded_by)
VALUES ('80000000-0000-4000-8000-000000000001',1,'application/x-executable',100,repeat('a',64),'demo.exe','10000000-0000-4000-8000-000000000002')$$,'23514');
INSERT INTO document_versions(document_id,version_no,mime_type,size_bytes,sha256,display_name,uploaded_by)
VALUES ('80000000-0000-4000-8000-000000000001',1,'application/pdf',100,repeat('a',64),'demo.pdf','10000000-0000-4000-8000-000000000002');
INSERT INTO revision_documents VALUES ('70000000-0000-4000-8000-000000000001',1,'80000000-0000-4000-8000-000000000001',1);
SELECT pg_temp.expect_error('cross-application document', $$INSERT INTO revision_documents VALUES ('70000000-0000-4000-8000-000000000002',1,'80000000-0000-4000-8000-000000000001',1)$$,'23503');

-- Validate rollback when a transition is attempted without the required bundle.
DO $$
BEGIN
  BEGIN
    UPDATE application_revisions SET submitted_at=now() WHERE application_id='70000000-0000-4000-8000-000000000001' AND revision_no=1;
    UPDATE applications SET status='ENVIADA',version=1 WHERE id='70000000-0000-4000-8000-000000000001';
    SET CONSTRAINTS transition_bundle_guard IMMEDIATE;
    RAISE EXCEPTION 'Transition without bundle unexpectedly succeeded';
  EXCEPTION WHEN check_violation THEN RAISE NOTICE 'PASS atomic bundle guard'; END;
END $$;
SELECT pg_temp.ensure('bundle rejection rolled back state', (SELECT status='BORRADOR' AND version=0 FROM applications WHERE id='70000000-0000-4000-8000-000000000001'));
UPDATE application_revisions SET submitted_at=now() WHERE application_id='70000000-0000-4000-8000-000000000001' AND revision_no=1;
UPDATE applications SET status='ENVIADA',version=1 WHERE id='70000000-0000-4000-8000-000000000001';
SELECT pg_temp.bundle('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','SEND','BORRADOR','ENVIADA',1,1);
SELECT pg_temp.expect_error('cannot edit submitted financial input', $$UPDATE financial_snapshots SET monthly_income=3 WHERE application_id='70000000-0000-4000-8000-000000000001'$$,'23514');

INSERT INTO review_assignments(id,application_id,revision_no,analyst_id,assigned_by,assigned_at,due_at)
VALUES ('90000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',1,'10000000-0000-4000-8000-000000000004','10000000-0000-4000-8000-000000000006',now(),now()+interval '48 hours');
UPDATE applications SET status='EN_REVISION',version=2 WHERE id='70000000-0000-4000-8000-000000000001';
SELECT pg_temp.bundle('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','ASSIGN','ENVIADA','EN_REVISION',2,1);
SELECT pg_temp.expect_error('one open review assignment', $$INSERT INTO review_assignments(application_id,revision_no,analyst_id,assigned_by,assigned_at,due_at)
VALUES ('70000000-0000-4000-8000-000000000001',1,'10000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000006',now(),now()+interval '48 hours')$$,'23505');
SELECT pg_temp.expect_error('not ready without checklist', $$UPDATE applications SET status='LISTA_DECISION',version=3 WHERE id='70000000-0000-4000-8000-000000000001'$$,'23514');
INSERT INTO document_validations(assignment_id,application_id,revision_no,document_id,document_version_no,status,reason,validation_no)
VALUES ('90000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',1,'80000000-0000-4000-8000-000000000001',1,'OBSERVED','Demo correction',1);
UPDATE review_assignments SET ended_at=now(),end_reason='CORRECTION' WHERE id='90000000-0000-4000-8000-000000000001';
UPDATE applications SET status='CORRECCION',current_revision_no=2,version=3 WHERE id='70000000-0000-4000-8000-000000000001';
INSERT INTO application_revisions(application_id,revision_no,amount,term_months,created_by) VALUES
 ('70000000-0000-4000-8000-000000000001',2,1200000,12,'10000000-0000-4000-8000-000000000002');
INSERT INTO financial_snapshots(application_id,revision_no,monthly_income,essential_expenses,existing_installments,captured_by)
VALUES ('70000000-0000-4000-8000-000000000001',2,2000000,1000000,300000,'10000000-0000-4000-8000-000000000002');
INSERT INTO document_versions(document_id,version_no,mime_type,size_bytes,sha256,display_name,uploaded_by)
VALUES ('80000000-0000-4000-8000-000000000001',2,'application/pdf',101,repeat('b',64),'demo-corrected.pdf','10000000-0000-4000-8000-000000000002');
INSERT INTO revision_documents VALUES ('70000000-0000-4000-8000-000000000001',2,'80000000-0000-4000-8000-000000000001',2);
SELECT pg_temp.bundle('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','REQUEST_CORRECTION','EN_REVISION','CORRECCION',3,2,gen_random_uuid(),NULL,'Demo correction');
UPDATE application_revisions SET submitted_at=now() WHERE application_id='70000000-0000-4000-8000-000000000001' AND revision_no=2;
UPDATE applications SET status='ENVIADA',version=4 WHERE id='70000000-0000-4000-8000-000000000001';
SELECT pg_temp.bundle('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','RESEND','CORRECCION','ENVIADA',4,2);
INSERT INTO review_assignments(id,application_id,revision_no,analyst_id,assigned_by,assigned_at,due_at)
VALUES ('90000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001',2,'10000000-0000-4000-8000-000000000005','10000000-0000-4000-8000-000000000006',now(),now()+interval '48 hours');
UPDATE applications SET status='EN_REVISION',version=5 WHERE id='70000000-0000-4000-8000-000000000001';
SELECT pg_temp.bundle('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','ASSIGN','ENVIADA','EN_REVISION',5,2);
SELECT pg_temp.expect_error('old assignment cannot validate', $$INSERT INTO document_validations(assignment_id,application_id,revision_no,document_id,document_version_no,status,validation_no)
VALUES ('90000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',2,'80000000-0000-4000-8000-000000000001',2,'VALID',1)$$,'23514');
INSERT INTO document_validations(assignment_id,application_id,revision_no,document_id,document_version_no,status,validation_no)
VALUES ('90000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001',2,'80000000-0000-4000-8000-000000000001',2,'VALID',1);
-- Indicator fixture 200000 is an illustrative new installment for CP04,
-- not a verified amortization result for this principal/term.
INSERT INTO evaluations(id,assignment_id,application_id,revision_no,monthly_rate,new_installment,available_before,available_after,debt_ratio_pct,recommendation,reason)
VALUES ('a0000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001',2,0.01388843,200000,700000,500000,25,'APPROVE','Synthetic analyst recommendation');
UPDATE applications SET status='LISTA_DECISION',version=6 WHERE id='70000000-0000-4000-8000-000000000001';
SELECT pg_temp.bundle('70000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000005','RECOMMEND','EN_REVISION','LISTA_DECISION',6,2,gen_random_uuid(),'a0000000-0000-4000-8000-000000000001');
UPDATE users SET role='SUPERVISOR' WHERE id='10000000-0000-4000-8000-000000000004';
INSERT INTO audit_events(id,actor_id,application_id,correlation_id,action,entity_type,entity_id,previous_status,next_status) VALUES
 ('b0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','70000000-0000-4000-8000-000000000001',gen_random_uuid(),'APPROVE','Application','70000000-0000-4000-8000-000000000001','LISTA_DECISION','APROBADA');
SELECT pg_temp.expect_error('previous analyst cannot decide even after role change', $$INSERT INTO decisions(application_id,revision_no,evaluation_id,supervisor_id,outcome,reason,confirmed_at,audit_event_id)
VALUES ('70000000-0000-4000-8000-000000000001',2,'a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000004','APPROVE','Demo',now(),'b0000000-0000-4000-8000-000000000001')$$,'23514');
DO $$
BEGIN
  BEGIN
    INSERT INTO decisions(application_id,revision_no,evaluation_id,supervisor_id,outcome,reason,confirmed_at,audit_event_id)
VALUES ('70000000-0000-4000-8000-000000000001',2,'a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','APPROVE','Demo human decision',now(),'b0000000-0000-4000-8000-000000000001');
    SET CONSTRAINTS decision_bundle_guard IMMEDIATE;
    RAISE EXCEPTION 'Orphan decision was accepted';
  EXCEPTION WHEN check_violation THEN
    IF SQLERRM NOT LIKE 'Decision must commit with matching terminal%' THEN RAISE; END IF;
  END;
END $$;
INSERT INTO decisions(application_id,revision_no,evaluation_id,supervisor_id,outcome,reason,confirmed_at,audit_event_id)
VALUES ('70000000-0000-4000-8000-000000000001',2,'a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','APPROVE','Demo human decision',now(),'b0000000-0000-4000-8000-000000000001');
SELECT pg_temp.expect_error('duplicate decision', $$INSERT INTO decisions(application_id,revision_no,evaluation_id,supervisor_id,outcome,reason,confirmed_at,audit_event_id)
VALUES ('70000000-0000-4000-8000-000000000001',2,'a0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000006','APPROVE','Demo',now(),'b0000000-0000-4000-8000-000000000001')$$,'23505');
UPDATE review_assignments SET ended_at=now(),end_reason='DECIDED' WHERE id='90000000-0000-4000-8000-000000000002';
UPDATE applications SET status='APROBADA',version=7 WHERE id='70000000-0000-4000-8000-000000000001';
INSERT INTO state_history(application_id,revision_no,command,from_status,to_status,version_after,actor_id,audit_event_id,reason) VALUES
 ('70000000-0000-4000-8000-000000000001',2,'APPROVE','LISTA_DECISION','APROBADA',7,'10000000-0000-4000-8000-000000000006','b0000000-0000-4000-8000-000000000001','Demo human decision');
INSERT INTO notifications(audit_event_id,recipient_id,kind) VALUES ('b0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','DECISION');
SELECT pg_temp.expect_error('terminal state immutable', $$UPDATE applications SET version=8 WHERE id='70000000-0000-4000-8000-000000000001'$$,'23514');
SELECT pg_temp.expect_error('audit append-only', $$DELETE FROM audit_events WHERE id='b0000000-0000-4000-8000-000000000001'$$,'23514');
SELECT pg_temp.expect_error('duplicate notification', $$INSERT INTO notifications(audit_event_id,recipient_id,kind) VALUES ('b0000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000002','DECISION')$$,'23505');
INSERT INTO idempotency_records(actor_id,command,resource_id,request_key,payload_hash,application_id,result_status,result_version)
VALUES ('10000000-0000-4000-8000-000000000006','APPROVE','70000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001',repeat('c',64),'70000000-0000-4000-8000-000000000001','APROBADA',7);
SELECT pg_temp.expect_error('unique idempotency scope', $$INSERT INTO idempotency_records(actor_id,command,resource_id,request_key,payload_hash,application_id,result_status,result_version)
VALUES ('10000000-0000-4000-8000-000000000006','APPROVE','70000000-0000-4000-8000-000000000001','c0000000-0000-4000-8000-000000000001',repeat('d',64),'70000000-0000-4000-8000-000000000001','APROBADA',7)$$,'23505');
SELECT pg_temp.ensure('two historical revisions retained',(SELECT count(*)=2 FROM application_revisions WHERE application_id='70000000-0000-4000-8000-000000000001'));
SELECT pg_temp.ensure('one final decision',(SELECT count(*)=1 FROM decisions WHERE application_id='70000000-0000-4000-8000-000000000001'));
SELECT pg_temp.ensure('eight state history records',(SELECT count(*)=8 FROM state_history WHERE application_id='70000000-0000-4000-8000-000000000001'));
SET CONSTRAINTS ALL IMMEDIATE;
\echo 'PASS: all deferred foreign keys and transition bundles'
ROLLBACK;
