const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit, chromium } = require('../../webkit-tools/core/package');
const server = http.createServer((req, res) => {
  const root = path.resolve(__dirname, '..'), url = new URL(req.url, 'http://localhost');
  const file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type', ({ '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.woff':'font/woff', '.woff2':'font/woff2' })[path.extname(file)] || 'application/octet-stream');
  res.end(fs.readFileSync(file));
});
const add = (iso, days) => { const date = new Date(iso + 'T00:00:00Z'); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0,10); };
(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const browser = await (process.env.CALENDAR_OFFLINE_ONLY ? chromium.launch({headless:true,executablePath:'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'}) : webkit.launch({ headless:true }));
  try {
    const sizes = process.env.CALENDAR_WIDTH === '375' ? [[375,667]] : process.env.CALENDAR_WIDTH === '390' ? [[390,844]] : [[375,667],[390,844]];
    for (const [width,height] of sizes) for (const theme of process.env.CALENDAR_THEME ? [process.env.CALENDAR_THEME] : ['light','dark']) {
      const context = await browser.newContext({ viewport:{width,height}, isMobile:true, hasTouch:true, timezoneId:'Asia/Tokyo', colorScheme:theme });
      const page = await context.newPage(), errors = []; page.on('pageerror', error => errors.push(error.message));
      await page.clock.setFixedTime(new Date('2026-12-27T12:00:00+09:00'));
      await page.goto(process.env.OYASUMI_TEST_URL || `http://127.0.0.1:${server.address().port}/maintenance/`);
      await page.locator('[data-mode=date]').tap(); await page.evaluate(theme => document.documentElement.dataset.theme = theme, theme);
      const open = () => page.locator('#calendar-open').tap();
      if (process.env.CALENDAR_OFFLINE_ONLY) {
        await page.evaluate(async()=>{await navigator.serviceWorker.ready;}); await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
        await context.setOffline(true); await page.reload(); await page.locator('[data-mode=date]').tap(); await open();
        assert.equal(await page.locator('#calendar-grid button').count(),31); await page.locator('#calendar-next').tap();
        await page.waitForFunction(()=>document.getElementById('calendar-month').value==='1');
        await page.locator('#calendar-grid [data-offset="5"]').tap(); await page.locator('#calendar-close').tap(); assert.equal(await page.locator('#start-date').inputValue(),'2027/01/01');
        await page.locator('[data-mode=converter]').tap();
        const converter = page.frameLocator('#converter-frame');
        assert.equal(await converter.locator('#result-placeholder').textContent(),'待機中');
        await converter.locator('#selection-open').tap(); assert.equal(await converter.locator('#picker').isVisible(),true);
        assert.deepEqual(errors,[]); console.log('PASS Chromium: offline reload, calendar navigation/selection and updated converter module'); await context.close(); continue;
      }
      const showMonth = async iso => {
        await page.locator('#calendar-year').selectOption(String(Number(iso.slice(0,4))));
        await page.locator('#calendar-month').selectOption(String(Number(iso.slice(5,7))));
      };
      const settled = async (year, month) => page.waitForFunction(({year,month}) => {
        const track = document.getElementById('calendar-track');
        return Number(document.getElementById('calendar-year').value) === year && Number(document.getElementById('calendar-month').value) === month && Math.abs(new DOMMatrix(getComputedStyle(track).transform).m41 + document.getElementById('calendar-slider').clientWidth) < .2;
      }, {year,month});
      const swipe = async (direction, fraction = .6, cancel = false) => {
        const box = await page.locator('#calendar-slider').boundingBox(), start = box.x + box.width * (direction < 0 ? .82 : .18), y = box.y + box.height * .35;
        await page.mouse.move(start,y); await page.mouse.down(); await page.mouse.move(start + direction * box.width * fraction,y,{steps:8});
        const distance = await page.locator('#calendar-track').evaluate(node => new DOMMatrix(getComputedStyle(node).transform).m41 + document.getElementById('calendar-slider').clientWidth);
        assert.ok(Math.abs(distance - direction * box.width * fraction) < 2, 'The month follows the pointer before release');
        if (cancel) await page.locator('#calendar-slider').dispatchEvent('pointercancel',{pointerId:1});
        await page.mouse.up(); return distance;
      };
      for (const today of ['2026-01-28','2026-12-27','2024-02-24','2025-02-24']) {
        await page.clock.setFixedTime(new Date(today + 'T12:00:00+09:00'));
        await page.locator('#start-date').fill(today.replaceAll('-','/'));
        await page.locator('#days').evaluate(input=>{input.value='03';input.dispatchEvent(new Event('change',{bubbles:true}));}); await open();
        assert.equal(await page.locator('#calendar-grid [aria-current=date]').getAttribute('data-date'),today);
        const circle = await page.locator('#calendar-grid [aria-current=date] > span').evaluate(n => { const s=getComputedStyle(n),r=n.getBoundingClientRect(); return {width:r.width,height:r.height,border:s.borderTopWidth}; });
        for (const offset of [5,15]) {
          const expected = add(today,offset); await showMonth(expected);
          const marker = page.locator(`#calendar-grid [data-date="${expected}"]`);
          assert.equal(await marker.getAttribute('data-offset'),String(offset)); assert.equal(await marker.locator('small').textContent(),offset+'日後');
          const appearance = await marker.locator('span').evaluate(n => {const s=getComputedStyle(n),r=n.getBoundingClientRect();return {circle:{width:r.width,height:r.height,border:s.borderTopWidth},background:s.backgroundColor,border:s.borderTopColor};});
          assert.deepEqual(appearance.circle,circle); assert.equal(appearance.background,'rgba(0, 0, 0, 0)');
          assert.equal(appearance.border,await marker.locator('small').evaluate(n=>getComputedStyle(n).color));
        }
        const layout = await page.locator('#calendar-dialog').evaluate(dialog => {
          const rect=dialog.getBoundingClientRect(),close=dialog.querySelector('#calendar-close').getBoundingClientRect(),buttons=[...dialog.querySelectorAll('#calendar-grid button')];
          return rect.top>=0 && rect.bottom<=innerHeight+1 && close.bottom<=rect.bottom && dialog.scrollWidth<=dialog.clientWidth+1 && buttons.every(button=>{const r=button.getBoundingClientRect(),n=button.querySelector('span').getBoundingClientRect(),l=button.querySelector('small').getBoundingClientRect();return r.height>=52 && n.bottom<=r.bottom && l.top>=n.bottom&&l.bottom<=r.bottom && l.width<=r.width;});
        }); assert.ok(layout,'Calendar, labels and close button fit');
        if (today === '2026-12-27') await page.screenshot({path:path.join(__dirname,`.verify-date-calendar-${width}-${theme}.png`)});
        await page.locator('#calendar-grid [data-offset="15"]').tap();
        await page.locator('#calendar-close').tap();
        await page.locator('#calendar-dialog').waitFor({state:'hidden'});
        assert.equal(await page.locator('#start-date').inputValue(),add(today,15).replaceAll('-','/'));
        assert.equal(await page.locator('#result').textContent(),add(today,18).replaceAll('-','/'));
        assert.equal(await page.locator('#days').inputValue(),'03');
        // Reopening at the selected date must not move the reference date.
        await open(); await showMonth(add(today,5));
        assert.equal(await page.locator('#calendar-grid [data-offset="5"]').getAttribute('data-date'),add(today,5));
        await page.locator('#calendar-close').tap();
      }
      await page.clock.setFixedTime(new Date('2026-12-27T12:00:00+09:00')); await page.locator('#today').tap(); await open();
      const original = await page.locator('#start-date').inputValue();
      await swipe(-1); await settled(2027,1); assert.equal(await page.locator('#start-date').inputValue(),original); assert.equal(await page.locator('#calendar-dialog').isVisible(),true);
      await swipe(1); await settled(2026,12); assert.equal(await page.locator('#start-date').inputValue(),original);
      await swipe(-1,.05); await settled(2026,12); assert.equal(await page.locator('#calendar-dialog').isVisible(),true);
      await swipe(-1,.4,true); await settled(2026,12); assert.equal(await page.locator('#start-date').inputValue(),original);
      await page.locator('#calendar-next').tap(); await settled(2027,1); await page.locator('#calendar-prev').tap(); await settled(2026,12);
      await page.locator('#calendar-next').tap(); await page.locator('#calendar-next').tap(); await settled(2027,2);
      await showMonth('2024-02-01'); assert.equal(await page.locator('#calendar-grid [data-date="2024-02-29"]').count(),1);
      await showMonth('2025-02-01'); assert.equal(await page.locator('#calendar-grid [data-date="2025-02-29"]').count(),0);
      await page.clock.setFixedTime(new Date('2026-12-28T00:01:00+09:00')); await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
      await showMonth('2027-01-01'); assert.equal(await page.locator('#calendar-grid [data-offset="5"]').getAttribute('data-date'),'2027-01-02');
      await page.locator('#calendar-grid [data-date="2027-01-02"]').tap(); await page.locator('#calendar-close').tap(); await page.locator('#calendar-dialog').waitFor({state:'hidden'});
      // Supported year boundaries, keyboard dismissal, and precached offline assets.
      for (const [date,button] of [['0001/01/01','#calendar-prev'],['9999/12/31','#calendar-next']]) {
        await page.locator('#start-date').fill(date); await page.locator('#start-date').blur(); await open(); assert.equal(await page.locator(button).isDisabled(),true); await page.keyboard.press('Escape');
      }
      await page.evaluate(async()=>{await navigator.serviceWorker.ready;}); await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
      assert.ok(await page.evaluate(async()=>{const cache=await caches.open('oyasumi-maintenance-integrated-converter-20261226-v28');return !!await cache.match('./date-calendar.js?v=calendar-confirm-20261227') && !!await cache.match('./date-calendar.css?v=calendar-below-20261227');}));
      assert.deepEqual(errors,[]); console.log(`PASS WebKit ${width} ${theme}: today-based circles, month/year/leap boundaries, drag tracking/swipe/cancel, selection/recalculation, midnight refresh, year bounds, offline assets`);
      await context.close();
    }
  } finally { await browser.close();server.close(); }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
