import {COMPANIES,CATEGORIES,CATEGORY_LABELS,RULES,validateTemperature,safeURL,temperatureSummary,previousDay,trendClass} from './temperature-model.mjs?v=5';
const company=location.pathname.split('/').filter(p=>COMPANIES[p]).at(-1),name=COMPANIES[company];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const date=v=>v?new Date(v).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',hour12:false})+' JST':'未取得';
const externalStatus=d=>d.external?'<h3>外部公開情報の取得状況</h3><p>見出し・学会書誌・当局の公開記録が対象。媒体と提携先の先頭一覧、学会書誌は最大12件で、網羅的な検索ではありません。保存済みの過去の根拠も含みます。</p>'+Object.values(d.external.sources).map(s=>'<p><strong>'+esc(s.name)+'</strong> · '+(s.result==='success'?'取得成功':'取得失敗・保存情報を保持')+'<br>最終成功：'+esc(date(s.lastSuccessAt))+(s.error?'<br>'+esc(s.error):'')+'</p>').join(''):'';
if(name){
 const card=document.createElement('section');card.className='temperature-card';card.setAttribute('aria-label',name+'の温度感');card.setAttribute('aria-live','polite');card.innerHTML='<strong>温度感：未評価</strong><p class="temperature-state">保存データを読み込んでいます。</p>';document.body.prepend(card);
 let value=null,lastAttempt=0,pending=false;
 async function load(){if(pending)return;pending=true;lastAttempt=Date.now();try{
  const r=await fetch(new URL('./data/'+company+'.json',import.meta.url),{cache:'no-cache'});if(!r.ok)throw Error('HTTP '+r.status);const d=validateTemperature(await r.json());value=d;
  const delta=d.delta===null?'—':(d.delta>0?'+':'')+d.delta,summary=temperatureSummary(d);
  card.innerHTML='<div class="temperature-top"><strong>'+(summary.provisional?'暫定温度感':d.assessed===5?'総合温度感':'温度感')+' <span class="temperature-value">'+(summary.percent===null?'未評価':summary.percent+'%')+'</span></strong><span>前日比 '+delta+' pt</span></div><p>更新日時：'+esc(date(d.updatedAt))+'</p><p class="temperature-state">最終調査：'+esc(date(d.lastCheckedAt))+' · '+({failed:'一部取得失敗・該当項目は未評価（保存情報は保持）',unchanged:'取得・採点条件に変更なし',initial:'初回調査',updated:'採点を更新'}[d.status]||'確認済み')+'</p>'+'<p>評価済み '+d.assessed+'/5項目 · 小計 '+d.subtotal+'/'+(d.assessed*20)+'点。'+(summary.provisional?'暫定値は評価済み項目の得点率です。':'')+'取得成功で該当なしは0点、取得失敗・根拠不足は未評価です。</p>'+ '<details><summary>5項目の採点根拠・出典</summary><p>各20点、合計100点。公式根拠に基づく今後3か月の株価上昇期待度で、株価上昇を保証するものではありません。前日比は同一採点基準の前日確定値との差です。</p>'+Object.entries(CATEGORIES).map(([k])=>{const label=CATEGORY_LABELS[k]||k,m=d.metrics[k];return '<article><h3>'+label+' <span>'+(m.score===null?'未評価':m.score+'/20点')+'</span></h3><p>'+esc(m.reason)+'</p><p>'+esc(RULES[k])+'</p>'+m.evidence.map(e=>'<p class="temperature-evidence"><a href="'+esc(safeURL(e.url))+'" target="_blank" rel="noopener noreferrer">'+esc(e.title)+'</a> · '+esc(e.page)+'<br>'+esc(e.original)+(e.asOf?'<br>情報基準日：'+esc(e.asOf):'')+'</p>').join('')+'</article>';}).join('')+externalStatus(d)+'</details>';
  const mark=(node,trend)=>{if(node&&trend)node.classList.add(trend)};mark(card.querySelector('.temperature-value'),trendClass(summary.percent,d.delta===null?null:summary.percent-d.delta));
  const previous=previousDay(d.history||[],d.lastCheckedAt||d.updatedAt)?.metricScores||{};
  card.querySelectorAll('article h3 span').forEach((node,i)=>{const key=Object.keys(CATEGORIES)[i];mark(node,trendClass(d.metrics[key]?.score,previous[key]));});
 }catch{const state=card.querySelector('.temperature-state');if(state)state.textContent='温度感データを取得できません。'+(value?'直前の表示を維持しています。':'未評価です。');}finally{pending=false;}}
 load();
 // Visible page only; static small JSON, no issuer/API calls from browsers.
 const refresh=()=>{if(!document.hidden&&!window.frameElement?.closest('.screen')?.hidden&&!navigator.connection?.saveData&&Date.now()-lastAttempt>=15*60*1000)load();};
 document.addEventListener('visibilitychange',refresh);setInterval(refresh,60*1000);
 document.addEventListener('click',e=>{if(e.target.closest('#reload,#ev-reload,#temperature-reload'))load();});
}
