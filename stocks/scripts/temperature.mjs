import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {CATEGORIES,WEIGHTS,RUBRIC_VERSION,RULES,assess,titleKey,uniqueEvidence,validateTemperature,futureRange,inWindow,day} from '../temperature-model.mjs';
import {collectExternal} from './external.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
export const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
export async function read(file){try{return JSON.parse(await fs.readFile(file,'utf8'));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
export async function write(file,data){await fs.mkdir(path.dirname(file),{recursive:true});await fs.writeFile(file+'.tmp',JSON.stringify(data,null,2)+'\n');await fs.rename(file+'.tmp',file);}
const official={canbas:'https://www.canbas.co.jp/ir/',kringle:'https://www.kringle-pharma.com/ir_info/news/',joby:'https://ir.jobyaviation.com/',medrx:'https://www.medrx.co.jp/ir/index.html'};
const metric=(score,entries,reason,status=score===null?'insufficient':'evaluated',extra={})=>({score,evidence:uniqueEvidence(entries),reason,status,...extra});
const evidence=(item,company)=>({url:item.source?.url||item.url||official[company],title:item.title||item.source?.title||'公式情報',page:String(item.source?.page||item.page||'公式公開情報'),original:String(item.detail||item.original||item.title||'').slice(0,900),publishedAt:item.publishedAt||item.source?.publishedAt||null,...item.range?{eventDate:item.range.start,eventDateEnd:item.range.end}:{},...item.topicId?{topicId:item.topicId}:{}});
export function materialIdentity(company,item){
 const t=[item.title,item.detail,item.original].filter(v=>typeof v==='string').join(' ').normalize('NFKC');
 const project=/CBP[ -]?501|FUJI[ -]?PanC01/i.test(t)?'cbp501':/CBS[ -]?9106/i.test(t)?'cbs9106':/Bondlido|MRX[ -]?5LBT/i.test(t)?'bondlido':/CSB[ -]?001/i.test(t)?'csb001':/KP[ -]?100/i.test(t)?'kp100':company;
 const kind=/トップライン|主要.*結果|topline|pivotal.*results|readout/i.test(t)?'results':/承認|approval|authori[sz]|FDA.*decision|certification.*decision/i.test(t)?'decision':/上市|販売開始|運航開始|launch|commercial.*(?:flight|service)/i.test(t)?'launch':/募集|登録|開始|enrol|initiates?|start/i.test(t)?'start':/提携|契約|買収|partnership|agreement|acquisition/i.test(t)?'deal':/決算|earnings|financial results/i.test(t)?'earnings':/学会|conference|present/i.test(t)?'presentation':titleKey(item.title);
 const region=/欧州|Europe|\bEU\b/i.test(t)?'eu':/米国|\bUS\b|United States|FDA/i.test(t)?'us':'other';
 return {key:project+':'+kind+':'+region,weight:({results:30,decision:30,launch:24,deal:20,start:15,earnings:12,presentation:8})[kind]||6,kind};
}
const relevant=/CBP|KP[ -]?100|CSB|MRX|Bondlido|臨床|治験|承認|提携|販売|買収|新株|増資|資金|認証|試験|観察|決算|certif|trial|results|approval|partnership|launch|acquisition|offering|funding|earnings|flight/i;
const negative=/希薄化|新株|新株予約権|増資|資金不足|資金繰り|中止|失敗|遅延|不承認|dilution|offering|cash shortfall|delay|failure|rejection|termination/i;
const success=s=>['success','fallback'].includes(s?.result);
function rawEvents(data,external){
 const reviewed=(data.reviewed?.events||[]).map(e=>({...e,official:true}));
 const facts=Object.values(data.automation?.facts||{}).filter(f=>f.kind==='event').map(f=>({...f.value,source:f.evidence,official:true}));
 const entries=Object.entries(data.sources||{}).filter(([id])=>['ir','tdnet'].includes(id)).flatMap(([,s])=>(s.record?.entries||[]).map(e=>({...e,official:true,publishedAt:e.publishedAt||e.fields?.['開示日時']||e.fields?.['公表日時']})));
 const signals=(data.signals||[]).map(s=>({...s.evidence,official:true}));
 const outside=(external?.items||Object.values(external?.sources||{}).flatMap(s=>s.items||[])).filter(e=>e.kind!=='market'&&e.retrievalStatus!=='failed'&&e.verification?.article!=='not_fetched').map(e=>({...e,official:['partner','regulator'].includes(e.kind)}));
 return [...reviewed,...facts,...entries,...signals,...outside];
}
export function candidatesFor(company,data,at,{health=data.health,external=data.external}={}){
 const candidates={},raw=rawEvents(data,external),events=new Map(),risks=new Map();
 const failed=Object.values(health?.sources||{}).some(s=>s.result==='failed')||Object.values(external?.sources||{}).some(s=>s.kind!=='market'&&s.result==='failed');
 for(const item of raw){
  const text=[item.title,item.detail,item.original].filter(v=>typeof v==='string').join(' ');
  const publication=v=>Date.parse(v.publishedAt||v.source?.publishedAt||'')||0;
  if(raw.some(other=>other!==item&&['completed','cancelled','canceled','terminated'].includes(other.progress)&&publication(other)>=publication(item)&&materialIdentity(company,other).key===materialIdentity(company,item).key))continue;
  const range=futureRange(item,at);if(!range||!relevant.test(text)||item.verification?.article==='not_fetched')continue;
  const identity=materialIdentity(company,item),topicId=identity.key,e={...item,range,topicId,identity};
  const list=negative.test(text)?risks:events,old=list.get(topicId);if(!old||(!old.official&&e.official)||old.official===e.official&&Date.parse(e.publishedAt||e.source?.publishedAt||0)>Date.parse(old.publishedAt||old.source?.publishedAt||0))list.set(topicId,e);
 }
 const catalystRows=[...events.values()],riskRows=[...risks.values()];
 const marketSource=external?.sources?.market,marketItem=marketSource?.items?.at(-1),market=marketItem?.market;
 const marketOK=success(marketSource)&&inWindow(marketItem?.publishedAt,8,at)===true&&market?.points>=20&&Number.isFinite(market.first20)&&market.first20>0&&market.last>0&&market.ma20>0&&market.avgVol20>0&&Number.isFinite(market.lastVolume);
 const unknown=label=>metric(null,[],label+'の30日内の根拠が不足しています。',failed?'failed':'insufficient');
 if(catalystRows.length){
  const scores=catalystRows.map(e=>{
   const published=e.publishedAt||e.source?.publishedAt;
   let score=e.identity.weight*(published&&Number.isFinite(Date.parse(published))&&day(published)===day(at)?1:.6);
   const rows=market?.history?.filter(r=>r.date.slice(0,10)>=String(published||'').slice(0,10));
   const reaction=published&&rows?.length&&rows[0].close>0?market.last/rows[0].close-1:null;
   if(reaction!==null&&reaction>=.15)score*=.5;
   return {event:e,score:Math.round(score),pricedInReaction:reaction};
  }).sort((a,b)=>b.score-a.score);
  candidates.overseas=metric(Math.min(30,scores[0].score),scores.map(v=>evidence(v.event,company)),RULES.overseas,'evaluated',{pricing:'公表翌日以降の既知予定は40%割引。発表後の値上がりを確認できる場合は追加割引。',reaction:scores[0].pricedInReaction});
  const certainty=catalystRows.map(e=>({e,score:(e.official?(e.certainty==='confirmed'?20:12):8)+(e.range.precise?5:3)})).sort((a,b)=>b.score-a.score);
  candidates.industry=metric(certainty[0].score,[evidence(certainty[0].e,company)],RULES.industry);
 }else {candidates.overseas=unknown('上昇材料');candidates.industry=unknown('実現確度・時期');}
 const scenario=data.valuation;
 const scenarioRange=scenario&&futureRange({eventDate:scenario.targetDate},at);
 if(marketOK&&scenarioRange&&inWindow(scenario.asOf,8,at)===true&&scenario.targetPrice>0&&scenario.source?.url&&scenario.basis&&scenario.horizonDays<=30){
  const upside=Math.max(0,scenario.targetPrice/market.last-1);
  candidates.partnership=metric(Math.min(15,Math.round(upside/.3*15)),[evidence({...scenario,title:'30日価格シナリオ',original:scenario.basis,range:scenarioRange},company),evidence(marketItem,company)],RULES.partnership);
 }else candidates.partnership=metric(null,[],'30日以内の価格シナリオを裏付ける出典・現在株価が不足。過去高値や売上倍率だけでは上値余地を作りません。',marketSource?.result==='failed'?'failed':'insufficient');
 if(marketOK){
  const change=market.last/market.first20-1,volume=market.avgVol20>0?market.lastVolume/market.avgVol20:null;
  let score=(change>=.05?6:change>=0?4:change>=-.05?2:0)+(market.last>=market.ma20?5:1)+(volume===null?0:volume>=1.2?4:volume>=.8?2:0);
  if(change>=.3&&market.last/market.ma20>=1.2)score=Math.max(0,score-4);
  candidates.development=metric(Math.min(15,score),[evidence(marketItem,company)],RULES.development,'evaluated',{marketAsOf:marketItem.publishedAt,change20:change,volumeRatio:volume});
 }else candidates.development=metric(null,[],'最新8暦日以内・20営業日以上の株価と出来高を確認できず未評価。',marketSource?.result==='failed'?'failed':'insufficient');
 const coverage=data.riskCoverage;
 if(coverage?.complete===true&&inWindow(coverage.asOf,2,at)===true&&coverage.source?.url){
  const penalty=riskRows.reduce((n,e)=>n+(/新株|希薄化|offering|dilution/i.test(e.title)?8:5),0);
  candidates.novelty=metric(Math.max(0,15-penalty),[evidence({...coverage,title:'30日下落リスクの確認範囲',original:coverage.basis||'資金繰り・希薄化・開発・規制リスクを確認'},company),...riskRows.map(e=>evidence(e,company))],RULES.novelty);
 }else candidates.novelty=metric(null,riskRows.map(e=>evidence(e,company)),'資金繰り・希薄化・開発・規制リスクを十分に確認できず未評価。確認できた下落要因は別途表示。',failed?'failed':'insufficient');
 const catalysts=catalystRows.map(e=>({...evidence(e,company),certainty:e.certainty||'planned'})),downsideRisks=riskRows.map(e=>evidence(e,company));
 return {candidates,catalysts,downsideRisks,observed:[...new Set([...catalysts,...downsideRisks].map(e=>hash([e.topicId,e.original])))]};
}
export async function updateTemperature(company,{directory=root,now=new Date(),fetchImpl=fetch,forceExternal=false,cachedExternal=false}={}){
 const data=await read(path.join(directory,company,'data/events.json'));if(!data)throw Error('公式保存データがありません。');
 const health=await read(path.join(directory,company,'data',company==='canbas'?'events-status.json':'status.json'));
 const file=path.join(directory,'stocks/data',company+'.json'),previous=await read(file),at=now.toISOString();
 if(previous&&previous.rubricVersion!==RUBRIC_VERSION){
  const backup=path.join(directory,'stocks/data/history-backup',company+'-v'+(previous.rubricVersion??'legacy')+'.json');
  if(!await read(backup))await write(backup,previous);
 }
 const external=cachedExternal?previous?.external:await collectExternal(company,{previous:previous?.external,fetchImpl,now,force:forceExternal,data,health});
 const {candidates,observed,catalysts,downsideRisks}=candidatesFor(company,data,at,{health,external});
 const next=assess({previous,candidates,observed,at,failed:Object.values(candidates).some(m=>m.status==='failed')});
 next.company=company;next.external=external;next.sources=health;next.catalysts=catalysts;next.downsideRisks=downsideRisks;
 next.unassessed=Object.keys(CATEGORIES).filter(k=>next.metrics[k].score===null);
 next.retrievalWarnings=[...Object.entries(health?.sources||{}),...Object.entries(external?.sources||{})].filter(([,s])=>s.result==='failed').map(([source,s])=>({source,error:s.error||'取得失敗'}));
 validateTemperature(next);await write(file,next);return {company,status:next.status,percent:next.percent,assessed:next.assessed,window:next.window};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{
 const company=process.argv[process.argv.indexOf('--company')+1];if(!['canbas','kringle','joby','medrx'].includes(company))throw Error('--companyを指定してください。');
 console.log(JSON.stringify(await updateTemperature(company,{cachedExternal:process.argv.includes('--cached-external')})));
}catch(e){console.error(e.message);process.exitCode=1;}
