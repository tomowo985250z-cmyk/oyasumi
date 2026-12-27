const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {webkit,chromium}=require('../../webkit-tools/core/package');
const server=http.createServer((req,res)=>{const root=path.resolve(__dirname,'..'),url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const chrome=process.env.CALENDAR_ENGINE==='chromium';
 const browser=await(chrome?chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}):webkit.launch({headless:true}));
 try{for(const[width,height]of process.env.CALENDAR_WIDTH==='375'?[[375,667]]:process.env.CALENDAR_WIDTH==='390'?[[390,844]]:[[375,667],[390,844]])for(const theme of process.env.CALENDAR_THEME?[process.env.CALENDAR_THEME]:['light','dark']){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'Asia/Tokyo',colorScheme:theme}),page=await context.newPage(),errors=[];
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
  for(const name of ['dialog','title','select','prev','next','week','day','close'])assert.deepEqual(actual[name].style,reference[name].style,name+' must match leave computed styles');
  for(const name of ['title','select','prev','next','close'])assert.deepEqual(actual[name].box,reference[name].box,name+' must match leave coordinates');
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
  await show(page,2026,12);const original=await page.locator('#start-date').inputValue();
  await page.evaluate(()=>{window.touchTrace=[];for(const type of ['pointerdown','pointerup','pointercancel','gotpointercapture','lostpointercapture','touchstart','touchmove','touchend'])document.getElementById('calendar-slider').addEventListener(type,e=>window.touchTrace.push({type,trusted:e.isTrusted,target:e.target.id||e.target.className||e.target.tagName}),true);});
  const cdp=chrome?await context.newCDPSession(page):null;
  const send=params=>chrome?cdp.send('Input.dispatchTouchEvent',params):page._connection.toImpl(page).delegate._pageProxySession.send('Input.dispatchTouchEvent',params);
  const settle=(year,month)=>page.waitForFunction(({year,month})=>document.getElementById('calendar-year').value===String(year)&&document.getElementById('calendar-month').value===String(month)&&Math.abs(new DOMMatrix(getComputedStyle(document.getElementById('calendar-track')).transform).m41+document.getElementById('calendar-slider').clientWidth)<.3,{year,month});
  async function swipe(direction,fraction=.48,cancel=false){
   const point=await page.locator('#calendar-slider').evaluate((v,direction)=>{document.getElementById('calendar-content').scrollTop=0;const b=v.getBoundingClientRect(),targetX=b.x+b.width*(direction<0?.74:.26),targetY=b.y+125;const cells=[...document.querySelectorAll('#calendar-grid button')].map(n=>n.getBoundingClientRect()).filter(r=>r.top>=b.top&&r.bottom<=innerHeight-80).sort((a,c)=>Math.abs(a.x+a.width/2-targetX)+Math.abs(a.y+a.height/2-targetY)-Math.abs(c.x+c.width/2-targetX)-Math.abs(c.y+c.height/2-targetY));const r=cells[0];return{x:r.x+r.width/2,y:r.y+r.height/2,width:v.clientWidth};},direction);
   await send({type:'touchStart',touchPoints:[{x:point.x,y:point.y,id:1}]});
   for(let step=1;step<=8;step++){await send({type:'touchMove',touchPoints:[{x:point.x+direction*point.width*fraction*step/8,y:point.y,id:1}]});await page.waitForTimeout(20);if(step===4){const delta=await page.locator('#calendar-track').evaluate(n=>new DOMMatrix(getComputedStyle(n).transform).m41+document.getElementById('calendar-slider').clientWidth);assert.ok(Math.abs(delta-direction*point.width*fraction/2)<3,'Real touch must follow the finger mid-swipe: '+delta);await page.evaluate(()=>dispatchEvent(new Event('resize')));}}
   await send({type:cancel?'touchCancel':'touchEnd',touchPoints:chrome?[]:[{x:point.x+direction*point.width*fraction,y:point.y,id:1}]});
  }
  await swipe(-1);await settle(2027,1).catch(async error=>{console.error(JSON.stringify(await page.evaluate(()=>({month:document.getElementById('calendar-month').value,trace:window.touchTrace})),null,2));throw error;});assert.equal(await page.locator('#start-date').inputValue(),original);assert.equal(await page.locator('#calendar-dialog').isVisible(),true);
  await swipe(1);await settle(2026,12);await swipe(-1,.06);await settle(2026,12);await swipe(-1,.4,true);await settle(2026,12);
  const trace=await page.evaluate(()=>window.touchTrace);assert.ok(trace.some(e=>e.type==='touchmove'&&e.trusted),'Trusted touch movement must be exercised');assert.ok(trace.some(e=>e.type==='lostpointercapture'&&e.target!=='calendar-slider'),'Child implicit capture transfer must be exercised');
  await page.locator('#calendar-next').tap();await settle(2027,1);assert.equal(await page.locator('#calendar-grid [data-offset="5"]').getAttribute('data-deadline'),'true');
  await page.locator('#calendar-grid [data-date="2027-01-02"]').tap();assert.equal(await page.locator('#calendar-dialog').isVisible(),false);assert.equal(await page.locator('#start-date').inputValue(),'2027/01/02');assert.equal(await page.locator('#result').textContent(),'2027/01/07');
  assert.deepEqual(errors,[]);console.log(`PASS ${chrome?'Chromium':'WebKit'} ${width} ${theme}: actual leave styles/coordinates/colors, side-by-side screenshot, trusted native touch drag both ways/cancel, child capture transfer, ghost-click prevention and ordinary tap`);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
