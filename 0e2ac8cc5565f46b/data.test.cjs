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
assert.deepEqual(D.tables.plug.rows.map(r=>[r.id,...r.values[0]]),[['1/16-27',40,44],['1/8-27',40,44],['1/4-18',85,94],['3/8-18',110,121],['1/2-14',160,176],['3/4-14',230,252],['1-11-1/2',315,347]]);
assert.deepEqual(D.tables.lock.rows.map(r=>[r.id,...r.values.flat()]),[['4-40',8,.5,5],['6-32',15,1,8],['8-32',28,1.5,12],['AN3',45,2,18],['AN4',110,3,40],['AN5',190,5,85],['AN6',345,9,110],['AN7',545,12,150],['AN8',850,16,220]]);
for(const kind of ['plug','lock']){const t=D.tables[kind];assert.ok(t.rows.every(r=>!r.blocked));assert.equal(t.source.revision,'30');assert.equal(t.source.pageRevision,'26');assert.equal(t.source.pageDate,'2020-02-28');}assert.equal(D.tables.plug.source.page,'MM-2-20');assert.equal(D.tables.lock.source.page,'MM-2-21');
for(const [kind,page]of Object.entries({bolt:'MM-2-18',tube:'MM-2-18',hose:'MM-2-19',jam:'MM-2-20',pitot:'MM-2-20',plug:'MM-2-20',gasket:'MM-2-21',lock:'MM-2-21'})){assert.equal(D.tables[kind].source.page,page);assert.equal(D.tables[kind].source.revision,'30');assert.equal(D.tables[kind].source.pageRevision,'26');}
assert.equal(D.tables.jam.rows.length,7);assert.deepEqual(D.tables.jam.rows.find(r=>r.id==='-02').values,[[72,84]]);
assert.deepEqual(D.tables.plug.rows.map(r=>[r.id,r.referenceMM,r.tpi]),[['1/16-27',7.84,27],['1/8-27',10.18,27],['1/4-18',13.54,18],['3/8-18',16.98,18],['1/2-14',21.14,14],['3/4-14',26.49,14],['1-11-1/2',33.14,11.5]]);
assert.ok(!D.tables.plug.rows.some(r=>r.id==='1-1/4'));assert.ok(!D.tables.lock.rows.some(r=>r.id==='7/16-14'));for(const r of D.tables.lock.rows){assert.ok(r.values[1][0]<=r.values[2][0]);assert.ok(D.threads.some(t=>t.id===r.threadId));}
assert.deepEqual(D.matches(2.8448,40).map(r=>r.id),['4-40']);assert.deepEqual(D.matches(3.5052,32).map(r=>r.id),['6-32']);
for(const t of Object.values(D.tables)){assert.equal(new Set(t.rows.map(r=>r.id)).size,t.rows.length);for(const r of t.rows){if(r.blocked){assert.equal(r.values.length,0);continue;}assert.equal(r.values.length,t.options.length);for(const v of r.values){assert.ok(v.every(n=>Number.isFinite(n)&&n>0));if(t.kind==='range')assert.ok(v[0]<=v[1]&&(v.length!==3||v[1]<=v[2]));}}}
console.log('PASS: data and candidate search');
