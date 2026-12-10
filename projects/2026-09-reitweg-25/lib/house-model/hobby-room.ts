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
 return room;
}
