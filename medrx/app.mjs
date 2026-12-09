import {safeURL} from '../stocks/temperature-model.mjs';
const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const link=(url,title)=>safeURL(url)?'<a href="'+esc(safeURL(url))+'" target="_blank" rel="noopener noreferrer">'+esc(title)+'</a>':esc(title);
let saved=false;
async function load(){$('reload').disabled=true;$('monitor').setAttribute('aria-busy','true');try{
 const [r,s]=await Promise.all([fetch('./data/events.json',{cache:'no-cache'}),fetch('./data/status.json',{cache:'no-cache'})]);if(!r.ok||!s.ok)throw Error('HTTP');const [data,status]=await Promise.all([r.json(),s.json()]);if(data.schemaVersion!==1||!Array.isArray(data.signals)||!Array.isArray(data.sources?.ir?.record?.entries))throw Error('形式');
 const failed=Object.values(status.sources).some(v=>v.result==='failed');$('notice').textContent=(failed?'一部取得失敗。保存済み情報を維持。':'公式IR取得成功。')+' 最終成功：'+(status.sources.ir.lastSuccessAt?new Date(status.sources.ir.lastSuccessAt).toLocaleString('ja-JP',{timeZone:'Asia/Tokyo'})+' JST':'未取得');
 $('medrx-facts').innerHTML=data.signals.length?data.signals.map(s=>'<article class="panel"><h3>'+esc(s.category==='development'?'開発進捗':'提携')+'</h3><p>'+esc(s.evidence.original)+'</p><p class="source-ref">'+link(s.evidence.url,s.evidence.title)+' · p.'+esc(s.evidence.page)+'<br>公表日：'+esc(s.evidence.asOf)+'</p></article>').join(''):'<p>本文の確認根拠が不足しています。段階・提携実績は未評価です。</p>';
 $('medrx-news').innerHTML=data.sources.ir.record.entries.slice(0,30).map(e=>'<article class="disclosure"><p class="small">'+esc(e.publishedAt?.slice(0,10))+'</p><h3>'+link(e.url,e.title)+'</h3></article>').join('');
 $('medrx-history').textContent='保存回数：'+data.history.length+'。'+data.history.slice(-5).map(h=>h.at+' '+h.kind).join(' / ');saved=true;
 }catch{$('notice').textContent='保存データを取得できません。'+(saved?'直前の表示を維持しています。':'未取得です。');}finally{$('reload').disabled=false;$('monitor').setAttribute('aria-busy','false');}}
 $('reload').addEventListener('click',load);load();
