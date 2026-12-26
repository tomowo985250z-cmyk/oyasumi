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
    for (const [width, height] of process.env.LIST_WIDTH === '390' ? [[390, 844]] : process.env.LIST_WIDTH === '375' ? [[375, 667]] : [[375, 667], [390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true });
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.goto(process.env.OYASUMI_TEST_URL || `http://127.0.0.1:${server.address().port}/maintenance/#converter`);
      await page.frameLocator('#converter-frame').locator('main[data-locked]').waitFor({ state: 'attached' });
      const frame = page.frames().find(frame => frame.url().includes('/maintenance/converter.html'));
      const unitSizes = new Set(), primaryUnitSizes = new Set(), detailUnitSizes = new Set(), numberSizes = new Set();
      const primary = async () => {
        await settle();
        const data = await frame.locator('#primary-measurement').evaluate(node => {
          const number = node.querySelector('.number'), unit = node.querySelector('.measurement-unit'), box = node.getBoundingClientRect(), n = number.getBoundingClientRect(), u = unit.getBoundingClientRect();
          return { boxes:[box.toJSON(),n.toJSON(),u.toJSON()], scroll:[unit.scrollWidth,unit.clientWidth,number.scrollWidth,number.clientWidth], size: parseFloat(getComputedStyle(unit).fontSize), fits: n.left >= box.left - 1 && u.right <= box.right + 1 && n.right + 5 <= u.left && unit.scrollWidth <= unit.clientWidth + 1 && number.scrollWidth <= number.clientWidth + 1 };
        });
        assert.ok(data.fits, 'Main result and unit must fit without overlap: ' + JSON.stringify(data));
        primaryUnitSizes.add(data.size); assert.equal(primaryUnitSizes.size, 1, 'Main unit size must stay fixed across categories and input lengths');
      };
      const click = selector => frame.locator(selector).evaluate(node => node.click());
      const settle = async () => {
        await frame.evaluate(async () => { await document.fonts.ready; await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); });
        const fonts = await frame.evaluate(() => {
          const style = selector => [...document.querySelectorAll(selector)].filter(node => node.getClientRects().length).map(node => { const s = getComputedStyle(node); return [s.fontFamily, s.fontVariantNumeric]; });
          return { numbers:style('#value,.number,.fraction-digit:not([data-empty=true])'), units:style('.measurement-unit,#unit-wheel [role=option],#target-wheel [role=option]'), other:style('.result-caption,.keypad [data-key],#category-wheel [role=option]') };
        });
        for (const [family, numeric] of fonts.numbers) { assert.match(family,/^Arial/); assert.equal(numeric,'tabular-nums'); }
        for (const [family, numeric] of fonts.units) { assert.match(family,/^Arial/); assert.equal(numeric,'proportional-nums'); }
        for (const [family] of fonts.other) assert.match(family,/^"Maintenance Inter"/);
      };
      const wheel = async (id, label) => {
        const index = (await frame.locator(`#${id} [role=option]`).allTextContents()).indexOf(label); assert.ok(index >= 0);
        await frame.locator('#' + id).evaluate((node, index) => { node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll')); }, index);
        await frame.waitForFunction(() => document.getElementById('picker-done').getAttribute('aria-busy') !== 'true');
      };
      const choose = async (category, source, target, fraction = false) => {
        await click('#selection-open'); await wheel('category-wheel', category.name); await wheel('unit-wheel', source.label);
        if (category.id === 'length') await click(`[data-mode="${fraction ? 'fraction' : 'decimal'}"]`);
        await wheel('target-wheel', target.label); await settle(); await frame.locator('#picker-done').tap();
      };
      for (const theme of process.env.LIST_THEME ? [process.env.LIST_THEME] : ['light', 'dark']) {
        await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        await frame.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
        const reference = await page.locator('.result').evaluate(node => {
          const value = node.querySelector('#result'), before = value.dataset.confirmed;
          value.dataset.confirmed = 'true'; const style = getComputedStyle(node), result = { width: style.outlineWidth, offset: style.outlineOffset, color: style.outlineColor };
          if (before === undefined) delete value.dataset.confirmed; else value.dataset.confirmed = before;
          return result;
        });
        for (const category of categories) {
          const pairs = [[category.units.at(-1), category.units[Math.floor(category.units.length / 2) - 1]], [category.units[0], category.units.at(-1)]];
          const longest = category.units.reduce((a, b) => a.label.length > b.label.length ? a : b);
          if (longest !== category.units[0] && !pairs.some(pair => pair[0] === category.units[0] && pair[1] === longest)) pairs.push([category.units[0], longest]);
          if (process.env.DETAIL_ONLY) { pairs.splice(0, pairs.length, [category.units[0] === longest ? category.units[1] : category.units[0], longest]); }
          if (category.id === 'length') pairs.push([category.units[0], category.units[0]]);
          for (const [source, target] of pairs) {
            const same = source === target;
            await choose(category, source, target, same);
            await primary();
            for (const input of same ? ['3/8'] : ['0', '-0.009525', '999999.9994']) {
              await click('[data-key=AC]');
              await frame.evaluate(input => { const data = new DataTransfer(); data.setData('text', input); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true })); }, input);
              await primary();
              if (category.id === 'volume' && source === category.units[0] && target === category.units.at(-1) && input === '-0.009525') await page.screenshot({ path: path.join(__dirname, `.verify-list-order-${width}-${theme}-main.png`) });
              const value = same ? .375 : Number(input), expected = [source, ...(same ? [] : [target]), ...category.units.filter(unit => unit !== source && unit !== target)];
              await click('#result-open'); await settle();
              assert.deepEqual(await frame.locator('#results .measurement-unit').allTextContents(), expected.map(unit => unit.label));
              assert.deepEqual(await frame.locator('#results .number').allTextContents(), expected.map(unit => formatValue(convert(value, category.id, source.id, unit.id))));
              const data = await frame.evaluate(() => {
                const rows = [...document.querySelectorAll('#results .result-row')];
                const metrics = () => rows.map(row => { const n = row.querySelector('.number'), u = row.querySelector('.measurement-unit'), card = row.getBoundingClientRect(); return { number: getComputedStyle(n).fontSize, unit: parseFloat(getComputedStyle(u).fontSize), card: [card.x, card.y, card.width, card.height], color: getComputedStyle(row).backgroundColor }; });
                return { after: metrics(), fits: rows.every(row => { const card = row.getBoundingClientRect(), n = row.querySelector('.number'), u = row.querySelector('.measurement-unit'), a = n.getBoundingClientRect(), b = u.getBoundingClientRect(); return a.left >= card.left && a.right <= card.right && b.left >= card.left && b.right <= card.right && a.top >= card.top && b.bottom <= card.bottom && b.top >= a.bottom + 3.9 && n.scrollWidth <= n.clientWidth + 1 && u.scrollWidth <= u.clientWidth + 1; }) };
              });
              assert.ok(data.fits, `${width} ${theme} ${category.id} ${input}: card text must fit`);
              for (const item of data.after) { unitSizes.add(item.unit); numberSizes.add(item.number); }
              assert.equal(unitSizes.size, 1, 'Unit font must stay fixed across every category, value and appearance');
              assert.equal(new Set(data.after.map(item => item.number)).size, 1);
              const targetIndex = same ? 0 : 1;
              const outline = await frame.locator('#results').evaluate((grid, targetIndex) => {
                const rows = [...grid.children], target = rows[targetIndex], before = target.getBoundingClientRect().toJSON(), style = getComputedStyle(target);
                const result = { count: grid.querySelectorAll('.target').length, correct: target.classList.contains('target'), width: style.outlineWidth, offset: style.outlineOffset, color: style.outlineColor };
                target.classList.remove('target'); result.unchanged = JSON.stringify(before) === JSON.stringify(target.getBoundingClientRect().toJSON()); target.classList.add('target');
                return result;
              }, targetIndex);
              assert.equal(outline.count, 1); assert.ok(outline.correct && outline.unchanged); assert.equal(outline.width, '2px'); assert.equal(outline.offset, '-2px');
              assert.deepEqual({ width: outline.width, offset: outline.offset, color: outline.color }, reference);
              const [left, right] = data.after.map(item => item.card);
              assert.equal(left[1], right[1]); assert.ok(left[0] < right[0]);
              await click('.result-row:nth-child(2)');
              assert.equal(await frame.locator('#detail-value').textContent(), formatDetail(convert(value, category.id, source.id, expected[1].id)));
              await settle();
              const detail = await frame.locator('#detail').evaluate(dialog => {
                const arrow = dialog.querySelector('.detail-arrow').getBoundingClientRect(), blocks = [...dialog.querySelectorAll('.measurement')], close = dialog.querySelector('#detail-close').getBoundingClientRect(), result = blocks[1], style = getComputedStyle(result);
                return { units: blocks.map(block => parseFloat(getComputedStyle(block.querySelector('.measurement-unit')).fontSize)),
                  fits: blocks.every(block => { const box = block.getBoundingClientRect(), number = block.querySelector('.number'), unit = block.querySelector('.measurement-unit'), n = number.getBoundingClientRect(), u = unit.getBoundingClientRect(); return n.bottom + 5 <= u.top && n.left >= box.left && n.right <= box.right && u.left >= box.left && u.right <= box.right && n.top >= box.top && u.bottom <= box.bottom && Math.abs(n.x + n.width / 2 - u.x - u.width / 2) < .2 && number.scrollWidth <= number.clientWidth + 1 && unit.scrollWidth <= unit.clientWidth + 1; }),
                  arrow: arrow.width >= 120 && arrow.height >= 44 && blocks[0].getBoundingClientRect().bottom <= arrow.top && arrow.bottom <= blocks[1].getBoundingClientRect().top,
                  visible: dialog.getBoundingClientRect().top >= 0 && close.bottom <= innerHeight && dialog.scrollHeight <= dialog.clientHeight + 1,
                  outline: { width: style.outlineWidth, offset: style.outlineOffset, color: style.outlineColor }, color: getComputedStyle(result.querySelector('.number')).color };
              });
              assert.ok(detail.fits && detail.arrow && detail.visible, JSON.stringify(detail));
              for (const size of detail.units) detailUnitSizes.add(size);
              assert.equal(detailUnitSizes.size, 1, 'Upper/lower detail units must have the same fixed size for all values and categories');
              assert.deepEqual(detail.outline, reference); assert.equal(detail.color, reference.color);
              if (process.env.DETAIL_ONLY && (category.id === 'volume' || same) && input !== '0') await page.screenshot({ path: path.join(__dirname, `.verify-detail-${width}-${theme}-${category.id}-${same ? 'fraction' : input.length > 8 ? 'long' : 'short'}.png`) });
              await click('#detail-close');
              if (category.id === 'length' && source === category.units[0] && target === category.units.at(-1) && input === '-0.009525') await page.screenshot({ path: path.join(__dirname, `.verify-list-order-${width}-${theme}.png`) });
              await frame.locator('#all-results-close').tap();
            }
          }
        }
        console.log(`PASS WebKit ${width}x${height} ${theme}: stacked input/arrow/result, fixed detail units ${[...detailUnitSizes][0]}px, green result, 8-digit precision, no clipping/overlap; normal/list units and input/conversion behavior preserved`);
      }
      assert.ok(numberSizes.size > 1, 'Numbers must still adapt to the displayed digits');
      assert.deepEqual(errors, []); await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
