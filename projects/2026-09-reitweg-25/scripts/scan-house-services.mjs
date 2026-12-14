// Model coordination in world metres. Oriented plan boxes for architecture,
// swept insulated centrelines for services. No allowance for hidden construction.
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {readFileSync,writeFileSync} from 'node:fs';
import * as T from 'three';
import {OBB} from 'three/addons/math/OBB.js';
const dir='tmp/services/';
if(!process.argv.includes('--cached')){
 await build({entryPoints:['lib/house-model/build-model.ts','lib/house-model/renovation-data.ts','lib/house-model/solar-layout.ts'],outdir:dir,bundle:true,platform:'node',format:'esm',packages:'external',outExtension:{'.js':'.mjs'}});
 const {buildHouseModel}=await import('../tmp/services/build-model.mjs');
 const {renovationState}=await import('../tmp/services/renovation-data.mjs');
 const m=buildHouseModel(true,undefined,undefined,false);
 for(const [name,c] of Object.entries({base:{},oak:{kitchen:true,oakCorner:true},glass:{kitchen:true},expanded:{kitchen:true,oakCorner:true,masterWindows:true,east:true,skylights:true,nookWindow:true,guestSuite:true}})){
  m.setLevel('exterior',{...renovationState(),...c});
  m.upper.visible=true;m.basement.visible=true;m.root.updateMatrixWorld(true);
  const boxes=[],timber=[];
  for(const key of ['main-roof','guest-roof']){
   const group=m.root.getObjectByName(key);
   group.traverse(o=>{
    if(!o.isMesh||!(/^(guest-(purlin|tie-beam|post|strut)|roof-rafter)$/.test(o.name)||
        (o.parent===group&&!o.name&&o.geometry.type==='BoxGeometry'&&o.position.y>3.15)))return;
    const b=o.geometry.boundingBox??(o.geometry.computeBoundingBox(),o.geometry.boundingBox);
    const q=new T.Quaternion(),scale=new T.Vector3();
    o.matrixWorld.decompose(new T.Vector3(),q,scale);
    timber.push({name:o.name||key+'-beam',point:b.getCenter(new T.Vector3()).applyMatrix4(o.matrixWorld).toArray(),
     half:b.getSize(new T.Vector3()).multiply(scale).multiplyScalar(.5).toArray().map(Math.abs),quat:q.toArray()});
   });
  }
  assert.ok(timber.some(o=>o.name==='guest-post')&&timber.some(o=>o.name==='roof-rafter'));
  writeFileSync(dir+name+'-frame.json',JSON.stringify(timber));
  for(const g of m.root.children){
   if(!['upper-floor','ground-floor','basement','upper-floor-swaps'].includes(g.name))continue;
   g.traverseVisible(o=>{
    if(!o.isMesh||o.isInstancedMesh||o.geometry.type==='PlaneGeometry')return;
    let id='',p=o;while(p&&p!==g){if(p.name)id=p.name;p=p.parent;}
    if(/floor-with|lamp-spill|shadow|ceiling-|^interior-ceilings/.test(id))return;
    const box=o.geometry.boundingBox??(o.geometry.computeBoundingBox(),o.geometry.boundingBox);
    const [x,y,z]=box.getCenter(new T.Vector3()).applyMatrix4(o.matrixWorld).toArray();
    const q=new T.Quaternion(),s=new T.Vector3();
    o.matrixWorld.decompose(new T.Vector3(),q,s);
    let [w,h,d]=box.getSize(new T.Vector3()).multiply(s).toArray().map(Math.abs);
    const e=new T.Euler().setFromQuaternion(q,'YXZ');
    let angle=e.y;
    if(Math.abs(e.x)>.01||Math.abs(e.z)>.01){
     [w,h,d]=box.clone().applyMatrix4(o.matrixWorld).getSize(new T.Vector3()).toArray();angle=0;
    }
    if(h<.025||Math.max(w,d)>14||Math.max(w,h,d)<.07)return;
    const wall=m.solidWalls.includes(o)||id==='upper-partition';
    boxes.push({name:id||(wall?'wall':o.geometry.type),level:g.name.split('-')[0],wall,x,y,z,w,h,d,angle});
   });
  }
  writeFileSync(dir+name+'-building.json',JSON.stringify(boxes));
 }
 m.dispose();
}
function obb(x,y,z,w,h,d,angle=0){
 const c=Math.cos(angle),s=Math.sin(angle);
 return {x,y,z,w,h,d,angle,axes:[[c,-s,w/2],[s,c,d/2]]};
}
function overlap(a,b){
 if(Math.abs(a.y-b.y)>=(a.h+b.h)/2-.001)return false;
 for(const [u,v] of [...a.axes,...b.axes]){
  let span=0;
  for(const body of [a,b])for(const [dx,dz,r] of body.axes)span+=Math.abs(dx*u+dz*v)*r;
  if(Math.abs(u*(a.x-b.x)+v*(a.z-b.z))>=span-.001)return false;
 }
 return true;
}
const V=p=>new T.Vector3(...p);
// Closest distance on two finite segments. Also check endpoint projections
// for parallel and skew lines when the unconstrained minimum falls outside.
function distance(a,b,c,d){
 const r=b.clone().sub(a),s=d.clone().sub(c),v=c.clone().sub(a);
 const n=r.clone().cross(s),nn=n.lengthSq();
 if(nn>1e-14){
  const t=v.clone().cross(s).dot(n)/nn,u=v.clone().cross(r).dot(n)/nn;
  if(t>=0&&t<=1&&u>=0&&u<=1)return Math.abs(v.dot(n))/Math.sqrt(nn);
 }
 const line=(p,q,x)=>new T.Line3(p,q).closestPointToPoint(x,true,new T.Vector3()).distanceTo(x);
 return Math.min(line(a,b,c),line(a,b,d),line(c,d,a),line(c,d,b));
}
for(const name of ['base','oak','glass','expanded']){
 const {solarRoofs}=await import('../tmp/services/solar-layout.mjs');
 const net=JSON.parse(readFileSync(dir+name+'.json'));
 const boxes=JSON.parse(readFileSync(dir+name+'-building.json')).map(b=>({...b,...obb(b.x,b.y,b.z,b.w,b.h,b.d,b.angle)}));
 const issues=[],holes=[],lines=[];
 const members=JSON.parse(readFileSync(dir+name+'-frame.json')).map(t=>({...t,shape:new OBB(V(t.point),V(t.half),new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion(...t.quat))))}));
 function frame(b){
  const body=new OBB(V([b.x,b.y,b.z]),V([b.w,b.h,b.d]).multiplyScalar(.5),new T.Matrix3().setFromMatrix4(new T.Matrix4().makeRotationY(b.angle)));
  if(b.y+b.h/2<3.10)return;
  for(const item of members)if(body.intersectsOBB(item.shape))record(b.name,'timber',{name:item.name,x:item.point[0],y:item.point[1],z:item.point[2]});
  const roof=solarRoofs[+(b.x< -17)],c=Math.cos(roof.rotation),s=Math.sin(roof.rotation);
  const across=Math.abs((b.x-roof.center[0])*c-(b.z-roof.center[1])*s)+b.axes.reduce((a,[x,z,r])=>a+r*Math.abs(x*c-z*s),0);
  const clearance=roof.ridge-.325-2*across*(roof.ridge-roof.eave)/roof.width-(b.y+b.h/2);
  if(clearance<0)record(b.name,'roof',{name:roof.id,x:b.x,y:clearance,z:b.z});
 }
 const bodies=net.units.map(u=>({...obb(...u.center,u.width,.69,.38,u.angle),name:u.id}));
 function record(id,kind,b){
  const hit={id,kind,item:b.name,at:[b.x,b.y,b.z].map(v=>+v.toFixed(2))};
  if(!issues.some(i=>i.id===id&&i.kind===kind&&i.item===b.name))issues.push(hit);
 }
 for(const u of bodies){
  const access=obb(u.x+Math.sin(u.angle)*.565,u.y,u.z+Math.cos(u.angle)*.565,u.w,.69,.75,u.angle);
  frame(u);frame({...access,name:u.name+' access'});
  for(const b of [...boxes,...bodies]){
   if(u===b)continue;
   if(overlap(u,b))record(u.name,'case',b);
   else if(overlap(access,b))record(u.name,'access',b);
  }
 }
 for(const p of net.pipes){
  const od=(p.outside+2*p.insulation)/1000;
  for(let i=1;i<p.path.length;i++){
   const a=V(p.path[i-1]),b=V(p.path[i]),mid=a.clone().lerp(b,.5);
   const v=b.clone().sub(a);
   const shape=obb(mid.x,mid.y,mid.z,Math.max(od,Math.abs(v.x)),Math.max(od,Math.abs(v.y)),Math.max(od,Math.abs(v.z)));
   frame({...shape,name:p.id});
   const vertical=Math.abs(v.y)>.16&&!v.x&&!v.z;
   if(vertical)for(const level of [.04,3.02]){
    if(Math.min(a.y,b.y)<level&&Math.max(a.y,b.y)>level)holes.push({id:p.id,at:[a.x,level,a.z],od});
   }
   for(const item of boxes)if(overlap(shape,item)){
    // The modeled floor meshes are plan extents. A vertical crossing
    // already has a penetration entry above. Do not double count the slab.
    if(vertical&&item.level==='ground'&&item.y<.105&&item.h<.21&&Math.max(item.w,item.d)>2)continue;
    if(item.wall&&!vertical){
     const t=(item.x-mid.x)*Math.cos(item.angle)-(item.z-mid.z)*Math.sin(item.angle);
     const normalX=Math.sin(item.angle),normalZ=Math.cos(item.angle);
     const divisor=v.x*normalX+v.z*normalZ;
     if(Math.abs(divisor)>.05){
      const k=((item.x-a.x)*normalX+(item.z-a.z)*normalZ)/divisor;
      if(k>=0&&k<=1)holes.push({id:p.id,at:a.clone().lerp(b,k).toArray(),od});
      else record(p.id,'wall end',item);
     }else if(Math.abs(t)<=item.w/2)record(p.id,'wall run',item);
    }else record(p.id,'route',item);
   }
   for(const u of bodies)if(!p.users.includes(u.name)&&overlap(shape,u))record(p.id,'other case',u);
   for(const l of lines){
    if(p.side===l.p.side&&[a,b].some(pt=>pt.distanceTo(l.a)<1e-6||pt.distanceTo(l.b)<1e-6))continue;
    const clear=distance(a,b,l.a,l.b)-(l.od+od)/2;
    if(clear<.005)record(p.id,'pipe', {name:l.p.id,x:mid.x,y:mid.y,z:mid.z});
   }
   lines.push({p,a,b,od,shape});
  }
 }
 for(const chase of net.chases??[]){
  const body=obb(chase.x,chase.y,chase.z,chase.w,chase.h,chase.d);
  for(const b of [...boxes,...bodies])if(overlap(body,b))record(chase.id,'boxing',b);
  for(const u of bodies){
   const access=obb(u.x+Math.sin(u.angle)*.565,u.y,u.z+Math.cos(u.angle)*.565,u.w,.69,.75,u.angle);
   if(overlap(body,access))record(chase.id,'access chase',u);
  }
  for(const l of lines){
   if(l.p.id.slice(2)===chase.id)continue;
   if(overlap(body,l.shape))record(chase.id,'pipe chase',{...l.shape,name:l.p.id});
  }
  for(const b of net.chases)if(chase!==b&&overlap(body,obb(b.x,b.y,b.z,b.w,b.h,b.d)))record(chase.id,'second chase',{...b,name:b.id});
 }
 const allowances=['entry-closet-bench','entry-storage-clear-of-courtyard-door','dining-alcove'];
 if(name==='glass')allowances.push('renovation-kitchen');
 const conflicts=issues.filter(h=>!['route','boxing'].includes(h.kind)||!allowances.includes(h.item));
 assert.deepEqual(conflicts,[],'Uncoordinated geometry in '+name+': '+JSON.stringify(conflicts.slice(0,3)));
 const summary=issues.reduce((acc,h)=>({...acc,[h.kind]:(acc[h.kind]??0)+1}),{});
 console.log(name,summary,holes.length,'crossings');
 writeFileSync(dir+name+'-scan.json',JSON.stringify({issues,holes,roofs:solarRoofs}));
}
