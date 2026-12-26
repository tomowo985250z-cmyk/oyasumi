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
  const { categories, convert, formatValue, formatDetail } = await import('../converter/units.mjs');
  const browser = await webkit.launch({ headless: true });
  try {
    for (const [width, height] of process.env.ROUNDING_WIDTH === '390' ? [[390, 844]] : process.env.ROUNDING_WIDTH === '375' ? [[375, 667]] : [[375, 667], [390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(process.env.OYASUMI_TEST_URL || `http://127.0.0.1:${server.address().port}/maintenance/#converter`);
      await page.frameLocator('#converter-frame').locator('main[data-locked]').waitFor({ state: 'attached' });
      const frame = page.frames().find(frame => frame.url().includes('/maintenance/converter.html'));
      const click = selector => frame.locator(selector).evaluate(node => node.click());
      const settle = () => frame.evaluate(async () => { await document.fonts.ready; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); });
      const wheel = async (id, label) => {
        const index = (await frame.locator(`#${id} [role=option]`).allTextContents()).indexOf(label);
        assert.ok(index >= 0);
        await frame.locator('#' + id).evaluate((node, index) => { node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll')); }, index);
        await frame.waitForFunction(() => document.getElementById('picker-done').getAttribute('aria-busy') !== 'true');
      };
      const choose = async (category, target, fraction = false) => {
        await click('#selection-open'); await wheel('category-wheel', category.name);
        await wheel('unit-wheel', category.units[0].label); await wheel('target-wheel', target.label);
        if (category.id === 'length') await click(`[data-mode="${fraction ? 'fraction' : 'decimal'}"]`);
        await frame.locator('#picker-done').tap();
      };
      const paste = async value => {
        await click('[data-key=AC]');
        await frame.evaluate(value => { const data = new DataTransfer(); data.setData('text', value); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true })); }, value);
        await settle();
      };
      const fits = selector => frame.locator(selector).evaluateAll(nodes => nodes.every(node => {
        const number = node.querySelector('.number'), unit = node.querySelector('.measurement-unit');
        const bounds = node.getBoundingClientRect(), n = number.getBoundingClientRect(), u = unit.getBoundingClientRect();
        return n.left >= bounds.left - 1 && n.right <= bounds.right + 1 && u.left >= bounds.left - 1 && u.right <= bounds.right + 1 && n.top >= bounds.top - 1 && u.bottom <= bounds.bottom + 1 && number.scrollWidth <= number.clientWidth + 1 && unit.scrollWidth <= unit.clientWidth + 1;
      }));
      for (const theme of ['light', 'dark']) {
        await frame.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        for (const category of categories) {
          await choose(category, category.units[1]);
          for (const value of ['0', '0.009525', '-0.03125', '0.0095245', '0.99995', '1.2345', '-1.2345', '1.2345e-9', '-1.2345e-9', '999999.9995']) {
            // Paste accepts ordinary decimal syntax; expand exponent inputs without changing their value.
            const input = value.includes('e') ? Number(value).toLocaleString('en-US', { maximumFractionDigits: 30, useGrouping: false }) : value;
            await paste(input);
            assert.equal(await frame.locator('#primary-result').textContent(), formatValue(convert(Number(input), category.id, category.units[0].id, category.units[1].id)));
            assert.ok(await fits('#primary-measurement'), `${width} ${theme} ${category.id} ${value}: main result must fit`);
            await click('#result-open'); await settle();
            assert.deepEqual(await frame.locator('#results .number').allTextContents(), category.units.map(unit => formatValue(convert(Number(input), category.id, category.units[0].id, unit.id))));
            assert.ok(await fits('#results .measurement'), `${width} ${theme} ${category.id} ${value}: list must fit`);
            assert.equal(new Set(await frame.locator('#results .number').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).fontSize))).size, 1);
            await click('.result-row:first-child');
            assert.equal(await frame.locator('#detail-value').textContent(), formatDetail(Number(input)));
            await click('#detail-close'); await click('#all-results-close');
          }
        }
        const length = categories.find(category => category.id === 'length');
        await choose(length, length.units.find(unit => unit.id === 'm'), true); await paste('3/8');
        assert.equal(await frame.locator('#primary-result').textContent(), '0.009525');
        await frame.locator('[data-key="="]').tap();
        assert.equal(await frame.locator('#primary-result').textContent(), '0.009525');
        assert.equal(await frame.locator('#result-open').getAttribute('data-confirmed'), 'true');
        await page.screenshot({ path: path.join(__dirname, `.verify-rounding-${width}-${theme}.png`) });
        // Use the supported long hold to resume editing before the next theme.
        const unlock = await frame.locator('[data-key="="]').boundingBox();
        await page.mouse.move(unlock.x + unlock.width / 2, unlock.y + unlock.height / 2); await page.mouse.down(); await page.waitForTimeout(1100); await page.mouse.up();
        console.log(`PASS WebKit ${width}x${height} ${theme}: all-category signs/zero/tiny/boundaries, rounded-only markers, main/list auto-fit and uniform fonts, unchanged details, 3/8 in = 0.009525 m before/after confirmation`);
      }
      assert.deepEqual(errors, []); await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
