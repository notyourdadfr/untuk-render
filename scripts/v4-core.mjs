// V4 job planner: explicit quality, bounded hosted previews, calibrated estimate.
import {parseConfig} from './v3-core.mjs';
export const PRESETS=Object.freeze({
 preview:{resolution:'360x640',fps:12,ss:1,fx:'basic',crf:23},
 balanced:{resolution:'720x1280',fps:24,ss:1,fx:'advanced',crf:18},
 ultra:{resolution:'1080x1920',fps:30,ss:1.5,fx:'advanced',crf:16}
});
export const cameras=['scene','director','hero','macro','tracking','overview'];
export const effects=['basic','advanced'];
export function planJob(raw={},hosted=false,production=false){
 const preset=raw.preset??'preview';if(!Object.hasOwn(PRESETS,preset))throw Error('Unknown quality preset');
 const p=PRESETS[preset],scene=raw.scene??'golden-workshop',camera=raw.camera??'director',fx=raw.fx??p.fx;
 if(!cameras.includes(camera)||!effects.includes(fx))throw Error('Invalid camera/effect');
 const audio=raw.audio??'scene';if(!['none','scene'].includes(audio))throw Error('Invalid audio mode');
 if(raw.strict!==undefined&&typeof raw.strict!=='boolean')throw Error('strict must be boolean');
 const env={RENDER_HOSTED_PRODUCTION:hosted&&production?'1':'0',SCENE:scene,START:String(raw.start??0),DURATION:String(raw.duration??1),FPS:String(raw.fps??p.fps),RESOLUTION:raw.resolution??p.resolution,PROFILE:raw.profile??'workshop',SUPERSAMPLE:String(raw.ss??p.ss),BACKEND:raw.backend??'cpu',CAPTURE_MODE:'page',SHADOWS:raw.shadow===false?'false':'true',ANTIALIAS:'true',MAX_SECONDS:String(raw.maxSeconds??(hosted?(production?900:480):3600)),FRAME_TIMEOUT_MS:String(raw.frameTimeout??(hosted?40000:90000)),PREVIEW_ONLY:hosted?'1':'0',GITHUB_ACTIONS:hosted?'true':'false'};
 const config=parseConfig(env);
 const crf=Number(raw.crf??p.crf);if(!Number.isInteger(crf)||crf<12||crf>28)throw Error('Invalid CRF');
 if(hosted&&!production&&fx==='advanced'&&config.width>540)throw Error('Hosted advanced preview max 540x960');
 const studio={version:'4.0.0-beta.1',preset,camera,fx,audio,strict:raw.strict??false,crf};
 return {env:{...env,V4_OPTIONS:JSON.stringify(studio),CRF:String(crf)},config,studio};
}
export function parseStudio(s){
 let x;try{x=JSON.parse(s??'{}')}catch{throw Error('Invalid V4_OPTIONS JSON')}
 if(x.version!=='4.0.0-beta.1'||!Object.hasOwn(PRESETS,x.preset)||!cameras.includes(x.camera)||!effects.includes(x.fx)||!['none','scene'].includes(x.audio)||typeof x.strict!=='boolean'||!Number.isInteger(x.crf)||x.crf<12||x.crf>28)throw Error('Use V4 planner to set valid V4_OPTIONS');
 return {version:x.version,preset:x.preset,camera:x.camera,fx:x.fx,audio:x.audio,strict:x.strict,crf:x.crf};
}
export function estimateJob(config,calibration=null){
 const uncompressedBytes=config.width*config.height*4*config.count;
 const measured=calibration?.secondsPerFrame;
 // Calibrations must be from same scene/settings; otherwise return no time prediction.
 const valid=Number.isFinite(measured)&&measured>0;
 return {frames:config.count,actualSeconds:config.count/config.fps,rawRGBABytesUpperEstimate:uncompressedBytes,estimatedRenderSeconds:valid?Math.ceil(measured*config.count):null,estimateKind:valid?'same-settings measured rate':'uncalibrated; run preview first'};
}
