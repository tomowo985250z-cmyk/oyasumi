/* Original schematic geometry; dimensions and applicability are not certified by these illustrations. */
(function(root){
'use strict';
const D=typeof module!=='undefined'?require('./engine-data.js'):root.EngineFastenerData;
const G=typeof module!=='undefined'?require('./identify.js'):root.FastenerGuide;
const kinds=Object.fromEntries(Object.entries(D.tables).map(([id,t])=>[id,{name:t.name,title:id==='tube'?'管外径を測る':'対応するねじ外径・ピッチを測る',measure:id==='tube'?'管外径':id==='nut'||id==='lock'||id==='sheetnut'?'対応ボルトのねじ外径':'ねじ外径',pitch:id!=='tube',guide:(id==='tube'?'接続する管の外径を測ります。継手本体やナット幅は測りません。':id==='nut'||id==='lock'||id==='sheetnut'?'ナット内径ではなく、対応するボルトの完全ねじ山の山頂間外径とTPIを確認します。':'完全ねじ山の山頂間外径とTPIを確認します。頭部・軸部・面取りは測りません。')+(id==='sheetnut'?' 図は形状例です。指締め後の角度指定として扱い、トルク値へ換算しません。角度・適用条件は未登録です。':' 図は形状例です。寸法・適用条件・標準トルクは未登録です。')+(t.verificationHolds?' 1/4-28の原資料の単位換算は確認保留です。両単位の数値を採用・補正しません。':'')}]));
const light='color-mix(in srgb,var(--metal) 70%,white)',dark='color-mix(in srgb,var(--metal) 60%,var(--metal-line))';
function original(kind){
 const name=kinds[kind].name,id='eng-metal-'+kind;
 const skin=(d,fill=`url(#${id})`,attrs='')=>`<path ${attrs} d="${d}" fill="${fill}" stroke="var(--metal-line)" stroke-width="1.1" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>`;
 const ellipse=(x,y,rx,ry,fill=light,attrs='')=>`<ellipse ${attrs} cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="var(--metal-line)" stroke-width="1.1" vector-effect="non-scaling-stroke"/>`;
 const line=d=>skin(d,'none');
 const points=[];for(let x=156;x<288;x+=12)points.push([x,85],[x+3,85],[x+7,92],[x+10,92]);
 const profile=points.map(([x,y],i)=>`${i?'L':'M'}${x} ${y}`).join('')+'L298 96V128'+points.slice().reverse().map(([x,y])=>`L${x} ${224-y}`).join('')+'Z';
 const thread=skin(profile)+Array.from({length:11},(_,i)=>{const x=156+i*12;return line(`M${x+3} 86Q${x+15} 110 ${x+1} 138`);}).join('');
 const shaft=skin('M105 85H156V139H105Z');
 let head='';
 const cross=(x,y)=>skin(`M${x-5} ${y-25}L${x+1} ${y-26}L${x+5} ${y-5}L${x+14} ${y-8}L${x+16} ${y+2}L${x+7} ${y+5}L${x+11} ${y+25}L${x+5} ${y+27}L${x+1} ${y+7}L${x-9} ${y+10}L${x-11} ${y}L${x-1} ${y-3}Z`,dark,'data-cross-recess=""');
 if(kind==='countersunk')head=skin('M71 65L128 85V139L71 159Z')+ellipse(71,112,19,47)+cross(69,112);
 if(kind==='round')head=skin('M103 66C69 53 44 75 43 111C42 148 70 172 103 158Z')+ellipse(103,112,10,46,dark)+skin('M73 70C44 86 39 134 71 152L81 144C58 126 59 91 84 79Z',light)+cross(65,112);
 if(kind==='fillister')head=skin('M62 69Q88 60 113 69V155Q88 164 62 155Z')+ellipse(62,112,18,43)+skin('M54 83L61 82L75 138L68 140Z',dark,'data-slot-recess=""')+line('M108 72V152');
 if(kind==='socket')head=skin('M58 65H116V159H58Z')+ellipse(58,112,23,47)+skin('M50 91L65 92L75 111L68 132L53 131L43 112Z',dark,'data-socket=""')+line('M50 91L55 110L53 131M55 110L75 111')+line('M112 69V155');
 if(kind==='sheetnut'){
  head=skin('M56 70L91 60L121 88V133L86 161L55 139Z',dark)+skin('M49 69L84 59L114 87V132L79 160L48 138Z',light,'data-thin-nut=""')+ellipse(80,110,20,29,'var(--field)')+skin('M64 91L73 97L68 108L61 102M90 88L87 101L97 106L100 95M94 126L83 121L78 134L86 139M65 127L70 117L60 112L59 123',`url(#${id})`,'data-locking-tabs=""');
  return wrap(head+skin('M135 88L145 82H155V142H145L135 136Z')+skin('M155 85H156V139H155Z')+thread, '対応ボルトのねじ外径');
 }
 return wrap(shaft+thread+head,'ねじ外径');
 function wrap(part,caption){
  const measure='<g data-thread-diameter="" aria-label="完全ねじ山の山頂間外径" fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="M231 85V139M226 93L231 85L236 93M226 131L231 139L236 131"/></g>';
  return `<svg class="diagram" data-eng-part="${kind}" viewBox="0 0 360 230" role="img" aria-label="${name}の斜め立体形状例と${caption}"><defs><linearGradient id="${id}" x2="0" y2="1"><stop stop-color="${light}"/><stop offset=".27" stop-color="${light}"/><stop offset=".6" stop-color="var(--metal)"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs><g transform="translate(10 48) skewY(-14)">${part}${measure}</g><text x="250" y="35" text-anchor="middle" fill="var(--accent)" font-size="14" font-weight="700">${caption}</text><text x="180" y="200" text-anchor="middle" fill="var(--muted)" font-size="11">頭部・穴径・面取りは測定対象外</text><text x="180" y="220" text-anchor="middle" fill="var(--muted)" font-size="10">独自の形状例・縮尺なし・適用は資料で確認</text></svg>`;
 }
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
