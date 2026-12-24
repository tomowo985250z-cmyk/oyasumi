import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {CATEGORIES,WEIGHTS,RUBRIC_VERSION,assess,validateTemperature,temperatureSummary,scoreBand,futureRange} from '../temperature-model.mjs';
import {candidatesFor,updateTemperature,write,read} from '../scripts/temperature.mjs';
import {parseExternal,sourcesFor} from '../scripts/external.mjs';
const at='2026-12-25T05:00:00Z',url='https://example.com/official',evidence={url,title:'公式の将来予定',original:'2027年1月10日の予定',page:'1'};
const metric=(score,status=score===null?'insufficient':'evaluated')=>({score,status,evidence:score===null?[]:[evidence],reason:'確認済み'});
const all=()=>Object.fromEntries(Object.keys(CATEGORIES).map(k=>[k,metric(WEIGHTS[k])]));
const event=(extra={})=>({title:'CBP501 欧州トップライン結果公表予定',date:'2027-01-10',certainty:'planned',progress:'not_started',source:{url,title:'公式予定',publishedAt:'2026-12-20',page:'1'},...extra});
const healthy={sources:{ir:{result:'success'},documents:{result:'success'}}};
const market={last:105,first20:100,ma20:103,avgVol20:100,lastVolume:125,points:30,history:[]};
const external={sources:{market:{kind:'market',result:'success',items:[{url,title:'株価',original:'日次株価',page:'chart',publishedAt:'2026-12-24T00:00:00Z',kind:'market',market}]}}};
test('配点30/25/15/15/15、未評価除外の加重暫定値と互換latest',()=>{
 assert.equal(Object.values(WEIGHTS).reduce((a,b)=>a+b,0),100);
 const d=assess({at,candidates:{overseas:metric(15),development:metric(15)}});
 assert.equal(d.assessedMax,45);assert.equal(d.percent,67);assert.equal(d.provisional,true);assert.equal(d.latest.percent,67);assert.equal(d.total,null);validateTemperature(d);
 const full=assess({at,candidates:all()});assert.equal(full.total,100);assert.equal(full.percent,100);assert.equal(full.provisional,false);validateTemperature(full);
 assert.equal(assess({at,candidates:{}}).percent,null);
});
test('30日の境界、期間全体、古い事実・日付不明・織込済みを除外',()=>{
 assert.ok(futureRange(event({date:'2027-01-24'}),at));assert.equal(futureRange(event({date:'2027-01-25'}),at),null);
 for(const extra of [{date:'2026-12-24'},{date:null},{progress:'completed'},{pricedIn:true},{newInformation:false},{date:'2027-01',dateEnd:'2027-06'}])assert.equal(futureRange(event(extra),at),null);
 assert.ok(futureRange({title:'FDA decision expected on January 10, 2027'},at));
 assert.equal(futureRange({date:'2027-02-30'},at),null);
});
test('同一材料の翻訳・転載は1件、材料は既知予定の割引、時期不明は加点しない',()=>{
 const base={health:healthy,external,reviewed:{events:[event(),event({title:'CBP501 European pivotal results',source:{url:url+'/mirror',publishedAt:'2026-12-20'}}),event({title:'CBP501 承認予定',date:null})]}};
 const c=candidatesFor('canbas',base,at);assert.equal(c.catalysts.length,1);assert.equal(c.candidates.overseas.score,18);assert.equal(c.candidates.industry.score,17);assert.equal(c.candidates.partnership.score,null);assert.equal(c.candidates.novelty.score,null);
 const none=candidatesFor('canbas',{health:healthy,reviewed:{events:[event({progress:'completed'})]}},at);assert.equal(none.candidates.overseas.score,null);
});
test('将来材料が窓から外れたら、同じ根拠でも毎日評価し直す',()=>{
 const data={health:healthy,reviewed:{events:[event({date:'2026-12-26'})]}};
 const first=candidatesFor('canbas',data,at),a=assess({at,candidates:first.candidates});
 const later='2026-12-27T05:00:00Z',next=candidatesFor('canbas',data,later),b=assess({previous:a,at:later,candidates:next.candidates});
 assert.equal(b.metrics.overseas.score,null);assert.equal(next.catalysts.length,0);
});
test('後日の中止・実施済み情報で古い予定の加点を止める',()=>{
 for(const progress of ['cancelled','completed']){
  const data={health:healthy,reviewed:{events:[event(),event({progress,source:{url:url+'/new',publishedAt:'2026-12-24',page:'1'}})]}};
  assert.equal(candidatesFor('canbas',data,at).catalysts.length,0);
 }
});
test('価格反応が大きい既知材料を追加割引、RSS見出しだけは根拠にしない',()=>{
 const x=structuredClone(external);x.sources.market.items[0].market.history=[{date:'2026-12-20',close:70}];
 assert.equal(candidatesFor('canbas',{external:x,reviewed:{events:[event()]}},at).candidates.overseas.score,9);
 const media={items:[{...event(),url,verification:{article:'not_fetched'}}]};
 assert.equal(candidatesFor('canbas',{external:media},at).catalysts.length,0);
});
test('無料株価の20日データと需給、古い値・出来高不明を0にしない',()=>{
 const a=candidatesFor('canbas',{external},at);assert.equal(a.candidates.development.score,15);
 const x=structuredClone(external);x.sources.market.items[0].publishedAt='2026-12-01';assert.equal(candidatesFor('canbas',{external:x},at).candidates.development.score,null);
 x.sources.market.items[0].publishedAt='2026-12-24';x.sources.market.items[0].market.avgVol20=null;assert.equal(candidatesFor('canbas',{external:x},at).candidates.development.score,null);
});
test('下落リスク・上値余地の不明を安全・割安として加点しない',()=>{
 const data={health:healthy,external,reviewed:{events:[event({title:'新株発行予定'})]}},a=candidatesFor('canbas',data,at);assert.equal(a.downsideRisks.length,1);assert.equal(a.candidates.novelty.score,null);
 data.riskCoverage={complete:true,asOf:'2026-12-25',source:{url},basis:'開示により確認'};assert.equal(candidatesFor('canbas',data,at).candidates.novelty.score,7);
 data.valuation={targetPrice:126,targetDate:'2027-01-10',asOf:'2026-12-24',horizonDays:30,source:{url},basis:'30日シナリオの根拠'};assert.equal(candidatesFor('canbas',data,at).candidates.partnership.score,10);
});
test('旧評価は混ぜず新履歴・旧基準との差はnull、欠測分母変更も比較しない',()=>{
 const old={company:'canbas',rubricVersion:4,percent:99,metrics:{},history:[{day:'2026-12-24',percent:99,rubricVersion:4}]};
 const a=assess({previous:old,at,candidates:all()});assert.equal(a.history.length,1);assert.equal(a.history[0].rubricVersion,5);assert.equal(a.delta,null);assert.equal(old.history.length,1);
 const b=assess({previous:a,at:'2026-12-26T05:00:00Z',candidates:all()});assert.equal(b.delta,0);
 const c=all();c.industry=metric(null);assert.equal(assess({previous:b,at:'2026-12-27T05:00:00Z',candidates:c}).delta,null);
 assert.equal(assess({previous:b,at:'2026-12-28T05:00:00Z',candidates:all()}).delta,null);
});
test('取得失敗は同じ基準の前回正常値を維持、情報不足と期限切れは維持しない',()=>{
 const a=assess({at,candidates:all()}),c=all();c.overseas=metric(null,'failed');c.industry=metric(null);
 const b=assess({previous:a,at:'2026-12-26T05:00:00Z',candidates:c});assert.equal(b.metrics.overseas.score,30);assert.equal(b.metrics.overseas.status,'retained');assert.equal(b.metrics.industry.score,null);validateTemperature(b);
});
test('固定の色分けは点数に依存し、前日比の向きに依存しない',()=>{
 for(const [value,color] of [[0,'blue'],[24,'blue'],[25,'green'],[49,'green'],[50,'yellow'],[74,'yellow'],[75,'red'],[100,'red'],[null,'unknown']])assert.equal(scoreBand(value),color);
});
test('株価パーサーは未来の価格を使わず、20日系列と出来高を保存',()=>{
 const source=sourcesFor('joby').find(s=>s.id==='market'),timestamps=Array.from({length:31},(_,i)=>(Date.parse('2026-11-25T00:00:00Z')+i*86400000)/1000);
 const rows=parseExternal(source,JSON.stringify({chart:{result:[{timestamp:timestamps,indicators:{quote:[{close:timestamps.map((_,i)=>100+i),volume:timestamps.map(()=>1000)}]}}]}}),'joby',at);
 assert.ok(rows[0].market.first20>0);assert.ok(rows[0].market.history.every(r=>Date.parse(r.date)<=Date.parse(at)));assert.equal(rows[0].market.avgVol20,1000);
});
test('更新処理は旧JSON全体をバックアップし、新基準の履歴を開始',async()=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'stocks-forward30-'));
 try{
  const previous={company:'medrx',schemaVersion:1,rubricVersion:4,percent:80,history:[{day:'2026-12-24',percent:80}],external};
  await write(path.join(directory,'medrx/data/events.json'),{reviewed:{events:[event()]}});
  await write(path.join(directory,'medrx/data/status.json'),healthy);await write(path.join(directory,'stocks/data/medrx.json'),previous);
  await updateTemperature('medrx',{directory,now:new Date(at),cachedExternal:true});
  const next=await read(path.join(directory,'stocks/data/medrx.json')),backup=await read(path.join(directory,'stocks/data/history-backup/medrx-v4.json'));
  assert.deepEqual(backup,previous);assert.equal(next.history.length,1);assert.equal(next.delta,null);assert.equal(next.latest.percent,next.percent);validateTemperature(next);
 }finally{await fs.rm(directory,{recursive:true,force:true});}
});
