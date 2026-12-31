'use strict';
const assert=require('node:assert/strict'),D=require('./data.js');
assert.equal(D.tables.bolt.rows.length,25);
assert.deepEqual(D.matches(6.35,28).map(r=>r.id),['1/4-28']);
assert.deepEqual(D.matches(6.35,.907,'mm').map(r=>r.id),['1/4-28']);
assert.deepEqual(D.matches(6.35,26),[]);assert.deepEqual(D.matches(0,28),[]);
assert.deepEqual(D.tables.bolt.rows.find(r=>r.id==='1/4-28').values,[[50,70,100],[30,40,60]]);
assert.deepEqual(D.tables.bolt.rows.find(r=>r.id==='5/8-18').values[1],[600,780,1400]);
assert.equal(D.tables.gasket.rows.find(r=>r.id==='8').values[1][0],67);
assert.equal(D.tables.hose.rows.filter(r=>r.blocked).length,3);
assert.ok(D.tables.plug.rows.every(r=>r.blocked));assert.ok(D.tables.lock.rows.every(r=>r.blocked));
for(const t of Object.values(D.tables)){assert.equal(new Set(t.rows.map(r=>r.id)).size,t.rows.length);for(const r of t.rows){if(r.blocked){assert.equal(r.values.length,0);continue;}assert.equal(r.values.length,t.options.length);for(const v of r.values){assert.ok(v.every(n=>Number.isFinite(n)&&n>0));if(t.kind==='range')assert.ok(v[0]<=v[1]&&(v.length!==3||v[1]<=v[2]));}}}
console.log('PASS: data and candidate search');
