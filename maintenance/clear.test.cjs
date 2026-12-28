const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit } = require('../../webkit-tools/core/package');
const root = path.resolve(__dirname, '..');
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost'), file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type', ({ '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.woff':'font/woff', '.woff2':'font/woff2' })[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await webkit.launch({ headless:true });
  try {
    for (const [width, height] of process.env.CLEAR_WIDTH === '390' ? [[390, 844]] : [[375, 667], [390, 844]]) for (const theme of ['light', 'dark']) {
      const context = await browser.newContext({ viewport:{ width, height }, isMobile:true, hasTouch:true, colorScheme:theme, timezoneId:'Asia/Tokyo' });
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/maintenance/`);
      await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
      const press = async (locator, cancel = false) => {
        const box = await locator.boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
        if (cancel) await page.mouse.move(box.x - 20, box.y - 20);
        await page.waitForTimeout(1100); await page.mouse.up();
      };
      const geometry = locator => locator.evaluate(n => { const r = n.getBoundingClientRect(); return [r.x,r.y,r.width,r.height]; });
      await page.locator('[data-mode=date]').tap();
      const clear = page.locator('#date-clear'), clearAll = page.locator('#date-clear-all'), result = page.locator('#result'), dateBox = await geometry(clear), allBox = await geometry(clearAll);
      assert.equal(await clear.textContent(), '期間クリア'); assert.equal(await clearAll.textContent(), '全クリア'); assert.equal(dateBox[1], allBox[1]); assert.equal(dateBox[2], allBox[2]); assert.equal(dateBox[3], allBox[3]); assert.ok(dateBox[0] + dateBox[2] < allBox[0]);
      assert.deepEqual(await clear.evaluate(n => { const s=getComputedStyle(n); return [s.color,s.fontSize,s.borderRadius]; }), await clearAll.evaluate(n => { const s=getComputedStyle(n); return [s.color,s.fontSize,s.borderRadius]; }));
      await clear.tap(); assert.equal(await result.textContent(), '待機中'); assert.equal(await page.locator('#date-start-state').textContent(), '入力待ち');
      await page.locator('#today').tap();
      await page.evaluate(() => { const n = document.getElementById('calendar-date'); n.value = '2024-01-31'; n.dispatchEvent(new Event('change', { bubbles:true })); });
      const start = await page.locator('#start-date').inputValue();
      const setMonth = async () => { await page.locator('[data-period=months] [data-place=ones]').focus(); await page.keyboard.press('1'); await page.waitForFunction(() => document.getElementById('result').dataset.confirmed === 'true'); };
      await setMonth(); assert.equal(await result.textContent(), '2024/02/29');
      await page.evaluate(() => { window.resetCount = 0; document.addEventListener('maintenance-date-reset', () => window.resetCount++); });
      await clear.tap(); assert.equal(await page.evaluate(() => window.resetCount), 1);
      assert.equal(await page.locator('#start-date').inputValue(), start); assert.equal(await page.locator('.start-panel').getAttribute('data-confirmed'), 'true');
      assert.equal(await result.textContent(), '待機中'); assert.equal(await result.getAttribute('data-confirmed'), 'false'); assert.equal(await page.locator('#date-result-state').textContent(), '');
      assert.deepEqual(await page.evaluate(() => ['years','months','days'].map(id => document.getElementById(id).value)), ['00','00','00']);
      await setMonth(); await clearAll.tap(); assert.equal(await page.evaluate(() => window.resetCount), 2);
      assert.equal(await page.locator('#start-date').inputValue(), ''); assert.equal(await page.locator('#date-start-state').textContent(), '入力待ち'); assert.equal(await result.textContent(), '待機中'); assert.equal(await page.locator('.date-parts').evaluate(n => n.inert), true);
      assert.deepEqual(await geometry(clear), dateBox);
      await page.locator('#today').tap(); assert.equal(await result.textContent(), '待機中');
      // Other modes retain their AC labels.
      assert.equal(await page.locator('#time-panel [data-key=clear]').textContent(), 'AC');
      await page.locator('[data-mode=calculator]').tap(); assert.equal(await page.locator('#calculator-panel [data-calc-key=clear]').textContent(), 'AC');
      if (process.env.CLEAR_DATE_ONLY) { assert.deepEqual(errors, []); console.log(`PASS WebKit ${width} ${theme}: equal date clear buttons, period/start states, full reset and unchanged other AC`); await context.close(); continue; }
      await page.locator('[data-mode=converter]').tap();
      const frame = page.frameLocator('#converter-frame'), c = frame.locator('[data-key=AC]'); await c.waitFor();
      assert.equal(await c.textContent(), 'C'); const cBox = await geometry(c);
      const key = value => frame.locator(`[data-key="${value}"]`).tap();
      const wheel = async (id, label) => {
        await frame.locator('#' + id).evaluate((node, label) => { const index = [...node.children].findIndex(n => n.textContent === label); if (index < 0) throw Error(label); node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll')); }, label);
        await frame.locator('#picker-done[aria-busy=false]').waitFor();
      };
      const choose = async (category, from, to, option) => {
        await frame.locator('#selection-open').tap(); await frame.locator('#picker').waitFor(); await wheel('category-wheel', category); await wheel('unit-wheel', from);
        if (option) await frame.locator(option).tap(); await wheel('target-wheel', to); await frame.locator('#picker-done').tap();
      };
      await choose('圧力', 'psi', 'kPa', '[data-reference=gauge]'); await key('1');
      const before = await frame.locator('#primary-result').textContent();
      await press(c, true); assert.equal(await frame.locator('#value').inputValue(), '1');
      await c.tap(); assert.equal(await frame.locator('#value').inputValue(), ''); assert.equal(await frame.locator('#result-state').isVisible(), false); assert.equal(await frame.locator('#result-placeholder').textContent(), '待機中');
      assert.equal(await frame.locator('#source-unit').textContent(), 'psig'); await key('1'); assert.equal(await frame.locator('#primary-result').textContent(), before);
      await key('='); assert.equal(await c.isDisabled(), true); await press(c); assert.equal(await frame.locator('main').getAttribute('data-locked'), 'true');
      await press(frame.locator('[data-key="="]')); assert.equal(await c.isEnabled(), true);
      await choose('寸法', 'in', 'mm', '[data-mode=fraction]'); await key('3'); await frame.locator('[data-part=denominator]').tap(); await key('8'); assert.equal(await frame.locator('#primary-result').textContent(), '9.525');
      await c.tap(); assert.equal(await frame.locator('#fraction-inputs').isVisible(), true); assert.equal(await frame.locator('#numerator-value').getAttribute('data-empty'), 'true'); assert.equal(await frame.locator('#denominator-value').getAttribute('data-empty'), 'true');
      await key('3'); await frame.locator('[data-part=denominator]').tap(); await key('8'); assert.equal(await frame.locator('#primary-result').textContent(), '9.525');
      await press(c); assert.equal(await frame.locator('#value').inputValue(), ''); assert.equal(await frame.locator('#value').isDisabled(), true); assert.equal(await frame.locator('#fraction-inputs').isVisible(), false); assert.equal(await frame.locator('#value').getAttribute('placeholder'), '単位入力待ち'); assert.equal(await frame.locator('#result-state').isVisible(), false);
      await frame.locator('#selection-open').tap(); assert.equal(await frame.locator('[data-reference=unspecified]').getAttribute('aria-pressed'), 'true'); assert.equal(await frame.locator('[data-mode=decimal]').getAttribute('aria-pressed'), 'true'); assert.equal(await frame.locator('#category-wheel [aria-selected=true]').textContent(), 'トルク'); await frame.locator('#picker-done').tap();
      assert.deepEqual(await geometry(c), cBox); assert.deepEqual(errors, []);
      console.log(`PASS WebKit ${width} ${theme}: short/long/cancel clear, settings retained/reset, fraction/pressure, date states, lock and geometry`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
