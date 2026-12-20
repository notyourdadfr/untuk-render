// Explicit scene probes, never claim collision detection without authored colliders.
const finite=v=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
const dist=(a,b)=>Math.hypot(...a.map((n,i)=>n-b[i]));
export function validatePose(pose){
 if(!pose||typeof pose!=='object')return {supported:false,issues:[],checks:0};
 const issues=[];let checks=0;
 const fail=(code,label,value)=>issues.push({code,label,value});
 for(const n of pose.points??[]){checks++;if(!finite(n.position))fail('nonfinite',n.name,null);}
 for(const c of pose.contacts??[]){checks++;if(!finite(c.a)||!finite(c.b)||!Number.isFinite(c.tolerance)||c.tolerance<0)fail('invalid_probe',c.name,null);else{const d=dist(c.a,c.b);if(d>c.tolerance)fail('contact_gap',c.name,d);}}
 for(const l of pose.segments??[]){checks++;if(!finite(l.a)||!finite(l.b)||!Number.isFinite(l.length)||!Number.isFinite(l.tolerance)||l.length<=0||l.tolerance<0)fail('invalid_probe',l.name,null);else{const d=Math.abs(dist(l.a,l.b)-l.length);if(d>l.tolerance)fail('limb_length',l.name,d);}}
 for(const c of pose.floor??[]){checks++;if(!finite(c.position)||!Number.isFinite(c.minY))fail('invalid_probe',c.name,null);else if(c.position[1]<c.minY-.015)fail('floor_penetration',c.name,c.position[1]-c.minY);}
 for(const c of pose.clearance??[]){checks++;if(!finite(c.a)||!finite(c.b)||!Number.isFinite(c.min)||c.min<0)fail('invalid_probe',c.name,null);else if(dist(c.a,c.b)<c.min)fail('clearance',c.name,dist(c.a,c.b));}
 return {supported:checks>0,checks,issues};
}
