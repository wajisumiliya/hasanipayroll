-- Manual migration only. Do not execute on production before backup and approval.
-- Pilot-only snapshot; no employee biometric data, tokens or payroll mutations.
BEGIN;
CREATE SCHEMA IF NOT EXISTS app_private;
CREATE TABLE IF NOT EXISTS app_private.attendance_v83_pilot_telemetry (
  pilot_id text PRIMARY KEY CHECK (pilot_id = 'HED2073'),
  branch_id text NOT NULL CHECK (length(branch_id) BETWEEN 1 AND 128),
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  apk_version text NOT NULL CHECK (length(apk_version) BETWEEN 1 AND 64),
  local_pending integer NOT NULL CHECK (local_pending BETWEEN 0 AND 1),
  scanner_health text NOT NULL DEFAULT 'UNKNOWN' CHECK (scanner_health = 'UNKNOWN')
);
REVOKE ALL ON TABLE app_private.attendance_v83_pilot_telemetry FROM PUBLIC;
COMMIT;
-- Verify owner and runtime role grants separately before enabling writes.
-- A snapshot is self-reported, not evidence of a committed payroll receipt.
