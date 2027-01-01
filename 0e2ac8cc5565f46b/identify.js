/* Identification uses only dimensions already present in the supplied tables. */
(function(root){
'use strict';
const D=typeof module!=='undefined'?require('./data.js'):root.FastenerData;
const kinds={
 bolt:{name:'ボルト・ナット'},
 tube:{name:'配管継手',title:'管外径を測る',measure:'管外径',guide:'管の外側から反対側の外側までを測定します。継手本体やナットの外径ではありません。材質・継手の適用条件は検索先で確認してください。'},
 hose:{name:'ホース継手',title:'ホース内径・継手サイズを確認',measure:'ホース内径',size:true,guide:'ホースの穴の内側同士を測るか、刻印・資料の継手サイズを選択します。両方入力した場合は一致する候補だけを表示します。外径やナット幅は使用しません。'},
 jam:{name:'Oリング付き継手',title:'ねじ外径・ピッチを測る',measure:'ねじ外径',pitch:true,guide:'ねじ山の頂点同士の外径とピッチを確認します。Oリング径ではありません。鋼製・ストレートねじ・Oリングボス等の適用条件は寸法と別に確認してください。'},
 pitot:{name:'ナイロン継手',title:'管外径・ねじ寸法を確認',measure:'管外径',thread:true,pitch:true,guide:'接続する管の外径と、継手のねじ外径・ピッチをそれぞれ確認します。掲載された指定ナイロン継手に限る候補であり、材質や部品の適合を寸法だけで確定できません。'},
 plug:{name:'管用ねじプラグ',title:'ねじ寸法・テーパー・規格を確認',size:true,spec:true,guide:'刻印・図面で呼びねじ寸法、山数、テーパーとNPT規格を照合してください。呼び径を実測外径として扱わず、他規格を推定しません。全サイズのトルク値は照合保留です。'},
 gasket:{name:'圧潰式ガスケット',title:'対応ねじのピッチを確認',pitch:true,guide:'ガスケットを取り付ける部品のねじ山数またはピッチを確認します。ガスケットの径や厚さではありません。検索先は材質別の締付角度であり、トルク値ではありません。'},
 lock:{name:'再使用ナット',title:'対応ボルトの外径・ピッチを測る',measure:'対応ボルトのねじ外径',pitch:true,guide:'ナット内径ではなく、対応するボルトのねじ外径とピッチを確認します。再使用時の最低回転抵抗は締付トルクとは別で、掲載値は全て照合保留です。'}
};
const fraction=s=>{const m=String(s).match(/\d+(?:\/\d+)?/);if(!m)return null;const [a,b=1]=m[0].split('/').map(Number);return a/b;};
function diameter(kind,row){const inches=fraction(kind==='pitot'?row.id:row.label.split('／')[1]);return inches===null?null:inches*25.4;}
function thread(kind,row){const id=kind==='jam'?row.label.split('／')[1].trim():kind==='pitot'?row.label.split('／')[1].trim():row.id;return D.threads.find(t=>t.id===id)||null;}
const near=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)&&a>0&&Math.abs(a-b)<=D.DIA_WINDOW+1e-9;
function matches(kind,input){
 const config=kinds[kind];if(!config||kind==='bolt')return [];
 return D.tables[kind].rows.filter(row=>{
  if(config.spec)return input.size===row.id&&input.standard==='NPT'&&input.taper==='confirmed';
  if(config.measure){if(kind==='jam'||kind==='lock'){const t=thread(kind,row);if(!t||!near(input.mm,t.mm))return false;}
   else if(kind==='hose'){if(!Number.isFinite(input.mm)&&!input.size)return false;if(Number.isFinite(input.mm)&&!near(input.mm,diameter(kind,row)))return false;if(input.size&&input.size!==row.id)return false;}
   else if(!near(input.mm,diameter(kind,row)))return false;}
  if(config.thread){const t=thread(kind,row);if(!t||!near(input.threadMM,t.mm))return false;}
  if(config.pitch){const t=kind==='gasket'?Number(row.id):thread(kind,row)?.tpi;if(!t||!Number.isFinite(input.pitch)||input.pitch<=0)return false;if(input.mode==='mm'){if(Math.abs(25.4/t-input.pitch)>D.PITCH_WINDOW+1e-9)return false;}else if(!Number.isInteger(input.pitch)||input.pitch!==t)return false;}
  return true;
 });
}
// Same metal fill and green measurement arrows as the original bolt illustrations.
const arrow=(x,y1,y2)=>`<path d="M${x} ${y1}V${y2}m-5 ${y1-y2+8} 5-8 5 8m-10 ${y2-y1-16} 5 8 5-8"/>`;
const label=(text,x=160,y=131)=>`<text x="${x}" y="${y}" text-anchor="middle" fill="var(--accent)" font-size="13" font-weight="700">${text}</text>`;
const metal=body=>`<g fill="var(--metal)" stroke="var(--metal-line)" stroke-width="1.7" stroke-linejoin="round">${body}</g>`;
const green=body=>`<g fill="none" stroke="var(--accent)" stroke-width="2.8" stroke-linecap="round">${body}</g>`;
const teeth=()=>Array.from({length:13},(_,i)=>`M${142+i*8} 45l-7 55`).join(' ');
const pitch=()=>metal('<path d="M20 90 40 60 60 90 80 60 100 90 120 60 140 90 160 60 180 90 200 60 220 90 240 60 260 90 280 60 300 90V112H20Z"/>')+green('<path d="M120 60V20M160 60V20M120 29H160M128 24l-8 5 8 5M152 24l8 5-8 5"/>')+label('隣り合う山の頂点間＝1ピッチ',160,16);
function diagram(kind){
 let body='';
 if(kind==='tube'||kind==='hose'){const inner=kind==='hose',a=inner?52:32,b=inner?94:114;body=metal('<rect x="55" y="32" width="205" height="82" rx="4"/><rect x="55" y="52" width="205" height="42" fill="var(--panel)"/><ellipse cx="55" cy="73" rx="25" ry="41"/><ellipse cx="55" cy="73" rx="13" ry="21" fill="var(--panel)"/>')+green(`<path d="M260 ${a}H292M260 ${b}H292"/>${arrow(285,a,b)}`)+label(inner?'穴の内側同士：ホース内径':'管の外側同士：管外径');}
 else if(kind==='gasket')body=pitch();
 else if(kind==='plug')body=metal('<path d="M35 38H85V108H35ZM85 40 260 52V94L85 106Z"/><path d="M95 43 85 102M112 44 102 102M129 45 119 101M146 46 136 99M163 47 153 98M180 48 170 97M197 49 187 96M214 50 204 95M231 51 221 94M248 52 238 93"/>')+green(`<path d="M95 20 260 32M95 125 260 113M95 29V45M260 37V52"/>${arrow(275,52,94)}`)+label('ねじ寸法・テーパー・規格を資料照合',160,141);
 else{body=metal('<path d="M40 40H108V106H40ZM108 46H251V100H108Z"/><path d="'+teeth()+'"/>');if(kind==='jam')body+=metal('<ellipse cx="116" cy="73" rx="7" ry="33" fill="var(--panel)"/>')+label('Oリングではなくねじを測定',150,18);else if(kind==='pitot')body=metal('<path d="M25 48H85V98H25ZM85 40H138V106H85ZM138 46H251V100H138Z"/><path d="'+teeth()+'"/>')+green(`<path d="M25 48H12M25 98H12"/>${arrow(18,48,98)}`)+label('管外径',43,130);body+=green(`<path d="M246 46H294M246 100H294"/>${arrow(285,46,100)}`)+label(kind==='lock'?'対応ボルトのねじ外径・ピッチ':'ねじ外径・ピッチ',kind==='pitot'?222:160,130);}
 const svg=`<svg class="diagram" viewBox="0 0 320 148" role="img" aria-label="${kinds[kind].title}">${body}</svg>`;
 return svg+((kind==='jam'||kind==='pitot'||kind==='lock')?`<svg class="diagram pitch-detail" viewBox="0 0 320 124" role="img" aria-label="ねじピッチの測定箇所">${pitch()}</svg>`:'');
}
const api={kinds,matches,diagram};if(typeof module!=='undefined')module.exports=api;else root.FastenerGuide=api;
})(typeof globalThis!=='undefined'?globalThis:this);
