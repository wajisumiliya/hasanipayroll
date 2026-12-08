CREATE TABLE IF NOT EXISTS app_private.celebration_delivery (
  notification_id text PRIMARY KEY,
  employee_id text NOT NULL,
  occasion text NOT NULL CHECK (occasion IN ('birthday', 'work_anniversary')),
  celebration_date date NOT NULL,
  status text NOT NULL DEFAULT 'unconfirmed',
  accepted_devices integer NOT NULL DEFAULT 0,
  attempted_devices integer NOT NULL DEFAULT 0,
  attempted_at timestamptz
);
CREATE INDEX IF NOT EXISTS celebration_delivery_date_idx
  ON app_private.celebration_delivery (celebration_date);
REVOKE ALL ON app_private.celebration_delivery FROM PUBLIC;
