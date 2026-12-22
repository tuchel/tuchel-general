import * as T from 'three';
import {indexExact} from './mesh-storage';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {addShaderFeature,after,type NodeSlots} from './shader-features';
import {plainShadow} from './soft-shadows';

/** Trees as instanced archetypes: a bark skeleton plus a crown. Computers draw modelled
 * leaves; phones draw a solid shaded core under a shell of leaf cards cut from the
 * generated leaf atlas, which distant woodland uses everywhere. Every tree of one
 * archetype is a single draw. */
export type TreeKind='broadleaf'|'maple'|'hawthorn'|'pine'|'mugo'|'cherry'|StandKind;
/** The woods round the garden: broadleaves grown in a stand, silver birch, spruce. */
export type StandKind='woodland'|'birch'|'spruce';
/** `lean`: how far (x, z, m) the crown's top stands off the trunk's foot, for a tree grown away from a wall. `part`: a
 * group of its own for the tree (buildTrees). */
export type TreeSpec={x:number;z:number;r:number;height:number;seed:number;kind:TreeKind;far?:boolean;base?:number;tint?:readonly [number,number,number];lean?:readonly [number,number];part?:string};
const cells:Record<TreeKind|'hedge',[number,number]>={broadleaf:[0,1],maple:[1,1],hawthorn:[0,1],cherry:[0,1],pine:[0,0],mugo:[0,0],hedge:[1,0],woodland:[1,0],birch:[1,0],spruce:[0,0]};
const REF_H=10,REF_R=3.5;
/** The height and crown radius each archetype is built at; woodland trees and the mugo pine are built near their real
 * size, so their leaves keep about theirs. */
const REF:Record<TreeKind,[number,number]>={broadleaf:[REF_H,REF_R],maple:[REF_H,REF_R],hawthorn:[REF_H,REF_R],cherry:[REF_H,REF_R],pine:[REF_H,REF_R],mugo:[2.5,2.2],woodland:[20,7],birch:[20,4.5],spruce:[24,3.6]};
const isStand=(kind:TreeKind):kind is StandKind|'mugo'=>kind==='woodland'||kind==='birch'||kind==='spruce'||kind==='mugo';
/** Crown style: modelled leaves shared per archetype (leaves) or a solid shaded core under a leaf-card shell (hybrid). */
export type TreeStyle='leaves'|'hybrid';
function random(seed:number){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};}

/** The solid crown a leafy tree shows from afar: `CROWN.leaf` clusters of leaves (metres at an archetype's reference size)
 * drawn into its colour, each its own shade with a dark gap round it, instead of smooth balls. Clusters finer than a
 * pixel fade to their mean, `CROWN.mean`, so a far wood neither sparkles nor changes brightness. */
const CROWN={leaf:.2,low:.6,high:1.5,gap:.38,mean:.86};
const crownLeaves={key:'crown-leaves',compile:(shader:T.WebGLProgramParametersWithUniforms)=>{
 shader.vertexShader='varying vec3 vCrown;\n'+after(shader.vertexShader,'begin_vertex','vCrown=position;');
 shader.fragmentShader='varying vec3 vCrown;\nvec3 crownHash(vec3 c){vec3 p=fract(c*vec3(.1031,.103,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}\n'+
  after(shader.fragmentShader,'color_fragment',`{vec3 lp=vCrown*${(1/CROWN.leaf).toFixed(2)},li=floor(lp-.5);float lw=length(fwidth(lp)),first=9.0,second=9.0,tone=0.0;
 for(int k=0;k<8;k++){vec3 cell=li+vec3(k&1,(k>>1)&1,(k>>2)&1),h=crownHash(cell),d=cell+.2+.6*h-lp;float e=dot(d,d);if(e<first){second=first;first=e;tone=h.x;}else second=min(second,e);}
 float leaf=mix(${CROWN.low.toFixed(2)},${CROWN.high.toFixed(2)},tone)*mix(${CROWN.gap.toFixed(2)},1.0,smoothstep(0.0,.3,sqrt(second)-sqrt(first)));
 diffuseColor.rgb*=mix(leaf,${CROWN.mean.toFixed(2)},smoothstep(.7,2.2,lw));}`);
},nodes:(slots:NodeSlots)=>{
 /* eslint-disable @typescript-eslint/no-explicit-any */
 const {vec3,vec4,float,floor,fract,dot,mix,min,length,sqrt,smoothstep,select,fwidth,materialColor,positionGeometry}=slots.tsl;
 const hash=(c:any)=>{const p0=fract(c.mul(vec3(.1031,.103,.0973))),p=p0.add(dot(p0,p0.yxz.add(33.33)));return fract(p.xxy.add(p.yxx).mul(p.zyx));};
 const lp=positionGeometry.mul(1/CROWN.leaf),li=floor(lp.sub(.5));let first:any=float(9),second:any=float(9),tone:any=float(0);
 for(let k=0;k<8;k++){const cell=li.add(vec3(k&1,k>>1&1,k>>2&1)),h=hash(cell),d=cell.add(.2).add(h.mul(.6)).sub(lp),e=dot(d,d).toVar(),nearer=e.lessThan(first).toVar();
  second=select(nearer,first,min(second,e)).toVar();tone=select(nearer,h.x,tone).toVar();first=min(first,e).toVar();}
 const leaf=mix(CROWN.low,CROWN.high,tone).mul(mix(CROWN.gap,1,smoothstep(0,.3,sqrt(second).sub(sqrt(first))))),base=vec4(slots.colour??materialColor);
 slots.colour=vec4(base.rgb.mul(mix(leaf,CROWN.mean,smoothstep(.7,2.2,length(fwidth(lp))))),base.a);
 /* eslint-enable @typescript-eslint/no-explicit-any */
}};
/** Materials start untextured so model code stays loadable in Node; textures arrive in finishFoliage. */
export function foliageMaterials(style:TreeStyle='leaves'){
 // Leaves are darker and less glossy than the lawn beneath them; the tint deepens the atlas greens.
 const cards=()=>{const m=new T.MeshStandardMaterial({color:'#c9d8b6',roughness:.82,envMapIntensity:.75,side:T.DoubleSide,alphaTest:.42,alphaToCoverage:true,vertexColors:true});m.userData.foliage='leaves';return plainShadow(m);};
 const leaves=cards();
 // Backlit leaves glow: sunlight passing through toward the viewer adds a warm green transmission.
 const translucency={key:'leaf-translucency',compile:(shader:T.WebGLProgramParametersWithUniforms)=>{
  const lights=T.ShaderChunk.lights_fragment_begin.replace(/RE_Direct\( directLight,/g,'reflectedLight.directDiffuse+=LEAF_GLOW*directLight.color*material.diffuseColor*vec3(.75,.95,.45)*(.42*pow(saturate(dot(-geometryViewDir,directLight.direction)),2.0)+.12*saturate(-dot(geometryNormal,directLight.direction)));\nRE_Direct( directLight,');
  // Snow lying on a leaf lets none through (snow.ts defines LEAF_GLOW for the materials it lies on).
  shader.fragmentShader='#ifndef LEAF_GLOW\n#define LEAF_GLOW 1.0\n#endif\n'+shader.fragmentShader.replace('#include <lights_fragment_begin>',lights);
 },nodes:(slots:NodeSlots)=>{
  const {vec3,diffuseColor,positionViewDirection,normalView}=slots.tsl;
  // None of it through lying snow (snow.ts).
  slots.direct.push(({lightDirection,lightColor,reflectedLight})=>reflectedLight.directDiffuse.addAssign(lightColor.mul(diffuseColor.rgb).mul(vec3(.75,.95,.45)).mul(positionViewDirection.negate().dot(lightDirection).saturate().pow(2).mul(.42).add(normalView.dot(lightDirection).negate().saturate().mul(.12))).mul(slots.covered?slots.covered.oneMinus():1)));
 }};
 addShaderFeature(leaves,translucency);
 const shadow=()=>new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,alphaTest:.42,side:T.DoubleSide});
 const depth=shadow();
 // Trees that shed (seasonTrees) wear leaf cards of their own: `shed` of each card's leaves is gone, in soft patches,
 // and from its shadow.
 // Bare of its last leaves (`twig`), a card is drawn as the fine twigs at a limb's end: sprays of thin shoots in the
 // bark's colour. From far off, where a shoot is finer than a pixel, the sprays drop out one by one and leave the limbs alone,
 // so that a crown never closes into a blob.
 const shed={value:0},twig={value:0},leafFall={key:'leaf-fall',compile:(shader:T.WebGLProgramParametersWithUniforms)=>{
  shader.uniforms.uShed=shed;shader.uniforms.uTwig=twig;
  shader.fragmentShader='uniform float uShed;uniform float uTwig;\nfloat twigSeg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;return length(pa-ba*clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0));}\nfloat leafHash(vec2 c){vec3 p=fract(vec3(c.xyx)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}\n'+
   after(shader.fragmentShader,'map_fragment',`#ifdef USE_MAP
if(uTwig>0.5){vec2 tq=vMapUv*4.0,tc=floor(tq),q=tq-tc,dq=fwidth(vMapUv)*4.0;float d=1.0,th=leafHash(tc+7.0);if(th>0.5)q.x=1.0-q.x;
 #define TWIG(ax,ay,bx,by) d=min(d,twigSeg(q,vec2(ax,ay),vec2(bx,by)));
 TWIG(.5,.02,.47,.42) TWIG(.47,.42,.36,.8) TWIG(.36,.8,.3,.98) TWIG(.47,.42,.66,.78) TWIG(.66,.78,.74,.97) TWIG(.66,.78,.56,.95) TWIG(.36,.8,.44,.96)
 TWIG(.49,.22,.22,.5) TWIG(.22,.5,.06,.72) TWIG(.22,.5,.2,.82) TWIG(.48,.3,.8,.52) TWIG(.8,.52,.96,.66) TWIG(.8,.52,.84,.84) TWIG(.12,.62,.02,.9) TWIG(.88,.58,.98,.9)
 float px=max(dq.x,dq.y),w=max(mix(.02,.008,q.y),px*.5);
 diffuseColor=vec4(${TWIGS.join(',')},(1.0-smoothstep(w,w+px,d))*step(.22+.78*smoothstep(.02,.07,px),fract(th*7.31)+.001));}
else if(uShed>0.0){vec2 g=vMapUv*${SHED.patches.toFixed(1)},i=floor(g),f=g-i;f=f*f*(3.0-2.0*f);
 float n=mix(mix(leafHash(i),leafHash(i+vec2(1.0,0.0)),f.x),mix(leafHash(i+vec2(0.0,1.0)),leafHash(i+vec2(1.0,1.0)),f.x),f.y);
 diffuseColor.a*=smoothstep(-.06,.06,n-uShed*${SHED.bare.toFixed(2)});}
#endif`);
 },nodes:(slots:NodeSlots)=>{
  // The same as nodes, in the colour's alpha.
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const {uv,uniform,vec2,vec3,vec4,float,floor,fract,dot,mix,min,max,length,clamp,smoothstep,step,select,fwidth,materialColor}=slots.tsl;
  const gone=uniform(0).onRenderUpdate(()=>shed.value),bare=uniform(0).onRenderUpdate(()=>twig.value).greaterThan(.5),base=vec4(slots.colour??materialColor);
  const hash=(c:any)=>{const p=fract(vec3(c.x,c.y,c.x).mul(.1031)),q=p.add(dot(p,p.yzx.add(33.33)));return fract(q.x.add(q.y).mul(q.z));};
  const tq=uv().mul(4),tc=floor(tq),th=hash(tc.add(7)),q0=tq.sub(tc),q=vec2(select(th.greaterThan(.5),q0.x.oneMinus(),q0.x),q0.y),dq=fwidth(uv()).mul(4);
  const seg=(a:number[],b:number[])=>{const pa=q.sub(vec2(...a)),ba=vec2(b[0]-a[0],b[1]-a[1]);return length(pa.sub(ba.mul(clamp(dot(pa,ba).div(dot(ba,ba)),0,1))));};
  const shoots=[[.5,.02,.47,.42],[.47,.42,.36,.8],[.36,.8,.3,.98],[.47,.42,.66,.78],[.66,.78,.74,.97],[.66,.78,.56,.95],[.36,.8,.44,.96],[.49,.22,.22,.5],[.22,.5,.06,.72],[.22,.5,.2,.82],[.48,.3,.8,.52],[.8,.52,.96,.66],[.8,.52,.84,.84],[.12,.62,.02,.9],[.88,.58,.98,.9]];
  const d=shoots.reduce((near:any,[ax,ay,bx,by])=>min(near,seg([ax,ay],[bx,by])),float(1)),px=max(dq.x,dq.y),w=max(mix(.02,.008,q.y),px.mul(.5));
  const twigs=vec4(...TWIGS.map(Number),smoothstep(w,w.add(px),d).oneMinus().mul(step(smoothstep(.02,.07,px).mul(.78).add(.22),fract(th.mul(7.31)).add(.001))));
  const g=uv().mul(SHED.patches),i=floor(g),f0=g.sub(i),f=f0.mul(f0).mul(f0.mul(-2).add(3));
  const n=mix(mix(hash(i),hash(i.add(vec2(1,0))),f.x),mix(hash(i.add(vec2(0,1))),hash(i.add(vec2(1,1))),f.x),f.y);
  slots.colour=select(bare,twigs,vec4(base.rgb,base.a.mul(select(gone.greaterThan(0),smoothstep(-.06,.06,n.sub(gone.mul(SHED.bare))),float(1)))));
  /* eslint-enable @typescript-eslint/no-explicit-any */
 }};
 const fallLeaves=cards();addShaderFeature(fallLeaves,translucency);addShaderFeature(fallLeaves,leafFall);
 const fallDepth=shadow();addShaderFeature(fallDepth,leafFall);
 const bark=new T.MeshStandardMaterial({color:'#ffffff',roughness:.95});bark.userData.foliage='bark';
 // A silver birch's bark: the same bark set, lightened to its chalky white.
 const birchBark=bark.clone();birchBark.color.setRGB(2.3,2.3,2.2);
 // Solid crown core (hybrid) and modelled leaves: colour lives in the vertices.
 const core=new T.MeshStandardMaterial({color:'#ffffff',roughness:.95,vertexColors:true});core.userData.photo='foliage';if(style==='leaves')addShaderFeature(core,crownLeaves);
 // Modelled leaves, and the same twice again for trees seen close, which alone take the close detail (detailLeaves).
 const leafy=()=>{const m=new T.MeshStandardMaterial({color:'#ffffff',roughness:.78,envMapIntensity:.8,side:T.DoubleSide,vertexColors:true});m.userData.photo='foliage';addShaderFeature(m,translucency);return plainShadow(m);};
 const solid=leafy(),close=leafy(),edged=leafy();
 return {leaves,depth,fall:{leaves:fallLeaves,depth:fallDepth,shed,twig},bark,birchBark,core,solid,close,edged,style};
}
export type FoliageMaterials=ReturnType<typeof foliageMaterials>;

function card(center:T.Vector3,normal:T.Vector3,size:number,spin:number,cell:[number,number],flip:boolean,crown:T.Vector3,tint:T.Color,out:{p:number[];n:number[];uv:number[];c:number[]}){
 const up=Math.abs(normal.y)>.95?new T.Vector3(1,0,0):new T.Vector3(0,1,0);
 const u=new T.Vector3().crossVectors(up,normal).normalize(),v=new T.Vector3().crossVectors(normal,u).normalize();
 u.applyAxisAngle(normal,spin);v.applyAxisAngle(normal,spin);
 // Radial normals light the crown as a soft volume instead of flat cards.
 const radial=center.clone().sub(crown).normalize(),shade=radial.clone().multiplyScalar(.75).addScaledVector(normal,.25).normalize();
 const corners=[[-1,-1],[1,-1],[1,1],[-1,1]],uv0=cell[0]*.5,v0=cell[1]*.5;
 const verts=corners.map(([a,b])=>center.clone().addScaledVector(u,a*size/2).addScaledVector(v,b*size/2));
 for(const i of [0,1,2,0,2,3]){
  const [a,b]=corners[i];out.p.push(...verts[i].toArray());out.n.push(...shade.toArray());
  out.uv.push(uv0+(flip?1-(a+1)/2:(a+1)/2)*.5,v0+(b+1)/2*.5);out.c.push(tint.r,tint.g,tint.b);
 }
}
/** Bark texture coordinates run one unit per this many metres around and along a limb. */
const BARK_TILE=.6;
function limb(a:T.Vector3,b:T.Vector3,r0:number,r1:number,segments:number){
 const g=new T.CylinderGeometry(r1,r0,a.distanceTo(b),segments,1,true);
 const q=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());
 g.applyMatrix4(new T.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),q,new T.Vector3(1,1,1)));
 // Bark tiles every 0.6 m around and along the limb.
 const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*Math.max(1,Math.round(r0*2*Math.PI/BARK_TILE)),uv.getY(i)*a.distanceTo(b)/BARK_TILE);
 return g;
}
type Bough=[from:T.Vector3,to:T.Vector3,thick:number];
/** The finer branches a crown's leaves hide, shown once they are down (seasonTrees): side branches along each limb of
 * `limbs`, leaning out and up, and shoots on those, straight three-sided sticks. A random sequence of their own leaves
 * the summer tree as it was. */
function boughs(limbs:Bough[],seed:number,far:boolean){
 const r=random(seed+77),up=new T.Vector3(0,1,0),sticks:T.BufferGeometry[]=[];
 const shoot=(from:T.Vector3,along:T.Vector3,length:number,thick:number,spread:number)=>{
  const side=new T.Vector3(r()-.5,r()-.5,r()-.5).cross(along).normalize(),way=along.clone().multiplyScalar(Math.cos(spread)).addScaledVector(side,Math.sin(spread)).addScaledVector(up,.25).normalize(),to=from.clone().addScaledVector(way,length);
  sticks.push(limb(from,to,thick,thick*.45,3));return {way,to};
 };
 for(const [a,b,thick] of limbs){
  const along=b.clone().sub(a),length=along.length();along.normalize();
  for(let i=0,n=far?3:5;i<n;i++){
   const t=.3+.7*(i+r()*.8)/n,from=a.clone().lerp(b,Math.min(1,t)),reach=length*(.42+r()*.28),branch=shoot(from,along,reach,thick*.42,i===n-1?.25:.6+r()*.5);
   for(let k=0,m=far?2:4;k<m;k++)shoot(from.clone().lerp(branch.to,.35+.65*(k+r()*.7)/m),branch.way,reach*(.38+r()*.3),thick*.2,.5+r()*.5);
  }
 }
 const all=mergeGeometries(sticks.map(g=>g.toNonIndexed()))!;sticks.forEach(g=>g.dispose());return indexExact(all);
}
/** One archetype at reference size (10 m tall, 3.5 m crown radius); instances scale it. */
function archetype(kind:TreeKind,far:boolean,seed:number,style:TreeStyle,context=false){
 if(isStand(kind))return standTree(kind,far,seed);
 const r=random(seed),H=REF_H,R=REF_R,crown=new T.Vector3(0,H-R*.95,0);
 const flat=kind==='pine'?.55:kind==='maple'?.78:1,clusters:T.Vector3[]=[],wood:T.BufferGeometry[]=[],limbed:Bough[]=[];
 const trunkTop=new T.Vector3((r()-.5)*.3,H*.45,(r()-.5)*.3);
 // A maple forks low into three slim leaning stems; a cherry's short trunk forks into four limbs spreading upward; a
 // hawthorn grows five slim stems from the ground, leaning out under a broad crown; other trees carry one trunk into the
 // crown.
 const fork=new T.Vector3(0,H*(kind==='cherry'?.26:.1),0),stems=kind==='cherry'?[0,1,2,3].map(i=>{const a=i*1.57+r()*.5;return new T.Vector3(Math.cos(a)*R*.42,H*.5,Math.sin(a)*R*.42);}):kind==='maple'?[0,1,2].map(i=>{const a=i*2.1+r()*.5;return new T.Vector3(Math.cos(a)*R*.3,H*.42,Math.sin(a)*R*.3);}):
  kind==='hawthorn'?[0,1,2,3,4].map(i=>{const a=i*1.26+r()*.4;return new T.Vector3(Math.cos(a)*R*(.3+r()*.12),H*(.36+r()*.08),Math.sin(a)*R*(.3+r()*.12));}):[trunkTop];
 if(kind==='maple'||kind==='cherry'){const cherry=kind==='cherry';wood.push(limb(new T.Vector3(0,-.3,0),fork,cherry?.24:.17,cherry?.2:.15,far?6:9));for(const top of stems)wood.push(limb(fork,top,cherry?.13:.1,.07,far?5:7));}
 else if(kind==='hawthorn')stems.forEach((top,i)=>{const a=i*1.26+.3;wood.push(limb(new T.Vector3(Math.cos(a)*R*.05,-.3,Math.sin(a)*R*.05),top,.12,.08,far?5:7));});
 else wood.push(limb(new T.Vector3(0,-.3,0),trunkTop,.26,.19,far?6:9));
 const limbs=far?5:9;
 for(let i=0;i<limbs;i++){
  const a=i/limbs*Math.PI*2+r()*.6,up=.25+r()*.75,from=stems[i%stems.length];
  const tip=new T.Vector3(Math.cos(a)*R*(.55+r()*.35),crown.y+(up-.5)*R*1.2*flat,Math.sin(a)*R*(.55+r()*.35));
  if(kind==='maple')tip.y+=Math.cos(a+seed)*.38;
  const mid=from.clone().lerp(tip,.55).add(new T.Vector3(0,.4,0));
  const thin=kind==='maple'?.55:1;wood.push(limb(from,mid,.13*thin,.08*thin,far?4:6),limb(mid,tip,.08*thin,.03,far?3:5));limbed.push([from,mid,.1*thin],[mid,tip,.07*thin]);
  clusters.push(tip,mid.clone().lerp(tip,.4));
 }
 for(let i=0;i<(far?8:26);i++){const th=r()*Math.PI*2,y=r()*1.8-.9,rad=Math.sqrt(1-y*y)*(.45+r()*.5);clusters.push(new T.Vector3(Math.cos(th)*rad*R,crown.y+y*R*.85*flat+(kind==='maple'?Math.cos(th+seed)*rad*.38:0),Math.sin(th)*rad*R));}
 const out={p:[] as number[],n:[] as number[],uv:[] as number[],c:[] as number[]},cell=cells[kind];
 let core:T.BufferGeometry|undefined,solid:T.BufferGeometry|undefined;
 if(style==='hybrid'||far)core=hybridCrown(kind,far,r,clusters,crown,flat,cell,out);
 else solid=modelledLeaves(kind,context,r,clusters,crown,flat);
 let leaves:T.BufferGeometry|undefined;
 if(out.p.length){leaves=new T.BufferGeometry();
  leaves.setAttribute('position',new T.Float32BufferAttribute(out.p,3));leaves.setAttribute('normal',new T.Float32BufferAttribute(out.n,3));
  leaves.setAttribute('uv',new T.Float32BufferAttribute(out.uv,2));leaves.setAttribute('color',new T.Float32BufferAttribute(out.c,3));}
 const bark=mergeGeometries(wood.map(g=>g.toNonIndexed()));wood.forEach(g=>g.dispose());
 return {leaves:leaves&&indexExact(leaves),bark:indexExact(bark!),core:core&&indexExact(core),solid,boughs:EVERGREEN.includes(kind)?undefined:boughs(limbed,seed,far)};
}
const clamp01=(v:number)=>T.MathUtils.clamp(v,0,1);
/** Hybrid crown: overlapping lumpy blobs, shaded darker toward the underside and centre, carry the
 * crown's mass; leaf cards cover only their exposed outer surface for a leafy silhouette. */
function hybridCrown(kind:TreeKind,far:boolean,r:()=>number,clusters:T.Vector3[],crown:T.Vector3,flat:number,cell:[number,number],out:{p:number[];n:number[];uv:number[];c:number[]}){
 const R=REF_R,blobs=clusters.map(c=>({c,rad:R*(far?.36:.26)*(.8+r()*.4)})),parts:T.BufferGeometry[]=[];
 const green=new T.Color(kind==='pine'?'#34502a':kind==='maple'?'#56703a':kind==='cherry'?'#e2bfca':'#4a6a2e');
 const shadeAt=(v:T.Vector3)=>(.5+.5*clamp01((v.y-(crown.y-R*.9*flat))/(R*1.8*flat)))*(.7+.3*clamp01(v.distanceTo(crown)/R));
 for(const b of blobs){
  const g=new T.IcosahedronGeometry(1,far?1:2),p=g.attributes.position,n=g.attributes.normal,colors:number[]=[],v=new T.Vector3(),u=new T.Vector3();
  for(let i=0;i<p.count;i++){
   u.fromBufferAttribute(p,i);const bump=1+.22*Math.sin(u.x*5+b.c.y*2)*Math.sin(u.y*4+b.c.x*2)*Math.sin(u.z*6+b.c.z*2);
   v.copy(u).multiplyScalar(b.rad*bump);v.y*=flat;v.add(b.c);p.setXYZ(i,v.x,v.y,v.z);
   const radial=v.clone().sub(crown).normalize(),normal=u.clone().multiplyScalar(.45).addScaledVector(radial,.55).normalize();n.setXYZ(i,normal.x,normal.y,normal.z);
   const c=green.clone().multiplyScalar(shadeAt(v));colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.deleteAttribute('uv');parts.push(g);
 }
 // A cherry in bloom keeps only its pink mass: the leaf atlas is green.
 const count=kind==='cherry'?0:far?480:kind==='pine'?2600:3200;
 for(let placed=0,guard=0;placed<count&&guard<count*30;guard++){
  const b=blobs[Math.floor(r()*blobs.length)],dir=new T.Vector3(r()*2-1,r()*2-1,r()*2-1);if(dir.lengthSq()<.02||dir.lengthSq()>1)continue;dir.normalize();
  const center=b.c.clone().addScaledVector(dir,b.rad*(.95+r()*.45));center.y=b.c.y+(center.y-b.c.y)*flat;
  // Cards buried inside a neighbouring blob would never be seen.
  if(blobs.some(o=>o!==b&&o.c.distanceTo(center)<o.rad*.82))continue;
  const outward=center.clone().sub(crown).normalize(),normal=dir.clone().multiplyScalar(.5).addScaledVector(outward,.25).add(new T.Vector3(r()-.5,r()-.5,r()-.5).multiplyScalar(.7)).normalize();
  const shade=(.7+r()*.35)*(.55+.45*shadeAt(center)),tint=new T.Color(shade,shade*(.96+r()*.08),shade*(.84+r()*.12));
  card(center,normal,(far?1.9:.6)*(.8+r()*.45),r()*Math.PI*2,cell,r()<.5,crown,tint,out);placed++;
 }
 const merged=mergeGeometries(parts)!;parts.forEach(g=>g.dispose());return merged;
}
/** A woodland tree at its reference size (REF): a crown of leafy lobes over shaded clumps, closing down low as trees do
 * at a wood's edge; a silver birch's narrow crown of hanging twigs from about a third of its height; a spruce's cone of
 * drooping tiers; a mugo pine's low dome of needle tufts on stems spreading from the ground. Leaf cards keep about their
 * real size, and the whole tree is scaled to top out exactly at the reference height, so an instance stands as tall as
 * asked. */
function standTree(kind:StandKind|'mugo',far:boolean,seed:number){
 const r=random(seed),[H,R]=REF[kind],wood:T.BufferGeometry[]=[],limbed:Bough[]=[],out={p:[] as number[],n:[] as number[],uv:[] as number[],c:[] as number[]};
 const blobs:{c:T.Vector3;rad:number;stretch:number;lift:number}[]=[];
 const spruce=kind==='spruce',birch=kind==='birch',mugo=kind==='mugo',base=H*(spruce?.04:birch?.33:mugo?.02:.09),span=H-base;
 // The crown's radius at height y.
 const reach=(y:number)=>{const t=clamp01((y-base)/span);return spruce?R*Math.pow(1-t,1.05):mugo?R*Math.sqrt(Math.sin(Math.PI*(.32+t*.68))):R*Math.pow(Math.sin(Math.PI*(.06+t*.9)),birch?.8:.6);};
 if(mugo){
  // Tufts of needles over the dome, on stems that leave the ground and spread outward and up.
  for(let i=0;i<(far?24:56);i++){const y=base+span*(.08+r()*.84),a=r()*Math.PI*2;blobs.push({c:new T.Vector3(Math.cos(a),0,Math.sin(a)).multiplyScalar(reach(y)*(.55+r()*.3)).setY(y),rad:.38+r()*.24,stretch:.85,lift:r()});}
  blobs.push({c:new T.Vector3(0,H-.35,0),rad:.5,stretch:.8,lift:1});
  for(let i=0;i<(far?4:7);i++){const a=(i+r()*.6)/7*Math.PI*2,tip=new T.Vector3(Math.cos(a)*R*.55,H*(.45+r()*.3),Math.sin(a)*R*.55),mid=new T.Vector3(Math.cos(a)*R*.25,H*.18,Math.sin(a)*R*.25);
   wood.push(limb(new T.Vector3(0,-.1,0),mid,.09,.06,far?4:6),limb(mid,tip,.06,.03,far?3:5));}
 }else if(spruce){
  // Tiers of drooping branches every metre or so, thinning to a spire.
  for(let y=base+.3;y<H-1.4;y+=.85+r()*.35){const rr=reach(y),n=Math.max(3,Math.round(rr*2.4));
   for(let i=0;i<n;i++){const a=(i+r()*.6)/n*Math.PI*2;blobs.push({c:new T.Vector3(Math.cos(a)*rr*.55,y-rr*.18,Math.sin(a)*rr*.55),rad:Math.max(.32,rr*.5)*(.85+r()*.3),stretch:.5,lift:0});}}
  for(let y=H-1.6;y<H-.3;y+=.4)blobs.push({c:new T.Vector3(0,y,0),rad:far?.14:.32,stretch:far?3:1.6,lift:0});
  wood.push(limb(new T.Vector3(0,-.3,0),new T.Vector3(0,H*.96,0),.32,.05,far?5:8));
 }else{
  // Leafy lobes round the crown, one at the top; a few clumps of each, pulled inside the crown's outline.
  const lobes:T.Vector3[]=[],n=birch?5:7;
  for(let i=0;i<n;i++){const a=(i+r()*.7)/n*Math.PI*2,y=base+span*(.25+r()*.5);lobes.push(new T.Vector3(Math.cos(a),0,Math.sin(a)).multiplyScalar(reach(y)*(.45+r()*.25)).setY(y));}
  lobes.push(new T.Vector3((r()-.5)*R*.3,H-span*.2,(r()-.5)*R*.3));
  const per=far?(birch?4:5):(birch?7:9),size=birch?[.75,1.15]:[1.5,2.5];
  for(const lobe of lobes)for(let k=0;k<per;k++){
   const d=new T.Vector3(r()*2-1,r()*1.6-.5,r()*2-1).normalize().multiplyScalar((birch?1.1:1.9)*(.4+r()*.8)),c=lobe.clone().add(d);
   c.y=T.MathUtils.clamp(c.y,base+.6,H-.8);const flat=Math.hypot(c.x,c.z),limit=reach(c.y)*.92;if(flat>limit)c.multiply(new T.Vector3(limit/flat,1,limit/flat));
   blobs.push({c,rad:size[0]+r()*(size[1]-size[0]),stretch:birch?1.7:.9,lift:r()});
  }
  // The lowest branches, sweeping out near the crown's foot.
  if(!birch)for(let i=0;i<(far?4:6);i++){const a=r()*Math.PI*2,y=base+.4+r()*1.4;blobs.push({c:new T.Vector3(Math.cos(a),0,Math.sin(a)).multiplyScalar(reach(y)*.75).setY(y),rad:1.4+r()*.6,stretch:.7,lift:r()});}
  const top=new T.Vector3((r()-.5)*.4,base+span*(birch?.75:.4),(r()-.5)*.4);
  wood.push(limb(new T.Vector3(0,-.3,0),top,birch?.2:.38,birch?.07:.24,far?6:9));
  for(const lobe of lobes){const from=new T.Vector3(0,0,0).lerp(top,.55+r()*.4),mid=from.clone().lerp(lobe,.5).add(new T.Vector3(0,.6,0));wood.push(limb(from,mid,birch?.07:.17,birch?.05:.1,far?4:6),limb(mid,lobe,birch?.05:.1,.04,far?3:5));limbed.push([from,mid,birch?.05:.13],[mid,lobe,birch?.045:.09]);}
 }
 // Shaded clumps: darker underneath and inside the crown, lighter where they face up and out.
 const green=new T.Color(spruce?'#34492c':mugo?'#46613a':birch?'#6a8a36':'#3d5c24'),crown=new T.Vector3(0,base+span*.5,0),parts:T.BufferGeometry[]=[];
 const shadeAt=(v:T.Vector3,lift:number)=>(.42+.58*clamp01((v.y-base)/span))*(.62+.38*clamp01(Math.hypot(v.x,v.z)/(reach(v.y)+.01)))*(.92+.16*lift);
 for(const b of blobs){
  const g=new T.IcosahedronGeometry(1,far?0:1),p=g.attributes.position,nrm=g.attributes.normal,colors:number[]=[],v=new T.Vector3(),u=new T.Vector3();
  const rad=b.rad*(birch?.5:.72);
  for(let i=0;i<p.count;i++){
   u.fromBufferAttribute(p,i);const bump=1+.32*Math.sin(u.x*7+b.c.y*2)*Math.sin(u.y*6+b.c.x*2)*Math.sin(u.z*8+b.c.z*2);
   v.copy(u).multiplyScalar(rad*bump);v.y*=b.stretch;v.add(b.c);p.setXYZ(i,v.x,v.y,v.z);
   // Broken normals keep the clump from shading as a smooth ball; it reads as the crown's shadowed inside.
   const out2=v.clone().sub(crown).normalize(),n=u.clone().multiplyScalar(.4).addScaledVector(out2,.4).add(new T.Vector3(r()-.5,r()-.5,r()-.5).multiplyScalar(.45)).normalize();nrm.setXYZ(i,n.x,n.y,n.z);
   // A spruce's needles fill it to the trunk, so its inside is less dark than a broadleaf crown's.
   const c=green.clone().multiplyScalar((spruce||mugo?.55+.45*shadeAt(v,b.lift):shadeAt(v,b.lift))*(.5+.35*Math.max(0,u.y)));colors.push(c.r,c.g,c.b);
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3));g.deleteAttribute('uv');parts.push(g);
 }
 // Leaf cards over each clump's exposed surface; a birch's hang, a spruce's droop.
 const count=far?(spruce?800:birch?1000:mugo?500:1000):(spruce?3400:birch?2200:mugo?1800:2600),card0=far?(spruce?1.2:mugo?.6:1.7):(spruce?1.05:birch?1.2:mugo?.42:1.5),cell=cells[kind];
 for(let placed=0,guard=0;placed<count&&guard<count*30;guard++){
  const b=blobs[Math.floor(r()*blobs.length)],dir=new T.Vector3(r()*2-1,r()*2-1,r()*2-1);if(dir.lengthSq()<.02||dir.lengthSq()>1)continue;dir.normalize();
  const center=b.c.clone().addScaledVector(dir,b.rad*(.85+r()*.4));center.y=b.c.y+(center.y-b.c.y)*b.stretch;
  if(blobs.some(o=>o!==b&&o.c.distanceTo(center)<o.rad*.8))continue;
  const outward=center.clone().sub(crown).setY(0).normalize();
  const normal=birch?outward.clone().add(new T.Vector3(r()-.5,(r()-.5)*.4,r()-.5).multiplyScalar(.9)).normalize()
   :dir.clone().multiplyScalar(.5).addScaledVector(outward,.25).add(new T.Vector3(r()-.5,spruce?-.2:r()-.5,r()-.5).multiplyScalar(.7)).normalize();
  const shade=(.72+r()*.36)*(.5+.5*shadeAt(center,b.lift)),tint=new T.Color(shade,shade*(.96+r()*.08),shade*(.82+r()*.14));
  // Seen from afar a spruce's sprays shorten toward its tip, or the large cards square it off.
  card(center,normal,card0*(.8+r()*.45)*(spruce&&far?Math.min(1.2,.14+1.9*reach(center.y)/R):1),birch?Math.PI+(r()-.5)*.6:r()*Math.PI*2,cell,r()<.5,crown,tint,out);placed++;
 }
 const leaves=new T.BufferGeometry();
 leaves.setAttribute('position',new T.Float32BufferAttribute(out.p,3));leaves.setAttribute('normal',new T.Float32BufferAttribute(out.n,3));
 leaves.setAttribute('uv',new T.Float32BufferAttribute(out.uv,2));leaves.setAttribute('color',new T.Float32BufferAttribute(out.c,3));
 const core=mergeGeometries(parts)!;parts.forEach(g=>g.dispose());
 const bark=mergeGeometries(wood.map(g=>g.toNonIndexed()))!;wood.forEach(g=>g.dispose());
 // Top out exactly at H: the leaves, clumps and limbs together, from the ground up.
 const bare=limbed.length?boughs(limbed,seed,far):undefined;
 const box=new T.Box3();for(const g of [leaves,core,bark]){g.computeBoundingBox();box.union(g.boundingBox!);}
 const fit=new T.Matrix4().makeScale(1,H/box.max.y,1);for(const g of [leaves,core,bark,...bare?[bare]:[]]){g.applyMatrix4(fit);g.computeBoundingBox();g.computeBoundingSphere();}
 return {leaves:indexExact(leaves),bark:indexExact(bark),core:indexExact(core),solid:undefined,boughs:bare};
}
/** A modelled leaf's blade: stalk, left corner, the raised rib, tip, right corner (x across, y up, z along), and its
 * four triangles. */
const BLADE=[[0,0,0],[-.34,.05,.42],[0,.1,.5],[0,0,1],[.34,.05,.42]],BLADE_TRIS=[0,1,2,1,3,2,0,2,4,2,3,4];
/** Modelled leaves seen close (Extreme): a rib and side veins `vein` paler than the blade, each leaf lit `face` of the
 * way by its own two faces instead of by its crown's round shading, and a sheen (roughness `sheen`). The blade is cut to a
 * leaf's outline by coverage: its side corners rounded to `shoulder` of its half width (less `round` times the squared
 * distance along from them) and its margin toothed, `teeth` to a leaf and `tooth` deep. All of it fades out
 * as a pixel grows from `fades[0]` to `fades[1]` of a leaf's length, so a far crown is as it was. Where a fragment lies
 * on its blade is read from its vertex's number: nothing is stored per leaf. */
export const LEAF_DETAIL={vein:.32,face:.55,sheen:.62,fades:[.12,.45] as const,edges:[.06,.12] as const,shoulder:.8,round:2.2,tooth:.07,teeth:11};
/** A modelled tree is drawn with that detail once its leaves cover this many pixels, where it starts to show. Short of
 * that it keeps its plain leaves, which look the same. */
export const LEAF_CLOSE=1/LEAF_DETAIL.fades[1];
/** And with a leaf's outline once they cover this many, a little before the outline starts to show (`edges`, as
 * `fades`). An edge smoothed by coverage stops a graphics card skipping the leaves hidden behind others, and a crown is
 * many leaves deep, so only the few trees that near are drawn with it (drawTrees). */
export const LEAF_EDGE=.8/LEAF_DETAIL.edges[1];
const glslNumber=(n:number)=>Number.isInteger(n)?n.toFixed(1):String(n);
export const leafDetailGlsl={
 vertex:`const vec2 LEAF_AT[5]=vec2[5](${BLADE.map((_,k)=>`vec2(${glslNumber(BLADE[k][0]/.34)},${glslNumber(BLADE[k][2])})`).join(',')});vLeaf=LEAF_AT[gl_VertexID%5];`,
 near:`float leafPx=max(length(dFdx(vLeaf)),length(dFdy(vLeaf))),leafNear=1.0-smoothstep(${LEAF_DETAIL.fades[0].toFixed(2)},${LEAF_DETAIL.fades[1].toFixed(2)},leafPx);`,
 // Side veins leave the rib six to a leaf and run toward the tip as they near the margin, fading there.
 colour:`float leafAcross=abs(vLeaf.x),leafRib=1.0-smoothstep(0.03,0.07+leafPx,leafAcross),leafSide=abs(fract((vLeaf.y-leafAcross*0.3)*6.0)-0.5)*2.0;
  float leafVeins=(1.0-smoothstep(0.0,0.14+leafPx*6.0,leafSide))*(1.0-leafAcross)*0.6;
  diffuseColor.rgb*=1.0+leafNear*(${LEAF_DETAIL.vein.toFixed(2)}*max(leafRib,leafVeins)*vec3(1.0,1.0,0.6)-0.12*leafAcross);`,
 outline:`float leafBlade=vLeaf.y<0.42?vLeaf.y/0.42:(1.0-vLeaf.y)/0.58,leafWidth=min(leafBlade,${LEAF_DETAIL.shoulder.toFixed(2)}-${LEAF_DETAIL.round.toFixed(1)}*(vLeaf.y-0.44)*(vLeaf.y-0.44))-${LEAF_DETAIL.tooth.toFixed(2)}*abs(fract(vLeaf.y*${LEAF_DETAIL.teeth.toFixed(1)})-0.5)*2.0;
  diffuseColor.a*=mix(1.0,smoothstep(-leafPx,leafPx,leafWidth-leafAcross),1.0-smoothstep(${LEAF_DETAIL.edges[0].toFixed(2)},${LEAF_DETAIL.edges[1].toFixed(2)},leafPx));`,
 normal:`vec3 leafFace=normalize(cross(dFdx(vViewPosition),dFdy(vViewPosition)));
  if(dot(leafFace,normal)<0.0)leafFace=-leafFace;
  normal=normalize(mix(normal,leafFace,${LEAF_DETAIL.face.toFixed(2)}*leafNear));`,
};
/** Gives the modelled leaves of trees seen close their detail (LEAF_DETAIL), and of those nearest their outline. */
export function detailLeaves(materials:FoliageMaterials){
 materials.close.userData.detailed=true;materials.edged.alphaToCoverage=true;
 for(const material of [materials.close,materials.edged]){const outline=material===materials.edged;addShaderFeature(material,{key:'leaf-detail',compile:shader=>{
  shader.vertexShader='varying vec2 vLeaf;\n'+after(shader.vertexShader,'begin_vertex',leafDetailGlsl.vertex);
  let f='varying vec2 vLeaf;\n'+after(shader.fragmentShader,'color_fragment',leafDetailGlsl.near+leafDetailGlsl.colour+(outline?leafDetailGlsl.outline:''));
  f=after(f,'roughnessmap_fragment',`roughnessFactor=mix(roughnessFactor,${LEAF_DETAIL.sheen.toFixed(2)},leafNear);`);
  shader.fragmentShader=after(f,'normal_fragment_maps',leafDetailGlsl.normal);
 },nodes:(slots:NodeSlots)=>{
  // The same as nodes: where on its blade from the vertex's number, the outline in the opacity (kept by coverage).
  const {uniformArray,vertexIndex,varying,vec3,vec4,float,abs,fract,min,max,mix,length,dot,cross,dFdx,dFdy,normalize,smoothstep,select,positionWorld,normalWorld,materialColor,materialOpacity,materialRoughness}=slots.tsl;
  const D=LEAF_DETAIL,at=varying(uniformArray(BLADE.map((_,k)=>new T.Vector2(BLADE[k][0]/.34,BLADE[k][2]))).element(vertexIndex.toFloat().mod(5).toInt()));
  const px=max(length(dFdx(at)),length(dFdy(at))),near=float(1).sub(smoothstep(D.fades[0],D.fades[1],px)),across=abs(at.x),along=at.y;
  const rib=float(1).sub(smoothstep(.03,px.add(.07),across)),side=abs(fract(along.sub(across.mul(.3)).mul(6)).sub(.5)).mul(2);
  const veins=float(1).sub(smoothstep(0,px.mul(6).add(.14),side)).mul(across.oneMinus()).mul(.6);
  const blade=select(along.lessThan(.42),along.div(.42),along.oneMinus().div(.58)),off=along.sub(.44);
  const width=min(blade,off.mul(off).mul(-D.round).add(D.shoulder)).sub(abs(fract(along.mul(D.teeth)).sub(.5)).mul(2*D.tooth));
  const base=vec4(slots.colour??materialColor);
  slots.colour=vec4(base.rgb.mul(near.mul(max(rib,veins).mul(D.vein).mul(vec3(1,1,.6)).sub(across.mul(.12))).add(1)),base.a);
  if(outline)slots.opacity=(slots.opacity??materialOpacity).mul(mix(1,smoothstep(px.negate(),px,width.sub(across)),float(1).sub(smoothstep(D.edges[0],D.edges[1],px))));
  slots.roughness=mix(slots.roughness??materialRoughness,D.sheen,near);
  const round=slots.normal??normalWorld,flat=normalize(cross(dFdx(positionWorld),dFdy(positionWorld)));
  slots.normal=normalize(mix(round,select(dot(flat,round).lessThan(0),flat.negate(),flat),near.mul(D.face)));
 }});}
}
/** Modelled leaves: a folded four-triangle blade repeated around branch-tip clusters, one geometry per archetype. */
function modelledLeaves(kind:TreeKind,context:boolean,r:()=>number,clusters:T.Vector3[],crown:T.Vector3,flat:number){
 const R=REF_R,blade=BLADE,tris=BLADE_TRIS;
 const count=context?(kind==='pine'?11000:10000):(kind==='pine'?16000:14000),scale=context?1.45:1;
 const pos=new Float32Array(count*15),nor=new Float32Array(count*15),col=new Float32Array(count*15);
 const corners=count*5<=65535?new Uint16Array(count*12):new Uint32Array(count*12);
 const green=new T.Color(kind==='pine'?'#435a3d':kind==='maple'?'#7a8742':'#718144');
 // A cherry in bloom: pale pink and white blossom, smaller than leaves, with a few fresh leaves among it.
 const cherry=kind==='cherry',blossom=['#f7e6ea','#f2d3dc','#ebc0cd','#fbf3f3'].map(c=>new T.Color(c)),fresh=new T.Color('#8c9c4c');
 const m=new T.Matrix4(),q=new T.Quaternion(),v=new T.Vector3(),up=new T.Vector3(0,1,0),spin=new T.Quaternion();
 for(let i=0;i<count;i++){
  const c=clusters[i%clusters.length],spread=R*.34,th=r()*Math.PI*2,y=r()*2-1,rad=Math.sqrt(1-y*y)*Math.cbrt(r());
  const center=new T.Vector3(c.x+Math.cos(th)*rad*spread,c.y+y*spread*.9*flat,c.z+Math.sin(th)*rad*spread);
  const outward=center.clone().sub(crown).normalize(),normal=outward.clone().multiplyScalar(.6).add(new T.Vector3(r()-.5,r()-.5,r()-.5).multiplyScalar(.9)).normalize();
  q.setFromUnitVectors(up,normal);spin.setFromAxisAngle(normal,r()*Math.PI*2);q.premultiply(spin);
  const size=(.1+r()*.1)*scale*(cherry?.75:1);m.compose(center,q,kind==='pine'?new T.Vector3(size*.3,size,size*1.7):new T.Vector3(size,size,size));
  const height=clamp01((center.y-(crown.y-R*.9*flat))/(R*1.8*flat)),depth=clamp01(center.distanceTo(crown)/R);
  const shade=cherry?(.8+r()*.25)*(.6+.4*height)*(.75+.25*depth):(.62+r()*.5)*(.35+.65*height)*(.6+.4*depth);
  const tint=(cherry?(r()<.12?fresh:blossom[Math.floor(r()*blossom.length)]):green).clone().multiplyScalar(shade);if(cherry)tint.g*=.98+r()*.04;else{tint.g*=.97+r()*.08;tint.b*=.8+r()*.2;}
  const shading=normal.clone().multiplyScalar(.5).addScaledVector(outward,.5).normalize();
  for(let j=0;j<12;j++)corners[i*12+j]=i*5+tris[j];
  blade.forEach((point,j)=>{v.fromArray(point).applyMatrix4(m);const o=i*15+j*3;pos[o]=v.x;pos[o+1]=v.y;pos[o+2]=v.z;nor[o]=shading.x;nor[o+1]=shading.y;nor[o+2]=shading.z;col[o]=tint.r;col[o+1]=tint.g;col[o+2]=tint.b;});
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('normal',new T.BufferAttribute(nor,3));g.setAttribute('color',new T.BufferAttribute(col,3));g.setIndex(new T.BufferAttribute(corners,1));return g;
}

/** A modelled leaf blade's length at reference size (modelledLeaves: 0.1–0.2 m). */
const LEAF=.15;
/** A modelled tree whose leaves would each cover fewer pixels than this is drawn as its leaf-card crown (drawTrees). */
export const LEAF_PIXELS=1.5;
/** One archetype's trees: where each stands, and the draws that show them (drawTrees). */
type TreeSet={kind:TreeKind;matrices:T.Matrix4[];colors:T.Color[];summer:T.Color[];bare?:boolean;origins:T.Vector3[];centres:T.Vector3[];radii:number[];leaf:number[];crowns:T.InstancedMesh[];/** The modelled leaves, and the same for trees seen close (LEAF_CLOSE) and nearest (LEAF_EDGE). */solid?:T.InstancedMesh;close?:T.InstancedMesh;edged?:T.InstancedMesh;bark:T.InstancedMesh;/** The finer branches of a tree that sheds, shown bare. */boughs?:T.InstancedMesh;lod?:T.InstancedMesh[];order:Map<T.InstancedMesh,number[]>};
/** Draws `count` but casts shadows from every instance. The WebGPU renderer calls onBeforeRender inside its shadow pass
 * as well, after onBeforeShadow. */
function drawnCount(mesh:T.InstancedMesh,total:number,casts:boolean){
 mesh.userData.instances=total;mesh.userData.drawn=total;
 let casting=false;
 mesh.onBeforeRender=()=>{mesh.count=casting?total:mesh.userData.drawn as number;};
 if(casts){mesh.onBeforeShadow=()=>{casting=true;mesh.count=total;};mesh.onAfterShadow=()=>{casting=false;};}
}

/** Instances trees by archetype. Returns a group with one leaf and one bark draw per archetype; near modelled trees also
 * get a leaf-card crown for when they are too far away for single leaves to show (drawTrees). `shadows`: false for woods beyond the sun's shadow map. */
export function buildTrees(specs:TreeSpec[],materials:FoliageMaterials,name:string,shadows=true){
 const group=new T.Group();group.name=name;
 const context=!name.startsWith('garden-trees');
 // Trees with a `part` go into a child group of that name, so they can be shown and hidden on their own; they share
 // their archetypes with the rest.
 const parts=new Map<string,T.Group>([['',group]]);
 const partOf=(part='')=>{let g=parts.get(part);if(!g){g=new T.Group();g.name=part;g.userData.treeSets=[];group.add(g);parts.set(part,g);}return g;};
 const byKey=new Map<string,TreeSpec[]>();
 for(const s of specs){const key=`${s.kind}-${s.far?'far':'near'}-${s.seed%3}`;(byKey.get(key)??byKey.set(key,[]).get(key)!).push(s);}
 const q=new T.Quaternion(),sets:TreeSet[]=[];group.userData.treeSets=sets;
 for(const [key,all] of byKey){
  const [kind,detail,variant]=key.split('-') as [TreeKind,string,string];
  const seed=9173+Number(variant)*7919+kind.length*31,arch=archetype(kind,detail==='far',seed,materials.style,context);
  // Modelled trees keep a leaf-card crown of the same archetype for distance; it casts no shadow (the modelled tree
  // does) and the path tracer never sees it.
  const far=arch.solid?archetype(kind,false,seed,'hybrid',context):undefined;far?.bark.dispose();far?.boughs?.dispose();
  const byPart=new Map<string,TreeSpec[]>();for(const s of all)(byPart.get(s.part??'')??byPart.set(s.part??'',[]).get(s.part??'')!).push(s);
  for(const [part,list] of byPart){
  const bark=new T.InstancedMesh(arch.bark,kind==='birch'?materials.birchBark:materials.bark,list.length);bark.name='tree-bark';
  const fine=arch.boughs&&new T.InstancedMesh(arch.boughs,bark.material,list.length);if(fine){fine.name='tree-boughs';fine.visible=false;fine.userData.shown=false;fine.userData.skipPhotographic=true;}
  const crowns:T.InstancedMesh[]=[];
  const sheds=!EVERGREEN.includes(kind),cardLeaves=sheds?materials.fall.leaves:materials.leaves,cardDepth=sheds?materials.fall.depth:materials.depth;
  if(arch.leaves){const leaves=new T.InstancedMesh(arch.leaves,cardLeaves,list.length);leaves.name='tree-leaf-cards';leaves.customDepthMaterial=cardDepth;crowns.push(leaves);}
  if(arch.core){const core=new T.InstancedMesh(arch.core,materials.core,list.length);core.name='tree-crown-core';crowns.push(core);}
  let solid:T.InstancedMesh|undefined,close:T.InstancedMesh|undefined,edged:T.InstancedMesh|undefined;
  if(arch.solid){solid=new T.InstancedMesh(arch.solid,materials.solid,list.length);solid.name='tree-leaves';crowns.push(solid);close=new T.InstancedMesh(arch.solid,materials.close,list.length);close.name='tree-leaves-close';edged=new T.InstancedMesh(arch.solid,materials.edged,list.length);edged.name='tree-leaves-edged';}
  let lod:T.InstancedMesh[]|undefined;
  if(far){
   lod=[];
   if(far.core){const core=new T.InstancedMesh(far.core,materials.core,list.length);core.name='tree-lod-core';lod.push(core);}
   if(far.leaves){const cards=new T.InstancedMesh(far.leaves,cardLeaves,list.length);cards.name='tree-lod-cards';cards.customDepthMaterial=cardDepth;lod.push(cards);}
  }
  const set:TreeSet={kind,matrices:[],colors:[],summer:[],origins:[],centres:[],radii:[],leaf:[],crowns,solid,close,edged,bark,boughs:fine,lod,order:new Map()};
  for(const s of list){
   const r=random(s.seed);
   q.setFromAxisAngle(new T.Vector3(0,1,0),r()*Math.PI*2);
   const [refH,refR]=REF[kind],origin=new T.Vector3(s.x,s.base??0,s.z),scale=new T.Vector3(s.r/refR,s.height/refH,s.r/refR);
   const matrix=new T.Matrix4().compose(origin,q,scale);
   // A lean shears the tree over its foot: each point moves in proportion to its height.
   if(s.lean)matrix.premultiply(new T.Matrix4().makeTranslation(-origin.x,-origin.y,-origin.z)).premultiply(new T.Matrix4().makeShear(0,0,s.lean[0]/s.height,s.lean[1]/s.height,0,0)).premultiply(new T.Matrix4().makeTranslation(origin.x,origin.y,origin.z));
   set.matrices.push(matrix);set.origins.push(origin);
   set.centres.push(new T.Vector3(s.x+(s.lean?.[0]??0)*.55,(s.base??0)+s.height*.55,s.z+(s.lean?.[1]??0)*.55));set.radii.push(Math.max(s.height,s.r*2)*.62);set.leaf.push(LEAF*Math.max(scale.x,scale.y));
   // Blossom stays near white; leaves vary in green.
   const hue=kind==='pine'||kind==='mugo'?.9:kind==='spruce'?.82+r()*.12:kind==='woodland'?.72+r()*.3:kind==='cherry'?.95+r()*.08:.85+r()*.3;
   const color=kind==='cherry'?new T.Color().setRGB(hue,hue*(.97+r()*.04),hue*(.98+r()*.04)):new T.Color().setRGB(hue,hue*(.97+r()*.06),hue*(.85+r()*.2));if(s.tint)color.multiply(new T.Color().setRGB(...s.tint));set.colors.push(color);set.summer.push(color.clone());
  }
  const extra=close&&edged?[close,edged]:[];
  for(const c of [...crowns,...lod??[],...extra])c.userData.sway='leaf';
  const home=partOf(part);
  for(const mesh of [...crowns,bark,...fine?[fine]:[],...lod??[],...extra]){
   const main=!lod?.includes(mesh)&&!extra.includes(mesh),casts=main&&shadows;
   set.matrices.forEach((m,i)=>{mesh.setMatrixAt(i,m);if(mesh!==bark&&mesh!==fine)mesh.setColorAt(i,set.colors[i]);});
   mesh.castShadow=casts;mesh.receiveShadow=true;mesh.computeBoundingSphere();drawnCount(mesh,list.length,casts);
   if(!main){mesh.userData.skipPhotographic=true;mesh.userData.drawn=0;mesh.count=0;}
   home.add(mesh);
  }
  (home.userData.treeSets as TreeSet[]).push(set);
  }
 }
 return group;
}

const EVERGREEN:TreeKind[]=['pine','mugo','spruce'];
/** The year in the trees that shed, by day of the year: leaves open over `flush` (the first of April to mid-May), turn
 * over `turn` (mid-September to late October) and are down by the end of `fall` (late November). Each tree runs up to
 * `spread` days early or late. `patches`: how finely a leaf card thins (cells across the leaf atlas); `bare`: the share
 * of a card that is gone once the leaves are down, the rest the few that hang on. Those go too over `late` (December),
 * leaving the limbs alone, and bud over `bud` (March) to what the flush opens from. */
/** The colour of a bare tree's twigs (linear), before each tree's own shade. */
const TWIGS=['0.19','0.155','0.13'];
export const SHED={flush:[91,135],turn:[258,300],fall:[300,330],late:[335,360],bud:[60,91],spread:16,patches:14,bare:.72};
const TWIG=[1.3,.55,.9],FRESH=[1.22,1.2,.7],RUSSET=[1.7,.8,.45],YELLOW=[2.3,1.55,.5],ORANGE=[2.6,1.1,.4],RED=[2.6,.62,.5];
const ramp=(v:number,[a,b]:number[])=>T.MathUtils.smoothstep(v,a,b),blend=(a:number[],b:number[],t:number)=>a.map((v,i)=>v+(b[i]-v)*t);
/** How much of its leaf a tree has shed on `day`: 1 in winter, 0 from mid-May to late October. */
export const shedOn=(day:number)=>day<SHED.flush[1]?1-ramp(day,[SHED.flush[0],SHED.flush[0]+30]):ramp(day,SHED.fall);
/** What `day` does to a leaf's summer colour, as a gain per channel; `vary` (0–1) is the tree's own timing and shade. */
export function leafTint(kind:TreeKind,day:number,vary:number){
 const d=day+(vary-.5)*2*SHED.spread,autumn=kind==='birch'?YELLOW:kind==='maple'?RED:kind==='cherry'?[1,.55,.3]:blend(YELLOW,ORANGE,vary*7%1);
 if(d<SHED.flush[1])return blend(blend(TWIG,kind==='cherry'?[1,1,1]:FRESH,ramp(d,[SHED.flush[0],SHED.flush[0]+14])),[1,1,1],ramp(d,[SHED.flush[0]+14,SHED.flush[1]]));
 return blend(blend(blend([1,1,1],autumn,ramp(d,SHED.turn)),kind==='cherry'?[.8,.5,.3]:RUSSET,.7*ramp(d,SHED.fall)),TWIG,ramp(d,[SHED.fall[1]-12,SHED.fall[1]+8]));
}
/** Sets the trees under `root` to `day` of the year: the colour of each tree that sheds, and how much leaf it carries.
 * In winter such a tree shows its limbs through thinned leaf cards, bare of them from late December to March, and its
 * solid crown and modelled leaves are put away; the path tracer then sees the limbs alone. Evergreens, hedges and shrubs keep their leaf. */
export function seasonTrees(root:T.Object3D,materials:FoliageMaterials,day:number){
 const shed=shedOn(day),bare=shed>.5,gone=shed*(1+.5*(day<SHED.bud[1]?1-ramp(day,SHED.bud):ramp(day,SHED.late)));materials.fall.shed.value=gone;
 // Once the last leaves are down the cards are the limbs' twigs (foliageMaterials, uTwig), each tree a little lighter or darker.
 const twigs=gone*SHED.bare>=1.06;materials.fall.twig.value=twigs?1:0;
 root.traverse(o=>{
  ((o.userData.treeSets??[]) as TreeSet[]).forEach((set,k)=>{
   if(EVERGREEN.includes(set.kind))return;
   set.summer.forEach((c,i)=>{const phase=(i*.618+k*.237+set.kind.length*.11)%1;if(twigs){set.colors[i].setScalar(.8+.5*phase);return;}const [r,g,b]=leafTint(set.kind,day,phase);set.colors[i].setRGB(c.r*r,c.g*g,c.b*b);});
   set.order.clear();set.bare=bare;
   if(set.boughs){set.boughs.visible=set.boughs.userData.shown=bare;set.boughs.userData.skipPhotographic=!bare;set.boughs.userData.season=day;}
   for(const mesh of [...set.crowns,...set.lod??[],...(set.close?[set.close]:[]),...(set.edged?[set.edged]:[])]){
    const card=mesh.material===materials.fall.leaves,lod=!!set.lod?.includes(mesh);
    if(!card)mesh.visible=!bare;else{mesh.visible=true;mesh.userData.skipPhotographic=bare||lod;if(lod)mesh.castShadow=bare;}
    mesh.userData.shown=mesh.visible;mesh.userData.season=day;
   }
  });
 });
}
// On WebGL the wind phase comes from world position, so we can pack
// bark and crowns independently. The shadow callbacks still draw the entire
// array. Keep the original order in the visible prefix and every omitted
// instance in the tail. WebGPU uses the instance number for wind instead.
const tightOrder:number[]=[],omitted:number[]=[];
const localClip=new T.Frustum(),localProjection=new T.Matrix4(),partMatrix=new T.Matrix4(),partBounds=new T.Box3();
function visibleParts(set:TreeSet,mesh:T.InstancedMesh,order:number[],drawn:number,camera:T.Camera){
 const geometry=mesh.geometry;
 if(!geometry.boundingBox)geometry.computeBoundingBox();
 partBounds.copy(geometry.boundingBox!).expandByScalar(.11);
 tightOrder.length=omitted.length=0;
 for(let i=0;i<drawn;i++){
  const j=order[i];
  // If the centre is on screen there is no need for the more expensive
  // bounds test. Keeping an uncertain instance is always safe.
  if(frusta[0].containsPoint(set.centres[j])){tightOrder.push(j);continue;}
  partMatrix.multiplyMatrices(mesh.matrixWorld,set.matrices[j]);
  localClip.setFromProjectionMatrix(localProjection.multiplyMatrices(viewProjection,partMatrix),camera.coordinateSystem);
  (localClip.intersectsBox(partBounds)?tightOrder:omitted).push(j);
 }
 const kept=tightOrder.length;
 if(kept!==drawn){
  tightOrder.push(...omitted);
  for(let i=drawn;i<order.length;i++)tightOrder.push(order[i]);
 }
 return kept;
}
/** Writes each draw's instances in `order`, the drawn ones first; uploads only when the order changed. */
function arrange(set:TreeSet,mesh:T.InstancedMesh,order:number[],drawn:number,tight?:T.Camera){
 if(tight&&drawn){
  const kept=visibleParts(set,mesh,order,drawn,tight);
  if(kept!==drawn){order=tightOrder;drawn=kept;}
 }
 const previous=set.order.get(mesh);mesh.userData.drawn=drawn;mesh.count=drawn;
 // An instanced mesh of none still costs a draw; one that casts shadows is needed for them (drawnCount).
 if(!mesh.castShadow)mesh.visible=drawn>0&&mesh.userData.shown!==false;
 if(previous?.length===drawn){
  let i=0;while(i<drawn&&previous[i]===order[i])i++;
  if(i===drawn)return;
 }
 set.order.set(mesh,order.slice(0,drawn));
 order.forEach((j,i)=>{mesh.setMatrixAt(i,set.matrices[j]);if(mesh.instanceColor)mesh.setColorAt(i,set.colors[j]);});
 mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
}
const sphere=new T.Sphere(),viewProjection=new T.Matrix4();
const clusteredCrowns=new WeakMap<TreeSet,Uint8Array>();
const treeLists=new WeakMap<T.Object3D,TreeSet[]>(),frusta:T.Frustum[]=[];
const from=new T.Vector3(),near:number[]=[],close:number[]=[],edged:number[]=[],far:number[]=[],rest:number[]=[],order:number[]=[];
function sequence(a:number[],b:number[],c:number[],d:number[]){
 order.length=0;order.push(...a,...b,...c,...d,...rest);return order;
}
/** Each tree under `root` with a world box holding its trunk, crown and leaf-card crown, a little grown for the breeze;
 * `set` and `index` name it to drawTrees' `hidden`. */
export function treeBoxes(root:T.Object3D){
 const out:{set:object;index:number;box:T.Box3}[]=[];
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  for(const set of (o.userData.treeSets??[]) as TreeSet[]){
   const local=new T.Box3();
   for(const mesh of [set.bark,...set.crowns,...set.lod??[]]){mesh.geometry.computeBoundingBox();local.union(mesh.geometry.boundingBox!);}
   local.expandByVector(local.getSize(new T.Vector3()).multiplyScalar(.03));
   const world=new T.Matrix4();
   set.matrices.forEach((m,index)=>out.push({set,index,box:local.clone().applyMatrix4(world.multiplyMatrices(o.matrixWorld,m))}));
  }
 });
 return out;
}
/** Draws only the trees some camera in `cameras` can see; near modelled trees whose leaves would cover under LEAF_PIXELS
 * pixels, seen from `eye`'s camera with `pixel` radians a pixel, are drawn as their leaf-card crowns. `hidden`: trees
 * known to be out of the first camera's sight (tree-occlusion.ts) are left out unless another camera sees them. Shadows
 * still come from every tree (drawnCount). Returns how many trees are drawn, and how, and how many `hidden` left out. */
export function drawTrees(root:T.Object3D,cameras:T.Camera[],pixel:number,eye:T.Camera,hidden?:(set:object,index:number)=>boolean,trimWebGL=false,clustered=false){
 // Tree stands are fixed at construction. Seasons and camera changes mutate the sets in place.
 let sets=treeLists.get(root);
 if(!sets){sets=[];root.traverse(o=>{if(o.userData.treeSets)sets!.push(...o.userData.treeSets);});treeLists.set(root,sets);}
 cameras.forEach((c,i)=>{
  c.updateMatrixWorld();
  (frusta[i]??=new T.Frustum()).setFromProjectionMatrix(viewProjection.multiplyMatrices(c.projectionMatrix,c.matrixWorldInverse),c.coordinateSystem);
 });
 eye.getWorldPosition(from);
 const tight=trimWebGL&&cameras.length===1?cameras[0]:undefined;
 let drawn=0,farDrawn=0,lodDrawn=0,left=0;
 for(const set of sets){
   near.length=close.length=edged.length=far.length=rest.length=0;
   const fine=!!set.close&&!!(set.close.material as T.Material).userData.detailed;
   // In the exterior view, use the lit, season-aware crown when even its
   // nearest blades are small. Separate thresholds prevent flicker as the
   // camera moves back and forth near the transition.
   let cards:Uint8Array|undefined;
   if(clustered&&set.lod&&cameras.length===1){
    cards=clusteredCrowns.get(set);
    if(!cards){cards=new Uint8Array(set.matrices.length);clusteredCrowns.set(set,cards);}
   }
   for(let i=0;i<set.matrices.length;i++){
    sphere.set(set.centres[i],set.radii[i]);
    let others=false;for(let j=1;j<cameras.length;j++)if(frusta[j].intersectsSphere(sphere)){others=true;break;}
    if(!others&&!frusta[0].intersectsSphere(sphere)){rest.push(i);continue;}
    if(!others&&hidden?.(set,i)){rest.push(i);left++;continue;}
    const size=set.leaf[i]/(set.origins[i].distanceTo(from)*pixel);
    const nearest=fine||cards?set.leaf[i]/(Math.max(.5,set.centres[i].distanceTo(from)-set.radii[i])*pixel):Infinity;
    if(cards)cards[i]=nearest<(cards[i]?4:3.5)?1:0;
    if(set.lod&&(set.bare||size<LEAF_PIXELS||cards?.[i]))far.push(i);
    else if(fine&&nearest>=LEAF_EDGE)edged.push(i);
    else if(fine&&size>=LEAF_CLOSE)close.push(i);
    else near.push(i);
   }
   // The outline goes by the nearest leaves, at the crown's near side: a view from under a tree is far from its foot.
   // The plain modelled leaves leave out the trees drawn close; every other part of a modelled tree is drawn for all.
   const full=near.length+close.length+edged.length;
   sequence(near,close,edged,far);
   for(const c of set.crowns)arrange(set,c,order,c===set.solid?near.length:full,tight);
   arrange(set,set.bark,order,full+far.length,tight);if(set.boughs)arrange(set,set.boughs,order,full+far.length,tight);
   if(set.close)arrange(set,set.close,sequence(close,near,edged,far),close.length,tight);
   if(set.edged)arrange(set,set.edged,sequence(edged,near,close,far),edged.length,tight);
   if(set.lod){sequence(far,near,close,edged);for(const c of set.lod)arrange(set,c,order,far.length,tight);}
   drawn+=full+far.length;lodDrawn+=far.length;if(!set.lod)farDrawn+=near.length;
 }
 return {drawn,farDrawn,lod:lodDrawn,hidden:left};
}

/**
 * The main tree list includes anything the pool could reflect. Only a small
 * subset belongs in the cropped mirror. Keep its instance streams independent
 * since WebGPU can synchronize a buffer just once per animation frame.
 * Use only after drawTrees and never while a shadow map needs refreshing.
 */
export function treeReflection(root:T.Object3D){
 const clip=new T.Frustum(),projection=new T.Matrix4(),bound=new T.Sphere();
 const copies=new Map<T.InstancedMesh,T.InstancedMesh>(),hidden:T.InstancedMesh[]=[],keep:number[]=[];
 const show=(set:TreeSet,source:T.InstancedMesh,indices:number[])=>{
  if(!source.visible||!source.parent||!indices.length)return;
  keep.length=0;
  for(let i=0;i<indices.length;i++){
   const k=indices[i];
   if(clip.intersectsSphere(bound.set(set.centres[k],set.radii[k])))keep.push(i);
  }
  if(keep.length===indices.length)return;
  hidden.push(source);source.visible=false;
  if(!keep.length)return;
  let part=copies.get(source);
  if(!part){
   part=new T.InstancedMesh(source.geometry,source.material,source.instanceMatrix.count);
   part.name=source.name;part.frustumCulled=false;part.matrixAutoUpdate=false;
   if(source.instanceColor)part.instanceColor=new T.InstancedBufferAttribute(new Float32Array(source.instanceColor.count*3),3);
   copies.set(source,part);
  }
  part.receiveShadow=source.receiveShadow;part.material=source.material;part.layers.mask=source.layers.mask;
  part.matrix.copy(source.matrix);part.matrixWorld.copy(source.matrixWorld);part.count=keep.length;
  for(let i=0;i<keep.length;i++){
   part.instanceMatrix.copyAt(i,source.instanceMatrix,keep[i]);
   if(part.instanceColor&&source.instanceColor)part.instanceColor.copyAt(i,source.instanceColor,keep[i]);
  }
  part.instanceMatrix.needsUpdate=true;if(part.instanceColor)part.instanceColor.needsUpdate=true;
  source.parent.add(part);
 };
 return {
  draw(camera:T.Camera,render:()=>void){
   clip.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem);
   try{
    for(const set of treeLists.get(root)??[])for(const [source,indices] of set.order)show(set,source,indices);
    render();
   }finally{
    for(const source of hidden){copies.get(source)?.removeFromParent();source.visible=true;}
    hidden.length=0;
   }
  },
  dispose(){for(const m of copies.values())m.dispose();copies.clear();},
 };
}

/** A clipped garden hedge: a solid, gently lumpy body, with leaf cards in the detailed model. */
export function buildHedge(runs:[T.Vector2Like,T.Vector2Like][],options:{width:number;height:number;inset:number;needles?:boolean},materials?:FoliageMaterials){
 const group=new T.Group();group.name='three-sided-garden-boundary-hedge';
 const r=random(386),bodies:T.BufferGeometry[]=[],out={p:[] as number[],n:[] as number[],uv:[] as number[],c:[] as number[]};
 const {width:w,height:h,inset}=options,profile:[number,number][]=[];
 for(let i=0;i<=12;i++){const a=i/12*Math.PI;profile.push([Math.cos(a)*w/2*(i===0||i===12?1:1.02),i===0||i===12?0:h-(1-Math.sin(a))*.32]);}
 for(const [a,b] of runs){
  const dx=b.x-a.x,dz=b.y-a.y,len=Math.hypot(dx,dz),tx=dx/len,tz=dz/len,nx=-tz,nz=tx;
  const steps=Math.ceil(len/.45),pos:number[]=[],idx:number[]=[];
  for(let s=0;s<=steps;s++){
   const t=s/steps,cx=a.x+dx*t-tz*inset,cz=a.y+dz*t+tx*inset;
   for(const [px,py] of profile){
    const bulge=1+.06*Math.sin(t*len*1.7+py*3)+.05*Math.sin(t*len*4.1+px*5)*(py>0?1:0);
    pos.push(cx+nx*px*bulge,py*(py>0?1+.03*Math.sin(t*len*2.3):1),cz+nz*px*bulge);
   }
  }
  const k=profile.length;
  for(let s=0;s<steps;s++)for(let i=0;i<k-1;i++){const a0=s*k+i,a1=a0+1,b0=a0+k,b1=b0+1;idx.push(a0,b0,a1,a1,b0,b1);}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals();bodies.push(g.toNonIndexed());g.dispose();
  // Closed ends: a fan over the profile, facing out along the run.
  for(const [s,out] of [[0,-1],[steps,1]] as const){const ring=pos.slice(s*k*3,(s+1)*k*3),cx=(ring[0]+ring[(k-1)*3])/2,cz=(ring[2]+ring[(k-1)*3+2])/2,cap:number[]=[];
   for(let i=0;i<k-1;i++){const a=new T.Vector3().fromArray(ring,i*3),b=new T.Vector3().fromArray(ring,i*3+3),c=new T.Vector3(cx,0,cz);
    const facing=new T.Vector3().subVectors(a,c).cross(new T.Vector3().subVectors(b,c)).dot(new T.Vector3(tx*out,0,tz*out));cap.push(...c.toArray(),...(facing>0?[...a.toArray(),...b.toArray()]:[...b.toArray(),...a.toArray()]));}
   const e=new T.BufferGeometry();e.setAttribute('position',new T.Float32BufferAttribute(cap,3));e.computeVertexNormals();bodies.push(e);}
  if(materials){
   // A low clipped hedge (a yew along a terrace) carries finer leaves, more of them, down to its foot.
   const fine=Math.min(1,h/1.2),lift=Math.min(.2,h*.15),count=Math.round(len*(w+h*2)*4.2/(fine*fine));
   for(let i=0;i<count;i++){
    // Over the whole section: both sides from the ground up, and the rounded top.
    const t=r(),side=r(),up=r(),[px,py]=side<2*h/(2*h+w*1.6)?[(up<.5?-1:1)*w/2,lift+r()*(h-lift-Math.min(.3,h*.25))]:profile[1+Math.floor(r()*(k-2))],cx=a.x+dx*t-tz*inset,cz=a.y+dz*t+tx*inset;
    const center=new T.Vector3(cx+nx*px*1.04,Math.max(lift,py*1.01),cz+nz*px*1.04),axis=new T.Vector3(cx,h*.45,cz);
    const normal=center.clone().sub(axis).normalize().add(new T.Vector3(r()-.5,r()-.5,r()-.5).multiplyScalar(.7)).normalize();
    const shade=.62+r()*.3;card(center,normal,(.7+r()*.35)*fine,r()*Math.PI*2,options.needles?cells.pine:cells.hedge,r()<.5,axis,new T.Color(shade,shade,shade*.9),out);
   }
  }
 }
 const bodyMaterial=new T.MeshStandardMaterial({color:'#526a3c',roughness:1});bodyMaterial.userData.hedgeBody=true;if(materials?.style==='leaves')addShaderFeature(bodyMaterial,crownLeaves);
 const body=new T.Mesh(mergeGeometries(bodies)!,bodyMaterial);body.name='hedge-body';body.castShadow=true;body.receiveShadow=true;group.add(body);
 bodies.forEach(g=>g.dispose());
 if(materials&&out.p.length){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(out.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(out.uv,2));g.setAttribute('color',new T.Float32BufferAttribute(out.c,3));
  const shell=new T.Mesh(g,materials.leaves);shell.name='hedge-leaf-cards';shell.castShadow=true;shell.receiveShadow=true;shell.customDepthMaterial=materials.depth;group.add(shell);
  bodyMaterial.color.set(options.needles?'#34481f':'#243a1b');
 }
 return group;
}

/** A shell of leaf cards over small domed shrubs (roses in a bed), as a clipped hedge carries: [x, z, radius, height].
 * A shrub larger than a rose takes cards in proportion to its surface. */
export function shrubLeaves(shrubs:[number,number,number,number][],materials:FoliageMaterials){
 const r=random(613),out={p:[] as number[],n:[] as number[],uv:[] as number[],c:[] as number[]};
 for(const [x,z,rad,h] of shrubs){
  const axis=new T.Vector3(x,h*.4,z),cards=rad>.5?Math.round(44*rad*(rad+h)/.3):44;
  for(let i=0;i<cards;i++){
   const theta=r()*Math.PI*2,up=Math.sqrt(r())*.95,round=Math.sqrt(1-up*up);
   const center=new T.Vector3(x+Math.cos(theta)*round*rad,.03+up*h,z+Math.sin(theta)*round*rad);
   const normal=center.clone().sub(axis).normalize().add(new T.Vector3(r()-.5,r()-.5,r()-.5).multiplyScalar(.7)).normalize();
   const shade=.6+r()*.3;card(center,normal,.2+r()*.1,r()*Math.PI*2,cells.hedge,r()<.5,axis,new T.Color(shade,shade,shade*.9),out);
  }
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(out.p,3));g.setAttribute('normal',new T.Float32BufferAttribute(out.n,3));g.setAttribute('uv',new T.Float32BufferAttribute(out.uv,2));g.setAttribute('color',new T.Float32BufferAttribute(out.c,3));
 const shell=new T.Mesh(g,materials.leaves);shell.name='shrub-leaf-cards';shell.castShadow=true;shell.receiveShadow=true;shell.customDepthMaterial=materials.depth;return shell;
}

/** Applies the leaf atlas and bark set once textures exist. */
export function finishFoliage(root:T.Object3D,leaf:{color:T.Texture;normal:T.Texture},bark:{color:T.Texture;normal:T.Texture;metres?:number}){
 // A scanned bark set covers its own real size rather than one tile.
 if(bark.metres)for(const t of [bark.color,bark.normal])t.repeat.setScalar(BARK_TILE/bark.metres);
 const done=new Set<T.Material>();
 root.traverse(o=>{
  const mesh=o as T.Mesh;if(!mesh.isMesh)return;
  for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
   if(done.has(m))continue;done.add(m);
   if(m.userData.foliage==='leaves'&&m instanceof T.MeshStandardMaterial){m.map=leaf.color;m.normalMap=leaf.normal;m.normalScale.set(.6,.6);m.needsUpdate=true;}
   if(m.userData.foliage==='bark'&&m instanceof T.MeshStandardMaterial){m.map=bark.color;m.normalMap=bark.normal;m.needsUpdate=true;}
  }
  if(mesh.customDepthMaterial instanceof T.MeshDepthMaterial&&!done.has(mesh.customDepthMaterial)){done.add(mesh.customDepthMaterial);mesh.customDepthMaterial.map=leaf.color;mesh.customDepthMaterial.needsUpdate=true;}
 });
}
