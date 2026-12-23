import * as T from 'three';
import {random} from './kit';
import {pixels} from './alpine-terrain';
import {COUNTRY_EDGE} from './site-data';
import {persistent} from './downloads';
import {buildTrees,shedOn,type foliageMaterials,type TreeSpec} from './foliage';
import {farTreeMaterial,farTreeMesh,farTreeTint,type FarTreeSheet} from './far-trees';
import {builtOn,groundUnderBernried,villageLand} from './bernried';
import woodland from './country-woods.json';

/** The country around the garden as it is seen from above: fields, woods and village out to 1.36 km and the lake to the
 * east, 42 m lower, on the land's own heights (treetops and roofs included, as the elevation model has them) and in the
 * satellite's colours (scripts/build-panorama.sh). Farther land is the panorama's (alpine-terrain.ts). From eye level the
 * model's own meadow and mapped woods stand there instead (viewer.ts). */
export const COUNTRY={half:1360,posts:181,/** Height of a stored value: v × step + low (m). */step:.4,low:-45,/** The model's own ground ends this far from its middle, and the land's own heights begin over the next `ease`. */from:COUNTRY_EDGE,ease:110,lake:-42.2};
/** Height of the land at a grid post from the stored heights, eased out of the model's ground. */
export function countryHeight(stored:number,x:number,z:number,ground:(x:number)=>number){
 return T.MathUtils.lerp(ground(x),stored*COUNTRY.step+COUNTRY.low,T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(z)),COUNTRY.from,COUNTRY.from+COUNTRY.ease));
}
/** One tree of the woods in outline, 1 m wide and 1 m tall, darker toward its foot: a spruce in ragged tiers, or a broadleaf's dome. */
export function crown(spruce:boolean){
 const profile=spruce?[[.05,0],[.46,.12],[.2,.3],[.4,.32],[.16,.5],[.31,.52],[.12,.68],[.21,.7],[.07,.84],[.11,.86],[0,1]]:[[.3,.06],[.47,.26],[.5,.5],[.4,.74],[.22,.93],[0,1]],sides=spruce?6:7;
 const g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),sides),p=g.attributes.position,colours=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++){
  // Uneven all round, the same at the seam where the first and last sides meet.
  const side=Math.floor(i/profile.length)%sides,row=i%profile.length,ragged=1+.22*Math.sin(side*2.4+row*1.7),y=p.getY(i);
  p.setXYZ(i,p.getX(i)*ragged,y+(row&&row<profile.length-1?.025*Math.sin(side*3.1+row):0),p.getZ(i)*ragged);colours.fill(.35+.65*y,i*3,i*3+3);
 }
 g.setAttribute('color',new T.BufferAttribute(colours,3));g.computeVertexNormals();return g;
}
/** The woods, wherever the satellite sees forest: the model's own trees about 9 m apart from 120 m, where the traced
 * trees end, out to `near` metres (country-woods.json), then outlines every `spacing` metres out to `reach`. As in the
 * owner's photographs from the east roof window: tall spruces in loose groups over lower broadleaves whose crowns end
 * about at the horizon, so the mountains show between them. `rooted`: how far below the elevation model's heights,
 * which hold part of the canopy, the trees stand (m). */
export const WOODS={near:350,spacing:8,reach:850,rooted:8,spruce:[21,32],broadleaf:[13,20]};
/** Whether a tree within a wood is one of the spruces: they stand in groups. `roll` 0–1. */
export const isSpruce=(x:number,z:number,roll:number)=>Math.sin(x*.047+1.3)+Math.sin(z*.061+x*.02)+roll*2.4>1.55;
export function openCountry(ground:(x:number)=>number,foliage:ReturnType<typeof foliageMaterials>,density=1,park?:{covers:(x:number,z:number)=>boolean;holds:(x:number,z:number)=>boolean},sheet?:FarTreeSheet){
 // Thinner woods read as single trees, so the lighter settings still draw most of them.
 density=Math.max(density,.75);
 const {half,posts,from}=COUNTRY,group=new T.Group();group.name='open-country';
 // Posts of the stored grid, with the garden's edge fitted in so the two grounds meet along it.
 const line=[...Array.from({length:posts},(_,i)=>-half+i*2*half/(posts-1)).filter(v=>Math.abs(Math.abs(v)-from)>4),-from,from].sort((a,b)=>a-b),n=line.length;
 const position=new Float32Array(n*n*3),uv=new Float32Array(n*n*2),index:number[]=[];
 line.forEach((z,j)=>line.forEach((x,i)=>{const v=j*n+i;position.set([x,ground(x),z],v*3);uv.set([(x+half)/(2*half),.5-z/(2*half)],v*2);}));
 for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
  const x=(line[i]+line[i+1])/2,z=(line[j]+line[j+1])/2;if(Math.max(Math.abs(x),Math.abs(z))<from||Math.hypot(x,z)>half||park?.covers(x,z))continue;
  const a=j*n+i;index.push(a,a+n,a+1,a+1,a+n,a+n+1);
 }
 const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(position,3));geometry.setAttribute('uv',new T.BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeVertexNormals();
 const map=new T.Texture();map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
 const land=new T.Mesh(geometry,new T.MeshPhysicalMaterial({map,roughness:1,specularIntensity:0}));land.name='country-land';
 const shore=new T.CircleGeometry(half,96).rotateX(-Math.PI/2),q=shore.attributes.position;
 for(let i=0;i<q.count;i++)shore.attributes.uv.setXY(i,(q.getX(i)+half)/(2*half),.5-q.getZ(i)/(2*half));
 const lake=new T.Mesh(shore,new T.MeshStandardMaterial({map,roughness:.22}));lake.name='country-lake';lake.position.y=COUNTRY.lake;lake.userData.skipSnow=true;
 for(const mesh of [land,lake]){mesh.userData.dynamic=true;mesh.receiveShadow=true;group.add(mesh);}
 const list=new Int16Array(Uint8Array.from(atob(woodland.trees),c=>c.charCodeAt(0)).buffer),specs:TreeSpec[]=[];
 for(let i=0;i<list.length;i+=4){
  const x=list[i]/10,z=list[i+1]/10,vary=((i*2654435761)>>>0)/4294967296;if(vary>density||park?.holds(x,z)||builtOn(x,z))continue;
  const reach=Math.max(Math.abs(x),Math.abs(z)),eased=T.MathUtils.smoothstep(reach,from,from+COUNTRY.ease),size=(i*.618034)%1;
  specs.push({x,z,base:T.MathUtils.lerp(ground(x),list[i+2]/10,eased)-WOODS.rooted*eased,...(list[i+3]&&isSpruce(x,z,(i*.381966)%1)?{height:T.MathUtils.lerp(...WOODS.spruce as [number,number],size),r:4.6+2*size,kind:'spruce',tint:[.62,.68,.66]}:{height:T.MathUtils.lerp(...WOODS.broadleaf as [number,number],size),r:5+2.5*size,kind:'woodland',tint:[.8,.84,.78]}),seed:61027+i*31,far:true});
 }
 const woods=buildTrees(specs,foliage,'country-woods',false);
 const dress:((day:number)=>void)[]=[];let loaded=false,outside=true,today=253;const show=()=>{group.visible=woods.visible=loaded&&outside;};show();
 return {
  group,/** The nearer woods, which follow the seasons with the garden's trees. */woods,
  /** Whether it stands in for the model's own meadow now. */
  get visible(){return group.visible;},
  /** The farther woods in the colors of `day`. */
  season:(day:number)=>{today=day;for(const d of dress)d(day);},
  /** The land's height as it is drawn, on the flat triangles between its posts. */
  drawnAt:(x:number,z:number)=>{
   const cell=(v:number)=>{let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(line[m]<=v)lo=m;else hi=m;}return [lo,T.MathUtils.clamp((v-line[lo])/(line[lo+1]-line[lo]),0,1)];};
   const [i,u]=cell(x),[j,v]=cell(z),y=(a:number,b:number)=>position[(b*n+a)*3+1],p=y(i+1,j),q=y(i,j+1);
   if(u+v<=1){const o=y(i,j);return o+u*(p-o)+v*(q-o);}const o=y(i+1,j+1);return o+(1-u)*(q-o)+(1-v)*(p-o);
  },
  /** Shown with the whole house, not with a single floor. */
  show:(on:boolean)=>{outside=on;show();},
  load:async()=>{
   const [image,heights]=await Promise.all([persistent(async()=>{const image=new Image();image.fetchPriority='high';image.src='/assets/alps/country.webp';await image.decode();return image;}),pixels('/assets/alps/heights.webp'),groundUnderBernried()]);
   const stored=(x:number,z:number)=>{const at=(value:number)=>Math.min(posts-1,Math.max(0,Math.round((value+half)/(2*half)*(posts-1))));return (at(z)*posts+at(x))*4;};
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const v=j*n+i,x=line[i],z=line[j];position[v*3+1]=villageLand(x,z,countryHeight(heights[stored(x,z)],x,z,ground));
   }
   const rand=random(4177);
   const trees:[T.Matrix4,T.Color][][]=[[],[]],turn=new T.Quaternion(),up=new T.Vector3(0,1,0);
   for(let z=-WOODS.reach;z<WOODS.reach;z+=WOODS.spacing)for(let x=-WOODS.reach;x<WOODS.reach;x+=WOODS.spacing){
    const tx=x+rand()*7,tz=z+rand()*7,kind=rand(),size=rand(),shade=rand(),out=Math.max(Math.abs(tx),Math.abs(tz)),at=stored(tx,tz);
    if(Math.hypot(tx,tz)<WOODS.near||Math.hypot(tx,tz)>WOODS.reach||heights[at+1]<105||kind>density||park?.holds(tx,tz)||builtOn(tx,tz))continue;
    const broad=isSpruce(tx,tz,rand())?0:1,tall=T.MathUtils.lerp(...(broad?WOODS.broadleaf:WOODS.spruce) as [number,number],size),wide=(broad?12:7.5)*(.8+.4*shade);
    const foot=countryHeight(heights[at],tx,tz,ground)-WOODS.rooted*T.MathUtils.smoothstep(out,from,from+COUNTRY.ease);
    trees[broad].push([new T.Matrix4().compose(new T.Vector3(tx,foot,tz),turn.setFromAxisAngle(up,rand()*6.28),new T.Vector3(wide,tall,wide)),new T.Color(broad?'#2a3c1a':'#1d2d17').multiplyScalar(.75+.5*shade)]);
   }
   if(sheet){
    const material=farTreeMaterial(sheet),at=new T.Vector3(),size=new T.Vector3(),tint=new T.Color();
    trees.forEach((list,broad)=>{
     const kind=broad?'woodland':'spruce',far=farTreeMesh(kind,list.length,material);far.mesh.name=broad?'country-broadleaves':'country-spruces';
     list.forEach(([matrix],i)=>{matrix.decompose(at,turn,size);far.place.setXYZW(i,at.x,at.y,at.z,size.x/2);far.look.setW(i,size.y);});
     far.mesh.geometry.boundingSphere=new T.Sphere(new T.Vector3(),WOODS.reach+80);far.mesh.geometry.instanceCount=list.length;group.add(far.mesh);
     dress.push(day=>{if(broad)far.show(shedOn(day)>.5?'bare':'woodland');list.forEach((_,i)=>{farTreeTint(!broad,day,.75+.5*((i*.618034)%1),(i*.381966)%1,tint);far.look.setXYZ(i,tint.r,tint.g,tint.b);});far.look.needsUpdate=true;});
    });
    for(const d of dress)d(today);
   }else trees.forEach((list,broad)=>{
    const wood=new T.InstancedMesh(crown(!broad),new T.MeshPhysicalMaterial({vertexColors:true,roughness:1,specularIntensity:0}),list.length);wood.name=broad?'country-broadleaves':'country-spruces';wood.userData.dynamic=true;
    list.forEach(([matrix,colour],i)=>{wood.setMatrixAt(i,matrix);wood.setColorAt(i,colour);});wood.computeBoundingSphere();group.add(wood);
   });
   geometry.attributes.position.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();
   map.image=image;map.needsUpdate=true;loaded=true;show();
   return (x:number,z:number)=>{const f=(v:number)=>Math.min(posts-1.001,Math.max(0,(v+half)/(2*half)*(posts-1))),u=f(x),v=f(z),i=Math.floor(u),j=Math.floor(v),at=(a:number,b:number)=>heights[(b*posts+a)*4],l=T.MathUtils.lerp;return l(l(at(i,j),at(i+1,j),u-i),l(at(i,j+1),at(i+1,j+1),u-i),v-j)*COUNTRY.step+COUNTRY.low;};
  },
 };
}
