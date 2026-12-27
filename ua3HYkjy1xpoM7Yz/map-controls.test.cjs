const assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const {webkit}=require('../../webkit-tools/core/package'),appDir=path.basename(__dirname);
const server=http.createServer((req,res)=>{const root=path.resolve(__dirname,'..'),u=new URL(req.url,'http://localhost'),file=path.resolve(root,'.'+u.pathname+(u.pathname.endsWith('/')?'index.html':''));if(!file.startsWith(root+path.sep)||!fs.existsSync(file))return res.writeHead(404).end();res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const {KEY,freshState}=await import('./core.mjs'),address=process.env.GPS_TEST_URL||`http://127.0.0.1:${server.address().port}/${appDir}/`,browser=await webkit.launch();
 try{for(const width of process.env.GPS_WIDTH?[Number(process.env.GPS_WIDTH)]:[375,390])for(const theme of process.env.GPS_THEME?[process.env.GPS_THEME]:['light','dark']){
  const state=freshState();state.view={center:[139.8,36.5],zoom:18,rotation:.4,base:'std'};state.prefs.theme=theme;state.prefs.wake=false;state.nextId=8;state.points=[{id:7,lon:139.8,lat:36.5,name:'仮ラベル',confirmed:true,radius:30,number:1}];
  const context=await browser.newContext({viewport:{width,height:width===375?667:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',colorScheme:theme,serviceWorkers:'block'}),page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
  await context.route('https://cyberjapandata.gsi.go.jp/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#78877d"/></svg>'}));
  await context.route('**/app.mjs?*',async route=>{const response=await route.fetch();await route.fulfill({response,body:await response.text()+'\nwindow.controlsTest={map,view,baseLayer,pointLayer,labelLayer,pointsSource};'});});
  await page.addInitScript(({KEY,state})=>{if(!localStorage.getItem(KEY))localStorage.setItem(KEY,JSON.stringify(state));Object.defineProperty(navigator,'geolocation',{value:{watchPosition(){return 1;},clearWatch(){}}});},{KEY,state});
  const saved=()=>page.evaluate(KEY=>JSON.parse(localStorage.getItem(KEY)),KEY);
  const load=async()=>{await page.waitForFunction(()=>!!window.controlsTest&&!!document.querySelector('#map canvas'));await page.waitForTimeout(350);};
  const pixel=()=>page.evaluate(()=>{const t=controlsTest;return t.map.getPixelFromCoordinate(t.pointsSource.getFeatures()[0].getGeometry().getCoordinates());});
  const camera=()=>page.evaluate(()=>({center:controlsTest.view.getCenter(),zoom:controlsTest.view.getZoom(),rotation:controlsTest.view.getRotation()}));
  const send=params=>page._connection.toImpl(page).delegate._pageProxySession.send('Input.dispatchTouchEvent',params);
  const touch=(p,id=1)=>({x:p[0],y:p[1],id});
  await page.goto(address);await load();
  assert.equal(await page.locator('[data-base],.map-top').count(),0);
  assert.match(await page.evaluate(()=>controlsTest.baseLayer.getSource().getUrls()[0]),/\/seamlessphoto\//);assert.equal((await saved()).view.base,'std','Legacy map preference is not rewritten');
  const styles=await page.evaluate(()=>{const props=['width','height','borderTopWidth','borderTopColor','borderRadius','backgroundColor','color','opacity','boxShadow'],values=id=>props.map(p=>getComputedStyle(document.getElementById(id))[p]);return[values('settings-open'),values('locate')];});assert.deepEqual(styles[0],styles[1]);assert.equal(await page.locator('#settings-open svg').count(),1);
  const layout=await page.evaluate(()=>{const r=document.querySelector('.attribution').getBoundingClientRect(),map=document.getElementById('map').getBoundingClientRect(),legend=document.querySelector('.marker-legend').getBoundingClientRect();return{center:r.x+r.width/2,bottom:r.bottom,height:map.height,screen:innerHeight,legendBottom:legend.bottom,creditTop:r.top};});assert.ok(Math.abs(layout.center-width/2)<.1);assert.ok(layout.screen-layout.bottom<=2);assert.ok(Math.abs(layout.height-layout.screen)<.1);assert.ok(layout.legendBottom<=layout.creditTop);
  await page.locator('#settings-open').tap();await page.locator('#photo-sources').locator('..').locator('summary').tap();assert.equal(await page.locator('#photo-sources').isVisible(),true);await page.locator('#settings-dialog [data-close]').tap();
  const label=await page.evaluate(()=>{const t=controlsTest,s=t.labelLayer.getStyleFunction()(t.pointsSource.getFeatures()[0]).getText();return{text:s.getText(),fill:s.getFill().getColor(),stroke:s.getStroke().getColor(),width:s.getStroke().getWidth(),rotate:s.getRotateWithView(),offset:s.getOffsetX(),background:s.getBackgroundFill()};});assert.deepEqual(label,{text:'仮ラベル',fill:'#fff',stroke:'#000',width:3,rotate:false,offset:15,background:null});
  // Trusted WebKit single touch: hold 0.5s, then drag only the point and label.
  const before=await saved(),viewBefore=await camera(),p=await pixel();
  await send({type:'touchStart',touchPoints:[touch(p)]});await page.waitForTimeout(550);
  for(let i=1;i<=5;i++){await send({type:'touchMove',touchPoints:[touch([p[0]+i*7,p[1]+i*4])]});await page.waitForTimeout(20);}
  const moved=await pixel();assert.ok(Math.abs(moved[0]-p[0]-35)<1&&Math.abs(moved[1]-p[1]-20)<1);assert.deepEqual(await camera(),viewBefore,'Map must not pan during marker drag');assert.deepEqual((await saved()).points,before.points,'Save only on release');
  assert.equal(await page.evaluate(()=>controlsTest.labelLayer.getSource()===controlsTest.pointLayer.getSource()),true,'Label follows the same geometry');
  await page.screenshot({path:path.join(__dirname,`.verify-controls-${width}-${theme}.png`)});
  await send({type:'touchEnd',touchPoints:[touch([p[0]+35,p[1]+20])]});await page.waitForTimeout(350);const after=await saved();assert.notEqual(after.points[0].lon,before.points[0].lon);assert.notEqual(after.points[0].lat,before.points[0].lat);
  const stable=({lon,lat,...p})=>p;assert.deepEqual(stable(after.points[0]),stable(before.points[0]));assert.deepEqual(await camera(),viewBefore);assert.equal(await page.locator('#point-dialog').isVisible(),false);
  await page.reload();await load();assert.deepEqual((await saved()).points,after.points);
  const still=await pixel();await send({type:'touchStart',touchPoints:[touch(still)]});await page.waitForTimeout(550);await send({type:'touchEnd',touchPoints:[touch(still)]});assert.deepEqual((await saved()).points,after.points,'Holding without moving preserves exact coordinates');
  // A second finger cancels a pending move and allows pinch/rotation again.
  const p2=await pixel();await send({type:'touchStart',touchPoints:[touch(p2)]});await page.waitForTimeout(550);await send({type:'touchMove',touchPoints:[touch([p2[0]+10,p2[1]])]});
  await send({type:'touchStart',touchPoints:[touch([p2[0]+10,p2[1]]),touch([p2[0]-60,p2[1]],2)]});
  for(let i=1;i<=4;i++)await send({type:'touchMove',touchPoints:[touch([p2[0]+10+i*6,p2[1]+i*3]),touch([p2[0]-60-i*6,p2[1]-i*3],2)]});
  await send({type:'touchEnd',touchPoints:[touch([p2[0]+34,p2[1]+12]),touch([p2[0]-84,p2[1]-12],2)]});await page.waitForTimeout(500);assert.deepEqual((await saved()).points,after.points);assert.notDeepEqual(await camera(),viewBefore,'Pinch/rotation remains available');
  await page.waitForTimeout(300);const p3=await pixel();await page.touchscreen.tap(...p3);await page.locator('#point-dialog').waitFor();assert.equal(await page.locator('#point-name').inputValue(),'仮ラベル');await page.locator('#point-dialog [data-close]').tap();
  // Empty-map long press still registers a new point.
  const empty=[width*.25,170];await send({type:'touchStart',touchPoints:[touch(empty)]});await page.waitForTimeout(650);await send({type:'touchEnd',touchPoints:[touch(empty)]});await page.locator('#point-dialog').waitFor();assert.equal(await page.locator('#point-delete').isVisible(),false);await page.locator('#point-dialog [data-close]').tap();
  await page.locator('#settings-open').tap();await page.locator('#restore-file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(before))});await page.locator('#settings-dialog').waitFor({state:'hidden'});assert.deepEqual((await saved()).points,before.points);assert.match(await page.evaluate(()=>controlsTest.baseLayer.getSource().getUrls()[0]),/\/seamlessphoto\//);
  assert.deepEqual(errors,[]);console.log(`PASS WebKit ${width} ${theme}: matching controls, aerial/credits, horizontal label, hold-drag/save/reload/restore, two-finger cancellation, pinch/rotation, tap edit and empty-map registration`);await context.close();
 }}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
