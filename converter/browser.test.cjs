const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const confirmationTest = process.argv.includes('--confirmation');
const layoutTest = process.argv.includes('--list-layout') || process.argv.includes('--fractions') || confirmationTest;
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
  const { categories, formatValue, formatDetail, convert } = await import('./units.mjs');
  try {
    const viewports = process.argv.includes('--fractions') ? [[375, 667], [390, 844]] : layoutTest ? [[375, 667], [390, 844], [1280, 900]] : [[375, 667], [390, 667], [375, 844], [390, 844]];
    for (const [width, height] of viewports) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: width < 600, hasTouch: true });
      const page = await context.newPage(), errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/converter/`);
      await page.evaluate(() => document.fonts.ready);
      const reference = layoutTest ? null : await context.newPage();
      if (reference) {
        await reference.goto(`http://127.0.0.1:${server.address().port}/maintenance/`);
        await reference.evaluate(async () => { await document.fonts.ready; await new Promise(requestAnimationFrame); });
      }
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
      if (reference) for (const theme of ['light', 'dark']) {
        await reference.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
        referenceMetrics[theme] = await metrics(reference, true);
        referenceMetrics[theme].input.width = referenceMetrics[theme].deck.width;
        await reference.screenshot({ path: path.join(__dirname, `.verify-time-reference-${width}-${height}-${theme}.png`) });
      }
      await reference?.close();
      await page.bringToFront();
      page.setDefaultTimeout(10000);
      const press = key => page.locator(`[data-key="${key}"]`).tap();
      const paste = text => page.evaluate(text => {
        const clipboardData = new DataTransfer(); clipboardData.setData('text', text);
        document.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
      }, text);
      const frame = () => page.evaluate(() => new Promise(requestAnimationFrame));
      const unlock = async () => {
        if (await page.locator('#result-open').getAttribute('data-confirmed') !== 'true') return;
        const box = await page.locator('[data-key="="]').boundingBox();
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
        await page.waitForFunction(() => document.getElementById('result-open').dataset.confirmed === 'false');
        await page.mouse.up();
      };
      const option = async selector => {
        await unlock();
        await page.locator('#selection-open').tap();
        assert.ok(await page.locator(selector).evaluate(node => node.getBoundingClientRect().height >= 44 && parseFloat(getComputedStyle(node).fontSize) >= 16));
        await page.locator(selector).tap(); await page.locator('#picker-done').tap();
      };
      const wheel = async (id, index) => {
        const state = await page.locator(id).evaluate((node, index) => {
          node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll'));
          return node.getAttribute('aria-activedescendant');
        }, index);
        assert.equal(state, `${id.slice(1)}-${index}`);
        await page.waitForFunction(() => !document.getElementById('picker-done').disabled);
      };
      const pickUnit = async (id, label) => {
        const index = (await page.locator(id + ' [role="option"]').allTextContents()).indexOf(label);
        assert.ok(index >= 0, `${id}: ${label}`); await wheel(id, index);
      };
      const choose = async (category, source, target, mode) => {
        await unlock();
        await page.locator('#selection-open').tap();
        const before = await page.locator('#value').inputValue();
        await wheel('#category-wheel', category);
        await pickUnit('#unit-wheel', source == null ? '未選択' : categories[category].units[source].label);
        if (mode) await page.locator(`[data-mode="${mode}"]`).tap();
        await pickUnit('#target-wheel', target == null ? '未選択' : categories[category].units[target].label);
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
          const numbers = [...document.querySelectorAll('.input-panel .number,#primary-result,.fraction-digit,.measurement-unit')].filter(node => node.getClientRects().length);
          const field = document.getElementById('value'), fieldStyle = getComputedStyle(field);
          const canvas = document.createElement('canvas').getContext('2d');
          canvas.font = `${fieldStyle.fontWeight} ${fieldStyle.fontSize} ${fieldStyle.fontFamily}`;
          return { order: result.bottom <= input.top && input.bottom <= document.querySelector('.number-keys').getBoundingClientRect().top, bottom: keys.bottom,
            width: document.documentElement.scrollWidth, gap: style.gap,
            keyHeights: [...document.querySelectorAll('.keypad [data-key]')].map(node => node.getBoundingClientRect().height),
            radius: getComputedStyle(document.querySelector('[data-key="7"]')).borderRadius,
            inputFits: field.hidden || (canvas.measureText(field.value).width <= field.clientWidth && parseFloat(fieldStyle.fontSize) * 1.05 <= field.clientHeight),
            numbersFit: numbers.every(node => node.scrollWidth <= node.clientWidth + 1 && node.getBoundingClientRect().bottom <= node.parentElement.getBoundingClientRect().bottom),
            inline: [...document.querySelectorAll('main .measurement')].filter(node => node.getClientRects().length).every(node => node.querySelector('.number').getBoundingClientRect().right <= node.querySelector('.measurement-unit').getBoundingClientRect().left),
            caption: document.querySelector('.result-caption').textContent === '変換結果' && getComputedStyle(document.querySelector('.result-caption')).fontWeight === '700',
            labelsFit: ['source-unit', 'target-name'].every(id => { const node = document.getElementById(id); return node.scrollWidth <= node.clientWidth + 1; }) };
        });
        assert.ok(data.order && data.bottom <= height && data.width <= width && data.inputFits && data.numbersFit && data.labelsFit && data.inline && data.caption, JSON.stringify(data));
        assert.equal(data.gap, '8px'); assert.equal(data.radius, '16px');
        assert.ok(data.keyHeights.every(value => value >= 44));
        const actual = await metrics(page, false);
        const theme = await page.evaluate(() => document.documentElement.dataset.theme);
        for (const [name, expected] of Object.entries(referenceMetrics[theme])) for (const [key, value] of Object.entries(expected)) {
          if (['color', 'background'].includes(key) && await page.locator('#result-open').getAttribute('data-confirmed') === 'true') continue;
          if (typeof value === 'number') assert.ok(Math.abs(actual[name][key] - value) <= 0.1, `${name}.${key}: converter=${actual[name][key]}, maintenance=${value}`);
          else assert.equal(actual[name][key], value, `${name}.${key}`);
        }
      };
      if (confirmationTest) {
        const button = page.locator('[data-key="="]'), progress = page.locator('.hold-progress');
        const touch = width < 600 ? await context.newCDPSession(page) : null;
        let center;
        const down = async () => {
          const box = await button.boundingBox(); center = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
          if (touch) await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [center] });
          else { await page.mouse.move(center.x, center.y); await page.mouse.down(); }
        };
        const up = () => touch ? touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }) : page.mouse.up();
        const move = point => touch ? touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point] }) : page.mouse.move(point.x, point.y);
        const snapshot = () => page.evaluate(() => ['value', 'confirmed-value', 'category-name', 'source-unit', 'target-name', 'primary-result', 'result-reference'].map(id => {
          const node = document.getElementById(id); return id === 'value' ? node.value : node.textContent;
        }));
        const geometry = () => page.evaluate(() => ['#result-open', '.input-panel', '.keypad', ...Array.from(document.querySelectorAll('[data-key]'), node => `[data-key="${node.dataset.key}"]`)].map(selector => {
          const r = document.querySelector(selector).getBoundingClientRect(); return [r.x, r.y, r.width, r.height];
        }));
        const locked = async () => {
          assert.equal(await page.locator('#result-state').textContent(), '確定済');
          assert.equal(await button.textContent(), '長押しで解除');
          assert.equal(await page.locator('#result-open').getAttribute('data-confirmed'), 'true');
          assert.ok(await page.locator('.keypad [data-key],#selection-open,[data-mode],[data-reference],[data-part],#value').evaluateAll(nodes => nodes.every(node => node.dataset.key === '=' ? !node.disabled : node.disabled)));
          assert.ok(await page.evaluate(() => {
            const result = document.getElementById('result-open'), status = document.getElementById('result-state'), button = document.querySelector('[data-key="="]'), label = button.querySelector('.confirm-label');
            const s = status.getBoundingClientRect(), caption = result.querySelector('.result-caption').getBoundingClientRect(), b = button.getBoundingClientRect(), l = label.getBoundingClientRect();
            return getComputedStyle(result).outlineWidth === '2px' && getComputedStyle(status).color === getComputedStyle(result).outlineColor && caption.right < s.left && label.scrollWidth <= label.clientWidth + 1 && l.left >= b.left && l.right <= b.right && l.bottom <= b.bottom && getComputedStyle(document.querySelector('[data-key="AC"]')).filter === 'brightness(0.75)';
          }));
        };
        for (const theme of ['light', 'dark']) {
          await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
          await choose(0, 0, 1); await press('AC');
          assert.equal(await page.locator('#value').getAttribute('placeholder'), '未入力');
          assert.equal(await button.isDisabled(), true);
          assert.equal(await page.locator('#result-state').textContent(), '入力中');
          await press('sign'); assert.equal(await page.locator('#value').inputValue(), '−');
          assert.equal(await button.isDisabled(), true); await page.keyboard.press('Enter');
          assert.equal(await page.locator('#result-open').getAttribute('data-confirmed'), 'false');
          assert.ok(await page.locator('#value').evaluate(node => getComputedStyle(node).color !== getComputedStyle(node, '::placeholder').color));
          await press('AC'); assert.equal(await page.locator('#value').inputValue(), '');
          await paste('12'); await frame(); const before = await snapshot(), rects = await geometry();
          const yellow = await page.locator('#result-state').evaluate(node => getComputedStyle(node).color);
          await press('='); await locked(); assert.deepEqual(await geometry(), rects);
          assert.notEqual(await page.locator('#result-state').evaluate(node => getComputedStyle(node).color), yellow);
          await page.keyboard.type('99.-'); await page.keyboard.press('Delete'); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await paste('88');
          await page.evaluate(() => {
            for (const node of document.querySelectorAll('[data-key],#selection-open,#confirmed-input,[data-mode],[data-reference],[data-part]')) node.click();
          });
          await locked(); assert.deepEqual(await snapshot(), before); assert.equal(await page.locator('#picker').evaluate(node => node.open), false);
          await page.locator('#result-open').tap(); await page.locator('.result-row').nth(1).tap();
          assert.equal(await page.locator('#detail-value').textContent(), '1');
          await page.locator('#detail-close').tap(); await page.locator('#precision-open').tap();
          await page.locator('#precision-close').tap(); await page.locator('#all-results-close').tap(); await locked();
          await down(); await page.waitForTimeout(350);
          assert.ok(Number(await progress.getAttribute('aria-valuenow')) > 0 && Number(await progress.getAttribute('aria-valuenow')) < 100);
          await up(); await page.waitForTimeout(750); await locked();
          assert.equal(await progress.getAttribute('aria-valuenow'), '0');
          await down(); await page.waitForTimeout(250); await move({ x: center.x - 100, y: center.y });
          await page.waitForTimeout(850); await move(center); await page.waitForTimeout(200); await up(); await locked();
          assert.equal(await progress.getAttribute('aria-valuenow'), '0');
          const began = Date.now(); await down();
          await page.waitForFunction(() => document.getElementById('result-open').dataset.confirmed === 'false');
          assert.ok(Date.now() - began >= 1000); await up(); await frame();
          await state('1', false, true); assert.deepEqual(await snapshot(), before);
          await press('3'); await state('10.25', false, true); await press('AC');
          assert.equal(await page.locator('#value').inputValue(), ''); assert.equal(await button.isDisabled(), true);
          await press('0'); await press('='); await locked(); await unlock(); await state('0', false, true);
          await choose(2, 0, 3, 'fraction'); await press('AC');
          assert.ok((await page.locator('.fraction-digit').allTextContents()).every(text => text === '未入力'));
          assert.ok(await page.locator('.fraction-digit').evaluateAll(nodes => nodes.every(node => getComputedStyle(node).color === getComputedStyle(document.getElementById('value'), '::placeholder').color)));
          await page.locator('[data-part="numerator"]').tap(); await press('1'); assert.equal(await button.isDisabled(), true);
          await page.locator('[data-part="denominator"]').tap(); await press('0'); assert.equal(await button.isDisabled(), true);
          await paste('1 1/4'); await press('='); await locked(); await unlock(); await state('31.75', false, true);
          assert.deepEqual(await page.locator('.fraction-digit').allTextContents(), ['1', '1', '4']);
          await choose(1, 0, 3); await option('[data-reference="gauge"]'); await press('1'); await press('='); await locked();
          assert.match(await page.locator('#result-reference').textContent(), /ゲージ圧/);
          await page.screenshot({ path: path.join(__dirname, `.verify-lock-${width}-${height}-${theme}.png`) });
          await unlock(); await state('6894.757', false, true);
        }
        await page.evaluate(async () => { await navigator.serviceWorker.ready; });
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        await context.setOffline(true); await page.reload(); await choose(0, 0, 1); await paste('12'); await press('='); await locked(); await unlock();
        assert.ok(await page.evaluate(async () => (await caches.keys()).includes('oyasumi-converter-v21')));
        assert.deepEqual(errors, []);
        console.log(`PASS ${width}x${height}: light/dark, yellow/green status, unchanged geometry, input/AC/picker/keyboard/paste locks, readable list/details, short/outside cancellation, 1s ${touch ? 'touch' : 'mouse'} unlock and progress, preserved values/fractions/pressure, empty versus minus/zero, offline`);
        await context.close(); continue;
      }
      if (layoutTest) {
        const fractionLayout = async confirmed => {
          await frame(); await frame();
          const data = await page.evaluate(confirmed => {
            const parent = document.querySelector(confirmed ? '#confirmed-input' : '#editing-input');
            const box = parent.getBoundingClientRect();
            const unit = parent.querySelector('.measurement-unit').getBoundingClientRect();
            const digits = [...parent.querySelectorAll(confirmed ? '#confirmed-value' : '.fraction-digit')];
            const fits = digits.every(node => {
              const r = node.getBoundingClientRect();
              return r.left >= box.left && r.right <= unit.left && r.top >= box.top && r.bottom <= box.bottom && node.scrollWidth <= node.clientWidth + 1;
            });
            let horizontal, gap;
            if (confirmed) {
              const number = digits[0], separator = number.textContent.indexOf('\u2002');
              horizontal = number.textContent.includes('/') && getComputedStyle(number).whiteSpace === 'nowrap' && number.children.length === 0;
              gap = separator < 0 ? 12 : (() => {
                const range = document.createRange();
                range.setStart(number.firstChild, separator); range.setEnd(number.firstChild, separator + 1);
                return range.getBoundingClientRect().width;
              })();
              if (separator >= 0) horizontal &&= gap >= parseFloat(getComputedStyle(number).fontSize) * .49;
            } else {
              const w = document.querySelector('#fraction-whole').getBoundingClientRect();
              const n = document.querySelector('#fraction-numerator').getBoundingClientRect();
              const slash = document.querySelector('.fraction-slash').getBoundingClientRect();
              const d = document.querySelector('#fraction-denominator').getBoundingClientRect();
              gap = n.left - w.right;
              horizontal = Math.abs(n.top - d.top) < 1 && Math.abs(w.top - n.top) < 1 && n.right <= slash.left && slash.right <= d.left;
            }
            return { fits, gap, horizontal, unitFits: unit.right <= box.right, digits: digits.map(node => ({ text: node.textContent, bounds: node.getBoundingClientRect().toJSON(), scroll: node.scrollWidth, width: node.clientWidth })) };
          }, confirmed);
          assert.ok(data.fits && data.horizontal && data.unitFits && (confirmed || data.gap >= 12), JSON.stringify(data));
        };
        let checked = 0;
        const inspect = async () => {
          await frame(); await frame();
          const data = await page.locator('#results').evaluate(node => {
            const items = [...node.querySelectorAll('.measurement')].map(row => {
              const number = row.querySelector('.number'), unit = row.querySelector('.measurement-unit');
              const n = number.getBoundingClientRect(), u = unit.getBoundingClientRect(), r = row.getBoundingClientRect(), card = row.parentElement.getBoundingClientRect();
              return {
                fits: row.scrollWidth <= row.clientWidth + 1 && Math.min(n.left, u.left) >= card.left + 8 && Math.max(n.right, u.right) <= card.right - 8 && n.top >= card.top + 4 && u.bottom <= card.bottom - 4,
                alignment: n.bottom + 3.9 <= u.top && Math.abs((n.left + n.right - r.left - r.right) / 2) < .1 && Math.abs((u.left + u.right - r.left - r.right) / 2) < .1,
                position: n.top - card.top, unitSize: getComputedStyle(unit).fontSize,
                nowrap: getComputedStyle(number).whiteSpace === 'nowrap' && getComputedStyle(unit).whiteSpace === 'nowrap',
                size: parseFloat(getComputedStyle(number).fontSize), width: card.width, height: card.height,
                text: number.textContent + ' ' + unit.textContent, scroll: row.scrollWidth, client: row.clientWidth,
                bounds: [n.left, n.right, u.left, u.right, r.bottom, card.left, card.right, card.bottom] };
            });
            return { columns: getComputedStyle(node).gridTemplateColumns.split(' ').length, items };
          });
          assert.equal(data.columns, 2); assert.equal(new Set(data.items.map(item => item.size)).size, 1);
          assert.equal(new Set(data.items.map(item => item.unitSize)).size, 1);
          assert.ok(Math.max(...data.items.map(item => item.position)) - Math.min(...data.items.map(item => item.position)) < .1);
          assert.ok(Math.max(...data.items.map(item => item.height)) - Math.min(...data.items.map(item => item.height)) < .1);
          for (const item of data.items) {
            assert.ok(item.fits && item.alignment && item.nowrap, JSON.stringify(item));
            checked++;
          }
          return data.items.map(item => [item.width, item.height]);
        };
        for (const theme of ['light', 'dark']) {
          await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
          await choose(2, 0, 3, 'fraction');
          for (const text of ['1 1/4', '3/16', '-1 1/4', '123456789012345 123456789012345/999999999999999']) {
            await paste(text); await fractionLayout(false);
            const result = await page.locator('#primary-result').textContent();
            await press('='); await fractionLayout(true);
            assert.equal(await page.locator('#primary-result').textContent(), result);
            if (text === '1 1/4') {
              assert.equal(result, '31.75');
              await page.screenshot({ path: path.join(__dirname, `.verify-mixed-${width}-${height}-${theme}.png`) });
            }
            await unlock(); await fractionLayout(false);
          }
          await press('AC'); await fractionLayout(false);
          for (const [part, digit] of [['whole', '1'], ['numerator', '1']]) {
            await page.locator(`[data-part="${part}"]`).tap(); await press(digit); await fractionLayout(false);
            assert.equal(await page.locator('#primary-result').textContent(), '');
          }
          await page.locator('[data-part="denominator"]').tap(); await press('0'); await fractionLayout(false);
          assert.equal(await page.locator('#primary-result').textContent(), '');
          await page.keyboard.press('Backspace'); await press('4'); await fractionLayout(false);
          assert.equal(await page.locator('#primary-result').textContent(), '31.75');
          if (!process.argv.includes('--fractions')) for (let category = 0; category < categories.length; category++) {
            await choose(category, 0, 1, category === 2 ? 'decimal' : undefined);
            let dimensions;
            for (const value of ['0', '1.23456', '-999999.9994', '999999999999999', '0.00000000000001']) {
              await paste(value); await frame(); await frame();
              const expected = convert(Number(value), categories[category].id, categories[category].units[0].id, categories[category].units[1].id);
              assert.equal(await page.locator('#primary-result').textContent(), formatValue(expected));
              assert.ok(await page.locator('#primary-measurement').evaluate(row => {
                const n = row.querySelector('.number').getBoundingClientRect(), u = row.querySelector('.measurement-unit').getBoundingClientRect(), r = row.getBoundingClientRect();
                return n.left >= r.left && u.right <= r.right && n.right <= u.left && row.scrollWidth <= row.clientWidth + 1;
              }));
              await page.locator('#result-open').tap();
              const current = await inspect();
              assert.deepEqual(await page.locator('#results .number').allTextContents(), categories[category].units.map(unit => formatValue(convert(Number(value), categories[category].id, categories[category].units[0].id, unit.id))));
              if (value === '999999999999999') {
                await page.locator('#results .result-row').first().tap(); await frame();
                assert.equal(await page.locator('#detail-value').textContent(), formatDetail(Number(value)));
                await page.locator('#detail-close').tap();
              }
              if (dimensions) assert.deepEqual(current, dimensions); else dimensions = current;
              if (value === '1.23456') await page.screenshot({ path: path.join(__dirname, `.verify-list-${category}-${width}-${height}-${theme}.png`) });
              if (value === '0.00000000000001') {
                await page.setViewportSize({ width: width === 375 ? 390 : 375, height }); await inspect();
                await page.setViewportSize({ width, height }); await inspect();
              }
              await page.locator('#all-results-close').tap();
            }
          }

        }
        if (!process.argv.includes('--fractions')) assert.ok(checked > 0); assert.deepEqual(errors, []);
        if (process.argv.includes('--fractions')) console.log(`PASS ${width}x${height}: mixed fractions editing/confirmed, horizontal fractions, wider integer gap, restored font and unit placement, negatives, long values, incomplete/zero denominator, light/dark`);
        else console.log(`PASS ${width}x${height}: all 7 categories, light/dark, ${checked} stacked checks, centered numbers and units, uniform positions/fonts/heights, unchanged card dimensions, live resize; mixed fractions editing/confirmed, negatives, long values, incomplete/zero denominator`);
        await context.close(); continue;
      }
      await state('', false, false);
      assert.equal(await page.locator('[data-key="1"]').isDisabled(), true);
      await page.keyboard.type('123'); await paste('12.5'); await page.keyboard.press('Enter');
      assert.equal(await page.locator('#value').inputValue(), ''); await state('', false, false);
      for (const theme of ['light', 'dark']) {
        await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
        await choose(0, 0, 1); await press('AC');
        assert.equal(await page.locator('#input-kind').count(), 0);
        await page.keyboard.type('12'); await state('1', false, true);
        await press('='); await state('1', true, false);
        assert.equal(await page.locator('#confirmed-value').textContent(), '12');
        assert.equal(await page.locator('#confirmed-unit').textContent(), 'in-lb');
        assert.equal(await page.locator('#target-name').textContent(), 'ft-lb');
        await choose(0, 0, 1); await state('1', false, true); await press('AC');
        await press('3'); await state('0.25', false, true);
        await press('='); await page.keyboard.press('Backspace'); await state('0.25', true, false);
        await unlock(); await page.keyboard.press('Backspace'); await state('', false, false);
        await press('0'); await press('='); await state('0', true, false);
        await unlock(); await press('AC'); await press('sign'); await state('', false, true);
        await press('AC'); await press('.'); await press('5'); await press('=');
        await state('0.042', true, false);
        await page.locator('#result-open').tap(); await frame();
        await page.locator('#precision-open').tap();
        assert.match(await page.locator('#precision-info').textContent(), /小数点以下最大3桁.*有効数字12桁.*≈/s);
        await page.locator('#precision-close').tap();
        assert.equal(await page.locator('.result-row').count(), 7);
        const list = await page.locator('.number').evaluateAll(nodes => {
          nodes = nodes.filter(node => node.closest('#results'));
          return { sizes: nodes.map(node => getComputedStyle(node).fontSize), fits: nodes.every(node => node.parentElement.scrollWidth <= node.parentElement.clientWidth + 1 && getComputedStyle(node).fontWeight === '700') };
        });
        assert.equal(new Set(list.sizes).size, 1); assert.ok(list.fits);
        await page.locator('.result-row').nth(1).tap();
        assert.equal(await page.locator('#detail-value').textContent(), '≈0.0416666666667');
        assert.ok(await page.locator('#detail').evaluate(node => [...node.querySelectorAll('.measurement')].every(row => {
          const number = row.querySelector('.number').getBoundingClientRect(), unit = row.querySelector('.measurement-unit').getBoundingClientRect();
          return number.right <= unit.left && row.scrollWidth <= row.clientWidth + 1;
        })));
        await page.keyboard.type('9'); await paste('7');
        assert.equal(await page.locator('#value').inputValue(), '0.5');
        await page.locator('#detail-close').tap(); await page.locator('#all-results-close').tap();
        await layout();
        await page.screenshot({ path: path.join(__dirname, `.verify-calculator-${width}-${height}-${theme}.png`) });
        for (const input of ['999999999999999', '0.00000000000001', '-1234567.8901234']) {
          await unlock(); await paste(input); await layout();
          assert.notEqual(numeric(await page.locator('#primary-result').textContent()), 0);
          await page.locator('#result-open').tap(); await frame();
          const listFits = await page.locator('#results .measurement').evaluateAll(nodes => ({
            sizes: nodes.map(node => getComputedStyle(node.querySelector('.number')).fontSize),
            fits: nodes.every(node => node.scrollWidth <= node.clientWidth + 1 && node.querySelector('.number').getBoundingClientRect().bottom <= node.querySelector('.measurement-unit').getBoundingClientRect().top)
          }));
          assert.equal(new Set(listFits.sizes).size, 1); assert.ok(listFits.fits);
          await page.locator('#all-results-close').tap();
          await press('='); assert.equal(await page.locator('#result-open').getAttribute('data-confirmed'), 'true');
        }
        await choose(1, 0, 3); await state('', false, false);
        await page.keyboard.type('1');
        for (const reference of ['unspecified', 'gauge', 'absolute']) {
          await option(`[data-reference="${reference}"]`);
          assert.equal(await page.locator('#primary-result').textContent(), '6894.757');
          await press('='); await state('6894.757', true, false); await layout();
        }
        await page.locator('#result-open').tap();
        assert.match(await page.locator('#list-reference').textContent(), /絶対圧/);
        await page.locator('.result-row').nth(3).tap();
        assert.equal(await page.locator('#detail-value').textContent(), '≈6,894.75729317');
        assert.equal(await page.locator('#detail-source').textContent(), 'psia');
        assert.match(await page.locator('#detail-reference').textContent(), /絶対圧.*大気圧補正なし/);
        await page.locator('#detail-close').tap(); await page.locator('#all-results-close').tap();
        await unlock(); await press('sign'); await state('−6894.757', false, true);
        await choose(2, 0, 3); await option('[data-mode="fraction"]');
        await page.locator('#selection-open').tap();
        assert.ok(await page.locator('[data-mode="fraction"]').evaluate(node => node.getBoundingClientRect().height >= 44 && parseFloat(getComputedStyle(node).fontSize) >= 20));
        await page.locator('#picker-done').tap();
        for (const [part, digits] of [['whole', '1'], ['numerator', '1'], ['denominator', '4']]) {
          await page.locator(`[data-part="${part}"]`).tap();
          for (const digit of digits) await press(digit);
        }
        await state('31.75', false, true); await press('='); await state('31.75', true, false);
        await layout();
        await page.screenshot({ path: path.join(__dirname, `.verify-fraction-${width}-${height}-${theme}.png`) });
        await unlock();
        await page.locator('[data-part="denominator"]').tap();
        await page.keyboard.press('Backspace'); await press('0');
        assert.equal(await page.locator('[data-key="="]').isDisabled(), true);
        await page.keyboard.press('Enter'); await state('', false, true);
        assert.match(await page.locator('#status').textContent(), /分母に0/);
        await press('AC');
        assert.ok((await page.locator('.fraction-digit').allTextContents()).every(value => value === '未入力'));
        await paste('3/16'); await state('4.763', false, true);
        await paste('-1 1/4'); await state('−31.75', false, true); await press('='); await state('−31.75', true, false);
        await option('[data-mode="decimal"]'); await state('', false, false);
        await choose(2, 0, 0, 'fraction');
        await paste('3/8'); await state('0.375', false, true); await press('='); await state('0.375', true, false);
        assert.equal(await page.locator('#target-name').textContent(), 'in');
        assert.equal(await page.locator('#confirmed-value').textContent(), '3/8');
        await option('[data-mode="decimal"]');
        assert.equal(await page.locator('#target-name').textContent(), '未選択');
        assert.equal(await page.locator('[data-key="1"]').isDisabled(), true);
        await page.keyboard.type('5'); await paste('8'); assert.equal(await page.locator('#value').inputValue(), '');
        await choose(0, 0, null);
        await page.locator('#selection-open').tap();
        assert.ok(!(await page.locator('#target-wheel [role="option"]').allTextContents()).includes('in-lb'));
        await page.locator('#picker-done').tap();
        assert.equal(await page.locator('[data-key="1"]').isDisabled(), true);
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
      await press('='); await state('0.083', true, false);
      await page.evaluate(async () => { await navigator.serviceWorker.ready; });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await context.setOffline(true); await page.reload(); await choose(0, 0, 1); await press('1');
      await state('0.083', false, true); await press('='); await state('0.083', true, false);
      assert.ok(await page.evaluate(async () => (await caches.keys()).includes('oyasumi-converter-v21')));
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}x${height}: time-calculator geometry matches within 0.1px (result/input row/keypad/numeric keys/bottom), full-width input, four actions; font sizes/gaps/radii, conversion, fractions, pressure, light/dark, rapid touch, offline`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
