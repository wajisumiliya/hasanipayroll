#!/usr/bin/env bash
set -euo pipefail
# Disposable CI DB only. Never accepts a production URL.
export PGHOST=127.0.0.1 PGPORT=5432 PGDATABASE=hasani_v63_ci PGUSER=postgres
export PGPASSWORD="${V63_CI_DB_PASSWORD:?Disposable runner DB password required}"
: "${V63_CI_APP_PASSWORD:?Disposable runner app password required}"
sql(){ psql -w -X -v ON_ERROR_STOP=1 "$@"; }
app(){ PGUSER=v63_app PGPASSWORD="$V63_CI_APP_PASSWORD" psql -w -X -v ON_ERROR_STOP=1 "$@"; }
sql -v app_password="$V63_CI_APP_PASSWORD" <<'SQL'
CREATE ROLE v63_app LOGIN PASSWORD :'app_password';
CREATE ROLE v63_outsider NOLOGIN;
GRANT USAGE,CREATE ON SCHEMA public TO v63_app;
CREATE SCHEMA app_private AUTHORIZATION v63_app;
SET ROLE v63_app;
CREATE TABLE public.employees(employee_id text PRIMARY KEY, branch_id text, is_active boolean, name text);
CREATE TABLE public.branches(id text PRIMARY KEY, is_active boolean);
CREATE TABLE public.attendance(employee_id text, branch_id text, attendance_date date, check_in time, status text, is_submitted boolean, UNIQUE(employee_id,attendance_date));
INSERT INTO public.branches VALUES('TEST-B',true);
INSERT INTO public.employees VALUES('SYNTHETIC','TEST-B',true,'Test');
INSERT INTO public.attendance VALUES('SYNTHETIC','TEST-B','2026-01-01','08:00','Present',false);
RESET ROLE;
SQL
before="$(sql -Atc "SELECT md5((SELECT jsonb_agg(to_jsonb(a))::text FROM public.attendance a)||(SELECT jsonb_agg(to_jsonb(e))::text FROM public.employees e)||(SELECT jsonb_agg(to_jsonb(b))::text FROM public.branches b));")"
schema="$(pg_dump --schema-only --schema=public --no-owner --no-privileges | sed '/^\\restrict /d;/^\\unrestrict /d' | sha256sum)"
dump="$(mktemp)"; trap 'rm -f "$dump"' EXIT
pg_dump -Fc -f "$dump"
pg_restore --list "$dump" >/dev/null
opts=(-v expected_database=hasani_v63_ci -v expected_role=v63_app -v approval=V63-MIGRATION-APPROVED -v backup_ref=CI_DISPOSABLE_BACKUP)
mig=backend/scripts/attendance-v63-migrate.sql
verify=backend/scripts/attendance-v63-verify.sql
none(){ test "$(sql -Atc "SELECT to_regclass('app_private.attendance_pilot_v63_receipts') IS NULL")" = t; }
must_fail(){ if "$@"; then echo 'Unexpected success'; exit 1; fi; none; }
must_fail app "${opts[@]}" -v approval=NO -f "$mig"
must_fail app "${opts[@]}" -v expected_database=wrong -f "$mig"
sql -c 'ALTER DEFAULT PRIVILEGES FOR ROLE v63_app IN SCHEMA app_private GRANT SELECT ON TABLES TO v63_outsider;'
must_fail app "${opts[@]}" -f "$mig"
sql -c 'ALTER DEFAULT PRIVILEGES FOR ROLE v63_app IN SCHEMA app_private REVOKE SELECT ON TABLES FROM v63_outsider;'
app "${opts[@]}" -f "$mig"
app "${opts[@]}" -f "$verify"
test "$(sql -Atc "SELECT has_table_privilege('v63_outsider','app_private.attendance_pilot_v63_receipts','SELECT')")" = f
test "$(sql -Atc "SELECT count(*) FROM app_private.attendance_pilot_v63_receipts")" = 0
if app "${opts[@]}" -f "$mig"; then echo 'Duplicate migration accepted'; exit 1; fi
test "$(sql -Atc "SELECT md5((SELECT jsonb_agg(to_jsonb(a))::text FROM public.attendance a)||(SELECT jsonb_agg(to_jsonb(e))::text FROM public.employees e)||(SELECT jsonb_agg(to_jsonb(b))::text FROM public.branches b));")" = "$before"
test "$(pg_dump --schema-only --schema=public --no-owner --no-privileges | sed '/^\\restrict /d;/^\\unrestrict /d' | sha256sum)" = "$schema"
# Receipt atomicity and uniqueness are exercised against PostgreSQL.
app <<'SQL'
BEGIN;
INSERT INTO app_private.attendance_pilot_v63_receipts(grant_id,proof_hash,employee_id,branch_id,device_key,attendance_date,action,capture_ms,saved_time,outcome)
 VALUES(repeat('a',32),repeat('b',64),'HED2073','TEST-B',repeat('c',64),'2026-01-01','MAIN IN',1,'08:00:00','COMMITTED');
ROLLBACK;
SQL
test "$(sql -Atc 'SELECT count(*) FROM app_private.attendance_pilot_v63_receipts')" = 0
app <<'SQL'
INSERT INTO app_private.attendance_pilot_v63_receipts(grant_id,proof_hash,employee_id,branch_id,device_key,attendance_date,action,capture_ms,saved_time,outcome)
 VALUES(repeat('a',32),repeat('b',64),'HED2073','TEST-B',repeat('c',64),'2026-01-01','MAIN IN',1,'08:00:00','REVIEWED');
SQL
if app -c "INSERT INTO app_private.attendance_pilot_v63_receipts SELECT * FROM app_private.attendance_pilot_v63_receipts"; then echo 'Duplicate receipt accepted';exit 1;fi
echo 'V6.3 migration, ACL, rollback, unique receipt and unchanged public data/schema passed.'

# V6.5.1 extends only the private receipt constraints.
flex=backend/scripts/attendance-v651-migrate.sql
flexopts=(-v expected_database=hasani_v63_ci -v expected_role=v63_app -v approval=V651-MIGRATION-APPROVED -v backup_ref=CI_DISPOSABLE_BACKUP)
if app "${flexopts[@]}" -v approval=NO -f "$flex"; then echo 'Missing approval accepted'; exit 1; fi
app "${flexopts[@]}" -f "$flex"
if app "${flexopts[@]}" -f "$flex"; then echo 'Duplicate flexible migration accepted'; exit 1; fi
test "$(sql -Atc 'SELECT count(*) FROM app_private.attendance_pilot_v63_receipts')" = 1
app -c "INSERT INTO app_private.attendance_pilot_v63_receipts(grant_id,proof_hash,employee_id,branch_id,device_key,attendance_date,action,capture_ms,saved_time,outcome) VALUES(repeat('d',32),repeat('b',64),'HED2073','TEST-B',repeat('c',64),'2026-01-01','PENDING REVIEW',2,'13:00:00','PENDING_REVIEW')"
if app -c "UPDATE app_private.attendance_pilot_v63_receipts SET outcome='COMMITTED' WHERE action='PENDING REVIEW'"; then echo 'Review event can be marked committed'; exit 1; fi
if app -c "UPDATE app_private.attendance_pilot_v63_receipts SET outcome='PENDING_REVIEW' WHERE action='MAIN IN'"; then echo 'Ordinary event accepted review-only outcome'; exit 1; fi
test "$(sql -Atc "SELECT has_table_privilege('v63_outsider','app_private.attendance_pilot_v63_receipts','SELECT')")" = f
test "$(sql -Atc "SELECT md5((SELECT jsonb_agg(to_jsonb(a))::text FROM public.attendance a)||(SELECT jsonb_agg(to_jsonb(e))::text FROM public.employees e)||(SELECT jsonb_agg(to_jsonb(b))::text FROM public.branches b));")" = "$before"
test "$(pg_dump --schema-only --schema=public --no-owner --no-privileges | sed '/^\\restrict /d;/^\\unrestrict /d' | sha256sum)" = "$schema"
echo 'V6.5.1 review constraints, unchanged payroll data/schema and ACL passed.'
