export const KEY = 'gps-measure:ua3HYkjy1xpoM7Yz:v1';
export const freshState = () => ({version:1,nextId:1,points:[],view:{center:[138,37],zoom:5,rotation:0,base:'std'},prefs:{theme:'auto',accuracyLimit:25,approach:true,wake:true},levelZero:{roll:0,pitch:0},levelCalibrated:false});
const number = (v,min,max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
export const coordinate = (lon,lat) => number(lon,-180,180) && number(lat,-85,85);
export function compactNumbers(points) {
  points.filter(p=>p.number!==null).sort((a,b)=>a.number-b.number).forEach((p,index)=>p.number=index+1);
  return points;
}
export function parseCoordinates(text,limit=2000) {
  const points=[],decimal=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/;
  for(const [index,line] of text.split(/\r?\n/).entries()) {
    if(!line.trim())continue;
    const values=line.split(',').map(value=>value.trim());
    if(values.length!==2||!values.every(value=>decimal.test(value)))throw Error(`${index+1}行目：緯度, 経度の十進法で入力してください。`);
    const [lat,lon]=values.map(Number);
    if(!coordinate(lon,lat))throw Error(`${index+1}行目：緯度は−85〜85、経度は−180〜180で入力してください。`);
    points.push({lat,lon});
    if(points.length>limit)throw Error('登録上限は合計2,000地点です。');
  }
  if(!points.length)throw Error('座標を入力してください。');
  return points;
}
export function normalize(raw) {
  if (!raw || raw.version !== 1 || !Array.isArray(raw.points) || raw.points.length > 2000) throw Error('対応するバックアップではありません（最大2,000地点）。');
  const legacyNumbers=raw.points.every(p=>p&&!Object.hasOwn(p,'number'));
  const ids = new Set(), numbers=new Set(), points = raw.points.map((p,index) => {
    if (!p || !Number.isSafeInteger(p.id) || p.id < 1 || p.id >= Number.MAX_SAFE_INTEGER || ids.has(p.id) || !coordinate(p.lon,p.lat) || typeof p.name !== 'string' || p.name.length > 40 || typeof p.confirmed !== 'boolean' || p.used!==undefined&&typeof p.used!=='boolean' || !Number.isInteger(p.radius) || !number(p.radius,1,1000)) throw Error('地点データの形式・座標・番号を確認してください。');
    const assigned=legacyNumbers?index+1:p.number??null;
    if(assigned!==null&&(!Number.isInteger(assigned)||assigned<1||assigned>2000||numbers.has(assigned)))throw Error('地点番号の形式・重複を確認してください。');
    if(assigned!==null)numbers.add(assigned);
    ids.add(p.id); return {id:p.id,lon:p.lon,lat:p.lat,name:p.name,confirmed:p.confirmed,radius:p.radius,number:assigned,...(p.used===undefined?{}:{used:p.used})};
  });
  compactNumbers(points);
  const v = raw.view, p = raw.prefs;
  if (!v || !Array.isArray(v.center) || v.center.length !== 2 || !coordinate(...v.center) || !number(v.zoom,0,21) || !number(v.rotation,-Math.PI,Math.PI) || !['std','photo'].includes(v.base) || !p || !['auto','light','dark'].includes(p.theme) || !Number.isInteger(p.accuracyLimit) || !number(p.accuracyLimit,5,100) || typeof p.approach !== 'boolean' || typeof p.wake !== 'boolean') throw Error('地図・設定データの形式を確認してください。');
  const nextId = Math.max(Number.isSafeInteger(raw.nextId) ? raw.nextId : 1,1,...points.map(p=>p.id+1));
  if (nextId >= Number.MAX_SAFE_INTEGER) throw Error('地点番号の上限です。');
  const z=raw.levelZero,levelZero=z&&number(z.roll,-180,180)&&number(z.pitch,-180,180)?{roll:z.roll,pitch:z.pitch}:{roll:0,pitch:0};
  const levelCalibrated=typeof raw.levelCalibrated==='boolean'?raw.levelCalibrated:levelZero.roll!==0||levelZero.pitch!==0;
  return {version:1,nextId,points,view:{center:[...v.center],zoom:v.zoom,rotation:v.rotation,base:v.base},prefs:{theme:p.theme,accuracyLimit:p.accuracyLimit,approach:p.approach,wake:p.wake},levelZero,levelCalibrated};
}
export function distance(a,b) {
  const rad = Math.PI/180, dLat=(b.lat-a.lat)*rad, dLon=(b.lon-a.lon)*rad;
  const h = Math.sin(dLat/2)**2 + Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin(dLon/2)**2;
  return 6371008.8*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function usableFix(fix,limit,now=Date.now()) {
  return !!fix && coordinate(fix.lon,fix.lat) && number(fix.accuracy,0,1e7) && Number.isFinite(fix.time) && now-fix.time >= -5000 && now-fix.time <= 20000 && fix.accuracy <= limit;
}
export function smoothMotion(previous,fix,limit,now=Date.now()) {
  if(!usableFix(fix,Math.min(limit,15),now)||!Number.isFinite(fix.speed)||fix.speed<.8||!number(fix.heading,0,360))return null;
  let heading=(fix.heading%360)*Math.PI/180,speed=fix.speed;
  if(previous){
    const elapsed=fix.time-previous.time;if(elapsed<=0)return null;
    if(elapsed<=5000){const weight=1-Math.exp(-elapsed/1500),turn=Math.atan2(Math.sin(heading-previous.heading),Math.cos(heading-previous.heading));heading=previous.heading+(Math.abs(turn)<Math.PI/60?0:turn*weight);speed=previous.speed+(speed-previous.speed)*weight;}
  }
  return {heading:((heading%(Math.PI*2))+Math.PI*2)%(Math.PI*2),speed,time:fix.time};
}
export const rotation = angle => ((angle+Math.PI)%(Math.PI*2)+Math.PI*2)%(Math.PI*2)-Math.PI;
export function compassReading(event,screenAngle=0) {
  let heading=null;
  if(Number.isFinite(event.webkitCompassHeading)){
    if(event.webkitCompassAccuracy===undefined||Number.isFinite(event.webkitCompassAccuracy)&&event.webkitCompassAccuracy>=0&&event.webkitCompassAccuracy<=30)heading=event.webkitCompassHeading;
  }else if(event.absolute===true&&Number.isFinite(event.alpha))heading=360-event.alpha;
  const angle=screenAngle*Math.PI/180,tilt=Number.isFinite(event.beta)&&Number.isFinite(event.gamma);
  return {heading:heading===null?null:((heading+screenAngle)%360+360)%360*Math.PI/180,roll:tilt?event.gamma*Math.cos(angle)+event.beta*Math.sin(angle):null,pitch:tilt?event.beta*Math.cos(angle)-event.gamma*Math.sin(angle):null};
}
