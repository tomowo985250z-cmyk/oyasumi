/* Independent ENG reference records, stored only in their checked imperial unit. */
(function(root){
'use strict';
const notice='参考値。個別の整備指定値を優先し、実作業時は適用する管理マニュアルを確認してください。掲載外の数値・条件は推定しません。';
const names={bolt:'ボルト',nut:'ナット',lock:'再使用ナット',tube:'配管継手',connection:'機体・ENG間接続継手',screw:'ねじ（頭部指定なし）',countersunk:'皿頭ねじ',round:'丸頭ねじ',fillister:'フィリスター頭ねじ',socket:'六角穴付きボルト'};
const tables=Object.fromEntries(Object.entries(names).map(([id,name])=>[id,{name,field:id==='tube'?'管外径':'ねじサイズ',options:['締付トルク'],kind:'range',registration:'verified',note:notice,rows:[]}]));
const general=[
 ['8-32',['screw','bolt','nut'],12,15],['8-36',['screw'],17,20],
 ['10-24',['screw'],12,22],['10-24',['bolt','nut'],25,30],
 ['10-32',['screw'],22,26],['10-32',['bolt','nut'],35,40],
 ['1/4-20',['bolt','nut'],60,65],['1/4-28',['countersunk','round','fillister'],55,58],
 ['1/4-28',['bolt','nut','socket'],70,85],['5/16-24',['bolt','nut'],120,150]
];
for(const [id,kinds,low,high]of general)for(const kind of kinds)tables[kind].rows.push({id,label:id,values:kind==='nut'?[[low,high],null]:[[low,high]]});
tables.nut.option='ナットの種類';tables.nut.options=['通常ナット（締付）','セルフロッキングナット（締付）'];tables.nut.note=notice+' 締付と最小ドラグトルク（回転抵抗）は別項目です。未登録の条件には適用しません。';
tables.lock.kind='minimum';tables.lock.options=['最小ドラグトルク（回転抵抗）'];tables.lock.note=notice+' 再使用ナットの最小ドラグトルクであり、締付・着座トルクではありません。再使用可否を単独で判断しません。';
tables.lock.rows=[['8-32',.7],['8-36',.7],['10-24',1],['10-32',1],['1/4-20',2],['1/4-28',2],['5/16-18',3],['5/16-24',3],['3/8-16',5],['3/8-24',5],['7/16-20',8],['1/2-20',10]].map(([id,value])=>({id,label:id,values:[[value]]}));
tables.screw.note=notice+' 頭部形式の指定がないねじの区分です。特定の頭部形式へ転用しません。';
tables.tube.options=['鋼製継手・鋼製カップリング'];tables.tube.note=notice+' 鋼製同士に限ります。他の材質・条件には適用しません。';
tables.tube.rows=[['-2',.125,35,40],['-3',.187,65,100],['-4',.250,80,120],['-5',.312,150,200],['-6',.375,200,250],['-8',.500,325,400],['-10',.625,475,575],['-12',.750,660,780],['-16',1,720,960],['-20',1.250,1200,1500]].map(([id,od,a,b])=>({id,label:id+' ／ 管外径 '+od.toFixed(3)+' in',od,values:[[a,b]]}));
tables.connection.options=['接続継手'];tables.connection.note=notice+' 機体・ENG間の接続継手の区分です。一般の配管継手とは区別します。';
tables.connection.rows=[['3/8-24',25,40],['7/16-20',40,65],['1/2-20',60,80],['3/4-16',150,200],['7/8-14',200,350],['1-1/16-12',300,500]].map(([id,a,b])=>({id,label:id,values:[[a,b]]}));
const threads=[...new Set(Object.entries(tables).filter(([id])=>id!=='tube').flatMap(([,t])=>t.rows.map(r=>r.id)))].map(id=>{const cut=id.lastIndexOf('-'),size=id.slice(0,cut),tpi=Number(id.slice(cut+1)),mm=size==='8'?4.1656:size==='10'?4.826:size.split('-').reduce((sum,x)=>{const[a,b=1]=x.split('/').map(Number);return sum+a/b;},0)*25.4;return{id,mm,tpi,series:'ENG'};});
for(const t of Object.values(tables))for(const r of t.rows)r.unit??='in-lb';
const DIA_WINDOW=.30,PITCH_WINDOW=.03;
function candidates(mm){return Number.isFinite(mm)&&mm>0?threads.filter(r=>Math.abs(r.mm-mm)<=DIA_WINDOW+1e-9).sort((a,b)=>Math.abs(a.mm-mm)-Math.abs(b.mm-mm)||a.tpi-b.tpi):[];}
function matches(mm,pitch,mode='tpi'){return Number.isFinite(pitch)&&pitch>0?candidates(mm).filter(r=>mode==='tpi'?Number.isInteger(pitch)&&r.tpi===pitch:Math.abs(25.4/r.tpi-pitch)<=PITCH_WINDOW+1e-9):[];}
const api={tables,threads,nptOD:{},DIA_WINDOW,PITCH_WINDOW,candidates,matches,notice,factors:{}};
if(typeof module!=='undefined')module.exports=api;else root.EngineFastenerData=api;
})(typeof globalThis!=='undefined'?globalThis:this);
