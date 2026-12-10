import * as T from 'three';
import {planPoint as p} from './site-data';

/**
 * The basement hobby room as photographed by the owner (December 2026). Basement sheet coordinates; the room's inner
 * faces are x 844.3–1216.7, z 672.3–857.7 (walls 0.18 m thick on the plan lines x 841 / 1220, z 669 / 861).
 */
export const HOBBY_ROOM={floor:[844.3,672.3,1216.7,857.7] as const,
 /** Floor top in the basement group (rectFloor's slab top). */
 floorY:-2.33};

type Material=(pale:string,natural?:string,roughness?:number)=>T.MeshStandardMaterial;

export function hobbyRoom(basement:T.Group,material:Material){
 const room=new T.Group();room.name='hobby-room';basement.add(room);
 // Floor: a seamless white poured resin floor with a soft gloss, over the whole room a hair above the basement's stone.
 {const [x1,z1,x2,z2]=HOBBY_ROOM.floor,a=p(x1,z1),b=p(x2,z2);
  const geo=new T.PlaneGeometry(b[0]-a[0],b[1]-a[1]);geo.rotateX(-Math.PI/2);geo.translate((a[0]+b[0])/2,0,(a[1]+b[1])/2);
  const o=new T.Mesh(geo,material('#f7f2e7','#f4eee2',.3));o.receiveShadow=true;o.position.y=HOBBY_ROOM.floorY+.004;o.name='hobby-room-floor';room.add(o);}
 return room;
}
