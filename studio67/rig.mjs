// Three.js Object3D bindings. Distances in scene units.
export function rig(THREE){
 const bindings=[],checks=[];
 function position(node){return node.getWorldPosition(new THREE.Vector3())}
 function point(node,offset){return node.localToWorld(new THREE.Vector3(...offset))}
 return {
  bind(name,joint,socket,{offset=[0,0,0],tolerance=.02,active=()=>true,solve=null,orient=false}={}){
   if(!joint?.isObject3D||!socket?.isObject3D)throw Error('Expected joint and target Object3D');
   for(let p=socket;p;p=p.parent)if(p===joint)throw Error('Cyclic target');
   bindings.push({name,joint,socket,offset,tolerance,active,solve,orient});
  },
  clearance(name,a,b,min){checks.push({name,a,b,min})},
  apply(t){
   for(const b of bindings){
    if(!b.active(t))continue;
    const j=b.joint,target=point(b.socket,b.offset);
    if(b.solve)b.solve(target,t,j);
    else j.position.copy(j.parent?j.parent.worldToLocal(target):target);
    if(b.orient){
     const q=b.socket.getWorldQuaternion(new THREE.Quaternion());
     if(j.parent)q.premultiply(j.parent.getWorldQuaternion(new THREE.Quaternion()).invert());
     j.quaternion.copy(q);
    }
    j.updateWorldMatrix(true,true);
   }
  },
  probe(t){
   const contacts=bindings.filter(b=>b.active(t)).map(b=>({name:b.name,a:position(b.joint).toArray(),b:point(b.socket,b.offset).toArray(),tolerance:b.tolerance}));
   const clearance=checks.map(c=>({name:c.name,a:position(c.a).toArray(),b:position(c.b).toArray(),min:c.min}));
   return {contacts,clearance,points:bindings.map(b=>({name:b.name,position:position(b.joint).toArray()}))};
  }
 }
}
