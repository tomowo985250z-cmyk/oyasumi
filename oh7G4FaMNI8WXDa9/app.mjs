import {createEstimator,FFT_SIZE,MIN_CONFIDENCE} from './core.mjs?v=1';
const $=id=>document.getElementById(id),KEY='oyasumi.oh7G4FaMNI8WXDa9.prefs.v1';let prefs={blades:3,theme:'auto'},stream=null,context=null,source=null,analyser=null,timer=null,generation=0,running=false,starting=false,history=[];
try{const p=JSON.parse(localStorage.getItem(KEY)||'{}');if(Number.isInteger(p.blades)&&p.blades>=1&&p.blades<=12)prefs.blades=p.blades;if(['auto','light','dark'].includes(p.theme))prefs.theme=p.theme;}catch{}
function appearance(){if(prefs.theme==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=prefs.theme;$('theme').value=prefs.theme;}
function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch{}}
function display(rpm=null,confidence=0,reason='',harmonics=0){$('rpm').textContent=rpm===null?(running?'測定不能':'―'):String(Math.round(rpm));$('rpm').classList.toggle('unavailable',rpm===null&&running);$('rpm-unit').hidden=rpm===null;$('confidence').textContent=running?`${Math.round(confidence*100)}%`:'―';$('confidence-meter').value=confidence*100;$('reason').textContent=reason;$('harmonics').textContent=harmonics?`${harmonics}本の高調波を検出`:'3本以上の高調波から推定';}
function controls(){$('start').disabled=running||starting;$('stop').disabled=!running&&!starting;}
function stop(message='停止中'){
 generation++;running=false;starting=false;clearTimeout(timer);timer=null;history=[];stream?.getTracks().forEach(t=>t.stop());stream=null;source?.disconnect();source=null;const old=context;context=null;if(old){old.onstatechange=null;old.close().catch(()=>{});}analyser=null;$('status').textContent=message;controls();display(null,0,'測定開始でマイクを使用します');
}
async function start(){
 if(running||starting)return;if(!navigator.mediaDevices?.getUserMedia||!window.isSecureContext){$('status').textContent='マイクを使用できません';$('reason').textContent='HTTPSの対応ブラウザーで開いてください';return;}
 const token=++generation;starting=true;controls();$('status').textContent='マイク許可待ち';$('reason').textContent='マイクの使用を許可してください';
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('unsupported');context=new Audio();const current=context,ready=current.resume().then(()=>null,error=>error);
  const audio=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});if(token!==generation){audio.getTracks().forEach(t=>t.stop());return;}stream=audio;
  const resumeError=await ready;if(token!==generation)return;if(resumeError)throw resumeError;
  analyser=current.createAnalyser();analyser.fftSize=FFT_SIZE;source=current.createMediaStreamSource(audio);source.connect(analyser);const estimator=createEstimator(current.sampleRate),samples=new Float32Array(FFT_SIZE);
  running=true;starting=false;history=[];controls();$('status').textContent='測定中';display(null,0,'音の周期を解析しています');
  for(const track of audio.getTracks())track.addEventListener('ended',()=>{if(token===generation)stop('マイクが停止しました');});
  current.onstatechange=()=>{if(token===generation&&running&&current.state!=='running')stop('音声取得が中断されました');};
  function tick(){
   if(token!==generation||!running)return;
   try{analyser.getFloatTimeDomainData(samples);const result=estimator.estimate(samples,prefs.blades);if(result.rpm===null||result.confidence<MIN_CONFIDENCE){history=[];display(null,result.confidence,result.reason,result.harmonics);}else{if(history.length&&Math.abs(result.rpm-history.at(-1))/history.at(-1)>.03)history=[];history.push(result.rpm);history=history.slice(-3);if(history.length<3)display(null,result.confidence,'推定値の安定を確認しています',result.harmonics);else display([...history].sort((a,b)=>a-b)[1],result.confidence,'複数の高調波が一致しています',result.harmonics);}timer=setTimeout(tick,250);}catch{stop('解析を継続できません');}
  }
  timer=setTimeout(tick,Math.max(750,FFT_SIZE/current.sampleRate*1000));
 }catch(error){if(token!==generation)return;stop(({NotAllowedError:'マイクが許可されていません',NotFoundError:'マイクが見つかりません',NotReadableError:'マイクを使用できません'})[error.name]||'マイクを開始できません');}
}
function setBlades(value){if(!Number.isInteger(value)||value<1||value>12){$('blades').value=prefs.blades;return;}prefs.blades=value;$('blades').value=value;history=[];if(running)display(null,0,'変更した枚数で再解析しています');save();}
$('blades').value=prefs.blades;$('blades').addEventListener('change',e=>setBlades(Number(e.target.value)));$('blade-minus').addEventListener('click',()=>setBlades(prefs.blades-1));$('blade-plus').addEventListener('click',()=>setBlades(prefs.blades+1));$('theme').addEventListener('change',e=>{prefs.theme=e.target.value;appearance();save();});$('start').addEventListener('click',start);$('stop').addEventListener('click',()=>stop());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(running||starting))stop('バックグラウンドで停止しました');});window.addEventListener('pagehide',()=>stop());appearance();controls();
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
