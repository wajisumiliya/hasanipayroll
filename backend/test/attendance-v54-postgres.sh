#!/usr/bin/env bash
set -euo pipefail
# These host/database credentials are disposable CI fixtures, never production.
export PGHOST=127.0.0.1 PGPORT=5432 PGDATABASE=hasani_v54_ci PGUSER=postgres PGPASSWORD=ci-only-password
sql() { psql -X -v ON_ERROR_STOP=1 "$@"; }
app() { PGUSER=v54_app PGPASSWORD=ci-app-password psql -X -v ON_ERROR_STOP=1 "$@"; }
sql <<'SQL'
CREATE ROLE v54_app LOGIN PASSWORD 'ci-app-password';
CREATE ROLE v54_outsider LOGIN PASSWORD 'ci-outsider-password';
GRANT CONNECT ON DATABASE hasani_v54_ci TO v54_app;
GRANT USAGE,CREATE ON SCHEMA public TO v54_app;
CREATE SCHEMA app_private AUTHORIZATION v54_app;
SET ROLE v54_app;
CREATE TABLE public.branches (id text PRIMARY KEY,is_active boolean NOT NULL);
CREATE TABLE public.employees (employee_id text PRIMARY KEY,branch_id text REFERENCES public.branches(id),is_active boolean,name text);
CREATE TABLE public.attendance (employee_id text REFERENCES public.employees(employee_id),branch_id text,attendance_date date,check_in time,check_out time,morning_in time,morning_out time,afternoon_in time,afternoon_out time,overtime_in time,overtime_out time,status text,is_submitted boolean, UNIQUE(employee_id,attendance_date));
CREATE TABLE public.daily_rosters(employee_id text,roster_date date,branch_id text,shift_start time,shift_end time,break_minutes int,assignment_type text);
CREATE TABLE public.monthly_rosters(employee_id text,roster_year int,roster_month int,week_number int,branch_id text,shift_start time,shift_end time,break_minutes int);
INSERT INTO public.branches VALUES('TEST-B',true);
INSERT INTO public.employees VALUES('TEST-E','TEST-B',true,'Synthetic Employee');
INSERT INTO public.attendance(employee_id,branch_id,attendance_date,check_in,status,is_submitted) VALUES('TEST-E','TEST-B','2026-01-01','08:00','present',false);
INSERT INTO public.daily_rosters VALUES('TEST-E','2026-01-01','TEST-B','08:00','20:00',90,'WORKING');
INSERT INTO public.monthly_rosters VALUES('TEST-E',2026,1,1,'TEST-B','08:00','20:00',90);
RESET ROLE;
CREATE DATABASE hasani_v54_restore;
SQL
fingerprint() {
 PGDATABASE="$1" sql -Atc "SELECT md5((SELECT jsonb_agg(to_jsonb(t) ORDER BY id)::text FROM public.branches t)||(SELECT jsonb_agg(to_jsonb(t) ORDER BY employee_id)::text FROM public.employees t)||(SELECT jsonb_agg(to_jsonb(t) ORDER BY employee_id,attendance_date)::text FROM public.attendance t)||(SELECT jsonb_agg(to_jsonb(t) ORDER BY employee_id,roster_date)::text FROM public.daily_rosters t)||(SELECT jsonb_agg(to_jsonb(t) ORDER BY employee_id,roster_year,roster_month,week_number)::text FROM public.monthly_rosters t));"
}
schema_fingerprint() { pg_dump --schema-only --schema=public --no-owner --no-privileges | sed '/^\\restrict /d;/^\\unrestrict /d' | sha256sum | cut -d' ' -f1; }
before="$(fingerprint hasani_v54_ci)"
before_schema="$(schema_fingerprint)"
dump="$(mktemp)"
trap 'rm -f "$dump"' EXIT
pg_dump -Fc -f "$dump"
pg_restore --list "$dump" >/dev/null
pg_restore --exit-on-error --dbname=hasani_v54_restore "$dump"
test "$(fingerprint hasani_v54_restore)" = "$before"
echo 'Disposable backup restore and payroll row fingerprint passed.'
opts=(-v expected_database=hasani_v54_ci -v expected_role=v54_app)
approved=(-v approval=V54-MIGRATION-APPROVED -v backup_ref=CI_RESTORED_DUMP)
pre=backend/scripts/attendance-v54-preflight.sql
mig=backend/scripts/attendance-v54-migrate.sql
verify=backend/scripts/attendance-v54-verify.sql
none_created(){ test "$(sql -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='app_private' AND tablename LIKE 'attendance_%'")" = 0; }
must_fail(){ if "$@"; then echo "Unexpected success"; exit 1; fi; none_created; }
app "${opts[@]}" -f "$pre"
none_created
must_fail app -v expected_database=wrong -v expected_role=v54_app -f "$pre"
must_fail app -v expected_database=hasani_v54_ci -v expected_role=wrong -f "$pre"
must_fail app "${opts[@]}" -v approval=NO -v backup_ref=CI_RESTORED_DUMP -f "$mig"
must_fail app "${opts[@]}" -v approval=V54-MIGRATION-APPROVED -v backup_ref=x -f "$mig"
must_fail env PGUSER=v54_outsider PGPASSWORD=ci-outsider-password psql -X -v ON_ERROR_STOP=1 -v expected_database=hasani_v54_ci -v expected_role=v54_outsider -f "$pre"
# Default privileges must fail atomically, not silently leak credential access.
sql -c 'ALTER DEFAULT PRIVILEGES FOR ROLE v54_app IN SCHEMA app_private GRANT SELECT ON TABLES TO v54_outsider;'
must_fail app "${opts[@]}" "${approved[@]}" -f "$mig"
sql -c 'ALTER DEFAULT PRIVILEGES FOR ROLE v54_app IN SCHEMA app_private REVOKE SELECT ON TABLES FROM v54_outsider;'
app "${opts[@]}" "${approved[@]}" -f "$mig"
app "${opts[@]}" -f "$verify"
test "$(sql -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='app_private' AND tablename LIKE 'attendance_%'")" = 4
test "$(sql -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='app_private' AND has_table_privilege('v54_outsider',format('%I.%I',schemaname,tablename),'SELECT')")" = 0
test "$(fingerprint hasani_v54_ci)" = "$before"
test "$(schema_fingerprint)" = "$before_schema"
if app "${opts[@]}" "${approved[@]}" -f "$mig"; then echo 'Unexpected duplicate migration success'; exit 1; fi
test "$(sql -Atc "SELECT count(*) FROM pg_tables WHERE schemaname='app_private' AND tablename LIKE 'attendance_%'")" = 4
echo 'V5.4 PostgreSQL fixture migration, rollback, duplicate guard, ACL and unchanged payroll data/schema passed.'
