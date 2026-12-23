import * as T from 'three';
import {random} from './kit';
import {ROAD_WIDTH,fromLane} from './site-data';

/** The roads and paths round the garden: what they are made of, and the ribbon each is laid as. Reitweg's own asphalt is
 * front-wall.ts's; Bernrieder Park's stretches beyond the garden's setting are park.ts's. */

/** Asphalt: `repeat` is how often its grain comes round along and across one unit of the mesh's texture coordinates. */
export const GRAIN:[number,number]=[1.5,4];
export function dressAsphalt<M extends T.MeshStandardMaterial>(road:M):M{
 const grain=new Uint8Array(128*128*4),rand=random(433);for(let i=0;i<128*128;i++){const v=210+Math.round(rand()*45);grain.set([v,v,v,255],i*4);}
 const map=new T.DataTexture(grain,128,128);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(...GRAIN);map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.needsUpdate=true;
 road.map=map;road.bumpMap=map;road.bumpScale=.006;return road;
}
export const ASPHALT='#737264';
const laid={side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4} as const;
export const asphaltRoad=()=>dressAsphalt(new T.MeshStandardMaterial({color:ASPHALT,roughness:.8,...laid}));
export const gravel=(color='#a3937a')=>new T.MeshPhysicalMaterial({color,roughness:1,specularIntensity:.2,...laid});

/** Side roads and paths within the garden's setting, as mapped (OpenStreetMap by way of Overture Maps, release 2026-12-16; placed
 * as MAPPED_LANE is): width, then x, z along each. The paved one leaves the lane north of the plot; the track carries on
 * from it into the park, where it meets the larch wood's path. */
export const SIDE_ROAD=[3.6,-9.3,-74.1,60,-63.1];
export const FIELD_PATHS=[
 [2.8,59.4,-63,87.2,-67.7],
 [2.4,113.6,-164.8,97.1,-138.7,88,-89.1,87.2,-67.7,88.9,-53,93.7,-33.9,91.2,-11.2,71.9,32.2,66.5,76.4,65.2,119.4,53.4,163,51.8,165],
 [2.4,93.7,-33.9,118.2,-13.2,157.9,6.5,165,9.5],
];
/** How far a point lies from the middle of the nearest of `lines`, less half its width (m). */
export function fromPaths(x:number,z:number,lines:readonly number[][]=[SIDE_ROAD,...FIELD_PATHS]){
 let best=Infinity;
 for(const [wide,...l] of lines)for(let i=0;i+3<l.length;i+=2){const [ax,az]=[l[i],l[i+1]],dx=l[i+2]-ax,dz=l[i+3]-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));best=Math.min(best,Math.hypot(x-ax-t*dx,z-az-t*dz)-wide/2);}
 return best;
}
/** Ribbons laid on the ground `at` gives, a post every `each` metres, the middle a little proud; `skip` leaves a piece out by where it starts.
 * `even`: a made road with straight edges, not a trodden path; `flare` widens its first metres into the road it leaves. */
export function ribbon(lines:readonly number[][],at:(x:number,z:number)=>number,{even=false,flare=0,each=2.5,skip}:{even?:boolean;/** How far apart the posts are (m). */each?:number;flare?:number;skip?:(x:number,z:number)=>boolean}={}){
 const position:number[]=[],uv:number[]=[],index:number[]=[];
 for(const [wide,...line] of lines){
  const run:[number,number][]=[];
  for(let i=0;i+3<line.length;i+=2){const [ax,az,bx,bz]=line.slice(i,i+4),n=Math.max(1,Math.round(Math.hypot(bx-ax,bz-az)/each));for(let k=i?1:0;k<=n;k++)run.push([ax+(bx-ax)*k/n,az+(bz-az)*k/n]);}
  const first=position.length/3;let gone=0;
  run.forEach(([x,z],i)=>{
   if(i)gone+=Math.hypot(x-run[i-1][0],z-run[i-1][1]);
   const [px,pz]=run[Math.max(0,i-1)],[qx,qz]=run[Math.min(run.length-1,i+1)],l=Math.hypot(qx-px,qz-pz)||1,nx=-(qz-pz)/l,nz=(qx-px)/l,w=wide/2*(even?1:1+.09*Math.sin(x*.9+z*.7))+flare*Math.max(0,1-gone/7.5)**2;
   for(const s of [-1,0,1]){const a=x+nx*w*s,b=z+nz*w*s;position.push(a,at(a,b)+(even?.028:s?.03:.075),b);uv.push(gone,(s+1)/2*wide/ROAD_WIDTH);}});
  for(let i=0;i<run.length-1;i++){const a=first+i*3;if(skip?.(run[i][0],run[i][1]))continue;index.push(a,a+1,a+3,a+3,a+1,a+4,a+1,a+2,a+4,a+4,a+2,a+5);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}
/** The setting's side road and paths. The surrounding ground is flat between posts 15 m apart (pool.ts), so they lie on that. */
export function sideRoads(slope:(x:number)=>number){
 const at=(x:number)=>{const a=Math.floor(x/15)*15;return T.MathUtils.lerp(slope(a),slope(a+15),(x-a)/15)-.035;},group=new T.Group();group.name='side-roads';
 // The side road starts just inside the lane's edge, wherever the lane runs there.
 const [wide,x,z,bx,bz]=SIDE_ROAD,l=Math.hypot(bx-x,bz-z),along=(d:number):[number,number]=>[x+(bx-x)*d/l,z+(bz-z)*d/l];let out=8;while(out>-8&&fromLane(along(out))>ROAD_WIDTH/2-.5)out-=.1;
 for(const [name,geometry,material] of [
  ['side-road-asphalt',ribbon([[wide,...along(out),bx,bz]],at,{even:true,flare:2.2}),asphaltRoad()],
  ['field-paths',ribbon(FIELD_PATHS,at),gravel()],
 ] as const){const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.receiveShadow=true;group.add(mesh);}
 return group;
}
