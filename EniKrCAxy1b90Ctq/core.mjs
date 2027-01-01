export const SITE = { id:'RJTU', lat:36 + 30 / 60 + 52 / 3600, lon:139 + 52 / 60 + 16 / 3600, elevation:102.108 };
export const HPA_PER_INHG = 33.8638866667, MAX_AGE = 90 * 60 * 1000;
const rad = value => value * Math.PI / 180;
export const wrap = value => (value % 360 + 360) % 360;
export function bearing(a, b) {
  const delta = rad(b.lon - a.lon), p = rad(a.lat), q = rad(b.lat);
  return wrap(Math.atan2(Math.sin(delta) * Math.cos(q), Math.cos(p) * Math.sin(q) - Math.sin(p) * Math.cos(q) * Math.cos(delta)) * 180 / Math.PI);
}
// AIP Japan RJTU AD 2.12 threshold coordinates (effective 2023-08-10).
export const RUNWAY_TRUE = bearing({ lat:36 + 30 / 60 + 24.99 / 3600, lon:139 + 52 / 60 + 13.17 / 3600 }, { lat:36 + 31 / 60 + 19.96 / 3600, lon:139 + 52 / 60 + 18.68 / 3600 });
export const number = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
export function caution(kind, value) {
  if (number(value) === null || value < 0) return '';
  if (kind === 'wind') return value >= 45 ? 'red' : value >= 35 ? 'orange' : value >= 25 ? 'yellow' : '';
  if (kind === 'visibility') return value < 5 ? 'red' : value < 8 ? 'yellow' : '';
  if (kind === 'ceiling') return value < 1500 ? 'red' : value < 2000 ? 'yellow' : '';
  return '';
}
export function classify(wind) {
  const speed = number(wind?.speed), direction = number(wind?.direction);
  if (speed === null || speed < 0) return { code:'—', reason:'風速欠測', along:null, cross:null };
  if (speed < 3) return { code:'VRB', reason:speed === 0 ? '静穏・方向判定保留' : '微風（3 kt未満）', along:null, cross:null };
  if (wind.variable || wind.range?.length === 2) return { code:'VRB', reason:'風向変動・判定保留', along:null, cross:null };
  if (direction === null || direction < 0 || direction > 360) return { code:'—', reason:'風向欠測', along:null, cross:null };
  const delta = rad(wrap(direction) - RUNWAY_TRUE), along = speed * Math.cos(delta), cross = Math.abs(speed * Math.sin(delta));
  if (Math.abs(along) < Math.max(2, speed * .25)) return { code:'VRB', reason:'横風優勢・方向判定保留', along, cross };
  return { code:along > 0 ? '01' : '19', reason:along > 0 ? '北風優勢' : '南風優勢', along, cross };
}
export function crosswind(wind) {
  const speed = number(wind?.speed), direction = number(wind?.direction);
  if (speed === null || speed < 0) return null;
  if (speed === 0) return 0;
  if (direction === null || direction < 0 || direction > 360 || wind.variable) return null;
  return Math.abs(speed * Math.sin(rad(wrap(direction) - RUNWAY_TRUE)));
}
export function gustCrosswind(wind) {
  const direction = number(wind?.direction);
  return direction === null || direction < 0 || direction > 360 || wind.variable ? null : crosswind({...wind,speed:wind.gust});
}
export function vrbReference(wind) {
  const speed = number(wind?.speed), direction = number(wind?.direction);
  if (classify(wind).code !== 'VRB' || speed === null || speed <= 0 || direction === null || direction < 0 || direction > 360 || wind.variable) return '';
  const along = speed * Math.cos(rad(wrap(direction) - RUNWAY_TRUE));
  // Ignore floating-point residue at an exact 90-degree crosswind.
  return Math.abs(along) <= speed * 1e-12 ? '' : along > 0 ? '↑ 01' : '↓ 19';
}
export function fresh(data, now = Date.now()) { return number(data?.time) !== null && now - data.time >= -300000 && now - data.time <= MAX_AGE; }
export function parseMetar(raw, time) {
  if (typeof raw !== 'string' || !/^\s*(?:(?:METAR|SPECI)\s+)?RJTU\s+/.test(raw) || !Number.isFinite(time)) return null;
  const text = raw.split(/\b(?:RMK|TEMPO|BECMG|NOSIG)\b/)[0], stamp = text.match(/\b(\d{2})(\d{2})(\d{2})Z\b/), date = new Date(time);
  if (!stamp || date.getUTCDate() !== +stamp[1] || date.getUTCHours() !== +stamp[2] || date.getUTCMinutes() !== +stamp[3] || /\bNIL\b/.test(text)) return null;
  const wind = text.match(/\b(VRB|\d{3}|\/\/\/)(\d{2,3}|\/\/)(?:G(\d{2,3}|\/\/))?(KT|MPS|KMH)\b/), range = text.match(/\b(\d{3})V(\d{3})\b/);
  const factor = wind?.[4] === 'MPS' ? 3600 / 1852 : wind?.[4] === 'KMH' ? 1 / 1.852 : 1;
  const value = token => token && /^\d+$/.test(token) ? +token * factor : null;
  const temperature = text.match(/\b(M?\d{2})\/(?:M?\d{2}|\/\/)?(?=\s|$)/), a = raw.split(/\b(?:FCST|TEMPO|BECMG)\b/)[0].match(/\bA(\d{4})\b/), q = text.match(/\bQ(\d{4})\b/);
  let direction = wind && /^\d+$/.test(wind[1]) && +wind[1] <= 360 ? +wind[1] : null;
  const codes = metarWeatherCodes(text);
  const cloud = ['OVC','BKN','SCT','FEW'].find(code => new RegExp('\\b' + code + '\\d').test(text));
  const weather = codes.length ? codes.map(token => weatherToken(token)).join('・') : /\bCAVOK\b/.test(text) ? '良好（CAVOK）' : /\b(?:CLR|SKC|NSC)\b/.test(text) ? '晴れ' : cloud ? ({ OVC:'曇り', BKN:'雲多め', SCT:'散在する雲', FEW:'少量の雲' })[cloud] : null;
  // Only the prevailing visibility immediately after wind/variation; never RVR or cloud digits.
  const afterWind = wind ? text.slice(wind.index + wind[0].length).replace(/^\s+\d{3}V\d{3}\b/, '').trim() : '';
  const metres = afterWind.match(/^(\d{4})(?:\s|$)/), miles = afterWind.match(/^(P|M)?(?:(\d+)\s+)?(\d+)(?:\/(\d+))?SM\b/);
  let visibility = metres ? +metres[1] / 1000 : null, visibilityQualifier = metres?.[1] === '9999' ? '≥' : '';
  if (metres?.[1] === '9999') visibility = 10;
  if (metres?.[1] === '0000') { visibility = .05; visibilityQualifier = '<'; }
  if (miles && (!miles[4] || +miles[4] > 0)) { visibility = ((+miles[2] || 0) + +miles[3] / (miles[4] ? +miles[4] : 1)) * 1.609344; visibilityQualifier = miles[1] === 'P' ? '>' : miles[1] === 'M' ? '<' : ''; }
  if (/\bCAVOK\b/.test(text)) { visibility = 10; visibilityQualifier = '≥'; }
  const layers = [...text.matchAll(/\b(BKN|OVC|VV)(\d{3}|\/\/\/)(?:CB|TCU)?\b/g)];
  const ceilingUnknown = /\b(?:BKN|OVC|VV)\/\/\//.test(text);
  const ceiling = ceilingUnknown ? null : layers.length ? Math.min(...layers.map(layer => +layer[2] * 100)) : null;
  const ceilingStatus = ceilingUnknown ? '欠測' : ceiling !== null ? 'BKN・OVC・VV' : /\b(?:CAVOK|NSC|NCD|CLR|SKC|(?:FEW|SCT)\d{3}(?:CB|TCU)?)\b/.test(text) ? '報告層なし' : '欠測';
  return { station:'RJTU', time, raw:raw.trim(), direction, speed:value(wind?.[2]), gust:value(wind?.[3]), visibility, visibilityQualifier, ceiling, ceilingStatus, variable:wind?.[1] === 'VRB', range:range ? [+range[1], +range[2]] : null, temperature:temperature ? +(temperature[1].replace('M','-')) : null, qnh:a ? +a[1] / 100 : q ? +q[1] / HPA_PER_INHG : null, weather };
}
function metarWeatherCodes(text) { return text.split(/\s+/).filter(token => /^(?:VC)?TS$/.test(token) || /^[+-]?(?:VC)?(?:MI|PR|BC|DR|BL|SH|TS|FZ)?(?:DZ|RA|SN|SG|IC|PL|GR|GS|UP|BR|FG|FU|VA|DU|SA|HZ|PY|PO|SQ|FC|SS|DS){1,3}$/.test(token)); }
// Presentation colors only; independent of wind/visibility/ceiling caution thresholds.
export function weatherColor(code, raw) {
  if (typeof raw === 'string') {
    const text=raw.split(/\b(?:RMK|TEMPO|BECMG|NOSIG)\b/)[0],codes=metarWeatherCodes(text);
    if (codes.some(c=>c.includes('TS'))) return 'red';
    if (codes.some(c=>c.includes('FG'))) return 'orange';
    const precipitation=c=>/(?:DZ|RA|SN|SG|IC|PL|GR|GS)/.test(c);
    if (codes.some(c=>c.startsWith('+')&&precipitation(c))) return 'orange';
    if (codes.some(precipitation)) return 'yellow';
    if (codes.some(c=>c.includes('BR'))) return 'yellow';
    if (codes.length) return '';
    return /\b(?:CAVOK|CLR|SKC|NSC|(?:FEW|SCT|BKN|OVC)\d{3}(?:CB|TCU)?)\b/.test(text) ? 'green' : 'gray';
  }
  if ([0,1,2,3].includes(code)) return 'green';
  if ([82,95,96,97,99].includes(code)) return 'red';
  if ([55,57,65,67,75,86].includes(code)) return 'orange';
  if ([51,53,56,61,63,66,71,73,77,80,81,85].includes(code)) return 'yellow';
  return [45,48].includes(code) ? 'orange' : 'gray';
}
export function higherWeatherColor(...colors) {
  const rank={'':-1,gray:0,green:1,yellow:2,orange:3,red:4};
  return colors.reduce((a,b)=>rank[b]>rank[a]?b:a,'');
}
export function rainColor(value) { return number(value) === null || value < 0 ? 'gray' : value >= 30 ? 'red' : value >= 20 ? 'orange' : value > 0 ? 'yellow' : 'green'; }
export function weatherAttention(code,raw,visibility,rain=null) { return higherWeatherColor(weatherColor(code,raw),caution('visibility',visibility),rain === null || rain === 0 ? '' : rainColor(rain)); }
export function hourlyRain(data,index) {
  if (index < 0) return null;
  const rain=data?.hourly_units?.rain === 'mm' ? number(data.hourly?.rain?.[index]) : null,showers=data?.hourly_units?.showers === 'mm' ? number(data.hourly?.showers?.[index]) : null;
  return rain === null || rain < 0 ? null : data.modelSource === 'MSM' ? rain : showers === null || showers < 0 ? null : rain+showers;
}
export function weatherPhenomena(code,raw) {
  if (typeof raw === 'string') {
    const text=raw.split(/\b(?:RMK|TEMPO|BECMG|NOSIG)\b/)[0],codes=metarWeatherCodes(text);
    if (!codes.length && weatherColor(null,text) === 'gray') return null;
    return [['thunder',/TS/],['fog',/FG/],['mist',/BR/],['rain',/DZ|RA/]].filter(([,pattern])=>codes.some(c=>pattern.test(c))).map(([kind])=>kind);
  }
  if (number(code) === null || !Object.hasOwn(WEATHER,code)) return null;
  return [['thunder',[95,96,97,99]],['fog',[45,48]],['rain',[51,53,55,56,57,61,63,65,66,67,80,81,82]]].filter(([,codes])=>codes.includes(code)).map(([kind])=>kind);
}
function weatherToken(token) {
  const names = [['TS','雷'],['RA','雨'],['DZ','霧雨'],['SN','雪'],['GR','ひょう'],['GS','あられ'],['FG','霧'],['BR','もや'],['HZ','煙霧'],['SQ','スコール'],['FC','ろうと雲'],['FU','煙']];
  const found = names.filter(([code]) => token.includes(code)).map(([,name]) => name).join('・');
  return (token.startsWith('-') ? '弱い' : token.startsWith('+') ? '強い' : '') + (token.includes('SH') ? 'しゅう性の' : '') + (found || token);
}
export function parseNoaa(text) {
  const lines = text.trim().split(/\r?\n/), stamp = lines[0]?.match(/^(\d{4})\/(\d{2})\/(\d{2}) (\d{2}):(\d{2})$/);
  if (!stamp) return null;
  const time = Date.UTC(+stamp[1], +stamp[2] - 1, +stamp[3], +stamp[4], +stamp[5]);
  const date = new Date(time);
  if ([date.getUTCFullYear(),date.getUTCMonth()+1,date.getUTCDate(),date.getUTCHours(),date.getUTCMinutes()].some((part,i)=>part !== +stamp[i+1])) return null;
  return parseMetar(lines.slice(1).join(' '), time);
}
export const WEATHER = { 0:'快晴', 1:'晴れ', 2:'晴れ時々曇り', 3:'曇り', 45:'霧', 48:'着氷性の霧', 51:'弱い霧雨', 53:'霧雨', 55:'強い霧雨', 56:'弱い着氷性霧雨', 57:'着氷性霧雨', 61:'弱い雨', 63:'雨', 65:'強い雨', 66:'弱い着氷性の雨', 67:'着氷性の雨', 71:'弱い雪', 73:'雪', 75:'強い雪', 77:'霧雪', 80:'弱いにわか雨', 81:'にわか雨', 82:'強いにわか雨', 85:'弱いにわか雪', 86:'強いにわか雪', 95:'雷雨', 96:'雷雨・ひょう', 97:'強い雷雨', 99:'強い雷雨・ひょう' };
export function forecastModel(msm, existing, now = Date.now()) {
  if (!fresh(modelCurrent(msm),now)) return existing ? {...existing,modelSource:'BM'} : null;
  const extraFresh = fresh(modelCurrent(existing),now), times = msm.hourly?.time || [], index = time => existing?.hourly?.time?.indexOf(time) ?? -1;
  const extra = (key,time,unit) => { const i=index(time); return extraFresh && i >= 0 && existing.hourly_units?.[key] === unit ? number(existing.hourly[key]?.[i]) : null; };
  return { ...msm, modelSource:'MSM',
    current:{...msm.current,wind_gusts_10m:extraFresh && existing.current.time === msm.current.time && existing.current_units?.wind_speed_10m === 'kn' ? number(existing.current.wind_gusts_10m) : null},
    hourly_units:{...msm.hourly_units,visibility:'m'},
    hourly:{...msm.hourly,wind_gusts_10m:times.map(time=>extra('wind_gusts_10m',time,'kn')),visibility:times.map(time=>extra('visibility',time,'m'))}
  };
}
export function modelCurrent(data) {
  const c = data?.current;
  if (!c || number(c.time) === null) return null;
  const knots = data.current_units?.wind_speed_10m === 'kn', p = number(c.surface_pressure), index = data.hourly?.time?.indexOf(Math.floor(c.time / 3600) * 3600) ?? -1;
  const visibility = index >= 0 && data.hourly_units?.visibility === 'm' && number(data.hourly.visibility?.[index]) !== null ? data.hourly.visibility[index] / 1000 : null;
  return { time:c.time * 1000, direction:knots ? number(c.wind_direction_10m) : null, speed:knots ? number(c.wind_speed_10m) : null, gust:knots ? number(c.wind_gusts_10m) : null, visibility, temperature:number(c.temperature_2m), qnh:p !== null && p > 500 && p < 1100 ? p / Math.pow(1 - SITE.elevation / 44330.76923, 5.25588) / HPA_PER_INHG : null, weather:WEATHER[c.weather_code] || null };
}
export function pressureTrend(current, previous) {
  if (!current?.source || current.source !== previous?.source || number(current.qnh) === null || number(previous?.qnh) === null || number(current.time) === null || number(previous.time) === null || current.time <= previous.time || current.time - previous.time > 10800000) return '';
  const delta = Math.round(current.qnh * 100) - Math.round(previous.qnh * 100);
  return delta > 0 ? '↑' : delta < 0 ? '↓' : '→';
}
export function sunsetTime(data, now = Date.now()) {
  const day = time => new Date(time + 32400000).toISOString().slice(0,10);
  return fresh(modelCurrent(data),now) && data?.daily_units?.sunset === 'unixtime' ? (data.daily?.sunset || []).find(time => number(time) !== null && day(time * 1000) === day(now)) * 1000 || null : null;
}
function rainAt(data,index) {
  if (index < 0) return null;
  const h=data?.hourly,u=data?.hourly_units,code=number(h?.weather_code?.[index]);
  const rain=u?.rain === 'mm' ? number(h?.rain?.[index]) : null, showers=u?.showers === 'mm' ? number(h?.showers?.[index]) : null;
  return data?.modelSource === 'MSM' ? rain !== null ? rain > 0 : null : rain !== null && showers !== null ? rain + showers > 0 : code !== null && ![95,96,99].includes(code) ? [51,53,55,56,57,61,63,65,66,67,80,81,82].includes(code) : null;
}
export function forecastRows(data, now = Date.now()) {
  const hourly = data?.hourly, units = data?.hourly_units, first = Math.floor(now / 3600000) * 3600000 + 3600000;
  let previous = fresh(modelCurrent(data), now) ? classify(modelCurrent(data)).code : null, viaVariable = false;
  let previousCode=previous, previousRain=rainAt(data,hourly?.time?.indexOf(first / 1000 - 3600) ?? -1);
  return Array.from({ length:12 }, (_, i) => {
    const time = first + i * 3600000, index = hourly?.time?.indexOf(time / 1000) ?? -1;
    const wind = index >= 0 && units?.wind_speed_10m === 'kn' ? { direction:number(hourly.wind_direction_10m?.[index]), speed:number(hourly.wind_speed_10m?.[index]), gust:number(hourly.wind_gusts_10m?.[index]) } : null;
    const result = classify(wind), known = ['01','19'].includes(result.code), change = known && ['01','19'].includes(previous) && previous !== result.code ? `${previous} → ${result.code}${viaVariable ? '（VRB経由）' : ''}` : result.code === 'VRB' && ['01','19'].includes(previousCode) ? `${previousCode} → VRB` : '';
    previousCode=result.code;
    if (known) { previous = result.code; viaVariable = false; } else if (result.code === 'VRB') viaVariable = true; else { previous = null; viaVariable = false; }
    const visibility = index >= 0 && units?.visibility === 'm' && number(hourly.visibility?.[index]) !== null ? hourly.visibility[index] / 1000 : null;
    const code = index >= 0 ? number(hourly.weather_code?.[index]) : null;
    const rainy=rainAt(data,index), rainChange=rainy === true && previousRain === false ? 'start' : rainy === false && previousRain === true ? 'end' : rainy === true && previousRain === null ? 'unknown-start' : '';
    previousRain=rainy;
    const alerts = [['wind',wind?.speed,'風速'],['wind',wind?.gust,'ガスト'],['visibility',visibility,'視程']].flatMap(([kind,value,label]) => caution(kind,value) ? [{label,value,level:caution(kind,value),unit:kind === 'visibility' ? 'km' : 'kt',source:label === '風速' ? data?.modelSource || 'BM' : 'BM'}] : []);
    return { time, wind, visibility, rainy, rainChange, weather:WEATHER[code] || null, alerts, ...result, change, reference:vrbReference(wind) };
  });
}
export const forecastURL = 'https://api.open-meteo.com/v1/forecast?' + new URLSearchParams({ latitude:SITE.lat, longitude:SITE.lon, elevation:SITE.elevation, current:'temperature_2m,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m', hourly:'wind_speed_10m,wind_direction_10m,wind_gusts_10m,visibility,weather_code,rain,showers,surface_pressure', daily:'sunset', wind_speed_unit:'kn', timeformat:'unixtime', timezone:'Asia/Tokyo', forecast_days:'2' });
const msm = new URL(forecastURL);
msm.searchParams.set('models','jma_msm');
msm.searchParams.delete('daily');
msm.searchParams.set('current','temperature_2m,weather_code,surface_pressure,wind_speed_10m,wind_direction_10m');
msm.searchParams.set('hourly','wind_speed_10m,wind_direction_10m,temperature_2m,surface_pressure,weather_code,rain');
export const msmURL = msm.href;
