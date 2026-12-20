import puppeteer from 'puppeteer';
import {parseStudio} from './v4-core.mjs';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {parseConfig,atomic,json,lock,fingerprint,verifyIdentity,checkFrame,writeFrame,deadline} from './v3-core.mjs';

const config=parseConfig(),studio=parseStudio(process.env.V4_OPTIONS),root=process.cwd(),sceneDir=path.join(root,'scenes',config.scene);
const entry=path.join(sceneDir,'index.html'),out=path.resolve(process.env.OUT_DIR??'frames-v3');
if(!fs.existsSync(entry))throw Error('Missing '+entry);
const req=createRequire(import.meta.url);
const threeRoot=path.dirname(path.dirname(req.resolve('three')));
const threeVersion=JSON.parse(fs.readFileSync(path.join(threeRoot,'package.json'))).version;
const puppeteerVersion=JSON.parse(fs.readFileSync(path.resolve(root,'node_modules/puppeteer/package.json'))).version;
const roots=['scenes/'+config.scene,'assets','package.json','package-lock.json','scripts/render-v4.mjs','scripts/v4-core.mjs','scripts/camera-v4.mjs','scripts/validation-v4.mjs','scripts/lighting-v4.mjs','scripts/audio-v4.mjs','scripts/guardian-v4.mjs','scripts/v3-core.mjs','scripts/lighting-v3.mjs','scripts/encode-v3.mjs','node_modules/three/build','node_modules/three/examples/jsm'];
const source=fingerprint(root,roots);
if(out===root||out.startsWith(sceneDir+path.sep)||out===sceneDir||out===path.join(root,'assets')||out.startsWith(path.join(root,'assets')+path.sep))throw Error('OUT_DIR cannot overlap source inputs');
const release=lock(out);
let server,browser,page,manifest=null,stopping=false,done=0,resumed=0,duplicate=0,last=null,gpuInfo=null,blackCandidates=0,flatCandidates=0;
let previousDigest=null, retries=0;
const began=Date.now(),expires=began+config.maxSeconds*1000;
const logFile=path.join(out,'events.ndjson');
const event=(type,details={})=>{const msg={at:new Date().toISOString(),type,...details};fs.appendFileSync(logFile,JSON.stringify(msg)+'\n');console.log(JSON.stringify(msg))};
function report(status,error=null){
 if(manifest)atomic(path.join(out,'report.json'),json({status,job:manifest.job,frames:config.count,done,resumed,duplicate,blackCandidates,flatCandidates,retries,last,elapsedSeconds:(Date.now()-began)/1000,error,gpu:gpuInfo,warning:duplicate||blackCandidates||flatCandidates?'Repeated/dark/flat frame candidates are advisory; review contact sheet.':null}));
}
let signal;
const onSignal=s=>{stopping=true;signal=s};
process.once('SIGTERM',()=>onSignal('SIGTERM'));process.once('SIGINT',()=>onSignal('SIGINT'));
function budget(ms){if(stopping)throw Error('Interrupted by '+signal);const t=expires-Date.now();if(t<1000)throw Error('Job time budget exhausted');return Math.min(ms,t);}
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.bin':'application/octet-stream','.wasm':'application/wasm','.woff2':'font/woff2','.woff':'font/woff','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.hdr':'application/octet-stream'};
const routes=[['/__v4/',path.join(root,'scripts')],['/scenes/'+config.scene+'/',sceneDir],['/assets/',path.join(root,'assets')],['/vendor/three/',threeRoot],['/__v3/',path.join(root,'scripts')]];
function getAsset(url){
 const p=decodeURIComponent(new URL(url,'http://localhost').pathname);
 if(p.split('/').some(x=>x.startsWith('.')||x.includes('\\')))throw Error('Forbidden path');
 for(const [prefix,dir] of routes){
  if(!p.startsWith(prefix))continue;
  if(prefix==='/__v4/'&&!['/__v4/camera-v4.mjs','/__v4/validation-v4.mjs','/__v4/lighting-v4.mjs'].includes(p))throw Error('Forbidden script');
  if(prefix==='/__v3/'&&p!=='/__v3/lighting-v3.mjs')throw Error('Forbidden script');
  const target=fs.realpathSync(path.resolve(dir,p.slice(prefix.length)||'index.html'));
  if(!target.startsWith(fs.realpathSync(dir)+path.sep)||!fs.statSync(target).isFile())throw Error('Forbidden path');
  return target;
 }
 throw Error('Not found');
}
async function serve(){
 server=http.createServer((r,res)=>{
  try{
   if(!['GET','HEAD'].includes(r.method))throw Error('Forbidden method');
   const f=getAsset(r.url);
   let b=fs.readFileSync(f);
   if(path.extname(f)==='.html'){
    // Only rewrite the exact pinned Three.js CDN package to checked local installation.
    let t=b.toString('utf8');
    for(const base of ['https://cdn.jsdelivr.net/npm/three@'+threeVersion+'/','https://unpkg.com/three@'+threeVersion+'/'])t=t.replaceAll(base,'/vendor/three/');
    b=Buffer.from(t);
   }
   res.writeHead(200,{'Content-Type':mime[path.extname(f)]??'application/octet-stream','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   res.end(r.method==='HEAD'?undefined:b);
  }catch{res.writeHead(404);res.end('not found')}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 return 'http://127.0.0.1:'+server.address().port;
}
const errors=[];
async function closeBrowser(){
 const b=browser;browser=null;page=null;
 if(!b)return;
 try{await deadline(b.close(),5000,'Browser close')}
 catch{try{b.process()?.kill('SIGKILL')}catch{}}
}
let origin;
async function open(){
 errors.length=0;
 const args=['--disable-background-networking','--disable-component-update','--no-sandbox','--disable-dev-shm-usage','--disable-background-timer-throttling','--disable-renderer-backgrounding','--force-color-profile=srgb'];
 if(config.backend==='cpu')args.push('--use-angle=swiftshader','--enable-unsafe-swiftshader');
 browser=await puppeteer.launch({headless:true,timeout:budget(30000),protocolTimeout:config.timeoutMs,args,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{})});
 const browserVersion=await deadline(browser.version(),budget(10000),'browser version');
 page=await browser.newPage();
 page.setDefaultTimeout(config.timeoutMs);
 await page.setViewport({width:config.width,height:config.height,deviceScaleFactor:config.ss});
 await page.setRequestInterception(true);
 page.on('request',r=>{
  const u=r.url();
  const ok=u.startsWith(origin+'/')||u.startsWith('data:')||u.startsWith('blob:'+origin+'/');
  if(!ok)errors.push('Blocked external asset: '+u.split('?')[0].slice(0,250));
  return (ok?r.continue():r.abort()).catch(()=>{});
 });
 page.on('pageerror',e=>errors.push('Page exception: '+e.message));
 page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(origin+'/')&&!r.url().endsWith('/favicon.ico'))errors.push('HTTP '+r.status()+' '+new URL(r.url()).pathname)});
 page.on('requestfailed',r=>{if(r.url().startsWith(origin+'/')&&!r.url().endsWith('/favicon.ico'))errors.push('Asset request failed: '+new URL(r.url()).pathname)});
 await page.evaluateOnNewDocument(()=>{
  const raf=window.requestAnimationFrame.bind(window),cancel=window.cancelAnimationFrame.bind(window),pending=new Set();
  let frozen=false,serial=-1;
  window.requestAnimationFrame=fn=>{
   if(frozen)return serial--;
   const id=raf(t=>{pending.delete(id);if(!frozen)fn(t)});
   pending.add(id);return id;
  };
  window.cancelAnimationFrame=id=>{pending.delete(id);if(id>=0)cancel(id)};
  window.__v3Freeze=()=>{frozen=true;for(const id of pending)cancel(id);pending.clear();};
 });
 const query=new URLSearchParams({w:config.width,h:config.height,render:'1',aa:config.aa?'1':'0',rs:config.ss,shadow:config.shadow?'1':'0',noshadow:config.shadow?'0':'1',profile:config.profile,camera:studio.camera,fx:studio.fx});
 await page.goto(origin+'/scenes/'+config.scene+'/index.html?'+query,{waitUntil:'domcontentloaded',timeout:budget(30000)});
 await page.waitForFunction('window.__ready === true && typeof window.setTime === "function"',{timeout:budget(45000),polling:100});
 await deadline(page.evaluate(async()=>{
  if(document.fonts)await document.fonts.ready;
  window.__v3Freeze();
  if(typeof window.__renderFreeze==='function')await window.__renderFreeze();
  const style=document.createElement('style');style.textContent='*,*::before,*::after{animation-play-state:paused !important;transition:none !important;caret-color:transparent !important}';document.head.appendChild(style);
 }),budget(15000),'Freeze animation/fonts');
 const setup=await deadline(page.evaluate(async({opts,studio})=>{
  const {applyLighting}=await import('/__v3/lighting-v3.mjs');
  const lighting=applyLighting(window.__renderScene,opts.profile,{shadow:opts.shadow,hosted:opts.hosted});
  const {configureAdvanced}=await import('/__v4/lighting-v4.mjs');
  const advanced=configureAdvanced(window.__renderScene,{...studio,profile:opts.profile,shadow:opts.shadow});
  window.__studioV4?.prepare?.();
  if(studio.camera!=='scene'&&!window.__studioV4?.camera)throw Error('Scene does not implement V4 camera director; select scene camera');
  if(studio.strict&&typeof window.__studioV4?.probe!=='function')throw Error('Strict validation requires scene probes');
  window.__v4Probe=async(t)=>{const {validatePose}=await import('/__v4/validation-v4.mjs');return validatePose(window.__studioV4?.probe?.(t));};
  let adapter='unknown';
  const c=document.createElement('canvas'),gl=c.getContext('webgl2');
  if(gl){const d=gl.getExtension('WEBGL_debug_renderer_info');if(d)adapter=gl.getParameter(d.UNMASKED_RENDERER_WEBGL);gl.getExtension('WEBGL_lose_context')?.loseContext();}
  return {lighting,adapter,advanced,contract:{camera:!!window.__studioV4?.camera,probes:typeof window.__studioV4?.probe==='function'}};
 },{opts:config,studio}),budget(17000),'Lighting setup');
 if(errors.length)throw Error(errors.join('\n').slice(0,1800));
 if(config.backend==='gpu'&&/swiftshader|llvmpipe|software|unknown/i.test(setup.adapter))throw Error('GPU requested but no hardware WebGL adapter is verified: '+setup.adapter);
 gpuInfo=setup;
 return {browserVersion,threeVersion,puppeteerVersion,adapter:setup.adapter,lighting:setup.lighting,advanced:setup.advanced,contract:setup.contract,platform:process.platform,arch:process.arch,node:process.version};
}
function downsample(b){
 if(config.ss===1)return b;
 const r=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-f','image2pipe','-i','pipe:0','-vf','scale='+config.width+':'+config.height+':flags=lanczos','-frames:v','1','-c:v','png','-f','image2pipe','pipe:1'],{input:b,timeout:budget(20000),maxBuffer:config.width*config.height*5+1024*1024});
 if(r.status!==0||!r.stdout?.length)throw Error('Supersampling downscale failed: '+r.stderr?.toString().slice(0,400));
 return r.stdout;
}
async function frame(i){
 const t=config.start+i/config.fps;
 let b;
 if(config.capture==='canvas'){
  const data=await deadline(page.evaluate(async(t)=>{
   await window.setTime(t);
   const c=document.querySelector('canvas');if(!c)throw Error('Missing canvas');
   return c.toDataURL('image/png');
  },t),budget(config.timeoutMs),'Canvas render/readback');
  if(!data.startsWith('data:image/png;base64,'))throw Error('Invalid canvas data');b=Buffer.from(data.split(',')[1],'base64');
 }else{
  await deadline(page.evaluate(async(t)=>{await window.setTime(t);},t),budget(config.timeoutMs),'Scene setTime');
  b=Buffer.from(await deadline(page.screenshot({type:'png',captureBeyondViewport:false}),budget(config.timeoutMs),'Page capture'));
  b=downsample(b);
 }
 if(errors.length)throw Error(errors.join('\n').slice(0,1800));
 return b;
}
try{
 origin=await serve();
 let runtime;
 for(let attempt=1;attempt<=2;attempt++){
  try{runtime=await open();break}
  catch(e){console.error('Startup attempt '+attempt+': '+String(e.message).slice(0,1700));await closeBrowser();if(attempt===2||stopping)throw e;}
 }
 manifest=verifyIdentity(out,{...config,studio,source,runtime});
 if(fs.existsSync(path.join(out,'preview.mp4'))&&Array.from({length:config.count},(_,i)=>i).some(i=>!checkFrame(out,manifest,i))){
  for(const name of ['preview.mp4','contact.jpg','ffprobe.json']){const f=path.join(out,name);if(fs.existsSync(f))fs.renameSync(f,f+'.previous-'+Date.now());}
 }
 const minDisk=Math.max(64*1024*1024,config.width*config.height*16);
 function disk(){const st=fs.statfsSync(out);const free=Number(st.bavail)*Number(st.bsize);if(free<minDisk)throw Error('Insufficient disk space for safe frame write: '+free+' bytes');return free;}
 disk();
 event('start',{job:manifest.job,source,profile:config.profile,capture:config.capture,backend:config.backend,runtime});
 for(let i=0;i<config.count;i++){
  budget(config.timeoutMs);if(i%12===0)disk();
  let meta=checkFrame(out,manifest,i);const probePath=path.join(out,'f'+String(i).padStart(6,'0')+'.pose.json');
  if(meta){try{const q=JSON.parse(fs.readFileSync(probePath,'utf8'));if(q.sha256!==meta.sha256||q.job!==manifest.job||q.index!==i||typeof q.supported!=='boolean'||!Array.isArray(q.issues)||!Number.isInteger(q.checks)||q.checks<0||(studio.strict&&(!q.supported||q.issues.length||!q.checks)))meta=null;}catch{meta=null;}}
  const wasResumed=!!meta;
  if(meta){resumed++;}
  else{
   for(let attempt=1;attempt<=2;attempt++){
    try{
     if(!browser){
      const fresh=await open();
      if(JSON.stringify(fresh)!==JSON.stringify(runtime))throw Error('Runtime changed on restart; restart job in new directory');
     }
     const bytes=await frame(i);
     const q=await deadline(page.evaluate(t=>window.__v4Probe(t),config.start+i/config.fps),budget(config.timeoutMs),'Scene validation');
     if(studio.strict&&(!q.supported||q.issues.length))throw Error('Strict pose gate: '+JSON.stringify(q).slice(0,1000));
     meta=writeFrame(out,manifest,i,bytes);
     atomic(probePath,json({job:manifest.job,index:i,sha256:meta.sha256,...q}));break;
    }catch(e){
     event('attempt_failed',{frame:i,attempt,error:String(e.message).slice(0,2000)});
     await closeBrowser();
     if(attempt===2||stopping)throw e;
     retries++;
    }
   }
  }
  if(previousDigest===meta.sha256)duplicate++;
  previousDigest=meta.sha256;if(meta.visual.blackCandidate)blackCandidates++;if(meta.visual.flatCandidate)flatCandidates++;last=i;done++;report('rendering');
  event(wasResumed?'frame_resumed':'frame_rendered',{frame:i,done,total:config.count});
 }
 // Re-read all durable checkpoints before marking rendered.
 for(let i=0;i<config.count;i++)if(!checkFrame(out,manifest,i))throw Error('Final checkpoint invalid '+i);
 if(fingerprint(root,roots)!==source)throw Error('Render source changed during job; output cannot be verified');
 report('rendered');event('rendered',{done,resumed,duplicate,retries});
}catch(e){
 if(manifest){report(stopping?'interrupted':'failed',String(e.message).slice(0,2000));event('failed',{error:String(e.message).slice(0,2000)});}
 else console.error('Preflight failed:',e.message);
 process.exitCode=1;
}finally{
 await closeBrowser();
 if(server){server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
 release();
}
