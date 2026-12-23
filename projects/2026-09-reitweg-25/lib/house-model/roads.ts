import * as T from 'three';
import {asphaltRoad,gravel,ribbon} from './lanes';
import {builder} from './bernried';
import {drawnIn} from './far-banks';
import {COUNTRY_EDGE} from './site-data';
import data from './country-roads.json';

/** The roads and the railway round Bernried (scripts/panorama/11-roads.py), beyond what the garden's setting (lanes.ts) and
 * Bernrieder Park (park.ts) lay themselves: every street and track within 1355 m, the bridge that takes the road to
 * Seeshaupt over the Kochelseebahn, the line itself with Bernried's platform, and to 5 km the through roads and railways.
 * What is mapped, estimated and assumed: notes/far-shore.md. */
type Ground=(x:number,z:number)=>number;
/** Width, then x, z and height along each. */
type Lines=readonly number[][];
const {rail:RAIL,paved:PAVED,gravel:TRACKS,bridges:BRIDGES}=data as {rail:number[][];paved:number[][];gravel:number[][];bridges:number[][]},FAR_ROADS=data.farPaved as number[][],FAR_RAIL=data.farRail as number[][];
const flat=(lines:Lines)=>lines.map(([w,...l])=>[w,...l.filter((_,i)=>i%3!==2)]);
/** How far the land is made up level with a road, and with the railway, from its edge, and over what stretch it eases back (m). */
const MADE={road:[12,22],rail:[20,26]} as const;

/** How much more the railway's height counts than a road's where both are near: ramps stop short of the track under them. */
const FIRST=40;

/** A stretch between two corners: ends, their heights, half its width, and whether it is the railway's, on a bridge, or far off. */
type Piece={ax:number;az:number;bx:number;bz:number;ay:number;by:number;half:number;rail:boolean;bridge:boolean;far:boolean};
const nearest=(p:Piece,x:number,z:number):[number,number]=>{const dx=p.bx-p.ax,dz=p.bz-p.az,t=Math.max(0,Math.min(1,((x-p.ax)*dx+(z-p.az)*dz)/(dx*dx+dz*dz||1)));return [Math.hypot(x-p.ax-t*dx,z-p.az-t*dz),p.ay+(p.by-p.ay)*t];};
const pieces=(lines:Lines,rail:boolean,bridge=false)=>lines.flatMap(([w,...l])=>Array.from({length:l.length/3-1},(_,i):Piece=>({ax:l[i*3],az:l[i*3+1],ay:l[i*3+2],bx:l[i*3+3],bz:l[i*3+4],by:l[i*3+5],half:w/2,rail,bridge,far:false})));
const farPieces=(lines:Lines,rail:boolean)=>lines.flatMap(([w,...l])=>Array.from({length:l.length/2-1},(_,i):Piece=>({ax:l[i*2],az:l[i*2+1],ay:0,bx:l[i*2+2],bz:l[i*2+3],by:0,half:w/2,rail,bridge:false,far:true})));
const spans=pieces(BRIDGES,false,true),line=pieces(RAIL,true);
/** The platform's edge. */
const EDGE=farPieces([[3,...data.platform]],false);
const spanned=(p:Piece)=>spans.some(s=>nearest(s,(p.ax+p.bx)/2,(p.az+p.bz)/2)[0]<1);
/** Every stretch by the 60 m squares it comes within `ROUND` metres of. */
const SQUARE=60,ROUND=48,squares=new Map<string,Piece[]>();
for(const p of [...line,...pieces(PAVED,false).map(p=>({...p,bridge:spanned(p)})),...pieces(TRACKS,false),...farPieces(FAR_ROADS,false),...farPieces(FAR_RAIL,true),...EDGE]){
 const r=p.far?10:ROUND,c=(v:number)=>Math.floor(v/SQUARE);
 for(let i=c(Math.min(p.ax,p.bx)-r);i<=c(Math.max(p.ax,p.bx)+r);i++)for(let j=c(Math.min(p.az,p.bz)-r);j<=c(Math.max(p.az,p.bz)+r);j++){
  if(nearest(p,(i+.5)*SQUARE,(j+.5)*SQUARE)[0]>r+SQUARE*.71)continue;const k=`${i},${j}`;(squares.get(k)??squares.set(k,[]).get(k)!).push(p);}
}
const round=(x:number,z:number)=>squares.get(`${Math.floor(x/SQUARE)},${Math.floor(z/SQUARE)}`)??[];
/** Whether a point lies on a road or by it, or within reach of a train, where no tree stands. */
export const onRoad=(x:number,z:number)=>round(x,z).some(p=>nearest(p,x,z)[0]<p.half+(p.rail?3.5:1.8));
/** The land made up or cut to the roads and the railway: the elevation model holds the treetops beside them. */
export function roadLand(x:number,z:number,height:number){
 const out=T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(z)),COUNTRY_EDGE,COUNTRY_EDGE+40);if(!out)return height;
 let most=0,sum=0,all=0;
 for(const p of round(x,z)){
  if(p.far||p.bridge)continue;const [level,ease]=p.rail?MADE.rail:MADE.road,[d,y]=nearest(p,x,z),w=1-T.MathUtils.smoothstep(d-p.half,level,level+ease);
  if(w>0){const share=w*(p.rail?FIRST:1)/(1+d*d);most=Math.max(most,w);sum+=share*y;all+=share;}
 }
 return most?T.MathUtils.lerp(height,sum/all,most*out):height;
}
const along=(list:Piece[],x:number,z:number)=>{let best=Infinity,y=0;for(const p of list){const [d,h]=nearest(p,x,z);if(d<best){best=d;y=h;}}return [best,y] as const;};

/** Whether a point lies at a bridge, which the survey of the buildings holds as a low flat roof. */
export const atBridge=(x:number,z:number)=>along(spans,x,z)[0]<6;

/** The track's profile across: from the ballast's foot, sunk in the ground, over its shoulders (m from the middle, m up). */
const BED=[[-2.7,-.3],[-1.7,.5],[1.7,.5],[2.7,-.3]],GAUGE=.7535,RAIL_TOP=.76;
/** Points along the lines `each` metres apart, with the way each heads. */
function posts(lines:Lines,each:number){
 return flat(lines).map(([,...l])=>{
  const out:[number,number][]=[];for(let i=0;i+3<l.length;i+=2){const n=Math.max(1,Math.round(Math.hypot(l[i+2]-l[i],l[i+3]-l[i+1])/each));for(let k=i?1:0;k<=n;k++)out.push([l[i]+(l[i+2]-l[i])*k/n,l[i+1]+(l[i+3]-l[i+1])*k/n]);}
  return out.map(([x,z],i)=>{const [px,pz]=out[Math.max(0,i-1)],[qx,qz]=out[Math.min(out.length-1,i+1)],d=Math.hypot(qx-px,qz-pz)||1;return {x,z,ux:(qx-px)/d,uz:(qz-pz)/d};});
 });
}
/** A shape across, drawn along the lines, its corners `shape` (m to the right, m up) joined in turn. */
function drawn(lines:Lines,shape:readonly number[][],height:Ground){
 const position:number[]=[],uv:number[]=[],index:number[]=[],m=shape.length;
 for(const run of posts(lines,5)){
  const first=position.length/3;let gone=0;
  run.forEach(({x,z,ux,uz},i)=>{if(i)gone+=Math.hypot(x-run[i-1].x,z-run[i-1].z);const y=height(x,z);for(const [a,h] of shape){position.push(x-uz*a,y+h,z+ux*a);uv.push(gone,a);}});
  for(let i=0;i<run.length-1;i++)for(let k=0;k<m-1;k++){const a=first+i*m+k;index.push(a,a+m,a+1,a+1,a+m,a+m+1);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
}
/** Ballast with sleepers every 0.6 m, 2.6 m long. */
function ballast(){
 const w=32,h=64,pixels=new Uint8Array(w*h*4);
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){const a=(j+.5)/h*8-4,sleeper=Math.abs(a)<1.3&&i<14,v=(sleeper?150:112)+((i*37+j*91)%23);pixels.set([v,v*.96,v*.9,255],(j*w+i)*4);}
 const map=new T.DataTexture(pixels,w,h);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.repeat.set(1/.6,1/8);map.offset.set(0,.5);map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.anisotropy=8;map.needsUpdate=true;return map;
}
/** The ramps up to the bridges: the road's own heights on its last `RAMP` metres, where the land's posts, 15 m apart, are too few to carry it. */
const RAMP=60,RAMPS=PAVED.filter(l=>pieces([l],false).some(spanned)).flatMap(l=>{
 const own=pieces([l],false),run=posts([l],4)[0].map(({x,z})=>[x,z,along(own,x,z)[1],along(spans,x,z)[0]]),on=run.map(p=>p[3]<.5);
 return [run.slice(0,on.indexOf(true)+1),run.slice(on.lastIndexOf(true))].map(r=>[l[0],...r.filter(p=>p[3]<RAMP).flatMap(p=>p.slice(0,3))]).filter(r=>r.length>6);
}),ramps=pieces(RAMPS,false);
const CONCRETE=new T.Color('#a19c91'),STEEL=new T.Color('#6f7472');
/** The bridges, the platform and the masts that carry the wire, one to every 60 m. */
function built(top:Ground){
 const b=builder();
 for(const [wide,...l] of BRIDGES){
  const run=posts([[wide,...l]],4)[0],half=wide/2+.7,y=(x:number,z:number)=>along(spans,x,z)[1];
  for(let i=0;i<run.length-1;i++){
   const p=run[i],q=run[i+1],long=Math.hypot(q.x-p.x,q.z-p.z)/2+.05;b.at((p.x+q.x)/2,(y(p.x,p.z)+y(q.x,q.z))/2,(p.z+q.z)/2,Math.atan2(q.z-p.z,q.x-p.x));
   b.box(-long,long,-.95,-.06,-half,half,CONCRETE);
   for(const s of [-1,1]){const c=s*(half-.15);b.box(-long,long,-.06,.14,c-.15,c+.15,CONCRETE);for(const h of [.6,1.05])b.box(-long,long,h,h+.06,c-.03,c+.03,STEEL);b.box(-.04,.04,.1,1.1,c-.04,c+.04,STEEL);}
  }
  // Supports either side of the track, as near it as its trains let them stand, and one at each end.
  const off=run.map(p=>along(line,p.x,p.z)[0]),under=off.indexOf(Math.min(...off));
  for(const i of new Set([0,run.length-1,off.findLastIndex((d,i)=>i<under&&d>5),off.findIndex((d,i)=>i>under&&d>5)]))if(i>=0){const p=run[i];b.at(p.x,y(p.x,p.z),p.z,Math.atan2(p.uz,p.ux));b.box(-.45,.45,-11,-.9,-half+.6,half-.6,CONCRETE);}
 }
 for(const run of posts(RAIL,5))for(let i=6;i<run.length;i+=12){
  const {x,z,ux,uz}=run[i];if(along(spans,x,z)[0]<9)continue;
  b.at(x,top(x,z),z,Math.atan2(uz,ux));b.box(-.13,.13,-1.5,7.9,-3.35,-3.09,STEEL);b.box(-.05,.05,6.9,7,-3.1,.2,STEEL);b.box(-.05,.05,6.2,6.28,-3.1,-.2,STEEL);
 }
 return b.geometry();
}
function platform(top:Ground){
 const l=data.platform,points=Array.from({length:l.length/2},(_,i)=>new T.Vector2(l[i*2],-l[i*2+1]));
 const g=new T.ExtrudeGeometry(new T.Shape(points),{depth:2.5,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,RAIL_TOP+.55-2.5,0),p=g.attributes.position;
 for(let i=0;i<p.count;i++)p.setY(i,p.getY(i)+top(p.getX(i),p.getZ(i)));g.computeVertexNormals();return g;
}
/** Everything laid and built, on the land as it is drawn: `near` within the country, `far` on the land round it. */
export function countryRoads(near:Ground,far:Ground){
 const group=new T.Group();group.name='country-roads';
 const add=(geometry:T.BufferGeometry,material:T.Material,name:string,culled=true)=>{const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.frustumCulled=culled;mesh.receiveShadow=true;Object.assign(mesh.userData,{dynamic:true,skipPhotographic:true,passable:true});group.add(mesh);};
 // Seen from hundreds of metres off, where depth is coarse: drawn well before the ground they lie on.
 const over=<M extends T.Material>(m:M,by:number)=>Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-by,polygonOffsetUnits:-4*by});
 const deck:Ground=(x,z)=>{const [d,y]=along(spans,x,z);if(d<spans[0].half+.5)return y;const [off,up]=along(ramps,x,z);return Math.max(near(x,z)+.05,off<spans[0].half+.5?up:-1e3);};
 // The track never lies below the ground beside it; its ballast reaches a metre down.
 const top:Ground=(x,z)=>Math.max(near(x,z),along(line,x,z)[1]);
 add(ribbon(flat(TRACKS),(x,z)=>near(x,z)+.02),over(gravel(),2),'country-tracks');
 const street=()=>{const m=asphaltRoad();m.color.set('#6c6c69');return m;};
 add(ribbon(flat(PAVED),deck,{even:true}),over(street(),3),'country-streets');
 add(drawn(RAMPS,[[-9.5,-4],[-3.9,-.12],[3.9,-.12],[9.5,-4]],(x,z)=>along(ramps,x,z)[1]),new T.MeshPhysicalMaterial({color:'#46562c',roughness:1,specularIntensity:0,side:T.DoubleSide}),'bridge-ramps');
 add(drawn(RAIL,BED,top),over(new T.MeshStandardMaterial({map:ballast(),roughness:1,side:T.DoubleSide}),3),'railway-bed');
 for(const side of [-1,1])add(drawn(RAIL,[[side*GAUGE-.036,.55],[side*GAUGE-.036,RAIL_TOP],[side*GAUGE+.036,RAIL_TOP],[side*GAUGE+.036,.55]],top),over(new T.MeshStandardMaterial({color:'#8c8782',roughness:.45,metalness:.6,side:T.DoubleSide}),5),'railway-rails');
 add(built(top),new T.MeshStandardMaterial({vertexColors:true,roughness:.9}),'railway-structures');
 add(platform(top),new T.MeshStandardMaterial({color:'#96928a',roughness:.95}),'railway-platform');
 // Farther land is drawn in, and its haze is its own (far-banks.ts).
 const beyond=(lines:Lines,material:T.MeshStandardMaterial,name:string)=>{over(material,4);material.fog=false;drawnIn(material);add(ribbon(lines,(x,z)=>far(x,z)+.4,{even:true,each:15}),material,name,false);};
 beyond(FAR_ROADS,street(),'far-roads');beyond(FAR_RAIL,new T.MeshStandardMaterial({color:'#6d655b',roughness:1,side:T.DoubleSide}),'far-railways');
 return group;
}
