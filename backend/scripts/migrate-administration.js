import 'dotenv/config';
import { ensureAdministrationSchema } from '../src/administration-schema.js';
import pg from 'pg';

if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to the Hasani Payroll database.');

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  await ensureAdministrationSchema(pool);
  console.log('Hasani Payroll Super Admin schema is current.');
} catch (error) {
  console.error('Administration migration failed:', error.code ?? 'database error');
  process.exitCode = 1;
} finally {
  await pool.end();
}
