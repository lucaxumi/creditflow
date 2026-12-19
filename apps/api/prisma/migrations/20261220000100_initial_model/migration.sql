-- CreditFlow | Phase 3 initial PostgreSQL 16 schema. Synthetic data only.

BEGIN;

CREATE TYPE user_role AS ENUM ('CLIENT', 'ADVISOR', 'ANALYST', 'SUPERVISOR', 'ADMIN', 'AUDITOR');

CREATE TYPE customer_category AS ENUM ('URBAN', 'RURAL', 'COMMERCIAL');

CREATE TYPE application_status AS ENUM ('BORRADOR', 'ENVIADA', 'EN_REVISION', 'CORRECCION', 'LISTA_DECISION', 'APROBADA', 'RECHAZADA', 'CANCELADA');

CREATE TYPE document_status AS ENUM ('VALID', 'OBSERVED');

CREATE TYPE recommendation AS ENUM ('APPROVE', 'REJECT');

CREATE TYPE assignment_end AS ENUM ('REASSIGNED', 'CORRECTION', 'DECIDED', 'CANCELLED');

CREATE TYPE workflow_command AS ENUM ('CREATE', 'SEND', 'ASSIGN', 'REASSIGN', 'REQUEST_CORRECTION', 'RESEND', 'RECOMMEND', 'APPROVE', 'REJECT', 'CANCEL');

CREATE TYPE outbox_status AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED');

CREATE TABLE users (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  email varchar(254) NOT NULL,
  password_hash text NOT NULL,
  role user_role NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT users_pkey PRIMARY KEY (id),
  CONSTRAINT users_uq_1 UNIQUE (email),
  CONSTRAINT users_ck_1 CHECK (email = lower(btrim(email)) AND length(email) > 0),
  CONSTRAINT users_ck_2 CHECK (length(password_hash) > 0),
  CONSTRAINT users_ck_3 CHECK (created_by IS NULL OR created_by <> id)
);

CREATE TABLE auth_sessions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  family_id uuid NOT NULL,
  token_hash char(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at timestamptz NOT NULL,
  rotated_at timestamptz,
  revoked_at timestamptz,
  CONSTRAINT auth_sessions_pkey PRIMARY KEY (id),
  CONSTRAINT auth_sessions_uq_1 UNIQUE (token_hash),
  CONSTRAINT auth_sessions_ck_1 CHECK (expires_at > created_at),
  CONSTRAINT auth_sessions_ck_2 CHECK (token_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT auth_sessions_ck_3 CHECK (rotated_at IS NULL OR rotated_at >= created_at),
  CONSTRAINT auth_sessions_ck_4 CHECK (revoked_at IS NULL OR revoked_at >= created_at)
);

CREATE INDEX auth_sessions_idx_1 ON auth_sessions (user_id);

CREATE INDEX auth_sessions_idx_2 ON auth_sessions (family_id);

CREATE TABLE password_reset_tokens (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  token_hash char(64) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  CONSTRAINT password_reset_tokens_pkey PRIMARY KEY (id),
  CONSTRAINT password_reset_tokens_uq_1 UNIQUE (token_hash),
  CONSTRAINT password_reset_tokens_ck_1 CHECK (expires_at > created_at),
  CONSTRAINT password_reset_tokens_ck_2 CHECK (used_at IS NULL OR used_at >= created_at),
  CONSTRAINT password_reset_tokens_ck_3 CHECK (token_hash ~ '^[0-9a-f]{64}$')
);

CREATE INDEX password_reset_tokens_idx_1 ON password_reset_tokens (user_id);

CREATE TABLE customers (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid,
  fictional_identifier varchar(40) NOT NULL,
  display_name varchar(160) NOT NULL,
  category customer_category NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT customers_pkey PRIMARY KEY (id),
  CONSTRAINT customers_uq_1 UNIQUE (user_id),
  CONSTRAINT customers_uq_2 UNIQUE (fictional_identifier),
  CONSTRAINT customers_ck_1 CHECK (fictional_identifier LIKE 'DEMO-%'),
  CONSTRAINT customers_ck_2 CHECK (length(btrim(display_name)) > 0)
);

CREATE TABLE advisor_assignments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  advisor_id uuid NOT NULL,
  assigned_by uuid NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at timestamptz,
  CONSTRAINT advisor_assignments_pkey PRIMARY KEY (id),
  CONSTRAINT advisor_assignments_uq_1 UNIQUE (id, customer_id),
  CONSTRAINT advisor_assignments_ck_1 CHECK (ended_at IS NULL OR ended_at >= assigned_at)
);

CREATE INDEX advisor_assignments_idx_1 ON advisor_assignments (advisor_id);

CREATE INDEX advisor_assignments_idx_2 ON advisor_assignments (customer_id);

CREATE TABLE rule_versions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  version_no integer NOT NULL,
  formula_version varchar(40) NOT NULL,
  sla_hours integer NOT NULL,
  debt_ratio_alert_pct numeric(9,4),
  published_by uuid NOT NULL,
  published_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT rule_versions_pkey PRIMARY KEY (id),
  CONSTRAINT rule_versions_uq_1 UNIQUE (version_no),
  CONSTRAINT rule_versions_ck_1 CHECK (version_no > 0),
  CONSTRAINT rule_versions_ck_2 CHECK (sla_hours > 0),
  CONSTRAINT rule_versions_ck_3 CHECK (debt_ratio_alert_pct IS NULL OR (debt_ratio_alert_pct >= 0 AND debt_ratio_alert_pct <> 'NaN'::numeric)),
  CONSTRAINT rule_versions_ck_4 CHECK (length(btrim(formula_version)) > 0)
);

CREATE TABLE credit_products (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code varchar(40) NOT NULL,
  name varchar(120) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT credit_products_pkey PRIMARY KEY (id),
  CONSTRAINT credit_products_uq_1 UNIQUE (code),
  CONSTRAINT credit_products_ck_1 CHECK (length(btrim(code)) > 0),
  CONSTRAINT credit_products_ck_2 CHECK (length(btrim(name)) > 0)
);

CREATE TABLE product_versions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL,
  rule_version_id uuid NOT NULL,
  version_no integer NOT NULL,
  min_amount numeric(18,0) NOT NULL,
  max_amount numeric(18,0) NOT NULL,
  min_term_months integer NOT NULL,
  max_term_months integer NOT NULL,
  annual_effective_rate numeric(12,10) NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  published_at timestamptz,
  CONSTRAINT product_versions_pkey PRIMARY KEY (id),
  CONSTRAINT product_versions_uq_1 UNIQUE (product_id, version_no),
  CONSTRAINT product_versions_ck_1 CHECK (version_no > 0),
  CONSTRAINT product_versions_ck_2 CHECK (min_amount > 0 AND max_amount >= min_amount AND min_amount <> 'NaN'::numeric AND max_amount <> 'NaN'::numeric),
  CONSTRAINT product_versions_ck_3 CHECK (min_term_months > 0 AND max_term_months >= min_term_months),
  CONSTRAINT product_versions_ck_4 CHECK (annual_effective_rate >= 0 AND annual_effective_rate <> 'NaN'::numeric),
  CONSTRAINT product_versions_ck_5 CHECK (published_at IS NULL OR published_at >= created_at)
);

CREATE TABLE document_requirements (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  product_version_id uuid NOT NULL,
  code varchar(40) NOT NULL,
  label varchar(120) NOT NULL,
  required boolean NOT NULL DEFAULT true,
  CONSTRAINT document_requirements_pkey PRIMARY KEY (id),
  CONSTRAINT document_requirements_uq_1 UNIQUE (product_version_id, code),
  CONSTRAINT document_requirements_uq_2 UNIQUE (id, product_version_id),
  CONSTRAINT document_requirements_ck_1 CHECK (length(btrim(code)) > 0),
  CONSTRAINT document_requirements_ck_2 CHECK (length(btrim(label)) > 0)
);

CREATE TABLE applications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  customer_id uuid NOT NULL,
  product_version_id uuid NOT NULL,
  advisor_assignment_id uuid,
  created_by uuid NOT NULL,
  status application_status NOT NULL DEFAULT 'BORRADOR',
  version integer NOT NULL DEFAULT 0,
  current_revision_no integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT applications_pkey PRIMARY KEY (id),
  CONSTRAINT applications_uq_1 UNIQUE (id, product_version_id),
  CONSTRAINT applications_ck_1 CHECK (version >= 0),
  CONSTRAINT applications_ck_2 CHECK (current_revision_no > 0)
);

CREATE INDEX applications_idx_1 ON applications (customer_id, created_at);

CREATE INDEX applications_idx_2 ON applications (status, created_at);

CREATE INDEX applications_idx_3 ON applications (advisor_assignment_id);

CREATE INDEX applications_idx_4 ON applications (product_version_id);

CREATE TABLE application_revisions (
  application_id uuid NOT NULL,
  revision_no integer NOT NULL,
  amount numeric(18,0) NOT NULL,
  term_months integer NOT NULL,
  created_by uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at timestamptz,
  CONSTRAINT application_revisions_pkey PRIMARY KEY (application_id, revision_no),
  CONSTRAINT application_revisions_ck_1 CHECK (revision_no > 0),
  CONSTRAINT application_revisions_ck_2 CHECK (amount > 0 AND amount <> 'NaN'::numeric),
  CONSTRAINT application_revisions_ck_3 CHECK (term_months > 0),
  CONSTRAINT application_revisions_ck_4 CHECK (submitted_at IS NULL OR submitted_at >= created_at)
);

CREATE TABLE financial_snapshots (
  application_id uuid NOT NULL,
  revision_no integer NOT NULL,
  monthly_income numeric(18,0) NOT NULL,
  essential_expenses numeric(18,0) NOT NULL,
  existing_installments numeric(18,0) NOT NULL,
  captured_by uuid NOT NULL,
  captured_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT financial_snapshots_pkey PRIMARY KEY (application_id, revision_no),
  CONSTRAINT financial_snapshots_ck_1 CHECK (monthly_income >= 0 AND monthly_income <> 'NaN'::numeric),
  CONSTRAINT financial_snapshots_ck_2 CHECK (essential_expenses >= 0 AND essential_expenses <> 'NaN'::numeric),
  CONSTRAINT financial_snapshots_ck_3 CHECK (existing_installments >= 0 AND existing_installments <> 'NaN'::numeric)
);

CREATE TABLE documents (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL,
  product_version_id uuid NOT NULL,
  requirement_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT documents_pkey PRIMARY KEY (id),
  CONSTRAINT documents_uq_1 UNIQUE (application_id, requirement_id),
  CONSTRAINT documents_uq_2 UNIQUE (id, application_id)
);

CREATE INDEX documents_idx_1 ON documents (requirement_id);

CREATE TABLE document_versions (
  document_id uuid NOT NULL,
  version_no integer NOT NULL,
  object_key uuid NOT NULL DEFAULT gen_random_uuid(),
  mime_type varchar(32) NOT NULL,
  size_bytes integer NOT NULL,
  sha256 char(64) NOT NULL,
  display_name varchar(180) NOT NULL,
  uploaded_by uuid NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT document_versions_pkey PRIMARY KEY (document_id, version_no),
  CONSTRAINT document_versions_uq_1 UNIQUE (object_key),
  CONSTRAINT document_versions_ck_1 CHECK (version_no > 0),
  CONSTRAINT document_versions_ck_2 CHECK (mime_type IN ('application/pdf','image/jpeg','image/png')),
  CONSTRAINT document_versions_ck_3 CHECK (size_bytes BETWEEN 1 AND 10485760),
  CONSTRAINT document_versions_ck_4 CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  CONSTRAINT document_versions_ck_5 CHECK (length(btrim(display_name)) > 0)
);

CREATE TABLE revision_documents (
  application_id uuid NOT NULL,
  revision_no integer NOT NULL,
  document_id uuid NOT NULL,
  document_version_no integer NOT NULL,
  CONSTRAINT revision_documents_pkey PRIMARY KEY (application_id, revision_no, document_id),
  CONSTRAINT revision_documents_uq_1 UNIQUE (application_id, revision_no, document_id, document_version_no)
);

CREATE INDEX revision_documents_idx_1 ON revision_documents (document_id, document_version_no);

CREATE TABLE review_assignments (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL,
  revision_no integer NOT NULL,
  analyst_id uuid NOT NULL,
  assigned_by uuid NOT NULL,
  assigned_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  due_at timestamptz NOT NULL,
  ended_at timestamptz,
  end_reason assignment_end,
  CONSTRAINT review_assignments_pkey PRIMARY KEY (id),
  CONSTRAINT review_assignments_uq_1 UNIQUE (id, application_id, revision_no),
  CONSTRAINT review_assignments_ck_1 CHECK (analyst_id <> assigned_by),
  CONSTRAINT review_assignments_ck_2 CHECK (due_at > assigned_at),
  CONSTRAINT review_assignments_ck_3 CHECK ((ended_at IS NULL) = (end_reason IS NULL)),
  CONSTRAINT review_assignments_ck_4 CHECK (ended_at IS NULL OR ended_at >= assigned_at)
);

CREATE INDEX review_assignments_idx_1 ON review_assignments (application_id, assigned_at);

CREATE INDEX review_assignments_idx_2 ON review_assignments (analyst_id, assigned_at);

CREATE INDEX review_assignments_idx_3 ON review_assignments (due_at);

CREATE TABLE document_validations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL,
  application_id uuid NOT NULL,
  revision_no integer NOT NULL,
  document_id uuid NOT NULL,
  document_version_no integer NOT NULL,
  status document_status NOT NULL,
  reason varchar(500),
  validated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  validation_no integer NOT NULL,
  CONSTRAINT document_validations_sequence_ck CHECK (validation_no > 0),
  CONSTRAINT document_validations_sequence_uq UNIQUE (assignment_id, document_id, document_version_no, validation_no),
  CONSTRAINT document_validations_pkey PRIMARY KEY (id),
  CONSTRAINT document_validations_ck_1 CHECK (status <> 'OBSERVED' OR (reason IS NOT NULL AND length(btrim(reason)) > 0))
);

CREATE INDEX document_validations_idx_1 ON document_validations (assignment_id, document_id, validated_at);

CREATE INDEX document_validations_idx_2 ON document_validations (application_id, revision_no);

CREATE TABLE evaluations (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL,
  application_id uuid NOT NULL,
  revision_no integer NOT NULL,
  monthly_rate numeric(20,16) NOT NULL,
  new_installment numeric(20,0) NOT NULL,
  available_before numeric(20,0) NOT NULL,
  available_after numeric(20,0) NOT NULL,
  debt_ratio_pct numeric(32,10),
  recommendation recommendation NOT NULL,
  reason varchar(1000) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT evaluations_pkey PRIMARY KEY (id),
  CONSTRAINT evaluations_uq_1 UNIQUE (id, application_id, revision_no),
  CONSTRAINT evaluations_ck_1 CHECK (monthly_rate >= 0 AND monthly_rate <> 'NaN'::numeric),
  CONSTRAINT evaluations_ck_2 CHECK (new_installment >= 0 AND new_installment <> 'NaN'::numeric),
  CONSTRAINT evaluations_ck_3 CHECK (available_before <> 'NaN'::numeric AND available_after <> 'NaN'::numeric),
  CONSTRAINT evaluations_ck_4 CHECK (available_after = available_before - new_installment),
  CONSTRAINT evaluations_ck_5 CHECK (debt_ratio_pct IS NULL OR (debt_ratio_pct >= 0 AND debt_ratio_pct <> 'NaN'::numeric)),
  CONSTRAINT evaluations_ck_6 CHECK (length(btrim(reason)) > 0)
);

CREATE INDEX evaluations_idx_1 ON evaluations (assignment_id, created_at);

CREATE TABLE audit_events (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_id uuid,
  application_id uuid,
  correlation_id uuid NOT NULL,
  action varchar(60) NOT NULL,
  entity_type varchar(50) NOT NULL,
  entity_id uuid NOT NULL,
  previous_status application_status,
  next_status application_status,
  occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT audit_events_pkey PRIMARY KEY (id),
  CONSTRAINT audit_events_ck_1 CHECK (length(btrim(action)) > 0),
  CONSTRAINT audit_events_ck_2 CHECK (length(btrim(entity_type)) > 0)
);

CREATE INDEX audit_events_idx_1 ON audit_events (application_id, occurred_at);

CREATE INDEX audit_events_idx_2 ON audit_events (actor_id, occurred_at);

CREATE INDEX audit_events_idx_3 ON audit_events (correlation_id);

CREATE TABLE state_history (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL,
  revision_no integer NOT NULL,
  command workflow_command NOT NULL,
  from_status application_status,
  to_status application_status NOT NULL,
  version_after integer NOT NULL,
  actor_id uuid NOT NULL,
  audit_event_id uuid NOT NULL,
  evaluation_id uuid,
  reason varchar(1000),
  occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT state_history_pkey PRIMARY KEY (id),
  CONSTRAINT state_history_uq_1 UNIQUE (application_id, version_after),
  CONSTRAINT state_history_uq_2 UNIQUE (audit_event_id),
  CONSTRAINT state_history_ck_1 CHECK (version_after >= 0),
  CONSTRAINT state_history_ck_2 CHECK (((from_status IS NULL AND command = 'CREATE' AND to_status = 'BORRADOR' AND version_after = 0) OR (from_status = 'BORRADOR' AND command = 'SEND' AND to_status = 'ENVIADA') OR (from_status = 'CORRECCION' AND command = 'RESEND' AND to_status = 'ENVIADA') OR (from_status = 'ENVIADA' AND command = 'ASSIGN' AND to_status = 'EN_REVISION') OR (from_status = 'EN_REVISION' AND command = 'REASSIGN' AND to_status = 'EN_REVISION') OR (from_status = 'EN_REVISION' AND command = 'REQUEST_CORRECTION' AND to_status = 'CORRECCION') OR (from_status = 'EN_REVISION' AND command = 'RECOMMEND' AND to_status = 'LISTA_DECISION') OR (from_status = 'LISTA_DECISION' AND command = 'APPROVE' AND to_status = 'APROBADA') OR (from_status = 'LISTA_DECISION' AND command = 'REJECT' AND to_status = 'RECHAZADA') OR (from_status IN ('BORRADOR','ENVIADA','EN_REVISION','CORRECCION') AND command = 'CANCEL' AND to_status = 'CANCELADA')) IS TRUE),
  CONSTRAINT state_history_ck_3 CHECK ((command = 'RECOMMEND') = (evaluation_id IS NOT NULL)),
  CONSTRAINT state_history_ck_4 CHECK (command NOT IN ('REQUEST_CORRECTION','APPROVE','REJECT') OR (reason IS NOT NULL AND length(btrim(reason)) > 0))
);

CREATE TABLE decisions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL,
  revision_no integer NOT NULL,
  evaluation_id uuid NOT NULL,
  supervisor_id uuid NOT NULL,
  outcome recommendation NOT NULL,
  reason varchar(1000) NOT NULL,
  confirmed_at timestamptz NOT NULL,
  audit_event_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT decisions_pkey PRIMARY KEY (id),
  CONSTRAINT decisions_uq_1 UNIQUE (application_id),
  CONSTRAINT decisions_uq_2 UNIQUE (audit_event_id),
  CONSTRAINT decisions_ck_1 CHECK (length(btrim(reason)) > 0)
);

CREATE TABLE idempotency_records (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL,
  command workflow_command NOT NULL,
  resource_id uuid NOT NULL,
  request_key uuid NOT NULL,
  payload_hash char(64) NOT NULL,
  application_id uuid NOT NULL,
  result_status application_status NOT NULL,
  result_version integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT idempotency_records_pkey PRIMARY KEY (id),
  CONSTRAINT idempotency_records_uq_1 UNIQUE (actor_id, command, resource_id, request_key),
  CONSTRAINT idempotency_records_ck_1 CHECK (payload_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT idempotency_records_ck_2 CHECK (result_version >= 0)
);

CREATE TABLE notifications (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  audit_event_id uuid NOT NULL,
  recipient_id uuid NOT NULL,
  kind varchar(40) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  read_at timestamptz,
  CONSTRAINT notifications_pkey PRIMARY KEY (id),
  CONSTRAINT notifications_uq_1 UNIQUE (audit_event_id, recipient_id),
  CONSTRAINT notifications_ck_1 CHECK (read_at IS NULL OR read_at >= created_at)
);

CREATE INDEX notifications_idx_1 ON notifications (recipient_id, created_at);

CREATE TABLE outbox_messages (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL,
  status outbox_status NOT NULL DEFAULT 'PENDING',
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  lease_token uuid,
  lease_until timestamptz,
  sent_at timestamptz,
  last_error_code varchar(50),
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT outbox_messages_pkey PRIMARY KEY (id),
  CONSTRAINT outbox_messages_uq_1 UNIQUE (notification_id),
  CONSTRAINT outbox_messages_ck_1 CHECK (attempts >= 0),
  CONSTRAINT outbox_messages_ck_2 CHECK ((status = 'PROCESSING') = (lease_token IS NOT NULL AND lease_until IS NOT NULL)),
  CONSTRAINT outbox_messages_ck_3 CHECK ((lease_token IS NULL) = (lease_until IS NULL)),
  CONSTRAINT outbox_messages_ck_4 CHECK ((status = 'SENT') = (sent_at IS NOT NULL))
);

CREATE INDEX outbox_messages_idx_1 ON outbox_messages (status, available_at);

CREATE TABLE sla_alerts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL,
  audit_event_id uuid NOT NULL,
  triggered_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT sla_alerts_pkey PRIMARY KEY (id),
  CONSTRAINT sla_alerts_uq_1 UNIQUE (assignment_id),
  CONSTRAINT sla_alerts_uq_2 UNIQUE (audit_event_id)
);

ALTER TABLE users ADD CONSTRAINT users_fk_1 FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE auth_sessions ADD CONSTRAINT auth_sessions_fk_1 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE password_reset_tokens ADD CONSTRAINT password_reset_tokens_fk_1 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE customers ADD CONSTRAINT customers_fk_1 FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE advisor_assignments ADD CONSTRAINT advisor_assignments_fk_1 FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE advisor_assignments ADD CONSTRAINT advisor_assignments_fk_2 FOREIGN KEY (advisor_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE advisor_assignments ADD CONSTRAINT advisor_assignments_fk_3 FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE rule_versions ADD CONSTRAINT rule_versions_fk_1 FOREIGN KEY (published_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE product_versions ADD CONSTRAINT product_versions_fk_1 FOREIGN KEY (product_id) REFERENCES credit_products (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE product_versions ADD CONSTRAINT product_versions_fk_2 FOREIGN KEY (rule_version_id) REFERENCES rule_versions (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE product_versions ADD CONSTRAINT product_versions_fk_3 FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE document_requirements ADD CONSTRAINT document_requirements_fk_1 FOREIGN KEY (product_version_id) REFERENCES product_versions (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE applications ADD CONSTRAINT applications_fk_1 FOREIGN KEY (customer_id) REFERENCES customers (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE applications ADD CONSTRAINT applications_fk_2 FOREIGN KEY (product_version_id) REFERENCES product_versions (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE applications ADD CONSTRAINT applications_fk_3 FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE applications ADD CONSTRAINT applications_fk_4 FOREIGN KEY (advisor_assignment_id, customer_id) REFERENCES advisor_assignments (id, customer_id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE applications ADD CONSTRAINT applications_fk_5 FOREIGN KEY (id, current_revision_no) REFERENCES application_revisions (application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION DEFERRABLE INITIALLY DEFERRED;

ALTER TABLE application_revisions ADD CONSTRAINT application_revisions_fk_1 FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE application_revisions ADD CONSTRAINT application_revisions_fk_2 FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE financial_snapshots ADD CONSTRAINT financial_snapshots_fk_1 FOREIGN KEY (captured_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE financial_snapshots ADD CONSTRAINT financial_snapshots_fk_2 FOREIGN KEY (application_id, revision_no) REFERENCES application_revisions (application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE documents ADD CONSTRAINT documents_fk_1 FOREIGN KEY (application_id, product_version_id) REFERENCES applications (id, product_version_id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE documents ADD CONSTRAINT documents_fk_2 FOREIGN KEY (requirement_id, product_version_id) REFERENCES document_requirements (id, product_version_id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE document_versions ADD CONSTRAINT document_versions_fk_1 FOREIGN KEY (document_id) REFERENCES documents (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE document_versions ADD CONSTRAINT document_versions_fk_2 FOREIGN KEY (uploaded_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE revision_documents ADD CONSTRAINT revision_documents_fk_1 FOREIGN KEY (application_id, revision_no) REFERENCES application_revisions (application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE revision_documents ADD CONSTRAINT revision_documents_fk_2 FOREIGN KEY (document_id, application_id) REFERENCES documents (id, application_id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE revision_documents ADD CONSTRAINT revision_documents_fk_3 FOREIGN KEY (document_id, document_version_no) REFERENCES document_versions (document_id, version_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE review_assignments ADD CONSTRAINT review_assignments_fk_1 FOREIGN KEY (analyst_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE review_assignments ADD CONSTRAINT review_assignments_fk_2 FOREIGN KEY (assigned_by) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE review_assignments ADD CONSTRAINT review_assignments_fk_3 FOREIGN KEY (application_id, revision_no) REFERENCES application_revisions (application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE document_validations ADD CONSTRAINT document_validations_fk_1 FOREIGN KEY (assignment_id, application_id, revision_no) REFERENCES review_assignments (id, application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE document_validations ADD CONSTRAINT document_validations_fk_2 FOREIGN KEY (application_id, revision_no, document_id, document_version_no) REFERENCES revision_documents (application_id, revision_no, document_id, document_version_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE evaluations ADD CONSTRAINT evaluations_fk_1 FOREIGN KEY (assignment_id, application_id, revision_no) REFERENCES review_assignments (id, application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE evaluations ADD CONSTRAINT evaluations_fk_2 FOREIGN KEY (application_id, revision_no) REFERENCES financial_snapshots (application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE audit_events ADD CONSTRAINT audit_events_fk_1 FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE audit_events ADD CONSTRAINT audit_events_fk_2 FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE state_history ADD CONSTRAINT state_history_fk_1 FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE state_history ADD CONSTRAINT state_history_fk_2 FOREIGN KEY (audit_event_id) REFERENCES audit_events (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE state_history ADD CONSTRAINT state_history_fk_3 FOREIGN KEY (application_id, revision_no) REFERENCES application_revisions (application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE state_history ADD CONSTRAINT state_history_fk_4 FOREIGN KEY (evaluation_id, application_id, revision_no) REFERENCES evaluations (id, application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE decisions ADD CONSTRAINT decisions_fk_1 FOREIGN KEY (supervisor_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE decisions ADD CONSTRAINT decisions_fk_2 FOREIGN KEY (audit_event_id) REFERENCES audit_events (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE decisions ADD CONSTRAINT decisions_fk_3 FOREIGN KEY (application_id, revision_no) REFERENCES application_revisions (application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE decisions ADD CONSTRAINT decisions_fk_4 FOREIGN KEY (evaluation_id, application_id, revision_no) REFERENCES evaluations (id, application_id, revision_no) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE idempotency_records ADD CONSTRAINT idempotency_records_fk_1 FOREIGN KEY (actor_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE idempotency_records ADD CONSTRAINT idempotency_records_fk_2 FOREIGN KEY (application_id) REFERENCES applications (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE notifications ADD CONSTRAINT notifications_fk_1 FOREIGN KEY (audit_event_id) REFERENCES audit_events (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE notifications ADD CONSTRAINT notifications_fk_2 FOREIGN KEY (recipient_id) REFERENCES users (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE outbox_messages ADD CONSTRAINT outbox_messages_fk_1 FOREIGN KEY (notification_id) REFERENCES notifications (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE sla_alerts ADD CONSTRAINT sla_alerts_fk_1 FOREIGN KEY (assignment_id) REFERENCES review_assignments (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

ALTER TABLE sla_alerts ADD CONSTRAINT sla_alerts_fk_2 FOREIGN KEY (audit_event_id) REFERENCES audit_events (id) ON DELETE RESTRICT ON UPDATE NO ACTION;

CREATE UNIQUE INDEX advisor_assignments_one_active ON advisor_assignments(customer_id) WHERE ended_at IS NULL;

CREATE UNIQUE INDEX review_assignments_one_active ON review_assignments(application_id) WHERE ended_at IS NULL;

CREATE UNIQUE INDEX auth_sessions_one_current ON auth_sessions(user_id, family_id) WHERE rotated_at IS NULL AND revoked_at IS NULL;

-- Defense-in-depth invariants not expressible in Prisma 6. The service still
-- authorizes actors/resources, canonicalizes input, locks aggregate and opens
-- transaction for all side effects. These triggers do not replace those policies.
CREATE FUNCTION reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE='23514';
END $$;

CREATE FUNCTION guard_product_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.published_at IS NOT NULL THEN
    RAISE EXCEPTION 'Published version is immutable' USING ERRCODE='23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  IF NEW.id <> OLD.id OR NEW.product_id <> OLD.product_id OR NEW.version_no <> OLD.version_no
     OR NEW.created_by <> OLD.created_by OR NEW.created_at <> OLD.created_at THEN
    RAISE EXCEPTION 'Version identity is immutable' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER product_version_guard BEFORE UPDATE OR DELETE ON product_versions
FOR EACH ROW EXECUTE FUNCTION guard_product_version();

CREATE FUNCTION guard_document_requirement() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p uuid; published timestamptz;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.product_version_id <> OLD.product_version_id THEN
    RAISE EXCEPTION 'Requirement cannot move between versions' USING ERRCODE='23514';
  END IF;
  p := CASE WHEN TG_OP = 'DELETE' THEN OLD.product_version_id ELSE NEW.product_version_id END;
  SELECT published_at INTO published FROM product_versions WHERE id = p FOR UPDATE;
  IF published IS NOT NULL THEN
    RAISE EXCEPTION 'Published checklist is immutable' USING ERRCODE='23514';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER requirement_guard BEFORE INSERT OR UPDATE OR DELETE ON document_requirements
FOR EACH ROW EXECUTE FUNCTION guard_document_requirement();

CREATE FUNCTION guard_application() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a review_assignments%ROWTYPE;
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'Applications are retained' USING ERRCODE='23514'; END IF;
  IF TG_OP = 'INSERT' THEN
    IF NEW.status <> 'BORRADOR' OR NEW.version <> 0 OR NEW.current_revision_no <> 1
       OR NOT EXISTS (SELECT 1 FROM product_versions p WHERE p.id=NEW.product_version_id AND p.published_at IS NOT NULL) THEN
      RAISE EXCEPTION 'Application must start in BORRADOR with a published product' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF OLD.status IN ('APROBADA','RECHAZADA','CANCELADA') THEN
    RAISE EXCEPTION 'Terminal application is immutable' USING ERRCODE='23514';
  END IF;
  IF (NEW.id, NEW.customer_id, NEW.product_version_id, NEW.created_by, NEW.created_at)
      IS DISTINCT FROM (OLD.id, OLD.customer_id, OLD.product_version_id, OLD.created_by, OLD.created_at)
     OR NEW.version <> OLD.version+1 THEN
    RAISE EXCEPTION 'Application identity/version violation' USING ERRCODE='23514';
  END IF;
  IF NOT ((NEW.status = OLD.status)
      OR (OLD.status IN ('BORRADOR','CORRECCION') AND NEW.status='ENVIADA')
      OR (OLD.status='ENVIADA' AND NEW.status='EN_REVISION')
      OR (OLD.status='EN_REVISION' AND NEW.status IN ('CORRECCION','LISTA_DECISION'))
      OR (OLD.status='LISTA_DECISION' AND NEW.status IN ('APROBADA','RECHAZADA'))
      OR (OLD.status IN ('BORRADOR','ENVIADA','EN_REVISION','CORRECCION') AND NEW.status='CANCELADA')) THEN
    RAISE EXCEPTION 'Illegal state transition' USING ERRCODE='23514';
  END IF;
  IF NEW.current_revision_no <> OLD.current_revision_no +
      (CASE WHEN OLD.status='EN_REVISION' AND NEW.status='CORRECCION' THEN 1 ELSE 0 END) THEN
    RAISE EXCEPTION 'Revision may advance only on correction' USING ERRCODE='23514';
  END IF;
  IF NEW.advisor_assignment_id IS DISTINCT FROM OLD.advisor_assignment_id
     AND OLD.status NOT IN ('BORRADOR','CORRECCION') THEN
    RAISE EXCEPTION 'Advisor link can change only while editable' USING ERRCODE='23514';
  END IF;
  IF NEW.status <> OLD.status THEN
    IF NEW.status='ENVIADA' THEN
      IF NOT EXISTS (SELECT 1 FROM application_revisions r WHERE r.application_id=NEW.id AND r.revision_no=NEW.current_revision_no AND r.submitted_at IS NOT NULL)
        OR NOT EXISTS (SELECT 1 FROM financial_snapshots f WHERE f.application_id=NEW.id AND f.revision_no=NEW.current_revision_no)
        OR EXISTS (SELECT 1 FROM document_requirements q WHERE q.product_version_id=NEW.product_version_id AND q.required
            AND NOT EXISTS (SELECT 1 FROM documents d JOIN revision_documents rd ON rd.document_id=d.id
              WHERE d.application_id=NEW.id AND d.requirement_id=q.id AND rd.revision_no=NEW.current_revision_no)) THEN
        RAISE EXCEPTION 'Submitted revision, financial snapshot and required documents are mandatory' USING ERRCODE='23514';
      END IF;
    ELSIF NEW.status='EN_REVISION' THEN
      IF NOT EXISTS (SELECT 1 FROM review_assignments r WHERE r.application_id=NEW.id AND r.revision_no=NEW.current_revision_no AND ended_at IS NULL) THEN
        RAISE EXCEPTION 'Active review assignment required' USING ERRCODE='23514';
      END IF;
    ELSIF NEW.status='LISTA_DECISION' THEN
      SELECT * INTO a FROM review_assignments WHERE application_id=NEW.id AND revision_no=NEW.current_revision_no AND ended_at IS NULL;
      IF a.id IS NULL OR NOT EXISTS (SELECT 1 FROM evaluations e WHERE e.assignment_id=a.id)
        OR EXISTS (SELECT 1 FROM document_requirements q WHERE q.product_version_id=NEW.product_version_id AND q.required
          AND NOT EXISTS (
            SELECT 1 FROM documents d JOIN revision_documents rd ON rd.document_id=d.id
            JOIN LATERAL (SELECT v.status FROM document_validations v WHERE v.assignment_id=a.id
              AND v.application_id=rd.application_id AND v.revision_no=rd.revision_no
              AND v.document_id=rd.document_id AND v.document_version_no=rd.document_version_no
              ORDER BY v.validation_no DESC LIMIT 1) latest ON latest.status='VALID'
            WHERE d.application_id=NEW.id AND d.requirement_id=q.id AND rd.revision_no=NEW.current_revision_no
          )) THEN
        RAISE EXCEPTION 'Current assignment requires valid checklist and evaluation' USING ERRCODE='23514';
      END IF;
    ELSIF NEW.status IN ('CORRECCION','APROBADA','RECHAZADA','CANCELADA') THEN
      IF EXISTS (SELECT 1 FROM review_assignments r WHERE r.application_id=NEW.id AND r.ended_at IS NULL) THEN
        RAISE EXCEPTION 'Close active assignment first' USING ERRCODE='23514';
      END IF;
      IF NEW.status IN ('APROBADA','RECHAZADA') AND NOT EXISTS (
        SELECT 1 FROM decisions d WHERE d.application_id=NEW.id AND d.revision_no=NEW.current_revision_no
        AND ((NEW.status='APROBADA' AND d.outcome='APPROVE') OR (NEW.status='RECHAZADA' AND d.outcome='REJECT'))) THEN
        RAISE EXCEPTION 'Matching final decision required' USING ERRCODE='23514';
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER application_guard BEFORE INSERT OR UPDATE OR DELETE ON applications
FOR EACH ROW EXECUTE FUNCTION guard_application();

CREATE FUNCTION guard_revision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a applications%ROWTYPE; p product_versions%ROWTYPE;
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Revision history is retained' USING ERRCODE='23514'; END IF;
  SELECT * INTO a FROM applications WHERE id=NEW.application_id FOR UPDATE;
  IF a.id IS NULL OR a.status NOT IN ('BORRADOR','CORRECCION') OR a.current_revision_no<>NEW.revision_no THEN
    RAISE EXCEPTION 'Only current editable revision may change' USING ERRCODE='23514';
  END IF;
  IF TG_OP='UPDATE' THEN
    IF OLD.submitted_at IS NOT NULL OR (OLD.application_id,OLD.revision_no,OLD.created_at,OLD.created_by)
      IS DISTINCT FROM (NEW.application_id,NEW.revision_no,NEW.created_at,NEW.created_by) THEN
      RAISE EXCEPTION 'Submitted revision/identity is immutable' USING ERRCODE='23514';
    END IF;
  ELSIF NEW.submitted_at IS NOT NULL THEN
    RAISE EXCEPTION 'New revision begins unfrozen' USING ERRCODE='23514';
  END IF;
  SELECT * INTO p FROM product_versions WHERE id=a.product_version_id;
  IF NEW.amount < p.min_amount OR NEW.amount > p.max_amount OR NEW.term_months NOT BETWEEN p.min_term_months AND p.max_term_months THEN
    RAISE EXCEPTION 'Amount/term outside product limits' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER revision_guard BEFORE INSERT OR UPDATE OR DELETE ON application_revisions
FOR EACH ROW EXECUTE FUNCTION guard_revision();

CREATE FUNCTION guard_revision_child() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE app uuid; rev integer; a applications%ROWTYPE; frozen timestamptz;
BEGIN
  IF TG_OP='UPDATE' AND (NEW.application_id,NEW.revision_no) IS DISTINCT FROM (OLD.application_id,OLD.revision_no) THEN
    RAISE EXCEPTION 'Child cannot move to another revision' USING ERRCODE='23514';
  END IF;
  IF TG_OP='DELETE' THEN app:=OLD.application_id; rev:=OLD.revision_no;
  ELSE app:=NEW.application_id; rev:=NEW.revision_no; END IF;
  SELECT * INTO a FROM applications WHERE id=app FOR UPDATE;
  SELECT submitted_at INTO frozen FROM application_revisions WHERE application_id=app AND revision_no=rev;
  IF a.id IS NULL OR a.status NOT IN ('BORRADOR','CORRECCION') OR a.current_revision_no<>rev OR frozen IS NOT NULL THEN
    RAISE EXCEPTION 'Cannot alter frozen or non-current revision inputs' USING ERRCODE='23514';
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER financial_snapshot_guard BEFORE INSERT OR UPDATE OR DELETE ON financial_snapshots
FOR EACH ROW EXECUTE FUNCTION guard_revision_child();
CREATE TRIGGER revision_document_guard BEFORE INSERT OR UPDATE OR DELETE ON revision_documents
FOR EACH ROW EXECUTE FUNCTION guard_revision_child();

CREATE FUNCTION guard_document_insert() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE app uuid; a applications%ROWTYPE;
BEGIN
  IF TG_TABLE_NAME='documents' THEN app:=NEW.application_id;
  ELSE SELECT application_id INTO app FROM documents WHERE id=NEW.document_id; END IF;
  SELECT * INTO a FROM applications WHERE id=app FOR UPDATE;
  IF a.id IS NULL OR a.status NOT IN ('BORRADOR','CORRECCION') OR EXISTS (
    SELECT 1 FROM application_revisions WHERE application_id=a.id AND revision_no=a.current_revision_no AND submitted_at IS NOT NULL
  ) THEN RAISE EXCEPTION 'Document upload requires current editable revision' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER documents_insert_guard BEFORE INSERT ON documents FOR EACH ROW EXECUTE FUNCTION guard_document_insert();
CREATE TRIGGER document_versions_insert_guard BEFORE INSERT ON document_versions FOR EACH ROW EXECUTE FUNCTION guard_document_insert();

CREATE FUNCTION guard_assignment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a applications%ROWTYPE; hours integer;
BEGIN
  IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Review assignments are retained' USING ERRCODE='23514'; END IF;
  SELECT * INTO a FROM applications WHERE id=NEW.application_id FOR UPDATE;
  IF TG_OP='UPDATE' THEN
    IF OLD.ended_at IS NOT NULL OR NEW.ended_at IS NULL OR
       (NEW.id,NEW.application_id,NEW.revision_no,NEW.analyst_id,NEW.assigned_by,NEW.assigned_at,NEW.due_at)
       IS DISTINCT FROM (OLD.id,OLD.application_id,OLD.revision_no,OLD.analyst_id,OLD.assigned_by,OLD.assigned_at,OLD.due_at) THEN
      RAISE EXCEPTION 'Only closing an open assignment is allowed' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  SELECT rv.sla_hours INTO hours FROM product_versions p JOIN rule_versions rv ON rv.id=p.rule_version_id WHERE p.id=a.product_version_id;
  IF a.id IS NULL OR a.status NOT IN ('ENVIADA','EN_REVISION') OR a.current_revision_no<>NEW.revision_no
     OR NEW.ended_at IS NOT NULL OR NEW.due_at <> NEW.assigned_at+make_interval(hours=>hours)
     OR NOT EXISTS (SELECT 1 FROM users WHERE id=NEW.analyst_id AND role='ANALYST' AND is_active)
     OR NOT EXISTS (SELECT 1 FROM users WHERE id=NEW.assigned_by AND role='SUPERVISOR' AND is_active) THEN
    RAISE EXCEPTION 'Assignment requires current review, active analyst/supervisor and versioned SLA' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER review_assignment_guard BEFORE INSERT OR UPDATE OR DELETE ON review_assignments
FOR EACH ROW EXECUTE FUNCTION guard_assignment();

CREATE FUNCTION guard_review_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a applications%ROWTYPE; f financial_snapshots%ROWTYPE;
BEGIN
  SELECT * INTO a FROM applications WHERE id=NEW.application_id FOR UPDATE;
  IF a.status<>'EN_REVISION' OR a.current_revision_no<>NEW.revision_no OR NOT EXISTS (
    SELECT 1 FROM review_assignments r JOIN users u ON u.id=r.analyst_id
    WHERE r.id=NEW.assignment_id AND r.application_id=a.id AND r.revision_no=NEW.revision_no AND r.ended_at IS NULL AND u.is_active AND u.role='ANALYST'
  ) THEN RAISE EXCEPTION 'Evidence requires active assignment and current review' USING ERRCODE='23514'; END IF;
  IF TG_TABLE_NAME='document_validations' THEN
    IF NEW.validation_no <> 1 + COALESCE((SELECT max(validation_no) FROM document_validations
      WHERE assignment_id=NEW.assignment_id AND document_id=NEW.document_id AND document_version_no=NEW.document_version_no),0) THEN
      RAISE EXCEPTION 'Validation sequence must advance by one' USING ERRCODE='23514';
    END IF;
  ELSIF TG_TABLE_NAME='evaluations' THEN
    SELECT * INTO f FROM financial_snapshots WHERE application_id=NEW.application_id AND revision_no=NEW.revision_no;
    IF NEW.available_before IS DISTINCT FROM f.monthly_income-f.essential_expenses-f.existing_installments
       OR NEW.debt_ratio_pct IS DISTINCT FROM (CASE WHEN f.monthly_income=0 THEN NULL
          ELSE round((f.existing_installments+NEW.new_installment)*100/f.monthly_income,10) END) THEN
      RAISE EXCEPTION 'Inconsistent financial indicators' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER validation_guard BEFORE INSERT ON document_validations FOR EACH ROW EXECUTE FUNCTION guard_review_evidence();
CREATE TRIGGER evaluation_guard BEFORE INSERT ON evaluations FOR EACH ROW EXECUTE FUNCTION guard_review_evidence();

CREATE FUNCTION guard_decision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a applications%ROWTYPE;
BEGIN
  SELECT * INTO a FROM applications WHERE id=NEW.application_id FOR UPDATE;
  IF a.status<>'LISTA_DECISION' OR a.current_revision_no<>NEW.revision_no
     OR NOT EXISTS (SELECT 1 FROM users WHERE id=NEW.supervisor_id AND role='SUPERVISOR' AND is_active)
     OR EXISTS (SELECT 1 FROM review_assignments WHERE application_id=a.id AND analyst_id=NEW.supervisor_id)
     OR NEW.evaluation_id IS DISTINCT FROM (
       SELECT evaluation_id FROM state_history WHERE application_id=a.id AND revision_no=a.current_revision_no AND command='RECOMMEND'
       ORDER BY version_after DESC LIMIT 1
     ) THEN RAISE EXCEPTION 'Decision requires supervisor separation and recommended evaluation' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER decision_guard BEFORE INSERT ON decisions FOR EACH ROW EXECUTE FUNCTION guard_decision();

CREATE FUNCTION guard_history_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM applications a WHERE a.id=NEW.application_id AND a.version=NEW.version_after
      AND a.status=NEW.to_status AND a.current_revision_no=NEW.revision_no) THEN
    RAISE EXCEPTION 'History must match current application version' USING ERRCODE='23514';
  END IF;
  IF NEW.command='RECOMMEND' AND NOT EXISTS (
    SELECT 1 FROM evaluations e JOIN review_assignments r ON r.id=e.assignment_id
    WHERE e.id=NEW.evaluation_id AND r.application_id=NEW.application_id AND r.revision_no=NEW.revision_no
    AND r.analyst_id=NEW.actor_id AND r.ended_at IS NULL
  ) THEN RAISE EXCEPTION 'Recommendation must reference current analyst evaluation' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER history_insert_guard BEFORE INSERT ON state_history FOR EACH ROW EXECUTE FUNCTION guard_history_insert();

-- Deferred assertion: a status transition is not durable without its matching
-- history, audit event and notification (initial CREATE does not require notice).
CREATE FUNCTION check_transition_bundle() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE previous application_status; h state_history%ROWTYPE;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF OLD.status=NEW.status THEN RETURN NULL; END IF;
    previous:=OLD.status;
  END IF;
  SELECT * INTO h FROM state_history WHERE application_id=NEW.id AND version_after=NEW.version
    AND from_status IS NOT DISTINCT FROM previous AND to_status=NEW.status AND revision_no=NEW.current_revision_no;
  IF h.id IS NULL OR NOT EXISTS (
    SELECT 1 FROM audit_events x WHERE x.id=h.audit_event_id AND x.application_id=NEW.id AND x.actor_id=h.actor_id
      AND x.previous_status IS NOT DISTINCT FROM previous AND x.next_status=NEW.status
  ) OR (TG_OP<>'INSERT' AND NOT EXISTS (SELECT 1 FROM notifications WHERE audit_event_id=h.audit_event_id)) THEN
    RAISE EXCEPTION 'Transition must commit with history, audit and notification' USING ERRCODE='23514';
  END IF;
  IF NEW.status IN ('APROBADA','RECHAZADA') AND NOT EXISTS (
    SELECT 1 FROM decisions d WHERE d.application_id=NEW.id AND d.audit_event_id=h.audit_event_id AND d.supervisor_id=h.actor_id
  ) THEN RAISE EXCEPTION 'Final decision must share transition audit' USING ERRCODE='23514'; END IF;
  RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER transition_bundle_guard AFTER INSERT OR UPDATE ON applications
DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION check_transition_bundle();

-- Append-only history. No TRUNCATE permission for runtime role (separate role
-- provisioning remains a deployment task). Owner can still perform migrations.
CREATE TRIGGER rule_versions_append_only BEFORE UPDATE OR DELETE ON rule_versions FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER documents_append_only BEFORE UPDATE OR DELETE ON documents FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER document_versions_append_only BEFORE UPDATE OR DELETE ON document_versions FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER document_validations_append_only BEFORE UPDATE OR DELETE ON document_validations FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER evaluations_append_only BEFORE UPDATE OR DELETE ON evaluations FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER audit_events_append_only BEFORE UPDATE OR DELETE ON audit_events FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER state_history_append_only BEFORE UPDATE OR DELETE ON state_history FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER decisions_append_only BEFORE UPDATE OR DELETE ON decisions FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER idempotency_records_append_only BEFORE UPDATE OR DELETE ON idempotency_records FOR EACH ROW EXECUTE FUNCTION reject_mutation();
CREATE TRIGGER sla_alerts_append_only BEFORE UPDATE OR DELETE ON sla_alerts FOR EACH ROW EXECUTE FUNCTION reject_mutation();

COMMIT;
