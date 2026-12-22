import * as T from 'three';
import {random} from './kit';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {plotOutline,sitePoint as s,streetPoint,ROAD_WIDTH,NORTH_TREES,EAST_TREES,TALL_HEDGE,NORTH_HEDGE,laneSwing,fromLane} from './site-data';
import {fromPaths,sideRoads} from './lanes';
import {alpineTerrain} from './alpine-terrain';
import {buildTrees,buildHedge,foliageMaterials,type TreeSpec} from './foliage';
import {NEIGHBORS} from './neighbors';
import {neighborBoundaries} from './neighbor-boundaries';
import {NEIGHBOR_LOT,neighborLot} from './neighbor-lot';
import {GARAGE_FRONTAGE,GARAGE,BIN_ROOM,garagePoint} from './front-garage';

/** Photo-led context, not surveyed terrain or a geographic mountain model.
 * Near vegetation has real depth; compressed distant ridges reproduce the quiet
 * apparent scale of the owner's east-window photographs. No lake surface is inferred. */
export function landscapeContext(options:{foliage?:ReturnType<typeof foliageMaterials>;density?:number}={}){
 const foliage=options.foliage??foliageMaterials(),density=options.density??1,specs:TreeSpec[]=[];
 const group=new T.Group();group.name='photo-led-landscape-setting';
 const vegetation=new T.Group();vegetation.name='setting-trees-and-hedges';group.add(vegetation);
 const rand=random(7142);
 const dummy=new T.Object3D(),color=new T.Color();
 // Mature broadleaf avenue: irregular spacing and leaning limbs over the lane.
 const roadStart=new T.Vector2(...s(392,203)),roadEnd=new T.Vector2(...s(155,845));
 const axis=roadEnd.clone().sub(roadStart).normalize(),normal=new T.Vector2(axis.y,-axis.x),roadCenter=roadStart.clone().lerp(roadEnd,.5);
 // No. 27's garden and its court's mouth on the lane stay clear of the trees set by rule.
 const onLot=(x:number,z:number,by:number)=>[NEIGHBOR_LOT.outline,NEIGHBOR_LOT.forecourt].some((poly,i)=>inside([x,z],poly)||edgeDistance([x,z],poly)<(i?1:by));
 const avenue=new T.Group();avenue.name='mature-roadside-avenue';vegetation.add(avenue);
 for(let i=0;i<24;i++){
  const along=-70+i*6.3+(rand()-.5)*2,side=i%2?-1:1;
  const q=roadCenter.clone().addScaledVector(axis,along).addScaledVector(normal,side*(4.25+rand()*.6)+laneSwing(along));
  // Keep the recessed gates and their approach clear on the house side.
  if(side===1&&q.y>-10&&q.y<10)continue;
  const h=13+rand()*4,r=4.8+rand()*1.4;
  rand();// keeps the seeded sequence, so woodland positions stay as before
  // On the house side along the front garage's frontage, a tree stands where the bin room goes: shown without it.
  const byGarage=side===1&&q.y>GARAGE_FRONTAGE[0]&&q.y<GARAGE_FRONTAGE[1];
  if(onLot(q.x-side*.6,q.y,0))continue;
  specs.push({x:q.x-side*.6,z:q.y,r,height:h,seed:11003+i*359,kind:'broadleaf',part:byGarage?'avenue-by-the-garage':undefined});
 }
 avenue.add(buildTrees(specs.splice(0),foliage,'avenue-trees'));
 // A park-edge woodland and a tree belt east of the lot stood here; the trees traced from the aerial photograph
 // (EAST_TREES) replace them, and they stay in the list, marked, only so the wooded edges below keep their places and seeds.
 const trees:{x:number;z:number;h:number;r:number;base:number;conifer:boolean;replaced?:boolean;onLot?:boolean}[]=[];
 for(let i=0;i<88;i++){
  const x=65+rand()*70,z=-80+rand()*150;
  if(z>-17&&z<24&&rand()<.79)continue;
  const central=z>-17&&z<24;
  trees.push({x,z,h:central?5+rand()*5:9+rand()*8,r:central?1.5+rand():2.5+rand()*2,base:-Math.min(5,(x-55)*.065),conifer:rand()<.3,replaced:true});
 }
 for(let i=0;i<54;i++){const z=-52+i*2.2;if(z>3&&z<12)continue;const x=79+rand()*15;trees.push({x,z,h:8+rand()*6,r:2.9+rand()*1.9,base:-2,conifer:false,replaced:true});if(i%2===0)trees.push({x:x-3,z:z+1,h:4.5+rand()*2,r:2.5+rand(),base:-1.3,conifer:false,replaced:true});}
 // A looser wooded edge outside the west/north garden, never a uniform circular ring.
 for(let i=0;i<38;i++){const along=-63+rand()*126,q=roadCenter.clone().addScaledVector(axis,along).addScaledVector(normal,-(11+rand()*17)+laneSwing(along));trees.push({x:q.x,z:q.y,h:8+rand()*9,r:2.5+rand()*2.5,base:0,conifer:false});}
 // Continue the wooded lane into depth so its setting does not end at the lot, clear of No. 27's garden and court (`onLot`).
 for(let i=0;i<65;i++){const along=76+rand()*92,side=i%2?-1:1,q=roadCenter.clone().addScaledVector(axis,along).addScaledVector(normal,side*(5+rand()*22)+laneSwing(along));trees.push({x:q.x,z:q.y,h:10+rand()*10,r:3+rand()*3,base:0,conifer:false,onLot:onLot(q.x,q.y,2.5)});}
 const woodland=new T.Group();woodland.name='layered-park-woodland';vegetation.add(woodland);
 // Distant woodland uses large, sparse cards; lighter presets keep a deterministic share.
 trees.forEach((tree,i)=>{if(tree.replaced||tree.onLot||((i*2654435761)>>>0)/4294967296>=density)return;specs.push({x:tree.x,z:tree.z,r:tree.r,height:tree.h,base:tree.base,seed:17013+i*31,kind:tree.conifer?'pine':'broadleaf',far:true});});
 woodland.add(buildTrees(specs.splice(0),foliage,'woodland-trees'));
 // Trees traced from the aerial photograph: north of the boundary round Nos. 21 and 23, and east of the lot, each on
 // the ground as it falls away east (the surrounding ground's slope, viewer.ts).
 const ground=(x:number)=>-5*T.MathUtils.smoothstep(x,55,140);
 const traced=(list:typeof NORTH_TREES,name:string,seed:number)=>{const group=new T.Group();group.name=name;vegetation.add(group);
  group.add(buildTrees(list.map(([x,z,height,r,kind],i)=>({x,z,r,height,kind,seed:seed+i*577,base:ground(x),far:Math.hypot(x,z)>60})),foliage,name));};
 traced(NORTH_TREES,'north-neighbor-trees',23011);traced(EAST_TREES,'east-trees',31013);
 // The woods' lower storeys, not traced one by one: shrubs and young trees under the traced crowns of each stand (trees
 // whose crowns come within 4 m of another's) and smaller trees between them, so the woods close down to the ground as
 // photographed; clear of the garden and the neighbours' houses. Lighter settings draw a deterministic share.
 const all=[...NORTH_TREES,...EAST_TREES],stand=all.filter(([x,z,,r],i)=>all.some(([x2,z2,,r2],j)=>j!==i&&Math.hypot(x-x2,z-z2)<r+r2+4));
 const houses=NEIGHBORS.buildings.map(b=>Array.from({length:b.footprint.length/2},(_,i):[number,number]=>[b.footprint[i*2],b.footprint[i*2+1]]));
 const next=random(90217);let placed=0;
 for(let gx=-45;gx<=140;gx+=4.5)for(let gz=-100;gz<=100;gz+=4.5){
  const x=gx+(next()-.5)*3,z=gz+(next()-.5)*3,roll=next(),size=next(),shade=next();
  const near=stand.filter(([tx,tz,,r])=>Math.hypot(x-tx,z-tz)<r+3);if(!near.length)continue;
  const under=near.some(([tx,tz,,r])=>Math.hypot(x-tx,z-tz)<r*.7);if(roll>.88)continue;
  const shrub=roll<(under?.5:.3),height=shrub?3+size*3:under?8+size*5:10+size*6,r=shrub?2+shade*1.5:3+shade*2;
  if(inside([x,z],plotOutline)||edgeDistance([x,z],plotOutline)<r+.5)continue;
  if(houses.some(poly=>inside([x,z],poly)||edgeDistance([x,z],poly)<r+1.5)||fromLane([x,z])<ROAD_WIDTH/2+1.2||fromPaths(x,z)<1.2)continue;
  if(((placed++*2654435761)>>>0)/4294967296>=density)continue;
  specs.push({x,z,r,height,seed:41017+Math.round(gx*7+gz*13),kind:'woodland',far:true,base:ground(x)});
 }
 const understory=new T.Group();understory.name='woodland-understory';vegetation.add(understory);
 understory.add(buildTrees(specs.splice(0),foliage,'woodland-understory-trees'));
 // The woodland floor in the canopy's shade, not mown lawn: darkest under the middle of each crown, and sunk out of
 // sight where a crown reaches over the garden or the lane. Toward its rim it takes the meadow's own colour (the lawn's average,
 // surface-materials.ts), so that it ends in grass, not in a line; where crowns meet, the nearer trunk decides.
 const deep=new T.Color('#1d2615'),litter=new T.Color('#33401f'),meadowGreen=new T.Color(.133,.281,.034);
 const floor=mergeGeometries(stand.map(([x,z,,r])=>{const disc=new T.RingGeometry(0,r+1,24,6).rotateX(-Math.PI/2).translate(x,0,z),p=disc.attributes.position,colors:number[]=[];
  for(let i=0;i<p.count;i++){const at:[number,number]=[p.getX(i),p.getZ(i)],garden=inside(at,plotOutline)||edgeDistance(at,plotOutline)<.7||fromLane(at)<ROAD_WIDTH/2+1.4;
   p.setY(i,ground(at[0])-(garden?.5:.012));const t=Math.min(...stand.map(([x2,z2,,r2])=>Math.hypot(at[0]-x2,at[1]-z2)/(r2+1)));colors.push(...deep.clone().lerp(litter,Math.min(1,t/.6)).lerp(meadowGreen,T.MathUtils.smoothstep(t,.55,1)).toArray());}
  disc.setAttribute('color',new T.Float32BufferAttribute(colors,3));disc.deleteAttribute('uv');return disc;}))!;
 floor.computeVertexNormals();
 const shade=new T.Mesh(floor,new T.MeshStandardMaterial({vertexColors:true,roughness:1,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));shade.name='woodland-floor';shade.receiveShadow=true;understory.add(shade);
 vegetation.add(neighborBoundaries(foliage),neighborLot(foliage));
 group.add(sideRoads(ground));
 // Distant terrain has sloping faces and atmospheric depth, not silhouette cards.
 group.add(alpineTerrain());
 // Meadow verges run beside the lane, clear of the cobbled inset and gates.
 const grassGeometry=new T.BufferGeometry();grassGeometry.setAttribute('position',new T.Float32BufferAttribute([-.028,0,0,.028,0,0,.014,.36,.08,-.028,0,0,.014,.36,.08,-.014,.36,.08,-.014,.36,.08,.014,.36,.08,0,.56,.19],3));grassGeometry.computeVertexNormals();
 const grassMat=new T.MeshStandardMaterial({color:'#778743',roughness:1,side:T.DoubleSide});const vergePoints:T.Vector2[]=[];
 // They follow the asphalt (streetPoint); on the house side they stop short of the hedges, the notch and the garden.
 const notch=plotOutline.slice(4);
 for(let i=0;i<7500;i++){const side=i%2?-1:1,along=-74+rand()*150,q=new T.Vector2(...streetPoint(along,side*(ROAD_WIDTH/2+.2+rand()*1.65)));if(side===1&&[plotOutline,notch].some(poly=>inside([q.x,q.y],poly)||edgeDistance([q.x,q.y],poly)<.4))continue;vergePoints.push(q);}
 const verge=new T.InstancedMesh(grassGeometry,grassMat,vergePoints.length);verge.name='meadow-grass';verge.receiveShadow=true;
 vergePoints.forEach((q,i)=>{dummy.position.set(q.x,.006,q.y);dummy.rotation.set(0,rand()*Math.PI*2,0);dummy.scale.set(1,.35+rand()*.55,1);dummy.updateMatrix();verge.setMatrixAt(i,dummy.matrix);const shade=.75+rand()*.4;verge.setColorAt(i,color.setRGB(shade,shade,shade*.85));});vegetation.add(verge);
 // Slender curved-neck lamps from the street references.
 const iron=new T.MeshStandardMaterial({color:'#394640',metalness:.45,roughness:.68});
 for(const along of [-28,13,47]){const q=new T.Vector2(...streetPoint(along,-(ROAD_WIDTH/2+.45)));const curve=new T.CatmullRomCurve3([new T.Vector3(q.x,0,q.y),new T.Vector3(q.x,3.5,q.y),new T.Vector3(q.x+.08,4.1,q.y),new T.Vector3(q.x+.58,4.28,q.y),new T.Vector3(q.x+.9,4.04,q.y)]);const pole=new T.Mesh(new T.TubeGeometry(curve,24,.035,7,false),iron);pole.castShadow=true;group.add(pole);const shade=new T.Mesh(new T.ConeGeometry(.24,.22,16,1,true),iron);shade.position.set(q.x+.9,3.94,q.y);group.add(shade);}
 return {group,vegetation};
}

/** The three garden-side hedges are part of the property in both detail settings. */
export function boundaryHedge(foliage?:ReturnType<typeof foliageMaterials>){
 // The lawn terminates in the low hedge visible from the upstairs window; the north hedge stands taller from the arrival
 // wall to abreast of the main house's north gable (TALL_HEDGE), and at NORTH_HEDGE beyond.
 const [a,b,c,d]=plotOutline.map(([x,y])=>({x,y})),t=(TALL_HEDGE.until-a.x)/(b.x-a.x),gable={x:TALL_HEDGE.until,y:a.y+(b.y-a.y)*t};
 const group=new T.Group();group.name='garden-hedges';
 // The south hedge's last 2 m by the lane stand on their own: the front garage's bin room and fence take their place.
 const toLane=Math.hypot(d.x-c.x,d.y-c.y),cut={x:d.x+(c.x-d.x)*2/toLane,y:d.y+(c.y-d.y)*2/toLane};
 const byLane=buildHedge([[cut,d]],{width:1.25,height:1.35,inset:.62},foliage);byLane.name='south-hedge-by-the-lane';
 group.add(buildHedge([[a,gable]],{width:1.25,height:TALL_HEDGE.height,inset:.62},foliage),buildHedge([[gable,b]],{width:1.25,height:NORTH_HEDGE,inset:.62},foliage),buildHedge([[b,c],[c,cut]],{width:1.25,height:1.35,inset:.62},foliage),byLane);
 // Clipped hedges on the road line either side of the walled notch, a little taller than its wall (owner's photos,
 // Dec 2026): north from the notch to the plot's north-west corner, and south from the notch to the south-west corner.
 // Where the front garage and its bin room stand on the road line, that stretch gives way to them.
 const [notchN,notchS]=[plotOutline[7],plotOutline[4]].map(([x,y])=>({x,y})),at=(v:number)=>{const [x,y]=garagePoint(0,v);return {x,y};};
 const ROADSIDE={width:.9,height:1.8,inset:.5};
 const roadside=buildHedge([[notchN,a],[d,at(BIN_ROOM.v1+.1)],[at(GARAGE.v0-.1),notchS]],ROADSIDE,foliage);roadside.name='roadside-hedge';
 const byGarage=buildHedge([[at(BIN_ROOM.v1+.1),at(GARAGE.v0-.1)]],ROADSIDE,foliage);byGarage.name='roadside-hedge-by-the-garage';
 // With the garage, the south hedge's last 2 m come back narrower, clear of the bin room's back wall.
 const behindBins=buildHedge([[cut,d]],{width:.85,height:1.35,inset:.45},foliage);behindBins.name='south-hedge-behind-the-bin-room';behindBins.visible=false;
 group.add(roadside,byGarage,behindBins);
 return group;
}

const inside=([x,z]:[number,number],poly:readonly (readonly number[])[])=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,zi]=poly[i],[xj,zj]=poly[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;};
/** Distance from a point to the nearest edge of a polygon. */
const edgeDistance=([x,z]:[number,number],poly:readonly (readonly number[])[])=>{let d=Infinity;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [ax,az]=poly[j],[bx,bz]=poly[i],dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));d=Math.min(d,Math.hypot(x-ax-t*dx,z-az-t*dz));}return d;};
