// Only raw mono chunks leave the audio thread, and only for the local worker.
class RotorCapture extends AudioWorkletProcessor{
 constructor(){super();this.buffer=new Float32Array(2048);this.offset=0;}
 process(inputs){const channels=inputs[0];if(!channels?.length)return true;for(let i=0;i<channels[0].length;i++){let v=0;for(const channel of channels)v+=channel[i];this.buffer[this.offset++]=v/channels.length;if(this.offset===this.buffer.length){this.port.postMessage(this.buffer,[this.buffer.buffer]);this.buffer=new Float32Array(2048);this.offset=0;}}return true;}
}
registerProcessor('rotor-capture',RotorCapture);
