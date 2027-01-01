import { RUNWAY_TRUE, number, fresh, classify, crosswind, gustCrosswind, vrbReference, modelCurrent, forecastModel, forecastRows, forecastURL, msmURL, parseMetar, caution, pressureTrend, sunsetTime, weatherAttention, higherWeatherColor, hourlyRain } from './core.mjs';
import { fetchAmedas, amedasComparison } from './amedas.mjs';
import { fetchNowcast, nowcastView, nowcastColor } from './nowcast.mjs';
import { PHENOMENA, phenomenonStates, phenomenonWindows, windowText } from './phenomena.mjs';
const $ = id => document.getElementById(id), KEY = 'oyasumi.EniKrCAxy1b90Ctq.weather.v1', METAR_URL = 'https://raw.githubusercontent.com/tomowo985250z-cmyk/oyasumi/main/EniKrCAxy1b90Ctq/metar.json';
let saved = {}, busy = false, failures = [], checkedAt = null, settingsScroll = null;
try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
const stamp = value => number(value) === null ? '—' : new Intl.DateTimeFormat('ja-JP', { timeZone:'Asia/Tokyo', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false }).format(value);
const sourceStamp = value => number(value) === null ? '—' : new Intl.DateTimeFormat('ja-JP', { timeZone:'Asia/Tokyo', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false }).format(value) + ' JST';
const hour = value => new Intl.DateTimeFormat('ja-JP', { timeZone:'Asia/Tokyo', hour:'2-digit', minute:'2-digit', hour12:false }).format(value);
const fmt = (value, digits = 1) => number(value) === null ? '—' : value.toFixed(digits).replace(/\.0$/, '');
const ICONS = {
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  cloud:'<path d="M6 18h12a4 4 0 0 0 .5-8A6.5 6.5 0 0 0 6 8a5 5 0 0 0 0 10Z"/>',
  rain:'<path d="M6 14h12a3.5 3.5 0 0 0 .5-7A6 6 0 0 0 7 6a4 4 0 0 0-1 8Zm1 3-1 3m7-3-1 3m7-3-1 3"/>',
  snow:'<path d="M6 13h12a3.5 3.5 0 0 0 .5-7A6 6 0 0 0 7 5a4 4 0 0 0-1 8Zm1 3v6m-2-5 4 4m0-4-4 4m12-5v6m-2-5 4 4m0-4-4 4"/>',
  thunder:'<path d="M6 14h12a3.5 3.5 0 0 0 .5-7A6 6 0 0 0 7 6a4 4 0 0 0-1 8Zm7 1-3 4h4l-3 4"/>',
  fog:'<path d="M6 11h12a3.5 3.5 0 0 0 .5-7A6 6 0 0 0 7 3a4 4 0 0 0-1 8ZM3 15h18M5 19h14"/>',
  dry:'<path d="M12 2C10 6 5 10 5 15a7 7 0 0 0 12 5M19 15c0-2-1-4-2-5M3 21L21 3"/>',
  missing:'<path d="M9 8a3 3 0 1 1 5 2.2c-1.2.8-2 1.3-2 3.3M12 18h.01"/><circle cx="12" cy="12" r="10"/>',
  wind:'<path d="M3 8h12a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h5a3 3 0 1 1-3 3"/>',
  visibility:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  ceiling:'<path d="M6 13h12a3.5 3.5 0 0 0 .5-7A6 6 0 0 0 7 5a4 4 0 0 0-1 8ZM3 21h18m-9-5v3m-2-1 2 2 2-2"/>'
};
function cardIcon(id, type, level = '') {
  const card = $(id).closest('article'); let icon = card.querySelector('.card-icon');
  if (!icon) { icon = document.createElementNS('http://www.w3.org/2000/svg','svg'); for(const [key,value] of Object.entries({viewBox:'0 0 24 24','aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round','stroke-linejoin':'round',class:'card-icon'})) icon.setAttribute(key,value); card.append(icon); }
  icon.toggleAttribute('hidden',id !== 'weather' && !level); icon.setAttribute('data-caution',level); icon.dataset.symbol=type;
  if (icon.dataset.drawn !== type) { icon.innerHTML=ICONS[type]; icon.dataset.drawn=type; }
}
function weatherIcon(weather) {
  if (!weather) return 'missing';
  return /雷/.test(weather) ? 'thunder' : /雪|あられ|ひょう/.test(weather) ? 'snow' : /雨/.test(weather) ? 'rain' : /霧|もや|煙/.test(weather) ? 'fog' : /曇|雲/.test(weather) ? 'cloud' : /晴|良好/.test(weather) ? 'sun' : 'missing';
}
function helicopter(code,hero=false) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for (const [key,value] of Object.entries({viewBox:'0 0 64 40',class:'helicopter',fill:'currentColor','aria-hidden':'true','data-facing':code === '19' ? 'left' : 'right'})) svg.setAttribute(key,value);
  svg.innerHTML=`<g${code === '19' ? ' transform="translate(64 0) scale(-1 1)"' : ''}><path d="M61 20C61 17 55 16 47 16H39L23 1H16L25 16H13L6 9H2L6 20L2 31H6L13 24H25L16 39H23L39 24H47C55 24 61 23 61 20Z"/></g>`;
  if (hero) {
    svg.setAttribute('viewBox','0 0 70 60');
    svg.innerHTML=`<g transform="translate(35 30) rotate(${code === '19' ? -90 : 90}) translate(-30 -35)"><path d="M30 3 Q35 3 35 17 L35 27 L56 43 V49 L35 40 L34 58 L42 64 V68 L30 64 L18 68 V64 L26 58 L25 40 L4 49 V43 L25 27 V17 Q25 3 30 3Z"/></g>`;
  }
  return svg;
}
function runwayDisplay(node,code) {
  node.textContent=code;
  if (code === '01' || code === '19') node.prepend(helicopter(code));
}
function appearance() { const value = ['light','dark'].includes(saved.appearance) ? saved.appearance : 'auto'; $('appearance').value = value; if (value === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = value; }
function store() { try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch {} }
function fit() { for (const n of document.querySelectorAll('.readings strong')) { n.style.fontSize = ''; const max = n.parentElement.clientWidth - (n.nextElementSibling?.getBoundingClientRect().width || 0) - (n.previousElementSibling?.getBoundingClientRect().width || 0) - (n.previousElementSibling ? 12 : 7); let size = parseFloat(getComputedStyle(n).fontSize); while (n.getBoundingClientRect().width > max && size > 16) n.style.fontSize = `${--size}px`; } }
function forecastAlert(alert, tag = 'span', prefix = '') {
  const node=document.createElement(tag),source=document.createElement('small'),label={'風速':'強風注意','ガスト':'突風注意','視程':'視程低下注意'}[alert.label] || alert.label;
  node.dataset.caution=alert.level;node.textContent=`${prefix}${label} ${fmt(alert.value)} ${alert.unit} `;source.textContent=`(${alert.source})`;node.append(source);return node;
}
function weatherPeriod(kind,events,source,currentSource,now,currentColor,tag='p') {
  const node=document.createElement(tag),icon=document.createElementNS('http://www.w3.org/2000/svg','svg'),label=document.createElement('small');node.className='weather-period';node.dataset.phenomenon=kind;
  node.dataset.weatherColor=higherWeatherColor(...events.map(e=>e.color),events.some(e=>e.active)?currentColor:'');
  for(const [key,value]of Object.entries({viewBox:'0 0 24 24',class:'attention-icon',fill:'none',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))icon.setAttribute(key,value);icon.innerHTML=ICONS[PHENOMENA[kind].icon];node.append(icon,PHENOMENA[kind].name+' '+events.map(e=>(e.active?currentSource+'・':'予報 ')+windowText(e,now)).join(' ／ '));label.textContent='（'+source+'）';node.append(label);return node;
}
function renderWeatherTiming(modelData,rows,observed,current,now) {
  const hourStep=3600000,states=phenomenonStates(current?.weather?modelData?.current?.weather_code:null,current?.weather?observed?.raw:undefined),currentColor=weatherAttention(current?.weather?modelData?.current?.weather_code:null,current?.weather?observed?.raw:undefined,current?.visibility),currentSource=observed?'実況で発生中':'モデル推定で発生中';
  const samples=rows.map(row=>{const index=modelData?.hourly?.time?.indexOf(row.time/1000)??-1,rain=hourlyRain(modelData,index),code=modelData?.hourly?.weather_code?.[index];return {time:row.time,states:phenomenonStates(code,undefined,rain),color:weatherAttention(code,undefined,row.visibility,rain)};});
  for(const kind of ['thunder','fog','mist']){const events=phenomenonWindows(samples.map(s=>({...s,state:s.states[kind]})),states[kind],hourStep,now);if(events.length)$('forecast-alerts').append(weatherPeriod(kind,events,kind==='mist'?'予報未提供':(modelData?.modelSource||'欠測')+'・1時間予報',currentSource,now,currentColor));}
  const view=nowcastView(failures.includes('短時間降雨')?null:saved.nowcast,now),rainLines=[];
  if(view){const raw=saved.nowcast.samples,level=view.current?raw.find(s=>s.time===view.current.time)?.level:null,active=level===null?states.rain:level>0,near=raw.filter(s=>s.time>now).map(s=>({time:s.time,state:s.level===null?null:s.level>0,color:higherWeatherColor(nowcastColor(s.level),caution('visibility',current?.visibility))})),events=phenomenonWindows(near,active,300000,now);
    if(events.length){const nearSource=level===null?currentSource:'ナウキャスト解析で発生中',nearColor=higherWeatherColor(currentColor,nowcastColor(level));rainLines.push(weatherPeriod('rain',events,'気象庁ナウキャスト・5分予想',nearSource,now,nearColor,'span'));$('nowcast-summary').replaceChildren(weatherPeriod('rain',events,'気象庁ナウキャスト・5分予想',nearSource,now,nearColor,'span'));}}
  const far=samples.filter(s=>!view||s.time>view.until),events=phenomenonWindows(far.map(s=>({...s,state:s.states.rain})),view?null:states.rain,hourStep,now);
  if(events.length)rainLines.push(weatherPeriod('rain',events,(modelData?.modelSource||'欠測')+'・1時間予報'+(view?'（ナウキャスト範囲より先）':''),currentSource,now,currentColor,'span'));
  if(rainLines.length)$('next-rain').replaceChildren(...rainLines);
}
function renderNowcast(now, visibility) {
  const view = nowcastView(failures.includes('短時間降雨') ? null : saved.nowcast,now);
  $('nowcast-intensity').textContent = view?.current ? `${hour(view.current.time)}の降雨強度：${view.current.intensity}` : '降雨強度 —（有効な情報なし）';
  $('nowcast-summary').textContent = !view ? '開始・終了予想 —（未取得・欠測・古い情報）' : view.events.length ? view.events.slice(0,2).map(e => `${hour(e.from)}〜${hour(e.to)}頃 降雨${e.type === 'start' ? '開始' : '終了'}予想`).join(' ／ ') + (view.complete ? '' : '（欠測あり）') : view.complete ? view.rainy ? `${hour(view.until)}まで降雨継続予想` : `${hour(view.until)}まで降水域の予想なし` : '開始・終了予想 —（欠測あり）';
  const currentLevel=view?.current ? saved.nowcast.samples.find(s=>s.time===view.current.time)?.level : null,future=view ? saved.nowcast.samples.filter(s=>s.time>now&&s.level!==null) : [],maximum=future.length ? Math.max(...future.map(s=>s.level)) : null;
  const visibilityColor=caution('visibility',visibility),currentColor=higherWeatherColor(nowcastColor(currentLevel),visibilityColor),futureColor=higherWeatherColor(nowcastColor(!view?.complete&&maximum===0?null:maximum),visibilityColor);
  $('nowcast-intensity').dataset.weatherColor=currentColor;$('nowcast-summary').dataset.weatherColor=futureColor;
  const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');for(const [key,value]of Object.entries({viewBox:'0 0 24 24',class:'nowcast-weather',fill:'none',stroke:'currentColor','stroke-width':'1.5','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true','data-symbol':currentLevel===null?'missing':currentLevel>0?'rain':'dry'}))icon.setAttribute(key,value);icon.innerHTML=ICONS[icon.dataset.symbol];$('nowcast-intensity').prepend(icon);
  $('nowcast-time').textContent = view ? `解析 ${sourceStamp(view.base)} ／ ${stamp(view.until)} JSTまでの予想（5分間隔）` : '予報時刻 —。更新して最新情報を確認してください。';
}
function render() {
  const parsed = parseMetar(saved.metar?.raw, saved.metar?.time), { visibility = null, visibilityQualifier = '', ceiling = null, ceilingStatus = '欠測' } = parsed || {};
  const now = Date.now(), observed = parsed && fresh(saved.metar, now) ? { ...saved.metar, visibility, visibilityQualifier, ceiling, ceilingStatus } : null, modelData = forecastModel(saved.msm,saved.model,now), model = modelCurrent(modelData), current = observed || (fresh(model, now) ? model : null), result = classify(current);
  const reference=vrbReference(current),heroDirection=['01','19'].includes(result.code) ? result.code : reference.slice(-2),heroCode=document.createElement('span');
  heroCode.className='runway-code';heroCode.textContent=result.code;$('runway').replaceChildren(...(heroDirection ? [helicopter(heroDirection,true)] : []),heroCode);
  $('runway').classList.toggle('has-direction',!!heroDirection);$('runway').dataset.code=result.code;
  $('runway-reason').textContent = result.reason; $('kind').textContent = observed ? '実況 · METAR' : current ? `推定 · ${modelData.modelSource}` : '欠測 · 有効な現在値なし';
  $('vrb-reference').textContent=reference.slice(-2);$('vrb-reference').hidden=!reference;
  const nearby = amedasComparison(failures.includes('周辺観測') ? null : saved.amedas,saved.msm,result.code,now);
  renderNowcast(now,current?.visibility);
  $('amedas-note').textContent = nearby.text; $('amedas-note').hidden = !nearby.text; $('amedas-note').dataset.caution = nearby.caution;
  $('amedas-note').title = `宇都宮41277 ${stamp(saved.amedas?.time)} JST 観測 × 同時刻帯MSM（飛行場の実況ではありません）`;
  $('amedas-status').textContent = `宇都宮41277 観測 ${sourceStamp(saved.amedas?.time)} / 取得 ${stamp(saved.amedasFetchedAt)} JST${nearby.text ? '' : '（有効な比較なし）'}`;
  $('direction').textContent = current?.speed === 0 ? '静穏' : current?.variable ? 'VRB' : fmt(current?.direction, 0); $('direction').nextElementSibling.hidden = current?.speed === 0 || !!current?.variable;
  $('speed').textContent = fmt(current?.speed); $('gust').textContent = fmt(current?.gust); $('gust-kind').textContent = observed ? '実況' : 'BM';
  const cross = crosswind(current), gustCross = gustCrosswind(current);
  $('crosswind').textContent = cross === null ? '—' : cross.toFixed(1);
  $('gust-crosswind').textContent = gustCross === null ? '—' : gustCross.toFixed(1);
  $('gust-crosswind').title = observed ? 'METARの風向と最大瞬間風速から推定' : current ? `${modelData.modelSource}の風向とBMの最大瞬間風速から推定` : '推定不可';
  $('crosswind-kind').textContent = cross === null ? '欠測' : observed ? '実況' : '推定';
  $('crosswind-kind').title = observed ? 'METAR実況の風から算出' : current ? `${modelData.modelSource}の風から算出（モデル推定）` : '風向・風速欠測';
  $('qnh').textContent = number(current?.qnh) === null ? '—' : current.qnh.toFixed(2); $('qnh-kind').textContent = observed ? '実況' : modelData?.modelSource || '欠測';
  let priorPressure,pressureSource;
  if (observed) {
    priorPressure=parseMetar(saved.previousMetar?.raw,saved.previousMetar?.time);
    pressureSource=saved.metar.source ? 'METAR:' + saved.metar.source : '';
    if (priorPressure) priorPressure={...priorPressure,source:saved.previousMetar.source ? 'METAR:' + saved.previousMetar.source : ''};
  } else if (current) {
    pressureSource=modelData.modelSource;
    const t=Math.floor(current.time / 3600000) * 3600 - 3600,i=modelData.hourly?.time?.indexOf(t) ?? -1;
    if (i >= 0 && modelData.hourly_units?.surface_pressure === 'hPa') priorPressure={...modelCurrent({...modelData,current:{...modelData.current,time:t,surface_pressure:modelData.hourly.surface_pressure?.[i]}}),source:pressureSource};
  }
  const trend=pressureTrend({...current,source:pressureSource},priorPressure);
  $('qnh-trend').textContent=trend; $('qnh-trend').hidden=!trend;
  $('qnh-trend').title=trend ? `同一取得元の${stamp(priorPressure.time)} JSTと比較（表示桁で判定）` : '';
  $('temperature').textContent = fmt(current?.temperature); $('weather').textContent = current?.weather || '—';
  $('visibility').textContent = `${current?.visibilityQualifier || ''}${fmt(current?.visibility,2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')}`;
  $('ceiling').textContent = fmt(current?.ceiling,0); $('ceiling-kind').textContent = observed ? number(current.ceiling) !== null ? '実況' : current.ceilingStatus || '欠測' : '欠測';
  $('ceiling-card').hidden = !observed;
  $('visibility-kind').textContent = number(current?.visibility) === null ? '欠測' : observed ? '実況' : 'BM';
  for (const id of ['gust-kind','visibility-kind']) $(id).title = observed ? 'METAR実況' : 'Open-Meteo Best Match（モデル推定）';
  for (const [id,kind,value] of [['speed','wind',current?.speed],['crosswind','wind',cross],['gust-crosswind','wind',gustCross],['gust','wind',current?.gust],['visibility','visibility',current?.visibility],['ceiling','ceiling',current?.ceiling]]) $(id).dataset.caution = caution(kind,value);
  const weatherTone=weatherAttention(current?.weather ? modelData?.current?.weather_code : null,current?.weather ? observed?.raw : undefined,current?.visibility);
  $('weather').dataset.weatherColor=weatherTone;cardIcon('weather',weatherIcon(current?.weather));
  $('weather').closest('article').querySelector('.card-icon').dataset.weatherColor=weatherTone;
  cardIcon('crosswind','wind',caution('wind',Math.max(cross ?? 0,gustCross ?? 0)));
  for (const [id,type] of [['speed','wind'],['gust','wind'],['visibility','visibility'],['ceiling','ceiling']]) cardIcon(id,type,$(id).dataset.caution);
  $('observation-time').textContent = `${observed ? '観測' : 'モデル有効'}時刻 ${stamp(current?.time)} JST`;
  $('data-age').textContent = current ? `${observed ? '観測' : 'モデル有効時刻'}から${Math.max(0,Math.floor((now-current.time)/60000))}分経過` : '有効な現在値なし';
  const last = saved.metar?.lastReport || saved.metar;
  const old = last?.time && !observed ? `最終METAR ${stamp(last.time)} JST（有効な実況なし）。` : observed ? '有効なRJTU METARを優先表示。' : '有効なRJTU METARなし。';
  $('availability').textContent = old + (current && !observed ? ' 現在値はモデル推定です。' : '') + (failures.length ? ` 取得失敗：${failures.join('・')}。保存値があっても時刻で有効性を判定します。` : '');
  $('source-status').textContent = `METAR：${saved.metar?.source || '未取得'}（配信確認 ${stamp(saved.metarFetchedAt)} JST）。MSM：${saved.msm ? '気象庁 / Open-Meteo' : '未取得'}（取得 ${stamp(saved.msmFetchedAt)} JST）。BM：Open-Meteo Best Match（取得 ${stamp(saved.modelFetchedAt)} JST、ガスト有効時刻 ${stamp(saved.model?.current?.time * 1000)} JST）。${failures.length ? '現在の取得失敗：' + failures.join('・') : ''}` + (saved.metar?.providers || []).map(p=>` ${p.name}：${p.status}／最新電文 ${sourceStamp(p.latestTime)}／有効観測 ${sourceStamp(p.validTime)}。`).join('');
  $('metar-raw').textContent = saved.metar?.raw || (saved.metar?.lastReport?.raw ? '参考：古い電文・実況不使用\n' + saved.metar.lastReport.raw : 'METAR未取得');
  const rows = forecastRows(modelData, now), next = rows.find(row => row.change);
  $('forecast-model').textContent = `${modelData?.modelSource || 'MSM'}予報`;
  const complete=!!model && fresh(model,now) && classify(model).code !== '—' && rows.every(row=>row.code !== '—');
  $('next-change').textContent = next ? `${hour(next.time)}頃から${next.code} · ${next.change}${complete ? '' : '（欠測あり）'}` : complete ? '12時間内の01／19切替・VRB移行予想なし' : '切替予想 —（予報欠測あり）';
  const rainEvents=rows.filter(row=>row.rainChange),alerts = rows.flatMap(row => row.alerts.map(alert => ({...alert,time:row.time}))), firstAlerts = alerts.filter((alert,index) => alerts.findIndex(a => a.label === alert.label) === index);
  $('next-rain').textContent = rainEvents.length ? rainEvents.map(row=>row.rainChange === 'unknown-start' ? `${hour(row.time-3600000)}〜${hour(row.time)}頃 雨の予報（開始時刻不明）` : `${hour(row.time-3600000)}頃 降雨${row.rainChange === 'start' ? '開始' : '終了'}予想`).join(' ／ ') + (rows.some(row=>row.rainy === null) ? '（欠測あり）' : '') : rows.every(row => row.rainy === false) ? '12時間内の降雨予報なし' : rows.every(row=>row.rainy === true) ? '12時間内は降雨予報（開始・終了時刻不明）' : '降雨予報 —（欠測あり）';
  $('forecast-alerts').replaceChildren(...firstAlerts.map(alert => forecastAlert(alert,'p',`${hour(alert.time)}頃 `)));
  renderWeatherTiming(modelData,rows,observed,current,now);
  $('hours').replaceChildren(...rows.map(row => {
    const node = document.createElement('div'); node.className = 'hour' + (row.change ? ' change' : '');
    const time = document.createElement('time'); time.dateTime = new Date(row.time).toISOString(); time.textContent = hour(row.time); node.append(time);
    time.dataset.caution=caution('wind',Math.max(row.wind?.speed ?? 0,row.wind?.gust ?? 0)) || (row.change ? 'yellow' : '');
    for (const [value, css] of [[row.code,'code'],[fmt(row.wind?.direction,0),''],[fmt(row.wind?.speed),'']]) { const span = document.createElement('span'); span.textContent = value; span.className = css; if (css === 'code') { runwayDisplay(span,value);if (row.reference) { const ref = document.createElement('strong'); ref.className='vrb-reference';runwayDisplay(ref,row.reference.slice(-2));ref.setAttribute('aria-label','参考方位 ' + row.reference.slice(-2));span.append(ref); } } if (node.children.length === 3) span.dataset.caution=caution('wind',row.wind?.speed); node.append(span); }
    const weather=document.createElementNS('http://www.w3.org/2000/svg','svg');weather.setAttribute('viewBox','0 0 24 24');weather.setAttribute('class','forecast-weather');weather.setAttribute('role','img');weather.setAttribute('aria-label',row.weather || '天気欠測');const symbol=weatherIcon(row.weather),short={sun:'晴',cloud:/晴/.test(row.weather)?'晴曇':'曇',rain:'雨',snow:'雪',thunder:'雷',fog:/もや/.test(row.weather)?'靄':'霧',missing:'—'}[symbol];weather.innerHTML='<g transform="translate(4 0) scale(.68)">'+ICONS[symbol]+'</g>';const text=document.createElementNS('http://www.w3.org/2000/svg','text');for(const [key,value]of Object.entries({x:'12',y:'23','text-anchor':'middle','font-size':'8',stroke:'none',fill:'currentColor'}))text.setAttribute(key,value);text.textContent=short;weather.append(text);const weatherIndex=modelData?.hourly?.time?.indexOf(row.time/1000) ?? -1;weather.dataset.weatherColor=weatherAttention(row.weather ? modelData?.hourly?.weather_code?.[weatherIndex] : null,undefined,row.visibility,hourlyRain(modelData,weatherIndex));node.append(weather);
    if (row.change) { const label = document.createElement('span'); label.className = 'change-label'; label.textContent = '切替予想 ' + row.change; node.append(label); }
    if (row.alerts.length) { const label = document.createElement('span'); label.className='forecast-detail'; for(const alert of row.alerts) label.append(forecastAlert(alert)); node.append(label); }
    return node;
  }));
  const sunset=sunsetTime(saved.model,now);
  $('sunset').textContent=sunset ? `日の入り ${new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',hour:'2-digit',minute:'2-digit',hour12:false}).format(sunset)} JST · Open-Meteo` : '日の入り —（欠測）';
  $('updated').textContent = `最終取得 ${stamp(saved.retrievedAt)} JST${checkedAt ? ' ／ 確認 ' + hour(checkedAt) : ''}${!navigator.onLine ? ' · オフライン' : ''}`;
  requestAnimationFrame(fit);
}
async function json(url) { const r = await fetch(url, { cache:'no-store', signal:AbortSignal.timeout(12000) }); if (!r.ok) throw Error('HTTP ' + r.status); return r.json(); }
async function refresh() {
  if (busy) return; busy = true; $('refresh').disabled = true; failures = [];
  const results = await Promise.allSettled([json(METAR_URL + '?t=' + Math.floor(Date.now() / 600000)), json(msmURL), json(forecastURL), fetchAmedas(), fetchNowcast()]);
  let success = false;
  if (results[0].status === 'fulfilled' && results[0].value?.station === 'RJTU') { const incoming=results[0].value;if (parseMetar(incoming.raw,incoming.time) && parseMetar(saved.metar?.raw,saved.metar?.time) && incoming.time > saved.metar.time) saved.previousMetar=saved.metar;saved.metar = incoming; saved.metarFetchedAt = Date.now(); success = true; } else failures.push('METAR配信');
  for (const [index,key,label] of [[1,'msm','MSM予報'],[2,'model','BM補助予報']]) {
    if (results[index].status === 'fulfilled' && Array.isArray(results[index].value?.hourly?.time) && number(results[index].value?.current?.time) !== null) { saved[key] = results[index].value; saved[key+'FetchedAt'] = Date.now(); success = true; } else failures.push(label);
  }
  if (results[3].status === 'fulfilled') { saved.amedas = results[3].value; saved.amedasFetchedAt = Date.now(); success = true; } else failures.push('周辺観測');
  if (results[4].status === 'fulfilled') { saved.nowcast = results[4].value; success = true; } else { saved.nowcast = null; failures.push('短時間降雨'); }
  checkedAt = Date.now(); if (success) saved.retrievedAt = checkedAt; store(); busy = false; $('refresh').disabled = false; render();
}
appearance(); $('appearance').addEventListener('change', event => { saved.appearance = event.target.value; store(); appearance(); });
$('runway-info').textContent = `滑走路01：真方位 ${RUNWAY_TRUE.toFixed(2)}°、19：${(RUNWAY_TRUE + 180).toFixed(2)}°。AIPの磁気偏角参考値8°W（2022年）では磁方位約${(RUNWAY_TRUE + 8).toFixed(2)}°／${(RUNWAY_TRUE + 188).toFixed(2)}°。判定に磁気偏角の固定加算は行いません。`;
$('settings-open').addEventListener('click', () => {
  if ($('settings').open) return;
  const root = document.documentElement;
  settingsScroll = {x:window.scrollX,y:window.scrollY};
  root.style.setProperty('--settings-scroll-top',`${-settingsScroll.y}px`);
  root.style.setProperty('--settings-scrollbar',`${Math.max(0,innerWidth-root.clientWidth)}px`);
  root.classList.add('settings-open'); $('settings').showModal();
});
$('settings').addEventListener('close', () => {
  if (!settingsScroll) return;
  const root = document.documentElement, {x,y} = settingsScroll;
  root.classList.remove('settings-open'); root.style.removeProperty('--settings-scroll-top'); root.style.removeProperty('--settings-scrollbar');
  settingsScroll = null; window.scrollTo(x,y);
});
$('settings-close').addEventListener('click', () => $('settings').close()); $('refresh').addEventListener('click', refresh);
new ResizeObserver(() => requestAnimationFrame(fit)).observe(document.querySelector('.readings')); document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
window.addEventListener('pageshow', event => { if (event.persisted && !document.hidden) refresh(); });
setInterval(() => { if (!document.hidden) render(); }, 60000);
render(); refresh(); if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js', { updateViaCache:'none' }).catch(() => {});
