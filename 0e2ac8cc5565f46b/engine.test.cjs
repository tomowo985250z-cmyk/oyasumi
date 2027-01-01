const assert=require('node:assert/strict'),D=require('./data.js'),E=require('./engine-data.js'),G=require('./identify.js'),H=require('./engine-guide.js');
assert.equal(Object.keys(E.tables).length,9);
assert.deepEqual(Object.keys(E.tables),Object.keys(H.kinds));
assert.notEqual(E.tables,D.tables);assert.notEqual(E.threads,D.threads);assert.notEqual(E.factors,D.factors);
for(const [kind,t]of Object.entries(E.tables)){
 assert.equal(t.registration,'verified');assert.equal(new Set(t.rows.map(r=>r.id)).size,t.rows.length);assert.doesNotMatch(t.note,/不整合|N[・·]m/);
 for(const row of t.rows){assert.ok(['in-lb','ft-lb'].includes(row.unit));assert.equal(row.nm,undefined);for(const value of row.values.filter(Boolean)){assert.ok(value.every(n=>Number.isFinite(n)&&n>0));if(value.length===2)assert.ok(value[0]<=value[1]);}}
 assert.match(H.diagram(kind),/role="img"/);assert.match(H.diagram(kind),/var\(--accent\)/);
 assert.ok(!Object.values(D.tables).includes(t));
}
assert.deepEqual(E.matches(6.35,28).map(r=>r.id),['1/4-28']);assert.equal(new Set(E.threads.map(r=>r.id)).size,E.threads.length);assert.deepEqual(E.nptOD,{});assert.equal(E.privateReview,undefined);
assert.equal(E.tables.sheetnut,undefined);assert.equal(H.kinds.sheetnut,undefined);assert.equal(H.diagram('sheetnut'),'');
assert.equal(Object.values(E.tables).reduce((sum,t)=>sum+t.rows.length,0),42);
const value=(kind,id)=>E.tables[kind].rows.find(r=>r.id===id).values[0];
assert.deepEqual(value('screw','10-24'),[12,22]);assert.deepEqual(value('bolt','10-24'),[25,30]);assert.equal(E.tables.nut,undefined);assert.equal(H.kinds.nut,undefined);assert.equal(E.tables.bolt.name,'ボルト・ナット');
for(const id of ['countersunk','round','fillister'])assert.deepEqual(value(id,'1/4-28'),[55,58]);
for(const id of ['bolt','socket'])assert.deepEqual(value(id,'1/4-28'),[70,85]);
assert.equal(E.tables.lock.kind,'minimum');assert.equal(E.tables.lock.rows.length,12);assert.deepEqual(value('lock','8-32'),[.7]);assert.deepEqual(value('lock','1/2-20'),[10]);
assert.deepEqual(E.tables.bolt.options,['ボルト・通常ナット（締付）','セルフロッキングナット（締付）']);assert.ok(E.tables.bolt.rows.every(r=>r.values[1]===null));
assert.equal(E.tables.tube.rows.length,10);assert.equal(E.tables.connection.rows.length,6);assert.deepEqual(E.factors,{});
for(const input of [[NaN,28],[0,28],[6.35,0],[6.35,28.5],[6.35,26]])assert.deepEqual(E.matches(...input),[]);
assert.equal(H.diagram('screw'),G.diagram('bolt')+G.pitchDiagram());assert.deepEqual(E.tables.tube.options,['鋼製継手・鋼製カップリング']);assert.deepEqual(E.tables.connection.options,['接続継手']);
assert.equal(H.diagram('nut'),'');
assert.equal(D.matches(6.35,28)[0].id,'1/4-28');assert.deepEqual(D.tables.bolt.rows.find(r=>r.id==='1/4-28').values[0],[50,70,100]);
for(const kind of ['countersunk','round','fillister','socket']){const s=H.diagram(kind);assert.match(s,new RegExp(`data-eng-part="${kind}"`));assert.match(s,/rotate\(-20\)/);assert.match(s,/側面測定図/);assert.match(s,/data-thread-diameter/);assert.ok(s.endsWith(G.pitchDiagram()));}
for(const kind of ['countersunk','round','fillister']){assert.match(H.diagram(kind),/data-slot-recess/);assert.doesNotMatch(H.diagram(kind),/data-cross-recess/);}
assert.match(H.diagram('socket'),/data-socket/);
for(const kind of ['countersunk','round','fillister','socket']){const s=H.diagram(kind);assert.match(s,/data-rounded-tip/);assert.doesNotMatch(s,/data-thread-tip/);for(const m of s.matchAll(/<ellipse cx="([\d.]+)"/g))assert.ok(Number(m[1])<100,'No elliptical tip face');}
assert.match(H.diagram('round'),/data-rounded-head/);assert.match(H.diagram('round'),/clip-path="url\(#eng-metal-round-dome\)"/);
assert.match(H.diagram('round'),/radialGradient/);assert.match(H.diagram('round'),/data-slot-floor/);
for(const kind of ['fillister','socket']){const s=H.diagram(kind),head=[...s.matchAll(/<ellipse cx="2" cy="0" rx="([\d.]+)" ry="([\d.]+)"/g)];assert.equal(head.length,1);assert.ok(Math.abs(Number(head[0][1])/Number(head[0][2])-.48)<1e-10);}
assert.match(H.diagram('connection'),/data-oring-fitting="flared"/);assert.doesNotMatch(H.diagram('connection'),/data-oring-fitting="hex-head"/);assert.equal((H.diagram('connection').match(/data-o-ring=/g)||[]).length,1);
for(const kind of ['bolt','tube','lock'])assert.equal(H.diagram(kind),G.diagram(kind));
// Mutation of the ENG registry must never modify existing airframe records.
E.tables.bolt.rows.push({id:'test',values:[[999]]});assert.equal(D.tables.bolt.rows.some(r=>r.id==='test'),false);E.tables.bolt.rows.pop();
console.log('PASS ENG: 42 deduplicated imperial-only rows, no conversions, unique thread/part records, no guessed conditions, removed sheetnut, unchanged airframe data');
