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
export const zodiac = y => '子丑寅卯辰巳午未申酉戌亥'[((y-4)%12+12)%12];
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
export function unlucky(birth,at,sex) {
  const n=countedAge(birth,at);if(n===null)return [];
  return (sex==='female'?[19,33,37,61]:[25,42,61]).map(a=>({age:a,year:+birth.slice(0,4)+a-1,state:n===a?'本厄':n===a-1?'前厄':n===a+1?'後厄':''}));
}
export function elapsed(from,to) {
  if(!validDate(from)||!validDate(to))return null;
  const sign=from>to?-1:1,a=sign<0?to:from,b=sign<0?from:to;
  return {years:age(a,b)*sign,days:Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000)};
}
