import { classify, fresh, modelCurrent, number } from './core.mjs';

const BASE = 'https://www.jma.go.jp/bosai/amedas/';
export function amedasTime(stamp) {
  if (!/^\d{14}$/.test(stamp || '')) return null;
  const iso = `${stamp.slice(0,4)}-${stamp.slice(4,6)}-${stamp.slice(6,8)}T${stamp.slice(8,10)}:${stamp.slice(10,12)}:${stamp.slice(12,14)}+09:00`, time = Date.parse(iso);
  return Number.isFinite(time) && new Date(time + 32400000).toISOString().replace(/\D/g,'').slice(0,14) === stamp ? time : null;
}
export function parseAmedas(rows, latest, now = Date.now()) {
  const stamp = Object.keys(rows || {}).filter(key => amedasTime(key) !== null && amedasTime(key) <= latest).sort().at(-1);
  const row = rows?.[stamp], time = amedasTime(stamp), speed = number(row?.wind?.[0]), sector = number(row?.windDirection?.[0]);
  if (time === null || now-time < -300000 || now-time > 1800000 || row?.wind?.[1] !== 0 || row?.windDirection?.[1] !== 0 || speed === null || speed < 0 || !Number.isInteger(sector) || sector < 0 || sector > 16 || (sector === 0 && speed !== 0)) return null;
  return { station:'41277', time, direction:sector * 22.5 % 360, speed:speed * 3600 / 1852 };
}
export async function fetchAmedas(fetcher = fetch, now = Date.now()) {
  const get = async url => { const r = await fetcher(url,{cache:'no-store',signal:AbortSignal.timeout(12000)}); if (!r.ok) throw Error('AMeDAS HTTP ' + r.status); return r; };
  const stamp = (await (await get(BASE + 'data/latest_time.txt')).text()).trim();
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/.test(stamp)) throw Error('AMeDAS timestamp');
  const key = stamp.replace(/\D/g,'').slice(0,14), time = amedasTime(key);
  if (time === null || now-time < -300000 || now-time > 1800000) throw Error('AMeDAS stale');
  const block = String(Math.floor(+key.slice(8,10) / 3) * 3).padStart(2,'0');
  const rows = await (await get(BASE + `data/point/41277/${key.slice(0,8)}_${block}.json`)).json();
  const result = parseAmedas(rows,time,now);
  if (!result) throw Error('AMeDAS wind unavailable');
  return result;
}
export function amedasComparison(observation, msm, currentCode, now = Date.now()) {
  const empty = {text:'',caution:''};
  if (observation?.station !== '41277' || number(observation.time) === null || now-observation.time < -300000 || now-observation.time > 1800000 || !fresh(modelCurrent(msm),now)) return empty;
  const index = msm.hourly?.time?.indexOf(Math.floor(observation.time / 3600000) * 3600) ?? -1;
  if (index < 0 || msm.hourly_units?.wind_speed_10m !== 'kn' || msm.hourly_units?.wind_direction_10m !== '°') return empty;
  const wind = {speed:number(msm.hourly.wind_speed_10m?.[index]),direction:number(msm.hourly.wind_direction_10m?.[index])};
  if (number(observation.speed) === null || observation.speed < 3 || wind.speed === null || wind.speed < 3 || wind.direction === null || wind.direction < 0 || wind.direction > 360) return empty;
  const observed = classify(observation).code, modeled = classify(wind).code;
  if (!['01','19'].includes(observed)) return empty;
  const text = ['01','19'].includes(modeled) ? observed === modeled ? '周辺観測と一致' : '風向相違注意' : '';
  const reference = currentCode === 'VRB' ? `周辺観測の参考方位 ${observed}` : '';
  return {text:[text,reference].filter(Boolean).join(' · '),caution:text === '風向相違注意' ? 'yellow' : ''};
}
