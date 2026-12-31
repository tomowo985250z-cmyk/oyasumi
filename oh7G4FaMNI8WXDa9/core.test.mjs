import assert from 'node:assert/strict';
import {createEstimator,FFT_SIZE,MIN_CONFIDENCE} from './core.mjs';
let seed=42,count=0,maxError=0;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296*2-1);
function signal(rate,frequencies,amplitudes,noise=0,phase=0){return Float32Array.from({length:FFT_SIZE},(_,i)=>frequencies.reduce((sum,f,j)=>sum+amplitudes[j]*Math.sin(2*Math.PI*f*i/rate+phase+j*.23),noise*random()));}
for(const rate of [44100,48000]){
 const engine=createEstimator(rate);
 for(const blades of [2,3,4,6,12])for(const rpm of [180,300,377.4,540,800,1200,2399])for(const phase of [0,.7]){
  const fundamental=rpm*blades/60,result=engine.estimate(signal(rate,[1,2,3,4,5].map(h=>fundamental*h),[.14,.1,.08,.06,.04],.025,phase),blades);
  assert.notEqual(result.rpm,null,`${rate}Hz / ${rpm}RPM / ${blades} blades`);const error=Math.abs(result.rpm-rpm)/rpm;maxError=Math.max(maxError,error);assert.ok(error<.004,JSON.stringify({rate,blades,rpm,result,error}));assert.ok(result.confidence>=MIN_CONFIDENCE);count++;
 }
 for(const rpm of [120,2400]){const f=rpm*3/60,result=engine.estimate(signal(rate,[f,f*2,f*3,f*4],[.15,.1,.08,.06]),3);assert.ok(result.rpm!==null&&Math.abs(result.rpm-rpm)<.6);maxError=Math.max(maxError,Math.abs(result.rpm-rpm)/rpm);count++;}
 for(const [name,frequencies,amplitudes,noise]of [
  ['missing fundamental',[42,63,84,105],[.2,.15,.12,.1],.02],
  ['dominant third harmonic',[21,42,63,84],[.01,.03,.3,.02],.01],
  ['loud broadband noise',[21,42,63,84],[.12,.09,.07,.06],.3]
 ]){const result=engine.estimate(signal(rate,frequencies,amplitudes,noise),3);assert.ok(result.rpm!==null&&Math.abs(result.rpm-420)<1,name+JSON.stringify(result));maxError=Math.max(maxError,Math.abs(result.rpm-420)/420);count++;}
 for(const [name,frequencies,amplitudes,noise]of [
  ['silence',[],[],0],['quiet',[21,42,63],[.000001,.000001,.000001],0],
  ['single tone',[21],[.3],0],['two harmonics',[21,42],[.2,.2],0],
  ['unrelated tones',[23,87,193,314],[.1,.1,.1,.1],0],['noise',[],[],.3],
  ['overlapping rotors',[21,42,63,84,31,62,93,124],Array(8).fill(.08),0]
 ]){const result=engine.estimate(signal(rate,frequencies,amplitudes,noise),3);assert.equal(result.rpm,null,name+JSON.stringify(result));count++;}
 const clipped=Float32Array.from({length:FFT_SIZE},(_,i)=>i%4<2?1:-1);assert.equal(engine.estimate(clipped,3).rpm,null);
 const input=signal(rate,[21,42,63,84],[.14,.1,.08,.06]);assert.ok(Math.abs(engine.estimate(input,6).rpm-210)<1);assert.throws(()=>engine.estimate(input,0));assert.throws(()=>engine.estimate(input,3.5));input[123]=NaN;assert.equal(engine.estimate(input,3).rpm,null);
}
assert.throws(()=>createEstimator(0));assert.throws(()=>createEstimator(48000,1234));
console.log(`PASS ${count} synthetic cases at 44.1/48 kHz; max RPM error ${(maxError*100).toFixed(3)}%; boundaries, missing fundamental, dominant harmonic, noise, ambiguity, clipping and blade conversion`);
