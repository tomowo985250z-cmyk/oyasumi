import {ERAS,pad,localToday,daysInMonth,validDate,eraDate,eraYear,westernYear,westernDate,age,countedAge,birthYears,zodiac,education,celebrations,unlucky,period,nextBirthday,eraMonth,dateInfo,recognizeDate,birthdayStatus} from './core.mjs?v=4';
const $=id=>document.getElementById(id),KEY='oyasumi.s59RmjsxfGPHk7cX.v1',today=localToday(),currentYear=+today.slice(0,4);
let prefs={theme:'auto',size:'normal',zodiac:false,startTab:'table'},family=[],mode='western',conversionYear=currentYear,conversionEra='令和',conversionNumber=currentYear-2018,conversionAge=30,dialogScroll=0;
let conversionRange='year',conversionDate=today,periodStart,periodEnd,familyBirth,familyDay=localToday();
$('family-top').append($('family-list'));
try{const data=JSON.parse(localStorage.getItem(KEY)||'{}');if(data&&typeof data==='object'){if(['auto','light','dark'].includes(data.theme))prefs.theme=data.theme;if(['normal','large','largest'].includes(data.size))prefs.size=data.size;prefs.zodiac=data.zodiac===true;if(['table','convert','age','family','other'].includes(data.startTab))prefs.startTab=data.startTab;if(Array.isArray(data.family))family=data.family.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&p.name.length<=40&&validDate(p.birth));}}catch{}
function persist(){try{localStorage.setItem(KEY,JSON.stringify({...prefs,family}));$('storage-status').textContent='';}catch{$('storage-status').textContent='端末に保存できませんでした。空き容量・ブラウザー設定を確認してください。';}}
function applyPrefs(){if(prefs.theme==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=prefs.theme;document.documentElement.dataset.size=prefs.size;$('theme').value=prefs.theme;$('font-size').value=prefs.size;$('zodiac').checked=prefs.zodiac;$('start-tab').value=prefs.startTab;}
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
function selectEra(name){$('era-jumps').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===name)));}
for(const e of ERAS){const b=element('button',e.name);b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>{jump(e.year);selectEra(e.name);});$('era-jumps').append(b);}$('jump-now').textContent=`今年 ${currentYear}`;$('jump-now').addEventListener('click',()=>{jump(currentYear);selectEra(ERAS.at(-1).name);});
$('year-scroll').addEventListener('scroll',()=>{const top=$('year-scroll').getBoundingClientRect().top+$('year-scroll').querySelector('thead').offsetHeight+1,row=[...$('year-rows').children].find(n=>n.getBoundingClientRect().bottom>top+1);if(row){const y=+row.id.slice(5);selectEra([...ERAS].reverse().find(e=>y>=e.year).name);}},{passive:true});
function dateConversion(holder){
 const out=$('convert-result'),monthOnly=conversionRange==='month';
 function show(value){out.replaceChildren();$('copy-result').disabled=!value;$('copy-status').textContent='';if(!value){out.textContent='この元号では存在しない日付です。';return;}conversionDate=value;const [y,m,d]=value.split('-').map(Number);out.append(element('strong',`${y}年${m}月${monthOnly?'':d+'日'}`),element('div',monthOnly?eraMonth(y,m):eraDate(value)));if(!monthOnly)appendDateInfo(out,value);else out.append(element('div',`${MONTHS_LABEL(m)} ${y}`,'english-date'));}
 $('convert-note').textContent='改元日を含めて変換します。元号年の1は元年。新暦1873〜2199年に対応。';
 if(mode==='western'){holder.className='date-wheels';let w;w=dateWheels('convert-controls',conversionDate,()=>show(w.get()));if(monthOnly){holder.classList.add('month-wheels');holder.lastElementChild.hidden=true;}show(conversionDate);return;}
 const e=ERAS.find(e=>conversionDate>=e.start&&conversionDate<=e.end);let name=e.name,n=+conversionDate.slice(0,4)-e.year+1,m=+conversionDate.slice(5,7),d=+conversionDate.slice(8);
 const select=element('select');select.setAttribute('aria-label','日付の元号');ERAS.forEach(e=>select.append(new Option(e.name,e.name)));select.value=name;const grid=element('div',undefined,'date-wheels');
 const years=()=>{const e=ERAS.find(e=>e.name===name);return range(Math.max(1,1873-e.year+1),+e.end.slice(0,4)-e.year+1);};
 const value=()=>{if(!monthOnly)return westernDate(name,n,m,d);const y=westernYear(name,n),e=ERAS.find(e=>e.name===name),first=`${y}-${pad(m)}-01`,last=`${y}-${pad(m)}-${daysInMonth(y,m)}`;return first<=e.end&&last>=e.start?(first<e.start?e.start:first):null;};
 const update=()=>{const max=daysInMonth(westernYear(name,n),m);d=Math.min(d,max);dw.replace(range(1,max),d);show(value());};
 const yw=wheel(years(),n,'元号年（1＝元年）',v=>{n=v;update();}),mw=wheel(range(1,12),m,'月',v=>{m=v;update();}),dw=wheel(range(1,daysInMonth(westernYear(name,n),m)),d,'日',v=>{d=v;show(westernDate(name,n,m,d));});
 select.addEventListener('change',()=>{name=select.value;const options=years();n=Math.min(Math.max(n,options[0]),options.at(-1));yw.replace(options,n);update();});grid.append(yw.node,mw.node,dw.node);if(monthOnly){grid.classList.add('month-wheels');dw.node.hidden=true;}holder.append(select,grid);show(conversionDate);
}
function appendDateInfo(holder,date){const info=dateInfo(date);if(info){holder.append(element('div',info.english,'english-date'),element('small',`${info.weekday} · 年内通算 ${info.ordinal}日`));}}
async function copyText(text,status){try{await navigator.clipboard.writeText(text);$(status).textContent='コピーしました。';}catch{$(status).textContent='コピーできませんでした。結果を選択してコピーしてください。';}}
let batchText='';
$('date-text').addEventListener('input',()=>{
 const lines=$('date-text').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);$('batch-results').replaceChildren();$('batch-status').textContent='';$('batch-copy').disabled=true;batchText='';if(lines.length>200){$('batch-status').textContent='200行以内で入力してください。';return;}
 let invalid=false;const copies=[];
 for(const line of lines){const parsed=recognizeDate(line),card=element('div',undefined,'batch-row');card.append(element('small',line));if(!parsed){card.append(element('strong','認識できない日付です。'));invalid=true;}else{const y=parsed.year,m=parsed.month;if(parsed.precision==='day'){card.append(element('strong',`${y}年${m}月${+parsed.date.slice(8)}日`),element('div',eraDate(parsed.date)));appendDateInfo(card,parsed.date);}else if(parsed.precision==='month'){card.append(element('strong',`${y}年${m}月`),element('div',eraMonth(y,m)),element('div',`${MONTHS_LABEL(m)} ${y}`,'english-date'));}else card.append(element('strong',`${y}年`),element('div',eraYear(y)));copies.push([...card.children].map(n=>n.textContent).join('\n'));}$('batch-results').append(card);}
 batchText=copies.join('\n\n');$('batch-copy').disabled=!lines.length||invalid;
});
const MONTHS_LABEL=m=>['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][m-1];
$('batch-copy').addEventListener('click',()=>{if(batchText&&!$('batch-copy').disabled)copyText(batchText,'batch-status');});
function conversion(){
 const holder=$('convert-controls');holder.replaceChildren();holder.className='';const out=$('convert-result');$('convert-range').hidden=mode==='age';$('copy-status').textContent='';$('copy-result').disabled=false;
 if(conversionRange!=='year'&&mode!=='age'){dateConversion(holder);return;}
 function render(){$('copy-status').textContent='';out.replaceChildren();if(mode==='age'){const years=birthYears(conversionAge,today);out.append(element('strong',conversionAge+'歳'),...years.map(y=>element('div',`${y}年 · ${eraYear(y)}`)));$('convert-note').textContent='満年齢から求める生年は誕生日により異なります。正確な満年齢は年齢画面で計算できます。';}else{const y=mode==='western'?conversionYear:westernYear(conversionEra,conversionNumber);out.append(element('strong',y?`${y}年`:'―'),element('div',y?eraYear(y):'この元号年は存在しません'),element('div',y&&y<=currentYear?`今年 ${currentYear-y}歳`:'年齢 ―'));$('convert-note').textContent='年齢は今年迎える年齢。改元年は両元号を表示。未来の年齢は「―」。';}}
 if(mode==='western'){holder.append(wheel(range(1868,2199),conversionYear,'西暦',v=>{conversionYear=v;render();}).node);}
 if(mode==='era'){
  const grid=element('div',undefined,'convert-grid'),select=element('select');select.setAttribute('aria-label','元号');ERAS.forEach(e=>select.append(new Option(e.name,e.name)));select.value=conversionEra;
  const makeNumbers=()=>{const e=ERAS.find(e=>e.name===conversionEra);return range(1,+e.end.slice(0,4)-e.year+1);};let nums=makeNumbers();conversionNumber=Math.min(conversionNumber,nums.at(-1));const w=wheel(nums,conversionNumber,'元号年（1＝元年）',v=>{conversionNumber=v;render();});select.addEventListener('change',()=>{conversionEra=select.value;nums=makeNumbers();conversionNumber=Math.min(conversionNumber,nums.at(-1));w.replace(nums,conversionNumber);render();});grid.append(select,w.node);holder.append(grid);
 }
 if(mode==='age')holder.append(wheel(range(0,Math.max(0,currentYear-1873)),conversionAge,'満年齢',v=>{conversionAge=v;render();}).node);render();
}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));conversion();}));
document.querySelectorAll('[data-range]').forEach(b=>b.addEventListener('click',()=>{conversionRange=b.dataset.range;document.querySelectorAll('[data-range]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));conversion();}));
$('copy-result').addEventListener('click',async()=>{const text=[...$('convert-result').children].map(n=>n.textContent).join('\n');if(!text||$('copy-result').disabled)return;try{await navigator.clipboard.writeText(text);$('copy-status').textContent='コピーしました。';}catch{$('copy-status').textContent='コピーできませんでした。結果を選択してコピーしてください。';}});
function renderPeriod(){if(!periodStart||!periodEnd)return;const value=period(periodStart.get(),periodEnd.get());$('elapsed').replaceChildren();if(value){$('elapsed').append(element('strong',`${value.sign<0?'−':''}${value.years}年${value.months}か月${value.days}日`),element('div',`総日数 ${value.totalDays.toLocaleString('ja-JP')}日`));}}
periodStart=dateWheels('period-start',today,renderPeriod);periodEnd=dateWheels('period-end',today,renderPeriod);renderPeriod();
let birth,at;
function rows(id,values){$(id).replaceChildren(...values.map(([a,b,active])=>{const n=element('div');if(active)n.className='result';n.append(element('span',a),element('strong',b));return n;}));}
function renderAge(){
 if(!birth||!at)return;const b=birth.get(),date=at.get(),a=age(b,date),school=education(b,date),counted=countedAge(b,date);
 $('full-age').textContent=a===null?'―':`満 ${a} 歳`;$('birth-era').textContent=eraDate(b);$('school-grade').textContent=school.grade;
 rows('school-years',school.events.map(([name,y,m])=>[name,`${eraYear(y)}\n${y}年${m}月`]));
 rows('celebrations',celebrations(b,date).map(e=>[e.name,`${e.year}年（数え${e.age}歳）`,e.current]));
 rows('unlucky',unlucky(b,date,$('yak-sex').value).map(e=>[`${e.age}歳${e.state?' · '+e.state:''}`,`${e.year}年`,!!e.state]));
 if(counted===null){$('celebrations').textContent='―';$('unlucky').textContent='―';}
 renderFamily();
}
const familySizer=new ResizeObserver(entries=>requestAnimationFrame(()=>{for(const {target:n}of entries){if(!n.isConnected||!n.clientWidth)continue;const number=n.querySelector('span');number.style.fontSize='';let size=parseFloat(getComputedStyle(number).fontSize),available=n.clientWidth-(n.lastElementChild===number?0:n.lastElementChild.getBoundingClientRect().width+3);while(number.scrollWidth>available&&size>20)number.style.fontSize=`${--size}px`;}}));
function renderFamily(){
 familySizer.disconnect();
 const expanded=new Set([...$('family-list').querySelectorAll('details[open]')].map(n=>n.dataset.id)),date=localToday();
 const western=s=>s.split('-').map((v,i)=>`${+v}${['年','月','日'][i]}`).join('');
 $('family-list').replaceChildren(...family.map(p=>{
  const n=element('details',undefined,'family');n.dataset.id=p.id;n.open=expanded.has(p.id);
  const summary=element('summary',undefined,'person'),identity=element('span',undefined,'family-identity'),a=age(p.birth,date),large=element('strong',undefined,'family-age');
  identity.append(element('span',p.name,'family-name'),element('small',eraDate(p.birth)));large.append(element('small','満年齢'),element('span',a===null?'―':String(a)));if(a!==null)large.append(element('small','歳'));
  summary.append(identity,large);n.append(summary);
  const detail=element('div',undefined,'family-detail'),add=(label,value)=>{const row=element('div',undefined,'family-row');row.append(element('span',label),element('strong',value));detail.append(row);};
  add('基準日',western(date));add('西暦生年月日',western(p.birth));add('和暦生年月日',eraDate(p.birth));
  const next=nextBirthday(p.birth,date),birthday=birthdayStatus(p.birth,date);n.dataset.birthday=birthday;if(birthday)identity.append(element('small',birthday==='today'?'今日は誕生日':`誕生日まで${next.days}日`,'birthday-message'));add('次の誕生日',next?western(next.date):'―');add('残日数',next?`あと${next.days}日`:'―');add('次の年齢',next?`${next.age}歳`:'―');
  detail.append(element('p','基準日より後の誕生日。2月29日は平年の3月1日として計算。','note'));
  const school=education(p.birth,date);add('学年',school.grade);
  if(school.events.length){detail.append(element('h3','入学・卒業年'));for(const [label,y,m]of school.events)add(label,`${y}年${m}月\n${eraYear(y)}`);detail.append(element('p','通常進級・高校3年・大学4年の目安です。','note'));}
  detail.append(element('h3','長寿祝い'));const events=celebrations(p.birth,date);if(!events.length)add('長寿祝い','―');for(const e of events)add(e.name,`${e.year}年（数え${e.age}歳）${e.current?' · この年に該当':''}`);
  detail.append(element('p','数え年の目安（還暦は数え61歳）。地域・慣習で異なります。','note'));
  const actions=element('div',undefined,'family-actions'),edit=element('button','編集'),del=element('button','削除','delete'),form=element('form',undefined,'family-editor');form.hidden=true;
  const nameLabel=element('label','名前'),name=element('input');name.value=p.name;name.maxLength=40;name.required=true;name.autocomplete='off';nameLabel.append(name);
  const birthLabel=element('label','生年月日'),dob=element('input');dob.type='date';dob.min='1873-01-01';dob.max='2199-12-31';dob.value=p.birth;dob.required=true;birthLabel.append(dob);
  const buttons=element('div',undefined,'family-actions'),save=element('button','保存','primary'),cancel=element('button','キャンセル'),status=element('p',undefined,'note');save.type='submit';cancel.type='button';status.setAttribute('role','status');buttons.append(save,cancel);form.append(nameLabel,birthLabel,buttons,status);
  edit.addEventListener('click',()=>{form.hidden=false;actions.hidden=true;});cancel.addEventListener('click',()=>{name.value=p.name;dob.value=p.birth;form.hidden=true;actions.hidden=false;status.textContent='';});
  form.addEventListener('submit',e=>{e.preventDefault();if(!name.value.trim()||!validDate(dob.value)){status.textContent='名前と有効な生年月日を入力してください。';return;}p.name=name.value.trim();p.birth=dob.value;persist();renderFamily();});
  del.setAttribute('aria-label',p.name+'を削除');del.addEventListener('click',()=>{if(!confirm(`${p.name}の家族登録を削除しますか？`))return;family=family.filter(x=>x.id!==p.id);persist();renderFamily();});actions.append(edit,del);
  const order=element('div',undefined,'family-actions');for(const [delta,label]of [[-1,'上へ'],[1,'下へ']]){const move=element('button',label);move.disabled=family.indexOf(p)+delta<0||family.indexOf(p)+delta>=family.length;move.addEventListener('click',()=>{const index=family.indexOf(p);[family[index],family[index+delta]]=[family[index+delta],family[index]];persist();renderFamily();});order.append(move);}detail.append(element('h3','並び替え'),order,actions,form);n.append(detail);return n;
 }));
 $('family-list').querySelectorAll('.family-age').forEach(n=>familySizer.observe(n));
}
familyBirth=dateWheels('family-birth','1990-01-01',()=>{});
birth=dateWheels('birth-wheel','1990-01-01',renderAge);at=dateWheels('at-wheel',today,renderAge);
function todayAction(){at.set(localToday());}$('age-today').addEventListener('click',todayAction);$('yak-sex').addEventListener('change',renderAge);
$('family-save').addEventListener('click',()=>{const name=$('family-name').value.trim();if(!name){$('storage-status').textContent='名前を入力してください。';return;}const existing=family.find(p=>p.name===name);if(existing){existing.birth=familyBirth.get();}else family.push({id:crypto.randomUUID(),name,birth:familyBirth.get()});persist();renderFamily();});
ERAS.forEach(e=>$('equiv-era').append(new Option(e.name,e.name)));$('equiv-era').value='平成';let equivYear=38;
function equiv(){const e=ERAS.find(e=>e.name===$('equiv-era').value),year=e.year+equivYear-1;const n=$('equiv-result');n.textContent=year<=2199?`${e.name}${equivYear}年相当 ＝ ${year}年\n${eraYear(year)}`:'表示範囲外';}
$('equiv-wheel').append(wheel(range(1,200),equivYear,'元号年',v=>{equivYear=v;equiv();}).node);$('equiv-era').addEventListener('change',equiv);
function showTab(id){document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!==id);document.querySelectorAll('[data-tab]').forEach(n=>{if(n.dataset.tab===id)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});window.scrollTo(0,0);if(id==='convert')conversion();if(id==='family')refreshFamilyDay();}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));
function refreshFamilyDay(){if(familyDay!==localToday()){familyDay=localToday();renderFamily();}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshFamilyDay();});setInterval(refreshFamilyDay,60000);
$('settings-open').addEventListener('click',()=>{if($('settings').open)return;dialogScroll=scrollY;document.body.style.setProperty('--scroll-top',`${-dialogScroll}px`);document.body.classList.add('settings-open');$('settings').showModal();});
$('settings-close').addEventListener('click',()=>$('settings').close());$('settings').addEventListener('close',()=>{document.body.classList.remove('settings-open');document.body.style.removeProperty('--scroll-top');scrollTo(0,dialogScroll);});
for(const [id,key] of [['theme','theme'],['font-size','size'],['zodiac','zodiac'],['start-tab','startTab']])$(id).addEventListener('change',()=>{prefs[key]=id==='zodiac'?$(id).checked:$(id).value;applyPrefs();persist();if(id==='zodiac')renderTable();});
applyPrefs();renderTable();renderAge();equiv();showTab(prefs.startTab);requestAnimationFrame(()=>jump(currentYear));
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
