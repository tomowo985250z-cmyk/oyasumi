import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,assessRubric4,uniqueEvidence,validateTemperature,temperatureSummary,trendClass,previousDay,RUBRIC_VERSION} from '../temperature-model.mjs';
import {parseExternal,collectExternal,sourcesFor,deduplicateExternal,externalSignals} from '../scripts/external.mjs';
import {candidatesFor,materialIdentity} from '../scripts/temperature.mjs';
import {newsSources,parseNews,newsCoverage} from '../scripts/news-rss.mjs';
import {normalizeIR,documentSignals,officialURL,update} from '../../medrx/scripts/update.mjs';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
const e={url:'https://www.medrx.co.jp/test',title:'確認済み資料',page:'1',original:'公式根拠'};
const metric=n=>({score:n,evidence:[e],reason:'確認済み'});
const all=n=>Object.fromEntries(['overseas','industry','development','partnership','novelty'].map(k=>[k,metric(n)]));
test('新情報なし・失敗は点と根拠と更新日時を保持、日付だけでは減点しない',()=>{
 const first=assess({candidates:all(10),observed:['a'],at:'2026-12-07T05:00:00Z'});
 for(const failed of [true,false]){const next=assess({previous:first,candidates:all(20),observed:failed?['b']:['a'],at:'2026-12-09T05:00:00Z',failed});assert.equal(next.total,50);assert.deepEqual(next.metrics,first.metrics);assert.equal(next.updatedAt,first.updatedAt);assert.equal(next.delta,0);validateTemperature(next);}
});
test('既存v4データの旧履歴補完は履歴を改変せず一度だけ行う',()=>{
 const first=assessRubric4({candidates:all(10),observed:['v4'],at:'2026-12-10T00:00:00Z'});
 const legacy={day:'2026-12-01',metricScores:{overseas:7}};
 const current={...first,history:[legacy,...first.history]};
 const beforeHistory=structuredClone(current.history),beforeMetrics=structuredClone(current.metrics);
 const filled=assessRubric4({previous:current,candidates:all(10),observed:['v4'],at:'2026-12-11T00:00:00Z'});
 assert.deepEqual(filled.history.slice(0,beforeHistory.length),beforeHistory);assert.deepEqual(filled.metrics,beforeMetrics);
 const backfills=(filled.assessmentRevisions||[]).filter(r=>r.history?.some(h=>h.day===legacy.day));
 assert.equal(backfills.length,1);assert.equal(backfills[0].history[0].rubricVersion,undefined);
 const rerun=assessRubric4({previous:filled,candidates:all(10),observed:['v4'],at:'2026-12-12T00:00:00Z'});
 assert.equal((rerun.assessmentRevisions||[]).filter(r=>r.history?.some(h=>h.day===legacy.day)).length,1);
});
test('v4の情報不足項目は前回の正常評価を保持する',()=>{
 const previous=assessRubric4({candidates:all(11),observed:['x'],at:'2026-12-10T00:00:00Z'});
 const candidates=all(12);candidates.development={score:null,evidence:[],reason:'取得失敗',status:'insufficient'};
 const next=assessRubric4({previous,candidates,observed:['y'],at:'2026-12-11T00:00:00Z'});
 assert.equal(next.metrics.development.score,11);assert.equal(next.metrics.overseas.score,12);
});
test('当日中の再採点も前日基準、比較なしは未評価、欠落項目を0にしない',()=>{
 const a=assess({candidates:all(10),observed:['a'],at:'2026-12-08T05:00:00Z'});assert.equal(a.delta,null);
 const b=assess({previous:a,candidates:all(12),observed:['a','b'],at:'2026-12-09T05:00:00Z'});
 const c=assess({previous:b,candidates:all(14),observed:['a','b','c'],at:'2026-12-09T06:00:00Z'});assert.equal(b.delta,10);assert.equal(c.delta,20);
 const d=assess({candidates:{development:metric(15)},observed:['a'],at:'2026-12-09T00:00:00Z'});assert.equal(d.total,null);assert.equal(d.subtotal,15);assert.equal(d.assessed,1);validateTemperature(d);
});
test('URL・文書ハッシュ・全角表記の重複を除外、危険な出典を拒否',()=>{
 assert.equal(uniqueEvidence([e,{...e,url:e.url+'?utm_source=x'},{...e,url:e.url+'2',title:'確認済み 資料'}]).length,1);
 const d=assess({candidates:all(10),observed:['a'],at:'2026-12-09T05:00:00Z'});d.metrics.novelty.evidence=[{...e,url:'javascript:alert(1)'}];assert.throws(()=>validateTemperature(d));
 assert.equal(officialURL('https://contents.xj-storage.jp/xcontents/OTHER/a.pdf'),null);
});
test('IRの空応答・不正配信元は失敗。予定や市場変更承認から薬事点を作らない',()=>{
 assert.throws(()=>normalizeIR('{"length":0,"items":[]}'));
 const entry={title:'東京証券取引所市場区分変更承認',url:e.url,publishedAt:'2026-10-01T00:00:00Z'};
 assert.deepEqual(documentSignals(entry,[{text:'販売承認を取得しました。FDA'}],'2026-12-09T05:00:00Z'),[]);
 assert.deepEqual(documentSignals({...entry,title:'MRX-5LBT 販売承認取得'},[{text:'FDAの承認取得を目指しています。'}],'2026-12-09T05:00:00Z'),[]);
 assert.equal(documentSignals({...entry,title:'MRX-5LBT 販売承認取得'},[{text:'FDAから販売承認を取得しました。'}],'2026-12-09T05:00:00Z')[0].score,20);
});
test('メドレックス取得失敗で直前の正常データと根拠を保持する',async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'stocks-temperature-test-'));
 try{const old={schemaVersion:1,sources:{ir:{record:{entries:[{id:'a',url:e.url,title:'前回の公式情報'}]},hash:'old'}},documents:{},signals:[{category:'development',score:20,evidence:e}],history:[]};
 await fs.writeFile(path.join(directory,'events.json'),JSON.stringify(old));
 const r=await update({directory,fetchImpl:async()=>{throw Error('offline');},now:new Date('2026-12-09T05:47:00Z')});assert.equal(r.ok,false);assert.deepEqual(JSON.parse(await fs.readFile(path.join(directory,'events.json'),'utf8')),old);
 }finally{await fs.rm(directory,{recursive:true,force:true});}
});
test('暫定は評価済みの得点率、0項目は未評価、全5項目は正式値',()=>{
 assert.deepEqual(temperatureSummary({assessed:2,subtotal:24}),{percent:60,provisional:true,assessed:2});
 assert.equal(temperatureSummary({assessed:0,subtotal:0}).percent,null);
 assert.deepEqual(temperatureSummary({assessed:5,subtotal:47}),{percent:47,provisional:false,assessed:5});
 const a=assess({candidates:{development:metric(10)},observed:['a'],at:'2026-12-09T05:00:00Z'});
 const b=assess({previous:a,candidates:{industry:metric(4)},observed:['b'],at:'2026-12-10T05:00:00Z'});assert.equal(b.percent,35);assert.equal(b.delta,null,'母数変更による見かけの前日比を出さない');
});
test('前日確定値との項目別・総合トレンドを同日履歴から分離',()=>{
 assert.equal(trendClass(12,10),'is-up');assert.equal(trendClass(8,10),'is-down');assert.equal(trendClass(10,10),'');assert.equal(trendClass(null,10),'');
 const h=[{day:'2026-12-10',metricScores:{development:10}},{day:'2026-12-10',metricScores:{development:15}},{day:'2026-12-11',metricScores:{development:16}}];assert.deepEqual(previousDay(h,'2026-12-11T05:00:00+09:00'),h[1]);assert.equal(previousDay(h,'2026-12-10T12:00:00+09:00'),null);
 const d=assess({candidates:{development:metric(12)},observed:['a'],at:'2026-12-11T00:00:00Z',replaceMissing:true});assert.equal(d.history.at(-1).metricScores.development,12);
});
test('新しい株価上昇期待度基準は旧履歴を保持し初回比を比較しない',()=>{
 const old=assess({candidates:all(10),observed:['old'],at:'2026-12-09T00:00:00Z'});
 const next=assessRubric4({previous:old,candidates:{overseas:metric(12),industry:metric(10),development:metric(8),partnership:metric(6),novelty:metric(4)},observed:['new'],at:'2026-12-10T00:00:00Z'});
 assert.equal(next.rubricVersion,RUBRIC_VERSION);assert.equal(next.delta,null);assert.equal(next.assessmentRevisions.length,1);assert.equal(next.assessmentRevisions[0].history[0].rubricVersion,old.history[0].rubricVersion);assert.equal(next.history[0].rubricVersion,old.history[0].rubricVersion);assert.equal(next.history.at(-1).rubricVersion,RUBRIC_VERSION);
 const rerun=assessRubric4({previous:next,candidates:{overseas:metric(12),industry:metric(10),development:metric(8),partnership:metric(6),novelty:metric(4)},observed:['new'],at:'2026-12-11T00:00:00Z'});
 assert.equal(rerun.assessmentRevisions.length,1);assert.equal(rerun.history.filter(h=>h.rubricVersion===RUBRIC_VERSION).length,2);assert.equal(rerun.history.filter(h=>h.rubricVersion===old.history[0].rubricVersion).length,1);
});
test('学会書誌を会社・形式で照合し、同じ組織とDOIを重複加点しない',()=>{
 const source=sourcesFor('canbas').find(s=>s.kind==='society'),item={title:['Abstract 1: CBP501 clinical study'],publisher:'American Association for Cancer Research (AACR)',DOI:'10.1158/example1',type:'journal-article',issue:'8_Supplement',published:{'date-parts':[[2026,12,1]]}};
 const parsed=parseExternal(source,JSON.stringify({status:'ok',message:{items:[item,{...item,title:['Abstract 2: Unrelated compound'],DOI:'10.1158/unrelated'},{...item,title:['CBP501 non-conference article'],issue:'8'}]}}),'canbas');assert.equal(parsed.length,1);
 const a=deduplicateExternal([...parsed,...parsed]);assert.equal(a.length,1);
 const {candidates}=candidatesFor('canbas',{signals:externalSignals([...a,{...a[0],url:'https://doi.org/10.1158/example2',title:'Abstract 2: another CBP501 study',topicId:'doi:second'}])},'2026-12-10T05:00:00Z');assert.equal(candidates.overseas.score,5);assert.equal(candidates.industry.score,3);assert.equal(candidates.industry.positiveScore,3);
});
const healthy={sources:{ir:{result:'success'},tdnet:{result:'success'},ctis:{result:'success'},ctgov:{result:'success'},shareholders:{result:'success'},documents:{result:'success'}},automation:{result:'success'}};
const externalOK={sources:{media:{name:'媒体',kind:'media',url:e.url,result:'success'},society:{name:'学会',kind:'society',url:e.url,result:'success'}}};
test('古い論文は30/90日の加点外。正常な該当なしは0、失敗・日付不明は未評価',()=>{
 const old={...e,kind:'society',foreign:true,industry:true,publishedAt:'2019-07-01'};
 const data={sources:{ir:{record:{entries:[]}}},signals:externalSignals([old]),health:healthy,external:externalOK};
 const a=candidatesFor('canbas',data,'2026-12-10T05:00:00Z').candidates;assert.equal(a.overseas.score,null);assert.equal(a.industry.score,null);assert.equal(a.novelty.score,null);
 data.external={sources:{media:{kind:'media',result:'failed'}}};const b=candidatesFor('canbas',data,'2026-12-10T05:00:00Z').candidates;assert.equal(b.overseas.score,null);assert.equal(b.overseas.status,'insufficient');
 data.external=externalOK;data.signals=externalSignals([{...old,publishedAt:null}]);assert.equal(candidatesFor('canbas',data,'2026-12-10T05:00:00Z').candidates.industry.score,null);
});
test('CanBasはCBP501開始承認15点。CBS9106の段階・解消契約は加点しない',()=>{
 const data={health:healthy,external:externalOK,reviewed:{pipelines:[{id:'cbp501-eu',stage:'第Ⅲ相',state:'planned',note:'開始承認を受領',source:{url:e.url,title:e.title,page:'1'}},{id:'cbs9106',stage:'承認',state:'completed',source:{url:e.url,title:'CBS9106',page:'1'}}],events:[{title:'CBS9106・Stemlineとのライセンス解消・返還合意',category:'提携',certainty:'confirmed',progress:'completed',source:{url:e.url,title:e.title,page:'1'}}]}};
 const c=candidatesFor('canbas',data,'2026-12-10T05:00:00Z').candidates;assert.equal(c.development.score,null);assert.equal(c.partnership.score,null);
});
test('Joby FAA途中進捗と同一材料の重要度を反映し、同一事象は1回だけ',()=>{
 const data={health:healthy,reviewed:{certifications:[{source:{url:e.url,title:e.title,page:'1'},stages:[100,100,100,78,14].map((faa,i)=>({stage:i+1,faa,joby:100}))}]}};
 assert.equal(candidatesFor('joby',data,'2026-12-10T05:00:00Z').candidates.development.score,null);
 const ir={entries:[{title:'CBP501 欧州第3相試験開始承認',url:e.url,fields:{'開示日時':'2026-11-19T10:00:00+09:00'}},{title:'CBP501 European Phase 3 Trial Authorization',url:e.url+'/mirror',fields:{'開示日時':'2026-11-19T11:00:00+09:00'}}]};
 ir.entries.push({title:'CBP501欧州第3相試験のインフォグラフィックス資料を公表',url:e.url+'/chart',fields:{'開示日時':'2026-12-10T10:00:00+09:00'}});
 const c=candidatesFor('canbas',{health:healthy,sources:{ir:{record:ir}}},'2026-12-10T05:00:00Z').candidates;assert.equal(c.novelty.score,null);
 assert.equal(materialIdentity('canbas',ir.entries[0]).key,materialIdentity('canbas',ir.entries[1]).key);
});
test('新ルールで未評価と0へ変更しても旧スコア・根拠・履歴を残す',()=>{
 const a=assess({candidates:all(10),observed:['a'],at:'2026-12-10T04:00:00Z'}),oldHistory=structuredClone(a.history);
 const c=all(0);c.industry={score:null,evidence:[],reason:'取得失敗',status:'failed'};
 const b=assess({previous:a,candidates:c,observed:['a'],at:'2026-12-10T05:00:00Z',replaceMissing:true});assert.equal(b.metrics.industry.score,null);assert.equal(b.metrics.overseas.score,0);assert.deepEqual(b.history.slice(0,oldHistory.length),oldHistory);assert.deepEqual(b.assessmentRevisions[0].metrics,a.metrics);validateTemperature(b);
});
test('日本発の英語記事・予定・製品ナビを海外評価や実施反応に混ぜない',()=>{
 const toyota=sourcesFor('joby').find(s=>s.kind==='partner');
 const rows=parseExternal(toyota,'Toyota <a href="/en/newsroom/corporate/1.html">Joby Aviation enters a manufacturing partnership with Toyota</a>','joby');assert.equal(rows[0].industry,true);assert.deepEqual(externalSignals(rows).map(s=>s.category),['industry']);
 const claris=sourcesFor('kringle').find(s=>s.kind==='partner');
 const items=parseExternal(claris,'Press Releases <a href="/news/test/">Claris Bio to present CSB-001 results at upcoming conference</a><a href="/csb-001/">CSB-001</a>','kringle');assert.equal(items.length,1);assert.equal(items[0].industry,false);
 const terrain=sourcesFor('medrx').find(s=>s.id==='terrain'),catalog=parseExternal(terrain,'<h1>Terrain Pharmaceuticals</h1><a href="/products/bondlido/">Bondlido product information and prescribing guide</a><a href="/news/2026/12/bondlido/">Terrain Pharmaceuticals launches Bondlido commercial partnership</a>','medrx');assert.equal(catalog.filter(i=>i.windowEligible!==false).length,1);assert.equal(catalog.find(i=>i.needsDetail).industry,true);
});
test('外部取得失敗は既存根拠を保持し、失敗後も23時間は再取得しない',async()=>{
 const prior={schemaVersion:1,sources:{media:{items:[{...e,publisher:'媒体',kind:'media',foreign:true}],lastSuccessAt:'2026-12-08T05:00:00Z',lastAttemptAt:'2026-12-08T05:00:00Z'}}};let calls=0;
 const fetchImpl=async()=>{calls++;return new Response('unavailable',{status:503});};
 const a=await collectExternal('kringle',{previous:prior,fetchImpl,now:new Date('2026-12-10T05:00:00Z')});assert.equal(a.sources.media.items[0].url,e.url);assert.equal(a.sources.media.result,'failed');assert.equal(calls,7);assert.equal(a.searchCoverage.status,'incomplete');
 await collectExternal('kringle',{previous:a,fetchImpl,now:new Date('2026-12-10T06:00:00Z')});assert.equal(calls,7);
});
test('Google RSSの日付・会社名を確認し、転載・自社・国内発信・重複を除外',()=>{
 const source=newsSources('joby')[0],at='2026-12-10T05:00:00Z';
 const item=(heading,publisher='FlightGlobal',host='https://www.flightglobal.com',date='Thu, 03 Dec 2026 08:00:00 GMT',id='1')=>'<item><title>'+heading+' - '+publisher+'</title><link>https://news.google.com/rss/articles/'+id+'</link><pubDate>'+date+'</pubDate><source url="'+host+'">'+publisher+'</source></item>';
 const body='<rss><channel>'+item('Joby Aviation FAA certification advances')+item('Joby Aviation FAA certification advances','Yahoo Finance','https://finance.yahoo.com',undefined,'2')+item('Camera accessories by Joby')+item('Joby Aviation old update',undefined,undefined,'Wed, 03 Dec 2025 08:00:00 GMT')+item('Joby Aviation signed deal','PR Newswire','https://www.prnewswire.com',undefined,'3')+item('Joby Aviation self release','Joby Aviation','https://ir.jobyaviation.com',undefined,'4')+item('Joby Aviation Japan update','Nikkei Asia','https://asia.nikkei.com',undefined,'5')+'</channel></rss>';
 const rows=parseNews(source,body,'joby',at);assert.equal(rows.length,5);assert.equal(rows.searchCoverage.received,7);assert.equal(rows.searchCoverage.excluded.unrelated,1);assert.equal(rows.searchCoverage.excluded.date,1);assert.equal(rows.searchCoverage.sufficient,false);
 const unique=deduplicateExternal(rows);assert.equal(unique.length,4);const signals=externalSignals(unique);assert.equal(signals.length,1);assert.equal(signals[0].evidence.publisher,'FlightGlobal');assert.equal(signals[0].evidence.verification.article,'not_fetched');
 assert.equal(newsCoverage({a:{query:'Joby',group:'company',result:'success'}}).status,'limited');assert.equal(newsCoverage({a:{query:'Joby',group:'company',result:'failed'}}).status,'incomplete');
 assert.throws(()=>parseNews(source,'<html>error</html>','joby',at));
 assert.equal(newsSources('kringle').some(s=>s.query.includes('HGF')&&s.query.includes('Claris')),true);assert.equal(newsSources('canbas').some(s=>s.query.includes('FUJI-PanC01')&&s.query.includes('CTIS')),true);
 assert.equal(deduplicateExternal([{...e,title:'Claris Biotherapeutics Appoints Kawa Chiu as Chief Technical Officer'},{...e,url:e.url+'/copy',title:'Claris Biotherapeutics Appoints Kawa Chiu Chief Technology Officer'}]).length,1);
 const ignored=parseNews(source,'<rss><channel>'+item('Joby Aviation auto-aggregated results','The Globe and Mail','https://www.theglobeandmail.com',undefined,'8')+item('Joby Aviation social post','Instagram','https://www.instagram.com',undefined,'9')+item('Joby Aviation domestic report','Local News','https://example.co.jp',undefined,'10')+'</channel></rss>','joby',at);assert.equal(externalSignals(ignored).filter(s=>s.category==='overseas'||s.category==='industry').length,0);assert.equal(externalSignals(ignored).filter(s=>s.category==='social').length,1);
 const many=Array.from({length:20},(_,i)=>({...rows[0],url:'https://doi.org/10.9999/fixed'+i,title:'CBP501 report '+i,kind:'media'}));const fixed=candidatesFor('canbas',{signals:externalSignals(many)},'2026-12-10T05:00:00Z').candidates.overseas;assert.equal(fixed.score,3,'件数で加点しない');
 assert.equal(parseNews(source,'<rss><channel>'+Array.from({length:20},(_,i)=>item('Joby Aviation flight report '+i,undefined,undefined,undefined,String(i))).join('')+'</channel></rss>','joby',at).length,8);
});
