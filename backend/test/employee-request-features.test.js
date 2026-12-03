import assert from 'node:assert/strict';
import test from 'node:test';
import { installDataApi } from '../src/data-api.js';

test('employee leave and OT default off and are independently configurable', async (t) => {
  const keys = ['EMPLOYEE_LEAVE_REQUESTS_ENABLED', 'EMPLOYEE_OT_REQUESTS_ENABLED'];
  const previous = keys.map((key) => process.env[key]);
  t.after(() => keys.forEach((key, index) => {
    if (previous[index] == null) delete process.env[key];
    else process.env[key] = previous[index];
  }));
  keys.forEach((key) => delete process.env[key]);
  const handlers = new Map();
  const register = (path, _auth, handler) => handlers.set(path, handler);
  installDataApi({ get: register, post: register, all: register }, {
    authenticate: () => {},
    pool: { query: () => assert.fail('Disabled writes must stop before database access') },
  });
  const user = { role: 'EMPLOYEE' };
  function response() {
    return {
      statusCode: 200,
      status(code) { this.statusCode = code; return this; },
      set() {},
      json(body) { this.body = body; return this; },
    };
  }
  const settings = handlers.get('/api/employee/request-features');
  assert.deepEqual(settings({ user }, response()).body, { ok: true, leave: false, overtime: false });
  for (const table of ['leave_requests', 'overtime_requests']) {
    const res = response();
    await handlers.get('/api/data/:table')({ user, method: 'POST', params: { table } }, res);
    assert.equal(res.statusCode, 403);
    assert.match(res.body.message, /turned off/);
  }
  process.env.EMPLOYEE_OT_REQUESTS_ENABLED = 'true';
  assert.deepEqual(settings({ user }, response()).body, { ok: true, leave: false, overtime: true });
});
