(() => {
 const v = window.__studio67 || window.__studioV4 || {};
 const handle = window.__renderScene || {};
 const seek = v.seek?.bind(v) || window.setTime?.bind(window);
 if (!seek) throw Error("Scene needs setTime(seconds) or __studio67.seek");
 const tracks = handle.scene?.animations || [];
 const duration = Number(v.duration ?? window.__duration ?? window.DURATION);
 const camera = v.camera || handle.camera;
 const caps = {duration:duration>0 && Number.isFinite(duration)?duration:null,
   camera:camera?.type || (camera?'scene':'unexposed'), clips:tracks.map(t=>t.name),
   animation: v.seek?'seek':'setTime', pose:typeof v.probe==='function',
   canvases:document.querySelectorAll('canvas').length,iframes:window.frames.length};
 const outer = document.querySelector('iframe');
 if (outer && document.querySelectorAll('iframe').length===1 && !caps.canvases &&
     (outer.offsetWidth>innerWidth || outer.offsetHeight>innerHeight)) {
   if(Math.abs(outer.offsetWidth/outer.offsetHeight-innerWidth/innerHeight)>.002)
      throw Error('Fixed iframe aspect ratio mismatch');
   outer.style.transformOrigin='0 0';
   outer.style.transform='scale('+(innerWidth/outer.offsetWidth)+')';
 }
 window.__seek67=async t=>{
   await seek(t);
   await document.fonts.ready;
   await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
   const pose=caps.pose?await v.probe(t):null;
   const result=validatePose(pose);
   if(caps.pose && !result.supported) throw Error('Probe returned no usable checks');
   const bounds=[];
   for(const el of document.querySelectorAll('[data-subtitle]')){
     const b=el.getBoundingClientRect();
     if(b.width&&b.height) bounds.push([b.left/innerWidth,b.top/innerHeight,b.right/innerWidth,b.bottom/innerHeight]);
   }
   if(bounds.some(([l,u,r,b])=>l<.05||u<.08||r>.95||b>.85))throw Error('Subtitle outside safe area');
   return {...result,subtitles:bounds.length};
 };
 return caps;
})()
