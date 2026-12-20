// Advanced visual profile is explicit scene opt-in. HDRI/env, screen-space AO and restrained bloom.
export function configureAdvanced(rig,opts){
 if(opts.fx==='basic')return {mode:'basic',applied:false};
 if(!rig?.THREE||!rig.renderer?.isWebGLRenderer||!rig.scene?.isScene||typeof rig.configureEffects!=='function')throw Error('Advanced lighting requires scene.configureEffects opt-in');
 const settings={ao:true,bloom:true,environment:true,profile:opts.profile,shadow:opts.shadow!==false};
 const result=rig.configureEffects(settings);
 if(!result||result.ao!==true||result.environment!==true||result.bloom!==true)throw Error('Scene did not confirm all advanced effects');
 return {mode:'advanced',applied:true,...result};
}
