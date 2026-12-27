\set ON_ERROR_STOP on
-- MANUAL ONLY. Back up and rehearse against a disposable branch first.
BEGIN;
SET LOCAL statement_timeout='30s';
SET LOCAL lock_timeout='5s';
SELECT set_config('hasani.v63.approval', :'approval',true),
       set_config('hasani.v63.backup_ref', :'backup_ref',true),
       set_config('hasani.v63.expected_database', :'expected_database',true),
       set_config('hasani.v63.expected_role', :'expected_role',true);
DO $guard$
BEGIN
 IF current_setting('hasani.v63.approval') <> 'V63-MIGRATION-APPROVED' OR length(trim(current_setting('hasani.v63.backup_ref'))) < 8 THEN
  RAISE EXCEPTION 'Explicit V6.3 migration approval and backup reference required';
 END IF;
 IF current_database()<>current_setting('hasani.v63.expected_database') OR current_user<>current_setting('hasani.v63.expected_role') OR
     (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) THEN RAISE EXCEPTION 'Wrong database or backend role'; END IF;
 IF NOT pg_try_advisory_xact_lock(63530001) THEN RAISE EXCEPTION 'Concurrent V6.3 operation'; END IF;
 IF to_regnamespace('app_private') IS NULL OR (NOT has_schema_privilege(current_user,'app_private','USAGE') OR NOT has_schema_privilege(current_user,'app_private','CREATE')) THEN RAISE EXCEPTION 'Existing private schema and privileges required'; END IF;
 IF EXISTS(SELECT 1 FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a WHERE n.nspname='app_private' AND a.grantee=0) THEN RAISE EXCEPTION 'Private schema grants PUBLIC privileges'; END IF;
 IF to_regclass('app_private.attendance_pilot_v63_receipts') IS NOT NULL THEN RAISE EXCEPTION 'V6.3 receipt object already exists; stop'; END IF;
 IF to_regclass('public.attendance') IS NULL OR to_regclass('public.employees') IS NULL OR to_regclass('public.branches') IS NULL THEN RAISE EXCEPTION 'Required payroll relations missing'; END IF;
 IF NOT has_table_privilege(current_user,'public.attendance','SELECT') OR NOT has_table_privilege(current_user,'public.attendance','INSERT') OR NOT has_table_privilege(current_user,'public.attendance','UPDATE') OR NOT has_table_privilege(current_user,'public.employees','SELECT') OR NOT has_table_privilege(current_user,'public.employees','UPDATE') OR NOT has_table_privilege(current_user,'public.branches','SELECT') OR NOT has_table_privilege(current_user,'public.branches','UPDATE') THEN RAISE EXCEPTION 'Existing payroll permissions missing'; END IF;
 IF NOT EXISTS (
  SELECT 1 FROM pg_index i WHERE i.indrelid='public.attendance'::regclass AND i.indisunique AND i.indisvalid AND i.indisready AND i.indimmediate AND i.indpred IS NULL AND i.indexprs IS NULL AND i.indnkeyatts=2
    AND (SELECT array_agg(a.attname::text ORDER BY a.attname::text) FROM unnest(i.indkey) WITH ORDINALITY k(attnum,ord)
      JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE k.ord<=i.indnkeyatts)=ARRAY['attendance_date','employee_id']
 ) THEN RAISE EXCEPTION 'Required unique attendance index missing'; END IF;
END $guard$;
CREATE TABLE app_private.attendance_pilot_v63_receipts (
 grant_id text PRIMARY KEY CHECK (grant_id ~ '^[A-Za-z0-9_-]{32}$'),
 proof_hash text NOT NULL CHECK(proof_hash ~ '^[0-9a-f]{64}$'),
 employee_id text NOT NULL CHECK(employee_id='HED2073'),
 branch_id text NOT NULL CHECK(length(branch_id)>0),
 device_key text NOT NULL CHECK(device_key ~ '^[0-9a-f]{64}$'),
 attendance_date date NOT NULL,
 action text NOT NULL CHECK(action IN ('MAIN IN','MAIN OUT','MORNING IN','MORNING OUT','AFTERNOON IN','AFTERNOON OUT','EVENING IN','EVENING OUT')),
 capture_ms bigint NOT NULL CHECK(capture_ms>0),
 saved_time text NOT NULL CHECK(saved_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]:[0-5][0-9]$'),
 outcome text NOT NULL CHECK(outcome IN ('COMMITTED','REVIEWED')),
 recorded_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON app_private.attendance_pilot_v63_receipts FROM PUBLIC;
DO $acl$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_roles r ON r.oid=c.relowner WHERE c.oid='app_private.attendance_pilot_v63_receipts'::regclass AND r.rolname=current_user) THEN RAISE EXCEPTION 'Unexpected receipt owner'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid='app_private.attendance_pilot_v63_receipts'::regclass AND a.grantee<>c.relowner) THEN RAISE EXCEPTION 'Unexpected receipt privileges; rolling back'; END IF;
END $acl$;
COMMIT;
\echo 'V6.3 receipt ledger committed. Keep ATTENDANCE_PILOT_QUEUE_V63_ENABLED disabled until deployment verification.'
