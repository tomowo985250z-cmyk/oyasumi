import {KEY,freshState,normalize,compactNumbers,coordinate,parseCoordinates,distance,usableFix,rotation,smoothMotion,compassReading} from './core.mjs?v=19';
import {declinationAt,trueHeading,cachedDeclination,NORTH_CACHE_MAX_AGE} from './true-north.mjs?v=2';
const $ = id => document.getElementById(id), ol = window.ol;
let state = freshState(), damaged = null, storageBlocked = false, saveTimer, toastTimer;
let numbering=null, numberingAppend=false, numberingBase=0, numberingTap=null, adjustment=null, usage=null;
let selectedPoint=null;
let measurementFollow=true,anchorPixel=null,crosshairEditing=null;
let labelEditing=false,labelFrame,editorViewportHeight=0;
const pointUsed=point=>usage===null?point.used!==false:usage.has(point.id);
const displayNumber=point=>numbering===null?point.number??null:(numbering.includes(point.id)?numberingBase+numbering.indexOf(point.id)+1:numberingAppend?point.number??null:null);
const pointLabel=point=>displayNumber(point)===null?'番号未設定の地点':`地点 ${displayNumber(point)}`;
try { const raw=localStorage.getItem(KEY); if(raw) { damaged=raw; state=normalize(JSON.parse(raw)); damaged=null; } }
catch { storageBlocked=true; storageWarning('保存データを読み込めません。元データを保護しています。設定からバックアップ・復元してください。'); }
function storageWarning(message) { $('storage-warning').textContent=message; $('storage-warning').hidden=false; $('saved-status').textContent='未保存'; }
function toast(message) { clearTimeout(toastTimer); $('toast').textContent=message; $('toast').hidden=false; toastTimer=setTimeout(()=>$('toast').hidden=true,3500); }
const media=matchMedia('(prefers-color-scheme:dark)');
function theme() { const dark=state.prefs.theme==='dark'||state.prefs.theme==='auto'&&media.matches; document.documentElement.dataset.theme=dark?'dark':'light'; document.querySelector('meta[name=theme-color]').content=dark?'#101c17':'#174c3b'; }
media.addEventListener('change',theme); theme();

const photoSource=new ol.source.XYZ({url:'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg',crossOrigin:'anonymous',minZoom:2,maxZoom:18});
const baseLayer=new ol.layer.Tile({source:photoSource}), pointsSource=new ol.source.Vector({wrapX:false}), gpsSource=new ol.source.Vector({wrapX:false});
const pointStyles=new Map();
const pointLayer=new ol.layer.Vector({source:pointsSource,style:feature=>{
  const used=feature.get('used')!==false,metres=used?feature.get('gpsDistance'):null,border=Number.isFinite(metres)?metres<=10?'#d93025':metres<=20?'#f9c74f':metres<=30?'#22884b':'#fff':'#fff';
  const key=feature.get('number')+':'+feature.get('confirmed')+':'+border+':'+used;
  if(!pointStyles.has(key)) pointStyles.set(key,new ol.style.Style({image:new ol.style.Circle({radius:border==='#fff'?8.5:9.5,fill:new ol.style.Fill({color:used?(feature.get('confirmed')?'#8b5bb5':'#1769cf'):'rgba(128,128,128,.45)'}),stroke:new ol.style.Stroke({color:used?border:'rgba(255,255,255,.4)',width:border==='#fff'?1:3})}),text:new ol.style.Text({text:feature.get('number')===null?'':String(feature.get('number')),font:'bold 13px Arial',fill:new ol.style.Fill({color:used?'#fff':'rgba(255,255,255,.6)'})}),zIndex:10}));
  return pointStyles.get(key);
}});
const labelLayer=new ol.layer.Vector({source:pointsSource,declutter:true,style:feature=>feature.get('name')?new ol.style.Style({text:new ol.style.Text({text:feature.get('name'),font:'bold 13px Arial',textAlign:'left',offsetX:15,rotateWithView:false,fill:new ol.style.Fill({color:'#fff'}),stroke:new ol.style.Stroke({color:'#000',width:3})}),zIndex:11}):null});
const distanceLayer=new ol.layer.Vector({source:pointsSource,style:feature=>feature.get('used')!==false&&Number.isFinite(feature.get('gpsDistance'))&&feature.get('gpsDistance')<=30?new ol.style.Style({text:new ol.style.Text({text:`${feature.get('gpsDistance').toFixed(1)}m`,font:'bold 13px Arial',offsetY:22,rotateWithView:false,fill:new ol.style.Fill({color:'#fff'}),stroke:new ol.style.Stroke({color:'#000',width:3})}),zIndex:12}):null});
const selectionRings=[14,19].map(radius=>new ol.style.Style({image:new ol.style.Circle({radius,stroke:new ol.style.Stroke({color:'#fff',width:2})}),zIndex:13}));
const selectionLayer=new ol.layer.Vector({source:pointsSource,style:feature=>feature.get('id')===selectedPoint?selectionRings:null});
function selectPoint(id=null){selectedPoint=id;selectionLayer.changed();}
const adjustmentSource=new ol.source.Vector({wrapX:false}),adjustmentLayer=new ol.layer.Vector({source:adjustmentSource,style:feature=>{
  if(feature.get('origin')){const style=pointLayer.getStyleFunction()(feature).clone();style.getImage().setOpacity(.35);style.getText().setFill(new ol.style.Fill({color:'rgba(255,255,255,.35)'}));return style;}
  if(feature.get('measure'))return feature.get('metres')===null?null:new ol.style.Style({text:new ol.style.Text({text:`移動 ${feature.get('metres').toFixed(1)}m`,font:'bold 13px Arial',offsetY:-25,rotateWithView:false,fill:new ol.style.Fill({color:'#fff'}),stroke:new ol.style.Stroke({color:'#000',width:3})}),zIndex:12});
  return [new ol.style.Style({stroke:new ol.style.Stroke({color:'#000',width:4,lineDash:[6,6]})}),new ol.style.Style({stroke:new ol.style.Stroke({color:'#fff',width:2,lineDash:[6,6]})})];
}});
const gpsLayer=new ol.layer.Vector({source:gpsSource,style:(feature,resolution)=>{
  if(feature.get('motion')){
    const start=feature.getGeometry().getCoordinates(),heading=feature.get('heading'),length=Math.min(96,18+feature.get('speed')*8)*resolution,dx=Math.sin(heading),dy=Math.cos(heading),end=[start[0]+dx*length,start[1]+dy*length],back=10*resolution,side=5*resolution;
    const geometry=new ol.geom.MultiLineString([[start,end],[[end[0]-dx*back-dy*side,end[1]-dy*back+dx*side],end,[end[0]-dx*back+dy*side,end[1]-dy*back-dx*side]]]);
    return [new ol.style.Style({geometry,stroke:new ol.style.Stroke({color:'#fff',width:6,lineCap:'round',lineJoin:'round'}),zIndex:19}),new ol.style.Style({geometry,stroke:new ol.style.Stroke({color:'#1769cf',width:3,lineCap:'round',lineJoin:'round'}),zIndex:19})];
  }
  return feature.get('dot')?new ol.style.Style({image:new ol.style.Circle({radius:7,fill:new ol.style.Fill({color:'#1769cf'}),stroke:new ol.style.Stroke({color:'#fff',width:2})}),zIndex:20}):new ol.style.Style({stroke:new ol.style.Stroke({color:feature.get('poor')?'#bb8510':'#2478d0',width:2}),fill:new ol.style.Fill({color:feature.get('poor')?'rgba(232,185,72,.18)':'rgba(36,120,208,.14)'}),zIndex:1});
}});
class CompassView extends ol.View {
  adjustRotationInternal(delta,anchor) { super.adjustRotationInternal(delta,measuring?rotationAnchor():anchor); }
  endInteraction(duration,direction,anchor) {
    super.endInteraction(duration,direction,measuring&&this.getConstraints().rotation(this.getRotation())!==this.getRotation()?rotationAnchor():anchor);
  }
}
const view=new CompassView({center:ol.proj.fromLonLat(state.view.center),zoom:state.view.zoom,rotation:state.view.rotation,minZoom:0,maxZoom:21,multiWorld:false,constrainOnlyCenter:true,extent:ol.proj.get('EPSG:3857').getExtent()});
const levelDial=document.querySelector('.level-dial'),crosshair=document.querySelector('.level-crosshair'),crosshairHost=document.createElement('div');
crosshairHost.className='level-crosshair-layer';crosshairHost.style.cssText='position:absolute;inset:0;pointer-events:none';crosshairHost.append(crosshair);
const crosshairLayer=new ol.layer.Layer({render:()=>{
  const dial=levelDial.getBoundingClientRect(),bounds=$('map').getBoundingClientRect(),anchor=anchorPixel || [bounds.width/2,bounds.height/2];
  crosshair.style.left=`${anchor[0]}px`;crosshair.style.top=`${anchor[1]}px`;
  crosshair.style.setProperty('--mask-x',`calc(50% + ${dial.left+dial.width/2-bounds.left-anchor[0]}px)`);
  crosshair.style.setProperty('--mask-y',`calc(50% + ${dial.top+dial.height/2-bounds.top-anchor[1]}px)`);
  crosshair.style.setProperty('--crosshair-radius',getComputedStyle(levelDial).getPropertyValue('--crosshair-radius'));
  crosshair.style.webkitMaskImage=crosshair.style.maskImage=measuring?'':'none';
  return crosshairHost;
}});
const map=new ol.Map({target:'map',layers:[baseLayer,crosshairLayer,gpsLayer,adjustmentLayer,pointLayer,labelLayer,distanceLayer,selectionLayer],view,controls:[],interactions:ol.interaction.defaults.defaults({altShiftDragRotate:true,pinchRotate:true,pinchZoom:true,doubleClickZoom:false,mouseWheelZoom:false,keyboard:false,shiftDragZoom:false})});
function rotationPixel() {
  if(!crosshair.isConnected){const size=map.getSize();return anchorPixel||[size[0]/2,size[1]/2];}
  // Use the displayed intersection, including WebKit's fractional CSS pixel rounding.
  const line=crosshair.getBoundingClientRect(),bounds=$('map').getBoundingClientRect();
  return [line.left+line.width/2-bounds.left,line.top+line.height/2-bounds.top];
}
function rotationAnchor() {
  const size=map.getSize(),pixel=rotationPixel(),center=view.getCenter(),r=view.getRotation(),resolution=view.getResolution(),dx=pixel[0]-size[0]/2,dy=pixel[1]-size[1]/2;
  return [center[0]+resolution*(Math.cos(r)*dx+Math.sin(r)*dy),center[1]+resolution*(Math.sin(r)*dx-Math.cos(r)*dy)];
}
function measurementLayout() {
  const overlay=$('measure-overlay'),hidden=overlay.hidden;
  if(hidden){overlay.style.visibility='hidden';overlay.hidden=false;}
  const bounds=$('map').getBoundingClientRect(),compass=document.querySelector('.compass-card'),level=document.querySelector('.level-card');
  const horizontal=(a,b)=>a.left<b.right&&a.right>b.left,upper=['measure-open','settings-open'].map(id=>$(id).getBoundingClientRect()),lower=['points-open','locate'].map(id=>$(id).getBoundingClientRect());
  const above=upper.filter(r=>horizontal(r,compass.getBoundingClientRect())),below=lower.filter(r=>horizontal(r,level.getBoundingClientRect()));
  compass.style.top=`${(above.length?Math.max(...above.map(r=>r.bottom)):Math.min(...upper.map(r=>r.top)))-bounds.top+2}px`;
  level.style.bottom=`${bounds.bottom-(below.length?Math.min(...below.map(r=>r.top)):Math.max(...lower.map(r=>r.bottom)))+2}px`;
  const next=[bounds.width/2,(compass.getBoundingClientRect().bottom+level.getBoundingClientRect().top)/2-bounds.top],changed=!anchorPixel||next.some((v,i)=>Math.abs(v-anchorPixel[i])>.1);
  anchorPixel=next;
  crosshair.style.left=`${next[0]}px`;crosshair.style.top=`${next[1]}px`;
  if(hidden){overlay.hidden=true;overlay.style.visibility='';}
  map.render();if(changed&&measurementFollow&&fix&&!labelEditing&&!draft&&numbering===null&&usage===null)centerFix();
}
map.addInteraction(new ol.interaction.KeyboardPan());
const noMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?0:200;
function captureView() {
  const center=ol.proj.toLonLat(view.getCenter()); center[0]=((center[0]+180)%360+360)%360-180; center[1]=Math.max(-85,Math.min(85,center[1]));
  state.view={center,zoom:Math.max(0,Math.min(21,view.getZoom())),rotation:rotation(view.getRotation()),base:state.view.base};
}
function persist(allowCrosshair=false) {
  clearTimeout(saveTimer); if(storageBlocked||crosshairEditing&&!allowCrosshair) return false;
  try { captureView(); localStorage.setItem(KEY,JSON.stringify(state)); $('storage-warning').hidden=true; $('saved-status').textContent='端末内保存'; return true; }
  catch { storageWarning('端末へ保存できません。設定からバックアップしてください。'); return false; }
}
map.on('moveend',()=>{saveTimer=setTimeout(persist,200);});
view.on('change:rotation',()=>{$('north-arrow').style.transform=`rotate(${view.getRotation()}rad)`;queueMicrotask(followFix);});
function stopFollow(){measurementFollow=false;recenterOnFix=false;firstFix=false;}
map.on('pointerdrag',()=>{if(!adjustment)stopFollow();});
map.getViewport().addEventListener('keydown',event=>{if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','+','-'].includes(event.key))stopFollow();});
$('north-arrow').style.transform=`rotate(${view.getRotation()}rad)`;
$('north').addEventListener('click',()=>{
  if(adjustment)return;
  view.cancelAnimations();
  view.animate({rotation:0,duration:noMotion(),anchor:rotationAnchor()});
});
function crosshairCoordinate() {
  map.renderSync();const line=crosshair.getBoundingClientRect(),bounds=$('map').getBoundingClientRect();
  return map.getCoordinateFromPixel([line.left+line.width/2-bounds.left,line.top+line.height/2-bounds.top]);
}
function startCrosshair(id=null) {
  if(crosshairEditing||numbering!==null||usage!==null||labelEditing||adjustment)return;
  const point=id===null?null:state.points.find(p=>p.id===id);if(id!==null&&!point)return;
  stopFollow();view.cancelAnimations();cancelHold();closeConfirmation();crosshairEditing={id};selectPoint(id);
  if(point){const position=ol.proj.fromLonLat([point.lon,point.lat]),at=crosshairCoordinate(),center=view.getCenter();view.setCenter([center[0]+position[0]-at[0],center[1]+position[1]-at[1]]);}
  $('crosshair-caption').textContent=point?`${pointLabel(point)}の位置修正`:'十字線で登録';$('crosshair-save').textContent=point?'確定':'登録';$('crosshair-controls').hidden=false;
  for(const control of ['points-open','settings-open','measure-open','locate'])$(control).disabled=true;
}
function endCrosshair(save=false) {
  if(!crosshairEditing)return;
  view.cancelAnimations();map.renderSync();clearTimeout(saveTimer);
  if(save){
    let [lon,lat]=ol.proj.toLonLat(crosshairCoordinate());if(lon < -180||lon > 180)lon=((lon+180)%360+360)%360-180;
    if(!coordinate(lon,lat)){toast('有効な緯度・経度の範囲に合わせてください');return;}
    const {id}=crosshairEditing,previous=state.points,nextId=state.nextId;
    if(id===null){
      if(state.points.length>=2000||!Number.isSafeInteger(nextId+1)||nextId+1>=Number.MAX_SAFE_INTEGER){toast('登録上限に達しています');return;}
      state.points=[...state.points,{id:nextId,lon,lat,name:'',radius:30,confirmed:false,number:null}];state.nextId++;
    }else state.points=state.points.map(p=>p.id===id?{...p,lon,lat}:p);
    if(!persist(true)){state.points=previous;state.nextId=nextId;return;}
    if(id!==null)entered.delete(id);renderPoints();
  }
  crosshairEditing=null;$('crosshair-controls').hidden=true;selectPoint();suppressClickUntil=Date.now()+700;cancelHold();
  for(const control of ['points-open','settings-open','measure-open','locate'])$(control).disabled=false;
}
$('crosshair-register').addEventListener('click',()=>{pointsDialog.addEventListener('close',()=>startCrosshair(),{once:true});pointsDialog.close();});
$('point-crosshair').addEventListener('click',()=>{if(editingId===null)return;const id=editingId;$('point-dialog').addEventListener('close',()=>startCrosshair(id),{once:true});$('point-dialog').close();});
$('crosshair-cancel').addEventListener('click',()=>endCrosshair());
$('crosshair-save').addEventListener('click',()=>endCrosshair(true));
photoSource.on('tileloaderror',()=>{$('tile-warning').hidden=false;});
function network() {$('network-status').hidden=navigator.onLine;}
addEventListener('online',network); addEventListener('offline',network); network();
function renderPoints() {
  pointStyles.clear(); pointsSource.clear();
  pointsSource.addFeatures(state.points.map(p=>new ol.Feature({geometry:new ol.geom.Point(ol.proj.fromLonLat([p.lon,p.lat])),id:p.id,number:displayNumber(p),confirmed:p.confirmed,name:p.name,used:pointUsed(p)})));
  $('point-count').textContent=state.points.length;
  if($('points-dialog').open)renderList();
  updateMarkerDistances();checkApproach();
}
let editingId=null, draft=null;
function openPoint(point,isNew=false) {
  if(document.querySelector('dialog[open]'))return;
  editingId=isNew?null:point.id; draft={...point}; $('point-title').textContent=isNew?'地点を登録':'地点編集';$('point-editor-number').textContent=point.number??'番号未設定';
  const badge=$('point-editor-number');badge.toggleAttribute('data-numbered',point.number!=null);badge.className=point.used===false?'unused':point.confirmed?'purple':'blue';
  $('point-name').value=point.name; $('point-coordinates').value=[point.lat,point.lon].map(value=>value.toLocaleString('en-US',{useGrouping:false,maximumSignificantDigits:21})).join(', ');
  $('point-delete').hidden=$('point-crosshair').hidden=isNew; $('point-error').textContent='';view.cancelAnimations();closeConfirmation();selectPoint(isNew?null:point.id);for(const id of ['points-open','settings-open','measure-open'])$(id).disabled=true;editorViewportHeight=window.visualViewport?.height??innerHeight;$('point-dialog').show();$('point-title').focus({preventScroll:true});labelLayout();scheduleLabelLayout();
}
function fitCoordinates(){const field=$('point-coordinates');field.style.height='auto';field.style.height=`${field.scrollHeight+field.offsetHeight-field.clientHeight}px`;}
$('point-coordinates').addEventListener('input',()=>{$('point-error').textContent='';fitCoordinates();scheduleLabelLayout();});
for(const id of ['point-name','point-coordinates'])$(id).addEventListener('focus',scheduleLabelLayout);
$('point-form').addEventListener('submit',event=>{
  event.preventDefault(); if(!draft)return;
  if(state.points.length>=2000&&editingId===null){$('point-error').textContent='登録上限は2,000地点です。';return;}
  let position;try{const positions=parseCoordinates($('point-coordinates').value);if(positions.length!==1)throw Error('座標は1地点分を入力してください。');[position]=positions;}catch(error){$('point-error').textContent=error.message;return;}
  const point={id:draft.id,name:$('point-name').value.trim(),...position,radius:draft.radius,confirmed:draft.confirmed,number:draft.number??null,...(draft.used===undefined?{}:{used:draft.used})};
  if(!coordinate(point.lon,point.lat)||!Number.isInteger(point.radius)||point.radius<1||point.radius>1000||point.name.length>40){$('point-error').textContent='入力内容を確認してください。';return;}
  if(editingId===null){state.points.push(point);state.nextId=point.id+1;}else state.points=state.points.map(p=>p.id===editingId?point:p);
  entered.delete(point.id); persist(); renderPoints(); $('point-dialog').close(); toast(`${pointLabel(point)} を保存しました`);
});
function deletePoint(id){const point=state.points.find(p=>p.id===id);if(!point||!confirm(`${pointLabel(point)} を削除しますか？`))return false;state.points=compactNumbers(state.points.filter(p=>p.id!==id));entered.delete(id);persist();renderPoints();toast('地点を削除しました');return true;}
$('point-delete').addEventListener('click',()=>{if(deletePoint(editingId))$('point-dialog').close();});
for(const button of document.querySelectorAll('[data-close]'))button.addEventListener('click',()=>button.closest('dialog').close());
$('point-dialog').addEventListener('close',()=>{if($('point-dialog').contains(document.activeElement))document.activeElement.blur();draft=null;editingId=null;selectPoint();for(const id of ['points-open','settings-open','measure-open'])$(id).disabled=false;for(const property of ['bottom','--editor-max-height'])$('point-dialog').style.removeProperty(property);cancelHold();});
let holdTimer, holdPoint=null, suppressClickUntil=0;
const pointers=new Set(), viewport=map.getViewport();
function cancelHold() {clearTimeout(holdTimer);holdPoint=null;}
function beginAdjustment(feature,pointer) {
  view.cancelAnimations();
  const origin=feature.getGeometry().getCoordinates().slice(),ghost=feature.clone(),line=new ol.Feature(new ol.geom.LineString([origin,origin])),measure=new ol.Feature({geometry:new ol.geom.Point(origin),measure:true,metres:null}),interactions=map.getInteractions().getArray().filter(i=>i.getActive());
  ghost.set('origin',true);ghost.set('gpsDistance',null);adjustment={feature,origin,line,measure,pointer,interactions,target:null};adjustmentSource.addFeatures([ghost,line,measure]);
  for(const interaction of interactions)interaction.setActive(false);viewport.style.cursor='grabbing';$('points-open').disabled=true;$('settings-open').disabled=true;$('measure-open').disabled=true;
}
function setAdjustmentTarget(position) {
  const lonLat=ol.proj.toLonLat(position);if(!coordinate(...lonLat))return;
  adjustment.target=lonLat;adjustment.feature.getGeometry().setCoordinates(position);adjustment.line.getGeometry().setCoordinates([adjustment.origin,position]);
  const origin=ol.proj.toLonLat(adjustment.origin);adjustment.measure.getGeometry().setCoordinates(position);adjustment.measure.set('metres',distance({lon:origin[0],lat:origin[1]},{lon:lonLat[0],lat:lonLat[1]}));updateMarkerDistances();
}
function endAdjustment(save) {
  if(!adjustment)return;
  if(save&&adjustment.target){const point=state.points.find(p=>p.id===adjustment.feature.get('id'));if(point){[point.lon,point.lat]=adjustment.target;entered.delete(point.id);persist();}}
  else adjustment.feature.getGeometry().setCoordinates(adjustment.origin);
  for(const interaction of adjustment.interactions)interaction.setActive(true);adjustment=null;adjustmentSource.clear();viewport.style.cursor='';$('points-open').disabled=false;$('settings-open').disabled=false;$('measure-open').disabled=false;suppressClickUntil=Date.now()+700;updateMarkerDistances();checkApproach();
}
viewport.addEventListener('pointerdown',event=>{
  pointers.add(event.pointerId); cancelHold();
  if(pointers.size>1){suppressClickUntil=Date.now()+700;endAdjustment(false);}
  if($('point-dialog').open||crosshairEditing)return;
  if(numbering!==null||usage!==null||labelEditing){if(pointers.size===1&&event.isPrimary&&event.button===0)numberingTap={id:event.pointerId,x:event.clientX,y:event.clientY,blocked:false};else if(numberingTap)numberingTap.blocked=true;return;}
  if(!$('confirmation-panel').hidden)return;
  if(numbering!==null||adjustment||pointers.size!==1||!event.isPrimary||event.button!==0)return;
  const pixel=map.getEventPixel(event),feature=hitPoint(pixel);
  const lonLat=ol.proj.toLonLat(map.getCoordinateFromPixel(pixel));
  holdPoint={id:event.pointerId,x:event.clientX,y:event.clientY};
  holdTimer=setTimeout(()=>{
    if(!holdPoint||pointers.size!==1)return;
    const pointer=holdPoint;cancelHold();suppressClickUntil=Date.now()+700;
    if(feature)beginAdjustment(feature,pointer);
    else if(coordinate(...lonLat))openPoint({id:state.nextId,lon:lonLat[0],lat:lonLat[1],name:'',radius:30,confirmed:false},true);
  },feature?500:600);
},true);
viewport.addEventListener('pointermove',event=>{
  if(numberingTap&&event.pointerId===numberingTap.id&&Math.hypot(event.clientX-numberingTap.x,event.clientY-numberingTap.y)>8)numberingTap.blocked=true;
  if(adjustment&&event.pointerId===adjustment.pointer.id){
    if(adjustment.target||Math.hypot(event.clientX-adjustment.pointer.x,event.clientY-adjustment.pointer.y)>8){const pixel=map.getEventPixel(event);pixel[1]-=60;setAdjustmentTarget(map.getCoordinateFromPixel(pixel));}
    event.preventDefault();event.stopImmediatePropagation();return;
  }
  if(holdPoint&&Math.hypot(event.clientX-holdPoint.x,event.clientY-holdPoint.y)>10)cancelHold();
},true);
for(const type of ['pointerup','pointercancel'])addEventListener(type,event=>{if(type==='pointercancel'&&numberingTap)numberingTap.blocked=true;if(pointers.size>1)suppressClickUntil=Date.now()+700;pointers.delete(event.pointerId);cancelHold();if(adjustment?.pointer.id===event.pointerId)endAdjustment(type==='pointerup');},true);
addEventListener('blur',()=>{cancelHold();pointers.clear();numberingTap=null;endAdjustment(false);});
viewport.addEventListener('contextmenu',event=>event.preventDefault()); map.on('movestart',()=>{cancelHold();if(numberingTap)numberingTap.blocked=true;});
const hitPoint=pixel=>map.forEachFeatureAtPixel(pixel,f=>f,{layerFilter:l=>l===pointLayer,hitTolerance:17});
map.on('singleclick',event=>{
  if(numbering!==null||usage!==null||labelEditing||draft||adjustment||crosshairEditing||Date.now()<suppressClickUntil)return;
  const feature=hitPoint(event.pixel),point=feature&&state.points.find(p=>p.id===feature.get('id'));if(!point)return;
  selectPoint(point.id);$('confirmation-number').textContent=point.number??'番号未設定';
  $('confirmation-label').textContent=point.name||'ラベルなし';
  const before=$('confirmation-before'),after=$('confirmation-after');before.textContent=point.confirmed?'確認済':'未確認';after.textContent=point.confirmed?'未確認':'確認済';before.className=point.confirmed?'confirmed':'unconfirmed';after.className=point.confirmed?'unconfirmed':'confirmed';
  $('confirmation-change').textContent=point.confirmed?'未確認に戻す':'確認済にする';$('confirmation-panel').hidden=false;
});
function closeConfirmation(){$('confirmation-panel').hidden=true;selectPoint();}
$('confirmation-cancel').addEventListener('click',closeConfirmation);
$('confirmation-change').addEventListener('click',()=>{const point=state.points.find(p=>p.id===selectedPoint);if(point&&numbering===null&&usage===null&&!labelEditing){point.confirmed=!point.confirmed;entered.delete(point.id);persist();renderPoints();}closeConfirmation();});
$('confirmation-label-edit').addEventListener('click',()=>startLabel(selectedPoint));
$('confirmation-position').addEventListener('click',()=>startCrosshair(selectedPoint));
$('confirmation-delete').addEventListener('click',()=>{if(deletePoint(selectedPoint))closeConfirmation();});
addEventListener('keydown',event=>{if(event.key==='Escape'){if(crosshairEditing)endCrosshair();else if($('point-dialog').open)$('point-dialog').close();else if(labelEditing)resetLabel();else closeConfirmation();}});
for(const id of ['points-open','settings-open','measure-open'])$(id).addEventListener('click',closeConfirmation);
map.on('click',event=>{if(numbering===null&&usage===null&&!labelEditing||!numberingTap||numberingTap.blocked||event.dragging)return;numberingTap=null;suppressClickUntil=Date.now()+350;const feature=hitPoint(event.pixel);if(!feature)return;if(labelEditing){openLabel(feature.get('id'));return;}selectPoint(feature.get('id'));if(usage!==null){const id=feature.get('id');if(usage.has(id))usage.delete(id);else usage.add(id);usageUI();renderPoints();return;}if((!numberingAppend||feature.get('number')===null)&&!numbering.includes(feature.get('id'))){numbering.push(feature.get('id'));numberingUI();renderPoints();}});

function labelLayout(){
  if(!labelEditing&&!draft)return;const panel=draft?$('point-dialog'):$('label-panel'),visible=window.visualViewport,top=visible?.offsetTop??0,bottom=top+(visible?.height??innerHeight),inset=Math.max(0,innerHeight-bottom);
  panel.classList.toggle('keyboard-open',panel.contains(document.activeElement)&&document.activeElement.matches('input,textarea')&&(inset>80||(visible?.height??innerHeight)<editorViewportHeight-100));
  panel.style.setProperty('--editor-max-height',`${Math.max(120,(visible?.height??innerHeight)-100)}px`);if(draft)fitCoordinates();
  panel.style.bottom=inset>80?`${inset+8}px`:'';
  const field=document.activeElement,scroller=draft&&field.closest('.point-fields');if(scroller){const input=field.getBoundingClientRect(),area=scroller.getBoundingClientRect();if(input.bottom>area.bottom)scroller.scrollTop+=input.bottom-area.bottom+2;else if(input.top<area.top)scroller.scrollTop-=area.top-input.top+2;}
  map.updateSize();const point=draft??state.points.find(p=>p.id===selectedPoint);if(!point)return;
  const position=ol.proj.fromLonLat([point.lon,point.lat]),pixel=map.getPixelFromCoordinate(position),bounds=$('map').getBoundingClientRect(),left=Math.max(bounds.left,visible?.offsetLeft??0)+24,right=Math.min(bounds.right,(visible?.offsetLeft??0)+(visible?.width??innerWidth))-24,upper=Math.max(bounds.top,top)+32,lower=Math.min(bounds.bottom,panel.getBoundingClientRect().top)-28;
  if(right<left||lower<upper)return;const target=[Math.max(left,Math.min(right,bounds.left+pixel[0]))-bounds.left,Math.max(upper,Math.min(lower,bounds.top+pixel[1]))-bounds.top];
  if(Math.hypot(target[0]-pixel[0],target[1]-pixel[1])>.5){view.cancelAnimations();const at=map.getCoordinateFromPixel(target),center=view.getCenter();view.setCenter([center[0]+position[0]-at[0],center[1]+position[1]-at[1]]);}
}
function scheduleLabelLayout(){if(!labelEditing&&!draft)return;cancelAnimationFrame(labelFrame);labelFrame=requestAnimationFrame(labelLayout);}
for(const type of ['resize','scroll'])window.visualViewport?.addEventListener(type,scheduleLabelLayout);
addEventListener('resize',scheduleLabelLayout);
new ResizeObserver(scheduleLabelLayout).observe($('point-dialog'));
function resetLabel(){
  $('label-input').blur();selectPoint();$('label-number').textContent='地点をタップ';$('label-input').value='';for(const id of ['label-input','label-save','label-cancel'])$(id).disabled=true;scheduleLabelLayout();
}
function openLabel(id){
  const point=state.points.find(p=>p.id===id);if(!point)return;selectPoint(id);$('label-number').textContent=point.number??'番号未設定';$('label-input').value=point.name;for(const key of ['label-input','label-save','label-cancel'])$(key).disabled=false;labelLayout();scheduleLabelLayout();
}
$('label-input').addEventListener('focus',scheduleLabelLayout);
function startLabel(id=null){if(numbering!==null||usage!==null||labelEditing||adjustment)return;editorViewportHeight=window.visualViewport?.height??innerHeight;labelEditing=true;selectionControls(true);$('label-panel').hidden=false;resetLabel();if(id!==null)openLabel(id);}
$('label-start').addEventListener('click',()=>startLabel());
$('label-cancel').addEventListener('click',resetLabel);
$('label-form').addEventListener('submit',event=>{event.preventDefault();if(!labelEditing||selectedPoint===null)return;const point=state.points.find(p=>p.id===selectedPoint),name=$('label-input').value.trim();if(!point||name.length>40)return;point.name=name;persist();renderPoints();resetLabel();});
$('label-done').addEventListener('click',()=>{if(!labelEditing)return;resetLabel();labelEditing=false;cancelAnimationFrame(labelFrame);$('label-panel').hidden=true;$('label-panel').style.removeProperty('bottom');selectionControls(false);});

function renderList() {
  $('points-summary').textContent=`確認済 ${state.points.filter(p=>p.confirmed).length} / ${state.points.length}`;
  $('points-list').replaceChildren();
  if(!state.points.length){const p=document.createElement('p');p.textContent='登録地点はありません。地図を長押ししてください。';p.className='muted';$('points-list').append(p);}
  for(const point of [...state.points].sort((a,b)=>(a.number??Infinity)-(b.number??Infinity))) {
    const row=document.createElement('div');row.className='point-row';
    const edit=document.createElement('button'),number=document.createElement('span'),label=document.createElement('span'),check=document.createElement('span');
    number.className=`point-number ${point.confirmed?'purple':'blue'}`;number.textContent=point.number??'';label.className='point-label';label.textContent=point.name||pointLabel(point);
    edit.append(number,label);edit.setAttribute('aria-label',`${pointLabel(point)} を表示・編集`);edit.addEventListener('click',()=>{$('points-dialog').close();view.cancelAnimations();view.setCenter(ol.proj.fromLonLat([point.lon,point.lat]));view.setZoom(Math.max(16,view.getZoom()));openPoint(point);});
    check.className='point-status';check.textContent=point.confirmed?'確認済':'未確認';
    row.append(edit,check);$('points-list').append(row);
  }
  $('numbering-start').disabled=!state.points.length;
  $('numbering-add').disabled=!state.points.some(point=>point.number===null);
  $('usage-start').disabled=!state.points.length;
  $('label-start').disabled=!state.points.length;
}
function selectionControls(active){
  closeConfirmation();
  if(active){$('points-dialog').close();cancelHold();view.cancelAnimations();clearTimeout(toastTimer);$('toast').hidden=true;suppressClickUntil=0;}else suppressClickUntil=Date.now()+700;
  numberingTap=null;$('numbering-controls').hidden=!active||labelEditing;document.body.classList.toggle('numbering',active);document.body.classList.toggle('choosing-usage',active&&usage!==null);
  for(const id of ['points-open','settings-open','measure-open'])$(id).disabled=active;
  $('numbering-caption').textContent=usage===null?'次の番号':'使用地点';$('numbering-undo').hidden=usage!==null;for(const id of ['usage-all','usage-none'])$(id).hidden=usage===null;
}
function usageUI(){$('numbering-next').textContent=`${usage.size} / ${state.points.length}`;}
$('usage-start').addEventListener('click',()=>{if(numbering!==null||usage!==null||labelEditing||adjustment)return;usage=new Set(state.points.filter(point=>point.used!==false).map(point=>point.id));selectionControls(true);usageUI();renderPoints();});
for(const [id,all]of [['usage-all',true],['usage-none',false]])$(id).addEventListener('click',()=>{if(usage===null)return;usage=new Set(all?state.points.map(point=>point.id):[]);usageUI();renderPoints();});
function endUsage(save){if(usage===null)return;if(save){for(const point of state.points)point.used=usage.has(point.id);persist();}usage=null;selectionControls(false);renderPoints();}
function numberingUI() {$('numbering-next').textContent=numberingBase+numbering.length+1;$('numbering-undo').disabled=!numbering.length;}
$('numbering-undo').addEventListener('click',()=>{if(numbering===null||!numbering.length)return;numbering.pop();numberingUI();renderPoints();});
function endNumbering(save) {
  if(numbering===null)return;
  if(save){const assigned=new Map(numbering.map((id,index)=>[id,numberingBase+index+1]));for(const point of state.points)point.number=assigned.get(point.id)??(numberingAppend?point.number:null);persist();}
  numbering=null;selectionControls(false);renderPoints();
}
function startNumbering(append=false){if(numbering!==null||usage!==null||labelEditing||adjustment)return;numberingAppend=append;numberingBase=append?Math.max(0,...state.points.map(point=>point.number??0)):0;numbering=[];selectionControls(true);numberingUI();renderPoints();}
$('numbering-start').addEventListener('click',()=>{if(usage!==null||labelEditing)return;$('renumber-dialog').showModal();$('renumber-cancel').focus();});
$('renumber-confirm').addEventListener('click',()=>{if(!$('renumber-dialog').open)return;$('renumber-dialog').close();startNumbering();});
$('numbering-add').addEventListener('click',()=>startNumbering(true));
$('numbering-done').addEventListener('click',()=>usage===null?endNumbering(true):endUsage(true));
$('numbering-cancel').addEventListener('click',()=>usage===null?endNumbering(false):endUsage(false));
const pointsDialog=$('points-dialog');let pointsInteractions=[],pointsSwipe=null,pointsSwipeTimer,pointsClickUntil=0;
function resetPointsSwipe(){clearTimeout(pointsSwipeTimer);pointsSwipeTimer=null;pointsSwipe=null;pointsDialog.style.removeProperty('transform');pointsDialog.style.removeProperty('transition');}
function finishPointsSwipe(close=false){
  const duration=noMotion();pointsClickUntil=Date.now()+700;pointsSwipe=null;pointsDialog.style.transition=`transform ${duration}ms ease-out`;pointsDialog.style.transform=close?`translateY(${innerHeight+pointsDialog.offsetHeight}px)`:'translateY(0)';
  pointsSwipeTimer=setTimeout(()=>{if(close&&pointsDialog.open)pointsDialog.close();resetPointsSwipe();},duration);
}
$('points-open').addEventListener('click',()=>{resetPointsSwipe();pointsClickUntil=0;renderList();view.cancelAnimations();pointsInteractions=map.getInteractions().getArray().filter(i=>i.getActive());for(const interaction of pointsInteractions)interaction.setActive(false);pointsDialog.showModal();pointsDialog.scrollTop=0;});
pointsDialog.addEventListener('close',()=>{resetPointsSwipe();for(const interaction of pointsInteractions)interaction.setActive(true);pointsInteractions=[];});
pointsDialog.addEventListener('touchstart',event=>{
  if(event.touches.length!==1){if(pointsSwipe?.active)finishPointsSwipe();else pointsSwipe=null;return;}
  pointsClickUntil=0;
  if(pointsDialog.scrollTop>0||event.target.closest('input,textarea,select')||pointsSwipeTimer)return;
  const touch=event.touches[0];pointsSwipe={id:touch.identifier,x:touch.clientX,y:touch.clientY,active:false,distance:0};
},{passive:true});
pointsDialog.addEventListener('touchmove',event=>{
  if(!pointsSwipe)return;const touch=Array.from(event.touches).find(t=>t.identifier===pointsSwipe.id);if(!touch||event.touches.length!==1){if(pointsSwipe.active)finishPointsSwipe();else pointsSwipe=null;return;}
  const dx=touch.clientX-pointsSwipe.x,dy=touch.clientY-pointsSwipe.y;
  if(!pointsSwipe.active){if(dy<0||Math.abs(dx)>Math.abs(dy)){pointsSwipe=null;return;}if(dy>0&&event.cancelable)event.preventDefault();if(dy<8)return;pointsSwipe.active=true;pointsDialog.style.transition='none';}
  if(event.cancelable)event.preventDefault();pointsSwipe.distance=Math.max(0,dy);pointsDialog.style.transform=`translate3d(0,${pointsSwipe.distance}px,0)`;
},{passive:false});
pointsDialog.addEventListener('touchend',event=>{if(!pointsSwipe)return;if(pointsSwipe.active){if(event.cancelable)event.preventDefault();pointsClickUntil=Date.now()+700;finishPointsSwipe(pointsSwipe.distance>=Math.min(120,Math.max(80,pointsDialog.clientHeight*.25)));}else pointsSwipe=null;},{passive:false});
pointsDialog.addEventListener('touchcancel',()=>{if(pointsSwipe?.active)finishPointsSwipe();else pointsSwipe=null;});
pointsDialog.addEventListener('click',event=>{if(Date.now()<pointsClickUntil){event.preventDefault();event.stopImmediatePropagation();}},true);
$('coordinates-open').addEventListener('click',()=>{$('points-dialog').close();$('coordinates-input').value='';$('coordinates-error').textContent='';$('coordinates-dialog').showModal();});
$('coordinates-form').addEventListener('submit',event=>{
  event.preventDefault();
  try {
    const coordinates=parseCoordinates($('coordinates-input').value,2000-state.points.length);
    if(!Number.isSafeInteger(state.nextId+coordinates.length)||state.nextId+coordinates.length>=Number.MAX_SAFE_INTEGER)throw Error('地点番号の上限です。');
    const added=coordinates.map((p,index)=>({id:state.nextId+index,...p,name:'',radius:30,confirmed:false,number:null}));
    state.points.push(...added);state.nextId+=added.length;$('coordinates-dialog').close();view.cancelAnimations();
    const positions=added.map(p=>ol.proj.fromLonLat([p.lon,p.lat]));
    if(positions.length===1)view.animate({center:positions[0],zoom:18,duration:noMotion()});
    else {
      const bounds=$('map').getBoundingClientRect(),north=$('north').getBoundingClientRect(),locate=$('locate').getBoundingClientRect();
      view.fit(ol.extent.boundingExtent(positions),{padding:[north.bottom-bounds.top+12,bounds.right-locate.left+16,bounds.bottom-locate.top+16,24],maxZoom:18,duration:noMotion()});
    }
    persist();renderPoints();toast(`${added.length}地点を登録しました`);
  }catch(error){$('coordinates-error').textContent=error.message;}
});

let watchId=null, gpsGeneration=0, fix=null, motion=null, gpsError='', firstFix=true, recenterOnFix=false, activeTab='gps';
const entered=new Set();
function updateMarkerDistances() {
  const current=watchId!==null&&!gpsError&&usableFix(fix,state.prefs.accuracyLimit);
  for(const feature of pointsSource.getFeatures()){const position=ol.proj.toLonLat(feature.getGeometry().getCoordinates());feature.set('gpsDistance',current&&feature.get('used')!==false?distance(fix,{lon:position[0],lat:position[1]}):null);}
}
function drawFix() {
  updateMarkerDistances();gpsSource.clear(); if(!fix)return;
  const poor=!!gpsError||!usableFix(fix,state.prefs.accuracyLimit);
  const circle=new ol.Feature({geometry:ol.geom.Polygon.circular([fix.lon,fix.lat],fix.accuracy,64).transform('EPSG:4326','EPSG:3857'),poor});
  gpsSource.addFeatures([circle,new ol.Feature({geometry:new ol.geom.Point(ol.proj.fromLonLat([fix.lon,fix.lat])),dot:true})]);
  if(!poor&&motion&&usableFix(fix,Math.min(state.prefs.accuracyLimit,15))&&Date.now()-motion.time<=5000)gpsSource.addFeature(new ol.Feature({geometry:new ol.geom.Point(ol.proj.fromLonLat([fix.lon,fix.lat])),motion:true,heading:motion.heading,speed:motion.speed}));
}
function gpsUI() {
  const age=fix?Math.max(0,Math.floor((Date.now()-fix.time)/1000)):0;
  const stale=fix&&Date.now()-fix.time>20000;
  $('gps-status').textContent=watchId===null?(gpsError?'GPS取得失敗':'GPS停止中'):!fix?'測位中…':`GPS ±${Math.round(fix.accuracy)}m · ${age}秒前`;
  const warning=gpsError||(fix&&watchId!==null?(stale?'測位更新が停止しています。接近通知は停止中':fix.accuracy>state.prefs.accuracyLimit?`測位精度低下：±${Math.round(fix.accuracy)}m。接近通知は停止中`:''):'');
  $('gps-warning').textContent=warning;$('gps-warning').hidden=!warning;
  $('gps-retry').hidden=!gpsError&&!(watchId!==null&&stale);
}
function checkApproach() {
  if(watchId===null||activeTab!=='gps'||document.visibilityState!=='visible'||gpsError||!state.prefs.approach||!usableFix(fix,state.prefs.accuracyLimit)) {entered.clear();return;}
  const newly=[];
  for(const point of state.points) {
    if(point.confirmed||!pointUsed(point)){entered.delete(point.id);continue;}
    const metres=distance(fix,point);
    if(metres+fix.accuracy<=point.radius){if(!entered.has(point.id)){newly.push(displayNumber(point)??'未設定');entered.add(point.id);}}
    else if(metres-fix.accuracy>point.radius+10)entered.delete(point.id);
  }
  if(newly.length){try{navigator.vibrate?.([100,70,100]);}catch{}}
}
function fixCenter(zoom) {
  const size=map.getSize(),anchor=rotationPixel(),point=ol.proj.fromLonLat([fix.lon,fix.lat]),r=view.getRotation(),resolution=zoom===undefined?view.getResolution():view.getResolutionForZoom(zoom),dx=anchor[0]-size[0]/2,dy=anchor[1]-size[1]/2;
  return [point[0]-resolution*(Math.cos(r)*dx+Math.sin(r)*dy),point[1]-resolution*(Math.sin(r)*dx-Math.cos(r)*dy)];
}
function centerFix(zoom) {if(fix&&!adjustment&&!crosshairEditing&&!$('settings-dialog').open&&!pointsDialog.open){const center=fixCenter(zoom);if(measuring){view.cancelAnimations();if(zoom!==undefined)view.setZoom(zoom);view.setCenter(center);}else view.animate({center,...(zoom===undefined?{}:{zoom}),duration:noMotion()});}}
function followFix() {
  if(measuring&&measurementFollow&&fix&&!gpsError&&Date.now()-fix.time<=20000&&!view.getInteracting()&&!view.getAnimating()&&!adjustment&&!labelEditing&&!draft&&numbering===null&&usage===null&&!$('settings-dialog').open&&!pointsDialog.open)view.setCenter(fixCenter());
}
function receivePosition(position) {
  const {longitude:lon,latitude:lat,accuracy}=position.coords;
  if(!coordinate(lon,lat)||!Number.isFinite(accuracy)||accuracy<0||accuracy>1e7||!Number.isFinite(position.timestamp)){motion=null;gpsError='有効な測位情報を取得できません';drawFix();gpsUI();checkApproach();return;}
  fix={lon,lat,accuracy,altitude:position.coords.altitude,time:position.timestamp,speed:position.coords.speed,heading:position.coords.heading};motion=smoothMotion(motion,fix,state.prefs.accuracyLimit);gpsError='';drawFix();if(!adjustment&&!labelEditing&&!draft&&!$('settings-dialog').open&&!pointsDialog.open&&(firstFix||recenterOnFix)&&Date.now()-fix.time<=20000){const zoom=firstFix?18:undefined;firstFix=false;recenterOnFix=false;centerFix(zoom);}followFix();gpsUI();checkApproach();northDeclination();if(measuring)refreshTrueHeading();
}
function stopGPS() {const id=watchId;watchId=null;gpsGeneration++;if(id!==null)navigator.geolocation.clearWatch(id);fix=null;motion=null;gpsSource.clear();entered.clear();gpsError='';updateMarkerDistances();gpsUI();checkApproach();}
function startGPS() {
  if(document.visibilityState!=='visible'||watchId!==null)return;
  if(!navigator.geolocation){gpsError='この環境ではGPSを利用できません';gpsUI();return;}
  const generation=++gpsGeneration;gpsError='';
  const current=()=>generation===gpsGeneration&&document.visibilityState==='visible';
  try {watchId=navigator.geolocation.watchPosition(position=>{if(current())receivePosition(position);},error=>{if(!current())return;motion=null;gpsError=error.code===1?'位置情報が許可されていません。ブラウザ・端末の設定を確認してください':error.code===3?'測位がタイムアウトしました':'測位情報を取得できません';if(error.code===1){const id=watchId;watchId=null;gpsGeneration++;if(id!==null)navigator.geolocation.clearWatch(id);}drawFix();gpsUI();checkApproach();},{enableHighAccuracy:true,maximumAge:1000,timeout:15000});}
  catch {gpsError='測位を開始できません。位置情報の許可を確認してください';}
  gpsUI();requestWake();
}
$('locate').addEventListener('click',()=>{
  measurementFollow=true;
  if(watchId!==null){if(usableFix(fix,state.prefs.accuracyLimit))centerFix();else {recenterOnFix=true;toast('有効な測位更新を待っています');}return;}
  recenterOnFix=true;startGPS();
});
$('gps-retry').addEventListener('click',()=>{stopGPS();startGPS();});
setInterval(()=>{if(watchId!==null){gpsUI();drawFix();checkApproach();}},2000);

let wake=null, wakePending=false;
async function requestWake() {
  if(!state.prefs.wake||document.visibilityState!=='visible'||wake||wakePending)return;
  if(!navigator.wakeLock){$('wake-status').textContent='スリープ防止：この環境は未対応';return;}
  wakePending=true;
  try {const lock=await navigator.wakeLock.request('screen');if(!state.prefs.wake||document.visibilityState!=='visible'){await lock.release();return;}wake=lock;$('wake-status').textContent=state.prefs.wake?'スリープ防止：動作中':'スリープ防止：オフ';lock.addEventListener('release',()=>{if(wake===lock)wake=null;$('wake-status').textContent=state.prefs.wake?'スリープ防止：解除中（次の操作で再要求）':'スリープ防止：オフ';});}
  catch {$('wake-status').textContent='スリープ防止：許可されていないか利用できません';}finally{wakePending=false;}
}
document.addEventListener('pointerdown',requestWake,{passive:true});
document.addEventListener('visibilitychange',()=>{cancelHold();pointers.clear();endAdjustment(false);if(document.visibilityState==='visible'){startGPS();requestWake();drawFix();gpsUI();checkApproach();}else{stopGPS();wake?.release();}});
addEventListener('pagehide',()=>{persist();cancelHold();stopGPS();wake?.release();});
addEventListener('pageshow',startGPS);
const NORTH_CACHE_KEY=KEY+':north-cache';
let measuring=false,measurementGeneration=0,sensorAllowed=false,magneticHeading=null,sensorHeading=null,headingTime=0,sensorTime=0,sensorFrame=0,sensorPrevious=0,levelTilt=null,northKey='',northCorrection=null,northCache=null,northCachedKey='',northCachedCorrection=null,northProvisional=false;
try{northCache=JSON.parse(localStorage.getItem(NORTH_CACHE_KEY));if(cachedDeclination(northCache,Date.now(),state.prefs.accuracyLimit)===null)northCache=null;}catch{}
function northDeclination(){
  const now=Date.now(),day=new Date(now).toISOString().slice(0,10);northProvisional=false;
  if(watchId!==null&&!gpsError&&usableFix(fix,state.prefs.accuracyLimit)){
    const key=`${fix.lat},${fix.lon},${fix.altitude??0},${Math.floor(now/60000)},${state.prefs.accuracyLimit}`;
    if(key!==northKey){
      northKey=key;northCorrection=declinationAt(fix,new Date(now));
      if(northCorrection!==null){
        northCache={version:1,model:'WMM2025',lat:fix.lat,lon:fix.lon,altitude:Number.isFinite(fix.altitude)?fix.altitude:0,accuracy:fix.accuracy,time:fix.time,evaluatedAt:now,declination:northCorrection};northCachedKey='';
        try{localStorage.setItem(NORTH_CACHE_KEY,JSON.stringify(northCache));}catch{}
      }
    }
    return northCorrection;
  }
  if(northCache&&coordinate(northCache.lon,northCache.lat)&&now>=northCache.evaluatedAt&&now-northCache.evaluatedAt<=NORTH_CACHE_MAX_AGE&&(!fix||distance(fix,northCache)<=5000)){
    const key=day+':'+state.prefs.accuracyLimit;
    if(northCachedKey!==key){northCachedKey=key;northCachedCorrection=cachedDeclination(northCache,now,state.prefs.accuracyLimit);}
    if(northCachedCorrection!==null){northProvisional=true;return northCachedCorrection;}
  }
  return null;
}
function refreshTrueHeading(){
  // Always correct the original magnetic reading exactly once, never the displayed angle.
  sensorHeading=trueHeading(magneticHeading,northDeclination());
  if(sensorHeading===null){cancelAnimationFrame(sensorFrame);sensorFrame=0;compassUI();}
  else if(!sensorFrame&&headingTime&&performance.now()-headingTime<=1500){sensorPrevious=performance.now();sensorFrame=requestAnimationFrame(rotateWithCompass);}
}
const manualRotationConstraint=view.getConstraints().rotation;
view.getConstraints().rotation=(angle,moving)=>manualRotationConstraint(angle,moving||measuring&&sensorHeading!==null);
function compassUI(heading=null) {
  $('compass-reading').classList.toggle('unavailable',heading===null);
  if(heading===null){$('compass-reading').textContent=magneticHeading===null?'方位未取得':'補正待ち';$('compass-secondary').textContent='— mil';$('compass-labels').replaceChildren();return;}
  const degrees=((heading*180/Math.PI)%360+360)%360,rounded=Math.round(degrees)%360;
  $('compass-reading').textContent=`${String(rounded).padStart(3,'0')}°`;
  $('compass-secondary').textContent=`${String(Math.round(degrees/360*6400)%6400).padStart(4,'0')} mil　真北${northProvisional?'（暫定）':''} ${['N','NE','E','SE','S','SW','W','NW'][Math.round(degrees/45)%8]}`;
  const base=Math.floor(degrees/15)*15;
  $('compass-labels').innerHTML=Array.from({length:7},(_,i)=>{const d=base+(i-3)*15,x=150+(d-degrees)*10/3;return `<path d="M${x} 3v20" stroke="#e4eee7"/><text x="${x}" y="40">${(d%360+360)%360}</text>`;}).join('');
}
let levelMode='dual';
function levelUI() {
  $('level-zero').setAttribute('aria-pressed',String(state.levelCalibrated));
  $('level-reset').setAttribute('aria-pressed',String(!state.levelCalibrated));
  $('level-bubble').hidden=!levelTilt;$('level-zero').disabled=!levelTilt;
  $('level-axis-bubble').hidden=!levelTilt;
  if(!levelTilt){$('level-pitch').textContent='—';$('level-roll').textContent='—';$('level-pitch-state').textContent='';$('level-roll-state').textContent='';$('level-reading').textContent='傾き未取得';return;}
  const roll=levelTilt.roll-state.levelZero.roll,pitch=levelTilt.pitch-state.levelZero.pitch,limit=$('level-bubble').parentElement.clientWidth/2-17;
  let x=-roll/15*limit,y=-pitch/15*limit;const radius=Math.hypot(x,y);if(radius>limit){x*=limit/radius;y*=limit/radius;}
  const reading=(id,value,positive,negative)=>{
    const number=$(id),status=$(id+'-state'),angle=Math.abs(value).toFixed(1);
    number.textContent=angle+'°';number.style.fontSize='';
    if(number.scrollWidth>number.clientWidth)number.style.fontSize=`${parseFloat(getComputedStyle(number).fontSize)*number.clientWidth/number.scrollWidth}px`;
    status.innerHTML=angle==='0.0'?'水平':`<span class="high">${value>0?positive:negative} 高</span><span class="low">${value>0?negative:positive} 低</span>`;
  };
  $('level-bubble').style.transform=`translate(${x}px,${y}px)`;reading('level-pitch',pitch,'前','後');reading('level-roll',roll,'左','右');$('level-reading').textContent='';
  const bar=$('level-axis'),axisLimit=(levelMode==='pitch'?bar.clientHeight:bar.clientWidth)/2-17;
  const offset=Math.max(-axisLimit,Math.min(axisLimit,-(levelMode==='pitch'?pitch:roll)/15*axisLimit));
  $('level-axis-bubble').style.transform=levelMode==='pitch'?`translateY(${offset}px)`:`translateX(${offset}px)`;
}
$('level-mode').addEventListener('click',()=>{
  const modes=['dual','pitch','roll'];levelMode=modes[(modes.indexOf(levelMode)+1)%modes.length];
  document.querySelector('.level-card').dataset.mode=levelMode;
  $('level-mode').textContent={dual:'2軸',pitch:'前後固定',roll:'左右固定'}[levelMode];
  levelUI();
});
$('level-zero').addEventListener('click',()=>{if(levelTilt){state.levelZero={roll:levelTilt.roll,pitch:levelTilt.pitch};state.levelCalibrated=true;persist();levelUI();}});
$('level-reset').addEventListener('click',()=>{state.levelZero={roll:0,pitch:0};state.levelCalibrated=false;persist();levelUI();});
function rotateWithCompass(now) {
  sensorFrame=0;
  sensorHeading=trueHeading(magneticHeading,northDeclination());
  if(sensorHeading===null){compassUI();return;}
  if(!measuring||sensorHeading===null||document.visibilityState!=='visible'||now-headingTime>1500||view.getInteracting()||view.getAnimating()||adjustment||numbering!==null||usage!==null||labelEditing||draft||$('settings-dialog').open||pointsDialog.open)return;
  const turn=Math.atan2(Math.sin(sensorHeading+view.getRotation()),Math.cos(sensorHeading+view.getRotation())),weight=1-Math.exp(-Math.min(64,now-sensorPrevious||16)/250);sensorPrevious=now;
  if(Math.abs(turn)>Math.PI/3600){view.adjustRotation(-turn*weight);followFix();sensorFrame=requestAnimationFrame(rotateWithCompass);}
  compassUI(-view.getRotation());
}
function orientationChanged(event) {
  if(!measuring||document.visibilityState!=='visible')return;
  const reading=compassReading(event,screen.orientation?.angle??window.orientation??0);sensorTime=performance.now();
  if(reading.heading!==null||Number.isFinite(event.webkitCompassHeading)||event.absolute===true&&Number.isFinite(event.alpha)){
    magneticHeading=reading.heading;headingTime=magneticHeading===null?0:sensorTime;refreshTrueHeading();
  }
  if(reading.roll===null){levelTilt=null;levelUI();return;}
  levelTilt=levelTilt?{roll:levelTilt.roll+(reading.roll-levelTilt.roll)*.2,pitch:levelTilt.pitch+(reading.pitch-levelTilt.pitch)*.2}:reading;
  levelUI();
}
function stopOrientation() {
  removeEventListener('deviceorientation',orientationChanged);removeEventListener('deviceorientationabsolute',orientationChanged);cancelAnimationFrame(sensorFrame);sensorFrame=0;
}
function listenOrientation() {
  stopOrientation();
  if(measuring&&sensorAllowed&&document.visibilityState==='visible'){addEventListener('deviceorientation',orientationChanged);addEventListener('deviceorientationabsolute',orientationChanged);}
}
function resumeOrientation() {
  if(!measuring||!sensorAllowed||document.visibilityState!=='visible')return;
  magneticHeading=null;sensorHeading=null;headingTime=0;compassUI();listenOrientation();
}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')resumeOrientation();else stopOrientation();});
addEventListener('pagehide',stopOrientation);addEventListener('pageshow',resumeOrientation);
$('measure-open').addEventListener('click',async()=>{
  measuring=!measuring;const generation=++measurementGeneration;$('measure-overlay').hidden=!measuring;crosshairLayer.changed();$('measure-open').setAttribute('aria-pressed',String(measuring));
  sensorAllowed=false;magneticHeading=null;sensorHeading=null;headingTime=0;sensorTime=0;levelTilt=null;stopOrientation();
  if(!measuring)return;
  startGPS();
  compassUI();levelUI();
  try{if(typeof DeviceOrientationEvent!=='undefined'&&typeof DeviceOrientationEvent.requestPermission==='function'&&await DeviceOrientationEvent.requestPermission(true)!=='granted')return;}catch{return;}
  if(!measuring||generation!==measurementGeneration)return;
  sensorAllowed=true;listenOrientation();
});
setInterval(()=>{if(!measuring)return;const now=performance.now();if(headingTime&&now-headingTime>1500){magneticHeading=null;sensorHeading=null;headingTime=0;cancelAnimationFrame(sensorFrame);sensorFrame=0;compassUI();}else if(headingTime)refreshTrueHeading();if(sensorTime&&now-sensorTime>1500){levelTilt=null;levelUI();}},500);
new ResizeObserver(()=>{map.updateSize();measurementLayout();}).observe($('gps-panel'));
new ResizeObserver(levelUI).observe(document.querySelector('.level-card'));

function settingsUI() { $('theme').value=state.prefs.theme;$('accuracy-limit').value=state.prefs.accuracyLimit;$('wake-enabled').checked=state.prefs.wake;$('settings-error').textContent='';$('wake-status').textContent=wake?'スリープ防止：動作中':!state.prefs.wake?'スリープ防止：オフ':!navigator.wakeLock?'スリープ防止：この環境は未対応':'スリープ防止：次の操作で要求';gpsUI(); }
let settingsInteractions=[];
$('settings-open').addEventListener('click',event=>{event.preventDefault();event.stopPropagation();if($('settings-dialog').open)return;settingsUI();view.cancelAnimations();settingsInteractions=map.getInteractions().getArray().filter(i=>i.getActive());for(const interaction of settingsInteractions)interaction.setActive(false);$('settings-dialog').showModal();$('settings-title').focus({preventScroll:true});});
$('settings-dialog').addEventListener('close',()=>{for(const interaction of settingsInteractions)interaction.setActive(true);settingsInteractions=[];});
$('theme').addEventListener('change',()=>{state.prefs.theme=$('theme').value;theme();persist();});
$('accuracy-limit').addEventListener('change',()=>{const value=Number($('accuracy-limit').value);if(!Number.isInteger(value)||value<5||value>100){$('accuracy-limit').value=state.prefs.accuracyLimit;return;}state.prefs.accuracyLimit=value;persist();drawFix();gpsUI();checkApproach();});
$('wake-enabled').addEventListener('change',()=>{state.prefs.wake=$('wake-enabled').checked;if(state.prefs.wake)requestWake();else{wake?.release();$('wake-status').textContent='スリープ防止：オフ';}persist();});
$('backup').addEventListener('click',()=>{
  captureView();const blob=new Blob([damaged??JSON.stringify(state,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`gps-tool-${new Date().toISOString().slice(0,10)}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
});
$('restore').addEventListener('click',()=>$('restore-file').click());
$('restore-file').addEventListener('change',async()=>{
  const file=$('restore-file').files[0];if(!file)return;
  try {
    if(file.size>2*1024*1024)throw Error('ファイルは2MB以下にしてください。');
    const restored=normalize(JSON.parse(await file.text()));
    if(!confirm(`現在の内容をバックアップの${restored.points.length}地点と地図設定で置き換えますか？`))return;
    clearTimeout(saveTimer);localStorage.setItem(KEY,JSON.stringify(restored));state=restored;damaged=null;storageBlocked=false;entered.clear();$('storage-warning').hidden=true;
    view.cancelAnimations();view.setCenter(ol.proj.fromLonLat(state.view.center));view.setZoom(state.view.zoom);view.setRotation(state.view.rotation);$('tile-warning').hidden=true;theme();renderPoints();drawFix();gpsUI();levelUI();
    if(!state.prefs.wake)wake?.release();else requestWake();$('settings-dialog').close();toast('バックアップを復元しました');
  }catch(error){$('settings-error').textContent=error instanceof SyntaxError?'JSON形式のバックアップを選択してください。':error.message;}
  finally{$('restore-file').value='';}
});
renderPoints();measurementLayout();startGPS();
if('serviceWorker' in navigator){const controlled=!!navigator.serviceWorker.controller;navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>toast('オフライン用の保存を完了できませんでした'));navigator.serviceWorker.addEventListener('controllerchange',()=>{if(controlled)location.reload();});}
