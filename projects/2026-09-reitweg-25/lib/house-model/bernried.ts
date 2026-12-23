import * as T from 'three';
import {random} from './kit';
import {pixels} from './alpine-terrain';
import {persistent} from './downloads';
import {gravel,ribbon} from './lanes';
import {triangulate} from './neighbors';
import {atBridge,onRoad,roadLand} from './roads';
import data from './bernried.json';

/** Bernried as far as `reach` metres from the house (scripts/panorama/10-bernried.py): every building's own walls and roof
 * planes from the Bavarian survey's 3D models (LoD2), the graveyard and the Grundweiher. Roof colors are read off an aerial
 * photograph where it shows them. What is surveyed, seen and guessed: notes/far-shore.md. One mesh, to be known from afar
 * and from the park, not from the doorstep. */
export const BERNRIED={reach:900,...data};
type Ground=(x:number,z:number)=>number;
type Point=[number,number];
const points=(l:readonly number[]):Point[]=>Array.from({length:l.length/2},(_,i)=>[l[i*2],l[i*2+1]]);
const inside=(x:number,z:number,ring:readonly number[])=>{let on=false;for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){const [ax,az,bx,bz]=[ring[i],ring[i+1],ring[j],ring[j+1]];if(az>z!==bz>z&&x<(bx-ax)*(z-az)/(bz-az)+ax)on=!on;}return on;};
const fromRing=(x:number,z:number,ring:readonly number[])=>{let best=Infinity;for(let i=0,j=ring.length-2;i<ring.length;j=i,i+=2){const dx=ring[i]-ring[j],dz=ring[i+1]-ring[j+1],t=Math.max(0,Math.min(1,((x-ring[j])*dx+(z-ring[j+1])*dz)/(dx*dx+dz*dz)));best=Math.min(best,Math.hypot(x-ring[j]-t*dx,z-ring[j+1]-t*dz));}return best;};


/** Outlines by 40 m squares, for `builtOn`: middle, length, width, turn. */
const squares=new Map<string,number[][]>(),SQUARE=40;
for(let i=0;i<data.rects.length;i+=5){
 const w=data.rects.slice(i,i+5).map((v,k)=>v/(k<4?10:1000)),r=w[2]/2+8;
 for(let a=Math.floor((w[0]-r)/SQUARE);a<=Math.floor((w[0]+r)/SQUARE);a++)for(let b=Math.floor((w[1]-r)/SQUARE);b<=Math.floor((w[1]+r)/SQUARE);b++){const k=`${a},${b}`;(squares.get(k)??squares.set(k,[]).get(k)!).push(w);}
}
/** Whether no tree can stand at a point: in or within `by` metres of a building, on or by a road or the railway, in the pond, or in the graveyard. */
export function builtOn(x:number,z:number,by=2.5){
 if(squares.get(`${Math.floor(x/SQUARE)},${Math.floor(z/SQUARE)}`)?.some(([mx,mz,long,wide,turn])=>{const c=Math.cos(turn),s=Math.sin(turn),dx=x-mx,dz=z-mz;return Math.abs(dx*c+dz*s)<long/2+by&&Math.abs(dz*c-dx*s)<wide/2+by;}))return true;
 return onRoad(x,z)||inside(x,z,data.pond)||data.graveyard.grounds.some(r=>inside(x,z,r));
}

/** The Grundweiher lies level: the land eases to `level` round it. */
export const POND={level:-4.6,bank:22,ease:18};
/** The survey's ground: posts every `each` metres to `half` (10-bernried.py). */
const GROUND={half:920,each:20,step:.25,low:-45,/** The garden's own ground eases into the land's over this stretch. */from:165,to:275};
let surveyed:Uint8ClampedArray|undefined;
export const groundUnderBernried=async()=>{surveyed=await pixels('/assets/alps/bernried-ground.webp');};
/** The land's height with the survey's ground in place of the elevation model's round Bernried's buildings (the model holds
 * roofs and treetops, up to 7 m of them at the monastery), made up to the roads and the railway, and level round the pond. */
export function villageLand(x:number,z:number,height:number){
 const {half,each,step,low,from,to}=GROUND,n=half*2/each+1,out=T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(z)),from,to);
 if(surveyed&&out>0&&Math.abs(x)<half&&Math.abs(z)<half){
  const u=(x+half)/each,v=(z+half)/each,i=Math.floor(u),j=Math.floor(v),l=T.MathUtils.lerp,read=(k:number)=>{const at=(a:number,b:number)=>surveyed![(b*n+a)*4+k];return l(l(at(i,j),at(i+1,j),u-i),l(at(i,j+1),at(i+1,j+1),u-i),v-j);};
  height=l(height,read(0)*step+low,read(1)/255*out);
 }
 height=roadLand(x,z,height);
 if(x>-145&&x<-10&&z>-320&&z<-120)height=T.MathUtils.lerp(POND.level,height,T.MathUtils.smoothstep(inside(x,z,data.pond)?0:fromRing(x,z,data.pond),POND.bank,POND.bank+POND.ease));
 return height;
}

/** `roof`: 0–3 clay tiles, 4–6 gray, 255 not seen. `use`: 0 house, 1 garage or shed, 2 block with long windows, 3 villa with
 * dormers, 4 church. Faces: `kind` 0 wall, 1 roof, 2 solar panels; corners are x, height over the building's ground, z. */
export type Building={roof:number;use:number;faces:{kind:number;ring:number[][]}[]};
export function buildings(file:ArrayBuffer):Building[]{
 const view=new DataView(file),out:Building[]=[];
 for(let p=0;p<view.byteLength;){
  const [roof,use,n,m]=[0,1,2,3].map(i=>view.getUint8(p+i)),corners:number[][]=[],faces:Building['faces']=[];p+=4;
  for(let i=0;i<n;i++,p+=6)corners.push([0,2,4].map(k=>view.getInt16(p+k,true)/32));
  for(let i=0;i<m;i++){const kind=view.getUint8(p),size=view.getUint8(p+1);faces.push({kind,ring:Array.from({length:size},(_,k)=>corners[view.getUint8(p+2+k)])});p+=2+size;}
  out.push({roof,use,faces});
 }
 return out;
}

const ROOFS=['#7a4a39','#663f33','#553a31','#45352f','#35363b','#545250','#85827c'].map(c=>new T.Color(c)),UNSEEN=[0,1,1,1,2,2,5];
const WALLS=['#d9d4c6','#d2ccba','#dcd8cf','#cdbf9c','#c9c4b8','#d6c9a8'].map(c=>new T.Color(c)),TIMBER=['#5e4530','#6f5438'].map(c=>new T.Color(c));
/** Gravel on flat roofs. */
const GRAVEL=new T.Color('#6a645a');
const GLASS=new T.Color('#262c31'),PANEL=new T.Color('#151b27'),TRIM=new T.Color('#b9b5ab'),SOFFIT=new T.Color('#4a3a2b'),STACK=new T.Color('#8d8378');

/** Collects flat, colored faces. */
export function builder(){
 const position:number[]=[],normal:number[]=[],color:number[]=[],a=new T.Vector3(),b=new T.Vector3(),n=new T.Vector3();
 let place:(p:number[])=>number[]=p=>p;
 /** A flat face of three or four corners, counterclockwise from outside. */
 const face=(corners:number[][],c:T.Color)=>{
  const q=corners.map(p=>place(p));n.crossVectors(a.fromArray(q[1]).sub(b.fromArray(q[0])),new T.Vector3().fromArray(q[2]).sub(b)).normalize();
  for(const i of q.length===4?[0,1,2,0,2,3]:[0,1,2]){position.push(...q[i]);normal.push(n.x,n.y,n.z);color.push(c.r*255,c.g*255,c.b*255,255);}
 };
 /** What follows stands at (x, y, z), its own x turned from +x toward +z. */
 const at=(x:number,y:number,z:number,turn:number)=>{const c=Math.cos(turn),s=Math.sin(turn);place=([u,h,v])=>[x+u*c-v*s,y+h,z+u*s+v*c];};
 const box=(x0:number,x1:number,y0:number,y1:number,z0:number,z1:number,c:T.Color,top=c)=>{
  face([[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],c);face([[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]],c);face([[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]],c);face([[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],c);face([[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]],top);
 };
 const geometry=()=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.BufferAttribute(new Uint8Array(color),4,true));return g;};
 return {face,at,box,geometry};
}
type Builder=ReturnType<typeof builder>;
/** How far walls reach below the ground, for slopes. */
const SUNK=4;
/** The normal of a ring (Newell). */
const facing=(ring:number[][])=>{const n=new T.Vector3();ring.forEach((p,i)=>{const q=ring[(i+1)%ring.length];n.x+=(p[1]-q[1])*(p[2]+q[2]);n.y+=(p[2]-q[2])*(p[0]+q[0]);n.z+=(p[0]-q[0])*(p[1]+q[1]);});return n.normalize();};
const fill=(b:Builder,ring:number[][],c:T.Color)=>{if(ring.length<5){b.face(ring,c);return;}const t:number[]=[];triangulate(ring.flat(),t);for(let i=0;i<t.length;i+=9)b.face([t.slice(i,i+3),t.slice(i+3,i+6),t.slice(i+6,i+9)],c);};
/** A wall, its windows cut into it, not laid over it, so that they hold still from afar. `window`: width, height, how far
 * apart (m), and whether one row takes the whole height. */
function wall(b:Builder,face:number[][],paint:T.Color,gable:T.Color,window?:[number,number,number,boolean?]){
 // Tops end just under the roof, so that they do not show through it.
 const base=Math.min(...face.map(p=>p[1])),ring=face.map(([x,y,z])=>[x,y>base+.3?y-.08:y,z]);
 const n=facing(ring),ex=n.z,ez=-n.x,along=ring.map(p=>p[0]*ex+p[2]*ez),foot=Math.min(...ring.map(p=>p[1])),from=Math.min(...along),to=Math.max(...along),l=to-from,down=foot<.4?-SUNK:foot;
 const end=(u:number)=>Math.max(...ring.filter((_,i)=>Math.abs(along[i]-u)<.06).map(p=>p[1])),stands=(u:number)=>ring.some((p,i)=>Math.abs(along[i]-u)<.06&&p[1]<foot+.06);
 let eave=Math.min(end(from),end(to));for(const p of ring)if(p[1]>foot+.06)eave=Math.min(eave,p[1]);
 if(Math.abs(n.y)>.2||l<.3||eave<foot+.3||!stands(from)||!stands(to)){fill(b,ring,paint);return;}
 const start=ring[along.indexOf(from)],on=(s:number,y:number)=>[start[0]+ex*s,y,start[2]+ez*s],panel=(s0:number,s1:number,y0:number,y1:number,c:T.Color)=>b.face([on(s0,y0),on(s1,y0),on(s1,y1),on(s0,y1)],c);
 const high=eave-foot,[ww,wh,apart,whole]=window??[0,0,1],across=window&&high>2.2?Math.floor((l-.7)/apart):0;
 if(!across)panel(0,l,down,eave,paint);
 else{
  const storeys=whole?1:Math.max(1,Math.round(high/2.9)),storey=high/storeys,tall=whole?high*.5:Math.min(wh,storey*.55);let low=down;
  for(let f=0;f<storeys;f++){
   const y0=foot+f*storey+(storey-tall)*.55,y1=y0+tall;panel(0,l,low,y0,paint);low=y1;let s=0;
   for(let i=0;i<across;i++){const m=l*(i+.5)/across;panel(s,m-ww/2,y0,y1,paint);panel(m-ww/2,m+ww/2,y0,y1,GLASS);s=m+ww/2;}
   panel(s,l,y0,y1,paint);
  }
  panel(0,l,low,eave,paint);
 }
 const upper=ring.map(p=>[p[0],Math.max(p[1],eave),p[2]]).filter((p,i,all)=>{const q=all[(i+all.length-1)%all.length];return Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2])>.02;});
 if(upper.length>2&&Math.max(...upper.map(p=>p[1]))>eave+.1)fill(b,upper,gable);
}
/** A roof plane with each open edge moved out by `by[i]` metres in plan, still in the plane. Edges with 0 stay in line, so
 * planes that meet at a ridge or hip still meet. */
function spread(ring:number[][],n:T.Vector3,by:number[]){
 const m=ring.length,out=ring.map((p,i)=>{const q=ring[(i+1)%m],x=-(q[2]-p[2]),z=q[0]-p[0],l=Math.hypot(x,z)||1;return [x/l,z/l];});
 return ring.map((p,i)=>{
  const h=(i+m-1)%m,[a,b]=[out[h],out[i]],[da,db]=[by[h],by[i]],det=a[0]*b[1]-a[1]*b[0];let dx,dz;
  if(Math.abs(det)>.2){dx=(da*b[1]-db*a[1])/det;dz=(a[0]*db-b[0]*da)/det;}else{const [o,d]=da>db?[a,da]:[b,db];dx=o[0]*d;dz=o[1]*d;}
  return [p[0]+dx,p[1]-(n.x*dx+n.z*dz)/n.y,p[2]+dz];
 });
}
const segment=new T.Line3(),near=new T.Vector3(),spot=new T.Vector3();
function build(b:Builder,h:Building,at:Ground,rand:()=>number){
 const pick=<V,>(l:V[])=>l[Math.floor(rand()*l.length)],roof=ROOFS[h.roof===255?pick(UNSEEN):h.roof].clone().multiplyScalar(.9+.2*rand()),timber=pick(TIMBER),boarded=rand()<.36,shed=h.use===1;
 const paint=(shed&&boarded?timber:h.use===4?WALLS[3]:pick(WALLS)).clone().multiplyScalar(.94+.1*rand()),gable=boarded&&h.use===0?timber:paint;
 const feet=h.faces.flatMap(f=>f.kind?[]:f.ring.filter(p=>p[1]<.1)),foot=(feet.length?feet:h.faces[0].ring).reduce((s,p,_,all)=>s+at(p[0],p[2])/all.length,0);
 b.at(0,foot,0,0);
 const roofs=h.faces.filter(f=>f.kind===1).map(f=>f.ring);let top:number[][]=[],peak=-1,plan=0;
 for(const f of h.faces)if(f.kind===0)wall(b,f.ring,paint,gable,shed?undefined:h.use===4?[1.5,3,4.6,true]:h.use===2?[2.4,1.6,3.5]:[1.15,1.35,3.1]);else if(f.kind===2)fill(b,f.ring,PANEL);
 for(const ring of roofs){
  const n=facing(ring);if(n.y<.05){fill(b,ring,roof);continue;}
  // Open edges: those no other plane of the roof meets.
  const open=ring.map((p,i)=>{const q=ring[(i+1)%ring.length];spot.set((p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2);
   return !roofs.some(r=>r!==ring&&r.some((c,k)=>{const d=r[(k+1)%r.length];segment.start.fromArray(c);segment.end.fromArray(d);return segment.closestPointToPoint(spot,true,near).distanceTo(spot)<.15;}));});
  const m=ring.length,edge=(l:number[][],k:number[][],c:T.Color)=>open.forEach((o,i)=>{if(o)b.face([k[i],k[(i+1)%m],l[(i+1)%m],l[i]],c);});
  if(n.y>.995){const lip=spread(ring,n,open.map(o=>o?.15:0)),inner=spread(ring,n,open.map(o=>o?-.4:0));fill(b,inner,h.roof>3&&h.roof<255?roof:GRAVEL);edge(inner,lip,TRIM);edge(lip,lip.map(([x,y,z])=>[x,y-.4,z]),TRIM);continue;}
  const over=shed||n.y>.97?.3:.8,out=spread(ring,n,open.map(o=>o?over:0)),under=out.map(([x,y,z])=>[x,y-.22,z]);
  fill(b,out,roof);fill(b,[...under].reverse(),SOFFIT);edge(out,under,SOFFIT);
  const high=Math.max(...ring.map(p=>p[1]));if(high>peak+.05){peak=high;top=ring.filter(p=>p[1]>high-.1);}
  plan+=Math.abs(ring.reduce((s,p,i)=>{const q=ring[(i+1)%m];return s+p[0]*q[2]-q[0]*p[2];},0)/2);
  // The villas' dormers: two or three to a side, by the length of its eaves.
  if(h.use===3){
   let low=0;ring.forEach((p,i)=>{const y=(k:number)=>ring[k%m][1]+ring[(k+1)%m][1];if(y(i)<y(low)-.05)low=i;});
   const [p,q]=[ring[low],ring[(low+1)%m]],l=Math.hypot(q[0]-p[0],q[2]-p[2]),slope=Math.hypot(n.x,n.z)/n.y;if(l<9)continue;
   b.at((p[0]+q[0])/2,foot+p[1],(p[2]+q[2])/2,Math.atan2(q[2]-p[2],q[0]-p[0]));
   for(const x of l>20?[-.3,0,.3]:[-.2,.2]){const y=1.3*slope;b.box(x*l-.95,x*l+.95,y-.3,y+1.6,-1.3-1.6/slope,-1.3,paint,roof);b.face([[x*l-.6,y+.3,-1.15],[x*l+.6,y+.3,-1.15],[x*l+.6,y+1.35,-1.15],[x*l-.6,y+1.35,-1.15]],GLASS);}
   b.at(0,foot,0,0);
  }
 }
 if(h.use===0&&plan>85&&top.length>1){const t=.25+.5*rand(),[p,q]=top,x=p[0]+(q[0]-p[0])*t,z=p[2]+(q[2]-p[2])*t;b.box(x-.35,x+.35,peak-1.2,peak+.8,z-.35,z+.35,STACK);}
 return foot;
}

/** The graveyard's stones in their rows, each before its bed of low planting; the clipped trees along the walk and the hedges round it. */
function graveyard(b:Builder,at:Ground,rand:()=>number){
 const {graves,rows,trees,hedges}=data.graveyard,STONE=['#55534e','#6b6860','#43423f','#7d7a71','#303135'].map(c=>new T.Color(c)),BED=['#2f4422','#3a4a26','#4d4430'].map(c=>new T.Color(c)),HEDGE=new T.Color('#26391c'),DARK=new T.Color('#1f3018');let count=0;
 graves.forEach((ring,k)=>{
  const [ax,az,bx,bz]=rows[k],turn=Math.atan2(bz-az,bx-ax),c=Math.cos(turn),s=Math.sin(turn);
  for(let v=-90;v<90;v+=2.9)for(let u=-90;u<90;u+=1.75){
   const x=ax+u*c-v*s,z=az+u*s+v*c,skip=rand()<.16,tall=.65+.4*rand(),wide=.55+.35*rand(),stone=STONE[Math.floor(rand()*STONE.length)],bed=BED[Math.floor(rand()*BED.length)];
   if(skip||!inside(x,z,ring)||fromPath(x,z)<1.6)continue;
   b.at(x,at(x,z),z,turn);b.box(-wide/2,wide/2,-.3,tall,-.09,.09,stone);b.box(-.42,.42,-.3,.16,.12,1.6,bed);count++;
  }
 });
 for(const [x,z] of points(trees[0])){b.at(x,at(x,z),z,rand()*3);const r=.95+rand()*.3;let from=.5,wide=r*.55;for(const [to,next] of [[1.4,r],[2.5,r*.85],[3.5,.05]]){for(let i=0;i<7;i++){const p=(a:number,w:number,y:number)=>[Math.cos(a)*w,y,-Math.sin(a)*w],a0=i/7*Math.PI*2,a1=(i+1)/7*Math.PI*2;b.face([p(a0,wide,from),p(a1,wide,from),p(a1,next,to),p(a0,next,to)],DARK);}from=to;wide=next;}b.box(-.1,.1,-.3,.7,-.1,.1,SOFFIT);}
 for(const line of hedges){const l=points(line);for(let i=0;i<l.length-1;i++){const [p,q]=[l[i],l[i+1]],d=Math.hypot(q[0]-p[0],q[1]-p[1]),n=Math.ceil(d/2);for(let k=0;k<n;k++){const x=p[0]+(q[0]-p[0])*(k+.5)/n,z=p[1]+(q[1]-p[1])*(k+.5)/n;b.at(x,at(x,z),z,Math.atan2(q[1]-p[1],q[0]-p[0]));b.box(-d/n/2-.2,d/n/2+.2,-1,1.25,-.5,.5,HEDGE);}}}
 return count;
}
const fromPath=(x:number,z:number)=>{let best=Infinity;for(const l of data.graveyard.paths)for(let i=0;i+3<l.length;i+=2){const dx=l[i+2]-l[i],dz=l[i+3]-l[i+1],t=Math.max(0,Math.min(1,((x-l[i])*dx+(z-l[i+1])*dz)/(dx*dx+dz*dz)));best=Math.min(best,Math.hypot(x-l[i]-t*dx,z-l[i+1]-t*dz));}return best;};

/** The buildings, the graveyard's stones and hedges and one garden pool, standing on `at`. */
export function bernriedHouses(list:Building[],at:Ground){
 const b=builder(),rand=random(8207);for(const h of list){const p=h.faces.flatMap(f=>f.ring),mid=(k:number)=>p.reduce((s,q)=>s+q[k],0)/p.length;if(!atBridge(mid(0),mid(2)))build(b,h,at,rand);}
 // The pool at the end of the flat-roofed house on Reitweg.
 const [x,z]=POOL;b.at(x,at(x,z),z,-.15);b.box(-1.7,1.7,-1,.12,-8.5,8.5,TRIM,new T.Color('#6fb4bd'));
 graveyard(b,at,rand);return b.geometry();
}
/** Buildings as meshes of one plain color each, for the neighbors across the fence, which the path tracer takes in too. */
export function inColors(list:Building[],at:Ground){
 const b=builder(),rand=random(8209);for(const h of list)build(b,h,at,rand);
 const whole=b.geometry(),{position,normal,color}=whole.attributes,by=new Map<string,number[]>(),group=new T.Group();
 for(let v=0;v<color.count;v+=3){const k=[color.getX(v),color.getY(v),color.getZ(v)].join();(by.get(k)??by.set(k,[]).get(k)!).push(v,v+1,v+2);}
 for(const [k,ids] of by){
  const g=new T.BufferGeometry();for(const [name,from] of [['position',position],['normal',normal]] as const)g.setAttribute(name,new T.Float32BufferAttribute(ids.flatMap(v=>[from.getX(v),from.getY(v),from.getZ(v)]),3));
  const [red,green,blue]=k.split(',').map(Number),mesh=new T.Mesh(g,new T.MeshStandardMaterial({color:new T.Color(red,green,blue),roughness:.92}));mesh.name='neighbor-houses';mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
 }
 return group;
}
const POOL:Point=[32.7,-231.7];
/** Downloads the village; the meshes come with its material, `plain`, the farther villages' own (far-shore.ts). */
export async function bernried(at:Ground){
 const file=await persistent(async()=>{const answer=await fetch('/assets/alps/bernried.bin');if(!answer.ok)throw new Error(`bernried.bin: ${answer.status}`);return answer.arrayBuffer();});
 return (plain:T.Material)=>{
  const houses=new T.Mesh(bernriedHouses(buildings(file),at),plain);houses.name='bernried-houses';
  const {paths,walks}=data.graveyard,walk=new T.Mesh(ribbon([...paths.map(l=>[2.6,...l]),...walks.map(l=>[1.2,...l])],at),gravel());walk.name='bernried-graveyard-walks';
  const g=new T.ShapeGeometry(new T.Shape(points(data.pond).map(([x,z])=>new T.Vector2(x,-z)))).rotateX(-Math.PI/2).translate(0,POND.level+.25,0);
  const pond=new T.Mesh(g,new T.MeshPhysicalMaterial({color:'#1b2f2c',roughness:.3,specularIntensity:.5}));pond.name='bernried-pond';pond.userData.skipSnow=true;
  return [houses,walk,pond];
 };
}
