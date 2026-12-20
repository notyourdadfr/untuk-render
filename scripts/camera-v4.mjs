// Absolute-time shot evaluation. No frame-dependent state or cumulative transforms.
const clamp=x=>Math.max(0,Math.min(1,x));
const mix=(a,b,p)=>a+(b-a)*p;
export function sampleCamera(shots,t){
 if(!Array.isArray(shots)||!shots.length||!Number.isFinite(t))throw Error('Invalid camera timeline');
 let s=shots.find(x=>t>=x.start&&t<x.end)??(t<shots[0].start?shots[0]:shots.at(-1));
 for(const k of ['position','endPosition','target','endTarget'])if(!Array.isArray(s[k])||s[k].length!==3||!s[k].every(Number.isFinite))throw Error('Invalid camera vector '+k);
 if(!Number.isFinite(s.start)||!Number.isFinite(s.end)||s.end<=s.start||!Number.isFinite(s.fov)||s.fov<15||s.fov>100)throw Error('Invalid shot');
 let p=clamp((t-s.start)/(s.end-s.start));if(s.ease!=='linear')p=p*p*(3-2*p);
 const lerp=(a,b)=>a.map((v,i)=>mix(v,b[i],p));
 return {id:s.id??'shot',position:lerp(s.position,s.endPosition),target:lerp(s.target,s.endTarget),fov:s.fov};
}
export function applyCamera(camera,shots,t){
 const x=sampleCamera(shots,t);camera.position.set(...x.position);camera.lookAt(...x.target);camera.fov=x.fov;camera.updateProjectionMatrix();return x;
}
export function validateTimeline(shots){
 let previous=-Infinity;for(const s of shots){sampleCamera([s],s.start);if(s.start<previous)throw Error('Overlapping camera shots');previous=s.end;}return true;
}
