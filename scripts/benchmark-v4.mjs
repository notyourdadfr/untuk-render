import fs from 'node:fs';import path from 'node:path';import {json} from './v3-core.mjs';
function get(dir){let g=JSON.parse(fs.readFileSync(path.join(dir,'guardian.json'))),m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));if(g.status!=='passed'||g.job!==m.job||m.scene!=='golden-workshop')throw Error('Golden verified output required');return {g,m}}
const a=get(process.argv[2]),b=process.argv[3]?get(process.argv[3]):null;
const settings=({m})=>JSON.stringify([m.scene,m.start,m.duration,m.fps,m.width,m.height,m.ss,m.profile,m.shadow,m.aa,m.backend,m.studio,m.runtime.browserVersion,m.runtime.adapter,m.runtime.arch,m.runtime.platform]);
const result={baseline:a.g,candidate:b?.g??null,comparable:b?settings(a)===settings(b):null,notes:'Compare only on same machine and load; source changes are expected. Repeated-frame hashes are not a visual quality score.'};
if(b&&result.comparable){result.renderTimeDeltaPercent=100*(b.g.renderSeconds/a.g.renderSeconds-1);result.exactFinalBytesMatch=a.g.sha256===b.g.sha256}
console.log(json(result));
