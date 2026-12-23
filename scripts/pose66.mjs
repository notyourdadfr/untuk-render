import puppeteer from 'puppeteer';
import {createHash} from 'node:crypto';
import fs from 'node:fs';
import {validatePose} from './validation-v4.mjs';

const n=Number(process.argv[2]);
if(!Number.isInteger(n)||n<12||n>360)throw Error('Expected 12–360 frames');
const browser=await puppeteer.launch({args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader']});
const report={frames:0,checks:0,anchors:{},failures:[],fps:24};
report.sceneSha256=createHash("sha256").update(fs.readFileSync("scenes/bench66/index.html")).digest("hex");
const snapshots=new Map();
const began=Date.now();
try {
 const page=await browser.newPage();
 const files={
  '/':'scenes/bench66/index.html',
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
 const locks=new Map();let last=null,older=null;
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
   const s=pose.state66;
   if(frame%45===0||frame===n-1||[89,179,269].includes(frame))snapshots.set(frame,JSON.stringify(pose));
   if(last)for(let j=0;j<4;j++){
    const jump=Math.hypot(...s.joints[j].map((a,k)=>a-last.joints[j][k]));
    if(!Number.isFinite(jump)||jump>.12)q.issues.push({code:'joint_jump',joint:j,jump});
   }
   if(frame>=Math.ceil(7.8*24)){
    const [x,y,z]=s.seat;
    const gap=Math.abs(y-.045);
    report.seatedFrames=(report.seatedFrames||0)+1;
    report.maxSeatGap=Math.max(report.maxSeatGap||0,gap);
    if(![x,y,z].every(Number.isFinite)||gap>.008||Math.abs(z)>.05||x<-.14||x>.08)
      q.issues.push({code:'off_saddle',seat:s.seat});
   }
   if(!s.visible)q.issues.push({code:'missing_bike_or_rider'});
   if(Math.abs(s.wheel*0.37+s.turn*4.1)>0.001)q.issues.push({code:'wheel_slip'});
   for(const pt of pose.points.filter(p=>p.name.endsWith('Hub'))){
    const [x,,z]=pt.position;
    const gap=Math.hypot(x-1.85,z+2.2)-.68;
    if(gap<0)q.issues.push({code:'bin_collision',gap});
   }
   if(last){
    const delta=s.body.map((x,i)=>x-last.body[i]);
    if(Math.hypot(...delta)>.11)q.issues.push({code:'root_jump'});
    if(older&&Math.hypot(...delta.map((d,i)=>d-last.body[i]+older.body[i]))>.035)
     q.issues.push({code:'root_jitter'});
   }
   older=last;last=s;
   if(!q.supported||pose.segments.length!==8||(frame>=188&&pose.anchors.filter(a=>a.name.includes('wrist')).length!==2))q.issues.push({code:'missing_rig'});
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
 report.seekChecks=0;
 for(const [i,expected] of [...snapshots].reverse()){
  const actual=await page.evaluate(f=>{setTime(f/24);return JSON.stringify(window.__studioV4.probe())},i);
  report.seekChecks++;
  if(actual!==expected)report.failures.push({frame:i,issues:[{code:'seek_mismatch'}]});
 }
 if(report.failures.length)throw Error('Pose gate failed on '+report.failures.length+' frames');
 report.passed=true;
} finally {
 report.elapsedMs=Date.now()-began;
 fs.writeFileSync('pose-report.json',JSON.stringify(report,null,2));
 console.log(report.frames,report.checks,report.failures.slice(0,2));
 await browser.close();
}
