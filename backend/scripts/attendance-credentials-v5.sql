-- Optional staging migration; do not apply to production without approval.
-- Uses existing app_private schema and backend role. No grants to end-user roles.
BEGIN;
CREATE TABLE IF NOT EXISTS app_private.attendance_credentials_v5 (
 employee_id text PRIMARY KEY,
 branch_id text NOT NULL,
 pin_salt text NOT NULL CHECK(pin_salt ~ '^[0-9a-f]{32}$'),
 pin_hash text NOT NULL CHECK(pin_hash ~ '^[0-9a-f]{64}$'),
 card_digest text UNIQUE CHECK(card_digest ~ '^[0-9a-f]{64}$'),
 failures integer NOT NULL DEFAULT 0 CHECK(failures BETWEEN 0 AND 5),
 locked_until timestamptz,
 updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON app_private.attendance_credentials_v5 FROM PUBLIC;
COMMIT;
