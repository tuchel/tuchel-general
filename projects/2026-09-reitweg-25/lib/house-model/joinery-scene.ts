import * as T from 'three';
import {parts,runs,world,type Fit,type Piece} from './joinery';
import type {Layer,Pin} from './climate-scene';
import type {XYZ} from './services';

const colors={Supply:'#0088c7',Return:'#c95625',Drain:'#9860bf',Air:'#00876e','Room air':'#bb8535'};
const ink='#1b383b';
export function drawJoinery(group:T.Group,pins:Pin[],mode:Layer,a:Fit,plan:Record<string,Fit>,extent:'branch'|'circuit'|'all'){
 const finished=mode==='Finished',access=mode==='Service',flow=mode==='Airflow',distribution=mode==='Distribution';
 const showFace=finished||flow;
 const face=access||mode==='X-ray'?a.machine:a;
 const [w,h,d]=face.size.map(v=>v/1000);
 const bottom=face.front[1],low=bottom<0?-2.3:bottom>=3?3.07:.16;
 const at=world(face,0,h/2,showFace?0:-d/2);
 // Stay inside the west gallery rail and on the dry side of the shower screen.
 const distance=a.source?.92:a.id==='study'?1.05:a.id==='gallery'?1.42:Math.min(2.15,.68+w*.57);
 const eye=world(face,0,Math.max(.19,Math.min(.80,low+1.55-bottom)),distance);
 if(bottom-low>1.25)eye[1]=low+(a.source?1.76:1.61);
 const frame={x:at[0],y:at[1],z:at[2],angle:face.angle,span:Math.max(1.7,w*(flow?1.62:1.28))};
 const tag=(point:XYZ,text:string,color=ink)=>pins.push({point:new T.Vector3(...point),text,color});
 const shapes=new Map<string,T.BufferGeometry>(),batches=new Map<string,{shape:T.BufferGeometry;color:string;alpha:number;poses:T.Matrix4[]}>();
 const meshes:T.InstancedMesh[]=[];
 const pose=new T.Object3D();
 const zAxis=new T.Vector3(0,0,1),up=new T.Vector3(0,1,0);
 function stamp(shape:string,color:string,alpha=1,create?:()=>T.BufferGeometry){
  const key=shape+color+alpha;
  if(!shapes.has(shape))shapes.set(shape,create?create():new T.BoxGeometry());
  if(!batches.has(key))batches.set(key,{shape:shapes.get(shape)!,color,alpha,poses:[]});
  pose.updateMatrix();batches.get(key)!.poses.push(pose.matrix.clone());
 }
 function piece(f:Fit,b:Piece){
  const site=b.machine?f.machine:f;
  const [x,y,z]=b.center;
  pose.position.set(...world(site,x/1000,y/1000,z/1000));
  pose.rotation.set(0,site.angle,0);
  pose.rotateX(b.rotation[0]);pose.rotateY(b.rotation[1]);pose.rotateZ(b.rotation[2]);
  const [dx,dy,dz]=b.size;
  pose.scale.set(dx,dy,dz).multiplyScalar(.001);
  if(b.shape==='tube'){
   const diameter=Math.min(dx,dy,dz)/1000;
   pose.scale.set(diameter,Math.max(dx,dy,dz)/1000,diameter);
   stamp('tube',b.paint,1,()=>new T.CylinderGeometry(.5,.5,1,12));
  }else if(b.shape==='bend'||b.shape==='wheel'){
   pose.scale.setScalar(.001);
   stamp(b.shape+dx,b.paint,1,()=>b.shape==='bend'?new T.TorusGeometry(dy/2,dx/2,6,14,Math.PI):new T.TorusGeometry(dx/2,dy/2,6,22));
  }else if(finished&&dx>1.5*dy&&b.key.startsWith('Oak'))stamp('rail',b.paint);
  else stamp('board',b.paint,b.key==='Filter'?.48:b.key==='Back liner'?.78:1);
 }
 function pipe(path:XYZ[],radius:number,color:string,opacity=1,flat?:[number,number]){
  for(let i=1;i<path.length;i++){
   const p=new T.Vector3(...path[i-1]),v=new T.Vector3(...path[i]).sub(p),l=v.length();
   if(l<.00001)continue;
   pose.position.copy(p.addScaledVector(v,.5));pose.quaternion.setFromUnitVectors(up,v.normalize());
   if(flat){
    pose.rotation.set(0,Math.atan2(v.x,v.z),0);
    pose.scale.set(flat[0],flat[1],l);
    stamp('board',color,opacity);
    continue;
   }
   pose.scale.set(2*radius,l,2*radius);
   stamp('tube',color,opacity,()=>new T.CylinderGeometry(.5,.5,1,12));
  }
 }
 if(distribution){
  const bounds=new T.Box3();
  for(const site of Object.values(plan)){
   if(site!==a&&extent!=='all'&&!(extent==='circuit'&&(site.source===a.id||site.id===a.source)))continue;
   for(const line of runs(site)){
    pipe(line.path,line.radius,colors[line.kind],site===a?1:.54,line.flat);
    for(const p of line.path)bounds.expandByPoint(new T.Vector3(...p));
    if(site===a&&line.kind==='Supply')tag(line.path.at(-1)!,'Proposed tie-in',colors.Supply);
    if(site===a&&line.kind==='Drain')tag(line.path.at(-1)!,'Check waste',colors.Drain);
   }
  }
  tag(at,a.source?'Dry supply only':a.remote?'Air grilles':'Fitted unit');
  const size=bounds.getSize(new T.Vector3()),p=bounds.getCenter(new T.Vector3());
  Object.assign(frame,{x:p.x,y:p.y,z:p.z,span:Math.max(3.4,size.x+1.9,size.z+1.9,size.y+1.9),angle:-.14});
 }
 // Both children's cabinets, the bookcase and the other fitted pieces
 // remain in place together while exploring the finished floor.
 for(const f of finished?Object.values(plan):[a]){
  if(finished&&Math.floor((f.front[1]+.3)/3)!==Math.floor((a.front[1]+.3)/3))continue;
  if(a.source&&distribution)continue;
  for(const b of parts(f)){
   if(b.machine===(showFace||!!f.source)||(!access&&b.key==='Filter'))continue;
   if(mode==='X-ray'&&b.key==='Baffle')continue;
   piece(f,b);
  }
 }
 if(access&&a.bays){
  pose.rotation.set(0,face.angle,0);
  pose.position.set(...world(face,0,h/2,.375));pose.scale.set(w,h,.75);
  stamp('board',colors.Air,.18);
  tag(world(face,0,h+.1,.72),'750 mm withdrawal');
  tag(world(face,0,.1,.06),'Filter access',colors.Air);
 }
 if(mode==='X-ray'&&a.bays){
  tag(world(face,0,h+.095,0),a.fans+' fan positions');
  tag(world(face,0,-.08,.02),a.bays===2?'Two wet coils':'Wet coil',colors.Return);
  tag(world(face,a.valveX/1000,h*.57,0),'Ø'+a.tube!.outside+' mm',colors.Supply);
 }
 if(a.source&&!finished&&!distribution){
  const [line]=runs(a);
  pipe(line.path,line.radius,colors.Air,1,line.flat);
  tag(at,'From kitchenette',colors.Air);
 }
 const arrows:{path:T.CatmullRomCurve3;index:number;offset:number}[]=[];
 if(flow){
  for(const sign of a.source?[1]:[-1,1])for(const offset of [-1,0,1]){
   const supply=sign===1,color=supply?colors.Supply:colors.Return;
   const y=a.source?h/2:supply?h-(a.bar?.128:.078):a.bar?.152:.100;
   const high=bottom-low>1.1;
   const p=[0,.35,.78,1.2].map(z=>new T.Vector3(...world(a,offset*(w*.29+z*.14),y+(supply?(high?-.22:.47):.035)*z,z)));
   const path=new T.CatmullRomCurve3(supply?p:p.reverse());
   pipe(path.getPoints(12).map(v=>v.toArray()),.007,color,.86);
   const index=arrows.filter(o=>o.offset===sign).length;
   arrows.push({path,index,offset:sign});
   pose.rotation.set(0,0,0);pose.scale.set(1,1,1);pose.position.copy(p[0]);
   stamp('arrow',color,1,()=>new T.ConeGeometry(.038,.115,9));
  }
  tag(world(a,0,h+.05,.3),'Supply',colors.Supply);
  if(!a.source)tag(world(a,0,.01,.25),'Return',colors.Return);
 }
 let animate:((now:number)=>void)|undefined;
 for(const [key,{shape,color,alpha,poses}] of batches){
  const material=finished?new T.MeshStandardMaterial({color,roughness:.68}):new T.MeshBasicMaterial({color,depthTest:false,depthWrite:false,toneMapped:false,transparent:true,opacity:alpha});
  if(finished&&['#d8b183','#e7c69e','#805739','#986f4c'].includes(color)){
   material.userData.photo='oak';
   if(!shape.hasAttribute('grainTurn'))shape.setAttribute('grainTurn',new T.BufferAttribute(new Float32Array(shape.attributes.position.count).fill(shape===shapes.get('rail')?1:0),1));
  }
  const mesh=new T.InstancedMesh(shape,material,poses.length);
  mesh.receiveShadow=finished;
  mesh.name='Cooling '+key;
  mesh.renderOrder=finished?0:alpha<1?100:shape===shapes.get('board')?103:110;
  poses.forEach((m,i)=>mesh.setMatrixAt(i,m));group.add(mesh);meshes.push(mesh);
 }
 if(flow){
  const markers=meshes.filter(m=>m.geometry===shapes.get('arrow'));
  for(const mesh of markers)mesh.frustumCulled=false;
  animate=now=>{
   for(const {path,index,offset} of arrows){
    const mesh=markers[offset===1?markers.length-1:0],t=(now/2200+.15*index)%1;
    path.getPointAt(t,pose.position);
    pose.quaternion.setFromUnitVectors(up,path.getTangentAt(t,zAxis));pose.scale.setScalar(1);pose.updateMatrix();
    mesh.setMatrixAt(index,pose.matrix);mesh.instanceMatrix.needsUpdate=true;
   }
  };animate(400);
 }
 return {frame,at,eye,animate,detail:!distribution,dispose(){
  for(const m of meshes){m.dispose();(m.material as T.Material).dispose();}
  for(const g of shapes.values())g.dispose();
 }};
}
