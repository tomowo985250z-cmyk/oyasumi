import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {CATEGORIES,RULES,assess,titleKey,uniqueEvidence,validateTemperature} from '../temperature-model.mjs';
import {collectExternal} from './external.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
export const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export async function read(file){try{return JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
export async function write(file,data){await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file+'.tmp',JSON.stringify(data,null,2)+'\n');await fs.rename(file+'.tmp',file);}
const evidence=(item,extra={})=>({url:item.source?.url||item.url,title:item.source?.title||item.title,page:String(item.source?.page||'公式開示一覧'),original:item.original||item.detail||item.note||item.title,asOf:item.date||item.reviewedAt||item.publishedAt||null,...extra});
const metric=(score,entries,reason)=>({score,evidence:uniqueEvidence(entries),reason});
export function candidatesFor(company,data,at){
 const candidates={},reviewed=data.reviewed||{},facts=Object.values(data.automation?.facts||{}),signals=data.signals||[];
 const stages={'第Ⅰ相':5,'第Ⅱ相':10,'第Ⅲ相':15,'承認申請':18,'承認':20};
 const pipelines=(reviewed.pipelines||[]).filter(p=>p.state!=='planned'&&stages[p.stage]);
 for(const f of facts.filter(f=>f.kind==='pipeline'&&f.value.state!=='planned'&&stages[f.value.stage]))pipelines.push({...f.value,source:f.evidence,original:f.evidence.original});
 const dev=[...pipelines.map(p=>({score:stages[p.stage],e:evidence(p)})),...signals.filter(s=>s.category==='development').map(s=>({score:s.score,e:s.evidence}))];
 if(company==='joby'){
  const cert=reviewed.certifications?.at(-1);if(cert){const n=cert.stages.filter(s=>s.joby===100&&s.faa===100).length;dev.push({score:n*4,e:{...evidence({source:cert.source||{},title:'会社公表の認証進捗',detail:JSON.stringify(cert.stages),date:cert.asOf}),url:cert.source?.url||facts.find(f=>f.kind==='certification'&&f.target===cert.asOf)?.evidence.url,title:'Joby会社公表・認証進捗',page:String(cert.source?.page||'7')}});}
 }
 if(dev.length){const best=dev.sort((a,b)=>b.score-a.score)[0];candidates.development=metric(best.score,[best.e],RULES.development);}
 const partnerships=(reviewed.events||[]).filter(e=>e.certainty==='confirmed'&&['completed','in_progress'].includes(e.progress)&&/提携|共同研究|ライセンス/.test(e.category+' '+e.title)&&!/新株|資金調達|検討|予定/.test(e.title)).map(e=>evidence(e));
 partnerships.push(...signals.filter(s=>s.category==='partnership').map(s=>s.evidence));
 const unique=uniqueEvidence(partnerships);if(unique.length)candidates.partnership=metric(Math.min(20,unique.length*4),unique,RULES.partnership);
 for(const k of ['overseas','industry']){let a=uniqueEvidence(signals.filter(s=>s.category===k&&s.independentOfficial===true).map(s=>s.evidence));if(k==='overseas'){const publishers=new Set();a=a.filter(e=>{const p=e.publisher||new URL(e.url).hostname;if(publishers.has(p))return false;publishers.add(p);return true;});}if(a.length)candidates[k]=metric(Math.min(20,a.length*4),a,RULES[k]);}
 const entries=Object.entries(data.sources||{}).filter(([id])=>id==='ir'||id==='tdnet').flatMap(([,s])=>s.record?.entries||[]).filter(e=>!e.calendar);
 const dated=entries.map(e=>({...e,publishedAt:e.fields?.['開示日時']||e.fields?.['公表日時']||e.publishedAt})).filter(e=>e.publishedAt&&Date.parse(e.publishedAt)<=Date.parse(at)&&Date.parse(e.publishedAt)>=Date.parse(at)-30*86400000);
 const material=uniqueEvidence(dated.filter(e=>/MRX|CBP|KP-|Bondlido|治験|臨床|FDA|薬事|販売承認|提携|共同研究|導出|ライセンス|flight|certification|partnership|contract|acqui|launch|FAA/i.test(e.title)&&!/新株|株式|行使|資金調達|決算|業績|financial results|conference call|market segment/i.test(e.title)).map(e=>evidence(e,{asOf:e.publishedAt})));
 if(material.length)candidates.novelty=metric(Math.min(20,material.length*4),material,RULES.novelty);
 const observed=[...new Set([...entries.map(e=>hash([e.url,titleKey(e.title),e.fields])),...Object.values(candidates).flatMap(m=>m.evidence.map(e=>hash([e.url,e.original,e.asOf])))])].sort();
 return {candidates,observed};
}
export async function updateTemperature(company,{directory=root,now=new Date(),fetchImpl=fetch,forceExternal=false}={}){
 const data=await read(path.join(directory,company,'data/events.json'));if(!data)throw Error('公式保存データがありません。');
 const health=await read(path.join(directory,company,'data',company==='canbas'?'events-status.json':'status.json'));
 // Only freeze for a source used by these metrics. jRCT can fail while the
 // same trial is confirmed by ClinicalTrials.gov; SEC is outside the rubric.
 const used=['ir','ctis','ctgov','documents'].map(k=>health?.sources?.[k]).filter(Boolean);
 const failed=!health||used.some(s=>s.result==='failed')||health.automation?.result==='failed';
 const file=path.join(directory,'stocks/data',company+'.json'),previous=await read(file),at=now.toISOString();
 const external=await collectExternal(company,{previous:previous?.external,fetchImpl,now,force:forceExternal,data,health});
 const {candidates,observed}=candidatesFor(company,{...data,signals:[...(data.signals||[]),...external.signals]},at);
 if(failed)for(const k of ['development','partnership','novelty'])delete candidates[k];
 const inputs=failed?Object.values(candidates).flatMap(m=>m.evidence.map(e=>hash([e.url,e.original,e.asOf]))):observed;
 const next=assess({previous,candidates,observed:inputs,at});if(failed)next.status='failed';next.external=external;
 next.company=company;next.sources=health;next.retrievalWarnings=Object.entries(health?.sources||{}).filter(([,s])=>s.result==='failed').map(([id,s])=>({source:id,error:s.error||'取得失敗'}));next.unassessed=Object.keys(CATEGORIES).filter(k=>next.metrics[k].score===null);
 validateTemperature(next);await write(file,next);return {company,status:next.status,total:next.total,assessed:next.assessed};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{const company=process.argv[process.argv.indexOf('--company')+1];if(!['canbas','kringle','joby','medrx'].includes(company))throw Error('--companyを指定してください。');console.log(JSON.stringify(await updateTemperature(company)));}catch(e){console.error(e.message);process.exitCode=1;}
