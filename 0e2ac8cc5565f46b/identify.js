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
 plug:{name:'管用ねじプラグ',title:'ねじ寸法・テーパー・規格を確認',size:true,spec:true,guide:'刻印・図面で呼びねじ寸法、山数、テーパーとNPT規格を照合してください。呼び径を実測外径として扱わず、他規格を推定しません。全サイズのトルク値は照合保留です。'},
 gasket:{name:'圧潰式ガスケット',title:'対応ねじのピッチを確認',pitch:true,guide:'ガスケットを取り付ける部品のねじ山数またはピッチを確認します。ガスケットの径や厚さではありません。検索先は材質別の締付角度であり、トルク値ではありません。'},
 lock:{name:'再使用ナット',title:'対応ボルトの外径・ピッチを測る',measure:'対応ボルトのねじ外径',pitch:true,guide:'ナット内径ではなく、対応するボルトのねじ外径とピッチを確認します。再使用時の最低回転抵抗は締付トルクとは別で、掲載値は全て照合保留です。'}
};
const fraction=s=>{const m=String(s).match(/\d+(?:\/\d+)?/);if(!m)return null;const [a,b=1]=m[0].split('/').map(Number);return a/b;};
function diameter(kind,row){const inches=fraction(kind==='pitot'?row.id:row.label.split('／')[1]);return inches===null?null:inches*25.4;}
function thread(kind,row){const id=kind==='hose'?row.label.split('／')[2]?.trim():kind==='jam'||kind==='pitot'?row.label.split('／')[1]?.trim():row.id;return D.threads.find(t=>t.id===id)||null;}
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&a>0&&Math.abs(a-b)<=D.DIA_WINDOW+1e-9;
const pitchMatches=(tpi,input)=>tpi&&Number.isFinite(input.pitch)&&input.pitch>0&&(input.mode==='mm'?Math.abs(25.4/tpi-input.pitch)<=D.PITCH_WINDOW+1e-9:Number.isInteger(input.pitch)&&input.pitch===tpi);
function matches(kind,input){
 const config=kinds[kind];if(!config||kind==='bolt')return [];
 return D.tables[kind].rows.filter(row=>{
  if(config.spec)return input.size===row.id&&input.standard==='NPT'&&input.taper==='confirmed';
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
// Original, unscaled SVGs; measurement-method references are listed in REFERENCES.md.
const text=(s,x,y,active=false,size=12)=>`<text x="${x}" y="${y}" text-anchor="middle" fill="var(--${active?'accent':'muted'})" font-size="${size}" font-weight="700">${s}</text>`;
const metal=s=>`<g fill="var(--metal)" stroke="var(--metal-line)" stroke-width="1.6" stroke-linejoin="round">${s}</g>`;
const green=s=>`<g fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">${s}</g>`;
const vertical=(x,a,b)=>green(`<path d="M${x} ${a}V${b}M${x-5} ${a+8}l5-8 5 8M${x-5} ${b-8}l5 8 5-8"/>`);
const horizontal=(a,b,y)=>green(`<path d="M${a} ${y}H${b}M${a+7} ${y-5}l-7 5 7 5M${b-7} ${y-5}l7 5-7 5"/>`);
const hex=(a,b)=>`<path d="M${a} 112l12-18H${b-12}l12 18v48l-12 18H${a+12}l-12-18Z"/>`;
function screw(taper=false){let top='M165 114',bottom='';for(let x=165;x<285;x+=10){const d=taper?(x-165)*.1:0;top+=`l5 ${5+(taper?.5:0)} 5 ${-5+(taper?.5:0)}`;bottom=`L${x+5} ${158-d-5}L${x} ${158-d}`+bottom;}return metal(`<path d="${top}L285 ${taper?146:158}${bottom}Z"/>`);}
function caliper(top=114,bottom=158){return metal(`<rect x="328" y="35" width="9" height="183" rx="2"/><path d="M328 ${top-20}h-14v9h-69v11h83Z"/><path d="M316 ${bottom-8}h27v28h-27v-8h-71v-12h71Z"/><rect x="320" y="${bottom-4}" width="18" height="12" rx="2" fill="var(--panel)"/>`)+`<g stroke="var(--metal-line)" stroke-width="1">${Array.from({length:16},(_,i)=>`<path d="M328 ${43+i*10}h${i%5?4:8}"/>`).join('')}</g>`+text('ノギス',310,25)+green(`<path d="M222 ${top}h26M222 ${bottom}h26"/><circle cx="245" cy="${top}" r="2"/><circle cx="245" cy="${bottom}" r="2"/>`)+vertical(225,top,bottom);}
const svg=(body,label,height=245)=>`<svg class="diagram" viewBox="0 0 360 ${height}" role="img" aria-label="${label}">${body}</svg>`;
function pitchDiagram(){
 const wave=Array.from({length:24},(_,i)=>`${i?'L':'M'}${40+i*12} ${i%2?92:108}`).join(''),edge=Array.from({length:17},(_,i)=>`L${280-i*12} ${i%2?92:108}`).join('');
 const thread=metal(`<path d="${wave}V125H40Z"/>`),gauge=metal(`<path d="M88 40H280${edge}Z" fill="var(--field)"/><circle cx="102" cy="56" r="4" fill="var(--panel)"/>`);
 return svg(thread+gauge+text('ピッチゲージの歯をすき間なく合わせる',180,18,true)+green('<path d="M100 87V29M124 87V29"/>')+horizontal(100,124,30)+text('隣り合う山頂の間隔＝1ピッチ',180,143,true)+text('mmピッチ／TPIを確認（ゲージの板幅は測らない）',180,164), 'ねじ山にピッチゲージを合わせ、隣接する山頂間を確認',176);
}
function diagram(kind){
 let body=text(kind==='gasket'?'測るのは対応ねじのピッチ':kind==='tube'?'外側ジョウを管の外面へ':'外側ジョウを雄ねじの山頂へ',166,18,true),caption='雄ねじ外径',other='六角部・軸部は対象外';
 if(kind==='tube'){
  body+=metal('<path d="M65 113h225q15 24 0 48H65Z"/><path d="M83 119H285" fill="none" stroke="var(--panel)" opacity=".5"/><ellipse cx="65" cy="137" rx="19" ry="24"/><ellipse cx="65" cy="137" rx="12" ry="14" fill="var(--field)"/>')+caliper(113,161);caption='管外径';other='穴径・肉厚は対象外';
 }else{
  body+=metal(kind==='bolt'||kind==='lock'?hex(45,99)+'<path d="M99 119h66v34H99Z"/>':hex(94,153)+'<path d="M25 115h69v42H25Z"/>')+screw(kind==='plug');
  if(kind==='hose')body+=metal('<path d="M285 120l17 9v15l-17 8Z"/><path d="M29 116l8 40m2-40 8 40m2-40 8 40m2-40 8 40m2-40 8 40m2-40 8 40"/>');
  if(kind==='jam')body+=metal('<ellipse cx="159" cy="136" rx="6" ry="29" fill="var(--field)"/>');
  if(kind==='gasket')body+=metal('<ellipse cx="158" cy="136" rx="7" ry="36"/><ellipse cx="158" cy="136" rx="3" ry="24" fill="var(--field)"/>');
  if(kind==='pitot')body+=green('<path d="M26 115H12M26 157H12"/>')+vertical(17,115,157)+text('管外径',49,89,true,11);
  if(kind==='bolt'||kind==='lock')body+=metal('<path d="M49 43l13-8h17l13 8v19l-13 8H62l-13-8Z"/><circle cx="70" cy="53" r="10" fill="var(--panel)"/>')+text(kind==='lock'?'ナットは測らない':'ナットの外形は対象外',90,87,false,11);
  if(kind==='gasket'){body+=green('<path d="M185 110V91M195 110V91"/>')+horizontal(185,195,92);caption='ピッチをゲージで照合';other='ガスケット径・厚さは対象外';}
  else body+=caliper(kind==='plug'?122:114,kind==='plug'?150:158);
  if(kind==='plug'){body+=vertical(175,115,157)+text('複数位置の外径を比較',163,64,true);caption='ねじ径・テーパー';}
  if(kind==='hose')other='ナット幅・シール面は対象外';if(kind==='jam')other='Oリングは対象外';if(kind==='pitot')other='ナット幅は対象外';if(kind==='lock')other='対応ボルトを測定';
 }
 body+=text(other,118,207,false,11)+text(caption,251,230,true)+text('模式図・縮尺なし',76,232,false,10);
 return svg(body,kinds[kind].title||'ボルトの雄ねじ外径を外側ジョウで測定')+(['hose','jam','pitot','lock','gasket'].includes(kind)?pitchDiagram():'');
}
const api={kinds,matches,diagram,pitchDiagram};if(typeof module!=='undefined')module.exports=api;else root.FastenerGuide=api;
})(typeof globalThis!=='undefined'?globalThis:this);
