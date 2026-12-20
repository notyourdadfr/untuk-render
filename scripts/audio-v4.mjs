import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {atomic,json,lock,hash} from './v3-core.mjs';
export function synthesize(cues,start,duration,rate=24000){
 const loop=cues.loopSeconds;if(!Number.isFinite(loop)||loop<=0||!Array.isArray(cues.cues)||cues.cues.length>100||duration>360)throw Error('Invalid audio timeline (max 360s per shot)');
 for(const c of cues.cues)if(!['ambience','engine','metal','weld'].includes(c.type)||![c.start,c.duration,c.gain].every(Number.isFinite)||c.start<0||c.duration<=0||c.start+c.duration>loop||c.gain<0||c.gain>1)throw Error('Invalid cue');
 const n=Math.round(duration*rate),b=Buffer.alloc(44+n*2);b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*2,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(n*2,40);
 const sin=(hz,t)=>Math.sin(2*Math.PI*hz*t);
 for(let i=0;i<n;i++){const t=start+i/rate,local=t%loop;let s=0;for(const c of cues.cues){const a=local-c.start;if(a<0||a>=c.duration)continue;const noise=(((Math.imul(Math.floor(t*rate),1664525)+1013904223)>>>8)&65535)/32768-1;let v=0;
 if(c.type==='ambience')v=.35*sin(53,t)+.12*sin(110,t)+.16*noise;
 if(c.type==='engine')v=.6*sin(48,a)+.23*sin(96,a)+.13*noise;
 if(c.type==='metal')v=(.6*sin(970,a)+.3*sin(1873,a))*Math.exp(-18*a);
 if(c.type==='weld')v=.55*noise*(.4+.6*Math.abs(sin(38,a)))+.16*sin(120,a);
 const env=Math.min(1,a/.015,(c.duration-a)/.03);s+=v*c.gain*env;}
 b.writeInt16LE(Math.round(Math.max(-.95,Math.min(.95,s))*32767),44+i*2);}
 return b;
}
function run(cmd,args){const r=spawnSync(cmd,args,{encoding:'utf8',timeout:900000,maxBuffer:4e6});if(r.error||r.status!==0)throw Error(cmd+': '+(r.error?.message||r.stderr));return r.stdout}
function main(){const d=path.resolve(process.env.OUT_DIR),release=lock(d),tmp=path.join(d,'final.part.mp4');try{
 const m=JSON.parse(fs.readFileSync(path.join(d,'manifest.json'))),r=JSON.parse(fs.readFileSync(path.join(d,'report.json')));if(r.job!==m.job||r.status!=='verified')throw Error('Verified render required');
 const input=path.join(d,'preview.mp4'),out=path.join(d,'final.mp4');let mode=m.studio.audio;
 if(mode==='none')atomic(out,fs.readFileSync(input));
 else{const cue=JSON.parse(fs.readFileSync(path.resolve('scenes',m.scene,'audio.json'))),wav=path.join(d,'soundtrack.wav');atomic(wav,synthesize(cue,m.start,m.count/m.fps));run('ffmpeg',['-v','error','-y','-i',input,'-i',wav,'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a','128k','-t',String(m.count/m.fps),'-movflags','+faststart',tmp]);fs.renameSync(tmp,out);}
 atomic(path.join(d,'audio-report.json'),json({job:m.job,mode,sha256:hash(fs.readFileSync(out)),source:mode==='scene'?'procedural original SFX; no dialogue':'video only'}));
 }finally{try{fs.unlinkSync(tmp)}catch{}release();}}
if(process.argv[1]&&path.resolve(process.argv[1])===new URL(import.meta.url).pathname)main();
