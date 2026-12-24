import {COMPANIES,CATEGORIES,WEIGHTS,RULES,validateTemperature,safeURL,temperatureSummary,scoreBand} from './temperature-model.mjs?v=forward30-20261225';
const company=new URLSearchParams(location.search).get('company')||location.pathname.split('/').filter(p=>COMPANIES[p]).at(-1),name=COMPANIES[company];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',hour12:false})+' JST':'未取得';
const link=e=>'<a href="'+esc(safeURL(e.url))+'" target="_blank" rel="noopener noreferrer">'+esc(e.title)+'</a>';
const list=(rows,empty)=>rows.length?'<ul>'+rows.map(e=>'<li>'+link(e)+'<br><small>'+esc(e.eventDate)+(e.eventDateEnd!==e.eventDate?' ～ '+esc(e.eventDateEnd):'')+'</small></li>').join('')+'</ul>':'<p>'+empty+'</p>';
if(name){
 const card=document.createElement('section');card.className='temperature-card';card.setAttribute('aria-label',name+'の30日上昇期待度');card.setAttribute('aria-live','polite');card.innerHTML='<strong>'+esc(name)+'</strong><p class="temperature-state">評価データを読み込んでいます。</p>';document.body.prepend(card);
 let value=null,lastAttempt=0,pending=false;
 async function load(){
  if(pending)return;pending=true;lastAttempt=Date.now();
  try{
   const r=await fetch(new URL('./data/'+company+'.json',import.meta.url),{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);
   const d=validateTemperature(await r.json()),summary=temperatureSummary(d);value=d;
   const delta=d.delta===null?'—':(d.delta>0?'+':'')+d.delta+' pt',retained=Object.values(d.metrics).some(m=>m.status==='retained');
   card.innerHTML='<div class="temperature-top"><strong>'+esc(name)+'<br>30日上昇期待度 <span class="temperature-value" data-band="'+scoreBand(summary.percent)+'">'+(summary.percent===null?'未評価':summary.percent+'%')+'</span></strong><span>前日比 '+delta+'</span></div>'+
    '<p>評価期間：'+esc(d.window.start)+' ～ '+esc(d.window.end)+'</p>'+
    '<p>'+(summary.percent===null?'根拠不足のため未評価':(summary.provisional?'暫定評価：':'評価点：')+d.subtotal+'/'+d.assessedMax+'点 · 評価済み '+d.assessed+'/5項目')+'</p>'+
    '<p>未評価を分母から除いた点数換算です。株価上昇の確率ではありません。</p>'+
    '<p class="temperature-state">'+(d.status==='failed'?(retained?'一部取得失敗・前回正常値を維持しています。':'一部取得失敗・確認できた項目のみ評価しています。'):'30日内の予定を再評価しました。')+'</p>'+
    '<p>更新日時：'+esc(date(d.updatedAt))+'<br>最終確認：'+esc(date(d.lastCheckedAt))+'</p>'+
    '<h2>評価内訳</h2><div class="metric-list">'+Object.entries(CATEGORIES).map(([k,label])=>'<div><span>'+esc(label)+'</span><strong>'+(d.metrics[k].score===null?'未評価':d.metrics[k].score+'/'+WEIGHTS[k]+'点')+(d.metrics[k].status==='retained'?'（維持）':'')+'</strong></div>').join('')+'</div>'+
    '<h2>上昇材料</h2>'+list(d.catalysts||[],'30日内の日程と出典を確認できる上昇材料は未確認です。')+
    '<h2>下落リスク</h2>'+list(d.downsideRisks||[],'30日内の具体的な下落要因は未確認です。リスクが低いことを意味しません。')+
    '<details><summary>評価基準・根拠（v'+d.rubricVersion+'）</summary>'+Object.entries(CATEGORIES).map(([k,label])=>'<article><h3>'+esc(label)+'</h3><p>'+esc(RULES[k])+'</p><p>'+esc(d.metrics[k].reason)+'</p>'+d.metrics[k].evidence.filter(e=>!e.eventDate||e.eventDate>=d.window.start).map(e=>'<p class="temperature-evidence">'+link(e)+' · '+esc(e.page)+'<br>'+esc(e.original)+'</p>').join('')+'</article>').join('')+'</details><button id="temperature-reload" type="button">更新</button>';
  }catch{const state=card.querySelector('.temperature-state');if(state)state.textContent='評価データを取得できません。'+(value?'直前の表示を維持しています。':'未評価です。');}
  finally{pending=false;}
 }
 load();
 const refresh=()=>{if(!document.hidden&&!window.frameElement?.closest('.screen')?.hidden&&!navigator.connection?.saveData&&Date.now()-lastAttempt>=15*60*1000)load();};
 document.addEventListener('visibilitychange',refresh);setInterval(refresh,60*1000);
 document.addEventListener('click',e=>{if(e.target.closest('#reload,#ev-reload,#temperature-reload'))load();});
}
