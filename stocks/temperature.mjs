import {COMPANIES,CATEGORIES,RULES,validateTemperature,safeURL} from './temperature-model.mjs';
const company=location.pathname.split('/').filter(p=>COMPANIES[p]).at(-1),name=COMPANIES[company];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',hour12:false})+' JST':'未取得';
if(name){
 const card=document.createElement('section');card.className='temperature-card';card.setAttribute('aria-label',name+'の温度感');card.setAttribute('aria-live','polite');card.innerHTML='<strong>温度感：未評価</strong><p class="temperature-state">保存データを読み込んでいます。</p>';document.body.prepend(card);
 let value=null,lastAttempt=0,pending=false;
 async function load(){if(pending)return;pending=true;lastAttempt=Date.now();try{
  const r=await fetch(new URL('./data/'+company+'.json',import.meta.url),{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);const d=validateTemperature(await r.json());value=d;
  const delta=d.delta===null?'—':(d.delta>0?'+':'')+d.delta;
  card.innerHTML='<div class="temperature-top"><strong>温度感 <span class="temperature-value">'+(d.total===null?'未評価':d.total+'%')+'</span></strong><span>前日比 '+delta+' pt</span></div><p>更新日時：'+esc(date(d.updatedAt))+'</p><p class="temperature-state">最終調査：'+esc(date(d.lastCheckedAt))+' · '+({failed:'一部取得失敗・前回値を維持',unchanged:'新情報なし・前回値を維持',initial:'初回調査',updated:'新情報を確認'}[d.status]||'確認済み')+'</p>'+(d.total===null?'<p>評価済み '+d.assessed+'/5項目 · 小計 '+d.subtotal+'/'+(d.assessed*20)+'点。根拠不足の項目を0点には換算しません。</p>':'')+'<details><summary>5項目の採点根拠・出典</summary><p>各20点、合計100点。公式根拠に基づく活動の目安で、株価・承認確率・投資判断を示すものではありません。前日比は前日までの最後の保存値との差（ポイント）。比較値がない場合は —。</p>'+Object.entries(CATEGORIES).map(([k,label])=>{const m=d.metrics[k];return '<article><h3>'+label+' <span>'+(m.score===null?'未評価':m.score+'/20点')+'</span></h3><p>'+esc(m.reason)+'</p><p>'+esc(RULES[k])+'</p>'+m.evidence.map(e=>'<p class="temperature-evidence"><a href="'+esc(safeURL(e.url))+'" target="_blank" rel="noopener noreferrer">'+esc(e.title)+'</a> · '+esc(e.page)+'<br>'+esc(e.original)+(e.asOf?'<br>情報基準日：'+esc(e.asOf):'')+'</p>').join('')+'</article>';}).join('')+'</details>';
 }catch{const state=card.querySelector('.temperature-state');if(state)state.textContent='温度感データを取得できません。'+(value?'直前の表示を維持しています。':'未評価です。');}finally{pending=false;}}
 load();
 // Visible page only; static small JSON, no issuer/API calls from browsers.
 const refresh=()=>{if(!document.hidden&&!window.frameElement?.closest('.screen')?.hidden&&!navigator.connection?.saveData&&Date.now()-lastAttempt>=15*60*1000)load();};
 document.addEventListener('visibilitychange',refresh);setInterval(refresh,60*1000);
 document.addEventListener('click',e=>{if(e.target.closest('#reload,#ev-reload,#temperature-reload'))load();});
}
