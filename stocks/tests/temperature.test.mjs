import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,uniqueEvidence,validateTemperature,temperatureSummary} from '../temperature-model.mjs';
import {parseExternal,collectExternal,sourcesFor,deduplicateExternal,externalSignals} from '../scripts/external.mjs';
import {candidatesFor} from '../scripts/temperature.mjs';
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
test('学会書誌を会社・形式で照合し、同じ組織とDOIを重複加点しない',()=>{
 const source=sourcesFor('canbas').find(s=>s.kind==='society'),item={title:['Abstract 1: CBP501 clinical study'],publisher:'American Association for Cancer Research (AACR)',DOI:'10.1158/example1',type:'journal-article',issue:'8_Supplement',published:{'date-parts':[[2025,4]]}};
 const parsed=parseExternal(source,JSON.stringify({status:'ok',message:{items:[item,{...item,title:['Abstract 2: Unrelated compound'],DOI:'10.1158/unrelated'},{...item,title:['CBP501 non-conference article'],issue:'8'}]}}),'canbas');assert.equal(parsed.length,1);
 const a=deduplicateExternal([...parsed,...parsed]);assert.equal(a.length,1);
 const {candidates}=candidatesFor('canbas',{signals:externalSignals([...a,{...a[0],url:'https://doi.org/10.1158/example2',title:'Abstract 2: another CBP501 study',topicId:'doi:second'}])},'2026-12-10T05:00:00Z');assert.equal(candidates.overseas.score,4);assert.equal(candidates.industry.score,8);
});
test('日本発の英語記事・予定・製品ナビを海外評価や実施反応に混ぜない',()=>{
 const toyota=sourcesFor('joby').find(s=>s.kind==='partner');
 const rows=parseExternal(toyota,'Toyota <a href="/en/newsroom/corporate/1.html">Joby Aviation enters a manufacturing partnership with Toyota</a>','joby');assert.equal(rows[0].industry,true);assert.deepEqual(externalSignals(rows).map(s=>s.category),['industry']);
 const claris=sourcesFor('kringle').find(s=>s.kind==='partner');
 const items=parseExternal(claris,'Press Releases <a href="/news/test/">Claris Bio to present CSB-001 results at upcoming conference</a><a href="/csb-001/">CSB-001</a>','kringle');assert.equal(items.length,1);assert.equal(items[0].industry,false);
});
test('外部取得失敗は既存根拠を保持し、失敗後も23時間は再取得しない',async()=>{
 const prior={schemaVersion:1,sources:{media:{items:[{...e,publisher:'媒体',kind:'media',foreign:true}],lastSuccessAt:'2026-12-08T05:00:00Z',lastAttemptAt:'2026-12-08T05:00:00Z'}}};let calls=0;
 const fetchImpl=async()=>{calls++;return new Response('unavailable',{status:503});};
 const a=await collectExternal('kringle',{previous:prior,fetchImpl,now:new Date('2026-12-10T05:00:00Z')});assert.equal(a.sources.media.items[0].url,e.url);assert.equal(a.sources.media.result,'failed');assert.equal(calls,3);
 await collectExternal('kringle',{previous:a,fetchImpl,now:new Date('2026-12-10T06:00:00Z')});assert.equal(calls,3);
});
