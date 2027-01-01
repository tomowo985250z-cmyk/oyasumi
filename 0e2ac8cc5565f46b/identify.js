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
 gasket:{name:'圧潰式ガスケット（クラッシュワッシャー）',title:'対応ねじのピッチを確認',pitch:true,guide:'ガスケットを取り付ける部品のねじ山数またはピッチを確認します。ガスケットの径や厚さではありません。検索先は材質別の締付角度であり、トルク値ではありません。'},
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
// Shared top-lit metal finish; only paint changes, so every outline and measurement coordinate stays intact.
const svg=(body,label,height=210)=>{
 const id='guide-metal-'+Array.from(label).reduce((n,c)=>(Math.imul(n,31)+c.codePointAt(0))>>>0,0).toString(36),scope=`svg[data-guide-style="${id}"]`;
 const finish=`<defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="color-mix(in srgb,var(--metal) 70%,white)"/><stop offset=".27" stop-color="color-mix(in srgb,var(--metal) 85%,white)"/><stop offset=".6" stop-color="var(--metal)"/><stop offset="1" stop-color="color-mix(in srgb,var(--metal) 60%,var(--metal-line))"/></linearGradient></defs><style>${scope} [fill="var(--metal)"],${scope} [fill$="-metal)"]{fill:url(#${id})}${scope} [stroke="var(--metal-line)"],${scope} [stroke="var(--metal-line)"] :is(path,rect,ellipse,circle){stroke-width:1.1;stroke-linejoin:round;vector-effect:non-scaling-stroke}${scope} [stroke="var(--metal-line)"] [fill="none"],${scope} [stroke="var(--metal-line)"][fill="none"]{stroke-width:.65}</style>`;
 return `<svg class="diagram" data-guide-style="${id}" viewBox="0 0 360 ${height}" role="img" aria-label="${label}">${finish}${body}</svg>`;
};
function pitchDiagram(){
 const wave=Array.from({length:6},(_,i)=>{const x=24+i*48;return `${i?'L':'M'}${x} 70h8l16 20h8l16-20`;}).join('');
 return svg(metal(`<path d="${wave}V138H24Z"/>`)+green('<path d="M124 70V34M172 70V34"/>')+horizontal(124,172,35)+text('隣り合う山頂間＝1ピッチ',180,166,true,14),'ねじ山の拡大図。隣り合う山頂間のピッチ',184);
}
function plugGuide(){
 // Drawing coordinates only: equal X/Y scale, 1:16 diameter taper (1:32 per side).
 const top=x=>78+(x-100)/32,bottom=x=>352-top(x),depth=8*Math.sqrt(3),points=[[100,depth]];
 for(let i=0;i<8;i++){const x=112+24*i;points.push([x-10,depth],[x-2,0],[x+2,0],[x+10,depth],[x+14,depth]);}points.push([302,0],[304,0]);
 const profile=points.map(([x,d],i)=>`${i?'L':'M'}${x} ${top(x)+d}`).join('')+'L316 100L316 252'+points.slice().reverse().map(([x,d])=>`L${x} ${bottom(x)-d}`).join('')+'Z';
 const head=metal('<g data-plug-head=""><path d="M34 56H92Q108 86 100 116H30Q22 86 34 56Z" fill="color-mix(in srgb,var(--metal) 70%,white)"/><path d="M30 116H100Q108 176 100 236H30Q22 176 30 116Z"/><path d="M30 236H100Q108 266 92 296H34Q22 266 30 236Z" fill="color-mix(in srgb,var(--metal) 60%,var(--metal-line))"/></g>');
 const flanks=metal(`<path data-plug-flanks="" d="${Array.from({length:8},(_,i)=>{const x=112+24*i;return `M${x+2} ${top(x+2)}L${x+10} ${bottom(x+10)-depth}`;}).join('')}" fill="none" stroke-width="1" opacity=".5"/>`);
 const taper=green(`<g data-plug-taper="" stroke-width="1.5"><path d="M100 78H344M100 78L344 ${top(344)}"/><path d="M335 59L341 73l-6-3m6 3 1-7M335 109l6-18-6 4m6-4 1 7"/></g>`);
 const part=metal(`<path data-plug-profile="" d="${profile}"/>`)+flanks+head+taper;
 const mark=n=>{const x=304-24*n;return `<g data-full-thread="${n}" aria-label="先端から${n}番目の完全ねじ山の外径">${vertical(x,top(x),bottom(x))}</g>`;};
 const footer=text('頭部・面取り・不完全山は対象外',180,339,false,11);
 const counts=Array.from({length:8},(_,i)=>text(String(i+1),280-24*i,315,i===3||i===4,12)).join('');
 const compare=part+[8,4,1].map(n=>mark(n)+text(n===8?'最後':n+'番目',304-24*n,36,true,13)).join('')+text('頭部側 ← 完全ねじ山を先端から数える',180,315,false,12)+footer;
 const measure=part+mark(4)+mark(5)+text('4番目 または 5番目の外径（mm）',180,36,true,14)+counts+footer;
 const pitchPoints=[];for(let x=24;x<312;x+=48)pitchPoints.push([x,0],[x+8,0],[x+24,16*Math.sqrt(3)],[x+32,16*Math.sqrt(3)]);pitchPoints.push([312,0]);
 const pitch=metal(`<path d="${pitchPoints.map(([x,d],i)=>`${i?'L':'M'}${x} ${78+(x-24)/32+d}`).join('')}V145H24Z"/>`)+green('<path d="M124 81.125V36M172 82.625V36"/>')+horizontal(124,172,37)+text('1ピッチ',148,25,true,14)+text('山数をTPI（山／インチ）で確認',180,179,true,13);
 const verify=part+mark(4)+text('実測外径（mm）＋ TPI',180,36,true,14)+text('≠ 呼び径',180,315,true,15)+footer;
 const steps=[['① 外径を比較',compare,'先端側から1番目・4番目・最後の完全ねじ山の外径を比較します。面取り・不完全ねじ山は数えません。'],['② 外径を測定（mm）',measure,'4番目または5番目の完全ねじ山の山頂間外径を、どちらか一方で測定します。'],['③ ピッチ（TPI）を確認',pitch,'ねじ山に一致するピッチを照合し、TPIを確認します。図の山数は実物のTPIを表しません。'],['④ 呼び径・NPT規格を照合',verify,'実測外径・TPI・テーパーを資料と照合し、下の欄で呼び径とNPT規格を確認します。実測外径を呼び径として扱いません。']];
 return steps.map(([title,body,note],i)=>`<div class="plug-step" data-plug-step="${i+1}"><h3>${title}</h3>${svg(body,title+'。NPTテーパー形状の例',i===2?210:350)}<p class="hint">${note}</p></div>`).join('');
}
function oRingGuide(single=false){
 const light='color-mix(in srgb,var(--metal) 70%,white)',dark='color-mix(in srgb,var(--metal) 60%,var(--metal-line))';
 const skin=(d,attr='')=>`<path ${attr} d="${d}" fill="url(#oring-metal)" stroke="var(--metal-line)" stroke-width="1.1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 const line=d=>`<path d="${d}" fill="none" stroke="var(--metal-line)" stroke-width=".65" opacity=".45" vector-effect="non-scaling-stroke"/>`;
 const face=(d,fill)=>`<path d="${d}" fill="${fill}" stroke="var(--metal-line)" stroke-width=".9" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 const ring=d=>`<path data-o-ring="" d="${d}" fill="url(#oring-rubber)" stroke="#a84c0b" stroke-width=".7" vector-effect="non-scaling-stroke"/>`;
 function threads(a,b,top,bottom,pitch,depth,bevel=8){
  const points=[[a,top+depth]],crests=[];
  for(let x=a+8;x+4<=b-6;x+=pitch){crests.push(x);for(const [dx,dy]of [[0,0],[4,0],[9,depth],[pitch-4,depth]])if(x+dx<b-5)points.push([x+dx,top+dy]);}
  points.push([b-5,top+depth],[b,top+depth+bevel]);
  const profile=points.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join('')+points.slice().reverse().map(([x,y])=>`L${x} ${top+bottom-y}`).join('')+'Z';
  return `<g data-male-thread="" data-top="${top}" data-bottom="${bottom}">${skin(profile)}${line(crests.map(x=>`M${x+2} ${top+1}L${x+5} ${bottom-1}`).join(''))}</g>`;
 }
 const defs=`<defs><linearGradient id="oring-metal" x2="0" y2="1"><stop stop-color="var(--metal)"/><stop offset=".27" stop-color="${light}"/><stop offset=".6" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></linearGradient><linearGradient id="oring-rubber"><stop stop-color="#c65b0c"/><stop offset=".4" stop-color="#ffad42"/><stop offset="1" stop-color="#c65b0c"/></linearGradient></defs>`;
 // Coordinates follow the two supplied photographs; each whole part is scaled uniformly.
 const adapter=skin('M68 549L126 487.5H175V733.5H126L68 672Z','data-flare=""')+line('M126 487.5V733.5')+skin('M286 488H327V733H286Z')+threads(175,289,474.5,746.5,18,11)+ring('M476 467Q487 449 498 467C507 493 507 729 498 754Q487 773 476 754C467 729 467 493 476 467Z')+threads(503,647,474.5,746.5,18,11)+`<g data-hex-faces="">${face('M337 421H461L474 455V520H325V455Z',light)}${face('M325 520H474V713H325Z','var(--metal)')}${face('M325 713H474V765L461 800H337L325 765Z',dark)}</g>`;
 const plug=ring('M326 506Q349 473 367 494C383 517 383 815 369 838Q350 860 329 836C310 811 310 535 326 506Z')+threads(375,553,510.5,826.5,21,14,32)+line('M547 548Q557 668.5 547 789')+`<g data-hex-faces="">${face('M215 432L301 430Q319 454 327 494L308 545L177 543Q182 465 215 432Z',light)}${face('M177 543L308 545L289 798L177 800Q168 692 177 543Z','var(--metal)')}${face('M177 800L289 798L301 905L215 907Q184 872 177 800Z',dark)}${face('M301 430Q327 463 329 506L331 824Q325 878 301 905L289 798L308 545L327 494Z',dark)}</g>`;
 const upper=`<g data-oring-fitting="flared" transform="translate(180 110) scale(.31) translate(-357.5 -610.5)">${adapter}</g>`;
 const lower=`<g data-oring-fitting="hex-head" transform="translate(180 290) scale(.25) translate(-365 -668.5)">${plug}</g>`;
 const measure=(x,top,bottom)=>`<g data-oring-measure="" aria-label="右側の完全ねじ山の山頂間外径">${vertical(x,top,bottom)}</g>`;
 if(single)return svg(defs+upper+text('雄ねじ外径',250.525,49,true,12)+measure(250.525,67.84,152.16)+text('六角部・Oリング・フレア・面取りは対象外',180,188,false,11)+text('接続継手の代表形状例・縮尺なし',180,208,false,10),'機体・ENG間接続継手の代表例。右側の雄ねじ外径',220);
 return svg(defs+upper+lower+text('① フレア付き形状',100,25,false,12)+text('② 六角頭付き形状',100,205,false,12)+text('雄ねじ外径',250.525,49,true,12)+measure(250.525,67.84,152.16)+text('雄ねじ外径',206.125,238,true,12)+measure(206.125,250.5,329.5)+text('六角部・Oリング・フレア・面取りは対象外',180,378,false,11)+text('形状例・縮尺なし',180,399,false,10),'Oリング付き継手2種。右側の雄ねじ外径を測る',410);
}
function hoseGuide(){
 const light='color-mix(in srgb,var(--metal) 70%,white)',dark='color-mix(in srgb,var(--metal) 60%,var(--metal-line))';
 const skin=d=>`<path d="${d}" fill="url(#hose-union-metal)" stroke="var(--metal-line)" stroke-width="1.1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 const line=d=>`<path d="${d}" fill="none" stroke="var(--metal-line)" stroke-width=".65" opacity=".45" vector-effect="non-scaling-stroke"/>`;
 const face=(d,fill)=>`<path d="${d}" fill="${fill}" stroke="var(--metal-line)" stroke-width="1.1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 function threads(a,b,pitch){
  const points=[[a,420]],crests=[];
  for(let x=a+8;x+4<=b-6;x+=pitch){crests.push(x);for(const [dx,dy]of [[0,0],[4,0],[11,14],[pitch-4,14]])if(x+dx<b-5)points.push([x+dx,406+dy]);}
  points.push([b,420]);
  const profile=points.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join('')+points.slice().reverse().map(([x,y])=>`L${x} ${1145-y}`).join('')+'Z';
  return `<g data-union-thread="" data-top="406" data-bottom="739">${skin(profile)}${line(crests.map(x=>`M${x+2} 407L${x+7} 738`).join(''))}</g>`;
 }
 const defs=`<defs><linearGradient id="hose-union-metal" x2="0" y2="1"><stop stop-color="var(--metal)"/><stop offset=".27" stop-color="${light}"/><stop offset=".6" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
 const coupling='<g data-hose-coupling="">'+metal('<rect x="24" y="76" width="96" height="80" rx="8"/><path d="M44 76v80m53-80v80" fill="none"/>')+`<g data-coupling-hex="">${face('M108 64H164L174 76V92.86H98V76Z',light)}${face('M98 92.86H174V145.92H98Z','var(--metal)')}${face('M98 145.92H174V156L164 168H108L98 156Z',dark)}</g></g>`;
 // Trace the supplied union photograph in its own coordinates, then scale the whole part equally on both axes.
 const union=skin('M12 488L81 429H140V716H81L12 657Z')+line('M81 429V716')+skin('M266 425H326V720H266Z')+skin('M438 424H495V721H438Z')+skin('M614 424H676L746 486V659L676 721H614Z')+line('M676 424V721')+threads(140,266,28)+threads(495,614,22)+`<g data-union-hex="">${face('M329 304H429Q443 366 438 453H326Q305 366 329 304Z',light)}${face('M326 453H438Q454 590 438 727H326Q305 590 326 453Z','var(--metal)')}${face('M326 727H438Q445 798 429 841H329Q312 793 326 727Z',dark)}</g>`;
 const scale=104/537,part=`<g data-flare-union="" transform="translate(184 116) scale(${scale}) translate(-12 -572.5)">${union}</g>`;
 const measureX=184+(206-12)*scale,measure='<g data-hose-measure="" aria-label="カップリングに接続するユニオン左側の完全ねじ山の山頂間外径">'+vertical(measureX,116-166.5*scale,116+166.5*scale)+'</g>';
 return svg(defs+coupling+part+measure+text('ねじ外径',measureX,45,true,14)+text('ホース径・六角部・シール面は対象外',180,186,false,12)+text('形状例・縮尺なし',180,205,false,10),kinds.hose.title);
}
function nylonGuide(){
 const light='color-mix(in srgb,var(--metal) 70%,white)',dark='color-mix(in srgb,var(--metal) 60%,var(--metal-line))';
 const skin=(d,attr='')=>`<path ${attr} d="${d}" fill="url(#nylon-metal)" stroke="var(--metal-line)" stroke-width="1.1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 const line=d=>`<path d="${d}" fill="none" stroke="var(--metal-line)" stroke-width=".65" opacity=".4" vector-effect="non-scaling-stroke"/>`;
 const face=(d,fill)=>`<path d="${d}" fill="${fill}" stroke="var(--metal-line)" stroke-width="1.1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 const defs=`<defs><linearGradient id="nylon-metal" x2="0" y2="1"><stop stop-color="var(--metal)"/><stop offset=".27" stop-color="${light}"/><stop offset=".6" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></linearGradient><linearGradient id="nylon-tube" x2="0" y2="1"><stop stop-color="#192d22"/><stop offset=".35" stop-color="#233d2e"/><stop offset="1" stop-color="#09110d"/></linearGradient></defs>`;
 // Trace the supplied elbow photograph; preserve its proportions with one uniform scale.
 const elbow=skin('M225 430L358 432L369 435V562H310Q286 562 285 586L283 650H155L158 496Q158 433 225 430Z','data-nylon-elbow=""');
 const lowerPoints=[[156,644]];for(let y=656;y<=734;y+=13)lowerPoints.push([156,y-5],[148,y],[156,y+5]);
 const lowerProfile=lowerPoints.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join('')+'L156 748L164 758L271 762L282 753L282 748'+lowerPoints.slice().reverse().map(([x,y])=>`L${438-x} ${y}`).join('')+'Z';
 const lower=skin(lowerProfile,'data-nylon-lower-thread=""')+line(Array.from({length:7},(_,i)=>`M149 ${656+13*i}L289 ${663+13*i}`).join(''));
 const points=[[366,434]];for(let x=374;x<=416;x+=14)points.push([x,426],[x+4,426],[x+9,434],[x+11,434]);points.push([429,434]);
 const profile=points.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join('')+points.slice().reverse().map(([x,y])=>`L${x} ${1002-y}`).join('')+'Z';
 const thread=skin(profile,'data-nylon-measured-thread=""')+line([374,388,402,416].map(x=>`M${x+2} 427L${x+5} 575`).join(''));
 const nut=`<g data-nylon-nut="">${face('M439 390L572 392L579 407Q601 408 603 431L600 454H430Q432 408 439 390Z',light)}${face('M430 454H600V558H429Z','var(--metal)')}${face('M429 558H600L598 580Q596 601 576 606L568 618L435 615Q429 594 429 558Z',dark)}</g>`;
 const collar=skin('M600 458L617 453Q627 451 628 462V548Q628 562 619 562L601 558Z','data-nylon-collar=""');
 const tube='<path data-nylon-tube="" d="M628 478H735Q746 478 746 490V526Q746 541 735 541H628Z" fill="url(#nylon-tube)" stroke="var(--metal-line)" stroke-width="1.1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>';
 const scale=.47,x=source=>180+(source-447)*scale,y=source=>137+(source-576)*scale;
 const part=`<g data-nylon-fitting="" transform="translate(180 137) scale(${scale}) translate(-447 -576)">${elbow+lower+thread+tube+collar+nut}</g>`;
 const measure=(name,sourceX,top,bottom)=>`<g data-nylon-measure="${name}" aria-label="${name==='thread'?'ねじ外径':'管外径'}">${vertical(x(sourceX),y(top),y(bottom))}</g>`;
 return svg(defs+part+measure('thread',404,426,576)+measure('tube',645,478,541)+text('ねじ外径',x(404),28,true,14)+text('管外径',x(645),28,true,14)+text('六角部・曲管部は対象外',180,247,false,12)+text('形状例・縮尺なし',180,266,false,10),'ナイロン90度エルボ継手。画像のねじ外径と管外径を測る',270);
}
function gasketGuide(){
 const light='color-mix(in srgb,var(--metal) 70%,white)',dark='color-mix(in srgb,var(--metal) 60%,var(--metal-line))';
 const skin=(d,attr='')=>`<path ${attr} d="${d}" fill="url(#gasket-metal)" stroke="var(--metal-line)" stroke-width="1.1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 const line=d=>`<path d="${d}" fill="none" stroke="var(--metal-line)" stroke-width=".65" opacity=".4" vector-effect="non-scaling-stroke"/>`;
 const face=(d,fill)=>`<path d="${d}" fill="${fill}" stroke="var(--metal-line)" stroke-width="1.1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 const defs=`<defs><linearGradient id="gasket-metal" x2="0" y2="1"><stop stop-color="var(--metal)"/><stop offset=".27" stop-color="${light}"/><stop offset=".6" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
 // Preserve the photographed bolt proportions with a uniform scale.
 const shoulder=skin('M245 724H294Q301 724 301 732V853Q301 861 294 861H245Z','data-gasket-shoulder=""')+line('M246 744H300M246 842H300');
 const neck=skin('M301 734H368V852H301ZM310 795a19 20 0 1 0 38 0a19 20 0 1 0 -38 0Z','data-gasket-neck="" fill-rule="evenodd"')+'<ellipse data-gasket-side-hole="" cx="329" cy="795" rx="19" ry="20" fill="none" stroke="var(--metal-line)" stroke-width="1.4" vector-effect="non-scaling-stroke"/>';
 const points=[[368,736]],crests=[];for(let x=376;x<=551;x+=17.5){crests.push(x);for(const [dx,dy]of [[0,0],[3,0],[8,10],[13,10]])if(x+dx<559)points.push([x+dx,726+dy]);}points.push([559,736],[562,732]);
 const profile=points.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join('')+points.slice().reverse().map(([x,y])=>`L${x} ${1584-y}`).join('')+'Z';
 const thread=skin(profile,'data-gasket-male-thread=""')+line(crests.map(x=>`M${x+1.5} 727L${x+8} 857`).join(''));
 const head=`<g data-gasket-hex="">${face('M183 669H241Q245 669 245 676V735H176Q170 700 183 669Z',light)}${face('M176 735H245V855H176Q170 795 176 735Z','var(--metal)')}${face('M176 855H245V913Q245 920 240 920H184Q172 902 176 855Z',dark)}</g>`;
 const bolt='<g data-gasket-bolt="">'+shoulder+neck+thread+head+'</g>';
 const part=`<g data-gasket-arrangement="" transform="translate(180 135) scale(.6) translate(-368 -794.5)">${bolt}</g>`;
 const measureX=180+(465-368)*.6,measure='<g data-gasket-measure="" aria-label="ボルトの完全ねじ山の山頂間外径">'+vertical(measureX,135+(726-794.5)*.6,135+(858-794.5)*.6)+'</g>';
 return svg(defs+part+measure+text('ねじ外径',measureX,48,true,14)+text('頭部・段付き軸部・側面穴は対象外',180,240,false,12)+text('形状例・縮尺なし',180,263,false,10),'圧潰式ガスケット（クラッシュワッシャー）用の穴付きボルト。完全ねじ山の外径を測る',270);
}
function lockGuide(){
 const light='color-mix(in srgb,var(--metal) 70%,white)',dark='color-mix(in srgb,var(--metal) 60%,var(--metal-line))';
 const defs=`<defs><linearGradient id="lock-metal" x2="0" y2="1"><stop stop-color="${light}"/><stop offset=".5" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
 const nut=metal(`<g data-lock-nut=""><path d="M76 64H94L110 116L94 168H76L92 116Z" fill="${dark}"/><path d="M42 64H76L92 116L76 168H42L26 116ZM42 116a17 36 0 1 0 34 0a17 36 0 1 0 -34 0Z" fill="url(#lock-metal)" fill-rule="evenodd"/><ellipse cx="59" cy="116" rx="17" ry="36" fill="none"/><path d="M47 92Q59 101 71 92M43 108Q59 117 75 108M43 124Q59 133 75 124M47 140Q59 149 71 140" fill="none" stroke-width="1" opacity=".5"/></g>`);
 const thread=screw(144,240).replace('M144 80','M132 92L144 80').replace('L144 152Z','L144 152L132 140Z');
 const head=metal(`<g data-lock-bolt-head=""><path d="M270 64H310L320 76V90H270Z" fill="${light}"/><path d="M270 90H320V142H270Z"/><path d="M270 142H320V156L310 168H270Z" fill="${dark}"/></g>`);
 const bolt='<g data-lock-bolt="">'+metal('<path d="M240 82H270V150H240Z" fill="url(#lock-metal)"/>')+'<g data-lock-thread="">'+thread+metal('<path d="M145.5 81L150 151M157.5 81L162 151M169.5 81L174 151M181.5 81L186 151M193.5 81L198 151M205.5 81L210 151M217.5 81L222 151M229.5 81L234 151" fill="none" stroke-width=".8" opacity=".4"/>')+'</g>'+head+'</g>';
 const measure='<g data-lock-measure="" aria-label="対応ボルトの完全ねじ山の山頂間外径">'+vertical(205.5,80,152)+'</g>';
 return svg(defs+nut+bolt+measure+text('対応ボルトのねじ外径',219,36,true,14)+text('対応ボルトを測定・ナットは対象外',180,194,false,12)+text('形状例・縮尺なし',180,215,false,10),'再使用六角ナットと同軸の対応ボルト。ボルトの完全ねじ山の外径を測る',220);
}
function diagram(kind){
 if(kind==='plug')return plugGuide();
 if(kind==='jam')return oRingGuide()+pitchDiagram();
 if(kind==='hose')return hoseGuide()+pitchDiagram();
 if(kind==='pitot')return nylonGuide()+pitchDiagram();
 if(kind==='gasket')return gasketGuide()+pitchDiagram();
 if(kind==='lock')return lockGuide()+pitchDiagram();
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
  const light='color-mix(in srgb,var(--metal) 70%,white)',dark='color-mix(in srgb,var(--metal) 60%,var(--metal-line))';
  const skin=(d,attr='')=>`<path ${attr} d="${d}" fill="url(#tube-metal)" stroke="var(--metal-line)" stroke-width="1.2" stroke-linejoin="round"/>`;
  const defs=`<defs><linearGradient id="tube-metal" x2="0" y2="1"><stop stop-color="var(--metal)"/><stop offset=".27" stop-color="${light}"/><stop offset=".6" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
  const nut=`<g data-hex-faces="" stroke="var(--metal-line)" stroke-width="1" stroke-linejoin="round"><path d="M115 103l5-5h49l5 5V117.25H115Z" fill="${light}"/><path d="M115 117.25h59V155.75H115Z" fill="var(--metal)"/><path d="M115 155.75h59V170l-5 5H120l-5-5Z" fill="${dark}"/><path d="M120 98V175m49-77V175" opacity=".3"/></g>`;
  const pipe=`<g transform="translate(115 136.5) scale(${31/39}) translate(-115 -136.5)">`+skin('M76 108L88 117H115V156H88L76 165Z','data-tube-flare=""')+'</g>'+nut+skin('M174 112h9v49h-9Z')+skin('M183 121H330v31H183Z','data-tube-od=""')+'<path d="M183 126H330" fill="none" stroke="var(--metal-line)" stroke-width="1.1"/>';
  const measure='<g aria-label="直管部の管外径">'+vertical(266,121,152)+'</g>';
  return svg(defs+pipe+measure+text('管外径',236,30,true,14)+text('側面図',236,52,false,10)+text('継手本体・穴径・肉厚は対象外',180,208,false,11)+text('形状例・縮尺なし',180,230,false,10),kinds.tube.title,240);
 }else{
  if(kind==='hose')body+=metal('<rect x="24" y="76" width="96" height="80" rx="8"/><path d="M44 76v80m53-80v80" fill="none"/>'+hex(120,174)+'<path d="M174 84h6v64h-6Z"/>');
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
const api={kinds,matches,diagram,pitchDiagram,connectionDiagram:()=>oRingGuide(true)};if(typeof module!=='undefined')module.exports=api;else root.FastenerGuide=api;
})(typeof globalThis!=='undefined'?globalThis:this);
