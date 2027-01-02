'use strict';
let D=FastenerData,G=FastenerGuide;
const $=id=>document.getElementById(id), fmt=(v,max=3)=>Number(v).toLocaleString('en-US',{maximumFractionDigits:max,useGrouping:false});
const state={mode:'airframe',category:'bolt',listCategory:'bolt',kind:'bolt'},flow={ready:false,syncing:false,modes:{airframe:{kind:'bolt',items:{}},engine:{kind:'bolt',items:{}}}};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const originalReferences=[...document.querySelectorAll('#bolt-identify>p:last-child,#part-guide>p:last-child')].map(n=>n.textContent);
const referenceNotice='参考値。個別の整備指定値を優先し、実作業時は適用する管理マニュアルを確認してください。';
function tableWarning(){$('reference-note').textContent=referenceNotice;}
function numeric(value){const s=String(value).trim().replace(/[０-９．]/g,c=>c==='．'?'.':String(c.charCodeAt(0)-0xff10));return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)?Number(s):NaN;}
function moveTop(){window.scrollTo({top:0,behavior:'auto'});}
function setTab(tab){if(flow.ready)flowBeforeTab(tab);for(const id of ['identify','torque','list'])$(id).hidden=id!==tab;document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));moveTop();if(tab==='list')requestAnimationFrame(flowScroll);}
function uniqueDiameters(c){return [...new Set(c.map(x=>x.mm))].map(mm=>{const r=c.find(x=>x.mm===mm);let size=r.id.slice(0,r.id.lastIndexOf('-'));if(['4','6','8','10'].includes(size))size='#'+size;return `${size}（${fmt(mm,4)} mm）`;});}
function boltMatches(rows){return state.mode==='engine'?rows.filter(r=>D.tables.bolt.rows.some(x=>x.id===r.id)||D.tables.lock.rows.some(x=>x.id===r.id)):rows;}
function numberChoices(select,values){const previous=select.value,confirmed=select.dataset.selection,diameterCommitted=select.dataset.diameterCommitted,available=[...new Set(values.filter(Number.isFinite))].sort((a,b)=>a-b);fill(select,available.map(n=>[String(n),fmt(n,4)]),'未入力');select.options[0].disabled=false;select.value=available.some(n=>String(n)===previous)?previous:'';if(select.value&&confirmed)select.dataset.selection=confirmed;if(select.value&&diameterCommitted)select.dataset.diameterCommitted=diameterCommitted;select.disabled=!available.length;}
function threadChoices(kind){
 if(kind==='tube')return D.tables.tube.rows.filter(r=>!r.blocked).map(r=>({mm:pipeDiameter(r)})).filter(r=>Number.isFinite(r.mm));if(kind==='bolt')return boltMatches(D.threads);const config=G.kinds[kind],rows=D.tables[kind].rows;
 if(kind==='gasket')return rows.map(r=>({tpi:Number(r.id)}));if(config.spec)return rows.map(r=>({mm:r.referenceMM,tpi:r.tpi}));
 const ids=new Set(rows.map(r=>state.mode==='engine'?r.id:kind==='hose'?r.label.split('／')[2]?.trim():['jam','pitot'].includes(kind)?r.label.split('／')[1]?.trim():r.threadId||r.id));return D.threads.filter(r=>ids.has(r.id));
}
function threadWheels(diameterId,pitchId,rows){const diameter=diameterId&&$(diameterId),pitch=$(pitchId),mm=diameter?.value,tpi=pitch.value;if(diameter)numberChoices(diameter,rows.filter(r=>!tpi||r.tpi===Number(tpi)).map(r=>r.mm));numberChoices(pitch,rows.filter(r=>!mm||r.mm===Number(mm)).map(r=>r.tpi));}
function pipeDiameter(row){if(state.mode==='engine')return row.od*25.4;const m=String(row.label.split('／')[1]).match(/\d+(?:\/\d+)?/);if(!m)return NaN;const [a,b=1]=m[0].split('/').map(Number);return a/b*25.4;}
function guidePitchChoices(){
 const config=G.kinds[state.kind];if(state.kind==='tube'){if($('guide-mm')?.tagName==='SELECT')numberChoices($('guide-mm'),threadChoices('tube').map(r=>r.mm));return;}
 if(config.thread&&$('guide-pitch')?.tagName==='SELECT'){
  const rows=D.tables[state.kind].rows.filter(r=>!r.blocked).map(r=>{const [a,b=1]=r.id.split('/').map(Number),thread=D.threads.find(t=>t.id===r.label.split('／')[1]?.trim());return {mm:a/b*25.4,threadMM:thread?.mm,tpi:thread?.tpi};}).filter(r=>Number.isFinite(r.threadMM)),fields=[['guide-mm','mm'],['guide-thread-mm','threadMM'],['guide-pitch','tpi']],selected=fields.map(([id])=>$(id)?.value);
  fields.forEach(([id,key],i)=>numberChoices($(id),rows.filter(r=>fields.every(([,k],j)=>j===i||!selected[j]||r[k]===Number(selected[j]))).map(r=>r[key])));return;
 }
 if($('guide-pitch')?.tagName==='SELECT')threadWheels(state.kind==='gasket'||config.spec?null:'guide-mm','guide-pitch',threadChoices(state.kind));
}
function diameterHint(){const raw=$('diameter').value, n=numeric(raw), c=boltMatches(D.candidates(n));threadWheels('diameter','pitch',threadChoices('bolt'));$('dia-hint').textContent=!raw?'測定値から掲載サイズの候補を検索します。':!Number.isFinite(n)||n<=0?'正の数値を入力してください。':c.length?'外径候補：'+uniqueDiameters(c).join(' ／ '):'掲載サイズに該当する候補がありません。';return c;}
function clearBolt(){$('candidate-results').replaceChildren();$('bolt-status').textContent='';}
function pitchHint(){const mm=numeric($('diameter').value),c=boltMatches(D.candidates(mm)),raw=$('pitch').value,n=numeric(raw),available=[...new Set(c.map(x=>x.tpi))].sort((a,b)=>a-b);if(raw&&(!Number.isFinite(n)||n<=0||!Number.isInteger(n))){$('pitch-hint').textContent='正しい山数（TPI）を入力してください。';return;}const matched=boltMatches(D.matches(mm,n,'tpi'));$('pitch-hint').textContent=raw?(matched.length?`${matched.length} 件の識別候補`:'一致候補なし。測定値を再確認してください。'):available.length?'掲載候補：'+available.join(' ／ ')+' TPI':'外径を入力すると候補の山数を確認できます。';}
$('diameter').addEventListener('input',()=>{clearBolt();diameterHint();pitchHint();});
$('pitch').addEventListener('input',()=>{clearBolt();diameterHint();pitchHint();});
$('bolt-form').addEventListener('submit',e=>{e.preventDefault();clearBolt();if(D.tables.bolt.registration==='unverified'){$('bolt-status').textContent=D.notice;return;}const mm=numeric($('diameter').value),n=numeric($('pitch').value);diameterHint();pitchHint();if(!Number.isFinite(mm)||mm<=0){$('dia-hint').textContent='正の測定値を入力してください。';$('bolt-status').textContent='外径を正の数値で入力してください。';return;}if(!Number.isFinite(n)||n<=0||!Number.isInteger(n)){$('bolt-status').textContent='正しい山数（TPI）を入力してください。';return;}const c=boltMatches(D.matches(mm,n,'tpi'));const box=$('candidate-results');if(!c.length){box.innerHTML='<p class="error">該当候補なし。再測定してください。</p>';return;}for(const r of c){const item=document.createElement('div');item.className='candidate';item.dataset.size=r.id;item.innerHTML=`<strong>${esc(r.id)}</strong><div>${esc(r.series)}（掲載表区分）</div><div class="measure">呼び外径 ${fmt(r.mm,4)} mm ／ ${r.tpi} TPI<br>ピッチ ${fmt(25.4/r.tpi,4)} mm</div>`;const bolt=D.tables.bolt.rows.some(x=>x.id===r.id),lock=D.tables.lock.rows.find(x=>(x.threadId||x.id)===r.id&&!x.blocked);if(bolt){const b=document.createElement('button');b.className='primary';b.textContent='この候補を選択';b.onclick=()=>selectTorque('bolt',r.id);item.append(b);}if(lock){const b=document.createElement('button');b.className='secondary';b.textContent='再使用ナットに反映';b.onclick=()=>selectTorque('lock',lock.id);item.append(b);}box.append(item);}});
function fill(select,entries,placeholder){delete select.dataset.selection;delete select.dataset.diameterCommitted;select.replaceChildren();if(placeholder){const o=new Option(placeholder,'');o.disabled=true;select.add(o);}for(const [value,label,disabled] of entries){const o=new Option(label,value);o.disabled=!!disabled;select.add(o);}select.selectedIndex=0;}
function sizeLabel(kind,row){
 const parts=row.label.split('／').map(s=>s.trim()),dimension=(name,inches,mm)=>`${name} ${inches} in（${fmt(mm,4)} mm）`,fraction=s=>{const m=s?.match(/^\d+(?:\/\d+)?$/);if(!m)return null;const [a,b=1]=m[0].split('/').map(Number);return a/b;};
 if(kind==='plug'){const ref=D.nptOD[row.id];return row.label+(ref?` ／ 参考ねじ外径 ${ref[0]} in（${ref[1]} mm）`:'');}
 if(kind==='gasket')return row.label;
 if(kind==='tube'&&state.mode==='engine')return !Number.isFinite(row.od)?row.label:row.label+'（'+fmt(row.od*25.4,4)+' mm）';
 if(kind==='tube'){const inches=parts[1]?.replace(/^外径\s*/,''),n=fraction(inches);return n===null?row.label:`${row.id} ／ ${dimension('管外径',inches,n*25.4)}`;}
 const threadId=kind==='hose'?parts[2]:kind==='jam'||kind==='pitot'?parts[1]:row.threadId||row.id,t=D.threads.find(t=>t.id===threadId),out=[row.id];
 if(kind==='hose')return t?`${row.id}／${threadId}（外径${fmt(t.mm,2)}mm）`:`${row.id}（ねじ寸法照合保留）`;
 if(kind==='pitot'){const n=fraction(row.id);if(n!==null)out.push(dimension('管外径',row.id,n*25.4));}
 if(t)out.push((kind==='lock'?`対応ねじ ${threadId} ／ `:'')+dimension('ねじ外径',fmt(t.mm/25.4,6),t.mm)+`・${t.tpi} TPI`);else out.push('ねじ寸法は照合保留');
 if(row.series)out.push(row.series);if(row.blocked)out.push('照合保留');return out.join(' ／ ');
}
function sizeDetail(selectId,detailId,kind){const select=$(selectId),detail=$(detailId);if(!select||!detail)return;const row=D.tables[kind]?.rows.find(r=>r.id===select.value);detail.textContent=row?sizeLabel(kind,row):'';detail.hidden=!row;}
function tableNote(id){const note=(state.mode==='engine'?D.tables[id].note.replace(D.notice,'').trim():D.tables[id].note).replace('公式有効ページの掲載行のみ。','掲載範囲のみ。').replace('公式表のねじ寸法に疑義が残るため','ねじ寸法の照合が完了していないため');return id==='hose'?note.replace('ホース内径または継手サイズで選択。','雄ねじ外径・TPIと継手サイズを照合して選択。'):note;}
const kindOrder=['bolt','countersunk','round','fillister','socket','lock','hose','jam','pitot','gasket','plug'];
function orderedEntries(object){const rank=id=>{const n=kindOrder.indexOf(id);return n<0?kindOrder.length:n;};return Object.entries(object).sort(([a],[b])=>rank(a)-rank(b));}
function orderedRows(kind){
 const fraction=s=>{const m=String(s).match(/\d+(?:\/\d+)?/);if(!m)return Infinity;const [a,b=1]=m[0].split('/').map(Number);return a/b*25.4;},measure=row=>{
  if(kind==='gasket')return [Infinity,Number(row.id)];if(kind==='plug')return [row.referenceMM,row.tpi];
  if(kind==='tube')return [state.mode==='engine'?(Number.isFinite(row.od)?row.od*25.4:Infinity):fraction(row.label.split('／')[1]),0];
  const id=kind==='hose'?row.label.split('／')[2]?.trim():state.mode==='airframe'&&['jam','pitot'].includes(kind)?row.label.split('／')[1]?.trim():row.threadId||row.id,t=D.threads.find(r=>r.id===id);
  return [kind==='pitot'?fraction(row.id):t?.mm??Infinity,t?.tpi??Infinity];
 };return D.tables[kind].rows.slice().sort((a,b)=>{const x=measure(a),y=measure(b);return x[0]-y[0]||x[1]-y[1];});
}
function orderedConditions(table){const rank=s=>/最大/.test(s)?50:/最小/.test(s)?40:/鋼/.test(s)?30:/銅|せん断|セルフロッキング/.test(s)?20:10;return table.options.map((label,index)=>[String(index),label]).sort((a,b)=>rank(a[1])-rank(b[1]));}
function fillCategories(){const cats=orderedEntries(D.tables).map(([id,t])=>[id,t.name]);fill($('category'),cats);fill($('list-category'),cats);}fillCategories();
function category(id,selected=''){if(flow.ready&&!flow.syncing)return flowCategory(id,selected);state.category=id;const t=D.tables[id];$('category').value=id;$('size-label').textContent=id==='hose'?'継手サイズ・ねじ寸法':t.field;fill($('size'),orderedRows(id).map(r=>[r.id,sizeLabel(id,r),r.blocked]),t.registration==='unverified'?'未登録':'選択してください');$('size').disabled=t.registration==='unverified';if(t.rows.some(r=>r.id===selected))$('size').value=selected;$('option-box').hidden=t.options.length===1||t.kind==='reused';$('option-label').textContent=t.option||'条件';fill($('option'),orderedConditions(t),t.options.length>1?'選択してください':null);$('table-note').innerHTML=esc(tableNote(id))+(id==='plug'?'<p>NPT参考外径：第4〜5完全ねじ山の識別目安。呼び径・検査公差ではありません。</p>':'');$('table-note').hidden=!$('table-note').textContent.trim();renderTorque();}
function selectedRow(t){return t.rows.find(r=>r.id===$('size').value&&!r.blocked);}
function range(v,factor=1){return v.slice(0,2).map(x=>fmt(x*factor)).join('–');}
function titleFor(t,option){if(t.kind==='reused')return t.options[option];return t.kind==='angle'?'指定締付角度':t.kind==='minimum'?esc(t.options[option]):state.category==='bolt'&&state.mode==='airframe'?'取付推奨締付トルク':'締付トルク範囲';}
function renderTorque(){if(flow.ready&&!flow.syncing)return flowRender();tableWarning('torque',D.tables[state.category]);const t=D.tables[state.category];sizeDetail('size','size-detail',state.category);const r=selectedRow(t),option=$('option').value,box=$('torque-result'),held=t.rows.find(row=>row.id===$('size').value&&row.blocked);box.classList.remove('confirmed','result-shown');if(t.registration==='unverified'){box.innerHTML='<p class="error hint">'+esc(D.notice)+'</p>';return;}if(held){box.innerHTML=`<p class="error">${esc(held.label)}：現行資料との照合保留。数値は表示しません。</p>`;return;}if(t.kind==='reused'){if(!r||![0,1,2].every(i=>flowValue(t,r.values[i]))){box.innerHTML='<p>登録済みサイズを選択してください。</p>';return;}box.classList.add('confirmed');const v=[r.values[1][0],r.values[2][0]];box.innerHTML=`<div class="result-title">回転抵抗（締付・取外し）最小～最大</div><div class="value">${range(v)} <small>in-lb</small></div><div class="converted">${Object.entries(D.factors).filter(([u])=>u!=='in-lb').map(([u,f])=>`<span>約 ${range(v,f)} ${u}</span>`).join('')}</div><div class="limit">着座トルク（±10%）<br><strong>${fmt(r.values[0][0])}</strong> in-lb</div>`;if(r.localCondition)box.insertAdjacentHTML('beforeend','<p class="hint">'+esc(r.localCondition)+'</p>');return;}if(!r||option===''){box.innerHTML=t.rows.every(row=>row.blocked)?'<p class="error">現行資料との照合保留。数値は表示しません。</p>':'<p>サイズと適用条件を選択してください。</p>';return;}const index=Number(option),v=r.values[index];if(!flowValue(t,v)){box.innerHTML='<p class="error hint">この条件の数値は未登録です。</p>';return;}const angle=t.kind==='angle',single=t.kind!=='range',val=single?fmt(v[0]):range(v);box.classList.add('confirmed');box.innerHTML=`<div class="result-title">${titleFor(t,index)}</div><div class="value">${val} <small>${angle?'°':state.mode==='engine'?r.unit:'in-lb'}</small></div>`;if(!angle&&state.mode!=='engine'){const converted=Object.entries(D.factors).filter(([u])=>u!=='in-lb').map(([u,f])=>`<span>約 ${single?fmt(v[0]*f):range(v,f)} ${u}</span>`).join('');box.insertAdjacentHTML('beforeend',`<div class="converted">${converted}</div>`);}if(v.length>2)box.insertAdjacentHTML('beforeend',`<div class="limit">許容最大値（目標値ではない）<br><strong>${fmt(v[2])}</strong> in-lb</div>`);if(r.localCondition)box.insertAdjacentHTML('beforeend','<p class="hint">'+esc(r.localCondition)+'</p>');if(r.estimate&&index===1)box.insertAdjacentHTML('beforeend','<div class="estimate">※ 表の推定対応値。現行資料を確認。</div>');}
function selectTorque(id,size='',option=''){if(flow.ready)return flowSelect(id,size,option);category(id,size);if(option!=='')$('option').value=option;renderTorque();}
$('category').onchange=()=>category($('category').value);$('size').onchange=renderTorque;$('option').onchange=renderTorque;
function quickSize(kind,row){
 const parts=row.label.split('／').map(s=>s.trim()),fraction=s=>{const m=String(s).match(/\d+(?:\/\d+)?/);if(!m)return null;const [a,b=1]=m[0].split('/').map(Number);return a/b*25.4;};
 const threadId=kind==='hose'?parts[2]:state.mode==='airframe'&&['jam','pitot'].includes(kind)?parts[1]:row.threadId||row.id,thread=D.threads.find(r=>r.id===threadId);
 let label=row.label,detail='';
 if(kind==='gasket')return {label,detail};
 if(kind==='plug')detail=row.referenceMM?'参考外径 '+fmt(row.referenceMM,4)+' mm':'';
 else if(kind==='tube'){const mm=state.mode==='engine'?row.od*25.4:fraction(parts[1]);detail=!Number.isFinite(mm)?'':'管外径 '+fmt(mm,4)+' mm';}
 else if(kind==='pitot'){label=row.id+' in ／ '+threadId;detail='管外径 '+fmt(fraction(row.id),4)+' mm'+(thread?' ／ ねじ外径 '+fmt(thread.mm,4)+' mm':'');}
 else if(thread)detail='ねじ外径 '+fmt(thread.mm,4)+' mm';
 return {label,detail};
}
function renderList(id){if(flow.ready&&!flow.syncing)return flowList(id);
 tableWarning('list',D.tables[id]);state.listCategory=id;$('list-category').value=id;const t=D.tables[id],out=$('rows');out.replaceChildren();$('list-note').replaceChildren();$('list-note').hidden=true;
 if(t.registration==='unverified'){const p=document.createElement('p');p.className='panel error hint';p.textContent=D.notice;out.append(p);return;}
 const conditions=orderedConditions(t),groups=new Map();for(const row of orderedRows(id)){const unit=t.kind==='angle'?'°':state.mode==='engine'?row.unit:'in-lb';if(!groups.has(unit))groups.set(unit,[]);groups.get(unit).push(row);}
 for(const [unit,rows]of groups){
  const group=document.createElement('div');group.className='quick-group';const heading=document.createElement('h3');heading.textContent=t.name+'（'+unit+'）';
  const note=document.createElement('p');note.className='hint quick-limit';note.textContent='許容最大値は締付目標ではありません。';
  const details=document.createElement('details');details.className='quick-conditions';const summary=document.createElement('summary');summary.textContent='適用条件';details.append(summary);
  const text=document.createElement('p');text.textContent=tableNote(id);details.append(text);conditions.forEach(([index,label],n)=>{const p=document.createElement('p');p.textContent=(n+1)+'. '+label;details.append(p);});
  const table=document.createElement('table');table.className='quick-table';const caption=document.createElement('caption');caption.className='sr-only';caption.textContent=t.name+' '+unit;table.append(caption);const head=table.createTHead(),hr=head.insertRow();for(const title of ['サイズ / 外径 mm',t.kind==='angle'?'締付角度':t.kind==='reused'?'着座 / 回転抵抗':'トルク']){const th=document.createElement('th');th.scope='col';th.textContent=title;hr.append(th);}const body=table.createTBody();
  for(const row of rows){const tr=body.insertRow();tr.dataset.size=row.id;const size=document.createElement('th');size.scope='row';const {label,detail}=quickSize(id,row),strong=document.createElement('strong');strong.textContent=label;size.append(strong);if(detail){const small=document.createElement('small');small.textContent=detail;size.append(small);}tr.append(size);const values=tr.insertCell();
   if(row.blocked){values.className='error';values.textContent='照合保留：数値は未登録';continue;}
   conditions.forEach(([index,label],n)=>{const i=Number(index),v=row.values[i];if(!v)return;const button=document.createElement('button');button.className='quick-value';button.dataset.option=index;button.type='button';const value=t.kind==='range'?range(v):fmt(v[0]);button.setAttribute('aria-label',label+' '+value+' '+unit);const condition=document.createElement('span');condition.className='quick-condition';condition.textContent=conditions.length>1?String(n+1)+'.':'';const amount=document.createElement('strong');amount.textContent=value+(row.estimate&&i===1?' ※':'');button.append(condition,amount);
    if(v.length>2){const maximum=document.createElement('small');maximum.textContent='許容最大 '+fmt(v[2])+' '+unit;button.append(maximum);}if(t.kind==='reused'&&i===0){const tolerance=document.createElement('small');tolerance.textContent='着座 ±10%';button.append(tolerance);}button.onclick=()=>selectTorque(id,row.id,index);values.append(button);
   });if(row.localCondition){const note=document.createElement('small');note.className='hint';note.textContent=row.localCondition;values.append(note);}
  }
  group.append(heading,note,details,table);out.append(group); }

}
$('list-category').onchange=()=>renderList($('list-category').value);$('open-list').onclick=()=>{renderList(state.category);setTab('list');};document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));category('bolt');renderList('bolt');
const diameterNote='<div class="hint diameter-note">測定値に最も近い外径を選択</div>';
const guideField=(id,label,unit='mm')=>`<div><label for="${id}">${esc(label)}</label><div class="entry"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" placeholder="未入力"><span>${unit}</span></div>${unit==='mm'&&!G.kinds[state.kind]?.spec?diameterNote:''}</div>`;
const guideSelect=(id,label,unit='mm')=>`<div><label for="${id}">${esc(label)}</label><div class="entry"><select id="${id}"><option value="">未入力</option></select><span>${unit}</span></div>${unit==='mm'?diameterNote:''}</div>`;
function clearGuide(){$('guide-results').replaceChildren();$('guide-status').textContent='';sizeDetail('guide-size','guide-size-detail',state.kind);}
function fixedGuideFields(values){
 for(const [id,value]of values){const input=document.createElement('input');input.id=id;input.type='text';input.readOnly=true;input.value=fmt(value,4);$(id).replaceWith(input);}
 $('guide-fields').querySelectorAll('.diameter-note').forEach(n=>n.remove());const note=document.createElement('p');note.id='guide-fixed-note';note.className='hint';note.textContent='実測値と一致することを確認';$('guide-fields').append(note);
}
function fixedGuideValues(kind){
 if(D.tables[kind].registration==='unverified')return null;
 if(kind==='pitot'&&D.tables[kind].rows.length===1){const row=D.tables[kind].rows[0],thread=D.threads.find(t=>t.id===row.label.split('／')[1]?.trim()),[a,b=1]=row.id.split('/').map(Number);return thread?[['guide-mm',a/b*25.4],['guide-thread-mm',thread.mm],['guide-pitch',thread.tpi]]:null;}
 if(!(state.mode==='engine'&&['countersunk','round','fillister','socket'].includes(kind))&&!['tube','hose','jam','connection'].includes(kind))return null;
 const rows=threadChoices(kind),unique=[...new Map(rows.map(r=>[[r.mm,r.tpi].join('/'),r])).values()];return unique.length===1?[['guide-mm',unique[0].mm],...(G.kinds[kind].pitch?[['guide-pitch',unique[0].tpi]]:[])]:null;
}
function chooseKind(kind){if(flow.ready&&!flow.syncing)return flowSwitch(kind);

 if(state.kind!==kind){$('diameter').value='';$('pitch').value='';clearBolt();pitchHint();diameterHint();}state.kind=kind;const config=G.kinds[kind];$('bolt-identify').hidden=kind!=='bolt';$('part-guide').hidden=kind==='bolt';clearGuide();$('guide-diagram').replaceChildren();$('bolt-diagram').replaceChildren();$('bolt-pitch-diagram').replaceChildren();if(kind==='bolt'){if(D.tables.bolt.registration==='unverified')$('bolt-status').textContent=D.notice;$('bolt-diagram').innerHTML=G.diagram('bolt');$('bolt-pitch-diagram').innerHTML=G.pitchDiagram();return;}
 $('part-guide').lastElementChild.textContent=config.spec?'TPIによる候補です。規格・テーパー・部品番号・適用条件を資料と照合してください。外径は補助情報です。':state.mode==='engine'?'図は測定箇所の形状例です。':originalReferences[1];$('guide-title').textContent=config.title;$('guide-text').textContent=kind==='hose'?config.guide.replace('測れない場合のみ補助入力を使用します。',''):config.guide;$('guide-diagram').innerHTML=G.diagram(kind);let html='';
 if(config.measure)html+=(kind==='tube'||config.thread||config.pitch&&!config.spec?guideSelect:guideField)('guide-mm',config.measure+'（mm）');
 if(config.thread)html+=guideSelect('guide-thread-mm','継手のねじ外径（mm）');
 if(config.pitch)html+=guideSelect('guide-pitch','ねじ山数（TPI）','TPI');
 if(config.size&&kind!=='hose')html+=`<label for="guide-size">ねじ寸法（刻印・図面の表示）</label><select id="guide-size"></select><div id="guide-size-detail" class="hint" hidden></div>`;
 if(config.spec)html+='<label for="guide-standard">ねじ規格の照合</label><select id="guide-standard"><option value="">確認してください</option><option value="NPT">資料・刻印でNPTを確認</option><option value="other">他規格・不明</option></select><label for="guide-taper">テーパーの照合</label><select id="guide-taper"><option value="">確認してください</option><option value="confirmed">資料・実物でテーパーを確認</option><option value="unknown">平行ねじ・不明</option></select>';
 $('guide-fields').innerHTML=html;const fixed=fixedGuideValues(kind);if(fixed)fixedGuideFields(fixed);if(config.size&&kind!=='hose')fill($('guide-size'),orderedRows(kind).map(r=>[r.id,sizeLabel(kind,r)]),'選択してください');guidePitchChoices();if(D.tables[kind].registration==='unverified')$('guide-fields').querySelectorAll('select,input').forEach(n=>{n.disabled=true;});if(D.tables[kind].registration==='unverified')$('guide-status').textContent=D.notice;
}
fill($('part-type'),orderedEntries(G.kinds).map(([id,c])=>[id,c.name]));$('part-type').onchange=()=>chooseKind($('part-type').value);
const updateGuide=e=>{guidePitchChoices();clearGuide();};$('guide-form').addEventListener('input',updateGuide);$('guide-form').addEventListener('change',updateGuide);
$('guide-form').addEventListener('submit',e=>{
 e.preventDefault();clearGuide();if(D.tables[state.kind].registration==='unverified'){$('guide-status').textContent=D.notice;return;}const config=G.kinds[state.kind],read=id=>numeric($(id)?.value||''),input={mm:read('guide-mm'),threadMM:read('guide-thread-mm'),pitch:read('guide-pitch'),mode:'tpi',size:$('guide-size')?.value||'',standard:$('guide-standard')?.value||'',taper:$('guide-taper')?.value||''};
 const invalid=['guide-mm','guide-thread-mm','guide-pitch'].filter(id=>!config.spec||id!=='guide-mm').some(id=>$(id)?.value.trim()&&(!Number.isFinite(read(id))||read(id)<=0));
 if(invalid||(config.measure&&!config.spec&&!Number.isFinite(input.mm))||(config.thread&&!Number.isFinite(input.threadMM))||(config.pitch&&(!Number.isFinite(input.pitch)||(state.kind!=='plug'&&!Number.isInteger(input.pitch))))){$('guide-status').textContent='測定値を正の数値で入力してください。TPIを確認してください（NPTは小数TPIにも対応）。';return;}
 if(config.spec&&(input.standard!=='NPT'||input.taper!=='confirmed')){$('guide-status').textContent='ねじ寸法・NPT規格・テーパーを資料で確認してください。不明な規格は推定しません。';return;}
 const candidates=G.matches(state.kind,input);$('guide-status').textContent=candidates.length?`${candidates.length} 件の掲載候補。${candidates.length>1?'複数候補から選択してください。自動確定しません。':'適用条件を確認してください。'}`:'掲載候補なし。寸法・規格・測定箇所を再確認してください。';
 for(const row of candidates){const card=document.createElement('div');card.className='candidate';card.dataset.size=row.id;const title=document.createElement('strong');title.textContent=state.kind==='hose'?sizeLabel('hose',row):row.label;const note=document.createElement('p');note.className=row.blocked?'error':'hint';note.textContent=row.blocked?'照合保留：トルク値は表示しません。':tableNote(state.kind);const button=document.createElement('button');button.className='primary';button.textContent=row.blocked?'照合保留':'この候補を選択';const kind=state.kind;button.onclick=()=>selectTorque(kind,row.id);card.append(title,note,button);$('guide-results').append(card);}
});
chooseKind('bolt');diameterHint();pitchHint();
$('bolt-diagram').innerHTML=G.diagram('bolt');$('bolt-pitch-diagram').innerHTML=G.pitchDiagram();

function setMode(mode){
 if(!['airframe','engine'].includes(mode)||mode===state.mode)return;if(flow.ready&&!flow.syncing)return flowMode(mode);
 document.querySelectorAll('#identify,#torque').forEach(section=>{selectionReset(section);resultReset(section);});state.mode=mode;D=mode==='engine'?EngineFastenerData:FastenerData;G=mode==='engine'?EngineFastenerGuide:FastenerGuide;
 const title='ボルト・標準トルク（'+(mode==='engine'?'ENG':'機体')+'）';document.title=title;$('app-title').textContent=title;
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
 $('engine-register-open').hidden=false;$('engine-register-open').textContent=(mode==='engine'?'ENG':'機体')+'トルク登録（端末内）';$('reference-note').hidden=mode==='engine';$('engine-notice').hidden=mode!=='engine';if(mode==='engine')$('engine-notice').textContent=D.notice;
 document.querySelectorAll('#bolt-identify>p:last-child,#part-guide>p:last-child').forEach((n,i)=>n.textContent=mode==='engine'?'図は測定箇所の形状例です。':originalReferences[i]);
 $('diameter').value='';$('pitch').value='';clearBolt();$('guide-fields').replaceChildren();clearGuide();
 fillCategories();category('bolt');renderList('bolt');fill($('part-type'),orderedEntries(G.kinds).map(([id,c])=>[id,c.name]));chooseKind('bolt');diameterHint();pitchHint();moveTop();
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
let swipe=null;
document.querySelector('main').addEventListener('touchstart',e=>{swipe=null;if(e.touches.length!==1||e.target.closest('input,select,button,a,textarea,label'))return;const t=e.touches[0];swipe={x:t.clientX,y:t.clientY,time:Date.now(),maxY:0};},{passive:true});
document.querySelector('main').addEventListener('touchmove',e=>{if(!swipe)return;if(e.touches.length!==1){swipe=null;return;}swipe.maxY=Math.max(swipe.maxY,Math.abs(e.touches[0].clientY-swipe.y));},{passive:true});
document.querySelector('main').addEventListener('touchcancel',()=>{swipe=null;},{passive:true});
document.querySelector('main').addEventListener('touchend',e=>{const start=swipe;swipe=null;if(!start||!e.changedTouches.length||e.touches.length)return;const t=e.changedTouches[0],dx=t.clientX-start.x,dy=Math.max(start.maxY,Math.abs(t.clientY-start.y));if(Date.now()-start.time<900&&Math.abs(dx)>65&&Math.abs(dx)>dy*1.8)setMode(dx>0?'engine':'airframe');},{passive:true});

function theme(t){if(t==='auto')document.documentElement.removeAttribute('data-theme');else document.documentElement.dataset.theme=t;$('theme').value=t;try{localStorage.setItem('oyasumi.0e2ac8cc5565f46b.theme',t);}catch{}}
try{const t=localStorage.getItem('oyasumi.0e2ac8cc5565f46b.theme');if(['auto','light','dark'].includes(t))theme(t);}catch{}$('theme').onchange=()=>theme($('theme').value);
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{}));
const selectionScope='#identify,#torque',selectionControl='select,input:not([readonly]):not([type=hidden])';
function selectionReset(section){section.querySelectorAll('[data-selection]').forEach(n=>delete n.dataset.selection);}
function resultReset(section){section.querySelectorAll('.confirmed,.result-shown').forEach(n=>n.classList.remove('confirmed','result-shown'));}
function resultShown(){if(flow.ready)flowPaint();}

new ResizeObserver(([entry])=>document.documentElement.style.setProperty('--quick-header-top',entry.target.getBoundingClientRect().height+'px')).observe(document.querySelector('header'));


for(const mode of ['airframe','engine'])window.addEventListener(mode+'-torque-updated',()=>{const api=mode==='engine'?EngineFastenerData:FastenerData;for(const [kind,item]of Object.entries(flow.modes[mode].items)){const table=api.tables[kind],row=table?.rows.find(r=>r.id===item.size);if(item.condition){const index=table?.options.indexOf(item.condition)??-1;item.option=index<0?'':String(index);if(index<0){item.confirmed=false;item.identified=false;}}if(!row||row.blocked||table.registration==='unverified'||!flowValue(table,row.values[Number(item.option)])){item.confirmed=false;item.identified=false;}}if(mode===state.mode&&flow.ready){flowSwitch(flow.modes[mode].kind,true);if(mode==='engine')$('engine-notice').textContent=D.notice;}});
function flowRecord(){const mode=flow.modes[state.mode];return mode.items[mode.kind]??(mode.items[mode.kind]={fields:{},size:'',option:'',confirmed:false,identified:false,editing:'',candidates:[]});}
function flowFieldNodes(){return [...(state.kind==='bolt'?$('bolt-fields'):$('guide-fields')).querySelectorAll('select,input')];}
function flowCapture(){const rec=flowRecord();rec.fields=Object.fromEntries(flowFieldNodes().map(n=>[n.id,n.value]));if(state.category===flow.modes[state.mode].kind){rec.size=$('size').value;rec.option=$('option').value;}return rec;}
function flowValue(table,value){return Array.isArray(value)&&value.length>=(table.kind==='range'?2:1)&&value.every(n=>Number.isFinite(n)&&n>=0)&&(table.kind!=='range'||value[0]<=value[1]);}
function flowOptions(row){const table=D.tables[state.kind];return row&&!row.blocked&&table.registration!=='unverified'?row.values.map((v,i)=>flowValue(table,v)?String(i):null).filter(v=>v!==null):[];}
function flowValid(rec=flowRecord()){const table=D.tables[state.kind],row=table.rows.find(r=>r.id===rec.size);if(table.kind==='reused')return !!row&&!row.blocked&&table.registration!=='unverified'&&[0,1,2].every(i=>flowValue(table,row.values[i]));return flowOptions(row).includes(rec.option);}
function flowRowFields(row){
 const kind=state.kind,parts=row.label.split('／').map(s=>s.trim()),id=state.mode==='engine'?row.id:kind==='hose'?parts[2]:['jam','pitot'].includes(kind)?parts[1]:row.threadId||row.id,thread=D.threads.find(t=>t.id===id),fraction=s=>{const [a,b=1]=String(s).split('/').map(Number);return a/b*25.4;};
 if(kind==='bolt')return {diameter:thread?.mm,pitch:thread?.tpi};if(kind==='tube')return {'guide-mm':pipeDiameter(row)};if(kind==='gasket')return {'guide-pitch':Number(row.id)};if(kind==='plug')return {'guide-pitch':row.tpi};
 return {'guide-mm':kind==='pitot'?fraction(row.id):thread?.mm,'guide-thread-mm':kind==='pitot'?thread?.mm:undefined,'guide-pitch':thread?.tpi,'guide-size':row.id};
}
function flowInput(){const read=id=>numeric($(id)?.value||'');return {mm:read('guide-mm'),threadMM:read('guide-thread-mm'),pitch:read('guide-pitch'),mode:'tpi',size:$('guide-size')?.value||'',standard:$('guide-standard')?.value||'',taper:$('guide-taper')?.value||''};}
function flowExact(){if(state.kind==='bolt')return boltMatches(D.matches(numeric($('diameter').value),numeric($('pitch').value),'tpi')).filter(t=>D.tables.bolt.rows.some(r=>r.id===t.id&&!r.blocked)).map(t=>D.tables.bolt.rows.find(r=>r.id===t.id));return G.matches(state.kind,flowInput()).filter(r=>!r.blocked);}
function flowCandidates(){
 const table=D.tables[state.kind],fields=flowRecord().fields;if(table.registration==='unverified')return [];return table.rows.filter(row=>{if(row.blocked||!flowOptions(row).length)return false;const values=flowRowFields(row);for(const [id,raw]of Object.entries(fields)){if(!raw||id==='guide-standard'||id==='guide-taper'||(state.kind==='plug'&&id==='guide-mm'))continue;if(id==='guide-size'){if(raw!==row.id)return false;continue;}const n=numeric(raw),expected=values[id];if(!Number.isFinite(n)||!Number.isFinite(expected)||(/pitch/.test(id)?n!==expected:Math.abs(n-expected)>D.DIA_WINDOW+1e-9))return false;}if(state.kind==='plug'&&((fields['guide-standard']&&fields['guide-standard']!=='NPT')||(fields['guide-taper']&&fields['guide-taper']!=='confirmed')))return false;return true;}).map(r=>r.id);
}
function flowSingles(){
 const rec=flowRecord(),fields=flowFieldNodes();let changed=false;
 for(let pass=0;pass<3;pass++){
  let filled=false;for(const n of fields){if(n.tagName!=='SELECT'||['guide-standard','guide-taper'].includes(n.id))continue;const options=[...n.options].filter(o=>o.value&&!o.disabled),registered=new Set(D.tables[state.kind].rows.filter(r=>!r.blocked).map(r=>flowRowFields(r)[n.id]).filter(v=>v!==undefined)),single=options.length===1&&(!n.value||n.dataset.single==='true'||registered.size===1);n.classList.toggle('flow-single',single);n.tabIndex=single?-1:0;n.setAttribute('aria-readonly',String(single));if(single&&n.value!==options[0].value){n.value=options[0].value;filled=true;changed=true;}n.dataset.single=single?'true':'false';}
  if(!filled)break;if(state.kind==='bolt'){diameterHint();pitchHint();}else guidePitchChoices();
 }
 const fixed=fields.some(n=>n.readOnly||n.dataset.single==='true'),container=state.kind==='bolt'?$('bolt-fields'):$('guide-fields');let note=container.querySelector('.flow-fixed-note');if(!note){note=document.createElement('p');note.className='hint flow-fixed-note';note.textContent='実測値と一致することを確認';container.append(note);}note.hidden=!fixed||!!container.querySelector('#guide-fixed-note');
 for(const n of fields){const note=n.closest('.entry')?.parentElement.querySelector('.diameter-note');if(note)note.hidden=n.dataset.single==='true'||n.readOnly;}
 if(changed){rec.awaitingMeasurement=true;rec.confirmed=false;rec.identified=false;}rec.fields=Object.fromEntries(fields.map(n=>[n.id,n.value]));return changed;
}
function flowRestoreFields(rec){
 const saved=rec.fields;for(const n of flowFieldNodes())if(!n.readOnly)n.value='';if(state.kind==='bolt'){diameterHint();pitchHint();}else guidePitchChoices();
 for(const n of flowFieldNodes()){if(n.readOnly)continue;const value=saved[n.id]??'';if(n.tagName!=='SELECT'||[...n.options].some(o=>o.value===value))n.value=value;if(state.kind==='bolt'){diameterHint();pitchHint();}else guidePitchChoices();}
 rec.fields=Object.fromEntries(flowFieldNodes().map(n=>[n.id,n.value]));for(const [id,value]of Object.entries(saved))if(rec.fields[id]!==value){rec.confirmed=false;rec.identified=false;}flowSingles();
}
function flowSwitch(kind,restore=false){
 if(!D.tables[kind]||!G.kinds[kind])return;if(!flow.syncing&&!restore)flowCapture();const changed=flow.modes[state.mode].kind!==kind;flow.syncing=true;flow.modes[state.mode].kind=kind;const rec=flowRecord();if(changed&&!restore){rec.confirmed=false;rec.identified=false;}state.kind=kind;$('part-type').value=kind;category(kind,rec.size);chooseKind(kind);flowRestoreFields(rec);$('size').value=D.tables[kind].rows.some(r=>r.id===rec.size)?rec.size:'';rec.size=$('size').value;$('option').value=rec.option;rec.editing='';
 if(rec.identified){(kind==='bolt'?$('bolt-form'):$('guide-form')).requestSubmit();if(!flowExact().some(r=>r.id===rec.size))rec.confirmed=false;}renderList(kind);flow.syncing=false;flowRender(false);flowPaint();flowScheduleScroll();
}
function flowCategory(kind,size=''){if(kind!==flow.modes[state.mode].kind)flowSwitch(kind);else if(!$('size').options.length){flow.syncing=true;category(kind,size);flow.syncing=false;}if(size){$('size').value=size;flowRecord().size=$('size').value;}flowRender(false);}
function flowList(kind){if(kind!==flow.modes[state.mode].kind)flowSwitch(kind);flow.syncing=true;renderList(kind);flow.syncing=false;flowPaint();flowScheduleScroll();}
function flowRender(confirm=false){
 const rec=flowRecord(),table=D.tables[state.kind],sizes=table.rows.filter(r=>!r.blocked);const single=table.registration!=='unverified'&&sizes.length===1;$('size').classList.toggle('flow-single',single);$('size').tabIndex=single?-1:0;$('size').setAttribute('aria-readonly',String(single));if(single&&!$('size').value){$('size').value=sizes[0].id;rec.awaitingMeasurement=true;}rec.size=$('size').value;rec.option=$('option').value;const row=table.rows.find(r=>r.id===rec.size),options=flowOptions(row);if(table.kind==='reused'){rec.option='0';$('option').value='0';}else if(options.length===1){rec.option=options[0];$('option').value=options[0];}else if(!options.includes(rec.option)){rec.option='';$('option').value='';}$('option-box').hidden=table.kind==='reused'||options.length===1||table.options.length===1;rec.condition=rec.option!==''?table.options[Number(rec.option)]||'':'';if(confirm)rec.confirmed=!rec.awaitingMeasurement&&flowValid(rec);if(!flowValid(rec))rec.confirmed=false;
 flow.syncing=true;renderTorque();flow.syncing=false;if(!rec.confirmed&&$('torque-result').querySelector('.value'))$('torque-result').replaceChildren(Object.assign(document.createElement('p'),{textContent:'選択内容を確定してください。'}));let button=$('flow-confirm');if(!button){button=document.createElement('button');button.id='flow-confirm';button.className='wide';button.textContent='実測値との一致・適用条件を確認';button.onclick=()=>{const rec=flowRecord();if(state.kind==='plug'&&!rec.identified)return;rec.awaitingMeasurement=false;flowRender(true);};$('torque-result').before(button);}button.hidden=!rec.awaitingMeasurement||!flowValid(rec)||(state.kind==='plug'&&!rec.identified);flowPaint();
}
function flowFillRow(rec){const row=D.tables[state.kind].rows.find(r=>r.id===rec.size);if(!row)return;for(const [id,value]of Object.entries(flowRowFields(row)))if($(id)&&value!==undefined&&(typeof value!=='number'||Number.isFinite(value)))rec.fields[id]=String(value);flowRestoreFields(rec);}
function flowSelect(kind,size='',option=''){
 if(kind!==flow.modes[state.mode].kind)flowSwitch(kind);const rec=flowRecord();rec.size=size;rec.option=option;rec.editing='';$('size').value=size;$('option').value=option;flowFillRow(rec);rec.awaitingMeasurement=false;flowRender(true);flow.syncing=true;renderList(kind);flow.syncing=false;flowPaint();flowScheduleScroll();
}
function flowMode(mode){flowCapture();flow.syncing=true;setMode(mode);flow.syncing=false;flowSwitch(flow.modes[mode].kind,true);}
function flowBeforeTab(tab){flowCapture();if(tab==='list')flowList(flow.modes[state.mode].kind);else if(tab==='torque')flowRender(false);flowPaint();}
function flowPaint(){
 if(!flow.ready||flow.syncing)return;const rec=flowRecord(),valid=rec.confirmed&&flowValid(rec),ids=rec.size?[rec.size]:flowCandidates();document.querySelectorAll('#identify [data-selection],#torque [data-selection]').forEach(n=>delete n.dataset.selection);document.querySelectorAll('.flow-next,.flow-pending,.flow-linked,.result-shown').forEach(n=>n.classList.remove('flow-next','flow-pending','flow-linked','result-shown'));
 const controls=flowFieldNodes();let next=controls.find(n=>!n.readOnly&&n.dataset.single!=='true'&&!n.disabled&&!n.value&&!(state.kind==='plug'&&n.id==='guide-mm'));if(rec.editing&&!$(rec.editing)?.classList.contains('flow-single'))next=$(rec.editing);if(!next&&rec.size&&!valid&&!$('option-box').hidden&&!rec.option)next=$('option');if(!next&&!valid&&rec.awaitingMeasurement)next=(!$('torque').hidden&&!$('flow-confirm')?.hidden)?$('flow-confirm'):(state.kind==='bolt'?$('bolt-form'):$('guide-form')).querySelector('button[type=submit]');if(next&&!valid)(next.closest('.entry')||next).classList.add('flow-next');
 for(const card of document.querySelectorAll('#candidate-results .candidate,#guide-results .candidate')){const row=D.tables[state.kind].rows.find(r=>r.id===card.dataset.size);if(valid&&row?.id===rec.size&&flowOptions(row).length)card.classList.add('result-shown');else if(ids.includes(row?.id)&&flowOptions(row).length)card.classList.add('flow-pending');}
 const result=$('torque-result');if(valid&&result.querySelector('.value')){result.classList.add('result-shown');result.title='緑枠は結果表示を示すもので、規格適合を保証しません。';}else result.classList.remove('confirmed');
 if(state.listCategory===state.kind)for(const row of $('rows').querySelectorAll('tr[data-size]')){row.toggleAttribute('data-flow-target',ids.includes(row.dataset.size));for(const button of row.querySelectorAll('.quick-value')){const table=D.tables[state.kind],record=table.rows.find(r=>r.id===row.dataset.size);if(!flowOptions(record).includes(button.dataset.option))continue;if(valid&&row.dataset.size===rec.size&&(table.kind==='reused'||button.dataset.option===rec.option))button.classList.add('flow-linked');else if(!valid&&ids.includes(row.dataset.size)&&(!rec.option||table.kind==='reused'||button.dataset.option===rec.option))button.classList.add('flow-pending');}}
}
function flowScheduleScroll(){if(!$('list').hidden){cancelAnimationFrame(flow.scrollTask||0);flow.scrollTask=requestAnimationFrame(flowScroll);}}
function flowScroll(){const target=$('rows').querySelector('.flow-linked,.flow-pending,tr[data-flow-target]');if(!target)return;target.scrollIntoView({block:'center',behavior:'auto'});const table=target.closest('table'),inset=document.querySelector('header').getBoundingClientRect().height+(table?.tHead.getBoundingClientRect().height||0)+12;if(target.getBoundingClientRect().top<inset)window.scrollBy(0,target.getBoundingClientRect().top-inset);}
function flowEdit(control,source,type){
 if(flow.syncing||control.disabled||control.readOnly)return;const rec=flowRecord();if(type==='focusout'){rec.editing='';if(source==='torque')flowRender(true);else flowPaint();return;}rec.confirmed=false;rec.identified=false;rec.editing=type==='change'?'':control.id;selectionReset($('identify'));resultReset($('identify'));resultReset($('torque'));
 if(source==='identify'){if(type==='input'||type==='change')flowSingles();rec.awaitingMeasurement=true;rec.fields=Object.fromEntries(flowFieldNodes().map(n=>[n.id,n.value]));rec.size='';const exact=flowExact();if(exact.length===1)rec.size=exact[0].id;$('size').value=rec.size;flowRender(false);$('torque-result').replaceChildren(Object.assign(document.createElement('p'),{textContent:'選択内容を確定してください。'}));}else{rec.size=$('size').value;rec.option=$('option').value;flowFillRow(rec);if(control.id==='size'&&(type==='change'||type==='input'))rec.awaitingMeasurement=false;flowRender(type==='change');}flowPaint();
}
for(const type of ['focusin','input'])$('identify').addEventListener(type,e=>{if(!e.target.matches('select')||e.target.dataset.single==='true'||!flowFieldNodes().includes(e.target))return;for(const n of flowFieldNodes())if(n!==e.target&&n.dataset.single==='true'){n.value='';n.dataset.single='false';n.classList.remove('flow-single');}if(state.kind==='bolt'){diameterHint();pitchHint();}else guidePitchChoices();},true);
document.addEventListener('keydown',e=>{if(e.target.matches('select.flow-single')&&!['Tab','Enter'].includes(e.key))e.preventDefault();});
for(const id of ['identify','torque'])for(const type of ['focusin','input','change','focusout'])$(id).addEventListener(type,e=>{if(!e.target.matches(selectionControl)||['part-type','category'].includes(e.target.id))return;flowEdit(e.target,id,type);});
for(const id of ['part-type','category','list-category'])$(id).addEventListener('focusin',()=>{if(!flow.ready||flow.syncing)return;flowRecord().confirmed=false;flowRecord().editing=id;resultReset($('identify'));resultReset($('torque'));flowPaint();});
$('identify').addEventListener('submit',e=>{if(flow.syncing||!['bolt-form','guide-form'].includes(e.target.id))return;const rec=flowCapture(),matches=flowExact();rec.candidates=matches.map(r=>r.id);rec.identified=matches.length>0;if(matches.length)rec.awaitingMeasurement=false;rec.editing='';rec.size=matches.length===1?matches[0].id:'';$('size').value=rec.size;flowRender(matches.length===1);flowPaint();});
for(const id of ['part-type','category','list-category'])for(const type of ['change','focusout'])$(id).addEventListener(type,()=>{if(flow.syncing)return;flowRecord().editing='';if(id==='category')flowRender(true);else flowPaint();});
flow.ready=true;flowSwitch('bolt',true);
