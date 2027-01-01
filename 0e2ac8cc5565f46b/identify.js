/* Identification uses only dimensions already present in the supplied tables. */
(function(root){
'use strict';
const D=typeof module!=='undefined'?require('./data.js'):root.FastenerData;
const kinds={
 bolt:{name:'ボルト・ナット'},
 tube:{name:'配管継手',title:'管外径を測る',measure:'管外径',guide:'管の外側から反対側の外側までを測定します。継手本体やナットの外径ではありません。材質・継手の適用条件は検索先で確認してください。'},
 hose:{name:'ホース継手',title:'接続部の雄ねじを測る',measure:'接続部の雄ねじ外径',pitch:true,size:true,guide:'接続部の雄ねじの山頂間外径とピッチを優先して照合します。ホース側が雌ねじなら接続相手の雄ねじを対象にし、穴径・ナット幅・シール面は測りません。測れない場合のみ補助入力を使用します。ねじ寸法未登録の照合保留行は推定しません。'},
 jam:{name:'Oリング付き継手',title:'ねじ外径・ピッチを測る',measure:'ねじ外径',pitch:true,guide:'ねじ山の頂点同士の外径とピッチを確認します。Oリング径ではありません。鋼製・ストレートねじ・Oリングボス等の適用条件は寸法と別に確認してください。'},
 pitot:{name:'ナイロン継手',title:'管外径・ねじ寸法を確認',measure:'管外径',thread:true,pitch:true,guide:'接続する管の外径と、継手のねじ外径・ピッチをそれぞれ確認します。掲載された指定ナイロン継手に限る候補であり、材質や部品の適合を寸法だけで確定できません。'},
 plug:{name:'管用ねじプラグ',title:'実測外径・TPI・NPT規格を確認',measure:'第4〜5完全ねじ山の実測外径',pitch:true,spec:true,guide:'実測外径とTPIから候補を絞り込みます。11.5 TPIにも対応。外径は参考値であり、呼び径・検査公差ではありません。刻印・図面とNPT規格・テーパーの照合は必須です。Rev.30有効ページ・表2-11の掲載行のみ表示します。'},
 gasket:{name:'圧潰式ガスケット',title:'対応ねじのピッチを確認',pitch:true,guide:'ガスケットを取り付ける部品のねじ山数またはピッチを確認します。ガスケットの径や厚さではありません。検索先は材質別の締付角度であり、トルク値ではありません。'},
 lock:{name:'再使用ナット',title:'対応ボルトの外径・ピッチを測る',measure:'対応ボルトのねじ外径',pitch:true,guide:'ナット内径ではなく、対応するボルトのねじ外径とピッチを確認します。AN行はAN規格の適用も資料で確認してください。Rev.30有効ページ・表2-13の着座トルクと回転抵抗の最小／最大を区別して表示します。'}
};
const fraction=s=>{const m=String(s).match(/\d+(?:\/\d+)?/);if(!m)return null;const [a,b=1]=m[0].split('/').map(Number);return a/b;};
function diameter(kind,row){const inches=fraction(kind==='pitot'?row.id:row.label.split('／')[1]);return inches===null?null:inches*25.4;}
function thread(kind,row){const id=kind==='hose'?row.label.split('／')[2]?.trim():kind==='jam'||kind==='pitot'?row.label.split('／')[1]?.trim():row.threadId||row.id;return D.threads.find(t=>t.id===id)||null;}
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&a>0&&Math.abs(a-b)<=D.DIA_WINDOW+1e-9;
const pitchMatches=(tpi,input)=>tpi&&Number.isFinite(input.pitch)&&input.pitch>0&&(input.mode==='mm'?Math.abs(25.4/tpi-input.pitch)<=D.PITCH_WINDOW+1e-9:Number.isInteger(input.pitch)&&input.pitch===tpi);
function matches(kind,input){
 const config=kinds[kind];if(!config||kind==='bolt')return [];
 return D.tables[kind].rows.filter(row=>{
  if(config.spec)return near(input.mm,row.referenceMM)&&input.mode!=='mm'&&input.pitch===row.tpi&&input.standard==='NPT'&&input.taper==='confirmed';
  if(kind==='hose'){
   const primary=[input.mm,input.pitch].some(v=>v!==undefined&&!Number.isNaN(v));
   if(primary){const t=thread(kind,row);if(!t||!near(input.mm,t.mm)||!pitchMatches(t.tpi,input))return false;}
   else if(!Number.isFinite(input.hoseMM)&&!input.size)return false;
   if(input.hoseMM!==undefined&&!Number.isNaN(input.hoseMM)&&!near(input.hoseMM,diameter(kind,row)))return false;
   return !input.size||input.size===row.id;
  }
  if(config.measure){if(kind==='jam'||kind==='lock'){const t=thread(kind,row);if(!t||!near(input.mm,t.mm))return false;}
   else if(!near(input.mm,diameter(kind,row)))return false;}
  if(config.thread){const t=thread(kind,row);if(!t||!near(input.threadMM,t.mm))return false;}
  if(config.pitch&&!pitchMatches(kind==='gasket'?Number(row.id):thread(kind,row)?.tpi,input))return false;
  return true;
 });
}
// Independently drawn side/end views. Part photographs and measurement references: REFERENCES.md.
const text=(s,x,y,active=false,size=12)=>`<text x="${x}" y="${y}" text-anchor="middle" fill="var(--${active?'accent':'muted'})" font-size="${size}" font-weight="700">${s}</text>`;
const green=s=>`<g fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">${s}</g>`;
const vertical=(x,a,b)=>green(`<path d="M${x} ${a}V${b}M${x-5} ${a+8}l5-8 5 8M${x-5} ${b-8}l5 8 5-8"/>`);
const horizontal=(a,b,y)=>green(`<path d="M${a} ${y}H${b}M${a+7} ${y-5}l-7 5 7 5M${b-7} ${y-5}l7 5-7 5"/>`);
// Shared primitives are surface finishes, hexagonal faces and thread texture, never a shared bolt body.
const finishes={gold:['#e7dca4','#b4a162','#6c6243','#554e33'],blue:['#7ba7ce','#285b91','#17334e','#102a41'],steel:['#e4e9ec','#a0aeb5','#626f78','#45535d'],nylon:['#fffde9','#e4e1c6','#b7b69c','#7d7f6c'],copper:['#f3c3a1','#b97750','#704d3c','#624231']};
const skin=(d,m='steel',attr='')=>`<path ${attr} d="${d}" fill="url(#${m}-cyl)" stroke="${finishes[m][3]}" stroke-width="1.2" stroke-linejoin="round"/>`;
const line=(d,m='steel',dash=false)=>`<path d="${d}" fill="none" stroke="${finishes[m][3]}" stroke-width="1.1"${dash?' stroke-dasharray="4 3"':''}/>`;
function hexFaces(x,y,w,h,m){
 const [light,mid,dark,edge]=finishes[m],c=Math.min(5,w/5),a=y+h*.25,b=y+h*.75;
 return `<g data-hex-faces="" stroke="${edge}" stroke-width="1" stroke-linejoin="round"><path d="M${x} ${y+c}l${c}-${c}h${w-2*c}l${c} ${c}V${a}H${x}Z" fill="${light}"/><path d="M${x} ${a}h${w}V${b}H${x}Z" fill="${mid}"/><path d="M${x} ${b}h${w}V${y+h-c}l-${c} ${c}H${x+c}l-${c}-${c}Z" fill="${dark}"/><path d="M${x+c} ${y}V${y+h}m${w-2*c}-${h}V${y+h}" opacity=".3"/></g>`;
}
function endHex(x,y,r,m,hole=0){
 const [light,mid,dark,edge]=finishes[m],pts=Array.from({length:6},(_,i)=>{const a=(i*60-30)*Math.PI/180;return[x+r*Math.cos(a),y+r*Math.sin(a)];}),p=pts.map(v=>v.join(',')).join(' ');
 const inner=pts.map(([a,b])=>[x+(a-x)*.87,y+(b-y)*.87]);
 return `<g data-end-view="" stroke="${edge}" stroke-width="1.1"><polygon points="${p}" fill="${dark}"/><path d="M${pts[3]}L${pts[4]}L${pts[5]}L${inner[5]}L${inner[4]}L${inner[3]}Z" fill="${light}"/><polygon points="${inner.map(v=>v.join(',')).join(' ')}" fill="${mid}"/>${hole?`<circle cx="${x}" cy="${y}" r="${hole+3}" fill="${dark}"/><circle cx="${x}" cy="${y}" r="${hole}" fill="var(--field)"/>`:''}</g>`;
}
const bore=(x,y,r,m)=>`<g data-bore="" stroke="${finishes[m][3]}" stroke-width="1.2"><circle cx="${x}" cy="${y}" r="${r}" fill="url(#${m}-cyl)"/><circle cx="${x}" cy="${y}" r="${r*.62}" fill="var(--field)"/></g>`;
function threadSurface(points,m,attr='data-thread-profile=""'){
 const d=points.map(([x,a],i)=>`${i?'L':'M'}${x} ${a}`).join('')+points.slice().reverse().map(([x,,b])=>`L${x} ${b}`).join('')+'Z';
 const grooves=points.slice(1,-1).filter((p,i)=>i%4===1).map(([x,a,b])=>`M${x} ${a+2}l3 ${b-a-4}`).join('');
 return skin(d,m,attr)+`<path d="${grooves}" fill="none" stroke="${finishes[m][3]}" stroke-width=".8" opacity=".5"/>`;
}
function parallelThreads(a,b,top,bottom,p,depth){
 const points=[[a,top+depth,bottom-depth],[a+3,top+depth,bottom-depth]];
 for(let x=a+p;x<b-p;x+=p)for(const [dx,d]of [[0,0],[2,0],[p/2,depth],[p-2,depth]])points.push([x+dx,top+d,bottom-d]);
 points.push([b-3,top+depth,bottom-depth],[b+3,top+depth+3,bottom-depth-3]);return points;
}
const diameterMark=(x,top,bottom)=>`<g data-diameter-at="${x}" data-top="${top}" data-bottom="${bottom}" aria-label="完全ねじ山の山頂間外径">${vertical(x,top,bottom)}</g>`;
function svg(body,label,height=240,id='bolt'){
 const mats=[...new Set([...body.matchAll(/url\(#([a-z]+)-cyl\)/g)].map(m=>m[1]))];
 const defs=mats.map(m=>{const [light,mid,dark]=finishes[m];return `<linearGradient id="${id}-${m}-cyl" x2="0" y2="1"><stop stop-color="${mid}"/><stop offset=".27" stop-color="${light}"/><stop offset=".6" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient>`;}).join('');
 return `<svg class="diagram" data-part-drawing="${id}" viewBox="0 0 360 ${height}" role="img" aria-label="${label}"><defs>${defs}</defs>${body.replaceAll('url(#',`url(#${id}-`)}</svg>`;
}
function pitchDiagram(kind='bolt'){
 const m=({bolt:'gold',hose:'blue',jam:'steel',pitot:'nylon',gasket:'steel',lock:'gold'})[kind]||'steel',p=({bolt:48,hose:44,jam:46,pitot:52,gasket:40,lock:42})[kind]||48;
 const top=78,start=28,depth=(p-16)*Math.sqrt(3)/2,points=[];
 for(let x=start;x<310-p;x+=p)points.push([x,top,140],[x+8,top,140],[x+p/2,top+depth,140],[x+p/2+8,top+depth,140]);
 const a=start+p+4,b=a+p,profile=points.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join('')+`L${points.at(-1)[0]} 140H${start}Z`;
 return svg(skin(profile,m,'data-pitch-profile=""')+green(`<path d="M${a} ${top}V35M${b} ${top}V35"/>`)+horizontal(a,b,36)+text('隣り合う山頂間＝1ピッチ',180,168,true,14),'ねじ山の側面拡大図。隣り合う山頂間のピッチ',184,'pitch-'+kind);
}
function plugGuide(){
 // Drawing coordinates only: equal X/Y scale, 1:16 diameter taper (1:32 per side).
 const top=x=>80+(x-100)/32,bottom=x=>232-top(x),depth=8*Math.sqrt(3),points=[[100,depth]];
 for(let i=0;i<8;i++){const x=112+24*i;points.push([x-10,depth],[x-2,0],[x+2,0],[x+10,depth],[x+14,depth]);}points.push([302,4],[304,4]);
 const profile=points.map(([x,d])=>[x,top(x)+d,bottom(x)-d]);profile.push([316,104,128]);
 // AN913 photographed example: square drive and transverse safety-wire hole.
 const part=skin('M35 96l4-4h38l4 4v40l-4 4H39l-4-4Z','blue','data-square-drive=""')+`<path d="M39 92h38l4 4v9H35v-9Z" fill="${finishes.blue[0]}"/>`+line('M35 128h46','blue')+`<circle data-wire-hole="" cx="57" cy="116" r="4" fill="var(--field)" stroke="${finishes.blue[3]}"/>`+skin('M81 98h19v36H81Z','blue')+threadSurface(profile,'blue','data-plug-profile=""');
 const mark=n=>{const x=304-24*n;return `<g data-full-thread="${n}" aria-label="先端から${n}番目の完全ねじ山の外径">${vertical(x,top(x),bottom(x))}</g>`;};
 const footer=text('頭部・面取り・不完全山は対象外',180,199,false,11);
 const counts=Array.from({length:8},(_,i)=>text(String(i+1),280-24*i,177,i===3||i===4,12)).join('');
 const compare=part+[8,4,1].map(n=>mark(n)+text(n===8?'最後':n+'番目',304-24*n,49,true,13)).join('')+text('頭部側 ← 完全ねじ山を先端から数える',180,179,false,12)+footer;
 const measure=part+mark(4)+mark(5)+text('4番目 または 5番目の外径（mm）',180,43,true,14)+counts+footer;
 const pitchPoints=[];for(let x=24;x<312;x+=48)pitchPoints.push([x,0],[x+8,0],[x+24,16*Math.sqrt(3)],[x+32,16*Math.sqrt(3)]);pitchPoints.push([312,0]);
 const pitch=skin(`${pitchPoints.map(([x,d],i)=>`${i?'L':'M'}${x} ${78+(x-24)/32+d}`).join('')}V145H24Z`,'blue')+green('<path d="M124 81.125V36M172 82.625V36"/>')+horizontal(124,172,37)+text('1ピッチ',148,25,true,14)+text('山数をTPI（山／インチ）で確認',180,179,true,13);
 const verify=part+bore(48,40,17,'blue')+mark(4)+text('実測外径（mm）＋ TPI',200,43,true,14)+text('≠ 呼び径',180,179,true,15)+footer;
 const steps=[['① 外径を比較',compare,'先端側から1番目・4番目・最後の完全ねじ山の外径を比較します。面取り・不完全ねじ山は数えません。'],['② 外径を測定（mm）',measure,'4番目または5番目の完全ねじ山の山頂間外径を、どちらか一方で測定します。'],['③ ピッチ（TPI）を確認',pitch,'ねじ山に一致するピッチを照合し、TPIを確認します。図の山数は実物のTPIを表しません。'],['④ 呼び径・NPT規格を照合',verify,'実測外径・TPI・テーパーを資料と照合し、下の欄で呼び径とNPT規格を確認します。実測外径を呼び径として扱いません。']];
 return steps.map(([title,body,note],i)=>`<div class="plug-step" data-plug-step="${i+1}"><h3>${title}</h3>${svg(body,title+'。NPTテーパー形状の例',210,'plug-'+(i+1))}<p class="hint">${note}</p></div>`).join('');
}
function diagram(kind){
 if(kind==='plug')return plugGuide();
 let body='',caption='',other='';
 if(kind==='bolt'){
  body=endHex(49,41,25,'gold')+text('頭部の端面',49,80,false,10)+hexFaces(24,99,31,66,'gold')+skin('M55 110h7v44h-7Z','gold','data-bearing-face=""')+skin('M62 115q0-3 5-3h124l7 4v32l-7 4H67q-5 0-5-3Z','gold')+threadSurface(parallelThreads(198,316,112,152,10,4.3),'gold')+diameterMark(249,112,152);
  caption='完全ねじ山の外径';other='頭部・軸部は対象外';
 }else if(kind==='tube'){
  body=bore(49,41,24,'steel')+text('管の端面',49,80,false,10)+hexFaces(27,110,61,53,'steel')+skin('M88 117h27v39H88Z')+hexFaces(115,98,59,77,'blue')+skin('M174 112h9v49h-9Z','blue')+skin('M183 121H330v31H183Z','steel','data-tube-od=""')+line('M183 126H330','steel')+vertical(266,121,152);
  caption='管外径';other='継手本体・穴径・肉厚は対象外';
 }else if(kind==='hose'){
  body=endHex(49,41,26,'blue',16)+`<circle cx="49" cy="41" r="20" fill="none" stroke="${finishes.blue[0]}" stroke-width="2"/>`+text('雌接続の開口',49,80,false,10)+skin('M15 119h31v32H15Z')+hexFaces(46,105,62,61,'blue')+skin('M108 112h10v47h-10Z','blue','data-female-swivel=""')+line('M87 122h31m-31 27h31','blue',true)+line('M128 135h33','steel',true)+hexFaces(174,106,42,59,'blue')+skin('M216 117h8v36h-8Z','blue')+threadSurface(parallelThreads(224,299,113,157,10,4.3),'blue')+skin('M302 117l20 15v6l-20 15Z','blue','data-seal-face=""')+line('M174 132H322m-148 6H322','blue',true)+diameterMark(265,113,157)+text('雌スイベル',77,97,false,10)+text('接続相手の雄側',267,97,false,10);
  caption='雄ねじの山頂間外径';other='ホース径・六角部・シール面は対象外';
 }else if(kind==='jam'){
  body=bore(49,41,24,'steel')+text('継手の端面',49,80,false,10)+skin('M17 132l18-13v34l-18-13Z')+threadSurface(parallelThreads(35,98,119,153,9,3.6),'steel','data-flare-thread=""')+hexFaces(106,98,51,77,'steel')+skin('M157 117h30v39h-30Z')+`<rect data-o-ring="" x="174" y="112" width="8" height="49" rx="4" fill="#323d39" stroke="#9daaa2" stroke-width="1.3"/>`+threadSurface(parallelThreads(188,313,116,156,10,4.3),'steel')+line('M19 132H316m-297 8H316','steel',true)+diameterMark(239,116,156)+text('Oリング',164,79,false,11)+line('M164 84l13 28');
  caption='ボス側ねじの外径';other='Oリング・六角部は対象外';
 }else if(kind==='pitot'){
  // The measured 7/16-20 thread is under the tube nut, not the smaller pipe end.
  body=bore(49,41,24,'nylon')+text('ナットの開口',49,80,false,10)+skin('M15 130h45v18H15Z')+hexFaces(60,110,48,58,'nylon')+skin('M108 119h7v40h-7Z','nylon')+line('M115 130h43m-43 18h43','steel',true)+threadSurface(parallelThreads(150,214,118,158,8,3.5),'nylon')+skin('M217 123h9v30h-9Z','nylon')+hexFaces(226,106,40,70,'nylon')+skin('M266 125h10v28h-10Z','nylon')+threadSurface([[276,126,152],[280,123,155],[282,123,155],[286,127,151],[290,127,151],[294,124,154],[296,124,154],[300,128,150],[304,128,150],[308,125,153],[310,125,153],[314,129,149],[320,129,149],[326,132,146]],'nylon','data-pipe-end=""')+line('M150 133H326m-176 11H326','nylon',true)+vertical(31,130,148)+diameterMark(183,118,158)+text('管外径',31,104,true,11)+text('管側ナットを外す',136,92,false,10)+text('配管側',301,107,false,10);
  caption='ナット側のねじ外径';other='六角部・配管側のねじは対象外';
 }else if(kind==='gasket'){
  body=`<g data-gasket-ring="" stroke="${finishes.copper[3]}"><circle cx="49" cy="41" r="23" fill="url(#copper-cyl)"/><circle cx="49" cy="41" r="16" fill="var(--field)"/><circle cx="49" cy="41" r="21" fill="none" stroke="${finishes.copper[0]}"/><circle cx="49" cy="41" r="17.5" fill="none"/></g>`+text('ガスケット正面',49,80,false,10)+skin('M41 113q-5 0-5 6v42q0 6 5 6h4q5 0 5-6v-42q0-6-5-6Z','copper')+line('M43 116v48','copper')+text('側面',44,187,false,10)+hexFaces(143,112,44,57,'steel')+skin('M187 118h10v45h-10Z')+skin('M197 126h9v29h-9Z')+threadSurface(parallelThreads(206,325,124,156,10,4.3),'steel','data-sealing-part=""')+green('<path d="M247 124V96M257 124V96"/>')+horizontal(247,257,97)+text('対応部品',242,187,false,10);
  caption='対応ねじの1ピッチ';other='ガスケット径・厚さは対象外';
 }else if(kind==='lock'){
  body=endHex(49,41,26,'gold',12)+`<circle cx="49" cy="41" r="15" fill="none" stroke="#557b66" stroke-width="4"/>`+text('ナットの端面',49,80,false,10)+hexFaces(32,112,43,54,'gold')+skin('M75 120q7-5 17 0v38q-10 5-17 0Z','gold','data-nut=""')+line('M32 130h60m-60 18h60','gold',true)+text('緩み止め部の一例',100,94,false,10)+line('M99 99l-12 20','gold')+hexFaces(151,112,23,53,'gold')+skin('M174 121h7v35h-7Z','gold')+skin('M181 126h40v24h-40Z','gold')+threadSurface(parallelThreads(221,325,126,150,8,3.5),'gold')+diameterMark(254,126,150);
  caption='対応ボルトのねじ外径';other='対応ボルトを測定・ナットは対象外';
 }
 body+=text(caption,236,30,true,14)+text('側面図',236,52,false,10)+text(other,180,208,false,11)+text(kind==='tube'||kind==='gasket'?'形状例・縮尺なし':'面取り・不完全ねじ山は対象外／形状例・縮尺なし',180,230,false,10);
 return svg(body,kinds[kind].title||'ボルトのねじ山頂間外径',240,kind)+(['hose','jam','pitot','lock','gasket'].includes(kind)?pitchDiagram(kind):'');
}
const api={kinds,matches,diagram,pitchDiagram};if(typeof module!=='undefined')module.exports=api;else root.FastenerGuide=api;
})(typeof globalThis!=='undefined'?globalThis:this);
