-- Additive; apply only following approval, backup and isolated rehearsal.
BEGIN;
CREATE TABLE IF NOT EXISTS app_private.secure_document_email_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  installed_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO app_private.secure_document_email_settings(singleton)
VALUES(true) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS app_private.secure_document_email_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('payslip','ea')),
  employee_id text NOT NULL,
  period text NOT NULL,
  source_id text NOT NULL,
  source_revision text NOT NULL,
  address_hash text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sending','retry','queued','failed','blocked','unknown','cancelled')),
  outcome_code text,
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
  available_at timestamptz NOT NULL DEFAULT now(),
  claim_token uuid,
  claimed_until timestamptz,
  provider_message_id text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(kind,employee_id,period)
);
CREATE INDEX IF NOT EXISTS secure_document_email_pending
  ON app_private.secure_document_email_queue(available_at,id) WHERE status IN ('pending','retry');
CREATE TABLE IF NOT EXISTS app_private.secure_document_email_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  queue_id uuid NOT NULL REFERENCES app_private.secure_document_email_queue(id),
  actor text NOT NULL,
  action text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS secure_document_email_audit_claims
  ON app_private.secure_document_email_audit(occurred_at) WHERE action='claimed';
REVOKE ALL ON app_private.secure_document_email_settings,
  app_private.secure_document_email_queue, app_private.secure_document_email_audit FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE app_private.secure_document_email_audit_id_seq FROM PUBLIC, anon, authenticated;
COMMIT;
