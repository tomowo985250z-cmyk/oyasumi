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
    for (const [width, height] of [[375,667], [390,844], [1280,900]]) {
      const context = await browser.newContext({ viewport:{ width,height }, isMobile:width < 600, hasTouch:true });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/maintenance/`);
      await page.frameLocator('#converter-frame').locator('main[data-locked]').waitFor({ state:'attached' });
      let frame = page.frames().find(frame => frame.url().includes('/maintenance/converter.html'));
      const mode = name => page.locator(`.segments [data-mode="${name}"]`).tap();
      const time = key => page.locator(`#time-panel [data-key="${key}"]`).tap();
      const calc = key => page.locator(`#calculator-panel [data-calc-key="${key}"]`).tap();
      const press = key => frame.locator(`[data-key="${key}"]`).tap();
      const settle = view => view.evaluate(async () => { await document.fonts.ready; for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); });
      const wheel = async (id, index) => {
        await frame.locator('#' + id).evaluate((node, index) => { node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll')); }, index);
        await frame.waitForFunction(() => !document.getElementById('picker-done').disabled);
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
      assert.deepEqual(await page.locator('.segments button').allTextContents(), ['時間','日付','電卓','換算']);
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
        await page.screenshot({ path:path.join(__dirname, `.verify-integration-time-${width}-${theme}.png`) });
        await mode('date'); await page.locator('#start-date').fill('2024/01/31'); await page.locator('#years').fill(''); await page.locator('#months').fill('1'); await page.locator('#days').fill('1'); await page.locator('#days').blur();
        assert.equal(await page.locator('#result').textContent(), '2024/03/01'); assert.equal(await page.locator('#result').getAttribute('data-confirmed'), 'true');
        await page.screenshot({ path:path.join(__dirname, `.verify-integration-date-${width}-${theme}.png`) });
        await mode('calculator'); assert.equal(await page.locator('#calculator-panel [data-calc-key="00"]').count(), 0); assert.equal(await page.locator('#hour-keys [data-key="00"]').textContent(), '00');
        await calc('clear'); for (const key of ['0','.','1','+','0','.','2','=']) await calc(key);
        assert.equal(await page.locator('#result').textContent(), '0.3'); assert.equal(await page.locator('#result').getAttribute('data-confirmed'), 'true');
        const prior = await page.locator('#result').textContent(); await page.locator('#settings-open').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Escape'); assert.equal(await page.locator('#result').textContent(), prior);
        await page.screenshot({ path:path.join(__dirname, `.verify-integration-calculator-${width}-${theme}.png`) });
        await mode('converter'); await settle(frame);
        assert.equal(await frame.locator('html').getAttribute('data-embedded'), 'maintenance'); assert.equal(await frame.locator('main > header').isVisible(), false);
        const box = await page.locator('#converter-frame').boundingBox();
        const integrated = await frame.evaluate(() => ['#result-open','.keypad','[data-key="7"]','[data-key="."]'].map(selector => { const r = document.querySelector(selector).getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; }));
        integrated.forEach((rect,index) => rect.forEach((value,key) => assert.ok(Math.abs(value + (key === 0 ? box.x : key === 1 ? box.y : 0) - reference[index][key]) < .15, `geometry ${index}.${key}`)));
        assert.equal(await frame.locator('body').evaluate(n => getComputedStyle(n).backgroundColor), await page.locator('body').evaluate(n => getComputedStyle(n).backgroundColor));
        await choose(0,0,1); await press('AC'); await page.keyboard.type('12');
        assert.equal(await frame.locator('#primary-result').textContent(), '1'); await press('=');
        assert.equal(await frame.locator('[data-key="AC"]').isDisabled(), true);
        await frame.locator('#result-open').tap();
        const listTitle = await frame.locator('.list-heading').boundingBox(), nav = await page.locator('header').boundingBox(); assert.ok(listTitle.y >= nav.y + nav.height);
        await frame.locator('.result-row').nth(1).tap(); assert.equal(await frame.locator('#detail-value').textContent(), '1'); await frame.locator('#detail-close').tap();
        await mode('time'); assert.equal(await page.locator('#result').textContent(), '0001:30'); await mode('converter');
        assert.equal(await frame.locator('#all-results').isVisible(), false); assert.equal(await frame.locator('#result-open').getAttribute('data-confirmed'), 'true');
        await unlock(); assert.equal(await frame.locator('#value').inputValue(), '12');
        await choose(2,0,3,true); await paste('1 1/4'); assert.equal(await frame.locator('#primary-result').textContent(), '31.75');
        await choose(2,0,0,true); await paste('3/8'); assert.equal(await frame.locator('#primary-result').textContent(), '0.375');
        await choose(1,0,3); await frame.locator('#selection-open').tap(); await frame.locator('[data-reference="gauge"]').tap(); await frame.locator('#picker-done').tap(); await press('1');
        assert.equal(await frame.locator('#primary-result').textContent(), '6894.757'); assert.match(await frame.locator('#result-reference').textContent(), /ゲージ圧/);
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
      assert.ok(await page.evaluate(async () => (await caches.keys()).includes('oyasumi-maintenance-integrated-converter-20261226-v1')));
      await context.setOffline(false);
      const standalone = await context.newPage(); standalone.on('pageerror', error => errors.push(error.message)); await standalone.goto(`http://127.0.0.1:${server.address().port}/converter/`);
      assert.equal(await standalone.locator('main > header').isVisible(), true); assert.equal(await standalone.locator('html').getAttribute('data-embedded'), null);
      await standalone.locator('#settings-open').tap(); await standalone.locator('#appearance').selectOption('dark'); await standalone.locator('#settings-close').tap();
      await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark'); await frame.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
      await standalone.evaluate(async () => { await navigator.serviceWorker.ready; }); await standalone.waitForFunction(() => !!navigator.serviceWorker.controller);
      assert.ok(await standalone.evaluate(async () => (await caches.keys()).includes('oyasumi-converter-v25')));
      await context.setOffline(true); await standalone.reload(); assert.equal(await standalone.locator('main > header').isVisible(), true);
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}x${height}: equal four-mode menu/44px plain gear, time/date/decimal calculator, shared converter geometry/precision/fractions/pressure/lock/details/settings, auto/light/dark sync, maintenance cold offline reload and standalone offline retained`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
