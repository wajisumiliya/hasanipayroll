import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {ensureApplicationSchema} from '../src/application-schema.js';
import {dropFixtureDatabase} from './fixtures/database-cleanup.js';

const fixture = process.env.BOOTSTRAP_TEST_DATABASE_URL;

test('employee status dates and overdue vacation confirmations are enforced', {skip: !fixture}, async () => {
  const {default: pg} = await import('pg');
  const url = new URL(fixture);
  assert.ok(['localhost', '127.0.0.1'].includes(url.hostname));
  assert.equal(url.pathname, '/hasani_bootstrap_test');
  const bootstrap = new pg.Pool({connectionString: url.toString()});
  const database = 'hasani_employee_dates_test';
  await bootstrap.query('CREATE DATABASE hasani_employee_dates_test');
  url.pathname = '/' + database;
  const pool = new pg.Pool({connectionString: url.toString()});
  try {
    await pool.query(await readFile(new URL('./fixtures/neon-schema.sql', import.meta.url), 'utf8'));
    await pool.query(`INSERT INTO branches(id,name) VALUES ('A','A');
      INSERT INTO employees(employee_id,name,branch_id,employment_status,is_active)
      VALUES ('E1','Test Employee','A','active',true),
             ('E2','Legacy Employee','A','resigned',false);`);
    await ensureApplicationSchema(pool);

    await assert.rejects(pool.query(`UPDATE employees SET employment_status='resigned'
      WHERE employee_id='E1'`), /Resignation date is required/);
    await pool.query(`UPDATE employees SET employment_status='resigned',
      resignation_date='2026-11-30' WHERE employee_id='E1'`);
    await pool.query("UPDATE employees SET name='Legacy record' WHERE employee_id='E2'");
    await assert.rejects(pool.query(`UPDATE employees SET employment_status='vacation'
      WHERE employee_id='E1'`), /Vacation requires start and end dates/);
    await assert.rejects(pool.query(`UPDATE employees SET employment_status='vacation',
      vacation_start_date='2026-11-30', vacation_end_date='2026-11-28' WHERE employee_id='E1'`),
    /Vacation requires start and end dates/);
    await pool.query(`UPDATE employees SET employment_status='vacation', is_active=true,
      vacation_start_date=current_date-14, vacation_end_date=current_date-5
      WHERE employee_id='E1'`);
    await assert.rejects(pool.query(`UPDATE employees SET employment_status='active'
      WHERE employee_id='E1'`), /Confirm the arrival date/);
    await assert.rejects(pool.query(`UPDATE employees SET vacation_arrival_date=current_date-1
      WHERE employee_id='E1'`), /Arrival confirmation requires a follow-up note/);
    await pool.query(`UPDATE employees SET vacation_follow_up='Confirmed by phone'
      WHERE employee_id='E1'`);
    const result = await pool.query(`UPDATE employees SET employment_status='active',
      vacation_arrival_date=current_date-1 WHERE employee_id='E1'
      RETURNING employment_status, vacation_follow_up, vacation_arrival_date IS NOT NULL AS confirmed`);
    assert.deepEqual(result.rows, [{
      employment_status: 'active', vacation_follow_up: 'Confirmed by phone', confirmed: true,
    }]);
    const next = await pool.query(`UPDATE employees SET employment_status='vacation',
      vacation_start_date=current_date+1, vacation_end_date=current_date+5
      WHERE employee_id='E1' RETURNING vacation_follow_up, vacation_arrival_date`);
    assert.deepEqual(next.rows, [{vacation_follow_up: null, vacation_arrival_date: null}]);
  } finally {
    await pool.end();
    await dropFixtureDatabase(bootstrap, database);
    await bootstrap.end();
  }
});
