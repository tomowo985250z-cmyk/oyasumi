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
 plug:{name:'管用ねじプラグ',title:'実測外径・TPI・NPT規格を確認',measure:'第4〜5完全ねじ山の実測外径',pitch:true,spec:true,guide:'実測外径とTPIから候補を絞り込みます。11.5 TPIにも対応。外径は参考値であり、呼び径・検査公差ではありません。刻印・図面とNPT規格・テーパーの照合は必須です。掲載範囲のみ表示します。'},
 gasket:{name:'圧潰式ガスケット',title:'対応ねじのピッチを確認',pitch:true,guide:'ガスケットを取り付ける部品のねじ山数またはピッチを確認します。ガスケットの径や厚さではありません。検索先は材質別の締付角度であり、トルク値ではありません。'},
 lock:{name:'再使用ナット',title:'対応ボルトの外径・ピッチを測る',measure:'対応ボルトのねじ外径',pitch:true,guide:'ナット内径ではなく、対応するボルトのねじ外径とピッチを確認します。AN行はAN規格の適用も資料で確認してください。着座トルクと回転抵抗の最小／最大を区別して表示します。'}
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
// Original, unscaled SVGs; verification references are retained in _internal/REFERENCES.md.
const text=(s,x,y,active=false,size=12)=>`<text x="${x}" y="${y}" text-anchor="middle" fill="var(--${active?'accent':'muted'})" font-size="${size}" font-weight="700">${s}</text>`;
const metal=s=>`<g fill="var(--metal)" stroke="var(--metal-line)" stroke-width="1.6" stroke-linejoin="round">${s}</g>`;
const green=s=>`<g fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">${s}</g>`;
const vertical=(x,a,b)=>green(`<path d="M${x} ${a}V${b}M${x-5} ${a+8}l5-8 5 8M${x-5} ${b-8}l5 8 5-8"/>`);
const horizontal=(a,b,y)=>green(`<path d="M${a} ${y}H${b}M${a+7} ${y-5}l-7 5 7 5M${b-7} ${y-5}l7 5-7 5"/>`);
const hex=(a,b)=>`<path d="M${a} 76l10-12H${b-10}l10 12v80l-10 12H${a+10}l-10-12Z"/><path d="M${a+10} 64v104" fill="none" opacity=".45"/>`;
function screw(a=180,b=300,taper=0){const points=[];for(let x=a;x<b;x+=12)for(const [offset,depth]of [[0,0],[3,0],[6,6],[9,6]])points.push([x+offset,depth+(x+offset-a)*taper/(b-a)]);points.push([b,taper]);return metal(`<path d="${points.map(([x,d],i)=>`${i?'L':'M'}${x} ${80+d}`).join('')}${points.reverse().map(([x,d])=>`L${x} ${152-d}`).join('')}Z"/>`);}
const diameterMark=(from=288,x=334,top=80,bottom=152)=>green(`<path d="M${from} ${top}H${x+7}M${from} ${bottom}H${x+7}"/>`)+vertical(x,top,bottom);
const svg=(body,label,height=210)=>`<svg class="diagram" viewBox="0 0 360 ${height}" role="img" aria-label="${label}">${body}</svg>`;
function pitchDiagram(){
 const wave=Array.from({length:6},(_,i)=>{const x=24+i*48;return `${i?'L':'M'}${x} 70h8l16 20h8l16-20`;}).join('');
 return svg(metal(`<path d="${wave}V138H24Z"/>`)+green('<path d="M124 70V34M172 70V34"/>')+horizontal(124,172,35)+text('隣り合う山頂間＝1ピッチ',180,166,true,14),'ねじ山の拡大図。隣り合う山頂間のピッチ',184);
}
function plugGuide(){
 // Drawing coordinates only: equal X/Y scale, 1:16 diameter taper (1:32 per side).
 const top=x=>80+(x-100)/32,bottom=x=>232-top(x),depth=8*Math.sqrt(3),points=[[100,depth]];
 for(let i=0;i<8;i++){const x=112+24*i;points.push([x-10,depth],[x-2,0],[x+2,0],[x+10,depth],[x+14,depth]);}points.push([302,0],[304,0]);
 const profile=points.map(([x,d],i)=>`${i?'L':'M'}${x} ${top(x)+d}`).join('')+'L316 104L316 128'+points.slice().reverse().map(([x,d])=>`L${x} ${bottom(x)-d}`).join('')+'Z';
 const part=metal(hex(24,76)+'<path d="M76 94h24v44H76Z"/>')+metal(`<path data-plug-profile="" d="${profile}"/>`);
 const mark=n=>{const x=304-24*n;return `<g data-full-thread="${n}" aria-label="先端から${n}番目の完全ねじ山の外径">${vertical(x,top(x),bottom(x))}</g>`;};
 const footer=text('頭部・面取り・不完全山は対象外',180,199,false,11);
 const counts=Array.from({length:8},(_,i)=>text(String(i+1),280-24*i,177,i===3||i===4,12)).join('');
 const compare=part+[8,4,1].map(n=>mark(n)+text(n===8?'最後':n+'番目',304-24*n,49,true,13)).join('')+text('頭部側 ← 完全ねじ山を先端から数える',180,179,false,12)+footer;
 const measure=part+mark(4)+mark(5)+text('4番目 または 5番目の外径（mm）',180,43,true,14)+counts+footer;
 const pitchPoints=[];for(let x=24;x<312;x+=48)pitchPoints.push([x,0],[x+8,0],[x+24,16*Math.sqrt(3)],[x+32,16*Math.sqrt(3)]);pitchPoints.push([312,0]);
 const pitch=metal(`<path d="${pitchPoints.map(([x,d],i)=>`${i?'L':'M'}${x} ${78+(x-24)/32+d}`).join('')}V145H24Z"/>`)+green('<path d="M124 81.125V36M172 82.625V36"/>')+horizontal(124,172,37)+text('1ピッチ',148,25,true,14)+text('山数をTPI（山／インチ）で確認',180,179,true,13);
 const verify=part+mark(4)+text('実測外径（mm）＋ TPI',180,43,true,14)+text('≠ 呼び径',180,179,true,15)+footer;
 const steps=[['① 外径を比較',compare,'先端側から1番目・4番目・最後の完全ねじ山の外径を比較します。面取り・不完全ねじ山は数えません。'],['② 外径を測定（mm）',measure,'4番目または5番目の完全ねじ山の山頂間外径を、どちらか一方で測定します。'],['③ ピッチ（TPI）を確認',pitch,'ねじ山に一致するピッチを照合し、TPIを確認します。図の山数は実物のTPIを表しません。'],['④ 呼び径・NPT規格を照合',verify,'実測外径・TPI・テーパーを資料と照合し、下の欄で呼び径とNPT規格を確認します。実測外径を呼び径として扱いません。']];
 return steps.map(([title,body,note],i)=>`<div class="plug-step" data-plug-step="${i+1}"><h3>${title}</h3>${svg(body,title+'。NPTテーパー形状の例')}<p class="hint">${note}</p></div>`).join('');
}
function diagram(kind){
 if(kind==='plug')return plugGuide();
 if(kind==='bolt'){
  const head=metal(hex(24,76)+'<path d="M24 76l10-12H66l10 12v14H24Z" fill="#fff" stroke="none" opacity=".12"/><path d="M24 142H76v14l-10 12H34l-10-12Z" fill="var(--metal-line)" stroke="none" opacity=".2"/><path d="M24 90H76M24 142H76M66 64v104" fill="none" opacity=".45"/>');
  const shaft=metal('<path d="M76 82h104v68H76Z"/>');
  // Keep the 12-unit thread spacing and 300-unit tip; bevel only the final 12 units.
  const thread=screw(180,288).replace('L288 80L288 152','L288 80L300 92L300 140L288 152');
  const measure='<g aria-label="完全ねじ山の山頂間外径">'+vertical(241.5,87.2,144.8)+'</g>';
  return svg(head+'<g transform="translate(0 116) scale(1 .8) translate(0 -116)">'+shaft+thread+'</g>'+measure+text('ねじ外径',241.5,45,true,14)+text('頭部・軸部・面取り・不完全ねじ山は対象外',180,186,false,12)+text('形状例・縮尺なし',180,205,false,10),'ボルトのねじ山頂間外径');
 }
 let body='',caption='ねじ外径',other='頭部・軸部は対象外';
 if(kind==='tube'){
  // Preserve the reference drawing's nut, collar and straight-tube geometry (1e41e85).
  const light='color-mix(in srgb,var(--metal) 75%,white)',dark='color-mix(in srgb,var(--metal) 75%,var(--metal-line))';
  const skin=(d,attr='')=>`<path ${attr} d="${d}" fill="url(#tube-metal)" stroke="var(--metal-line)" stroke-width="1.2" stroke-linejoin="round"/>`;
  const defs=`<defs><linearGradient id="tube-metal" x2="0" y2="1"><stop stop-color="var(--metal)"/><stop offset=".27" stop-color="${light}"/><stop offset=".6" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
  const nut=`<g data-hex-faces="" stroke="var(--metal-line)" stroke-width="1" stroke-linejoin="round"><path d="M115 103l5-5h49l5 5V117.25H115Z" fill="${light}"/><path d="M115 117.25h59V155.75H115Z" fill="var(--metal)"/><path d="M115 155.75h59V170l-5 5H120l-5-5Z" fill="${dark}"/><path d="M120 98V175m49-77V175" opacity=".3"/></g>`;
  const pipe=`<g transform="translate(115 136.5) scale(${31/39}) translate(-115 -136.5)">`+skin('M76 108L88 117H115V156H88L76 165Z','data-tube-flare=""')+'</g>'+nut+skin('M174 112h9v49h-9Z')+skin('M183 121H330v31H183Z','data-tube-od=""')+'<path d="M183 126H330" fill="none" stroke="var(--metal-line)" stroke-width="1.1"/>';
  const measure='<g aria-label="直管部の管外径">'+vertical(266,121,152)+'</g>';
  return svg(defs+pipe+measure+text('管外径',236,30,true,14)+text('側面図',236,52,false,10)+text('継手本体・穴径・肉厚は対象外',180,208,false,11)+text('形状例・縮尺なし',180,230,false,10),kinds.tube.title,240);
 }else{
  if(kind==='hose')body+=metal('<rect x="24" y="76" width="96" height="80" rx="8"/><path d="M44 76v80m53-80v80" fill="none"/>'+hex(120,174)+'<path d="M174 84h6v64h-6Z"/>');
  if(kind==='jam')body+=metal('<path d="M28 88h70v56H28Z"/>'+hex(98,158)+'<path d="M158 82h22v68h-22Z"/><rect x="166" y="76" width="9" height="80" rx="4" fill="var(--field)"/>');
  if(kind==='pitot')body+=metal('<path d="M24 94h70v44H24Z"/>'+hex(94,156)+'<path d="M156 84h24v64h-24Z"/>')+vertical(44,94,138)+text('管外径',57,45,true,14);
  if(kind==='lock')body+=metal('<path d="M24 96l18-12h34l18 12v40l-18 12H42l-18-12Z"/><circle cx="59" cy="116" r="18" fill="var(--field)"/>'+hex(120,168)+'<path d="M168 82h12v68h-12Z"/>');
  if(kind==='gasket')body+=metal('<ellipse cx="61" cy="116" rx="32" ry="42"/><ellipse cx="61" cy="116" rx="18" ry="26" fill="var(--field)"/>'+hex(122,170)+'<path d="M170 84h10v64h-10Z"/>');
  body+=screw(180,kind==='hose'?288:300);
  if(kind==='hose')body+=metal('<path d="M288 80l28 24v24l-28 24Z"/><path d="M316 104v24" fill="none"/>');
  if(kind==='gasket'){caption='対応部品のねじ';other='ガスケット径・厚さは対象外';}
  else body+=diameterMark();
  if(kind==='hose')other='ホース径・六角部・シール面は対象外';if(kind==='jam')other='Oリング・六角部は対象外';if(kind==='pitot')other='六角部は対象外';if(kind==='lock')other='対応ボルトを測定・ナットは対象外';
 }
 body+=text(caption,kind==='plug'||kind==='gasket'?235:260,kind==='gasket'?28:45,true,14)+text(other,180,186,false,12)+text('形状例・縮尺なし',180,205,false,10);
 return svg(body,kinds[kind].title||'ボルトのねじ山頂間外径')+(['hose','jam','pitot','lock','gasket'].includes(kind)?pitchDiagram():'');
}
const api={kinds,matches,diagram,pitchDiagram};if(typeof module!=='undefined')module.exports=api;else root.FastenerGuide=api;
})(typeof globalThis!=='undefined'?globalThis:this);
