-- Run only after authorization, after attendance-credentials-v5.sql.
-- New private tables; no changes to payroll/auth/pilot tables.
BEGIN;
CREATE TABLE IF NOT EXISTS app_private.attendance_v53_devices (
 id text PRIMARY KEY CHECK(id ~ '^[0-9a-f-]{36}$'),
 branch_id text NOT NULL,
 label text NOT NULL,
 token_digest text NOT NULL UNIQUE CHECK(token_digest ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL,
 revoked boolean NOT NULL DEFAULT false,
 window_start timestamptz,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 30)
);
CREATE TABLE IF NOT EXISTS app_private.attendance_v53_qr (
 employee_id text PRIMARY KEY REFERENCES app_private.attendance_credentials_v5(employee_id) ON DELETE CASCADE,
 branch_id text NOT NULL,
 digest text NOT NULL UNIQUE CHECK(digest ~ '^[0-9a-f]{64}$')
);
CREATE TABLE IF NOT EXISTS app_private.attendance_v53_receipts (
 device_id text NOT NULL REFERENCES app_private.attendance_v53_devices(id),
 request_id text NOT NULL,
 employee_id text NOT NULL,
 attendance_date date NOT NULL,
 action text NOT NULL,
 saved_time text NOT NULL,
 method text NOT NULL,
 mode text NOT NULL,
 PRIMARY KEY(device_id,request_id)
);
REVOKE ALL ON app_private.attendance_v53_devices,app_private.attendance_v53_qr,app_private.attendance_v53_receipts FROM PUBLIC;
COMMIT;
