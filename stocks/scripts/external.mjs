// Server-side public metadata only: publisher feeds/pages, society-deposited
// Crossref records, partner news and the existing regulator snapshots.
import {createHash} from 'node:crypto';
import {plain} from '../../kringle/scripts/sources.mjs';
import {safeURL,titleKey,day,inWindow,futureRange} from '../temperature-model.mjs';
import {newsSources,parseNews,headlineKey,newsCoverage} from './news-rss.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const identities={canbas:/\bCBP[ -]?501\b|\bCanBas\s+(?:Co|Ltd)/i,kringle:/\bKringle\s+Pharma|\bKP[ -]?100(?:IT|LI)\b|\bCSB[ -]?001\b/i,joby:/\bJoby(?:\s+Aviation)?\b/i,medrx:/\bMRX[ -]?(?:4TZT|5LBT|7MLL|9FLT|6LDT)\b|\bBondlido\b|\bTerrain\s+Pharmaceuticals\b|\bALTO[ -]?101\b|\bMEDRx\s+(?:Co|USA)/i};
const queries={canbas:'CBP501',kringle:'CSB-001',joby:'"Joby Aviation"',medrx:'Bondlido'};
const marketTicker={canbas:'4575.T',kringle:'4884.T',joby:'JOBY',medrx:'4586.T'};
const partner={
 canbas:{id:'stemline',name:'Stemline（旧ライセンス先・現在の契約を意味しない）',url:'https://stemline.com/news-and-media/',marker:/Stemline News/i},
 kringle:{id:'claris',name:'Claris Bio',url:'https://www.clarisbio.com/news/press-releases/',marker:/Press Releases/i},
 joby:{id:'toyota',name:'Toyota Global（日本発）',url:'https://global.toyota/en/newsroom/corporate/',marker:/Toyota|TOYOTA/,foreign:false},
 medrx:{id:'alto',name:'Alto Neuroscience',url:'https://investors.altoneuroscience.com/news/default.aspx',marker:/Alto Neuroscience/}
};
export function sourcesFor(company,at=new Date().toISOString()){const since=day(new Date(Date.parse(at)-89*86400000).toISOString());return [
 {id:'media',kind:'media',name:company==='joby'?'Aviation International News':'BioPharma Dive',url:company==='joby'?'https://www.ainonline.com/':'https://www.biopharmadive.com/feeds/news/',format:company==='joby'?'html':'rss',marker:company==='joby'?/Aviation International News|FutureFlight|AINonline/i:/<rss\b/i},
 {id:'society',kind:'society',name:'学会登録書誌（Crossref・90日）',url:'https://api.crossref.org/works?'+new URLSearchParams({'query.title':queries[company],rows:'12',filter:(company==='joby'?'type:proceedings-article':'type:journal-article')+',from-pub-date:'+since}),format:'crossref'},
 {...partner[company],kind:'partner',format:'html'},
 ...company==='joby'?[{id:'toyota-alliance',name:'Toyota Global（日本発・製造協業の公表）',kind:'partner',url:'https://global.toyota/en/newsroom/corporate/44579871.html',format:'article',marker:/Joby Aviation/,foreign:false,publishedAt:'2026-06-30'}]:[],
 ...company==='medrx'?[{id:'fda',kind:'regulator',name:'FDA Drugs@FDA / openFDA',url:'https://api.fda.gov/drug/drugsfda.json?search=products.brand_name:BONDLIDO&limit=1',format:'fda'},
 {id:'terrain',kind:'partner',name:'Terrain Rx（現行の販売・製品情報）',url:'https://terrainrx.com/',format:'catalog',marker:/Terrain/i},
 {id:'bondlido',kind:'partner',name:'Bondlido米国製品サイト',url:'https://www.bondlido.com/',format:'catalog',marker:/BONDLIDO|Bondlido/i}]:[]
 ,{id:'market',kind:'market',name:'無料市場データ（Yahoo Finance chart）',url:'https://query1.finance.yahoo.com/v8/finance/chart/'+marketTicker[company]+'?range=3mo&interval=1d&events=history',format:'market',marker:/chart|timestamp/i},...newsSources(company)].filter(s=>!['crossref','fda','catalog','article'].includes(s.format)&&s.id!=='stemline');}
const title=v=>plain(String(v||'').replace(/^<!\[CDATA\[|\]\]>$/g,''));
function allowedLink(value,source){const url=safeURL(value);if(!url)return null;const host=new URL(url).hostname,base=new URL(source.url).hostname.replace(/^www\./,'');return host===base||host.endsWith('.'+base)?url:null;}
const entry=(source,url,heading,extra={})=>({url,title:title(heading),original:title(heading),page:source.kind==='society'?'出版社・学会登録書誌':'公開見出し',publisher:source.name,kind:source.kind,foreign:source.foreign!==false,...extra});
export function publicationDate(body,url=''){
 const path=new URL(url||'https://example.invalid').pathname,m=path.match(/\/(\d{2})-(\d{2})-(20\d{2})\/?$/);if(m)return m[3]+'-'+m[1]+'-'+m[2];
 const json=body.match(/"datePublished"\s*:\s*"([^"]+)"/i)?.[1];if(json&&Number.isFinite(Date.parse(json)))return json;
 for(const tag of body.match(/<meta\b[^>]+>/gi)||[])if(/(?:article:published_time|pubdate|date\.issued|publication_date)/i.test(tag)){const value=tag.match(/content=["']([^"']+)/i)?.[1];if(value&&Number.isFinite(Date.parse(value)))return new Date(value).toISOString();}
 const time=body.match(/<time\b[^>]*datetime=["']([^"']+)/i)?.[1];if(time&&Number.isFinite(Date.parse(time)))return time;
 const text=plain(body.slice(Math.max(0,body.search(/<h1\b/i)),body.search(/<h1\b/i)+2500));
 const date=text.match(/\b(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\.?\s+(\d{1,2}),?\s+(20\d{2})\b/i)?.[0];return date&&Number.isFinite(Date.parse(date))?new Date(date.replaceAll('.','')).toISOString().slice(0,10):null;
}
const reacted=t=>/releases?.*(?:data|results)|reports?.*(?:topline|clinical|results)|(?:signs?|enters?|completes?|establishes?|launch).*(?:agreement|partnership|collaboration|venture|alliance)|(?:initiates?|completes?).*(?:trial|study)|(?:presents?).*(?:data|results)/i.test(t)&&!/\bto (?:present|host)|\bwill\b|upcoming|planned|financial results|investor conference/i.test(t);
export function parseExternal(source,body,company,at=new Date().toISOString()){
 const matches=t=>identities[company].test(t),out=[];
 if(source.format==='google-news')return parseNews(source,body,company,at);
 if(source.format==='market'){
  const j=JSON.parse(body),r=j.chart?.result?.[0],q=r?.indicators?.quote?.[0],cl=r?.timestamp?.map((t,i)=>({date:new Date(t*1000).toISOString(),close:q?.close?.[i],volume:q?.volume?.[i]})).filter(x=>Number.isFinite(x.close)&&x.close>0&&Date.parse(x.date)<=Date.parse(at));
  if(!cl?.length)throw Error('市場データが空です');
  const recent=cl.slice(-63),last=recent.at(-1),first=recent[0],ma20=recent.slice(-20).reduce((n,x)=>n+x.close,0)/Math.min(20,recent.length),avgVol=recent.reduce((n,x)=>n+(x.volume||0),0)/recent.length,vol=recent.slice(-20).reduce((n,x)=>n+(x.volume||0),0)/Math.min(20,recent.length);
  const prior=recent.slice(-21,-1),avgVol20=prior.length&&prior.every(x=>Number.isFinite(x.volume))?prior.reduce((n,x)=>n+x.volume,0)/prior.length:null;
  const market={last:last.close,first:first.close,first20:recent.at(-20)?.close,ma20,avgVol,vol,avgVol20,lastVolume:last.volume,points:recent.length,history:recent};
  return [{url:source.url,title:source.name,original:JSON.stringify({ticker:marketTicker[company],last:market.last,first20:market.first20,ma20,avgVol20,lastVolume:last.volume,points:recent.length}),page:'Yahoo Finance chart API',publisher:'Yahoo Finance',kind:'market',foreign:company==='joby',publishedAt:last.date,market}];
 }
 if(source.format==='crossref'){
  const j=JSON.parse(body);if(j.status!=='ok'||!Array.isArray(j.message?.items))throw Error('Crossref書誌形式エラー');
  for(const i of j.message.items){const heading=title(i.title?.[0]),publisher=title(i.publisher);
   // Society publication is evidence of a recorded presentation, not efficacy.
   const society=/American (?:Association for Cancer Research|Society of Clinical Oncology|Academy of Ophthalmology)|Association for Research in Vision|American Institute of Aeronautics|AIAA|IEEE|SAE International/i.test(publisher);
   const conference=Boolean(i.event?.name)||/\babstract\b/i.test(heading)&&/supplement|suppl/i.test(i.issue||'');
   const doi=typeof i.DOI==='string'&&/^10\.\d{4,9}\/\S+$/i.test(i.DOI)?i.DOI:null;
   if(!matches(heading)||!society||!conference||!doi)continue;
   const parts=(i.published||i['published-print']||i.issued)?.['date-parts']?.[0],publishedAt=parts?.length>=1?parts.map((n,k)=>k?String(n).padStart(2,'0'):String(n)).join('-'):null;
   out.push(entry({...source,name:publisher},'https://doi.org/'+doi,heading,{publishedAt,topicId:'doi:'+doi.toLowerCase(),industry:true,original:heading+' · '+title(i['container-title']?.[0])+' · '+publisher}));
  }
 }else if(source.format==='fda'){
  const j=JSON.parse(body);if(!Array.isArray(j.results)||!j.results.length)throw Error('FDA形式エラー');
  for(const r of j.results){if(!/MEDRX/i.test(r.sponsor_name)||!r.products?.some(p=>p.brand_name==='BONDLIDO'))continue;
   for(const s of r.submissions||[]){if(s.submission_status!=='AP'||s.submission_type!=='ORIG')continue;const doc=s.application_docs?.find(d=>d.type==='Letter'&&/^https:\/\/www\.accessdata\.fda\.gov\//.test(d.url));if(!doc)continue;
    out.push(entry(source,doc.url,'FDA BONDLIDO 販売承認（'+r.application_number+'）',{industry:true,topicId:r.application_number,publishedAt:s.submission_status_date?.replace(/^(\d{4})(\d{2})(\d{2})$/,'$1-$2-$3'),original:r.sponsor_name+' / BONDLIDO / '+s.submission_type+' / '+s.submission_status+' / '+s.submission_status_date,page:'FDA承認書・公式承認記録'}));
   }
  }
 }else if(source.format==='catalog'){
  if(!source.marker.test(body))throw Error('製品・販売元ページを確認できません');
  const text=plain(body),m=text.match(identities[company]);if(m)out.push(entry(source,source.url,title(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1])||source.name,{windowEligible:false,publishedAt:null,original:text.slice(Math.max(0,m.index-50),m.index+150)}));
  out.push(...parseExternal({...source,format:'html'},body,company).filter(i=>/\/(?:news|press|releases?|blog)(?:\/|-)|\/20\d{2}[/-]/i.test(new URL(i.url).pathname)));
 }else if(source.format==='article'){
  if(!source.marker.test(body))throw Error('対象の公式記事を確認できません');
  const heading=title(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
  if(matches(heading))out.push(entry(source,source.url,heading,{industry:reacted(heading),publishedAt:publicationDate(body,source.url)||source.publishedAt||null}));
 }else{
  if(!source.marker.test(body))throw Error('公開ページ・フィードの形式を確認できません');
  const records=source.format==='rss'?[...body.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(m=>({heading:m[1].match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1],url:m[1].match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1],publishedAt:m[1].match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1]})):[...body.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m=>({heading:m[2],url:m[1]}));
  for(const r of records){const heading=title(r.heading),partnerDetail=company==='kringle'&&source.kind==='partner'&&/Claris\s+(?:Bio|Biotherapeutics)/i.test(heading);if(heading.length<25||heading.length>600||!matches(heading)&&!partnerDetail)continue;
   let url;try{url=allowedLink(new URL(title(r.url),source.url).href,source);}catch{continue;}if(!url||url===source.url||/\/(?:tag|category|search)\//.test(new URL(url).pathname))continue;
   const industry=source.kind==='partner'&&reacted(heading);
   const publishedAt=r.publishedAt&&Number.isFinite(Date.parse(r.publishedAt))?new Date(r.publishedAt).toISOString():publicationDate('',url);
   out.push(entry(source,url,heading,{industry,publishedAt,needsDetail:!matches(heading)||!publishedAt}));
  }
 }
 return out;
}
export function deduplicateExternal(items){const urls=new Set(),topics=new Set();return items.filter(i=>{
 const url=safeURL(i.url),topic=i.topicId||headlineKey(i.title.replace(/^abstract\s+[\w.-]+\s*:\s*/i,''));if(!url||urls.has(url)||topics.has(topic))return false;urls.add(url);topics.add(topic);return true;
});}
export function externalSignals(items){return items.flatMap(i=>[
 ...i.kind==='market'&&i.market?[{category:'market',independentOfficial:true,evidence:{...i,asOf:i.publishedAt||null}}]:[],
 ...i.social?[{category:'social',independentOfficial:false,evidence:{...i,asOf:i.publishedAt||null}}]:[],
 ...i.kind!=='market'&&i.foreign&&i.windowEligible!==false?[{category:'overseas',independentOfficial:true,evidence:{...i,asOf:i.publishedAt||null}}]:[],
 ...i.kind!=='market'&&i.industry&&i.windowEligible!==false?[{category:'industry',independentOfficial:true,evidence:{...i,asOf:i.publishedAt||null}}]:[]
 ]);}
async function retrieve(source,prior,fetchImpl){
 const headers={'User-Agent':'OyasumiPublicMonitor/1.0 (https://github.com/tomowo985250z-cmyk/oyasumi)','Accept':'application/json,application/rss+xml,text/html'};if(prior?.etag)headers['If-None-Match']=prior.etag;if(prior?.lastModified)headers['If-Modified-Since']=prior.lastModified;
 let url=source.url,r;
 for(let redirects=0;redirects<4;redirects++){
  r=await fetchImpl(url,{headers,redirect:'manual',signal:AbortSignal.timeout(20000)});
  if(![301,302,303,307,308].includes(r.status))break;
  const location=r.headers.get('location'),next=location&&allowedLink(new URL(location,url).href,source);if(!next)throw Error('許可外のリダイレクト');url=next;
 }
 if(r.status===304&&prior?.lastSuccessAt)return {unchanged:true};if(!r.ok)throw Error('公開情報 HTTP '+r.status);
 const chunks=[];let size=0;for await(const b of r.body){size+=b.length;if(size>2*1024*1024)throw Error('公開情報の上限2MBを超えました');chunks.push(b);}const body=Buffer.concat(chunks).toString('utf8');
 return {body,etag:r.headers.get('etag'),lastModified:r.headers.get('last-modified'),hash:hash(body)};
}
export async function collectExternal(company,{previous,fetchImpl=fetch,now=new Date(),force=false,data,health}={}){
 const at=now.toISOString(),state=structuredClone(previous||{schemaVersion:1,sources:{}}),activeSources=sourcesFor(company,at);
 state.sources=Object.fromEntries(Object.entries(state.sources).filter(([id])=>id==='regulator'||activeSources.some(s=>s.id===id)));
 await Promise.all(activeSources.map(async source=>{
  const version=['google-news','market'].includes(source.format)?4:3,prior=state.sources[source.id],compatible=prior?.parserVersion===version&&prior?.url===source.url&&prior?.kind===source.kind;if(!force&&compatible&&prior?.lastAttemptAt&&Date.parse(at)-Date.parse(prior.lastAttemptAt)<23*3600000)return;
  try{const r=await retrieve(source,compatible?prior:null,fetchImpl),fresh=r.unchanged?[]:parseExternal(source,r.body,company,at),details=structuredClone(prior?.details||{});
   for(const item of fresh.filter(e=>e.needsDetail).slice(0,3)){
    const p=details[item.url],doc=await retrieve({...source,url:item.url},p,fetchImpl);if(doc.unchanged){Object.assign(item,p.item||{exclude:true});continue;}
    const scoped=doc.body.slice(Math.max(0,doc.body.search(/<h1\b/i))).split(/(?:About Claris|About Terrain|Forward-Looking Statements)/i)[0],text=plain(scoped),match=text.match(identities[company]);
    const forward=text.search(/予定|見込|計画|expected|scheduled|plans? to|upcoming|\bwill\b/i);
    Object.assign(item,{publishedAt:publicationDate(doc.body,item.url),needsDetail:false,...match?{original:text.slice(Math.max(0,match.index-30),match.index+170),forwardText:forward<0?'':text.slice(Math.max(0,forward-80),forward+500)}:{exclude:true}});details[item.url]={hash:doc.hash,etag:doc.etag,lastModified:doc.lastModified,lastSuccessAt:at,item:{...item}};
   }
   const usable=fresh.filter(e=>!e.exclude&&!e.needsDetail),freshURLs=new Set(fresh.map(i=>i.url));let merged=deduplicateExternal([...(source.query&&!compatible?[]:prior?.items||[]).filter(i=>!freshURLs.has(i.url)).map(i=>({...i,publishedAt:i.publishedAt||publicationDate('',i.url)})),...usable]);if(source.query)merged=merged.sort((a,b)=>Number(b.windowEligible)-Number(a.windowEligible)||Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).slice(0,8);
   state.sources[source.id]={name:source.name,kind:source.kind,url:source.url,result:'success',parserVersion:version,lastAttemptAt:at,lastSuccessAt:at,etag:r.etag||prior?.etag||null,lastModified:r.lastModified||prior?.lastModified||null,hash:r.hash||prior?.hash||null,items:merged,details,matchCount:merged.length,error:null,...source.query?{query:source.query,group:source.group,searchCoverage:fresh.searchCoverage||prior?.searchCoverage}:{}};
  }catch(e){state.sources[source.id]={...prior,name:source.name,kind:source.kind,url:source.url,result:'failed',parserVersion:version,lastAttemptAt:at,lastSuccessAt:prior?.lastSuccessAt||null,items:prior?.items||[],error:e.message,...source.query?{query:source.query,group:source.group,searchCoverage:{status:'incomplete',sufficient:false,reason:'取得失敗のため検索範囲を確認できません。'}}:{}};}
 }));
 // Reuse daily regulator retrievals; registry listings alone do not earn points.
 if(company!=='medrx'){
  const key=company==='canbas'?'ctis':company==='joby'?'faa':'ctgov',snapshot=data?.sources?.[key],status=health?.sources?.[key]?{...health.sources[key]}:null;
  const items=company==='joby'?(snapshot?.record?.entries||[]).filter(e=>/FAA公開記事/.test(e.kind)&&/eipp|evtol-integration-pilot-program/i.test(e.url)).map(e=>entry({name:'FAA',kind:'regulator'},e.url,e.title,{original:'FAA公開記事にJobyへの言及を本文確認（既存取得処理）',publishedAt:e.fields?.['公表日']||previous?.sources?.regulator?.items.find(i=>i.url===e.url)?.publishedAt||null})):company==='canbas'?(snapshot?.record?.entries||[]).filter(e=>e.original?.approval==='approved').map(e=>entry({name:'CTIS・欧州各国の治験当局',kind:'regulator'},e.url,'CBP501欧州第III相・'+e.title+'開始承認',{industry:true,eventTopic:'cbp501:phase3-authorization:eu',publishedAt:e.fields?.['判断日'],original:JSON.stringify(e.original)+' / 施設数 '+e.fields?.['公開施設数'],page:'CTIS国別決定・募集・施設情報'})):[];
  if(company==='joby'&&items.some(i=>!i.publishedAt)&&status?.result==='success')try{for(const item of items.filter(i=>!i.publishedAt)){const doc=await retrieve({url:item.url},null,fetchImpl);item.publishedAt=publicationDate(doc.body,item.url);}}catch(e){status.result='failed';status.error=e.message;}
  state.sources.regulator={name:company==='canbas'?'CTIS・欧州8参加国':company==='joby'?'FAA':'ClinicalTrials.gov',kind:'regulator',url:company==='canbas'?'https://euclinicaltrials.eu/ctis-public/view/2024-511500-16-01':company==='joby'?'https://www.faa.gov/':'https://clinicaltrials.gov/',result:status?.result||'failed',lastAttemptAt:status?.lastAttemptAt||at,lastSuccessAt:status?.lastSuccessAt||null,error:status?.error||null,items,...company==='canbas'?{countries:snapshot?.record?.entries.map(e=>({country:e.id,approval:e.original?.approval,recruitment:e.original?.recruitment,decisionDate:e.fields?.['判断日'],sites:e.fields?.['公開施設数']}))||[]}:{},coverage:'既存の毎日取得を再利用。CTISの国別決定・募集・施設を含む。登録一覧だけでは反応と判定しない。'};
 }
 for(const s of Object.values(state.sources)){s.items=(s.items||[]).filter(i=>i.kind==='market'||futureRange(i,at));s.matchCount=s.items.length;}
 state.items=deduplicateExternal(Object.entries(state.sources).sort(([,a],[,b])=>Number(Boolean(a.query))-Number(Boolean(b.query))).flatMap(([id,s])=>(s.items||[]).map(i=>({...i,sourceId:id,retrievalStatus:s.result}))));state.signals=externalSignals(state.items.filter(i=>i.retrievalStatus==='success'));state.searchCoverage=newsCoverage(state.sources);return state;
}
