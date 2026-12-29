const assert = require('node:assert/strict'), http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { webkit } = require('../../webkit-tools/core/package');
const server = http.createServer((req, res) => {
  const root = path.resolve(__dirname, '..'), url = new URL(req.url, 'http://localhost'), file = path.resolve(root, '.' + url.pathname + (url.pathname.endsWith('/') ? 'index.html' : ''));
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
  res.setHeader('Content-Type', ({ '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css' })[path.extname(file)] || 'application/octet-stream'); res.end(fs.readFileSync(file));
});
const annualKey = 'oyasumi:leave-calculator:v1', compKey = 'oyasumi:comp-leave:v1';
const annual = { carryoverSet:true, remainingMinutes:9000, ledger:{ version:1, revision:1, sequence:4, orderVersion:1, configured:true, baseMinutes:9300, startYear:2026, lastFiscalYear:2026, records:[
  { id:'a1', orderId:1, kind:'usage', date:'2026-05-01', minutes:60 },
  { id:'a2', orderId:2, kind:'usage', date:'2026-05-29', minutes:60 },
  { id:'a3', orderId:3, kind:'usage', date:'2026-05-31', minutes:60 },
  { id:'a4', orderId:4, kind:'usage', date:'2026-05-31', minutes:120 }
] } };
const comp = { version:1, revision:1, sequence:6, records:[
  { id:'c1', orderId:1, kind:'accrual', date:'2026-05-01', units:4, content:'休日勤務', reason:'整備作業' },
  { id:'c2', orderId:2, kind:'usage', date:'2026-05-25', units:1, slot:'am', content:'代休' },
  { id:'c3', orderId:3, kind:'usage', date:'2026-05-28', units:1, slot:'am', content:'代休' },
  { id:'c4', orderId:4, kind:'usage', date:'2026-05-29', units:1, slot:'am', content:'代休' },
  { id:'c5', orderId:5, kind:'accrual', date:'2026-05-30', units:2, content:'休日勤務', reason:'整備作業' },
  { id:'c6', orderId:6, kind:'accrual', date:'2026-05-31', units:2, content:'休日勤務', reason:'整備作業' }
] };
(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r)); const browser = await webkit.launch({ headless:true });
  try { for (const [width,height] of process.env.CALENDAR_WIDTH === '375' ? [[375,667]] : process.env.CALENDAR_WIDTH === '390' ? [[390,844]] : [[375,667],[390,844]]) for (const theme of process.env.CALENDAR_THEME ? [process.env.CALENDAR_THEME] : ['light','dark']) {
    const context = await browser.newContext({ viewport:{width,height}, isMobile:true, hasTouch:true, timezoneId:'Asia/Tokyo', colorScheme:theme }), page = await context.newPage(), errors = [];
    page.setDefaultTimeout(5000); page.on('pageerror', e => errors.push(e.message)); await page.clock.setFixedTime(new Date('2026-05-26T12:00:00+09:00'));
    await page.addInitScript(({annualKey,compKey,annual,comp,theme}) => { if (!localStorage.getItem(annualKey)) { localStorage.setItem(annualKey,JSON.stringify(annual)); localStorage.setItem(compKey,JSON.stringify(comp)); } localStorage.setItem('oyasumi:leave-appearance:v1',theme); }, {annualKey,compKey,annual,comp,theme});
    const address = process.env.OYASUMI_TEST_URL || `http://127.0.0.1:${server.address().port}/leave/`; await page.goto(address);
    const saved = () => page.evaluate(([a,c]) => [localStorage.getItem(a),localStorage.getItem(c)], [annualKey,compKey]), before = await saved(), balance = await page.locator('#remaining').textContent();
    await page.locator('#open-history').tap(); await page.locator('#history-calendar').tap();
    const show = async (year,month) => { await page.locator('#calendar-year').selectOption(String(year)); await page.locator('#calendar-month').selectOption(String(month)); };
    const settle = (year,month) => page.waitForFunction(({year,month}) => document.getElementById('calendar-year').value===String(year) && document.getElementById('calendar-month').value===String(month) && Math.abs(new DOMMatrix(getComputedStyle(document.getElementById('calendar-track')).transform).m41+document.getElementById('calendar-slider').clientWidth)<.3, {year,month});
    const check = async () => {
      const layout = await page.evaluate(() => {
        const content=document.getElementById('calendar-content'), grid=document.getElementById('calendar-grid').getBoundingClientRect(), details=document.getElementById('calendar-details').getBoundingClientRect(), panel=content.getBoundingClientRect(), cells=[...document.querySelectorAll('#calendar-grid button')];
        for(const n of [document.getElementById('calendar-dialog'),content,document.getElementById('calendar-slider')]) { n.scrollTop=999; if(n.scrollTop || n.scrollHeight>n.clientHeight+1) return {error:'scroll'}; }
        for(const n of cells) {
          const r=n.getBoundingClientRect(), number=n.querySelector(':scope > span').getBoundingClientRect(); if(r.height<44 || number.bottom>r.bottom || r.bottom>panel.bottom || number.height!==32) return {error:'date',date:n.dataset.date};
          for(const badge of n.querySelectorAll('small > span')) { const b=badge.getBoundingClientRect(), range=document.createRange(); range.selectNodeContents(badge); const text=range.getBoundingClientRect(); if(b.bottom>r.bottom+1 || text.left<r.left || text.right>r.right || b.bottom>panel.bottom) return {error:'badge',date:n.dataset.date,text:badge.textContent}; }
          if(r.top>=grid.top+grid.height*5/6-1 && details.left<r.right && details.top<r.bottom && details.right>r.left) return {error:'details overlap',date:n.dataset.date};
        }
        const rows=getComputedStyle(document.getElementById('calendar-grid')).gridTemplateRows.split(' ').map(parseFloat), slider=document.getElementById('calendar-slider').getBoundingClientRect();
        return {fit:details.top>=grid.top+grid.height*5/6-1 && details.right<=panel.right-7 && details.bottom<=panel.bottom-11 && document.querySelector('#calendar-footer button').getBoundingClientRect().bottom<=innerHeight && Math.max(...rows)-Math.min(...rows)<.1 && Math.abs(grid.bottom+12-slider.bottom)<.1 && Math.abs(slider.bottom-panel.bottom)<.1,rows:rows.length,firstGap:grid.top-document.querySelector('.calendar-week').getBoundingClientRect().bottom};
      }); assert.ok(layout.fit, JSON.stringify(layout)); assert.equal(layout.rows,6); assert.equal(layout.firstGap,0);
    };
    if(process.env.CALENDAR_ERA_ONLY){
      const showEra=async(year,month)=>{while(!await page.locator(`#calendar-year option[value="${year}"]`).count()){const current=Number(await page.locator('#calendar-year').inputValue());await page.locator('#calendar-year').selectOption(String(current+Math.sign(year-current)*50));}await show(year,month);};
      const cases=[['1912-07-29','明治45'],['1912-07-30','大正元'],['1926-12-24','大正15'],['1926-12-25','昭和元'],['1989-01-07','昭和64'],['1989-01-08','平成元'],['2019-04-30','平成31'],['2019-05-01','令和元']];
      for(const[date,era]of cases){await showEra(Number(date.slice(0,4)),Number(date.slice(5,7)));const cell=page.locator(`#calendar-grid [data-date="${date}"]`);await cell.tap();assert.ok((await page.locator('#calendar-year option:checked').textContent()).startsWith(era+'年'));assert.ok((await page.locator('#calendar-year option:checked').textContent()).includes(date.slice(0,4)));assert.ok((await cell.getAttribute('aria-label')).startsWith(era+'年'));assert.ok((await page.locator('#calendar-details h3').textContent()).startsWith(era+'年'));await check();}
      assert.ok(await page.locator('#calendar-year').evaluate(n=>{const s=getComputedStyle(n),c=document.createElement('canvas').getContext('2d');c.font=`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;return Math.abs(parseFloat(s.fontSize)-19.8)<.01&&c.measureText(n.selectedOptions[0].textContent).width<=n.clientWidth-parseFloat(s.paddingLeft)-parseFloat(s.paddingRight)-18;}),JSON.stringify(await page.locator('#calendar-year').evaluate(n=>{const s=getComputedStyle(n),c=document.createElement('canvas').getContext('2d');c.font=`${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;return {font:s.fontSize,width:n.clientWidth,padding:s.paddingLeft,text:n.selectedOptions[0].textContent,measured:c.measureText(n.selectedOptions[0].textContent).width};})));
      await showEra(2026,5);await page.locator('#calendar-grid [data-date="2026-05-26"]').tap();await check();assert.ok((await page.locator('#calendar-details h3').textContent()).includes('(2026)'));await page.screenshot({path:path.join(__dirname,`.verify-era-${width}-${theme}.png`)});await page.locator('#calendar-dialog [data-close]').tap();await page.locator('#back-calculator').tap();assert.equal(await page.locator('#remaining').textContent(),balance);assert.deepEqual(await saved(),before);await page.reload();assert.deepEqual(await saved(),before);assert.deepEqual(errors,[]);console.log(`PASS leave eras ${width} ${theme}: first years/era boundaries, native year selection, western labels, unchanged font/six-week layout and annual/comp data/balances`);await context.close();continue;
    }
    await show(2026,5); await check();
    assert.equal(await page.locator('.calendar-legend span').first().textContent(),'取得済');
    assert.equal(await page.locator('#calendar-grid button').count(),31); assert.equal(await page.locator('#calendar-grid [aria-current=date]').getAttribute('data-date'),'2026-05-26');
    const styles=await page.locator('#calendar-grid [aria-current=date]').evaluate(n=>{const c=n.querySelector(':scope > span'),s=getComputedStyle(c),r=c.getBoundingClientRect(),b=getComputedStyle(n);return{width:r.width,height:r.height,stroke:s.borderTopWidth,blue:s.borderTopColor,bg:s.backgroundColor,orange:b.borderTopColor,shadow:b.boxShadow,selected:n.getAttribute('aria-pressed')};});
    assert.equal(styles.width,32); assert.equal(styles.height,32); assert.equal(styles.stroke,'2px'); assert.equal(styles.blue,theme==='dark'?'rgb(142, 188, 255)':'rgb(23, 92, 211)'); assert.equal(styles.bg,'rgb(23, 92, 211)'); assert.equal(styles.orange,theme==='dark'?'rgb(240, 177, 100)':'rgb(247, 144, 9)'); assert.ok(styles.shadow.includes('2px')); assert.equal(styles.selected,'true');
    const geometry=()=>page.locator('#calendar-grid button').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return[r.x,r.y,r.width,r.height];})), initial=await geometry();
    const colors=await page.evaluate(()=>{
      const value=(n)=>{const s=getComputedStyle(n);return{border:s.borderTopColor,shadow:s.boxShadow,bg:s.backgroundColor,text:s.color};};
      return{legend:[...document.querySelectorAll('.calendar-legend > span')].map(value),days:Object.fromEntries(['01','25','28','29','30'].map(day=>[day,value(document.querySelector(`#calendar-grid [data-date="2026-05-${day}"]`))]))};
    });
    const green=theme==='dark'?'rgb(98, 157, 114)':'rgb(69, 166, 91)',blue=styles.blue;
    assert.equal(colors.days['01'].border,green); assert.equal(colors.days['25'].border,green); assert.equal(colors.days['28'].border,blue); assert.equal(colors.days['29'].border,blue);
    for(const [day,index] of [['01',3],['25',4],['28',4],['29',3],['30',5]]) { assert.equal(colors.days[day].bg,colors.legend[index].bg); assert.equal(colors.days[day].text,colors.legend[index].text); }
    assert.ok(colors.legend[0].shadow.includes(green)); assert.ok(colors.legend[1].shadow.includes(blue)); assert.ok(colors.legend[2].shadow.includes(styles.orange));
    for(const day of ['01','25','28','29']) { const target=page.locator(`#calendar-grid [data-date="2026-05-${day}"]`); await target.tap(); assert.equal(await target.evaluate(n=>getComputedStyle(n).borderTopColor),styles.orange); await page.locator('#calendar-grid [data-date="2026-05-26"]').tap(); assert.equal(await target.evaluate(n=>getComputedStyle(n).borderTopColor),colors.days[day].border); assert.deepEqual(await geometry(),initial); }
    assert.equal(await page.locator('#calendar-grid [data-date="2026-05-01"]').getAttribute('data-status'),'past'); assert.equal(await page.locator('#calendar-grid [data-date="2026-05-29"]').getAttribute('data-status'),'future');
    assert.equal(await page.locator('#calendar-grid [data-date="2026-05-01"] .cal-accrual').count(),1); assert.equal(await page.locator('#calendar-grid [data-date="2026-05-29"] .cal-comp').count(),1);
    for(const day of ['01','29','31']) { const target=page.locator(`#calendar-grid [data-date="2026-05-${day}"]`), bg=await target.evaluate(n=>getComputedStyle(n).backgroundColor); await target.tap(); await check(); assert.ok((await page.locator('#calendar-details').textContent()).includes(day==='01'?'取得済':'取得予定')); assert.equal(await target.getAttribute('aria-pressed'),'true'); assert.equal(await target.evaluate(n=>getComputedStyle(n).backgroundColor),bg); assert.deepEqual(await geometry(),initial); }
    await page.screenshot({path:path.join(__dirname,`.verify-calendar-${width}-${theme}.png`)});
    for(const [year,month,count] of [[2024,2,29],[2026,2,28],[2026,8,31]]) { await show(year,month); await check(); assert.equal(await page.locator('#calendar-grid button').count(),count); }
    await show(2026,12);
    const send = params => page._connection.toImpl(page).delegate._pageProxySession.send('Input.dispatchTouchEvent',params);
    await page.evaluate(() => { window.touchMoves=0; document.getElementById('calendar-slider').addEventListener('touchmove',e=>{if(e.isTrusted)window.touchMoves++;}); });
    async function swipe(direction,fraction=.48,{dy=0,steps=8,delay=20,cancel=false,hold=0}={}) {
      const point=await page.locator('#calendar-slider').evaluate((n,d)=>{const r=n.getBoundingClientRect();return{x:r.x+r.width*(d<0?.75:.25),y:r.y+125,width:r.width,top:document.getElementById('calendar-grid').getBoundingClientRect().top};},direction);
      const description=await page.locator('#calendar-details').textContent(); await send({type:'touchStart',touchPoints:[{x:point.x,y:point.y,id:1}]});
      for(let i=1;i<=steps;i++) { await send({type:'touchMove',touchPoints:[{x:point.x+direction*point.width*fraction*i/steps,y:point.y+dy*i/steps,id:1}]}); if(delay)await page.waitForTimeout(delay); if(steps>2&&i===Math.ceil(steps/2)&&direction) { const dx=await page.locator('#calendar-track').evaluate(n=>new DOMMatrix(getComputedStyle(n).transform).m41+document.getElementById('calendar-slider').clientWidth); assert.ok(Math.abs(dx-direction*point.width*fraction*i/steps)<3,'finger tracking'); assert.equal(await page.locator('#calendar-details').isVisible(),false,'Details do not overlap moving dates'); } assert.equal(await page.locator('#calendar-grid').evaluate(n=>n.getBoundingClientRect().top),point.top); }
      if(hold)await page.waitForTimeout(hold); if(cancel)await page.locator('#calendar-slider').dispatchEvent('touchcancel',{touches:[]});
      await send({type:'touchEnd',touchPoints:[{x:point.x+direction*point.width*fraction,y:point.y+dy,id:1}]}); assert.equal(await page.locator('#calendar-details').textContent(),description);
    }
    await swipe(-1); await settle(2027,1); await swipe(1); await settle(2026,12); await swipe(-1,.06); await settle(2026,12);
    await swipe(-1,.48,{cancel:true}); await settle(2026,12); await swipe(0,0,{dy:-100}); await settle(2026,12);
    await swipe(-1,.48,{dy:80}); await settle(2027,1); await swipe(1); await settle(2026,12);
    await swipe(-1,.14,{steps:2,delay:0}); await settle(2027,1); await swipe(1); await settle(2026,12);
    await swipe(-1,.14,{delay:35,hold:130}); await settle(2026,12); assert.ok(await page.evaluate(()=>window.touchMoves>0));
    await page.locator('#calendar-next').tap(); await page.locator('#calendar-next').tap(); await settle(2027,2); await check();
    await page.locator('#calendar-footer [data-close]').tap(); await page.locator('#back-calculator').tap(); assert.equal(await page.locator('#remaining').textContent(),balance); assert.deepEqual(await saved(),before);
    // Preserve start/end selection, draft toggles and cancellation without a save.
    await page.locator('#used-days').selectOption('2'); await page.locator('#save-changes').tap(); await page.locator('#record-start').tap(); await show(2026,5);
    await page.locator('#calendar-grid [data-date="2026-05-27"]').tap(); await check(); assert.equal(await page.locator('#calendar-grid [data-date="2026-05-27"]').getAttribute('aria-pressed'),'true'); await page.locator('#calendar-apply').tap();
    assert.equal(await page.locator('#record-start').inputValue(),'2026-05-27'); assert.equal(await page.locator('#record-end').inputValue(),'2026-05-28');
    await page.locator('#select-calendar-dates').tap(); await check(); const target=page.locator('#calendar-grid [data-date="2026-05-27"]'); await target.tap(); assert.equal(await target.getAttribute('data-selected'),'false'); await target.tap(); assert.equal(await target.getAttribute('data-selected'),'true');
    await page.locator('#calendar-apply').tap(); await page.locator('#record-dialog [data-close]').tap(); assert.deepEqual(await saved(),before);
    await page.locator('#open-comp').tap(); await page.locator('#comp-accrue').tap(); await page.locator('#comp-pick-dates').tap(); await show(2026,5); await page.locator('#calendar-grid [data-date="2026-05-26"]').tap(); await check(); assert.equal(await page.locator('#calendar-grid [aria-current=date]').getAttribute('data-selected'),'true'); assert.equal(await page.locator('#calendar-grid [aria-current=date] > span').evaluate(n=>n.getBoundingClientRect().width),32);
    for(const day of ['25','28']) { const target=page.locator(`#calendar-grid [data-date="2026-05-${day}"]`); await target.tap(); assert.equal(await target.evaluate(n=>getComputedStyle(n).borderTopColor),styles.orange); await target.tap(); assert.equal(await target.evaluate(n=>getComputedStyle(n).borderTopColor),day==='25'?green:blue); }
    await page.locator('#calendar-apply').tap(); await page.locator('#comp-dialog [data-close]').tap(); assert.deepEqual(await saved(),before);
    await page.reload(); assert.equal(await page.locator('#remaining').textContent(),balance); assert.deepEqual(await saved(),before); assert.deepEqual(errors,[]);
    console.log(`PASS WebKit ${width} ${theme}: green/blue status frames, orange priority/restoration, matching type colors/legends, fixed geometry, blue today, six weeks, touch swipes and unchanged saved data/balance`); await context.close();
  } } finally { await browser.close(); server.close(); }
})().catch(error=>{console.error(error);server.close();process.exitCode=1;});
