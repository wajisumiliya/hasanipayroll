import test from "node:test";
import assert from "node:assert/strict";
import { createWorkspacePresenceReporter } from "../src/workspace-presence.js";

const KEY = "x".repeat(32);
const user = { username: " ExampleUser " };

test("authenticated login and heartbeat share one normalized account", async () => {
  let clock = 1000;
  const calls = [];
  const report = createWorkspacePresenceReporter({
    getKey: () => KEY,
    now: () => clock,
    fetchImpl: async (url, opts) => { calls.push({ url, opts }); return { ok: true }; },
  });
  assert.equal(await report(user), true);
  assert.equal(await report({ username: "exampleuser" }), true);
  assert.equal(calls.length, 1);
  assert.deepEqual(JSON.parse(calls[0].opts.body), {
    app_id: "00000000-0000-4000-8000-000000000008", user_id: "exampleuser", account_label: "ExampleUser",
  });
  assert.equal(calls[0].opts.headers.Authorization, "Bearer " + KEY);
  clock += 30000;
  assert.equal(await report(user), true);
  assert.equal(calls.length, 2);
});

test("concurrent reports are coalesced; different accounts are independent", async () => {
  let calls = 0;
  const report = createWorkspacePresenceReporter({
    getKey: () => KEY,
    fetchImpl: async () => { calls++; return { ok: true }; },
  });
  assert.deepEqual(await Promise.all([report(user), report(user), report({ username: "other" })]), [true, true, true]);
  assert.equal(calls, 2);
});

test("failed presence delivery is nonfatal and retried after cooldown", async () => {
  let clock = 1000, calls = 0;
  const report = createWorkspacePresenceReporter({
    getKey: () => KEY,
    now: () => clock,
    fetchImpl: async () => {
      if (++calls === 1) throw new Error("Network down");
      return { ok: true };
    },
  });
  assert.equal(await report(user), false);
  assert.equal(await report(user), false);
  assert.equal(calls, 1);
  clock += 5000;
  assert.equal(await report(user), true);
  assert.equal(calls, 2);
});

test("missing credentials or user identity never sends a request", async () => {
  const fetchImpl = async () => { assert.fail("unexpected fetch"); };
  assert.equal(await createWorkspacePresenceReporter({ getKey: () => "", fetchImpl })(user), false);
  assert.equal(await createWorkspacePresenceReporter({ getKey: () => KEY, fetchImpl })({}), false);
});

test("non-success HTTP response does not claim presence", async () => {
  const report = createWorkspacePresenceReporter({ getKey: () => KEY, fetchImpl: async () => ({ ok: false }) });
  assert.equal(await report(user), false);
});

test("bounded account cache releases expired entries", async () => {
  let clock = 1000;
  const report = createWorkspacePresenceReporter({
    getKey: () => KEY, now: () => clock, maxEntries: 1,
    fetchImpl: async () => ({ ok: true }),
  });
  assert.equal(await report(user), true);
  assert.equal(await report({ username: "other" }), false);
  clock += 90000;
  assert.equal(await report({ username: "other" }), true);
});

test("only the approved identity fields and coarse device category are relayed", async () => {
 const calls=[];const report=createWorkspacePresenceReporter({getKey:()=>KEY,fetchImpl:async (url,opts)=>{calls.push([url,JSON.parse(opts.body)]);return {ok:true}}});
 await report({username:"staff",passwordHash:"DO NOT SEND",salary:9999},null,{displayName:"Example Staff",userAgent:"Mozilla/5.0 (Linux; Android 15; device identifier)"});
 assert.deepEqual(calls,[["https://hasani-workspace-api.onrender.com/api/authenticated-presence",{app_id:"00000000-0000-4000-8000-000000000008",user_id:"staff",account_label:"staff",display_name:"Example Staff",device_type:"Android"}]]);
});
