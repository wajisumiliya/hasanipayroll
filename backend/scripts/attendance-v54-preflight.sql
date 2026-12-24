\set ON_ERROR_STOP on
BEGIN READ ONLY;
SET LOCAL statement_timeout='15s';
SET LOCAL lock_timeout='3s';
\ir attendance-v54-checks.sql
ROLLBACK;
\echo 'Read-only catalog checks complete. Backup restore evidence and role review still required; no tables or data changed.'
