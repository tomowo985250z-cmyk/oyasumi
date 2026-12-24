const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),pw=require(process.env.OYASUMI_PLAYWRIGHT||path.resolve(root,'../webkit-tools/core/package'));
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+decodeURIComponent(u.pathname)+(u.pathname.endsWith('/')?'index.html':''));if(!file.startsWith(root+path.sep))return res.writeHead(403).end();fs.readFile(file,(error,body)=>{if(error)return res.writeHead(404).end();res.writeHead(200,{'Content-Type':({'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json'})[path.extname(file)]||'application/octet-stream'});res.end(body);});});
(async()=>{let browser;try{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 browser=await pw.chromium.launch({headless:true,executablePath:process.env.EDGE_PATH||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'});
 const base=process.env.STOCKS_BASE||'http://127.0.0.1:'+server.address().port;
 for(const [width,height]of [[320,568],[390,844]]){
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true}),page=await context.newPage(),errors=[],requests=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>requests.push(r.url()));
  await page.goto(base+'/stocks/');
  for(const id of ['canbas','kringle','joby','medrx']){
   await page.locator('[data-screen="'+id+'"]').click();
   const frame=await(await page.locator('iframe[data-company="'+id+'"]').elementHandle()).contentFrame();
   await frame.waitForFunction(()=>document.querySelector('.metric-list')&&document.querySelector('.temperature-value'));
   const expected=JSON.parse(fs.readFileSync(path.join(root,'stocks/data',id+'.json'),'utf8'));
   assert.equal(await frame.locator('.temperature-value').textContent(),expected.percent===null?'未評価':expected.percent+'%');
   assert.equal(await frame.locator('.metric-list>div').count(),5);
   assert.ok((await frame.locator('.temperature-card').innerText()).includes('評価期間'));
   assert.equal(await frame.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.ok((await frame.url()).includes('/stocks/company.html?company='+id));
   if(expected.percent!==null){
    const color=await frame.locator('.temperature-value').evaluate(e=>getComputedStyle(e).color);
    assert.equal(color,expected.percent>=75?'rgb(255, 107, 107)':expected.percent>=50?'rgb(255, 212, 135)':expected.percent>=25?'rgb(107, 220, 139)':'rgb(120, 186, 255)');
   }
  }
  await page.locator('[data-screen="canbas"]').click();
  const frame=await(await page.locator('iframe[data-company="canbas"]').elementHandle()).contentFrame(),before=await frame.locator('.temperature-value').textContent();
  await context.route('**/stocks/data/canbas.json',route=>route.abort());await frame.locator('#temperature-reload').click();
  await frame.waitForFunction(()=>document.querySelector('.temperature-state').textContent.includes('直前の表示'));
  assert.equal(await frame.locator('.temperature-value').textContent(),before);
  await page.locator('[data-screen="canbas"]').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#tab-kringle').getAttribute('aria-selected'),'true');
  assert.ok(requests.every(url=>new URL(url).pathname.startsWith('/stocks/')),'browser fetches only stocks static files');
  assert.deepEqual(errors,[]);await context.close();
  console.log('PASS '+width+'px: four tabs, JSON scores, five weighted factors, fixed colors, no overflow, keyboard switch and last-good UI on failure');
 }
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve));}})().catch(e=>{console.error(e);process.exitCode=1;});
