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
      const keypadTop = await page.locator('.keypad').evaluate(node => node.getBoundingClientRect().top);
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
      // Pressure keeps gauge basis explicit; no atmosphere is silently added.
      await page.locator('#category-open').click();
      await page.locator('#category-wheel').focus();
      await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown');
      await page.locator('#picker-done').click();
      assert.equal(await page.locator('.result-row').count(), 13);
      assert.match(await page.locator('#input-unit').textContent(), /基準不明/);
      assert.equal(await page.locator('.number').nth(1).textContent(), '換算不可');
      assert.equal(await page.locator('.number').nth(2).textContent(), '換算不可');
      assert.ok((await page.locator('.unit').allTextContents()).filter((_, index) => ![1, 2].includes(index)).every(text => text.includes('基準不明')));
      await page.locator('#unit-open').click();
      await page.locator('#unit-wheel [role=option]').nth(1).click();
      await page.locator('#picker-done').click();
      assert.ok((await page.locator('.unit').allTextContents()).filter((_, index) => index !== 2).every(text => text.includes('ゲージ圧')));
      assert.equal(await page.locator('.number').nth(2).textContent(), '換算不可');
      await page.getByRole('button', { name: 'AC', exact: true }).click();
      await page.keyboard.type('0.000000000001');
      assert.ok((await page.locator('.number').allTextContents()).filter((_, index) => index !== 2).every(text => Number(text) > 0));
      await page.locator('#unit-open').click();
      await page.locator('#unit-wheel').focus();
      await page.keyboard.press('ArrowDown');
      assert.ok(await page.locator('#unit-wheel [role=option]').evaluateAll(nodes => nodes.every(node => node.scrollWidth <= node.clientWidth + 1)));
      await page.locator('#picker-done').click();
      assert.match(await page.locator('#input-unit').textContent(), /絶対圧/);
      assert.ok((await page.locator('.unit').allTextContents()).filter((_, index) => index !== 1).every(text => text.includes('絶対圧')));
      assert.equal(await page.locator('.number').nth(1).textContent(), '換算不可');
      await page.getByRole('button', { name: 'AC', exact: true }).click();
      await page.keyboard.type('0');
      assert.ok((await page.locator('.number').allTextContents()).filter((_, index) => index !== 1).every(text => text === '0'));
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
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(__dirname, `.verify-${width}.png`) });
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}x${height}: added units/alias wheels, light/dark, two columns, fixed keypad, scrolling, unknown/gauge/absolute pressure protection, tiny values, offline`);
      await context.close();
    }
  } finally { await browser.close(); server.close(); }
})().catch(error => { console.error(error); server.close(); process.exitCode = 1; });
