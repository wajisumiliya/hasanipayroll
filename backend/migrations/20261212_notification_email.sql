CREATE TABLE IF NOT EXISTS app_private.notification_email_delivery (
  notification_id uuid NOT NULL REFERENCES public.app_notifications(id) ON DELETE CASCADE,
  employee_id text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  claim_token uuid,
  claimed_until timestamptz,
  completed_at timestamptz,
  status text NOT NULL DEFAULT 'queued',
  PRIMARY KEY (notification_id, employee_id)
);

CREATE INDEX IF NOT EXISTS notification_email_pending_idx
  ON app_private.notification_email_delivery (available_at)
  WHERE completed_at IS NULL;

REVOKE ALL ON app_private.notification_email_delivery FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION app_private.queue_notification_email()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
BEGIN
  INSERT INTO app_private.notification_email_delivery(notification_id, employee_id)
  SELECT NEW.id, e.employee_id
  FROM public.employees e
  WHERE (NEW.audience = 'employee' AND e.employee_id = NEW.employee_id)
     OR (e.is_active AND (NEW.audience = 'all'
       OR (NEW.audience = 'branch' AND e.branch_id::text = NEW.branch_id)));
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION app_private.queue_notification_email() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS queue_notification_email ON public.app_notifications;
CREATE TRIGGER queue_notification_email
  AFTER INSERT ON public.app_notifications
  FOR EACH ROW EXECUTE FUNCTION app_private.queue_notification_email();
