import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ensureApplicationSchema} from '../src/application-schema.js';
import {dropFixtureDatabase} from './fixtures/database-cleanup.js';

const fixture = process.env.BOOTSTRAP_TEST_DATABASE_URL;
test('month-end attendance rolls AL and MC forward without consuming the baseline month twice', {skip: !fixture}, async () => {
  const {default: pg} = await import('pg');
  const url = new URL(fixture);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.equal(url.pathname, '/hasani_bootstrap_test');
  const bootstrap = new pg.Pool({connectionString: url.toString()});
  const database = 'hasani_closed_leave_test';
  await bootstrap.query('CREATE DATABASE hasani_closed_leave_test');
  url.pathname = '/' + database;
  const pool = new pg.Pool({connectionString: url.toString()});
  try {
    await pool.query(await readFile(new URL('./fixtures/neon-schema.sql', import.meta.url), 'utf8'));
    await ensureApplicationSchema(pool);
    await pool.query(`INSERT INTO employees(employee_id,name,branch_id,
      annual_leave_balance,annual_leave_balance_month,
      medical_leave_balance,medical_leave_opening_month) VALUES
      ('E1','Employee','A',2.5,'2026-10-01',18,'2026-10-01'),
      ('E2','No balance','A',NULL,NULL,NULL,NULL);
      INSERT INTO attendance(employee_id,branch_id,attendance_date,status) VALUES
        ('E1','A','2026-10-30','AL'), ('E1','A','2026-10-31','MC'),
        ('E1','A','2026-11-10','AL'), ('E1','A','2026-11-11','MC'),
        ('E1','A','2026-11-12','MC'), ('E1','A','2026-11-13','EL'),
        ('E1','A','2026-12-01','AL');`);
    const balance = async (date, id = 'E1') => (await pool.query(
      'SELECT app_private.closed_month_leave_balances($1,$2::date) AS balance',
      [id,date],
    )).rows[0].balance;
    assert.deepEqual(await balance('2026-11-30'), {
      through_month: '2026-10', entitlement_year: null, annual_taken: 0, medical_taken: 0,
      annual_remaining: 2.5, medical_remaining: 18,
    });
    const november = {
      through_month: '2026-11', entitlement_year: null, annual_taken: 1, medical_taken: 2,
      annual_remaining: 1.5, medical_remaining: 16,
    };
    assert.deepEqual(await balance('2026-12-01'), november);
    assert.deepEqual(await balance('2026-12-06'), november);
    assert.equal((await balance('2026-12-06','E2')).annual_remaining, null);
    await pool.query("UPDATE attendance SET status='Present' WHERE attendance_date='2026-11-12'");
    assert.equal((await balance('2026-12-06')).medical_remaining, 17);
    await pool.query(`UPDATE employees SET joining_date='2025-01-01' WHERE employee_id='E1';
      UPDATE employees SET joining_date='2022-01-01' WHERE employee_id='E2';
      INSERT INTO employees(employee_id,name,branch_id,joining_date,address,
        annual_leave_balance,annual_leave_balance_month,medical_leave_balance,medical_leave_opening_month) VALUES
        ('E3','New','A','2025-01-02','',NULL,NULL,NULL,NULL),
        ('FRN','Foreign','A','2020-01-01','FRN',3,'2026-10-01',4,'2026-10-01');
      INSERT INTO attendance(employee_id,branch_id,attendance_date,status) VALUES
        ('E1','A','2027-01-10','AL'),('E1','A','2027-01-11','MC');`);
    assert.equal((await balance('2026-12-31')).annual_remaining, 1.5);
    for (const [id,annual,medical] of [['E1',12,18],['E2',16,22],['E3',8,14],['FRN',3,4]]) {
      const january = await balance('2027-01-01',id);
      assert.equal(january.annual_remaining,annual,id);
      assert.equal(january.medical_remaining,medical,id);
    }
    const february = await balance('2027-02-01');
    assert.equal(february.annual_remaining,11);
    assert.equal(february.medical_remaining,17);
    await pool.query("UPDATE employees SET annual_leave_balance=1.5,annual_leave_balance_month='2027-01-01' WHERE employee_id='E1'");
    assert.equal((await balance('2027-02-01')).annual_remaining, 1.5);
  } finally {
    await pool.end();
    await dropFixtureDatabase(bootstrap, database);
    await bootstrap.end();
  }
});
