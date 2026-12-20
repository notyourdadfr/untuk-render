// Real local/CI browser integration test: original MP4, corrupt checkpoint recovery, identity mismatch, lighting.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
const base=path.resolve(process.env.QA_DIR??fs.mkdtempSync(path.join(os.tmpdir(),'v3-integration-')));
fs.mkdirSync(base,{recursive:true});console.log('QA_DIR',base);
const results=[];
const config={...process.env,SCENE:'render-v3-qa',FPS:'6',DURATION:'1',START:'0',RESOLUTION:'360x640',CAPTURE_MODE:'page',SUPERSAMPLE:'1',BACKEND:'cpu',PROFILE:'original',SHADOWS:'true',MAX_SECONDS:'120'};
function run(file,dir,extra={},expect=0){
 const env={...config,OUT_DIR:path.join(base,dir),...extra};
 const p=spawnSync(process.execPath,[file],{env,encoding:'utf8',timeout:160000,maxBuffer:4*1024*1024});
 console.log(p.stdout,p.stderr);assert.equal(p.status,expect,file+' expected exit '+expect+': '+p.error?.message);return p;
}
function read(dir,name='report.json'){return JSON.parse(fs.readFileSync(path.join(base,dir,name),'utf8'))}
function test(name,fn){fn();results.push({name,passed:true});console.log('PASS',name)}
test('original page capture, 6 distinct frames, verified MP4',()=>{
 run('scripts/render-v3.mjs','original');run('scripts/encode-v3.mjs','original');
 const r=read('original');assert.equal(r.status,'verified');assert.equal(r.done,6);assert.equal(r.uniqueFrames,6);
});
test('resume repairs a corrupted PNG and a missing checkpoint only',()=>{
 const d=path.join(base,'original');fs.writeFileSync(path.join(d,'f000001.png'),'CORRUPT');fs.unlinkSync(path.join(d,'f000004.json'));
 run('scripts/render-v3.mjs','original');const r=read('original');assert.equal(r.resumed,4);assert.equal(r.done,6);run('scripts/encode-v3.mjs','original');assert.equal(read('original').status,'verified')
});
test('different timeline cannot resume old output',()=>{const before=read('original','manifest.json');run('scripts/render-v3.mjs','original',{START:'0.2'},1);assert.deepEqual(read('original','manifest.json'),before)});
test('cinematic workshop profile actually applies, verified output',()=>{
 run('scripts/render-v3.mjs','workshop',{PROFILE:'workshop'});run('scripts/encode-v3.mjs','workshop');
 const m=read('workshop','manifest.json');assert.equal(m.runtime.lighting.applied,true);assert.equal(m.runtime.lighting.exposure,1.08);assert.equal(read('workshop').status,'verified');
 const a=fs.readFileSync(path.join(base,'original','f000000.png')),b=fs.readFileSync(path.join(base,'workshop','f000000.png'));assert.notDeepEqual(a,b);
});
if(process.env.FULL_QA==='1'){
 test('bounded frame retry, terminal failure keeps valid checkpoint',()=>{
  run('scripts/render-v3.mjs','fault',{SCENE:'render-v3-fault'},1);
  const r=read('fault');assert.equal(r.status,'failed');assert.equal(r.done,1);assert.equal(r.retries,1);
  assert.equal(fs.existsSync(path.join(base,'fault','f000000.png')),true);
  assert.equal(fs.existsSync(path.join(base,'fault','f000001.png')),false);
 });
 test('same source and settings reproduce exact first-frame checksum',()=>{
  run('scripts/render-v3.mjs','repeat');
  assert.equal(read('original','f000000.json').sha256,read('repeat','f000000.json').sha256);
 });
 for(const profile of ['daylight','night'])test(profile+' verified actual output',()=>{run('scripts/render-v3.mjs',profile,{PROFILE:profile});run('scripts/encode-v3.mjs',profile);assert.equal(read(profile).status,'verified')});
 test('supersampling outputs exact requested dimensions',()=>{run('scripts/render-v3.mjs','ss',{SUPERSAMPLE:'1.5',DURATION:'.5',PROFILE:'daylight'});run('scripts/encode-v3.mjs','ss');assert.equal(read('ss').video.width,360);assert.equal(read('ss').video.height,640)});
 test('canvas mode works (DOM omitted by design)',()=>{run('scripts/render-v3.mjs','canvas',{CAPTURE_MODE:'canvas',DURATION:'.5'});run('scripts/encode-v3.mjs','canvas');assert.equal(read('canvas').status,'verified')});
 test('encoder refuses partial frame set, stale verified artifact removed',()=>{fs.unlinkSync(path.join(base,'canvas','f000001.png'));run('scripts/encode-v3.mjs','canvas',{},1);assert.equal(read('canvas').status,'invalid_frames');assert.equal(fs.existsSync(path.join(base,'canvas','preview.mp4')),false)});
}
fs.writeFileSync(path.join(base,'qa-summary.json'),JSON.stringify({passed:results.length,results},null,2));console.log('QA PASS',results.length);
