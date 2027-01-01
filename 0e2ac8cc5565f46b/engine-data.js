/* ENG is an independent registry. No values may be added without authorized source verification. */
(function(root){
'use strict';
const names={bolt:'ボルト',nut:'ナット',lock:'再使用ナット',tube:'配管継手',connection:'機体・ENG間接続継手',countersunk:'皿頭ねじ',round:'丸頭ねじ',fillister:'フィリスター頭ねじ',socket:'六角穴付きボルト',sheetnut:'薄板ロックナット'};
const notice='未登録：使用許諾のある正規ENG資料による寸法・標準トルク・適用条件・単位の照合が完了していません。機体用の数値は適用しません。';
const tables=Object.fromEntries(Object.entries(names).map(([id,name])=>[id,{name,field:id==='tube'?'管外径':'ねじサイズ',options:['適用条件未登録'],kind:'range',registration:'unverified',note:notice,rows:[],source:{status:'unverified',permission:'unverified'}}]));
for(const [id,t]of Object.entries(tables))t.source.targetTable=id==='lock'?'304':id==='tube'?'306':id==='connection'?'307':'305';
tables.lock.kind='minimum';tables.lock.options=['最低回転抵抗トルク'];tables.lock.note=notice+' 最低回転抵抗を確認する区分です。着座トルク・最大値・再使用可否は推定しません。';
tables.nut.option='ナットの種類';tables.nut.options=['通常ナット（締付）','セルフロッキングナット（締付）'];tables.nut.note=notice+' 通常ナットとセルフロッキングナットの締付値は別条件です。再使用ナットの最低回転抵抗とは区別します。';
tables.sheetnut.kind='angle';tables.sheetnut.field='適用ねじサイズ';tables.sheetnut.options=['指締め後の締付角度'];tables.sheetnut.note=notice+' トルク値ではなく、指締め後の角度指定を扱います。適用ねじサイズも確認保留です。';
for(const id of ['countersunk','round','fillister']){tables[id].verificationHolds=[{thread:'1/4-28',reason:'source-unit-disagreement',resolution:'official-source-required'}];tables[id].note=notice+' 1/4-28は原資料の単位換算が確認保留です。両単位の数値を採用・補正しません。';}
tables.tube.note=notice+' 鋼製配管継手を照合対象とし、他材質には適用しません。';
const api={tables,threads:[],nptOD:{},DIA_WINDOW:.30,PITCH_WINDOW:.03,factors:{},candidates:()=>[],matches:()=>[],notice};
if(typeof module!=='undefined')module.exports=api;else root.EngineFastenerData=api;
})(typeof globalThis!=='undefined'?globalThis:this);
