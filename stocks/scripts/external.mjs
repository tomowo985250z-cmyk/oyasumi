// Server-side public metadata only: publisher feeds/pages, society-deposited
// Crossref records, partner news and the existing regulator snapshots.
import {createHash} from 'node:crypto';
import {plain} from '../../kringle/scripts/sources.mjs';
import {safeURL,titleKey} from '../temperature-model.mjs';
const hash=v=>createHash('sha256').update(v).digest('hex');
const identities={canbas:/\bCBP[ -]?501\b|\bCBS[ -]?9106\b|\bCanBas\s+(?:Co|Ltd)/i,kringle:/\bKringle\s+Pharma|\bKP[ -]?100(?:IT|LI)\b|\bCSB[ -]?001\b/i,joby:/\bJoby(?:\s+Aviation)?\b/i,medrx:/\bMRX[ -]?(?:4TZT|5LBT|7MLL|9FLT|6LDT)\b|\bBondlido\b|\bALTO[ -]?101\b|\bMEDRx\s+(?:Co|USA)/i};
const queries={canbas:'CBP501',kringle:'CSB-001',joby:'"Joby Aviation"',medrx:'ALTO-101'};
const partner={
 canbas:{id:'stemline',name:'Stemline（旧ライセンス先・現在の契約を意味しない）',url:'https://stemline.com/news-and-media/',marker:/Stemline News/i},
 kringle:{id:'claris',name:'Claris Bio',url:'https://www.clarisbio.com/news/press-releases/',marker:/Press Releases/i},
 joby:{id:'toyota',name:'Toyota Global（日本発）',url:'https://global.toyota/en/newsroom/corporate/',marker:/Toyota|TOYOTA/,foreign:false},
 medrx:{id:'alto',name:'Alto Neuroscience',url:'https://investors.altoneuroscience.com/news/default.aspx',marker:/Alto Neuroscience/}
};
export function sourcesFor(company){return [
 {id:'media',kind:'media',name:company==='joby'?'Aviation International News':'BioPharma Dive',url:company==='joby'?'https://www.ainonline.com/':'https://www.biopharmadive.com/feeds/news/',format:company==='joby'?'html':'rss',marker:company==='joby'?/Aviation International News|FutureFlight|AINonline/i:/<rss\b/i},
 {id:'society',kind:'society',name:'学会登録書誌（Crossref）',url:'https://api.crossref.org/works?'+new URLSearchParams({'query.title':queries[company],rows:'12',filter:company==='joby'?'type:proceedings-article':'type:journal-article'}),format:'crossref'},
 {...partner[company],kind:'partner',format:'html'},
 ...company==='joby'?[{id:'toyota-alliance',name:'Toyota Global（日本発・製造協業の公表）',kind:'partner',url:'https://global.toyota/en/newsroom/corporate/44579871.html',format:'article',marker:/Joby Aviation/,foreign:false}]:[],
 ...company==='medrx'?[{id:'fda',kind:'regulator',name:'FDA Drugs@FDA / openFDA',url:'https://api.fda.gov/drug/drugsfda.json?search=products.brand_name:BONDLIDO&limit=1',format:'fda'}]:[]
 ];}
const title=v=>plain(String(v||'').replace(/^<!\[CDATA\[|\]\]>$/g,''));
function allowedLink(value,source){const url=safeURL(value);if(!url)return null;const host=new URL(url).hostname,base=new URL(source.url).hostname.replace(/^www\./,'');return host===base||host.endsWith('.'+base)?url:null;}
const entry=(source,url,heading,extra={})=>({url,title:title(heading),original:title(heading),page:source.kind==='society'?'出版社・学会登録書誌':'公開見出し',publisher:source.name,kind:source.kind,foreign:source.foreign!==false,...extra});
export function parseExternal(source,body,company){
 const matches=t=>identities[company].test(t),out=[];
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
 }else if(source.format==='article'){
  if(!source.marker.test(body))throw Error('対象の公式記事を確認できません');
  const heading=title(body.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]);
  if(matches(heading)&&/launch.*(?:manufacturing|alliance)/i.test(heading))out.push(entry(source,source.url,heading,{industry:true,publishedAt:body.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1]||null}));
 }else{
  if(!source.marker.test(body))throw Error('公開ページ・フィードの形式を確認できません');
  const records=source.format==='rss'?[...body.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].map(m=>({heading:m[1].match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1],url:m[1].match(/<link[^>]*>([\s\S]*?)<\/link>/i)?.[1],publishedAt:m[1].match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1]})):[...body.matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m=>({heading:m[2],url:m[1]}));
  for(const r of records){const heading=title(r.heading);if(heading.length<25||heading.length>600||!matches(heading))continue;
   let url;try{url=allowedLink(new URL(title(r.url),source.url).href,source);}catch{continue;}if(!url||url===source.url||/\/(?:tag|category|search)\//.test(new URL(url).pathname))continue;
   const industry=source.kind==='partner'&&/releases?.*(?:data|results)|reports?.*(?:topline|clinical|results)|(?:signs?|enters?|completes?|establishes?).*(?:agreement|partnership|collaboration|venture)|(?:initiates?|completes?).*(?:trial|study)|(?:presents?).*(?:data|results)/i.test(heading)&&!/\bto (?:present|host)|\bwill\b|upcoming|planned|financial results|investor conference/i.test(heading);
   const publishedAt=r.publishedAt&&Number.isFinite(Date.parse(r.publishedAt))?new Date(r.publishedAt).toISOString():null;
   out.push(entry(source,url,heading,{industry,publishedAt}));
  }
 }
 return out;
}
export function deduplicateExternal(items){const urls=new Set(),topics=new Set();return items.filter(i=>{
 const url=safeURL(i.url),topic=i.topicId||titleKey(i.title.replace(/^abstract\s+[\w.-]+\s*:\s*/i,''));if(!url||urls.has(url)||topics.has(topic))return false;urls.add(url);topics.add(topic);return true;
});}
export function externalSignals(items){return items.flatMap(i=>[
 ...i.foreign?[{category:'overseas',independentOfficial:true,evidence:{...i,asOf:i.publishedAt||null}}]:[],
 ...i.industry?[{category:'industry',independentOfficial:true,evidence:{...i,asOf:i.publishedAt||null}}]:[]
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
 const at=now.toISOString(),state=structuredClone(previous||{schemaVersion:1,sources:{}});
 await Promise.all(sourcesFor(company).map(async source=>{
  const prior=state.sources[source.id];if(!force&&prior?.url===source.url&&prior?.lastAttemptAt&&Date.parse(at)-Date.parse(prior.lastAttemptAt)<23*3600000)return;
  try{const r=await retrieve(source,prior?.url===source.url?prior:null,fetchImpl),fresh=r.unchanged?[]:parseExternal(source,r.body,company),freshURLs=new Set(fresh.map(i=>i.url)),merged=deduplicateExternal([...(prior?.items||[]).filter(i=>!freshURLs.has(i.url)),...fresh]);
   state.sources[source.id]={name:source.name,kind:source.kind,url:source.url,result:'success',lastAttemptAt:at,lastSuccessAt:at,etag:r.etag||prior?.etag||null,lastModified:r.lastModified||prior?.lastModified||null,hash:r.hash||prior?.hash||null,items:merged,matchCount:merged.length,error:null};
  }catch(e){state.sources[source.id]={...prior,name:source.name,kind:source.kind,url:source.url,result:'failed',lastAttemptAt:at,lastSuccessAt:prior?.lastSuccessAt||null,items:prior?.items||[],error:e.message};}
 }));
 // Reuse daily regulator retrievals; registry listings alone do not earn points.
 if(company!=='medrx'){
  const key=company==='canbas'?'ctis':company==='joby'?'faa':'ctgov',snapshot=data?.sources?.[key],status=health?.sources?.[key];
  const items=company==='joby'?(snapshot?.record?.entries||[]).filter(e=>/FAA公開記事/.test(e.kind)&&/eipp|evtol-integration-pilot-program/i.test(e.url)).map(e=>entry({name:'FAA',kind:'regulator'},e.url,e.title,{original:'FAA公開記事にJobyへの言及を本文確認（既存取得処理）',publishedAt:e.fields?.['公表日']||null})):[];
  state.sources.regulator={name:company==='canbas'?'CTIS':company==='joby'?'FAA':'ClinicalTrials.gov',kind:'regulator',result:status?.result||'failed',lastAttemptAt:status?.lastAttemptAt||at,lastSuccessAt:status?.lastSuccessAt||null,error:status?.error||null,items,coverage:'既存の毎日取得を再利用。登録・募集状態のみでは反応と判定しない。'};
 }
 state.items=deduplicateExternal(Object.values(state.sources).flatMap(s=>s.items||[]));state.signals=externalSignals(state.items);return state;
}
