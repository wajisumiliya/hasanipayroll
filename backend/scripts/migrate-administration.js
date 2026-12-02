import 'dotenv/config';
import { readFile } from 'node:fs/promises';
import pg from 'pg';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to the Hasani Payroll database.');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  for (const file of ['20261201_superadmin.sql', '20261201_admin_management.sql', '20261201_admin_permissions.sql', '20261202_payroll_rules.sql']) {
    const migration = await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8');
    await pool.query(migration);
  }
  console.log('Hasani Payroll Super Admin schema is current.');
} catch (error) {
  console.error('Administration migration failed:', error.code ?? 'database error');
  process.exitCode = 1;
} finally {
  await pool.end();
}
