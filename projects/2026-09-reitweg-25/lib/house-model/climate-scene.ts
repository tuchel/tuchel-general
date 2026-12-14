import * as T from 'three';
import {terminal,type ZoneResult,type Study,type System} from './climate';

export const layers=['Finished','X-ray','Distribution','Airflow','Thermal','Service','Summer day'] as const;
export type Layer=typeof layers[number];
export type Pin={point:T.Vector3;text:string;room?:string;color?:string};
type Point=[number,number,number];
const blue='#0088c7',amber='#c95625',green='#00876e',ink='#1b383b',oak='#b48559';
export function heatColor(watts:number){
 return watts<15?'#277773':watts<35?'#ac6514':watts<60?'#bf482c':'#943254';
}

/** Isolated schematic, in viewer meters. Sized for review, not clash-checked.
 * Only the finished face uses normal depth testing. Other layers see through walls. */
export function climateScene(mode:Layer,st:Study,r:ZoneResult,system:System,index:number,winter:boolean){
 const group=new T.Group(),pins:Pin[]=[];
 group.name='Cooling study';
 const finished=mode==='Finished',duct=system.delivery==='duct';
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
 const [x,z]=r.unit,y=r.floor==='ground'?.16:r.floor==='upper'?3.1:-2.3;
 const angle=T.MathUtils.degToRad(r.angle),front=new T.Group();front.position.set(x,y,z);front.rotation.y=angle;group.add(front);
 const local=(p:Point)=>front.localToWorld(new T.Vector3(...p)).toArray();
 const peakFlow=Math.max(...r.hours.map(h=>terminal(r,h,system).flow));
 const wide=['living','winter','gallery','entry','spa','hobby'].includes(r.id);
 const transom=r.wet||['master','living','winter','hall','dining','kitchen','yoga','spa'].includes(r.id);
 const width=wide?2.35:r.wet?.84:1.43,top=r.floor==='basement'?1.88:r.wing?1.95:2.2;
 const markers=mode==='Thermal'||mode==='Summer day';
 const frame={x,y:y+1,z,angle:angle-.33,span:5.8};
 const at:Point=[x,y+(transom?top-.32:1.18),z],eye=local([0,1.48,r.wet?1.38:wide?2.62:2.16]);
 let animate:((now:number)=>void)|undefined;
 if(markers){
  // Discs denote sampling locations, never the boundaries of a thermal simulation.
  for(const a of st.rooms.filter(a=>a.floor===r.floor)){
   const value=winter?a.heat:a.hours[index].total;
   const color=heatColor(value/a.area),radius=Math.min(2.6,Math.sqrt(a.area)*.36);
   const [u,v]=a.center;
   part(group,tube,color,[u,y+.24,v],[radius,.08,radius],a===r?.84:.57);
   label([u,y+.43,v],(value/1000).toFixed(2)+' kW',color,a.id);
  }
  frame.x=r.wing?-21:r.id==='entry'?-10:0;frame.z=r.wing?9:0;frame.span=r.wing?23:26;frame.angle=0;
 }else if(mode==='Distribution'){
  const split=system.source==='split',ground=system.source==='ground';
  const plant:Point=[-3.5,-1.4,-6.9],annex:Point=[-22,-1.4,14],source:Point=ground?[-13,-.3,-7]:split&&r.wing?[-27,.8,7]:[-10.7,.8,-4.3];
  const block=(point:Point,c:string)=>part(group,box,c,point,[1.45,1.42,.93],.96);
  if(ground){
   for(let i=0;i<3;i++){
    const a=source[0]-i*5;
    pipe(group,[[a,-4,source[2]],[a,-.5,source[2]],source],green,.13);
   }
   label([source[0]-5,0,source[2]],'Borefield study',green);
  }else{
   block(source,green);
   for(const dx of [-.35,.35])part(group,cap,ink,[source[0]+dx,source[1],source[2]+.46],[.28,.28,.04]);
   label([source[0],1.9,source[2]],split?'Condenser':'Heat pump',green);
  }
  if(!split){
   block(plant,ink);label([plant[0],-.3,plant[2]],'Plant');
   pipe(group,[source,[source[0],-1.4,plant[2]],plant],green,.088);
   if(r.wing){
    block(annex,ink);label([-22,-.4,14],'Guest branch');
    pipe(group,[plant,[-3.5,-1.4,2],[-22,-1.4,2],annex],green,.09);
   }
  }
  const origin=split?source:r.wing?annex:plant;
  const sx=r.wing?-21:z< -3?-.82:2.9,sz=r.wing?8:z< -3?-5.3:1.18;
  const end:Point=[x,y+top-.22,z];
  for(const i of [-1,1]){
   const shift=i*(duct?.23:.12),h=end[1]+shift;
   pipe(group,[origin,[sx+shift,origin[1],origin[2]],[sx+shift,origin[1],sz],[sx+shift,h,sz],[sx+shift,h,z],[x,h,z]],i===1?blue:amber,duct?.15:.065);
  }
  if(!duct){
   pipe(group,[end,[x,end[1]-.3,sz],[sx,end[1]-.5,sz],[sx,-2,sz]],'#8865ba',.055);
   label([sx,-2,sz],'Drain?','#67408f');
  }
  block(end,blue);label([x,end[1]+1.1,z],r.name,blue);
  const west=Math.min(source[0]-(ground?10:0),x,r.wing?-23:0),east=Math.max(x,split?source[0]:0);
  frame.x=(west+east)/2;frame.z=(z+Math.min(origin[2],source[2]))/2;frame.y=0;
  frame.span=Math.max(19,east-west+9,r.wing?34:Math.abs(z-source[2])+10);frame.angle=-.27;
 }else if(finished){
  const gap=Math.min(.14,Math.max(.018,peakFlow/3600/2.5/(width-.05)));
  if(transom){
   // A short horizontal mock-up of the reveal. The return has its own
   // separate run, to be coordinated with the door and actual wall build-up.
   part(front,box,oak,[0,top+.02,-.125],[width,.28,.27]);
   part(front,box,'#211e19',[0,top-.047,.015],[width-.05,gap,.025]);
   part(front,box,'#473827',[0,top+.09,.015],[width-.05,.026,.02]);
  }else{
  const linen=r.id==='west'||r.id==='east';
  // Flush reversible joinery mock-up with a recessed reveal and a slatted plinth.
  part(front,box,oak,[0,top/2,-.25],[width,top,.5]);
  for(const side of [-1,1]){
   part(front,box,linen?'#c98e75':'#d3b48e',[side*width*.244,top/2-.02,.01],[width*.459,top-.63,.027]);
   part(front,cap,'#a5723c',[side*.048,top/2,.047],[.022,.022,.026]);
  }

  part(front,box,'#271e16',[0,top-.22,.014],[width-.04,gap,.032]);
  part(front,box,'#302720',[0,.15,.014],[width-.06,.215,.03]);
  const count=Math.floor(width/.034);
  for(let i=1;i<count;i++)part(front,box,oak,[(i/count-.5)*(width-.05),.15,.044],[.017,.218,.036]);
  }
 }else{
  const level=transom?top-.047:top-.25;
  part(front,box,ink,[0,level,-.16],[width-.1,.36,.55],.88);
  part(front,box,blue,[0,level,.134],[width-.2,.09,.06]);
  part(front,box,amber,[0,.2,.02],[width-.1,.19,.1]);
  if(mode==='Service'){
   part(front,box,green,[0,top/2,.51],[width,top,.92],.24);
   part(front,box,green,[0,level,.64],[width-.18,.29,.04],.9);
   label(local([0,level+.25,.6]),duct?'Damper access':'Filter removal',green);
   label(local([0,.2,1]),'0.9 m access');
  }else if(mode==='X-ray'){
   part(front,box,green,[0,top/2,-.27],[width,top,.57],.13);
   pipe(front,[[0,.2,0],[0,.2,-.35],[0,level,-.35]],amber,duct?.11:.082);
   if(!duct){
    for(let i=0;i<3;i++)pipe(front,[[width*.28,level,-.1],[width/2+i*.09,level,-.1],[width/2+i*.09,0,-.1]], [blue,amber,'#8865ba'][i],.033);
   }
   if(system.delivery==='radiant'&&!r.wet&&r.id!=='winter'){
    const path:Point[]=[];
    for(let i=0;i<9;i++)for(const s of [i%2,1-i%2])path.push([-width*.6-s*.86,.23+.17*i,-.26]);
    pipe(front,path,green,.025);
   }
   label(local([0,level+.21,.1]),duct?'Supply damper':r.wet?'Dry-side feed':'Concealed coil',blue);
   label(local([0,.2,.05]),r.wet?'Transfer path':'Room return',amber);
  }else{
   const movers:{curve:T.CatmullRomCurve3;mesh:T.Mesh;offset:number}[]=[];
   const axis=new T.Vector3(0,1,0);
   for(const i of [-1,0,1]){
    for(const supply of [true,false]){
     const color=supply?blue:amber,b=i*width*.26;
     const points:Point[]=supply?[[b,level,0],[b,level+.06,.75],[b*1.55,level-.05,1.5],[b*2,1.2,2.35]]:
      [[b*2,.72,2.35],[b*1.6,.41,1.5],[b,.25,.65],[b,.2,0]];
     const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)));
     pipe(front,curve.getPoints(12).map(p=>p.toArray()),color,.018,.7);
     movers.push({curve,mesh:part(front,arrow,color,[0,0,0],[1,1,1]),offset:(i+1)*.13});
    }
   }
   animate=now=>{for(const m of movers){
    const u=(now/2300+m.offset)%1;
    m.curve.getPointAt(u,m.mesh.position);m.mesh.quaternion.setFromUnitVectors(axis,m.curve.getTangentAt(u));
   }};
   animate(600);
   label(local([0,level+.1,0]),'Supply',blue);label(local([0,.1,.2]),r.wet?'Transfer':'Return',amber);
  }
 }
 return {group,animate,pins,at,eye,frame,peakFlow,transom,slot:peakFlow/3600/2.5/(width-.05),
  dispose(){for(const g of [box,tube,cap,arrow])g.dispose();materials.forEach(m=>m.dispose());}};
}
