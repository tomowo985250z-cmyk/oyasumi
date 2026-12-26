const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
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
      if (process.argv.includes('--fractions')) {
        assert.equal(await page.locator('#inch-mode').isVisible(), false);
        const inputSize = await page.locator('#value').evaluate(node => getComputedStyle(node).fontSize);
        const keyTop = await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top);
        const chooseInches = async () => {
          await page.locator('#category-open').click();
          await page.locator('#category-wheel').focus();
          await page.keyboard.press('Home');
          await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
          await page.locator('#picker-done').click();
        };
        const digits = async text => { for (const digit of text) await page.locator(`[data-key="${digit}"]`).click(); };
        await chooseInches();
        assert.equal(await page.locator('#inch-mode').isVisible(), true);
        await page.locator('[data-mode="fraction"]').click();
        for (const [whole, numerator, denominator, inches] of [['', '1', '8', 0.125], ['', '3', '16', 0.1875], ['', '7', '16', 0.4375], ['1', '1', '4', 1.25]]) {
          await page.locator('[data-key="AC"]').click();
          if (whole) { await page.locator('[data-part="whole"]').click(); await digits(whole); }
          await page.locator('[data-part="numerator"]').click(); await digits(numerator);
          await page.locator('[data-part="denominator"]').click(); await digits(denominator);
          const expected = [inches, inches / 12, inches * 1000, inches * 25.4, inches * 2.54, inches * 0.0254, inches * 25400];
          const values = await page.locator('.number').allTextContents();
          assert.equal(values.length, 7);
          values.forEach((value, index) => assert.ok(Math.abs(Number(value) - expected[index]) <= Math.abs(expected[index]) * 1e-11));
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
        assert.ok((await page.locator('.number').allTextContents()).every(value => value === '—'));
        await page.locator('[data-key="Backspace"]').click(); await digits('8');
        await page.locator('[data-key="sign"]').click();
        assert.equal(await page.locator('.number').nth(3).textContent(), '-28.575');
        await page.locator('[data-mode="decimal"]').click();
        await page.locator('[data-key="AC"]').click(); await digits('0.125');
        assert.equal(await page.locator('.number').nth(3).textContent(), '3.175');
        assert.equal(await page.locator('#value').evaluate(node => getComputedStyle(node).fontSize), inputSize);
        for (const [text, mm] of [['3/16', '4.7625'], ['1 1/4', '31.75']]) {
          await page.evaluate(value => {
            const data = new DataTransfer(); data.setData('text/plain', value);
            document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
          }, text);
          assert.equal(await page.locator('.number').nth(3).textContent(), mm);
        }
        await page.locator('#unit-open').click(); await page.locator('#unit-wheel').focus();
        await page.keyboard.press('Home');
        for (let index = 0; index < 3; index++) await page.keyboard.press('ArrowDown');
        await page.locator('#picker-done').click();
        assert.equal(await page.locator('#inch-mode').isVisible(), false);
        assert.equal(await page.locator('#fraction-inputs').isVisible(), false);
        assert.equal(await page.locator('#value').isVisible(), true);
        await page.evaluate(async () => { await navigator.serviceWorker.ready; });
        await page.waitForFunction(() => !!navigator.serviceWorker.controller);
        await context.setOffline(true); await page.reload();
        await chooseInches(); await page.locator('[data-mode="fraction"]').click();
        await digits('3'); await page.locator('[data-part="denominator"]').click(); await digits('16');
        assert.equal(await page.locator('.number').nth(3).textContent(), '4.7625');
        assert.deepEqual(errors, []);
        console.log(`PASS fractions ${width}x${height}: 1/8, 3/16, 7/16, 1 1/4, all length units, zero denominator, negative sign, decimal mode, paste, fixed keypad, offline`);
        await context.close(); continue;
      }
      const keypadTop = await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top);
      if (!process.argv.includes('--pressure')) {
      for (const theme of ['light', 'dark']) {
        await page.locator('#settings-open').click();
        await page.locator('#appearance').selectOption(theme);
        await page.locator('#settings-close').click();
        for (let category = 0; category < 7; category++) {
          await page.locator('#category-open').click();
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
            await page.locator('#unit-open').click();
            assert.ok(await page.locator('#unit-wheel [role=option]').evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)));
            assert.match(await page.locator('#unit-wheel').textContent(), category === 0 ? /cN·m \/ N·cm/ : /mL \/ cc \/ cm³/);
            await page.keyboard.press('Escape');
          }
        }
      }
      // Touch/click wheel selection, negative temperature, clear, long values.
      await page.locator('#category-open').click();
      await page.locator('#category-wheel').evaluate(node => { node.scrollTop = 5 * 44; });
      await page.waitForTimeout(180);
      await page.locator('#picker-done').click();
      assert.equal(await page.locator('#category-name').textContent(), '温度');
      await page.getByRole('button', { name: 'AC', exact: true }).click();
      await page.getByRole('button', { name: '4', exact: true }).click();
      await page.getByRole('button', { name: '0', exact: true }).click();
      await page.getByRole('button', { name: '正負を切り替え' }).click();
      assert.equal(await page.locator('.result-row').nth(1).locator('.number').textContent(), '-40');
      await page.locator('#unit-open').click();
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
      await page.locator('#category-open').click();
      await page.locator('#category-wheel').focus();
      await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown');
      await page.locator('#picker-done').click();
      assert.equal(await page.locator('.result-row').count(), 11);
      assert.equal(await page.locator('[data-reference="unspecified"]').getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('#pressure-reference').isVisible(), true);
      assert.equal((await page.locator('.unit').allTextContents()).filter(text => /^psi[ga]?$/.test(text)).length, 1);
      await page.locator('#unit-open').click();
      assert.equal((await page.locator('#unit-wheel [role=option]').allTextContents()).filter(text => /^psi[ga]?$/.test(text)).length, 1);
      await page.locator('#picker-done').click();
      for (const theme of ['light', 'dark']) {
        await page.locator('#settings-open').click(); await page.locator('#appearance').selectOption(theme); await page.locator('#settings-close').click();
        for (const input of ['1', '0', '0.000000000001']) {
          await page.locator('[data-key="AC"]').click(); await page.keyboard.type(input);
          const expected = await page.locator('.number').allTextContents();
          assert.ok(expected.every(value => Number.isFinite(Number(value)) && (input === '0' ? value === '0' : Number(value) > 0)));
          if (input === '1') assert.equal(expected[3], '6894.75729317');
          for (const [reference, label, unit] of [['unspecified', '基準未指定', 'psi'], ['gauge', 'ゲージ圧', 'psig'], ['absolute', '絶対圧', 'psia']]) {
            await page.locator(`[data-reference="${reference}"]`).click();
            assert.equal(await page.locator('#input-unit').textContent(), unit);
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
      await page.locator('#unit-open').click();
      await page.locator('#unit-wheel').focus();
      await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
      await page.locator('#picker-done').click();
      assert.equal(await page.locator('#input-unit').textContent(), 'inH₂O');
      assert.match(await page.locator('#status').textContent(), /絶対圧/);
      await page.locator('[data-key="AC"]').click(); await page.keyboard.type('1');
      assert.equal(await page.locator('.number').nth(3).textContent(), '249.0889');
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
      await page.locator('#category-open').click(); await page.locator('#category-wheel').focus();
      await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown');
      await page.locator('#picker-done').click(); await page.locator('[data-mode="fraction"]').click();
      await page.keyboard.type('3'); await page.locator('[data-part="denominator"]').click(); await page.keyboard.type('16');
      assert.equal(await page.locator('.number').nth(3).textContent(), '4.7625');
      assert.equal(await page.locator('#pressure-reference').isVisible(), false);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(__dirname, `.verify-${width}.png`) });
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}x${height}: single psi, 3 references, no numeric shifts/atmospheric offsets, light/dark, tiny values, fixed keypad, fractional inches, offline`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
