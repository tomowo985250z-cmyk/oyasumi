'use strict';
let D=FastenerData,G=FastenerGuide;
const $=id=>document.getElementById(id), fmt=(v,max=3)=>Number(v).toLocaleString('en-US',{maximumFractionDigits:max,useGrouping:false});
const state={mode:'airframe',category:'bolt',listCategory:'bolt',kind:'bolt'},boltFlow={link:null,diameter:false,measured:false,editing:''};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const originalReferences=[...document.querySelectorAll('#bolt-identify>p:last-child,#part-guide>p:last-child')].map(n=>n.textContent);
const referenceNotice='参考値。個別の整備指定値を優先し、実作業時は適用する管理マニュアルを確認してください。';
function tableWarning(){$('reference-note').textContent=referenceNotice;}
function numeric(value){const s=String(value).trim().replace(/[０-９．]/g,c=>c==='．'?'.':String(c.charCodeAt(0)-0xff10));return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)?Number(s):NaN;}
function moveTop(){window.scrollTo({top:0,behavior:'auto'});}
function setTab(tab){if(tab==='list'&&boltFlow.link?.mode===state.mode)renderList('bolt');for(const id of ['identify','torque','list'])$(id).hidden=id!==tab;document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));moveTop();if(tab==='list')requestAnimationFrame(boltScroll);}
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
$('bolt-form').addEventListener('submit',e=>{e.preventDefault();clearBolt();if(D.tables.bolt.registration==='unverified'){$('bolt-status').textContent=D.notice;return;}const mm=numeric($('diameter').value),n=numeric($('pitch').value);diameterHint();pitchHint();if(!Number.isFinite(mm)||mm<=0){$('dia-hint').textContent='正の測定値を入力してください。';$('bolt-status').textContent='外径を正の数値で入力してください。';return;}if(!Number.isFinite(n)||n<=0||!Number.isInteger(n)){$('bolt-status').textContent='正しい山数（TPI）を入力してください。';return;}const c=boltMatches(D.matches(mm,n,'tpi'));const box=$('candidate-results');if(!c.length){box.innerHTML='<p class="error">該当候補なし。再測定してください。</p>';return;}for(const r of c){const item=document.createElement('div');item.className='candidate';item.innerHTML=`<strong>${esc(r.id)}</strong><div>${esc(r.series)}（掲載表区分）</div><div class="measure">呼び外径 ${fmt(r.mm,4)} mm ／ ${r.tpi} TPI<br>ピッチ ${fmt(25.4/r.tpi,4)} mm</div>`;const bolt=D.tables.bolt.rows.some(x=>x.id===r.id),lock=D.tables.lock.rows.find(x=>(x.threadId||x.id)===r.id&&!x.blocked);if(bolt){const b=document.createElement('button');b.className='primary';b.textContent='標準トルクへ';b.onclick=()=>selectTorque('bolt',r.id);item.append(b);}if(lock){const b=document.createElement('button');b.className='secondary';b.textContent='再使用ナットの確認値へ';b.onclick=()=>selectTorque('lock',lock.id);item.append(b);}box.append(item);}});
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
function category(id,selected=''){boltClear();$('torque').querySelectorAll('.bolt-next').forEach(n=>n.classList.remove('bolt-next'));if(id!=='bolt')boltFlow.editing='';$('torque').toggleAttribute('data-bolt-flow',id==='bolt');state.category=id;const t=D.tables[id];$('category').value=id;$('size-label').textContent=id==='hose'?'継手サイズ・ねじ寸法':t.field;fill($('size'),orderedRows(id).map(r=>[r.id,sizeLabel(id,r),r.blocked]),t.registration==='unverified'?'未登録':'選択してください');$('size').disabled=t.registration==='unverified';if(t.rows.some(r=>r.id===selected))$('size').value=selected;$('option-box').hidden=t.options.length===1||t.kind==='reused';$('option-label').textContent=t.option||'条件';fill($('option'),orderedConditions(t),t.options.length>1?'選択してください':null);$('table-note').innerHTML=esc(tableNote(id))+(id==='plug'?'<p>NPT参考外径：第4〜5完全ねじ山の識別目安。呼び径・検査公差ではありません。</p>':'');$('table-note').hidden=!$('table-note').textContent.trim();renderTorque();}
function selectedRow(t){return t.rows.find(r=>r.id===$('size').value&&!r.blocked);}
function range(v,factor=1){return v.slice(0,2).map(x=>fmt(x*factor)).join('–');}
function titleFor(t,option){if(t.kind==='reused')return t.options[option];return t.kind==='angle'?'指定締付角度':t.kind==='minimum'?esc(t.options[option]):state.category==='bolt'&&state.mode==='airframe'?'取付推奨締付トルク':'締付トルク範囲';}
function renderTorque(){tableWarning('torque',D.tables[state.category]);const t=D.tables[state.category];if(state.category==='bolt')boltPrepare();sizeDetail('size','size-detail',state.category);const r=selectedRow(t),option=$('option').value,box=$('torque-result'),held=t.rows.find(row=>row.id===$('size').value&&row.blocked);box.classList.remove('confirmed','result-shown');if(t.registration==='unverified'){box.innerHTML='<p class="error hint">'+esc(D.notice)+'</p>';return;}if(held){box.innerHTML=`<p class="error">${esc(held.label)}：現行資料との照合保留。数値は表示しません。</p>`;return;}if(t.kind==='reused'){if(!r){box.innerHTML='<p>サイズを選択してください。</p>';return;}box.classList.add('confirmed');const v=[r.values[1][0],r.values[2][0]];box.innerHTML=`<div class="result-title">回転抵抗（締付・取外し）最小～最大</div><div class="value">${range(v)} <small>in-lb</small></div><div class="converted">${Object.entries(D.factors).filter(([u])=>u!=='in-lb').map(([u,f])=>`<span>約 ${range(v,f)} ${u}</span>`).join('')}</div><div class="limit">着座トルク（±10%）<br><strong>${fmt(r.values[0][0])}</strong> in-lb</div>`;if(r.localCondition)box.insertAdjacentHTML('beforeend','<p class="hint">'+esc(r.localCondition)+'</p>');return;}if(!r||option===''){box.innerHTML=t.rows.every(row=>row.blocked)?'<p class="error">現行資料との照合保留。数値は表示しません。</p>':'<p>サイズと適用条件を選択してください。</p>';return;}const index=Number(option),v=r.values[index];if(!v||(state.category==='bolt'&&!boltValues(r).includes(index))){box.innerHTML='<p class="error hint">この条件の数値は未登録です。</p>';return;}const angle=t.kind==='angle',single=t.kind!=='range',val=single?fmt(v[0]):range(v);box.classList.add('confirmed');box.innerHTML=`<div class="result-title">${titleFor(t,index)}</div><div class="value">${val} <small>${angle?'°':state.mode==='engine'?r.unit:'in-lb'}</small></div>`;if(!angle&&state.mode!=='engine'){const converted=Object.entries(D.factors).filter(([u])=>u!=='in-lb').map(([u,f])=>`<span>約 ${single?fmt(v[0]*f):range(v,f)} ${u}</span>`).join('');box.insertAdjacentHTML('beforeend',`<div class="converted">${converted}</div>`);}if(v.length>2)box.insertAdjacentHTML('beforeend',`<div class="limit">許容最大値（目標値ではない）<br><strong>${fmt(v[2])}</strong> in-lb</div>`);if(r.localCondition)box.insertAdjacentHTML('beforeend','<p class="hint">'+esc(r.localCondition)+'</p>');if(r.estimate&&index===1)box.insertAdjacentHTML('beforeend','<div class="estimate">※ 表の推定対応値。現行資料を確認。</div>');if(state.category==='bolt')boltFinish();}
function selectTorque(id,size='',option=''){boltFlow.editing='';if(id==='bolt')boltFlow.measured=true;category(id,size);if(option!==''&&D.tables[id].options[Number(option)])$('option').value=option;renderTorque();resultShown($('torque'));setTab('torque');}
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
function renderList(id){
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
 boltHighlight();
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
function chooseKind(kind){

 if(state.kind!==kind){$('diameter').value='';$('pitch').value='';clearBolt();pitchHint();diameterHint();}state.kind=kind;const config=G.kinds[kind];$('bolt-identify').hidden=kind!=='bolt';$('part-guide').hidden=kind==='bolt';clearGuide();$('guide-diagram').replaceChildren();$('bolt-diagram').replaceChildren();$('bolt-pitch-diagram').replaceChildren();if(kind==='bolt'){if(D.tables.bolt.registration==='unverified')$('bolt-status').textContent=D.notice;$('bolt-diagram').innerHTML=G.diagram('bolt');$('bolt-pitch-diagram').innerHTML=G.pitchDiagram();boltMeasureNext();return;}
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
 for(const row of candidates){const card=document.createElement('div');card.className='candidate';const title=document.createElement('strong');title.textContent=state.kind==='hose'?sizeLabel('hose',row):row.label;const note=document.createElement('p');note.className=row.blocked?'error':'hint';note.textContent=row.blocked?'照合保留：トルク値は表示しません。':tableNote(state.kind);const button=document.createElement('button');button.className='primary';button.textContent=row.blocked?'照合保留の内容へ':state.kind==='lock'?(state.mode==='engine'?'最小ドラグトルクへ':'着座トルク・回転抵抗へ'):state.kind==='gasket'?'締付角度・適用条件へ':'標準トルク・適用条件へ';const kind=state.kind;button.onclick=()=>selectTorque(kind,row.id);card.append(title,note,button);$('guide-results').append(card);}
});
chooseKind('bolt');diameterHint();pitchHint();
$('bolt-diagram').innerHTML=G.diagram('bolt');$('bolt-pitch-diagram').innerHTML=G.pitchDiagram();

function setMode(mode){
 if(!['airframe','engine'].includes(mode)||mode===state.mode)return;boltClear();boltFlow.diameter=false;boltFlow.measured=false;boltFlow.editing='';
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
function resultShown(section){const results=section.querySelectorAll('.candidate,#torque-result.confirmed');if(!results.length)return;section.querySelectorAll('.entry:has(+.diameter-note) :is(select,input)').forEach(n=>{if(n.value)n.dataset.diameterCommitted='true';});selectionReset(section);results.forEach(n=>{n.classList.add('result-shown');n.title='緑枠は結果表示を示すもので、規格適合を保証しません。';});}
for(const section of document.querySelectorAll(selectionScope)){
 for(const type of ['focusin','input','change','focusout'])section.addEventListener(type,e=>{
  const control=e.target;if(!control.matches(selectionControl)||control.disabled)return;
  if(type==='focusout'&&section.querySelector('.result-shown')){delete control.dataset.selection;return;}
  if(type!=='focusout'&&!(type==='change'&&section.id==='torque'))resultReset(section);
  if(type==='focusin'||type==='input')control.dataset.selection='editing';
  else if(control.value)control.dataset.selection='committed';else delete control.dataset.selection;
  section.querySelectorAll('[data-selection]').forEach(n=>{if(!n.value&&!(n===control&&type==='focusin'))delete n.dataset.selection;});
  if(control.closest('.entry')?.parentElement.querySelector('.diameter-note')){if(control.value&&['change','focusout'].includes(type))control.dataset.diameterCommitted='true';else if(!control.value)delete control.dataset.diameterCommitted;}
  if(type==='change'&&section.id==='torque')resultShown(section);
 });
 section.addEventListener('submit',()=>resultShown(section));
}

new ResizeObserver(([entry])=>document.documentElement.style.setProperty('--quick-header-top',entry.target.getBoundingClientRect().height+'px')).observe(document.querySelector('header'));

for(const mode of ['airframe','engine'])window.addEventListener(mode+'-torque-updated',()=>{if(state.mode!==mode)return;const id=state.category,size=$('size').value,option=$('option').value;category(id,size);if([...$('option').options].some(o=>o.value===option))$('option').value=option;renderTorque();renderList(state.listCategory);chooseKind(state.kind);diameterHint();pitchHint();if(mode==='engine')$('engine-notice').textContent=D.notice;});

function boltValues(row){return row&&!row.blocked&&D.tables.bolt.registration!=='unverified'?row.values.map((v,i)=>Array.isArray(v)&&v.length>=2&&v.slice(0,2).every(Number.isFinite)&&v[0]>=0&&v[0]<=v[1]?i:null).filter(i=>i!==null):[];}
function boltClear(){boltFlow.link=null;document.querySelectorAll('.bolt-linked').forEach(n=>n.classList.remove('bolt-linked'));}
function boltMeasureNext(){for(const id of ['diameter','pitch'])$(id).closest('.entry').classList.remove('bolt-next');if(state.kind!=='bolt'||boltFlow.measured)return;$(boltFlow.diameter&&$('diameter').value?'pitch':'diameter').closest('.entry').classList.add('bolt-next');}
function boltPrepare(){
 boltClear();for(const id of ['category','size','option'])$(id).classList.remove('bolt-next');const row=selectedRow(D.tables.bolt),available=boltValues(row);if(available.length===1){$('option').value=String(available[0]);$('option-box').hidden=true;}else{$('option-box').hidden=D.tables.bolt.options.length===1;if(row&&available.length>1&&(!$('option').value||boltFlow.editing==='option'))$('option').classList.add('bolt-next');}if(boltFlow.editing){$('option').classList.remove('bolt-next');$(boltFlow.editing).classList.add('bolt-next');}
}
function boltFinish(){const box=$('torque-result'),row=selectedRow(D.tables.bolt),index=Number($('option').value);if(boltFlow.editing||!box.classList.contains('confirmed')||!boltValues(row).includes(index))return;boltFlow.link={mode:state.mode,size:row.id,option:String(index)};box.classList.add('result-shown');box.title='緑枠は結果表示を示すもので、規格適合を保証しません。';$('option').classList.remove('bolt-next');$('size').classList.remove('bolt-next');selectionReset($('torque'));boltHighlight();}
function boltHighlight(){document.querySelectorAll('.bolt-linked').forEach(n=>n.classList.remove('bolt-linked'));const link=boltFlow.link;if(!link||link.mode!==state.mode||state.listCategory!=='bolt')return;for(const row of $('rows').querySelectorAll('tr[data-size]'))if(row.dataset.size===link.size)for(const button of row.querySelectorAll('.quick-value'))if(button.dataset.option===link.option)button.classList.add('bolt-linked');}
function boltScroll(){const target=$('rows').querySelector('.bolt-linked');if(target){target.scrollIntoView({block:'center',behavior:'auto'});const inset=document.querySelector('header').getBoundingClientRect().height+target.closest('table').tHead.getBoundingClientRect().height+12;if(target.getBoundingClientRect().top<inset)window.scrollBy(0,target.getBoundingClientRect().top-inset);}}
for(const type of ['focusin','input','change','focusout'])$('identify').addEventListener(type,e=>{if(!['diameter','pitch'].includes(e.target.id))return;if(type==='focusout'&&boltFlow.measured){delete e.target.dataset.selection;return;}boltClear();boltFlow.measured=false;boltFlow.editing='';if(state.category==='bolt'){resultReset($('torque'));$('torque-result').replaceChildren(Object.assign(document.createElement('p'),{textContent:'外径・TPIを確認してください。'}));$('option').value='';}if(e.target.id==='diameter'){if(type==='focusin'||type==='input')boltFlow.diameter=false;else boltFlow.diameter=!!e.target.value;}boltMeasureNext();});
$('identify').addEventListener('submit',e=>{if(e.target.id!=='bolt-form')return;document.querySelectorAll('#candidate-results .result-shown').forEach(n=>{if(!boltValues(D.tables.bolt.rows.find(r=>r.id===n.querySelector('strong')?.textContent)).length)n.classList.remove('result-shown');});const candidates=boltMatches(D.matches(numeric($('diameter').value),numeric($('pitch').value),'tpi'));if(candidates.length===1&&boltValues(D.tables.bolt.rows.find(r=>r.id===candidates[0].id)).length){boltFlow.measured=true;boltFlow.editing='';selectTorque('bolt',candidates[0].id);boltMeasureNext();}});
for(const type of ['focusin','input','change','focusout'])$('torque').addEventListener(type,e=>{if(!['category','size','option'].includes(e.target.id))return;if(state.category!=='bolt'){boltClear();return;}if(type==='focusin'||type==='input'){boltClear();boltFlow.editing=e.target.id;resultReset($('torque'));$('torque-result').replaceChildren(Object.assign(document.createElement('p'),{textContent:'選択を確定してください。'}));if(e.target.id==='size')$('option').value='';boltPrepare();}else{boltFlow.editing='';renderTorque();if($('torque-result').classList.contains('confirmed'))resultShown($('torque'));}});
$('part-type').addEventListener('change',()=>{boltClear();if(state.category==='bolt'){resultReset($('torque'));$('torque-result').replaceChildren(Object.assign(document.createElement('p'),{textContent:'外径・TPIを確認してください。'}));}boltFlow.measured=false;boltFlow.diameter=false;boltMeasureNext();});
$('list-category').addEventListener('change',()=>{boltClear();if(state.category==='bolt')resultReset($('torque'));});
boltMeasureNext();
