const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {webkit,chromium}=require('../../webkit-tools/core/package');
const server=http.createServer((req,res)=>{const root=path.resolve(__dirname,'..'),url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await(process.env.WHEEL_OFFLINE?chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}):webkit.launch({headless:true}));
 try{for(const[width,height]of process.env.WHEEL_WIDTH==='375'?[[375,667]]:process.env.WHEEL_WIDTH==='390'?[[390,844]]:[[375,667],[390,844]])for(const theme of process.env.WHEEL_THEME?[process.env.WHEEL_THEME]:['light','dark']){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,timezoneId:'Asia/Tokyo',colorScheme:theme}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.clock.setFixedTime(new Date('2024-01-31T12:00:00+09:00'));await page.goto(process.env.OYASUMI_TEST_URL||`http://127.0.0.1:${server.address().port}/maintenance/`);await page.locator('[data-mode=date]').tap();await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
  await page.evaluate(async()=>{await document.fonts.ready;await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});
  const wheel=(id,place)=>page.locator(`[data-period=${id}] [data-place=${place}]`);
  const set=async(id,value)=>{for(const[index,place]of['tens','ones'].entries()){await wheel(id,place).focus();await page.keyboard.press(value[index]);}};
  const values=()=>page.evaluate(()=>['years','months','days'].map(id=>document.getElementById(id).value));
  const geometry=()=>page.evaluate(()=>['.result','#date-panel','.start-panel','.date-parts','#date-clear'].map(selector=>document.querySelector(selector).getBoundingClientRect().toJSON()));
  const initial=await geometry();assert.equal(await page.locator('.date-digit-wheel').count(),6);assert.deepEqual(await values(),['00','00','00']);assert.equal(await page.locator('#result').getAttribute('data-confirmed'),'false');
  const defaultColors=await page.locator('[data-period=years]').evaluate(n=>[getComputedStyle(n.querySelector('span')).color,getComputedStyle(n.querySelector('.date-digit-wheel')).color]);
  await set('years','01');assert.equal(await page.locator('#years').inputValue(),'01');
  const green=await page.locator('#date-clear').evaluate(n=>getComputedStyle(n).color);
  assert.deepEqual(await page.locator('[data-period=years]').evaluate(n=>[getComputedStyle(n.querySelector('span')).color,...[...n.querySelectorAll('.date-digit-wheel')].map(n=>getComputedStyle(n).color)]),[green,green,green]);
  await wheel('years','ones').hover();await page.mouse.down();assert.equal(await page.locator('.date-digit-wheel[data-active=true]').count(),1);assert.equal(await wheel('years','ones').getAttribute('data-active'),'true');await page.mouse.up();
  await page.waitForFunction(()=>!document.querySelector('.date-digit-wheel[data-active=true]'));assert.equal(await page.locator('[data-period=years]').getAttribute('data-filled'),'true');
  await set('years','00');assert.deepEqual(await page.locator('[data-period=years]').evaluate(n=>[getComputedStyle(n.querySelector('span')).color,getComputedStyle(n.querySelector('.date-digit-wheel')).color]),defaultColors);
  await set('months','01');assert.equal(await page.locator('#result').textContent(),'2024/02/29');
  assert.deepEqual(await values(),['00','01','00']);await set('years','01');assert.deepEqual(await values(),['01','00','00']);assert.equal(await page.locator('#result').textContent(),'2025/01/31');
  await set('days','01');assert.deepEqual(await values(),['00','00','01']);assert.equal(await page.locator('#result').textContent(),'2024/02/01');assert.equal(await page.locator('.date-part[data-filled=true]').count(),1);
  await page.locator('#start-date').fill('2024/02/29');await set('years','01');assert.equal(await page.locator('#result').textContent(),'2025/02/28');await set('months','01');assert.equal(await page.locator('#result').textContent(),'2024/03/29');
  await set('years','00');assert.deepEqual(await values(),['00','00','00']);assert.equal(await page.locator('#result').textContent(),'2024/02/29');
  await page.locator('#start-date').fill('2024/01/31');for(const [index,id]of['years','months','days'].entries()){await set(id,'99');assert.deepEqual(await values(),['years','months','days'].map(other=>other===id?'99':'00'));assert.equal(await page.locator('#result').textContent(),['2123/01/31','2032/04/30','2024/05/09'][index]);}
  await page.locator('#date-clear').tap();assert.deepEqual(await values(),['00','00','00']);assert.equal(await page.locator('.date-part[data-filled=true]').count(),0);
  // Consecutive native scroll events update calculation immediately and independently.
  for(const id of['years','months','days'])for(const place of['tens','ones']){
   await wheel(id,place).evaluate(node=>{const h=node.clientHeight;for(let digit=1;digit<=9;digit++){node.scrollTop=digit*h;node.dispatchEvent(new Event('scroll'));if(node.getAttribute('aria-valuenow')!==String(digit))throw Error('Dropped wheel update');}});
   assert.equal(await wheel(id,place).getAttribute('aria-valuenow'),'9');
  }
  assert.deepEqual(await values(),['00','00','99']);await page.locator('#date-clear').tap();
  // Real browser wheel scrolling must remain local to its digit container.
  const rowHeight=await wheel('days','ones').evaluate(n=>n.clientHeight);await wheel('days','ones').evaluate((node,distance)=>node.scrollBy({top:distance,behavior:'smooth'}),rowHeight*2);
  await page.waitForFunction(()=>Number(document.querySelector('[data-period=days] [data-place=ones]').getAttribute('aria-valuenow'))>0);
  await page.waitForFunction(()=>!document.querySelector('.date-digit-wheel[data-active=true]'));
  const actual=Number((await values())[2]),expected=new Date('2024-01-31T00:00:00Z');expected.setUTCDate(expected.getUTCDate()+actual);assert.equal(await page.locator('#result').textContent(),expected.toISOString().slice(0,10).replaceAll('-','/'));
  await set('days','02');await set('months','01');await page.locator('#today').tap();assert.equal(await page.locator('#result').textContent(),'2024/02/29');assert.deepEqual(await values(),['00','01','00']);
  await page.locator('[data-mode=calculator]').tap();await page.locator('[data-mode=date]').tap();await page.evaluate(async()=>{await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame);});assert.deepEqual(await values(),['00','01','00']);
  await page.locator('#calendar-open').tap();await page.locator('#calendar-month').selectOption('3');await page.locator('#calendar-grid [data-date="2024-03-01"]').tap();await page.locator('#calendar-close').tap();assert.equal(await page.locator('#result').textContent(),'2024/04/01');assert.deepEqual(await values(),['00','01','00']);await page.locator('#calendar-dialog').waitFor({state:'hidden'});
  await page.waitForFunction(()=>!document.querySelector('.date-digit-wheel[data-active=true]'));
  const display=await page.locator('.date-parts').evaluate(panel=>[...panel.querySelectorAll('.date-digit-wheel')].every(w=>{const r=w.getBoundingClientRect(),value=Number(w.getAttribute('aria-valuenow')),number=w.children[value],range=document.createRange();range.selectNodeContents(number);const n=range.getBoundingClientRect();return n.left>=r.left && n.right<=r.right && n.top>=r.top && n.bottom<=r.bottom && Math.abs(w.scrollTop-value*w.clientHeight)<1;}));assert.ok(display,'Exactly the selected digits fit, without clipping');
  assert.deepEqual(await geometry(),initial);assert.equal(await page.evaluate(()=>scrollX||scrollY),0);assert.equal(await page.locator('dialog[open]').count(),0);
  await wheel('days','ones').evaluate(node=>node.scrollBy({top:node.clientHeight*6,behavior:'smooth'}));await page.locator('#calendar-open').tap();
  const frozen=await values();await page.waitForTimeout(350);assert.deepEqual(await values(),frozen,'Opening the calendar stops background wheel movement');await page.locator('#calendar-close').tap();
  await page.screenshot({path:path.join(__dirname,`.verify-date-wheels-${width}-${theme}.png`)});
  if(process.env.WHEEL_OFFLINE){await page.evaluate(async()=>{await navigator.serviceWorker.ready;});await page.waitForFunction(()=>!!navigator.serviceWorker.controller);await context.setOffline(true);await page.reload();await page.locator('[data-mode=date]').tap();await set('months','01');assert.equal(await page.locator('#result').textContent(),'2024/02/29');}
  assert.deepEqual(errors,[]);console.log(`PASS ${process.env.WHEEL_OFFLINE?'Chromium offline':'WebKit'} ${width} ${theme}: six wheels, 00/01/99 colors, temporary single outline, continuous/native scrolling, month-end/leap arithmetic, Today/calendar preservation, fixed geometry`);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
