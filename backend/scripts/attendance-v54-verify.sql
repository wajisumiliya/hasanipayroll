\set ON_ERROR_STOP on
BEGIN READ ONLY;
SET LOCAL statement_timeout='15s';
SET LOCAL lock_timeout='3s';
SELECT set_config('hasani.v54.expected_database', :'expected_database', true),
       set_config('hasani.v54.expected_role', :'expected_role', true);
DO $verify$
DECLARE t text; target_rel regclass;
BEGIN
 IF current_database()<>current_setting('hasani.v54.expected_database') OR current_user<>current_setting('hasani.v54.expected_role') THEN RAISE EXCEPTION 'Wrong database or role'; END IF;
 FOREACH t IN ARRAY ARRAY['attendance_credentials_v5','attendance_v53_devices','attendance_v53_qr','attendance_v53_receipts'] LOOP
  target_rel:=to_regclass(format('app_private.%I',t));
  IF target_rel IS NULL THEN RAISE EXCEPTION 'Missing private table %',t; END IF;
  IF NOT EXISTS(SELECT 1 FROM pg_class c WHERE c.oid=target_rel AND c.relkind='r' AND c.relowner=(SELECT r.oid FROM pg_roles r WHERE r.rolname=current_user)) THEN RAISE EXCEPTION 'Unexpected table ownership %',t; END IF;
  IF EXISTS(SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid=target_rel AND a.grantee<>c.relowner) THEN RAISE EXCEPTION 'Unexpected direct table grant %',t; END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a WHERE n.nspname='app_private' AND a.grantee=0) THEN RAISE EXCEPTION 'Unexpected public schema grant'; END IF;
END
$verify$;
SELECT 'attendance_credentials_v5' AS private_table,count(*) AS row_count FROM app_private.attendance_credentials_v5
UNION ALL SELECT 'attendance_v53_devices',count(*) FROM app_private.attendance_v53_devices
UNION ALL SELECT 'attendance_v53_qr',count(*) FROM app_private.attendance_v53_qr
UNION ALL SELECT 'attendance_v53_receipts',count(*) FROM app_private.attendance_v53_receipts;
ROLLBACK;
\echo 'Private ownership and direct ACL checks passed. Review effective role membership and confirm live HTTP gates independently.'
