// Public Google News RSS metadata. No scraping/decoding of Google's private APIs.
import {plain} from '../../kringle/scripts/sources.mjs';
import {safeURL,titleKey,inWindow} from '../temperature-model.mjs';
const searches={
 canbas:{company:'"CanBas" (pharma OR oncology OR pancreatic OR CBP501)',products:'CBP501 OR "CBP-501" OR "FUJI-PanC01"',europe:'(CBP501 OR "FUJI-PanC01") (CTIS OR trial OR essai OR Studie OR ensayo OR sperimentazione OR Europe)'},
 kringle:{company:'"Kringle Pharma" OR "Kringle Pharmaceuticals"',partner:'"Claris Bio" OR "Claris Biotherapeutics" OR "CSB-001"',products:'(HGF OR "hepatocyte growth factor" OR "KP-100") (Kringle OR Claris OR "CSB-001")'},
 medrx:{company:'MedRx (pharma OR pharmaceutical OR lidocaine OR "MRX-5LBT")',products:'Bondlido OR "MRX-5LBT"',partner:'"Terrain Pharmaceuticals" OR ("Terrain Rx" Bondlido)'},
 joby:{company:'"Joby Aviation"',aviation:'Joby (site:flightglobal.com OR site:aviationweek.com OR site:ainonline.com OR site:verticalmag.com)',faa:'Joby (FAA OR site:faa.gov)',dubai:'Joby (Dubai OR RTA OR "Roads and Transport Authority")'}
};
export function newsSources(company){return Object.entries(searches[company]).map(([group,query])=>({id:'google-'+group,kind:'media',name:'Google News RSS・'+group,query:query+' when:90d',group,url:'https://news.google.com/rss/search?'+new URLSearchParams({q:'('+query+') when:90d',hl:'en-US',gl:'US',ceid:'US:en'}),format:'google-news',marker:/<rss\b/i}));}
const relevant={canbas:/\bCBP[ -]?501\b|\bFUJI[ -]?PanC01\b|\bCanBas\b.*(?:pharma|oncolog|pancrea|cancer|trial)/i,kringle:/\bClaris\s+Bio(?:therapeutics)?\b|\bCSB[ -]?001\b|\bKP[ -]?100(?:IT|LI)?\b|\bKringle\s+Pharma/i,medrx:/\bBondlido\b|\bMRX[ -]?(?:5LBT|4TZT|7MLL|9FLT|6LDT)\b|\bTerrain\s+(?:Pharmaceuticals|Rx)\b|\bMedRx\b.*(?:pharma|lidocaine|clinical|trial)/i,joby:/\bJoby(?:\s+Aviation\b|\b.*(?:FAA|Dubai|air\s*taxi|aviation|eVTOL|flight|certificat))/i};
const wire=/^(?:PR Newswire|Business Wire|GlobeNewswire|ACCESS(?:WIRE| Newswire)|Newsfile|EIN Presswire|The Manila Times)$/i;
const domestic=/(?:^|\.)[^.]+\.jp$|nikkei|japan\s*times|japan\s*today|kyodo|jiji/i;
export function headlineKey(value){return titleKey(value.replace(/\s*[-–—|]\s*(?:PR Newswire|Business Wire|GlobeNewswire|Yahoo Finance|Yahoo News|The Manila Times)\s*$/i,'').replace(/^(?:press release|exclusive|update\s*\d*)\s*[:：-]\s*/i,'').replace(/\btechnical\b/gi,'technology').replace(/\b(?:as|the|a|an)\b/gi,''));}
export function parseNews(source,body,company,at){
 if(!/<rss\b/i.test(body)||!/<channel[>\s]/i.test(body)||!/<\/channel>/i.test(body))throw Error('Google News RSS形式エラー');
 const records=[...body.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)],out=[],excluded={unrelated:0,date:0,source:0};
 for(const [,xml] of records){
  const text=tag=>plain(xml.match(new RegExp('<'+tag+'\\b[^>]*>([\\s\\S]*?)<\\/'+tag+'>','i'))?.[1]||''),publisher=text('source'),publisherURL=safeURL(xml.match(/<source\b[^>]*url=["']([^"']+)/i)?.[1]),url=safeURL(text('link')),raw=text('title'),heading=publisher&&raw.endsWith(' - '+publisher)?raw.slice(0,-publisher.length-3):raw;
  if(!url||new URL(url).hostname!=='news.google.com'||!publisherURL||!publisher){excluded.source++;continue;}
  if(!relevant[company].test(heading)||/\b(?:job opening|hiring|maintenance instructor|program manager)\b|\bat Joby Aviation\s*[—–-]?\s*(?:remote)?\s*$/i.test(heading)){excluded.unrelated++;continue;}
  const date=text('pubDate');if(inWindow(date,90,at)!==true||Date.parse(date)>Date.parse(at)+5*60000){excluded.date++;continue;}
  const host=new URL(publisherURL).hostname.replace(/^www\./,''),self=/^(?:ir\.)?(?:jobyaviation\.com|canbas\.co\.jp|kringle-pharma\.com|medrx\.co\.jp)$/.test(host),syndicated=wire.test(publisher)||/press release|sponsored|paid post/i.test(heading),social=/(?:^|\.)(?:instagram|facebook|youtube|linkedin|tiktok|reddit|twitter|x)\.com$/.test(host),originUnresolved=/^(?:theglobeandmail\.com|gurufocus\.com|nasdaq\.com|barchart\.com|marketscreener\.com)$/.test(host),kind=/^(?:www\.)?(?:faa\.gov|ema\.europa\.eu)$/.test(host)?'regulator':/clarisbio\.com$|terrainrx\.com$|bondlido\.com$/.test(host)?'partner':'media';
  out.push({url,title:heading,original:heading,page:'Google News RSS・配信メタデータ（元記事本文未確認）',publisher:host==='clarisbio.com'?'Claris Bio':publisher,publisherURL,kind,foreign:!domestic.test(host)&&!domestic.test(publisher),publishedAt:new Date(date).toISOString(),windowEligible:!self&&!syndicated&&!social&&!originUnresolved,syndicated,verification:{date:'RSS pubDate',relevance:'会社・製品の見出し照合',article:'not_fetched',origin:originUnresolved?'syndication_unresolved':social?'social_account_unverified':'RSS publisher'},industry:kind==='regulator'&&/\b(?:approves?|certifies|authori[sz]es?)\b/i.test(heading)&&!/\b(?:will|plans?|expects?|seeks?)\b/i.test(heading)});
 }
 const retained=out.sort((a,b)=>Number(b.windowEligible)-Number(a.windowEligible)||Date.parse(b.publishedAt)-Date.parse(a.publishedAt)).slice(0,8);
 retained.searchCoverage={status:'limited',sufficient:false,group:source.group,query:source.query,locale:'en-US',windowDays:90,received:records.length,accepted:out.length,retained:retained.length,excluded,truncated:records.length>=100||out.length>8,reason:'Google索引・英語版・最大100件の範囲。保存は条件適合を優先して新しい8件まで。日付・関連性はRSS確認、本文未確認。配信成功は網羅性を意味しません。'};
 return retained;
}
export function newsCoverage(sources){const configured=Object.values(sources).filter(s=>s.query);return {status:configured.some(s=>s.result!=='success')?'incomplete':'limited',sufficient:false,completedGroups:configured.filter(s=>s.result==='success').map(s=>s.group),failedGroups:configured.filter(s=>s.result!=='success').map(s=>s.group),reason:'設定検索の取得成否と検索範囲の十分性は別。英語版RSS・索引収録・記事上限に制約があり、全世界の情報なしを証明しません。'};}
