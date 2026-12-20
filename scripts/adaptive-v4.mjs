// Runs a measured preview, selects a preset from a user-defined time/storage budget.
// No automatic downgrade for an existing render; selected settings must be explicit.
import {planJob,estimateJob,PRESETS} from './v4-core.mjs';
import fs from 'node:fs';
export function choosePreset(raw,measurements,budget){
 if(!Number.isFinite(budget.seconds)||budget.seconds<=0||!Number.isFinite(budget.rawBytes)||budget.rawBytes<=0)throw Error('Positive budgets required');
 const candidates=[];for(const preset of ['ultra','balanced','preview']){const p=planJob({...raw,preset});const key=JSON.stringify([p.config.scene,p.config.width,p.config.height,p.config.ss,p.config.profile,p.config.shadow,p.config.backend,p.studio.fx,p.studio.camera]);const c=measurements.find(x=>x.key===key);const e=estimateJob(p.config,c);candidates.push({preset,key,...e,fits:e.estimatedRenderSeconds!==null&&e.estimatedRenderSeconds<=budget.seconds&&e.rawRGBABytesUpperEstimate<=budget.rawBytes});}
 return {selected:candidates.find(x=>x.fits)?.preset??null,candidates,warning:'Calibration is an estimate, not a guarantee; use same host and representative shots.'}
}
if(process.argv[1]&&process.argv[1].endsWith('adaptive-v4.mjs')){const x=JSON.parse(fs.readFileSync(process.argv[2]));console.log(JSON.stringify(choosePreset(x.job,x.measurements,x.budget),null,2))}
