import * as T from 'three';
import {planPoint as p} from './site-data';

/**
 * The basement hobby room as photographed by the owner (December 2026). Basement sheet coordinates; the room's inner
 * faces are x 844.3–1216.7, z 672.3–857.7 (walls 0.18 m thick on the plan lines x 841 / 1220, z 669 / 861).
 */
export const HOBBY_ROOM={floor:[844.3,672.3,1216.7,857.7] as const,
 /** Floor top in the basement group (rectFloor's slab top). */
 floorY:-2.33};
/** Underside of the basement ceiling (build-model.ts, 'basement-ceiling'). */
const CEILING=-.05;

type Material=(pale:string,natural?:string,roughness?:number)=>T.MeshStandardMaterial;

export function hobbyRoom(basement:T.Group,material:Material){
 const room=new T.Group();room.name='hobby-room';basement.add(room);
 // What hangs from the ceiling goes in a group of its own: build-model.ts moves it in with the ceilings, so it lifts off
 // with them in the basement cutaway.
 const overhead=new T.Group();overhead.name='hobby-room-ceiling-fixtures';room.add(overhead);
 // Floor: a seamless white poured resin floor with a soft gloss, over the whole room a hair above the basement's stone.
 {const [x1,z1,x2,z2]=HOBBY_ROOM.floor,a=p(x1,z1),b=p(x2,z2);
  const geo=new T.PlaneGeometry(b[0]-a[0],b[1]-a[1]);geo.rotateX(-Math.PI/2);geo.translate((a[0]+b[0])/2,0,(a[1]+b[1])/2);
  const o=new T.Mesh(geo,material('#f7f2e7','#f4eee2',.3));o.receiveShadow=true;o.position.y=HOBBY_ROOM.floorY+.004;o.name='hobby-room-floor';room.add(o);}
 // A galvanised spiral duct just under the ceiling, 0.2 m across and 6 cm off the wall: along the east wall from the
 // south wall to the north-east corner, then west along the north wall to short of the worktable (owner photographs).
 // Its joints are slightly fatter bands every 1.5 m.
 {const steel=material('#c9ccce','#b7bbbe',.38);steel.metalness=.55;const r=.1,y=CEILING-.03-r,[,south]=p(0,HOBBY_ROOM.floor[3]),[,north]=p(0,HOBBY_ROOM.floor[1]),[east]=p(HOBBY_ROOM.floor[2],0),[west]=p(930,0);
  const ex=east-.06-r,nz=north+.06+r,cyl=new T.CylinderGeometry(1,1,1,20,1,true),cap=new T.CylinderGeometry(1,1,1,20);
  const run=(a:T.Vector3,b:T.Vector3)=>{const len=a.distanceTo(b),dir=b.clone().sub(a).normalize(),q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir);
   const o=new T.Mesh(cyl,steel);o.position.copy(a).lerp(b,.5);o.quaternion.copy(q);o.scale.set(r,len,r);o.castShadow=true;o.receiveShadow=true;overhead.add(o);
   for(let t=1.5;t<len;t+=1.5){const j=new T.Mesh(cap,steel);j.position.copy(a).addScaledVector(dir,t);j.quaternion.copy(q);j.scale.set(r+.008,.05,r+.008);overhead.add(j);}
   return o;};
  run(new T.Vector3(ex,y,south),new T.Vector3(ex,y,nz+r)).name='hobby-duct';run(new T.Vector3(ex+r,y,nz),new T.Vector3(west,y,nz)).name='hobby-duct';
  // A short elbow at the corner and an end cap at the west end.
  const elbow=new T.Mesh(new T.SphereGeometry(r,16,10),steel);elbow.position.set(ex,y,nz);overhead.add(elbow);
  const end=new T.Mesh(cap,steel);end.rotation.z=Math.PI/2;end.position.set(west,y,nz);end.scale.set(r+.004,.02,r+.004);overhead.add(end);
}
 // Three white spotlights on the ceiling in front of the duct along the east wall, each on a round rose with a short
 // stem, aimed down at the room (owner photograph toward the east wall). They glow with the house's other lamps.
 {const white=material('#f1f0ec','#e9e7e2',.45),glow=new T.MeshStandardMaterial({color:'#fff1d6',emissive:'#ffd9a0',emissiveIntensity:0});glow.userData.lamp=true;
  const [east]=p(HOBBY_ROOM.floor[2],0),x=east-.42,rose=new T.CylinderGeometry(.065,.065,.012,20),stem=new T.CylinderGeometry(.008,.008,.11,8),head=new T.CylinderGeometry(.034,.03,.09,16),lens=new T.CircleGeometry(.028,16);
  for(const pz of [690,752,815]){const [,z]=p(0,pz),g=new T.Group();g.name='hobby-spot';g.position.set(x,CEILING,z);overhead.add(g);
   const part=(geo:T.BufferGeometry,mat:T.Material,y:number)=>{const o=new T.Mesh(geo,mat);o.position.y=y;g.add(o);return o;};
   part(rose,white,-.006);part(stem,white,-.06);
   const h=new T.Group();h.position.y=-.12;h.rotation.x=.5;h.rotation.y=Math.PI/2;g.add(h);
   const body=new T.Mesh(head,white);h.add(body);const face=new T.Mesh(lens,glow);face.rotation.x=Math.PI/2;face.position.y=-.046;h.add(face);}}
 // The west wall (owner photograph from the east end): at its north end a 2 m kitchenette run in pale birch ply, a drawer
 // stack and two door bays under a matching top, with two open shelves above; south of it three long open shelves over
 // the worktable, and two bare-bulb pendants over the table. Bay widths and shelf heights are read from the photograph.
 {const ply=material('#ead9b6','#d9b98a',.6),edge=material('#d8c29a','#c9a572',.6),y0=HOBBY_ROOM.floorY,[wx]=p(HOBBY_ROOM.floor[0],0),[,nz]=p(0,HOBBY_ROOM.floor[1]),[,sz]=p(0,HOBBY_ROOM.floor[3]);
  const unit=new T.BoxGeometry(1,1,1),box=(x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,name?:string)=>{const o=new T.Mesh(unit,mat);o.position.set(x,y+h/2,z);o.scale.set(w,h,d);o.castShadow=true;o.receiveShadow=true;if(name)o.name=name;room.add(o);return o;};
  // Kitchenette: carcass 0.6 deep, plinth, fronts 2 cm proud with 3 mm gaps, a 4 cm top.
  const run=2,z0=nz,depth=.6,plinth=.1,top=.86,fx=wx+depth+.01,dark=material('#3a3a38','#2c2c2a',.5);
  box(wx+depth/2,y0+plinth,z0+run/2,depth,top-plinth,run,ply,'hobby-kitchenette');box(wx+depth/2-.04,y0,z0+run/2,depth-.08,plinth,run,dark);
  box(wx+depth/2+.01,y0+top,z0+run/2,depth+.03,.04,run+.01,edge);
  const front=(za:number,zb:number,ya:number,yb:number)=>{box(fx,y0+ya+.0015,(za+zb)/2,.02,yb-ya-.003,zb-za-.003,ply);box(fx+.016,y0+yb-.06,(za+zb)/2,.012,.012,.012,dark);};
  for(let i=0;i<4;i++)front(z0,z0+.6,plinth+i*(top-plinth)/4,plinth+(i+1)*(top-plinth)/4);
  for(const [a,b] of [[.6,1.3],[1.3,2]])front(z0+a,z0+b,plinth,top);
  // Open shelves: solid birch boards 3 cm thick, 0.28 m deep, on hidden brackets.
  const shelf=(za:number,zb:number,y:number)=>box(wx+.14,y0+y,(za+zb)/2,.28,.03,zb-za,edge,'hobby-shelf');
  for(const y of [1.42,1.78])shelf(z0+.15,z0+run-.05,y);
  const sa=z0+run+.35,sb=Math.min(sa+2.6,sz-.3);for(const y of [1.2,1.52,1.84])shelf(sa,sb,y);
  // Two pendants over the worktable: black cords from the ceiling to bare bulbs that glow with the house's lamps.
  const glow=new T.MeshStandardMaterial({color:'#fff1d6',emissive:'#ffd9a0',emissiveIntensity:0});glow.userData.lamp=true;
  const [tx,tz]=p(885,800);
  for(const dz of [-.5,.5]){const cord=new T.Mesh(new T.CylinderGeometry(.004,.004,.75,6),dark);cord.position.set(tx,CEILING-.375,tz+dz);overhead.add(cord);
   const bulb=new T.Mesh(new T.SphereGeometry(.045,14,10),glow);bulb.position.set(tx,CEILING-.8,tz+dz);bulb.name='hobby-pendant';overhead.add(bulb);}}
 return room;
}
