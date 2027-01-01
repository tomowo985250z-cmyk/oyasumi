import {ERAS,pad,localToday,daysInMonth,validDate,eraDate,eraYear,westernYear,westernDate,age,birthYears,education,celebrations,period,nextBirthday,eraMonth,dateInfo,recognizeDate,birthdayStatus,anniversaryInfo,adultMilestones,validateBackup} from './core.mjs?v=9';
const $=id=>document.getElementById(id),KEY='oyasumi.s59RmjsxfGPHk7cX.v1',today=localToday(),currentYear=+today.slice(0,4);
let prefs={theme:'auto',size:'normal',sort:'manual'},family=[],anniversaries=[],mode='era',conversionYear=currentYear,conversionEra='令和',conversionNumber=currentYear-2018,conversionAge=30,dialogScroll=0;
let conversionRange='year',conversionDate=today,familyBirth,familyDay=localToday(),familyReference=today,familyFollowsToday=true,familyEditing=false,familyExpanded=new Set();
$('family-top').append($('family-list'));
try{const data=JSON.parse(localStorage.getItem(KEY)||'{}');if(data&&typeof data==='object'){if(['auto','light','dark'].includes(data.theme))prefs.theme=data.theme;if(['normal','large','largest'].includes(data.size))prefs.size=data.size;if(['manual','birthday'].includes(data.sort))prefs.sort=data.sort;if(Array.isArray(data.family))family=data.family.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&p.name.length<=40&&validDate(p.birth));if(Array.isArray(data.anniversaries))anniversaries=data.anniversaries.filter(p=>p&&typeof p.id==='string'&&typeof p.name==='string'&&p.name.length<=40&&validDate(p.date));}}catch{}
function persist(){try{localStorage.setItem(KEY,JSON.stringify({...prefs,family,anniversaries}));$('storage-status').textContent='';}catch{$('storage-status').textContent='端末に保存できませんでした。空き容量・ブラウザー設定を確認してください。';}}
function applyPrefs(){if(prefs.theme==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=prefs.theme;document.documentElement.dataset.size=prefs.size;$('theme').value=prefs.theme;$('font-size').value=prefs.size;$('family-sort').value=prefs.sort;}
const range=(a,b)=>Array.from({length:b-a+1},(_,i)=>a+i);
function element(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function wheel(values,value,label,onChange,format=String){
 const field=element('div',undefined,'wheel-field'),caption=element('span',label),scroller=element('div',undefined,'wheel');scroller.tabIndex=0;scroller.setAttribute('role','listbox');scroller.setAttribute('aria-label',label);let selected=value,items=[],buttons=[],visible=false,timer,touching=false,moved=false,startY=0;
 const top=i=>buttons[i].offsetTop-(scroller.clientHeight-buttons[i].offsetHeight)/2;
 const index=()=>Math.max(0,Math.min(items.length-1,Math.round((scroller.scrollTop-top(0))/42)));
 function paint(v=selected){buttons.forEach((n,i)=>n.setAttribute('aria-selected',String(items[i]===v)));}
 function commit(){clearTimeout(timer);if(!visible||!scroller.clientHeight)return;const i=index(),v=items[i];scroller.scrollTop=top(i);paint(v);if(v!==selected){selected=v;onChange(v);}}
 function settle(){clearTimeout(timer);timer=setTimeout(()=>{if(!touching)commit();},180);}
 function populate(next,val){const v=next.includes(val)?val:next[0],same=next.length===items.length&&next.every((n,i)=>n===items[i]);if(same&&v===selected)return;clearTimeout(timer);items=next;selected=v;if(!same){buttons=items.map((v,i)=>{const b=element('button',format(v));b.type='button';b.tabIndex=-1;b.setAttribute('role','option');b.addEventListener('click',e=>{if(moved){e.preventDefault();return;}scroller.scrollTo({top:top(i),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});settle();});return b;});scroller.replaceChildren(...buttons);}paint();if(scroller.clientHeight)scroller.scrollTop=top(items.indexOf(selected));}
 populate(values,value);scroller.addEventListener('scroll',()=>{if(!visible||!scroller.clientHeight)return;paint(items[index()]);settle();},{passive:true});
 scroller.addEventListener('scrollend',()=>{if(!touching)commit();});
 scroller.addEventListener('touchstart',e=>{touching=true;moved=false;startY=e.touches[0].clientY;clearTimeout(timer);},{passive:true});
 scroller.addEventListener('touchmove',e=>{if(Math.abs(e.touches[0].clientY-startY)>6)moved=true;},{passive:true});
 for(const event of ['touchend','touchcancel'])scroller.addEventListener(event,()=>{touching=false;settle();},{passive:true});
 scroller.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')moved=false;},{passive:true});
 scroller.addEventListener('keydown',e=>{const i=index(),next=e.key==='ArrowDown'?i+1:e.key==='ArrowUp'?i-1:e.key==='Home'?0:e.key==='End'?items.length-1:null;if(next===null)return;e.preventDefault();moved=false;scroller.scrollTop=top(Math.max(0,Math.min(items.length-1,next)));settle();});
 new ResizeObserver(()=>{const shown=scroller.clientHeight>0;if(shown&&!visible)scroller.scrollTop=top(items.indexOf(selected));visible=shown;}).observe(scroller);
 field.append(caption,scroller);return {node:field,get:()=>selected,flush:commit,set:v=>populate(items,v),replace:populate};
}
function westernDateWheels(id,initial,onChange){
 let [y,m,d]=initial.split('-').map(Number);const holder=$(id);let yw,mw,dw;
 const changed=()=>{const max=daysInMonth(y,m);if(d>max)d=max;dw.replace(range(1,max),d);onChange();};
 yw=wheel(range(1873,2199),y,'年',v=>{y=v;changed();});mw=wheel(range(1,12),m,'月',v=>{m=v;changed();});dw=wheel(range(1,daysInMonth(y,m)),d,'日',v=>{d=v;onChange();});holder.append(yw.node,mw.node,dw.node);
 return {get:()=>`${y}-${pad(m)}-${pad(d)}`,set:s=>{[y,m,d]=s.split('-').map(Number);yw.set(y);mw.set(m);dw.replace(range(1,daysInMonth(y,m)),d);onChange();}};
}
function dateWheels(id,initial,onChange){
 const holder=typeof id==='string'?$(id):id,select=element('select'),grid=element('div',undefined,'date-wheels'),note=element('small',undefined,'note');
 select.setAttribute('aria-label','元号');ERAS.forEach(e=>select.append(new Option(e.name,e.name)));
 let value=initial,[y,m,d]=initial.split('-').map(Number),era=ERAS.find(e=>value>=e.start&&value<=e.end),yw,mw,dw;
 const bounds=()=>[era.start<'1873-01-01'?'1873-01-01':era.start,era.end],years=()=>range(+bounds()[0].slice(0,4)-era.year+1,+era.end.slice(0,4)-era.year+1);
 function sync(){
  const [first,last]=bounds();value=`${y}-${pad(m)}-${pad(Math.min(d,daysInMonth(y,m)))}`;value=value<first?first:value>last?last:value;[y,m,d]=value.split('-').map(Number);select.value=era.name;
  yw.replace(years(),y-era.year+1);const minMonth=y===+first.slice(0,4)?+first.slice(5,7):1,maxMonth=y===+last.slice(0,4)?+last.slice(5,7):12;mw.replace(range(minMonth,maxMonth),m);
  const minDay=value.slice(0,7)===first.slice(0,7)?+first.slice(8):1,maxDay=value.slice(0,7)===last.slice(0,7)?+last.slice(8):daysInMonth(y,m);dw.replace(range(minDay,maxDay),d);note.textContent=`${eraDate(value)}（${y}年${m}月${d}日）`;
 }
 const changed=()=>{sync();onChange();};
 yw=wheel(years(),y-era.year+1,'年',v=>{y=era.year+v-1;changed();},v=>v===1?'元年':String(v));mw=wheel(range(1,12),m,'月',v=>{m=v;changed();});dw=wheel(range(1,daysInMonth(y,m)),d,'日',v=>{d=v;changed();});
 select.addEventListener('change',()=>{const n=y-era.year+1;era=ERAS.find(e=>e.name===select.value);y=era.year+Math.min(Math.max(n,years()[0]),years().at(-1))-1;changed();});grid.append(yw.node,mw.node,dw.node);holder.append(select,grid,note);sync();
 return {get:(settle=false)=>{if(settle){yw.flush();mw.flush();dw.flush();}return value;},set:s=>{if(!validDate(s))return;value=s;[y,m,d]=s.split('-').map(Number);era=ERAS.find(e=>s>=e.start&&s<=e.end);changed();}};
}
const dateInputs=new WeakMap(),dateDialog=element('dialog'),dateTitle=element('h2','日付を選択'),dateHolder=element('div'),dateActions=element('div',undefined,'family-actions'),dateCancel=element('button','キャンセル'),dateApply=element('button','決定','primary');
let activeDateInput,datePicker;dateDialog.className='era-date-dialog';dateTitle.tabIndex=-1;dateTitle.autofocus=true;dateActions.append(dateCancel,dateApply);dateDialog.append(dateTitle,dateHolder,dateActions);document.body.append(dateDialog);
dateCancel.addEventListener('click',()=>dateDialog.close());dateApply.addEventListener('click',()=>{if(!activeDateInput)return;activeDateInput.value=datePicker.get(true);activeDateInput.dispatchEvent(new Event('input',{bubbles:true}));activeDateInput.dispatchEvent(new Event('change',{bubbles:true}));dateDialog.close();});
function syncDateInput(input){const button=dateInputs.get(input);if(!button)return;button.replaceChildren(element('span',validDate(input.value)?eraDate(input.value):'日付を選択'));if(validDate(input.value))button.append(element('small',input.value.replaceAll('-','/')));}
function attachDateInput(input){
 input.type='hidden';const button=element('button',undefined,'era-date-input');button.type='button';if(input.id)button.id=input.id+'-display';button.setAttribute('aria-label',input.getAttribute('aria-label')||input.closest('label')?.firstChild.textContent||'基準日');input.after(button);dateInputs.set(input,button);syncDateInput(input);
 input.addEventListener('input',()=>syncDateInput(input));input.form?.addEventListener('reset',()=>queueMicrotask(()=>syncDateInput(input)));
 button.addEventListener('click',()=>{activeDateInput=input;dateTitle.textContent=button.getAttribute('aria-label');dateHolder.replaceChildren();datePicker=dateWheels(dateHolder,validDate(input.value)?input.value:localToday(),()=>{});dateDialog.showModal();});
}
function renderTable(){
 $('year-rows').replaceChildren(...range(1868,Math.min(2199,currentYear+20)).map(y=>{const tr=element('tr');tr.id='year-'+y;if(y===currentYear){tr.className='this-year';tr.setAttribute('aria-current','date');}const western=element('td',String(y)),japanese=element('td',eraYear(y));tr.append(japanese,western,element('td',y>currentYear?'―':String(currentYear-y)));return tr;}));
}
let manualYearScroll=false;
function jump(y){manualYearScroll=false;const row=$('year-'+y),scroll=$('year-scroll');if(row)scroll.scrollTop+=row.getBoundingClientRect().top-scroll.getBoundingClientRect().top-scroll.querySelector('thead').offsetHeight-1;}
function selectEra(name){$('era-jumps').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===name)));}
for(const e of ERAS){const b=element('button',e.name);b.setAttribute('aria-pressed','false');b.addEventListener('click',()=>{jump(e.year);selectEra(e.name);});$('era-jumps').append(b);}$('jump-now').textContent=`今年 ${currentYear}`;$('jump-now').setAttribute('aria-pressed','false');$('jump-now').addEventListener('click',()=>{$('jump-now').setAttribute('aria-pressed','true');jump(currentYear);selectEra(ERAS.at(-1).name);});
for(const event of ['wheel','touchmove','pointerdown'])$('year-scroll').addEventListener(event,()=>{manualYearScroll=true;},{passive:true});
$('year-scroll').addEventListener('keydown',e=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key))manualYearScroll=true;});
$('year-scroll').addEventListener('scroll',()=>{if(manualYearScroll)$('jump-now').setAttribute('aria-pressed','false');const top=$('year-scroll').getBoundingClientRect().top+$('year-scroll').querySelector('thead').offsetHeight+1,row=[...$('year-rows').children].find(n=>n.getBoundingClientRect().bottom>top+1);if(row){const y=+row.id.slice(5);selectEra([...ERAS].reverse().find(e=>y>=e.year).name);}},{passive:true});
function dateConversion(holder){
 const out=$('convert-result'),monthOnly=conversionRange==='month';
 function show(value){out.replaceChildren();$('copy-result').disabled=!value;$('copy-status').textContent='';if(!value){out.textContent='この元号では存在しない日付です。';return;}conversionDate=value;const [y,m,d]=value.split('-').map(Number);out.append(element('strong',monthOnly?eraMonth(y,m):eraDate(value)),element('div',`${y}年${m}月${monthOnly?'':d+'日'}`));if(!monthOnly)appendDateInfo(out,value);else out.append(element('div',`${MONTHS_LABEL(m)} ${y}`,'english-date'));}
 $('convert-note').textContent='改元日を含めて変換します。元号年の1は元年。新暦1873〜2199年に対応。';
 if(mode==='western'){holder.className='date-wheels';let w;w=westernDateWheels('convert-controls',conversionDate,()=>show(w.get()));if(monthOnly){holder.classList.add('month-wheels');holder.lastElementChild.hidden=true;}show(conversionDate);return;}
 const e=ERAS.find(e=>conversionDate>=e.start&&conversionDate<=e.end);let name=e.name,n=+conversionDate.slice(0,4)-e.year+1,m=+conversionDate.slice(5,7),d=+conversionDate.slice(8);
 const select=element('select');select.setAttribute('aria-label','日付の元号');ERAS.forEach(e=>select.append(new Option(e.name,e.name)));select.value=name;const grid=element('div',undefined,'date-wheels');
 const years=()=>{const e=ERAS.find(e=>e.name===name);return range(Math.max(1,1873-e.year+1),+e.end.slice(0,4)-e.year+1);};
 const value=()=>{if(!monthOnly)return westernDate(name,n,m,d);const y=westernYear(name,n),e=ERAS.find(e=>e.name===name),first=`${y}-${pad(m)}-01`,last=`${y}-${pad(m)}-${daysInMonth(y,m)}`;return first<=e.end&&last>=e.start?(first<e.start?e.start:first):null;};
 const update=()=>{const max=daysInMonth(westernYear(name,n),m);d=Math.min(d,max);dw.replace(range(1,max),d);show(value());};
 const yw=wheel(years(),n,'元号年（1＝元年）',v=>{n=v;update();},v=>v===1?'元年':String(v)),mw=wheel(range(1,12),m,'月',v=>{m=v;update();}),dw=wheel(range(1,daysInMonth(westernYear(name,n),m)),d,'日',v=>{d=v;show(westernDate(name,n,m,d));});
 select.addEventListener('change',()=>{name=select.value;const options=years();n=Math.min(Math.max(n,options[0]),options.at(-1));yw.replace(options,n);update();});grid.append(yw.node,mw.node,dw.node);if(monthOnly){grid.classList.add('month-wheels');dw.node.hidden=true;}holder.append(select,grid);show(conversionDate);
}
function appendDateInfo(holder,date){const info=dateInfo(date);if(info){holder.append(element('div',info.english,'english-date'),element('small',`${info.weekday} · 年内通算 ${info.ordinal}日`));}}
async function copyText(text,status){try{await navigator.clipboard.writeText(text);$(status).textContent='コピーしました。';}catch{$(status).textContent='コピーできませんでした。結果を選択してコピーしてください。';}}
let batchText='';
$('date-text').addEventListener('input',()=>{
 const lines=$('date-text').value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);$('batch-results').replaceChildren();$('batch-status').textContent='';$('batch-copy').disabled=true;batchText='';if(lines.length>200){$('batch-status').textContent='200行以内で入力してください。';return;}
 let invalid=false;const copies=[];
 for(const line of lines){const parsed=recognizeDate(line),card=element('div',undefined,'batch-row');card.append(element('small',line));if(!parsed){card.append(element('strong','認識できない日付です。'));invalid=true;}else{const y=parsed.year,m=parsed.month;if(parsed.precision==='day'){card.append(element('strong',eraDate(parsed.date)),element('div',`${y}年${m}月${+parsed.date.slice(8)}日`));appendDateInfo(card,parsed.date);}else if(parsed.precision==='month'){card.append(element('strong',eraMonth(y,m)),element('div',`${y}年${m}月`),element('div',`${MONTHS_LABEL(m)} ${y}`,'english-date'));}else card.append(element('strong',eraYear(y)),element('div',`${y}年`));copies.push([...card.children].map(n=>n.textContent).join('\n'));}$('batch-results').append(card);}
 batchText=copies.join('\n\n');$('batch-copy').disabled=!lines.length||invalid;
});
const MONTHS_LABEL=m=>['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'][m-1];
$('batch-copy').addEventListener('click',()=>{if(batchText&&!$('batch-copy').disabled)copyText(batchText,'batch-status');});
function conversion(){
 const holder=$('convert-controls');holder.replaceChildren();holder.className='';const out=$('convert-result');$('convert-range').hidden=mode==='age';$('copy-status').textContent='';$('copy-result').disabled=false;
 if(conversionRange!=='year'&&mode!=='age'){dateConversion(holder);return;}
 function render(){$('copy-status').textContent='';out.replaceChildren();if(mode==='age'){const years=birthYears(conversionAge,today);out.append(element('strong',conversionAge+'歳'),...years.map(y=>element('div',`${eraYear(y)}（${y}年）`)));$('convert-note').textContent='満年齢から求める生年は誕生日により異なります。正確な満年齢は年齢画面で計算できます。';}else{const y=mode==='western'?conversionYear:westernYear(conversionEra,conversionNumber);out.append(element('strong',y?eraYear(y):'―'),element('div',y?`${y}年`:'この元号年は存在しません'),element('div',y&&y<=currentYear?`今年 ${currentYear-y}歳`:'年齢 ―'));$('convert-note').textContent='年齢は今年迎える年齢。改元年は両元号を表示。未来の年齢は「―」。';}}
 if(mode==='western'){holder.append(wheel(range(1868,2199),conversionYear,'西暦',v=>{conversionYear=v;render();}).node);}
 if(mode==='era'){
  const grid=element('div',undefined,'convert-grid'),select=element('select');select.setAttribute('aria-label','元号');ERAS.forEach(e=>select.append(new Option(e.name,e.name)));select.value=conversionEra;
  const makeNumbers=()=>{const e=ERAS.find(e=>e.name===conversionEra);return range(1,+e.end.slice(0,4)-e.year+1);};let nums=makeNumbers();conversionNumber=Math.min(conversionNumber,nums.at(-1));const w=wheel(nums,conversionNumber,'元号年（1＝元年）',v=>{conversionNumber=v;render();},v=>v===1?'元年':String(v));select.addEventListener('change',()=>{conversionEra=select.value;nums=makeNumbers();conversionNumber=Math.min(conversionNumber,nums.at(-1));w.replace(nums,conversionNumber);render();});grid.append(select,w.node);holder.append(grid);
 }
 if(mode==='age')holder.append(wheel(range(0,Math.max(0,currentYear-1873)),conversionAge,'満年齢',v=>{conversionAge=v;render();}).node);render();
}
document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));conversion();}));
document.querySelectorAll('[data-range]').forEach(b=>b.addEventListener('click',()=>{conversionRange=b.dataset.range;document.querySelectorAll('[data-range]').forEach(n=>n.setAttribute('aria-pressed',String(n===b)));conversion();}));
$('copy-result').addEventListener('click',async()=>{const text=[...$('convert-result').children].map(n=>n.textContent).join('\n');if(!text||$('copy-result').disabled)return;try{await navigator.clipboard.writeText(text);$('copy-status').textContent='コピーしました。';}catch{$('copy-status').textContent='コピーできませんでした。結果を選択してコピーしてください。';}});
let birth,at;
function rows(id,values){$(id).replaceChildren(...values.map(([a,b,active])=>{const n=element('div');if(active)n.className='result';n.append(element('span',a),element('strong',b));return n;}));}
function renderAge(){
 if(!birth||!at)return;const b=birth.get(),date=at.get(),a=age(b,date),school=education(b,date);
 $('full-age').textContent=a===null?'―':`満 ${a} 歳`;$('birth-era').textContent=eraDate(b);$('school-grade').textContent=school.grade;
 rows('school-years',school.events.map(([name,y,m])=>[name,`${eraYear(y)}\n${y}年${m}月`]));
 renderFamily();
}
const familySizer=new ResizeObserver(entries=>requestAnimationFrame(()=>{for(const {target:n}of entries){if(!n.isConnected||!n.clientWidth)continue;const number=n.querySelector('span');number.style.fontSize='';let size=parseFloat(getComputedStyle(number).fontSize),available=n.clientWidth-(n.querySelector('.age-unit')?.getBoundingClientRect().width+3||0);while(number.scrollWidth>available&&size>20)number.style.fontSize=`${--size}px`;}}));
function renderFamilyReference(){syncDateInput($('family-at'));$('family-today').setAttribute('aria-pressed',String($('family-at').value===localToday()));}
function renderFamily(){
 renderFamilyReference();
 if(!family.length)familyEditing=false;
 $('family-edit').textContent=familyEditing?'完了':'編集';$('family-edit').setAttribute('aria-pressed',String(familyEditing));$('family-edit').disabled=!family.length;$('family-list').classList.toggle('family-editing',familyEditing);
 familySizer.disconnect();
 const expanded=new Set([...$('family-list').querySelectorAll('details[open]')].map(n=>n.dataset.id)),date=familyReference;
 const western=s=>s.split('-').map((v,i)=>`${+v}${['年','月','日'][i]}`).join('');
 const order=prefs.sort==='birthday'&&!familyEditing?[...family].sort((a,b)=>birthdayDistance(a.birth,date)-birthdayDistance(b.birth,date)):family;
 $('family-list').replaceChildren(...order.map(p=>{
  const n=element('details',undefined,'family');n.dataset.id=p.id;n.open=familyEditing||expanded.has(p.id);
  const summary=element('summary',undefined,'person'),identity=element('span',undefined,'family-identity'),a=age(p.birth,date),large=element('strong',undefined,'family-age');
  identity.append(element('span',p.name,'family-name'),element('small',eraDate(p.birth)));large.append(element('small','満年齢'),element('span',a===null?'―':String(a)));if(a!==null)large.append(element('small','歳','age-unit'));large.append(element('small',`今年 ${a===null?'―':+date.slice(0,4)- +p.birth.slice(0,4)+'歳'}`,'family-year-age'));
  summary.append(identity,large);n.append(summary);
  const detail=element('div',undefined,'family-detail'),add=(label,value)=>{const row=element('div',undefined,'family-row');row.append(element('span',label),element('strong',value));detail.append(row);};
  add('基準日',`${eraDate(date)}
${western(date)}`);add('和暦生年月日',eraDate(p.birth));add('西暦生年月日',western(p.birth));
  const next=nextBirthday(p.birth,date),birthday=birthdayStatus(p.birth,date);n.dataset.birthday=birthday;if(birthday)identity.append(element('small',birthday==='today'?'今日は誕生日':`誕生日まで${next.days}日`,'birthday-message'));add('次の誕生日',next?`${eraDate(next.date)}
${western(next.date)}`:'―');add('残日数',next?`あと${next.days}日`:'―');add('次の年齢',next?`${next.age}歳`:'―');
  detail.append(element('p','基準日より後の誕生日。2月29日は平年の3月1日として計算。','note'));
  const school=education(p.birth,date);add('学年',school.grade);
  if(school.events.length){detail.append(element('h3','入学・卒業年'));for(const [label,y,m]of school.events)add(label,`${eraMonth(y,m)}\n${y}年${m}月`);detail.append(element('p','通常進級・高校3年・大学4年の目安です。','note'));}
  detail.append(element('h3','成人・二十歳のお祝い'));for(const e of adultMilestones(p.birth))add(`${e.name}（${e.age}歳）`,`${eraDate(e.date)}\n${western(e.date)}`);
  detail.append(element('h3','長寿祝い'));const events=celebrations(p.birth,date);if(!events.length)add('長寿祝い','―');for(const e of events)add(e.name,`${eraYear(e.year)}（${e.year}年）（数え${e.age}歳）${e.current?' · この年に該当':''}`);
  detail.append(element('p','数え年の目安（還暦は数え61歳）。地域・慣習で異なります。','note'));
  const actions=element('div',undefined,'family-actions'),edit=element('button','編集'),del=element('button','削除','delete'),form=element('form',undefined,'family-editor');form.hidden=true;
  const nameLabel=element('label','名前'),name=element('input');name.value=p.name;name.maxLength=40;name.required=true;name.autocomplete='off';nameLabel.append(name);
  const birthLabel=element('label','生年月日'),dob=element('input');dob.type='date';dob.min='1873-01-01';dob.max='2199-12-31';dob.value=p.birth;dob.required=true;birthLabel.append(dob);attachDateInput(dob);
  const buttons=element('div',undefined,'family-actions'),save=element('button','保存','primary'),cancel=element('button','キャンセル'),status=element('p',undefined,'note');save.type='submit';cancel.type='button';status.setAttribute('role','status');buttons.append(save,cancel);form.append(nameLabel,birthLabel,buttons,status);
  edit.addEventListener('click',()=>{form.hidden=false;actions.hidden=true;});cancel.addEventListener('click',()=>{name.value=p.name;dob.value=p.birth;syncDateInput(dob);form.hidden=true;actions.hidden=false;status.textContent='';});
  form.addEventListener('submit',e=>{e.preventDefault();if(!name.value.trim()||!validDate(dob.value)){status.textContent='名前と有効な生年月日を入力してください。';return;}p.name=name.value.trim();p.birth=dob.value;persist();renderFamily();});
  del.setAttribute('aria-label',p.name+'を削除');del.addEventListener('click',()=>{if(!confirm(`${p.name}の家族登録を削除しますか？`))return;family=family.filter(x=>x.id!==p.id);persist();renderFamily();});actions.append(edit,del);
  const order=element('div',undefined,'family-actions');for(const [delta,label]of [[-1,'上へ'],[1,'下へ']]){const move=element('button',label);move.disabled=(!familyEditing&&prefs.sort==='birthday')||family.indexOf(p)+delta<0||family.indexOf(p)+delta>=family.length;move.addEventListener('click',()=>{const index=family.indexOf(p);[family[index],family[index+delta]]=[family[index+delta],family[index]];persist();renderFamily();});order.append(move);}detail.append(element('h3','並び替え'),order,actions,form);n.append(detail);return n;
 }));
 $('family-list').querySelectorAll('.family-age').forEach(n=>familySizer.observe(n));renderFamilyTools();
}
function birthdayDistance(birth,date){return birthdayStatus(birth,date)==='today'?0:nextBirthday(birth,date)?.days??Infinity;}
$('family-edit').addEventListener('click',()=>{if(!familyEditing)familyExpanded=new Set([...$('family-list').querySelectorAll('details[open]')].map(n=>n.dataset.id));else $('family-list').querySelectorAll('details').forEach(n=>n.open=familyExpanded.has(n.dataset.id));familyEditing=!familyEditing;renderFamily();});
$('family-sort').addEventListener('change',()=>{prefs.sort=$('family-sort').value;persist();renderFamily();});
function renderFamilyTools(){
 for(const id of ['difference-a','difference-b']){const select=$(id),previous=select.value;select.replaceChildren(...family.map(p=>new Option(p.name,p.id)));select.value=family.some(p=>p.id===previous)?previous:family[id==='difference-b'&&family.length>1?1:0]?.id||'';select.disabled=family.length<2;}
 renderDifference();
}
function renderDifference(){
 const a=family.find(p=>p.id===$('difference-a').value),b=family.find(p=>p.id===$('difference-b').value),out=$('age-difference');out.replaceChildren();if(!a||!b||family.length<2){out.textContent='家族を2人以上登録してください。';return;}
 const gap=period(a.birth,b.birth),first=age(a.birth,familyReference),second=age(b.birth,familyReference);out.append(element('strong',`満年齢差 ${first===null||second===null?'―':Math.abs(first-second)+'歳'}`),element('div',`生年月日の差 ${gap.years}年${gap.months}か月${gap.days}日`));
}
$('family-at').addEventListener('input',()=>{const value=$('family-at').value;if(!validDate(value))return;familyReference=value;familyFollowsToday=value===localToday();renderFamily();});
$('family-today').addEventListener('click',()=>{familyReference=localToday();familyFollowsToday=true;$('family-at').value=familyReference;renderFamily();});
for(const id of ['difference-a','difference-b'])$(id).addEventListener('change',renderDifference);
function renderAnniversaries(){
 $('anniversary-list').replaceChildren(...anniversaries.map(p=>{
  const card=element('details',undefined,'anniversary'),summary=element('summary',p.name),info=anniversaryInfo(p.date,localToday()),content=element('div',undefined,'anniversary-detail');
  summary.append(element('small',info.elapsed?`${info.elapsed.years}年${info.elapsed.months}か月${info.today?' · 今日は記念日':''}`:'未到来'));card.append(summary);content.append(element('div',`${eraDate(p.date)}（${p.date.replaceAll('-','/')}）`),element('strong',info.next?`${eraDate(info.next.date)}（${info.next.date.replaceAll('-','/')}） まで ${info.next.days}日`:'次回 ―'));
  const form=element('form'),name=element('input'),date=element('input');name.value=p.name;name.maxLength=40;name.required=true;name.setAttribute('aria-label','記念日の名称');date.type='date';date.min='1873-01-01';date.max='2199-12-31';date.value=p.date;date.required=true;date.setAttribute('aria-label','記念日の日付');const actions=element('div',undefined,'family-actions'),save=element('button','保存'),del=element('button','削除','delete');save.type='submit';del.type='button';actions.append(save,del);form.append(name,date,actions);attachDateInput(date);
  form.addEventListener('submit',e=>{e.preventDefault();if(!name.value.trim()||!validDate(date.value))return;p.name=name.value.trim();p.date=date.value;persist();renderAnniversaries();});del.addEventListener('click',()=>{if(!confirm(`${p.name}を削除しますか？`))return;anniversaries=anniversaries.filter(a=>a.id!==p.id);persist();renderAnniversaries();});content.append(form);card.append(content);return card;
 }));
}
$('anniversary-form').addEventListener('submit',e=>{e.preventDefault();const name=$('anniversary-name').value.trim(),date=$('anniversary-date').value;if(!name||!validDate(date))return;anniversaries.push({id:crypto.randomUUID(),name,date});persist();renderAnniversaries();$('anniversary-form').reset();$('anniversary-date').value='';syncDateInput($('anniversary-date'));});
$('backup-save').addEventListener('click',()=>{const data={app:'oyasumi-family',version:1,exportedAt:new Date().toISOString(),data:{...prefs,family,anniversaries}},url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'})),a=element('a');a.href=url;a.download=`family-backup-${localToday()}.json`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('backup-status').textContent='バックアップを保存しました。';});
$('backup-file').addEventListener('change',async()=>{
 const input=$('backup-file'),file=input.files[0];if(!file)return;input.disabled=true;
 try{if(file.size>2000000)throw Error('ファイルが大きすぎます。');const data=validateBackup(JSON.parse(await file.text()));if(!confirm(`現在のデータを家族${data.family.length}人・記念日${data.anniversaries.length}件で上書きしますか？`)){$('backup-status').textContent='復元をキャンセルしました。';return;}localStorage.setItem(KEY,JSON.stringify(data));family=data.family;anniversaries=data.anniversaries;prefs={theme:data.theme,size:data.size,sort:data.sort};applyPrefs();renderFamily();renderAnniversaries();$('backup-status').textContent='復元しました。';}catch(error){$('backup-status').textContent='復元できませんでした。'+error.message;}finally{input.disabled=false;input.value='';}
});
familyBirth=dateWheels('family-birth','1990-01-01',()=>{});
birth=dateWheels('birth-wheel','1990-01-01',renderAge);at=dateWheels('at-wheel',today,renderAge);
function todayAction(){at.set(localToday());}$('age-today').addEventListener('click',todayAction);
$('family-save').addEventListener('click',()=>{const name=$('family-name').value.trim();if(!name){$('storage-status').textContent='名前を入力してください。';return;}const existing=family.find(p=>p.name===name);if(existing){existing.birth=familyBirth.get(true);}else family.push({id:crypto.randomUUID(),name,birth:familyBirth.get(true)});persist();renderFamily();});
let tableOpened=false;
function showTab(id){document.querySelectorAll('main>section').forEach(s=>s.hidden=s.id!==id);document.querySelectorAll('[data-tab]').forEach(n=>{if(n.dataset.tab===id)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current');});window.scrollTo(0,0);if(id==='convert')conversion();if(id==='family')refreshFamilyDay();if(id==='table'&&!tableOpened){tableOpened=true;requestAnimationFrame(()=>jump(currentYear));}}
document.querySelectorAll('[data-tab]').forEach(b=>b.addEventListener('click',()=>showTab(b.dataset.tab)));
function refreshFamilyDay(){if(familyDay!==localToday()){familyDay=localToday();if(familyFollowsToday){familyReference=familyDay;$('family-at').value=familyReference;renderFamily();}renderFamilyReference();renderAnniversaries();}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshFamilyDay();});setInterval(refreshFamilyDay,60000);
$('settings-open').addEventListener('click',()=>{if($('settings').open)return;dialogScroll=scrollY;document.body.style.setProperty('--scroll-top',`${-dialogScroll}px`);document.body.classList.add('settings-open');$('settings').showModal();});
$('settings-close').addEventListener('click',()=>$('settings').close());$('settings').addEventListener('close',()=>{document.body.classList.remove('settings-open');document.body.style.removeProperty('--scroll-top');scrollTo(0,dialogScroll);});
for(const [id,key] of [['theme','theme'],['font-size','size']])$(id).addEventListener('change',()=>{prefs[key]=$(id).value;applyPrefs();persist();});
$('family-at').value=familyReference;attachDateInput($('family-at'));attachDateInput($('anniversary-date'));applyPrefs();renderTable();renderAge();renderAnniversaries();showTab('family');requestAnimationFrame(()=>jump(currentYear));
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
