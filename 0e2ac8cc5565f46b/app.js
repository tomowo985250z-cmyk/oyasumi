'use strict';
let D=FastenerData,G=FastenerGuide;
const $=id=>document.getElementById(id), fmt=(v,max=3)=>Number(v).toLocaleString('en-US',{maximumFractionDigits:max,useGrouping:false});
const state={mode:'airframe',category:'bolt',listCategory:'bolt',kind:'bolt'};
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const originalReferences=[...document.querySelectorAll('#bolt-identify>p:last-child,#part-guide>p:last-child')].map(n=>n.textContent);
const referenceNotice='参考値。個別の整備指定値を優先し、実作業時は適用する管理マニュアルを確認してください。';
function tableWarning(){$('reference-note').textContent=referenceNotice;}
function numeric(value){const s=String(value).trim().replace(/[０-９．]/g,c=>c==='．'?'.':String(c.charCodeAt(0)-0xff10));return /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s)?Number(s):NaN;}
function moveTop(){window.scrollTo({top:0,behavior:'auto'});}
function setTab(tab){for(const id of ['identify','torque','list'])$(id).hidden=id!==tab;document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));moveTop();}
function uniqueDiameters(c){return [...new Set(c.map(x=>x.mm))].map(mm=>{const r=c.find(x=>x.mm===mm);let size=r.id.slice(0,r.id.lastIndexOf('-'));if(['4','6','8','10'].includes(size))size='#'+size;return `${size}（${fmt(mm,4)} mm）`;});}
function boltMatches(rows){return state.mode==='engine'?rows.filter(r=>D.tables.bolt.rows.some(x=>x.id===r.id)||D.tables.lock.rows.some(x=>x.id===r.id)):rows;}
function numberChoices(select,values){const previous=select.value,confirmed=select.dataset.selection,available=[...new Set(values)].sort((a,b)=>a-b);fill(select,available.map(n=>[String(n),fmt(n,4)]),'未入力');select.options[0].disabled=false;select.value=available.some(n=>String(n)===previous)?previous:'';if(select.value&&confirmed)select.dataset.selection=confirmed;select.disabled=false;}
function threadChoices(kind){
 if(kind==='bolt')return boltMatches(D.threads);const config=G.kinds[kind],rows=D.tables[kind].rows;
 if(kind==='gasket')return rows.map(r=>({tpi:Number(r.id)}));if(config.spec)return rows.map(r=>({mm:r.referenceMM,tpi:r.tpi}));
 const ids=new Set(rows.map(r=>state.mode==='engine'?r.id:kind==='hose'?r.label.split('／')[2]?.trim():['jam','pitot'].includes(kind)?r.label.split('／')[1]?.trim():r.threadId||r.id));return D.threads.filter(r=>ids.has(r.id));
}
function threadWheels(diameterId,pitchId,rows){const diameter=diameterId&&$(diameterId),pitch=$(pitchId),mm=diameter?.value,tpi=pitch.value;if(diameter)numberChoices(diameter,rows.filter(r=>!tpi||r.tpi===Number(tpi)).map(r=>r.mm));numberChoices(pitch,rows.filter(r=>!mm||r.mm===Number(mm)).map(r=>r.tpi));}
function guidePitchChoices(){const config=G.kinds[state.kind];if(state.kind!=='pitot'&&$('guide-pitch'))threadWheels(state.kind==='gasket'||config.spec?null:config.thread?'guide-thread-mm':'guide-mm','guide-pitch',threadChoices(state.kind));}
function diameterHint(){const raw=$('diameter').value, n=numeric(raw), c=boltMatches(D.candidates(n));threadWheels('diameter','pitch',threadChoices('bolt'));$('dia-hint').textContent=!raw?'測定値から掲載サイズの候補を検索します。':!Number.isFinite(n)||n<=0?'正の数値を入力してください。':c.length?'外径候補：'+uniqueDiameters(c).join(' ／ '):'掲載サイズに該当する候補がありません。';return c;}
function clearBolt(){$('candidate-results').replaceChildren();$('bolt-status').textContent='';}
function pitchHint(){const mm=numeric($('diameter').value),c=boltMatches(D.candidates(mm)),raw=$('pitch').value,n=numeric(raw),available=[...new Set(c.map(x=>x.tpi))].sort((a,b)=>a-b);if(raw&&(!Number.isFinite(n)||n<=0||!Number.isInteger(n))){$('pitch-hint').textContent='正しい山数（TPI）を入力してください。';return;}const matched=boltMatches(D.matches(mm,n,'tpi'));$('pitch-hint').textContent=raw?(matched.length?`${matched.length} 件の識別候補`:'一致候補なし。測定値を再確認してください。'):available.length?'掲載候補：'+available.join(' ／ ')+' TPI':'外径を入力すると候補の山数を確認できます。';}
$('diameter').addEventListener('input',()=>{clearBolt();diameterHint();pitchHint();});
$('pitch').addEventListener('input',()=>{clearBolt();diameterHint();pitchHint();});
$('bolt-form').addEventListener('submit',e=>{e.preventDefault();clearBolt();const mm=numeric($('diameter').value),n=numeric($('pitch').value);diameterHint();pitchHint();if(!Number.isFinite(mm)||mm<=0){$('dia-hint').textContent='正の測定値を入力してください。';$('bolt-status').textContent='外径を正の数値で入力してください。';return;}if(!Number.isFinite(n)||n<=0||!Number.isInteger(n)){$('bolt-status').textContent='正しい山数（TPI）を入力してください。';return;}if(D.tables.bolt.registration==='unverified'){$('bolt-status').textContent=D.notice;return;}const c=boltMatches(D.matches(mm,n,'tpi'));const box=$('candidate-results');if(!c.length){box.innerHTML='<p class="error">該当候補なし。再測定してください。</p>';return;}for(const r of c){const item=document.createElement('div');item.className='candidate';item.innerHTML=`<strong>${esc(r.id)}</strong><div>${esc(r.series)}（掲載表区分）</div><div class="measure">呼び外径 ${fmt(r.mm,4)} mm ／ ${r.tpi} TPI<br>ピッチ ${fmt(25.4/r.tpi,4)} mm</div>`;const bolt=D.tables.bolt.rows.some(x=>x.id===r.id),lock=D.tables.lock.rows.find(x=>(x.threadId||x.id)===r.id&&!x.blocked);if(bolt){const b=document.createElement('button');b.className='primary';b.textContent='標準トルクへ';b.onclick=()=>selectTorque('bolt',r.id);item.append(b);}if(lock){const b=document.createElement('button');b.className='secondary';b.textContent='再使用ナットの確認値へ';b.onclick=()=>selectTorque('lock',lock.id);item.append(b);}box.append(item);}});
function fill(select,entries,placeholder){delete select.dataset.selection;select.replaceChildren();if(placeholder){const o=new Option(placeholder,'');o.disabled=true;select.add(o);}for(const [value,label,disabled] of entries){const o=new Option(label,value);o.disabled=!!disabled;select.add(o);}select.selectedIndex=0;}
// Display-only male NPT reference dimensions; source review is retained separately.

function sizeLabel(kind,row){
 const parts=row.label.split('／').map(s=>s.trim()),dimension=(name,inches,mm)=>`${name} ${inches} in（${fmt(mm,4)} mm）`,fraction=s=>{const m=s?.match(/^\d+(?:\/\d+)?$/);if(!m)return null;const [a,b=1]=m[0].split('/').map(Number);return a/b;};
 if(kind==='plug'){const ref=D.nptOD[row.id];return row.label+(ref?` ／ 参考ねじ外径 ${ref[0]} in（${ref[1]} mm）`:'');}
 if(kind==='gasket')return row.label;
 if(kind==='tube'&&state.mode==='engine')return row.label+'（'+fmt(row.od*25.4,4)+' mm）';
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
  if(kind==='tube')return [state.mode==='engine'?row.od*25.4:fraction(row.label.split('／')[1]),0];
  const id=kind==='hose'?row.label.split('／')[2]?.trim():state.mode==='airframe'&&['jam','pitot'].includes(kind)?row.label.split('／')[1]?.trim():row.threadId||row.id,t=D.threads.find(r=>r.id===id);
  return [kind==='pitot'?fraction(row.id):t?.mm??Infinity,t?.tpi??Infinity];
 };return D.tables[kind].rows.slice().sort((a,b)=>{const x=measure(a),y=measure(b);return x[0]-y[0]||x[1]-y[1];});
}
function orderedConditions(table){const rank=s=>/最大/.test(s)?50:/最小/.test(s)?40:/鋼/.test(s)?30:/銅|せん断|セルフロッキング/.test(s)?20:10;return table.options.map((label,index)=>[String(index),label]).sort((a,b)=>rank(a[1])-rank(b[1]));}
function fillCategories(){const cats=orderedEntries(D.tables).map(([id,t])=>[id,t.name]);fill($('category'),cats);fill($('list-category'),cats);}fillCategories();
function category(id,selected=''){state.category=id;const t=D.tables[id];$('category').value=id;$('size-label').textContent=id==='hose'?'継手サイズ・ねじ寸法':t.field;fill($('size'),orderedRows(id).map(r=>[r.id,sizeLabel(id,r),r.blocked]),t.registration==='unverified'?'未登録':'選択してください');$('size').disabled=t.registration==='unverified';if(t.rows.some(r=>r.id===selected))$('size').value=selected;$('option-box').hidden=t.options.length===1||t.kind==='reused';$('option-label').textContent=t.option||'条件';fill($('option'),orderedConditions(t),t.options.length>1?'選択してください':null);$('table-note').innerHTML=esc(tableNote(id))+(id==='plug'?'<p>NPT参考外径：第4〜5完全ねじ山の識別目安。呼び径・検査公差ではありません。</p>':'');$('table-note').hidden=!$('table-note').textContent.trim();renderTorque();}
function selectedRow(t){return t.rows.find(r=>r.id===$('size').value&&!r.blocked);}
function range(v,factor=1){return v.slice(0,2).map(x=>fmt(x*factor)).join('–');}
function titleFor(t,option){if(t.kind==='reused')return t.options[option];return t.kind==='angle'?'指定締付角度':t.kind==='minimum'?t.options[0]:t.table==='2-5'?'取付推奨締付トルク':'締付トルク範囲';}
function renderTorque(){tableWarning('torque',D.tables[state.category]);const t=D.tables[state.category];sizeDetail('size','size-detail',state.category);const r=selectedRow(t),option=$('option').value,box=$('torque-result'),held=t.rows.find(row=>row.id===$('size').value&&row.blocked);box.classList.remove('confirmed','result-shown');if(t.registration==='unverified'){box.innerHTML='<p class="error hint">'+esc(D.notice)+'</p>';return;}if(held){box.innerHTML=`<p class="error">${esc(held.label)}：現行資料との照合保留。数値は表示しません。</p>`;return;}if(t.kind==='reused'){if(!r){box.innerHTML='<p>サイズを選択してください。</p>';return;}box.classList.add('confirmed');const v=[r.values[1][0],r.values[2][0]];box.innerHTML=`<div class="result-title">回転抵抗（締付・取外し）最小～最大</div><div class="value">${range(v)} <small>in-lb</small></div><div class="converted">${Object.entries(D.factors).filter(([u])=>u!=='in-lb').map(([u,f])=>`<span>約 ${range(v,f)} ${u}</span>`).join('')}</div><div class="limit">着座トルク（±10%）<br><strong>${fmt(r.values[0][0])}</strong> in-lb</div>`;return;}if(!r||option===''){box.innerHTML=t.rows.every(row=>row.blocked)?'<p class="error">現行資料との照合保留。数値は表示しません。</p>':'<p>サイズと適用条件を選択してください。</p>';return;}const index=Number(option),v=r.values[index];if(!v){box.innerHTML='<p class="error hint">この条件の数値は未登録です。</p>';return;}const angle=t.kind==='angle',single=t.kind!=='range',val=single?fmt(v[0]):range(v);box.classList.add('confirmed');box.innerHTML=`<div class="result-title">${titleFor(t,index)}</div><div class="value">${val} <small>${angle?'°':state.mode==='engine'?r.unit:'in-lb'}</small></div>`;if(!angle&&state.mode!=='engine'){const converted=Object.entries(D.factors).filter(([u])=>u!=='in-lb').map(([u,f])=>`<span>約 ${single?fmt(v[0]*f):range(v,f)} ${u}</span>`).join('');box.insertAdjacentHTML('beforeend',`<div class="converted">${converted}</div>`);}if(v.length>2)box.insertAdjacentHTML('beforeend',`<div class="limit">許容最大値（目標値ではない）<br><strong>${fmt(v[2])}</strong> in-lb</div>`);if(r.estimate&&index===1)box.insertAdjacentHTML('beforeend','<div class="estimate">※ 表の推定対応値。現行資料を確認。</div>');}
function selectTorque(id,size='',option=''){category(id,size);if(option!==''&&D.tables[id].options[Number(option)])$('option').value=option;renderTorque();resultShown($('torque'));setTab('torque');}
$('category').onchange=()=>category($('category').value);$('size').onchange=renderTorque;$('option').onchange=renderTorque;
function renderList(id){tableWarning('list',D.tables[id]);state.listCategory=id;$('list-category').value=id;const t=D.tables[id];$('list-note').innerHTML=esc(tableNote(id))+`<div class="source">${t.registration==='unverified'?'単位・適用条件：未登録':t.kind==='angle'?'単位：°':state.mode==='engine'?'単位：'+[...new Set(t.rows.map(r=>r.unit))].join(' / '):'単位：in-lb'}</div>`;const out=$('rows');out.replaceChildren();if(t.registration==='unverified'){const p=document.createElement('p');p.className='panel error hint';p.textContent=D.notice;out.append(p);return;}for(const r of orderedRows(id)){const card=document.createElement('div');card.className='list-row';const h=document.createElement('h3');h.textContent=sizeLabel(id,r);card.append(h);if(r.blocked){const p=document.createElement('p');p.className='error';p.textContent='照合保留：数値は未登録';card.append(p);}else if(t.kind==='reused'){const b=document.createElement('button');b.className='item reused';const left=document.createElement('span');left.textContent='回転抵抗 最小～最大';const seating=document.createElement('small');seating.textContent=`着座 ${fmt(r.values[0][0])} in-lb（±10%）`;left.append(seating);const val=document.createElement('strong');val.textContent=range([r.values[1][0],r.values[2][0]])+' in-lb';b.append(left,val);b.onclick=()=>selectTorque(id,r.id);card.append(b);}else orderedConditions(t).forEach(([index])=>{const i=Number(index),v=r.values[i];if(!v)return;const b=document.createElement('button');b.className='item';const left=document.createElement('span');left.textContent=t.options[i];if(v.length>2){const max=document.createElement('small');max.textContent='許容最大 '+fmt(v[2])+'（目標値ではない）';left.append(max);}const val=document.createElement('strong');val.textContent=(t.kind==='range'?range(v):fmt(v[0]))+(r.estimate&&i===1?' ※':'')+(state.mode==='engine'?' '+r.unit:'');b.append(left,val);b.onclick=()=>selectTorque(id,r.id,String(i));card.append(b);});out.append(card);}}
$('list-category').onchange=()=>renderList($('list-category').value);$('open-list').onclick=()=>{renderList(state.category);setTab('list');};document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>setTab(b.dataset.tab));category('bolt');renderList('bolt');
const diameterNote='<div class="hint diameter-note">測定値に最も近い外径を選択</div>';
const guideField=(id,label,unit='mm')=>`<div><label for="${id}">${esc(label)}</label><div class="entry"><input id="${id}" type="text" inputmode="decimal" autocomplete="off" placeholder="未入力"><span>${unit}</span></div>${unit==='mm'&&!G.kinds[state.kind]?.spec?diameterNote:''}</div>`;
const guideSelect=(id,label,unit='mm')=>`<div><label for="${id}">${esc(label)}</label><div class="entry"><select id="${id}"><option value="">未入力</option></select><span>${unit}</span></div>${unit==='mm'?diameterNote:''}</div>`;
function clearGuide(){$('guide-results').replaceChildren();$('guide-status').textContent='';sizeDetail('guide-size','guide-size-detail',state.kind);}
function chooseKind(kind){
 
 if(state.kind!==kind){$('diameter').value='';$('pitch').value='';clearBolt();pitchHint();diameterHint();}state.kind=kind;const config=G.kinds[kind];$('bolt-identify').hidden=kind!=='bolt';$('part-guide').hidden=kind==='bolt';clearGuide();$('guide-diagram').replaceChildren();$('bolt-diagram').replaceChildren();$('bolt-pitch-diagram').replaceChildren();if(kind==='bolt'){$('bolt-diagram').innerHTML=G.diagram('bolt');$('bolt-pitch-diagram').innerHTML=G.pitchDiagram();return;}
 $('part-guide').lastElementChild.textContent=config.spec?'TPIによる候補です。規格・テーパー・部品番号・適用条件を資料と照合してください。外径は補助情報です。':state.mode==='engine'?'図は測定箇所の形状例です。':originalReferences[1];$('guide-title').textContent=config.title;$('guide-text').textContent=kind==='hose'?config.guide.replace('測れない場合のみ補助入力を使用します。',''):config.guide;$('guide-diagram').innerHTML=G.diagram(kind);let html='';
 if(config.measure)html+=(config.pitch&&!config.thread&&!config.spec?guideSelect:guideField)('guide-mm',config.measure+'（mm）');
 if(config.thread)html+=guideSelect('guide-thread-mm','継手のねじ外径（mm）');
 if(config.pitch)html+=guideSelect('guide-pitch','ねじ山数（TPI）','TPI');
 if(config.size&&kind!=='hose')html+=`<label for="guide-size">ねじ寸法（刻印・図面の表示）</label><select id="guide-size"></select><div id="guide-size-detail" class="hint" hidden></div>`;
 if(config.spec)html+='<label for="guide-standard">ねじ規格の照合</label><select id="guide-standard"><option value="">確認してください</option><option value="NPT">資料・刻印でNPTを確認</option><option value="other">他規格・不明</option></select><label for="guide-taper">テーパーの照合</label><select id="guide-taper"><option value="">確認してください</option><option value="confirmed">資料・実物でテーパーを確認</option><option value="unknown">平行ねじ・不明</option></select>';
 $('guide-fields').innerHTML=html;if(kind==='pitot'){const row=D.tables.pitot.rows[0],thread=D.threads.find(t=>t.id===row.label.split('／')[1].trim()),[inches,divisor=1]=row.id.split('/').map(Number);for(const [id,value]of [['guide-mm',inches/divisor*25.4],['guide-thread-mm',thread.mm],['guide-pitch',thread.tpi]]){const input=document.createElement('input');input.id=id;input.type='text';input.readOnly=true;input.value=fmt(value,4);$(id).replaceWith(input);}$('guide-fields').querySelectorAll('.diameter-note').forEach(n=>n.remove());const note=document.createElement('p');note.id='guide-fixed-note';note.className='hint';note.textContent='実測値と一致することを確認';$('guide-fields').append(note);}if(config.size&&kind!=='hose')fill($('guide-size'),orderedRows(kind).map(r=>[r.id,sizeLabel(kind,r)]),'選択してください');guidePitchChoices();
}
fill($('part-type'),orderedEntries(G.kinds).map(([id,c])=>[id,c.name]));$('part-type').onchange=()=>chooseKind($('part-type').value);
const updateGuide=e=>{guidePitchChoices();clearGuide();};$('guide-form').addEventListener('input',updateGuide);$('guide-form').addEventListener('change',updateGuide);
$('guide-form').addEventListener('submit',e=>{
 e.preventDefault();clearGuide();const config=G.kinds[state.kind],read=id=>numeric($(id)?.value||''),input={mm:read('guide-mm'),threadMM:read('guide-thread-mm'),pitch:read('guide-pitch'),mode:'tpi',size:$('guide-size')?.value||'',standard:$('guide-standard')?.value||'',taper:$('guide-taper')?.value||''};
 const invalid=['guide-mm','guide-thread-mm','guide-pitch'].filter(id=>!config.spec||id!=='guide-mm').some(id=>$(id)?.value.trim()&&(!Number.isFinite(read(id))||read(id)<=0));
 if(invalid||(config.measure&&!config.spec&&!Number.isFinite(input.mm))||(config.thread&&!Number.isFinite(input.threadMM))||(config.pitch&&(!Number.isFinite(input.pitch)||(state.kind!=='plug'&&!Number.isInteger(input.pitch))))){$('guide-status').textContent='測定値を正の数値で入力してください。TPIを確認してください（NPTは11.5にも対応）。';return;}
 if(config.spec&&(input.standard!=='NPT'||input.taper!=='confirmed')){$('guide-status').textContent='ねじ寸法・NPT規格・テーパーを資料で確認してください。不明な規格は推定しません。';return;}
 if(D.tables[state.kind].registration==='unverified'){$('guide-status').textContent=D.notice;return;}const candidates=G.matches(state.kind,input);$('guide-status').textContent=candidates.length?`${candidates.length} 件の掲載候補。${candidates.length>1?'複数候補から選択してください。自動確定しません。':'適用条件を確認してください。'}`:'掲載候補なし。寸法・規格・測定箇所を再確認してください。';
 for(const row of candidates){const card=document.createElement('div');card.className='candidate';const title=document.createElement('strong');title.textContent=state.kind==='hose'?sizeLabel('hose',row):row.label;const note=document.createElement('p');note.className=row.blocked?'error':'hint';note.textContent=row.blocked?'照合保留：トルク値は表示しません。':tableNote(state.kind);const button=document.createElement('button');button.className='primary';button.textContent=row.blocked?'照合保留の内容へ':state.kind==='lock'?(state.mode==='engine'?'最小ドラグトルクへ':'着座トルク・回転抵抗へ'):state.kind==='gasket'?'締付角度・適用条件へ':'標準トルク・適用条件へ';const kind=state.kind;button.onclick=()=>selectTorque(kind,row.id);card.append(title,note,button);$('guide-results').append(card);}
});
chooseKind('bolt');diameterHint();pitchHint();
$('bolt-diagram').innerHTML=G.diagram('bolt');$('bolt-pitch-diagram').innerHTML=G.pitchDiagram();

function setMode(mode){
 if(!['airframe','engine'].includes(mode)||mode===state.mode)return;
 document.querySelectorAll('#identify,#torque').forEach(section=>{selectionReset(section);resultReset(section);});state.mode=mode;D=mode==='engine'?EngineFastenerData:FastenerData;G=mode==='engine'?EngineFastenerGuide:FastenerGuide;
 const title='ボルト・標準トルク（'+(mode==='engine'?'ENG':'機体')+'）';document.title=title;$('app-title').textContent=title;
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
 $('reference-note').hidden=mode==='engine';$('engine-notice').hidden=mode!=='engine';if(mode==='engine')$('engine-notice').textContent=D.notice;
 document.querySelectorAll('#bolt-identify>p:last-child,#part-guide>p:last-child').forEach((n,i)=>n.textContent=mode==='engine'?'図は測定箇所の形状例です。':originalReferences[i]);
 $('diameter').value='';$('pitch').value='';clearBolt();$('guide-fields').replaceChildren();clearGuide();
 fillCategories();category('bolt');renderList('bolt');fill($('part-type'),orderedEntries(G.kinds).map(([id,c])=>[id,c.name]));chooseKind('bolt');diameterHint();pitchHint();moveTop();
}
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(b.dataset.mode));
// Horizontal gestures only; native vertical scrolling and form controls keep their behavior.
let swipe=null;
document.querySelector('main').addEventListener('touchstart',e=>{swipe=null;if(e.touches.length!==1||e.target.closest('input,select,button,a,textarea,label'))return;const t=e.touches[0];swipe={x:t.clientX,y:t.clientY,time:Date.now(),maxY:0};},{passive:true});
document.querySelector('main').addEventListener('touchmove',e=>{if(!swipe)return;if(e.touches.length!==1){swipe=null;return;}swipe.maxY=Math.max(swipe.maxY,Math.abs(e.touches[0].clientY-swipe.y));},{passive:true});
document.querySelector('main').addEventListener('touchcancel',()=>{swipe=null;},{passive:true});
document.querySelector('main').addEventListener('touchend',e=>{const start=swipe;swipe=null;if(!start||!e.changedTouches.length||e.touches.length)return;const t=e.changedTouches[0],dx=t.clientX-start.x,dy=Math.max(start.maxY,Math.abs(t.clientY-start.y));if(Date.now()-start.time<900&&Math.abs(dx)>65&&Math.abs(dx)>dy*1.8)setMode(dx>0?'engine':'airframe');},{passive:true});

function theme(t){if(t==='auto')document.documentElement.removeAttribute('data-theme');else document.documentElement.dataset.theme=t;$('theme').value=t;try{localStorage.setItem('oyasumi.0e2ac8cc5565f46b.theme',t);}catch{}}
try{const t=localStorage.getItem('oyasumi.0e2ac8cc5565f46b.theme');if(['auto','light','dark'].includes(t))theme(t);}catch{}$('theme').onchange=()=>theme($('theme').value);
if('serviceWorker'in navigator)window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{}));

// Border colors describe interaction and result display, never specification suitability.
const selectionScope='#identify,#torque',selectionControl='select,input:not([readonly]):not([type=hidden])';
function selectionReset(section){section.querySelectorAll('[data-selection]').forEach(n=>delete n.dataset.selection);}
function resultReset(section){section.querySelectorAll('.confirmed,.result-shown').forEach(n=>n.classList.remove('confirmed','result-shown'));}
function resultShown(section){const results=section.querySelectorAll('.candidate,#torque-result.confirmed');if(!results.length)return;selectionReset(section);results.forEach(n=>{n.classList.add('result-shown');n.title='緑枠は結果表示を示すもので、規格適合を保証しません。';});}
for(const section of document.querySelectorAll(selectionScope)){
 for(const type of ['focusin','input','change','focusout'])section.addEventListener(type,e=>{
  const control=e.target;if(!control.matches(selectionControl)||control.disabled)return;
  if(type==='focusout'&&section.querySelector('.result-shown')){delete control.dataset.selection;return;}
  if(type!=='focusout'&&!(type==='change'&&section.id==='torque'))resultReset(section);
  if(type==='focusin'||type==='input')control.dataset.selection='editing';
  else if(control.value)control.dataset.selection='committed';else delete control.dataset.selection;
  section.querySelectorAll('[data-selection]').forEach(n=>{if(!n.value&&!(n===control&&type==='focusin'))delete n.dataset.selection;});
  if(type==='change'&&section.id==='torque')resultShown(section);
 });
 section.addEventListener('submit',()=>resultShown(section));
}
