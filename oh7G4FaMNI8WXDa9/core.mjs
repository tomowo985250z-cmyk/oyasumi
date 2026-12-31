export const FFT_SIZE=32768,MIN_RPM=300,MAX_RPM=400,MIN_CONFIDENCE=.85,HARMONICS=30,WINDOW_SECONDS=3,UPDATE_MS=250;
export const validRPMRange=(min,max)=>Number.isFinite(min)&&Number.isFinite(max)&&min>0&&max>min;
const clamp=x=>Math.max(0,Math.min(1,x)),gcd=(a,b)=>b?gcd(b,a%b):a;
export function createEstimator(sampleRate,size=FFT_SIZE,sampleCount=size){
 if(!Number.isFinite(sampleRate)||sampleRate<8000||size<1024||(size&(size-1))||!Number.isInteger(sampleCount)||sampleCount<1024||sampleCount>size)throw Error('Invalid FFT configuration');
 const real=new Float64Array(size),imag=new Float64Array(size),window=new Float64Array(size),reverse=new Uint32Array(size),power=new Float64Array(size/2),bits=Math.log2(size),bin=sampleRate/size;
 for(let i=0;i<size;i++){window[i]=i<sampleCount?.5-.5*Math.cos(2*Math.PI*i/(sampleCount-1)):0;let n=i,r=0;for(let j=0;j<bits;j++){r=(r<<1)|(n&1);n>>>=1;}reverse[i]=r;}
 function estimate(samples,blades=3,{minRPM=MIN_RPM,maxRPM=MAX_RPM}={}){
  if(samples.length!==sampleCount||!Number.isInteger(blades)||blades<1||blades>12||!validRPMRange(minRPM,maxRPM))throw Error('Invalid samples, blade count or RPM range');
  const spectrum={levels:new Float32Array(Math.min(size/2,Math.ceil(500/bin)+1)).fill(-100),binHz:bin,peaks:[]},finish=result=>({...result,spectrum}),empty=reason=>finish({rpm:null,confidence:0,harmonics:0,reason});let mean=0,energy=0,clipped=0;
  for(const v of samples){if(!Number.isFinite(v))return empty('音声を取得できません');mean+=v;if(Math.abs(v)>=.98)clipped++;}mean/=sampleCount;
  imag.fill(0);for(let i=0;i<size;i++){const v=i<sampleCount?samples[i]-mean:0;energy+=v*v;real[reverse[i]]=v*window[i];}
  for(let length=2;length<=size;length*=2){const angle=-2*Math.PI/length,wr=Math.cos(angle),wi=Math.sin(angle);for(let start=0;start<size;start+=length){let ar=1,ai=0;for(let j=0;j<length/2;j++){const a=start+j,b=a+length/2,tr=ar*real[b]-ai*imag[b],ti=ar*imag[b]+ai*real[b];real[b]=real[a]-tr;imag[b]=imag[a]-ti;real[a]+=tr;imag[a]+=ti;const nr=ar*wr-ai*wi;ai=ar*wi+ai*wr;ar=nr;}}}
  const min=Math.max(6,minRPM*blades/60),max=maxRPM*blades/60,limit=Math.min(size/2-2,Math.ceil(max*HARMONICS/bin)),plotLimit=spectrum.levels.length-1,noise=[],plotNoise=[];
  for(let i=1;i<=Math.max(limit+1,plotLimit);i++){power[i]=real[i]**2+imag[i]**2;if(i>=4&&i<=limit+1)noise.push(power[i]);if(i*bin>=10&&i<=plotLimit)plotNoise.push(power[i]);if(i<=plotLimit)spectrum.levels[i]=Math.max(-100,Math.min(0,10*Math.log10(Math.max(power[i],1e-24))+20*Math.log10(4/sampleCount)));}
  plotNoise.sort((a,b)=>a-b);const plotFloor=Math.max(1e-24,plotNoise[Math.floor(plotNoise.length/2)]||0),plotPeaks=[];
  const hann=u=>Math.abs(u)<1e-8?1:Math.abs(Math.abs(u)-1)<1e-8?.5:Math.abs(Math.sin(Math.PI*u)/(Math.PI*u*(1-u*u)));
  const peakAt=i=>{const a=Math.sqrt(power[i-1]),b=Math.sqrt(power[i]),c=Math.sqrt(power[i+1]);let offset;
   if(sampleCount===size)offset=2*(c-a)/(a+2*b+c)||0;
   else{const ratio=Math.log(c/a),scale=(sampleCount-1)/size;let lo=-.5,hi=.5;for(let k=0;k<18;k++){const d=(lo+hi)/2,model=Math.log(hann((1-d)*scale)/hann((1+d)*scale));if(model<ratio)lo=d;else hi=d;}offset=(lo+hi)/2;}
   return {frequency:(i+Math.max(-.5,Math.min(.5,offset)))*bin,power:power[i]};};
  for(let i=Math.max(2,Math.ceil(10/bin));i<plotLimit;i++)if(power[i]>power[i-1]&&power[i]>=power[i+1]&&power[i]>plotFloor*20&&spectrum.levels[i]>-90)plotPeaks.push(peakAt(i));
  plotPeaks.sort((a,b)=>b.power-a.power);spectrum.peaks=plotPeaks.filter(p=>p.frequency>=10&&p.frequency<=500&&p.power>=(plotPeaks[0]?.power||0)*.01).slice(0,5).map(p=>({frequency:p.frequency,db:10*Math.log10(p.power)+20*Math.log10(4/sampleCount)}));
  if(Math.sqrt(energy/sampleCount)<.0001)return empty('音が小さすぎます');if(clipped/sampleCount>.01)return empty('音が大きすぎます');
  noise.sort((a,b)=>a-b);const floor=Math.max(1e-24,noise[Math.floor(noise.length*.5)]||0),peaks=[],radius=Math.ceil(8*size/sampleCount);
  for(let i=2;i<limit;i++)if(power[i]>power[i-1]&&power[i]>=power[i+1]&&power[i]>Math.max(floor*20,(sampleCount/4*10**(-90/20))**2)){
   // A local noise floor preserves weak lines without a strongest-peak cutoff.
   const nearby=[];for(let j=Math.max(1,i-radius);j<=Math.min(limit,i+radius);j++)if(Math.abs(j-i)>2*size/sampleCount)nearby.push(power[j]);nearby.sort((a,b)=>a-b);const local=Math.max(floor,nearby[Math.floor(nearby.length*.2)]||0);if(power[i]<local*12)continue;
   peaks.push({...peakAt(i),snr:10*Math.log10(power[i]/local)});
  }
  peaks.sort((a,b)=>b.power-a.power);
  // Reject the predictable Hann side lobes of stronger lines, not weak remote harmonics.
  for(let i=peaks.length-1;i>=0;i--)if(peaks.slice(0,Math.min(i,32)).some(p=>{const u=Math.abs(p.frequency-peaks[i].frequency)*sampleCount/sampleRate;return u<2||peaks[i].power<p.power*4/(Math.PI*u*(u*u-1))**2;}))peaks.splice(i,1);
  peaks.length=Math.min(peaks.length,144);if(peaks.length<3)return empty('高調波が足りません');
  const total=peaks.reduce((sum,p)=>sum+p.power,0),candidates=[];
  const ordered=[...peaks].sort((a,b)=>a.frequency-b.frequency),tolerance=target=>Math.max(sampleRate/sampleCount*.2,target*.0008);
  const match=frequency=>{const used=new Set(),found=[];for(let h=1;h<=HARMONICS;h++){const target=frequency*h;let lo=0,hi=ordered.length;while(lo<hi){const mid=(lo+hi)>>>1;if(ordered[mid].frequency<target)lo=mid+1;else hi=mid;}let best=null;for(let j=Math.max(0,lo-1);j<=Math.min(ordered.length-1,lo);j++){const p=ordered[j];if(!used.has(p)&&Math.abs(p.frequency-target)<=tolerance(target)&&(!best||Math.abs(p.frequency-target)<Math.abs(best.frequency-target)))best=p;}if(best){used.add(best);found.push({h,peak:best});}}return found;};
  const seeds=new Map(),add=frequency=>{if(Number.isFinite(frequency)&&frequency>=min&&frequency<=max){const key=Math.round(frequency/(bin*.03));if(!seeds.has(key))seeds.set(key,frequency);}};add(min);add(max);
  for(const peak of peaks)for(let divisor=1;divisor<=HARMONICS;divisor++)add(peak.frequency/divisor);
  const strong=peaks.slice(0,16);for(let i=0;i<strong.length;i++)for(let j=i+1;j<strong.length;j++)for(let gap=1;gap<HARMONICS;gap++)add(Math.abs(strong[i].frequency-strong[j].frequency)/gap);
  const shortlist=[...seeds.values()].map(frequency=>({frequency,found:match(frequency)})).filter(c=>c.found.length>=3).sort((a,b)=>b.found.reduce((s,m)=>s+Math.min(40,m.peak.snr),0)-a.found.reduce((s,m)=>s+Math.min(40,m.peak.snr),0)).slice(0,96);
  for(let {frequency} of shortlist){
   let found=match(frequency);if(found.length<3)continue;
   for(let pass=0;pass<2;pass++){const weight=found.reduce((sum,m)=>sum+Math.sqrt(m.peak.power),0),meanH=found.reduce((sum,m)=>sum+m.h*Math.sqrt(m.peak.power),0)/weight,meanF=found.reduce((sum,m)=>sum+m.peak.frequency*Math.sqrt(m.peak.power),0)/weight,spread=found.reduce((sum,m)=>sum+(m.h-meanH)**2*Math.sqrt(m.peak.power),0);frequency=found.reduce((sum,m)=>sum+(m.h-meanH)*(m.peak.frequency-meanF)*Math.sqrt(m.peak.power),0)/spread;found=match(frequency);if(found.length<3)break;}
   // Allow only up to 0.002 RPM of interpolation drift at inclusive range limits.
   if(frequency<min&&(min-frequency)*60/blades<=.002)frequency=min;if(frequency>max&&(frequency-max)*60/blades<=.002)frequency=max;
   if(found.length<3||found.reduce((g,m)=>gcd(g,m.h),0)!==1)continue;
   const rpm=frequency*60/blades;if(rpm<minRPM||rpm>maxRPM)continue;
   const coverage=found.reduce((sum,m)=>sum+m.peak.power,0)/total,error=found.reduce((sum,m)=>sum+Math.abs(m.peak.frequency-m.h*frequency)/tolerance(m.h*frequency),0)/found.length,snr=found.reduce((sum,m)=>sum+m.peak.snr,0)/found.length;
   const masked=found.length>=6&&snr>=18&&error<.3,confidence=clamp(.45*Math.max(coverage,masked?.85:0)+.25*Math.min(1,(found.length-2)/3)+.2*(1-clamp(error))+.1*clamp((snr-12)/24));
   candidates.push({rpm,confidence,harmonics:found.length,coverage,masked,error,reason:''});
  }
  candidates.sort((a,b)=>b.confidence-a.confidence);const best=candidates[0];if(!best)return empty('設定範囲内の高調波がありません');
  const distinct=[];for(const c of candidates)if(!distinct.some(d=>Math.abs(c.rpm-d.rpm)/d.rpm<.005))distinct.push(c);
  if(best.confidence<.5)return empty('高調波の一致が不十分です');
  const alternatives=distinct.slice(0,3).map(({rpm,confidence,harmonics})=>({rpm,confidence,harmonics})),competitor=distinct.slice(1).find(c=>c.harmonics>=Math.max(3,Math.ceil(best.harmonics*.6))&&c.confidence>best.confidence-.08&&(c.coverage>.25||c.masked));
  if((best.coverage<.65&&!best.masked)||best.error>.3||competitor||best.confidence<MIN_CONFIDENCE)return finish({rpm:null,candidateRPM:best.rpm,candidates:alternatives,confidence:Math.min(best.confidence,competitor ? .5 : MIN_CONFIDENCE-.01),harmonics:best.harmonics,reason:'推定候補・周期音を特定できません'});
  return finish({...best,candidates:alternatives});
 }
 return {estimate,size,sampleRate};
}
