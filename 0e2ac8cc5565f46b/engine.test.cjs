const assert=require('node:assert/strict'),D=require('./data.js'),E=require('./engine-data.js'),G=require('./identify.js'),H=require('./engine-guide.js');
assert.equal(Object.keys(E.tables).length,10);
assert.deepEqual(Object.keys(E.tables),Object.keys(H.kinds));
assert.notEqual(E.tables,D.tables);assert.notEqual(E.threads,D.threads);assert.notEqual(E.factors,D.factors);
for(const [kind,t]of Object.entries(E.tables)){
 assert.deepEqual(t.rows,[]);assert.equal(t.registration,'unverified');assert.equal(t.source.permission,'unverified');assert.deepEqual(H.matches(kind,{mm:6.35,pitch:28}),[]);
 assert.match(H.diagram(kind),/role="img"/);assert.match(H.diagram(kind),/var\(--accent\)/);
 assert.ok(!Object.values(D.tables).includes(t));
}
assert.deepEqual(E.matches(6.35,28),[]);assert.deepEqual(E.candidates(6.35),[]);assert.deepEqual(E.factors,{});
assert.equal(E.tables.lock.kind,'minimum');assert.equal(E.tables.lock.source.targetTable,'304');assert.equal(E.tables.tube.source.targetTable,'306');assert.equal(E.tables.connection.source.targetTable,'307');
assert.equal(E.tables.sheetnut.kind,'angle');assert.match(E.tables.sheetnut.options[0],/指締め後.*角度/);assert.match(H.kinds.sheetnut.guide,/トルク値へ換算しません/);
assert.deepEqual(E.tables.nut.options,['通常ナット（締付）','セルフロッキングナット（締付）']);assert.match(E.tables.nut.note,/最低回転抵抗とは区別/);
for(const id of ['countersunk','round','fillister']){assert.deepEqual(E.tables[id].verificationHolds,[{thread:'1/4-28',reason:'source-unit-disagreement',resolution:'official-source-required'}]);assert.match(H.kinds[id].guide,/採用・補正しません/);assert.deepEqual(E.tables[id].rows,[]);}
for(const kind of ['bolt','nut','countersunk','round','fillister','socket','sheetnut'])assert.equal(E.tables[kind].source.targetTable,'305');
assert.doesNotMatch(H.diagram('nut'),/再使用/);
assert.equal(D.matches(6.35,28)[0].id,'1/4-28');assert.deepEqual(D.tables.bolt.rows.find(r=>r.id==='1/4-28').values[0],[50,70,100]);
for(const kind of ['countersunk','round','fillister','socket','sheetnut']){const s=H.diagram(kind);assert.match(s,new RegExp(`data-eng-part="${kind}"`));assert.match(s,/rotate\(-20\)|rotate\(-8\)/);assert.match(s,/側面測定図/);assert.match(s,/data-thread-diameter/);assert.ok(s.endsWith(G.pitchDiagram()));}
for(const kind of ['countersunk','round','fillister']){assert.match(H.diagram(kind),/data-slot-recess/);assert.doesNotMatch(H.diagram(kind),/data-cross-recess/);}
assert.match(H.diagram('socket'),/data-socket/);assert.match(H.diagram('sheetnut'),/data-locking-tabs/);
for(const kind of ['countersunk','round','fillister','socket']){const s=H.diagram(kind);assert.match(s,/data-rounded-tip/);assert.doesNotMatch(s,/data-thread-tip/);for(const m of s.matchAll(/<ellipse cx="([\d.]+)"/g))assert.ok(Number(m[1])<100,'No elliptical tip face');}
assert.match(H.diagram('round'),/data-rounded-head/);assert.match(H.diagram('round'),/clip-path="url\(#eng-metal-round-dome\)"/);
for(const kind of ['fillister','socket']){const s=H.diagram(kind),head=[...s.matchAll(/<ellipse cx="2" cy="0" rx="([\d.]+)" ry="([\d.]+)"/g)];assert.equal(head.length,1);assert.ok(Math.abs(Number(head[0][1])/Number(head[0][2])-.48)<1e-10);}
assert.match(H.diagram('connection'),/data-oring-fitting="flared"/);assert.doesNotMatch(H.diagram('connection'),/data-oring-fitting="hex-head"/);assert.equal((H.diagram('connection').match(/data-o-ring=/g)||[]).length,1);
for(const kind of ['bolt','tube','lock'])assert.equal(H.diagram(kind),G.diagram(kind));
// Mutation of the ENG registry must never modify existing airframe records.
E.tables.bolt.rows.push({id:'test',values:[[999]]});assert.equal(D.tables.bolt.rows.some(r=>r.id==='test'),false);E.tables.bolt.rows.pop();
console.log('PASS ENG: 10 empty independent registries, no units/values/candidates fallback, five original oblique SVGs, upper fitting only, unchanged reused diagrams');
