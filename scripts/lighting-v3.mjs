// V3.1 opt-in scene lighting. Scene contract: {THREE, renderer, scene, key, fill, rim, hemi?}.
export const LIGHTING_PRESETS=Object.freeze({
 daylight:{key:0xffe6ca,ki:2.6,fill:0xc3dbff,fi:.65,rim:0xffefdc,ri:1.15,exposure:1.02,ambient:.65,env:.75},
 workshop:{key:0xffdfb8,ki:2.9,fill:0xb8d1ed,fi:.72,rim:0xffc780,ri:1.45,exposure:1.08,ambient:.46,env:.65},
 night:{key:0xb8ccff,ki:1.65,fill:0x7ca5ff,fi:.30,rim:0xffbd7d,ri:1.85,exposure:.95,ambient:.25,env:.40}
});
export function applyLighting(rig,profile,opts={}){
 if(profile==='original')return {profile,applied:false,reason:'Original pipeline preserved'};
 const p=LIGHTING_PRESETS[profile];
 if(!p)throw Error('Unknown lighting profile: '+profile);
 if(!rig?.THREE||!rig.renderer?.isWebGLRenderer||!rig.scene?.isScene||!rig.key?.isDirectionalLight||!rig.fill?.isLight||!rig.rim?.isLight)
  throw Error('Cinematic profile requires explicit window.__renderScene contract; use original for legacy scenes');
 const {THREE,scene,renderer,key,fill,rim,hemi}=rig;
 // Only named, artist-selected rig lights are changed. No material, transform, geometry or camera edits.
 for(const [l,c,i] of [[key,p.key,p.ki],[fill,p.fill,p.fi],[rim,p.rim,p.ri]]){l.color.setHex(c);l.intensity=i;}
 if(hemi?.isHemisphereLight)hemi.intensity=p.ambient;
 if(scene.environment&&'environmentIntensity' in scene)scene.environmentIntensity=p.env;
 renderer.toneMapping=THREE.ACESFilmicToneMapping;
 renderer.toneMappingExposure=p.exposure;
 renderer.outputColorSpace=THREE.SRGBColorSpace;
 const shadow=opts.shadow!==false;
 renderer.shadowMap.enabled=shadow;
 key.castShadow=shadow;
 if(shadow){
  renderer.shadowMap.type=THREE.PCFShadowMap;
  const limit=opts.hosted?1024:Math.min(2048,renderer.capabilities.maxTextureSize);
  if(!key.shadow)throw Error('Key light lacks shadow settings');
  key.shadow.mapSize.set(limit,limit);
  if(key.shadow.map){key.shadow.map.dispose();key.shadow.map=null}
  key.shadow.bias=-0.00025;key.shadow.normalBias=.018;key.shadow.radius=2;
  key.shadow.needsUpdate=true;renderer.shadowMap.needsUpdate=true;
 }
 return {profile,applied:true,exposure:p.exposure,shadow,mapSize:shadow?key.shadow.mapSize.x:0,engine:'ACES Filmic / PCF'};
}
