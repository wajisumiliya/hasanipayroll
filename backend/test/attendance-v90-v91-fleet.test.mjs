import test from 'node:test';
import assert from 'node:assert/strict';
import {createSyntheticFleet} from '../src/attendance-v91-device-registry.js';
test('synthetic fleet isolates assignments and reports',()=>{
 const f=createSyntheticFleet(),a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002';
 assert.equal(f.snapshot(1).length,12);
 f.register(a,1);f.register(a,1);
 assert.throws(()=>f.register(b,1));assert.throws(()=>f.register(a,2));assert.throws(()=>f.register(b,13));
 f.register(b,2);
 f.report(a,{scanner:'VERIFIED',queued:3,at:1000});
 assert.throws(()=>f.report(a,{scanner:'VERIFIED',queued:129,at:1001}));
 assert.throws(()=>f.report(a,{scanner:'VERIFIED',queued:0,at:1000}));
 assert.equal(f.snapshot(1000)[0].state,'RECENT_REPORT');
 assert.equal(f.snapshot(61001)[0].state,'OFFLINE_OR_UNKNOWN');
 assert.equal(f.snapshot(1000)[1].state,'OFFLINE_OR_UNKNOWN');
 const s=f.snapshot(1000);s[0].health.queued=99;
 assert.equal(f.snapshot(1000)[0].health.queued,3);
});
