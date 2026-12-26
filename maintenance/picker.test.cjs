const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit } = require('../../webkit-tools/core/package');
const server = http.createServer((request,response) => {
  const url=new URL(request.url,'http://localhost'), file=path.resolve(__dirname,'..','.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(path.resolve(__dirname,'..')+path.sep)||!fs.existsSync(file))return response.writeHead(404).end();
  response.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.js':'text/javascript','.css':'text/css','.woff':'font/woff','.woff2':'font/woff2'})[path.extname(file)]||'application/octet-stream');response.end(fs.readFileSync(file));
});
(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const browser=await webkit.launch({headless:true});const {categories}=await import('../converter/units.mjs');
  try { for(const[width,height]of[[375,667],[390,844]]) {
    const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true}), page=await context.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(process.env.OYASUMI_TEST_URL||`http://127.0.0.1:${server.address().port}/maintenance/#converter`);
    await page.frameLocator('#converter-frame').locator('main[data-locked]').waitFor({state:'attached'});
    const frame=page.frames().find(frame=>frame.url().includes('/maintenance/converter.html'));
    const click=selector=>frame.locator(selector).evaluate(node=>node.click());
    const wheel=async(id,label)=>{
      const index=(await frame.locator(`#${id} [role=option]`).allTextContents()).indexOf(label);assert.ok(index>=0,label);
      await frame.locator('#'+id).evaluate((node,index)=>{node.scrollTop=index*44;node.dispatchEvent(new Event('scroll'));},index);
      await frame.waitForTimeout(220);
    };
    const done=async(edge=false)=>{
      const box=await frame.locator('#picker-done').boundingBox();
      assert.ok(box.height>=44&&box.width>=200);
      await page.touchscreen.tap(box.x+(edge?4:box.width/2),box.y+box.height/2);
      await frame.waitForTimeout(35);assert.equal(await frame.locator('#picker').isVisible(),false,'one touch must complete selection');
    };
    const open=()=>click('#selection-open');
    await open();await wheel('unit-wheel','in-lb');await wheel('target-wheel','ft-lb');await done();
    for(const theme of ['light','dark']) {
      await frame.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
      // Keep scroll events arriving through the release, as with inertia.
      await open();await frame.locator('#target-wheel').evaluate(node=>{
        const index=[...node.children].findIndex(option=>option.textContent==='N\u00b7m');node.scrollTop=index*44;node.dispatchEvent(new Event('scroll'));
        window.testInertia=setInterval(()=>node.dispatchEvent(new Event('scroll')),20);
      });await done();await frame.evaluate(()=>clearInterval(window.testInertia));
      assert.equal(await frame.locator('#target-name').textContent(),'N\u00b7m');
      // Source settlement rebuilds the target wheel: preserve the visible target by value.
      await open();await frame.evaluate(()=>{
        for(const[id,label]of[['unit-wheel','ft-lb'],['target-wheel','kgf\u00b7m']]){
          const node=document.getElementById(id),index=[...node.children].findIndex(option=>option.textContent===label);node.scrollTop=index*44;node.dispatchEvent(new Event('scroll'));
        }
      });await done(true);assert.equal(await frame.locator('#source-unit').textContent(),'ft-lb');assert.equal(await frame.locator('#target-name').textContent(),'kgf\u00b7m');
      for(const delay of [0,25,100]) {
        await open();await frame.locator('#target-wheel').evaluate(node=>{const index=[...node.children].findIndex(option=>option.textContent==='in-lb');node.scrollTop=index*44;node.dispatchEvent(new Event('scroll'));});
        if(delay)await frame.waitForTimeout(delay);await done();assert.equal(await frame.locator('#target-name').textContent(),'in-lb');
      }
      // No change keeps input; repeated native taps and a compatibility click do not reset it.
      await click('[data-key=AC]');for(const digit of ['1','2'])await frame.locator(`[data-key="${digit}"]`).tap();
      for(let i=0;i<4;i++){await open();await done(i%2===0);await click('#picker-done');assert.equal(await frame.locator('#value').inputValue(),'12');}
      assert.equal(await frame.locator('#primary-result').textContent(),'144');
      // Touch cancellation on a wheel must not leave Done unresponsive.
      await open();await frame.locator('#target-wheel').evaluate(node=>{
        const index=[...node.children].findIndex(option=>option.textContent==='N\u00b7m');node.scrollTop=index*44;node.dispatchEvent(new Event('scroll'));
        node.dispatchEvent(new Event('touchstart',{bubbles:true}));const cancel=new Event('touchcancel',{bubbles:true});Object.defineProperty(cancel,'targetTouches',{value:[]});node.dispatchEvent(cancel);
      });await done();assert.equal(await frame.locator('#target-name').textContent(),'N\u00b7m');
      // Mouse/keyboard completion and a pending category change also commit once.
      await open();await frame.locator('#picker-done').click();assert.equal(await frame.locator('#picker').isVisible(),false);
      await open();await frame.locator('#category-wheel').evaluate(node=>{node.scrollTop=2*44;node.dispatchEvent(new Event('scroll'));});await frame.locator('#picker-done').focus();await page.keyboard.press('Enter');
      assert.equal(await frame.locator('#picker').isVisible(),false);assert.equal(await frame.locator('[data-key="1"]').isDisabled(),true);
      await open();await wheel('unit-wheel','in');await wheel('target-wheel','mm');await done();assert.equal(await frame.locator('#target-name').textContent(),'mm');
      const boxes=()=>frame.evaluate(()=>['#result-open','.input-panel','[data-key="7"]','[data-key="0"]'].map(selector=>document.querySelector(selector).getBoundingClientRect().toJSON()));
      const originalBoxes=await boxes();await open();
      const checkPicker=async()=>{
        const data=await frame.evaluate(()=>{
          const panel=document.getElementById('picker'),style=getComputedStyle(panel),rect=panel.getBoundingClientRect();
          const buttons=[...panel.querySelectorAll('#picker-done,#inch-mode button')].map(button=>{const box=button.getBoundingClientRect(),range=document.createRange();range.selectNodeContents(button);const text=range.getBoundingClientRect();return{height:box.height,fits:box.bottom<=rect.bottom-parseFloat(style.paddingBottom)+.1,centered:Math.abs(box.x+box.width/2-text.x-text.width/2)<1&&Math.abs(box.y+box.height/2-text.y-text.height/2)<2};});
          return{buttons,top:document.getElementById('picker-title').getBoundingClientRect().top,padding:parseFloat(style.paddingTop),wheelHeight:document.getElementById('unit-wheel').getBoundingClientRect().height};
        });assert.ok(data.buttons.every(button=>button.height===64&&button.fits&&button.centered),JSON.stringify(data));assert.equal(data.top,data.padding);assert.equal(data.wheelHeight,176);
      };
      await checkPicker();
      const safe=await page.addStyleTag({content:`main{padding-top:${width===375?20:47}px!important;padding-bottom:34px!important}`});
      await frame.waitForTimeout(80);await checkPicker();await safe.evaluate(node=>node.remove());await frame.waitForTimeout(80);
      await page.screenshot({path:path.join(__dirname,`.verify-picker-controls-${width}-${theme}.png`)});
      await frame.locator('[data-mode=fraction]').tap();await done();
      assert.equal(await frame.locator('#fraction-inputs small').count(),0);
      const checkFraction=async()=>{
        await frame.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
        const metrics=await frame.evaluate(()=>{
          const panel=document.querySelector('.input-panel').getBoundingClientRect(),center=panel.y+panel.height/2;
          return [...document.querySelectorAll('.fraction-digit,.fraction-slash,#source-unit')].map(node=>{
            const r=node.getBoundingClientRect(),box=node.classList.contains('fraction-digit')?node.parentElement.getBoundingClientRect():panel;
            return {digit:node.classList.contains('fraction-digit'),centered:Math.abs(r.y+r.height/2-center)<.15,horizontal:!node.classList.contains('fraction-digit')||Math.abs(r.x+r.width/2-box.x-box.width/2)<.15,fits:r.left>=box.left&&r.right<=box.right&&r.top>=box.top&&r.bottom<=box.bottom,size:parseFloat(getComputedStyle(node).fontSize),empty:node.dataset.empty==='true'};
          });
        });assert.ok(metrics.every(item=>item.centered&&item.horizontal&&item.fits),JSON.stringify(metrics));
        assert.deepEqual(await boxes(),originalBoxes);return metrics;
      };
      const empty=await checkFraction();assert.ok(empty.filter(item=>item.empty).every(item=>item.size===16));
      for(const[part,digit]of[['whole','1'],['numerator','3'],['denominator','8']]){await frame.locator(`[data-part="${part}"]`).tap();await frame.locator(`[data-key="${digit}"]`).tap();assert.equal(await frame.locator(`[data-part="${part}"]`).getAttribute('aria-pressed'),'true');}
      const entered=await checkFraction();assert.ok(entered.filter(item=>item.digit).every(item=>item.size>=28));assert.equal(await frame.locator('#primary-result').textContent(),'34.925');
      const fractionFocus=()=>frame.locator('#fraction-inputs [data-part]').evaluateAll(buttons=>buttons.map(button=>({selected:button.getAttribute('aria-pressed')==='true',disabled:button.disabled,highlight:getComputedStyle(button).boxShadow!=='none'})));
      assert.ok((await fractionFocus()).every(button=>button.highlight===button.selected&&!button.disabled));
      await frame.locator('[data-key="="]').tap();assert.deepEqual(await checkFraction(),entered);
      assert.ok((await fractionFocus()).every(button=>button.disabled&&!button.highlight));
      const confirm=await frame.locator('[data-key="="]').boundingBox();await page.mouse.move(confirm.x+confirm.width/2,confirm.y+confirm.height/2);await page.mouse.down();await frame.waitForFunction(()=>document.querySelector('main').dataset.locked==='false');await page.mouse.up();
      assert.ok((await fractionFocus()).every(button=>button.highlight===button.selected&&!button.disabled));assert.deepEqual(await checkFraction(),entered);
      for(const category of categories){
        await open();await wheel('category-wheel',category.name);await wheel('unit-wheel',category.units[0].label);
        if(await frame.locator('[data-mode=decimal]').isVisible())await frame.locator('[data-mode=decimal]').tap();
        await wheel('target-wheel',category.units[1].label);await done();await click('[data-key=AC]');for(const digit of ['1','2'])await click(`[data-key="${digit}"]`);await click('#result-open');
        await frame.evaluate(async()=>{await document.fonts.ready;for(let i=0;i<3;i++)await new Promise(requestAnimationFrame);});
        const cards=await frame.locator('.result-row').evaluateAll(nodes=>nodes.map(node=>{
          const number=node.querySelector('.number'),unit=node.querySelector('.measurement-unit'),n=number.getBoundingClientRect(),u=unit.getBoundingClientRect(),card=node.getBoundingClientRect();
          const size=parseFloat(getComputedStyle(number).fontSize),unitSize=parseFloat(getComputedStyle(unit).fontSize),base=Math.max(10,size*.38);
          return {size,unitSize,base,fits:n.left>=card.left+5&&n.right<=card.right-5&&u.left>=card.left+5&&u.right<=card.right-5&&u.top>=n.bottom+3&&u.bottom<=card.bottom-3,centered:Math.abs(n.x+n.width/2-card.x-card.width/2)<.15&&Math.abs(u.x+u.width/2-card.x-card.width/2)<.15};
        }));
        assert.ok(cards.every(card=>card.fits&&card.centered&&card.unitSize>=card.base-.01&&card.unitSize<=card.base*1.2+.01),`${category.id}: ${JSON.stringify(cards)}`);assert.equal(new Set(cards.map(card=>card.size)).size,1);
        if(category.id==='torque')await page.screenshot({path:path.join(__dirname,`.verify-picker-list-${width}-${theme}.png`)});
        await click('#all-results-close');
      }
      // Restore torque for the next appearance.
      await open();await wheel('category-wheel','\u30c8\u30eb\u30af');await wheel('unit-wheel','in-lb');await wheel('target-wheel','ft-lb');await done();
      console.log(`PASS WebKit ${width}x${height} ${theme}: fast picker completion, centered fractions without layout shift, all-category unit sizing/centering/clipping`);
    }
    assert.deepEqual(errors,[]);await context.close();
  }} finally {await browser.close();server.close();}
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
