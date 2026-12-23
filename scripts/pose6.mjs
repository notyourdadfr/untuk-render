import puppeteer from 'puppeteer';
import fs from 'node:fs';
import {validatePose} from './validation-v4.mjs';

const n=Number(process.argv[2]);
if(!Number.isInteger(n)||n<12||n>2040)throw Error('Expected 12–2040 frames');
const browser=await puppeteer.launch({args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const report={frames:0,checks:0,anchors:{},failures:[],fps:24};
const began=Date.now();
try {
 const page=await browser.newPage();
 const files={
  '/':'scenes/flat-tracker-v6/index.html',
  '/vendor/three/build/three.module.js':'node_modules/three/build/three.module.js',
  '/vendor/three/build/three.core.js':'node_modules/three/build/three.core.js'
 };
 await page.setRequestInterception(true);
 page.on('request',r=>{
  const path=new URL(r.url()).pathname;
  if(!Object.hasOwn(files,path))return r.abort();
  return r.respond({status:200,contentType:path==='/'?'text/html; charset=utf-8':'text/javascript',body:fs.readFileSync(files[path])});
 });
 page.on('pageerror',e=>console.error(e.message));
 await page.goto('http://localhost/?render=1&poseOnly=1&w=360&h=640');
 await page.waitForFunction('window.__ready===true');
 const locks=new Map();
 for(let start=0;start<n;start+=48){
  const batch=await page.evaluate((i,end)=>{
   const poses=[];
   for(;i<end;i++){
    window.setTime(i/24);
    poses.push(window.__studioV4.probe());
   }
   return poses;
  },start,Math.min(n,start+48));
  for(const pose of batch){
   const frame=report.frames++;
   const q=validatePose(pose);
   report.checks+=q.checks;
   if(!q.supported||!pose.anchors?.length)q.issues.push({code:'missing_rig'});
   for(const a of pose.anchors||[]){
    const d=Math.hypot(...a.actual.map((x,j)=>x-a.target[j]));
    const stat=report.anchors[a.name]??={samples:0,maxError:0};
    stat.samples++;
    stat.maxError=Math.max(d,stat.maxError);
    const prev=locks.get(a.name);
    if(prev && prev.frame===frame-1 && a.name.includes('shoe') &&
       a.target.every((x,j)=>Math.abs(x-prev.target[j])<1e-6) &&
       Math.hypot(...a.actual.map((x,j)=>x-prev.actual[j]))>0.005)
       q.issues.push({code:'foot_slide',label:a.name});
    locks.set(a.name,{...a,frame});
   }
   if(q.issues.length)report.failures.push({frame,seconds:frame/24,issues:q.issues});
  }
 }
 if(report.failures.length)throw Error('Pose gate failed on '+report.failures.length+' frames');
 report.passed=true;
} finally {
 report.elapsedMs=Date.now()-began;
 fs.writeFileSync('pose-report.json',JSON.stringify(report,null,2));
 console.log(report.frames,report.checks,report.failures.slice(0,2));
 await browser.close();
}