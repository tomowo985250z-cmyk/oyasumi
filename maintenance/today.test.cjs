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
   await page.locator('#start-date').fill('2000/01/31');for(const[id,value]of[['years','1'],['months','1'],['days','1']])await page.locator('#'+id).fill(value);
   await page.clock.setFixedTime(new Date('2026-12-25T15:01:00Z'));
   await page.evaluate(()=>{window.datePickerOpened=0;document.getElementById('calendar-date').showPicker=()=>window.datePickerOpened++;document.getElementById('calendar-date').focus();});
   const before=await page.evaluate(()=>({mode:document.querySelector('main').dataset.mode,url:location.href,period:['years','months','days'].map(id=>document.getElementById(id).value)}));
   await page.locator('#today').tap();
   assert.equal(await page.locator('#start-date').inputValue(),'2026/12/26');assert.equal(await page.locator('#calendar-date').inputValue(),'2026-12-26');assert.equal(await page.locator('#result').textContent(),'2028/01/27');
   assert.deepEqual(await page.evaluate(()=>({mode:document.querySelector('main').dataset.mode,url:location.href,period:['years','months','days'].map(id=>document.getElementById(id).value)})),before);
   assert.equal(await page.evaluate(()=>window.datePickerOpened),0);assert.notEqual(await page.evaluate(()=>document.activeElement.id),'calendar-date');
   await page.clock.setFixedTime(new Date('2026-12-26T15:01:00Z'));await page.locator('#today').tap();assert.equal(await page.locator('#start-date').inputValue(),'2026/12/27');assert.equal(await page.locator('#result').textContent(),'2028/01/28');
   await page.locator('#start-date').fill('invalid');await page.locator('#today').tap();assert.equal(await page.locator('#error').textContent(),'');assert.equal(await page.locator('#result').textContent(),'2028/01/28');
   console.log(`PASS WebKit ${width}x${height} ${theme}: today at tap time, immediate result, period/screen preserved, no calendar activation`);
  }await context.close();
 }
}finally{await browser.close();server.close();}})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
