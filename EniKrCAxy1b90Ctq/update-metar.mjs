import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseMetar, parseNoaa, fresh } from './core.mjs';
const SOURCES = [
  { name:'NOAA Aviation Weather Center', url:'https://aviationweather.gov/api/data/metar?ids=RJTU&format=json&hours=24' },
  { name:'NOAA NWS METAR', url:'https://tgftp.nws.noaa.gov/data/observations/metar/stations/RJTU.TXT' }
];
const IMOC = { name:'気象庁 / IMOC', url:'https://www.imoc.co.jp/SmartPhone/d/metar.php?Area=2&Lang=Eng&Port=RJTU' };
// IMOC labels the report with MM/DD HH:mm in JST, while the METAR timestamp is UTC.
// Only resolve dates in the most recent 48 hours; check both timestamps, including year rollover.
export function parseImoc(html, now = Date.now()) {
  const text = html.replace(/<!--[^]*?-->/g,' ').replace(/<(script|style)\b[^>]*>[^]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;|&#x[aA]0;/gi,' ').replace(/&#61;|&#x3d;/gi,'=').replace(/\s+/g,' ');
  const result = {reports:[],latestTime:null,nil:false,invalid:false};
  const currentYear = new Date(now + 9*3600000).getUTCFullYear();
  const entries = [...text.matchAll(/\b(\d{2})\/(\d{2})\s+(\d{2}):(\d{2})\s+((?:(?:METAR|SPECI)\s+)?RJTU\s+\d{6}Z\s+[^=]{1,1000})=/g)];
  if (!entries.length) result.invalid = true;
  for (const [,month,day,hour,minute,body] of entries) {
    const raw = body.trim(), stamp = raw.match(/\b(\d{2})(\d{2})(\d{2})Z\b/);
    const time = [currentYear,currentYear-1,currentYear+1].map(year => Date.UTC(year,+month-1,+day,+hour,+minute))
      .filter(jst => { const d = new Date(jst); return d.getUTCMonth()+1 === +month && d.getUTCDate() === +day && d.getUTCHours() === +hour && d.getUTCMinutes() === +minute; })
      .map(jst=>jst-9*3600000).find(t=>t<=now+300000 && t>=now-48*3600000);
    const utc = new Date(time);
    if (!stamp || !Number.isFinite(time) || utc.getUTCDate() !== +stamp[1] || utc.getUTCHours() !== +stamp[2] || utc.getUTCMinutes() !== +stamp[3]) { result.invalid = true; continue; }
    result.latestTime = Math.max(result.latestTime ?? -Infinity,time);
    if (/\bNIL\b/.test(raw)) { result.nil = true; continue; }
    const parsed = parseMetar(raw,time);
    if (parsed && Number.isFinite(parsed.speed)) result.reports.push(parsed); else result.invalid = true;
  }
  return result;
}
// Always compare both feeds; retain explicit month/year instead of guessing from DDHHMMZ.
export async function collectMetar(fetcher = fetch, now = Date.now(), includeImoc = false) {
  const sources = includeImoc ? [...SOURCES,IMOC] : SOURCES;
  const results = await Promise.all(sources.map(async (source,index) => {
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
        } else if (index === 1) {
          const text = await response.text(), candidate = parseNoaa(text);
          if (candidate && candidate.time <= now + 300000) { reports.push(candidate); latestTime = candidate.time; }
          else {
            const nilReport = /\bNIL\b/.test(text) ? parseNoaa(text.replace(/\bNIL\b/,'////')) : null;
            if (nilReport && nilReport.time <= now + 300000) { nil = true; latestTime = nilReport.time; } else invalid = true;
          }
        } else {
          const parsed = parseImoc(await response.text(),now);
          reports.push(...parsed.reports); latestTime=parsed.latestTime; nil=parsed.nil; invalid=parsed.invalid;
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
  const includeImoc = process.env.RJTU_FETCH_IMOC === 'true' || process.argv.includes('--imoc');
  const { reports, providers } = await collectMetar(fetch,now,includeImoc);
  console.log(JSON.stringify({ checkedAt:new Date(now).toISOString(), providers },null,2));
  if (providers.every(provider=>provider.status === '取得失敗')) throw Error('METAR providers unavailable; previous file preserved');
  try {
    const old = JSON.parse(previous);
    if (parseMetar(old.raw,old.time)) reports.push(old); else if (parseMetar(old.lastReport?.raw,old.lastReport?.time)) reports.push(old.lastReport);
    if (!includeImoc) {
      const prior = old.providers?.find(p=>p.url===IMOC.url);
      if (prior) providers.push({...prior,status:'前回確認：'+prior.status.replace(/^前回確認：/,''),validTime:fresh({time:prior.validTime},now)?prior.validTime:null});
    }
  } catch {}
  const report = selectMetar(reports,now), latest = reports.filter(r=>r.time <= now + 300000).sort((a,b)=>b.time-a.time)[0];
  const output = JSON.stringify({ ...(report || {station:'RJTU',time:null,raw:null,source:'有効なMETARなし'}), providers, ...(!report && latest ? {lastReport:{station:'RJTU',time:latest.time,raw:latest.raw,source:latest.source,sourceURL:latest.sourceURL}} : {}) },null,2) + '\n';
  if (output !== previous) { await writeFile(file,output); console.log('Updated RJTU report: ' + (report ? new Date(report.time).toISOString() : 'no valid METAR')); }
  else console.log('RJTU report unchanged');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await update();
