export const ERAS = [
  {name:'明治',year:1868,start:'1868-01-01',end:'1912-07-29'},
  {name:'大正',year:1912,start:'1912-07-30',end:'1926-12-24'},
  {name:'昭和',year:1926,start:'1926-12-25',end:'1989-01-07'},
  {name:'平成',year:1989,start:'1989-01-08',end:'2019-04-30'},
  {name:'令和',year:2019,start:'2019-05-01',end:'2199-12-31'}
];
export const pad = n => String(n).padStart(2,'0');
export const localToday = () => {const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;};
export const leap = y => y%4===0&&(y%100!==0||y%400===0);
export const daysInMonth = (y,m) => [31,leap(y)?29:28,31,30,31,30,31,31,30,31,30,31][m-1];
export function validDate(s) {
  if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
  const [y,m,d]=s.split('-').map(Number);return y>=1873&&y<=2199&&m>=1&&m<=12&&d>=1&&d<=daysInMonth(y,m);
}
export function eraDate(s) {
  if(!validDate(s))return '―';
  const e=ERAS.find(e=>s>=e.start&&s<=e.end),[y,m,d]=s.split('-').map(Number);
  return `${e.name}${y-e.year+1===1?'元':y-e.year+1}年${m}月${d}日`;
}
export function eraYear(y) {
  if(!Number.isInteger(y)||y<1868||y>2199)return '―';
  return ERAS.filter(e=>y>=e.year&&y<=+e.end.slice(0,4)).map(e=>`${e.name}${y-e.year+1===1?'元':y-e.year+1}年`).join('／');
}
export function westernYear(name,n) {
  const e=ERAS.find(e=>e.name===name),y=e?.year+n-1;
  return e&&Number.isInteger(n)&&n>=1&&y<=+e.end.slice(0,4)?y:null;
}
export function westernDate(name,n,m,d) {
  const year=westernYear(name,n),e=ERAS.find(e=>e.name===name),date=`${year}-${pad(m)}-${pad(d)}`;
  return year&&validDate(date)&&date>=e.start&&date<=e.end?date:null;
}
export function period(from,to) {
  if(!validDate(from)||!validDate(to))return null;
  const sign=from>to?-1:1,start=sign<0?to:from,end=sign<0?from:to,[y,m,d]=start.split('-').map(Number);
  const add=months=>{const total=y*12+m-1+months,year=Math.floor(total/12),month=total%12+1;return `${year}-${pad(month)}-${pad(Math.min(d,daysInMonth(year,month)))}`;};
  let months=(+end.slice(0,4)-y)*12+ +end.slice(5,7)-m;if(add(months)>end)months--;
  return {sign,years:Math.floor(months/12),months:months%12,days:Math.round((Date.parse(end+'T00:00:00Z')-Date.parse(add(months)+'T00:00:00Z'))/86400000),totalDays:Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000)};
}
export function eraMonth(y,m) {
  if(!Number.isInteger(m)||m<1||m>12||y<1873||y>2199)return '―';
  const first=`${y}-${pad(m)}-01`,last=`${y}-${pad(m)}-${daysInMonth(y,m)}`;
  return ERAS.filter(e=>e.start<=last&&e.end>=first).map(e=>`${e.name}${y-e.year+1===1?'元':y-e.year+1}年${m}月`).join('／');
}
export const MONTHS=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'];
export function dateInfo(date) {
  if(!validDate(date))return null;
  const [y,m,d]=date.split('-').map(Number),time=Date.parse(date+'T00:00:00Z');
  return {english:`${pad(d)} ${MONTHS[m-1]} ${y}`,weekday:'日月火水木金土'[new Date(time).getUTCDay()]+'曜日',ordinal:Math.floor((time-Date.UTC(y,0,1))/86400000)+1};
}
export function recognizeDate(input) {
  if(typeof input!=='string')return null;
  const text=input.normalize('NFKC').trim().toUpperCase();let y,m,d,e,match;
  if((match=text.match(/^(\d{1,2})\s*([A-Z]{3})\s*(\d{4}|\d{2})$/))){d=+match[1];m=MONTHS.indexOf(match[2])+1;y=+match[3]+(match[3].length===2?2000:0);}
  else {
    let value=text;const era=value.match(/^(明治|大正|昭和|平成|令和|M|T|S|H|R)\s*(元|\d{1,3})/);
    if(era){const names={M:'明治',T:'大正',S:'昭和',H:'平成',R:'令和'};e=ERAS.find(e=>e.name===(names[era[1]]||era[1]));y=westernYear(e.name,era[2]==='元'?1:+era[2]);value=value.slice(era[0].length).replace(/^年/,'');if(!y)return null;if(value&&!/^[\s./\-\d]/.test(value))return null;value=value.replace(/^[\s./-]+/,'');}
    else if(/^\d{8}$/.test(value)){y=+value.slice(0,4);m=+value.slice(4,6);d=+value.slice(6);value='';}
    else if(/^\d{6}$/.test(value)){y=+value.slice(0,4);m=+value.slice(4,6);value='';}
    else {match=value.match(/^(\d{4})(?:年|(?=[\s./-])|$)/);if(!match)return null;y=+match[1];value=value.slice(match[0].length).replace(/^[\s./-]+/,'');}
    if(value){match=value.match(/^(\d{1,2})(?:月|[\s./-])?(?:(\d{1,2})日?)?$/);if(!match)return null;m=+match[1];if(match[2]!==undefined)d=+match[2];}
  }
  if(!Number.isInteger(y)||y<1868||y>2199)return null;
  if(m===undefined)return {precision:'year',year:y};
  if(y<1873||m<1||m>12)return null;
  const first=`${y}-${pad(m)}-01`,last=`${y}-${pad(m)}-${daysInMonth(y,m)}`;
  if(d===undefined)return e&&(last<e.start||first>e.end)?null:{precision:'month',year:y,month:m};
  const date=`${y}-${pad(m)}-${pad(d)}`;
  return validDate(date)&&(!e||(date>=e.start&&date<=e.end))?{precision:'day',year:y,month:m,date}:null;
}
export function birthdayStatus(birth,at) {
  if(age(birth,at)===null)return '';
  const anniversary=birth.slice(5)==='02-29'&&!leap(+at.slice(0,4))?'03-01':birth.slice(5);
  return anniversary===at.slice(5)?'today':nextBirthday(birth,at)?.days<=30?'soon':'';
}
export function age(birth,at) {
  if(!validDate(birth)||!validDate(at)||birth>at)return null;
  // Age at the start of the selected date: Feb 29 reaches its anniversary on Mar 1 in common years.
  return +at.slice(0,4)- +birth.slice(0,4)-(at.slice(5)<birth.slice(5)?1:0);
}
export function countedAge(birth,at) {return age(birth,at)===null?null:+at.slice(0,4)- +birth.slice(0,4)+1;}
export function nextBirthday(birth,at) {
  if(age(birth,at)===null)return null;
  const birthday=y=>birth.slice(5)==='02-29'&&!leap(y)?`${y}-03-01`:`${y}-${birth.slice(5)}`;
  let date=birthday(+at.slice(0,4));if(date<=at)date=birthday(+at.slice(0,4)+1);
  return validDate(date)?{date,days:Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(at+'T00:00:00Z'))/86400000),age:age(birth,date)}:null;
}
export function birthYears(n,at) {return Number.isInteger(n)&&n>=0&&validDate(at)?[at.slice(5)==='12-31'?null:+at.slice(0,4)-n-1,+at.slice(0,4)-n].filter(y=>y!==null&&y>=1873):[];}
export function education(birth,at) {
  if(age(birth,at)===null)return {grade:'―',events:[]};
  const y=+birth.slice(0,4)+(birth.slice(5)<='04-01'?6:7),fiscal=+at.slice(0,4)-(at.slice(5)<'04-01'?1:0),n=fiscal-y;
  const grade=n<0?'就学前':n<6?`小学${n+1}年生`:n<9?`中学${n-5}年生`:n<12?`高校${n-8}年生`:n<16?`大学${n-11}年相当`:'大学卒業後相当';
  return {grade,events:[['小学校 入学',y,4],['小学校 卒業',y+6,3],['中学校 入学',y+6,4],['中学校 卒業',y+9,3],['高校 入学',y+9,4],['高校 卒業',y+12,3],['大学 入学',y+12,4],['大学 卒業',y+16,3]]};
}
export const CELEBRATIONS = [[61,'還暦'],[70,'古希'],[77,'喜寿'],[80,'傘寿'],[88,'米寿'],[90,'卒寿'],[99,'白寿'],[100,'百寿']];
export function celebrations(birth,at) {
  const n=countedAge(birth,at);if(n===null)return [];
  return CELEBRATIONS.map(([a,name])=>({name,age:a,year:+birth.slice(0,4)+a-1,current:n===a}));
}
export function anniversaryInfo(start,at) {
  if(!validDate(start)||!validDate(at))return null;
  if(start>at)return {elapsed:null,next:{date:start,days:Math.round((Date.parse(start+'T00:00:00Z')-Date.parse(at+'T00:00:00Z'))/86400000)},today:false};
  return {elapsed:period(start,at),next:nextBirthday(start,at),today:birthdayStatus(start,at)==='today'};
}
export function adultMilestones(birth) {
  if(!validDate(birth))return [];
  const anniversary=n=>{const y=+birth.slice(0,4)+n;return birth.slice(5)==='02-29'&&!leap(y)?`${y}-03-01`:`${y}-${birth.slice(5)}`;};
  const twenty=anniversary(20),eighteen=anniversary(18),change='2022-04-01',adult=twenty<change?twenty:eighteen<change?change:eighteen;
  return [['成人',adult],['二十歳のお祝い',twenty]].filter(([,date])=>validDate(date)).map(([name,date])=>({name,date,age:age(birth,date)}));
}
export function validateBackup(raw) {
  if(!raw||raw.app!=='oyasumi-family'||raw.version!==1||!raw.data||typeof raw.data!=='object')throw Error('対応するバックアップ形式ではありません。');
  const {family,anniversaries,theme,size,sort}=raw.data;
  if(!['auto','light','dark'].includes(theme)||!['normal','large','largest'].includes(size)||!['manual','birthday'].includes(sort))throw Error('設定の形式が不正です。');
  const list=(items,key)=>{if(!Array.isArray(items)||items.length>1000)throw Error('登録データの形式が不正です。');const ids=new Set();return items.map(p=>{if(!p||typeof p.id!=='string'||!p.id.trim()||p.id.length>128||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||p.name.length>40||!validDate(p[key]))throw Error('名前・ID・日付に不正または重複があります。');ids.add(p.id);return {id:p.id,name:p.name,[key]:p[key]};});};
  return {family:list(family,'birth'),anniversaries:list(anniversaries,'date'),theme,size,sort};
}
