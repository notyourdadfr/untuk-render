// Strict export: verify all checkpoints, encode to temp, verify actual decoded video, publish atomically.
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {atomic,json,lock,checkFrame,VERSION} from './v3-core.mjs';
const dir=path.resolve(process.env.OUT_DIR??'frames-v3'),release=lock(dir);
const mp4=path.join(dir,'preview.mp4'),temp=path.join(dir,'preview.part.mp4'),contact=path.join(dir,'contact.part.jpg');
function run(cmd,args,timeout=120000){
 const r=spawnSync(cmd,args,{encoding:'utf8',timeout,maxBuffer:4*1024*1024});
 if(r.error||r.status!==0)throw Error(cmd+' failed: '+(r.error?.message||r.stderr||'unknown').slice(0,1600));
 return r.stdout;
}
let report,verifiedFrames=false;
try{
 const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json'),'utf8'));
 report=JSON.parse(fs.readFileSync(path.join(dir,'report.json'),'utf8'));
 if(m.version!==VERSION||report.job!==m.job||!['rendered','verified','encode_failed'].includes(report.status))throw Error('Render not completed for this manifest');
 const frameHashes=[];
 for(let i=0;i<m.count;i++){const meta=checkFrame(dir,m,i);if(!meta)throw Error('Invalid or missing checkpoint '+i);frameHashes.push(meta.sha256);}
 verifiedFrames=true;
 const crf=Number(process.env.CRF??18);
 if(!Number.isInteger(crf)||crf<12||crf>28)throw Error('CRF must be integer 12–28');
 const videoArgs=['-hide_banner','-loglevel','error','-y','-framerate',String(m.fps),'-start_number','0','-i',path.join(dir,'f%06d.png'),'-frames:v',String(m.count),'-an','-c:v','libx264','-preset','fast','-crf',String(crf),'-pix_fmt','yuv420p','-movflags','+faststart',temp];
 run('ffmpeg',videoArgs,m.hosted?90000:1800000);
 const probe=JSON.parse(run('ffprobe',['-v','error','-select_streams','v:0','-count_frames','-show_entries','stream=width,height,nb_read_frames,codec_name,r_frame_rate:format=duration','-of','json',temp],m.hosted?90000:900000));
 const s=probe.streams?.[0];const [num,den]=String(s?.r_frame_rate).split('/').map(Number);
 if(!s||s.codec_name!=='h264'||Number(s.nb_read_frames)!==m.count||s.width!==m.width||s.height!==m.height||Math.abs(num/den-m.fps)>.0001||Math.abs(Number(probe.format.duration)-m.count/m.fps)>1/m.fps+.02)throw Error('Encoded video verification failed '+JSON.stringify(probe));
 // Decode every video frame, not just container metadata.
 run('ffmpeg',['-hide_banner','-loglevel','error','-xerror','-i',temp,'-f','null','-'],m.hosted?90000:900000);
 const stride=Math.ceil(m.count/12),samples=Math.ceil(m.count/stride);
 run('ffmpeg',['-hide_banner','-loglevel','error','-y','-i',temp,'-vf',"select='not(mod(n,"+stride+"))',scale=180:-2,tile=4x3:nb_frames="+samples,'-frames:v','1','-update','1',contact],90000);
 // Publish both products only after full validation.
 fs.renameSync(temp,mp4);fs.renameSync(contact,path.join(dir,'contact.jpg'));
 atomic(path.join(dir,'ffprobe.json'),json(probe));
 report={...report,status:'verified',video:s,duration:Number(probe.format.duration),crf,uniqueFrames:new Set(frameHashes).size,bytes:fs.statSync(mp4).size};
 atomic(path.join(dir,'report.json'),json(report));console.log(JSON.stringify(report));
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,'### V3 verified render\n- '+m.count+' frames, '+m.width+'×'+m.height+' @ '+m.fps+' FPS\n- Lighting: '+m.profile+'\n- Unique frames: '+report.uniqueFrames+'\n');
}catch(e){
 if(report&&verifiedFrames){report.status='encode_failed';report.error=String(e.message).slice(0,2000);atomic(path.join(dir,'report.json'),json(report));}
 else if(report){report.status='invalid_frames';report.error=String(e.message).slice(0,2000);atomic(path.join(dir,'report.json'),json(report));}
 // A previous verified video must not be mistaken for newly verified output after an error.
 for(const f of [mp4,path.join(dir,'contact.jpg'),path.join(dir,'ffprobe.json')])if(fs.existsSync(f))fs.renameSync(f,f+'.previous-'+Date.now());
 console.error(e.message);process.exitCode=1;
}finally{for(const f of [temp,contact])try{fs.unlinkSync(f)}catch{}release();}
