import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {pixels} from './alpine-terrain';
import {persistent} from './downloads';
import {finishSurfaces,type SurfaceTextures} from './surface-materials';
import {COUNTRY} from './open-country';
import {buildTrees,shedOn,seasonTrees,treesAdded,type FoliageMaterials,type TreeSpec} from './foliage';
import {FAR_TREES,farTreeMaterial,farTreeMesh,farTreeTint,type FarKind,type FarTreeSheet} from './far-trees';
import {GRASS_SHEEN,litAsLawn,meadowYear,tuftGeometry} from './meadow';
import {EAST_TREES} from './site-data';
import {asphaltRoad,fromPaths,gravel,ribbon} from './lanes';
import {builtOn,villageLand} from './bernried';
import data from './park.json';

/** Bernrieder Park, 89 ha between the house and the lake (scripts/panorama/7-park.py): its ground, 5,000 trees each where
 * and as tall as the canopy height map has it, paths, benches, jetty and shore. Only what is near is drawn in full: trees
 * within `close` metres of the camera as the garden's own, to `cards` metres as their lighter crowns, beyond that as
 * a picture (far-trees.ts); grass grows within `grass` metres. */
export const PARK={close:42,cards:125,/** At most so many of each at a time. */most:[90,320],grass:26,tuft:.42,/** Short grass at one's feet: how far, how closely. */turf:11,blade:.15,small:false};
/** The same park for a phone's graphics card and memory: trees turn into pictures sooner, and the pictures are smaller. */
export const PARK_LIGHT:typeof PARK={close:20,cards:58,most:[24,70],grass:13,tuft:.5,turf:6,blade:.17,small:true};
/** Metres: the cells far trees are drawn by, and how near the house the trees are the garden setting's own. */
const CELL=300,OWN=120;
const [I0,I1,J0,J1,SUB]=data.grid,POST=COUNTRY.half/90,X0=-COUNTRY.half+I0*POST,X1=-COUNTRY.half+I1*POST,Z0=-COUNTRY.half+J0*POST,Z1=-COUNTRY.half+J1*POST;
const NX=(I1-I0)*SUB+1,NZ=(J1-J0)*SUB+1,STEP=POST/SUB;
const outline=data.outline;
const within=(x:number,z:number)=>{let on=false;for(let i=0,j=outline.length-2;i<outline.length;j=i,i+=2){const [ax,az,bx,bz]=[outline[i],outline[i+1],outline[j],outline[j+1]];if(az>z!==bz>z&&x<(bx-ax)*(z-az)/(bz-az)+ax)on=!on;}return on;};
/** Roads with asphalt; the rest are gravel. */
const ROADS=(data.paths as number[][]).filter(p=>p[0]===3.6).map(([,...l])=>[4,...l]),PATHS=(data.paths as number[][]).filter(p=>p[0]!==3.6);
const roadBoxes=ROADS.map(l=>{const xs=l.filter((_,i)=>i%2),zs=l.filter((_,i)=>i&&!(i%2));return [Math.min(...xs)-4,Math.max(...xs)+4,Math.min(...zs)-4,Math.max(...zs)+4,l] as const;});
/** Whether a cover cell round (x, z) reaches the asphalt. */
const nearRoad=(x:number,z:number)=>roadBoxes.some(([a,b,c,d,l])=>x>a&&x<b&&z>c&&z<d&&fromPaths(x,z,[l])<1.5);
/** What the open country leaves to the park: the ground of its box, and the trees inside its outline or on its roads. */
export const parkLand={covers:(x:number,z:number)=>x>X0&&x<X1&&z>Z0&&z<Z1,holds:(x:number,z:number)=>parkLand.covers(x,z)&&Math.hypot(x,z)>OWN&&(within(x,z)||fromPaths(x,z,ROADS)<1.5)};
/** The ground's picture holds its color as a share of the lawn's average, divided by this. */
const GAIN=2.2;
/** A clump of short grass: seven upright blades. */
function clump(){
 const at:number[]=[],normal:number[]=[],color:number[]=[];
 for(let i=0;i<7;i++){const a=i*2.4,d=.012+.011*i,h=.62+.38*((i*5)%7)/6,w=.0052,ox=Math.cos(a)*d,oz=Math.sin(a)*d,s=a+1.2,l=.16+.05*(i%3);
  for(const [x,y,z,c] of [[ox-Math.cos(s)*w,0,oz-Math.sin(s)*w,.5],[ox+Math.cos(s)*w,0,oz+Math.sin(s)*w,.5],[ox+Math.cos(a)*l*.16,h,oz+Math.sin(a)*l*.16,1.15]]){at.push(x,y,z);normal.push(0,1,0);color.push(.125*c,.215*c,.04*c);}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));return g;
}

export function createPark(scene:T.Scene,foliage:FoliageMaterials,terrain:(x:number)=>number,textures:()=>SurfaceTextures|undefined,sheet:FarTreeSheet,reach=PARK,grassy=true){
 const group=new T.Group();group.name='bernrieder-park';group.visible=false;
 const heights=new Float32Array(NX*NZ),pictures=farTreeMaterial(sheet,reach.cards-FAR_TREES.fade),walkable:T.Mesh[]=[];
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
   const [stored,cover,picture]=await Promise.all([pixels('/assets/alps/park-ground.webp'),pixels('/assets/alps/park-cover.webp'),persistent(async()=>{const image=new Image();image.src=reach.small?'/assets/alps/park-small.webp':'/assets/alps/park.webp';await image.decode();return image;})]);
   const [cw,ch]=data.cover;
   // No grass on the asphalt: cover is stored every 2 m.
   for(let j=0;j<ch;j++)for(let i=0;i<cw;i++)if(cover[(j*cw+i)*4]&&nearRoad(X0+(i+.5)*(X1-X0)/cw,Z0+(j+.5)*(Z1-Z0)/ch))cover[(j*cw+i)*4]=0;
   for(let j=0;j<NZ;j++)for(let i=0;i<NX;i++){
    const at=j*NX+i,x=X0+i*STEP,z=Z0+j*STEP,own=(stored[at*4]*256+stored[at*4+1])/100-60,rim=Math.min(i,j,NX-1-i,NZ-1-j)*STEP;
    const land=T.MathUtils.lerp(country(x,z),own,T.MathUtils.smoothstep(rim,0,60));
    heights[at]=villageLand(x,z,T.MathUtils.lerp(terrain(x),land,T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(z)),COUNTRY.from,COUNTRY.from+COUNTRY.ease)));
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
   // Roads, paths and the beach, laid on the ground. Within the garden's setting they are its own (lanes.ts, front-wall.ts).
   const skip=(x:number,z:number)=>Math.max(Math.abs(x),Math.abs(z))<COUNTRY.from-2.5;
   const lay=(geometry:T.BufferGeometry,material:T.Material,name:string)=>{const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.receiveShadow=true;mesh.userData.dynamic=true;group.add(mesh);};
   lay(ribbon(ROADS,groundAt,{even:true,skip}),asphaltRoad(),'park-roads');lay(ribbon(PATHS,groundAt,{skip}),gravel(),'park-paths');
   lay(ribbon((data.shore as number[][]).map(l=>[4.5,...l]),groundAt),gravel('#857d6a'),'park-beach');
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
    if(Math.hypot(x,z)<OWN||builtOn(x,z,1.5)||x<150&&EAST_TREES.some(([a,b])=>Math.hypot(a-x,b-z)<6))continue;
    specs.push({x,z,r:spruce?Math.min(r,4.4):r,height:spruce?height*1.12:height,base:groundAt(x,z)-.05,kind:spruce?'spruce':'woodland',seed:70001+i*31,tint:spruce?[.66,.72,.7]:[.86,.9,.8]});
   }
   const near=buildTrees(specs,foliage,'park-trees-close',true,{from:0,to:reach.close,cap:reach.most[0]});
   const mid=buildTrees(specs.map(s=>({...s,far:true})),foliage,'park-trees',false,{from:reach.close,to:reach.cards,cap:reach.most[1]});
   group.add(near,mid);
   // Beyond, by cells of the park, pictures of trees; those nearer are left out.
   type Cell={x:number;z:number;ids:number[];kind:'woodland'|'spruce';key:string;far:ReturnType<typeof farTreeMesh>};const cells:Cell[]=[],by=new Map<string,number[]>();
   specs.forEach((s,i)=>{const key=`${Math.floor((s.x-X0)/CELL)},${Math.floor((s.z-Z0)/CELL)},${s.kind}`;(by.get(key)??by.set(key,[]).get(key)!).push(i);});
   for(const [key,ids] of by){
    const [cx,cz,kind]=key.split(','),far=farTreeMesh(kind as FarKind,ids.length,pictures);far.mesh.name='park-far-trees';
    const box=new T.Box3();for(const i of ids){const s=specs[i];box.expandByPoint(new T.Vector3(s.x,s.base!,s.z)).expandByPoint(new T.Vector3(s.x,s.base!+s.height,s.z));}
    far.mesh.geometry.boundingBox=box;far.mesh.geometry.boundingSphere=box.getBoundingSphere(new T.Sphere());far.mesh.geometry.boundingSphere.radius+=12;group.add(far.mesh);
    cells.push({x:X0+(+cx+.5)*CELL,z:Z0+(+cz+.5)*CELL,ids,kind:kind as Cell['kind'],key:'',far});
   }
   const shades=specs.map((_,i)=>.78+.44*((i*.618034)%1)),tint=new T.Color(),first=reach.cards-FAR_TREES.fade-6;
   const placed=new T.Vector3(1e6,0,0),grassAt=new T.Vector3(1e6,0,0);
   const fill=(eye:T.Vector3,all=false)=>{
    const bare=shedOn(day)>.5;
    for(const c of cells){
     if(!all&&Math.hypot(Math.max(0,Math.abs(c.x-eye.x)-CELL/2),Math.max(0,Math.abs(c.z-eye.z)-CELL/2))>first&&c.key==='')continue;
     const ids=c.ids.filter(i=>{const s=specs[i];return Math.hypot(s.x-eye.x,s.base!-eye.y,s.z-eye.z)>=first;}),key=ids.length===c.ids.length?'':String(ids.length)+':'+ids.reduce((a,b)=>(a*31+b)%1e9,7);
     if(!all&&key===c.key)continue;c.key=key;
     const {place,look,mesh,show}=c.far;if(all)show(c.kind==='woodland'&&bare?'bare':c.kind);
     mesh.geometry.instanceCount=ids.length;mesh.visible=ids.length>0;
     ids.forEach((id,i)=>{
      const s=specs[id];farTreeTint(c.kind==='spruce',day,shades[id],(id*.618)%1,tint);
      place.setXYZW(i,s.x,s.base!,s.z,s.r);look.setXYZW(i,tint.r,tint.g,tint.b,s.height);});
     for(const a of [place,look]){a.clearUpdateRanges();a.addUpdateRange(0,ids.length*4);a.needsUpdate=true;}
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
   const swards=!grassy?[]:[
    sward(tuftGeometry(true),'park-tufts',reach.tuft,reach.grass,(x,z,a,b,share)=>[(.2+.22*hash(a,b,4)+.2*(.5+.5*Math.sin(x*.21)*Math.sin(z*.17+1)))*(.45+.55*share),.5+.35*hash(a,b,5)],.72),
    sward(clump(),'park-turf',reach.blade,reach.turf,(_x,_z,a,b)=>[.11+.12*hash(a,b,4),1.3+.9*hash(a,b,5)],1),
   ];
   const grow=(eye:T.Vector3)=>{for(const s of swards)s(eye);};
   refresh=eye=>{
    if(placed.distanceTo(eye)>4){placed.copy(eye);fill(eye);}
    if(grassAt.distanceTo(eye)>2.5){grassAt.copy(eye);grow(eye);}
   };
   dress=d=>{day=d;placed.setX(1e6);grassAt.setX(1e6);fill(new T.Vector3(1e6,0,0),true);};
   seasonTrees(group,foliage,day);dress(day);treesAdded(scene);ready=true;
  },
 };
}
export type Park=ReturnType<typeof createPark>;
