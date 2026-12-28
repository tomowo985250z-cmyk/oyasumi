import assert from 'node:assert/strict';
import fs from 'node:fs';
import {magneticField,declinationAt,trueHeading,cachedDeclination,NORTH_CACHE_MAX_AGE} from './true-north.mjs';
const vectors=JSON.parse(fs.readFileSync(new URL('./wmm2025-test-values.json',import.meta.url)));
for(const [year,height,lat,lon,d,,h,x,y,z]of vectors){
  const f=magneticField(lat,lon,year,height);assert.ok(f);
  assert.ok(Math.abs(f.declination-d)<.0051,`${lat},${lon}: declination ${f.declination} vs ${d}`);
  for(const [value,expected]of [[f.north,x],[f.east,y],[f.down,z],[f.horizontal,h]])assert.ok(Math.abs(value-expected)<.002,`${lat},${lon}: field ${value} vs ${expected}`);
}
for(const args of [[90,0,2026],[-90,0,2026],[0,181,2026],[0,0,2030],[0,0,2024.99],[NaN,0,2026],[0,0,2026,851]])assert.equal(magneticField(...args),null);
const date=new Date('2026-12-28T00:00:00Z'),tokyo=declinationAt({lat:35.7,lon:139.7},date),seattle=declinationAt({lat:47.6,lon:-122.3},date);
assert.ok(tokyo<0&&seattle>0&&Math.abs(tokyo-seattle)>.1,'Regional declination is not a fixed offset');
assert.equal(declinationAt({lat:35,lon:139},new Date('2030-01-01')),null);
assert.equal(declinationAt({lat:89,lon:-121,altitude:28000},new Date('2025-01-01')),null,'Blackout zone');
assert.equal(trueHeading(0,null),null);assert.equal(trueHeading(null,0),null);
for(const offset of [tokyo,seattle,0])for(const degrees of [359,0,1]){
  const raw=degrees*Math.PI/180-offset;assert.ok(Math.abs(trueHeading(raw,offset)-degrees*Math.PI/180)<1e-12,'Correction occurs once before normalization');
}
console.log(`PASS WMM2025: ${vectors.length} NOAA vectors, dates/heights/invalid/blackout guards, east/west declination and north wrap`);
const now=date.getTime(),cache={version:1,model:'WMM2025',lat:35.7,lon:139.7,altitude:0,accuracy:5,time:now,evaluatedAt:now,declination:tokyo};
assert.equal(cachedDeclination(cache,now,25),tokyo);
assert.equal(cachedDeclination(cache,now+NORTH_CACHE_MAX_AGE,25),declinationAt(cache,new Date(now+NORTH_CACHE_MAX_AGE)));
assert.equal(cachedDeclination(cache,now+NORTH_CACHE_MAX_AGE+1),null);
for(const change of [{version:2},{model:'WMM2020'},{accuracy:50},{accuracy:-1},{lat:91},{lon:181},{altitude:Infinity},{time:now-20001},{time:now+5001},{evaluatedAt:now+1},{declination:tokyo+.01}])assert.equal(cachedDeclination({...cache,...change},now,25),null,JSON.stringify(change));
for(const value of [null,{},[],{...cache,evaluatedAt:'2026-12-28'}])assert.equal(cachedDeclination(value,now),null);
assert.equal(cachedDeclination({...cache,evaluatedAt:Date.parse('2029-12-31T23:00:00Z'),time:Date.parse('2029-12-31T23:00:00Z'),declination:declinationAt(cache,new Date('2029-12-31T23:00:00Z'))},Date.parse('2030-01-01')),null);
console.log('PASS cached declination: age/future/model/position/altitude/accuracy/tamper guards and current-date recalculation');
