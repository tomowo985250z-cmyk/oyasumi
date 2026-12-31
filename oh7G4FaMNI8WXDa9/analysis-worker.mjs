import {createEstimator,WINDOW_SECONDS,UPDATE_MS} from './core.mjs?v=3';
let ring,samples,estimator,offset=0,filled=0,lastEnd=0,received=0,step=0,prefs,revision=0;
self.onmessage=({data})=>{
 try{
  if(data.type==='init'){const count=Math.round(data.sampleRate*WINDOW_SECONDS),size=2**Math.ceil(Math.log2(count));ring=new Float32Array(count);samples=new Float32Array(count);estimator=createEstimator(data.sampleRate,size,count);step=Math.round(data.sampleRate*UPDATE_MS/1000);prefs=data.prefs;revision=data.revision;return;}
  if(data.type==='prefs'){prefs=data.prefs;revision=data.revision;lastEnd=received;return;}
  if(data.type!=='audio'||!ring)return;
  for(const v of data.samples){ring[offset]=v;offset=(offset+1)%ring.length;}received+=data.samples.length;filled=Math.min(ring.length,filled+data.samples.length);
  // Main thread permits one chunk in flight, bounding queues under CPU pressure.
  if(filled===ring.length&&(lastEnd===0||received-lastEnd>=step)){
   samples.set(ring.subarray(offset));samples.set(ring.subarray(0,offset),ring.length-offset);lastEnd=lastEnd===0?received:lastEnd+Math.floor((received-lastEnd)/step)*step;
   const began=performance.now(),result=estimator.estimate(samples,prefs.blades,prefs);
   self.postMessage({type:'result',revision,result,analysisMs:performance.now()-began,endSample:received},[result.spectrum.levels.buffer]);
  }
  self.postMessage({type:'ready'});
 }catch{self.postMessage({type:'error'});}
};
