const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {webkit,chromium}=require('../../webkit-tools/core/package');
const server=http.createServer((req,res)=>{const root=path.resolve(__dirname,'..'),url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const chrome=process.env.CALENDAR_ENGINE==='chromium';
 const browser=await(chrome?chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}):webkit.launch({headless:true}));
 try{for(const[width,height]of process.env.CALENDAR_WIDTH==='375'?[[375,667]]:process.env.CALENDAR_WIDTH==='390'?[[390,844]]:[[375,667],[390,844]])for(const theme of process.env.CALENDAR_THEME?[process.env.CALENDAR_THEME]:['light','dark']){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'Asia/Tokyo',colorScheme:theme}),page=await context.newPage(),errors=[];
  page.setDefaultTimeout(5000);page.setDefaultNavigationTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message));await page.clock.setFixedTime(new Date('2026-12-27T12:00:00+09:00'));
  const address=process.env.OYASUMI_TEST_URL||`http://127.0.0.1:${server.address().port}/maintenance/`;
  await page.goto(address);await page.locator('[data-mode=date]').tap();await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  await page.locator('#days').evaluate(n=>{n.value='05';n.dispatchEvent(new Event('change',{bubbles:true}));});await page.locator('#calendar-open').tap();
  const show=async(p,year,month)=>{await p.locator('#calendar-year').selectOption(String(year));await p.locator('#calendar-month').selectOption(String(month));};
  if(!process.env.TOUCH_ONLY){
  const leave=await context.newPage();await leave.clock.setFixedTime(new Date('2026-12-27T12:00:00+09:00'));await leave.goto(new URL('../leave/',address).href);
  await leave.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);await leave.locator('#history-calendar').evaluate(n=>n.click());
  await show(page,2027,1);await show(leave,2027,1);
  const styles=async p=>p.evaluate(async()=>{
   await document.fonts.ready;
   const spec={dialog:'#calendar-dialog',title:'#calendar-title',select:'.calendar-nav select',prev:'#calendar-prev',next:'#calendar-next',week:'.calendar-week',day:'.calendar-day[data-date="2027-01-04"]',number:'.calendar-day[data-date="2027-01-04"] > span',card:'#calendar-content',close:'#calendar-footer button'};
   const common=['fontFamily','fontSize','fontWeight','lineHeight','backgroundColor','color','borderTopWidth','borderTopStyle','borderTopColor','borderRadius','padding','textAlign','textAlignLast'];
   return Object.fromEntries(Object.entries(spec).map(([name,selector])=>{const n=document.querySelector(selector),s=getComputedStyle(n),r=n.getBoundingClientRect();return[name,{style:Object.fromEntries(common.map(k=>[k,s[k]])),box:[r.x,r.y,r.width,r.height]}];}));
  });
  const [actual,reference]=await Promise.all([styles(page),styles(leave)]);
  for(const name of ['dialog','title','select','prev','next','day','close'])assert.deepEqual(actual[name].style,reference[name].style,name+' must preserve leave typography/colors');
  for(const k of ['fontFamily','fontSize','fontWeight','color'])assert.equal(actual.week.style[k],reference.week.style[k]);
  assert.deepEqual(actual.title.box,reference.title.box);for(const name of ['select','prev','next'])for(const index of [0,2,3])assert.equal(actual[name].box[index],reference[name].box[index]);
  assert.equal(actual.close.box[2],reference.close.box[2]);assert.equal(actual.close.box[1]+actual.close.box[3],reference.close.box[1]+reference.close.box[3]);assert.ok(actual.close.box[3]>=80);
  for(const k of ['fontFamily','fontSize','fontWeight','lineHeight','color'])assert.equal(actual.number.style[k],reference.number.style[k],'date '+k);
  for(const k of ['backgroundColor','borderRadius','padding'])assert.equal(actual.card.style[k],reference.card.style[k]);
  assert.ok(await page.locator('.calendar-week').evaluate(n=>{const a=n.getBoundingClientRect(),b=document.getElementById('calendar-content').getBoundingClientRect();return n.parentElement.id==='calendar-content'&&a.top>=b.top&&a.left>=b.left&&a.right<=b.right;}));
  // Compare actual holiday/weekend colors to leave, including substitutes/citizen holidays.
  const colors=p=>p.locator('#calendar-grid .calendar-day').evaluateAll(nodes=>nodes.map(n=>[n.dataset.date,n.dataset.holiday,n.dataset.saturday,getComputedStyle(n.querySelector(':scope > span')).color]));
  for(const [year,month]of[[2027,1],[2026,5],[2015,9],[2024,2]]){await show(page,year,month);await show(leave,year,month);assert.deepEqual(await colors(page),await colors(leave),'holiday colors '+year+'/'+month);}
  await show(page,2027,1);await show(leave,2027,1);
  const pair=await context.newPage();await pair.setViewportSize({width:width*2,height});const left=await leave.screenshot(),right=await page.screenshot();
  await pair.setContent(`<body style="margin:0;display:flex"><img width="${width}" height="${height}" src="data:image/png;base64,${left.toString('base64')}"><img width="${width}" height="${height}" src="data:image/png;base64,${right.toString('base64')}"></body>`);
  await pair.screenshot({path:path.join(__dirname,`.verify-calendar-compare-${width}-${theme}.png`)});await pair.close();await leave.close();await page.bringToFront();
  }
  // Every possible deadline cell, including overlaps and all six rows, must fit.
  await page.clock.setFixedTime(new Date('2026-04-26T12:00:00+09:00'));
  await page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));const start=document.getElementById('start-date');start.value='2026/04/30';start.dispatchEvent(new Event('change',{bubbles:true}));});await show(page,2026,5);
  const geometry=()=>page.evaluate(()=>['#calendar-content','#calendar-slider','#calendar-grid','#calendar-close',...Array.from({length:31},(_,i)=>`#calendar-grid [data-date="2026-05-${String(i+1).padStart(2,'0')}"]`)].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return[r.x,r.y,r.width,r.height];}));
  const initialLayout=await geometry();
  for(let day=1;day<=31;day++){
   const result=await page.evaluate(day=>{const n=document.getElementById('days');n.value=String(day).padStart(2,'0');n.dispatchEvent(new Event('change',{bubbles:true}));const content=document.getElementById('calendar-content'),slider=document.getElementById('calendar-slider').getBoundingClientRect(),cells=[...document.querySelectorAll('#calendar-grid button')],deadline=cells.find(n=>n.dataset.deadline==='true');content.scrollTop=999;return{date:deadline?.dataset.date,noScroll:content.scrollTop===0&&content.scrollHeight<=content.clientHeight+1,fit:cells.every(n=>{const r=n.getBoundingClientRect(),number=n.querySelector(':scope > span').getBoundingClientRect(),label=n.querySelector('small').getBoundingClientRect();return r.height>=44&&r.bottom<=slider.bottom+1&&number.bottom<=r.bottom&&(!n.querySelector('small').textContent||label.top>=slider.top&&label.bottom<=number.top);}),close:document.getElementById('calendar-close').getBoundingClientRect().bottom<=innerHeight};},day);
   assert.equal(result.date,`2026-05-${String(day).padStart(2,'0')}`);assert.ok(result.noScroll&&result.fit&&result.close,JSON.stringify({day,...result}));assert.deepEqual(await geometry(),initialLayout);
  }
  for(const [today,offset]of[['2026-05-16',15],['2026-05-26',5]]){
   await page.clock.setFixedTime(new Date(today+'T12:00:00+09:00'));await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
   const last=page.locator('#calendar-grid [data-date="2026-05-31"]');assert.equal(await last.getAttribute('data-offset'),String(offset));assert.equal(await last.locator('small').textContent(),`${offset}日後期限日`);
   assert.ok(await last.evaluate(n=>{const r=n.querySelector('small').getBoundingClientRect(),number=n.querySelector(':scope > span').getBoundingClientRect(),previous=document.querySelector('#calendar-grid [data-date="2026-05-24"] > span').getBoundingClientRect();return r.bottom<=number.top&&r.top>=previous.bottom;}));assert.deepEqual(await geometry(),initialLayout);
  }
  await page.screenshot({path:path.join(__dirname,`.verify-calendar-fixed-${width}-${theme}.png`)});
  for(const month of [2,8]){await show(page,2026,month);assert.deepEqual(await page.evaluate(()=>['#calendar-content','#calendar-slider','#calendar-grid','#calendar-close'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return[r.x,r.y,r.width,r.height];})),initialLayout.slice(0,4));}
  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00+09:00'));await page.locator('#start-date').evaluate(n=>{n.value='2026/12/27';n.dispatchEvent(new Event('change',{bubbles:true}));});await page.locator('#days').evaluate(n=>{n.value='05';n.dispatchEvent(new Event('change',{bubbles:true}));});
  await show(page,2026,12);const original=await page.locator('#start-date').inputValue();
  await page.evaluate(()=>{window.touchTrace=[];for(const type of ['pointerdown','pointerup','pointercancel','gotpointercapture','lostpointercapture','touchstart','touchmove','touchend','touchcancel'])document.getElementById('calendar-slider').addEventListener(type,e=>window.touchTrace.push({type,trusted:e.isTrusted,target:e.target.id||e.target.className||e.target.tagName}),true);});
  const cdp=chrome?await context.newCDPSession(page):null;
  const send=params=>chrome?cdp.send('Input.dispatchTouchEvent',params):page._connection.toImpl(page).delegate._pageProxySession.send('Input.dispatchTouchEvent',params);
  const settle=(year,month)=>page.waitForFunction(({year,month})=>document.getElementById('calendar-year').value===String(year)&&document.getElementById('calendar-month').value===String(month)&&Math.abs(new DOMMatrix(getComputedStyle(document.getElementById('calendar-track')).transform).m41+document.getElementById('calendar-slider').clientWidth)<.3,{year,month});
  async function swipe(direction,fraction=.48,cancel=false,{dy=0,steps=8,delay=20,hold=0}={}){
   const point=await page.locator('#calendar-slider').evaluate((v,direction)=>{document.getElementById('calendar-content').scrollTop=0;const b=v.getBoundingClientRect(),targetX=b.x+b.width*(direction<0?.74:.26),targetY=b.y+125;const cells=[...document.querySelectorAll('#calendar-grid button')].map(n=>n.getBoundingClientRect()).filter(r=>r.top>=b.top&&r.bottom<=innerHeight-80).sort((a,c)=>Math.abs(a.x+a.width/2-targetX)+Math.abs(a.y+a.height/2-targetY)-Math.abs(c.x+c.width/2-targetX)-Math.abs(c.y+c.height/2-targetY));const r=cells[0];return{x:r.x+r.width/2,y:r.y+r.height/2,width:v.clientWidth};},direction);
   await send({type:'touchStart',touchPoints:[{x:point.x,y:point.y,id:1}]});
   const originalY=await page.locator('#calendar-grid').evaluate(n=>n.getBoundingClientRect().y);
   for(let step=1;step<=steps;step++){await send({type:'touchMove',touchPoints:[{x:point.x+direction*point.width*fraction*step/steps,y:point.y+dy*step/steps,id:1}]});if(delay)await page.waitForTimeout(delay);if(steps>2&&step===Math.ceil(steps/2)){const delta=await page.locator('#calendar-track').evaluate(n=>new DOMMatrix(getComputedStyle(n).transform).m41+document.getElementById('calendar-slider').clientWidth);assert.ok(Math.abs(delta-direction*point.width*fraction*step/steps)<3,'Real touch must follow the finger mid-swipe: '+delta);await page.evaluate(()=>dispatchEvent(new Event('resize')));}if(steps>2){assert.equal(await page.locator('#calendar-grid').evaluate(n=>n.getBoundingClientRect().y),originalY);assert.equal(await page.locator('#calendar-content').evaluate(n=>n.scrollTop),0);}}
   if(hold)await page.waitForTimeout(hold);
   if(cancel)await page.locator('#calendar-slider').dispatchEvent('touchcancel',{touches:[]});
   await send({type:'touchEnd',touchPoints:chrome?[]:[{x:point.x+direction*point.width*fraction,y:point.y+dy,id:1}]});
  }
  await swipe(-1);await settle(2027,1).catch(async error=>{console.error(JSON.stringify(await page.evaluate(()=>({month:document.getElementById('calendar-month').value,trace:window.touchTrace})),null,2));throw error;});assert.equal(await page.locator('#start-date').inputValue(),original);assert.equal(await page.locator('#calendar-dialog').isVisible(),true);
  await swipe(1);await settle(2026,12);await swipe(-1,.06);await settle(2026,12);await swipe(-1,.4,true);await settle(2026,12).catch(async e=>{console.error(await page.evaluate(()=>({month:document.getElementById('calendar-month').value,trace:window.touchTrace.slice(-20)})));throw e;});
  await swipe(0,0,false,{dy:-100});await settle(2026,12);assert.equal(await page.locator('#calendar-dialog').isVisible(),true);assert.equal(await page.locator('#start-date').inputValue(),original);
  await swipe(-1,.48,false,{dy:80});await settle(2027,1).catch(async e=>{console.error(await page.evaluate(()=>({month:document.getElementById("calendar-month").value,transform:document.getElementById("calendar-track").style.transform,trace:window.touchTrace.slice(-22)})));throw e;});await swipe(1);await settle(2026,12);
  await swipe(-1,.14,false,{steps:2,delay:0});await settle(2027,1);await swipe(1);await settle(2026,12);
  await swipe(-1,.14,false,{steps:8,delay:35,hold:130});await settle(2026,12);
  const trace=await page.evaluate(()=>window.touchTrace);assert.ok(trace.some(e=>e.type==='touchmove'&&e.trusted),'Trusted touch movement must be exercised');assert.ok(trace.some(e=>e.type==='lostpointercapture'&&e.target!=='calendar-slider'),'Child implicit capture transfer must be exercised');
  await page.locator('#calendar-next').tap();await settle(2027,1);assert.equal(await page.locator('#calendar-grid [data-offset="5"]').getAttribute('data-deadline'),'true',JSON.stringify(await page.evaluate(()=>({start:document.getElementById('start-date').value,days:document.getElementById('days').value,result:document.getElementById('result').textContent,deadline:document.querySelector('#calendar-grid [data-deadline=true]')?.dataset.date}))));
  await page.evaluate(()=>{window.selectionChanges=[];document.getElementById('calendar-date').addEventListener('change',()=>{window.selectionChanges.push({value:document.getElementById('calendar-date').value,time:performance.now(),selected:document.querySelector('#calendar-grid [aria-pressed=true]')?.dataset.date});});document.getElementById('calendar-dialog').addEventListener('close',()=>window.selectionClosed=performance.now());});
  await page.locator('#calendar-grid [data-date="2027-01-02"]').tap();assert.equal(await page.locator('#calendar-dialog').isVisible(),true);assert.equal(await page.locator('#calendar-grid [aria-pressed=true]').getAttribute('data-date'),'2027-01-02');assert.equal(await page.locator('#start-date').inputValue(),original);assert.equal(await page.locator('#result').textContent(),'2027/01/01');assert.equal(await page.evaluate(()=>window.selectionChanges.length),0);
  assert.ok(await page.locator('#calendar-grid [aria-pressed=true]').evaluate(n=>getComputedStyle(n).backgroundColor===getComputedStyle(document.getElementById('calendar-dialog')).getPropertyValue('--selected-bg').trim()||getComputedStyle(n).boxShadow.includes('inset')));
  await page.waitForTimeout(300);assert.equal(await page.locator('#calendar-dialog').isVisible(),true);await page.locator('#calendar-grid [data-date="2027-01-03"]').tap();assert.equal(await page.locator('#calendar-grid [aria-pressed=true]').getAttribute('data-date'),'2027-01-03');assert.equal(await page.locator('#start-date').inputValue(),original);
  await swipe(1);await settle(2026,12);await swipe(-1);await settle(2027,1);assert.equal(await page.locator('#calendar-grid [aria-pressed=true]').getAttribute('data-date'),'2027-01-03');assert.equal(await page.evaluate(()=>window.selectionChanges.length),0);
  const close=await page.locator('#calendar-close').boundingBox();assert.ok(close.height>=80);await page.touchscreen.tap(close.x+close.width*.9,close.y+close.height*.85);await page.locator('#calendar-dialog').waitFor({state:'hidden'});assert.equal(await page.locator('#start-date').inputValue(),'2027/01/03');assert.equal(await page.locator('#result').textContent(),'2027/01/08');await page.locator('#calendar-close').evaluate(n=>n.click());assert.equal(await page.evaluate(()=>window.selectionChanges.length),1);
  await page.locator('#calendar-open').tap();await page.locator('#calendar-grid [data-date="2027-01-04"]').tap();await page.keyboard.press('Escape');assert.equal(await page.locator('#start-date').inputValue(),'2027/01/03');await page.locator('#calendar-open').tap();assert.equal(await page.locator('#calendar-grid [aria-pressed=true]').getAttribute('data-date'),'2027-01-03');await page.locator('#calendar-close').tap();
  assert.deepEqual(errors,[]);console.log(`PASS ${chrome?'Chromium':'WebKit'} ${width} ${theme}: six weeks/31 deadline positions, overlapping labels, fixed geometry, native touch swipes, persistent orange preview, close-only commit, Escape cancellation and 80px close target`);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
