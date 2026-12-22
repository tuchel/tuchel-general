import * as T from 'three';
import {pixels} from './alpine-terrain';
import {persistent} from './downloads';
import {buildTrees,type foliageMaterials,type TreeSpec} from './foliage';
import woodland from './country-woods.json';

/** The country around the garden as it is seen from above: fields, woods and village out to 1.36 km and the lake to the
 * east, 42 m lower, on the land's own heights (treetops and roofs included, as the elevation model has them) and in the
 * satellite's colours (scripts/build-panorama.sh). Farther land is the panorama's (alpine-terrain.ts). From eye level the
 * model's own meadow and mapped woods stand there instead (viewer.ts). */
export const COUNTRY={half:1360,posts:181,/** Height of a stored value: v × step + low (m). */step:.4,low:-45,/** The model's own ground ends this far from its middle, and the land's own heights begin over the next `ease`. */from:165,ease:110,lake:-42.2};
/** Height of the land at a grid post from the stored heights, eased out of the model's ground. */
export function countryHeight(stored:number,x:number,z:number,ground:(x:number)=>number){
 return T.MathUtils.lerp(ground(x),stored*COUNTRY.step+COUNTRY.low,T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(z)),COUNTRY.from,COUNTRY.from+COUNTRY.ease));
}
/** One tree of the woods in outline, 1 m wide and 1 m tall, darker toward its foot. */
function crown(spruce:boolean){
 const profile=spruce?[[.5,.12],[.36,.42],[.17,.74],[0,1]]:[[.34,.1],[.5,.45],[.43,.72],[.22,.93],[0,1]],g=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),5),p=g.attributes.position,colours=new Float32Array(p.count*3);
 for(let i=0;i<p.count;i++)colours.fill(.35+.65*p.getY(i),i*3,i*3+3);
 g.setAttribute('color',new T.BufferAttribute(colours,3));return g;
}
/** The woods, wherever the satellite sees forest: the model's own trees about 11 m apart out to `near` metres
 * (country-woods.json), then outlines every `spacing` metres out to `reach`. */
const WOODS={near:350,spacing:8,reach:850,tall:22,/** How far below the elevation model's treetops they are rooted (m). */rooted:18};
export function openCountry(ground:(x:number)=>number,foliage:ReturnType<typeof foliageMaterials>,density=1){
 // Thinner woods read as single trees, so the lighter settings still draw most of them.
 density=Math.max(density,.75);
 const {half,posts,from}=COUNTRY,group=new T.Group();group.name='open-country';
 // Posts of the stored grid, with the garden's edge fitted in so the two grounds meet along it.
 const line=[...Array.from({length:posts},(_,i)=>-half+i*2*half/(posts-1)).filter(v=>Math.abs(Math.abs(v)-from)>4),-from,from].sort((a,b)=>a-b),n=line.length;
 const position=new Float32Array(n*n*3),uv=new Float32Array(n*n*2),index:number[]=[];
 line.forEach((z,j)=>line.forEach((x,i)=>{const v=j*n+i;position.set([x,ground(x),z],v*3);uv.set([(x+half)/(2*half),.5-z/(2*half)],v*2);}));
 for(let j=0;j<n-1;j++)for(let i=0;i<n-1;i++){
  const x=(line[i]+line[i+1])/2,z=(line[j]+line[j+1])/2;if(Math.max(Math.abs(x),Math.abs(z))<from||Math.hypot(x,z)>half)continue;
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
 for(let i=0;i<list.length;i+=3){
  const x=list[i]/10,z=list[i+1]/10,vary=((i*2654435761)>>>0)/4294967296;if(vary>density)continue;
  const reach=Math.max(Math.abs(x),Math.abs(z)),eased=T.MathUtils.smoothstep(reach,from,from+COUNTRY.ease),size=(i*.618034)%1;
  specs.push({x,z,base:T.MathUtils.lerp(ground(x),list[i+2]/10,eased)-WOODS.rooted*eased,height:WOODS.tall*(.8+.4*size),r:5.5+2.5*size,seed:61027+i*31,kind:'woodland',far:true});
 }
 const woods=buildTrees(specs,foliage,'country-woods');
 let loaded=false,above=false;const show=()=>{group.visible=woods.visible=loaded&&above;};show();
 return {
  group,/** The nearer woods, which follow the seasons with the garden's trees. */woods,
  /** Whether it stands in for the model's own meadow now. */
  get visible(){return group.visible;},
  /** Shown from above only. */
  show:(on:boolean)=>{above=on;show();},
  load:async()=>{
   const [image,heights]=await Promise.all([persistent(async()=>{const image=new Image();image.fetchPriority='high';image.src='/assets/alps/country.webp';await image.decode();return image;}),pixels('/assets/alps/heights.webp')]);
   const stored=(x:number,z:number)=>{const at=(value:number)=>Math.min(posts-1,Math.max(0,Math.round((value+half)/(2*half)*(posts-1))));return (at(z)*posts+at(x))*4;};
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const v=j*n+i,x=line[i],z=line[j];position[v*3+1]=countryHeight(heights[stored(x,z)],x,z,ground);
   }
   let seed=4177;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
   const trees:[T.Matrix4,T.Color][][]=[[],[]],turn=new T.Quaternion(),up=new T.Vector3(0,1,0);
   for(let z=-WOODS.reach;z<WOODS.reach;z+=WOODS.spacing)for(let x=-WOODS.reach;x<WOODS.reach;x+=WOODS.spacing){
    const tx=x+random()*7,tz=z+random()*7,kind=random(),size=random(),shade=random(),out=Math.max(Math.abs(tx),Math.abs(tz)),at=stored(tx,tz);
    if(Math.hypot(tx,tz)<WOODS.near||Math.hypot(tx,tz)>WOODS.reach||heights[at+1]<105||kind>density)continue;
    const broad=Math.sin(tx*.013+1)+Math.sin(tz*.017)+random()*1.4>.9?1:0,tall=WOODS.tall*(broad?.72:.75)*(1+.5*size),wide=(broad?12:9)*(.8+.4*shade);
    const foot=countryHeight(heights[at],tx,tz,ground)-WOODS.rooted*T.MathUtils.smoothstep(out,from,from+COUNTRY.ease);
    trees[broad].push([new T.Matrix4().compose(new T.Vector3(tx,foot,tz),turn.setFromAxisAngle(up,random()*6.28),new T.Vector3(wide,tall,wide)),new T.Color(broad?'#2a3c1a':'#1d2d17').multiplyScalar(.75+.5*shade)]);
   }
   trees.forEach((list,broad)=>{
    const wood=new T.InstancedMesh(crown(!broad),new T.MeshPhysicalMaterial({vertexColors:true,roughness:1,specularIntensity:0}),list.length);wood.name=broad?'country-broadleaves':'country-spruces';wood.userData.dynamic=true;
    list.forEach(([matrix,colour],i)=>{wood.setMatrixAt(i,matrix);wood.setColorAt(i,colour);});wood.computeBoundingSphere();group.add(wood);
   });
   geometry.attributes.position.needsUpdate=true;geometry.computeVertexNormals();geometry.computeBoundingSphere();
   map.image=image;map.needsUpdate=true;loaded=true;show();
  },
 };
}
