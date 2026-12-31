import assert from 'node:assert/strict';
import {createEstimator,FFT_SIZE,MIN_CONFIDENCE,validRPMRange} from './core.mjs';
let seed=42,count=0,maxError=0;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*2-1);
function signal(rate,frequencies,amplitudes,noise=0,phase=0){return Float32Array.from({length:rate*3},(_,i)=>frequencies.reduce((sum,f,j)=>sum+amplitudes[j]*Math.sin(2*Math.PI*f*i/rate+phase+j*.23),noise*random()));}
for(const rate of process.env.ROTOR_EXTENDED?[]:[44100,48000]){
 const engine=createEstimator(rate,2**Math.ceil(Math.log2(rate*3)),rate*3),estimate=(samples,blades=3,range={minRPM:119,maxRPM:2401})=>engine.estimate(samples,blades,range);
 for(const blades of [2,3,4,6,12])for(const rpm of [180,300,377.4,540,800,1200,2399])for(const phase of [0,.7]){
  const fundamental=rpm*blades/60,result=estimate(signal(rate,[1,2,3,4,5].map(h=>fundamental*h),[.14,.1,.08,.06,.04],.025,phase),blades);
  assert.notEqual(result.rpm,null,`${rate}Hz / ${rpm}RPM / ${blades} blades`);const error=Math.abs(result.rpm-rpm)/rpm;maxError=Math.max(maxError,error);assert.ok(error<.004,JSON.stringify({rate,blades,rpm,result,error}));assert.ok(result.confidence>=MIN_CONFIDENCE);count++;
 }
 for(const rpm of [120,2400]){const f=rpm*3/60,result=estimate(signal(rate,[f,f*2,f*3,f*4],[.15,.1,.08,.06]),3);assert.ok(result.rpm!==null&&Math.abs(result.rpm-rpm)<.6);maxError=Math.max(maxError,Math.abs(result.rpm-rpm)/rpm);count++;}
 for(const [name,frequencies,amplitudes,noise]of [
  ['missing fundamental',[42,63,84,105],[.2,.15,.12,.1],.02],
  ['dominant third harmonic',[21,42,63,84],[.01,.03,.3,.02],.01],
  ['loud broadband noise',[21,42,63,84],[.12,.09,.07,.06],.3]
 ]){const result=estimate(signal(rate,frequencies,amplitudes,noise),3);assert.ok(result.rpm!==null&&Math.abs(result.rpm-420)<1,name+JSON.stringify(result));maxError=Math.max(maxError,Math.abs(result.rpm-420)/420);count++;}
 for(const [name,frequencies,amplitudes,noise]of [
  ['silence',[],[],0],['quiet',[21,42,63],[.000001,.000001,.000001],0],
  ['single tone',[21],[.3],0],['two harmonics',[21,42],[.2,.2],0],
  ['unrelated tones',[23,87,193,314],[.1,.1,.1,.1],0],['noise',[],[],.3],
  ['overlapping rotors',[21,42,63,84,31,62,93,124],Array(8).fill(.08),0]
 ]){const result=estimate(signal(rate,frequencies,amplitudes,noise),3);assert.equal(result.rpm,null,name+JSON.stringify(result));count++;}
 for(const rpm of [301,350,399]){const f=rpm*3/60,result=engine.estimate(signal(rate,[f,f*2,f*3,f*4],[.14,.1,.08,.06],.02),3);assert.ok(result.rpm!==null&&result.rpm>=300&&result.rpm<=400&&Math.abs(result.rpm-rpm)<1);count++;}
 for(const rpm of [300,400]){const f=rpm*3/60,result=engine.estimate(signal(rate,[f,f*2,f*3,f*4],[.14,.1,.08,.06]),3);assert.ok(result.rpm!==null&&result.rpm>=300&&result.rpm<=400&&Math.abs(result.rpm-rpm)<.01,'Inclusive default limit '+rpm);count++;}
 for(const rpm of [299.9,400.1]){const f=rpm*3/60;assert.equal(engine.estimate(signal(rate,[f,f*2,f*3,f*4],[.14,.1,.08,.06]),3).rpm,null,'Outside default limit '+rpm);count++;}
 for(const rpm of [280,420,700]){const f=rpm*3/60;assert.equal(engine.estimate(signal(rate,[f,f*2,f*3,f*4],[.14,.1,.08,.06],.02),3).rpm,null,'Default range excludes '+rpm);count++;}
 const clipped=Float32Array.from({length:rate*3},(_,i)=>i%4<2?1:-1);assert.equal(estimate(clipped,3).rpm,null);
 for(const [rpm,blades,minRPM,maxRPM]of [[60,12,30,100],[3600,3,300,7000],[8000,3,5000,10000],[40000,3,30000,60000]]){
  const f=rpm*blades/60,result=estimate(signal(rate,[f,f*2,f*3,f*4,f*5],[.14,.1,.08,.06,.04],.03),blades,{minRPM,maxRPM});assert.ok(result.rpm!==null&&Math.abs(result.rpm-rpm)/rpm<.004,JSON.stringify({rpm,result}));count++;
 }
 const missing=estimate(signal(rate,[63,84,126,147],[.13,.12,.08,.06],.03),3);assert.ok(missing.rpm!==null&&Math.abs(missing.rpm-420)<1,'Non-consecutive harmonic gaps');count++;
 for(const frequencies of [[21,44,68,93],[40,65,90,115]]){assert.equal(estimate(signal(rate,frequencies,[.14,.1,.08,.06],.01),3).rpm,null,'Non-harmonic spacing is not a rotor');count++;}
 const rangeInput=signal(rate,[21,42,63,84],[.14,.1,.08,.06],.03),outside=estimate(rangeInput,3,{minRPM:500,maxRPM:1000});assert.equal(outside.rpm,null);assert.ok(outside.spectrum.peaks.some(p=>Math.abs(p.frequency-21)<.1));assert.ok(outside.spectrum.peaks.every(p=>p.frequency>=10&&p.frequency<=500));assert.ok(outside.spectrum.levels.length*outside.spectrum.binHz>=500);assert.ok(outside.spectrum.levels.every(Number.isFinite));count++;
 const narrow=estimate(rangeInput,3,{minRPM:10,maxRPM:20});assert.equal(narrow.rpm,null);assert.ok(narrow.spectrum.peaks.some(p=>Math.abs(p.frequency-42)<.1),'Spectrum is independent of the selected RPM range');count++;
 const tone=estimate(signal(rate,[21],[.2]),3);assert.equal(tone.rpm,null);assert.equal(tone.spectrum.peaks.length,1);assert.ok(Math.abs(tone.spectrum.peaks[0].frequency-21)<.1);count++;
 for(const [minRPM,maxRPM]of [[0,2400],[500,100],[100,100],[NaN,100],[100,Infinity]])assert.throws(()=>estimate(rangeInput,3,{minRPM,maxRPM}));
 const input=signal(rate,[21,42,63,84],[.14,.1,.08,.06]);assert.ok(Math.abs(estimate(input,6).rpm-210)<1);assert.throws(()=>estimate(input,0));assert.throws(()=>estimate(input,3.5));input[123]=NaN;assert.equal(estimate(input,3).rpm,null);
}
for(const rate of [44100,48000]){
 const engine=createEstimator(rate,2**Math.ceil(Math.log2(rate*3)),rate*3);
 for(const rpm of [301,330,350,367.6,384,399]){
  const high=Array.from({length:22},(_,i)=>i+9),frequencies=high.map(h=>rpm*3/60*h),samples=signal(rate,frequencies,high.map(()=>.012),.025),r=engine.estimate(samples);
  assert.ok(r.rpm!==null&&Math.abs(r.rpm-rpm)<.1,`9th–30th only: ${rpm}: ${JSON.stringify({...r,spectrum:undefined})}`);assert.ok(r.harmonics>=20);count++;
  const weak=signal(rate,[47.31,...frequencies],[.4,...high.map(()=>.002)],.008),masked=engine.estimate(weak);
  assert.ok(masked.rpm!==null&&Math.abs(masked.rpm-rpm)<.1,`Masked harmonics: ${rpm}: ${JSON.stringify({...masked,spectrum:undefined})}`);count++;
 }
 const both=[367.6,384].flatMap(rpm=>Array.from({length:21},(_,i)=>rpm*3/60*(i+10))),ambiguous=engine.estimate(signal(rate,both,both.map(()=>.008),.004));
 assert.equal(ambiguous.rpm,null,'Competing close candidates cannot be confirmed');assert.ok(ambiguous.candidateRPM);assert.ok(ambiguous.candidates.some(c=>Math.abs(c.rpm-367.6)<.2));assert.ok(ambiguous.candidates.some(c=>Math.abs(c.rpm-384)<.2));count++;
 const sparse=engine.estimate(signal(rate,[17.5,35,52.5],[.15,.1,.08],.01));assert.equal(sparse.rpm,null);assert.ok(Math.abs(sparse.candidateRPM-350)<.1);assert.ok(sparse.confidence<MIN_CONFIDENCE);count++;
 for(const tone of [18.5,200,480]){const r=engine.estimate(signal(rate,[tone],[.3],.02));assert.equal(r.rpm,null);assert.equal(r.candidateRPM,undefined,'A lone tone has no credible candidate');count++;}
}
assert.throws(()=>createEstimator(0));assert.throws(()=>createEstimator(48000,1234));assert.throws(()=>createEstimator(48000,32768,40000));
assert.ok(validRPMRange(.1,60000));assert.ok(!validRPMRange(100,50));
console.log(`PASS ${count} synthetic cases at 44.1/48 kHz; wide-range max RPM error ${(maxError*100).toFixed(3)}%; custom ranges, spectrum/peaks, harmonic gaps, noise, single-tone/ambiguity rejection and legacy guards`);
