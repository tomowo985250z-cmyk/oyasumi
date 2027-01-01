'use strict';
const assert=require('node:assert/strict'),D=require('./data.js'),G=require('./identify.js'),ids=(kind,input)=>G.matches(kind,input).map(r=>r.id);
assert.equal(Object.keys(G.kinds).length,8);
assert.deepEqual(ids('tube',{mm:6.35}),['-4']);assert.deepEqual(ids('tube',{mm:6.65}),['-4']);assert.deepEqual(ids('tube',{mm:6.6501}),[]);
assert.deepEqual(ids('hose',{mm:9.525}),['-6']);assert.deepEqual(ids('hose',{size:'-6'}),['-6']);assert.ok(G.matches('hose',{size:'-6'})[0].blocked);assert.deepEqual(ids('hose',{mm:6.35,size:'-5'}),[]);assert.deepEqual(ids('hose',{}),[]);
assert.deepEqual(ids('jam',{mm:9.525,pitch:24}),['-03']);assert.deepEqual(ids('jam',{mm:9.525,pitch:25.4/24,mode:'mm'}),['-03']);assert.deepEqual(ids('jam',{mm:9.525,pitch:20}),[]);
assert.deepEqual(ids('pitot',{mm:6.35,threadMM:11.1125,pitch:20}),['1/4']);assert.deepEqual(ids('pitot',{mm:6.35,threadMM:11.1125,pitch:1.27,mode:'mm'}),['1/4']);assert.deepEqual(ids('pitot',{mm:6.35,pitch:20}),[]);assert.deepEqual(ids('pitot',{mm:9.525,threadMM:11.1125,pitch:20}),[]);
assert.deepEqual(ids('plug',{size:'1/8-27',standard:'NPT',taper:'confirmed'}),['1/8-27']);for(const input of [{size:'1/8-27',standard:'BSPT',taper:'confirmed'},{size:'1/8-27',standard:'NPT',taper:'unknown'},{size:'missing',standard:'NPT',taper:'confirmed'}])assert.deepEqual(ids('plug',input),[]);
assert.deepEqual(ids('gasket',{pitch:28}),['28']);assert.deepEqual(ids('gasket',{pitch:25.4/28,mode:'mm'}),['28']);assert.deepEqual(ids('gasket',{pitch:27}),[]);
assert.deepEqual(ids('lock',{mm:11.1125,pitch:20}),['7/16-20']);assert.ok(G.matches('lock',{mm:11.1125,pitch:20})[0].blocked);assert.deepEqual(ids('lock',{mm:6.35,pitch:28}),[]);
for(const [kind,config]of Object.entries(G.kinds))if(kind!=='bolt'){assert.match(G.diagram(kind),/var\(--accent\)/);assert.match(G.diagram(kind),/role="img"/);for(const row of D.tables[kind].rows)if(row.blocked)assert.deepEqual(row.values,[]);}
for(const kind of ['tube','hose','jam','pitot','gasket','lock'])for(const bad of [0,-1,NaN,Infinity])assert.deepEqual(ids(kind,{mm:bad,threadMM:bad,pitch:bad}),[]);
console.log('PASS part-specific dimensions/pitch, independent hose size, conflict/missing/invalid input, NPT/taper confirmation, green diagrams and withheld values');
