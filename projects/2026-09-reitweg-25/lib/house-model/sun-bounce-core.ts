import {visibleIndices} from './mesh-storage';
import * as T from 'three';
import {MeshBVH,SAH} from 'three-mesh-bvh';

/** Sunlight bounced indoors, traced on the processor (sun-bounce.worker.ts runs it off the page's thread).
 * Rays leave each point of the sky-light grid that has something overhead; where one lands, the surface's position,
 * facing and colour are kept. Lighting them for a sun direction then needs no more rays: the sun's view of the house is
 * drawn into a depth map, and each landing counts the share of its footprint that the sun reaches. */
export type Grid={min:[number,number,number];cell:number;nx:number;ny:number;nz:number};
export type Shaded={probes:Int32Array;light:Float32Array;direction:Float32Array;neighbours:Uint32Array;open:Uint8Array;tint?:Float32Array};
/** A smoothed bounce over the whole grid, x fastest, then z, then y: light (rgb, open) and direction (xyz, weight); with
 * the first, the colour of the surfaces each point sees (rgb, weight; createTracer). */
export type Field={light:Float32Array;direction:Float32Array;tint?:Float32Array};
/** Walls and floors reflect about 40%: light not traced further adds a geometric series of what was. */
export const REFLECTANCE=.4;
/** What the traced bounces are scaled by to stand in for the rest: 1/(1 − 0.4) after a single one. After two or more
 * the rest is extrapolated cell by cell instead (addTail), so the factor is 1. */
export const bounceGain=(bounces:number)=>bounces>1?1:1/(1-REFLECTANCE);
/** The most of its previous bounce a cell's last one may keep when the rest is extrapolated: at most three times the last. */
const TAIL=.75;
/** Adds the bounces not traced to `total`. Each cell's last bounce kept a share r of its previous one; the ones after keep
 * the same share, a geometric series: last·r/(1 − r). A white room keeps more than the house's 40%, a dark one less, and
 * the far side of a room, which the first bounce barely reached, keeps the most: there further bounces dominate. */
export function addTail(total:Field,last:Field,previous:Field){
 const lum=(f:Float32Array,i:number)=>.2126*f[i]+.7152*f[i+1]+.0722*f[i+2];
 for(let i=0;i<total.light.length;i+=4){
  const before=lum(previous.light,i);if(before<=1e-7)continue;
  const r=Math.min(TAIL,lum(last.light,i)/before),k=r/(1-r);
  for(let c=0;c<3;c++)total.light[i+c]+=k*last.light[i+c];
  for(let c=0;c<4;c++)total.direction[i+c]+=k*last.direction[i+c];
 }
}
const TAPS=8,MAP=1024;
export const SUN_DEPTH_SIZE=MAP*MAP;
const TILTED=Array.from({length:8},(_,k)=>new T.Vector3(Math.cos(k*Math.PI/4)*Math.sin(Math.PI/3),Math.cos(Math.PI/3),Math.sin(k*Math.PI/4)*Math.sin(Math.PI/3)));
// The 26 neighbours one cell away, as offsets; bit k of a point's mask says it sees neighbour k.
export const NEIGHBOURS:[number,number,number][]=[];
for(let z=-1;z<=1;z++)for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)if(x||y||z)NEIGHBOURS.push([x,y,z]);

export function createTracer(positions:Float32Array,batch:Uint16Array,albedo:Float32Array,grid:Grid,rays:number,part=0,parts=1,indices?:Uint32Array){
 const {min,cell,nx,ny,nz}=grid,count=nx*ny*nz,footprint=Math.tan(Math.acos(1-2/rays));
 const centre=(p:number,out:T.Vector3)=>{const x=p%nx,z=Math.floor(p/nx)%nz,y=Math.floor(p/(nx*nz));return out.set(min[0]+(x+.5)*cell,min[1]+(y+.5)*cell,min[2]+(z+.5)*cell);};
 let bvh:MeshBVH|undefined;
 let scratch:Float32Array|undefined;
 const corners=indices??Uint32Array.from(batch,(_,i)=>i);
 let probes=new Int32Array(0),start=new Int32Array(0),open=new Uint8Array(0),neighbours=new Uint32Array(0);
 let hit=new Float32Array(0),facing=new Int8Array(0),hitBatch=new Uint16Array(0),tint=new Float32Array(0);
 const ray=new T.Ray(),o=new T.Vector3(),d=new T.Vector3(),up=new T.Vector3(0,1,0);
 const trace=(far=Infinity)=>bvh!.raycastFirst(ray,T.DoubleSide,0,far);
 /** The light a field puts on a surface at `q` facing `n`, read as the materials read it (sun-bounce.ts): the grid
  * point 0.35 m out from the surface, its colour stronger on the side its light comes from. False outside the grid. */
 const lightAt=(field:Field,q:T.Vector3,n:T.Vector3,out:number[])=>{
  const gx=(q.x+n.x*.35-min[0])/cell-.5,gy=(q.y+n.y*.35-min[1])/cell-.5,gz=(q.z+n.z*.35-min[2])/cell-.5;
  if(gx<-.5||gy<-.5||gz<-.5||gx>nx-.5||gy>ny-.5||gz>nz-.5)return false;
  const x0=Math.floor(gx),y0=Math.floor(gy),z0=Math.floor(gz),fx=gx-x0,fy=gy-y0,fz=gz-z0;
  let r=0,g=0,b=0,dx=0,dy=0,dz=0,w=0;
  for(let k=0;k<8;k++){
   const x=Math.min(nx-1,Math.max(0,x0+(k&1))),y=Math.min(ny-1,Math.max(0,y0+(k>>1&1))),z=Math.min(nz-1,Math.max(0,z0+(k>>2&1)));
   const t=((k&1)?fx:1-fx)*((k>>1&1)?fy:1-fy)*((k>>2&1)?fz:1-fz),i=(x+z*nx+y*nx*nz)*4;
   r+=t*field.light[i];g+=t*field.light[i+1];b+=t*field.light[i+2];dx+=t*field.direction[i];dy+=t*field.direction[i+1];dz+=t*field.direction[i+2];w+=t*field.direction[i+3];
  }
  if(w<=1e-6)return false;
  const side=Math.max(0,1+2*(dx*n.x+dy*n.y+dz*n.z)/w);out[0]=r*side;out[1]=g*side;out[2]=b*side;return true;
 };
 return {
  /** Builds the tree from the shown batches and traces this worker's share of the points. */
  setVisible(visible:Uint8Array){
   // Only the index is mutable. Each worker builds a private BVH on its visible triangles.
   const selected=visibleIndices(corners,batch,visible);
   const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(positions,3));
   g.setIndex(new T.BufferAttribute(selected,1));bvh=new MeshBVH(g,{strategy:SAH});
   // Points under a roof or ceiling, excluding those just inside a floor or slab; every parts-th one is this worker's.
   // Glass is left out of the tracing (light passes it), so straight up from a point under a roof window is open sky:
   // such a point is under a roof when nearly all of eight rays tilted 60° from straight up meet one.
   // Partition before testing for roofs. Lighting is keyed by absolute probe number, so each
   // point keeps the exact same sample directions regardless of worker count.
   const chosen:number[]=[];
   for(let q=part;q<count;q+=parts){
    ray.origin.copy(centre(q,o));ray.direction.copy(up);const h=trace(12);
    if(h&&h.distance<.3&&h.face!.normal.dot(up)>0)continue;
    if(!h){let met=0;for(const t of TILTED){ray.direction.copy(t);if(trace(12))met++;}if(met<7)continue;}
    chosen.push(q);
   }
   probes=Int32Array.from(chosen);start=new Int32Array(probes.length+1);open=new Uint8Array(probes.length);neighbours=new Uint32Array(probes.length);
   hit=new Float32Array(probes.length*rays*3);facing=new Int8Array(probes.length*rays*3);hitBatch=new Uint16Array(probes.length*rays);tint=new Float32Array(probes.length*4);
   let n=0;
   probes.forEach((q,i)=>{
    start[i]=n;centre(q,o);ray.origin.copy(o);
    // A different turn of the same even spread of directions at every point, so gaps between rays do not line up.
    const u=((q*0.6180339887)%1),w=((q*0.7548776662)%1);let inside=0;
    for(let r=0;r<rays;r++){
     const y=1-2*(r+u)/rays,s=Math.sqrt(Math.max(0,1-y*y)),a=r*2.399963+6.283185*w;
     ray.direction.set(Math.cos(a)*s,y,Math.sin(a)*s);
     const h=trace();if(!h)continue;
     const nrm=h.face!.normal;if(nrm.dot(ray.direction)>0){inside++;nrm.negate();}
     hit[n*3]=h.point.x;hit[n*3+1]=h.point.y;hit[n*3+2]=h.point.z;facing[n*3]=Math.round(nrm.x*127);facing[n*3+1]=Math.round(nrm.y*127);facing[n*3+2]=Math.round(nrm.z*127);
     hitBatch[n]=batch[h.face!.a];n++;
    }
    // A point that mostly sees the backs of faces sits inside a wall or slab; smoothing fills it from its neighbours.
    open[i]=inside<rays/2?1:0;
    if(!open[i])return;
    // The average colour of the surfaces the point sees: light that keeps bouncing round a room takes it on (sky-visibility.ts).
    let r=0,g=0,b=0;for(let k=start[i];k<n;k++){const a=hitBatch[k]*3;r+=albedo[a];g+=albedo[a+1];b+=albedo[a+2];}
    if(n>start[i])tint.set([r/(n-start[i]),g/(n-start[i]),b/(n-start[i]),1],i*4);
    let mask=0;NEIGHBOURS.forEach(([x,y,z],b)=>{d.set(x,y,z).multiplyScalar(cell);const len=d.length();ray.origin.copy(o);ray.direction.copy(d).divideScalar(len);if(!trace(len))mask|=1<<b;});
    neighbours[i]=mask;
   });
   start[probes.length]=n;
  },
  /** Lights the kept landings for a sun direction; light is per unit of sunlight. */
  shade(sun:[number,number,number],shared?:Float32Array,publish?:()=>void):Shaded{
   // Only the publishing worker writes the shared map. Private workers rasterize their own.
   const triangles=shared&&!publish?undefined:bvh!.geometry.index!.array as Uint32Array;
   const s=new T.Vector3(...sun).normalize(),depth=sunDepth(positions,triangles,s,grid,shared??(scratch??=new Float32Array(SUN_DEPTH_SIZE)));
   publish?.();
   const light=new Float32Array(probes.length*4),direction=new Float32Array(probes.length*4);
   const q=new T.Vector3(),n=new T.Vector3(),t=new T.Vector3(),b=new T.Vector3(),tap=new T.Vector3(),x=new T.Vector3(1,0,0);
   probes.forEach((p,i)=>{
    centre(p,o);let r=0,g=0,bl=0,total=0;d.set(0,0,0);
    for(let k=start[i];k<start[i+1];k++){
     n.set(facing[k*3],facing[k*3+1],facing[k*3+2]).normalize();const c=n.dot(s);if(c<=0)continue;
     q.fromArray(hit,k*3);const dist=q.distanceTo(o);q.addScaledVector(n,.04);
     t.crossVectors(n,Math.abs(n.y)<.9?up:x).normalize();b.crossVectors(n,t);
     // The sun test spreads over the ray's footprint, so a sun patch counts by the share of it the ray covers.
     // Grazing sun needs more depth allowance: one texel of the map spans more depth on a steep surface.
     const radius=Math.min(dist*footprint,.8),bias=.05+.05*Math.min(8,Math.sqrt(1-c*c)/c);let seen=0;
     for(let j=0;j<TAPS;j++){const rr=radius*Math.sqrt((j+.5)/TAPS),e=j*2.399963+6.283185*(p*0.6180339887%1);tap.copy(q).addScaledVector(t,Math.cos(e)*rr).addScaledVector(b,Math.sin(e)*rr);seen+=depth.lit(tap,bias);}
     if(!seen)continue;
     const a=hitBatch[k]*3,f=c*seen/TAPS,lr=albedo[a]*f,lg=albedo[a+1]*f,lb=albedo[a+2]*f,m=.2126*lr+.7152*lg+.0722*lb;
     r+=lr;g+=lg;bl+=lb;total+=m;q.sub(o).normalize();d.addScaledVector(q,m);
    }
    light.set([r/rays,g/rays,bl/rays,open[i]],i*4);direction.set([d.x,d.y,d.z,total],i*4);
   });
   return {probes,light,direction,neighbours,open,tint:tint.slice()};
  },
  /** The next bounce: each kept landing lit by the previous bounce's field, gathered as the sun's light is. */
  bounce(field:Field):Shaded{
   const light=new Float32Array(probes.length*4),direction=new Float32Array(probes.length*4),q=new T.Vector3(),n=new T.Vector3(),irr=[0,0,0];
   probes.forEach((p,i)=>{
    centre(p,o);let r=0,g=0,bl=0,total=0;d.set(0,0,0);
    for(let k=start[i];k<start[i+1];k++){
     n.set(facing[k*3],facing[k*3+1],facing[k*3+2]).normalize();q.fromArray(hit,k*3);
     if(!lightAt(field,q,n,irr))continue;
     const a=hitBatch[k]*3,lr=albedo[a]*irr[0],lg=albedo[a+1]*irr[1],lb=albedo[a+2]*irr[2],m=.2126*lr+.7152*lg+.0722*lb;
     r+=lr;g+=lg;bl+=lb;total+=m;q.sub(o).normalize();d.addScaledVector(q,m);
    }
    light.set([r/rays,g/rays,bl/rays,open[i]],i*4);direction.set([d.x,d.y,d.z,total],i*4);
   });
   return {probes,light,direction,neighbours,open};
  },
 };
}

/** The sun's view of the house as a depth map: its nearest surface along the sun's direction, texel by texel. */
function sunDepth(p:Float32Array,indices:Uint32Array|undefined,s:T.Vector3,grid:Grid,scratch:Float32Array){
 const {min,cell,nx,ny,nz}=grid,size=[nx*cell,ny*cell,nz*cell],extent=Math.hypot(...size)/2+1;
 const c=new T.Vector3(min[0]+size[0]/2,min[1]+size[1]/2,min[2]+size[2]/2);
 const u=new T.Vector3().crossVectors(Math.abs(s.y)<.99?new T.Vector3(0,1,0):new T.Vector3(1,0,0),s).normalize(),v=new T.Vector3().crossVectors(s,u);
 const scale=MAP/(2*extent),map=indices?scratch.fill(Infinity):scratch,w=new T.Vector3();
 const project=(x:number,y:number,z:number,out:number[])=>{w.set(x-c.x,y-c.y,z-c.z);out[0]=(w.dot(u)+extent)*scale;out[1]=(w.dot(v)+extent)*scale;out[2]=-w.dot(s);};
 const A=[0,0,0],B=[0,0,0],C=[0,0,0];
 if(indices)for(let i=0;i<indices.length;i+=3){
  const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3;
  project(p[a],p[a+1],p[a+2],A);project(p[b],p[b+1],p[b+2],B);project(p[c],p[c+1],p[c+2],C);
  const area=(B[0]-A[0])*(C[1]-A[1])-(B[1]-A[1])*(C[0]-A[0]);if(Math.abs(area)<1e-9)continue;
  const x0=Math.max(0,Math.floor(Math.min(A[0],B[0],C[0]))),x1=Math.min(MAP-1,Math.ceil(Math.max(A[0],B[0],C[0])));
  const y0=Math.max(0,Math.floor(Math.min(A[1],B[1],C[1]))),y1=Math.min(MAP-1,Math.ceil(Math.max(A[1],B[1],C[1])));
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
   const px=x+.5,py=y+.5;
   const wa=((B[0]-px)*(C[1]-py)-(B[1]-py)*(C[0]-px))/area,wb=((C[0]-px)*(A[1]-py)-(C[1]-py)*(A[0]-px))/area,wc=1-wa-wb;
   if(wa<-1e-4||wb<-1e-4||wc<-1e-4)continue;
   const z=wa*A[2]+wb*B[2]+wc*C[2],k=y*MAP+x;if(z<map[k])map[k]=z;
  }
 }
 const at=[0,0,0];
 return {lit:(q:T.Vector3,bias:number)=>{project(q.x,q.y,q.z,at);const x=Math.floor(at[0]),y=Math.floor(at[1]);if(x<0||y<0||x>=MAP||y>=MAP)return 1;return at[2]<=map[y*MAP+x]+bias?1:0;}};
}

/** Averages each point with the neighbours it sees, three times, so bounced light spreads about a metre without passing
 * through walls. Points inside walls take the average of all their neighbours. */
export function smooth(parts:Shaded[],grid:Grid):Field{
 const {nx,ny,nz}=grid,count=nx*ny*nz,tinted=parts.every(s=>s.tint);
 // Light, direction and, with the first bounce, the surfaces' colour: four values a point each.
 let fields=Array.from({length:tinted?3:2},()=>new Float32Array(count*4));
 const traced=new Uint8Array(count),valid=new Uint8Array(count),mask=new Uint32Array(count);
 for(const s of parts){const from=[s.light,s.direction,...(tinted?[s.tint!]:[])];s.probes.forEach((p,i)=>{traced[p]=1;valid[p]=s.open[i];mask[p]=s.neighbours[i];from.forEach((f,k)=>fields[k].set(f.subarray(i*4,i*4+4),p*4));});}
 const weight=NEIGHBOURS.map(([x,y,z])=>Math.exp(-.5*(x*x+y*y+z*z)));
 for(let pass=0;pass<3;pass++){
  const next=fields.map(()=>new Float32Array(count*4)),nv=new Uint8Array(count);
  for(let p=0;p<count;p++){
   if(!traced[p])continue;
   const x=p%nx,z=Math.floor(p/nx)%nz,y=Math.floor(p/(nx*nz));
   let sum=0;const add=(q:number,w:number)=>{for(let f=0;f<fields.length;f++)for(let c=0;c<4;c++)next[f][p*4+c]+=w*fields[f][q*4+c];sum+=w;};
   if(valid[p])add(p,1);
   NEIGHBOURS.forEach(([dx,dy,dz],b)=>{
    const X=x+dx,Y=y+dy,Z=z+dz;if(X<0||Y<0||Z<0||X>=nx||Y>=ny||Z>=nz)return;
    const q=X+Z*nx+Y*nx*nz;if(!traced[q]||!valid[q])return;if(valid[p]&&!(mask[p]&1<<b))return;
    add(q,weight[b]);
   });
   if(sum>0){for(const f of next)for(let c=0;c<4;c++)f[p*4+c]/=sum;nv[p]=1;}
  }
  fields=next;valid.set(nv);
 }
 return {light:fields[0],direction:fields[1],...(tinted?{tint:fields[2]}:{})};
}
/** The atlases the materials read: layers side by side, x within a layer, then layer (height), across; z down. */
export function toAtlas({light,direction,tint}:Field,grid:Grid){
 const {nx,ny,nz}=grid,count=nx*ny*nz;
 // The grid is x fastest, then z, then y; the atlas puts layers (y) side by side.
 const atlasLight=new Float32Array(count*4),atlasDirection=new Float32Array(count*4),atlasTint=new Float32Array(tint?count*4:0);
 for(let p=0;p<count;p++){const x=p%nx,z=Math.floor(p/nx)%nz,y=Math.floor(p/(nx*nz)),a=(z*nx*ny+y*nx+x)*4;atlasLight.set(light.subarray(p*4,p*4+4),a);atlasDirection.set(direction.subarray(p*4,p*4+4),a);if(tint)atlasTint.set(tint.subarray(p*4,p*4+4),a);}
 return {light:atlasLight,direction:atlasDirection,tint:atlasTint};
}
export const smoothIntoAtlas=(parts:Shaded[],grid:Grid)=>toAtlas(smooth(parts,grid),grid);
