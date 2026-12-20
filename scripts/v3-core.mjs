// Render V3.0: immutable job identity, atomic frame checkpoints, strict PNG checks.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import os from 'node:os';

export const VERSION='3.1.0';
export const profiles=['original','daylight','workshop','night'];
const sizes=['360x640','432x768','540x960','720x1280','1080x1920','1440x2560','2160x3840','1280x720','1920x1080','2560x1440','3840x2160'];
export const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
export const json=o=>JSON.stringify(o,null,2)+'\n';
export function parseConfig(e=process.env){
 const scene=e.SCENE??'render-v3-qa', start=Number(e.START??0), duration=Number(e.DURATION??1),fps=Number(e.FPS??12);
 const resolution=e.RESOLUTION??'360x640',quality=e.PROFILE??'original',capture=e.CAPTURE_MODE??'page',backend=e.BACKEND??'cpu';
 const hosted=e.PREVIEW_ONLY==='1'||e.GITHUB_ACTIONS==='true';
 const production=hosted&&e.RENDER_HOSTED_PRODUCTION==='1';
 const [width,height]=resolution.split('x').map(Number);
 const count=Math.round(duration*fps), ss=Number(e.SUPERSAMPLE??1), shadow=e.SHADOWS!=='false', aa=e.ANTIALIAS!=='false';
 const maxSeconds=Number(e.MAX_SECONDS??(hosted?480:3600));
 const timeoutMs=Number(e.FRAME_TIMEOUT_MS??(hosted?40000:90000));
 if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,70}$/.test(scene)) throw Error('Invalid SCENE');
 if(!Number.isFinite(start)||start<0||start>86400||!Number.isFinite(duration)||duration<=0||duration>3600)throw Error('Invalid timeline');
 if(!Number.isInteger(fps)||fps<1||fps>60||!Number.isSafeInteger(count)||count<1||count>216000)throw Error('Invalid frame count/FPS');
 if(!sizes.includes(resolution)||!profiles.includes(quality)||!['page','canvas'].includes(capture)||!['cpu','gpu'].includes(backend))throw Error('Invalid render options');
 if(![1,1.5,2].includes(ss)||width*ss>4096||height*ss>4096)throw Error('Invalid supersample or internal surface >4096');
 if(capture==='canvas'&&ss!==1)throw Error('Use page mode for supersampling');
 if(!Number.isInteger(maxSeconds)||maxSeconds<10||maxSeconds>21600||!Number.isInteger(timeoutMs)||timeoutMs<1000||timeoutMs>180000)throw Error('Invalid timeouts');
 if(hosted&&!production&&(duration<.5||duration>3||fps>24||count>72||width>720||height>1280||ss!==1||backend!=='cpu'||maxSeconds>480||timeoutMs>45000))throw Error('Hosted CI: bounded QA only, not a general render farm');
 if(production){const caps={'360x640':60,'540x960':30,'720x1280':20,'1080x1920':10};if(!Object.hasOwn(caps,resolution)||duration<.5||duration>caps[resolution]||fps>24||count>720||ss!==1||backend!=='cpu'||maxSeconds>900||timeoutMs>45000||width*height*count*4>2.1e9)throw Error('Hosted production shot exceeds explicit CPU, time, frame or storage budget');}
 return {version:VERSION,scene,start,duration,fps,width,height,count,profile:quality,capture,backend,ss,shadow,aa,hosted,maxSeconds,timeoutMs,...(production?{production:true}:{})};
}
export function atomic(file,data){
 const tmp=file+'.part-'+process.pid;
 try{const fd=fs.openSync(tmp,'w');try{fs.writeFileSync(fd,data);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}fs.renameSync(tmp,file);}
 finally{try{fs.unlinkSync(tmp)}catch{}}
}
export function lock(dir){
 fs.mkdirSync(dir,{recursive:true});const p=path.join(dir,'.render.lock');
 let fd;
 try{fd=fs.openSync(p,'wx')}catch(e){if(e.code==='EEXIST')throw Error('Output locked: '+p+'; remove only after confirming no process owns it');throw e}
 try{fs.writeFileSync(fd,json({pid:process.pid,host:os.hostname(),at:new Date().toISOString()}));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
 let released=false;return ()=>{if(!released){released=true;fs.unlinkSync(p)}};
}
export function fingerprint(root,roots){
 const h=crypto.createHash('sha256');
 function walk(p){
  const full=path.resolve(root,p),st=fs.lstatSync(full);
  if(st.isSymbolicLink())throw Error('Symlinks not allowed in render inputs: '+p);
  if(st.isDirectory()){for(const name of fs.readdirSync(full).sort())if(!name.startsWith('.'))walk(path.join(p,name));}
  else if(st.isFile()){h.update(p.replaceAll(path.sep,'/')+'\0');h.update(fs.readFileSync(full));h.update('\0')}
 }
 for(const p of [...new Set(roots)].sort())if(fs.existsSync(path.resolve(root,p)))walk(p);
 return h.digest('hex');
}
const pngSig=Buffer.from([137,80,78,71,13,10,26,10]);
const crcTab=Uint32Array.from({length:256},(_,i)=>{let r=i;for(let j=0;j<8;j++)r=(r&1)?0xedb88320^(r>>>1):r>>>1;return r>>>0});
function crc32(b){let r=0xffffffff;for(const x of b)r=crcTab[(r^x)&255]^(r>>>8);return (r^0xffffffff)>>>0;}
export function validatePng(b,w,h){
 if(!Buffer.isBuffer(b)||b.length<57||!b.subarray(0,8).equals(pngSig))throw Error('Invalid PNG signature');
 let pos=8,header=false,end=false,channels=0,ids=[];
 while(pos+12<=b.length){
  const n=b.readUInt32BE(pos),type=b.toString('ascii',pos+4,pos+8),finish=pos+12+n;
  if(finish>b.length||n>128*1024*1024)throw Error('Truncated PNG chunk');
  if(crc32(b.subarray(pos+4,pos+8+n))!==b.readUInt32BE(pos+8+n))throw Error('PNG CRC mismatch');
  if(!header&&type!=='IHDR')throw Error('Missing IHDR');
  if(type==='IHDR'){
   if(header||n!==13||b.readUInt32BE(pos+8)!==w||b.readUInt32BE(pos+12)!==h)throw Error('PNG dimensions/IHDR mismatch');
   const d=b[pos+16],c=b[pos+17];channels=c===2?3:c===6?4:0;
   if(d!==8||!channels||b[pos+18]!==0||b[pos+19]!==0||b[pos+20]!==0)throw Error('Unsupported PNG layout');
   header=true;
  }else if(type==='IDAT')ids.push(b.subarray(pos+8,pos+8+n));
  else if(type==='IEND'){if(n!==0||finish!==b.length)throw Error('Malformed PNG end');end=true;break}
  pos=finish;
 }
 if(!end||!ids.length)throw Error('Missing image data');
 const stride=w*channels+1,expected=stride*h;
 const raw=zlib.inflateSync(Buffer.concat(ids),{maxOutputLength:expected});
 if(raw.length!==expected)throw Error('PNG decoded size mismatch');
 // Reconstruct PNG scanline filters and sample luminance for advisory blank-frame QA.
 let prev=Buffer.alloc(stride-1),lo=255,hi=0,samples=0;
 const sx=Math.max(1,Math.floor(w/24)),sy=Math.max(1,Math.floor(h/24));
 const paeth=(a,b,c)=>{const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);return pa<=pb&&pa<=pc?a:pb<=pc?b:c;};
 for(let y=0;y<h;y++){
  const i=y*stride,f=raw[i];if(f>4)throw Error('Invalid PNG scanline filter');
  const row=raw.subarray(i+1,i+stride);
  if(f)for(let x=0;x<row.length;x++){
   const a=x>=channels?row[x-channels]:0,b=prev[x],c=x>=channels?prev[x-channels]:0;
   row[x]=(row[x]+(f===1?a:f===2?b:f===3?(a+b)>>1:paeth(a,b,c)))&255;
  }
  if(y%sy===0)for(let x=0;x<w;x+=sx){
   const j=x*channels,v=Math.round(.2126*row[j]+.7152*row[j+1]+.0722*row[j+2]);lo=Math.min(lo,v);hi=Math.max(hi,v);samples++;
  }
  prev=row;
 }
 return {sha256:hash(b),bytes:b.length,visual:{sampledPixels:samples,lumaMin:lo,lumaMax:hi,blackCandidate:hi<12,flatCandidate:hi-lo<=4}};
}
export const frameName=i=>'f'+String(i).padStart(6,'0');
export function checkFrame(dir,m,i){
 const p=path.join(dir,frameName(i));
 try{
  const b=fs.readFileSync(p+'.png'),meta=JSON.parse(fs.readFileSync(p+'.json','utf8')),v=validatePng(b,m.width,m.height);
  if(meta.index!==i||meta.t!==m.start+i/m.fps||meta.job!==m.job||meta.sha256!==v.sha256||meta.bytes!==v.bytes)return null;
  return {...meta,visual:v.visual};
 }catch{return null}
}
export function writeFrame(dir,m,i,b){
 const p=path.join(dir,frameName(i)),v=validatePng(b,m.width,m.height);
 const meta={index:i,t:m.start+i/m.fps,job:m.job,...v};
 atomic(p+'.png',b);atomic(p+'.json',json(meta));return meta;
}
export function verifyIdentity(dir,identity){
 const p=path.join(dir,'manifest.json'),m={...identity,job:hash(JSON.stringify(identity))};
 if(fs.existsSync(p)){
  const old=JSON.parse(fs.readFileSync(p,'utf8'));
  if(JSON.stringify(old)!==JSON.stringify(m))throw Error('Resume refused: source/settings/runtime changed. Use a new OUT_DIR.');
 }else{
  if(fs.readdirSync(dir).some(n=>n!=='.render.lock'))throw Error('New render requires empty output folder');
  atomic(p,json(m));
 }
 return m;
}
export function deadline(p,ms,label){
 let id;return Promise.race([Promise.resolve(p),new Promise((_,reject)=>{id=setTimeout(()=>reject(Error(label+' timed out after '+ms+'ms')),ms)})]).finally(()=>clearTimeout(id));
}
