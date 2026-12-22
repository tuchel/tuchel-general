import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {random} from './kit';
import {CORNER_SHRUBS,NEIGHBOR_LANE,PLOT_ROAD,streetPoint,type Point} from './site-data';
import {buildHedge,shrubLeaves,type FoliageMaterials} from './foliage';

/** The neighbors' hedges, wire fences and shrubs, where the owner's photographs show them (site-data: NEIGHBOR_LANE,
 * CORNER_SHRUBS). */
export function neighborBoundaries(foliage:FoliageMaterials){
 const group=new T.Group();group.name='neighbor-boundaries';
 const {across,south,north}=NEIGHBOR_LANE;
 const down=(m:number,out=0):Point=>streetPoint(PLOT_ROAD[1]+m,across+out),up=(m:number,out=0):Point=>streetPoint(PLOT_ROAD[0]-m,across+out);
 south.hedges.forEach(({from,to,height,width},i)=>{
  const [a,b]=[down(from),down(to)],hedge=buildHedge([[{x:a[0],y:a[1]},{x:b[0],y:b[1]}]],{width,height,inset:0,needles:true},foliage);
  hedge.name=`neighbor-lane-hedge-${i+1}`;group.add(hedge);
 });
 // The fences stand on the lane side: before No. 27's hedge, and at the edge of No. 21's garden.
 const inFront=-(south.hedges[0].width/2+.2);
 group.add(wireFence(south.fence,m=>down(m,inFront),'neighbor-fence-south'),wireFence(north.fence,up,'neighbor-fence-north'));
 const rand=random(27021),list:Shrub[]=[];
 for(let m=north.shrubs[0];m<north.shrubs[1];m+=2.6){const [x,z]=up(m+rand()*.8,1.5+rand()*.9);list.push([x,z,1.4+rand()*.5,2+rand()*1.1]);}
 for(let m=north.fence[0]+1;m<north.fence[1];m+=4){const [x,z]=up(m+rand(),2.1+rand()*.9);list.push([x,z,1.4+rand()*.5,2+rand()*1.3]);}
 group.add(shrubs([...list,...CORNER_SHRUBS],foliage,27022,'neighbor-shrubs'));
 return group;
}

/** [x, z, crown radius, height]. */
type Shrub=readonly [number,number,number,number];
/** Loose shrubs: each is two mounds grown together, the second lower, so that a row reads as bushes, not clipped balls. */
export function shrubs(list:readonly Shrub[],foliage:FoliageMaterials,seed:number,name:string){
 const rand=random(seed),mounds:[number,number,number,number][]=[],planting=new T.Group();planting.name=name;
 for(const [x,z,r,height] of list){const turn=rand()*Math.PI*2;mounds.push([x,z,r*.8,height],[x+Math.cos(turn)*r*.6,z+Math.sin(turn)*r*.6,r*.6,height*(.6+rand()*.2)]);}
 const body=new T.MeshStandardMaterial({color:'#2c4420',roughness:1});body.userData.hedgeBody=true;
 for(const [x,z,r,h] of mounds){
  // An uneven dome a little inside the leaves.
  const form=new T.SphereGeometry(1,18,12),p=form.attributes.position;
  for(let i=0;i<p.count;i++){const [a,b,c]=[p.getX(i),p.getY(i),p.getZ(i)],k=.9+.07*Math.sin(a*5+x)*Math.sin(c*5+z)+.05*Math.sin(b*7+x*2);p.setXYZ(i,a*k*r*.86,Math.max(0,b)*k*h*.9,c*k*r*.86);}
  form.computeVertexNormals();const mesh=new T.Mesh(form,body);mesh.position.set(x,0,z);mesh.name='neighbor-shrub';mesh.castShadow=mesh.receiveShadow=true;planting.add(mesh);
 }
 planting.add(shrubLeaves(mounds,foliage,2.2));
 return planting;
}

/** A green wire fence 1.1 m tall along `at`, `from` to `to` metres: posts about 2.5 m apart, wires across, and upright every
 * `mesh` metres. */
export function wireFence([from,to]:readonly [number,number],at:(m:number)=>Point,name:string,mesh=.1){
 const parts:T.BufferGeometry[]=[],bays=Math.ceil((to-from)/2.5),HEIGHT=1.1;
 for(let i=0;i<=bays;i++){
  const a=at(from+(to-from)*i/bays);parts.push(new T.BoxGeometry(.05,HEIGHT+.05,.05).translate(a[0],(HEIGHT+.05)/2,a[1]));
  if(i===bays)break;
  const b=at(from+(to-from)*(i+1)/bays),length=Math.hypot(b[0]-a[0],b[1]-a[1]),bay:T.BufferGeometry[]=[];
  for(let y=.1;y<=HEIGHT;y+=.2)bay.push(new T.BoxGeometry(length,.007,.007).translate(length/2,y,0));
  for(let x=mesh;x<length;x+=mesh)bay.push(new T.BoxGeometry(.005,HEIGHT-.08,.005).translate(x,HEIGHT/2+.02,0));
  for(const g of bay)parts.push(g.rotateY(-Math.atan2(b[1]-a[1],b[0]-a[0])).translate(a[0],0,a[1]));
 }
 const fence=new T.Mesh(mergeGeometries(parts)!,new T.MeshStandardMaterial({color:'#2f3f33',roughness:.55,metalness:.3}));
 parts.forEach(g=>g.dispose());fence.name=name;fence.castShadow=fence.receiveShadow=true;return fence;
}
