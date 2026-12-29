import assert from 'node:assert/strict';
import { RUNWAY_TRUE, HPA_PER_INHG, classify, parseMetar, parseNoaa, modelCurrent, forecastRows, fresh, MAX_AGE, caution, forecastURL } from './core.mjs';
assert.ok(RUNWAY_TRUE > 4.5 && RUNWAY_TRUE < 4.8);
for (const [direction, speed, code] of [[0,10,'01'],[360,10,'01'],[180,10,'19'],[190,10,'19'],[0,2.99,'VRB'],[0,3,'01'],[null,0,'VRB'],[null,10,'—'],[90,10,'VRB'],[270,10,'VRB'],[999,10,'—']]) assert.equal(classify({direction,speed}).code,code);
assert.equal(classify({direction:0,speed:null}).code,'—');assert.equal(classify({direction:0,speed:10,variable:true}).code,'VRB');assert.equal(classify({direction:360,speed:10,range:[350,50]}).code,'VRB');
const time=Date.UTC(2026,11,29,0,0),raw='RJTU 290000Z 36010G20KT 340V040 9999 -RA BKN020 M02/M04 Q1013 RMK A2993 FCST BECMG 1012 18020KT';
const m=parseMetar(raw,time);assert.equal(m.speed,10);assert.equal(m.gust,20);assert.equal(m.temperature,-2);assert.equal(m.direction,360);assert.deepEqual(m.range,[340,40]);assert.equal(m.qnh,29.93);assert.equal(m.weather,'弱い雨');assert.equal(parseMetar('RJTU 290000Z 01010KT Q1013',time).qnh,1013/HPA_PER_INHG);
for(const [token,factor]of [['KT',1],['MPS',3600/1852],['KMH',1/1.852]])assert.equal(parseMetar(`RJTU 290000Z 01010${token} 9999 03/01 A2992`,time).speed,10*factor);
assert.equal(parseMetar('RJTU 290000Z VRB03KT 9999 // Q////',time).qnh,null);assert.equal(parseMetar('RJTU 290000Z VRB03KT 9999',time).temperature,null);assert.equal(parseMetar('RJTU 290000Z 00000KT CAVOK 00/M01 Q1013',time).gust,null);
assert.equal(parseMetar('RJAA 290000Z 01010KT 20/15 Q1013',time),null);assert.equal(parseMetar(raw,time+86400000),null);assert.equal(parseNoaa('bad'),null);assert.equal(parseNoaa('2026/12/29 00:00\nRJTU 290000Z 00000KT 9999 00/M01 Q1013').time,time);
assert.equal(fresh({time},time+MAX_AGE),true);assert.equal(fresh({time},time+MAX_AGE+1),false);assert.equal(fresh({time:time+600000},time),false);assert.equal(fresh({time:null},time),false);
const data={current_units:{wind_speed_10m:'kn'},current:{time:time/1000,wind_direction_10m:0,wind_speed_10m:10,wind_gusts_10m:null,surface_pressure:1001,temperature_2m:0,weather_code:0},hourly_units:{wind_speed_10m:'kn'},hourly:{time:Array.from({length:12},(_,i)=>time/1000+(i+1)*3600),wind_direction_10m:[0,180,90,0,...Array(8).fill(0)],wind_speed_10m:Array(12).fill(10)}};
assert.equal(modelCurrent(data).temperature,0);assert.equal(modelCurrent(data).weather,'快晴');assert.equal(modelCurrent(data).gust,null);assert.ok(modelCurrent(data).qnh>29&&modelCurrent(data).qnh<31);assert.equal(modelCurrent({...data,current:{time:time/1000,surface_pressure:null}}).qnh,null);
const rows=forecastRows(data,time);assert.equal(rows.length,12);assert.equal(rows[0].time,time+3600000);assert.equal(rows[1].change,'01 → 19');assert.equal(rows[2].code,'VRB');assert.equal(rows[3].change,'19 → 01（VRB経由）');assert.equal(forecastRows(null,time).filter(r=>r.code==='—').length,12);
data.hourly.wind_speed_10m[1]=null;assert.equal(forecastRows(data,time)[1].code,'—');assert.equal(forecastRows(data,time)[3].change,'');
console.log('PASS: true runway bearing, north/south/calm/cross/variable, METAR units/QNH/negative/zero/missing, freshness, twelve hourly slots, transitions and gaps');
for (const [kind, cases] of [['wind',[[24.999,''],[25,'yellow'],[34.999,'yellow'],[35,'orange'],[44.999,'orange'],[45,'red']]],['visibility',[[0,'red'],[4.999,'red'],[5,'yellow'],[7.999,'yellow'],[8,'']]],['ceiling',[[0,'red'],[1499,'red'],[1500,'yellow'],[1999,'yellow'],[2000,'']]]]) {
  for(const [value,expected] of cases) assert.equal(caution(kind,value),expected,kind+' '+value);
  for(const value of [null,undefined,NaN,-1]) assert.equal(caution(kind,value),'');
}
assert.equal(m.visibility,10);assert.equal(m.visibilityQualifier,'≥');assert.equal(m.ceiling,2000);
const report=body=>parseMetar('RJTU 290000Z 01025G45KT '+body,time);
for(const [body,expected]of [['5000 BKN015 OVC020',1500],['FEW005 SCT010 BKN019',1900],['9999 VV002',200],['9999 VV000',0],['9999 VV///',null],['9999 BKN/// OVC020',null],['CAVOK',null],['9999 FEW020',null],['9999',null]]) assert.equal(report(body).ceiling,expected,body);
for(const [body,value,qualifier]of [['8000 BKN020',8,''],['0000 VV001',.05,'<'],['CAVOK',10,'≥'],['1 1/2SM BKN020',1.5*1.609344,''],['P6SM SCT030',6*1.609344,'>'],['M1/4SM VV001',.25*1.609344,'<'],['//// BKN010',null,'']]){const r=report(body);assert.equal(r.visibility,value);assert.equal(r.visibilityQualifier,qualifier);}
const extended=structuredClone(data);extended.hourly_units={...extended.hourly_units,visibility:'m',rain:'mm',showers:'mm'};extended.hourly.visibility=[8000,5000,4999,...Array(9).fill(null)];extended.hourly.weather_code=[0,3,61,...Array(9).fill(null)];extended.hourly.rain=[0,0,.1,...Array(9).fill(null)];extended.hourly.showers=[0,0,0,...Array(9).fill(null)];extended.hourly.wind_speed_10m=[25,35,45,...Array(9).fill(0)];extended.hourly.wind_gusts_10m=[35,45,null,...Array(9).fill(null)];
const forecast=forecastRows(extended,time);assert.equal(forecast[0].rainy,false);assert.equal(forecast[2].rainy,true);assert.equal(forecast[3].rainy,null);assert.equal(forecast[0].alerts.length,2);assert.equal(forecast[1].alerts.find(a=>a.label==='視程').level,'yellow');assert.equal(forecast[2].alerts.find(a=>a.label==='視程').level,'red');assert.equal(forecastRows(null,time).some(r=>r.alerts.length||r.rainy),false);
assert.ok(new URL(forecastURL).searchParams.get('hourly').includes('visibility'));
for(const body of ['CAVOK','9999 FEW020','9999 SCT020CB','9999 NSC']) assert.equal(report(body).ceilingStatus,'報告層なし');
for(const body of ['9999','9999 VV///','9999 BKN///']) assert.equal(report(body).ceilingStatus,'欠測');
assert.equal(parseMetar('METAR RJTU 290000Z NIL=',time),null);
console.log('PASS: caution boundaries, visibility, BKN/OVC/VV ceilings, no ceiling vs missing, NIL, rain and timed forecast cautions');
