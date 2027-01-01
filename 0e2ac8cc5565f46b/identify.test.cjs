'use strict';
const assert=require('node:assert/strict'),D=require('./data.js'),G=require('./identify.js'),ids=(kind,input)=>G.matches(kind,input).map(r=>r.id);
assert.equal(Object.keys(G.kinds).length,8);
assert.deepEqual(ids('tube',{mm:6.35}),['-4']);assert.deepEqual(ids('tube',{mm:6.65}),['-4']);assert.deepEqual(ids('tube',{mm:6.6501}),[]);
for(const [mm,pitch,id]of [[9.525,24,'-3'],[11.1125,20,'-4'],[12.7,20,'-5'],[22.225,14,'-10']]){assert.deepEqual(ids('hose',{mm,pitch}),[id]);assert.deepEqual(ids('hose',{mm,pitch:25.4/pitch,mode:'mm'}),[id]);}
assert.deepEqual(ids('hose',{mm:9.525}),[]);assert.deepEqual(ids('hose',{mm:9.525,pitch:20}),[]);assert.deepEqual(ids('hose',{mm:9.525,pitch:24,size:'-6'}),[]);assert.deepEqual(ids('hose',{mm:9.525,pitch:24,hoseMM:4.7625}),['-3']);assert.deepEqual(ids('hose',{mm:9.525,pitch:24,hoseMM:9.525}),[]);
assert.deepEqual(ids('hose',{hoseMM:9.525}),['-6']);assert.deepEqual(ids('hose',{size:'-6'}),['-6']);assert.ok(G.matches('hose',{size:'-6'})[0].blocked);assert.deepEqual(ids('hose',{hoseMM:6.35,size:'-5'}),[]);assert.deepEqual(ids('hose',{}),[]);
const duplicate={...D.tables.hose.rows[0],id:'duplicate',label:'duplicate ／ 3/16 ／ 3/8-24'};D.tables.hose.rows.push(duplicate);try{assert.deepEqual(ids('hose',{mm:9.525,pitch:24}),['-3','duplicate']);}finally{D.tables.hose.rows.pop();}
assert.deepEqual(ids('jam',{mm:9.525,pitch:24}),['-03']);assert.deepEqual(ids('jam',{mm:9.525,pitch:25.4/24,mode:'mm'}),['-03']);assert.deepEqual(ids('jam',{mm:9.525,pitch:20}),[]);
assert.deepEqual(ids('pitot',{mm:6.35,threadMM:11.1125,pitch:20}),['1/4']);assert.deepEqual(ids('pitot',{mm:6.35,threadMM:11.1125,pitch:1.27,mode:'mm'}),['1/4']);assert.deepEqual(ids('pitot',{mm:6.35,pitch:20}),[]);assert.deepEqual(ids('pitot',{mm:9.525,threadMM:11.1125,pitch:20}),[]);
assert.deepEqual(ids('plug',{size:'1/8-27',standard:'NPT',taper:'confirmed'}),['1/8-27']);for(const input of [{size:'1/8-27',standard:'BSPT',taper:'confirmed'},{size:'1/8-27',standard:'NPT',taper:'unknown'},{size:'missing',standard:'NPT',taper:'confirmed'}])assert.deepEqual(ids('plug',input),[]);
assert.deepEqual(ids('gasket',{pitch:28}),['28']);assert.deepEqual(ids('gasket',{pitch:25.4/28,mode:'mm'}),['28']);assert.deepEqual(ids('gasket',{pitch:27}),[]);
assert.deepEqual(ids('lock',{mm:11.1125,pitch:20}),['7/16-20']);assert.ok(G.matches('lock',{mm:11.1125,pitch:20})[0].blocked);assert.deepEqual(ids('lock',{mm:6.35,pitch:28}),[]);
for(const [kind,config]of Object.entries(G.kinds)){assert.match(G.diagram(kind),/var\(--accent\)/);assert.match(G.diagram(kind),/role="img"/);assert.match(G.diagram(kind),/対象外|測らない|対応ボルトを測定/);assert.doesNotMatch(G.diagram(kind),/ノギス|ゲージ|ジョウ/);for(const row of D.tables[kind].rows)if(row.blocked)assert.deepEqual(row.values,[]);}assert.doesNotMatch(G.pitchDiagram(),/ノギス|ゲージ|ジョウ/);
for(const kind of ['tube','hose','jam','pitot','gasket','lock'])for(const bad of [0,-1,NaN,Infinity])assert.deepEqual(ids(kind,{mm:bad,threadMM:bad,pitch:bad}),[]);
console.log('PASS part-specific dimensions/pitch, independent hose size, conflict/missing/invalid input, NPT/taper confirmation, green diagrams and withheld values');
