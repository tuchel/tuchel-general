import * as T from 'three';
import {fitOut} from './joinery';
import {drawJoinery} from './joinery-scene';
import type {RenovationState} from './renovation-data';
import {network,HEIGHT,BAY,ACCESS} from './services';
import {cassette} from './cassette';
import {type ZoneResult,type Study,type System} from './climate';

export const layers=['Finished','X-ray','Distribution','Airflow','Thermal','Service','Summer day'] as const;
export type Layer=typeof layers[number];
export type Pin={point:T.Vector3;text:string;room?:string;color?:string};
type Point=[number,number,number];
const blue='#0088c7',amber='#c95625',green='#00876e',ink='#1b383b';
export function heatColor(watts:number){
 return watts<15?'#277773':watts<35?'#ac6514':watts<60?'#bf482c':'#943254';
}

/** Coordinated design study in viewer metres. See scripts/scan-house-services.mjs.
 * Only the finished face uses normal depth testing. Other layers see through walls. */
export function climateScene(mode:Layer,st:Study,r:ZoneResult,system:System,index:number,winter:boolean,extent:'branch'|'circuit'|'all'='branch',fitted?:Partial<RenovationState>){
 const group=new T.Group(),pins:Pin[]=[];
 group.name='Cooling study';
 const finished=mode==='Finished';
 const net=network(st),u=net.units.find(q=>q.id===r.id)!;
 const branches=net.pipes.filter(p=>p.users.includes(r.id));
 const supply=branches.find(p=>p.id==='S-'+r.id)!;
 const plan=fitted?fitOut(st,fitted,net):undefined,fit=plan?.[r.id];
 if(plan&&fit&&mode!=='Thermal'&&mode!=='Summer day'){
  return {group,pins,net,branches,unit:u,supply,system,fit,clearFurniture:true,peakFlow:fit.air,...drawJoinery(group,pins,mode,fit,plan,extent)};
 }
 const instances:T.InstancedMesh[]=[];
 const box=new T.BoxGeometry(),tube=new T.CylinderGeometry(1,1,1,10),cap=new T.SphereGeometry(1,10,8),arrow=new T.ConeGeometry(.072,.2,8);
 const materials=new Map<string,T.Material>();
 function part(parent:T.Group,geometry:T.BufferGeometry,c:string,p:Point,size:Point,alpha=1){
  const key=c+alpha;
  let m=materials.get(key);
  if(!m){
   m=finished?new T.MeshStandardMaterial({color:c,roughness:.73}):new T.MeshBasicMaterial({color:c,depthTest:false,depthWrite:false,transparent:true,opacity:alpha,toneMapped:false});
   materials.set(key,m);
  }
  const obj=new T.Mesh(geometry,m);obj.position.set(...p);obj.scale.set(...size);obj.renderOrder=finished?0:100+Math.round(10*alpha);parent.add(obj);return obj;
 }
 const pipe=(parent:T.Group,points:Point[],c:string,radius:number,alpha=1)=>{
  const axis=new T.Vector3(0,1,0);
  points.forEach((p,i)=>{
   part(parent,cap,c,p,[radius,radius,radius],alpha);
   if(!i)return;
   const a=new T.Vector3(...points[i-1]),v=new T.Vector3(...p).sub(a);
   if(!v.length())return;
   const mesh=part(parent,tube,c,a.addScaledVector(v,.5).toArray(),[radius,v.length(),radius],alpha);
   mesh.quaternion.setFromUnitVectors(axis,v.normalize());
  });
 };
 const label=(p:Point,text:string,color?:string,room?:string)=>pins.push({point:new T.Vector3(...p),text,color,room});
 const {x,z,y,angle,width,hand}=u;
 const base=r.floor==='upper'?3.10:r.floor==='ground'?.16:-2.30;
 const front=new T.Group();front.position.set(x,y,z);front.rotation.y=angle;group.add(front);
 const local=(p:Point)=>front.localToWorld(new T.Vector3(...p)).toArray();
 const peakFlow=u.air,mid=hand*(width-BAY)/2,active=mid+hand*BAY/2;
 const markers=mode==='Thermal'||mode==='Summer day';
 const frame={x:u.center[0],y:base+.4,z:u.center[2],angle:0,span:r.wing?23:26};
 const at:Point=[...u.center],eye=local([mid,HEIGHT/2+Math.min(.22,(base+1.40-y-HEIGHT/2)*.28),Math.min(2.5,.72+width*.65)]);
 const detail=mode!=='Distribution'&&!markers;
 if(detail){frame.y=at[1];frame.angle=angle;frame.span=mode==='X-ray'?Math.max(1.22,width*1.22):Math.max(1.9,width*1.55);}
 let animate:((now:number)=>void)|undefined;
 if(markers){
  // Discs denote sampling locations, never the boundaries of a thermal simulation.
  for(const a of st.rooms.filter(a=>a.floor===r.floor)){
   const value=winter?a.heat:a.hours[index].total;
   const color=heatColor(value/a.area),radius=Math.min(2.6,Math.sqrt(a.area)*.36);
   const [u,v]=a.center;
   part(group,tube,color,[u,base+.24,v],[radius,.08,radius],a===r?.84:.57);
   label([u,base+.43,v],(value/1000).toFixed(2)+' kW',color,a.id);
  }
  frame.x=r.wing?-21:r.id==='entry'?-10:0;frame.z=r.wing?9:0;frame.span=r.wing?23:26;frame.angle=0;
 }else if(mode==='Distribution'){
  const view=extent==='all'?net.pipes:extent==='circuit'?branches:branches.filter(p=>p.id.slice(2)===u.id);
  const bounds=new T.Box3();
  for(const p of view){
   const color=p.side==='S'?blue:p.side==='R'?amber:'#9860bf';
   const chosen=p.users.includes(r.id);
   pipe(group,p.path,color,(p.outside/2+p.insulation)/1000,chosen?1:.49);
   for(const pt of p.path)bounds.expandByPoint(new T.Vector3(...pt));
   if(chosen&&p.side==='S'&&extent==='branch')label(p.path[0],'Tee · Ø'+p.outside+' mm',blue);
   if(chosen&&p.side==='D'&&(extent==='branch'||p.id.includes('out-')))label(p.path.at(-1)!,extent==='branch'&&u.y>=0?'Drain junction':'Verify waste','#744691');
  }
  if(extent!=='branch')label(net.pipes[0].path[0],'Plant unions',green);
  label(at,u.name,ink);
  const size=bounds.getSize(new T.Vector3()),target=bounds.getCenter(new T.Vector3());
  frame.x=target.x;frame.z=target.z;frame.y=target.y;
  frame.span=Math.max(3.1,size.x+2.1,size.z+2.1,size.y+1.8);frame.angle=-.14;
 }
 if(!markers){
  if(finished||mode==='Distribution'||mode==='Service'){
   for(const c of net.chases){
    if(c.id!==u.id&&(mode!=='Distribution'||extent!=='all'))continue;
    for(const side of [-1,1]){
     const alpha=finished?1:.14;
     part(group,box,'#b88658',[c.x+side*(c.w-.015)/2,c.y,c.z],[.015,c.h,c.d],alpha);
     part(group,box,'#bd9165',[c.x,c.y,c.z+side*(c.d-.015)/2],[c.w-.03,c.h,.015],alpha);
    }
   }
  }
  // Local stock parts, with one instance batch per shape and material.
  const showFace=finished||mode==='Airflow';
  const runs=new Map<string,{geo:T.BufferGeometry;color:string;poses:T.Matrix4[]}>();
  const bend=new T.TorusGeometry(.0127,u.tubeOD/2000,6,12,Math.PI),cross=new T.TorusGeometry(.011,u.tubeOD/2000,6,12,Math.PI);
  const pose=new T.Object3D();
  for(const p of cassette(u,branches)){
   if(p.key.startsWith('Oak')!==showFace)continue;
   if(!showFace&&p.key==='Filter'&&mode!=='Service')continue;
   // Section through the front coil row so the turns and fan wheel are legible.
   if(mode==='X-ray'&&((['Tube','Bend','Cross bend'].includes(p.key)&&p.center[2]<46)||p.key==='Fan deck'||(p.key==='Fan rail'&&p.center[2]>0)))continue;
   pose.rotation.set(0,0,0);
   pose.position.set(...p.center).multiplyScalar(.001);
   pose.scale.set(...p.size).multiplyScalar(.001);
   let geo:T.BufferGeometry=box;
   if(p.key==='Bend'||p.key==='Cross bend'){
    const across=p.key==='Cross bend';
    geo=across?cross:bend;
    pose.scale.setScalar(1);
    pose.rotation.z=-Math.PI/2*hand*p.turn!;
    if(across)pose.rotation.x=Math.PI/2;
   }else if(p.axis){
    geo=tube;
    const [w,h,d]=p.size,diam=p.axis==='X'?h:w;
    pose.scale.set(diam/2000,(p.axis==='X'?w:p.axis==='Z'?d:h)/1000,diam/2000);
    if(p.axis==='X')pose.rotation.z=Math.PI/2;
    if(p.axis==='Z')pose.rotation.x=Math.PI/2;
   }else if(p.key==='Rotor')pose.rotation.y=-p.turn!*hand;
   const key=geo.uuid+p.finish;
   if(!runs.has(key))runs.set(key,{geo,color:p.finish,poses:[]});
   pose.updateMatrix();runs.get(key)!.poses.push(pose.matrix.clone());
  }
  for(const {geo,color,poses} of runs.values()){
   const mat=finished?new T.MeshStandardMaterial({color,roughness:.72}):new T.MeshBasicMaterial({color,transparent:true,depthTest:false,depthWrite:false,toneMapped:false});
   materials.set(geo.uuid+color,mat);
   const batch=new T.InstancedMesh(geo,mat,poses.length);
   poses.forEach((m,i)=>batch.setMatrixAt(i,m));instances.push(batch);front.add(batch);
   batch.renderOrder=color==='#40332a'?101:color==='#698883'?103:112;
  }
  if(!runs.size||showFace){bend.dispose();cross.dispose();}
  else {if(!instances.some(o=>o.geometry===cross))cross.dispose();}
  if(showFace)part(front,box,'#261d16',[active,.34,.152],[u.face,.64,.015]);
  if(mode==='X-ray'){
   label(local([active,.78,.04]),u.fans+' fan bays',ink);
   label(local([active,-.11,.09]),u.circuits+' circuit'+(u.circuits>1?'s':''),amber);
   label(local([-hand*.09,.62,.1]),'Ø'+supply.outside+' mm',blue);
  }
  if(mode==='Service'){
   part(front,box,green,[mid,HEIGHT/2,.19+ACCESS/2],[width,HEIGHT,ACCESS],.19);
   part(front,box,green,[active,.22,.52],[u.face,.30,.022],.83);
   label(local([active,.34,.51]),'Filter withdrawal',green);
   label(local([mid,.04,.94]),'750 mm clear');
  }
  if(mode==='Airflow'){
   const movers:{curve:T.CatmullRomCurve3;mesh:T.Mesh;offset:number}[]=[];
   const axis=new T.Vector3(0,1,0);
   for(const i of [-1,0,1])for(const supply of [true,false]){
    const color=supply?blue:amber,b=active+i*u.face*.30;
    const path:Point[]=supply?[[b,.575,.19],[b,.575,.42],[b, .59,.75],[b,.64,1.23]]:
     [[b,.10,1.20],[b,.14,.84],[b,.2,.50],[b,.22,.19]];
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)));
    pipe(front,curve.getPoints(8).map(p=>p.toArray()),color,.008,.76);
    movers.push({curve,mesh:part(front,arrow,color,[0,0,0],[.45,.55,.45]),offset:(i+1)*.13});
   }
   animate=now=>{for(const m of movers){
    const u=(now/2300+m.offset)%1;
    m.curve.getPointAt(u,m.mesh.position);m.mesh.quaternion.setFromUnitVectors(axis,m.curve.getTangentAt(u));
   }};
   animate(600);
   label(local([active,.63,.25]),'Supply',blue);label(local([active,.04,.25]),'Return',amber);
  }
 }
 return {fit,group,animate,pins,at,eye,frame,peakFlow,unit:u,net,branches,supply,detail,system,
  dispose(){
   const geos=new Set<T.BufferGeometry>([box,tube,cap,arrow]);
   for(const batch of instances){geos.add(batch.geometry);batch.dispose();}
   geos.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
  }};
}
