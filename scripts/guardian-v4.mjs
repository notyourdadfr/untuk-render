import fs from 'node:fs';import path from 'node:path';import {spawnSync} from 'node:child_process';import {atomic,json,lock,checkFrame,hash} from './v3-core.mjs';
const d=path.resolve(process.env.OUT_DIR),release=lock(d);
const read=n=>JSON.parse(fs.readFileSync(path.join(d,n)));
const run=(cmd,args)=>{const r=spawnSync(cmd,args,{encoding:'utf8',timeout:900000,maxBuffer:4e6});if(r.error||r.status!==0)throw Error(cmd+': '+(r.error?.message||r.stderr));return r.stdout};
let result={status:'failed'};
try{const m=read('manifest.json'),r=read('report.json'),a=read('audio-report.json');result.job=m.job;if(r.job!==m.job||r.status!=='verified'||a.job!==m.job)throw Error('Missing verified stage');
 let checks=0,unsupported=0,issues=0;const digests=new Set();
 for(let i=0;i<m.count;i++){const x=checkFrame(d,m,i);if(!x)throw Error('Frame invalid '+i);digests.add(x.sha256);const q=read('f'+String(i).padStart(6,'0')+'.pose.json');if(q.job!==m.job||q.index!==i||q.sha256!==x.sha256||typeof q.supported!=='boolean'||!Array.isArray(q.issues)||!Number.isInteger(q.checks)||q.checks<0)throw Error('Pose checkpoint invalid '+i);checks+=q.checks;unsupported+=!q.supported;issues+=q.issues.length;}
 if(m.studio.strict&&(unsupported||issues||!checks))throw Error('Strict validation failed');
 const f=path.join(d,'final.mp4');if(a.sha256!==hash(fs.readFileSync(f)))throw Error('Final checksum mismatch');
 const p=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_type,codec_name,width,height,nb_read_frames,r_frame_rate,duration:format=duration','-of','json',f])),v=p.streams.find(x=>x.codec_type==='video'),au=p.streams.find(x=>x.codec_type==='audio'),[num,den]=String(v?.r_frame_rate).split('/').map(Number);
 if(!v||v.codec_name!=='h264'||v.width!==m.width||v.height!==m.height||Number(v.nb_read_frames)!==m.count||Math.abs(num/den-m.fps)>.0001||Math.abs(Number(p.format.duration)-m.count/m.fps)>1/m.fps+.04||Boolean(au)!==(m.studio.audio==='scene')||(au&&Math.abs(Number(au.duration)-m.count/m.fps)>.12))throw Error('Final AV mismatch');
 run('ffmpeg',['-v','error','-xerror','-i',f,'-f','null','-']);
 result={...result,status:'passed',frames:m.count,resolution:[m.width,m.height],fps:m.fps,seconds:m.count/m.fps,uniqueFrames:digests.size,poseChecks:checks,unsupportedFrames:unsupported,poseIssues:issues,blackCandidates:r.blackCandidates,flatCandidates:r.flatCandidates,renderSeconds:r.elapsedSeconds,secondsPerFrame:r.elapsedSeconds/m.count,resumed:r.resumed,retries:r.retries,audio:a.mode,runtime:m.runtime,source:m.source,settings:m.studio,sha256:a.sha256,bytes:fs.statSync(f).size,limitations:'Technical QA, not subjective art or mesh collision validation.'};
}catch(e){result.error=String(e.message);process.exitCode=1}finally{atomic(path.join(d,'guardian.json'),json(result));console.log(JSON.stringify(result));release()}
