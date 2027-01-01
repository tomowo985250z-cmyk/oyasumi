const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {webkit,chromium}=require('../../webkit-tools/core/package');
let previousCache=true;
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',file=path.resolve(__dirname,name);if(!file.startsWith(__dirname+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'})[path.extname(file)]||'application/octet-stream');const data=fs.readFileSync(file);res.end(name==='sw.js'&&previousCache?data.toString().replace("CACHE=PREFIX+'v45'","CACHE=PREFIX+'v44'"):data);});
async function check(page){
 return page.evaluate(()=>{
  const errors=[],same=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))errors.push({label,expected:b,actual:a});},$=id=>document.getElementById(id),fire=id=>$(id).dispatchEvent(new Event('input',{bubbles:true})),set=(id,value)=>{$(id).value=String(value);fire(id);},options=id=>[...$(id).options].filter(o=>o.value).map(o=>Number(o.value)),sorted=ns=>[...new Set(ns)].sort((a,b)=>a-b);
  let cases=0;
  for(const mode of ['airframe','engine']){
   document.querySelector(`[data-mode=${mode}]`).click();document.querySelector('[data-tab=identify]').click();const D=mode==='engine'?EngineFastenerData:FastenerData,G=mode==='engine'?EngineFastenerGuide:FastenerGuide;
   $('part-type').value='bolt';$('part-type').dispatchEvent(new Event('change'));
   for(const thread of D.threads)for(const delta of [-.3001,-.3,0,.3,.3001]){
    const mm=thread.mm+delta;set('diameter',mm);const rows=D.candidates(mm).filter(r=>mode!=='engine'||D.tables.bolt.rows.some(x=>x.id===r.id)||D.tables.lock.rows.some(x=>x.id===r.id));
    same(options('pitch'),sorted(rows.map(r=>r.tpi)),mode+' bolt '+mm);same($('pitch').disabled,!rows.length,'bolt empty disabled');
    if(rows.length){$('pitch').value=String(rows[0].tpi);$('bolt-form').requestSubmit();same([...$('candidate-results').querySelectorAll('strong')].map(n=>n.textContent),rows.filter(r=>r.tpi===rows[0].tpi).map(r=>r.id),'bolt unchanged candidates');}
    cases++;
   }
   set('diameter',6.35);$('pitch').value='28';set('diameter',6.36);same($('pitch').value,'28','compatible value kept');set('diameter',7.9375);same($('pitch').value,'','incompatible value reset');$('pitch').value='999';same($('pitch').value,'','unsupported unselectable');
   for(const invalid of ['',0,-1,'abc']){set('diameter',invalid);same(options('pitch'),[],'invalid diameter empty');same($('pitch').value,'','invalid resets');}
   for(const [kind,config]of Object.entries(G.kinds)){
    if(kind==='bolt'||!config.pitch)continue;$('part-type').value=kind;$('part-type').dispatchEvent(new Event('change'));
    const fixtures=config.spec?D.tables[kind].rows.map(r=>r.referenceMM):kind==='gasket'?[NaN]:D.threads.map(r=>r.mm);
    for(const mm of sorted(fixtures)){
     if(kind!=='gasket')set(config.thread?'guide-thread-mm':'guide-mm',mm);if(config.thread)set('guide-mm',6.35);
     const all=sorted([...D.threads.map(r=>r.tpi),...D.tables[kind].rows.map(r=>r.tpi||Number(r.id))].filter(n=>Number.isFinite(n)&&n>0));
     const input={mm:config.thread?6.35:mm,threadMM:mm,mode:'tpi',standard:'NPT',taper:'confirmed'},expected=all.filter(pitch=>G.matches(kind,{...input,pitch}).length);
     same(options('guide-pitch'),expected,mode+' '+kind+' '+mm);same($('guide-pitch').disabled,!expected.length,'guide disabled');
     if(expected.length){$('guide-pitch').value=String(expected[0]);if(config.spec){$('guide-standard').value='NPT';$('guide-taper').value='confirmed';}$('guide-form').requestSubmit();same($('guide-results').querySelectorAll('.candidate').length,G.matches(kind,{...input,pitch:expected[0]}).length,'guide unchanged candidates');}
     cases++;
    }
    if(kind!=='gasket'){
     const field=config.thread?'guide-thread-mm':'guide-mm';set(field,config.spec?D.tables[kind].rows[0].referenceMM:mode==='engine'?4.1656:kind==='pitot'?11.1125:9.525);
     const available=options('guide-pitch');if(available.length){$('guide-pitch').value=String(available[0]);fire(field);same($('guide-pitch').value,String(available[0]),'guide compatible kept');}
     set(field,'');same($('guide-pitch').value,'','guide invalid reset');same(options('guide-pitch'),[],'guide no diameter');
     if(config.thread){set('guide-thread-mm',11.1125);set('guide-mm','');same(options('guide-pitch'),[20],'thread diameter filters without pipe measurement');}
    }
   }
  }
  document.querySelector('[data-mode=airframe]').click();same($('pitch').value,'','mode reset');same(options('pitch'),[],'mode options reset');
  return {errors,cases};
 });
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));try{for(const name of process.env.TPI_URL?['edge']:['webkit','edge']){
 const browser=await(name==='webkit'?webkit.launch({headless:true}):chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}));try{for(const width of process.env.TPI_URL?[375]:[375,390])for(const theme of process.env.TPI_URL?['dark']:['light','dark']){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,colorScheme:theme,serviceWorkers:name==='edge'?'allow':'block'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.TPI_URL||`http://127.0.0.1:${server.address().port}/`);await page.locator('#theme').selectOption(theme);const result=await check(page);assert.deepEqual(result.errors,[]);assert.ok(result.cases>300);
  await page.locator('#diameter').fill('6.35');await page.locator('#pitch').selectOption('28');await page.locator('#bolt-form>button').tap();assert.deepEqual(await page.locator('#candidate-results strong').allTextContents(),['1/4-28']);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(name==='edge'){
   await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
   if(!process.env.TPI_URL&&previousCache){assert.deepEqual(await page.evaluate(()=>caches.keys()),['fastener-guide-0e2ac8cc5565f46b-v44']);previousCache=false;await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration(),changed=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));await r.update();await changed;});}
   for(let attempt=0;attempt<100;attempt++){if(JSON.stringify(await page.evaluate(()=>caches.keys()))===JSON.stringify(['fastener-guide-0e2ac8cc5565f46b-v45']))break;await page.waitForTimeout(100);}
   assert.deepEqual(await page.evaluate(()=>caches.keys()),['fastener-guide-0e2ac8cc5565f46b-v45']);await context.setOffline(true);await page.reload();const offline=await check(page);assert.deepEqual(offline.errors,[]);
  }
  assert.deepEqual(errors,[]);console.log(`PASS ${name} ${width} ${theme}: ${result.cases} diameter/TPI cases, ascending registered choices, resets/preservation, unchanged matching${name==='edge'?', v45 cache and offline':''}`);await context.close();
 }}finally{await browser.close();}
}}finally{server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
