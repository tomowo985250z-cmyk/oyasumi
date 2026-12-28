import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseMetar, parseNoaa, fresh } from './core.mjs';
const awc = 'https://aviationweather.gov/api/data/metar?ids=RJTU&format=json', noaa = 'https://tgftp.nws.noaa.gov/data/observations/metar/stations/RJTU.TXT';
let report = null, responseOK = false;
try {
  const response = await fetch(awc, { signal:AbortSignal.timeout(20000) });
  if (!response.ok && response.status !== 204) throw Error('AWC HTTP ' + response.status);
  const rows = response.status === 204 ? [] : await response.json();
  if (!Array.isArray(rows)) throw Error('AWC response');
  responseOK = true;
  for (const row of rows) {
    const time = typeof row.obsTime === 'number' ? row.obsTime * 1000 : Date.parse(row.obsTime);
    const candidate = parseMetar(row.rawOb, time);
    if (candidate && (!report || candidate.time > report.time)) report = { ...candidate, source:'NOAA Aviation Weather Center', sourceURL:awc };
  }
} catch (error) { console.warn(error.message); }
if (!fresh(report)) try {
  const response = await fetch(noaa, { signal:AbortSignal.timeout(20000) });
  if (!response.ok) throw Error('NOAA HTTP ' + response.status);
  const candidate = parseNoaa(await response.text());
  if (!candidate) throw Error('Invalid NOAA RJTU report');
  responseOK = true;
  if (!report || candidate.time > report.time) report = { ...candidate, source:'NOAA NWS METAR', sourceURL:noaa };
} catch (error) { console.warn(error.message); }
if (!responseOK) throw Error('METAR providers unavailable; previous file preserved');
const file = fileURLToPath(new URL('./metar.json', import.meta.url));
let previous = ''; try { previous = await readFile(file, 'utf8'); } catch {}
try { const old = JSON.parse(previous); if (old.station === 'RJTU' && typeof old.time === 'number' && (!report || old.time > report.time)) report = old; } catch {}
const output = JSON.stringify(report || { station:'RJTU', time:null, raw:null, source:'NOAA / AWC：データなし' }, null, 2) + '\n';
if (output !== previous) { await writeFile(file, output); console.log('Updated RJTU report: ' + (report ? new Date(report.time).toISOString() : 'missing')); }
else console.log('RJTU report unchanged');
