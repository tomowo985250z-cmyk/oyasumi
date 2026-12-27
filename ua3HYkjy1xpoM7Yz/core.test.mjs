import assert from 'node:assert/strict';
import {freshState,normalize,coordinate,distance,usableFix,rotation} from './core.mjs';
const s=freshState();
s.points=Array.from({length:25},(_,i)=>({id:i+1,lon:140.1+i*.001,lat:30.1,name:`仮地点 ${i+1}`,radius:30,confirmed:i===1}));
const restored=normalize(JSON.parse(JSON.stringify(s)));assert.equal(restored.points.length,25);assert.equal(restored.nextId,26);assert.equal(restored.points[1].confirmed,true);
for(const mutate of [x=>x.points.push({...x.points[0]}),x=>x.points[0].lon=181,x=>x.points[0].lat=NaN,x=>x.points[0].radius=0,x=>x.points[0].confirmed='false',x=>x.points[0].name='x'.repeat(41),x=>x.view.zoom=22,x=>x.prefs.accuracyLimit=0,x=>x.version=2]){const bad=structuredClone(s);mutate(bad);assert.throws(()=>normalize(bad));}
assert.throws(()=>normalize(null));assert.throws(()=>normalize({version:1,points:Array(2001).fill(s.points[0])}));
assert.equal(coordinate(-180,-85),true);assert.equal(coordinate(180,85),true);assert.equal(coordinate(Infinity,0),false);
assert.equal(distance({lon:140,lat:30},{lon:140,lat:30}),0);assert.ok(Math.abs(distance({lon:0,lat:0},{lon:1,lat:0})-111195.08)<.1);assert.ok(Math.abs(distance({lon:179.9,lat:0},{lon:-179.9,lat:0})-22239.016)<.1);
const f={lon:140.1,lat:30.1,accuracy:25,time:100000};assert.ok(usableFix(f,25,120000));assert.equal(usableFix(f,24,100000),false);assert.equal(usableFix(f,25,120001),false);assert.equal(usableFix(f,25,94000),false);assert.equal(usableFix(null,25),false);assert.equal(usableFix({...f,accuracy:-1},25,100000),false);
assert.ok(Math.abs(rotation(Math.PI*5)+Math.PI)<1e-10);assert.equal(freshState().points.length,0);
console.log('PASS 25-point backup round trip, validation, duplicate IDs, boundary coordinates, geodesic distance, accuracy/stale suppression and independent defaults');
