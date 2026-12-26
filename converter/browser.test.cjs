const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const numeric = text => Number(text.replace(/[≈,]/g, '').replace(/−/g, '-'));
const { chromium } = require(path.resolve(__dirname, '../../webkit-tools/core/package'));
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const match = /^\/(converter|maintenance)\/(.*)$/.exec(url.pathname);
  const directory = match?.[1] === 'maintenance' ? path.resolve(__dirname, '../maintenance') : __dirname;
  const file = path.resolve(directory, match?.[2] || 'index.html');
  if (!match || !file.startsWith(directory + path.sep) || !fs.existsSync(file)) { response.writeHead(404).end(); return; }
  response.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(response);
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    for (const [width, height] of [[375, 667], [390, 667], [375, 844], [390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/converter/`);
      await page.evaluate(() => document.fonts.ready);
      const reference = await context.newPage();
      await reference.goto(`http://127.0.0.1:${server.address().port}/maintenance/`);
      await reference.evaluate(async () => { await document.fonts.ready; await new Promise(requestAnimationFrame); });
      const metrics = (view, maintenance) => view.evaluate(maintenance => {
        const selectors = { main: 'main', result: maintenance ? '.result' : '#result-open', input: maintenance ? '.time-entry' : '.input-panel', deck: maintenance ? '#time-panel' : '.keypad' };
        for (const digit of ['7', '8', '9', '4', '5', '6', '1', '2', '3', '0']) selectors[digit] = `${maintenance ? '#hour-keys ' : ''}[data-key="${digit}"]`;
        selectors.dot = maintenance ? '#hour-keys [data-key="00"]' : '[data-key="."]';
        return Object.fromEntries(Object.entries(selectors).map(([name, selector]) => {
          const node = document.querySelector(selector), rect = node.getBoundingClientRect(), style = getComputedStyle(node);
          return [name, { x: rect.x, y: rect.y, width: rect.width, height: rect.height,
            ...(['main', 'result', 'input', 'deck'].includes(name) ? {} : { fontSize: style.fontSize, fontWeight: style.fontWeight, radius: style.borderRadius, color: style.color, background: style.backgroundColor }) }];
        }));
      }, maintenance);
      const referenceMetrics = {};
      for (const theme of ['light', 'dark']) {
        await reference.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
        referenceMetrics[theme] = await metrics(reference, true);
        referenceMetrics[theme].input.width = referenceMetrics[theme].deck.width;
        await reference.screenshot({ path: path.join(__dirname, `.verify-time-reference-${width}-${height}-${theme}.png`) });
      }
      await reference.close();
      await page.bringToFront();
      page.setDefaultTimeout(10000);
      const press = key => page.locator(`[data-key="${key}"]`).tap();
      const paste = text => page.evaluate(text => {
        const clipboardData = new DataTransfer(); clipboardData.setData('text', text);
        document.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
      }, text);
      const frame = () => page.evaluate(() => new Promise(requestAnimationFrame));
      const option = async selector => {
        await page.locator('#selection-open').tap(); await page.locator(selector).tap(); await page.locator('#picker-done').tap();
      };
      const wheel = async (id, index) => {
        const state = await page.locator(id).evaluate((node, index) => {
          node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll'));
          return node.getAttribute('aria-activedescendant');
        }, index);
        assert.equal(state, `${id.slice(1)}-${index}`);
        await page.waitForFunction(() => !document.getElementById('picker-done').disabled);
      };
      const choose = async (category, source, target) => {
        await page.locator('#selection-open').tap();
        const before = await page.locator('#value').inputValue();
        await wheel('#category-wheel', category); await wheel('#unit-wheel', source); await wheel('#target-wheel', target);
        assert.equal(await page.locator('#value').inputValue(), before);
        await page.locator('#picker-done').tap();
      };
      const state = async (result, confirmed, editing) => {
        assert.equal(await page.locator('#primary-result').textContent(), result);
        assert.equal(await page.locator('#result-open').getAttribute('data-confirmed'), String(confirmed));
        assert.equal(await page.locator('.input-panel').getAttribute('data-editing'), String(editing));
      };
      const layout = async () => {
        await frame();
        const data = await page.evaluate(() => {
          const result = document.getElementById('result-open').getBoundingClientRect();
          const input = document.querySelector('.input-panel').getBoundingClientRect();
          const keys = document.querySelector('.keypad').getBoundingClientRect();
          const style = getComputedStyle(document.querySelector('.keypad'));
          const numbers = [...document.querySelectorAll('#primary-result,.fraction-digit')].filter(node => node.getClientRects().length);
          const field = document.getElementById('value'), fieldStyle = getComputedStyle(field);
          const canvas = document.createElement('canvas').getContext('2d');
          canvas.font = `${fieldStyle.fontWeight} ${fieldStyle.fontSize} ${fieldStyle.fontFamily}`;
          return { order: result.bottom <= input.top && input.bottom <= document.querySelector('.number-keys').getBoundingClientRect().top, bottom: keys.bottom,
            width: document.documentElement.scrollWidth, gap: style.gap,
            keyHeights: [...document.querySelectorAll('.keypad [data-key]')].map(node => node.getBoundingClientRect().height),
            radius: getComputedStyle(document.querySelector('[data-key="7"]')).borderRadius,
            inputFits: field.hidden || (canvas.measureText(field.value).width <= field.clientWidth && parseFloat(fieldStyle.fontSize) * 1.05 <= field.clientHeight),
            numbersFit: numbers.every(node => node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().bottom <= node.parentElement.getBoundingClientRect().bottom),
            labelsFit: ['unit-name', 'destination-name', 'target-name'].every(id => { const node = document.getElementById(id); return node.scrollWidth <= node.clientWidth + 1; }) };
        });
        assert.ok(data.order && data.bottom <= height && data.width <= width && data.inputFits && data.numbersFit && data.labelsFit, JSON.stringify(data));
        assert.equal(data.gap, '8px'); assert.equal(data.radius, '16px');
        assert.ok(data.keyHeights.every(value => value >= 44));
        const actual = await metrics(page, false);
        const theme = await page.evaluate(() => document.documentElement.dataset.theme);
        for (const [name, expected] of Object.entries(referenceMetrics[theme])) for (const [key, value] of Object.entries(expected)) {
          if (typeof value === 'number') assert.ok(Math.abs(actual[name][key] - value) <= 0.1, `${name}.${key}: converter=${actual[name][key]}, maintenance=${value}`);
          else assert.equal(actual[name][key], value, `${name}.${key}`);
        }
      };
      await state('', false, false); await press('='); await state('', false, false);
      for (const theme of ['light', 'dark']) {
        await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
        await choose(0, 0, 1); await press('AC');
        await page.keyboard.type('12'); await state('1', false, true);
        await press('='); await state('1', true, false);
        await choose(0, 0, 1); await state('1', true, false);
        await press('3'); await state('0.25', false, true);
        await press('='); await page.keyboard.press('Backspace'); await state('', false, false);
        await press('0'); await press('='); await state('0', true, false);
        await press('AC'); await press('sign'); await state('', false, true);
        await press('AC'); await press('.'); await press('5'); await press('=');
        await state('0.0416667', true, false);
        await page.locator('#result-open').tap(); await frame();
        assert.equal(await page.locator('.result-row').count(), 7);
        const list = await page.locator('.number').evaluateAll(nodes => {
          nodes = nodes.filter(node => node.closest('#results'));
          return { sizes: nodes.map(node => getComputedStyle(node).fontSize), fits: nodes.every(node => node.scrollWidth <= node.clientWidth + 1 && getComputedStyle(node).fontWeight === '700') };
        });
        assert.equal(new Set(list.sizes).size, 1); assert.ok(list.fits);
        await page.locator('.result-row').nth(1).tap();
        assert.equal(await page.locator('#detail-value').textContent(), '≈0.0416666666667');
        await page.keyboard.type('9'); await paste('7');
        assert.equal(await page.locator('#value').inputValue(), '0.5');
        await page.locator('#detail-close').tap(); await page.locator('#all-results-close').tap();
        await layout();
        await page.screenshot({ path: path.join(__dirname, `.verify-calculator-${width}-${height}-${theme}.png`) });
        for (const input of ['999999999999999', '0.00000000000001', '-1234567.8901234']) {
          await paste(input); await layout();
          assert.notEqual(numeric(await page.locator('#primary-result').textContent()), 0);
          await press('='); assert.equal(await page.locator('#result-open').getAttribute('data-confirmed'), 'true');
        }
        await choose(1, 0, 3); await state('', false, false);
        await page.keyboard.type('1');
        for (const reference of ['unspecified', 'gauge', 'absolute']) {
          await option(`[data-reference="${reference}"]`);
          assert.equal(await page.locator('#primary-result').textContent(), '6894.76');
          await press('='); await state('6894.76', true, false); await layout();
        }
        await page.locator('#result-open').tap();
        assert.match(await page.locator('#list-reference').textContent(), /絶対圧/);
        await page.locator('.result-row').nth(3).tap();
        assert.equal(await page.locator('#detail-value').textContent(), '≈6,894.75729317');
        assert.equal(await page.locator('#detail-source').textContent(), 'psia');
        assert.match(await page.locator('#detail-reference').textContent(), /絶対圧.*大気圧補正なし/);
        await page.locator('#detail-close').tap(); await page.locator('#all-results-close').tap();
        await press('sign'); await state('−6894.76', false, true);
        await choose(2, 0, 3); await option('[data-mode="fraction"]');
        for (const [part, digits] of [['whole', '1'], ['numerator', '1'], ['denominator', '4']]) {
          await page.locator(`[data-part="${part}"]`).tap();
          for (const digit of digits) await press(digit);
        }
        await state('31.75', false, true); await press('='); await state('31.75', true, false);
        await layout();
        await page.screenshot({ path: path.join(__dirname, `.verify-fraction-${width}-${height}-${theme}.png`) });
        await page.locator('[data-part="denominator"]').tap();
        await page.keyboard.press('Backspace'); await press('0'); await press('='); await state('', false, true);
        assert.match(await page.locator('#status').textContent(), /分母に0/);
        await press('AC');
        assert.ok((await page.locator('.fraction-digit').allTextContents()).every(value => value === '―'));
        await paste('-1 1/4'); await state('−31.75', false, true); await press('='); await state('−31.75', true, false);
        await option('[data-mode="decimal"]'); await state('', false, false);
        await choose(5, 0, 1); await paste('-40'); await press('='); await state('−40', true, false);
        await choose(4, 5, 0); await paste('123'); await layout();
      }
      // Trusted touch events exercise rapid input and compatibility-click suppression.
      await choose(0, 0, 1); await press('AC');
      const session = await context.newCDPSession(page), points = {};
      for (const button of await page.locator('[data-key]').all()) {
        const box = await button.boundingBox(); points[await button.getAttribute('data-key')] = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      }
      for (const digit of '123456789123456') {
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [points[digit]] });
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      }
      assert.equal(numeric(await page.locator('#value').inputValue()), 123456789123456);
      await press('AC'); await press('1'); await press('.'); await press('0');
      assert.equal(await page.locator('#value').inputValue(), '1.0');
      assert.deepEqual(await page.locator('.time-actions [data-key]').allTextContents(), ['AC', '単位', '+/−', '確定']);
      assert.equal(await page.locator('[data-key="00"],[data-key="swap"],[data-key="Backspace"],.calculator-extra').count(), 0);
      await press('='); await state('0.0833333', true, false);
      await page.evaluate(async () => { await navigator.serviceWorker.ready; });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await context.setOffline(true); await page.reload(); await press('1');
      await state('0.0833333', false, true); await press('='); await state('0.0833333', true, false);
      assert.ok(await page.evaluate(async () => (await caches.keys()).includes('oyasumi-converter-v14')));
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}x${height}: time-calculator geometry matches within 0.1px (result/input row/keypad/numeric keys/bottom), full-width input, four actions; font sizes/gaps/radii, conversion, fractions, pressure, light/dark, rapid touch, offline`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
