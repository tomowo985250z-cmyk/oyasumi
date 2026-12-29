import assert from 'node:assert/strict';
import {freshState,normalize,coordinate,parseCoordinates,distance,usableFix,rotation} from './core.mjs';
const s=freshState();
assert.equal(s.levelCalibrated,false);
for(const [levelZero,expected] of [[{roll:0,pitch:0},false],[{roll:2,pitch:-3},true]]){const old={...freshState(),levelZero};delete old.levelCalibrated;assert.equal(normalize(old).levelCalibrated,expected);assert.deepEqual(normalize(old).levelZero,levelZero);}
const zeroed={...freshState(),levelCalibrated:true};assert.equal(normalize(JSON.parse(JSON.stringify(zeroed))).levelCalibrated,true,'Zero calibration at a level surface remains distinguishable from the reference');
const legacy=freshState();delete legacy.levelZero;assert.deepEqual(normalize(legacy).levelZero,{roll:0,pitch:0});const calibrated={...freshState(),levelZero:{roll:2.5,pitch:-3}};assert.deepEqual(normalize(JSON.parse(JSON.stringify(calibrated))).levelZero,calibrated.levelZero);assert.deepEqual(normalize({...calibrated,levelZero:{roll:NaN,pitch:0}}).levelZero,{roll:0,pitch:0});
s.points=Array.from({length:25},(_,i)=>({id:i+1,lon:140.1+i*.001,lat:30.1,name:`仮地点 ${i+1}`,radius:30,confirmed:i===1}));
const restored=normalize(JSON.parse(JSON.stringify(s)));assert.equal(restored.points.length,25);assert.equal(restored.nextId,26);assert.equal(restored.points[1].confirmed,true);
assert.equal(Object.hasOwn(freshState().prefs,'approach'),false);
for(const approach of [true,false]){const old=structuredClone(restored);old.prefs.approach=approach;assert.deepEqual(normalize(old),restored,'Legacy notification preference is ignored without changing point/view/calibration data');}
assert.deepEqual(restored.points.map(p=>p.number),Array.from({length:25},(_,i)=>i+1),'Legacy display numbers are retained');
const numbered=freshState();numbered.points=s.points.slice(0,3).map((p,i)=>({...p,number:[8,null,3][i]}));const compacted=normalize(numbered);assert.deepEqual(compacted.points.map(p=>p.number),[2,null,1]);assert.deepEqual(compacted.points.map(({number,...p})=>p),s.points.slice(0,3));assert.deepEqual(normalize(JSON.parse(JSON.stringify(compacted))).points,compacted.points);
for(const value of [0,-1,1.5,2001,'1']){const bad=structuredClone(numbered);bad.points[0].number=value;assert.throws(()=>normalize(bad));}const duplicate=structuredClone(numbered);duplicate.points[0].number=3;assert.throws(()=>normalize(duplicate));
const blank=structuredClone(numbered);blank.points.forEach(p=>p.number=null);assert.deepEqual(normalize(blank).points.map(p=>p.number),[null,null,null]);
for(const mutate of [x=>x.points.push({...x.points[0]}),x=>x.points[0].lon=181,x=>x.points[0].lat=NaN,x=>x.points[0].radius=0,x=>x.points[0].confirmed='false',x=>x.points[0].name='x'.repeat(41),x=>x.view.zoom=22,x=>x.prefs.accuracyLimit=0,x=>x.version=2]){const bad=structuredClone(s);mutate(bad);assert.throws(()=>normalize(bad));}
assert.throws(()=>normalize(null));assert.throws(()=>normalize({version:1,points:Array(2001).fill(s.points[0])}));
assert.equal(coordinate(-180,-85),true);assert.equal(coordinate(180,85),true);assert.equal(coordinate(Infinity,0),false);
assert.equal(distance({lon:140,lat:30},{lon:140,lat:30}),0);assert.ok(Math.abs(distance({lon:0,lat:0},{lon:1,lat:0})-111195.08)<.1);assert.ok(Math.abs(distance({lon:179.9,lat:0},{lon:-179.9,lat:0})-22239.016)<.1);
const f={lon:140.1,lat:30.1,accuracy:25,time:100000};assert.ok(usableFix(f,25,120000));assert.equal(usableFix(f,24,100000),false);assert.equal(usableFix(f,25,120001),false);assert.equal(usableFix(f,25,94000),false);assert.equal(usableFix(null,25),false);assert.equal(usableFix({...f,accuracy:-1},25,100000),false);
assert.ok(Math.abs(rotation(Math.PI*5)+Math.PI)<1e-10);assert.equal(freshState().points.length,0);
assert.deepEqual(parseCoordinates('36.511341, 139.871692'),[{lat:36.511341,lon:139.871692}]);
const precise=parseCoordinates(' 36.51134112345678, 139.87169212345678\r\n\n-36.51134112345678, -139.87169212345678\n0, 0\n85, 180\n-85, -180');
assert.deepEqual(precise[0],{lat:36.51134112345678,lon:139.87169212345678});assert.deepEqual(JSON.parse(JSON.stringify(precise)),precise);assert.equal(precise.length,5);
for(const input of ['', '  \n', '36.5', '36.5,', ',139', '36,139,1', '36 139', '1e1,2', 'NaN,0', 'Infinity,0', '85.00001,0', '0,180.00001', '0,0\ninvalid'])assert.throws(()=>parseCoordinates(input));
assert.throws(()=>parseCoordinates('0,0\n1,1',1));assert.throws(()=>parseCoordinates('0,0',0));assert.equal(parseCoordinates(Array(2000).fill('0,0').join('\n')).length,2000);assert.throws(()=>parseCoordinates(Array(2001).fill('0,0').join('\n')));
const world=freshState();world.view.zoom=0;assert.equal(normalize(world).view.zoom,0);world.view.zoom=-1;assert.throws(()=>normalize(world));
const usageState=freshState();usageState.points=[{id:1,lat:30,lon:140,name:'',confirmed:true,radius:30,number:1}];usageState.nextId=2;
assert.equal(normalize(usageState).points[0].used,undefined);
for(const used of [true,false]){usageState.points[0].used=used;assert.deepEqual(normalize(JSON.parse(JSON.stringify(usageState))).points,usageState.points);}
for(const used of [null,0,1,'false']){usageState.points[0].used=used;assert.throws(()=>normalize(usageState));}
console.log('PASS decimal coordinate input: single/multiple lines, precision, negatives/zero/boundaries, invalid rows and capacity');
console.log('PASS 25-point backup round trip, validation, duplicate IDs, boundary coordinates, geodesic distance, accuracy/stale suppression and independent defaults');
