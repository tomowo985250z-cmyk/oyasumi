import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {CATEGORIES,CATEGORY_LABELS,RULES,assessRubric4,titleKey,uniqueEvidence,validateTemperature,inWindow,day} from '../temperature-model.mjs';
import {collectExternal} from './external.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
export const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export async function read(file){try{return JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
export async function write(file,data){await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file+'.tmp',JSON.stringify(data,null,2)+'\n');await fs.rename(file+'.tmp',file);}
const evidence=(item,extra={})=>({url:item.source?.url||item.url,title:item.source?.title||item.title,page:String(item.source?.page||'公式開示一覧'),original:item.original||item.detail||item.note||item.title,asOf:item.date||item.reviewedAt||item.publishedAt||null,...extra});
const metric=(score,entries,reason,status=score===null?'insufficient':score===0?'no_matches':'evaluated',extra={})=>({score,evidence:uniqueEvidence(entries),reason,status,...extra});
const risk=/\b(?:risk|warning|delay|halt|terminate|terminated|negative|recall|rejection|failure|lawsuit|discontinu|concern|問題|中止|失敗|解消|終了|遅延|懸念|不承認)\b/i;
const trust={regulator:8,partner:7,society:5,media:3};
const fixedAssessment=entries=>{
 const unique=uniqueEvidence(entries),positive=[],negative=[];
 for(const e of unique)(risk.test(`${e.title} ${e.original}`)?negative:positive).push(e);
 const byKind=rows=>{const kinds=new Set();return rows.reduce((n,e)=>{const k=e.kind||'media';if(kinds.has(k))return n;kinds.add(k);return n+(trust[k]||trust.media);},0);};
 const positiveScore=Math.min(20,byKind(positive)),riskScore=Math.min(20,byKind(negative));
 return {positiveScore,riskScore,positiveEvidence:positive,riskEvidence:negative,reliability:trust};
};
const ended=/解消|失効|解除|返還|契約終了|提携終了|撤回|terminated|expired|termination/i;
const official={canbas:'https://www.canbas.co.jp/ir/',kringle:'https://www.kringle-pharma.com/ir_info/news/',joby:'https://ir.jobyaviation.com/',medrx:'https://www.medrx.co.jp/ir/index.html'};
const success=s=>['success','fallback'].includes(s?.result);
function noMatches(company,label,sources,at){
 if(!sources.length||sources.some(s=>!success(s)))return metric(null,[],'取得失敗・未取得の情報源があり、'+label+'の有無を判定できません。','failed');
 return metric(0,sources.map(s=>({url:s.url||official[company],title:s.name||label+'の取得記録',page:'取得範囲',original:label+'：設定した公開情報源を正常取得しましたが、採点条件に該当する情報はありません。',asOf:at,kind:'coverage'})),'正常取得した設定範囲で'+label+'の該当情報なし（0点）。');
}
export function materialIdentity(company,e){
 const t=(e.title+' '+(e.fields?.['原文表題']||'')).normalize('NFKC'),project=/CBP[ -]?501/i.test(t)?'cbp501':/CBS[ -]?9106/i.test(t)?'cbs9106':/Bondlido|MRX[ -]?5LBT/i.test(t)?'bondlido':/CSB[ -]?001/i.test(t)?'csb001':/KP[ -]?100/i.test(t)?'kp100':company;
 const phase3=/第(?:3|III|Ⅲ)相|phase\s*(?:3|iii)/i.test(t),eu=/欧州|Europe|\bEU\b/i.test(t),approval=/承認|approval|authori[sz]/i.test(t);
 if(phase3&&approval)return {key:project+':phase3-authorization:'+(eu?'eu':'other'),weight:8};
 if(/販売承認|marketing approval|NDA.*approv/i.test(t))return {key:project+':marketing-approval',weight:10};
 if(/トップライン|主要.*結果|topline|pivotal.*results/i.test(t))return {key:project+':pivotal-results',weight:10};
 if(/解消|中止|terminated|discontinu/i.test(t))return {key:project+':termination',weight:5};
 if(/提携|契約|partnership|agreement/i.test(t))return {key:project+':partnership:'+( /Terrain/i.test(t)?'terrain':/Toyota/i.test(t)?'toyota':'business'),weight:/締結|signed|enters|establish/i.test(t)?5:2};
 if(/開始|start|initiates?|launch/i.test(t))return {key:project+':start',weight:5};
 return {key:project+':'+titleKey(t),weight:2};
}
export function candidatesFor(company,data,at,{health=data.health,external=data.external}={}){
 const candidates={},reviewed=data.reviewed||{},facts=Object.values(data.automation?.facts||{}),signals=data.signals||[];
 const stages={'第Ⅰ相':5,'第Ⅱ相':10,'第Ⅲ相':15,'承認申請':18,'承認':20};
 const primary=p=>company==='canbas'?p.id==='cbp501-eu':company==='kringle'?['sci-jp','vfs-jp'].includes(p.id):false;
 const pipelines=(reviewed.pipelines||[]).filter(p=>primary(p)&&stages[p.stage]);
 for(const f of facts.filter(f=>f.kind==='pipeline'&&primary({id:f.target})&&stages[f.value.stage]))pipelines.push({...f.value,id:f.target,source:f.evidence,original:f.evidence.original});
 const dev=pipelines.filter(p=>p.state!=='planned'||company==='canbas'&&p.stage==='第Ⅲ相'&&/開始承認|承認.*受領/.test(p.note||p.original||'')).map(p=>({score:stages[p.stage],e:evidence(p,{asOf:p.source?.publishedAt||p.reviewedAt})}));
 if(company==='medrx')dev.push(...signals.filter(s=>s.category==='development'&&/Bondlido|MRX[ -]?5LBT/i.test(s.evidence.title)).map(s=>({score:s.score,e:s.evidence})));
 if(company==='canbas'&&success(health?.sources?.ctis)){const country=data.sources?.ctis?.record.entries.find(e=>e.original?.trialId==='2024-511500-16-01'&&e.original.approval==='approved');if(country)dev.push({score:15,e:evidence(country,{asOf:country.fields['判断日'],page:'CTIS国別承認情報',original:'CBP501欧州第III相 FUJI-PanC01：'+JSON.stringify(country.original)})});}
 if(company==='joby'){
  const cert=reviewed.certifications?.at(-1);if(cert?.stages.length===5&&cert.stages.every(s=>Number.isFinite(s.faa)&&s.faa>=0&&s.faa<=100)&&success(health?.sources?.shareholders)&&health?.automation?.result!=='failed'){const sum=cert.stages.reduce((n,s)=>n+s.faa,0);dev.push({score:Math.round(sum/25),e:{...evidence({source:cert.source||{},title:'会社公表のFAA認証進捗',detail:'FAA系列 '+cert.stages.map(s=>s.faa+'%').join(' / ')+'。合計÷5×20/100 = '+(sum/25).toFixed(2)+'点（四捨五入）。',date:cert.asOf}),title:'Joby会社公表・FAA各段階の途中進捗',page:String(cert.source?.page||'7')}});}
 }
 const primaryOK=company==='joby'?success(health?.sources?.shareholders):company==='medrx'?success(external?.sources?.fda)||success(health?.sources?.documents):company==='canbas'?['ir','ctis'].some(k=>success(health?.sources?.[k])):['ir','ctgov','jrct'].some(k=>success(health?.sources?.[k]));
 candidates.development=dev.length&&primaryOK?metric(dev.sort((a,b)=>b.score-a.score)[0].score,[dev[0].e],RULES.development):metric(null,[],'主力製品の最新段階を確認できる正常取得・根拠が不足しています。',primaryOK?'insufficient':'failed');
 const events=reviewed.events||[],terminated=events.filter(e=>ended.test(e.title+' '+e.detail));
 const inactive=e=>ended.test(e.title+' '+(e.detail||''))||e.expiresAt&&e.expiresAt<day(at)||terminated.some(t=>t.pipeline&&t.pipeline===e.pipeline||/CBS9106|Stemline/i.test(t.title)&&/CBS9106|Stemline/i.test(e.title));
 const partnerships=events.filter(e=>e.certainty==='confirmed'&&['completed','in_progress'].includes(e.progress)&&/提携|共同研究|ライセンス/.test(e.category+' '+e.title)&&!/新株|資金調達|検討|予定/.test(e.title)&&!inactive(e)).map(e=>evidence(e));
 partnerships.push(...signals.filter(s=>s.category==='partnership'&&!ended.test(s.evidence.title+' '+s.evidence.original)).map(s=>s.evidence));
 const unique=uniqueEvidence(partnerships),ir=health?.sources?.ir;
 candidates.partnership=success(ir)&&health?.sources?.documents?.result!=='failed'?(unique.length?metric(Math.min(20,unique.reduce((sum,e)=>sum+(/契約条件書|基本合意|term sheet/i.test(e.original)?2:4),0)),unique,RULES.partnership):noMatches(company,'現在有効な提携',[{...ir,url:official[company]}],at)):metric(null,[],'提携情報の取得に失敗したため未評価です。','failed');
 for(const k of ['overseas','industry']){const days=k==='overseas'?30:90,all=uniqueEvidence(signals.filter(s=>s.category===k&&s.independentOfficial===true&&s.evidence.windowEligible!==false).map(s=>s.evidence)),recent=all.filter(e=>inWindow(e.publishedAt||e.asOf,days,at)===true);let a=recent;
  const topics=new Set();a=a.filter(e=>{const key=e.eventTopic||e.topicId||titleKey(e.title);if(topics.has(key))return false;topics.add(key);return true;});
  const sources=Object.values(external?.sources||{}).filter(s=>(k==='overseas'?['media','society','partner','regulator']:['society','partner','regulator']).includes(s.kind));
  if(a.length){const fixed=fixedAssessment(a),score=Math.max(0,Math.min(20,fixed.positiveScore-fixed.riskScore));candidates[k]=metric(score,a,RULES[k],score===0?'no_matches':'evaluated',{positiveScore:fixed.positiveScore,riskScore:fixed.riskScore,positiveEvidence:fixed.positiveEvidence,riskEvidence:fixed.riskEvidence});}
  else candidates[k]=all.some(e=>inWindow(e.publishedAt||e.asOf,days,at)===null)?metric(null,[],'公表日を確認できない情報があり、直近'+days+'日の評価根拠が不足しています。'):noMatches(company,'直近'+days+'日の'+CATEGORIES[k],sources,at);
 }
 const entries=Object.entries(data.sources||{}).filter(([id])=>(id==='ir'||id==='tdnet')&&success(health?.sources?.[id])).flatMap(([,s])=>s.record?.entries||[]).filter(e=>!e.calendar);
 const dated=entries.map(e=>({...e,publishedAt:e.fields?.['開示日時']||e.fields?.['公表日時']||e.publishedAt})).filter(e=>inWindow(e.publishedAt,30,at)===true);
 const material=uniqueEvidence(dated.filter(e=>/MRX|CBP|KP-|Bondlido|治験|臨床|FDA|薬事|販売承認|提携|共同研究|導出|ライセンス|flight|certification|partnership|contract|acqui|launch|FAA/i.test(e.title)&&!/新株|株式|行使|資金調達|決算|業績|インフォグラフィックス|infographic|financial results|conference call|market segment/i.test(e.title)).map(e=>evidence(e,{asOf:e.publishedAt})));
 const topics=new Map();for(const e of material){const m=materialIdentity(company,e),old=topics.get(m.key);if(!old||m.weight>old.weight)topics.set(m.key,{...m,e});}
 const materialSources=['ir','tdnet'].map(k=>health?.sources?.[k]).filter(Boolean);
 candidates.novelty=material.length?metric(Math.min(20,[...topics.values()].reduce((sum,m)=>sum+m.weight,0)),[...topics.values()].map(m=>({...m.e,topicId:m.key,importance:m.weight})),RULES.novelty):noMatches(company,'直近30日の重要材料',materialSources,at);
 // Rubric 4: fixed five-factor stock-upside assessment. Legacy keys are retained for JSON/UI compatibility.
 const marketEntries=signals.filter(s=>s.category==='market'&&s.evidence?.market).map(s=>s.evidence),market=marketEntries.at(-1)?.market;
 const catalystEntries=signals.filter(s=>['overseas','industry','partnership'].includes(s.category)&&s.independentOfficial===true&&s.evidence?.windowEligible!==false&&inWindow(s.evidence.publishedAt||s.evidence.asOf,90,at)===true).map(s=>s.evidence);
 if(catalystEntries.length){const f=fixedAssessment(catalystEntries);candidates.overseas=metric(Math.max(0,f.positiveScore-f.riskScore),catalystEntries,'今後3か月の株価を動かし得る具体的材料を固定配点で評価。','evaluated',{positiveScore:f.positiveScore,riskScore:f.riskScore,positiveEvidence:f.positiveEvidence,riskEvidence:f.riskEvidence});}else candidates.overseas=metric(null,[],'株価を動かす具体的な好材料を確認できないため未評価。');
 const probabilityEvidence=[candidates.development?.evidence||[],candidates.partnership?.evidence||[],catalystEntries].flat().filter(e=>e.kind!=='coverage');
 if(probabilityEvidence.length){const f=fixedAssessment(probabilityEvidence),progress=candidates.development?.score??0,p=Math.min(20,Math.max(0,Math.round(f.positiveScore*.6+progress*.4)));candidates.industry=metric(p,probabilityEvidence,'材料の進捗・実現距離・情報源の信頼度を固定配点で評価。','evaluated',{positiveScore:p,riskScore:f.riskScore,positiveEvidence:f.positiveEvidence,riskEvidence:f.riskEvidence});}else candidates.industry=metric(null,[],'材料の実現確度を確認できる根拠が不足しているため未評価。');
 if(market){const trend=market.last>market.first,aboveMA=market.last>=market.ma20,liquid=market.avgVol>0&&market.vol>=market.avgVol*.8,score=(trend?6:2)+(aboveMA?6:2)+(liquid?4:1);candidates.development=metric(Math.min(20,score),marketEntries,'直近3か月の株価、20日移動平均、出来高を評価。薄商いの一時変動は限定的に評価。','evaluated',{market,positiveScore:score,riskScore:trend?0:4});}else candidates.development=metric(null,[],'市場データを取得できないため株価・需給は未評価。',external?.sources?.market?.result==='failed'?'failed':'insufficient');
 const valuation=data.valuation||data.sources?.valuation;
 candidates.partnership=valuation?.marketCap&&valuation?.revenue?metric(Math.min(20,Math.max(0,Math.round((valuation.revenue/valuation.marketCap)*10))),[evidence(valuation)],'確認可能な時価総額・売上情報から上値余地を評価。','evaluated',{valuation}):metric(null,[],'時価総額・将来売上の確認可能な比較情報が不足しているため未評価。');
 const riskEntries=uniqueEvidence([...material.filter(e=>/新株|希薄化|資金調達|行使|増資|delay|terminate|failure|競争|cash/i.test(e.title+' '+e.original)),...catalystEntries.filter(e=>risk.test(e.title+' '+e.original))]);
 if(riskEntries.length){const f=fixedAssessment(riskEntries),riskScore=Math.min(20,f.positiveScore+f.riskScore);candidates.novelty=metric(Math.max(0,20-riskScore),riskEntries,'確認可能な下落要因を20点から減点。','evaluated',{positiveScore:0,riskScore,riskEvidence:riskEntries});}else candidates.novelty=metric(null,[],'確認可能な下落リスクが不足しているため未評価。');
 const observed=[...new Set([...entries.map(e=>hash([e.url,titleKey(e.title),e.fields])),...Object.values(candidates).flatMap(m=>m.evidence.map(e=>hash([e.url,e.original,e.asOf])))])].sort();
 return {candidates,observed};
}
export async function updateTemperature(company,{directory=root,now=new Date(),fetchImpl=fetch,forceExternal=false}={}){
 const data=await read(path.join(directory,company,'data/events.json'));if(!data)throw Error('公式保存データがありません。');
 const health=await read(path.join(directory,company,'data',company==='canbas'?'events-status.json':'status.json'));
 const file=path.join(directory,'stocks/data',company+'.json'),previous=await read(file),at=now.toISOString();
 const external=await collectExternal(company,{previous:previous?.external,fetchImpl,now,force:forceExternal,data,health});
 const {candidates,observed}=candidatesFor(company,{...data,signals:[...(data.signals||[]),...external.signals]},at,{health,external});
 const next=assessRubric4({previous,candidates,observed,at,failed:Object.values(candidates).some(m=>m.status==='failed')});next.external=external;
 next.company=company;next.sources=health;next.retrievalWarnings=Object.entries(health?.sources||{}).filter(([,s])=>s.result==='failed').map(([id,s])=>({source:id,error:s.error||'取得失敗'}));next.unassessed=Object.keys(CATEGORIES).filter(k=>next.metrics[k].score===null);
 validateTemperature(next);await write(file,next);return {company,status:next.status,total:next.total,assessed:next.assessed};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{const company=process.argv[process.argv.indexOf('--company')+1];if(!['canbas','kringle','joby','medrx'].includes(company))throw Error('--companyを指定してください。');console.log(JSON.stringify(await updateTemperature(company)));}catch(e){console.error(e.message);process.exitCode=1;}
