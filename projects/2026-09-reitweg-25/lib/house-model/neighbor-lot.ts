import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {random} from './kit';
import {outlineDistance} from './ground-wear';
import {GRASS_SHEEN,drift} from './meadow';
import {NEIGHBORS,triangulate} from './neighbors';
import {shrubs,wireFence} from './neighbor-boundaries';
import {fromLane,plotOutline,streetPoint,ROAD_WIDTH,type Point} from './site-data';
import {buildHedge,buildTrees,type FoliageMaterials,type TreeSpec} from './foliage';

/** No. 27's lot, south of the plot, as the owner's aerial photograph (Dec 2026) shows it: traced on the photograph, which
 * was fitted to the surveyed buildings of Nos. 21, 23, 25 and 27 to about 1.5 m. World metres.
 * Seen on the photograph: every outline below, the dormers, chimneys, solar panels and roof glazing, the pond, the trees
 * and shrubs. Seen from the garden (IMG_1405): white render and two garage doors on the garage's gable, cream render on the
 * main house, dark roofs with deep verges. Guessed: heights of plants and fences, the dormers' windows, the hedge along the
 * lane south of the forecourt. The walls stay blank: no photograph shows their windows. */
export const NEIGHBOR_LOT={
 /** From the plot's south hedge round by the field to the lane. */
 outline:[[-44.6,21.1],[48.1,32.1],[47.5,38.4],[44.2,57.6],[44.2,75.4],[43.5,88.1],[45.2,96.4],[49.5,101.9],[51.4,112.5],[52.4,126.2],[50,138.2],[45.4,148.9],[38.6,154.6],[16.8,160],[-29.7,157],[-35.9,145.8],[-37.1,132.8],[-34.8,114.7],[-35.5,104],[-40.9,90.1],[-42.5,76.9],[-43.5,66]] as Point[],
 /** The field's edge, a thin dark line on the photograph. */
 fieldSide:[[47.5,38.4],[44.2,57.6],[44.2,75.4],[43.5,88.1],[45.2,96.4],[49.5,101.9],[51.4,112.5],[52.4,126.2],[50,138.2]] as Point[],
 /** The paved court between the two houses, open to the lane. */
 forecourt:[[-46.6,50],[-41.3,49.4],[-36.1,50.6],[-25.9,51],[-22.9,51.3],[-22.6,61.7],[-23.5,66.8],[-33.6,66.4],[-37.5,66.2],[-39.6,60.5],[-46.7,58.5]] as Point[],
 gravel:[[[-9.9,28.1],[-1.2,28.2],[.3,33.7],[-2,38],[-10.3,39]]] as Point[][],
 paving:[
  [[-25.5,38.7],[-17.4,39.1],[-17.6,45.8],[-25.7,46.5]],
  [[-34.2,79.2],[-34.2,88.3],[-32.5,89.2],[-23.6,89],[-20.1,86.5],[-19.3,84.1],[-10.9,83.6],[-9.4,81],[-11.6,79.4]],
  [[-12.2,51.6],[-9.9,51.6],[-9.9,67.8],[-10,73.7],[-11.5,73.7]],
 ] as Point[][],
 paths:[
  [[-7,67.2],[-4.9,72],[-4.8,79.2],[-5,89.3],[-4.2,96.9],[-3.2,100],[2.8,102.8],[10.6,103.2],[16.1,98.5],[19.2,93.3],[20.2,87],[18.9,81],[15.5,78.8],[5.5,78.6],[-4.9,79.4]],
  [[17,79],[21.9,80.2],[24,84.1],[24.3,88.7]],[[10.5,103.4],[11.3,107.7],[15.9,112]],[[-11.5,80],[-4.9,79.4]],
 ] as Point[][],
 pond:[[-.5,85.5],[6.3,84.9],[10.3,83.1],[15.2,84.7],[14.4,89.4],[12.8,94.3],[10.4,98.7],[6.9,99.2],[2.8,97.4],[.3,93.9],[.4,89.2]] as Point[],
 decks:[[[1.6,80.2],[5.7,80.2],[6,85.2],[2,85.4]],[[-3.7,82.9],[.5,82.3],[-1,85.2]]] as Point[][],
 /** The rose bed in its square frame. */
 roses:[[5.9,30.9],[11.6,30.9],[11.2,36.4],[5.6,36.2]] as Point[],
 /** Grass left long and gone pale. */
 pale:[
  [[-1.2,58.4],[8.5,52.3],[16.7,41.1],[25.3,36.8],[29,39.2],[28.6,53.9],[32.5,66.6],[27.8,70.6],[13.5,63.5],[-.5,63]],
  [[-23.6,132.3],[-16.3,119.6],[-.7,120.3],[13.4,126.7],[15.8,121.7],[28.7,120.5],[36.3,109.3],[42.4,108.4],[37.5,132.4],[34,145.3],[27.8,150.1],[16.6,142.5],[2.9,133.7],[-10.9,124.2],[-19.9,136.4]],
 ] as Point[][],
 /** Paths mown round the long grass. */
 mown:[[[-37,88],[-32.5,101],[-34,117.2],[-35,132.7],[-34,145.8],[-29,154]],[[-3.5,39.5],[-3.6,48],[-5.2,56],[-6.5,66]],[[30,74.5],[38,79],[40.5,95],[40,104]]] as Point[][],
 /** [x, z, height, crown radius, tint]: two dark-red broadleaves by the lane, a red maple by the round lawn, small trees. */
 trees:[[-38.5,106,15,6.3,'red'],[-41,115.5,14,4.6,'red'],[22.1,91.8,4,1.7,'red'],[7.1,77.4,4,1.7,'red'],[29.2,103.5,6,2.6,'green'],[17.6,153.9,5,2.6,'green']] as [number,number,number,number,'red'|'green'][],
 /** Planting that runs on along a path or a wall, a shrub every 1.6 m. */
 borders:[[[-5.6,102.2],[-.8,104.8],[6.3,106.4],[9,109.4],[14.6,114.4],[19.6,115.2],[24.6,112.2],[27.8,107.2]],[[8.6,75.5],[14.6,76.2],[20.6,77.2],[24.6,79.6]],[[-22.4,47.8],[-13.2,48.4]],[[-9,71.4],[-8.6,78]]] as Point[][],
 /** [x, z, crown radius, height]. */
 shrubs:[[-22,47.4,1.2,1.8],[-19.4,47.6,1.1,1.6],[-15.6,47.4,1.4,2],[-13.4,49,1.2,1.6],[-7.4,51.6,1.3,1.2],[-6.9,54,1.2,1.1],[-8.3,74.6,1.4,1.6],[-8,70.6,1.2,1.4],[-2,73.4,1.5,1.7],[1.6,74.6,1.4,1.5],
  [11.5,75.9,1.1,1.4],[14.2,76.2,1.1,1.3],[17,76.6,1.1,1.4],[20.6,77.4,1.1,1.5],[23.6,79.4,1.1,1.4],[26.6,89.6,1.4,2.2],[27.6,96.6,1.3,1.9],[27.6,107.6,1.4,2],[24.6,112,1.4,1.9],[19.6,115,1.9,2.6],[15,114,1.5,2],[9,109,1.6,2],[6.3,106,1.4,1.7],[2.6,105.6,1.3,1.6],[-.8,104.6,1.3,1.6],[-5.6,101.9,1.3,1.6],[-8.4,82.6,1.1,1.4]] as [number,number,number,number][],
} as const;

/** The dormers: front's middle at the wall, which way it looks, width. */
const DORMERS:[number,number,number,number,number][]=[[-35.2,33.7,-1,0,2],[-35.4,38.5,-1,0,2],[-35.6,43.6,-1,0,2],[-25.7,41.4,1,0,1.8],[-25.9,44.8,1,0,1.8],
 [-22,56.6,-1,0,2],[-22.2,61.3,-1,0,2],[-12.5,57.5,1,0,1.7],[-12.7,61.5,1,0,1.7],[-27,67.2,0,-1,1.8],[-24,67.3,0,-1,1.6],[-33.9,73.9,-1,0,1.8]];
/** Solar panels and roof glazing, as rectangles in plan: x from–to, z from–to. */
const PANELS:[number,number,number,number][]=[[-22.9,-16.6,34.9,38.4],[-16.3,-10.2,35,38.6],[-30.1,-26.3,46.2,49.4]],GLAZING:[number,number,number,number][]=[[-18.6,-17.8,64.8,67.1],[-17.2,-16.4,64.8,67.1],[-18.2,-17.2,53.9,54.9],[-29.7,-28.9,79.9,82.4]];
/** [x, z, width, depth, top]. */
const CHIMNEYS:[number,number,number,number,number][]=[[-25.1,76.2,1.5,1.9,11],[-18.5,76.8,1.5,2.1,11]];

type P3=[number,number,number];
const VERGE=.7,SLAB=.2;
const ringOf=(flat:readonly number[]):P3[]=>Array.from({length:flat.length/3},(_,i)=>[flat[i*3],flat[i*3+1],flat[i*3+2]]);
const mine=()=>NEIGHBORS.buildings.filter(b=>b.lot===27);
const footprints=()=>mine().map(b=>Array.from({length:b.footprint.length/2},(_,i):Point=>[b.footprint[i*2],b.footprint[i*2+1]]));
/** Each roof slope: its outline without the survey's slivers, and its height at a place. */
function slopes(){
 return mine().flatMap(b=>b.roofs.map(r=>{
  const ring=ringOf(r).filter((p,i,all)=>{const q=all[(i+all.length-1)%all.length];return Math.hypot(p[0]-q[0],p[2]-q[2])>.4;});
  const n=new T.Vector3(),c=new T.Vector3();
  ring.forEach((p,i)=>{const q=ring[(i+1)%ring.length];n.x+=(p[1]-q[1])*(p[2]+q[2]);n.y+=(p[2]-q[2])*(p[0]+q[0]);n.z+=(p[0]-q[0])*(p[1]+q[1]);c.add(new T.Vector3(...p));});
  c.divideScalar(ring.length);
  return {ring,area:Math.abs(n.y)/2,at:(x:number,z:number)=>c.y-(n.x*(x-c.x)+n.z*(z-c.z))/n.y,pitch:Math.hypot(n.x,n.z)/Math.abs(n.y)};
 })).filter(s=>s.ring.length>2&&s.area>1);
}
type Slope=ReturnType<typeof slopes>[number];
const holds=(s:Slope,x:number,z:number)=>outlineDistance(x,z,s.ring.map(p=>[p[0],p[2]]))<.05;
/** The slope whose roof lies on top at a place. */
const topSlope=(all:Slope[],x:number,z:number)=>all.filter(s=>holds(s,x,z)).sort((a,b)=>b.at(x,z)-a.at(x,z))[0];

const quad=(out:number[],a:P3,b:P3,c:P3,d:P3)=>out.push(...a,...b,...c,...a,...c,...d);
/** A slope as a slab, carried past the walls by VERGE where nothing adjoins it. */
function slab(s:Slope,houses:Point[][],out:number[]){
 const {ring}=s,k=ring.length,signed=ring.reduce((t,p,i)=>{const q=ring[(i+1)%k];return t+p[0]*q[2]-q[0]*p[2];},0)>0?1:-1;
 const edges=ring.map((p,i)=>{const q=ring[(i+1)%k],l=Math.hypot(q[0]-p[0],q[2]-p[2]),nx=(q[2]-p[2])/l*signed,nz=-(q[0]-p[0])/l*signed,mx=(p[0]+q[0])/2+nx*.4,mz=(p[2]+q[2])/2+nz*.4;
  return {nx,nz,out:houses.some(h=>outlineDistance(mx,mz,h)<0)?0:VERGE};});
 const wide=ring.map((p,i):P3=>{const a=edges[(i+k-1)%k],b=edges[i],det=a.nx*b.nz-a.nz*b.nx;let dx:number,dz:number;
  if(Math.abs(det)<.25){const e=a.out>b.out?a:b;dx=e.nx*e.out;dz=e.nz*e.out;}else{dx=(a.out*b.nz-b.out*a.nz)/det;dz=(b.out*a.nx-a.out*b.nx)/det;}
  const far=Math.hypot(dx,dz),cap=Math.min(1,1.6/(far||1)),x=p[0]+dx*cap,z=p[2]+dz*cap;return [x,s.at(x,z)+.04,z];});
 const under=wide.map(([x,y,z]):P3=>[x,y-SLAB,z]),flat=wide.map(([x,,z])=>new T.Vector2(x,z));
 for(const [a,b,c] of T.ShapeUtils.triangulateShape(flat,[])){
  const up=(flat[b].x-flat[a].x)*(flat[c].y-flat[a].y)-(flat[c].x-flat[a].x)*(flat[b].y-flat[a].y)<0,[p,q]=up?[b,c]:[c,b];
  out.push(...wide[a],...wide[p],...wide[q],...under[a],...under[q],...under[p]);
 }
 for(let i=0;i<k;i++){const j=(i+1)%k;if(signed>0)quad(out,wide[j],wide[i],under[i],under[j]);else quad(out,wide[i],wide[j],under[j],under[i]);}
}
const surface=(positions:number[])=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.computeVertexNormals();return g;};
/** An outline laid flat at height y. */
const flatShape=(points:readonly Point[],y:number)=>{const g=new T.ShapeGeometry(new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)))).rotateX(-Math.PI/2).translate(0,y,0);g.deleteAttribute('uv');return g.toNonIndexed();};
/** A line of points rounded into a curve. */
const curve=(points:readonly Point[],closed:boolean,each=.8)=>{const c=new T.CatmullRomCurve3(points.map(([x,z])=>new T.Vector3(x,0,z)),closed,'centripetal');return c.getSpacedPoints(Math.ceil(c.getLength()/each)).slice(0,closed?-1:undefined).map((p):Point=>[p.x,p.z]);};
function ribbon(points:readonly Point[],width:number,y:number){
 const line=curve(points,false),out:number[]=[],side=line.map((_,i)=>{const a=line[Math.max(0,i-1)],b=line[Math.min(line.length-1,i+1)],l=Math.hypot(b[0]-a[0],b[1]-a[1]);return [-(b[1]-a[1])/l*width/2,(b[0]-a[0])/l*width/2];});
 for(let i=1;i<line.length;i++){const [a,b]=[line[i-1],line[i]],[s,t]=[side[i-1],side[i]];quad(out,[a[0]+s[0],y,a[1]+s[1]],[b[0]+t[0],y,b[1]+t[1]],[b[0]-t[0],y,b[1]-t[1]],[a[0]-s[0],y,a[1]-s[1]]);}
 return surface(out);
}

const adder=(group:T.Group)=>(name:string,geometry:T.BufferGeometry,material:T.Material,casts=true)=>{const m=new T.Mesh(geometry,material);m.name=name;m.castShadow=casts;m.receiveShadow=true;group.add(m);return m;};
/** `over`: which of the ground's skins lies on top, for the depth test; they are millimetres apart. */
const paint=(color:string,roughness=.9,photo?:string,over=0)=>{const m=new T.MeshStandardMaterial({color,roughness,...(over?{polygonOffset:true,polygonOffsetFactor:-2*over,polygonOffsetUnits:-4*over}:{})});if(photo)m.userData.photo=photo;return m;};
const merge=(list:T.BufferGeometry[])=>{const g=mergeGeometries(list)!;list.forEach(x=>x.dispose());return g;};
/** No. 27's houses and garage, standing on the setting's level ground (`base`). The menu's neighbors switch shows them. */
export function neighborLotHouses(base=-.035){
 const group=new T.Group(),mesh=adder(group),all=slopes(),houses=footprints();group.name='neighbor-lot-houses';
 const white=paint('#f0eee8'),cream=paint('#e6dcc8'),slate=paint('#4d5453',.8,'roof'),glass=paint('#1b232b',.32),frame=paint('#8e9ba3',.7);
 const walls:{white:number[];cream:number[]}={white:[],cream:[]},roofs:number[]=[],panes:number[]=[];
 for(const b of mine())for(const ring of b.walls)triangulate(ring,b.height>8?walls.cream:walls.white);
 for(const s of all)slab(s,houses,roofs);
 // A dormer: a pane between two cheeks, under a roof that runs back nearly level into the slope.
 for(const [x,z,dx,dz,w] of DORMERS){
  const s=topSlope(all,x-dx*.8,z-dz*.8);if(!s)continue;
  const rise=1.25,fall=.12,back=rise/(s.pitch-fall),foot=s.at(x,z),sx=-dz*w/2,sz=dx*w/2;
  const at=(side:number,behind:number,y:number):P3=>[x+sx*side-dx*behind,y,z+sz*side-dz*behind],top=foot+rise,far=top+fall*back;
  quad(walls.white,at(1,0,foot),at(-1,0,foot),at(-1,0,top),at(1,0,top));
  walls.white.push(...at(-1,0,foot),...at(-1,back,far),...at(-1,0,top),...at(1,0,foot),...at(1,0,top),...at(1,back,far));
  const o=1+.3/w,lid=[at(o,-.25,top+.06),at(-o,-.25,top+.06),at(-o,back,far+.06),at(o,back,far+.06)] as const,below=lid.map(([a,b,c]):P3=>[a,b-.12,c]);
  quad(roofs,...lid);quad(roofs,below[3],below[2],below[1],below[0]);for(let i=0;i<4;i++){const j=(i+1)%4;quad(roofs,lid[j],lid[i],below[i],below[j]);}
  const inset=1-.36/w;quad(panes,at(inset,-.02,foot+.25),at(-inset,-.02,foot+.25),at(-inset,-.02,top-.15),at(inset,-.02,top-.15));
 }
 for(const [x0,x1,z0,z1] of [...PANELS,...GLAZING]){const s=topSlope(all,(x0+x1)/2,(z0+z1)/2);if(!s)continue;const p=(x:number,z:number):P3=>[x,s.at(x,z)+.13,z];quad(panes,p(x0,z0),p(x0,z1),p(x1,z1),p(x1,z0));}
 const stood=(p:number[])=>surface(p).translate(0,base,0);
 const chimneys=CHIMNEYS.map(([x,z,w,d,top])=>{const g=new T.BoxGeometry(w,top-6,d).translate(x,3+top/2,z);g.deleteAttribute('uv');return g.toNonIndexed().translate(0,base,0);});
 mesh('neighbor-lot-white-walls',merge([stood(walls.white),...chimneys]),white);mesh('neighbor-lot-cream-walls',stood(walls.cream),cream);
 mesh('neighbor-lot-roofs',stood(roofs),slate);mesh('neighbor-lot-roof-glass',stood(panes),glass,false);
 // The garage's two white doors in grey frames, on its east gable.
 {const a:Point=[-10.05,28.89],b:Point=[-10.43,39.04],len=Math.hypot(b[0]-a[0],b[1]-a[1]),turn=-Math.atan2(b[1]-a[1],b[0]-a[0]),box=(from:number,to:number,h:number,thick:number)=>{const g=new T.BoxGeometry(to-from,h,thick).translate((from+to)/2,h/2,0).rotateY(turn).translate(a[0],base,a[1]);return g;};
  const spans=[[1,4.85],[5.3,9.15]].map(([p,q])=>[p*len/10.15,q*len/10.15]);
  mesh('neighbor-garage-frames',merge(spans.map(([p,q])=>box(p,q,2.55,.08))),frame);mesh('neighbor-garage-doors',merge(spans.map(([p,q])=>box(p+.12,q-.12,2.42,.14))),white);}
 return group;
}

/** No. 27's court, garden and trees, always there, on the setting's level ground (`base`). */
export function neighborLot(foliage:FoliageMaterials,base=-.035){
 const group=new T.Group(),mesh=adder(group),lot=NEIGHBOR_LOT;group.name='neighbor-lot';
 // The ground: mown lawn, long grass and the paler sheets where it has gone to seed, one skin over the setting's level ground.
 const grass=new T.MeshPhysicalMaterial({color:'#a0b18d',roughness:1,specularIntensity:GRASS_SHEEN,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});grass.userData.photo='lawn';
 {const step=1.25,position:number[]=[],color:number[]=[],shade=(x:number,z:number):P3=>{
   const edge=-outlineDistance(x,z,lot.outline),pale=Math.max(...lot.pale.map(p=>T.MathUtils.smoothstep(-outlineDistance(x,z,p)+3*(drift(x/3,z/3)-.5),-1.5,2.5)))*(.45+.55*drift(x/2.2+7,z/2.2));
   const near=Math.min(...lot.mown.map(line=>lineDistance(x,z,line))),mown=1-T.MathUtils.smoothstep(near,1.2,2.6),garden=T.MathUtils.smoothstep(z,0,1)*(x<-9&&z>78&&z<98?1:0);
   const long=(1-mown)*(1-garden),c=[1,1,1];
   for(const [i,l] of [.56,.72,.54].entries())c[i]=T.MathUtils.lerp(T.MathUtils.lerp(1.16,1.1*l,long),[1.5,1.32,1.45][i],pale*long);
   const fade=T.MathUtils.smoothstep(edge,0,1.5);return c.map(v=>T.MathUtils.lerp(1,v,fade)) as P3;};
  const cache=new Map<string,P3>(),tone=(x:number,z:number)=>{const key=x+','+z;let v=cache.get(key);if(!v)cache.set(key,v=shade(x,z));return v;};
  for(let x=-45;x<53;x+=step)for(let z=21;z<161;z+=step){
   const corners:Point[]=[[x,z],[x,z+step],[x+step,z+step],[x+step,z]];
   if(corners.some(p=>outlineDistance(p[0],p[1],lot.outline)>0||outlineDistance(p[0],p[1],plotOutline)<.1||fromLane(p)<ROAD_WIDTH/2+.5))continue;
   for(const i of [0,1,2,0,2,3]){position.push(corners[i][0],base+.012,corners[i][1]);color.push(...tone(...corners[i]));}
  }
  const g=surface(position);g.setAttribute('color',new T.Float32BufferAttribute(color,3));mesh('neighbor-lot-grass',g,grass,false);}
 const PAVED=base+.03;
 mesh('neighbor-forecourt',merge([lot.forecourt,...lot.gravel].map(p=>flatShape(p,PAVED))),paint('#a89f91',.95,undefined,2),false);
 mesh('neighbor-paving',merge(lot.paving.map(p=>flatShape(p,PAVED+.01))),paint('#d2cabb',.85,'stone',3),false);
 mesh('neighbor-garden-paths',merge(lot.paths.map(p=>ribbon(p,1.15,PAVED))),paint('#b3a998',.95,undefined,2),false);
 mesh('neighbor-pond-deck',merge(lot.decks.map(p=>{const g=new T.ExtrudeGeometry(new T.Shape(p.map(([x,z])=>new T.Vector2(x,-z))),{depth:.12,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,base+.03,0);g.deleteAttribute('uv');return g;})),paint('#a5835f',.85,'deck'));
 // The pond: dark water in a planted bank, pale boulders round it.
 const shore=curve(lot.pond,true),middle=shore.reduce((t,p)=>[t[0]+p[0]/shore.length,t[1]+p[1]/shore.length],[0,0]),grown=(by:number)=>shore.map(([x,z]):Point=>{const l=Math.hypot(x-middle[0],z-middle[1]);return [x+(x-middle[0])/l*by,z+(z-middle[1])/l*by];});
 mesh('neighbor-pond-bank',flatShape(grown(2),base+.02),paint('#4c5433',1,undefined,1.5),false);mesh('neighbor-pond',flatShape(shore,base+.035),paint('#12302f',.08,undefined,3),false);
 const rand=random(27027),stones:T.BufferGeometry[]=[];
 grown(.35).forEach(([x,z],i)=>{if(lot.decks.some(d=>outlineDistance(x,z,d)<.5)||i%2&&rand()<.55)return;const r=.35+rand()*.4,g=new T.IcosahedronGeometry(r,1).scale(1,.55,.8).rotateY(rand()*6).translate(x+(rand()-.5)*.5,base+.05,z+(rand()-.5)*.5);g.deleteAttribute('uv');stones.push(g);});
 mesh('neighbor-pond-stones',merge(stones),paint('#a9a69b',.95));
 // The rose bed.
 mesh('neighbor-rose-bed',flatShape(lot.roses,PAVED),paint('#4a3a2c',1,undefined,2),false);

 // Planting.
 const beds=[...lot.shrubs];for(const line of lot.borders)for(const [x,z] of curve(line,false,1.6))beds.push([x+(rand()-.5)*.8,z+(rand()-.5)*.8,.8+rand()*.7,.9+rand()*1.3]);for(let i=0;i<9;i++){const u=(i%3+.5)/3,v=(Math.floor(i/3)+.5)/3;beds.push([5.9+5.4*u,31+5.2*v,.6,.8]);}
 group.add(shrubs(beds,foliage,27043,'neighbor-lot-shrubs'));
 const specs:TreeSpec[]=lot.trees.map(([x,z,height,r,tint],i)=>({x,z,r,height,seed:27101+i*577,kind:r<3?'maple':'broadleaf',far:Math.hypot(x,z)>60,base,tint:tint==='red'?[.5,.27,.38]:undefined}));
 group.add(buildTrees(specs,foliage,'neighbor-lot-trees'));
 const run=(points:readonly Point[],width:number,height:number,name:string)=>{const h=buildHedge(points.slice(1).map((b,i)=>[{x:points[i][0],y:points[i][1]},{x:b[0],y:b[1]}] as [T.Vector2Like,T.Vector2Like]),{width,height,inset:0},foliage);h.name=name;group.add(h);};
 run([[-3.7,69.9],[6.9,70.6]],.9,1.5,'neighbor-garden-hedge');
 const along=(m:number)=>streetPoint(m,3.1),byLane:Point[]=[];for(let m=0;m<140;m+=1){const p=along(m);if(p[1]>61&&p[1]<98)byLane.push(p);}
 run(byLane.filter((_,i)=>i%6===0),1,1.8,'neighbor-lot-lane-hedge');
 for(let i=1;i<lot.fieldSide.length;i++){const a=lot.fieldSide[i-1],b=lot.fieldSide[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]);group.add(wireFence([0,l],m=>[a[0]+(b[0]-a[0])*m/l,a[1]+(b[1]-a[1])*m/l],'neighbor-field-fence',.3));}
 return group;
}
/** Metres from (x,z) to a line of points. */
function lineDistance(x:number,z:number,line:readonly Point[]){
 let best=Infinity;for(let i=1;i<line.length;i++){const [ax,az]=line[i-1],ex=line[i][0]-ax,ez=line[i][1]-az,t=T.MathUtils.clamp(((x-ax)*ex+(z-az)*ez)/(ex*ex+ez*ez),0,1);best=Math.min(best,Math.hypot(x-ax-ex*t,z-az-ez*t));}
 return best;
}
