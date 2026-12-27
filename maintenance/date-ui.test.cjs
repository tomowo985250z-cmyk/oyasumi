const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const {webkit}=require('../../webkit-tools/core/package');
const root=path.resolve(__dirname,'..'),oldCss=execFileSync('git',['show','3109b1f:maintenance/style.css'],{cwd:root,encoding:'utf8'});
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await webkit.launch({headless:true});try{
 for(const [width,height]of[[375,667],[390,844]])for(const theme of['light','dark']){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,colorScheme:theme}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.OYASUMI_TEST_URL||`http://127.0.0.1:${server.address().port}/maintenance/`);await page.locator('[data-mode=date]').tap();await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);await page.evaluate(()=>document.fonts.ready);
  const box=()=>page.evaluate(()=>Object.fromEntries(['.start-panel','#calendar-open','.date-parts','#date-clear'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return[s,{x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom}];})));
  const current=await box();assert.equal(await page.locator('.date-add').count(),0);assert.equal(await page.locator('.start-panel > label').evaluate(n=>getComputedStyle(n).textAlign),'center');
  const baseline=await page.addStyleTag({content:oldCss+'\n#date-panel #date-clear{grid-row:auto}'});await page.locator('.date-parts').evaluate(n=>{const plus=document.createElement('div');plus.className='date-add';plus.textContent='+';n.before(plus);});
  const previous=await box();assert.deepEqual(current['.start-panel'],previous['.start-panel']);assert.deepEqual(current['#calendar-open'],previous['#calendar-open']);assert.equal(current['#date-clear'].bottom,previous['#date-clear'].bottom);assert.ok(current['.date-parts'].y<previous['.date-parts'].y);assert.ok(current['#date-clear'].y<previous['#date-clear'].y);
  await baseline.evaluate(n=>n.remove());await page.locator('.date-add').evaluate(n=>n.remove());
  await page.screenshot({path:path.join(__dirname,`.verify-date-ui-${width}-${theme}.png`)});
  await page.locator('[data-mode=converter]').tap();const frame=page.frameLocator('#converter-frame');await frame.locator('#result-placeholder').waitFor();
  const placeholder=frame.locator('#result-placeholder'),status=frame.locator('#result-state');assert.equal(await placeholder.textContent(),'未入力');assert.equal(await status.textContent(),'入力中');
  const style=()=>placeholder.evaluate(n=>{const s=getComputedStyle(n),r=n.getBoundingClientRect();return[s.fontSize,s.fontWeight,s.color,r.x,r.y,r.width,r.height];});const emptyStyle=await style();
  await frame.locator('#selection-open').tap();
  for(const[id,label]of[['unit-wheel','in-lb'],['target-wheel','N·m']]){await frame.locator('#'+id).evaluate((n,label)=>{const options=[...n.querySelectorAll('[role=option]')],index=options.findIndex(o=>o.textContent===label);if(index<0)throw Error(label);n.scrollTop=index*44;n.dispatchEvent(new Event('scroll'));},label);await page.waitForTimeout(200);}
  await frame.locator('#picker-done').tap();assert.equal(await placeholder.textContent(),'入力中');assert.deepEqual(await style(),emptyStyle);
  await frame.locator('[data-key="1"]').tap();assert.equal(await placeholder.isVisible(),false);assert.notEqual(await frame.locator('#primary-result').textContent(),'');
  await frame.locator('[data-key="AC"]').tap();assert.equal(await placeholder.textContent(),'入力中');assert.equal(await placeholder.isVisible(),true);assert.deepEqual(await style(),emptyStyle);
  assert.deepEqual(errors,[]);console.log(`PASS WebKit ${width} ${theme}: plus removed, controls move up, start/calendar coordinates unchanged, centered heading; converter unselected/selected/input/AC labels and styles`);await context.close();
 }
}finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
