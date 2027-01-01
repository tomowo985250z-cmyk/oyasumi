const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {webkit,chromium}=require('../../webkit-tools/core/package');
let previousCache=true;
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html',file=path.resolve(__dirname,name);if(!file.startsWith(__dirname+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html;charset=utf-8','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'})[path.extname(file)]||'application/octet-stream');const data=fs.readFileSync(file);res.end(name==='sw.js'&&previousCache?data.toString().replace("CACHE=PREFIX+'v48'","CACHE=PREFIX+'v47'"):data);});
async function check(page){
 return page.evaluate(()=>{
  const errors=[],same=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))errors.push({label,expected:b,actual:a});},$=id=>document.getElementById(id),set=(id,value)=>{$(id).value=String(value);$(id).dispatchEvent(new Event('input',{bubbles:true}));},options=id=>[...$(id).options].filter(o=>o.value).map(o=>Number(o.value)),sorted=ns=>[...new Set(ns)].sort((a,b)=>a-b);
  let cases=0;
  for(const mode of ['airframe','engine']){
   document.querySelector('[data-mode='+mode+']').click();document.querySelector('[data-tab=identify]').click();const D=mode==='engine'?EngineFastenerData:FastenerData,G=mode==='engine'?EngineFastenerGuide:FastenerGuide;
   for(const [kind,config]of Object.entries(G.kinds)){
    if(kind!=='bolt'&&!config.pitch)continue;$('part-type').value=kind;$('part-type').dispatchEvent(new Event('change'));
    if(kind==='pitot'){same([...$('guide-fields').querySelectorAll('select')].length,0,'nylon no wheels');same(['guide-mm','guide-thread-mm','guide-pitch'].map(id=>Number($(id).value)),[6.35,11.1125,20],'fixed registered nylon values');same(['guide-mm','guide-thread-mm','guide-pitch'].every(id=>$(id).readOnly),true,'fixed readonly');same($('guide-results').children.length,0,'nylon never auto confirms');same($('guide-fixed-note').textContent,'実測値と一致することを確認','exact measurement reminder');$('guide-form').requestSubmit();same($('guide-results').querySelectorAll('.candidate').length,1,'nylon manual candidate');continue;}
    if(config.spec){
     const pitches=sorted(D.tables.plug.rows.map(r=>r.tpi));same(options('guide-pitch'),pitches,'NPT independent TPI wheel');same($('guide-mm').tagName,'INPUT','NPT diameter remains optional measurement');same($('guide-text').textContent.includes('テーパーねじのため測定位置により外径が変化します。'),true,'NPT notice');
     for(const pitch of pitches)for(const mm of ['',1,999,'abc',-1]){set('guide-mm',mm);set('guide-pitch',pitch);$('guide-standard').value='NPT';$('guide-taper').value='confirmed';$('guide-form').requestSubmit();same($('guide-results').querySelectorAll('.candidate').length,D.tables.plug.rows.filter(r=>r.tpi===pitch).length,'NPT TPI-only candidates');same($('guide-thread-warning').hidden,true,'NPT diameter no warning');same($('guide-mm').hasAttribute('aria-invalid'),false,'NPT diameter no red border');same(options('guide-pitch'),pitches,'NPT diameter never filters TPI');cases++;}
     set('guide-pitch','');same(options('guide-pitch'),pitches,'NPT reset');continue;
    }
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
async function checkCommittedValidation(page){
 const result=await page.evaluate(()=>{
  const errors=[],$=id=>document.getElementById(id),warning='測定値を確認してください。該当する登録規格がありません。',expect=(ok,label)=>{if(!ok)errors.push(label);},fire=(id,type)=>$(id).dispatchEvent(new Event(type,{bubbles:true})),inject=(id,value)=>{const option=new Option(String(value),String(value));$(id).add(option);$(id).value=String(value);};
  for(const mode of ['airframe','engine']){
   document.querySelector('[data-mode='+mode+']').click();document.querySelector('[data-tab=identify]').click();const D=mode==='engine'?EngineFastenerData:FastenerData;
   for(const kind of ['bolt','lock',...(mode==='engine'?['round','socket']:['plug','gasket'])]){
    $('part-type').value=kind;fire('part-type','change');const d=kind==='gasket'||kind==='plug'?null:kind==='bolt'?'diameter':kind==='pitot'?'guide-thread-mm':'guide-mm',p=kind==='bolt'?'pitch':'guide-pitch',w=kind==='bolt'?'bolt-thread-warning':'guide-thread-warning';
    const mm=d?Number([...$(d).options].find(o=>o.value).value):null;if(d){$(d).value=String(mm);fire(d,'input');}const tpi=Number([...$(p).options].find(o=>o.value).value);$(p).value=String(tpi);fire(p,'input');fire(p,'change');expect($(w).hidden,mode+' '+kind+' valid no warning');
    inject(p,999);fire(p,'input');expect($(w).hidden,'no warning during input');inject(p,999);fire(p,'focusout');expect(!$(w).hidden&&$(w).textContent===warning,'committed unknown TPI warning');expect($(p).getAttribute('aria-invalid')==='true','TPI red flag');expect(getComputedStyle($(p).closest('.entry')).borderTopColor==='rgb(217, 56, 56)','red entry border');
    $(p).value=String(tpi);fire(p,'input');fire(p,'change');expect($(w).hidden&&!$(p).hasAttribute('aria-invalid'),'valid TPI clears warning');
    if(d){inject(d,mm+D.DIA_WINDOW);fire(d,'focusout');expect($(w).hidden,'existing tolerance boundary accepted');inject(d,mm+D.DIA_WINDOW+.0001);fire(d,'focusout');expect(!$(w).hidden&&$(d).getAttribute('aria-invalid')==='true','outside tolerance rejected');$(d).value=String(mm);fire(d,'input');fire(d,'change');expect($(w).hidden&&!$(d).hasAttribute('aria-invalid'),'valid diameter clears warning');
     inject(d,999);fire(d,'change');expect(!$(w).hidden,'change commits warning');$(d).value='';fire(d,'input');fire(d,'change');expect($(w).hidden,'empty reset clears warning');}
   }
  }
  document.querySelector('[data-mode=airframe]').click();expect($('bolt-thread-warning').hidden&&$('guide-thread-warning').hidden,'mode switch clears errors');return errors;
 });assert.deepEqual(result,[],'Committed validation, input silence, tolerance and recovery');
}
async function checkMergedEngine(page){
 await page.locator('[data-mode=engine]').tap();for(const id of ['part-type','category','list-category']){assert.equal(await page.locator('#'+id+' option[value=nut]').count(),0);assert.equal(await page.locator('#'+id+' option[value=bolt]').textContent(),'ボルト・ナット');assert.equal(await page.locator('#'+id+' option[value=lock]').count(),1);}
 await page.locator('[data-tab=torque]').tap();await page.locator('#category').selectOption('bolt');const rows=await page.evaluate(()=>EngineFastenerData.tables.bolt.rows);assert.equal(rows.length,6);assert.equal(await page.locator('#size option').count(),7);
 for(const row of rows){await page.locator('#size').selectOption(row.id);await page.locator('#option').selectOption('0');assert.equal((await page.locator('#torque-result .value').innerText()).replace(/\s+/g,' ').trim(),row.values[0].join('–')+' in-lb');await page.locator('#option').selectOption('1');assert.equal(await page.locator('#torque-result .value').count(),0);assert.match(await page.locator('#torque-result').innerText(),/未登録/);}
 await page.locator('#open-list').tap();assert.equal(await page.locator('#rows .list-row').count(),6);assert.equal(await page.locator('#rows .item').count(),6);assert.deepEqual(await page.locator('#rows h3').allTextContents(),await page.evaluate(()=>EngineFastenerData.tables.bolt.rows.map(r=>sizeLabel('bolt',r))));
 await page.locator('[data-tab=identify]').tap();await page.locator('#part-type').selectOption('bolt');await page.locator('#diameter').selectOption('6.35');await page.locator('#pitch').selectOption('28');await page.locator('#bolt-form>button').tap();await page.locator('#candidate-results .primary').tap();assert.equal(await page.locator('#category').inputValue(),'bolt');await page.locator('#option').selectOption('0');assert.match(await page.locator('#torque-result .value').innerText(),/70–85/);
 await page.locator('#category').selectOption('lock');assert.equal(await page.locator('#size option').count(),13);await page.locator('#size').selectOption('8-32');assert.match(await page.locator('#torque-result .value').innerText(),/0.7/);
 await page.locator('[data-mode=airframe]').tap();await page.locator('[data-tab=identify]').tap();
}
async function checkOrdering(page){
 const errors=await page.evaluate(()=>{
  const errors=[],$=id=>document.getElementById(id),same=(a,b,label)=>{if(JSON.stringify(a)!==JSON.stringify(b))errors.push({label,a,b});},change=(id,value)=>{$(id).value=value;$(id).dispatchEvent(new Event('change'));};
  for(const mode of ['airframe','engine']){
   document.querySelector('[data-mode='+mode+']').click();const D=mode==='engine'?EngineFastenerData:FastenerData,before=JSON.stringify(D.tables),expected=mode==='engine'?['bolt','countersunk','round','fillister','socket','lock','tube','connection','screw']:['bolt','lock','hose','jam','pitot','gasket','plug','tube'];
   for(const id of ['part-type','category','list-category'])same([...$(id).options].map(o=>o.value),expected,mode+' category order '+id);
   for(const kind of expected){
    const t=D.tables[kind];let rows=t.rows.slice();if(kind==='bolt'||kind==='lock'||mode==='engine'&&kind!=='tube')rows.sort((a,b)=>{const x=D.threads.find(r=>r.id===(a.threadId||a.id)),y=D.threads.find(r=>r.id===(b.threadId||b.id));return x.mm-y.mm||x.tpi-y.tpi;});if(kind==='hose')rows=['-3','-4','-5','-10','-6','-8','-12'].map(id=>t.rows.find(r=>r.id===id));
    change('category',kind);same([...$('size').options].filter(o=>o.value).map(o=>o.value),rows.map(r=>r.id),kind+' sizes ordered');same([...$('option').options].filter(o=>o.value).map(o=>Number(o.value)),t.options.map((_,i)=>i),kind+' original condition mapping retained');
    for(const row of rows){if(row.blocked||t.kind==='reused')continue;change('size',row.id);for(let i=0;i<row.values.length;i++){const v=row.values[i];if(!v)continue;change('option',String(i));const value=$('torque-result').querySelector('.value'),expected=t.kind==='range'?v.slice(0,2).join('–'):String(v[0]);same(value?.firstChild.textContent.trim(),expected,mode+' '+kind+' '+row.id+' original condition '+i);}}
    $('open-list').click();same([...$('rows').querySelectorAll('h3')].map(n=>n.textContent),rows.map(r=>sizeLabel(kind,r)),kind+' list matches standard order');
   }
   same(JSON.stringify(D.tables),before,mode+' registry not mutated by presentation ordering');
  }
  document.querySelector('[data-mode=airframe]').click();document.querySelector('[data-tab=identify]').click();return errors;
 });assert.deepEqual(errors,[],'Shared ordering, original values and condition indices');
}
async function checkFooter(page){
 const errors=await page.evaluate(()=>{
  const errors=[],$=id=>document.getElementById(id),expect=(ok,label)=>{if(!ok)errors.push(label);},luminance=color=>{const rgb=color.match(/[\d.]+/g).slice(0,3).map(Number).map(n=>{n/=255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;});return rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722;};
  for(const mode of ['airframe','engine']){document.querySelector('[data-mode='+mode+']').click();for(const tab of ['identify','torque','list']){document.querySelector('[data-tab='+tab+']').click();const footer=$('reference-footer'),note=$(mode==='engine'?'engine-notice':'reference-note'),style=getComputedStyle(note),f=getComputedStyle(footer);expect(!note.hidden,'reference note visible');expect(/個別の整備指定値を優先/.test(note.textContent)&&/管理マニュアル/.test(note.textContent),'priority wording retained');expect(f.backgroundColor==='rgba(0, 0, 0, 0)'&&f.borderTopWidth==='0px','no footer box');expect(style.backgroundColor==='rgba(0, 0, 0, 0)'&&style.borderTopWidth==='0px'&&parseFloat(style.fontSize)===12,'small unboxed note');const foreground=luminance(style.color),background=luminance(getComputedStyle(document.body).backgroundColor);expect((Math.max(foreground,background)+.05)/(Math.min(foreground,background)+.05)>=4.5,'readable grey contrast');expect(footer.getBoundingClientRect().top>=$(tab).getBoundingClientRect().bottom-1,'note follows active screen');expect(document.querySelectorAll('section .warning').length===0,'reference banners removed');}}
  document.querySelector('[data-mode=airframe]').click();document.querySelector('[data-tab=identify]').click();return errors;
 });assert.deepEqual(errors,[],'Bottom reference note, priority text and accessible light/dark contrast');
}
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));try{for(const name of process.env.TPI_URL?['edge']:['webkit','edge']){
 const browser=await(name==='webkit'?webkit.launch({headless:true}):chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}));try{for(const width of process.env.TPI_URL?[375]:[375,390])for(const theme of process.env.TPI_URL?['dark']:['light','dark']){
  const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,colorScheme:theme,serviceWorkers:name==='edge'?'allow':'block'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.TPI_URL||`http://127.0.0.1:${server.address().port}/`);await page.locator('#theme').selectOption(theme);const result=await check(page);assert.deepEqual(result.errors,[]);assert.ok(result.cases>100);await checkCommittedValidation(page);await checkMergedEngine(page);await checkOrdering(page);await checkFooter(page);
  await page.locator('#diameter').selectOption('6.35');await page.locator('#pitch').selectOption('28');await page.locator('#bolt-form>button').tap();assert.deepEqual(await page.locator('#candidate-results strong').allTextContents(),['1/4-28']);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(name==='edge'){
   await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
   if(!process.env.TPI_URL&&previousCache){assert.deepEqual(await page.evaluate(()=>caches.keys()),['fastener-guide-0e2ac8cc5565f46b-v47']);previousCache=false;await page.evaluate(async()=>{const r=await navigator.serviceWorker.getRegistration(),changed=new Promise(resolve=>navigator.serviceWorker.addEventListener('controllerchange',resolve,{once:true}));await r.update();await changed;});}
   for(let attempt=0;attempt<100;attempt++){if(JSON.stringify(await page.evaluate(()=>caches.keys()))===JSON.stringify(['fastener-guide-0e2ac8cc5565f46b-v48']))break;await page.waitForTimeout(100);}
   assert.deepEqual(await page.evaluate(()=>caches.keys()),['fastener-guide-0e2ac8cc5565f46b-v48']);await context.setOffline(true);await page.reload();const offline=await check(page);assert.deepEqual(offline.errors,[]);await checkCommittedValidation(page);await checkMergedEngine(page);await checkOrdering(page);await checkFooter(page);
  }
  assert.deepEqual(errors,[]);console.log(`PASS ${name} ${width} ${theme}: ${result.cases} bidirectional cases, ascending registered wheels, reset/unlock, unchanged matching, committed validation${name==='edge'?', v48 cache and offline':''}`);await context.close();
 }}finally{await browser.close();}
}}finally{server.close();}})().catch(e=>{console.error(e);process.exitCode=1;server.close();});
