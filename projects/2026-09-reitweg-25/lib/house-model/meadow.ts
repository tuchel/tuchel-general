import * as T from 'three';
import {random} from './kit';
import {addShaderFeature,after} from './shader-features';
import {plotOutline} from './site-data';
import {meadowClear} from './east-garden';

/** The tall meadow east of the lawn, after the owner's photographs of June: green at the foot, straw and rust in the seed
 * heads, thick enough to hide the ground, with sheets of small yellow flowers and a pale lilac one here and there.
 * `each` is the spacing of its tufts in metres; `hedge` how far it stays from the boundary where a strip along the hedge is
 * mown, `close` where it grows up to the hedge. */
export const MEADOW={each:.25,height:.82,hedge:2.3,close:1.4};
/** Its two sections, traced from the aerial photograph (north up, fitted to the hedges, the pool and the mugo pine to about
 * 2 m), world metres. One mown path about 2 m wide curves between them, from the lawn by the pine, past the round tree, to
 * the strip along the east hedge, as in the owner's photograph along it. North of the path a strip along the hedges is mown
 * as well; south of it the grass grows up to the hedges (photograph from the south-east corner). */
const SECTIONS:{hedge:number;edge:[number,number][]}[]=[
 {hedge:MEADOW.hedge,edge:[[16.9,-13],[16.2,-6.5],[15.4,-2.6],[17,-.4],[18.9,1.8],[20.8,3.3],[24.7,4],[28.1,4.4],[31.7,5.3],[35,6.5],[38.2,7],[41,6.7],[43.9,5.4],[46.4,3],[47.8,-.2],[48.5,-4.8],[48.4,-9],[33,-13]]},
 {hedge:MEADOW.close,edge:[[19.3,31],[18.6,23],[17.8,18.9],[17.9,14.7],[19.6,11.4],[23,8.6],[26.7,6.8],[30.5,6.9],[34,8.5],[37,9.7],[40,9.9],[43,8.6],[46,6.5],[49.5,5.4],[53,6.5],[52,20],[50,34],[34,34]]},
];
/** A narrower mown path branches off it through the southern section to the timber deck, past the boulder's east side
 * (aerial photograph): its middle line, and half its width. */
const DECK_PATH={half:.95,line:new T.CatmullRomCurve3([[41.4,8.8],[42,12.2],[43.7,15.4],[45.1,18],[44.9,20.6]].map(([x,z])=>new T.Vector3(x,0,z))).getPoints(24)};
/** Metres from (x,z) to the segment a–b. */
const toSegment=(x:number,z:number,a:T.Vector3,b:T.Vector3)=>{const dx=b.x-a.x,dz=b.z-a.z,t=T.MathUtils.clamp(((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz),0,1);return Math.hypot(x-a.x-dx*t,z-a.z-dz*t);};
// Rounded between the traced points, each with the box it lies in.
const sections=SECTIONS.map(({hedge,edge})=>{
 const line=new T.CatmullRomCurve3(edge.map(([x,z])=>new T.Vector3(x,0,z)),true,'centripetal').getPoints(edge.length*4).slice(0,-1);
 return {hedge,line,box:new T.Box3().setFromPoints(line)};
});
const hedges=[0,1,2].map(i=>{const [ax,az]=plotOutline[i],[bx,bz]=plotOutline[i+1],l=Math.hypot(bx-ax,bz-az);return {ax,az,nx:-(bz-az)/l,nz:(bx-ax)/l};});
/** Metres inside the meadow's edge (negative outside), near enough to shape its margin. */
export function meadowDepth(x:number,z:number){
 if(meadowClear(x,z))return -1;
 let depth=-Infinity;
 for(const {hedge,line,box} of sections){
  if(x<box.min.x||x>box.max.x||z<box.min.z||z>box.max.z)continue;
  let inside=false,near=Infinity;
  line.forEach((a,i)=>{
   const b=line[(i+1)%line.length];near=Math.min(near,toSegment(x,z,a,b));
   if(a.z>z!==b.z>z&&x<a.x+(b.x-a.x)*(z-a.z)/(b.z-a.z))inside=!inside;
  });
  // A mown edge wanders a little.
  let d=(inside?near:-near)+.16*Math.sin(x*.7+z*.31)+.1*Math.sin(z*1.3-x*.4);
  for(const h of hedges)d=Math.min(d,(x-h.ax)*h.nx+(z-h.az)*h.nz-hedge);
  depth=Math.max(depth,d);
 }
 for(let i=1;i<DECK_PATH.line.length;i++)depth=Math.min(depth,toSegment(x,z,DECK_PATH.line[i-1],DECK_PATH.line[i])-DECK_PATH.half);
 return depth;
}
const hash=(x:number,z:number)=>{const s=Math.sin(x*127.1+z*311.7)*43758.5453;return s-Math.floor(s);};
/** Smooth noise from 0 to 1. */
export function drift(x:number,z:number){
 const i=Math.floor(x),j=Math.floor(z),s=T.MathUtils.smootherstep,u=s(x-i,0,1),v=s(z-j,0,1),l=T.MathUtils.lerp;
 return l(l(hash(i,j),hash(i+1,j),u),l(hash(i,j+1),hash(i+1,j+1),u),v);
}
/** Of the sky's reflection, what grass gives back (0–1). Blades do not mirror the sky at a glancing angle as a smooth sheet
 * would, which laid a white strip over the lawn toward a low sun. */
export const GRASS_SHEEN=.3;
/** Grass takes the light the ground under it takes, whichever face of a blade is seen: drawn two-sided, the far face would
 * otherwise be lit from below, and half the blades stand dark in a bright field. Marked as a plant, or its pale colour
 * would be taken for lime plaster (surface-materials.ts). */
export function litAsLawn<M extends T.Material>(material:M):M{
 material.userData.photo='foliage';
 addShaderFeature(material,{key:'grass-lit-as-lawn',variant:'',compile:shader=>{shader.fragmentShader=after(shader.fragmentShader,'normal_fragment_begin','normal=normalize((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz);');},
  nodes:slots=>{slots.normal=slots.tsl.vec3(0,1,0);}});
 return material;
}
/** One tuft, a metre high: thirteen blades that arch outward and five seed stems standing above them, darkest at the foot
 * where grass shades itself. Without `colored` it is one flat shade, for the plain model. */
export function tuftGeometry(colored:boolean){
 const position:number[]=[],normal:number[]=[],color:number[]=[],index:number[]=[];
 const foot=new T.Color('#3f5420'),leaf=new T.Color('#789644'),tip=new T.Color('#a5b35a'),stem=new T.Color('#a5a75c'),head=new T.Color('#ccc083'),rust=new T.Color('#ad9a6a'),c=new T.Color();
 const vertex=(x:number,y:number,z:number,shade:T.Color)=>{position.push(x,y,z);normal.push(0,1,0);color.push(shade.r,shade.g,shade.b);return position.length/3-1;};
 for(let i=0;i<13;i++){
  const a=i*2.4,dx=Math.cos(a),dz=Math.sin(a),at=.05+(i%5)*.036,lean=.1+(i%4)*.07,h=.5+((i*7)%10)*.036,w=.0062+(i%3)*.0014,ox=dx*at,oz=dz*at;
  const turn=a+1.1,sx=Math.cos(turn)*w,sz=Math.sin(turn)*w,shade=c.copy(leaf).multiplyScalar(.86+(i%4)*.1).clone();
  const p=[vertex(ox-sx,0,oz-sz,foot),vertex(ox+sx,0,oz+sz,foot),vertex(ox+dx*lean*.35-sx*.8,h*.6,oz+dz*lean*.35-sz*.8,shade),vertex(ox+dx*lean*.35+sx*.8,h*.6,oz+dz*lean*.35+sz*.8,shade),vertex(ox+dx*lean*1.3,h,oz+dz*lean*1.3,tip)];
  index.push(p[0],p[1],p[2],p[2],p[1],p[3],p[2],p[3],p[4]);
 }
 for(let i=0;i<5;i++){
  const a=i*1.7+.6,dx=Math.cos(a),dz=Math.sin(a),at=.04+i*.03,lean=.05+i*.035,h=.86+(i%3)*.07,ox=dx*at,oz=dz*at,tx=ox+dx*lean,tz=oz+dz*lean,shade=i===2?rust:head;
  const sx=Math.cos(a+1.3)*.0024,sz=Math.sin(a+1.3)*.0024,wx=sx*2.6,wz=sz*2.6,low=h-.15;
  const p=[vertex(ox-sx,.25,oz-sz,leaf),vertex(ox+sx,.25,oz+sz,leaf),vertex(tx,h-.06,tz,stem),
   // The head: a slim plume, nodding outward.
   vertex(tx-dx*.012,low,tz-dz*.012,shade),vertex(tx-wx,low+.07,tz-wz,shade),vertex(tx+wx,low+.07,tz+wz,shade),vertex(tx+dx*.05,h+.03,tz+dz*.05,shade)];
  index.push(p[0],p[1],p[2],p[3],p[5],p[4],p[4],p[5],p[6]);
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
 if(colored)g.setAttribute('color',new T.Float32BufferAttribute(color,3));g.setIndex(index);return g;
}
/** What the year does to the grass: by day of the year, what its colour is multiplied by, and its share of full height. */
const YEAR:[number,number,number,number,number][]=[[1,1.62,1.04,1.5,.7],[75,1.42,1,1.15,.3],[115,.8,1,.72,.42],[150,.92,1,.84,.9],[185,1.05,1,1,1],[230,1.26,1,1.1,1],[275,1.34,.98,1.12,.95],[320,1.55,1,1.35,.8],[366,1.62,1.04,1.5,.7]];
export function meadowYear(day:number):[number,number,number,number]{
 const k=Math.max(1,YEAR.findIndex(y=>y[0]>=day)),a=YEAR[k-1],b=YEAR[k],t=T.MathUtils.clamp((day-a[0])/(b[0]-a[0]),0,1);
 return [1,2,3,4].map(i=>T.MathUtils.lerp(a[i],b[i],t)) as [number,number,number,number];
}
/** The days the meadow's flowers stand open. */
export const IN_FLOWER=[125,268] as const;

export function buildMeadow(realistic:boolean){
 const group=new T.Group();group.name='tall-meadow';
 const rand=random(9241);
 const places:{x:number;z:number;depth:number;ripe:number;tall:number}[]=[];
 for(let gx=10;gx<56;gx+=MEADOW.each)for(let gz=-14;gz<34;gz+=MEADOW.each){
  const x=gx+rand()*MEADOW.each,z=gz+rand()*MEADOW.each,depth=meadowDepth(x,z);if(depth<=0)continue;
  // Broad drifts: some ripe and golden, some still green and lower.
  places.push({x,z,depth,ripe:drift(x/7.5+3,z/6)*.65+drift(x/2.6,z/2.6+9)*.35,tall:drift(x/5+20,z/5)});
 }
 // In a random order, so that a lighter setting can draw the first share of them and still cover the ground evenly.
 for(let i=places.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[places[i],places[j]]=[places[j],places[i]];}
 const grass=litAsLawn(new T.MeshPhysicalMaterial({color:realistic?'#ffffff':'#b2b793',vertexColors:realistic,roughness:1,specularIntensity:GRASS_SHEEN,side:T.DoubleSide}));
 const tufts=new T.InstancedMesh(tuftGeometry(realistic),grass,places.length);tufts.name='meadow-grass';tufts.receiveShadow=true;group.add(tufts);
 const pose=new T.Object3D(),color=new T.Color(),own=new Float32Array(places.length*4);
 places.forEach((p,i)=>{
  const margin=T.MathUtils.smoothstep(p.depth,0,.8),h=MEADOW.height*(.66+.34*margin)*(.78+.3*p.tall+.22*rand()),wide=1+rand()*.45;
  pose.position.set(p.x,0,p.z);pose.rotation.set((rand()-.5)*.16,rand()*Math.PI*2,(rand()-.5)*.16);pose.scale.set(wide,h,wide);pose.updateMatrix();tufts.setMatrixAt(i,pose.matrix);
  const light=.86+.26*rand(),ripe=T.MathUtils.smoothstep(p.ripe,.28,.72);own.set([light*(.8+.4*ripe),light*(.92+.14*ripe),light*(.8+.2*ripe),ripe],i*4);
 });
 // Small flowers in sheets, held a little under the seed heads.
 const petals=new T.CircleGeometry(1,6).rotateX(-Math.PI/2);{const p=petals.attributes.position;for(let i=1;i<p.count;i++)p.setY(i,.35);}
 const kinds=[{color:'#eec21a',from:.57,share:.62,size:.021,at:[41,7]},{color:'#cfc0e0',from:.7,share:.16,size:.023,at:[3,60]},{color:'#f3efe0',from:.68,share:.2,size:.02,at:[90,31]}] as const;
 const flowers=kinds.map(k=>{
  const spots:T.Matrix4[]=[];
  for(const p of places){
   const sheet=drift(p.x/4.2+k.at[0],p.z/3.4+k.at[1])*.75+drift(p.x/1.3+k.at[1],p.z/1.3)*.25;if(sheet<k.from||rand()>k.share)continue;
   for(let n=1+Math.floor(rand()*2.4);n>0;n--){pose.position.set(p.x+(rand()-.5)*.24,MEADOW.height*(.72+.3*rand())*(.78+.3*p.tall),p.z+(rand()-.5)*.24);pose.rotation.set((rand()-.5)*.9,rand()*6.3,(rand()-.5)*.9);pose.scale.setScalar(k.size*(.8+rand()*.5));pose.updateMatrix();spots.push(pose.matrix.clone());}
  }
  const mesh=new T.InstancedMesh(petals,litAsLawn(new T.MeshPhysicalMaterial({color:k.color,roughness:1,specularIntensity:GRASS_SHEEN,side:T.DoubleSide})),spots.length);
  spots.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.name='meadow-flowers';mesh.userData.sway='grass';group.add(mesh);return mesh;
 });
 /** Dresses the meadow for `day` of the year. */
 const season=(day:number)=>{
  const [r,g,b,tall]=meadowYear(day);group.scale.y=tall;
  for(let i=0;i<places.length;i++)tufts.setColorAt(i,color.setRGB(own[i*4]*r,own[i*4+1]*g,own[i*4+2]*b));
  tufts.instanceColor!.needsUpdate=true;for(const f of flowers)f.visible=day>=IN_FLOWER[0]&&day<=IN_FLOWER[1];
 };
 season(172);
 // The ground between the stems, a little inside the edge so that no rim of it shows.
 const step=.5,ground:number[]=[],shade=new T.MeshStandardMaterial({color:realistic?'#6b7538':'#bbc19e',roughness:1,side:T.DoubleSide});
 for(let x=10;x<56;x+=step)for(let z=-14;z<34;z+=step)if([[0,0],[step,0],[0,step],[step,step]].every(([a,b])=>meadowDepth(x+a,z+b)>.12))ground.push(x,.012,z,x,.012,z+step,x+step,.012,z,x+step,.012,z,x,.012,z+step,x+step,.012,z+step);
 const floor=new T.BufferGeometry();floor.setAttribute('position',new T.Float32BufferAttribute(ground,3));floor.computeVertexNormals();
 const base=new T.Mesh(floor,shade);base.name='meadow-floor';base.receiveShadow=true;group.add(base);
 return {group,season,/** Draws only the first `share` of the tufts and flowers. */thin:(share:number)=>{for(const m of [tufts,...flowers])m.count=Math.round(m.count*share);}};
}
