const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {webkit}=require('../../webkit-tools/core/package');
const server=http.createServer((req,res)=>{const root=path.resolve(__dirname,'..'),url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await webkit.launch({headless:true});try{
 for(const[width,height]of process.env.DEADLINE_WIDTH==='375'?[[375,667]]:process.env.DEADLINE_WIDTH==='390'?[[390,844]]:[[375,667],[390,844]])for(const theme of process.env.DEADLINE_THEME?[process.env.DEADLINE_THEME]:['light','dark']){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'Asia/Tokyo',colorScheme:theme}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-27T12:00:00+09:00'));await page.goto(process.env.OYASUMI_TEST_URL||`http://127.0.0.1:${server.address().port}/maintenance/`);await page.locator('[data-mode=date]').tap();await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  const set=(id,value)=>page.locator('#'+id).evaluate((input,value)=>{input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));},value);
  const show=async(year,month)=>{await page.locator('#calendar-year').selectOption(String(year));await page.locator('#calendar-month').selectOption(String(month));};
  const marker=date=>page.locator(`#calendar-grid [data-date="${date}"]`);
  const circle=node=>node.locator(':scope > span').evaluate(n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return{width:r.width,height:r.height,border:s.borderTopWidth,color:s.borderTopColor,background:s.backgroundColor,position:[r.x,r.y]};});
  await page.locator('#calendar-open').tap();assert.equal(await page.locator('#calendar-track [data-deadline]').count(),0);const blue=await circle(page.locator('#calendar-grid [aria-current=date]'));await show(2027,1);
  const before=await circle(marker('2027-01-01'));
  for(const[days,date,offset]of[['05','2027-01-01','5'],['06','2027-01-02',null],['15','2027-01-11','15']]){
   await set('days',days);assert.equal(await page.locator('#result').textContent(),date.replaceAll('-','/'));assert.equal(await page.locator('#calendar-grid [data-deadline=true]').count(),1);const day=marker(date);
   assert.equal(await day.getAttribute('data-deadline'),'true');assert.equal(await day.locator(':scope > span').count(),1);assert.equal(await day.getAttribute('data-offset'),offset);
   const c=await circle(day);assert.deepEqual([c.width,c.height,c.border],[blue.width,blue.height,blue.border]);assert.equal(c.background,'rgba(0, 0, 0, 0)');
   const label=await day.locator('small').textContent();assert.ok(label.includes('期限日'));if(offset)assert.ok(label.includes(offset+'日後'));
   assert.equal(c.color,await day.locator('small').evaluate(n=>getComputedStyle(n).color));
   assert.ok(await day.evaluate(n=>{const r=n.getBoundingClientRect(),viewport=document.getElementById('calendar-slider').getBoundingClientRect(),number=n.querySelector(':scope > span').getBoundingClientRect(),label=n.querySelector('small'),ranges=[...label.children].length?[...label.children]:[label];return ranges.every(text=>{const range=document.createRange();range.selectNodeContents(text);const a=range.getBoundingClientRect();return a.top>=viewport.top && a.bottom<=number.top && a.left>=r.left && a.right<=r.right;});}),'Deadline labels fit above the circle');
   if(days!=='05'){assert.equal(await marker('2027-01-01').getAttribute('data-deadline'),null);assert.equal(await marker('2027-01-01').getAttribute('data-offset'),'5');}
   if(days==='15')await page.screenshot({path:path.join(__dirname,`.verify-deadline-${width}-${theme}.png`)});
  }
  assert.deepEqual((await circle(marker('2027-01-01'))).position,before.position,'Adding/removing labels does not move dates');
  await set('days','00');assert.equal(await page.locator('#calendar-track [data-deadline]').count(),0);assert.equal(await marker('2027-01-11').getAttribute('data-offset'),'15');await page.locator('#calendar-close').tap();
  await page.locator('#start-date').fill('2024/01/31');await set('months','01');await page.locator('#calendar-open').tap();await show(2024,2);assert.equal(await marker('2024-02-29').getAttribute('data-deadline'),'true');
  await page.locator('#start-date').evaluate(n=>{n.value='2024/02/29';n.dispatchEvent(new Event('change',{bubbles:true}));});await set('years','01');assert.equal(await marker('2024-02-29').getAttribute('data-deadline'),null);await show(2025,2);assert.equal(await marker('2025-02-28').getAttribute('data-deadline'),'true');await page.locator('#calendar-close').tap();
  await page.locator('#start-date').fill('invalid');await page.locator('#calendar-open').tap();assert.equal(await page.locator('#calendar-track [data-deadline]').count(),0);await page.locator('#calendar-close').tap();
  await page.locator('#date-clear').tap();assert.equal(await page.locator('#calendar-track [data-deadline]').count(),0);
  // Actual digit interaction must update the deadline before opening the calendar.
  for(const[place,value]of[['tens','0'],['ones','5']]){await page.locator(`[data-period=days] [data-place=${place}]`).focus();await page.keyboard.press(value);}
  await page.locator('#today').tap();await page.locator('#calendar-open').tap();await show(2027,1);assert.equal(await marker('2027-01-01').getAttribute('data-deadline'),'true');
  assert.deepEqual(errors,[]);console.log(`PASS WebKit ${width} ${theme}: immediate deadline replacement/removal, one ring on 5/15-day overlaps, stable date positions, year-end/leap adjustment, errors/clear/Today/wheels`);await context.close();
 }
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
