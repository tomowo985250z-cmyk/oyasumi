const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit } = require('../../webkit-tools/core/package');
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost'), file = path.resolve(__dirname, '..', '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(path.resolve(__dirname, '..') + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type', ({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2'})[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
const settle = view => view.evaluate(async () => { await document.fonts.ready; for (let i=0;i<4;i++) await new Promise(requestAnimationFrame); });
const click = (view, selector) => view.locator(selector).evaluate(element => element.click());
async function choose(frame, target = 'ft-lb') {
  await click(frame, '#selection-open');
  for (const [selector,selection] of [['#category-wheel',0],['#unit-wheel',1],['#target-wheel',target]]) {
    const index=typeof selection==='number'?selection:(await frame.locator(selector+' [role=option]').allTextContents()).indexOf(selection);
    assert.ok(index>=0);
    await frame.locator(selector).evaluate((wheel,index) => { wheel.scrollTop = index*44; wheel.dispatchEvent(new Event('scroll')); },index);
    await new Promise(resolve => setTimeout(resolve,250));
  }
  await click(frame,'#picker-done'); await settle(frame);
}
async function rects(view, mode) {
  await settle(view);
  return view.evaluate(mode => {
    const converter=mode==='converter', time=mode==='time';
    const selectors={result:converter?'#result-open':'.result',deck:converter?'.keypad':time?'#time-panel':'#calculator-panel',input:converter?'.input-panel':time?'.time-entry':'.calculator-extra'};
    for(const key of ['7','8','9','4','5','6','1','2','3','0','.']) selectors[key]=converter?`[data-key="${key}"]`:time?`#hour-keys [data-key="${key==='.'?'00':key}"]`:`[data-calc-key="${key}"]`;
    return Object.fromEntries(Object.entries(selectors).map(([name,selector])=>{const r=document.querySelector(selector).getBoundingClientRect();return[name,{x:r.x,y:r.y,width:r.width,height:r.height,bottom:r.bottom}];}));
  },mode);
}
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await webkit.launch({headless:true});
  try {
    for(const [width,height,visual,top,paddingTop,paddingBottom] of [[375,667,550.5,12.5,20,34],[375,667,667,0,20,34],[390,844,650,0,8,34],[390,844,844,0,47,34],[390,844,520.25,0,8,8],[1280,900,900,0,8,8]]) {
      const context=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600});
      await context.addInitScript(({visual,top})=>{if(parent===window){Object.defineProperty(visualViewport,'height',{get:()=>visual});Object.defineProperty(visualViewport,'offsetTop',{get:()=>top});}},{visual,top});
      const page=await context.newPage();
      await page.goto(process.env.OYASUMI_TEST_URL || `http://127.0.0.1:${server.address().port}/maintenance/`);
      await page.addStyleTag({content:`main{padding-top:${paddingTop}px!important;padding-bottom:${paddingBottom}px!important}`});
      await page.frameLocator('#converter-frame').locator('main[data-locked]').waitFor({state:'attached'});
      const frame=page.frames().find(frame=>frame.url().includes('/maintenance/converter.html'));
      for(const theme of ['light','dark']) {
        await click(page,'[data-mode=calculator]');
        await click(page,'#settings-open');await page.locator('#appearance').selectOption(theme);await click(page,'#settings-close');
        const expected=await rects(page,'calculator');
        await click(page,'[data-mode=time]');const time=await rects(page,'time');time.input.width=expected.input.width;assert.deepEqual(time,expected);
        await click(page,'[data-mode=converter]');
        for(const state of ['empty','editing','confirmed']) {
          if(state==='empty') await choose(frame);
          if(state==='editing') {for(const key of ['1','2']) await click(frame,`[data-key="${key}"]`);}
          if(state==='confirmed') await click(frame,'[data-key="="]');
          const actual=await rects(frame,'converter'), outer=await page.locator('#converter-frame').boundingBox();
          const diff={};
          for(const [name,r] of Object.entries(actual)) for(const key of ['x','y','width','height','bottom']) {
            if(name==='input'&&key==='width')continue;
            const value=r[key]+(['y','bottom'].includes(key)?outer.y:key==='x'?outer.x:0),delta=value-expected[name][key];
            if(delta!==0)(diff[name]||={})[key]=delta;
          }
          if(process.argv.includes('--diagnose')) {console.log(JSON.stringify({width,height,visual,theme,state,diff}));break;}
          assert.deepEqual(diff,{},`${width}x${height}/${visual} ${theme} ${state}`);
          assert.equal(await frame.locator('#target-name').isVisible(),true);
          assert.equal(await frame.locator('#heading-category').isVisible(),true);
          if(state==='empty')assert.equal(await frame.locator('#primary-result').textContent(),'');
          if(state==='editing')assert.equal(Number(await frame.locator('#primary-result').textContent()),1);
        }
        if(!process.argv.includes('--diagnose')) {
          const button=await frame.locator('[data-key="="]').boundingBox();await page.mouse.move(button.x+button.width/2,button.y+button.height/2);await page.mouse.down();
          await frame.waitForFunction(()=>document.querySelector('main').dataset.locked==='false');
          await page.mouse.up();
          await click(frame,'[data-key=AC]'); await settle(frame);
          assert.equal(await frame.locator('#target-name').isVisible(),true);
          assert.equal(await frame.locator('#primary-result').textContent(),'');
          await choose(frame,'N·m');assert.equal(await frame.locator('#target-name').textContent(),'N·m');
          if(width===375&&theme==='light'&&visual===550.5) {
            await choose(frame,'cN·m / N·cm');
            assert.ok(await frame.evaluate(()=>{const range=document.createRange();range.selectNodeContents(document.querySelector('#result-placeholder'));return document.querySelector('#target-name').getBoundingClientRect().left>=range.getBoundingClientRect().right+5;}),'pending unit must not overlap the input placeholder');
            await page.screenshot({path:path.join(__dirname,'.verify-pending-unit.png')});
          }
        }
        console.log(`PASS WebKit ${width}x${height} visual=${visual} ${theme}: parent coordinates, input states, selected unit`);
      }
      await context.close();
    }
  } finally {await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
