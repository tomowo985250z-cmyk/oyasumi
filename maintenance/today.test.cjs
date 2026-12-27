const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {webkit}=require('../../webkit-tools/core/package');
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),file=path.resolve(__dirname,'..','.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));if(!file.startsWith(path.resolve(__dirname,'..')+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await webkit.launch({headless:true});try{
 for(const[width,height]of[[375,667],[390,844]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'Asia/Tokyo'}),page=await context.newPage();
  await page.clock.setFixedTime(new Date('2026-12-25T14:59:00Z'));
  await page.goto(process.env.OYASUMI_TEST_URL||`http://127.0.0.1:${server.address().port}/maintenance/`);await page.locator('[data-mode=date]').tap();
  assert.equal(await page.locator('#start-date').inputValue(),'2026/12/25');
  for(const theme of['light','dark']){
   await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
   await page.locator('#start-date').fill('2000/01/31');for(const[id,value]of[['years','1'],['months','1'],['days','1']])await page.locator('#'+id).evaluate((input,value)=>{input.value=value.padStart(2,'0');input.dispatchEvent(new Event('change',{bubbles:true}));},value);
   await page.clock.setFixedTime(new Date('2026-12-25T15:01:00Z'));
   await page.evaluate(()=>{
    window.dateEvents=[];window.todayEvents=[];
    if(window.dateTraceInstalled)return;window.dateTraceInstalled=true;
    for(const type of ['pointerdown','pointerup','touchstart','touchend','mousedown','click','focusin'])document.addEventListener(type,event=>{
     if(event.target.closest?.('#calendar-date,.calendar-trigger'))window.dateEvents.push({type,target:event.target.id,trusted:event.isTrusted});
     if(event.target.closest?.('#today'))window.todayEvents.push({type,prevented:event.defaultPrevented,trusted:event.isTrusted});
    },true);
   });
   const before=await page.evaluate(()=>({mode:document.querySelector('main').dataset.mode,url:location.href,period:['years','months','days'].map(id=>document.getElementById(id).value)}));
   await page.locator('#today').tap();
   assert.equal(await page.locator('#start-date').inputValue(),'2026/12/26');assert.equal(await page.locator('#calendar-date').inputValue(),'2026-12-26');assert.equal(await page.locator('#result').textContent(),'2026/12/27');
   assert.deepEqual(await page.evaluate(()=>({mode:document.querySelector('main').dataset.mode,url:location.href,period:['years','months','days'].map(id=>document.getElementById(id).value)})),before);
   assert.deepEqual(await page.evaluate(()=>window.dateEvents),[]);assert.notEqual(await page.evaluate(()=>document.activeElement.id),'calendar-date');
   const pointer=await page.evaluate(()=>window.todayEvents.find(event=>event.type==='pointerdown'&&event.trusted));
   assert.equal(pointer?.prevented,true,'Today must cancel native activation at pointerdown, before click/focus');
   assert.equal(await page.evaluate(()=>window.todayEvents.filter(event=>event.type==='click').length),1,'one tap must update once, with no duplicate compatibility click');
   await page.clock.setFixedTime(new Date('2026-12-26T15:01:00Z'));await page.locator('#today').tap();assert.equal(await page.locator('#start-date').inputValue(),'2026/12/27');assert.equal(await page.locator('#result').textContent(),'2026/12/28');
   await page.locator('#start-date').fill('invalid');await page.locator('#today').tap();assert.equal(await page.locator('#error').textContent(),'');assert.equal(await page.locator('#result').textContent(),'2026/12/28');
   // A wide transparent date control must not steal the Today button's tap area.
   const overlap=await page.addStyleTag({content:'.calendar-trigger input{width:240px!important}'});
   const box=await page.locator('#today').boundingBox();
   for(const[x,y]of[[.5,.5],[.15,.5],[.85,.5],[.5,.15],[.5,.85]]){
    assert.equal(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id,{x:box.x+box.width*x,y:box.y+box.height*y}),'today','transparent picker must not cover Today');
    await page.touchscreen.tap(box.x+box.width*x,box.y+box.height*y);
   }
   await overlap.evaluate(node=>node.remove());assert.deepEqual(await page.evaluate(()=>window.dateEvents),[]);
   // Only the explicit calendar button opens the app calendar.
   await page.locator('#calendar-open').tap();assert.equal(await page.locator('#calendar-dialog').isVisible(),true);
   await page.locator('#calendar-close').tap();assert.equal(await page.locator('#calendar-dialog').isVisible(),false);
   await page.evaluate(()=>window.dateEvents=[]);await page.locator('#today').tap();assert.deepEqual(await page.evaluate(()=>window.dateEvents),[]);assert.notEqual(await page.evaluate(()=>document.activeElement.id),'calendar-date');assert.equal(await page.locator('#calendar-dialog').isVisible(),false);
   await page.locator('#start-date').fill('2000/01/01');await page.locator('#today').focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#start-date').inputValue(),'2026/12/27');assert.equal(await page.locator('#result').textContent(),'2026/12/28');
   console.log(`PASS WebKit ${width}x${height} ${theme}: early native-event cancellation, real tap targets including overlap, zero calendar events on Today, direct calendar activation, unchanged period/screen`);
  }await context.close();
 }
}finally{await browser.close();server.close();}})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
