import { readFile } from 'node:fs/promises';

const migrations = [
  '20261201_superadmin',
  '20261201_admin_management',
  '20261201_admin_permissions',
  '20261202_payroll_rules',
];

export async function ensureAdministrationSchema(pool) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Use the same lock as the application schema and the interactive command.
    await client.query("SELECT pg_advisory_xact_lock(hashtext('hasani-application-schema'))");
    await client.query('CREATE SCHEMA IF NOT EXISTS app_private');
    await client.query('REVOKE ALL ON SCHEMA app_private FROM PUBLIC');
    await client.query(`CREATE TABLE IF NOT EXISTS app_private.schema_migrations (
      version text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now()
    )`);

    for (const version of migrations) {
      const applied = await client.query(
        'SELECT 1 FROM app_private.schema_migrations WHERE version=$1', [version],
      );
      if (applied.rowCount) continue;

      const migration = await readFile(new URL(`../migrations/${version}.sql`, import.meta.url), 'utf8');
      // The permissions migration also supports standalone execution.
      await client.query(migration.replace(/^BEGIN;\s*/i, '').replace(/\bCOMMIT;\s*$/i, ''));
      await client.query('INSERT INTO app_private.schema_migrations (version) VALUES ($1)', [version]);
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
