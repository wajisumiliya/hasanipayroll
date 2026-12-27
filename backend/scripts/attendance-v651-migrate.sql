\set ON_ERROR_STOP on
-- Manual only. Rehearse on an isolated backup branch, then obtain approval.
BEGIN;
SET LOCAL statement_timeout='30s';
SET LOCAL lock_timeout='5s';
SELECT set_config('hasani.v651.approval', :'approval',true),
       set_config('hasani.v651.backup_ref', :'backup_ref',true),
       set_config('hasani.v651.expected_database', :'expected_database',true),
       set_config('hasani.v651.expected_role', :'expected_role',true);
DO $guard$
BEGIN
 IF current_setting('hasani.v651.approval') <> 'V651-MIGRATION-APPROVED' OR length(trim(current_setting('hasani.v651.backup_ref'))) < 8 THEN RAISE EXCEPTION 'Explicit V6.5.1 migration approval and backup reference required'; END IF;
 IF current_database()<>current_setting('hasani.v651.expected_database') OR current_user<>current_setting('hasani.v651.expected_role') OR (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) THEN RAISE EXCEPTION 'Wrong database or backend role'; END IF;
 IF NOT pg_try_advisory_xact_lock(63530001) THEN RAISE EXCEPTION 'Concurrent attendance operation'; END IF;
 IF to_regclass('app_private.attendance_pilot_v63_receipts') IS NULL THEN RAISE EXCEPTION 'Existing V6.3 ledger required'; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_class c JOIN pg_roles r ON r.oid=c.relowner WHERE c.oid='app_private.attendance_pilot_v63_receipts'::regclass AND r.rolname=current_user) THEN RAISE EXCEPTION 'Unexpected receipt owner'; END IF;
 IF EXISTS (SELECT 1 FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) a WHERE c.oid='app_private.attendance_pilot_v63_receipts'::regclass AND a.grantee<>c.relowner) THEN RAISE EXCEPTION 'Unexpected receipt privileges'; END IF;
 IF (SELECT count(*) FROM pg_constraint WHERE conrelid='app_private.attendance_pilot_v63_receipts'::regclass AND convalidated AND conname IN ('attendance_pilot_v63_receipts_action_check','attendance_pilot_v63_receipts_outcome_check'))<>2 THEN RAISE EXCEPTION 'Unexpected ledger constraints or migration already applied'; END IF;
END $guard$;
ALTER TABLE app_private.attendance_pilot_v63_receipts
 DROP CONSTRAINT attendance_pilot_v63_receipts_action_check,
 DROP CONSTRAINT attendance_pilot_v63_receipts_outcome_check,
 ADD CONSTRAINT v651_action_check CHECK(action IN ('MAIN IN','MAIN OUT','MORNING IN','MORNING OUT','AFTERNOON IN','AFTERNOON OUT','EVENING IN','EVENING OUT','PENDING REVIEW')),
 ADD CONSTRAINT v651_outcome_check CHECK((action='PENDING REVIEW' AND outcome IN ('PENDING_REVIEW','REVIEWED')) OR (action<>'PENDING REVIEW' AND outcome IN ('COMMITTED','REVIEWED')));
COMMIT;
\echo 'V6.5.1 ledger constraints committed. Keep ATTENDANCE_PILOT_FLEX_V651_ENABLED disabled until verification.'
