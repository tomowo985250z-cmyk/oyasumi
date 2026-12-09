export const COMPANIES={canbas:'キャンバス',kringle:'クリングルファーマ',joby:'Joby Aviation',medrx:'メドレックス（4586）'};
export const CATEGORIES={overseas:'海外認知度',industry:'業界反応',development:'開発進捗',partnership:'提携動向',novelty:'新規材料'};
export const RULES={
 overseas:'海外媒体・学会・当局・提携先自身の公開情報で会社・製品への言及を確認し、発信元1組織4点、最大20点。日本国外の発信元を対象とし、英語だけでは海外扱いしない。自社発表・登録一覧だけでは採点しない。',
 industry:'学会登録抄録・規制判断・提携先が公表した具体的な臨床結果や協業実施を1話題4点、最大20点。将来の登壇予定・自社の期待表現は除外。掲載や反応の確認であり、有効性・好評の保証ではない。',
 development:'確認済みの到達段階：第I相5、第II相10、第III相15、承認申請18、販売承認20。開始予定は除外。Jobyは会社公表表で両系列100%の認証段階1つにつき4点。型式証明取得率ではない。',
 partnership:'締結・実施を確認できた事業提携を1話題4点、最大20点。資金調達契約・検討・予定は除外。',
 novelty:'直近30日の新しい事業・開発・薬事・提携の公式開示を1話題4点、最大20点。定例決算・資金調達・翻訳・同一表題の再掲は除外。好悪を判定する点数ではない。'
};
export const day=at=>new Date(Date.parse(at)+9*3600000).toISOString().slice(0,10);
export const titleKey=v=>String(v).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
export function safeURL(v){try{const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)return null;u.hash='';for(const k of [...u.searchParams.keys()])if(k.startsWith('utm_'))u.searchParams.delete(k);return u.href;}catch{return null;}}
export function uniqueEvidence(entries){const urls=new Set(),titles=new Set(),hashes=new Set();return entries.filter(e=>{const url=safeURL(e.url),title=titleKey(e.title);if(!url||!title||urls.has(url)||titles.has(title)||(e.documentHash&&hashes.has(e.documentHash)))return false;urls.add(url);titles.add(title);if(e.documentHash)hashes.add(e.documentHash);return true;});}
export function previousDay(history,at){return history.filter(h=>h.day<day(at)).at(-1)||null;}
export function temperatureSummary(d){const count=d.assessed??0,sum=d.subtotal??0;return {percent:count?Math.round(sum/(count*20)*100):null,provisional:count>0&&count<5,assessed:count};}
export function assess({previous=null,candidates={},observed=[],at,failed=false}){
 const old=previous||{},seen=new Set(old.observed||[]),fresh=observed.some(id=>!seen.has(id));
 const metrics=structuredClone(old.metrics||Object.fromEntries(Object.keys(CATEGORIES).map(k=>[k,{score:null,evidence:[],reason:'採点に必要な公式根拠を確認できていません。'}])));
 let changed=!previous;
 // A failed retrieval or unchanged inputs cannot erase or age-decay a score.
 if(!failed&&(!previous||fresh))for(const k of Object.keys(CATEGORIES)){
  const c=candidates[k];if(!c||c.score===null||!Number.isInteger(c.score)||c.score<0||c.score>20||!c.evidence?.length)continue;
  if(JSON.stringify(metrics[k])!==JSON.stringify(c)){metrics[k]=c;changed=true;}
 }
 const values=Object.values(metrics),assessed=values.filter(m=>m.score!==null),total=assessed.length===5?assessed.reduce((s,m)=>s+m.score,0):null;
 const history=structuredClone(old.history||[]);if(changed||!history.length||history.at(-1).day!==day(at)){
  const entry={day:day(at),at,total,subtotal:assessed.reduce((s,m)=>s+m.score,0),assessed:assessed.length};entry.percent=temperatureSummary(entry).percent;
  if(history.at(-1)?.day===entry.day)history[history.length-1]=entry;else history.push(entry);
 }
 const baseline=previousDay(history,at),subtotal=assessed.reduce((s,m)=>s+m.score,0),summary=temperatureSummary({assessed:assessed.length,subtotal}),before=baseline?temperatureSummary(baseline):null;
 return {schemaVersion:1,rubricVersion:2,total,subtotal,assessed:assessed.length,percent:summary.percent,provisional:summary.provisional,delta:summary.percent!==null&&before?.percent!==null&&before?.percent!==undefined&&baseline.assessed===assessed.length?summary.percent-before.percent:null,deltaDay:baseline?.day||null,updatedAt:changed?at:old.updatedAt,lastCheckedAt:at,status:failed?'failed':!previous?'initial':fresh?'updated':'unchanged',metrics,observed:failed?[...seen]:[...new Set([...seen,...observed])],history};
}
export function validateTemperature(d){
 if(d?.schemaVersion!==1||!d.metrics||!Array.isArray(d.history)||!Number.isFinite(Date.parse(d.lastCheckedAt)))throw Error('温度感JSONの形式が不正です。');
 let sum=0,count=0;for(const k of Object.keys(CATEGORIES)){const m=d.metrics[k];if(!m||!(m.score===null||Number.isInteger(m.score)&&m.score>=0&&m.score<=20)||!Array.isArray(m.evidence)||typeof m.reason!=='string')throw Error('採点項目が不正です。');if(m.score!==null){if(!m.evidence.length)throw Error('採点根拠が不足しています。');sum+=m.score;count++;}for(const e of m.evidence)if(!safeURL(e.url)||typeof e.title!=='string'||typeof e.original!=='string'||typeof e.page!=='string')throw Error('出典が不正です。');}
 if(d.assessed!==count||d.subtotal!==sum||d.total!==(count===5?sum:null)||!(d.delta===null||Number.isInteger(d.delta)&&Math.abs(d.delta)<=100))throw Error('合計点が不正です。');return d;
}
