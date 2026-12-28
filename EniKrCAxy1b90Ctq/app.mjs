import { RUNWAY_TRUE, number, fresh, classify, modelCurrent, forecastRows, forecastURL } from './core.mjs';
const $ = id => document.getElementById(id), KEY = 'oyasumi.EniKrCAxy1b90Ctq.weather.v1', METAR_URL = 'https://raw.githubusercontent.com/tomowo985250z-cmyk/oyasumi/main/EniKrCAxy1b90Ctq/metar.json';
let saved = {}, busy = false, failures = [], checkedAt = null;
try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
const stamp = value => number(value) === null ? '—' : new Intl.DateTimeFormat('ja-JP', { timeZone:'Asia/Tokyo', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false }).format(value);
const hour = value => new Intl.DateTimeFormat('ja-JP', { timeZone:'Asia/Tokyo', hour:'2-digit', minute:'2-digit', hour12:false }).format(value);
const fmt = (value, digits = 1) => number(value) === null ? '—' : value.toFixed(digits).replace(/\.0$/, '');
function appearance() { const value = ['light','dark'].includes(saved.appearance) ? saved.appearance : 'auto'; $('appearance').value = value; if (value === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = value; }
function store() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} }
function fit() { for (const n of document.querySelectorAll('.readings strong')) { n.style.fontSize = ''; const max = n.parentElement.clientWidth - (n.nextElementSibling?.getBoundingClientRect().width || 0) - 7; let size = parseFloat(getComputedStyle(n).fontSize); while (n.getBoundingClientRect().width > max && size > 16) n.style.fontSize = `${--size}px`; } }
function render() {
  const now = Date.now(), observed = saved.metar?.station === 'RJTU' && fresh(saved.metar, now) ? saved.metar : null, model = modelCurrent(saved.model), current = observed || (fresh(model, now) ? model : null), result = classify(current);
  $('runway').textContent = result.code; $('runway-reason').textContent = result.reason; $('kind').textContent = observed ? '実況 · METAR' : current ? '推定 · 気象モデル' : '欠測 · 有効な現在値なし';
  $('direction').textContent = current?.speed === 0 ? '静穏' : current?.variable ? 'VRB' : fmt(current?.direction, 0); $('direction').nextElementSibling.hidden = current?.speed === 0 || !!current?.variable;
  $('speed').textContent = fmt(current?.speed); $('gust').textContent = fmt(current?.gust); $('gust-kind').textContent = observed ? 'METAR G' : '推定';
  $('qnh').textContent = number(current?.qnh) === null ? '—' : current.qnh.toFixed(2); $('qnh-kind').textContent = observed ? '実況' : '推定';
  $('temperature').textContent = fmt(current?.temperature); $('weather').textContent = current?.weather || '—';
  $('observation-time').textContent = `${observed ? '観測' : 'モデル有効'}時刻 ${stamp(current?.time)} JST`;
  const old = saved.metar?.time && !observed ? `最終METAR ${stamp(saved.metar.time)} JST（古い報告・実況不使用）。` : observed ? '有効なRJTU METARを優先表示。' : '有効なRJTU METARなし。';
  $('availability').textContent = old + (current && !observed ? ' 現在値はモデル推定です。' : '') + (failures.length ? ` 取得失敗：${failures.join('・')}。保存値があっても時刻で有効性を判定します。` : '');
  $('source-status').textContent = `METAR：${saved.metar?.source || '未取得'}（配信確認 ${stamp(saved.metarFetchedAt)} JST）。モデル：${saved.model ? 'Open-Meteo' : '未取得'}（取得 ${stamp(saved.modelFetchedAt)} JST）。${failures.length ? '現在の取得失敗：' + failures.join('・') : ''}`;
  $('metar-raw').textContent = saved.metar?.raw || 'METAR未取得';
  const rows = forecastRows(saved.model, now), next = rows.find(row => row.change);
  $('next-change').textContent = next ? `${hour(next.time)}頃　${next.change}` : rows.some(row => row.wind) ? '12時間内の01／19切替予想なし' : '切替予想 —（予報欠測）';
  $('hours').replaceChildren(...rows.map(row => {
    const node = document.createElement('div'); node.className = 'hour' + (row.change ? ' change' : '');
    const time = document.createElement('time'); time.dateTime = new Date(row.time).toISOString(); time.textContent = hour(row.time); node.append(time);
    for (const [value, css] of [[row.code,'code'],[fmt(row.wind?.direction,0),''],[fmt(row.wind?.speed),'']]) { const span = document.createElement('span'); span.textContent = value; span.className = css; node.append(span); }
    if (row.change) { const label = document.createElement('span'); label.className = 'change-label'; label.textContent = '切替予想 ' + row.change; node.append(label); }
    return node;
  }));
  $('updated').textContent = `最終取得 ${stamp(saved.retrievedAt)} JST${checkedAt ? ' ／ 確認 ' + hour(checkedAt) : ''}${!navigator.onLine ? ' · オフライン' : ''}`;
  requestAnimationFrame(fit);
}
async function json(url) { const r = await fetch(url, { cache:'no-store', signal:AbortSignal.timeout(12000) }); if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }
async function refresh() {
  if (busy) return; busy = true; $('refresh').disabled = true; failures = [];
  const results = await Promise.allSettled([json(METAR_URL + '?t=' + Math.floor(Date.now() / 300000)), json(forecastURL)]);
  let success = false;
  if (results[0].status === 'fulfilled' && results[0].value?.station === 'RJTU') { saved.metar = results[0].value; saved.metarFetchedAt = Date.now(); success = true; } else failures.push('METAR配信');
  if (results[1].status === 'fulfilled' && results[1].value?.hourly?.time && results[1].value?.current) { saved.model = results[1].value; saved.modelFetchedAt = Date.now(); success = true; } else failures.push('予報');
  checkedAt = Date.now(); if (success) saved.retrievedAt = checkedAt; store(); busy = false; $('refresh').disabled = false; render();
}
appearance(); $('appearance').addEventListener('change', event => { saved.appearance = event.target.value; store(); appearance(); });
$('runway-info').textContent = `滑走路01：真方位 ${RUNWAY_TRUE.toFixed(2)}°、19：${(RUNWAY_TRUE + 180).toFixed(2)}°。AIPの磁気偏角参考値8°W（2022年）では磁方位約${(RUNWAY_TRUE + 8).toFixed(2)}°／${(RUNWAY_TRUE + 188).toFixed(2)}°。判定に磁気偏角の固定加算は行いません。`;
$('settings-open').addEventListener('click', () => $('settings').showModal()); $('settings-close').addEventListener('click', () => $('settings').close()); $('refresh').addEventListener('click', refresh);
new ResizeObserver(fit).observe(document.querySelector('.readings')); window.addEventListener('online', refresh); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
setInterval(() => { render(); if (!document.hidden) refresh(); }, 300000);
render(); refresh(); if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
