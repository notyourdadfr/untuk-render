import fs from 'node:fs';import path from 'node:path';
const dirs=process.argv.slice(2);if(!dirs.length)throw Error('Pass one or more verified render directories');
const results=dirs.map(dir=>{const read=n=>JSON.parse(fs.readFileSync(path.join(dir,n))),m=read('manifest.json'),g=read('guardian.json');if(g.status!=='passed'||g.job!==m.job||g.resumed!==0||g.frames<6||!(g.secondsPerFrame>0))throw Error('Calibration needs at least 6 fresh verified frames: '+dir);
return {key:JSON.stringify([m.scene,m.width,m.height,m.ss,m.profile,m.shadow,m.backend,m.studio.fx,m.studio.camera]),secondsPerFrame:g.secondsPerFrame,frames:g.frames,adapter:m.runtime.adapter,browser:m.runtime.browserVersion,source:m.source};});
console.log(JSON.stringify(results,null,2));
