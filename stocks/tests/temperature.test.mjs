import test from 'node:test';
import assert from 'node:assert/strict';
import {assess,uniqueEvidence,validateTemperature} from '../temperature-model.mjs';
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
