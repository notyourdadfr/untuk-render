import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---------- renderer / scene ----------
const _q=new URLSearchParams(location.search);const W=parseInt(_q.get('w')||'1080'),H=parseInt(_q.get('h')||'1920');
const renderer=new THREE.WebGLRenderer({antialias:W>720});
renderer.setSize(W,H);renderer.setPixelRatio(1);
renderer.shadowMap.enabled=_q.get('noshadow')!=='1';renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.04;
renderer.outputColorSpace=THREE.SRGBColorSpace;
document.getElementById('wrap').prepend(renderer.domElement);
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x2a2018);
scene.fog=new THREE.Fog(0x3a2a1c,9,22);
const pmrem=new THREE.PMREMGenerator(renderer);
scene.environment=pmrem.fromScene(new RoomEnvironment(),0.04).texture;
if('environmentIntensity' in scene) scene.environmentIntensity=W>720?0.72:0.4;
const camera=new THREE.PerspectiveCamera(40,W/H,0.1,80);

// ---------- lights ----------
scene.add(new THREE.HemisphereLight(0xd8e6f2,0x8a6a48,0.38));
const key=new THREE.DirectionalLight(0xffc284,3.2);
key.position.set(5.5,6.5,4.5);key.castShadow=true;
key.shadow.mapSize.set(W>720?2048:1024,W>720?2048:1024);
key.shadow.camera.left=-4.5;key.shadow.camera.right=4.5;
key.shadow.camera.top=4.5;key.shadow.camera.bottom=-3;
key.shadow.camera.near=1;key.shadow.camera.far=22;
key.shadow.bias=-0.0004;key.shadow.normalBias=0.015;key.shadow.radius=5;
scene.add(key);
const rim=new THREE.DirectionalLight(0xffd9a8,W>720?1.9:0);rim.position.set(-5,3.6,-4.5);scene.add(rim);
const fill=new THREE.DirectionalLight(0xbdd2e8,W>720?0.5:0);fill.position.set(-4,2.5,5);scene.add(fill);
const lampLight=new THREE.PointLight(0xffc98a,W>720?16:0,10,1.9);
lampLight.position.set(-1.6,2.85,-0.9);scene.add(lampLight);

// ---------- procedural textures ----------
let seed=29;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
function canvasTex(w,h,draw,rx=1,ry=1,srgb=true){
  const c=document.createElement('canvas');c.width=w;c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);
  t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);
  t.anisotropy=8;
  if(srgb)t.colorSpace=THREE.SRGBColorSpace;
  return t;
}
const concreteTex=canvasTex(1024,1024,(g,w,h)=>{
  g.fillStyle='#776a5a';g.fillRect(0,0,w,h);
  for(let i=0;i<260;i++){const v=100+rnd()*60|0;
    g.fillStyle=`rgba(${v},${v-12},${v-34},${.05+rnd()*.12})`;
    g.beginPath();g.ellipse(rnd()*w,rnd()*h,20+rnd()*130,12+rnd()*70,rnd()*3,0,7);g.fill();}
  for(let i=0;i<16;i++){ // oil stains
    const x=rnd()*w,y=rnd()*h,r=8+rnd()*46;
    const gr=g.createRadialGradient(x,y,1,x,y,r);
    gr.addColorStop(0,`rgba(28,24,20,${.14+rnd()*.16})`);gr.addColorStop(1,'rgba(28,24,20,0)');
    g.fillStyle=gr;g.beginPath();g.ellipse(x,y,r,r*.62,rnd()*3,0,7);g.fill();}
  g.strokeStyle='rgba(52,44,36,.65)';g.lineWidth=4;
  g.beginPath();g.moveTo(0,h/2);g.lineTo(w,h/2);g.moveTo(w/2,0);g.lineTo(w/2,h);g.stroke();
  g.strokeStyle='rgba(60,50,40,.35)';g.lineWidth=1.6;
  for(let i=0;i<14;i++){let x=rnd()*w,y=rnd()*h;g.beginPath();g.moveTo(x,y);
    for(let s=0;s<6;s++){x+=(rnd()-.5)*90;y+=(rnd()-.5)*90;g.lineTo(x,y);}g.stroke();}
  for(let i=0;i<9000;i++){g.fillStyle=rnd()<.5?'rgba(64,54,42,.28)':'rgba(226,214,194,.24)';
    g.fillRect(rnd()*w,rnd()*h,2,2);}
},7,7);
const concreteRough=canvasTex(512,512,(g,w,h)=>{
  g.fillStyle='#9a9a9a';g.fillRect(0,0,w,h);
  for(let i=0;i<70;i++){const x=rnd()*w,y=rnd()*h,r=14+rnd()*80;
    const gr=g.createRadialGradient(x,y,1,x,y,r);
    gr.addColorStop(0,'rgba(40,40,40,.75)');gr.addColorStop(1,'rgba(40,40,40,0)');
    g.fillStyle=gr;g.beginPath();g.ellipse(x,y,r,r*.6,rnd()*3,0,7);g.fill();}
},7,7,false);
function sengTex(tint,rust){
  return canvasTex(512,512,(g,w,h)=>{
    for(let x=0;x<w;x++){const v=.8+.2*Math.sin(x/w*Math.PI*32);
      g.fillStyle=`rgb(${tint[0]*v|0},${tint[1]*v|0},${tint[2]*v|0})`;g.fillRect(x,0,1,h);}
    for(let i=0;i<90*rust;i++){g.fillStyle=`rgba(126,70,36,${.05+rnd()*.2})`;
      g.beginPath();g.ellipse(rnd()*w,h*.3+rnd()*h*.7,2+rnd()*16,14+rnd()*80,0,0,7);g.fill();}
    for(let i=0;i<2600;i++){g.fillStyle=rnd()<.5?'rgba(60,50,40,.18)':'rgba(230,226,214,.14)';
      g.fillRect(rnd()*w,rnd()*h,2,2);}
    g.fillStyle='rgba(52,40,28,.5)';g.fillRect(0,h-10,w,10);
    g.fillStyle='rgba(40,34,28,.8)';
    for(let x=32;x<w;x+=64)for(const y of[26,h-30]){g.beginPath();g.arc(x,y,4,0,7);g.fill();}
  });
}
const woodTex=canvasTex(512,256,(g,w,h)=>{
  g.fillStyle='#8a6844';g.fillRect(0,0,w,h);
  for(let p=0;p<4;p++){const y0=p*h/4;
    g.fillStyle=`rgba(${110+rnd()*40|0},${78+rnd()*26|0},44,.55)`;g.fillRect(0,y0,w,h/4);
    for(let i=0;i<26;i++){g.strokeStyle=`rgba(70,48,26,${.12+rnd()*.25})`;g.lineWidth=1+rnd()*2;
      g.beginPath();const yy=y0+rnd()*h/4;g.moveTo(0,yy);
      g.bezierCurveTo(w*.3,yy+(rnd()-.5)*8,w*.7,yy+(rnd()-.5)*8,w,yy);g.stroke();}
    g.fillStyle='rgba(40,26,14,.8)';g.fillRect(0,y0,w,3);}
});
const leatherTex=canvasTex(512,512,(g,w,h)=>{
  g.fillStyle='#4a2a15';g.fillRect(0,0,w,h);
  for(let i=0;i<7000;i++){g.fillStyle=rnd()<.5?'rgba(46,28,14,.22)':'rgba(170,118,70,.18)';
    g.fillRect(rnd()*w,rnd()*h,2.4,1.6);}
  g.strokeStyle='rgba(232,196,148,.55)';g.lineWidth=2.4;g.setLineDash([12,8]);
  for(let i=-4;i<9;i++){g.beginPath();g.moveTo(i*80,0);g.lineTo(i*80+h,h);g.stroke();
    g.beginPath();g.moveTo(i*80+h,0);g.lineTo(i*80,h);g.stroke();}
  g.setLineDash([]);
});
const flannelTex=canvasTex(256,256,(g,w,h)=>{
  g.fillStyle='#7e342c';g.fillRect(0,0,w,h);
  for(let i=0;i<w;i+=32){g.fillStyle='rgba(40,18,16,.42)';g.fillRect(i,0,13,h);g.fillRect(0,i,w,13);}
  for(let i=16;i<w;i+=32){g.fillStyle='rgba(238,214,180,.30)';g.fillRect(i,0,3,h);g.fillRect(0,i,w,3);}
},2,2);
const denimTex=canvasTex(256,256,(g,w,h)=>{
  g.fillStyle='#33404e';g.fillRect(0,0,w,h);
  for(let i=0;i<6000;i++){g.fillStyle=rnd()<.5?'rgba(18,26,36,.35)':'rgba(110,132,156,.22)';
    g.fillRect(rnd()*w,rnd()*h,2,1.2);}
  g.strokeStyle='rgba(232,170,84,.85)';g.lineWidth=2.4;g.setLineDash([8,6]);
  g.strokeRect(14,14,w-28,h-28);g.setLineDash([]);
},2,2);
const brushedTex=canvasTex(256,256,(g,w,h)=>{
  g.fillStyle='#9aa0a6';g.fillRect(0,0,w,h);
  for(let i=0;i<900;i++){g.strokeStyle=`rgba(${rnd()<.5?60:225},${rnd()<.5?64:230},${rnd()<.5?70:236},.16)`;
    g.lineWidth=1;const y=rnd()*h;g.beginPath();g.moveTo(0,y);g.lineTo(w,y+(rnd()-.5)*4);g.stroke();}
},2,2);
const dialTex=canvasTex(256,256,(g,w,h)=>{
  g.fillStyle='#f2ead8';g.beginPath();g.arc(128,128,126,0,7);g.fill();
  g.strokeStyle='#26221e';g.lineWidth=5;g.beginPath();g.arc(128,128,118,0,7);g.stroke();
  g.fillStyle='#26221e';g.font='bold 30px DejaVu Sans';g.textAlign='center';
  for(let i=0;i<=8;i++){const a=Math.PI*0.75+i/8*Math.PI*1.5;
    const x=128+Math.cos(a)*88,y=128+Math.sin(a)*88;
    g.fillText(String(i*20),x,y+10);
    g.save();g.translate(128,128);g.rotate(a);g.fillRect(100,-3,16,6);g.restore();}
  g.save();g.translate(128,128);g.rotate(Math.PI*0.78);
  g.fillStyle='#b03a2e';g.fillRect(0,-4,92,8);g.restore();
  g.beginPath();g.arc(128,128,13,0,7);g.fillStyle='#26221e';g.fill();
  g.font='bold 24px DejaVu Sans';g.fillText('km/h',128,196);
});
const lampTex=canvasTex(256,256,(g)=>{
  const gr=g.createRadialGradient(128,128,6,128,128,128);
  gr.addColorStop(0,'#fff6da');gr.addColorStop(.55,'#f4e3b2');gr.addColorStop(1,'#c9b183');
  g.fillStyle=gr;g.fillRect(0,0,256,256);
  g.strokeStyle='rgba(150,128,88,.55)';g.lineWidth=3;
  for(let r=22;r<130;r+=20){g.beginPath();g.arc(128,128,r,0,7);g.stroke();}
  for(let i=0;i<24;i++){const a=i/24*Math.PI*2;g.beginPath();
    g.moveTo(128+Math.cos(a)*14,128+Math.sin(a)*14);
    g.lineTo(128+Math.cos(a)*128,128+Math.sin(a)*128);g.stroke();}
});
const heatTex=canvasTex(512,64,(g,w,h)=>{
  const gr=g.createLinearGradient(0,0,w,0);
  gr.addColorStop(0,'#7d6aa8');gr.addColorStop(.12,'#c9a24e');gr.addColorStop(.3,'#b8bcc2');
  gr.addColorStop(1,'#d6dade');g.fillStyle=gr;g.fillRect(0,0,w,h);
  for(let i=0;i<500;i++){g.fillStyle=`rgba(90,84,80,${rnd()*.18})`;
    g.fillRect(rnd()*w,rnd()*h,8,1.4);}
});
const blobTex=canvasTex(256,256,(g)=>{
  const gr=g.createRadialGradient(128,128,8,128,128,126);
  gr.addColorStop(0,'rgba(30,18,8,.62)');gr.addColorStop(.62,'rgba(30,18,8,.34)');
  gr.addColorStop(1,'rgba(30,18,8,0)');g.fillStyle=gr;g.fillRect(0,0,256,256);
});

// ---------- materials / helpers ----------
const M=(c,r=0.9,e={})=>new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:0,...e});
const CHROME=M(0xf2f5f8,0.16,{metalness:0.92});
const POLISHED=M(0xaeb5bc,0.36,{metalness:0.78});
const STEEL=M(0x8a9096,0.42,{metalness:0.85});
const DARKMETAL=M(0x2f3338,0.5,{metalness:0.7});
const ENGINE_ALU=M(0x50565e,0.44,{metalness:0.72});
const BLACK_PAINT=new THREE.MeshPhysicalMaterial({color:0x1d2126,roughness:0.34,clearcoat:0.8,clearcoatRoughness:0.22});
const PAINT=new THREE.MeshPhysicalMaterial({color:0x24272b,roughness:0.42,clearcoat:0.35,clearcoatRoughness:0.35}); // faded stock black
const TIRE=M(0x17181a,0.94);
const RUBBER=M(0x222326,0.92);
leatherTex.repeat.set(1,1);const LEATHER=new THREE.MeshPhysicalMaterial({color:0x353638,bumpMap:leatherTex,bumpScale:0.25,roughness:0.78,clearcoat:0.08,clearcoatRoughness:0.8}); // worn black vinyl
function mesh(geo,mat,x=0,y=0,z=0,parent=scene){
  const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);
  m.castShadow=true;m.receiveShadow=true;parent.add(m);return m;
}
const box=(w,h,d,r=0.015)=>new RoundedBoxGeometry(w,h,d,3,r);
const cyl=(rt,rb,h,s=24)=>new THREE.CylinderGeometry(rt,rb,h,s);
const sph=(r,s=28)=>new THREE.SphereGeometry(r,s,Math.max(16,s*0.72|0));
const cap=(r,l)=>new THREE.CapsuleGeometry(r,l,8,20);
const V3=a=>new THREE.Vector3(a[0],a[1],a[2]);
function tube(a,b,r,mat,parent,seg=16){
  const A=V3(a),B=V3(b),d=B.clone().sub(A),len=d.length();
  const m=mesh(cyl(r,r,len,seg),mat,0,0,0,parent);
  m.position.copy(A).addScaledVector(d,0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());
  return m;
}
function curveTube(points,r,mat,parent,seg=40){
  const curve=new THREE.CatmullRomCurve3(points.map(V3));
  return mesh(new THREE.TubeGeometry(curve,seg,r,12),mat,0,0,0,parent);
}
function bolt(x,y,z,parent,r=0.016,mat=STEEL){
  const b=mesh(cyl(r,r,r*0.9,6),mat,x,y,z,parent);
  b.rotation.x=Math.PI/2;return b;
}
function blob(x,z,sx,sz,y=0.012){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(sx,sz),
    new THREE.MeshBasicMaterial({map:blobTex,transparent:true,depthWrite:false}));
  m.rotation.x=-Math.PI/2;m.position.set(x,y,z);scene.add(m);return m;
}

// ---------- workshop ----------
{
  const floor=mesh(new THREE.PlaneGeometry(30,18),
    new THREE.MeshStandardMaterial({map:concreteTex,roughnessMap:concreteRough,
      roughness:0.46,metalness:0.14,color:0xcabfae,envMapIntensity:0.55}),1,0,1.2);
  floor.rotation.x=-Math.PI/2;floor.castShadow=false;
  // back seng wall
  for(let i=0;i<9;i++){
    const p=mesh(box(1.44,3.9,0.06,0.01),
      new THREE.MeshStandardMaterial({map:sengTex([146+rnd()*18-9,148+rnd()*16-8,142+rnd()*14-7],0.7+rnd()*0.8),roughness:0.62,metalness:0.35}),
      -5.6+i*1.46,1.95,-2.55);
    p.rotation.z=(rnd()-.5)*0.01;
  }
  for(let i=0;i<6;i++) mesh(box(0.13,4.0,0.13,0.02),
    new THREE.MeshStandardMaterial({map:woodTex,roughness:0.9}),-6.1+i*2.92,2.0,-2.46);
  mesh(box(13.4,0.15,0.15,0.02),new THREE.MeshStandardMaterial({map:woodTex,roughness:0.9}),0,3.82,-2.46);
  // left wall
  mesh(box(0.06,3.9,8,0.01),
    new THREE.MeshStandardMaterial({map:sengTex([136,140,136],1.15),roughness:0.68,metalness:0.3}),
    -4.9,1.95,0.5);
  // warm window glow right-back
  const winGlow=new THREE.Mesh(new THREE.PlaneGeometry(2.6,2.2),
    new THREE.MeshBasicMaterial({color:0xf7b878,transparent:true,opacity:0.6,fog:false}));
  winGlow.position.set(4.6,2.3,-2.5);scene.add(winGlow);
  for(let i=0;i<4;i++) mesh(box(0.07,2.2,0.07,0.01),DARKMETAL,3.75+i*0.58,2.3,-2.44);
  mesh(box(2.7,0.08,0.08,0.01),DARKMETAL,4.6,2.3,-2.44);
  // workbench with wood top, toolbox, cans, vise
  const bench=new THREE.Group();bench.position.set(-3.25,0,-1.95);scene.add(bench);
  mesh(box(2.3,0.09,0.74,0.02),new THREE.MeshStandardMaterial({map:woodTex,roughness:0.82}),0,0.94,0,bench);
  for(const[x,z]of[[-1.05,-.3],[1.05,-.3],[-1.05,.3],[1.05,.3]])
    mesh(box(0.09,0.94,0.09,0.02),DARKMETAL,x,0.47,z,bench);
  mesh(box(2.1,0.06,0.6,0.01),DARKMETAL,0,0.25,0,bench);
  const toolbox=mesh(box(0.54,0.26,0.34,0.04),M(0xa83226,0.42,{metalness:0.35}),-0.62,1.12,0,bench);
  curveTube([[-0.82,1.26,0],[-0.62,1.4,0],[-0.42,1.26,0]],0.02,STEEL,bench,16);
  for(let i=0;i<4;i++){
    const can=mesh(cyl(0.065,0.065,0.2+rnd()*0.08,18),
      M([0xd8a03c,0x3c6e91,0xc2543a,0x5d7a4a][i],0.4,{metalness:0.4}),
      0.28+i*0.2,1.09,-0.14+(i%2)*0.26,bench);
    mesh(cyl(0.05,0.05,0.035,16),STEEL,can.position.x,can.position.y+0.12,can.position.z,bench);
  }
  mesh(box(0.34,0.2,0.24,0.03),M(0x2e4a5e,0.5,{metalness:0.6}),-0.02,1.09,0.05,bench);
  mesh(box(0.3,0.09,0.1,0.02),STEEL,-0.02,1.23,0.05,bench);
  // shelves with bottles/cans + spare tank
  for(let s=0;s<2;s++){
    mesh(box(2.5,0.06,0.42,0.01),new THREE.MeshStandardMaterial({map:woodTex,roughness:0.88}),
      -3.15,1.98+s*0.64,-2.22);
    for(let i=0;i<6;i++){
      const bx=-4.2+i*0.42+rnd()*0.08;
      mesh(cyl(0.07,0.07,0.26+rnd()*0.14,16),
        M([0xc2543a,0x3c6e91,0xd8a03c,0x5d7a4a,0x8a8f96,0x704838][i],0.45,{metalness:0.3}),
        bx,2.15+s*0.64,-2.22);
      mesh(cyl(0.032,0.032,0.07,12),DARKMETAL,bx,2.33+s*0.64,-2.22);
    }
  }
  const spareTank=mesh(sph(0.15),new THREE.MeshPhysicalMaterial({color:0x8c3527,roughness:0.25,clearcoat:0.9,clearcoatRoughness:0.2}),
    -4.35,0.32,-1.55);
  spareTank.scale.set(1.45,0.72,0.8);spareTank.rotation.z=0.12;
  // pegboard with real wrench shapes
  const pegTex=canvasTex(512,384,(g,w,h)=>{
    g.fillStyle='#5d4630';g.fillRect(0,0,w,h);
    for(let i=0;i<2600;i++){g.fillStyle=rnd()<.5?'rgba(40,28,16,.25)':'rgba(190,150,105,.16)';
      g.fillRect(rnd()*w,rnd()*h,3,2);}
    g.fillStyle='rgba(24,16,9,.55)';
    for(let x=24;x<w;x+=36)for(let y=24;y<h;y+=36){g.beginPath();g.arc(x,y,3.2,0,7);g.fill();}
  });
  mesh(box(1.66,1.24,0.05,0.01),new THREE.MeshStandardMaterial({map:pegTex,roughness:0.92}),1.5,2.18,-2.46);
  mesh(box(1.72,0.05,0.07,0.01),new THREE.MeshStandardMaterial({map:woodTex,roughness:0.9}),1.5,2.83,-2.45);
  function wrench(x,y,len,rot,mat=STEEL){
    const g=new THREE.Group();g.position.set(x,y,-2.4);g.rotation.z=rot;scene.add(g);
    const sh=new THREE.Shape(); // open-end jaw + shaft + ring end, in local XY
    const hw=0.03;
    sh.moveTo(-hw,0.02);sh.lineTo(-hw,len*0.72);
    sh.absarc(0,len*0.82,0.066,Math.PI*0.95,Math.PI*0.28,true); // jaw outer (gap at top-right)
    sh.lineTo(0.012,len*0.86);sh.lineTo(-0.02,len*0.8);sh.lineTo(-0.02,len*0.7);
    sh.lineTo(hw,len*0.66);sh.lineTo(hw,0.05);
    sh.absarc(0,0.0,0.052,-Math.PI*0.15,Math.PI*1.12,false);
    sh.closePath();
    const body=mesh(new THREE.ExtrudeGeometry(sh,{depth:0.016,bevelEnabled:true,
      bevelThickness:0.004,bevelSize:0.004,bevelSegments:2,curveSegments:20}),mat,0,0,0,g);
    const ringHole=mesh(cyl(0.027,0.027,0.03,18),M(0x241a10,0.95),0,0,0.008,g);
    ringHole.rotation.x=Math.PI/2;
    mesh(box(0.014,0.05,0.008,0.003),DARKMETAL,0,len*0.42,0.02,g); // stamped marking
    tube([0,len*0.9,-0.045],[0,len*0.9,0.01],0.006,STEEL,g,8);     // peg hook
    return g;
  }
  wrench(0.92,1.82,0.72,0.06);
  wrench(1.16,1.86,0.62,-0.05,POLISHED);
  wrench(1.38,1.8,0.78,0.1);
  wrench(1.62,1.88,0.55,-0.09,CHROME);
  // screwdrivers + pliers + hammer
  for(let i=0;i<3;i++){
    const sx=1.86+i*0.17;
    tube([sx,2.52,-2.4],[sx,2.3,-2.4],0.008,STEEL,scene,8);
    mesh(cap(0.026,0.11),M([0xc2543a,0xd8a03c,0x3c6e91][i],0.55),sx,2.18,-2.4);
  }
  { // pliers
    const pg=new THREE.Group();pg.position.set(2.08,1.98,-2.4);pg.rotation.z=0.12;scene.add(pg);
    tube([0,0.16,0],[-0.05,-0.14,0],0.013,STEEL,pg,8);
    tube([0,0.16,0],[0.05,-0.14,0],0.013,STEEL,pg,8);
    mesh(box(0.035,0.13,0.02,0.006),STEEL,-0.018,0.22,0,pg).rotation.z=0.1;
    mesh(box(0.035,0.13,0.02,0.006),STEEL,0.018,0.22,0,pg).rotation.z=-0.1;
    mesh(cyl(0.02,0.02,0.03,12),DARKMETAL,0,0.14,0,pg).rotation.x=Math.PI/2;
    mesh(cap(0.018,0.09),M(0xa83226,0.6),-0.045,-0.16,0,pg).rotation.z=0.18;
    mesh(cap(0.018,0.09),M(0xa83226,0.6),0.045,-0.16,0,pg).rotation.z=-0.18;
  }
  { // ball-peen hammer
    const hg=new THREE.Group();hg.position.set(0.78,2.0,-2.4);hg.rotation.z=-0.08;scene.add(hg);
    tube([0,-0.3,0],[0,0.22,0],0.017,new THREE.MeshStandardMaterial({map:woodTex,roughness:0.85}),hg,10);
    mesh(box(0.19,0.055,0.055,0.015),STEEL,0,0.27,0,hg);
    mesh(sph(0.032,14),STEEL,0.115,0.27,0,hg);
  }
  // poster
  const posterTex=canvasTex(256,340,(g,w,h)=>{
    g.fillStyle='#e8dcc2';g.fillRect(0,0,w,h);
    g.fillStyle='#274b63';g.fillRect(0,0,w,86);
    g.fillStyle='#f4ead2';g.font='900 44px DejaVu Sans';g.textAlign='center';
    g.fillText('CUSTOM',128,58);
    g.fillStyle='#33302a';g.font='900 30px DejaVu Sans';
    g.fillText('BOBBER',128,140);g.fillText('CHOPPER',128,182);g.fillText('JAPSTYLE',128,224);
    g.strokeStyle='#b03a2e';g.lineWidth=6;g.strokeRect(12,12,w-24,h-24);
    g.fillStyle='#b03a2e';g.font='900 26px DejaVu Sans';g.fillText('EST. GARASI',128,296);
  });
  const poster=mesh(new THREE.PlaneGeometry(0.72,0.96),
    new THREE.MeshStandardMaterial({map:posterTex,roughness:0.9}),2.85,2.25,-2.47);
  poster.rotation.z=-0.025;poster.castShadow=false;
  // tire stack with tread rings, drum with ribs, crates
  for(let i=0;i<3;i++){
    const t=mesh(new THREE.TorusGeometry(0.3,0.125,14,36),TIRE,3.35,0.13+i*0.25,-1.85);
    t.rotation.x=Math.PI/2;
    const ww=mesh(new THREE.TorusGeometry(0.335,0.018,8,36),M(0xd8d2c2,0.8),3.35,0.2+i*0.25,-1.85);
    ww.rotation.x=Math.PI/2;
  }
  const drum=mesh(cyl(0.31,0.31,0.92,26),M(0x41617a,0.48,{metalness:0.55}),-4.25,0.46,-0.55);
  for(const y of[0.18,0.46,0.74]){
    const rib=mesh(new THREE.TorusGeometry(0.315,0.016,8,36),STEEL,-4.25,y,-0.55);
    rib.rotation.x=Math.PI/2;
  }
  mesh(box(0.64,0.52,0.64,0.03),new THREE.MeshStandardMaterial({map:woodTex,roughness:0.9}),4.05,0.26,-0.85);
  const crate2=mesh(box(0.52,0.44,0.52,0.03),new THREE.MeshStandardMaterial({map:woodTex,roughness:0.9}),4.0,0.74,-0.88);
  crate2.rotation.y=0.42;
  // hanging lamp
  tube([-1.6,3.85,-0.9],[-1.6,3.02,-0.9],0.014,DARKMETAL,scene,10);
  mesh(cyl(0.05,0.26,0.24,24),M(0x2e4a3e,0.42,{metalness:0.55}),-1.6,2.93,-0.9);
  const bulb=mesh(sph(0.055,16),new THREE.MeshBasicMaterial({color:0xffe2b0}),-1.6,2.8,-0.9);
  bulb.castShadow=false;
  blob(0,0,3.6,1.7);
}

// ---------- motorcycle ----------
const bike=new THREE.Group();scene.add(bike);window.__bike=bike;
function buildWheel(x,r,tireW,front){
  const g=new THREE.Group();g.position.set(x,r,0);bike.add(g);
  // tire: lathe profile for a real cross-section
  const pts=[];
  const R=r,half=tireW/2,inner=r-tireW*0.92;
  pts.push(new THREE.Vector2(inner,-half*0.72));
  pts.push(new THREE.Vector2(r-tireW*0.34,-half));
  pts.push(new THREE.Vector2(r-0.012,-half*0.55));
  pts.push(new THREE.Vector2(r,0));
  pts.push(new THREE.Vector2(r-0.012,half*0.55));
  pts.push(new THREE.Vector2(r-tireW*0.34,half));
  pts.push(new THREE.Vector2(inner,half*0.72));
  const tire=mesh(new THREE.LatheGeometry(pts,44),TIRE,0,0,0,g);
  tire.rotation.x=Math.PI/2;
  // tread blocks
  const treadGeo=box(0.052,0.02,tireW*0.86,0.006);
  const treads=new THREE.InstancedMesh(treadGeo,RUBBER,44);
  const mtx=new THREE.Matrix4(),qt=new THREE.Quaternion(),e=new THREE.Euler();
  for(let i=0;i<44;i++){
    const a=i/44*Math.PI*2;
    e.set(0,(i%2?0.32:-0.32),a+Math.PI/2);qt.setFromEuler(e);
    mtx.compose(new THREE.Vector3(Math.cos(a)*(r-0.004),Math.sin(a)*(r-0.004),0),qt,
      new THREE.Vector3(1,1,1));
    treads.setMatrixAt(i,mtx);
  }
  treads.castShadow=true;g.add(treads);
  // whitewall ring + rim + spokes + hub
  for(const z of[-half*0.94,half*0.94]){
    const ww=mesh(new THREE.TorusGeometry(r-tireW*0.42,0.012,8,44),M(0x2b2d2f,0.85),0,0,z,g);
  }
  mesh(new THREE.TorusGeometry(inner-0.015,0.02,10,44),CHROME,0,0,0,g);
  mesh(cyl(0.052,0.052,tireW+0.06,20),POLISHED,0,0,0,g).rotation.x=Math.PI/2;
  for(let i=0;i<36;i++){
    const a=i/36*Math.PI*2,zoff=(i%2?0.035:-0.035);
    tube([Math.cos(a+0.32)*0.045,Math.sin(a+0.32)*0.045,zoff],
         [Math.cos(a)*(inner-0.03),Math.sin(a)*(inner-0.03),0],0.0035,STEEL,g,6);
  }
  bolt(0,0,half+0.045,g,0.026,CHROME);
  if(front){ // drilled brake disc + caliper
    const discM=mesh(cyl(0.135,0.135,0.012,36),POLISHED,0,0,half+0.02,g);
    discM.rotation.x=Math.PI/2;
    for(let i=0;i<12;i++){const a=i/12*Math.PI*2;
      const hole=mesh(cyl(0.011,0.011,0.016,10),DARKMETAL,
        Math.cos(a)*0.105,Math.sin(a)*0.105,half+0.02,g);
      hole.rotation.x=Math.PI/2;}
    mesh(cyl(0.055,0.055,0.03,20),DARKMETAL,0,0,half+0.02,g).rotation.x=Math.PI/2;
    const cal=mesh(box(0.09,0.13,0.055,0.02),M(0x3a3f45,0.45,{metalness:0.5}),-0.1,0.085,half+0.02,g);
    cal.rotation.z=0.7;
  }
  return g;
}
const frontWheel=buildWheel(0.9,0.345,0.09,true);
const rearWheel=buildWheel(-0.9,0.335,0.115,false);
// rear sprocket + chain
{
  const sp=mesh(cyl(0.115,0.115,0.012,32),STEEL,-0.9,0.335,0.105,bike);
  sp.rotation.x=Math.PI/2;
  for(let i=0;i<24;i++){const a=i/24*Math.PI*2;
    mesh(box(0.02,0.026,0.012,0.003),STEEL,-0.9+Math.cos(a)*0.122,0.335+Math.sin(a)*0.122,0.105,bike)
      .rotation.z=a;}
  const chainMat=M(0x33373d,0.42,{metalness:0.85});
  const chainPts=[];
  for(let i=0;i<=10;i++){const a=Math.PI/2-i/10*Math.PI; // around rear sprocket (back half)
    chainPts.push([-0.9+Math.cos(a)*0.125,0.335+Math.sin(a)*0.125,0.105]);}
  chainPts.push([-0.08,0.345,0.105]);
  for(let i=1;i<=6;i++){const a=-Math.PI/2+i/6*Math.PI; // around front sprocket
    chainPts.push([-0.08+Math.cos(a)*0.055,0.4+Math.sin(a)*0.055,0.105]);}
  chainPts.push([-0.9,0.46,0.105]);
  const chainCurve=new THREE.CatmullRomCurve3(chainPts.map(V3),true,'catmullrom',0.08);
  const linkGeo=box(0.024,0.012,0.007,0.003);
  const links=new THREE.InstancedMesh(linkGeo,chainMat,150);
  {const mtx=new THREE.Matrix4(),qt=new THREE.Quaternion(),up=new THREE.Vector3(0,0,1);
   for(let i=0;i<150;i++){
     const p=i/150,pos=chainCurve.getPointAt(p),tan=chainCurve.getTangentAt(p);
     const m=new THREE.Matrix4().lookAt(new THREE.Vector3(),tan,up);
     qt.setFromRotationMatrix(m);
     mtx.compose(pos,qt,new THREE.Vector3(1,1,i%2?1.7:1));
     links.setMatrixAt(i,mtx);
   }}
  links.castShadow=true;bike.add(links);
  const fs=mesh(cyl(0.055,0.055,0.014,24),STEEL,-0.08,0.4,0.105,bike);
  fs.rotation.x=Math.PI/2;
}

// frame (double cradle, hardtail)
{
  const F=BLACK_PAINT;
  tube([0.6,0.94,0],[-0.02,0.9,0],0.034,F,bike);                     // backbone
  tube([0.6,0.94,0.055],[0.3,0.3,0.09],0.026,F,bike);               // downtubes
  tube([0.6,0.94,-0.055],[0.3,0.3,-0.09],0.026,F,bike);
  tube([0.3,0.3,0.09],[-0.32,0.28,0.09],0.024,F,bike);              // cradle
  tube([0.3,0.3,-0.09],[-0.32,0.28,-0.09],0.024,F,bike);
  tube([-0.05,0.9,0],[-0.2,0.32,0],0.03,F,bike);                     // seat post
  for(const s of[1,-1]){
    tube([-0.4,0.7,0.075*s],[-0.9,0.335,0.085*s],0.02,F,bike);       // seat stays
    tube([-0.28,0.3,0.085*s],[-0.9,0.335,0.085*s],0.022,F,bike);    // chain stays
    tube([-0.58,0.58,0.078*s],[-0.62,0.32,0.082*s],0.016,F,bike);   // hardtail brace
  }
  tube([0.6,0.98,0],[0.64,0.86,0],0.045,F,bike);                    // steering head
  // battery / oil tank under seat
  mesh(cyl(0.105,0.105,0.3,22),BLACK_PAINT,-0.38,0.6,0,bike).rotation.x=Math.PI/2;
  mesh(cyl(0.03,0.03,0.04,14),CHROME,-0.38,0.72,0.1,bike);
  mesh(box(0.24,0.2,0.16,0.03),DARKMETAL,-0.05,0.62,0,bike);
}
// engine with cooling fins, covers, bolts, carb, air filter
{
  const eng=new THREE.Group();eng.position.set(0.02,0.42,0);bike.add(eng);
  mesh(box(0.5,0.4,0.32,0.07),ENGINE_ALU,0,-0.02,0,eng);
  for(const s of[1,-1]){
    const cover=mesh(cyl(0.145,0.145,0.045,30),M(0x767e87,0.38,{metalness:0.8}),0.03,-0.03,0.175*s,eng);
    cover.rotation.x=Math.PI/2;
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;
      bolt(0.03+Math.cos(a)*0.118,-0.03+Math.sin(a)*0.118,0.2*s,eng,0.013);}
    const cover2=mesh(cyl(0.09,0.09,0.04,24),DARKMETAL,-0.19,-0.08,0.175*s,eng);
    cover2.rotation.x=Math.PI/2;
  }
  // finned cylinder jug, tilted forward
  const jug=new THREE.Group();jug.position.set(0.17,0.16,0);jug.rotation.z=-0.3;eng.add(jug);
  mesh(cyl(0.105,0.115,0.34,22),DARKMETAL,0,0.1,0,jug);
  for(let i=0;i<9;i++)
    mesh(box(0.26,0.013,0.26,0.02),M(0x22262b,0.46,{metalness:0.7}),0,-0.04+i*0.036,0,jug);
  mesh(box(0.27,0.09,0.27,0.03),ENGINE_ALU,0,0.31,0,jug);            // rocker box
  for(const[x,z]of[[-0.1,-0.1],[0.1,-0.1],[-0.1,0.1],[0.1,0.1]])
    bolt(x,0.36,z,jug,0.014);
  // spark plug + lead
  const plug=mesh(cyl(0.016,0.02,0.07,10),M(0xe8e2d4,0.5),0.14,0.26,0.1,jug);
  plug.rotation.z=-0.7;
  curveTube([[0.2,0.3,0.12],[0.3,0.42,0.16],[0.12,0.52,0.1]],0.011,RUBBER,jug,16);
  // carb + round chrome air filter
  tube([-0.05,0.22,0],[-0.2,0.26,0.1],0.04,STEEL,eng,14);
  const filter=mesh(cyl(0.075,0.075,0.045,28),M(0x6a7178,0.4,{metalness:0.8}),-0.24,0.28,0.14,eng);
  filter.rotation.x=Math.PI/2;
  mesh(cyl(0.035,0.035,0.03,14),DARKMETAL,-0.24,0.28,0.18,eng).rotation.x=Math.PI/2;
  // pushrod tubes, oil lines, primary ribs
  for(const dz of[-0.07,0.07]) tube([0.3,0.02,dz],[0.34,0.34,dz],0.014,CHROME,jug,10);
  curveTube([[-0.1,0.3,0.17],[-0.28,0.42,0.2],[-0.4,0.3,0.16]],0.009,RUBBER,eng,20);
  curveTube([[0.12,-0.18,0.18],[0.3,-0.1,0.2],[0.34,0.12,0.16]],0.008,STEEL,eng,20);
  for(let i=0;i<5;i++) mesh(box(0.4,0.016,0.012,0.004),M(0x4c535b,0.45,{metalness:0.7}),0,-0.14+i*0.07,0.165,eng);
  mesh(cyl(0.028,0.028,0.05,14),CHROME,0.18,0.2,0.14,eng).rotation.x=0.6; // oil filler
  // kick starter + gear lever + footpegs
  tube([-0.18,-0.05,0.2],[-0.34,0.08,0.3],0.016,STEEL,eng,10);
  tube([-0.34,0.08,0.3],[-0.34,0.08,0.42],0.02,RUBBER,eng,10);
  for(const s of[1,-1]){
    tube([-0.02,-0.2,0.16*s],[-0.02,-0.2,0.3*s],0.018,STEEL,eng,10);
    const peg=mesh(cyl(0.026,0.026,0.13,14),RUBBER,-0.02,-0.2,0.35*s,eng);
    peg.rotation.x=Math.PI/2;
    for(let i=0;i<4;i++){
      const ring=mesh(new THREE.TorusGeometry(0.027,0.005,6,16),DARKMETAL,-0.02,-0.2,(0.31+i*0.028)*s,eng);
    }
  }
}
// exhaust: heat-gradient header + tapered muffler
{
  const headerMat=new THREE.MeshStandardMaterial({map:heatTex,roughness:0.48,metalness:0.72});
  curveTube([[0.32,0.62,0.1],[0.46,0.5,0.17],[0.44,0.32,0.21],[0.18,0.24,0.23],[-0.3,0.23,0.23]],
    0.037,headerMat,bike,44);
  const muffPts=[new THREE.Vector2(0.038,0),new THREE.Vector2(0.062,0.1),
    new THREE.Vector2(0.07,0.34),new THREE.Vector2(0.058,0.52),new THREE.Vector2(0.04,0.56)];
  const muffler=mesh(new THREE.LatheGeometry(muffPts,28),POLISHED,-0.3,0.25,0.23,bike);
  muffler.rotation.z=Math.PI/2;
  const tip=mesh(cyl(0.032,0.032,0.02,20),M(0x141210,0.9),-0.885,0.235,0.23,bike);
  tip.rotation.z=Math.PI/2;
  for(let i=0;i<6;i++) // heat-shield holes
    mesh(cyl(0.009,0.009,0.01,8),DARKMETAL,-0.45-i*0.055,0.29,0.285,bike).rotation.x=0.9;
}
// tank: BIG stock Thunder "warung Madura" tank — long, tall, wide and
// bulbous through the front/middle, tapering into the seat. Deliberately
// NOT a bobber teardrop or chopper peanut: this tank dominates the bike.
{
  const tankGeo=new THREE.SphereGeometry(0.27,56,40);
  const tp=tankGeo.attributes.position;
  const smooth=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);};
  for(let i=0;i<tp.count;i++){
    const ox=tp.getX(i),oy=tp.getY(i),oz=tp.getZ(i);
    const nx=ox/0.27,ny=oy/0.27,nz=oz/0.27;
    // rear (seat) end tapers in width and height; front stays full and round
    const rear=smooth(-1,0.3,nx);
    const widthF=0.72+0.28*rear;
    const heightF=0.86+0.14*rear;
    let x=ox*1.4;
    let y=oy*0.97*heightF;
    if(oy<0)y*=0.7;                       // flatter underside over the frame
    let z=oz*1.09*widthF;
    // gentle knee scallop low on each flank, rear-of-middle
    const knee=Math.exp(-Math.pow((nx+0.18)/0.42,2))*Math.exp(-Math.pow((ny+0.25)/0.55,2));
    z-=Math.sign(oz)*0.02*knee*Math.abs(nz);
    tp.setXYZ(i,x,y,z);
  }
  tankGeo.computeVertexNormals();
  const tank=mesh(tankGeo,PAINT,0.24,0.97,0,bike);
  const stripePts=[];
  for(let i=0;i<=20;i++){const p=i/20;
    stripePts.push([-0.06+p*0.58,0.965+Math.sin(p*Math.PI)*0.045,0.235+Math.sin(p*Math.PI)*0.045]);}
  curveTube(stripePts,0.0035,M(0xb9bec4,0.4,{metalness:0.55}),bike,40);
  curveTube(stripePts.map(p=>[p[0],p[1],-p[2]]),0.0035,M(0xb9bec4,0.4,{metalness:0.55}),bike,40);
  const capTop=mesh(cyl(0.052,0.056,0.045,22),CHROME,0.34,1.228,0,bike);
  for(let i=0;i<12;i++){const a=i/12*Math.PI*2;
    mesh(box(0.012,0.034,0.012,0.003),STEEL,0.34+Math.cos(a)*0.055,1.228,Math.sin(a)*0.055,bike);}
  mesh(cyl(0.066,0.074,0.02,22),DARKMETAL,0.34,1.202,0,bike); // cap neck ring
  tube([-0.06,0.84,0.09],[-0.06,0.76,0.11],0.014,STEEL,bike,10);
  mesh(sph(0.02,12),M(0xb03a2e,0.5),-0.06,0.75,0.11,bike);
}
// stock long dual seat (Thunder bahan, NOT a bobber solo saddle)
{
  const seatBase=mesh(box(0.92,0.07,0.3,0.025),DARKMETAL,-0.5,0.825,0,bike);
  const cushion=mesh(box(0.9,0.145,0.315,0.055),LEATHER,-0.5,0.895,0,bike);
  cushion.rotation.z=0.015;
  const nose=mesh(sph(0.16,26),LEATHER,-0.04,0.875,0,bike);
  nose.scale.set(0.85,0.48,0.92);
  const rearStep=mesh(box(0.46,0.15,0.3,0.055),LEATHER,-0.68,0.925,0,bike);
  rearStep.rotation.z=0.03;
  for(const sd of[1,-1]){
    curveTube([[-0.06,0.925,0.145*sd],[-0.4,0.945,0.155*sd],[-0.84,0.975,0.14*sd]],
      0.006,M(0x77726a,0.8),bike,24); // worn stitching line
  }
  // small tear with pale foam showing on the rear step
  const tear=mesh(box(0.13,0.018,0.055,0.008),M(0xcbb489,0.95),-0.72,1.005,0.055,bike);
  tear.rotation.set(0,0.25,0.04);
  const tearFlap=mesh(box(0.09,0.012,0.045,0.006),LEATHER,-0.755,1.012,0.085,bike);
  tearFlap.rotation.set(-0.25,0.3,0.18);
}
// short rear fender: smooth rolled ribbon hugging the tire
{
  const fenderMat=new THREE.MeshPhysicalMaterial({color:0x24272b,roughness:0.45,
    clearcoat:0.3,clearcoatRoughness:0.4,side:THREE.DoubleSide});
  const NA=44,NW=14,fp=[],fuv=[],fidx=[];
  for(let i=0;i<=NA;i++){
    const a=Math.PI*0.18+(Math.PI*1.08)*(i/NA);
    for(let j=0;j<=NW;j++){
      const v=j/NW*2-1,z=v*0.088;
      const rr=0.405+0.012*Math.cos(v*Math.PI/2)-0.02*Math.pow(Math.abs(v),4);
      fp.push(-0.9+Math.cos(a)*rr,0.335+Math.sin(a)*rr,z);
      fuv.push(i/NA*3,j/NW);
    }
  }
  for(let i=0;i<NA;i++)for(let j=0;j<NW;j++){
    const a=i*(NW+1)+j,b=a+NW+1;fidx.push(a,b,a+1,b,b+1,a+1);}
  const fGeo=new THREE.BufferGeometry();
  fGeo.setAttribute('position',new THREE.Float32BufferAttribute(fp,3));
  fGeo.setAttribute('uv',new THREE.Float32BufferAttribute(fuv,2));
  fGeo.setIndex(fidx);fGeo.computeVertexNormals();
  mesh(fGeo,fenderMat,0,0,0,bike);
  for(const sd of[1,-1]){ // rolled edge beads
    const pts=[];
    for(let i=0;i<=NA;i+=2){const a=Math.PI*0.18+(Math.PI*1.08)*(i/NA);
      pts.push([-0.9+Math.cos(a)*0.386,0.335+Math.sin(a)*0.386,0.105*sd]);}
    curveTube(pts,0.006,PAINT,bike,60);
  }
  const ribPts=[]; // pressed center rib
  for(let i=0;i<=NA;i+=2){const a=Math.PI*0.18+(Math.PI*1.08)*(i/NA);
    ribPts.push([-0.9+Math.cos(a)*0.42,0.335+Math.sin(a)*0.42,0]);}
  curveTube(ribPts,0.005,PAINT,bike,60);
  for(const s of[1,-1])
    tube([-0.62,0.66,0.11*s],[-0.9,0.36,0.1*s],0.012,STEEL,bike,8);
  const tail=mesh(cyl(0.035,0.042,0.05,16),CHROME,-1.28,0.55,0,bike);
  tail.rotation.z=1.1;
  const tailGlass=mesh(sph(0.03,14),
    new THREE.MeshStandardMaterial({color:0xc22e24,emissive:0x8c1408,emissiveIntensity:0.7,roughness:0.3}),
    -1.305,0.565,0,bike);
  tube([-0.9,0.335,0.1],[-1.02,0.4,0.17],0.011,STEEL,bike,8); // plate bracket off axle
  const plate=mesh(box(0.25,0.18,0.016,0.01),M(0x1c1e22,0.55),-1.04,0.44,0.185,bike);
  plate.rotation.z=0.06;
  const plateTex=canvasTex(320,224,(g,w,h)=>{
    g.fillStyle='#15171b';g.fillRect(0,0,w,h);
    g.strokeStyle='#e8e4da';g.lineWidth=7;g.strokeRect(10,10,w-20,h-20);
    g.fillStyle='#f2eee2';g.textAlign='center';
    g.font='900 84px DejaVu Sans';g.fillText('',160,104);
    g.font='900 58px DejaVu Sans';g.fillText('',160,182);
  });
  const plateFace=mesh(new THREE.PlaneGeometry(0.235,0.165),
    new THREE.MeshStandardMaterial({map:plateTex,roughness:0.55}),-1.04,0.44,0.195,bike);
  plateFace.rotation.z=0.06;plateFace.castShadow=false;
  bolt(-1.14,0.51,0.2,bike,0.01,CHROME);bolt(-0.94,0.5,0.2,bike,0.01,CHROME);
}
// front end: forks, triple clamp, bars, grips, levers, mirror, speedo, cables, headlight
const GRIP_R=[0.4,1.17,0.35];
{
  for(const s of[1,-1]){
    tube([0.64,1.0,0.075*s],[0.8,0.58,0.075*s],0.021,CHROME,bike,14);       // stanchion
    tube([0.8,0.58,0.075*s],[0.9,0.345,0.075*s],0.032,POLISHED,bike,14);   // slider
    mesh(cyl(0.04,0.04,0.07,14),DARKMETAL,0.79,0.6,0.075*s,bike)
      .quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),
        new THREE.Vector3(0.26,-0.97,0).normalize());
  }
  mesh(box(0.16,0.045,0.24,0.015),POLISHED,0.63,1.0,0,bike).rotation.z=-0.26;
  mesh(box(0.14,0.04,0.22,0.015),POLISHED,0.7,0.84,0,bike).rotation.z=-0.26;
  tube([0.6,1.02,0],[0.52,1.15,0],0.028,DARKMETAL,bike,14);                 // riser
  curveTube([[0.4,1.17,-0.35],[0.47,1.18,-0.24],[0.52,1.17,-0.1],[0.52,1.17,0.1],
             [0.47,1.18,0.24],GRIP_R],0.016,CHROME,bike,44);                 // handlebar
  for(const s of[1,-1]){
    const grip=tube([0.47,1.18,0.24*s],[0.39,1.165,0.38*s],0.026,RUBBER,bike,14);
    for(let i=0;i<5;i++){const p=i/4;
      const ring=mesh(new THREE.TorusGeometry(0.027,0.005,6,16),DARKMETAL,
        0.47-p*0.08,1.18-p*0.015,(0.255+p*0.11)*s,bike);
      ring.rotation.y=Math.PI/2-0.45*s;}
    mesh(sph(0.028,12),CHROME,0.385,1.165,0.39*s,bike);                     // bar end
    const lever=mesh(box(0.16,0.012,0.03,0.005),POLISHED,0.52,1.13,0.29*s,bike);
    lever.rotation.set(0,-0.5*s,-0.35);
    mesh(box(0.07,0.05,0.06,0.015),DARKMETAL,0.47,1.16,0.24*s,bike);         // perch
  }
  // mirror (left)
  curveTube([[0.5,1.17,-0.28],[0.46,1.34,-0.36],[0.44,1.42,-0.4]],0.009,STEEL,bike,16);
  const mirror=mesh(cyl(0.075,0.075,0.018,26),CHROME,0.44,1.45,-0.41,bike);
  mirror.rotation.set(0.5,0.4,0);
  const mirrorGlass=mesh(cyl(0.066,0.066,0.006,26),
    M(0xdfeaf2,0.05,{metalness:1}),0.435,1.452,-0.405,bike);
  mirrorGlass.rotation.set(0.5,0.4,0);
  // speedometer with dial
  const speedo=mesh(cyl(0.055,0.06,0.045,24),CHROME,0.56,1.2,0,bike);
  speedo.rotation.z=0.9;
  const dial=mesh(new THREE.CircleGeometry(0.05,24),
    new THREE.MeshStandardMaterial({map:dialTex,roughness:0.35}),0.545,1.225,0,bike);
  dial.rotation.set(-0.65,0,0);
  // cables
  curveTube([[0.47,1.15,0.3],[0.6,1.02,0.2],[0.72,0.7,0.14],[0.86,0.45,0.12]],
    0.008,RUBBER,bike,32);                                                  // brake hose
  curveTube([[0.47,1.15,-0.3],[0.55,1.0,-0.16],[0.3,0.8,-0.1],[0.05,0.68,-0.08]],
    0.007,RUBBER,bike,32);                                                  // throttle
  curveTube([[0.52,1.14,0.1],[0.62,0.95,0.08],[0.4,0.7,0.12],[0.15,0.6,0.16]],
    0.006,RUBBER,bike,32);
  // headlight bucket + ring + fluted glass
  const bucketPts=[new THREE.Vector2(0.02,0),new THREE.Vector2(0.075,0.03),
    new THREE.Vector2(0.105,0.1),new THREE.Vector2(0.11,0.14)];
  const bucket=mesh(new THREE.LatheGeometry(bucketPts,30),BLACK_PAINT,0.66,0.93,0,bike);
  bucket.rotation.z=-Math.PI/2+0.18;
  const ring=mesh(new THREE.TorusGeometry(0.108,0.016,12,36),CHROME,0.795,0.955,0,bike);
  ring.rotation.y=Math.PI/2;ring.rotation.x=0.18;
  const glass=mesh(new THREE.CircleGeometry(0.1,30),
    new THREE.MeshStandardMaterial({map:lampTex,emissive:0xffdf9e,emissiveIntensity:0.5,
      emissiveMap:lampTex,roughness:0.25}),0.8,0.957,0,bike);
  glass.rotation.y=Math.PI/2;glass.rotation.x=0.18;
  for(const s of[1,-1]) tube([0.7,0.9,0.06*s],[0.72,0.93,0.1*s],0.012,STEEL,bike,8);
  // small front indicators
  for(const s of[1,-1]){
    tube([0.72,0.86,0.08*s],[0.74,0.86,0.17*s],0.01,DARKMETAL,bike,8);
    mesh(sph(0.028,14),new THREE.MeshStandardMaterial({color:0xe08a2e,emissive:0x9c5208,
      emissiveIntensity:0.5,roughness:0.35}),0.74,0.86,0.2*s,bike).scale.set(1.25,0.9,0.9);
  }
  // sidestand
  tube([-0.15,0.3,-0.14],[-0.34,0.02,-0.34],0.016,STEEL,bike,10);
  mesh(box(0.1,0.02,0.07,0.008),STEEL,-0.36,0.015,-0.36,bike);
  bike.rotation.z=0.012;
}


// ---------- stock Thunder details (belum custom) ----------
{
  // front stock fender ribbon over the front wheel
  const NA=36,NW=10,fp=[],fuv=[],fidx=[];
  for(let i=0;i<=NA;i++){
    const a=Math.PI*0.08+(Math.PI*0.78)*(i/NA);
    for(let j=0;j<=NW;j++){
      const v=j/NW*2-1;
      const rr=0.395+0.01*Math.cos(v*Math.PI/2)-0.016*Math.pow(Math.abs(v),4);
      fp.push(0.9+Math.cos(a)*rr,0.345+Math.sin(a)*rr,v*0.082);
      fuv.push(i/NA*3,j/NW);
    }
  }
  for(let i=0;i<NA;i++)for(let j=0;j<NW;j++){
    const a=i*(NW+1)+j,b=a+NW+1;fidx.push(a,b,a+1,b,b+1,a+1);
  }
  const fg=new THREE.BufferGeometry();
  fg.setAttribute('position',new THREE.Float32BufferAttribute(fp,3));
  fg.setAttribute('uv',new THREE.Float32BufferAttribute(fuv,2));
  fg.setIndex(fidx);fg.computeVertexNormals();
  const ff=mesh(fg,new THREE.MeshPhysicalMaterial({color:0x24272b,roughness:0.45,
    clearcoat:0.3,clearcoatRoughness:0.4,side:THREE.DoubleSide}),0,0,0,bike);
  for(const sd of[1,-1]) tube([0.72,0.62,0.08*sd],[0.98,0.52,0.08*sd],0.009,STEEL,bike,8);
  // twin rear shocks (stock, bukan hardtail bobber)
  for(const sd of[1,-1]){
    tube([-0.6,0.84,0.14*sd],[-0.86,0.4,0.12*sd],0.034,M(0x1e2126,0.55,{metalness:0.4}),bike,14);
    tube([-0.66,0.74,0.145*sd],[-0.82,0.47,0.125*sd],0.02,CHROME,bike,12);
    mesh(sph(0.04,14),DARKMETAL,-0.6,0.85,0.14*sd,bike);
  }
  // side covers + airbox under the long seat
  for(const sd of[1,-1]){
    const cov=mesh(box(0.4,0.22,0.035,0.045),PAINT,-0.36,0.68,0.16*sd,bike);
    cov.rotation.z=-0.06;
    const stripe=mesh(box(0.34,0.035,0.012,0.005),M(0x9aa1a8,0.45,{metalness:0.5}),
      -0.36,0.72,0.188*sd,bike);
    stripe.rotation.z=-0.06;
  }
  mesh(box(0.34,0.3,0.26,0.04),M(0x24272b,0.8),-0.34,0.62,0,bike);
  // chain cover
  const cc=mesh(box(0.68,0.1,0.03,0.03),M(0x2b2e33,0.6,{metalness:0.35}),-0.52,0.43,0.14,bike);
  cc.rotation.z=0.05;
  // passenger grab rail + rectangular stock tail light
  curveTube([[-0.8,0.9,-0.14],[-0.99,0.94,-0.1],[-1.04,0.94,0],[-0.99,0.94,0.1],[-0.8,0.9,0.14]],
    0.016,CHROME,bike,32);
  mesh(box(0.07,0.11,0.2,0.02),DARKMETAL,-0.99,0.79,0,bike);
  mesh(box(0.035,0.085,0.16,0.015),
    new THREE.MeshStandardMaterial({color:0xb02a20,emissive:0x6e1008,emissiveIntensity:0.55,roughness:0.35}),
    -1.03,0.79,0,bike);
  for(const sd of[1,-1]){ // rear indicators
    tube([-0.94,0.72,0.08*sd],[-0.96,0.72,0.19*sd],0.01,DARKMETAL,bike,8);
    mesh(sph(0.03,14),new THREE.MeshStandardMaterial({color:0xe08a2e,emissive:0x9c5208,
      emissiveIntensity:0.45,roughness:0.35}),-0.96,0.72,0.22*sd,bike).scale.set(1.2,0.9,0.9);
  }
  // second (right) stock mirror
  curveTube([[0.5,1.18,0.22],[0.46,1.35,0.3],[0.44,1.43,0.34]],0.009,STEEL,bike,16);
  const mir2=mesh(cyl(0.075,0.075,0.018,26),CHROME,0.44,1.46,0.35,bike);
  mir2.rotation.set(0.5,-0.4,0);
  const mir2g=mesh(cyl(0.066,0.066,0.006,26),M(0xdfeaf2,0.05,{metalness:1}),0.435,1.462,0.345,bike);
  mir2g.rotation.set(0.5,-0.4,0);
  // faded THUNDER tank decal + a shallow dent on the visible side
  const decalTex=canvasTex(512,128,(g,w,h)=>{
    g.clearRect(0,0,w,h);
    g.fillStyle='rgba(205,212,218,0.92)';g.textAlign='center';
    g.font='italic 900 72px DejaVu Sans';g.fillText('THUNDER',256,84);
    g.fillStyle='rgba(176,58,46,0.9)';g.fillRect(58,100,396,9);
  });
  const decal=mesh(new THREE.PlaneGeometry(0.4,0.1),
    new THREE.MeshStandardMaterial({map:decalTex,transparent:true,roughness:0.5,
      polygonOffset:true,polygonOffsetFactor:-2}),0.23,0.99,0.29,bike);
  decal.rotation.y=0.04;decal.castShadow=false;
  bike.position.set(0.02,0,-0.2);
  bike.rotation.y=-0.05;
}

// ---------- RIGGED characters (joint hierarchy, v3: same design as v2 + face/secondary refs) ----------
// Local space: character faces +Z, left side = +X, up = +Y.
// Joint sign conventions (rotation.x): arm/leg swing FORWARD = negative,
// elbow bend forward = negative, knee bend backward = positive,
// torso/head lean forward = positive. rotation.z: left limb outward = +,
// right limb outward = -.
function makeRig(cfg){
  const root=new THREE.Group();scene.add(root);
  const J={root};
  const pelvis=new THREE.Group();pelvis.position.y=cfg.pelvisY;root.add(pelvis);J.pelvis=pelvis;
  const hips=mesh(box(cfg.hipW,0.26,cfg.hipD,0.09),cfg.pants,0,0.02,0,pelvis);
  if(cfg.belt){
    mesh(box(cfg.hipW+0.02,0.075,cfg.hipD+0.03,0.02),M(0x4a3220,0.8),0,0.15,0,pelvis);
    mesh(box(0.1,0.06,0.02,0.008),CHROME,0,0.15,cfg.hipD/2+0.02,pelvis);
  }
  const torso=new THREE.Group();torso.position.y=0.1;pelvis.add(torso);J.torso=torso;
  const chest=mesh(cap(cfg.chestR,cfg.chestLen),cfg.torsoMat,0,0.24,0,torso);
  chest.scale.set(cfg.chestSX,1,0.82);
  if(cfg.belly){const b=mesh(sph(0.235,26),cfg.torsoMat,0,0.05,0.02,torso);b.scale.set(1.02,0.72,0.86);}
  J.face={eyes:[],brows:[]};
  cfg.dressTorso&&cfg.dressTorso(torso,pelvis,J);
  // neck + head
  const neck=new THREE.Group();neck.position.y=0.52;torso.add(neck);J.neck=neck;
  mesh(cyl(cfg.neckR,cfg.neckR*1.18,0.17,16),cfg.skin,0,0.0,0,neck);
  const head=new THREE.Group();head.position.y=0.17;neck.add(head);J.head=head;
  cfg.buildHead(head,J);
  // arms: shoulder -> elbow -> wrist/hand
  for(const side of['L','R']){
    const s=side==='L'?1:-1;
    const sh=new THREE.Group();sh.position.set(cfg.shX*s,0.44,0);torso.add(sh);
    mesh(sph(cfg.shR,20),cfg.armMat,0,0,0,sh);
    const up=mesh(cap(cfg.upperR,cfg.upperLen-cfg.upperR*1.2),cfg.armMat,0,-cfg.upperLen/2,0,sh);
    const el=new THREE.Group();el.position.y=-cfg.upperLen;sh.add(el);
    mesh(sph(cfg.elR,18),cfg.armMat,0,0,0,el);
    mesh(cap(cfg.foreR,cfg.foreLen-cfg.foreR*1.2),cfg.armMat,0,-cfg.foreLen/2,0,el);
    if(cfg.cuff)mesh(sph(cfg.foreR+0.012,16),cfg.cuff,0,-cfg.foreLen+0.03,0,el);
    const wr=new THREE.Group();wr.position.y=-cfg.foreLen;el.add(wr);
    // hand: palm + curled fingers + thumb (grip-ready)
    const hand=new THREE.Group();hand.position.y=-0.045;wr.add(hand);
    mesh(box(0.088,0.105,0.045,0.02),cfg.skin,0,-0.02,0,hand);
    for(let i=0;i<4;i++){
      const f=mesh(cap(0.012,0.04),cfg.skin,-0.034+i*0.023,-0.082,0.016,hand);
      f.rotation.x=0.95;
      const f2=mesh(cap(0.0105,0.03),cfg.skin,-0.034+i*0.023,-0.1,-0.012,hand);
      f2.rotation.x=2.0;
    }
    const th=mesh(cap(0.013,0.042),cfg.skin,0.052*s,-0.045,0.02,hand);
    th.rotation.z=-0.8*s;th.rotation.x=0.45;
    J['sh'+side]=sh;J['el'+side]=el;J['wr'+side]=wr;J['hand'+side]=hand;
  }
  // legs: hip -> knee -> ankle/foot
  for(const side of['L','R']){
    const s=side==='L'?1:-1;
    const hip=new THREE.Group();hip.position.set(cfg.hipX*s,-0.04,0);pelvis.add(hip);
    mesh(sph(cfg.hipR,20),cfg.pants,0,0,0,hip);
    mesh(cap(cfg.thighR,cfg.thighLen-cfg.thighR*1.1),cfg.pants,0,-cfg.thighLen/2,0,hip);
    const knee=new THREE.Group();knee.position.y=-cfg.thighLen;hip.add(knee);
    mesh(sph(cfg.kneeR,18),cfg.pants,0,0,0,knee);
    mesh(cap(cfg.shinR,cfg.shinLen-cfg.shinR*1.1),cfg.pants,0,-cfg.shinLen/2,0,knee);
    if(cfg.cuffLeg)mesh(cyl(cfg.shinR+0.016,cfg.shinR+0.02,0.07,16),cfg.cuffLeg,0,-cfg.shinLen+0.07,0,knee);
    const ank=new THREE.Group();ank.position.y=-cfg.shinLen;knee.add(ank);
    cfg.buildFoot(ank);
    J['hip'+side]=hip;J['knee'+side]=knee;J['ank'+side]=ank;
  }
  J.cfg=cfg;
  return J;
}
const POSE_DEF={x:0,z:0.6,ry:0,rootY:0,pelvisDy:0,leanX:0.04,leanZ:0,twistY:0,
  headX:0,headY:0,headZ:0,
  shLx:-0.12,shLz:0.16,elL:-0.35,wrL:0,shRx:-0.12,shRz:-0.16,elR:-0.35,wrR:0,
  hipLx:-0.03,hipLz:0.05,kneeL:0.06,ankL:0,hipRx:0.03,hipRz:-0.05,kneeR:0.06,ankR:0};
function applyPose(J,p){
  J.root.position.set(p.x,p.rootY,p.z);
  J.root.rotation.y=p.ry;
  J.pelvis.position.y=J.cfg.pelvisY+p.pelvisDy;
  J.pelvis.rotation.set(p.leanX*0.35,0,p.leanZ*0.5);
  J.torso.rotation.set(p.leanX,p.twistY,p.leanZ);
  J.neck.rotation.set(p.headX*0.4,p.headY*0.45,p.headZ*0.4);
  J.head.rotation.set(p.headX*0.6,p.headY*0.55,p.headZ*0.6);
  J.shL.rotation.set(p.shLx,0,p.shLz);J.elL.rotation.x=p.elL;J.wrL.rotation.x=p.wrL;
  J.shR.rotation.set(p.shRx,0,p.shRz);J.elR.rotation.x=p.elR;J.wrR.rotation.x=p.wrR;
  J.hipL.rotation.set(p.hipLx,0,p.hipLz);J.kneeL.rotation.x=p.kneeL;J.ankL.rotation.x=p.ankL;
  J.hipR.rotation.set(p.hipRx,0,p.hipRz);J.kneeR.rotation.x=p.kneeR;J.ankR.rotation.x=p.ankR;
}

// ---------- Bang Udin rig (perfect2b proportions, filled, NOT chibi) ----------
const udinSkin=M(0xb87a52,0.68);
const flannelMat=new THREE.MeshStandardMaterial({map:flannelTex,roughness:0.92});
const denimMat=new THREE.MeshStandardMaterial({map:denimTex,roughness:0.9});
const UDIN=makeRig({
  pelvisY:0.97,hipX:0.14,hipW:0.45,hipD:0.29,belt:true,belly:true,
  chestR:0.26,chestLen:0.24,chestSX:1.1,shX:0.29,shR:0.115,neckR:0.088,
  upperLen:0.31,upperR:0.09,elR:0.072,foreLen:0.28,foreR:0.064,
  hipR:0.125,thighLen:0.44,thighR:0.128,kneeR:0.1,shinLen:0.42,shinR:0.09,
  skin:udinSkin,torsoMat:denimMat,armMat:flannelMat,pants:M(0x39414c,0.92),
  cuffLeg:M(0x4a545f,0.92),
  dressTorso(torso){
    const panel=mesh(box(0.24,0.44,0.04,0.018),flannelMat,0,0.26,0.2,torso);
    panel.rotation.x=-0.04;
    for(let i=0;i<4;i++)mesh(sph(0.015,10),M(0xe8e2d4,0.5),0,0.42-i*0.105,0.228,torso);
    for(const dx of[-0.17,0.17])mesh(box(0.12,0.13,0.028,0.01),denimMat,dx,0.2,0.185,torso);
  },
  buildFoot(ank){
    const bootM=M(0x2b2119,0.72);
    mesh(cyl(0.082,0.09,0.17,18),bootM,0,-0.03,-0.02,ank);
    mesh(box(0.135,0.085,0.27,0.035),bootM,0,-0.105,0.045,ank);
    const toe=mesh(sph(0.068,18),bootM,0,-0.11,0.17,ank);toe.scale.set(0.98,0.72,1.15);
    mesh(box(0.145,0.032,0.34,0.012),M(0x17120e,0.9),0,-0.152,0.05,ank);
    for(let i=0;i<3;i++)mesh(box(0.07,0.012,0.018,0.005),M(0x120d0a,0.9),0,-0.055+i*0.035,0.055-i*0.012,ank);
  },
  buildHead(headG,J){
    const hairM=M(0x241a12,0.96),skin=udinSkin;
    const skull=mesh(sph(0.232,34),skin,0,0,0,headG);skull.scale.set(0.93,1.03,0.96);
    for(const s of[1,-1]){const ear=mesh(sph(0.049,14),skin,0.21*s,-0.01,0,headG);ear.scale.set(0.45,0.8,0.65);}
    const jaw=mesh(sph(0.168,26),hairM,0,-0.135,0.06,headG);jaw.scale.set(0.9,0.66,0.9);
    for(let i=0;i<36;i++){
      const a=-1.25+i/35*2.5;
      const tuft=mesh(sph(0.033+rnd()*0.013,10),i%7===3?M(0x8a8078,0.95):hairM,
        Math.sin(a)*0.168,-0.138-Math.cos(a*0.65)*0.055,Math.cos(a)*0.168+0.022,headG);
      tuft.scale.set(0.9,1.08,0.9);
    }
    J.face.mustache=[];
    for(const s of[1,-1]){
      const mo=mesh(cap(0.029,0.082),hairM,0.063*s,-0.089,0.208,headG);
      mo.rotation.z=Math.PI/2-0.42*s;mo.rotation.y=0.32*s;
      mo.userData.baseY=-0.089;J.face.mustache.push(mo);
    }
    mesh(sph(0.092,18),skin,0,-0.049,0.168,headG).scale.set(1.05,0.72,0.75);
    mesh(box(0.076,0.015,0.012,0.006),M(0x7a4636,0.7),0,-0.081,0.23,headG).rotation.z=0.08;
    mesh(sph(0.045,16),skin,0,-0.005,0.228,headG).scale.set(0.85,1.15,0.9);
    for(const s of[1,-1]){
      const eye=new THREE.Group();eye.position.set(0.078*s,0.06,0.2);headG.add(eye);
      mesh(sph(0.037,16),M(0xffffff,0.3),0,0,0,eye);
      mesh(sph(0.0185,12),M(0x3a2a1a,0.35),-0.002*s,0.002,0.03,eye);
      mesh(sph(0.0085,8),M(0x120d0a,0.35),-0.002*s,0.002,0.045,eye);
      J.face.eyes.push(eye);
      const brow=mesh(box(0.092,0.022,0.02,0.008),hairM,0.081*s,0.135,0.206,headG);
      brow.rotation.z=s<0?-0.22:0.22;brow.rotation.y=0.25*s;
      brow.userData={baseY:0.135,baseRz:brow.rotation.z,side:s};J.face.brows.push(brow);
      mesh(box(0.038,0.15,0.1,0.015),hairM,0.205*s,0.065,-0.02,headG);
    }
    const capG=new THREE.Group();headG.add(capG);J.face.hat=capG;
    const capTop=mesh(sph(0.246,30),M(0x274b63,0.88),0,0.092,-0.016,capG);
    capTop.scale.set(0.96,0.68,0.98);
    mesh(sph(0.027,12),M(0xd8a03c,0.6),0,0.26,-0.016,capG);
    const brim=mesh(box(0.25,0.022,0.22,0.01),M(0x1d3a4d,0.88),0,0.108,-0.325,capG);
    brim.rotation.x=0.22;
    mesh(box(0.22,0.049,0.02,0.008),M(0x1d3a4d,0.88),0,0.081,0.216,capG);
  }
});
blob(1.3,0.6,1.15,1.15);

// ---------- Ucok rig (slim, yellow hoodie, red bogo helmet) ----------
const ucokSkin=M(0xc98d5f,0.66);
const hoodieMat=M(0xf2b51d,0.92),hoodieD=M(0xd99a12,0.92);
const UCOK=makeRig({
  pelvisY:0.96,hipX:0.11,hipW:0.34,hipD:0.24,
  chestR:0.205,chestLen:0.3,chestSX:1.04,shX:0.235,shR:0.082,neckR:0.062,
  upperLen:0.3,upperR:0.066,elR:0.054,foreLen:0.27,foreR:0.052,
  hipR:0.088,thighLen:0.44,thighR:0.088,kneeR:0.066,shinLen:0.42,shinR:0.06,
  skin:ucokSkin,torsoMat:hoodieMat,armMat:hoodieMat,pants:M(0x27324a,0.94),
  cuff:hoodieD,cuffLeg:M(0x35435f,0.94),
  dressTorso(torso,pelvis,J){
    const hem=mesh(cyl(0.215,0.225,0.09,24),hoodieD,0,0.02,0,pelvis);hem.scale.z=0.8;
    const pocket=mesh(box(0.3,0.19,0.055,0.025),hoodieMat,0,0.1,0.155,torso);
    pocket.rotation.x=-0.08;
    for(const sd of[1,-1]){
      const open=mesh(box(0.11,0.028,0.02,0.008),hoodieD,0.115*sd,0.165,0.185,torso);
      open.rotation.z=-0.65*sd;
      curveTube([[0.055*sd,0.46,0.15],[0.07*sd,0.34,0.195],[0.085*sd,0.22,0.2]],
        0.011,M(0xf5efdd,0.85),torso,14);
      mesh(cyl(0.014,0.014,0.035,10),M(0x8a9096,0.4,{metalness:0.7}),0.085*sd,0.195,0.2,torso);
    }
    const hood=mesh(sph(0.17,24),hoodieD,0,0.5,-0.16,torso);hood.scale.set(1.05,0.82,0.72);
    hood.userData.baseY=0.5;J.hood=hood;
    const rim=mesh(new THREE.TorusGeometry(0.145,0.032,12,28),hoodieMat,0,0.485,-0.055,torso);
    rim.rotation.x=1.15;rim.scale.set(1,1,0.8);
    rim.userData.baseY=0.485;J.hoodRim=rim;
  },
  buildFoot(ank){
    mesh(box(0.115,0.035,0.3,0.014),M(0xf0eadc,0.75),0,-0.15,0.05,ank);
    mesh(box(0.105,0.075,0.26,0.03),M(0xb83a2e,0.8),0,-0.1,0.04,ank);
    const toe=mesh(sph(0.055,16),M(0xf0eadc,0.75),0,-0.115,0.165,ank);toe.scale.set(0.95,0.7,1.05);
    for(let i=0;i<3;i++)mesh(box(0.062,0.011,0.018,0.004),M(0xf5f0e2,0.8),0,-0.062+i*0.012,0.085-i*0.035,ank);
  },
  buildHead(headG,J){
    const hairM=M(0x1d150e,0.96),skin=ucokSkin;
    const skull=mesh(sph(0.19,32),skin,0,0,0,headG);skull.scale.set(0.92,1.03,0.95);
    for(const sd of[1,-1]){
      const ear=mesh(sph(0.042,14),skin,0.172*sd,-0.01,0,headG);ear.scale.set(0.45,0.8,0.65);
      const eye=new THREE.Group();eye.position.set(0.066*sd,0.035,0.162);headG.add(eye);
      mesh(sph(0.034,16),M(0xffffff,0.3),0,0,0,eye);
      mesh(sph(0.0165,12),M(0x2c1c10,0.35),-0.002*sd,0.002,0.028,eye);
      mesh(sph(0.0075,8),M(0x120d0a,0.35),-0.002*sd,0.002,0.042,eye);
      J.face.eyes.push(eye);
      const brow=mesh(box(0.078,0.018,0.018,0.007),hairM,0.068*sd,0.105,0.168,headG);
      brow.rotation.z=sd<0?-0.18:0.18;brow.rotation.y=0.22*sd;
      brow.userData={baseY:0.105,baseRz:brow.rotation.z,side:sd};J.face.brows.push(brow);
      const cheek=mesh(sph(0.04,14),M(0xd99a6c,0.75),0.105*sd,-0.055,0.135,headG);
      cheek.scale.set(1,0.62,0.55);
      mesh(box(0.03,0.11,0.07,0.012),hairM,0.168*sd,0.045,-0.01,headG);
    }
    mesh(sph(0.036,16),skin,0,-0.02,0.182,headG).scale.set(0.82,1.1,0.88);
    mesh(box(0.085,0.032,0.014,0.006),M(0xffffff,0.4),0,-0.088,0.172,headG);
    const smile=mesh(new THREE.TorusGeometry(0.058,0.011,10,28,Math.PI),M(0x6e3b2a,0.65),0,-0.082,0.178,headG);
    smile.rotation.z=Math.PI;J.face.smile=smile;
    const mouthOpen=mesh(sph(0.032,18),M(0x4a2018,0.7),0,-0.105,0.168,headG);
    mouthOpen.scale.set(1.15,0.01,0.45);J.face.mouth=mouthOpen;
    mesh(box(0.13,0.032,0.026,0.01),hairM,0,0.158,0.128,headG).rotation.x=-0.3;
    const helmetM=new THREE.MeshPhysicalMaterial({color:0xa83226,roughness:0.32,
      clearcoat:0.75,clearcoatRoughness:0.25,side:THREE.DoubleSide});
    const helmetG=new THREE.Group();headG.add(helmetG);J.face.hat=helmetG;
    const dome=mesh(new THREE.SphereGeometry(0.212,34,22,0,Math.PI*2,0,Math.PI*0.5),helmetM,0,0.075,-0.008,helmetG);
    dome.scale.set(0.98,1.02,1.0);
    const rimT=mesh(new THREE.TorusGeometry(0.2,0.019,12,40),M(0x5e1f18,0.6),0,0.088,-0.008,helmetG);
    rimT.rotation.x=Math.PI/2;rimT.scale.set(0.98,1.0,1);
    const peak=mesh(box(0.23,0.018,0.15,0.008),M(0x7e271c,0.55),0,0.15,0.205,helmetG);
    peak.rotation.x=-0.28;
    for(const sd of[1,-1]){
      const flap=mesh(sph(0.085,16),helmetM,0.185*sd,-0.035,-0.01,helmetG);
      flap.scale.set(0.38,1.0,0.95);
      curveTube([[0.175*sd,-0.07,0.03],[0.13*sd,-0.16,0.09],[0.045*sd,-0.205,0.125]],
        0.013,M(0x2b2119,0.85),helmetG,12);
    }
    mesh(box(0.04,0.03,0.018,0.006),STEEL,0,-0.205,0.115,headG);
  }
});
blob(-1.2,0.8,0.95,0.95);

// STNK prop (follows Ucok's left hand each frame)
const stnkTex=canvasTex(384,512,(g,w,h)=>{
  g.fillStyle='#e9e4d2';g.fillRect(0,0,w,h);
  g.strokeStyle='#3f6b4f';g.lineWidth=10;g.strokeRect(14,14,w-28,h-28);
  g.fillStyle='#274b63';g.fillRect(14,14,w-28,92);
  g.fillStyle='#ffffff';g.textAlign='center';
  g.font='900 76px DejaVu Sans';g.fillText('STNK',w/2,86);
  g.strokeStyle='rgba(70,76,84,0.55)';g.lineWidth=7;
  for(let i=0;i<7;i++){const y=165+i*42;
    g.beginPath();g.moveTo(48,y);g.lineTo(w-48-(i%3)*52,y);g.stroke();}
  g.strokeStyle='rgba(63,107,79,0.8)';g.lineWidth=5;
  g.beginPath();g.arc(w-92,h-86,46,0,7);g.stroke();
  g.beginPath();g.arc(w-92,h-86,34,0,7);g.stroke();
});
const paperG=new THREE.Group();scene.add(paperG);
mesh(box(0.365,0.485,0.008,0.004),M(0xe9e4d2,0.9),0,0,-0.005,paperG);
const paperFace=mesh(new THREE.PlaneGeometry(0.355,0.475),
  new THREE.MeshStandardMaterial({map:stnkTex,roughness:0.88}),0,0,0.002,paperG);
paperFace.castShadow=false;
window.__ucokRig=UCOK;window.__udinRig=UDIN;
window.__ucok=UCOK.root;window.__builder=UDIN.root;
window.__ucokHead=UCOK.head;window.__builderHead=UDIN.head;
// ---------- PROTOTYPE GERAKAN v3 (12 dtk) ----------
// Naik dari v2: antisipasi + follow-through spring, weight shift pelvis,
// IK-approx 2 tulang (tangan mengunci grip, kaki menapak tanpa meluncur),
// walk cycle foot-planting heel-toe, look-at kepala, kedip/alis/mulut,
// timing komedi (hold/snap/easing bervariasi), secondary hood/helm.
{
  const bikeG=window.__bike;
  paperG.visible=false;
  const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
  const seg=(t,a,b)=>clamp((t-a)/(b-a));
  const lerp=(a,b,x)=>a+(b-a)*x;
  const EASE={
    lin:x=>x,
    smooth:x=>x*x*(3-2*x),
    in:x=>x*x*x,
    out:x=>1-Math.pow(1-x,3),
    outQ:x=>1-Math.pow(1-x,5),                       // snap
    inOut:x=>x<0.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2,
    back:x=>{const c=1.9;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2);}, // overshoot
    hold:x=>x<0.72?0:(x-0.72)/0.28,                  // tahan lalu gerak
  };
  // scalar track: keys [t, value, easeToNext]
  function track(keys,t){
    if(t<=keys[0][0])return keys[0][1];
    for(let i=0;i<keys.length-1;i++){
      const a=keys[i],b=keys[i+1];
      if(t>=a[0]&&t<=b[0]){
        const f=(EASE[a[2]]||EASE.smooth)(seg(t,a[0],b[0]));
        return a[1]+(b[1]-a[1])*f;
      }
    }
    return keys[keys.length-1][1];
  }
  // vector track: keys [t,[x,y,z],ease]
  function vtrack(keys,t,out){
    if(t<=keys[0][0])return out.set(...keys[0][1]);
    for(let i=0;i<keys.length-1;i++){
      const a=keys[i],b=keys[i+1];
      if(t>=a[0]&&t<=b[0]){
        const f=(EASE[a[2]]||EASE.smooth)(seg(t,a[0],b[0]));
        return out.set(lerp(a[1][0],b[1][0],f),lerp(a[1][1],b[1][1],f),lerp(a[1][2],b[1][2],f));
      }
    }
    return out.set(...keys[keys.length-1][1]);
  }
  // damped-spring follow-through from impulse events [t0, amp, freq, decay]
  function spring(t,events){
    let s=0;
    for(const[t0,amp,fr,dec]of events){
      const dt=t-t0;
      if(dt>0)s+=amp*Math.exp(-dec*dt)*Math.sin(fr*dt);
    }
    return s;
  }
  const pulse=(t,t0,w=0.09)=>Math.exp(-Math.pow((t-t0)/w,2));
  const wrapPi=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a;};

  // ---------- two-bone IK (arm/leg), blendable with FK pose ----------
  const _S=new THREE.Vector3(),_u=new THREE.Vector3(),_E=new THREE.Vector3(),
        _dSE=new THREE.Vector3(),_perp=new THREE.Vector3(),_pole=new THREE.Vector3(),
        _X=new THREE.Vector3(),_Y=new THREE.Vector3(),_Z=new THREE.Vector3(),
        _m=new THREE.Matrix4(),_qw=new THREE.Quaternion(),_qp=new THREE.Quaternion(),
        _qi=new THREE.Quaternion(),_T=new THREE.Vector3();
  // bendSign: +1 arm (elbow bends toward local +Z), -1 leg (knee bends toward -Z)
  function solveLimb(J,side,kind,target,poleDir,bendSign,blend){
    if(blend<=0.001)return;
    const joint=kind==='arm'?J['sh'+side]:J['hip'+side];
    const mid=kind==='arm'?J['el'+side]:J['knee'+side];
    const L1=kind==='arm'?J.cfg.upperLen:J.cfg.thighLen;
    const L2=kind==='arm'?J.cfg.foreLen+0.065:J.cfg.shinLen;
    joint.getWorldPosition(_S);
    _u.subVectors(target,_S);
    let d=_u.length();_u.normalize();
    d=clamp(d,Math.abs(L1-L2)+0.03,L1+L2-0.012);
    _T.copy(_S).addScaledVector(_u,d);
    const a=(L1*L1-L2*L2+d*d)/(2*d);
    const h=Math.sqrt(Math.max(L1*L1-a*a,0.0001));
    _pole.copy(poleDir).addScaledVector(_u,-poleDir.dot(_u));
    if(_pole.lengthSq()<1e-6)_pole.set(0,-1,0).addScaledVector(_u,_u.y);
    _pole.normalize();
    _E.copy(_S).addScaledVector(_u,a).addScaledVector(_pole,h);
    _dSE.subVectors(_E,_S).normalize();
    _perp.subVectors(_T,_E);
    _perp.addScaledVector(_dSE,-_perp.dot(_dSE));
    if(_perp.lengthSq()<1e-6)_perp.copy(_pole);else _perp.normalize();
    _Y.copy(_dSE).multiplyScalar(-1);
    _Z.copy(_perp).multiplyScalar(bendSign);
    _X.crossVectors(_Y,_Z).normalize();
    _Z.crossVectors(_X,_Y).normalize();
    _m.makeBasis(_X,_Y,_Z);
    _qw.setFromRotationMatrix(_m);
    joint.parent.getWorldQuaternion(_qp);
    _qi.copy(_qp).invert().multiply(_qw);
    joint.quaternion.slerp(_qi,blend);
    const interior=Math.acos(clamp((L1*L1+L2*L2-d*d)/(2*L1*L2),-1,1));
    const bend=(Math.PI-interior)*(kind==='arm'?-1:1);
    mid.rotation.x=lerp(mid.rotation.x,bend,blend);
  }
  // keep foot flat (or pitched) in world space regardless of knee bend
  function solveFoot(J,side,yaw,pitch,blend){
    if(blend<=0.001)return;
    const ank=J['ank'+side];
    _qw.setFromEuler(new THREE.Euler(pitch,yaw,0,'YXZ'));
    ank.parent.getWorldQuaternion(_qp);
    _qi.copy(_qp).invert().multiply(_qw);
    ank.quaternion.slerp(_qi,blend);
  }

  // ---------- key positions (world) ----------
  const GRIP_NEAR=new THREE.Vector3(0.42,1.17,0.15);   // grip sisi kamera (tangan kanan)
  const GRIP_FAR =new THREE.Vector3(0.42,1.17,-0.55);  // grip jauh (tangan kiri)
  const PEG_NEAR =new THREE.Vector3(0.02,0.415,0.15);
  const PEG_FAR  =new THREE.Vector3(0.02,0.415,-0.55);
  const SEAT_HAND=new THREE.Vector3(-0.38,1.0,0.06);
  const ANK=0.165; // tinggi pergelangan kaki saat telapak menapak lantai

  // ---------- Ucok root / pelvis / torso tracks ----------
  const U_X=[[0,-2.2,'inOut'],[2.1,-0.08,'out'],[2.85,-0.1,'in'],[3.7,-0.24,'out'],
             [6.9,-0.24,'in'],[8.2,-0.12,'out'],[9.7,-0.3,'smooth'],[12,-0.3]];
  const U_Z=[[0,0.82,'inOut'],[2.1,0.56,'out'],[2.85,0.54,'in'],[3.7,-0.2,'out'],
             [6.9,-0.2,'in'],[8.2,0.52,'out'],[9.7,0.5,'smooth'],[12,0.5]];
  const U_RY=[[0,1.5,'smooth'],[2.1,1.42,'smooth'],[2.6,1.52,'smooth'],[8.2,1.5,'smooth'],
              [8.8,1.32,'smooth'],[9.7,0.55,'out'],[12,0.55]];
  const U_ROOTY=[[0,0],[2.85,0,'in'],[3.28,0.2,'out'],[3.7,0.1,'smooth'],[6.9,0.1,'in'],
                 [7.55,0.19,'out'],[8.2,0,'smooth'],[12,0]];
  const U_PELVIS=[[0,-0.01],[2.1,-0.01,'in'],[2.85,-0.16,'outQ'],[3.7,0.0,'smooth'],
                  [6.9,0.0,'in'],[7.5,-0.05,'out'],[8.2,-0.05,'outQ'],[8.55,-0.18,'back'],
                  [9.2,-0.02,'smooth'],[12,-0.01]];
  const U_LEAN=[[0,0.14],[2.1,0.1,'in'],[2.85,0.34,'out'],[3.7,0.4,'out'],[4.25,0.2,'smooth'],
                [4.5,0.34,'outQ'],[4.85,0.2,'smooth'],[5.15,0.36,'outQ'],[5.6,0.18,'smooth'],
                [6.05,0.1,'outQ'],[6.9,0.3,'in'],[8.2,0.22,'out'],[8.6,0.34,'back'],
                [9.7,0.02,'out'],[12,0.0]];
  const U_TWIST=[[0,0],[2.85,0.12,'smooth'],[3.7,-0.06,'smooth'],[4.3,0.1,'smooth'],
                 [6.05,-0.28,'outQ'],[6.9,0.1,'smooth'],[8.2,-0.15,'out'],[9.7,0.22,'out'],[12,0.18]];
  // look-at target Ucok: jalan->Udin, siap naik->jok, duduk->kamera, gas->depan,
  // kaget->Udin (snap), turun->lantai/jok, tepuk->kamera
  const U_LOOK=[[0,[1.25,1.55,0.6],'smooth'],[2.0,[-0.4,0.95,0],'outQ'],[3.4,[-0.4,0.95,0],'out'],
                [4.0,[-2.6,1.6,4.6],'smooth'],[4.6,[3.2,1.25,-0.2],'out'],[6.0,[3.2,1.25,-0.2],'outQ'],
                [6.18,[1.25,1.6,0.6],'hold'],[6.8,[-0.45,0.95,0.1],'smooth'],[7.9,[-0.2,0.1,0.7],'out'],
                [8.7,[-0.45,0.95,0.05],'out'],[9.6,[-2.6,1.65,4.6],'smooth'],[12,[-2.6,1.65,4.6]]];

  // ---------- Ucok foot targets ----------
  // walk: foot-planting, step 0.38, stance 0.46 / swing 0.30 (dalam meter tempuh)
  function walkFoot(t,side,out){
    const x=track(U_X,t),s=x-(-2.2);
    const step=0.34,cycle=0.68,stance=0.42;
    const off=side==='L'?0:step;
    const zBase=side==='L'?0.45:0.69;
    let k=Math.floor((s-off)/cycle);
    const sFall=off+k*cycle;              // footfall terakhir (meter)
    const xFall=-2.2+sFall;
    const local=s-sFall;
    if(local<stance){                      // menapak: kaki diam di dunia
      out.set(xFall,ANK,zBase);
      return local<0.07?-0.28*(1-local/0.07):(local>stance-0.09?0.55*((local-(stance-0.09))/0.09):0);
    }
    const f=(local-stance)/(cycle-stance); // ayun ke plant berikutnya
    const fe=EASE.inOut(f);
    out.set(lerp(xFall,xFall+cycle,fe),ANK+Math.sin(Math.PI*f)*0.13,zBase);
    return lerp(0.55,-0.28,EASE.smooth(f)); // toe-off -> heel strike
  }
  const _fL=new THREE.Vector3(),_fR=new THREE.Vector3();
  function ucokFeet(t){
    // returns {L,R,pitchL,pitchR}
    let pitchL=0,pitchR=0;
    if(t<2.35){
      pitchL=walkFoot(t,'L',_fL);pitchR=walkFoot(t,'R',_fR);
      const settle=seg(t,2.1,2.35);
      _fL.lerp(new THREE.Vector3(-0.2,ANK,0.4),settle);
      _fR.lerp(new THREE.Vector3(-0.42,ANK,0.7),settle);
      pitchL*=1-settle;pitchR*=1-settle;
    }else{
      // kaki kiri: lantai -> ayun lewati jok -> peg jauh -> balik lewati jok -> lantai
      vtrack([[2.35,[-0.2,ANK,0.4],'in'],[2.85,[-0.22,ANK,0.38],'outQ'],
              [3.3,[-0.62,1.22,-0.02],'inOut'],[3.75,[PEG_FAR.x,PEG_FAR.y,PEG_FAR.z],'smooth'],
              [6.9,[PEG_FAR.x,PEG_FAR.y,PEG_FAR.z],'in'],[7.45,[-0.64,1.24,0.02],'inOut'],
              [7.95,[-0.34,ANK,0.6],'out'],[12,[-0.34,ANK,0.6]]],t,_fL);
      pitchL=track([[2.85,0,'smooth'],[3.3,0.5,'smooth'],[3.75,0.12,'smooth'],[6.9,0.12,'smooth'],
                    [7.45,0.5,'smooth'],[7.95,-0.2,'out'],[8.2,0]],t);
      // kaki kanan: tumpuan lantai -> peg dekat -> lantai landing
      vtrack([[2.35,[-0.42,ANK,0.7],'smooth'],[3.45,[-0.4,ANK,0.68],'out'],
              [3.95,[PEG_NEAR.x,PEG_NEAR.y,PEG_NEAR.z],'smooth'],
              [7.6,[PEG_NEAR.x,PEG_NEAR.y,PEG_NEAR.z],'out'],[8.18,[0.02,ANK,0.74],'out'],
              [12,[0.02,ANK,0.74]]],t,_fR);
      pitchR=track([[3.45,0.45,'smooth'],[3.95,0.12,'smooth'],[7.6,0.12,'smooth'],
                    [8.18,-0.18,'out'],[8.45,0]],t);
    }
    return{L:_fL,R:_fR,pitchL,pitchR};
  }

  // ---------- Ucok hand IK targets + blend ----------
  const _hL=new THREE.Vector3(),_hR=new THREE.Vector3(),_tmp=new THREE.Vector3();
  function ucokHands(t){
    // kanan: grip dekat terkunci 2.6 -> 7.8, lalu tepuk jok 8.8-9.7
    const patY=1.03-0.045*(pulse(t,9.05,0.07)+pulse(t,9.4,0.07));
    vtrack([[0,[0,0,0],'smooth'],[2.2,[0.1,1.05,0.45],'out'],
            [2.6,[GRIP_NEAR.x,GRIP_NEAR.y,GRIP_NEAR.z],'smooth'],
            [7.8,[GRIP_NEAR.x,GRIP_NEAR.y,GRIP_NEAR.z],'out'],
            [8.35,[-0.05,0.85,0.85],'smooth'],[8.8,[-0.52,1.05,0.24],'out'],
            [9.7,[-0.52,1.05,0.24],'out'],[10.1,[0,0,0]]],t,_hR);
    if(t>8.8&&t<9.7)_hR.y=patY;
    const wR=track([[0,0],[2.2,0,'out'],[2.6,1,'smooth'],[7.8,1,'out'],[8.35,0,'smooth'],
                    [8.8,1,'smooth'],[9.7,1,'out'],[10.05,0]],t);
    // kiri: jok saat naik -> grip jauh saat duduk -> jok saat turun
    vtrack([[0,[0,0,0],'smooth'],[2.3,[-0.2,1.0,0.3],'out'],
            [2.7,[SEAT_HAND.x,SEAT_HAND.y,SEAT_HAND.z],'smooth'],
            [3.35,[SEAT_HAND.x,SEAT_HAND.y,SEAT_HAND.z],'inOut'],
            [3.85,[GRIP_FAR.x,GRIP_FAR.y,GRIP_FAR.z],'smooth'],
            [6.55,[GRIP_FAR.x,GRIP_FAR.y,GRIP_FAR.z],'inOut'],
            [6.95,[SEAT_HAND.x,SEAT_HAND.y,SEAT_HAND.z],'smooth'],
            [7.7,[SEAT_HAND.x,SEAT_HAND.y,SEAT_HAND.z],'out'],[8.3,[0,0,0]]],t,_hL);
    const wL=track([[0,0],[2.3,0,'out'],[2.7,1,'smooth'],[7.7,1,'out'],[8.3,0]],t);
    return{L:_hL,R:_hR,wL,wR};
  }
  // FK arm pose Ucok (dipakai saat tidak IK: jalan counter-swing, windmill, jempol)
  function ucokArmFK(p,t){
    const walkEnv=seg(t,0.05,0.4)*(1-seg(t,1.9,2.3));
    const s=track(U_X,t)-(-2.2);
    const ph=2*Math.PI*s/0.68;
    p.shLx=-0.12+Math.sin(ph)*0.5*walkEnv;
    p.shRx=-0.12-Math.sin(ph)*0.5*walkEnv;
    p.elL=-0.35-Math.max(0,-Math.sin(ph))*0.55*walkEnv;
    p.elR=-0.35-Math.max(0,Math.sin(ph))*0.55*walkEnv;
    p.shLz=0.16;p.shRz=-0.16;
    // windmill seimbang saat landing
    const wm=seg(t,7.9,8.2)*(1-seg(t,8.6,9.0));
    p.shLz+=1.15*wm;p.shRz-=1.15*wm;
    p.shLx=lerp(p.shLx,-0.55+Math.sin(t*13)*0.25,wm);
    p.shRx=lerp(p.shRx,-0.55-Math.sin(t*13)*0.25,wm);
    p.elL=lerp(p.elL,-0.25,wm);p.elR=lerp(p.elR,-0.25,wm);
    // tangan kiri di pinggang saat tepuk jok
    const hip=seg(t,8.7,9.0)*(1-seg(t,9.7,10.0));
    p.shLx=lerp(p.shLx,-0.3,hip);p.shLz=lerp(p.shLz,0.85,hip);p.elL=lerp(p.elL,-1.9,hip);
    // jempol ke kamera penutup
    const th=seg(t,9.75,10.05);
    p.shRx=lerp(p.shRx,-1.85,th);p.shRz=lerp(p.shRz,-0.35,th);p.elR=lerp(p.elR,-0.35,th);
    p.shLx=lerp(p.shLx,-0.25,th);p.shLz=lerp(p.shLz,0.7,th);p.elL=lerp(p.elL,-1.95,th);
    p.wrL=0;p.wrR=0;
  }

  // ---------- Bang Udin tracks ----------
  const B_X=[[0,1.2],[4.5,1.2,'smooth'],[5.2,1.15,'smooth'],[7.0,1.22,'smooth'],[12,1.22]];
  const B_Z=[[0,0.58],[12,0.58]];
  const B_RY=[[0,-0.55],[6.05,-0.62,'outQ'],[7.0,-0.5,'smooth'],[12,-0.48]];
  const B_PELVIS=[[0,-0.01],[4.5,-0.01,'smooth'],[4.85,-0.055,'out'],[5.4,-0.02,'smooth'],
                  [6.05,0.01,'outQ'],[6.9,-0.01,'smooth'],[12,-0.01]]; // hela napas 4.5-5.4
  const B_LEAN=[[0,0.05],[4.5,0.05,'smooth'],[4.85,0.13,'out'],[5.4,0.06,'smooth'],
                [6.05,0.16,'outQ'],[6.9,0.05,'smooth'],[12,0.05]];
  // geleng dengan jeda: tahan di tiap sisi, bukan sinus terus
  const B_GELENG=[[0,0],[5.0,0,'outQ'],[5.22,0.3,'hold'],[5.48,-0.3,'hold'],[5.74,0.26,'hold'],
                  [6.0,0,'smooth'],[10.4,0,'smooth'],[10.85,0.24,'hold'],[11.3,-0.24,'hold'],
                  [11.75,0.12,'smooth'],[12,0]];
  const CROSSED={shLx:-0.55,shLz:0.3,elL:-2.15,shRx:-0.72,shRz:-0.3,elR:-2.3};

  // ---------- wajah ----------
  function face(J,t,cfg){
    const f=J.face;
    let blink=0;
    for(const c of cfg.blinks)blink=Math.max(blink,pulse(t,c,0.055));
    f.eyes.forEach((eye,i)=>{
      let b=blink;
      if(cfg.wink&&i===cfg.wink.eye)b=Math.max(b,pulse(t,cfg.wink.t,0.16));
      eye.scale.y=1-0.92*clamp(b);
    });
    const raise=track(cfg.browRaise,t),stern=track(cfg.browStern,t);
    for(const brow of f.brows){
      brow.position.y=brow.userData.baseY+raise*0.035-stern*0.018;
      brow.rotation.z=brow.userData.baseRz-brow.userData.side*stern*0.38
        +brow.userData.side*raise*0.12;
    }
    if(f.mouth){
      let open=track(cfg.mouthOpen,t);
      for(const[a,b]of cfg.talk)if(t>a&&t<b)
        open=Math.max(open,0.35+0.65*Math.abs(Math.sin(t*13.5))*seg(t,a,a+0.15)*(1-seg(t,b-0.15,b)));
      f.mouth.scale.y=0.01+open*1.05;
      f.mouth.scale.x=1.15-open*0.35;
      if(f.smile)f.smile.visible=open<0.55;
    }
    if(f.mustache){
      let bob=0;
      for(const[a,b]of cfg.talk)if(t>a&&t<b)bob=Math.abs(Math.sin(t*11))*0.012;
      for(const mo of f.mustache)mo.position.y=mo.userData.baseY-bob;
    }
    if(f.hat){
      f.hat.rotation.x=spring(t,cfg.hatSpring);
      f.hat.rotation.z=spring(t,cfg.hatSpringZ||[]);
      f.hat.position.y=spring(t,cfg.hatSpringY||[]);
    }
  }
  const U_FACE={
    blinks:[1.15,3.95,5.85,8.95,10.6],
    wink:{eye:1,t:11.25},
    browRaise:[[0,0.25],[2.5,0,'smooth'],[4.2,0.15,'outQ'],[6.0,0.15,'outQ'],[6.18,1,'hold'],
               [6.85,0.2,'smooth'],[9.7,0.45,'smooth'],[12,0.4]],
    browStern:[[0,0],[2.5,0.55,'smooth'],[3.9,0,'out'],[4.4,0.5,'smooth'],[5.9,0.5,'outQ'],
               [6.2,0,'smooth'],[12,0]],
    mouthOpen:[[0,0.25],[2.5,0.05,'smooth'],[3.9,0.45,'out'],[4.4,0.3,'smooth'],[6.0,0.3,'outQ'],
               [6.18,0.95,'hold'],[6.8,0.25,'smooth'],[8.2,0.6,'out'],[8.7,0.2,'smooth'],
               [9.7,0.5,'smooth'],[12,0.45]],
    talk:[[4.5,5.7],[9.9,10.9]],
    hatSpring:[[3.72,0.16,17,5.5],[6.18,-0.1,19,6],[8.28,0.2,16,5]],
    hatSpringZ:[[3.3,0.1,14,5],[7.6,-0.1,14,5],[8.28,0.12,15,5]],
    hatSpringY:[[3.72,0.02,18,6],[8.28,0.025,17,6]],
  };
  const B_FACE={
    blinks:[0.9,3.1,5.6,7.8,10.1,11.6],
    browRaise:[[0,0.1],[4.4,0.1,'outQ'],[4.65,0.75,'hold'],[5.1,0.1,'smooth'],[12,0.1]],
    browStern:[[0,0.25],[5.0,0.45,'smooth'],[6.05,0.9,'smooth'],[6.95,0.35,'smooth'],[12,0.3]],
    mouthOpen:[[0,0],[12,0]],
    talk:[[6.1,6.85]],
    hatSpring:[[6.08,0.07,15,6],[8.28,0.05,14,6]],
    hatSpringZ:[],
    hatSpringY:[[4.85,-0.012,10,4]],
  };

  // ---------- kamera ----------
  const CAM_P=[[0,[-4.35,1.9,6.7],'inOut'],[2.6,[-3.45,1.75,5.9],'inOut'],
               [4.2,[-3.15,1.68,5.6],'smooth'],[6.9,[-3.15,1.68,5.6],'inOut'],
               [8.6,[-3.55,1.78,6.1],'inOut'],[12,[-3.8,1.85,6.4]]];
  const CAM_L=[[0,[-0.35,1.0,0.1],'inOut'],[2.6,[0.12,1.02,0],'inOut'],
               [6.9,[0.12,1.02,0],'inOut'],[12,[0.18,1.0,0.05]]];
  const _cp=new THREE.Vector3(),_cl=new THREE.Vector3();

  const big=document.getElementById('big');
  big.innerHTML='<span class="small">PROTOTYPE GERAKAN v3</span>';
  for(const id of['labels','karaoke','checks']){
    const el=document.getElementById(id);if(el)el.innerHTML='';
  }

  window.setTime=function(t){
    const tt=clamp(t,0,11.999);
    // ----- motor: miring kena beban + suspensi + getar gas -----
    const rev=(tt>4.35&&tt<4.85)||(tt>5.05&&tt<5.65)?1:0;
    const lean=track([[0,0.012],[2.85,0.012,'in'],[3.3,0.075,'out'],[3.85,-0.028,'back'],
                      [6.9,-0.028,'in'],[7.5,0.07,'out'],[8.25,0.012,'back'],[12,0.012]],tt)
      +spring(tt,[[3.78,0.03,13,4.5],[8.22,-0.035,12,4.5]])
      +(rev?Math.sin(tt*43)*0.005:0);
    const dip=track([[0,0],[3.3,0,'out'],[3.85,-0.022,'back'],[6.9,-0.022,'in'],
                     [7.9,0.006,'out'],[8.4,0,'back'],[12,0]],tt)
      +spring(tt,[[3.78,-0.014,15,5],[8.22,0.012,14,5]])
      +(rev?Math.sin(tt*47)*0.0028:0);
    bikeG.position.set(0.02,dip,-0.2);
    bikeG.rotation.set(lean,-0.05,0);

    // ----- Ucok -----
    const pu={...POSE_DEF};
    pu.x=track(U_X,tt);pu.z=track(U_Z,tt);pu.ry=track(U_RY,tt);
    pu.rootY=track(U_ROOTY,tt);
    pu.pelvisDy=track(U_PELVIS,tt)
      +spring(tt,[[3.78,-0.045,16,5],[6.18,0.035,18,6],[8.28,-0.05,15,5.5]]);
    pu.leanX=track(U_LEAN,tt)+Math.sin(tt*2.1)*0.008;
    pu.twistY=track(U_TWIST,tt);
    // weight shift: pelvis geser ke kaki tumpuan (jalan) + counter-rotate torso
    const s=pu.x-(-2.2);
    const walkEnv=seg(tt,0.05,0.4)*(1-seg(tt,1.9,2.3));
    const sway=Math.sin(2*Math.PI*s/0.68)*walkEnv;
    pu.leanZ=sway*0.055+track([[0,0],[2.85,0.02,'in'],[3.3,0.13,'out'],[3.85,-0.03,'back'],
                               [6.9,-0.03,'in'],[7.5,0.12,'out'],[8.25,0.02,'back'],[12,0]],tt);
    pu.pelvisDy+=Math.abs(Math.cos(2*Math.PI*s/0.68))*0.024*walkEnv-0.034*walkEnv;
    ucokArmFK(pu,tt);
    // look-at kepala (stabil melawan lean badan)
    vtrack(U_LOOK,tt,_tmp);
    const headY=1.62+pu.rootY+pu.pelvisDy;
    const dx=_tmp.x-pu.x,dz=_tmp.z-pu.z;
    pu.headY=clamp(wrapPi(Math.atan2(dx,dz)-pu.ry),-0.9,0.9);
    pu.headX=clamp(Math.atan2(headY-_tmp.y,Math.max(Math.hypot(dx,dz),0.3))-pu.leanX*0.55,-0.55,0.65);
    pu.headZ=-pu.leanZ*0.65+track([[0,0],[4.2,-0.1,'smooth'],[6.0,-0.1,'outQ'],[6.2,0.14,'smooth'],
                                   [7.0,0,'smooth'],[9.7,-0.08,'smooth'],[12,-0.08]],tt);
    applyPose(UCOK,pu);
    // pelvis lateral weight shift (di luar applyPose)
    UCOK.pelvis.position.x=sway*0.05;
    UCOK.pelvis.position.z=track([[0,0],[2.85,0.05,'in'],[3.3,0.1,'out'],[3.85,0,'smooth'],
                                  [6.9,0,'in'],[7.5,0.09,'out'],[8.25,0,'smooth'],[12,0]],tt);
    // bahu naik saat kaget
    const shrug=pulse(tt,6.25,0.16)*0.045;
    UCOK.shL.position.y=0.44+shrug;UCOK.shR.position.y=0.44+shrug;
    scene.updateMatrixWorld(true);
    const feet=ucokFeet(tt),hands=ucokHands(tt);
    const fwd=new THREE.Vector3(Math.sin(pu.ry),0,Math.cos(pu.ry));
    const poleLeg=fwd.clone().multiplyScalar(1).add(new THREE.Vector3(0,0.25,0));
    solveLimb(UCOK,'L','leg',feet.L,poleLeg,-1,1);
    solveLimb(UCOK,'R','leg',feet.R,poleLeg,-1,1);
    scene.updateMatrixWorld(true);
    solveFoot(UCOK,'L',pu.ry,feet.pitchL,1);
    solveFoot(UCOK,'R',pu.ry,feet.pitchR,1);
    const poleArmL=new THREE.Vector3(0.4,-1,-0.55),poleArmR=new THREE.Vector3(-0.4,-1,0.55);
    // pole siku mengikuti arah badan saat duduk (siku turun-keluar)
    const seated=seg(tt,3.4,3.9)*(1-seg(tt,6.6,7.1));
    poleArmL.set(lerp(0.4,-0.15,seated),-1,lerp(-0.55,-1,seated));
    poleArmR.set(lerp(-0.4,-0.15,seated),-1,lerp(0.55,1,seated));
    solveLimb(UCOK,'L','arm',hands.L,poleArmL,1,hands.wL);
    solveLimb(UCOK,'R','arm',hands.R,poleArmR,1,hands.wR);
    // pergelangan gas: tangan tetap mengunci grip, forearm memutar
    if(rev&&hands.wR>0.9){
      UCOK.wrR.rotation.x+=Math.sin(tt*15)*0.38-0.2;
      UCOK.elR.rotation.x+=Math.sin(tt*15)*0.05;
    }
    // secondary hoodie hood lag
    if(UCOK.hood){
      const lag=spring(tt,[[2.9,0.09,12,4.5],[3.78,-0.13,13,4.5],[6.18,0.08,15,5],
                           [7.55,0.1,12,4.5],[8.28,-0.16,13,4.5],[10.05,0.06,12,5]]);
      UCOK.hood.position.y=UCOK.hood.userData.baseY+lag*0.35;
      UCOK.hood.rotation.x=lag;
      UCOK.hoodRim.position.y=UCOK.hoodRim.userData.baseY+lag*0.3;
      UCOK.hoodRim.rotation.x=1.15+lag*0.8;
    }
    face(UCOK,tt,U_FACE);

    // ----- Bang Udin -----
    const pb={...POSE_DEF,...CROSSED};
    pb.x=track(B_X,tt);pb.z=track(B_Z,tt);pb.ry=track(B_RY,tt);
    pb.pelvisDy=track(B_PELVIS,tt)+Math.sin(tt*1.7)*0.006;
    pb.leanX=track(B_LEAN,tt)+Math.sin(tt*1.55+1)*0.007;
    pb.leanZ=Math.sin(tt*0.55)*0.03;               // weight shift idle pelan
    pb.twistY=Math.sin(tt*0.55+0.6)*0.05;
    // kepala mengikuti Ucok + geleng berjedah
    const udx=pu.x-pb.x,udz=pu.z-pb.z;
    pb.headY=clamp(wrapPi(Math.atan2(udx,udz)-pb.ry),-0.85,0.85)+track(B_GELENG,tt);
    pb.headX=clamp(Math.atan2(1.66-(1.55+pu.rootY),Math.max(Math.hypot(udx,udz),0.4)),-0.3,0.5)
      +track([[0,0],[4.5,0,'smooth'],[4.85,0.22,'out'],[5.4,0.05,'smooth'],[12,0.02]],tt);
    pb.headZ=track([[0,0.1],[4.85,0.16,'smooth'],[6.05,-0.08,'outQ'],[7.0,0.08,'smooth'],[12,0.08]],tt);
    applyPose(UDIN,pb);
    UDIN.pelvis.position.x=Math.sin(tt*0.55)*0.035;
    // bahu turun hela napas, naik saat nunjuk
    const bShrug=track([[0,0],[4.5,0,'smooth'],[4.85,-0.03,'out'],[5.4,0,'smooth'],
                        [6.05,0.025,'outQ'],[6.9,0,'smooth'],[12,0]],tt);
    UDIN.shL.position.y=0.44+bShrug;UDIN.shR.position.y=0.44+bShrug;
    scene.updateMatrixWorld(true);
    // kaki Udin menapak tetap (weight shift pelvis di atasnya)
    const bFwd=new THREE.Vector3(Math.sin(pb.ry),0,Math.cos(pb.ry));
    solveLimb(UDIN,'L','leg',_tmp.set(1.06,ANK,0.74),bFwd,-1,1);
    solveLimb(UDIN,'R','leg',_tmp.set(1.38,ANK,0.42),bFwd,-1,1);
    scene.updateMatrixWorld(true);
    solveFoot(UDIN,'L',pb.ry,0,1);
    solveFoot(UDIN,'R',pb.ry,0,1);
    // tunjuk Ucok 6.05-6.9 (IK), selebihnya bersedekap FK
    const pointW=track([[0,0],[6.0,0,'outQ'],[6.18,1,'smooth'],[6.85,1,'out'],[7.15,0]],tt);
    if(pointW>0.001){
      _tmp.set(pu.x+0.35,1.42,pu.z+0.25);
      solveLimb(UDIN,'R','arm',_tmp,new THREE.Vector3(-0.3,-1,0.4),1,pointW);
      UDIN.wrR.rotation.x-=0.5*pointW;
    }
    face(UDIN,tt,B_FACE);

    vtrack(CAM_P,tt,_cp);vtrack(CAM_L,tt,_cl);
    camera.position.copy(_cp);camera.lookAt(_cl);
    camera.fov=42;camera.updateProjectionMatrix();
    renderer.render(scene,camera);
  };
  window.__ready=true;
}
