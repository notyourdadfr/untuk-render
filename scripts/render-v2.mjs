// Render V2: deterministic canvas capture, bounded browser operations, resumable frames.
import puppeteer from 'puppeteer';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const env=process.env, root=process.cwd();
const scene=env.SCENE||'ucok-prototype-v3', start=Number(env.START||0);
const duration=Number(env.DURATION||1), fps=Number(env.FPS||6);
const resolution=env.RESOLUTION||'360x640', shadows=env.SHADOWS==='true';
const mode=env.CAPTURE_MODE||'canvas', out=path.resolve(env.OUT_DIR||'frames-v2');
const [width,height]=resolution.split('x').map(Number);
if(!/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,70}$/.test(scene)) throw Error('Invalid scene name');
if(!Number.isFinite(start)||start<0||!Number.isFinite(duration)||duration<=0||!Number.isInteger(fps)||fps<1||fps>60) throw Error('Invalid timeline');
if(!['360x640','540x960','720x1280','1080x1920','1280x720','1920x1080'].includes(resolution)) throw Error('Unsupported resolution');
if(!['canvas','page'].includes(mode)) throw Error('CAPTURE_MODE: canvas or page');
const count=Math.round(duration*fps);
if(count<1||count>100000) throw Error('Invalid frame count');
if(env.PREVIEW_ONLY==='1'&&(duration>3||duration<0.5||fps>24||count>72||width>720||height>1280)) throw Error('Hosted QA limited to short previews');
const scenePath=path.join(root,'scenes',scene,'index.html');
if(!fs.existsSync(scenePath)) throw Error('Missing scene: '+scenePath);

// Include committed source and local modifications in the resume identity.
const hash=crypto.createHash('sha256');
const files=execFileSync('git',['ls-files','-z'],{cwd:root,maxBuffer:8*1024*1024}).toString().split('\0').filter(Boolean).sort();
for(const file of files){
  if(file.startsWith('.github/')||file==='README.md') continue;
  hash.update(file+'\0');
  if(fs.existsSync(file)&&fs.statSync(file).isFile()) hash.update(fs.readFileSync(file));
  else hash.update('missing');
}
const manifest={version:2,scene,start,duration,fps,width,height,shadows,mode,count,source:hash.digest('hex')};
fs.mkdirSync(out,{recursive:true});
const manifestPath=path.join(out,'manifest.json');
if(fs.existsSync(manifestPath)){
 if(JSON.stringify(JSON.parse(fs.readFileSync(manifestPath,'utf8')))!==JSON.stringify(manifest)) throw Error('Output belongs to a different render. Choose a new OUT_DIR.');
}else{
 if(fs.readdirSync(out).length) throw Error('Use empty OUT_DIR for a new render.');
 fs.writeFileSync(manifestPath,JSON.stringify(manifest,null,2));
}
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.svg':'image/svg+xml','.glb':'model/gltf-binary','.gltf':'model/gltf+json','.wasm':'application/wasm','.woff2':'font/woff2'};
const server=http.createServer((req,res)=>{
 try{
  const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  if(p.split('/').some(s=>s.startsWith('.'))) throw Error('Hidden path');
  const target=fs.realpathSync(path.resolve(root,'.'+p));
  if(!target.startsWith(root+path.sep)) throw Error('Outside project');
  const data=fs.readFileSync(target);
  res.writeHead(200,{'Content-Type':mime[path.extname(target)]||'application/octet-stream'});
  res.end(data);
 }catch{res.writeHead(404);res.end();}
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
const url='http://127.0.0.1:'+server.address().port+'/scenes/'+scene+'/index.html?w='+width+'&h='+height+'&noshadow='+(shadows?'0':'1');
const begin=Date.now();
let browser,page,done=0,resumed=0;
const report=(status,error)=>fs.writeFileSync(path.join(out,'report.json'),JSON.stringify({status,done,resumed,total:count,elapsedSeconds:(Date.now()-begin)/1000,error:error||null},null,2));
const framePath=i=>path.join(out,'f'+String(i).padStart(6,'0')+'.jpg');
const jpegOK=b=>b.length>100&&b[0]===255&&b[1]===216&&b.at(-2)===255&&b.at(-1)===217;
function killBrowser(){try{browser?.process()?.kill('SIGKILL')}catch{}browser=null;page=null;}
async function deadline(promise,ms,label){
 let timer;
 try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out')),ms)})]);}
 finally {clearTimeout(timer);}
}
async function open(){
 browser=await puppeteer.launch({headless:true,timeout:30000,protocolTimeout:30000,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
 page=await browser.newPage();
 await page.setViewport({width,height,deviceScaleFactor:1});
 page.on('pageerror',e=>console.error('PAGE ERROR:',e.message));
 page.on('requestfailed',r=>console.error('REQUEST FAILED:',r.url(),r.failure()?.errorText));
 await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
 await page.waitForFunction('window.__ready === true && typeof window.setTime === "function"',{timeout:45000,polling:250});
 console.log('Scene ready:',await browser.version());
}
try{
 for(let i=0;i<count;i++){
  const file=framePath(i);
  if(fs.existsSync(file)&&jpegOK(fs.readFileSync(file))){done++;resumed++;continue;}
  for(let attempt=1;attempt<=2;attempt++){
   try{
    if(!browser) await open();
    const t=start+i/fps;
    console.log('Frame '+(i+1)+'/'+count+' t='+t.toFixed(3)+' attempt='+attempt+' render');
    let data;
    if(mode==='canvas'){
     // Synchronous readback within the same browser task as renderer.render().
     const uri=await deadline(page.evaluate(async t=>{
      const canvas=document.querySelector('canvas');
      if(!canvas) throw Error('Scene canvas missing');
      const result=window.setTime(t);
      if(result?.then) await result;
      return canvas.toDataURL('image/jpeg',0.92);
     },t),35000,'canvas evaluation/readback');
     if(!uri.startsWith('data:image/jpeg;base64,')) throw Error('Canvas capture did not return JPEG');
     data=Buffer.from(uri.split(',')[1],'base64');
    }else{
     await deadline(page.evaluate(t=>window.setTime(t),t),35000,'setTime');
     console.log('Frame '+(i+1)+' screenshot');
     data=Buffer.from(await deadline(page.screenshot({type:'jpeg',quality:92,captureBeyondViewport:false,timeout:30000}),35000,'screenshot'));
    }
    if(!jpegOK(data)) throw Error('Invalid JPEG');
    fs.writeFileSync(file+'.part',data);
    fs.renameSync(file+'.part',file);
    done++;
    console.log('Frame '+done+'/'+count+' saved ('+data.length+' bytes)');
    report('rendering');
    break;
   }catch(e){
    console.error('Frame '+i+' failed:',e.message);
    killBrowser();
    if(attempt===2)throw e;
   }
  }
 }
 report('rendered');
 console.log('Render finished:',done,'frames,',resumed,'resumed');
}catch(e){report('failed',e.message);throw e;}
finally{
 if(browser) {try{await deadline(browser.close(),5000,'close')}catch{killBrowser();}}
 server.close();
}
