-- Explicitly applied after backup / rehearsal. Not an application-startup migration.
BEGIN;
CREATE TABLE IF NOT EXISTS app_private.corporate_email_v1_settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),
  event_start_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO app_private.corporate_email_v1_settings(singleton) VALUES(true)
  ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS app_private.corporate_email_v1_preferences (
  employee_id text PRIMARY KEY REFERENCES public.employees(employee_id)
    ON UPDATE CASCADE ON DELETE CASCADE,
  enabled_types text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL
);
CREATE TABLE IF NOT EXISTS app_private.corporate_email_v1_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key text NOT NULL UNIQUE,
  category text NOT NULL,
  employee_id text,
  recipient text NOT NULL,
  source_notification_id uuid,
  source_month date,
  reference text NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft','approved','sending','retry','delivered','queued','bounced','suppressed',
    'blocked','failed','unknown','cancelled')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  approved_by text,
  approved_at timestamptz,
  available_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts >= 0),
  claim_token uuid,
  claimed_until timestamptz,
  provider_message_id text,
  outcome_code text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS corporate_email_v1_pending
  ON app_private.corporate_email_v1_queue(available_at,id)
  WHERE status IN ('approved','retry');
CREATE INDEX IF NOT EXISTS corporate_email_v1_recent
  ON app_private.corporate_email_v1_queue(created_at DESC);
CREATE TABLE IF NOT EXISTS app_private.corporate_email_v1_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  queue_id uuid,
  actor text NOT NULL,
  action text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  detail jsonb NOT NULL DEFAULT '{}'
);
REVOKE ALL ON app_private.corporate_email_v1_settings,
  app_private.corporate_email_v1_preferences,
  app_private.corporate_email_v1_queue,
  app_private.corporate_email_v1_audit FROM PUBLIC, anon, authenticated;
COMMIT;
