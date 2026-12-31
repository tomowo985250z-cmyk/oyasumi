import assert from 'node:assert/strict';
import {nextBirthday} from './core.mjs';
import {westernDate,period} from './core.mjs';
import {eraDate,eraYear,westernYear,age,education,validDate,daysInMonth,countedAge,birthYears,celebrations,unlucky,elapsed,zodiac} from './core.mjs';
for(const [before,after,last,first] of [['1912-07-29','1912-07-30','明治45','大正元'],['1926-12-24','1926-12-25','大正15','昭和元'],['1989-01-07','1989-01-08','昭和64','平成元'],['2019-04-30','2019-05-01','平成31','令和元']]){assert.ok(eraDate(before).startsWith(last));assert.ok(eraDate(after).startsWith(first));}
assert.equal(eraYear(2019),'平成31年／令和元年');assert.equal(eraYear(1989),'昭和64年／平成元年');assert.equal(westernYear('平成',31),2019);assert.equal(westernYear('平成',32),null);assert.equal(westernYear('昭和',1),1926);assert.equal(westernYear('明治',1),1868);
assert.equal(validDate('1900-02-29'),false);assert.equal(validDate('2000-02-29'),true);assert.equal(validDate('2100-02-29'),false);assert.equal(validDate('2026-13-01'),false);assert.equal(validDate('2026-04-31'),false);assert.equal(daysInMonth(2024,2),29);
assert.equal(age('2000-02-29','2025-02-28'),24);assert.equal(age('2000-02-29','2025-03-01'),25);assert.equal(age('2000-02-29','2024-02-28'),23);assert.equal(age('2000-02-29','2024-02-29'),24);assert.equal(age('2026-12-31','2026-12-30'),null);assert.equal(age('2026-12-31','2026-12-31'),0);assert.equal(age('2000-01-01','2026-12-31'),26);
assert.equal(education('2020-04-01','2026-03-31').grade,'就学前');assert.equal(education('2020-04-01','2026-04-01').grade,'小学1年生');assert.equal(education('2020-04-02','2026-04-01').grade,'就学前');assert.equal(education('2020-04-02','2027-04-01').grade,'小学1年生');assert.equal(education('2020-02-29','2032-04-01').grade,'中学1年生');assert.deepEqual(education('2030-01-01','2026-01-01').events,[]);
assert.equal(countedAge('1985-12-31','2026-01-01'),42);assert.equal(unlucky('1985-12-31','2026-01-01','male').find(e=>e.age===42).state,'本厄');assert.equal(unlucky('1985-12-31','2025-01-01','male').find(e=>e.age===42).state,'前厄');assert.equal(unlucky('1985-12-31','2027-01-01','male').find(e=>e.age===42).state,'後厄');assert.equal(celebrations('1966-12-31','2026-01-01')[0].current,true);
assert.deepEqual(birthYears(26,'2026-12-31'),[2000]);assert.deepEqual(elapsed('2024-02-28','2024-03-01'),{years:0,days:2});assert.deepEqual(elapsed('2026-01-01','2025-01-01'),{years:-1,days:-365});assert.equal(zodiac(2026),'午');
console.log('PASS era boundaries/first years, leap/century days, birthdays/future ages, Apr 1/2 and fiscal school boundaries, school years, counted ages, celebrations/yakudoshi, elapsed dates and zodiac');
assert.deepEqual(education('2000-04-02','2026-12-31').events.slice(0,4),[['小学校 入学',2007,4],['小学校 卒業',2013,3],['中学校 入学',2013,4],['中学校 卒業',2016,3]]);
assert.deepEqual(birthYears(26,'2026-06-01'),[1999,2000]);
assert.deepEqual(nextBirthday('2000-02-29','2025-02-28'),{date:'2025-03-01',days:1,age:25});
assert.deepEqual(nextBirthday('2000-02-29','2024-02-28'),{date:'2024-02-29',days:1,age:24});
assert.deepEqual(nextBirthday('2000-02-29','2025-03-01'),{date:'2026-03-01',days:365,age:26});
assert.deepEqual(nextBirthday('2000-01-01','2026-12-31'),{date:'2027-01-01',days:1,age:27});
assert.equal(nextBirthday('2030-01-01','2026-12-31'),null);
console.log('PASS next birthday: year rollover, leap/common years, birthday today and future birth');
assert.equal(westernDate('平成',31,4,30),'2019-04-30');assert.equal(westernDate('平成',31,5,1),null);assert.equal(westernDate('令和',1,4,30),null);assert.equal(westernDate('令和',1,5,1),'2019-05-01');assert.equal(westernDate('昭和',1,12,24),null);assert.equal(westernDate('昭和',1,12,25),'1926-12-25');assert.equal(westernDate('大正',1,7,29),null);assert.equal(westernDate('大正',1,7,30),'1912-07-30');assert.equal(westernDate('平成',12,2,29),'2000-02-29');assert.equal(westernDate('明治',33,2,29),null);assert.equal(westernDate('存在しない元号',1,1,1),null);
for(const [start,end,expected]of [['2026-01-31','2026-02-28',[0,1,0,28]],['2024-02-29','2025-02-28',[1,0,0,365]],['2026-01-31','2026-03-30',[0,1,30,58]],['2019-04-30','2019-05-01',[0,0,1,1]],['2026-12-31','2027-01-01',[0,0,1,1]],['2026-01-01','2026-01-01',[0,0,0,0]]]){const p=period(start,end);assert.deepEqual([p.years,p.months,p.days,p.totalDays],expected);if(start!==end)assert.deepEqual(period(end,start),{...p,sign:-1,totalDays:-p.totalDays});}
assert.equal(period('2026-02-30','2026-03-01'),null);console.log('PASS date conversion at each modern era boundary and leap days; independent calendar periods, month-end clamps, reverse/equal dates and total days');
