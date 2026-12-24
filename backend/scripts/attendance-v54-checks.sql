-- Shared read-only catalog checks; called within a transaction by the two entrypoints.
-- Explicit expected database AND backend role, supplied by an authorized operator.
SELECT set_config('hasani.v54.expected_database', :'expected_database', true),
       set_config('hasani.v54.expected_role', :'expected_role', true);
DO $guard$
DECLARE t text; col text; rel regclass; entry record;
BEGIN
 IF current_database() <> current_setting('hasani.v54.expected_database') OR current_user <> current_setting('hasani.v54.expected_role') THEN
  RAISE EXCEPTION 'V5.4 target database or effective role mismatch';
 END IF;
 IF (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) THEN
  RAISE EXCEPTION 'V5.4 must run as the authorized backend role, not a superuser';
 END IF;
 IF to_regnamespace('app_private') IS NULL THEN
  RAISE EXCEPTION 'Existing app_private schema not found; stop, do not create it implicitly';
 END IF;
 IF NOT has_schema_privilege(current_user,'app_private','USAGE') OR NOT has_schema_privilege(current_user,'app_private','CREATE') OR NOT has_schema_privilege(current_user,'public','USAGE') THEN
  RAISE EXCEPTION 'Backend role lacks required schema privileges';
 END IF;
 IF EXISTS (SELECT 1 FROM pg_namespace n CROSS JOIN LATERAL aclexplode(coalesce(n.nspacl,acldefault('n',n.nspowner))) a WHERE n.nspname='app_private' AND a.grantee=0) THEN
  RAISE EXCEPTION 'app_private grants privileges to PUBLIC; security review required';
 END IF;
 -- No overwrite, repair, or implicit accommodation of partial migrations.
 FOREACH t IN ARRAY ARRAY['attendance_credentials_v5','attendance_v53_devices','attendance_v53_qr','attendance_v53_receipts'] LOOP
  IF to_regclass(format('app_private.%I',t)) IS NOT NULL THEN
   RAISE EXCEPTION 'Existing V5 object % requires review; no migration performed',t;
  END IF;
 END LOOP;
 FOR entry IN SELECT * FROM (VALUES
   ('employees',ARRAY['employee_id','branch_id','is_active','name']),
   ('branches',ARRAY['id','is_active']),
   ('attendance',ARRAY['employee_id','branch_id','attendance_date','check_in','check_out','morning_in','morning_out','afternoon_in','afternoon_out','overtime_in','overtime_out','status','is_submitted']),
   ('daily_rosters',ARRAY['employee_id','roster_date','branch_id','shift_start','shift_end','break_minutes','assignment_type']),
   ('monthly_rosters',ARRAY['employee_id','roster_year','roster_month','week_number','branch_id','shift_start','shift_end','break_minutes'])
 ) AS x(name,cols) LOOP
  rel:=to_regclass(format('public.%I',entry.name));
  IF rel IS NULL THEN RAISE EXCEPTION 'Required payroll relation % is missing',entry.name; END IF;
  IF NOT has_table_privilege(current_user,rel,'SELECT') THEN RAISE EXCEPTION 'Backend SELECT permission missing for %',entry.name; END IF;
  FOREACH col IN ARRAY entry.cols LOOP
   IF NOT EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=rel AND attname=col AND attnum>0 AND NOT attisdropped) THEN
    RAISE EXCEPTION 'Required payroll column %.% missing',entry.name,col;
   END IF;
  END LOOP;
 END LOOP;
 IF NOT has_table_privilege(current_user,'public.employees','UPDATE') OR NOT has_table_privilege(current_user,'public.branches','UPDATE') THEN
  RAISE EXCEPTION 'Backend lacks payroll row-lock permissions; DBA must review existing grants';
 END IF;
 IF NOT has_table_privilege(current_user,'public.attendance','INSERT') OR NOT has_table_privilege(current_user,'public.attendance','UPDATE') THEN
  RAISE EXCEPTION 'Backend lacks existing attendance write permissions; DBA must review, do not grant automatically';
 END IF;
 -- Existing ON CONFLICT(employee_id,attendance_date) needs a unique, valid, non-partial, non-expression index.
 IF NOT EXISTS(
  SELECT 1 FROM pg_index i
  WHERE i.indrelid='public.attendance'::regclass AND i.indisunique AND i.indisvalid AND i.indisready AND i.indimmediate
    AND i.indpred IS NULL AND i.indexprs IS NULL AND i.indnkeyatts=2
    AND (SELECT array_agg(a.attname::text ORDER BY a.attname::text) FROM unnest(i.indkey) WITH ORDINALITY k(attnum,ord)
      JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=k.attnum WHERE k.ord<=i.indnkeyatts)=ARRAY['attendance_date','employee_id']
 ) THEN RAISE EXCEPTION 'Required unique attendance(employee_id,attendance_date) index missing'; END IF;
END
$guard$;
-- Redacted catalog metadata only; no employee or credential rows are read.
SELECT current_database() AS verified_database,current_user AS effective_role,session_user AS login_role,
       current_setting('server_version') AS server_version,
       'CATALOG CHECKS PASSED' AS result;
SELECT r.rolname AS role_with_owner_access,r.rolcanlogin AS can_login
FROM pg_roles r WHERE pg_has_role(r.oid,current_user,'MEMBER') ORDER BY r.rolname;
-- Report additional app_private access for human review; no grants changed.
SELECT r.rolname,has_schema_privilege(r.oid,'app_private','USAGE') AS schema_usage,
       has_schema_privilege(r.oid,'app_private','CREATE') AS schema_create
FROM pg_roles r WHERE r.rolcanlogin AND (has_schema_privilege(r.oid,'app_private','USAGE') OR has_schema_privilege(r.oid,'app_private','CREATE'))
ORDER BY r.rolname;
