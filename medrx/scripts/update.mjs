import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {extractPdf} from '../../event-shared/pdf.mjs';
import {plain} from '../../kringle/scripts/sources.mjs';
import {hash,read,write} from '../../stocks/scripts/temperature.mjs';
import {titleKey} from '../../stocks/temperature-model.mjs';
export const IR_URL='https://www.xj-storage.jp/public-list/GetList2.aspx?company=AS98942&len=100&output=json';
export function officialURL(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password&&((u.hostname==='contents.xj-storage.jp'&&u.pathname.startsWith('/xcontents/AS98942/'))||(u.hostname==='www.xj-storage.jp'&&u.pathname==='/public-list/GetList2.aspx'&&u.searchParams.get('company')==='AS98942')||u.hostname==='www.medrx.co.jp')?u.href:null;}catch{return null;}}
export function normalizeIR(body){const data=JSON.parse(body);if(!Array.isArray(data.items)||!data.items.length||Number(data.length)!==data.items.length)throw Error('公式IR一覧の形式・件数が不正です。');const entries=data.items.map(i=>{const f=i.files?.find(f=>f.type==='PDF-GENERAL'),url=officialURL(f?.url),date=i.publishDate?.replaceAll('/','-').replace(' ','T')+'+09:00';if(!i.title||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\+09:00$/.test(date)||!Number.isFinite(Date.parse(date)))throw Error('公式IR項目を確認できません。');if(!url)return null;return{id:url,title:plain(i.title),url,publishedAt:date,fields:{'開示日時':date,'本文確認':'未確認'}};}).filter(Boolean).sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt));if(!entries.length)throw Error('公式文書がありません。');return {entries};}
async function download(url,fetchImpl,prior){if(!officialURL(url))throw Error('公式リンクの確認に失敗しました。');const headers={'User-Agent':'OyasumiOfficialMonitor/1.0'};if(prior?.etag)headers['If-None-Match']=prior.etag;if(prior?.lastModified)headers['If-Modified-Since']=prior.lastModified;const r=await fetchImpl(url,{signal:AbortSignal.timeout(25000),redirect:'error',headers});if(r.status===304&&prior?.hash)return null;if(!r.ok)throw Error('公式取得 HTTP '+r.status);const chunks=[];let size=0;for await(const b of r.body){size+=b.length;if(size>8*1024*1024)throw Error('取得上限8MBを超えました。');chunks.push(b);}const bytes=Buffer.concat(chunks);bytes.etag=r.headers.get('etag');bytes.lastModified=r.headers.get('last-modified');return bytes;}
export function documentSignals(entry,pages,at){
 const result=[];
 for(const [index,p] of pages.entries()){
  const text=p.text.replace(/\s+/g,' '),put=(category,score,match)=>{const start=Math.max(0,match.index-45);result.push({category,score,evidence:{url:entry.url,title:entry.title,page:String(index+1),original:text.slice(start,Math.min(text.length,match.index+match[0].length+75)),publishedAt:entry.publishedAt,asOf:entry.publishedAt,confirmedAt:at,documentHash:entry.documentHash}});};
  // Narrow, completed disclosures only. A market-segment approval is never a drug approval.
  if(/MRX-5LBT|Bondlido/.test(entry.title)&&/販売承認取得/.test(entry.title)){
   const m=text.match(/(?:販売承認を取得|承認を取得|承認されました)/);if(m&&/FDA|米国食品医薬品局/.test(text))put('development',20,m);
  }
  if(/臨床第[２2]相試験開始/.test(entry.title)&&/MRX-4TZT/.test(entry.title)){
   const m=text.match(/(?:開始しました|開始した|投与を開始)/);if(m)put('development',10,m);
  }
  if(/Terrain.*販売提携/.test(entry.title)){
   const m=text.match(/(?:契約を締結|締結しました|締結した|締結して)/);if(m)put('partnership',4,m);
  }
 }
 // One business topic per document/category, even if repeated on several pages.
 return result.filter((s,i,a)=>a.findIndex(v=>v.category===s.category)===i);
}
export async function update({directory=fileURLToPath(new URL('../data/',import.meta.url)),fetchImpl=fetch,extract=extractPdf,now=new Date()}={}){
 const at=now.toISOString(),file=path.join(directory,'events.json'),old=await read(file),priorHealth=await read(path.join(directory,'status.json'));
 const data=old?structuredClone(old):{schemaVersion:1,sources:{},documents:{},signals:[],history:[]},status={schemaVersion:1,sources:{}};
 try{
  const bytes=await download(IR_URL,fetchImpl),record=normalizeIR(bytes.toString('utf8')),prior=data.sources.ir;
  const merged=new Map((prior?.record.entries||[]).map(e=>[e.url,e]));for(const e of record.entries)merged.set(e.url,e);
  const combined={entries:[...merged.values()].sort((a,b)=>b.publishedAt.localeCompare(a.publishedAt))},digest=hash(combined);
  if(prior?.hash!==digest){data.sources.ir={record:combined,hash:digest,observedAt:at};data.history.push({at,kind:prior?'updated':'initial',newURLs:record.entries.filter(e=>!prior?.record.entries.some(p=>p.url===e.url)).map(e=>e.url)});}
  status.sources.ir={result:'success',lastAttemptAt:at,lastSuccessAt:at,dataResult:prior?.hash===digest?'unchanged':prior?'changed':'initial',url:IR_URL,coverage:'メドレックス公式サイト指定のXJ-Storage・最新100開示。過去の保存分は保持。'};
  const topics=new Set(),targets=combined.entries.filter(e=>/MRX-5LBT.*販売承認取得|MRX-4TZT.*臨床第[２2]相試験開始|Terrain.*販売提携/.test(e.title)).filter(e=>{const key=titleKey(e.title).replace(/と上市時期について|について/g,'');if(topics.has(key))return false;topics.add(key);return true;}).slice(0,8);
  let failed=false;
  for(const entry of targets){
   const priorDocument=data.documents[entry.url];if(priorDocument?.result==='success'&&Date.parse(at)-Date.parse(priorDocument.checkedAt)<23*3600000)continue;
   try{const pdf=await download(entry.url,fetchImpl,priorDocument);if(!pdf||hash(pdf)===priorDocument?.hash){priorDocument.checkedAt=at;continue;}if(!pdf.subarray(0,5).equals(Buffer.from('%PDF-')))throw Error('PDF形式ではありません。');const pages=await extract(pdf),documentHash=hash(pdf),signals=documentSignals({...entry,documentHash},pages,at);data.documents[entry.url]={result:'success',hash:documentHash,etag:pdf.etag,lastModified:pdf.lastModified,checkedAt:at,signals};}
   catch(e){failed=true;status.sources[entry.url]={result:'failed',lastAttemptAt:at,lastSuccessAt:priorHealth?.sources?.[entry.url]?.lastSuccessAt||null,error:e.message};}
  }
  const signals=Object.values(data.documents).flatMap(d=>d.signals||[]),latest=new Map();for(const s of signals){const key=s.category==='partnership'?'terrain':s.evidence.title.includes('MRX-5LBT')?'mrx5':'mrx4';if(!latest.has(key)||latest.get(key).evidence.asOf<s.evidence.asOf)latest.set(key,s);}data.signals=[...latest.values()];
  status.sources.documents={result:failed?'failed':'success',lastAttemptAt:at,lastSuccessAt:failed?priorHealth?.sources?.documents?.lastSuccessAt||null:at,coverage:'対象公式PDFのみ。23時間キャッシュと条件付き取得を使用し、未確認の表現は採点しない。'};
 }catch(e){status.sources.ir={result:'failed',lastAttemptAt:at,lastSuccessAt:priorHealth?.sources?.ir?.lastSuccessAt||null,error:e.message,url:IR_URL};}
 await write(file,data);await write(path.join(directory,'status.json'),status);return {ok:Object.values(status.sources).every(s=>s.result==='success'),entries:data.sources.ir?.record.entries.length||0,signals:data.signals.length};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))try{const r=await update();console.log(JSON.stringify(r));if(!r.ok)process.exitCode=1;}catch(e){console.error(e.message);process.exitCode=1;}
