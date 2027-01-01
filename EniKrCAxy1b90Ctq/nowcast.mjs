import { SITE, number } from './core.mjs';

const ROOT = 'https://www.jma.go.jp/bosai/jmatile/data/nowc/';
export const STEP = 5 * 60000, NOWCAST_MAX_AGE = 15 * 60000;
// Raw hrpns PNG colours, not the map's 75%-opacity composited colours.
const COLOURS = [[242,242,255],[160,210,255],[33,140,255],[0,65,255],[255,245,0],[255,153,0],[255,40,0],[180,0,104]];
export const INTENSITIES = ['降水域なし','1 mm/h未満','1〜5 mm/h未満','5〜10 mm/h未満','10〜20 mm/h未満','20〜30 mm/h未満','30〜50 mm/h未満','50〜80 mm/h未満','80 mm/h以上'];
export function nowcastColor(level) { return !Number.isInteger(level) || level < 0 || level > 8 ? 'gray' : level >= 6 ? 'red' : level >= 5 ? 'orange' : level > 0 ? 'yellow' : 'green'; }
export function nowcastTime(stamp) {
  if (typeof stamp !== 'string' || !/^\d{14}$/.test(stamp)) return null;
  const time = Date.parse(`${stamp.slice(0,4)}-${stamp.slice(4,6)}-${stamp.slice(6,8)}T${stamp.slice(8,10)}:${stamp.slice(10,12)}:${stamp.slice(12,14)}Z`);
  return Number.isFinite(time) && new Date(time).toISOString().replace(/\D/g,'').slice(0,14) === stamp ? time : null;
}
const key = time => new Date(time).toISOString().replace(/\D/g,'').slice(0,14);
export function tilePoint(site = SITE) {
  const z = 10, x = (site.lon + 180) / 360 * 2 ** z, y = (1 - Math.asinh(Math.tan(site.lat * Math.PI / 180)) / Math.PI) / 2 * 2 ** z;
  return {z,x:Math.floor(x),y:Math.floor(y),px:Math.floor((x % 1) * 256),py:Math.floor((y % 1) * 256)};
}
export function pixelIntensity(pixel) {
  if (!pixel || pixel.length !== 4 || !Array.from(pixel).every(v => Number.isInteger(v) && v >= 0 && v <= 255)) return null;
  if (pixel[3] === 0) return 0; // Only used after successful, valid no-data mask checks.
  if (pixel[3] !== 255) return null;
  const index = COLOURS.findIndex(rgb => rgb.every((v,i) => Math.abs(v - pixel[i]) <= 1));
  return index < 0 ? null : index + 1;
}
function inRing(ring, lon, lat) {
  if (!Array.isArray(ring) || ring.length < 4 || !ring.every(p => Array.isArray(p) && p.length >= 2 && number(p[0]) !== null && number(p[1]) !== null)) throw Error('Invalid no-data polygon');
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x,y] = ring[i], [a,b] = ring[j], cross = (lon-x)*(b-y)-(lat-y)*(a-x);
    if (Math.abs(cross) < 1e-10 && lon >= Math.min(x,a) && lon <= Math.max(x,a) && lat >= Math.min(y,b) && lat <= Math.max(y,b)) return true;
    if ((y > lat) !== (b > lat) && lon < (a-x)*(lat-y)/(b-y)+x) inside = !inside;
  }
  return inside;
}
export function pointMissing(collection, site = SITE) {
  if (collection?.type !== 'FeatureCollection' || !Array.isArray(collection.features)) throw Error('Invalid no-data mask');
  // Validate every geometry, even if an earlier polygon already contains the point.
  return collection.features.map(feature => {
    const g = feature?.geometry, polygons = g?.type === 'Polygon' ? [g.coordinates] : g?.type === 'MultiPolygon' ? g.coordinates : null;
    if (!Array.isArray(polygons) || !polygons.length) throw Error('Unsupported no-data geometry');
    return polygons.map(rings => {
      if (!Array.isArray(rings) || !rings.length) throw Error('Invalid no-data rings');
      const hits = rings.map(ring => inRing(ring,site.lon,site.lat));
      return hits[0] && !hits.slice(1).some(Boolean);
    }).some(Boolean);
  }).some(Boolean);
}
export function forecastCycle(observations, forecasts, now = Date.now()) {
  if (!Array.isArray(observations) || !Array.isArray(forecasts)) throw Error('Invalid nowcast manifest');
  const usable = row => Array.isArray(row?.elements) && ['hrpns','hrpns_nd'].every(e => row.elements.includes(e)) && nowcastTime(row.basetime) !== null && nowcastTime(row.validtime) !== null;
  const base = forecasts.filter(usable).map(r => nowcastTime(r.basetime)).filter(t => t <= now && now-t <= NOWCAST_MAX_AGE && t % STEP === 0).sort((a,b) => b-a)[0];
  if (base === undefined) throw Error('Stale nowcast');
  const rows = [...observations,...forecasts].filter(usable).filter(r => nowcastTime(r.basetime) === base);
  return {base,frames:Array.from({length:13},(_,i) => {
    const time = base + i * STEP;
    return {time,available:rows.some(r => nowcastTime(r.validtime) === time)};
  })};
}
async function tilePixel(blob, point) {
  const url = URL.createObjectURL(blob), image = new Image();
  try {
    await new Promise((resolve,reject) => { image.onload = resolve; image.onerror = () => reject(Error('Invalid nowcast PNG')); image.src = url; });
    if (image.naturalWidth !== 256 || image.naturalHeight !== 256) throw Error('Invalid tile size');
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 1;
    const context = canvas.getContext('2d', {willReadFrequently:true});
    context.imageSmoothingEnabled = false; context.drawImage(image,point.px,point.py,1,1,0,0,1,1);
    return context.getImageData(0,0,1,1).data;
  } finally { URL.revokeObjectURL(url); }
}
export async function fetchNowcast(fetcher = fetch, now = Date.now(), decode = tilePixel) {
  const signal = AbortSignal.timeout(15000), point = tilePoint();
  const get = async url => { const r = await fetcher(url,{cache:'no-store',mode:'cors',credentials:'omit',signal}); if (!r.ok) throw Error('Nowcast HTTP ' + r.status); return r; };
  const [observations,forecasts] = await Promise.all(['N1','N2'].map(async n => (await get(ROOT + `targetTimes_${n}.json`)).json()));
  const cycle = forecastCycle(observations,forecasts,now), samples = Array(13); let index = 0;
  // Three frames at a time: one airport tile and its official no-data mask per frame.
  await Promise.all(Array.from({length:3},async () => {
    while (index < cycle.frames.length) {
      const i = index++, frame = cycle.frames[i]; let level = null;
      if (frame.available) try {
        const prefix = ROOT + `${key(cycle.base)}/none/${key(frame.time)}/surf/`;
        const [mask,tile] = await Promise.all([(await get(prefix + 'hrpns_nd/data.geojson')).json(),(await get(prefix + `hrpns/${point.z}/${point.x}/${point.y}.png`)).blob()]);
        if (!pointMissing(mask)) level = pixelIntensity(await decode(tile,point));
      } catch { /* Failed, masked or unknown pixels remain missing, never zero. */ }
      samples[i] = {time:frame.time,level};
    }
  }));
  if (!samples.some(s => s.time >= now-STEP && s.level !== null) || Date.now()-now > NOWCAST_MAX_AGE) throw Error('Nowcast unavailable');
  return {site:'RJTU',base:cycle.base,samples};
}
export function nowcastView(data, now = Date.now()) {
  if (data?.site !== 'RJTU' || number(data.base) === null || data.base > now || now-data.base > NOWCAST_MAX_AGE || !Array.isArray(data.samples) || data.samples.length !== 13) return null;
  if (!data.samples.every((s,i) => s?.time === data.base+i*STEP && (s.level === null || Number.isInteger(s.level) && s.level >= 0 && s.level <= 8))) return null;
  const samples = data.samples.filter(s => s.time > now-STEP), future = samples.filter(s => s.time > now), current = samples.find(s => s.time <= now), events = [];
  if (!future.some(s => s.level !== null)) return null;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i-1], b = samples[i];
    if (b.time > now && a.level !== null && b.level !== null && (a.level > 0) !== (b.level > 0)) events.push({from:a.time,to:b.time,type:b.level > 0 ? 'start' : 'end'});
  }
  return {base:data.base,until:data.base+60*60000,current:current?.level === null || !current ? null : {time:current.time,intensity:INTENSITIES[current.level]},events,complete:samples.every(s => s.level !== null),rainy:future.some(s => s.level > 0)};
}
