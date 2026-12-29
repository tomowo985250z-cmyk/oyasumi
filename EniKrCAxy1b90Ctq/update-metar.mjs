import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseMetar, parseNoaa, fresh } from './core.mjs';
const SOURCES = [
  { name:'NOAA Aviation Weather Center', url:'https://aviationweather.gov/api/data/metar?ids=RJTU&format=json&hours=24' },
  { name:'NOAA NWS METAR', url:'https://tgftp.nws.noaa.gov/data/observations/metar/stations/RJTU.TXT' }
];
// Always compare both feeds; retain explicit month/year instead of guessing from DDHHMMZ.
export async function collectMetar(fetcher = fetch, now = Date.now()) {
  const results = await Promise.all(SOURCES.map(async (source,index) => {
    const reports = []; let latestTime = null, nil = false, invalid = false;
    try {
      const response = await fetcher(source.url, { cache:'no-store', headers:{'User-Agent':'oyasumi-RJTU-weather/1.0'}, signal:AbortSignal.timeout(20000) });
      if (!response.ok) throw Error('HTTP ' + response.status);
      if (response.status !== 204) {
        if (index === 0) {
          const rows = await response.json(); if (!Array.isArray(rows)) throw Error('Invalid AWC response');
          for (const row of rows) {
            if (typeof row.rawOb !== 'string' || !/^\s*(?:(?:METAR|SPECI)\s+)?RJTU\s+/.test(row.rawOb)) continue;
            const time = typeof row.obsTime === 'number' ? row.obsTime * 1000 : Date.parse(row.obsTime);
            const stamp = row.rawOb.match(/\b(\d{2})(\d{2})(\d{2})Z\b/), date = new Date(time);
            if (!Number.isFinite(time) || !stamp || date.getUTCDate() !== +stamp[1] || date.getUTCHours() !== +stamp[2] || date.getUTCMinutes() !== +stamp[3] || time > now + 300000) { invalid = true; continue; }
            latestTime = Math.max(latestTime ?? -Infinity,time);
            const candidate = parseMetar(row.rawOb,time);
            if (candidate) reports.push(candidate); else if (/\bNIL\b/.test(row.rawOb)) nil = true; else invalid = true;
          }
        } else {
          const text = await response.text(), candidate = parseNoaa(text);
          if (candidate && candidate.time <= now + 300000) { reports.push(candidate); latestTime = candidate.time; }
          else {
            const nilReport = /\bNIL\b/.test(text) ? parseNoaa(text.replace(/\bNIL\b/,'////')) : null;
            if (nilReport && nilReport.time <= now + 300000) { nil = true; latestTime = nilReport.time; } else invalid = true;
          }
        }
      }
      const valid = reports.filter(report => fresh(report,now)).sort((a,b)=>b.time-a.time);
      return { reports:reports.map(report=>({...report,source:source.name,sourceURL:source.url})), provider:{...source,httpStatus:response.status,latestTime,validTime:valid[0]?.time ?? null,status:valid.length ? '有効' : nil ? 'NIL' : reports.length ? '古い電文' : invalid ? '電文・日時不正' : 'データなし'} };
    } catch (error) { return { reports:[], provider:{...source,status:'取得失敗',latestTime:null,validTime:null,error:error.message} }; }
  }));
  return { reports:results.flatMap(result=>result.reports), providers:results.map(result=>result.provider) };
}
export function selectMetar(reports, now = Date.now()) {
  return reports.map(report => { const parsed = report?.station === 'RJTU' && parseMetar(report.raw,report.time); return parsed ? {...parsed,source:report.source,sourceURL:report.sourceURL} : null; }).filter(report => fresh(report,now)).sort((a,b)=>b.time-a.time)[0] || null;
}
async function update() {
  const file = fileURLToPath(new URL('./metar.json',import.meta.url)), now = Date.now();
  let previous = ''; try { previous = await readFile(file,'utf8'); } catch {}
  const { reports, providers } = await collectMetar(fetch,now);
  console.log(JSON.stringify({ checkedAt:new Date(now).toISOString(), providers },null,2));
  if (providers.every(provider=>provider.status === '取得失敗')) throw Error('METAR providers unavailable; previous file preserved');
  try { const old = JSON.parse(previous); if (parseMetar(old.raw,old.time)) reports.push(old); else if (parseMetar(old.lastReport?.raw,old.lastReport?.time)) reports.push(old.lastReport); } catch {}
  const report = selectMetar(reports,now), latest = reports.filter(r=>r.time <= now + 300000).sort((a,b)=>b.time-a.time)[0];
  const output = JSON.stringify({ ...(report || {station:'RJTU',time:null,raw:null,source:'有効なMETARなし'}), providers, ...(!report && latest ? {lastReport:{station:'RJTU',time:latest.time,raw:latest.raw,source:latest.source}} : {}) },null,2) + '\n';
  if (output !== previous) { await writeFile(file,output); console.log('Updated RJTU report: ' + (report ? new Date(report.time).toISOString() : 'no valid METAR')); }
  else console.log('RJTU report unchanged');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await update();
