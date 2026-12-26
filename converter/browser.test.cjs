const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const numeric = text => Number(text.replace(/[≈,]/g, '').replace(/−/g, '-'));
const { chromium } = require(path.resolve(__dirname, '../../webkit-tools/core/package'));
const types = { '.html': 'text/html', '.mjs': 'text/javascript', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };
const server = http.createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const relative = url.pathname.replace(/^\/converter\//, '') || 'index.html';
  const file = path.resolve(__dirname, relative);
  if (!url.pathname.startsWith('/converter/') || !file.startsWith(__dirname + path.sep) || !fs.existsSync(file)) { response.writeHead(404).end(); return; }
  response.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
  fs.createReadStream(file).pipe(response);
});
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
  try {
    for (const [width, height] of [[375, 667], [390, 667], [375, 844], [390, 844]]) {
      const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto(`http://127.0.0.1:${server.address().port}/converter/`);
      await page.evaluate(() => document.fonts.ready);
      await page.getByRole('button', { name: '1', exact: true }).click();
      await page.getByRole('button', { name: '2', exact: true }).click();
      assert.equal(await page.locator('.result-row').nth(1).locator('.number').textContent(), '1');
      if (process.argv.includes('--selection')) {
        const settle = () => page.waitForFunction(() => !document.getElementById('picker-done').disabled);
        const wheel = async (id, index) => {
          const highlighted = await page.locator(id).evaluate((node, index) => {
            node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll'));
            return node.getAttribute('aria-activedescendant');
          }, index);
          assert.equal(highlighted, `${id.slice(1)}-${index}`);
          await settle();
        };
        const choose = async (category, unit = 0) => {
          await page.locator('#selection-open').click(); await wheel('#category-wheel', category);
          await wheel('#unit-wheel', unit); await page.locator('#picker-done').click();
        };
        await page.locator('#value').click();
        assert.equal(await page.locator('#picker').evaluate(node => node.open), true);
        assert.equal(await page.locator('#picker').evaluate(node => Math.round(node.getBoundingClientRect().height)), height);
        await page.locator('#picker-done').click();
        assert.equal(await page.locator('#value').inputValue(), '12');
        await page.locator('#selection-open').click(); await wheel('#category-wheel', 1); await wheel('#category-wheel', 0);
        assert.equal(await page.locator('#value').inputValue(), '12');
        await page.locator('#picker-done').click();
        assert.equal(await page.locator('#value').inputValue(), '12');
        const keypad = await page.locator('.keypad').boundingBox();
        for (const theme of ['light', 'dark']) {
          await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
          await choose(1);
          assert.equal(await page.locator('#value').inputValue(), '');
          await page.locator('[data-reference="gauge"]').click(); await page.keyboard.type('1');
          assert.equal(await page.locator('#unit-name').textContent(), 'psig');
          assert.match(await page.locator('#status').textContent(), /ゲージ圧/);
          assert.equal(await page.locator('.number').nth(3).textContent(), '6894.76');
          await page.locator('.result-row').nth(3).click();
          assert.equal(await page.locator('#detail-value').textContent(), '≈6,894.75729317');
          await page.locator('#detail-close').click();
          await page.locator('#selection-open').click(); await wheel('#unit-wheel', 1); await page.locator('#picker-done').click();
          assert.equal(await page.locator('#value').inputValue(), '');
          await choose(2); await page.locator('[data-mode="fraction"]').click();
          await page.locator('[data-part="numerator"]').tap(); await page.locator('[data-key="3"]').tap();
          await page.locator('[data-part="denominator"]').tap(); await page.locator('[data-key="1"]').tap(); await page.locator('[data-key="6"]').tap();
          assert.equal(await page.locator('#picker').evaluate(node => node.open), false);
          assert.equal(await page.locator('.number').nth(3).textContent(), '4.7625');
          assert.equal(await page.locator('.input-panel').getAttribute('data-input-mode'), 'fraction');
          await page.locator('#selection-open').tap(); await page.locator('#picker-done').tap();
          assert.equal(await page.locator('#numerator-value').textContent(), '3');
          assert.equal(await page.locator('#denominator-value').textContent(), '16');
          assert.equal(await page.locator('.number').nth(3).textContent(), '4.7625');
          await page.screenshot({ path: path.join(__dirname, `.verify-selection-fraction-${width}-${height}-${theme}.png`) });
          await choose(4, 5); await page.keyboard.type('123');
          await page.evaluate(() => new Promise(requestAnimationFrame));
          const layout = await page.evaluate(() => {
            const header = document.getElementById('selection-open').getBoundingClientRect();
            const category = document.getElementById('category-name').getBoundingClientRect();
            const unit = document.getElementById('unit-name').getBoundingClientRect();
            return { labels: !document.querySelector('.selectors'), header: header.height, separated: category.right < unit.left,
              unitFits: document.getElementById('unit-name').scrollWidth <= unit.width + 1,
              fits: document.documentElement.scrollWidth <= innerWidth,
              clipped: [...document.querySelectorAll('.number,.unit')].some(node => node.scrollWidth > node.clientWidth + 1),
              results: document.getElementById('results').getBoundingClientRect().height,
              heights: [...document.querySelectorAll('.keypad button')].map(node => node.getBoundingClientRect().height) };
          });
          assert.ok(layout.labels && layout.separated && layout.unitFits && layout.fits && !layout.clipped && layout.results > 220, JSON.stringify(layout));
          assert.ok(layout.heights.every(value => value >= 60 && value <= 65));
          assert.deepEqual(await page.locator('.keypad').boundingBox(), keypad);
          await page.screenshot({ path: path.join(__dirname, `.verify-selection-${width}-${height}-${theme}.png`) });
        }
        assert.deepEqual(errors, []);
        console.log(`PASS ${width}x${height}: dedicated picker, input tap, unchanged/changed selection, live wheel highlight, fraction isolation, pressure reference, 6/12 precision, light/dark, layout and fixed keypad`);
        await context.close(); continue;
      }
      if (process.argv.includes('--taps')) {
        const session = await context.newCDPSession(page);
        const centers = {};
        for (const button of await page.locator('[data-key]').all()) {
          const box = await button.boundingBox();
          centers[await button.getAttribute('data-key')] = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
        }
        const touch = (type, point) => session.send('Input.dispatchTouchEvent', { type, touchPoints: ['touchEnd', 'touchCancel'].includes(type) ? [] : [point] });
        const tap = async key => { await touch('touchStart', centers[key]); await touch('touchEnd'); };
        await tap('AC');
        const sequence = '123456789123456';
        for (const digit of sequence) await tap(digit);
        await page.waitForTimeout(150);
        assert.equal(numeric(await page.locator('#value').inputValue()), Number(sequence));
        await tap('AC');
        for (let i = 0; i < 12; i++) await tap('7');
        assert.equal(numeric(await page.locator('#value').inputValue()), 777777777777);
        await tap('Backspace'); await tap('sign');
        assert.equal(numeric(await page.locator('#value').inputValue()), -77777777777);
        await tap('AC'); await tap('.'); await tap('0'); await tap('5');
        assert.equal(await page.locator('#value').inputValue(), '0.05');
        await touch('touchStart', centers['9']); await touch('touchCancel');
        assert.equal(await page.locator('#value').inputValue(), '0.05');
        await touch('touchStart', centers['1']); await touch('touchMove', centers['9']); await touch('touchEnd');
        assert.equal(await page.locator('#value').inputValue(), '0.05');
        await page.locator('[data-key="6"]').click(); await page.keyboard.type('8');
        assert.equal(await page.locator('#value').inputValue(), '0.0568');
        assert.equal(await page.locator('#results-note').count(), 0);
        assert.equal(await page.locator('#status').isVisible(), false);
        const keypadBefore = await page.locator('.keypad').boundingBox();
        for (const theme of ['light', 'dark']) {
          await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
          await page.evaluate(() => new Promise(requestAnimationFrame));
          const layout = await page.evaluate(() => ({
            results: document.getElementById('results').getBoundingClientRect().height,
            clipped: [...document.querySelectorAll('.number,.unit')].some(node => node.scrollWidth > node.clientWidth + 1),
            overflow: document.documentElement.scrollWidth > innerWidth,
            sizes: [...document.querySelectorAll('.number')].map(node => parseFloat(getComputedStyle(node).fontSize)),
            bold: [...document.querySelectorAll('.number')].every(node => getComputedStyle(node).fontWeight === '700'),
            overlap: [...document.querySelectorAll('.number')].some(node => node.previousElementSibling.getBoundingClientRect().bottom > node.getBoundingClientRect().top || node.getBoundingClientRect().bottom > node.parentElement.getBoundingClientRect().bottom),
            heights: [...document.querySelectorAll('.keypad button')].map(node => node.getBoundingClientRect().height)
          }));
          assert.ok(layout.results > 200 && !layout.clipped && !layout.overflow);
          assert.ok(layout.bold && !layout.overlap && new Set(layout.sizes).size === 1 && layout.sizes[0] > 20);
          assert.ok(layout.heights.every(value => value >= 60 && value <= 65));
          await page.screenshot({ path: path.join(__dirname, `.verify-taps-${width}-${height}-${theme}.png`) });
        }
        assert.equal(await page.locator('.number').nth(1).textContent(), '0.00473333');
        await page.locator('.result-row').nth(1).click();
        assert.match(await page.locator('#detail').textContent(), /最大6桁.*最大12桁/s);
        assert.equal(await page.locator('#detail-value').textContent(), '≈0.00473333333333');
        assert.equal(await page.locator('#value').inputValue(), '0.0568');
        await page.locator('#detail-close').click();
        await page.locator('#selection-open').click();
        await page.locator('#category-wheel').evaluate(node => { node.scrollTop = 88; node.dispatchEvent(new Event('scroll')); });
        await page.waitForFunction(() => !document.getElementById('picker-done').disabled);
        await page.locator('#picker-done').click(); await page.locator('[data-mode="fraction"]').click();
        for (const [part, digits] of [['whole', '1'], ['numerator', '3'], ['denominator', '16']]) {
          const box = await page.locator(`[data-part="${part}"]`).boundingBox();
          await touch('touchStart', { x: box.x + box.width / 2, y: box.y + box.height / 2 }); await touch('touchEnd');
          assert.equal(await page.locator(`[data-part="${part}"]`).getAttribute('aria-pressed'), 'true');
          for (const digit of digits) await tap(digit);
        }
        assert.equal(numeric(await page.locator('.number').first().textContent()), 1.1875);
        assert.equal(numeric(await page.locator('.number').nth(3).textContent()), 30.1625);
        const keypadAfter = await page.locator('.keypad').boundingBox();
        assert.deepEqual(keypadAfter, keypadBefore);
        await tap('AC');
        assert.ok((await page.locator('.fraction-digit').allTextContents()).every(text => text === '―'));
        assert.ok((await page.locator('.number').allTextContents()).every(text => text === '―'));
        await page.locator('[data-mode="decimal"]').click();
        await page.evaluate(() => {
          const clipboardData = new DataTransfer(); clipboardData.setData('text', '0.00000000000001');
          document.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
        });
        assert.ok((await page.locator('.number').allTextContents()).every(text => numeric(text) !== 0));
        assert.deepEqual(errors, []);
        console.log(`PASS ${width}x${height}: rapid/repeated native touch, no duplicates/misses, cancel/slide, mouse/keyboard, fraction selection, expanded results, fixed keypad, light/dark`);
        await context.close(); continue;
      }
      if (process.argv.includes('--details')) {
        const paste = text => page.evaluate(text => {
          const clipboardData = new DataTransfer(); clipboardData.setData('text', text);
          document.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
        }, text);
        const choose = async index => {
          await page.locator('#selection-open').click();
          await page.locator('#category-wheel').evaluate((node, index) => { node.scrollTop = index * 44; node.dispatchEvent(new Event('scroll')); }, index);
          await page.waitForFunction(() => !document.getElementById('picker-done').disabled);
          await page.locator('#picker-done').click();
        };
        for (const theme of ['light', 'dark']) {
          await page.evaluate(theme => { document.documentElement.dataset.theme = theme; }, theme);
          for (const input of ['0.00000000000001', '999999999999999', '-1234567.8901234', '0']) {
            await paste(input);
            await page.evaluate(() => new Promise(requestAnimationFrame));
            const before = await page.locator('#value').inputValue();
            const texts = await page.locator('.number').allTextContents();
            assert.ok(texts.every(text => !text.includes('≈')));
            if (Number(input)) assert.ok(texts.every(text => numeric(text) !== 0));
            const sizes = await page.locator('.number').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).fontSize));
            assert.equal(new Set(sizes).size, 1);
            assert.ok(await page.locator('.number').evaluateAll(nodes => nodes.every(node => {
              const rect = node.getBoundingClientRect();
              return node.scrollWidth <= node.clientWidth + 1 && getComputedStyle(node).fontWeight === '700'
                && getComputedStyle(node).whiteSpace === 'nowrap' && !node.textContent.includes('…')
                && rect.top >= node.previousElementSibling.getBoundingClientRect().bottom
                && rect.bottom <= node.parentElement.getBoundingClientRect().bottom;
            })));
            await page.locator('.result-row').nth(1).click();
            assert.equal(await page.locator('#detail-input').textContent(), before);
            assert.equal(await page.locator('#detail-source').textContent(), 'in-lb');
            assert.equal(await page.locator('#detail-unit').textContent(), 'ft-lb');
            assert.ok(Math.abs(numeric(await page.locator('#detail-value').textContent()) - Number(input) / 12) <= Math.abs(Number(input)) * 1e-12);
            assert.ok(await page.locator('#detail').evaluate(node => {
              const rect = node.getBoundingClientRect();
              return rect.left >= 0 && rect.right <= innerWidth && rect.top >= 0 && rect.bottom <= innerHeight && node.scrollWidth <= node.clientWidth;
            }));
            if (input.startsWith('-')) await page.screenshot({ path: path.join(__dirname, `.verify-dialog-${width}-${height}-${theme}.png`) });
            await page.keyboard.type('9'); await paste('5');
            assert.equal(await page.locator('#value').inputValue(), before);
            await page.locator('#detail-close').click();
            assert.equal(await page.locator('#value').inputValue(), before);
          }
          await paste('1'); await page.locator('.result-row').nth(1).click();
          assert.match(await page.locator('#detail-value').textContent(), /^≈/);
          await page.mouse.click(2, 2);
          assert.equal(await page.locator('#detail').evaluate(node => node.open), false);
          const layout = await page.evaluate(() => {
            const keypad = document.querySelector('.keypad').getBoundingClientRect();
            return { overflow: document.documentElement.scrollWidth > innerWidth,
              bottom: keypad.bottom, top: keypad.top, resultsBottom: document.getElementById('results').getBoundingClientRect().bottom,
              heights: [...document.querySelectorAll('.keypad button')].map(node => node.getBoundingClientRect().height),
              clipped: [...document.querySelectorAll('.number,.unit')].some(node => node.scrollWidth > node.clientWidth + 1) };
          });
          assert.ok(!layout.overflow && !layout.clipped && layout.bottom <= height && layout.resultsBottom < layout.top);
          assert.ok(layout.heights.every(value => value >= 60 && value <= 65));
          await page.screenshot({ path: path.join(__dirname, `.verify-details-${width}-${height}-${theme}.png`) });
        }
        await choose(2); await paste('-1 1/4');
        const fractionBefore = await page.locator('#fraction-inputs').textContent();
        await page.locator('.result-row').nth(3).click();
        assert.equal(await page.locator('#detail-input').textContent(), '−1 1/4');
        assert.equal(numeric(await page.locator('#detail-value').textContent()), -31.75);
        await page.locator('#detail-close').click();
        assert.equal(await page.locator('#fraction-inputs').textContent(), fractionBefore);
        await choose(1); await page.locator('[data-reference="gauge"]').click(); await paste('1');
        await page.locator('.result-row').nth(3).click();
        assert.equal(await page.locator('#detail-source').textContent(), 'psig');
        assert.match(await page.locator('#detail-reference').textContent(), /ゲージ圧.*大気圧補正なし/);
        await page.locator('#detail-close').click();
        await page.locator('[data-key="AC"]').click();
        assert.ok((await page.locator('.result-row').evaluateAll(nodes => nodes.map(node => node.disabled))).every(Boolean));
        assert.deepEqual(errors, []);
        console.log(`PASS ${width}x${height}: detail values, rounding, input preservation, backdrop, tiny/large/negative/zero/fraction, pressure, light/dark, uniform fonts, fixed keypad`);
        await context.close(); continue;
      }
      if (process.argv.includes('--wheels')) {
        await page.locator('#selection-open').click();
        await page.evaluate(() => {
          window.wheelSamples = [];
          for (const wheel of document.querySelectorAll('.wheel')) wheel.addEventListener('scroll', () => {
            const expected = Math.max(0, Math.min(wheel.children.length - 1, Math.round(wheel.scrollTop / 44)));
            window.wheelSamples.push({ expected, selected: Number(wheel.getAttribute('aria-activedescendant').split('-').pop()) });
          });
        });
        const box = await page.locator('#category-wheel').boundingBox();
        const session = await context.newCDPSession(page);
        const touch = (type, offset = 0) => session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.width / 2, y: box.y + 140 - offset }] });
        await touch('touchStart');
        for (const offset of [20, 40, 60]) { await touch('touchMove', offset); await page.waitForTimeout(18); }
        await page.waitForTimeout(220);
        assert.ok(await page.locator('#category-wheel').evaluate(node => node.scrollTop > 0));
        assert.equal(await page.locator('#picker-done').isDisabled(), true);
        assert.equal(await page.locator('#value').inputValue(), '12');
        assert.equal(await page.locator('#category-name').textContent(), 'トルク');
        assert.match(await page.locator('#unit-wheel').textContent(), /in-lb/);
        await page.evaluate(() => document.getElementById('picker-done').click());
        assert.equal(await page.locator('#picker').evaluate(node => node.open), true);
        await page.screenshot({ path: path.join(__dirname, `.verify-wheel-${width}-${height}.png`) });
        for (const offset of [80, 105]) { await touch('touchMove', offset); await page.waitForTimeout(12); }
        await touch('touchEnd');
        await page.waitForFunction(() => !document.getElementById('picker-done').disabled);
        const settled = await page.locator('#category-wheel').evaluate(node => {
          const index = Math.round(node.scrollTop / 44);
          return { aligned: Math.abs(node.scrollTop - index * 44) < 1, label: node.children[index].textContent };
        });
        assert.ok(settled.aligned);
        assert.equal(await page.locator('#value').inputValue(), '12');
        await page.locator('#picker-done').click();
        assert.equal(await page.locator('#category-name').textContent(), settled.label);
        assert.equal(await page.locator('#value').inputValue(), '');
        assert.ok((await page.locator('.number').allTextContents()).every(value => value === '―'));
        await page.locator('#selection-open').click(); await page.locator('#category-wheel').focus();
        await page.keyboard.press('Home'); await page.keyboard.press('End');
        await page.locator('#picker-done').click();
        assert.equal(await page.locator('#category-name').textContent(), '振動速度');
        await page.keyboard.type('9');
        await page.locator('#selection-open').click();
        for (const index of [1, 2, 1, 3]) {
          const immediate = await page.locator('#unit-wheel').evaluate((node, target) => {
            node.scrollTop = target * 44; node.dispatchEvent(new Event('scroll'));
            document.getElementById('picker-done').click();
            return { selected: node.getAttribute('aria-activedescendant'), disabled: document.getElementById('picker-done').disabled, input: document.getElementById('value').value };
          }, index);
          assert.equal(immediate.selected, `unit-wheel-${index}`);
          assert.equal(immediate.disabled, true); assert.equal(immediate.input, '9');
        }
        await page.locator('#picker-done').click();
        assert.equal(await page.locator('#unit-name').textContent(), 'm/s');
        assert.equal(await page.locator('#value').inputValue(), '');
        await page.keyboard.type('5');
        await page.locator('#selection-open').click(); await page.locator('#picker-done').click();
        assert.equal(await page.locator('#value').inputValue(), '5');
        await page.locator('#selection-open').click();
        await page.locator('#unit-wheel [role=option]').nth(2).click();
        await page.locator('#picker-done').click();
        assert.equal(await page.locator('#unit-name').textContent(), 'cm/s');
        assert.equal(await page.locator('#value').inputValue(), '');
        const samples = await page.evaluate(() => window.wheelSamples);
        assert.ok(samples.length > 0);
        assert.ok(samples.every(sample => sample.expected === sample.selected));
        assert.equal(await page.locator('#unit-wheel').evaluate(node => getComputedStyle(node).scrollSnapType), 'y mandatory');
        assert.equal(await page.locator('#unit-wheel [role=option]').first().evaluate(node => getComputedStyle(node).transitionDuration), '0s');
        assert.deepEqual(errors, []);
        console.log(`PASS wheels ${width}x${height}: real touch drag/flick, immediate highlight (${samples.length} scroll samples), no confirmation/reset during touch or motion, snapped selection, keyboard and tap`);
        await context.close(); continue;
      }
      if (process.argv.includes('--fractions') || process.argv.includes('--modes')) {
        assert.equal(await page.locator('#inch-mode').isVisible(), false);
        const inputSize = await page.locator('#value').evaluate(node => getComputedStyle(node).fontSize);
        const keyTop = await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top);
        const chooseInches = async () => {
          await page.locator('#selection-open').click();
          await page.locator('#category-wheel').focus();
          await page.keyboard.press('Home');
          await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
          await page.locator('#picker-done').click();
        };
        const digits = async text => { for (const digit of text) await page.locator(`[data-key="${digit}"]`).click(); };
        await chooseInches();
        assert.equal(await page.locator('#inch-mode').isVisible(), true);
        const cleared = async () => {
          assert.equal(await page.locator('#value').inputValue(), '');
          assert.deepEqual(await page.locator('.fraction-digit').allTextContents(), ['―', '―', '―']);
          assert.ok((await page.locator('.number').allTextContents()).every(value => value === '―'));
          assert.equal(await page.locator('#category-name').textContent(), '寸法');
          assert.equal(await page.locator('#unit-name').textContent(), 'in');
          assert.equal(await page.locator('#fraction-sign').isVisible(), false);
        };
        const frame = async mode => {
          assert.equal(await page.locator('#input-kind').textContent(), mode === 'fraction' ? '分数入力' : '小数入力');
          const appearance = await page.locator('.input-panel').evaluate(node => {
            const rect = node.getBoundingClientRect();
            return { width: rect.width, height: rect.height, rgb: getComputedStyle(node).borderColor.match(/\d+/g).map(Number) };
          });
          const [red, green, blue] = appearance.rgb;
          assert.ok(mode === 'fraction' ? blue > red && blue > green : green > red && green > blue);
          assert.notEqual(await page.locator(mode === 'fraction' ? '#numerator-value' : '#value').evaluate(node => getComputedStyle(node).color), await page.locator('.number').first().evaluate(node => getComputedStyle(node).color));
          assert.equal(await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top), keyTop);
          return [appearance.width, appearance.height];
        };
        for (const theme of ['light', 'dark']) {
          await page.locator('#settings-open').click(); await page.locator('#appearance').selectOption(theme); await page.locator('#settings-close').click();
          await page.locator('[data-mode="decimal"]').click();
          await page.locator('[data-key="AC"]').click(); await cleared();
          const decimalFrame = await frame('decimal');
          await digits('0');
          assert.ok((await page.locator('.number').allTextContents()).every(value => value === '0'));
          await page.locator('[data-key="AC"]').click(); await cleared();
          await digits('0.125');
          assert.equal(await page.locator('.number').nth(3).textContent(), '3.175');
          for (const [input, display] of [['1234567.89012345', '1,234,567.89012345'], ['999999999999999', '999,999,999,999,999'], ['0.00000000000001', '0.00000000000001'], ['-.5', '−0.5']]) {
            await page.locator('[data-key="AC"]').click(); await page.keyboard.type(input);
            assert.equal(await page.locator('#value').inputValue(), display);
            const values = await page.locator('.number').allTextContents();
            assert.ok(values.every(value => Number.isFinite(numeric(value)) && numeric(value) !== 0));
            if (input.startsWith('1234567')) assert.ok(values.every(value => !value.includes('≈')));
            assert.ok(await page.locator('.number, .unit').evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1 && !node.textContent.includes('…'))));
          }
          await page.locator('[data-mode="fraction"]').click(); await cleared();
          assert.deepEqual(await frame('fraction'), decimalFrame);
          await page.locator('[data-part="whole"]').click(); await digits('1');
          await page.locator('[data-part="numerator"]').click(); await digits('1');
          await page.locator('[data-part="denominator"]').click(); await digits('4');
          assert.equal(await page.locator('.number').nth(3).textContent(), '31.75');
          await page.screenshot({ path: path.join(__dirname, `.verify-mode-${theme}-${width}-${height}.png`) });
          await page.locator('[data-key="AC"]').click(); await cleared();
          await page.locator('[data-part="whole"]').click(); await digits('0');
          assert.ok((await page.locator('.number').allTextContents()).every(value => value === '―'));
          await page.locator('[data-key="AC"]').click(); await cleared();
          await digits('0');
          assert.ok((await page.locator('.number').allTextContents()).every(value => value === '―'));
          await page.locator('[data-part="denominator"]').click(); await digits('8');
          assert.ok((await page.locator('.number').allTextContents()).every(value => value === '0'));
          await page.locator('[data-mode="decimal"]').click(); await cleared(); await frame('decimal');
          await page.locator('[data-mode="fraction"]').click(); await cleared(); await frame('fraction');
        }
        await page.locator('[data-mode="fraction"]').click();
        for (const [whole, numerator, denominator, inches] of [['', '1', '8', 0.125], ['', '3', '16', 0.1875], ['', '7', '16', 0.4375], ['1', '1', '4', 1.25]]) {
          await page.locator('[data-key="AC"]').click();
          if (whole) { await page.locator('[data-part="whole"]').click(); await digits(whole); }
          await page.locator('[data-part="numerator"]').click(); await digits(numerator);
          await page.locator('[data-part="denominator"]').click(); await digits(denominator);
          const expected = [inches, inches / 12, inches * 1000, inches * 25.4, inches * 2.54, inches * 0.0254, inches * 25400];
          const values = await page.locator('.number').allTextContents();
          assert.equal(values.length, 7);
          values.forEach((value, index) => assert.ok(Math.abs(numeric(value) - expected[index]) <= Math.abs(expected[index]) * 5e-6));
          assert.equal(await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top), keyTop);
        }
        const bounds = await page.locator('#fraction-inputs button, .fraction-digit, .keypad button').evaluateAll(nodes => nodes.map(node => {
          const rect = node.getBoundingClientRect(); const parent = node.parentElement.getBoundingClientRect();
          return { left: rect.left, right: rect.right, bottom: rect.bottom, height: rect.height, overflow: node.scrollWidth > node.clientWidth + 1, clipped: node.classList.contains('fraction-digit') && (rect.top < node.previousElementSibling.getBoundingClientRect().bottom || rect.bottom > parent.bottom - 1), key: !!node.dataset.key };
        }));
        for (const item of bounds) {
          assert.ok(item.left >= 0 && item.right <= width && item.bottom <= height && !item.overflow && !item.clipped, JSON.stringify(item));
          if (item.key) assert.ok(item.height >= 60 && item.height <= 65);
        }
        await page.screenshot({ path: path.join(__dirname, `.verify-fraction-${width}-${height}.png`) });
        await page.locator('[data-key="Backspace"]').click(); await digits('0');
        assert.match(await page.locator('#status').textContent(), /分母に0/);
        assert.ok((await page.locator('.number').allTextContents()).every(value => value === '―'));
        await page.locator('[data-key="Backspace"]').click(); await digits('8');
        await page.locator('[data-key="sign"]').click();
        assert.equal(numeric(await page.locator('.number').nth(3).textContent()), -28.575);
        await page.locator('[data-mode="decimal"]').click();
        await page.locator('[data-key="AC"]').click(); await digits('0.125');
        assert.equal(await page.locator('.number').nth(3).textContent(), '3.175');
        assert.equal(await page.locator('#value').evaluate(node => getComputedStyle(node).fontSize), inputSize);
        for (const [text, mm] of [['3/16', '4.7625'], ['1 1/4', '31.75']]) {
          await page.evaluate(value => {
            const data = new DataTransfer(); data.setData('text/plain', value);
            document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
          }, text);
          assert.equal(numeric(await page.locator('.number').nth(3).textContent()), Number(mm));
        }
        await page.locator('#selection-open').click(); await page.locator('#unit-wheel').focus();
        await page.keyboard.press('Home');
        for (let index = 0; index < 3; index++) await page.keyboard.press('ArrowDown');
        await page.locator('#picker-done').click();
        assert.equal(await page.locator('#inch-mode').isVisible(), false);
        assert.equal(await page.locator('#fraction-inputs').isVisible(), false);
        assert.equal(await page.locator('#value').isVisible(), true);
        // Unit changes clear both modes; AC preserves the chosen unit.
        assert.deepEqual(await page.locator('.fraction-digit').allTextContents(), ['―', '―', '―']);
        assert.ok((await page.locator('.number').allTextContents()).every(value => value === '―'));
        await digits('55');
        await page.locator('[data-key="AC"]').click();
        assert.equal(await page.locator('#value').inputValue(), '');
        assert.deepEqual(await page.locator('.fraction-digit').allTextContents(), ['―', '―', '―']);
        assert.equal(await page.locator('#unit-name').textContent(), 'mm');
        await digits('55');
        await page.locator('#selection-open').click(); await page.locator('#unit-wheel').focus(); await page.keyboard.press('Home'); await page.locator('#picker-done').click();
        assert.equal(await page.locator('#value').inputValue(), '');
        await page.locator('[data-key="AC"]').click(); await cleared();
        // A category change clears completed fractional inputs and results.
        await digits('3'); await page.locator('[data-part="denominator"]').click(); await digits('16');
        await page.locator('#selection-open').click(); await page.locator('#category-wheel').focus(); await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.locator('#picker-done').click();
        assert.equal(await page.locator('#category-name').textContent(), '圧力');
        assert.equal(await page.locator('#unit-name').textContent(), 'psi');
        assert.equal(await page.locator('#value').inputValue(), '');
        assert.deepEqual(await page.locator('.fraction-digit').allTextContents(), ['―', '―', '―']);
        assert.ok((await page.locator('.number').allTextContents()).every(value => value === '―'));
        await digits('1');
        const pressure = await page.locator('.number').allTextContents();
        for (const reference of ['gauge', 'absolute']) {
          await page.locator(`[data-reference="${reference}"]`).click();
          assert.deepEqual(await page.locator('.number').allTextContents(), pressure);
          assert.ok((await page.locator('#status').textContent()).includes('大気圧補正なし'));
        }
        // Confirming an unchanged picker selection preserves the current input.
        await page.locator('#selection-open').click(); await page.locator('#picker-done').click();
        assert.equal(await page.locator('#value').inputValue(), '1');
        await page.evaluate(async () => { await navigator.serviceWorker.ready; });
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        await context.setOffline(true); await page.reload();
        await chooseInches(); await page.locator('[data-mode="fraction"]').click();
        await digits('3'); await page.locator('[data-part="denominator"]').click(); await digits('16');
        assert.equal(numeric(await page.locator('.number').nth(3).textContent()), 4.7625);
        assert.deepEqual(errors, []);
        console.log(`PASS ${width}x${height}: light/dark, mode/category/unit resets, AC, blank vs zero, tiny/large/negative/rounded values, full labels, green/blue frames, pressure reference, fixed keypad, fractions/offline`);
        await context.close(); continue;
      }
      const keypadTop = await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top);
      if (!process.argv.includes('--pressure')) {
      for (const theme of ['light', 'dark']) {
        await page.locator('#settings-open').click();
        await page.locator('#appearance').selectOption(theme);
        await page.locator('#settings-close').click();
        for (let category = 0; category < 7; category++) {
          await page.locator('#selection-open').click();
          await page.locator('#category-wheel').focus();
          await page.keyboard.press('Home');
          for (let index = 0; index < category; index++) await page.keyboard.press('ArrowDown');
          await page.locator('#picker-done').click();
          const layout = await page.evaluate(() => {
            const nodes = [...document.querySelectorAll('main, #results, .result-row, .unit, .number, .keypad button, #value')];
            return nodes.map(node => {
              const rect = node.getBoundingClientRect();
              const parent = node.parentElement.getBoundingClientRect();
              return { name: node.className || node.id || node.tagName, left: rect.left, right: rect.right, bottom: rect.bottom, height: rect.height, inResults: !!node.closest('#results'), clipped: node.tagName !== 'INPUT' && node.scrollWidth > node.clientWidth + 1, verticalClip: node.className === 'number' && (rect.top < node.previousElementSibling.getBoundingClientRect().bottom || rect.bottom > parent.bottom - 2), key: !!node.dataset.key };
            });
          });
          for (const item of layout) {
            assert.ok(item.left >= -1 && item.right <= width + 1 && (item.inResults || item.bottom <= height + 1), JSON.stringify(item));
            assert.ok(!item.clipped, JSON.stringify(item));
            assert.ok(!item.verticalClip, JSON.stringify(item));
            if (item.key) assert.ok(item.height >= 60 && item.height <= 65, JSON.stringify(item));
          }
          assert.equal(await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top), keypadTop);
          assert.equal(await page.locator('#results').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 2);
          await page.locator('#results').evaluate(node => { node.scrollTop = node.scrollHeight; });
          assert.equal(await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top), keypadTop);
          await page.locator('#results').evaluate(node => { node.scrollTop = 0; });
          if (theme === 'light' && [0, 4].includes(category)) {
            await page.locator('#selection-open').click();
            assert.ok(await page.locator('#unit-wheel [role=option]').evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)));
            assert.match(await page.locator('#unit-wheel').textContent(), category === 0 ? /cN·m \/ N·cm/ : /mL \/ cc \/ cm³/);
            await page.keyboard.press('Escape');
          }
        }
      }
      // Touch/click wheel selection, negative temperature, clear, long values.
      await page.locator('#selection-open').click();
      await page.locator('#category-wheel').evaluate(node => { node.scrollTop = 5 * 44; });
      await page.waitForTimeout(180);
      await page.locator('#picker-done').click();
      assert.equal(await page.locator('#category-name').textContent(), '温度');
      await page.getByRole('button', { name: 'AC', exact: true }).click();
      await page.getByRole('button', { name: '4', exact: true }).click();
      await page.getByRole('button', { name: '0', exact: true }).click();
      await page.getByRole('button', { name: '正負を切り替え' }).click();
      assert.equal(await page.locator('.result-row').nth(1).locator('.number').textContent(), '−40');
      await page.locator('#selection-open').click();
      await page.locator('#unit-wheel [role=option]').nth(1).click();
      await page.locator('#picker-done').click();
      assert.equal(await page.locator('#unit-name').textContent(), '°C');
      await page.getByRole('button', { name: 'AC', exact: true }).click();
      assert.equal(await page.locator('#value').inputValue(), '');
      await page.keyboard.type('999999999999999');
      assert.ok((await page.locator('.number').allTextContents()).every(text => !text.includes('Infinity')));
      assert.ok(await page.locator('.number').evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)));
      }
      // A single psi entry uses a separately selected reference; numbers never shift.
      await page.locator('#selection-open').click();
      await page.locator('#category-wheel').focus();
      await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown');
      await page.locator('#picker-done').click();
      assert.equal(await page.locator('.result-row').count(), 11);
      assert.equal(await page.locator('[data-reference="unspecified"]').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#pressure-reference').isVisible(), true);
      assert.equal((await page.locator('.unit').allTextContents()).filter(text => /^psi[ga]?$/.test(text)).length, 1);
      await page.locator('#selection-open').click();
      assert.equal((await page.locator('#unit-wheel [role=option]').allTextContents()).filter(text => /^psi[ga]?$/.test(text)).length, 1);
      await page.locator('#picker-done').click();
      for (const theme of ['light', 'dark']) {
        await page.locator('#settings-open').click(); await page.locator('#appearance').selectOption(theme); await page.locator('#settings-close').click();
        for (const input of ['1', '0', '0.000000000001']) {
          await page.locator('[data-key="AC"]').click(); await page.keyboard.type(input);
          const expected = await page.locator('.number').allTextContents();
          assert.ok(expected.every(value => Number.isFinite(numeric(value)) && (input === '0' ? value === '0' : numeric(value) > 0)));
          if (input === '1') assert.equal(numeric(expected[3]), 6894.76);
          for (const [reference, label, unit] of [['unspecified', '基準未指定', 'psi'], ['gauge', 'ゲージ圧', 'psig'], ['absolute', '絶対圧', 'psia']]) {
            await page.locator(`[data-reference="${reference}"]`).click();
            assert.equal(await page.locator('#unit-name').textContent(), unit);
            assert.equal(await page.locator('#unit-name').textContent(), unit);
            assert.equal(await page.locator('#value').inputValue(), input);
            assert.deepEqual(await page.locator('.number').allTextContents(), expected);
            assert.ok((await page.locator('#status').textContent()).includes(label));
            assert.ok((await page.locator('#results').getAttribute('aria-label')).includes(label));
            assert.equal(await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top), keypadTop);
          }
        }
      }
      const layout = await page.locator('#pressure-reference button, .input-heading, #status, .number, .keypad button').evaluateAll(nodes => nodes.map(node => {
        const rect = node.getBoundingClientRect(); const parent = node.parentElement.getBoundingClientRect();
        return { left: rect.left, right: rect.right, bottom: rect.bottom, height: rect.height, key: !!node.dataset.key, result: node.classList.contains('number'), overflow: node.scrollWidth > node.clientWidth + 1, overlap: node.classList.contains('number') && (rect.top < node.previousElementSibling.getBoundingClientRect().bottom || rect.bottom > parent.bottom - 2) };
      }));
      for (const item of layout) {
        assert.ok(item.left >= 0 && item.right <= width && (item.result || item.bottom <= height) && !item.overflow && !item.overlap, JSON.stringify(item));
        if (item.key) assert.ok(item.height >= 60 && item.height <= 65);
      }
      assert.equal(await page.locator('#results').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 2);
      await page.locator('#selection-open').click();
      await page.locator('#unit-wheel').focus();
      await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
      await page.locator('#picker-done').click();
      assert.equal(await page.locator('#unit-name').textContent(), 'inH₂O');
      assert.match(await page.locator('#status').textContent(), /絶対圧/);
      await page.locator('[data-key="AC"]').click(); await page.keyboard.type('1');
      assert.equal(await page.locator('.number').nth(3).textContent(), '249.089');
      await page.screenshot({ path: path.join(__dirname, `.verify-${width}-${height}.png`) });
      const scroll = await page.locator('#results').evaluate(node => { node.scrollTop = node.scrollHeight; return { top: node.scrollTop, height: node.scrollHeight, client: node.clientHeight }; });
      assert.ok(scroll.top > 0 && scroll.height > scroll.client);
      await page.evaluate(async () => { await navigator.serviceWorker.ready; });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await context.setOffline(true);
      await page.reload();
      await page.getByRole('button', { name: '1', exact: true }).click();
      assert.equal(await page.locator('#value').inputValue(), '1');
      assert.equal(await page.locator('.result-row').count(), 7);
      assert.equal(await page.locator('#pressure-reference').isVisible(), false);
      // The shared input heading still supports fractional inches.
      await page.locator('#selection-open').click(); await page.locator('#category-wheel').focus();
      await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
      await page.locator('#picker-done').click(); await page.locator('[data-mode="fraction"]').click();
      await page.keyboard.type('3'); await page.locator('[data-part="denominator"]').click(); await page.keyboard.type('16');
      assert.equal(numeric(await page.locator('.number').nth(3).textContent()), 4.7625);
      assert.equal(await page.locator('#pressure-reference').isVisible(), false);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(__dirname, `.verify-${width}.png`) });
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}x${height}: single psi, 3 references, no numeric shifts/atmospheric offsets, light/dark, tiny values, fixed keypad, fractional inches, offline`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
