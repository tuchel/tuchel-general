import * as T from 'three';
import {plotOutline} from './site-data';
import {drift,litAsLawn,GRASS_SHEEN} from './meadow';

type Point=readonly number[];
/** What the garden's ground is under and beside. `when` tells whether a thing stands there with these renovations. */
export type GroundFeature={/** Open soil inside this outline. */bed?:readonly Point[];/** Paving: the grass along it is trodden thin. */paving?:readonly Point[];/** A tree: trunk and crown radius. */tree?:readonly [number,number,number];/** A hedge's foot: a line and half its width. */hedge?:readonly [Point,Point,number];/** Ground under a floor: nothing grows. */floor?:readonly Point[];when?:(state:Record<string,boolean>)=>boolean};
/** The map covers the garden: its corner, its size in metres, and its points a metre. */
const MAP={x:-46,z:-22,w:104,d:56,each:8};
const W=MAP.w*MAP.each,D=MAP.d*MAP.each;
/** Where the garden's grass gives way, as a picture laid over the lawn (surface-materials.ts reads it): red, open soil;
 * green, grass trodden or shaded thin; blue, longer grass the mower does not reach. One for the page: every lawn material
 * reads the same picture, and a garden built again paints it anew. */
export const groundWear=(()=>{
 const texture=new T.DataTexture(new Uint8Array(W*D*4),W,D,T.RGBAFormat);
 texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.generateMipmaps=true;texture.anisotropy=4;texture.name='ground-wear';texture.needsUpdate=true;
 return {texture,/** Corner and size, for the shader. */area:[MAP.x,MAP.z,MAP.w,MAP.d] as const};
})();
/** The soil's colour, linear, and that of thin dry grass, for the shader. */
export const SOIL=[.105,.078,.046] as const,THIN=[.24,.25,.09] as const;

/** How little grass grows at a place, 0–1: all of it is gone on open soil, a third where it is trodden thin. */
export function bareGround(x:number,z:number){
 const data=groundWear.texture.image.data as Uint8Array,i=Math.floor((x-MAP.x)*MAP.each),j=Math.floor((z-MAP.z)*MAP.each);if(i<0||j<0||i>=W||j>=D)return 0;
 const o=(j*W+i)*4;return Math.max(data[o]/255,data[o+1]/255*.35);
}

/** Metres from (x,z) to an outline: negative inside. */
export function outlineDistance(x:number,z:number,points:readonly Point[]){
 let best=Infinity,inside=false;
 for(let i=0,j=points.length-1;i<points.length;j=i++){
  const [ax,az]=points[i],[bx,bz]=points[j],ex=bx-ax,ez=bz-az,t=Math.max(0,Math.min(1,((x-ax)*ex+(z-az)*ez)/(ex*ex+ez*ez||1)));
  best=Math.min(best,Math.hypot(x-ax-ex*t,z-az-ez*t));
  if((az>z)!==(bz>z)&&x<(bx-ax)*(z-az)/(bz-az)+ax)inside=!inside;
 }
 return inside?-best:best;
}
const smooth=T.MathUtils.smoothstep;
/** Soil, thin grass and long grass (each 0–1) that one feature leaves at (x,z). `rough` (-1 to 1) frays its edge. */
function mark(f:GroundFeature,x:number,z:number,rough:number):[number,number,number]{
 if(f.bed){const d=outlineDistance(x,z,f.bed)+.17*rough;return [1-smooth(d,-.18,.2),.35*(1-smooth(d,.05,.55)),smooth(d,-.3,-.02)*(1-smooth(d,.12,.42))];}
 if(f.paving){const d=outlineDistance(x,z,f.paving);return d<0?[0,0,0]:[.42*(1-smooth(d+.1*rough,.02,.2)),(.55+.25*rough)*(1-smooth(d+.15*rough,.05,.75)),.25*(1-smooth(d,.02,.16))];}
 if(f.tree){const [tx,tz,r]=f.tree,d=Math.hypot(x-tx,z-tz),foot=.3+.1*r;return [1-smooth(d+.16*rough,foot*.55,foot*1.35),(.7+.3*rough)*(1-smooth(d,foot,Math.max(r*.85,foot*2))),smooth(d,foot*.5,foot)*(1-smooth(d,foot*1.1,foot*1.9))];}
 if(f.hedge){const [a,b,half]=f.hedge,ex=b[0]-a[0],ez=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*ex+(z-a[1])*ez)/(ex*ex+ez*ez))),d=Math.hypot(x-a[0]-ex*t,z-a[1]-ez*t)-half+.12*rough;return [1-smooth(d,-.12,.2),.3*(1-smooth(d,.1,.6)),smooth(d,-.15,.02)*(1-smooth(d,.12,.4))];}
 return [0,0,0];
}
const reach=(f:GroundFeature)=>{
 const pts=f.bed??f.paving??f.floor??(f.hedge?[f.hedge[0],f.hedge[1]]:[[f.tree![0],f.tree![1]]]),out=f.tree?Math.max(f.tree[2],1.4):f.hedge?f.hedge[2]+1:1;
 return [Math.min(...pts.map(p=>p[0]))-out,Math.max(...pts.map(p=>p[0]))+out,Math.min(...pts.map(p=>p[1]))-out,Math.max(...pts.map(p=>p[1]))+out];
};
/** Paints the picture for `features`, and grows the longer grass along the edges it marks. */
export function buildGroundWear(features:readonly GroundFeature[]){
 const data=groundWear.texture.image.data as Uint8Array;
 // Each feature's own marks, worked out once: a renovation only adds them up again.
 const marks=features.map(f=>{
  const [x0,x1,z0,z1]=reach(f),i0=Math.max(1,Math.floor((x0-MAP.x)*MAP.each)),i1=Math.min(W-2,Math.ceil((x1-MAP.x)*MAP.each)),j0=Math.max(1,Math.floor((z0-MAP.z)*MAP.each)),j1=Math.min(D-2,Math.ceil((z1-MAP.z)*MAP.each));
  const w=Math.max(0,i1-i0+1),values=new Uint8Array(w*Math.max(0,j1-j0+1)*3);
  if(!f.floor)for(let j=j0,k=0;j<=j1;j++)for(let i=i0;i<=i1;i++,k+=3){
   const x=MAP.x+(i+.5)/MAP.each,z=MAP.z+(j+.5)/MAP.each,rough=1.3*drift(x*1.7,z*1.7)+.7*drift(x*4.3+7,z*4.3)-1;
   const v=mark(f,x,z,rough);for(let c=0;c<3;c++)values[k+c]=Math.round(255*T.MathUtils.clamp(v[c],0,1));
  }
  return {f,i0,i1,j0,j1,values};
 });
 const at=(x:number,z:number,channel:0|1|2)=>{const i=Math.floor((x-MAP.x)*MAP.each),j=Math.floor((z-MAP.z)*MAP.each);return i<0||j<0||i>=W||j>=D?0:data[(j*W+i)*4+channel]/255;};
 const paint=(state?:Record<string,boolean>)=>{
  data.fill(0);
  for(const {f,i0,i1,j0,j1,values} of marks){if(state&&f.when&&!f.when(state))continue;
   for(let j=j0,k=0;j<=j1;j++)for(let i=i0;i<=i1;i++,k+=3){const o=(j*W+i)*4;for(let c=0;c<3;c++)if(values[k+c]>data[o+c])data[o+c]=values[k+c];}}
  groundWear.texture.needsUpdate=true;
 };
 // Everything at once, to place the tufts; those of a thing that is not there are folded away below.
 paint();
 const covered=(x:number,z:number,state?:Record<string,boolean>)=>features.some(f=>(f.floor||f.paving)&&(!f.when||(!!state&&f.when(state)))&&outlineDistance(x,z,(f.floor??f.paving)!)<.03);
 // A low tuft of six blades, a metre high before it is scaled, dark at the foot.
 const position:number[]=[],normal:number[]=[],color:number[]=[],foot=new T.Color('#3d5a22'),leaf=new T.Color('#769c42');
 for(let i=0;i<6;i++){const a=i*2.4,dx=Math.cos(a),dz=Math.sin(a),lean=.22+(i%3)*.16,h=.72+((i*5)%6)*.05,w=.028,ox=dx*.1,oz=dz*.1,sx=-dz*w,sz=dx*w;
  const p=[[ox-sx,0,oz-sz],[ox+sx,0,oz+sz],[ox+dx*lean*.35+sx*.8,h*.6,oz+dz*lean*.35+sz*.8],[ox+dx*lean*.35-sx*.8,h*.6,oz+dz*lean*.35-sz*.8],[ox+dx*lean*1.4,h,oz+dz*lean*1.4]];
  for(const k of [0,1,2,0,2,3,3,2,4]){position.push(...p[k]);normal.push(0,1,0);const c=k<2?foot:leaf;color.push(c.r,c.g,c.b);}}
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
 let seed=8117;const rand=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
 const spots:{x:number;z:number;long:number}[]=[],step=.15;
 for(let gx=MAP.x;gx<MAP.x+MAP.w;gx+=step)for(let gz=MAP.z;gz<MAP.z+MAP.d;gz+=step){
  const x=gx+rand()*step,z=gz+rand()*step,roll=rand(),long=at(x,z,2);
  if(long<.12||roll>long*1.15||outlineDistance(x,z,plotOutline)>-.05||covered(x,z))continue;
  spots.push({x,z,long});
 }
 const fringe=new T.InstancedMesh(geometry,litAsLawn(new T.MeshPhysicalMaterial({color:'#ffffff',vertexColors:true,roughness:1,specularIntensity:GRASS_SHEEN,side:T.DoubleSide})),spots.length);
 fringe.name='fringe-grass';fringe.receiveShadow=true;fringe.userData.sway='grass';
 const pose=new T.Object3D(),tint=new T.Color();
 spots.forEach(({x,z,long},i)=>{pose.position.set(x,.004,z);pose.rotation.set(0,rand()*6.283,0);const h=(.09+.13*rand())*(.6+.5*long);pose.scale.set(.1+.09*rand(),h,.1+.09*rand());pose.updateMatrix();fringe.setMatrixAt(i,pose.matrix);
  const light=.82+.36*rand();fringe.setColorAt(i,tint.setRGB(light*(.95+.25*rand()),light,light*.9));});
 const whole=fringe.instanceMatrix.array.slice(),fold=new T.Matrix4().makeScale(0,0,0);let shown='';
 /** Follows the renovations: beds, trees and hedges that go take their marks with them. */
 const set=(state:Record<string,boolean>)=>{
  const key=features.map(f=>f.when?Number(f.when(state)):'').join('');if(key===shown)return;shown=key;
  paint(state);fringe.instanceMatrix.array.set(whole);
  spots.forEach(({x,z},i)=>{if(at(x,z,2)<.1||covered(x,z,state))fringe.setMatrixAt(i,fold);});fringe.instanceMatrix.needsUpdate=true;
 };
 return {fringe,set,/** Soil (0) , thin grass (1) or long grass (2) at a place, 0–1. */at};
}
