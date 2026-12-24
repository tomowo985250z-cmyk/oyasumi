export const COMPANIES={canbas:'キャンバス',kringle:'クリングルファーマ',joby:'Joby Aviation',medrx:'メドレックス（4586）'};
export const RUBRIC_VERSION=5;
export const CATEGORIES={overseas:'30日以内の上昇材料',industry:'実現確度・時期',partnership:'現在株価からの上値余地',development:'株価・需給',novelty:'下落リスクの低さ'};
export const CATEGORY_LABELS=CATEGORIES;
export const WEIGHTS={overseas:30,industry:25,partnership:15,development:15,novelty:15};
export const RULES={
 overseas:'評価日から30日後までに日程を特定できる未実現材料のみ。同一製品・地域・事象は1件、最重要材料の点を採用。既知の予定は基本点の60%を上限とし、発表後15%以上上昇済みなら更に半減。織り込み済みと確認した材料は除外。',
 industry:'上昇材料と同じ30日内の予定について、公式の確定予定20点・会社計画12点・本文確認済みの第三者報道8点に、日程の明確さを最大5点加算。時期不明や期間が30日を超える予定は未評価。',
 partnership:'30日内の根拠付き価格シナリオがある場合のみ、現在株価からの差を評価（上昇率30%で15点を上限）。時価総額と売上の比率や過去高値から目標株価を作らない。',
 development:'最新の無料日次データを使用。直近20営業日の騰落を最大6点、20日線との位置を最大5点、直近出来高と直前20日平均の比較を最大4点。高値圏の急騰は過熱分を減点。',
 novelty:'今後30日以内の確認できる希薄化・資金繰り・開発・規制等の下落要因を減点。リスク情報の十分な確認範囲がない場合は未評価とし、「見つからない」だけで安全性を加点しない。'
};
export const day=at=>new Date(Date.parse(at)+9*3600000).toISOString().slice(0,10);
export const addDay=(date,n)=>new Date(Date.parse(date+'T00:00:00Z')+n*86400000).toISOString().slice(0,10);
export const evaluationWindow=at=>({start:day(at),end:addDay(day(at),30),days:30});
export const titleKey=v=>String(v||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
export function safeURL(v){try{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)return null;u.hash='';for(const k of [...u.searchParams.keys()])if(k.startsWith('utm_'))u.searchParams.delete(k);return u.href;}catch{return null;}}
export function uniqueEvidence(entries){const seen=new Set();return entries.filter(e=>{const url=safeURL(e.url),key=e.topicId||e.eventTopic||titleKey(e.title);if(!url||!key||seen.has(key))return false;seen.add(key);return true;});}
export function previousDay(history,at){return history.filter(h=>h.day===addDay(day(at),-1)&&h.rubricVersion===RUBRIC_VERSION).at(-1)||null;}
export function temperatureSummary(d){const count=d.assessed??0,sum=d.subtotal??0,maximum=d.assessedMax??count*20;return {percent:maximum?Math.round(sum/maximum*100):null,provisional:count>0&&count<5,assessed:count};}
export function trendClass(current,previous){return !Number.isFinite(current)||!Number.isFinite(previous)||current===previous?'':current>previous?'is-up':'is-down';}
export function scoreBand(percent){return !Number.isFinite(percent)?'unknown':percent>=75?'red':percent>=50?'yellow':percent>=25?'green':'blue';}
export function inWindow(value,days,at){if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))return null;const date=/^\d{4}-\d{2}-\d{2}$/.test(value)?value:day(value);return date>=addDay(day(at),1-days)&&date<=day(at);}
function dateRange(value,end=false){
 if(typeof value!=='string')return null;
 if(/^\d{4}-\d{2}-\d{2}$/.test(value)){const d=new Date(value+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===value?value:null;}
 if(/^\d{4}-\d{2}$/.test(value)&&+value.slice(5)>=1&&+value.slice(5)<=12)return end?new Date(Date.UTC(+value.slice(0,4),+value.slice(5),0)).toISOString().slice(0,10):value+'-01';
 if(/^\d{4}$/.test(value))return value+(end?'-12-31':'-01-01');
 return null;
}
export function futureRange(item,at){
 const fields=item.fields||{},text=[item.title,item.detail,item.original,item.forwardText,item.dateText].filter(v=>typeof v==='string').join(' ');
 let date=item.eventDate||item.expectedAt||fields['予定日']||fields['開催日']||fields['期限日']||item.date;
 let end=item.eventDateEnd||item.dateEnd;
 if(!date&&/予定|見込|計画|will|expected|scheduled|plans?\s+to|upcoming/i.test(text)){
  const m=text.match(/\b(20\d{2})[-/年](\d{1,2})[-/月](\d{1,2})日?/);
  if(m)date=m[1]+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0');
  else {const en=text.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+\d{1,2},?\s+20\d{2}/i);if(en&&Number.isFinite(Date.parse(en[0])))date=new Date(en[0]).toISOString().slice(0,10);
  else {const month=text.match(/(20\d{2})年(\d{1,2})月/);if(month)date=month[1]+'-'+month[2].padStart(2,'0');}}
 }
 const start=dateRange(date),last=dateRange(end||date,true),window=evaluationWindow(at);
 if(!start||!last||last<start||start<window.start||last>window.end)return null;
 const published=item.publishedAt||item.source?.publishedAt;
 if(published&&Number.isFinite(Date.parse(published))&&Date.parse(published)>Date.parse(at))return null;
 if(['completed','cancelled','canceled','terminated'].includes(item.progress)||item.pricedIn===true||item.newInformation===false)return null;
 return {start,end:last,precise:start===last};
}
export function assess({previous=null,candidates={},observed=[],at,failed=false}){
 const same=previous?.rubricVersion===RUBRIC_VERSION,old=same?previous:null,metrics={};
 for(const key of Object.keys(CATEGORIES)){
  const candidate=structuredClone(candidates[key]||{score:null,evidence:[],reason:'30日内の評価根拠が不足しています。',status:'insufficient'});
  if(candidate.status==='failed'&&old?.metrics[key]?.score!==null&&old?.metrics[key]?.score!==undefined){
   metrics[key]={...structuredClone(old.metrics[key]),status:'retained',retainedFrom:old.metrics[key].retainedFrom||old.updatedAt,reason:'取得失敗のため前回正常値を維持。'+old.metrics[key].reason};
  }else metrics[key]=candidate;
 }
 const assessedKeys=Object.keys(metrics).filter(k=>metrics[k].score!==null),assessed=assessedKeys.length,assessedMax=assessedKeys.reduce((n,k)=>n+WEIGHTS[k],0),subtotal=assessedKeys.reduce((n,k)=>n+metrics[k].score,0),summary=temperatureSummary({assessed,assessedMax,subtotal});
 const history=structuredClone(old?.history||[]),entry={day:day(at),at,rubricVersion:RUBRIC_VERSION,percent:summary.percent,total:assessed===5?subtotal:null,subtotal,assessed,assessedMax,assessedKeys,metricScores:Object.fromEntries(Object.entries(metrics).map(([k,v])=>[k,v.score]))};
 if(history.at(-1)?.day===entry.day)history[history.length-1]=entry;else history.push(entry);
 const baseline=previousDay(history,at),comparable=baseline&&JSON.stringify(baseline.assessedKeys)===JSON.stringify(assessedKeys)&&Number.isFinite(baseline.percent)&&Number.isFinite(summary.percent);
 const delta=comparable?summary.percent-baseline.percent:null,retained=Object.values(metrics).some(m=>m.status==='retained'),updated=JSON.stringify(old?.metrics)!==JSON.stringify(metrics);
 const next={schemaVersion:1,rubricVersion:RUBRIC_VERSION,window:evaluationWindow(at),total:entry.total,subtotal,assessed,assessedMax,percent:summary.percent,provisional:summary.provisional,delta,deltaDay:comparable?baseline.day:null,updatedAt:updated?at:old?.updatedAt||at,lastCheckedAt:at,status:failed||retained?'failed':old?'updated':'initial',metrics,observed,history,latest:{percent:summary.percent,delta,at,rubricVersion:RUBRIC_VERSION,provisional:summary.provisional}};
 if(previous&&!same)next.migration={from:previous.rubricVersion??null,at,historyBackup:'history-backup/'+(previous.company||'unknown')+'-v'+(previous.rubricVersion??'legacy')+'.json'};
 return next;
}
export const assessRubric4=assess;
export function validateTemperature(d){
 if(d?.schemaVersion!==1||d.rubricVersion!==RUBRIC_VERSION||!d.metrics||!Array.isArray(d.history)||!Number.isFinite(Date.parse(d.lastCheckedAt)))throw Error('30日評価JSONの形式が不正です。');
 let sum=0,count=0,max=0;for(const k of Object.keys(CATEGORIES)){const m=d.metrics[k];if(!m||!(m.score===null||Number.isInteger(m.score)&&m.score>=0&&m.score<=WEIGHTS[k])||!Array.isArray(m.evidence)||typeof m.reason!=='string')throw Error('採点項目が不正です。');if(m.score!==null){if(!m.evidence.length)throw Error('採点根拠が不足しています。');sum+=m.score;max+=WEIGHTS[k];count++;}for(const e of m.evidence)if(!safeURL(e.url)||typeof e.title!=='string'||typeof e.original!=='string'||typeof e.page!=='string')throw Error('出典が不正です。');}
 if(d.assessed!==count||d.assessedMax!==max||d.subtotal!==sum||d.total!==(count===5?sum:null)||d.percent!==temperatureSummary(d).percent||d.latest?.percent!==d.percent||d.latest?.delta!==d.delta||!(d.delta===null||Number.isInteger(d.delta)&&Math.abs(d.delta)<=100))throw Error('評価点・互換JSONが不正です。');return d;
}
