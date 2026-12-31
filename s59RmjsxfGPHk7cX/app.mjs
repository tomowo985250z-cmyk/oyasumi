import {ERAS,pad,localToday,daysInMonth,validDate,eraDate,eraYear,westernYear,age,countedAge,birthYears,zodiac,education,celebrations,unlucky,elapsed} from './core.mjs';
const $=id=>document.getElementById(id),KEY='oyasumi.s59RmjsxfGPHk7cX.v1',today=localToday(),currentYear=+today.slice(0,4);
let prefs={theme:'auto',size:'normal',zodiac:false},family=[],mode='western',conversionYear=currentYear,conversionEra='令和',conversionNumber=currentYear-2018,conversionAge=30,dialogScroll=0;
try{const data=JSON.parse(localStorage.getItem(KEY)||'{}');if(data&&typeof data==='object'){if(['auto','light','dark'].includes(data.theme))prefs.theme=data.theme;if(['normal','large','largest'].includes(data.size))prefs.size=data.size;prefs.zodiac=data.zodiac===true;if(Array.isArray(data.family))family=data.family.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&p.name.length<=40&&validDate(p.birth));}}catch{}
function persist(){try{localStorage.setItem(KEY,JSON.stringify({...prefs,family}));$('storage-status').textContent='';}catch{$('storage-status').textContent='端末に保存できませんでした。空き容量・ブラウザー設定を確認してください。';}}
function applyPrefs(){if(prefs.theme==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=prefs.theme;document.documentElement.dataset.size=prefs.size;$('theme').value=prefs.theme;$('font-size').value=prefs.size;$('zodiac').checked=prefs.zodiac;}
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
function element(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function wheel(values,value,label,onChange){
 const field=element('div',undefined,'wheel-field'),caption=element('span',label),scroller=element('div',undefined,'wheel');scroller.tabIndex=0;scroller.setAttribute('role','listbox');scroller.setAttribute('aria-label',label);let selected=value,items=values,buttons=[];
 function paint(){buttons.forEach((n,i)=>n.setAttribute('aria-selected',String(items[i]===selected)));}
 function populate(next,val){items=next;selected=items.includes(val)?val:items[0];buttons=items.map((v,i)=>{const b=element('button',String(v));b.type='button';b.tabIndex=-1;b.setAttribute('role','option');b.addEventListener('click',()=>scroller.scrollTo({top:i*42,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'}));return b;});scroller.replaceChildren(...buttons);paint();scroller.scrollTop=items.indexOf(selected)*42;}
 populate(values,value);scroller.addEventListener('scroll',()=>{if(!visible||!scroller.clientHeight)return;const v=items[Math.max(0,Math.min(items.length-1,Math.round(scroller.scrollTop/42)))];if(v!==selected){selected=v;paint();onChange(v);}}, {passive:true});
 scroller.addEventListener('keydown',e=>{const index=items.indexOf(selected),next=e.key==='ArrowDown'?index+1:e.key==='ArrowUp'?index-1:e.key==='Home'?0:e.key==='End'?items.length-1:null;if(next===null)return;e.preventDefault();scroller.scrollTop=Math.max(0,Math.min(items.length-1,next))*42;});
 let visible=false;new ResizeObserver(()=>{const shown=scroller.clientHeight>0;if(shown&&!visible)scroller.scrollTop=items.indexOf(selected)*42;visible=shown;}).observe(scroller);
 field.append(caption,scroller);return {node:field,get:()=>selected,set:v=>populate(items,v),replace:populate};
}
function dateWheels(id,initial,onChange){
 let [y,m,d]=initial.split('-').map(Number);const holder=$(id);let yw,mw,dw;
 const changed=()=>{const max=daysInMonth(y,m);if(d>max)d=max;dw.replace(range(1,max),d);onChange();};
 yw=wheel(range(1873,2199),y,'年',v=>{y=v;changed();});mw=wheel(range(1,12),m,'月',v=>{m=v;changed();});dw=wheel(range(1,daysInMonth(y,m)),d,'日',v=>{d=v;onChange();});holder.append(yw.node,mw.node,dw.node);
 return {get:()=>`${y}-${pad(m)}-${pad(d)}`,set:s=>{[y,m,d]=s.split('-').map(Number);yw.set(y);mw.set(m);dw.replace(range(1,daysInMonth(y,m)),d);onChange();}};
}
function renderTable(){
 $('year-rows').replaceChildren(...range(1868,Math.min(2199,currentYear+20)).map(y=>{const tr=element('tr');tr.id='year-'+y;if(y===currentYear){tr.className='this-year';tr.setAttribute('aria-current','date');}const western=element('td',String(y)),japanese=element('td',eraYear(y));if(prefs.zodiac)japanese.append(element('small',zodiac(y)+'年'));tr.append(western,japanese,element('td',y>currentYear?'―':String(currentYear-y)));return tr;}));
}
function jump(y){const row=$('year-'+y),scroll=$('year-scroll');if(row)scroll.scrollTop+=row.getBoundingClientRect().top-scroll.getBoundingClientRect().top-scroll.querySelector('thead').offsetHeight-1;}
for(const e of ERAS){const b=element('button',e.name);b.addEventListener('click',()=>jump(e.year));$('era-jumps').append(b);}$('jump-now').addEventListener('click',()=>jump(currentYear));
function conversion(){
 const holder=$('convert-controls');holder.replaceChildren();const out=$('convert-result');
 function render(){out.replaceChildren();if(mode==='age'){const years=birthYears(conversionAge,today);out.append(element('strong',conversionAge+'歳'),...years.map(y=>element('div',`${y}年 · ${eraYear(y)}`)));$('convert-note').textContent='満年齢から求める生年は誕生日により異なります。正確な満年齢は年齢画面で計算できます。';}else{const y=mode==='western'?conversionYear:westernYear(conversionEra,conversionNumber);out.append(element('strong',y?`${y}年`:'―'),element('div',y?eraYear(y):'この元号年は存在しません'),element('div',y&&y<=currentYear?`今年 ${currentYear-y}歳`:'年齢 ―'));$('convert-note').textContent='年齢は今年迎える年齢。改元年は両元号を表示。未来の年齢は「―」。';}}
 if(mode==='western'){holder.append(wheel(range(1868,2199),conversionYear,'西暦',v=>{conversionYear=v;render();}).node);}
 if(mode==='era'){
  const grid=element('div',undefined,'convert-grid'),select=element('select');select.setAttribute('aria-label','元号');ERAS.forEach(e=>select.append(new Option(e.name,e.name)));select.value=conversionEra;
  const makeNumbers=()=>{const e=ERAS.find(e=>e.name===conversionEra);return range(1,+e.end.slice(0,4)-e.year+1);};let nums=makeNumbers();conversionNumber=Math.min(conversionNumber,nums.at(-1));const w=wheel(nums,conversionNumber,'元号年（1＝元年）',v=>{conversionNumber=v;render();});select.addEventListener('change',()=>{conversionEra=select.value;nums=makeNumbers();conversionNumber=Math.min(conversionNumber,nums.at(-1));w.replace(nums,conversionNumber);render();});grid.append(select,w.node);holder.append(grid);
 }
 if(mode==='age')holder.append(wheel(range(0,Math.max(0,currentYear-1873)),conversionAge,'満年齢',v=>{conversionAge=v;render();}).node);render();
}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));conversion();}));
let birth,at;
function rows(id,values){$(id).replaceChildren(...values.map(([a,b,active])=>{const n=element('div');if(active)n.className='result';n.append(element('span',a),element('strong',b));return n;}));}
function renderAge(){
 if(!birth||!at)return;const b=birth.get(),date=at.get(),a=age(b,date),school=education(b,date),counted=countedAge(b,date);
 $('full-age').textContent=a===null?'―':`満 ${a} 歳`;$('birth-era').textContent=eraDate(b);$('school-grade').textContent=school.grade;
 rows('school-years',school.events.map(([name,y,m])=>[name,`${eraYear(y)}\n${y}年${m}月`]));
 const passed=elapsed(b,date);$('elapsed').textContent=passed?`${passed.years}年 / ${passed.days.toLocaleString('ja-JP')}日`:'―';
 rows('celebrations',celebrations(b,date).map(e=>[e.name,`${e.year}年（数え${e.age}歳）`,e.current]));
 rows('unlucky',unlucky(b,date,$('yak-sex').value).map(e=>[`${e.age}歳${e.state?' · '+e.state:''}`,`${e.year}年`,!!e.state]));
 if(counted===null){$('celebrations').textContent='―';$('unlucky').textContent='―';}
 renderFamily();
}
function renderFamily(){
 $('family-list').replaceChildren(...family.map(p=>{const n=element('div',undefined,'family'),load=element('button',p.name,'person'),a=age(p.birth,at.get());load.append(element('small',`${eraDate(p.birth)} · ${a===null?'―':a+'歳'}`));load.addEventListener('click',()=>{birth.set(p.birth);$('family-name').value=p.name;});const del=element('button','削除','delete');del.setAttribute('aria-label',p.name+'を削除');del.addEventListener('click',()=>{if(!confirm(`${p.name}の家族登録を削除しますか？`))return;family=family.filter(x=>x.id!==p.id);persist();renderFamily();});n.append(load,del);return n;}));
}
birth=dateWheels('birth-wheel','1990-01-01',renderAge);at=dateWheels('at-wheel',today,renderAge);
function todayAction(){at.set(localToday());}$('age-today').addEventListener('click',todayAction);$('yak-sex').addEventListener('change',renderAge);
$('family-save').addEventListener('click',()=>{const name=$('family-name').value.trim();if(!name){$('storage-status').textContent='名前を入力してください。';return;}const existing=family.find(p=>p.name===name);if(existing){existing.birth=birth.get();}else family.push({id:crypto.randomUUID(),name,birth:birth.get()});persist();renderFamily();});
ERAS.forEach(e=>$('equiv-era').append(new Option(e.name,e.name)));$('equiv-era').value='平成';let equivYear=38;
function equiv(){const e=ERAS.find(e=>e.name===$('equiv-era').value),year=e.year+equivYear-1;const n=$('equiv-result');n.textContent=year<=2199?`${e.name}${equivYear}年相当 ＝ ${year}年\n${eraYear(year)}`:'表示範囲外';}
$('equiv-wheel').append(wheel(range(1,200),equivYear,'元号年',v=>{equivYear=v;equiv();}).node);$('equiv-era').addEventListener('change',equiv);
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!==b.dataset.tab);document.querySelectorAll('[data-tab]').forEach(n=>{if(n===b)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});window.scrollTo(0,0);if(b.dataset.tab==='convert')conversion();}));
$('settings-open').addEventListener('click',()=>{if($('settings').open)return;dialogScroll=scrollY;document.body.style.setProperty('--scroll-top',`${-dialogScroll}px`);document.body.classList.add('settings-open');$('settings').showModal();});
$('settings-close').addEventListener('click',()=>$('settings').close());$('settings').addEventListener('close',()=>{document.body.classList.remove('settings-open');document.body.style.removeProperty('--scroll-top');scrollTo(0,dialogScroll);});
for(const [id,key] of [['theme','theme'],['font-size','size'],['zodiac','zodiac']])$(id).addEventListener('change',()=>{prefs[key]=id==='zodiac'?$(id).checked:$(id).value;applyPrefs();persist();if(id==='zodiac')renderTable();});
applyPrefs();renderTable();renderAge();equiv();requestAnimationFrame(()=>jump(currentYear));
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
