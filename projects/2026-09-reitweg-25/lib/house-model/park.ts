import * as T from 'three';
import {mergeGeometries,mergeVertices} from 'three/addons/utils/BufferGeometryUtils.js';
import {pixels} from './alpine-terrain';
import {persistent} from './downloads';
import {finishSurfaces,type SurfaceTextures} from './surface-materials';
import {COUNTRY} from './open-country';
import {buildTrees,leafTint,shedOn,seasonTrees,treesAdded,type FoliageMaterials,type TreeSpec} from './foliage';
import {GRASS_SHEEN,litAsLawn,meadowYear,tuftGeometry} from './meadow';
import {EAST_TREES} from './site-data';
import data from './park.json';

/** Bernrieder Park, 89 ha between the house and the lake (scripts/panorama/7-park.py): its ground, 5,000 trees each where
 * and as tall as the canopy height map has it, paths, benches, jetty and shore. Only what is near is drawn in full: trees
 * within `close` metres of the camera as the garden's own, to `cards` metres as their lighter crowns, beyond that as an
 * outline with a few sprays of leaves; grass grows within `grass` metres. */
export const PARK={close:42,cards:125,grass:26,tuft:.42,/** Short grass at one's feet: how far, how closely. */turf:11,blade:.15,cell:300,/** Trees this near the house are the garden setting's own. */own:120};
const [I0,I1,J0,J1,SUB]=data.grid,POST=COUNTRY.half/90,X0=-COUNTRY.half+I0*POST,X1=-COUNTRY.half+I1*POST,Z0=-COUNTRY.half+J0*POST,Z1=-COUNTRY.half+J1*POST;
const NX=(I1-I0)*SUB+1,NZ=(J1-J0)*SUB+1,STEP=POST/SUB;
/** Places to stand: where, and what to look at. Heights are above the park's ground. */
export const PARK_SPOTS:Record<string,{at:[number,number];to:[number,number]}>={
 gate:{at:[92,-30],to:[180,-20]},oaks:{at:[165,-150],to:[215,-215]},wood:{at:[345,75],to:[352,20]},meadow:{at:[545,60],to:[330,130]},shore:{at:[713,476],to:[650,548]},south:{at:[205,420],to:[330,330]},
};
const outline=data.outline;
const within=(x:number,z:number)=>{let on=false;for(let i=0,j=outline.length-2;i<outline.length;j=i,i+=2){const [ax,az,bx,bz]=[outline[i],outline[i+1],outline[j],outline[j+1]];if(az>z!==bz>z&&x<(bx-ax)*(z-az)/(bz-az)+ax)on=!on;}return on;};
/** What the open country leaves to the park: the ground of its box, and the trees inside its outline. */
export const parkLand={covers:(x:number,z:number)=>x>X0&&x<X1&&z>Z0&&z<Z1,holds:(x:number,z:number)=>parkLand.covers(x,z)&&Math.hypot(x,z)>PARK.own&&within(x,z)};
/** The ground's picture holds its color as a share of the lawn's average, divided by this. */
const GAIN=2.2;
const TREE=[7,20,7] as const;
/** A whole tree in outline, 7 m of crown radius and 20 m tall, so that its material's clusters of leaves (foliage.ts, CROWN) keep their size: a trunk and a crown of several lobes, or a spruce's ragged
 * tiers; darker underneath and in the hollows. */
function outlineTree(spruce:boolean,light:boolean){
 const crown=spruce?new T.ConeGeometry(.95,.95,9,9).translate(0,.52,0).toNonIndexed():mergeVertices(new T.IcosahedronGeometry(1,light?2:4).deleteAttribute('normal').deleteAttribute('uv')),p=crown.attributes.position,colours=new Float32Array(p.count*3),v=new T.Vector3();
 const lobes=Array.from({length:22},(_,i)=>{const y=1-2*(i+.5)/22,a=i*2.399963+.7*Math.sin(i*5.1);return new T.Vector3(Math.cos(a)*Math.sqrt(1-y*y),y,Math.sin(a)*Math.sqrt(1-y*y));});
 for(let i=0;i<p.count;i++){
  v.fromBufferAttribute(p,i);let shade:number;
  if(spruce){const a=Math.atan2(v.z,v.x),h=v.y,tier=(h*9)%1,k=1+.34*(.5-tier)+.16*Math.sin(a*5+Math.floor(h*9)*2.1);v.x*=k;v.z*=k;v.y-=.03*Math.hypot(v.x,v.z);shade=.42+.6*h-.3*tier;}
  else{
   // Lobes: the nearest of 22 points on the sphere swells the crown round it, with a dark cleft between two.
   const u=v.clone().normalize();let first=9,second=9,own=0;
   lobes.forEach((l,n)=>{const d=l.distanceTo(u);if(d<first){second=first;first=d;own=n;}else if(d<second)second=d;});
   const cleft=T.MathUtils.smoothstep(second-first,0,.3),fine=Math.sin(u.x*23+u.y*11)*Math.sin(u.y*19+u.z*13)*Math.sin(u.z*21-u.x*9),k=(.74+.16*cleft+.13*((own*.618)%1))*(1+.07*fine);
   v.set(u.x*k,.57+u.y*k*.45,u.z*k);shade=(.34+.72*T.MathUtils.smoothstep(v.y,.12,.98))*(.42+.62*cleft)*(1+.25*fine);}
  p.setXYZ(i,v.x,v.y,v.z);shade=T.MathUtils.clamp(shade,.16,1.35);colours.fill(shade,i*3,i*3+3);
 }
 crown.deleteAttribute('normal');crown.computeVertexNormals();crown.setAttribute('color',new T.BufferAttribute(colours,3));crown.deleteAttribute('uv');
 const trunk=new T.CylinderGeometry(.045,.07,.4,5,1,true).translate(0,.2,0).toNonIndexed();trunk.deleteAttribute('uv');trunk.setAttribute('color',new T.BufferAttribute(new Float32Array(trunk.attributes.position.count*3).fill(.8),3));
 return mergeGeometries([crown.index?crown.toNonIndexed():crown,trunk])!.scale(...TREE);
}
/** A clump of short grass: seven upright blades. */
function clump(){
 const at:number[]=[],normal:number[]=[],color:number[]=[];
 for(let i=0;i<7;i++){const a=i*2.4,d=.012+.011*i,h=.62+.38*((i*5)%7)/6,w=.0052,ox=Math.cos(a)*d,oz=Math.sin(a)*d,s=a+1.2,l=.16+.05*(i%3);
  for(const [x,y,z,c] of [[ox-Math.cos(s)*w,0,oz-Math.sin(s)*w,.5],[ox+Math.cos(s)*w,0,oz+Math.sin(s)*w,.5],[ox+Math.cos(a)*l*.16,h,oz+Math.sin(a)*l*.16,1.15]]){at.push(x,y,z);normal.push(0,1,0);color.push(.125*c,.215*c,.04*c);}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));return g;
}

export function createPark(scene:T.Scene,foliage:FoliageMaterials,terrain:(x:number)=>number,light:boolean,textures:()=>SurfaceTextures|undefined){
 const group=new T.Group();group.name='bernrieder-park';group.visible=false;
 const heights=new Float32Array(NX*NZ),walkable:T.Mesh[]=[],reach=light?{close:0,cards:60}:PARK;
 const groundAt=(x:number,z:number)=>{
  const u=Math.min(NX-1.001,Math.max(0,(x-X0)/STEP)),v=Math.min(NZ-1.001,Math.max(0,(z-Z0)/STEP)),i=Math.floor(u),j=Math.floor(v),l=T.MathUtils.lerp,at=j*NX+i;
  return l(l(heights[at],heights[at+1],u-i),l(heights[at+NX],heights[at+NX+1],u-i),v-j);
 };
 let ready=false,day=253;
 let refresh:(eye:T.Vector3)=>void=()=>{},dress:(day:number)=>void=()=>{};
 return {
  group,walkable,groundAt,
  get ready(){return ready;},
  season:(d:number)=>{day=d;dress(d);},
  /** Fits what is drawn near to where the camera stands. */
  update:(eye:T.Vector3)=>{if(ready&&group.visible)refresh(eye);},
  load:async(country:(x:number,z:number)=>number)=>{
   const [stored,cover,picture]=await Promise.all([pixels('/assets/alps/park-ground.webp'),pixels('/assets/alps/park-cover.webp'),persistent(async()=>{const image=new Image();image.src='/assets/alps/park.webp';await image.decode();return image;})]);
   const [cw,ch]=data.cover;
   for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){
    const at=j*NX+i,x=X0+i*STEP,z=Z0+j*STEP,own=(stored[at*4]*256+stored[at*4+1])/100-60,rim=Math.min(i,j,NX-1-i,NZ-1-j)*STEP;
    const land=T.MathUtils.lerp(country(x,z),own,T.MathUtils.smoothstep(rim,0,60));
    heights[at]=T.MathUtils.lerp(terrain(x),land,T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(z)),COUNTRY.from,COUNTRY.from+COUNTRY.ease));
   }
   // Ground: the grid's posts, with the edge of the garden's own ground fitted in.
   {
    const lines=(from:number,n:number)=>[...Array.from({length:n},(_,i)=>from+i*STEP).filter(v=>Math.abs(Math.abs(v)-COUNTRY.from)>1.5),...[-COUNTRY.from,COUNTRY.from].filter(v=>v>from&&v<from+(n-1)*STEP)].sort((a,b)=>a-b);
    const xs=lines(X0,NX),zs=lines(Z0,NZ),w=xs.length,position=new Float32Array(w*zs.length*3),uv=new Float32Array(w*zs.length*2),index:number[]=[];
    zs.forEach((z,j)=>xs.forEach((x,i)=>{position.set([x,groundAt(x,z),z],(j*w+i)*3);uv.set([(x-X0)/(X1-X0),1-(z-Z0)/(Z1-Z0)],(j*w+i)*2);}));
    for(let j=0;j<zs.length-1;j++)for(let i=0;i<w-1;i++){
     const x=(xs[i]+xs[i+1])/2,z=(zs[j]+zs[j+1])/2;if(Math.max(Math.abs(x),Math.abs(z))<COUNTRY.from)continue;
     const a=j*w+i;index.push(a,a+w,a+1,a+1,a+w,a+w+1);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(position,3));g.setAttribute('uv',new T.BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();
    const map=new T.Texture(picture);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;map.needsUpdate=true;
    const soil=new T.MeshPhysicalMaterial({map,color:'#a0b18d',roughness:1,specularIntensity:GRASS_SHEEN});soil.userData.photo='lawn';
    const land=new T.Mesh(g,soil),set=textures();if(set)finishSurfaces(land,set,{value:0});soil.color.setScalar(GAIN);land.name='park-land';land.receiveShadow=true;land.userData.dynamic=true;group.add(land);walkable.push(land);
   }
   const solid=(parts:T.BufferGeometry[],color:string,name:string,walk=false)=>{const g=mergeGeometries(parts.map(p=>p.index?p.toNonIndexed():p))!,m=new T.Mesh(g,new T.MeshStandardMaterial({color,roughness:.95}));m.name=name;m.receiveShadow=true;m.userData.dynamic=true;group.add(m);if(walk)walkable.push(m);return m;};
   // Paths: ribbons laid on the ground, a post every 2.5 m.
   const ribbon=(lines:number[][],color:string,name:string)=>{
    const position:number[]=[],index:number[]=[];
    for(const [wide,...line] of lines){
     const run:[number,number][]=[];
     for(let i=0;i+3<line.length;i+=2){const [ax,az,bx,bz]=line.slice(i,i+4),n=Math.max(1,Math.round(Math.hypot(bx-ax,bz-az)/2.5));for(let k=i?1:0;k<=n;k++)run.push([ax+(bx-ax)*k/n,az+(bz-az)*k/n]);}
     const first=position.length/3;
     run.forEach(([x,z],i)=>{const [px,pz]=run[Math.max(0,i-1)],[qx,qz]=run[Math.min(run.length-1,i+1)],l=Math.hypot(qx-px,qz-pz)||1,nx=-(qz-pz)/l,nz=(qx-px)/l,w=wide/2*(1+.09*Math.sin(x*.9+z*.7));
      for(const s of [-1,0,1]){const a=x+nx*w*s,b=z+nz*w*s;position.push(a,groundAt(a,b)+(s?.03:.075),b);}});
     for(let i=0;i<run.length-1;i++){const a=first+i*3,inside=Math.max(Math.abs(run[i][0]),Math.abs(run[i][1]))<COUNTRY.from;if(inside)continue;index.push(a,a+1,a+3,a+3,a+1,a+4,a+1,a+2,a+4,a+4,a+2,a+5);}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();
    const paths=new T.Mesh(g,new T.MeshPhysicalMaterial({color,roughness:1,specularIntensity:.2,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4}));paths.name=name;paths.receiveShadow=true;paths.userData.dynamic=true;group.add(paths);
   };
   ribbon(data.paths as number[][],'#a3937a','park-paths');ribbon((data.shore as number[][]).map(l=>[4.5,...l]),'#a59c88','park-beach');
   // Benches face away from the nearest path's far side; the jetty and the three buildings as the map outlines them.
   {
    const box=(w:number,h:number,d:number,x:number,y:number,z:number)=>new T.BoxGeometry(w,h,d).translate(x,y,z),seat=mergeGeometries([box(1.8,.05,.42,0,.45,0),box(1.8,.36,.05,0,.76,-.22),box(.08,.45,.4,-.7,.22,0),box(.08,.45,.4,.7,.22,0)])!;
    const benches=new T.InstancedMesh(seat,new T.MeshStandardMaterial({color:'#6b5238',roughness:.9}),data.benches.length),pose=new T.Object3D();
    data.benches.forEach(([x,z],i)=>{let best=1e9,ax=0,az=1;for(const [,...l] of data.paths as number[][])for(let k=0;k<l.length;k+=2){const d=Math.hypot(l[k]-x,l[k+1]-z);if(d<best){best=d;ax=l[k]-x;az=l[k+1]-z;}}pose.position.set(x,groundAt(x,z),z);pose.rotation.y=Math.atan2(ax,az);pose.updateMatrix();benches.setMatrixAt(i,pose.matrix);});
    benches.name='park-benches';benches.castShadow=benches.receiveShadow=true;benches.userData.dynamic=true;group.add(benches);
    const decks:T.BufferGeometry[]=[];
    for(const l of data.piers)for(let k=0;k+3<l.length;k+=2){const [ax,az,bx,bz]=l.slice(k,k+4),n=Math.hypot(bx-ax,bz-az);if(!parkLand.covers(ax,az))continue;decks.push(new T.BoxGeometry(1.8,.14,n).rotateY(Math.atan2(bx-ax,bz-az)).translate((ax+bx)/2,COUNTRY.lake+.7,(az+bz)/2));for(let p=0;p<=n;p+=3)for(const s of [-.8,.8]){const t=p/n,c=Math.atan2(bx-ax,bz-az);decks.push(new T.CylinderGeometry(.09,.09,3,6).translate(ax+(bx-ax)*t+Math.cos(c)*s,COUNTRY.lake-.75,az+(bz-az)*t-Math.sin(c)*s));}}
    if(decks.length)solid(decks,'#8b7a66','park-jetty',true);
    const walls=data.buildings.map(f=>{const shape=new T.Shape(Array.from({length:f.length/2},(_,i)=>new T.Vector2(f[i*2],-f[i*2+1])));return new T.ExtrudeGeometry(shape,{depth:4.6,bevelEnabled:false}).rotateX(-Math.PI/2).translate(0,groundAt(f[0],f[1])-.6,0);});
    if(walls.length)solid(walls,'#d9d4c8','park-buildings',true);
   }
   // Trees. Trees the garden's setting already stands by the house stay as they are.
   const list=new Int16Array(Uint8Array.from(atob(data.trees),c=>c.charCodeAt(0)).buffer),specs:TreeSpec[]=[];
   for(let i=0;i<list.length;i+=4){
    const x=list[i]/10,z=list[i+1]/10,spruce=!!(list[i+3]&4096),r=(list[i+3]&4095)/10,height=list[i+2]/10;
    if(Math.hypot(x,z)<PARK.own||x<150&&EAST_TREES.some(([a,b])=>Math.hypot(a-x,b-z)<6))continue;
    if(light&&(i/4)%2&&r<5)continue;
    specs.push({x,z,r:spruce?Math.min(r,4.4):r,height:spruce?height*1.12:height,base:groundAt(x,z)-.05,kind:spruce?'spruce':'woodland',seed:70001+i*31,tint:spruce?[.66,.72,.7]:[.86,.9,.8]});
   }
   const near=reach.close?buildTrees(specs,foliage,'park-trees-close',true,{from:0,to:reach.close,cap:90}):undefined;
   const mid=buildTrees(specs.map(s=>({...s,far:true})),foliage,'park-trees',false,{from:reach.close,to:reach.cards,cap:320});
   if(near)group.add(near);group.add(mid);
   // Beyond, by cells of the park, the trees nearer than that left out.
   const far={woodland:outlineTree(false,light),spruce:outlineTree(true,light)};
   const wood=foliage.core;
   type Cell={x:number;z:number;ids:number[];meshes:T.InstancedMesh[];kind:'woodland'|'spruce';key:string};const cells=new Map<string,Cell>();
   specs.forEach((s,i)=>{const cx=Math.floor((s.x-X0)/PARK.cell),cz=Math.floor((s.z-Z0)/PARK.cell),key=`${cx},${cz},${s.kind}`;let c=cells.get(key);if(!c)cells.set(key,c={x:X0+(cx+.5)*PARK.cell,z:Z0+(cz+.5)*PARK.cell,ids:[],meshes:[],kind:s.kind as Cell['kind'],key:''});c.ids.push(i);});
   const matrices=specs.map((s,i)=>new T.Matrix4().compose(new T.Vector3(s.x,s.base!,s.z),new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),i*2.4),new T.Vector3(s.r/TREE[0],s.height/TREE[1],s.r/TREE[2]))),shades=specs.map((_,i)=>.78+.44*((i*.618034)%1)),tint=new T.Color();
   for(const c of cells.values()){
    c.meshes=[new T.InstancedMesh(far[c.kind],wood,c.ids.length)];
    c.meshes.forEach(m=>{m.name='park-far-trees';m.userData.dynamic=true;m.userData.skipPhotographic=true;m.setColorAt(0,tint);c.ids.forEach((id,i)=>m.setMatrixAt(i,matrices[id]));m.computeBoundingSphere();group.add(m);});
   }
   const placed=new T.Vector3(1e6,0,0),grassAt=new T.Vector3(1e6,0,0);
   const fill=(eye:T.Vector3,all=false)=>{
    for(const c of cells.values()){
     if(!all&&Math.hypot(Math.max(0,Math.abs(c.x-eye.x)-PARK.cell/2),Math.max(0,Math.abs(c.z-eye.z)-PARK.cell/2))>reach.cards+12&&c.key==='')continue;
     const ids=c.ids.filter(i=>{const s=specs[i];return Math.hypot(s.x-eye.x,s.base!-eye.y,s.z-eye.z)>=reach.cards;}),key=ids.length===c.ids.length?'':String(ids.length)+':'+ids.reduce((a,b)=>(a*31+b)%1e9,7);
     if(!all&&key===c.key)continue;c.key=key;
     c.meshes.forEach(m=>{m.count=ids.length;ids.forEach((id,i)=>{
       m.setMatrixAt(i,matrices[id]);const v=shades[id],phase=(id*.618)%1;
       const t=c.kind==='spruce'?[1,1,1]:leafTint('woodland',day,phase);
       if(c.kind==='spruce')tint.setRGB(.034*v,.058*v,.030*v);else tint.setRGB(.060*v*t[0],.108*v*t[1],.024*v*t[2]);
       m.setColorAt(i,tint);});
      for(const a of [m.instanceMatrix,m.instanceColor!]){a.clearUpdateRanges();a.addUpdateRange(0,ids.length*a.itemSize);a.needsUpdate=true;}});
    }
   };
   // Grass round the camera, on grids fixed to the ground so that nothing swims as one walks: tall tufts, and short
   // grass closer in.
   const hash=(i:number,j:number,k:number)=>{let h=Math.imul(i,374761393)+Math.imul(j,668265263)+Math.imul(k,1274126177);h=Math.imul(h^h>>>13,1274126177);return ((h^h>>>16)>>>0)/4294967296;};
   const pose=new T.Matrix4(),turn=new T.Quaternion(),up=new T.Vector3(0,1,0),at=new T.Vector3(),size=new T.Vector3();
   const sward=(geometry:T.BufferGeometry,name:string,g:number,reach:number,measure:(x:number,z:number,a:number,b:number,share:number)=>[number,number],bright:number)=>{
    const span=Math.ceil(reach/g),mesh=new T.InstancedMesh(geometry,litAsLawn(new T.MeshPhysicalMaterial({vertexColors:true,roughness:1,specularIntensity:GRASS_SHEEN,side:T.DoubleSide})),Math.ceil(Math.PI*span*span*1.02));
    mesh.name=name;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.userData.dynamic=true;mesh.userData.sway='grass';mesh.setColorAt(0,tint);mesh.count=0;group.add(mesh);
    return (eye:T.Vector3)=>{
     if(eye.y-groundAt(eye.x,eye.z)>12||!parkLand.covers(eye.x,eye.z)){mesh.count=0;mesh.visible=false;return;}
     const ci=Math.round(eye.x/g),cj=Math.round(eye.z/g),[tr,tg,tb,tall]=meadowYear(day);let n=0;
     for(let j=-span;j<=span;j++)for(let i=-span;i<=span;i++){
      const a=ci+i,b=cj+j,x=(a+hash(a,b,1))*g,z=(b+hash(a,b,2))*g,off=Math.hypot(x-eye.x,z-eye.z);if(off>reach||Math.max(Math.abs(x),Math.abs(z))<COUNTRY.from||n>=mesh.instanceMatrix.count)continue;
      const px=Math.floor((x-X0)/(X1-X0)*cw),pz=Math.floor((z-Z0)/(Z1-Z0)*ch);if(px<0||pz<0||px>=cw||pz>=ch)continue;
      const share=cover[(pz*cw+px)*4]/255;if(share<.05||hash(a,b,3)>share)continue;
      const [h,wide]=measure(x,z,a,b,share),fade=1-T.MathUtils.smoothstep(off,reach*.6,reach);
      mesh.setMatrixAt(n,pose.compose(at.set(x,groundAt(x,z)-.01,z),turn.setFromAxisAngle(up,hash(a,b,6)*6.28),size.set(wide,h*tall*(.2+.8*fade),wide)));
      const v=bright*(.8+.4*hash(a,b,7))*(.55+.45*share);mesh.setColorAt(n,tint.setRGB(v*tr,v*tg,v*tb));n++;
     }
     mesh.count=n;mesh.visible=n>0;for(const a of [mesh.instanceMatrix,mesh.instanceColor!]){a.clearUpdateRanges();a.addUpdateRange(0,n*a.itemSize);a.needsUpdate=true;}
    };
   };
   const swards=light?[]:[
    sward(tuftGeometry(true),'park-tufts',PARK.tuft,PARK.grass,(x,z,a,b,share)=>[(.2+.22*hash(a,b,4)+.2*(.5+.5*Math.sin(x*.21)*Math.sin(z*.17+1)))*(.45+.55*share),.5+.35*hash(a,b,5)],.72),
    sward(clump(),'park-turf',PARK.blade,PARK.turf,(_x,_z,a,b)=>[.11+.12*hash(a,b,4),1.3+.9*hash(a,b,5)],1),
   ];
   const grow=(eye:T.Vector3)=>{for(const s of swards)s(eye);};
   refresh=eye=>{
    if(placed.distanceTo(eye)>4){placed.copy(eye);fill(eye);}
    if(grassAt.distanceTo(eye)>2.5){grassAt.copy(eye);grow(eye);}
   };
   dress=d=>{day=d;const bare=shedOn(d)>.5;for(const c of cells.values())if(c.kind==='woodland')c.meshes[0].visible=!bare;placed.setX(1e6);grassAt.setX(1e6);fill(new T.Vector3(1e6,0,0),true);};
   seasonTrees(group,foliage,day);dress(day);treesAdded(scene);ready=true;
  },
 };
}
export type Park=ReturnType<typeof createPark>;
