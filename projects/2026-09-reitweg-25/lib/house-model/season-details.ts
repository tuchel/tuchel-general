import * as T from 'three';
import {CHERRIES,FRUIT_TREES} from './front-garden';
import {sitePoint,planPoint,treePositions} from './site-data';
import {seeded} from './garden-sound';
import type {SceneMode} from './scenes';

// Instanced by shape and finish. Never add seasonal props to the permanent batches or collision model.
type Piece=[number,number,number,number,number,number,string,number?,number?,number?];
export function seasonDetails(){
 const group=new T.Group(),r=seeded(250412),pose=new T.Object3D(),color=new T.Color();
 const materials=new Set<T.Material>(),geometries=new Set<T.BufferGeometry>(),instances:T.InstancedMesh[]=[];
 const wood=new T.MeshStandardMaterial({roughness:.79}),light=new T.MeshBasicMaterial(),ice=new T.MeshBasicMaterial({transparent:true,opacity:.26,depthWrite:false});
 const cube=new T.BoxGeometry(),sphere=new T.SphereGeometry(.5,10,7),disc=new T.CylinderGeometry(.5,.5,1,18),petal=new T.IcosahedronGeometry(.5,0);
 function parts(parent:T.Group,shape:T.BufferGeometry,entries:Piece[],mat:T.Material=wood){
  const mesh=new T.InstancedMesh(shape,mat,entries.length);
  entries.forEach(([x,y,z,w,h,d,tint,ry=0,rx=0,rz=0],i)=>{
   pose.position.set(x,y,z);pose.scale.set(w,h,d);pose.rotation.set(rx,ry,rz);pose.updateMatrix();
   mesh.setMatrixAt(i,pose.matrix);mesh.setColorAt(i,color.set(tint));
  });
  mesh.receiveShadow=mat===wood;mesh.userData.skipPhotographic=true;mesh.userData.dynamic=true;mesh.userData.passable=true;
  parent.add(mesh);instances.push(mesh);materials.add(mat);geometries.add(shape);
 }
 function layer(name:string){const o=new T.Group();o.name=name;group.add(o);return o;}
 const orchard=layer('Orchard in blossom'),cherries=layer('Cherry blossom'),meadow=layer('Spring meadow'),litter=layer('Fallen leaves');
 function blossom(parent:T.Group,trees:readonly (readonly [number,number,number,number?,string?])[]){
  const flowers:Piece[]=[];
  for(const [px,pz,radius,h] of trees){
   const [x,z]=sitePoint(px,pz),height=h??radius*1.35+1.7;
   for(let j=0;j<104;j++){
    const a=r()*Math.PI*2,v=r()*1.7-.7,reach=Math.sqrt(1-v*v)*radius*(.65+r()*.3);
    const cx=x+Math.cos(a)*reach,cy=height*(.7+.25*v),cz=z+Math.sin(a)*reach;
    for(let i=0;i<7;i++)flowers.push([cx+r()*.26-.13,cy+r()*.18-.09,cz+r()*.26-.13,.085,.045,.09,r()>.4?'#fff4e5':'#efafaf',a,r()*2]);
   }
  }
  parts(parent,petal,flowers);
 }
 blossom(orchard,FRUIT_TREES);blossom(cherries,CHERRIES);
 const blooms:Piece[]=[],stems:Piece[]=[];
 for(let j=0;j<76;j++){
  const cx=9+r()*9,cz=-12+r()*27;
  for(let i=0;i<16;i++){
   const x=cx+r()-.5,z=cz+r()-.5,y=.13+.21*r();
   stems.push([x,y/2,z,.005,y,.005,'#628042']);
   blooms.push([x,y,z,.055,.024,.055,['#fff9ea','#d4afe6','#ffd36c'][j%3],r()*3,r()-.5]);
  }
 }
 parts(meadow,petal,blooms);parts(meadow,cube,stems);
 const leaves:Piece[]=[];
 for(const [px,pz,radius,,kind] of treePositions){
  if(kind==='pine'||kind==='mugo'||kind==='spruce')continue;
  const [x,z]=sitePoint(px,pz);
  for(let i=0;i<146;i++){
   const a=r()*6.28,d=radius*(.28+r()**1.6*1.4),xx=x+d*Math.cos(a),zz=z+d*Math.sin(a);
   if(Math.abs(xx)<6.25&&Math.abs(zz)<10||zz>16&&zz<22&&xx>-6&&xx<12)continue;
   leaves.push([xx,.019+r()*.007,zz,.065,.014,.123,['#d4862d','#993b1e','#bd5824','#e2b555'][i%4],r()*6,r()*.18]);
  }
 }
 parts(litter,petal,leaves);
 const winter=layer('Frost along the glazing'),frost:Piece[]=[];
 for(const [lo,hi] of [[-7.71,-5.01],[5.39,7.84]]){
  for(let i=0;i<168;i++){
   const t=r(),h=.025+.17*(1-Math.sin(Math.PI*t))**3*r()+.025*r();
   frost.push([5.807,.25+h/2,lo+t*(hi-lo),.005,h,.025,'#c7e5f2',0,(r()-.5)*.55]);
  }
 }
 parts(winter,petal,frost,ice);
 const holiday=layer('Christmas Eve'),gifts:Piece[]=[],sprigs:Piece[]=[],bulbs:Piece[]=[];
 for(const [x,z,w,h,d,tint] of [[3.55,8.43,.38,.29,.33,'#82232c'],[3.75,8.09,.34,.21,.26,'#35503f'],[4.2,8,.31,.36,.25,'#e3c5a0'],[4.56,8.23,.28,.24,.27,'#aa4034'],[3.48,8.89,.25,.23,.25,'#cfa957']] as const){
  gifts.push([x,.16+h/2,z,w,h,d,tint],[x,.161+h/2,z,.04,h+.004,d+.004,'#d9b063'],[x,.161+h/2,z,w+.004,h+.004,.038,'#d9b063']);
  for(const side of [-1,1])sprigs.push([x+.039*side,h+.19,z,.09,.045,.036,'#ebc879',0,0,side*.36]);
 }
 function garland(x:number,y:number,z:number,dx:number,dz:number,bays:number,drop:number){
  const n=Math.ceil(Math.hypot(dx,dz)*20);
  for(let i=0;i<=n;i++){
   const u=i/n,at=y-drop*Math.abs(Math.sin(u*bays*Math.PI));
   sprigs.push([x+dx*u,at,z+dz*u,.16,.105,.125,i%3?'#2c5037':'#476742',r()*2,r()-.5]);
   if(i%3===0)bulbs.push([x+dx*u,at-.05,z+dz*u-.05,.032,.044,.032,'#ffc779']);
   if(i%7===0)sprigs.push([x+dx*u,at-.05,z+dz*u-.038,.068,.068,.068,'#a32120']);
  }
 }
 garland(-.83,1.39,8.74,1.55,0,2,.095);
 parts(holiday,petal,sprigs);parts(holiday,sphere,bulbs,light);sprigs.length=bulbs.length=0;
 // Along the eaves, which a floor's section takes away.
 const eaves=layer('Garlands along the eaves');
 garland(-15.1,2.72,3.98,9.1,0,4,.23);
 garland(-6,2.81,9.91,12,0,5,.21);
 garland(-15.84,2.76,4.22,-1.31,14.65,6,.24);
 parts(holiday,cube,gifts);parts(eaves,petal,sprigs);parts(eaves,sphere,bulbs,light);
 const dinner=layer('Christmas dinner'),plates:Piece[]=[],food:Piece[]=[],cloth:Piece[]=[],flames:Piece[]=[];
 cloth.push([0,.005,0,2.5,.008,.35,'#812f32']);
 for(const x of [-.84,0,.84])for(const side of [-1,1]){
  const z=side*.324;
  plates.push([x,.016,z,.31,.013,.31,'#b88d45'],[x,.026,z,.284,.012,.284,'#fcf6e4'],
   [x+.21,.06,z*.6,.072,.12,.072,'#935042']);
  cloth.push([x,.04,z,.091,.012,.21,'#2b4e3a'],[x,.047,z,.099,.008,.037,'#bd9752']);
  for(const d of [-1,1])cloth.push([x+.185*d,.016,z,.013,.012,.19,'#d1ad65']);
 }
 plates.push([0,.021,0,.38,.022,.38,'#f5e7c9']);
 food.push([0,.1,0,.3,.165,.21,'#9e4b1f']);
 for(let i=0;i<20;i++)food.push([Math.sin(i)*.15,.055,Math.cos(i)*.137,.058,.055,.07,i%3?'#ab7639':'#4b743b']);
 for(const x of [-1,-.55,.55,1]){
  const h=Math.abs(x)>.8?.17:.24;
  plates.push([x,.036,0,.1,.04,.1,'#ab853c'],[x,h/2+.05,0,.04,h,.04,'#fff4da']);
  flames.push([x,h+.08,0,.023,.058,.023,'#ffc162']);
 }
 parts(dinner,disc,plates);parts(dinner,sphere,food);parts(dinner,cube,cloth);parts(dinner,sphere,flames,light);
 return {group,show(mode:SceneMode,garage:boolean,nook:boolean,exposure:number,east=false,whole=true){
  orchard.visible=mode==='spring'&&!garage;cherries.visible=mode==='spring'&&garage;meadow.visible=mode==='spring';
  litter.visible=mode==='autumn';winter.visible=(mode==='winter'||mode==='christmas')&&!east;
  holiday.visible=dinner.visible=mode==='christmas';eaves.visible=mode==='christmas'&&whole;
  const [x,z]=planPoint(1132,nook?768.5:578);
  dinner.position.set(x,nook?.93:.91,z);dinner.rotation.y=nook?Math.PI/2:0;
  light.color.setScalar(4/Math.max(exposure,.01));
 },dispose(){instances.forEach(m=>m.dispose());geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}};
}
