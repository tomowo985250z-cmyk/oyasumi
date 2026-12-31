import {MIN_CONFIDENCE,MIN_RPM,MAX_RPM,validRPMRange} from './core.mjs?v=3';
const $=id=>document.getElementById(id),KEY='oyasumi.oh7G4FaMNI8WXDa9.prefs.v1';let prefs={blades:3,theme:'auto',minRPM:MIN_RPM,maxRPM:MAX_RPM},stream=null,context=null,source=null,capture=null,worker=null,generation=0,revision=0,running=false,starting=false,history=[],lastSpectrum=null;
try{const p=JSON.parse(localStorage.getItem(KEY)||'{}');if(Number.isInteger(p.blades)&&p.blades>=1&&p.blades<=12)prefs.blades=p.blades;if(['auto','light','dark'].includes(p.theme))prefs.theme=p.theme;if(validRPMRange(p.minRPM,p.maxRPM)){prefs.minRPM=p.minRPM;prefs.maxRPM=p.maxRPM;}}catch{}
function appearance(){if(prefs.theme==='auto')delete document.documentElement.dataset.theme;else document.documentElement.dataset.theme=prefs.theme;$('theme').value=prefs.theme;drawSpectrum();}
function save(){try{localStorage.setItem(KEY,JSON.stringify(prefs));}catch{}}
function drawSpectrum(spectrum=lastSpectrum){
 lastSpectrum=spectrum;$('peaks').textContent=spectrum?.peaks.length?spectrum.peaks.map(p=>p.frequency.toFixed(1)).join(' / ')+' Hz':'―';const canvas=$('spectrum'),ctx=canvas.getContext('2d');if(!ctx)return;
 const width=canvas.clientWidth,height=canvas.clientHeight,dpr=Math.min(2,devicePixelRatio||1);if(!width||!height)return;if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);}ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,width,height);
 const style=getComputedStyle(document.documentElement),left=31,right=width-12,top=10,bottom=height-22,x=f=>left+(f-10)/490*(right-left),y=db=>bottom-Math.max(0,Math.min(100,db+100))/100*(bottom-top);
 ctx.font='10px Arial';ctx.strokeStyle=style.getPropertyValue('--line');ctx.fillStyle=style.getPropertyValue('--muted');ctx.lineWidth=1;ctx.textAlign='right';
 for(let db=-100;db<=0;db+=20){ctx.beginPath();ctx.moveTo(left,y(db));ctx.lineTo(right,y(db));ctx.stroke();ctx.fillText(String(db),left-4,y(db)+3);}ctx.textAlign='center';
 for(const f of [10,100,200,300,400,500]){ctx.textAlign=f===10?'left':f===500?'right':'center';ctx.fillText(String(f),x(f),height-5);}
 if(!spectrum)return;ctx.strokeStyle=style.getPropertyValue('--accent');ctx.lineWidth=1.5;ctx.beginPath();let first=true;
 for(let i=Math.ceil(10/spectrum.binHz);i<spectrum.levels.length&&i*spectrum.binHz<=500;i++){const px=x(i*spectrum.binHz),py=y(spectrum.levels[i]);if(first){ctx.moveTo(px,py);first=false;}else ctx.lineTo(px,py);}ctx.stroke();
 ctx.fillStyle=style.getPropertyValue('--accent');for(const peak of spectrum.peaks){ctx.beginPath();ctx.arc(x(peak.frequency),y(peak.db),3,0,2*Math.PI);ctx.fill();}
}
function showRange(){$('range-status').textContent=`適用中：${prefs.minRPM}〜${prefs.maxRPM} RPM`;$('range-status').removeAttribute('data-error');$('range-note').textContent='直近約3秒・最大30次の高調波を解析。推定候補は未確定です。基本周波数6 Hz以上・マイクの帯域内が対象です。';}
function updateAnalysis(){history=[];revision++;worker?.postMessage({type:'prefs',prefs,revision});}
function setRange(){const min=Number($('rpm-min').value),max=Number($('rpm-max').value);if(!validRPMRange(min,max)){$('range-status').textContent=`0より大きい値で、最小RPM＜最大RPMにしてください。現在：${prefs.minRPM}〜${prefs.maxRPM} RPM`;$('range-status').dataset.error='true';return;}prefs.minRPM=min;prefs.maxRPM=max;updateAnalysis();if(running)display(null,0,'変更した範囲で再解析しています');showRange();save();}
function display(rpm=null,confidence=0,reason='',harmonics=0){$('rpm').textContent=rpm===null?(running?'測定不能':'―'):String(Math.round(rpm));$('rpm').classList.toggle('unavailable',rpm===null&&running);$('rpm-unit').hidden=rpm===null;$('confidence').textContent=running?`${Math.round(confidence*100)}%`:'―';$('confidence-meter').value=confidence*100;$('reason').textContent=reason;$('harmonics').textContent=harmonics?`${harmonics}本の高調波を検出`:'3本以上の高調波から推定';}
function controls(){$('start').disabled=running||starting;$('stop').disabled=!running&&!starting;}
function stop(message='停止中'){
 generation++;running=false;starting=false;history=[];stream?.getTracks().forEach(t=>t.stop());stream=null;source?.disconnect();source=null;if(capture){capture.port.onmessage=null;capture.disconnect();capture=null;}worker?.terminate();worker=null;const old=context;context=null;if(old){old.onstatechange=null;old.close().catch(()=>{});}$('status').textContent=message;controls();display(null,0,'測定開始でマイクを使用します');drawSpectrum(null);
}
async function start(){
 if(running||starting)return;if(!navigator.mediaDevices?.getUserMedia||!window.isSecureContext){$('status').textContent='マイクを使用できません';$('reason').textContent='HTTPSの対応ブラウザーで開いてください';return;}
 const token=++generation;starting=true;controls();$('status').textContent='マイク許可待ち';$('reason').textContent='マイクの使用を許可してください';
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('unsupported');context=new Audio();const current=context,ready=current.resume().then(()=>null,error=>error);
  const audio=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false},video:false});if(token!==generation){audio.getTracks().forEach(t=>t.stop());return;}stream=audio;
  const resumeError=await ready;if(token!==generation)return;if(resumeError)throw resumeError;
  if(!current.audioWorklet||!window.AudioWorkletNode||!window.Worker)throw Error('unsupported');
  await current.audioWorklet.addModule('./capture.mjs?v=3');if(token!==generation)return;
  worker=new Worker(new URL('./analysis-worker.mjs?v=3',import.meta.url),{type:'module'});worker.postMessage({type:'init',sampleRate:current.sampleRate,prefs,revision});
  capture=new AudioWorkletNode(current,'rotor-capture',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[1]});source=current.createMediaStreamSource(audio);source.connect(capture);capture.connect(current.destination);
  running=true;starting=false;history=[];controls();$('status').textContent='測定中';display(null,0,'音の周期を解析しています');
  for(const track of audio.getTracks())track.addEventListener('ended',()=>{if(token===generation)stop('マイクが停止しました');});
  current.onstatechange=()=>{if(token===generation&&running&&current.state!=='running')stop('音声取得が中断されました');};
  let busy=false,pending=[];
  function send(){if(busy||!pending.length)return;const chunks=pending;pending=[];const samples=new Float32Array(chunks.reduce((n,c)=>n+c.length,0));let at=0;for(const chunk of chunks){samples.set(chunk,at);at+=chunk.length;}busy=true;worker.postMessage({type:'audio',samples},[samples.buffer]);}
  capture.port.onmessage=({data})=>{if(token!==generation||!running)return;pending.push(data);if(pending.reduce((n,c)=>n+c.length,0)>current.sampleRate*3){stop('解析処理が追いつきません');return;}send();};
  capture.onprocessorerror=()=>{if(token===generation)stop('音声取得が中断されました');};
  worker.onerror=()=>{if(token===generation)stop('解析を継続できません');};
  worker.onmessage=({data})=>{
   if(token!==generation||!running)return;if(data.type==='error'){stop('解析を継続できません');return;}if(data.type==='ready'){busy=false;send();return;}if(data.type!=='result'||data.revision!==revision)return;
   const result=data.result;drawSpectrum(result.spectrum);if(result.rpm===null||result.confidence<MIN_CONFIDENCE){history=[];const alternatives=result.candidates?.map(c=>`${c.rpm.toFixed(1)} RPM`).join(' / ');display(result.candidateRPM??null,result.confidence,alternatives?`推定候補：${alternatives}（未確定）`:result.reason,result.harmonics);$('status').textContent=result.candidateRPM?'推定候補':'測定中';}else{if(history.length&&Math.abs(result.rpm-history.at(-1))/history.at(-1)>.03)history=[];history.push(result.rpm);history=history.slice(-3);if(history.length<3){display(result.rpm,result.confidence,`推定候補：${result.rpm.toFixed(1)} RPM・安定を確認しています`,result.harmonics);$('status').textContent='推定候補';}else{display([...history].sort((a,b)=>a-b)[1],result.confidence,'複数の高調波が一致しています',result.harmonics);$('status').textContent='測定中';}}
  };
 }catch(error){if(token!==generation)return;stop(({NotAllowedError:'マイクが許可されていません',NotFoundError:'マイクが見つかりません',NotReadableError:'マイクを使用できません'})[error.name]||'マイクを開始できません');}
}
function setBlades(value){if(!Number.isInteger(value)||value<1||value>12){$('blades').value=prefs.blades;return;}prefs.blades=value;$('blades').value=value;updateAnalysis();if(running)display(null,0,'変更した枚数で再解析しています');save();}
$('blades').value=prefs.blades;$('blades').addEventListener('change',e=>setBlades(Number(e.target.value)));$('blade-minus').addEventListener('click',()=>setBlades(prefs.blades-1));$('blade-plus').addEventListener('click',()=>setBlades(prefs.blades+1));$('theme').addEventListener('change',e=>{prefs.theme=e.target.value;appearance();save();});$('start').addEventListener('click',start);$('stop').addEventListener('click',()=>stop());
$('rpm-min').value=prefs.minRPM;$('rpm-max').value=prefs.maxRPM;for(const id of ['rpm-min','rpm-max'])$(id).addEventListener('change',setRange);new ResizeObserver(()=>requestAnimationFrame(()=>drawSpectrum())).observe($('spectrum'));matchMedia('(prefers-color-scheme:dark)').addEventListener('change',()=>drawSpectrum());
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(running||starting))stop('バックグラウンドで停止しました');});window.addEventListener('pagehide',()=>stop());appearance();showRange();controls();
if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).catch(()=>{});
