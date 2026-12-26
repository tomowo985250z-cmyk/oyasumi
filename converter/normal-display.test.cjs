const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit } = require('../../webkit-tools/core/package');
const server = http.createServer((req, res) => {
  const root = path.resolve(__dirname, '..'), url = new URL(req.url, 'http://localhost');
  const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' })[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { categories } = await import('../converter/units.mjs');
  const browser = await webkit.launch({ headless: true });
  try {
    for (const [width, height] of process.env.LIST_WIDTH === '390' ? [[390, 844]] : process.env.LIST_WIDTH === '375' ? [[375, 667]] : [[375, 667], [390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.goto(process.env.OYASUMI_TEST_URL || `http://127.0.0.1:${server.address().port}/maintenance/#converter`);
      await page.frameLocator('#converter-frame').locator('main[data-locked]').waitFor({ state: 'attached' });
      const frame = page.frames().find(frame => frame.url().includes('/maintenance/converter.html'));
      const click = selector => frame.locator(selector).evaluate(node => node.click());
      const settle = () => frame.evaluate(async () => { await document.fonts.ready; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); });
      const wheel = async (id, label) => {
        const index = (await frame.locator(`#${id} [role=option]`).allTextContents()).indexOf(label); assert.ok(index >= 0);
        await frame.locator('#' + id).evaluate((node, index) => { node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll')); }, index);
        await frame.waitForFunction(() => document.getElementById('picker-done').getAttribute('aria-busy') !== 'true');
      };
      const choose = async (category, source, target, fraction = false) => {
        await click('#selection-open'); await wheel('category-wheel', category.name); await wheel('unit-wheel', source.label);
        if (category.id === 'length') await click(`[data-mode="${fraction ? 'fraction' : 'decimal'}"]`);
        await wheel('target-wheel', target.label); await frame.locator('#picker-done').tap();
      };
      for (const theme of process.env.LIST_THEME ? [process.env.LIST_THEME] : ['light', 'dark']) {
        await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        await frame.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        for (const category of categories) {
          const source = category.units[0], target = category.units.reduce((a,b) => a.label.length > b.label.length ? a : b);
          await choose(category, source, source === target ? category.units[1] : target);
          let units, frames;
          for (const input of ['', '0', '1', '-999999.9994', '-0.00000000009525', '0']) {
            await click('[data-key=AC]');
            if (input) await frame.evaluate(input => { const data = new DataTransfer(); data.setData('text', input); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData:data, bubbles:true })); }, input);
            await settle();
            const data = await frame.evaluate(() => {
              const rect = n => { const r=n.getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; };
              const number=document.querySelector('#primary-result'), value=document.querySelector('#value');
              return { units:['source-unit','target-name'].map(id=>{ const n=document.getElementById(id); return [getComputedStyle(n).fontSize,...rect(n)]; }),
                frames:['#result-open','.input-panel','.keypad'].map(s=>rect(document.querySelector(s))),
                size:parseFloat(getComputedStyle(number).fontSize), inputSize:parseFloat(getComputedStyle(value).fontSize),
                base:Math.min(48,innerWidth*.12),
                renderedWidth:(()=>{const range=document.createRange();range.selectNodeContents(number);return range.getBoundingClientRect().width;})(), available:number.clientWidth-2,
                fits: ['#primary-result','#value'].every(s=>{ const n=document.querySelector(s), u=document.querySelector(s==='#value'?'#source-unit':'#target-name'), a=n.getBoundingClientRect(),b=u.getBoundingClientRect(); return (s==='#value' && !n.value) || n.scrollWidth<=n.clientWidth+1 && a.right+5<=b.left && b.right<=u.parentElement.getBoundingClientRect().right+1; }) };
            });
            assert.ok(data.fits, JSON.stringify({width,theme,category:category.id,input,data}));
            if (units) { assert.deepEqual(data.units,units,'Unit size and position must remain fixed'); assert.deepEqual(data.frames,frames,'Frame geometry must remain fixed'); }
            else {units=data.units;frames=data.frames;}
            assert.ok(data.size<=data.base+.01);
            if (input && data.renderedWidth / data.size * data.base <= data.available) assert.ok(Math.abs(data.size-data.base)<.01,'No shrinking when base size fits');
            if(input==='0') { assert.equal(data.size,data.inputSize); assert.ok(Math.abs(data.size-data.base)<.01); }

          }
        }
        await choose(categories.find(c=>c.id==='length'), categories.find(c=>c.id==='length').units[0], categories.find(c=>c.id==='length').units[0],true);
        await frame.evaluate(()=>{const data=new DataTransfer();data.setData('text','3/8');document.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true}));}); await settle();
        assert.equal(await frame.locator('#primary-result').textContent(),'0.375');
        await page.screenshot({path:path.join(__dirname,'.verify-normal-'+width+'-'+theme+'.png')});
        assert.deepEqual(errors,[]);
        console.log(width+' '+theme+': all categories, fixed units/frames, shrink/restore and fractions passed');
      }
      await context.close();
    }
  } finally { await browser.close();server.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;server.close();});
