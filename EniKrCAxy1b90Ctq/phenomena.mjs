import {weatherPhenomena,higherWeatherColor,number} from './core.mjs';
export const PHENOMENA={thunder:{name:'雷・雷雨',icon:'thunder'},fog:{name:'霧',icon:'fog'},mist:{name:'もや',icon:'fog'},rain:{name:'降雨',icon:'rain'}};
export function phenomenonStates(code,raw,rain=null) {
  const kinds=weatherPhenomena(code,raw);
  return Object.fromEntries(Object.keys(PHENOMENA).map(kind=>[kind,kind==='mist'&&typeof raw!=='string'?null:kind==='rain'&&number(rain)!==null&&rain>0?true:kinds===null?kind==='rain'&&number(rain)!==null&&rain>=0?false:null:kinds.includes(kind)]));
}
export function phenomenonWindows(samples,current,step,now) {
  let run=current===true?{active:true,start:null,startKnown:true,color:''}:null,previous=current,last=null;const events=[];
  const close=(end,unknown=false)=>{if(run){events.push({...run,end,unknown,continues:false});run=null;}};
  for(const sample of samples){
    if(number(sample.time)===null||sample.time<=now)continue;
    if(last!==null&&sample.time-last!==step){close(null,true);previous=null;}
    const state=typeof sample.state==='boolean'?sample.state:null;last=sample.time;
    if(state===null){close(null,true);previous=null;continue;}
    if(state){if(!run)run={active:false,start:sample.time,startKnown:previous===false,color:''};run.color=higherWeatherColor(run.color,sample.color||'');}
    else close(sample.time);
    previous=state;
  }
  if(run)events.push({...run,end:null,unknown:previous!==true||last===null,continues:previous===true&&last!==null});
  return events;
}
export function windowText(event,now) {
  const date=t=>new Date(t+32400000).toISOString(),time=t=>(date(t).slice(0,10)!==date(now).slice(0,10)?date(t).slice(5,10).replace('-','/')+' ':'')+date(t).slice(11,16);
  if(event.unknown)return (!event.active&&event.startKnown?time(event.start)+'〜':'')+'終了時刻不明';
  if(event.continues)return (!event.active&&event.startKnown?time(event.start)+'〜':'')+'継続見込み';
  if(event.active)return time(event.end)+'頃まで';
  return event.startKnown?time(event.start)+'〜'+time(event.end):time(event.end)+'頃まで（開始時刻不明）';
}
