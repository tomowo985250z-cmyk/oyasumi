/* Original schematic geometry; dimensions and applicability are not certified by these illustrations. */
(function(root){
'use strict';
const D=typeof module!=='undefined'?require('./engine-data.js'):root.EngineFastenerData;
const G=typeof module!=='undefined'?require('./identify.js'):root.FastenerGuide;
const kinds=Object.fromEntries(Object.entries(D.tables).map(([id,t])=>[id,{name:t.name,title:id==='tube'?'管外径を測る':'対応するねじ外径・ピッチを測る',measure:id==='tube'?'管外径':id==='nut'||id==='lock'||id==='sheetnut'?'対応ボルトのねじ外径':'ねじ外径',pitch:id!=='tube',guide:(id==='tube'?'接続する管の外径を測ります。継手本体やナット幅は測りません。':id==='nut'||id==='lock'||id==='sheetnut'?'ナット内径ではなく、対応するボルトの完全ねじ山の山頂間外径とTPIを確認します。':'完全ねじ山の山頂間外径とTPIを確認します。頭部・軸部・面取りは測りません。')+(id==='sheetnut'?' 図は形状例です。指締め後の角度指定として扱い、トルク値へ換算しません。角度・適用条件は未登録です。':' 図は形状例です。寸法・適用条件・標準トルクは未登録です。')+(t.verificationHolds?' 1/4-28の原資料の単位換算は確認保留です。両単位の数値を採用・補正しません。':'')}]));
const light='color-mix(in srgb,var(--metal) 64%,white)',dark='color-mix(in srgb,var(--metal) 60%,#22332c)',deep='color-mix(in srgb,var(--metal) 34%,#182b23)';
function original(kind){
 const name=kinds[kind].name,id='eng-metal-'+kind,caption=kind==='sheetnut'?'対応ボルトのねじ外径':'ねじ外径';
 const metal='url(#'+id+')',face='url(#'+id+'-face)';
 const skin=(d,fill=metal,attrs='')=>`<path ${attrs} d="${d}" fill="${fill}" stroke="var(--metal-line)" stroke-width="1" stroke-linejoin="round"/>`;
 const ellipse=(x,y,rx,ry,fill=face)=>`<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="var(--metal-line)" stroke-width="1"/>`;
 const line=(d,stroke=dark,width=1)=>`<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
 const defs=`<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${dark}"/><stop offset=".19" stop-color="${light}"/><stop offset=".4" stop-color="var(--metal)"/><stop offset=".57" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient><linearGradient id="${id}-face" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="${light}"/><stop offset=".48" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>`;
 // Round the cylinder tip in its silhouette, without an elliptical end face.
 function thread(a,b,r=21){
  const pitch=10,top=[],bottom=[];
  for(let x=a;x<=b-12;x+=pitch){top.push([x,-r+3],[x+3,-r],[x+6,-r],[x+9,-r+3]);bottom.push([x,r-3],[x+3,r],[x+6,r],[x+9,r-3]);}
  const outline=top.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join('')+`L${b-3} ${-r+3}Q${b+8} ${-r+3} ${b+8} 0Q${b+8} ${r-3} ${b-3} ${r-3}`+bottom.reverse().map(([x,y])=>`L${x} ${y}`).join('')+'Z';
  let ridges='';
  for(let x=a+3;x<=b-18;x+=pitch){
   ridges+=line(`M${x+3} ${-r+1}C${x+13} ${-r*.5} ${x+13} ${r*.5} ${x+3} ${r-1}`,deep,1.9);
   ridges+=line(`M${x} ${-r+1}C${x+9} ${-r*.5} ${x+9} ${r*.5} ${x} ${r-1}`,light,1.05);
  }
  return skin(outline,metal,'data-rounded-tip=""')+ridges;
 }
 // Draw a full-width straight screwdriver slot recessed into the visible face.
 const slot=(cx,r,rx)=>{
  const top=-r*.91,end=r*.91,w=rx*.28;
  return skin(`M${cx-w-3} ${top}L${cx+1} ${-r}L${cx+w+3} ${end}L${cx+1} ${r}Z`,deep,'data-slot-recess=""')+
   line(`M${cx-w-3} ${top}L${cx+1} ${-r}L${cx+w+3} ${end}`,dark,1.4);
 };
 let part='';
 if(kind==='countersunk'){
  // Flat top with a conical underside, not a cylindrical flange.
  part=thread(28,240)+skin('M0 -38L38 -20V20L0 38Z')+ellipse(0,0,18,38)+slot(0,38,18);
 }
 if(kind==='round'){
  // Domed head with rounded crown and a flat bearing surface at the shank.
  const dome='M28 -35C4 -35 -14.8 -19.33 -14.8 0C-14.8 19.33 4 35 28 35A16.8 35 0 0 0 28 -35Z';
  const groove=skin('M14 -36C3 -12 7 12 22 36L29 36C14 12 10 -12 21 -36Z',deep,'data-slot-recess="" data-domed-slot=""')+
   line('M14 -36C3 -12 7 12 22 36',dark,2)+line('M21 -36C10 -12 14 12 29 36',light,1);
  part=thread(26,240)+skin(dome,face,'data-rounded-head=""')+line('M28 -35A16.8 35 0 0 1 28 35',dark,1.4)+
   `<defs><clipPath id="${id}-dome"><path d="${dome}"/></clipPath></defs><g clip-path="url(#${id}-dome)">${groove}</g>`+line('M-9 -8Q-7 -20 4 -25',light,1.25);
 }
 if(kind==='fillister'){
  // Straight-sided cylindrical head at half the original axial thickness.
  part=thread(20,240)+skin('M2 -31H22A14.88 31 0 0 1 22 31H2Z')+
   ellipse(2,0,31*.48,31)+slot(2,31,31*.48);
 }
 if(kind==='socket'){
  // Cylindrical cap and a clearly visible six-sided internal wrench recess.
  part=thread(51,240)+skin('M2 -35H54A16.8 35 0 0 1 54 35H2Z')+ellipse(2,0,35*.48,35)+
   skin('M-2 -23L10 -13L15 10L3 23L-9 13L-14 -10Z',deep,'data-socket=""')+
   line('M-2 -23L0 -12L8 -7M3 23L2 12L-7 7',dark,1.4);
 }
 if(kind==='sheetnut'){
  // Thin stamped hexagonal shell with six radially relieved locking tabs.
  const outer='M-79 0L-40 -53H40L79 0L40 53H-40Z';
  const xy=(r,a)=>[Math.cos(a)*r,Math.sin(a)*r*.83].map(v=>v.toFixed(2)).join(' ');
  let hole='';
  for(let i=0;i<6;i++){
   const a=i*Math.PI/3;
   hole+=(i?'L':'M')+xy(38,a-.23)+'L'+xy(53,a-.1)+'Q'+xy(55,a)+' '+xy(53,a+.1)+'L'+xy(38,a+.23)+'Q'+xy(35,a+Math.PI/6)+' '+xy(38,a+Math.PI/3-.23);
  }
  hole+='Z';
  part=`<g transform="translate(180 77) rotate(-8)">`+
   skin(outer+' '+hole,dark,'transform="translate(0 9)" fill-rule="evenodd" data-thin-nut=""')+
   skin(outer+' '+hole,face,'fill-rule="evenodd" data-locking-tabs=""')+
   line('M-67 0L-33 -43H33L67 0L33 43H-33Z',light,2)+
   line(hole,dark,2)+ '</g>';
 }else{
  part=`<g transform="translate(68 108) rotate(-20)">${part}</g>`;
 }
 // Keep diameter measurement orthogonal and apart from the oblique visual.
 const visual=`<svg class="diagram" data-eng-part="${kind}" viewBox="0 0 360 170" role="img" aria-label="${name}の斜め立体形状例">${defs}${part}<text x="180" y="164" text-anchor="middle" fill="var(--muted)" font-size="10">形状例・縮尺なし</text></svg>`;
 const p=[];
 for(let x=70;x<270;x+=12)p.push([x,35],[x+3,35],[x+7,41],[x+10,41]);
 const outline=p.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join('')+'L274 43V75'+p.slice().reverse().map(([x,y])=>`L${x} ${118-y}`).join('')+'Z';
 const measure=`<g data-thread-diameter="" aria-label="完全ねじ山の山頂間外径" fill="none" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M202 35V83M197 43L202 35L207 43M197 75L202 83L207 75"/></g>`;
 const side=`<svg class="diagram" viewBox="0 0 360 110" role="img" aria-label="${caption}の側面測定図"><text x="202" y="19" text-anchor="middle" fill="var(--accent)" font-size="14" font-weight="700">${caption}</text>${skin(outline,'var(--metal)')}${measure}<text x="180" y="103" text-anchor="middle" fill="var(--muted)" font-size="11">頭部・穴径・面取りは測定対象外</text></svg>`;
 return visual+side;
}
function diagram(kind){
 if(kind==='connection')return G.connectionDiagram()+G.pitchDiagram();
 if(kind==='nut')return G.diagram('lock').replace('再使用六角ナット','六角ナット');
 if(['bolt','lock','tube'].includes(kind))return G.diagram(kind);
 return original(kind)+G.pitchDiagram();
}
const api={kinds,matches:()=>[],diagram,pitchDiagram:G.pitchDiagram};
if(typeof module!=='undefined')module.exports=api;else root.EngineFastenerGuide=api;
})(typeof globalThis!=='undefined'?globalThis:this);
