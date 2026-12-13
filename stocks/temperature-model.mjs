export const COMPANIES={canbas:'キャンバス',kringle:'クリングルファーマ',joby:'Joby Aviation',medrx:'メドレックス（4586）'};
export const CATEGORIES={overseas:'海外認知度',industry:'業界反応',development:'開発進捗',partnership:'提携動向',novelty:'新規材料'};
export const RULES={
 overseas:'直近30暦日の海外発信。媒体4点、学会3点、当局・提携先2点／発信元、最大20点。同じ組織は重複加点しない。公表日不明・自社発表・登録一覧だけは加点しない。',
 industry:'直近90暦日の学会掲載・規制判断・提携先の具体的な臨床結果や協業実施を1話題4点、最大20点。古い論文、予定だけの発表、日付不明は加点しない。好評・有効性の保証ではない。',
 development:'主力製品の最新確認段階：第I相5、第II相10、第III相開始承認15、承認申請18、販売承認20。CanBasはCBP501欧州試験、KringleはKP-100、MedRxはBondlido。Jobyは各FAA段階の途中進捗も含め、5段階のFAA公表系列の平均率×20点。会社公表値であり型式証明取得率ではない。',
 partnership:'現在有効と確認できる事業提携を1話題4点、法的拘束力のある基本条件合意は2点、最大20点。解消・失効・返還済み、交渉・予定だけは加点しない。',
 novelty:'直近30暦日の重要材料。販売承認・主要試験結果10点、主力第III相開始承認8点、試験開始・実行済み提携5点、その他の重要な開発更新2点、最大20点。同一製品・地域・事象は出典や表題が異なっても1材料。'
};
export const day=at=>new Date(Date.parse(at)+9*3600000).toISOString().slice(0,10);
export const titleKey=v=>String(v).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
export function safeURL(v){try{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)return null;u.hash='';for(const k of [...u.searchParams.keys()])if(k.startsWith('utm_'))u.searchParams.delete(k);return u.href;}catch{return null;}}
export function uniqueEvidence(entries){const urls=new Set(),titles=new Set(),hashes=new Set();return entries.filter(e=>{const url=safeURL(e.url),title=titleKey(e.title);if(!url||!title||urls.has(url)||titles.has(title)||(e.documentHash&&hashes.has(e.documentHash)))return false;urls.add(url);titles.add(title);if(e.documentHash)hashes.add(e.documentHash);return true;});}
export function previousDay(history,at){return history.filter(h=>h.day<day(at)).at(-1)||null;}
export function temperatureSummary(d){const count=d.assessed??0,sum=d.subtotal??0;return {percent:count?Math.round(sum/(count*20)*100):null,provisional:count>0&&count<5,assessed:count};}
export function trendClass(current,previous){if(!Number.isFinite(current)||!Number.isFinite(previous)||current===previous)return '';return current>previous?'is-up':'is-down';}
export const RUBRIC_VERSION=4;
export const CATEGORY_LABELS={overseas:'上昇材料',industry:'材料の実現確度',development:'株価・需給',partnership:'上値余地',novelty:'下落リスク'};
Object.assign(CATEGORIES,CATEGORY_LABELS);
Object.assign(RULES,{overseas:'今後3か月の株価を動かし得る具体的な好材料を固定配点で評価。ニュース件数や認知度は加点しない。',industry:'材料の実現可能性、進捗、距離、時期、実行済み事実と情報源の信頼度を評価。',development:'無料市場データの直近値、3か月トレンド、移動平均、出来高・売買代金を評価。薄商いの急騰は過大評価しない。',partnership:'確認済みの時価総額・企業価値、将来売上・収益化余地、同業比較を評価。根拠のない目標株価は作らない。',novelty:'希薄化、資金繰り、開発失敗、承認遅延、競争、需給悪化を評価し、リスクを減点として反映。'});
export function inWindow(value,days,at){
 if(typeof value!=='string')return null;const today=day(at),cutoff=new Date(Date.parse(today+'T00:00:00+09:00')-(days-1)*86400000);const first=day(cutoff.toISOString());
 if(/^\d{4}(-\d{2})?$/.test(value)){const start=value+(value.length===4?'-01-01':'-01'),end=value.length===4?value+'-12-31':new Date(Date.UTC(Number(value.slice(0,4)),Number(value.slice(5,7)),0)).toISOString().slice(0,10);return end<first||start>today?false:start>=first&&end<=today?true:null;}
 if(!Number.isFinite(Date.parse(value)))return null;const published=/^\d{4}-\d{2}-\d{2}$/.test(value)?value:day(value);return published>=first&&published<=today;
}
export function assess({previous=null,candidates={},observed=[],at,failed=false,replaceMissing=false}){
 const old=previous||{},seen=new Set(old.observed||[]),fresh=observed.some(id=>!seen.has(id));
 const metrics=structuredClone(old.metrics||Object.fromEntries(Object.keys(CATEGORIES).map(k=>[k,{score:null,evidence:[],reason:'採点に必要な公式根拠を確認できていません。'}])));
 let changed=!previous;
 // Legacy callers retain scores; rubric 3 explicitly reevaluates windows and missing evidence.
 if(!failed&&(!previous||fresh||replaceMissing))for(const k of Object.keys(CATEGORIES)){
  const c=candidates[k];if(!c||(!replaceMissing&&c.score===null)||(c.score!==null&&(!Number.isInteger(c.score)||c.score<0||c.score>20||!c.evidence?.length)))continue;
  if(JSON.stringify(metrics[k])!==JSON.stringify(c)){metrics[k]=c;changed=true;}
 }
 const values=Object.values(metrics),assessed=values.filter(m=>m.score!==null),total=assessed.length===5?assessed.reduce((s,m)=>s+m.score,0):null;
 const history=structuredClone(old.history||[]);if(changed||!history.length||history.at(-1).day!==day(at)){
  const entry={day:day(at),at,total,subtotal:assessed.reduce((s,m)=>s+m.score,0),assessed:assessed.length,rubricVersion:replaceMissing?3:2,metricScores:Object.fromEntries(Object.entries(metrics).map(([k,m])=>[k,m.score]))};entry.percent=temperatureSummary(entry).percent;
  if(!replaceMissing&&history.at(-1)?.day===entry.day)history[history.length-1]=entry;else history.push(entry);
 }
 const baseline=previousDay(history,at),subtotal=assessed.reduce((s,m)=>s+m.score,0),summary=temperatureSummary({assessed:assessed.length,subtotal}),before=baseline?temperatureSummary(baseline):null;
 const revisions=structuredClone(old.assessmentRevisions||[]),basis=m=>Object.entries(m||{}).map(([k,v])=>[k,v.score,v.status,v.evidence.map(e=>[e.url,e.kind==='coverage'?null:e.original,e.kind==='coverage'?null:e.asOf])]);
 if(replaceMissing&&previous&&previous.rubricVersion!==RUBRIC_VERSION&&(previous.rubricVersion!==3||JSON.stringify(basis(old.metrics))!==JSON.stringify(basis(metrics))))revisions.push({at:old.lastCheckedAt,rubricVersion:old.rubricVersion,percent:old.percent,assessed:old.assessed,metrics:old.metrics});
 return {schemaVersion:1,rubricVersion:replaceMissing?3:2,total,subtotal,assessed:assessed.length,percent:summary.percent,provisional:summary.provisional,delta:summary.percent!==null&&before?.percent!==null&&before?.percent!==undefined&&baseline.assessed===assessed.length&&previous?.rubricVersion===(replaceMissing?3:2)&&(!replaceMissing||baseline.rubricVersion===3)?summary.percent-before.percent:null,deltaDay:baseline?.day||null,updatedAt:changed?at:old.updatedAt,lastCheckedAt:at,status:failed?'failed':!previous?'initial':changed?'updated':'unchanged',metrics,observed:failed?[...seen]:[...new Set([...seen,...observed])],history,...revisions.length?{assessmentRevisions:revisions}:{}};
}
export function assessRubric4({previous=null,candidates={},observed=[],at,failed=false}){
 const old=previous||{},same=old.rubricVersion===RUBRIC_VERSION;
 // A failed source invalidates only its metric. Keep prior v4 values for that
 // metric while allowing independently retrieved metrics to update.
 const isolated={...candidates};
 if(same)for(const k of Object.keys(CATEGORIES)){
  const c=isolated[k];
  if(c?.score===null&&(c.status==='failed'||c.status==='insufficient')&&old.metrics?.[k]?.score!==null)isolated[k]=old.metrics[k];
 }
 const base=same?old:null;
 const oldHistoryLength=(old.history||[]).length;
 const next=assess({previous:base,candidates:isolated,observed,at,failed:false,replaceMissing:true});
 next.rubricVersion=RUBRIC_VERSION;
 if(!same&&previous){
  const revisions=old.assessmentRevisions||[],atKey=old.lastCheckedAt||null;
  if(!revisions.some(r=>r.at===atKey&&r.rubricVersion===old.rubricVersion&&Array.isArray(r.history)))
   revisions.push({at:atKey,rubricVersion:old.rubricVersion,percent:old.percent,assessed:old.assessed,metrics:old.metrics,history:structuredClone(old.history||[])});
  next.assessmentRevisions=revisions;next.history=[...(old.history||[]),...next.history];next.observed=[...(old.observed||[]),...(next.observed||[])];next.delta=null;next.deltaDay=null;
 }
 if(same){
  const legacyHistory=(old.history||[]).filter(h=>h.rubricVersion!==RUBRIC_VERSION),revisions=next.assessmentRevisions||[];
  if(legacyHistory.length&&!revisions.some(r=>Array.isArray(r.history)&&JSON.stringify(r.history)===JSON.stringify(legacyHistory)))
   next.assessmentRevisions=[...revisions,{at:old.lastCheckedAt||at,rubricVersion:null,history:structuredClone(legacyHistory)}];
 }
 // Preserve all legacy history entries exactly; only entries created by this
 // v4 assessment receive the new rubric version.
 for(let i=oldHistoryLength;i<next.history.length;i++)next.history[i].rubricVersion=RUBRIC_VERSION;
 return next;
}
export function validateTemperature(d){
 if(d?.schemaVersion!==1||!d.metrics||!Array.isArray(d.history)||!Number.isFinite(Date.parse(d.lastCheckedAt)))throw Error('温度感JSONの形式が不正です。');
 let sum=0,count=0;for(const k of Object.keys(CATEGORIES)){const m=d.metrics[k];if(!m||!(m.score===null||Number.isInteger(m.score)&&m.score>=0&&m.score<=20)||!Array.isArray(m.evidence)||typeof m.reason!=='string')throw Error('採点項目が不正です。');if(m.score!==null){if(!m.evidence.length)throw Error('採点根拠が不足しています。');sum+=m.score;count++;}for(const e of m.evidence)if(!safeURL(e.url)||typeof e.title!=='string'||typeof e.original!=='string'||typeof e.page!=='string')throw Error('出典が不正です。');}
 if(d.assessed!==count||d.subtotal!==sum||d.total!==(count===5?sum:null)||!(d.delta===null||Number.isInteger(d.delta)&&Math.abs(d.delta)<=100))throw Error('合計点が不正です。');return d;
}
