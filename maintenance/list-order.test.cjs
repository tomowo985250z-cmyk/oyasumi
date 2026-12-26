const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit } = require('../../webkit-tools/core/package');
const app = fs.readFileSync(path.join(__dirname, '../converter/app.mjs'), 'utf8');
const previousFit = app.slice(app.indexOf('function fitNumbers()'), app.indexOf('function render()')).replace('* 1.5;', '* 1.2;').replace('unitSize / 1.5,', 'unitSize / 1.2,');
const server = http.createServer((req, res) => {
  const root = path.resolve(__dirname, '..'), url = new URL(req.url, 'http://localhost');
  const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type', ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css' })[path.extname(file)] || 'application/octet-stream');
  res.end(file.endsWith('converter' + path.sep + 'app.mjs') ? app + `\nglobalThis.listFit = fitNumbers; globalThis.previousListFit = ${previousFit};` : fs.readFileSync(file));
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { categories, convert, formatValue, formatDetail } = await import('../converter/units.mjs');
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
      for (const theme of ['light', 'dark']) {
        await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        await frame.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        for (const category of categories) {
          const pairs = [[category.units.at(-1), category.units[Math.floor(category.units.length / 2) - 1]], [category.units[0], category.units.at(-1)]];
          if (category.id === 'length') pairs.push([category.units[0], category.units[0]]);
          for (const [source, target] of pairs) {
            const same = source === target;
            await choose(category, source, target, same);
            for (const input of same ? ['3/8'] : ['12.5', '-0.009525', '999999.9994']) {
              await click('[data-key=AC]');
              await frame.evaluate(input => { const data = new DataTransfer(); data.setData('text', input); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true })); }, input);
              const value = same ? .375 : Number(input), expected = [source, ...(same ? [] : [target]), ...category.units.filter(unit => unit !== source && unit !== target)];
              await click('#result-open'); await settle();
              assert.deepEqual(await frame.locator('#results .measurement-unit').allTextContents(), expected.map(unit => unit.label));
              assert.deepEqual(await frame.locator('#results .number').allTextContents(), expected.map(unit => formatValue(convert(value, category.id, source.id, unit.id))));
              const data = await frame.evaluate(compare => {
                const rows = [...document.querySelectorAll('#results .result-row')];
                const metrics = () => rows.map(row => { const n = row.querySelector('.number'), u = row.querySelector('.measurement-unit'), card = row.getBoundingClientRect(); return { number: getComputedStyle(n).fontSize, unit: parseFloat(getComputedStyle(u).fontSize), card: [card.x, card.y, card.width, card.height], color: getComputedStyle(row).backgroundColor }; });
                let before;
                if (compare) { previousListFit(); before = metrics(); listFit(); }
                return { before, after: metrics(), fits: rows.every(row => { const card = row.getBoundingClientRect(), n = row.querySelector('.number'), u = row.querySelector('.measurement-unit'), a = n.getBoundingClientRect(), b = u.getBoundingClientRect(); return a.left >= card.left && a.right <= card.right && b.left >= card.left && b.right <= card.right && a.top >= card.top && b.bottom <= card.bottom && b.top >= a.bottom + 3.9 && n.scrollWidth <= n.clientWidth + 1 && u.scrollWidth <= u.clientWidth + 1; }) };
              }, !process.env.OYASUMI_TEST_URL);
              assert.ok(data.fits, `${width} ${theme} ${category.id} ${input}: card text must fit`);
              if (data.before) for (let i = 0; i < data.after.length; i++) {
                assert.equal(data.after[i].number, data.before[i].number); assert.deepEqual(data.after[i].card, data.before[i].card); assert.equal(data.after[i].color, data.before[i].color);
                assert.ok(data.after[i].unit >= data.before[i].unit - .01 && data.after[i].unit <= data.before[i].unit * 1.25 + .01);
              }
              const [left, right] = data.after.map(item => item.card);
              assert.equal(left[1], right[1]); assert.ok(left[0] < right[0]);
              await click('.result-row:nth-child(2)');
              assert.equal(await frame.locator('#detail-value').textContent(), formatDetail(convert(value, category.id, source.id, expected[1].id)));
              await click('#detail-close');
              if (category.id === 'length' && same) await page.screenshot({ path: path.join(__dirname, `.verify-list-order-${width}-${theme}.png`) });
              await frame.locator('#all-results-close').tap();
            }
          }
        }
        console.log(`PASS WebKit ${width}x${height} ${theme}: source/target first, stable remaining order, no duplicate same-unit fractions, all-category labels fit, unchanged number fonts/cards/colors/rounding/details, enlarged unit labels`);
      }
      assert.deepEqual(errors, []); await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
