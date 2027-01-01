/* Original schematic geometry; dimensions and applicability are not certified by these illustrations. */
(function(root){
'use strict';
const D=typeof module!=='undefined'?require('./engine-data.js'):root.EngineFastenerData;
const G=typeof module!=='undefined'?require('./identify.js'):root.FastenerGuide;
const kinds=Object.fromEntries(Object.entries(D.tables).map(([id,t])=>[id,{name:t.name,title:id==='tube'?'管外径を測る':'対応するねじ外径・ピッチを測る',measure:id==='tube'?'管外径':id==='nut'||id==='lock'?'対応ボルトのねじ外径':'ねじ外径',pitch:id!=='tube',guide:(id==='tube'?'接続する管の外径を測ります。継手本体やナット幅は測りません。':id==='nut'||id==='lock'?'ナット内径ではなく、対応するボルトの完全ねじ山の山頂間外径とTPIを確認します。':'完全ねじ山の山頂間外径とTPIを確認します。頭部・軸部・面取りは測りません。')+' 図は形状例です。規格・材質・適用条件を確認してください。'}]));
const light='color-mix(in srgb,var(--metal) 64%,white)',dark='color-mix(in srgb,var(--metal) 60%,#22332c)',deep='color-mix(in srgb,var(--metal) 34%,#182b23)';
function original(kind){
 const name=kinds[kind].name,id='eng-metal-'+kind,caption='ねじ外径';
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
  const groove=skin('M-16 -5C0 -11 19 -10 34 -4Q42 -1 46 3L45 10Q38 5 31 3C15 -3 -2 -3 -16 3Z',dark,'data-slot-recess="" data-domed-slot="" data-slot-rotation="90"')+
   skin('M-16 -1C0 -7 18 -6 33 0Q41 3 45 7L45 10Q38 5 31 3C15 -3 -2 -3 -16 3Z',deep,'data-slot-floor=""')+
   line('M-16 -5C0 -11 19 -10 34 -4Q42 -1 46 3',deep,1.6)+line('M-16 3C-2 -3 15 -3 31 3Q38 5 45 10',light,.9);
  part=`<defs><radialGradient id="${id}-dome-face" cx=".3" cy=".28" r=".85"><stop stop-color="${light}"/><stop offset=".55" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs>`+
   thread(26,240)+skin(dome,`url(#${id}-dome-face)`,'data-rounded-head=""')+line('M40 -20Q48 0 40 20',deep,1.1)+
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
 part=`<g transform="translate(68 108) rotate(-20)">${part}</g>`;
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
 if(!kinds[kind])return '';
 if(kind==='screw')return G.diagram('bolt')+G.pitchDiagram();
 if(kind==='connection')return G.connectionDiagram()+G.pitchDiagram();
 if(kind==='nut')return G.diagram('lock').replace('再使用六角ナット','六角ナット');
 if(['bolt','lock','tube'].includes(kind))return G.diagram(kind);
 return original(kind)+G.pitchDiagram();
}
function matches(kind,input){const t=D.tables[kind];if(!t||t.registration!=='verified')return [];if(kind==='tube')return t.rows.filter(r=>Number.isFinite(input.mm)&&Math.abs(r.od*25.4-input.mm)<=D.DIA_WINDOW+1e-9);const ids=new Set(D.matches(input.mm,input.pitch,input.mode).map(r=>r.id));return t.rows.filter(r=>ids.has(r.id));}
const api={kinds,matches,diagram,pitchDiagram:G.pitchDiagram};
if(typeof module!=='undefined')module.exports=api;else root.EngineFastenerGuide=api;
})(typeof globalThis!=='undefined'?globalThis:this);
