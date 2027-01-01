const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {webkit,chromium}=require('../../webkit-tools/core/package');
let previousCache=true;
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',file=path.resolve(__dirname,name);if(!file.startsWith(__dirname+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'})[path.extname(file)]||'application/octet-stream');const data=fs.readFileSync(file);res.end(name==='sw.js'&&previousCache?data.toString().replace("CACHE=PREFIX+'v46'","CACHE=PREFIX+'v45'"):data);});
async function check(page){
 return page.evaluate(()=>{
  const errors=[],same=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))errors.push({label,expected:b,actual:a});},$=id=>document.getElementById(id),set=(id,value)=>{$(id).value=String(value);$(id).dispatchEvent(new Event('input',{bubbles:true}));},options=id=>[...$(id).options].filter(o=>o.value).map(o=>Number(o.value)),sorted=ns=>[...new Set(ns)].sort((a,b)=>a-b);
  let cases=0;
  for(const mode of ['airframe','engine']){
   document.querySelector('[data-mode='+mode+']').click();document.querySelector('[data-tab=identify]').click();const D=mode==='engine'?EngineFastenerData:FastenerData,G=mode==='engine'?EngineFastenerGuide:FastenerGuide;
   for(const [kind,config]of Object.entries(G.kinds)){
    if(kind!=='bolt'&&!config.pitch)continue;$('part-type').value=kind;$('part-type').dispatchEvent(new Event('change'));
    const d=kind==='bolt'?'diameter':kind==='gasket'?null:config.thread?'guide-thread-mm':'guide-mm',p=kind==='bolt'?'pitch':'guide-pitch';
    if(kind==='gasket'){same(options(p),D.tables.gasket.rows.map(r=>Number(r.id)),'gasket unchanged ascending');set(p,28);$('guide-form').requestSubmit();same($('guide-results').querySelectorAll('.candidate').length,1,'gasket matching');set(p,'');continue;}
    if(config.thread)$('guide-mm').value='6.35';
    const diameters=sorted(config.spec?D.tables[kind].rows.map(r=>r.referenceMM):D.threads.map(r=>r.mm)),pitches=sorted([...D.threads.map(r=>r.tpi),...(D.tables[kind].rows.map(r=>r.tpi).filter(Number.isFinite))]);
    const match=(mm,tpi)=>kind==='bolt'?D.matches(mm,tpi).filter(r=>mode!=='engine'||D.tables.bolt.rows.some(x=>x.id===r.id)||D.tables.lock.rows.some(x=>x.id===r.id)):G.matches(kind,{mm:config.thread?6.35:mm,threadMM:mm,pitch:tpi,mode:'tpi',standard:'NPT',taper:'confirmed'});
    const pairs=diameters.flatMap(mm=>pitches.filter(tpi=>match(mm,tpi).length).map(tpi=>({mm,tpi}))),allD=sorted(pairs.map(r=>r.mm)),allP=sorted(pairs.map(r=>r.tpi));
    same(options(d),allD,mode+' '+kind+' initial diameters');same(options(p),allP,mode+' '+kind+' initial TPI');same($(d).value,'','no automatic diameter');same($(p).value,'','no automatic TPI');same($(d).options[0].disabled,false,'diameter reset available');same($(p).options[0].disabled,false,'TPI reset available');
    for(const mm of allD){set(d,mm);same(options(p),sorted(pairs.filter(r=>r.mm===mm).map(r=>r.tpi)),'diameter -> TPI');for(const tpi of pitches.filter(n=>!pairs.some(r=>r.mm===mm&&r.tpi===n))){$(p).value=String(tpi);same($(p).value,'','unregistered pair unavailable');}set(p,'');set(d,'');same(options(p),allP,'clearing diameter unlocks TPI');cases++;}
    for(const tpi of allP){set(p,tpi);const available=sorted(pairs.filter(r=>r.tpi===tpi).map(r=>r.mm));same(options(d),available,'TPI -> diameter');for(const mm of available){set(d,mm);same($(p).value,String(tpi),'compatible TPI retained');
      const form=kind==='bolt'?'bolt-form':'guide-form',results=kind==='bolt'?'candidate-results':'guide-results';if(config.spec){$('guide-standard').value='';$('guide-taper').value='';$(form).requestSubmit();same($(results).querySelectorAll('.candidate').length,0,'NPT confirmation still required');$('guide-standard').value='NPT';$('guide-taper').value='confirmed';}
      $(form).requestSubmit();same($(results).querySelectorAll('.candidate').length,match(mm,tpi).length,'unchanged identification');set(d,'');same(options(p),allP,'diameter reset while TPI retained');same($(p).value,String(tpi),'TPI stays selected');cases++;
     }set(p,'');same(options(d),allD,'clearing TPI unlocks diameters');}
    if(allD.length&&allP.length){set(d,allD[0]);set(p,options(p)[0]);const kept=$(d).value;set(p,'');same($(d).value,kept,'clearing TPI keeps diameter');same(options(d),allD,'TPI filter removed');set(d,'');}
    $(d).value='999';same($(d).value,'','unknown diameter impossible');set(d,'');$(p).value='999';same($(p).value,'','unknown TPI impossible');set(p,'');
   }
  }
  document.querySelector('[data-mode=airframe]').click();same($('diameter').value,'','mode diameter reset');same($('pitch').value,'','mode TPI reset');
  return {errors,cases};
 });
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));try{for(const name of process.env.TPI_URL?['edge']:['webkit','edge']){
 const browser=await(name==='webkit'?webkit.launch({headless:true}):chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}));try{for(const width of process.env.TPI_URL?[375]:[375,390])for(const theme of process.env.TPI_URL?['dark']:['light','dark']){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,colorScheme:theme,serviceWorkers:name==='edge'?'allow':'block'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.TPI_URL||`http://127.0.0.1:${server.address().port}/`);await page.locator('#theme').selectOption(theme);const result=await check(page);assert.deepEqual(result.errors,[]);assert.ok(result.cases>100);
  await page.locator('#diameter').selectOption('6.35');await page.locator('#pitch').selectOption('28');await page.locator('#bolt-form>button').tap();assert.deepEqual(await page.locator('#candidate-results strong').allTextContents(),['1/4-28']);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(name==='edge'){
   await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
   if(!process.env.TPI_URL&&previousCache){assert.deepEqual(await page.evaluate(()=>caches.keys()),['fastener-guide-0e2ac8cc5565f46b-v45']);previousCache=false;await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration(),changed=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));await r.update();await changed;});}
   for(let attempt=0;attempt<100;attempt++){if(JSON.stringify(await page.evaluate(()=>caches.keys()))===JSON.stringify(['fastener-guide-0e2ac8cc5565f46b-v46']))break;await page.waitForTimeout(100);}
   assert.deepEqual(await page.evaluate(()=>caches.keys()),['fastener-guide-0e2ac8cc5565f46b-v46']);await context.setOffline(true);await page.reload();const offline=await check(page);assert.deepEqual(offline.errors,[]);
  }
  assert.deepEqual(errors,[]);console.log(`PASS ${name} ${width} ${theme}: ${result.cases} bidirectional cases, ascending registered wheels, reset/unlock, unchanged matching${name==='edge'?', v46 cache and offline':''}`);await context.close();
 }}finally{await browser.close();}
}}finally{server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
