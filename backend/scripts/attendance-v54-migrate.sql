\set ON_ERROR_STOP on
-- MANUAL ONLY; never called by server startup, CI deployment or ordinary payroll.
-- expected_database and expected_role must match the independently verified backend target.
-- backup_ref is an operator-reviewed recovery-point reference, not proof of backup.
BEGIN;
SET LOCAL statement_timeout='30s';
SET LOCAL lock_timeout='5s';
SELECT set_config('hasani.v54.approval', :'approval', true),
       set_config('hasani.v54.backup_ref', :'backup_ref', true);
DO $gate$
BEGIN
 IF current_setting('hasani.v54.approval') <> 'V54-MIGRATION-APPROVED' OR length(trim(current_setting('hasani.v54.backup_ref'))) < 8 THEN
  RAISE EXCEPTION 'Explicit V5.4 migration approval and verified backup reference required';
 END IF;
 IF NOT pg_try_advisory_xact_lock(54530001) THEN RAISE EXCEPTION 'Another V5.4 migration is in progress'; END IF;
END
$gate$;
\ir attendance-v54-checks.sql
CREATE TABLE app_private.attendance_credentials_v5 (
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
CREATE TABLE app_private.attendance_v53_devices (
 id text PRIMARY KEY CHECK(id ~ '^[0-9a-f-]{36}$'),
 branch_id text NOT NULL,
 label text NOT NULL,
 token_digest text NOT NULL UNIQUE CHECK(token_digest ~ '^[0-9a-f]{64}$'),
 expires_at timestamptz NOT NULL,
 revoked boolean NOT NULL DEFAULT false,
 window_start timestamptz,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 30)
);
CREATE TABLE app_private.attendance_v53_qr (
 employee_id text PRIMARY KEY REFERENCES app_private.attendance_credentials_v5(employee_id) ON DELETE CASCADE,
 branch_id text NOT NULL,
 digest text NOT NULL UNIQUE CHECK(digest ~ '^[0-9a-f]{64}$')
);
CREATE TABLE app_private.attendance_v53_receipts (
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
-- Refuse inherited default ACL direct grants to roles other than the new owner.
-- Existing schemas, grants, RLS and payroll records are untouched.
DO $acl$
DECLARE t text; target_rel regclass;
BEGIN
 FOREACH t IN ARRAY ARRAY['attendance_credentials_v5','attendance_v53_devices','attendance_v53_qr','attendance_v53_receipts'] LOOP
  target_rel:=to_regclass(format('app_private.%I',t));
  IF NOT EXISTS(SELECT 1 FROM pg_class WHERE pg_class.oid=target_rel AND relowner=(SELECT r.oid FROM pg_roles r WHERE r.rolname=current_user)) THEN
   RAISE EXCEPTION 'Unexpected owner for %',t;
  END IF;
  IF EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid=target_rel AND a.grantee<>c.relowner) THEN
   RAISE EXCEPTION 'Unexpected default privilege on %; entire migration rolled back',t;
  END IF;
  IF NOT has_table_privilege(current_user,target_rel,'SELECT') OR NOT has_table_privilege(current_user,target_rel,'INSERT') OR NOT has_table_privilege(current_user,target_rel,'UPDATE') OR NOT has_table_privilege(current_user,target_rel,'DELETE') THEN
   RAISE EXCEPTION 'Backend missing new table privileges for %',t;
  END IF;
 END LOOP;
END
$acl$;
COMMIT;
\echo 'V5.4 private tables committed. New attendance switches must remain disabled.'
