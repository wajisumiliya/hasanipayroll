\set ON_ERROR_STOP on
BEGIN READ ONLY;
SET LOCAL statement_timeout='15s';
SELECT set_config('hasani.v63.expected_database', :'expected_database',true),
       set_config('hasani.v63.expected_role', :'expected_role',true);
DO $verify$
BEGIN
 IF current_database()<>current_setting('hasani.v63.expected_database') OR current_user<>current_setting('hasani.v63.expected_role') THEN RAISE EXCEPTION 'Wrong target'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class c JOIN pg_roles r ON r.oid=c.relowner WHERE c.oid='app_private.attendance_pilot_v63_receipts'::regclass AND r.rolname=current_user) THEN RAISE EXCEPTION 'Unexpected receipt owner'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid='app_private.attendance_pilot_v63_receipts'::regclass AND a.grantee<>c.relowner) THEN RAISE EXCEPTION 'Unexpected receipt privileges'; END IF;
END $verify$;
SELECT outcome,count(*) FROM app_private.attendance_pilot_v63_receipts GROUP BY outcome;
ROLLBACK;
