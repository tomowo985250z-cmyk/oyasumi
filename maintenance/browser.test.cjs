const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { chromium } = require(path.resolve(__dirname, '../../webkit-tools/core/package'));
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.css':'text/css; charset=utf-8', '.woff':'font/woff', '.woff2':'font/woff2', '.png':'image/png', '.webmanifest':'application/manifest+json' };
const server = http.createServer((request, response) => {
  const match = /^\/(maintenance|converter)\/(.*)$/.exec(new URL(request.url, 'http://localhost').pathname);
  const root = path.resolve(__dirname, '..', match?.[1] || 'maintenance'), file = path.resolve(root, match?.[2] || 'index.html');
  if (!match || !file.startsWith(root + path.sep) || !fs.existsSync(file)) { response.writeHead(404).end(); return; }
  response.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); response.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless:true });
  try {
    const { categories } = await import('../converter/units.mjs');
    for (const [width, height] of process.argv.includes('--redirect') ? [[390,844]] : [[375,667], [390,844], [1280,900]]) {
      const context = await browser.newContext({ viewport:{ width,height }, isMobile:width < 600, hasTouch:true });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/maintenance/`);
      await page.frameLocator('#converter-frame').locator('main[data-locked]').waitFor({ state:'attached' });
      let frame = page.frames().find(frame => frame.url().includes('/maintenance/converter.html'));
      assert.equal(await frame.locator('#heading-category').isVisible(), false);
      const mode = name => page.locator(`.segments [data-mode="${name}"]`).tap();
      const time = key => page.locator(`#time-panel [data-key="${key}"]`).tap();
      const calc = key => page.locator(`#calculator-panel [data-calc-key="${key}"]`).tap();
      const press = key => frame.locator(`[data-key="${key}"]`).tap();
      const settle = view => view.evaluate(async () => { await document.fonts.ready; for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); });
      const wheel = async (id, index) => {
        await frame.locator('#' + id).evaluate((node, index) => { node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll')); }, index);
        await frame.waitForFunction(() => document.getElementById('picker-done').getAttribute('aria-busy') !== 'true');
      };
      const choose = async (category, from, to, fraction) => {
        await frame.locator('#selection-open').tap(); await wheel('category-wheel', category);
        for (const [id, unit] of [['unit-wheel', from], ['target-wheel', to]]) {
          if (id === 'target-wheel' && fraction) await frame.locator('[data-mode="fraction"]').tap();
          const options = await frame.locator(`#${id} [role=option]`).allTextContents();
          await wheel(id, options.indexOf(categories[category].units[unit].label));
        }
        const nav = await page.locator('header').boundingBox(), title = await frame.locator('#picker-title').boundingBox();
        assert.ok(title.y >= nav.y + nav.height); await frame.locator('#picker-done').tap();
      };
      const paste = text => frame.evaluate(text => { const data = new DataTransfer(); data.setData('text', text); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData:data, bubbles:true })); }, text);
      const numberCenter = view => view.locator(view === page ? '#result' : '#primary-result').evaluate(node => { const r = node.getBoundingClientRect(); return { center:r.y + r.height / 2, size:parseFloat(getComputedStyle(node).fontSize) }; });
      const inputAlignment = async () => {
        await settle(frame);
        const data = await frame.locator('.input-panel').evaluate(panel => {
          const box = panel.getBoundingClientRect(), center = box.y + box.height / 2;
          const nodes = [...panel.querySelectorAll('#value,.fraction-digit,.fraction-slash,#fraction-sign,#source-unit')].filter(node => node.getClientRects().length);
          return nodes.map(node => { const r = node.getBoundingClientRect(); return { id:node.id, x:r.x, y:r.y, width:r.width, height:r.height, size:getComputedStyle(node).fontSize, centered:Math.abs(r.y + r.height / 2 - center) < .15, fits:r.left >= box.left && r.right <= box.right && r.top >= box.top && r.bottom <= box.bottom && node.scrollWidth <= node.clientWidth + 1 }; });
        });
        assert.ok(data.every(item => item.centered && item.fits), JSON.stringify(data));
        return data;
      };
      const unlock = async () => {
        const box = await frame.locator('[data-key="="]').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
        await frame.waitForFunction(() => document.getElementById('result-open').dataset.confirmed === 'false'); await page.mouse.up();
      };
      const appearance = async value => {
        await page.locator('#settings-open').tap();
        const view = await page.locator('main').getAttribute('data-mode') === 'converter' ? frame : page;
        await view.locator('#appearance').selectOption(value); await view.locator('#settings-close').tap();
        await page.waitForFunction(value => (document.documentElement.dataset.theme || 'auto') === value, value);
        await frame.waitForFunction(value => (document.documentElement.dataset.theme || 'auto') === value, value);
      };
      assert.deepEqual(await page.locator('.segments button').allTextContents(), ['時間','電卓','換算','日付']);
      assert.equal(await page.locator('main').getAttribute('data-mode'), 'time');
      assert.ok(await page.locator('.segments button').evaluateAll(nodes => Math.max(...nodes.map(n => n.getBoundingClientRect().width)) - Math.min(...nodes.map(n => n.getBoundingClientRect().width)) < .1));
      assert.ok(await page.locator('#settings-open').evaluate(n => { const r = n.getBoundingClientRect(), s = getComputedStyle(n); return r.width === 44 && r.height === 44 && s.borderTopWidth === '0px' && s.backgroundColor === 'rgba(0, 0, 0, 0)' && n.querySelector('svg').getBoundingClientRect().width === 18; }));
      for (const theme of ['light','dark']) {
        await appearance(theme); await mode('time'); await time('clear');
        await time('1'); await time('minutes'); await time('00');
        assert.equal(await page.locator('#result').textContent(), '0001:00'); assert.equal(await page.locator('#result').getAttribute('data-confirmed'), 'false');
        await time('+'); await time('0'); await time('minutes'); await time('3'); await time('0');
        assert.equal(await page.locator('#result').textContent(), '0001:30'); assert.equal(await page.locator('#result').getAttribute('data-confirmed'), 'true');
        await settle(page);
        const reference = await page.evaluate(() => ['.result','#time-panel','#hour-keys [data-key="7"]','#hour-keys [data-key="00"]'].map(selector => { const r = document.querySelector(selector).getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; }));
        const timeNumber = await numberCenter(page);
        await page.screenshot({ path:path.join(__dirname, `.verify-integration-time-${width}-${theme}.png`) });
        await mode('date'); await page.locator('#start-date').fill('2024/01/31'); await page.evaluate(()=>{for(const[id,value]of[['years','00'],['months','01'],['days','01']]){const input=document.getElementById(id);input.value=value;input.dispatchEvent(new Event('change',{bubbles:true}));}});
        assert.equal(await page.locator('#result').textContent(), '2024/03/01'); assert.equal(await page.locator('#result').getAttribute('data-confirmed'), 'true');
        await page.screenshot({ path:path.join(__dirname, `.verify-integration-date-${width}-${theme}.png`) });
        await mode('calculator'); assert.equal(await page.locator('#calculator-panel [data-calc-key="00"]').count(), 0); assert.equal(await page.locator('#hour-keys [data-key="00"]').textContent(), '00');
        await calc('clear'); for (const key of ['0','.','1','+','0','.','2','=']) await calc(key);
        assert.equal(await page.locator('#result').textContent(), '0.3'); assert.equal(await page.locator('#result').getAttribute('data-confirmed'), 'true');
        const calculatorNumber = await numberCenter(page); assert.ok(Math.abs(calculatorNumber.center - timeNumber.center) < .15);
        const prior = await page.locator('#result').textContent(); await page.locator('#settings-open').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); assert.equal(await page.locator('#result').textContent(), prior);
        await page.screenshot({ path:path.join(__dirname, `.verify-integration-calculator-${width}-${theme}.png`) });
        await mode('converter'); await settle(frame);
        assert.equal(await frame.locator('html').getAttribute('data-embedded'), 'maintenance'); assert.equal(await frame.locator('main > header').isVisible(), false);
        const box = await page.locator('#converter-frame').boundingBox();
        const beforeSelection = await frame.locator('#heading-category').isVisible() ? null : await frame.evaluate(() => ['#result-open','.input-panel','#editing-input','#result-placeholder'].map(selector => document.querySelector(selector).getBoundingClientRect().toJSON()));
        const integrated = await frame.evaluate(() => ['#result-open','.keypad','[data-key="7"]','[data-key="."]'].map(selector => { const r = document.querySelector(selector).getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; }));
        integrated.forEach((rect,index) => rect.forEach((value,key) => assert.ok(Math.abs(value + (key === 0 ? box.x : key === 1 ? box.y : 0) - reference[index][key]) < .15, `geometry ${index}.${key}`)));
        assert.equal(await frame.locator('body').evaluate(n => getComputedStyle(n).backgroundColor), await page.locator('body').evaluate(n => getComputedStyle(n).backgroundColor));
        await choose(0,0,1); assert.equal(await frame.locator('#heading-category').isVisible(), true); assert.equal(await frame.locator('#primary-result').textContent(), '');
        assert.equal(await frame.locator('#heading-category').textContent(), categories[0].name);
        if (beforeSelection) assert.deepEqual(await frame.evaluate(() => ['#result-open','.input-panel','#editing-input','#result-placeholder'].map(selector => document.querySelector(selector).getBoundingClientRect().toJSON())), beforeSelection);
        assert.equal(await frame.locator('#target-name').isVisible(), true); assert.equal(await frame.locator('#target-name').textContent(), 'ft-lb');
        await press('AC'); assert.equal(await frame.locator('#target-name').isVisible(), true); assert.equal(await frame.locator('#heading-category').isVisible(), true); await inputAlignment(); await page.keyboard.type('12');
        assert.equal(await frame.locator('#heading-category').textContent(), categories[0].name);
        assert.equal(await frame.locator('#primary-result').textContent(), '1'); const decimalInput = await inputAlignment();
        const converterNumber = await numberCenter(frame); assert.ok(Math.abs(converterNumber.center + box.y - timeNumber.center) < .6, JSON.stringify({ converterNumber,timeNumber,box })); assert.ok(Math.abs(converterNumber.size - calculatorNumber.size) < .1, JSON.stringify({ converterNumber,calculatorNumber }));
        assert.ok(await frame.locator('#heading-category').evaluate(node => { const panel = node.closest('#result-open').getBoundingClientRect(), label = document.querySelector('.result-caption').getBoundingClientRect(), r = node.getBoundingClientRect(), state = document.getElementById('result-state').getBoundingClientRect(); return !node.hidden && Math.abs(label.y - r.y) < .1 && Math.abs(r.x + r.width / 2 - panel.x - panel.width / 2) < .1 && r.left >= label.right && r.right <= state.left; }));
        await press('='); assert.deepEqual(await inputAlignment(), decimalInput);
        assert.equal(await frame.locator('[data-key="AC"]').isDisabled(), true);
        await frame.locator('#result-open').tap();
        const listTitle = await frame.locator('.list-heading').boundingBox(), nav = await page.locator('header').boundingBox(); assert.ok(listTitle.y >= nav.y + nav.height);
        await frame.locator('.result-row').nth(1).tap(); assert.equal(await frame.locator('#detail-value').textContent(), '1'); await frame.locator('#detail-close').tap();
        await mode('time'); assert.equal(await page.locator('#result').textContent(), '0001:30'); await mode('converter');
        assert.equal(await frame.locator('#all-results').isVisible(), false); assert.equal(await frame.locator('#result-open').getAttribute('data-confirmed'), 'true');
        await unlock(); assert.equal(await frame.locator('#value').inputValue(), '12');
        await choose(2,0,3,true); await inputAlignment(); await paste('1 1/4'); assert.equal(await frame.locator('#primary-result').textContent(), '31.75');
        const fractionInput = await inputAlignment(); await press('='); assert.deepEqual(await inputAlignment(), fractionInput); await unlock(); assert.deepEqual(await inputAlignment(), fractionInput);
        await choose(2,0,0,true); await paste('3/8'); assert.equal(await frame.locator('#primary-result').textContent(), '0.375');
        await choose(1,3,0); await frame.locator('#selection-open').tap(); await frame.locator('[data-reference="unspecified"]').tap(); await frame.locator('#picker-done').tap(); assert.equal(await frame.locator('#target-name').textContent(), 'psi'); assert.equal(await frame.locator('#target-name').isVisible(), true);
        for (const [reference,label] of [['gauge','psig'],['absolute','psia']]) { await frame.locator('#selection-open').tap(); await frame.locator(`[data-reference="${reference}"]`).tap(); await frame.locator('#picker-done').tap(); await press('AC'); assert.equal(await frame.locator('#target-name').textContent(), label); assert.equal(await frame.locator('#target-name').isVisible(), true); assert.equal(await frame.locator('#primary-result').textContent(), ''); }
        await choose(1,0,3); await frame.locator('#selection-open').tap(); await frame.locator('[data-reference="gauge"]').tap(); await frame.locator('#picker-done').tap(); await press('1');
        assert.equal(await frame.locator('#primary-result').textContent(), '≈6894.757'); assert.match(await frame.locator('#result-reference').textContent(), /ゲージ圧/);
        await page.locator('#settings-open').tap(); assert.match(await frame.locator('#settings').textContent(), /代替/);
        const settingBox = await frame.locator('#settings').boundingBox(); assert.ok(settingBox.y >= nav.y + nav.height);
        await frame.locator('#settings-close').tap();
        await page.screenshot({ path:path.join(__dirname, `.verify-integration-converter-${width}-${theme}.png`) });
        assert.ok(await page.locator('main').evaluate(n => n.getBoundingClientRect().bottom <= innerHeight));
      }
      await appearance('auto'); await page.emulateMedia({ colorScheme:'dark' });
      assert.equal(await frame.locator('body').evaluate(n => getComputedStyle(n).backgroundColor), await page.locator('body').evaluate(n => getComputedStyle(n).backgroundColor));
      await page.emulateMedia({ colorScheme:'light' }); assert.equal(await frame.locator('body').evaluate(n => getComputedStyle(n).backgroundColor), await page.locator('body').evaluate(n => getComputedStyle(n).backgroundColor));
      await page.evaluate(async () => { await navigator.serviceWorker.ready; }); await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      assert.equal(await frame.evaluate(() => navigator.serviceWorker.controller.scriptURL), await page.evaluate(() => navigator.serviceWorker.controller.scriptURL));
      assert.equal(await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 1);
      await context.setOffline(true); await page.reload(); await page.frameLocator('#converter-frame').locator('main[data-locked]').waitFor({ state:'attached' }); frame = page.frames().find(frame => frame.url().includes('/maintenance/converter.html'));
      await mode('converter'); await choose(0,0,1); await page.keyboard.type('12'); assert.equal(await frame.locator('#primary-result').textContent(), '1'); await press('='); assert.equal(await frame.locator('[data-key="AC"]').isDisabled(), true);
      await mode('calculator'); await calc('clear'); for (const key of ['1','.','5','+','2','=']) await calc(key); assert.equal(await page.locator('#result').textContent(), '3.5');
      assert.ok(await page.locator('#calculator-panel .calculator-keys').evaluate(node => getComputedStyle(node).gridTemplateRows.startsWith('subgrid')));
      assert.ok(await page.evaluate(async () => (await caches.keys()).includes('oyasumi-maintenance-integrated-converter-20261226-v24')));
      await context.setOffline(false);
      const standalone = await context.newPage(); standalone.on('pageerror', error => errors.push(error.message)); await standalone.goto(`http://127.0.0.1:${server.address().port}/converter/`);
      const redirected = async () => {
        await standalone.waitForURL('**/maintenance/#converter');
        await standalone.frameLocator('#converter-frame').locator('main[data-locked]').waitFor({ state:'attached' });
        assert.equal(await standalone.locator('main').getAttribute('data-mode'), 'converter');
        assert.equal(await standalone.locator('.segments [data-mode="converter"]').getAttribute('aria-pressed'), 'true');
        assert.match(await standalone.locator('meta[name="robots"]').getAttribute('content'), /noindex/);
        const shared = standalone.frames().find(frame => frame.url().includes('/maintenance/converter.html'));
        assert.equal(await shared.locator('html').getAttribute('data-embedded'), 'maintenance');
        assert.equal(await shared.locator('html').getAttribute('hidden'), null);
        assert.match(await shared.locator('meta[name="robots"]').getAttribute('content'), /noindex/);
        assert.equal(standalone.frames().length, 2);
        return shared;
      };
      let shared = await redirected();
      await standalone.locator('#settings-open').tap(); await shared.locator('#appearance').selectOption('dark'); await shared.locator('#settings-close').tap();
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark'); await frame.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
      await standalone.evaluate(async () => { await navigator.serviceWorker.ready; }); await standalone.waitForFunction(() => !!navigator.serviceWorker.controller);
      await standalone.goto(`http://127.0.0.1:${server.address().port}/converter/index.html?legacy=1#old`); await redirected();
      // Preserve an existing standalone PWA registration and verify its cached entry also redirects offline.
      await standalone.evaluate(async () => {
        const registration = await navigator.serviceWorker.register('../converter/sw.js');
        if (registration.active) return;
        await new Promise(resolve => { const worker = registration.installing || registration.waiting; worker.addEventListener('statechange', () => { if (worker.state === 'activated') resolve(); }); });
      });
      assert.ok(await standalone.evaluate(async () => (await caches.keys()).includes('oyasumi-converter-v45')));
      await context.setOffline(true);
      for (const entry of ['converter/', 'converter/index.html?legacy=1#old']) {
        await standalone.goto(`http://127.0.0.1:${server.address().port}/${entry}`); shared = await redirected();
        await shared.locator('#selection-open').tap();
        for (const [id,index] of [['category-wheel',0],['unit-wheel',1],['target-wheel',1]]) {
          await shared.locator('#' + id).evaluate((node,index) => { node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll')); }, index);
          await shared.waitForFunction(() => document.getElementById('picker-done').getAttribute('aria-busy') !== 'true');
        }
        await shared.locator('#picker-done').tap();
        for (const key of ['1','2','=']) await shared.locator(`[data-key="${key}"]`).tap();
        assert.equal(await shared.locator('#primary-result').textContent(), '1');
        assert.equal(await shared.locator('[data-key="AC"]').isDisabled(), true);
      }
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}x${height}: four modes, shared converter precision/fractions/pressure/lock/details/settings, themes, cold maintenance offline, legacy directory/index/query URLs redirect directly to converter online/offline, noindex and existing PWA retained`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
