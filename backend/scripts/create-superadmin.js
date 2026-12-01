import 'dotenv/config';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import bcrypt from 'bcryptjs';
import pg from 'pg';

if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Run this command in an interactive terminal.');
if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL to the Hasani Payroll database.');

let muted = false;
const output = new Writable({
  write(chunk, encoding, done) {
    if (!muted) process.stdout.write(chunk, encoding);
    done();
  },
});
const prompt = createInterface({input: process.stdin, output, terminal: true});
prompt.on('SIGINT', () => process.exit(130));
const pool = new pg.Pool({connectionString: process.env.DATABASE_URL});
try {
  const username = (await prompt.question('Super Admin username: ')).trim().toLowerCase();
  const email = (await prompt.question('Super Admin email: ')).trim().toLowerCase();
  if (['admin','adminloc','adminfrn','hbreq','account'].includes(username) ||
      !/^[a-z][a-z0-9_.-]{3,39}$/.test(username) || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Enter a valid username and email.');
  }
  async function passwordPrompt(label) {
    process.stdout.write(label);
    muted = true;
    try {
      return await prompt.question('');
    } finally {
      muted = false;
      process.stdout.write('\n');
    }
  }
  const password = await passwordPrompt('Super Admin password: ');
  const confirmation = await passwordPrompt('Repeat password: ');
  if (password !== confirmation || password.length < 16 || Buffer.byteLength(password) > 72) {
    throw new Error('Passwords must match and contain at least 16 characters and at most 72 bytes.');
  }
  const passwordHash = await bcrypt.hash(password, 12);
  const result = await pool.query(
    `INSERT INTO public.app_user (
       username, email, role, display_name, "passwordHash", first_login,
       must_change_password, password_changed_at, is_super_admin
     )
     SELECT $1, $2, 'admin', $1, $3, FALSE, FALSE, NOW(), TRUE
     WHERE NOT EXISTS (
       SELECT 1 FROM public.app_user
       WHERE is_super_admin OR lower(trim(username)) = ANY($4::text[])
         OR lower(trim(email)) = ANY($4::text[])
         OR lower(trim(employee_id)) = ANY($4::text[])
     )
     ON CONFLICT DO NOTHING`,
    [username, email, passwordHash, [username, email]],
  );
  if (result.rowCount !== 1) {
    throw new Error('A Super Admin already exists or that login is registered.');
  }
  console.log('Initial Hasani Payroll Super Admin created.');
} catch (error) {
  if (error.code === '42703') {
    console.error('Run npm run db:migrate-administration first.');
  } else {
    console.error(error.code ? 'Super Admin setup failed: ' + error.code : error.message);
  }
  process.exitCode = 1;
} finally {
  prompt.close();
  await pool.end();
}
