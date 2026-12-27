import * as T from 'three';
import {oldRandom,random} from './kit';
import {indexExact} from './mesh-storage';
import {roofSlopeWithOpenings,roofLining,type Skylight} from './roof-openings';
import {architecturalDetails} from './architectural-details';
import {roofTrim} from './realism-details';
import {garageCars} from './garage-cars';
import type {CarModels} from './car-models';
import {guestStair} from './guest-stair';
import {buildGarden} from './garden';
import {GRASS_SHEEN} from './meadow';
import {poolOpening} from './pool';
import {buildGroundWear,type GroundFeature} from './ground-wear';
import {buildEntranceGarden,ENTRANCE_TREES,ENTRANCE_SHRUBS,entranceFootprint,drivewayFootprint} from './entrance-garden';
import {buildGardenLights} from './garden-lights';
import {buildPool,poolHole} from './pool';
import {boundaryHedge} from './landscape-context';
import {buildTrees,foliageMaterials,type TreeSpec,type TreeKind} from './foliage';
import {buildFrontWall} from './front-wall';
import {WELL_PATH,buildFrontGarden,buildRoseGarden,buildEntranceShrubs,FRUIT_TREES,SHRUBS,GARAGE_CLEARS,CHERRIES} from './front-garden';
import {buildEastGarden,EAST_GARDEN_TREES} from './east-garden';
import {buildNorthGarden,MULCH} from './north-garden';
import {furnishHouse} from './interiors';
import {dressHouse} from './lived-in';
import {upperFixtures,groundFixtures,FITTINGS} from './ceiling-lights';
import {roofSkylights,guestSkylightsAdded} from './solar-layout';
import {buildRenovations,winterGardenOutline} from './renovations';
import {renovationState,type HouseDoor,type RenovationId,type RenovationState} from './renovation-data';
import {planPoint as p,sitePoint as s,plotOutline,treePositions,UNSEEN_TREES,MEADOW_TREES,guestRoofFrame,GUEST_ROOF,GUEST_FRAME,UPPER_PLAN_X_OFFSET,BASEMENT_PLAN_X_OFFSET,PLAN_SCALE,type Level,type Region} from './site-data';
import {basementStairWell,hallStairWell,mainBasementFootprint,MAIN_BASEMENT,HALL_WELL,basementDoorway,buildBasementStair,buildLightWells,BASEMENT_WINDOWS} from './site-openings';
import {passable} from './walk';
import {hangDoors,turning} from './doors';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {addShaderFeature,drawsWithNodes} from './shader-features';

/** Lamplight on the ground outside the glazing: `radiance` at the glass, against about 0.02 for an oak floor under the
 * lamps; `reach` metres out, widening by `spread` metres a side per metre; `height` clears the highest paving (0.055 m);
 * openings with a sill above `sill` cast none. */
/** The living room's two south windows sit low over a timber window bench, the narrow opening light on the side away
 * from the chimney (owner photographs inside and out): metres along the south wall from its west end, at x −6. */
const SOUTH_WINDOWS=[{from:1.6,to:4.2,sill:.5,head:2.2,mullion:1.6+.4*2.6,bench:true},{from:7.83,to:10.26,sill:.5,head:2.2,mullion:10.26-.4*2.43,bench:true}];
/** Those windows as x ranges, west to east, with the x of each one's division. */
export const SOUTH_WINDOW_SPANS=SOUTH_WINDOWS.map(o=>[o.from-6,o.to-6,o.mullion-6]);
export const SPILL={radiance:.03,reach:4.5,spread:.6,height:.075,sill:.5};
/** The garage passage's door in the guest wing's east wall (475,573)–(466,647): metres from its north corner. */
import {GARAGE_DOOR} from './site-data';
export {GARAGE_DOOR};
/** The guest wing's east wall, (475,573)–(466,647) on the plan, carried on along its line to the link's south wall line. */
const GUEST_EAST_END=p(466-9*20/74,667);
export function buildHouseModel(realistic=false,setting?:T.Object3D,foliageIn?:ReturnType<typeof foliageMaterials>,cars?:CarModels|false){
 const root=new T.Group(),ground=new T.Group(),upper=new T.Group(),basement=new T.Group(),roofs=new T.Group(),site=new T.Group(),trees=new T.Group();
 root.add(site,trees,ground,upper,basement,roofs);
 ground.name='ground-floor';upper.name='upper-floor';basement.name='basement';
 const originals:Partial<Record<RenovationId,T.Object3D[]>>={};
 // Parts built with the house but shown only while a renovation is on (the opened east gable upstairs).
 const additions:Partial<Record<RenovationId,T.Object3D[]>>={};
 // Parts built here go into one group, an original replaced by `id` or (into `additions`) a part it adds.
 const capture=(id:RenovationId,parent:T.Group,build:()=>void,into=originals)=>{const start=parent.children.length;build();const objects=parent.children.slice(start);const group=new T.Group();group.name=(into===originals?'original-':'added-')+id;parent.add(group);for(const o of objects)group.add(o);(into[id]??=[]).push(group);};
 upper.position.x=UPPER_PLAN_X_OFFSET;basement.position.x=BASEMENT_PLAN_X_OFFSET;
 // The basement is drawn in every view though its group is then hidden; the doors, whose batches hang from their own
 // groups (static-batch.ts), stand in a group beside it that never is.
 const cellarDoors=new T.Group();cellarDoors.name='basement-doors';cellarDoors.position.copy(basement.position);root.add(cellarDoors);
 // The groups that a door's leaves hang in (doors.ts); each has batches of its own.
 const leaves:T.Object3D[]=[],hang=hangDoors(leaves);
 const garden=buildGarden(realistic);site.add(garden.group);
 const pickables:T.Object3D[]=[];const materials:T.MeshStandardMaterial[]=[];const edges:T.LineSegments[]=[];const cutWalls:T.Mesh[]=[];
 const material=(model:string,timber=model,roughness=.8,sheen=1)=>{const m=sheen<1?new T.MeshPhysicalMaterial({color:model,roughness,specularIntensity:sheen}):new T.MeshStandardMaterial({color:model,roughness});m.userData={model,timber};materials.push(m);return m;};
 const m={garage:material('#a6a397','#493c31'),wall:material('#e4e0d5','#6e5946'),plaster:material('#f0eee6','#e9e4d9'),roof:material('#c3c4bc','#4d5453'),edge:material('#999d92','#3c443f'),floor:material('#dfd7c6','#d5bd96'),stone:material('#d6d3c9','#b1afa4'),paving:material('#e4e0d6','#cfccc0'),soil:material('#c9c6b7','#a5a78b'),lawn:material('#acb89a','#a0b18d',.8,GRASS_SHEEN),leaf:material('#899975','#798f68'),blossom:material('#eee1e4','#ecd0d8'),trunk:material('#b9b09b','#95836b'),wood:material('#c5b79e','#ad8d62'),fabric:material('#ece8dc','#e7e0cc'),dark:material('#707770','#4a514b'),water:material('#a8c8c7','#76abae',.14),
  // Roof timber is pale spruce (IMG_1558); upper walls and ceilings have their own plaster so the section view can cut them.
  spruce:material('#dcc7a4','#d69a5c',.7),
  // Large polished stone tiles in the hall, kitchen, dining room and entrance, a warm grey-beige at about a quarter of the
  // white walls' brightness (owner photographs of the hall).
  tile:material('#d6d3c9','#8b785a',.32),upperPlaster:material('#f0eee6','#ebe6db'),blind:material('#b3aca2','#a39c92'),switch:material('#2a2a2a','#161616',.35)};
 // Spruce takes the honey-orange of the upstairs rafters in the owner's photos (IMG_1502).
 m.spruce.userData.finish='spruce';
 // The front door's leaf is pale spruce like the corridor joinery, inside and out (owner photographs).
 const doorSpruce=material('#ecdcbd','#f2dcb2',.7);doorSpruce.userData.photo='oak';
 // The guest hall's outside door is stained brown on the outside, a little lighter than the cladding (332A1D1B).
 const doorStained=material('#6d5140','#54382a',.75);
 for(const [key,surface] of Object.entries({garage:'cladding',wall:'cladding',roof:'roof',floor:'oak',stone:'stone',paving:'stone',lawn:'lawn',leaf:'foliage',wood:'oak',tile:'stone',fabric:'linen',blind:'linen'}))m[key as keyof typeof m].userData.photo=surface;
 m.paving.userData.weather='paving';
 // Lamplight through the glazing onto the ground outside, added to what is there: lighting.ts fades it in with the lamps.
 const spill=new T.MeshBasicMaterial({color:new T.Color('#ffd9a8').multiplyScalar(SPILL.radiance),vertexColors:true,transparent:true,opacity:0,blending:T.AdditiveBlending,depthWrite:false,fog:false,side:T.DoubleSide});spill.userData.lampSpill=true;
 const glass=new T.MeshPhysicalMaterial({color:'#bdcfcd',transparent:true,opacity:.38,roughness:.14,metalness:.12,depthWrite:false,side:T.DoubleSide});
 const lineMat=new T.LineBasicMaterial({color:'#7f897e',transparent:true,opacity:.28});
 const boxGeo=new T.BoxGeometry(1,1,1);const sphereGeo=indexExact(new T.IcosahedronGeometry(1,2));const cylinderGeo=new T.CylinderGeometry(1,1,1,9);
 const add=(geo:T.BufferGeometry,mat:T.Material,parent:T.Group,region?:Region)=>{const mesh=new T.Mesh(geo,mat);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);if(region){mesh.userData.region=region;pickables.push(mesh)}return mesh;};
 const box=(parent:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,region?:Region)=>{const mesh=add(boxGeo,mat,parent,region);mesh.position.set(x,y+h/2,z);mesh.scale.set(w,h,d);return mesh;};
 const beam=(parent:T.Group,a:number[],b:number[],width:number,deep:number,mat:T.Material,region?:Region)=>{const start=new T.Vector3(...a),end=new T.Vector3(...b),len=start.distanceTo(end);const mesh=box(parent,0,0,0,deep,len,width,mat,region);mesh.position.copy(start.add(end).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(new T.Vector3(...a)).normalize());return mesh;};
 const segment=(parent:T.Group,a:number[],b:number[],width:number,mat:T.Material,region?:Region)=>{const start=new T.Vector3(...a),end=new T.Vector3(...b),len=start.distanceTo(end);const mesh=box(parent,0,0,0,width,len,width,mat,region);mesh.position.copy(start.add(end).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(new T.Vector3(...a)).normalize());return mesh;};
 // The basement stair runs beneath the open stair up, rising north like it (both plans): the hall floor, and the lawn and
 // soil under the house, are open over its flight, all but the top step, where it is entered from the hall.
 const well=HALL_WELL,wellPath=()=>new T.Path(hallStairWell().map(([x,z])=>new T.Vector2(x,-z)));
 const poly=(points:[number,number][],height:number,y:number,mat:T.Material,parent:T.Group,region?:Region)=>{const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));if(mat===m.soil||mat===m.lawn)shape.holes.push(poolHole(),new T.Path(basementStairWell().map(([x,z])=>new T.Vector2(x,-z))),mat===m.soil?new T.Path(mainBasementFootprint().map(([x,z])=>new T.Vector2(x,-z))):wellPath());const geo=new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false});geo.rotateX(-Math.PI/2);const mesh=add(geo,mat,parent,region);mesh.position.y=y;return mesh;};
 const outline=(mesh:T.Mesh)=>{const edge=new T.LineSegments(new T.EdgesGeometry(mesh.geometry,24),lineMat);mesh.add(edge);edges.push(edge);};
 const planBox=(parent:T.Group,x1:number,z1:number,x2:number,z2:number,h:number,y:number,mat:T.Material,region?:Region)=>{const a=p(x1,z1),b=p(x2,z2);return box(parent,(a[0]+b[0])/2,y,(a[1]+b[1])/2,b[0]-a[0],h,b[1]-a[1],mat,region)};
 const wall=(parent:T.Group,x1:number,z1:number,x2:number,z2:number,height=2.67,y=.12,mat:T.Material=m.plaster)=>{const a=p(x1,z1),b=p(x2,z2);const w=segment(parent,[a[0],y,a[1]],[b[0],y,b[1]],.18,mat);const len=Math.hypot(b[0]-a[0],b[1]-a[1]);w.scale.set(len,height,.18);w.rotation.set(0,-Math.atan2(b[1]-a[1],b[0]-a[0]),0);w.position.set((a[0]+b[0])/2,y+height/2,(a[1]+b[1])/2);w.userData.base=y;w.userData.height=height;cutWalls.push(w);return w;};
 // The hall's steelwork (owner photographs of the stairs, December 2026): flat black top rails over thin round bars about
 // 11 cm apart, and flat steel plate stringers. `pitched` lays a bar along a line in a north-south plane (the stairs run
 // north-south); `bar` stands one round baluster.
 const pitched=(parent:T.Group,x:number,zA:number,yA:number,zB:number,yB:number,w:number,h:number,mat:T.Material)=>{const a=new T.Vector3(x,yA,zA),b=new T.Vector3(x,yB,zB),mesh=add(boxGeo,mat,parent);mesh.position.copy(a.clone().add(b).multiplyScalar(.5));mesh.scale.set(w,h,a.distanceTo(b));mesh.quaternion.setFromUnitVectors(new T.Vector3(0,0,1),b.sub(a).normalize());return mesh;};
 const bar=(parent:T.Group,x:number,y:number,z:number,h:number)=>{const mesh=add(cylinderGeo,m.dark,parent);mesh.scale.set(.007,h,.007);mesh.position.set(x,y+h/2,z);return mesh;};
 const BAR_GAP=.11;
 // The flight up: thick oak treads with open risers between two flat steel stringers, hard against the hall's west wall.
 // The open east side has a raked guard that levels off at the top into the gallery rail; the wall side has no handrail.
 const mainStair=(parent:T.Group)=>{
  const g=new T.Group();g.name='main-open-timber-stair';parent.add(g);
  const [x,z]=p(927,533.5),width=1.12,depth=151*12/434,rise=2.95,base=.12,count=16,run=depth/count,step=rise/count,foot=z+depth/2,head=z-depth/2,top=foot-(count-1)*run;
  // The treads' nosing line, and the guard's top rail on it: level at the gallery rail's height once it gets there.
  const nose=(at:number)=>base+step+(foot-at)*step/run,rail=(at:number)=>Math.min(nose(at)+.92,4.08),knee=foot-(4.08-.92-base-step)*run/step;
  for(let i=0;i<count;i++)box(g,x,base+(i+1)*step-.07,foot-(i+.5)*run,width-.03,.07,run+.04,m.wood);
  for(const side of [-1,1])pitched(g,x+side*(width/2-.007),foot,nose(foot)-.12,top,nose(top)-.12,.016,.3,m.dark);
  const gx=x+width/2+.012;
  pitched(g,gx,foot+.02,rail(foot+.02),knee,4.08,.05,.012,m.dark);pitched(g,gx,knee,4.08,head,4.08,.05,.012,m.dark);
  const n=Math.round((foot-head)/BAR_GAP);for(let i=0;i<=n;i++){const at=foot-.03-(foot-head-.06)*i/n,low=Math.min(nose(at),3.07)-.05;bar(g,gx,low,at,rail(at)-.006-low);}
  return g;
 };
 const galleryRail=(parent:T.Group,x1:number,z1:number,x2:number,z2:number)=>{
  const a=p(x1,z1),b=p(x2,z2),length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  box(parent,(a[0]+b[0])/2,4.074,(a[1]+b[1])/2,length+.05,.012,.05,m.dark).rotation.y=-Math.atan2(b[1]-a[1],b[0]-a[0]);
  const count=Math.ceil(length/BAR_GAP);for(let i=0;i<=count;i++)bar(parent,a[0]+(b[0]-a[0])*i/count,3.07,a[1]+(b[1]-a[1])*i/count,1.004);
 };
 const rectFloor=(parent:T.Group,x1:number,z1:number,x2:number,z2:number,y:number,mat=m.floor)=>planBox(parent,x1,z1,x2,z2,.15,y-.03,mat);
 // Lot is registered against the main-house footprint on the grounds overview.
 poly(plotOutline,.48,-.5,m.soil,site,'grounds');poly(plotOutline,.025,-.02,m.lawn,site,'grounds');
 const border=new T.Line(new T.BufferGeometry().setFromPoints([...plotOutline,plotOutline[0]].map(([x,z])=>new T.Vector3(x,.02,z))),new T.LineBasicMaterial({color:'#8d9b80'}));site.add(border);
 const traceSite=(points:number[][],y:number,mat:T.Material,region?:Region)=>poly(points.map(([x,z])=>s(x,z)),.045,y,mat,site,region);
 // The cobbled vehicle apron is built with the entrance walk below.
 traceSite([[606,595],[784,595],[784,662],[638,662],[621,827],[582,823]],-.03,m.paving,'courtyard');
 // Narrow cobbled walk, shallow threshold step and planted borders from owner photos.
 site.add(buildEntranceGarden(realistic),buildNorthGarden());if(realistic)site.add(buildGardenLights());
 traceSite([[746,398],[782,398],[782,548],[746,548]],.055,m.paving,'kitchen');
 // Cobbled strip along the guest wing's west wall, from the entrance toward the well.
 traceSite([[455,719],[478,719],[478,803],[455,803]],.045,m.paving);
 // Stone slabs outside the bedroom, from the wall to the yew hedge as far as the fountain grass, then a strip along the
 // wall to the paved terrace outside the dining and sitting rooms (Terrasse 2 and 3 on the grounds plan; owner photos
 // from the east terrace): grey, darker than the courtyard's paving.
 const slabs=material('#bcb8ae','#78756e');slabs.userData.photo='stone';
 poly([[1233,240],[1319,240],[1319,421],[1254,421],[1254,533],[1233,533]].map(([x,z])=>p(x,z)),.05,0,slabs,site);capture('terrace',site,()=>planBox(site,1233,533,1301,877,.05,0,slabs));
 // Basement light-well grates and the guest basement's external stair.
 site.add(buildLightWells(m.dark,m.edge,BASEMENT_PLAN_X_OFFSET),buildBasementStair(m.stone,m.dark,m.dark,hang));
 capture('front',site,()=>site.add(buildFrontWall(material,false,hang)));
 // Round granite well trough with a gooseneck tap, on a brick circle ringed by segmented raised timber beds (202CD83B, C9253C3B).
 {const [fx,fz]=s(340,765),well=new T.Group();well.position.set(fx,0,fz);well.name='granite-well-and-raised-beds';site.add(well);(originals.garage??=[]).push(well);
  const brick=material('#c9a896','#9c6650');add(new T.CylinderGeometry(2.6,2.6,.04,48),brick,well).position.y=.02;
  add(new T.CylinderGeometry(.65,.6,.8,32),m.stone,well,'grounds').position.y=.4;add(new T.CylinderGeometry(.55,.55,.02,32),m.water,well).position.y=.74;
  segment(well,[.52,.78,0],[.52,1.22,0],.045,m.dark);segment(well,[.52,1.22,0],[.3,1.22,0],.04,m.dark);segment(well,[.3,1.22,0],[.27,1.1,0],.035,m.dark);
  const sector=(outer:number,inner:number,start:number,end:number,depth:number)=>{const shape=new T.Shape();shape.absarc(0,0,outer,start,end,false);shape.absarc(0,0,inner,end,start,true);const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:10});geo.rotateX(-Math.PI/2);return geo;};
  for(let k=0;k<5;k++){const start=k*Math.PI*2/5+.2,end=start+Math.PI*2/5-.4;add(sector(2.6,1.9,start,end,.6),m.wood,well);add(sector(2.54,1.96,start+.02,end-.02,.02),m.soil,well).position.y=.6;}}
 // Photo-confirmed flush timber surround, recessed water and pale narrow rim.
 const pool=buildPool();site.add(pool);pool.traverse(o=>{if(o instanceof T.Mesh)pickables.push(o);});
 // Main ground floor, ~12 x 19.3 m.
 const around=(x1:number,z1:number,x2:number,z2:number,piece:(x1:number,z1:number,x2:number,z2:number)=>void)=>{
  const [hx1,hz1,hx2,hz2]=well;if(hx1<x1||hx2>x2||hz1<z1||hz2>z2){piece(x1,z1,x2,z2);return;}
  piece(x1,z1,x2,hz1);piece(x1,hz2,x2,z2);piece(x1,hz1,hx1,hz2);piece(hx2,hz1,x2,hz2);};
 around(795,182,1229,877,(x1,z1,x2,z2)=>rectFloor(ground,x1,z1,x2,z2,0));
 for(const [x1,z1,x2,z2] of [[795,182,970,464],[814,464,1050,669],[1037,388,1229,669]])around(x1,z1,x2,z2,(a,b,c,d)=>planBox(ground,a,b,c,d,.02,.122,m.tile));
 {const stairwell=new T.Group();stairwell.name='basement-stairwell';ground.add(stairwell);
  // The basement's own flight shows through the opening (the basement is drawn in every view). Two railings (owner
  // photographs): along the hall floor's edge, from the landing south, short round bars on a steel edge strip under a
  // level flat top rail a metre up; and on the flight's open side a railing of the same height as the flight up's,
  // bars standing on the treads' ends under a raked top rail that follows the stair down to the Diele.
  const [,gz1]=p(0,503),[,gz2]=p(0,607),[,foot]=p(0,612),[edge]=p(946,0),gx=edge+.03,sx=edge-.024,floor=.142,run=(foot-gz1)/12,step=(floor+2.3)/14;
  const nose=(at:number)=>floor-2*step-(at-gz1)*step/run;
  box(stairwell,gx,floor,(gz1+gz2)/2,.05,.006,gz2-gz1,m.dark);
  box(stairwell,gx,floor+.97,(gz1+gz2)/2,.05,.012,gz2-gz1+.03,m.dark);
  const n=Math.round((gz2-gz1)/BAR_GAP);for(let i=0;i<=n;i++)bar(stairwell,gx,floor,gz1+.01+(gz2-gz1-.02)*i/n,.97);
  pitched(stairwell,sx,gz1-.02,nose(gz1-.02)+.92,foot-.03,nose(foot-.03)+.92,.05,.012,m.dark);
  const k=Math.round((foot-gz1)/BAR_GAP);for(let i=0;i<=k;i++){const at=gz1+.02+(foot-gz1-.08)*i/k;bar(stairwell,sx,nose(at),at,.914);}
  // The opening's edges are plastered: a deep white band on the open sides, down past the slab like a beam, and a
  // strip under the kitchen wall behind the landing.
  const [wx,nz]=p(906,467.25),[,sz]=p(0,607);
  box(stairwell,edge-.006,-.33,(nz+sz)/2,.012,floor+.33,sz-nz,m.plaster);box(stairwell,(wx+edge)/2,-.33,sz-.006,edge-wx,floor+.33,.012,m.plaster);
  box(stairwell,(wx+edge)/2,-.03,nz+.006,edge-wx,.15,.012,m.plaster);
  // The kitchen wall's stretch over the landing has no stone skirting.
  wall(ground,906,464,946,464).userData.noSkirting=true;}
 // Lining the hall's west wall out to the stairs' wall side, from the basement floor to the gallery: both flights and the
 // gallery's edge are flush with it in the photographs (the plan's wall here is thicker than the 0.18 m partition).
 {const lining=wall(ground,901.3,467.25,901.3,609,2.82,-.03);lining.scale.z=10.1*PLAN_SCALE;lining.userData.noSkirting=true;}
 // The boarded faces of the garage doors, for the doors that lift them (garage-fitout.ts).
 const garageFaces:T.Object3D[][]=[];
 function facade(parent:T.Group,a:[number,number],b:[number,number],openings:{from:number;to:number;sill:number;head:number;kind?:'garage'|'sliding'|'passage'|'oak'|'lift'|'fixed'|'french';slides?:'from'|'to';mullion?:number;bench?:boolean;door?:[HouseDoor,string];hung?:'to';full?:boolean}[],region:Region){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
  // External walls are about 0.45 m thick on the plans: the cladding face stays 0.105 m outside the traced outline and the wall grows inward.
  const center=region==='guest'?p(230,870):region==='courtyard'?p(625,620):[0,0],side=(-dz)*(center[0]-(a[0]+b[0])/2)+dx*(center[1]-(a[1]+b[1])/2)>0?1:-1;
  const part=(lo:number,hi:number,y:number,h:number,mat:T.Material,deep?:number)=>{if(hi<=lo||h<=0)return;const x=a[0]+dx*(lo+hi)/2-dz*side*.12,z=a[1]+dz*(lo+hi)/2+dx*side*.12;const obj=box(parent,x,y,z,hi-lo,h,deep??(mat===glass?.028:mat===m.dark?.09:mat===m.wall||mat===m.garage?.45:.47),mat,region);obj.rotation.y=-Math.atan2(dz,dx);if(realistic&&mat===m.wall){const faces:T.Material[]=Array(6).fill(m.wall);faces[side>0?4:5]=m.plaster;(obj as T.Mesh).material=faces;}if(mat===m.wall||mat===m.garage){obj.userData.base=y;obj.userData.height=h;cutWalls.push(obj)}return obj;};
  // Moves a part toward the room (d > 0) or the outside.
  const shift=(obj:T.Object3D|undefined,d:number)=>{if(obj){obj.position.x-=dz*side*d;obj.position.z+=dx*side*d;}return obj;};
  // Points and directions for a door's hinge: `t` along the wall, `d` into the room from the traced line.
  const along=[dx,dz] as const,inward=[-dz*side,dx*side] as const,back=[-dx,-dz] as const,outward=[dz*side,-dx*side] as const;
  const hinge=(t:number,d:number)=>[a[0]+dx*t-dz*side*d,a[1]+dz*t+dx*side*d] as const;
  // Timber-aluminium frames: black outside, oak on the room face (owner photos from inside).
  const oakInside=(obj:T.Object3D|undefined)=>{if(realistic&&obj instanceof T.Mesh){const faces:T.Material[]=Array(6).fill(m.dark);faces[side>0?4:5]=m.wood;obj.material=faces;}return obj;};
  // A pair of glazed doors opening outward, meeting at mid-width: slim stiles and rails, black outside and oak on the room
  // face, a mid-rail at handle height and a lever on each face at the meeting stiles (owner photos from the east terrace
  // and the bed).
  const frenchDoor=(from:number,to:number,y:number,h:number,[key,what]:[HouseDoor,string])=>{const mid=(from+to)/2;
   hang.door(parent,key,{what,leaves:[[from,mid],[mid,to]].map(([lo,hi])=>{const first=lo===from,parts:T.Object3D[]=[],leaf=(obj:T.Object3D|undefined)=>{if(obj)parts.push(obj);},pane=part(lo,hi,y,h,glass);if(pane)pane.name='french-door-leaf';leaf(pane);
    const frame=(obj:T.Object3D|undefined)=>{if(obj)obj.name='french-door-frame';leaf(oakInside(obj));};
    for(const [a,b] of first?[[lo+.035,lo+.075],[hi-.045,hi]]:[[lo,lo+.045],[hi-.075,hi-.035]])frame(part(a,b,y,h,m.dark,.05));
    for(const [yy,hh] of [[y+.045,.06],[y+h-.045,.04],[y+.98,.04]])frame(part(lo,hi,yy,hh,m.dark,.05));
    if(realistic&&!first)for(const d of [-.045,.045]){const lever=shift(part(lo+.06,lo+.19,y+.97,.022,m.edge,.022),d);if(lever)lever.name='french-door-handle';leaf(lever);}
    return {parts,hinge:hinge(first?from+.035:to-.035,.09),turn:first?turning(along,outward):turning(back,outward)};})});};
  // A two-leaf lift-and-slide door: a fixed leaf outside and a sliding leaf on the room side, overlapping behind their
  // meeting stiles at mid-width; each leaf framed, with a deeper bottom rail, and a long lever inside on the sliding leaf.
  const liftSlide=(from:number,to:number,y:number,h:number,slides:'from'|'to',[key,what]:[HouseDoor,string])=>{const mid=(from+to)/2,far=slides==='to',travel=(far?-1:1)*((to-from)/2-.09);
   for(const [lo,hi,d,name] of [[...(far?[from,mid+.03]:[mid-.03,to]),-.03,'lift-slide-fixed'],[...(far?[mid-.03,to]:[from,mid+.03]),.03,'lift-slide-leaf']] as [number,number,number,string][]){
    const parts:T.Object3D[]=[],mount=(o:T.Object3D|undefined)=>{if(o)parts.push(o);};
    const pane=shift(part(lo,hi,y,h,glass),d);if(pane)pane.name=name;mount(pane);const toMid=(lo+hi)/2<mid,stile=toMid?hi-.04:lo+.04;
    for(const [a,b] of [toMid?[lo+.035,lo+.08]:[hi-.08,hi-.035],[stile-.04,stile+.04]])mount(oakInside(shift(part(a,b,y,h,m.dark),d)));
    for(const [yy,hh] of [[y+.045,.08],[y+h-.05,.05]])mount(oakInside(shift(part(lo,hi,yy,hh,m.dark),d)));
    if(realistic&&d>0){const lever=shift(part(stile-.0125,stile+.0125,y+.95,.3,m.edge,.03),.09);if(lever)lever.name='lift-slide-handle';mount(lever);}
    // The summer scene stands the courtyard's and the guest wing's sliding leaves open.
    if(d>0)hang.door(parent,key,{what,leaves:[{parts,slide:[dx*travel,0,dz*travel]}],seconds:1.3,summer:region==='guest'||region==='courtyard'});else parts.forEach(passable);}};
  // One sliding leaf as wide as its opening, on the room side of the frame: black outside and oak inside, a long lever at
  // its closing edge. It slides toward the wall's start, in front of the fixed glass there or into the wall, up to the
  // stile with the lever (James, 2026-12-23; owner photograph through the entrance hall).
  const fullSlide=(from:number,to:number,y:number,h:number,[key,what]:[HouseDoor,string])=>{const parts:T.Object3D[]=[],mount=(lo:number,hi:number,yy:number,hh:number,mat:T.Material,d=.1,deep?:number)=>{const o=shift(part(lo,hi,yy,hh,mat,deep),d);if(o)parts.push(mat===m.dark?oakInside(o)!:o);return o;};
   const lo=from-.02,hi=to-.035,travel=hi-lo-.1,edge=openings.some(n=>n.to===from)?0:(hi-lo)/2+.02;mount(lo,hi,y,h,glass)!.name='full-slide-leaf';
   for(const [a,b] of [[lo,lo+.08],[hi-.08,hi]])mount(a,b,y,h,m.dark);for(const [yy,hh] of [[y+.045,.08],[y+h-.05,.05]])mount(lo,hi,yy,hh,m.dark);
   if(realistic)mount(hi-.0525,hi-.0275,y+.95,.3,m.edge,.16,.03)!.name='full-slide-handle';
   hang.door(parent,key,{what,leaves:[{parts,slide:[-dx*travel,0,-dz*travel]}],seconds:1.6,summer:true,shows:[dx*edge,dz*edge]});};
  // Floor-level openings are doors: their glazing, leaves and handles let the walker through; frames stay solid. Fixed
  // glazing is not a door.
  // Outside each glazed opening that reaches near the floor, a pool of lamplight on the ground: as wide as the glass at
  // the wall, spreading and fading with distance. The path tracer carries the lamps' light out itself.
  if(realistic)for(const o of openings)if(o.sill<=SPILL.sill&&(!o.kind||o.kind==='lift'||o.kind==='french'||o.kind==='sliding'||o.kind==='fixed')){
   const w=o.to-o.from,n=8,pos:number[]=[],col:number[]=[],idx:number[]=[];
   for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){const t=j/n,u=i/n,d=t*SPILL.reach,k=Math.min(1,t*n)*(1-t)**2*Math.min(1,3*Math.min(u,1-u));pos.push((u-.5)*(w+2*d*SPILL.spread),0,-side*d);col.push(k,k,k);}
   for(let j=0;j<n;j++)for(let i=0;i<n;i++){const q=j*(n+1)+i;idx.push(q,q+1,q+n+1,q+1,q+n+2,q+n+1);}
   const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('color',new T.Float32BufferAttribute(col,3));g.setIndex(idx);
   const mid=(o.from+o.to)/2,pool=new T.Mesh(g,spill);pool.name='lamp-spill';pool.position.set(a[0]+dx*mid+dz*side*.11,SPILL.height,a[1]+dz*mid-dx*side*.11);pool.rotation.y=-Math.atan2(dz,dx);pool.userData.skipPhotographic=pool.userData.dynamic=true;parent.add(pool);}
  // Where a full-width leaf slides along the wall, posts and reveals keep to the outside of it.
  const slidesPast=(t:number)=>openings.some(n=>n.full&&t>2*n.from-n.to+.1&&t<n.to-.1);
  let cursor=0;for(const o of openings){const door=o.sill<=.15&&o.kind!=='passage'&&o.kind!=='sliding'&&o.kind!=='fixed'&&o.to-o.from>.6,parts:T.Object3D[]=[],leaf=(obj:T.Object3D|undefined)=>{if(door&&obj){passable(obj);parts.push(obj);}};part(cursor,o.from,.12,2.67,m.wall);part(o.from,o.to,.12,o.sill-(o.bench?BENCH:0),m.wall);part(o.from,o.to,.12+o.head,2.67-o.head,m.wall);if(o.kind!=='sliding'&&o.kind!=='passage'&&o.kind!=='lift'&&o.kind!=='french'){const leafPart=o.kind==='oak'?part(o.from+.035,o.to-.035,.12+o.sill,o.head-o.sill-(o.hung?.004:.045),doorSpruce,.06):part(o.from,o.to,.12+o.sill,o.head-o.sill,o.kind==='garage'?m.garage:glass,o.kind==='garage'?.06:undefined);if(o.kind==='oak'&&o.hung&&leafPart){const faces:T.Material[]=Array(6).fill(doorStained);faces[side>0?4:5]=doorSpruce;(leafPart as T.Mesh).material=faces;
   // A long pull outside, at the free edge.
   if(realistic){const pull=shift(part(o.from+.1,o.from+.125,.12+o.sill+.85,.45,m.edge,.03),-.07);if(pull)pull.name='guest-door-pull';leaf(pull);}}
   if(realistic&&o.kind==='oak')for(const d of o.hung?[.05]:[-.05,.05]){const at=o.hung?o.from+.09:o.to-.23,lever=shift(part(at,at+.14,.12+o.sill+1.02,.022,m.edge,.022),d);if(lever)lever.name='front-door-handle';leaf(lever);}if(leafPart&&(o.kind==='garage'||o.kind==='oak'))leafPart.name=o.kind==='garage'?'garage-door':o.hung?'guest-outside-door':'front-door';if(o.kind==='garage')shift(leafPart,-.195);leaf(leafPart);}if(o.full)fullSlide(o.from,o.to,.12+o.sill,o.head-o.sill,o.door!);else if(o.kind==='lift')liftSlide(o.from,o.to,.12+o.sill,o.head-o.sill,o.slides??'to',o.door!);if(o.kind==='french')frenchDoor(o.from,o.to,.12+o.sill,o.head-o.sill,o.door!);if(o.kind==='garage'){for(let t=o.from+.12;t<o.to;t+=.15){const batten=part(t,t+.014,.12,o.head,m.edge,.07);if(batten){shift(batten,-.2);batten.name='garage-door';batten.userData.base=.12;batten.userData.height=o.head;cutWalls.push(batten);}leaf(batten);}}const trim=o.kind==='french'||o.kind==='lift'||((!o.kind||o.kind==='sliding'||o.kind==='fixed')&&(region==='main'||region==='kitchen'))?oakInside:(obj:T.Object3D|undefined)=>obj;for(const t of [o.from,o.to])trim(part(t-.035,t+.035,.12+o.sill,o.head-o.sill,m.dark));for(const y of [o.sill,o.head])trim(part(o.from,o.to,.12+y,.045,m.dark));
   // Reveals are plastered from the frame to the room (the cladding wraps in only outside the glass); a passage between two
   // rooms is plastered through the wall (owner photographs from the hall, the kitchen and the living room).
   if(realistic&&o.kind!=='garage'){const [inner,outer]=o.kind==='passage'?[-.105,.345]:[.165,.345],liner=(lo:number,hi:number,y:number,h:number)=>{const obj=shift(part(lo,hi,y,h,m.plaster,outer-inner),(inner+outer)/2-.12);if(obj){obj.name='reveal-plaster';obj.castShadow=false;passable(obj);}};
    if(!slidesPast(o.from+.01))liner(o.from,o.from+.012,.12+o.sill,o.head-o.sill);if(!slidesPast(o.to-.01))liner(o.to-.012,o.to,.12+o.sill,o.head-o.sill);liner(o.from,o.to,.12+o.head-.012,.012);if(o.sill>.15&&!o.bench)liner(o.from,o.to,.12+o.sill,.012);}if(o.kind==='sliding'){const middle=(o.from+o.to)/2;const pane=part(o.from,middle,.12+o.sill,o.head-o.sill,glass);if(pane)pane.name='kitchen-fixed-glass';const moving=part(o.from+.22,middle+.22,.12+o.sill,o.head-o.sill,glass);if(moving){moving.position.x+=dz*.07;moving.position.z-=dx*.07;moving.name='kitchen-sliding-leaf';}const sash=[moving,...[o.from+.22,middle+.22].map(t=>part(t-.026,t+.026,.12,o.head,m.dark)),part(middle+.14,middle+.18,.96,.28,m.dark)].filter(x=>!!x);part(o.from,o.to,.125,.025,m.edge);
   {const [key,what]=o.door!,go=(o.to-o.from)/2-.22;hang.door(parent,key,{what,leaves:[{parts:sash,slide:[dx*go,0,dz*go]}],drawnOpen:true,seconds:1.3});}}const bar=o.mullion??(o.from+o.to)/2;if(!o.kind&&(o.mullion!==undefined||o.to-o.from>2))leaf(trim(part(bar-.025,bar+.025,.12+o.sill,o.head-o.sill,m.dark)));if(realistic&&o.kind!=='garage'&&o.kind!=='passage'){if(o.kind!=='oak'||!o.hung)for(const t of [o.from-.067,o.to+.067])shift(part(t-.025,t+.025,.12+o.sill,o.head-o.sill,m.wood,slidesPast(t)?.28:undefined),slidesPast(t)?-.095:0);if(!o.bench)part(o.from,o.to,.12+o.sill-.035,.035,m.stone);const handle=o.hung?o.from+.12:o.mullion===undefined?o.to-.12:o.mullion+(o.mullion-o.from<o.to-o.mullion?-.1:.1);if(o.kind!=='lift'&&o.kind!=='fixed'&&o.kind!=='french'&&!(o.kind==='oak'&&o.hung))leaf(part(handle-.01,handle+.01,o.bench?.12+o.sill+.55:1.07,.16,m.edge));}
   if(o.kind==='garage')garageFaces.push(parts);
   else if(door&&o.door&&parts.length){
    // A plain glazed door has a slim frame of its own round the glass.
    if(!o.kind){const y=.12+o.sill,h=o.head-o.sill;for(const [lo,hi] of [[o.from+.035,o.from+.065],[o.to-.065,o.to-.035]])leaf(trim(part(lo,hi,y,h,m.dark,.05)));for(const [yy,hh] of [[y+.045,.08],[y+h-.05,.05]])leaf(trim(part(o.from+.035,o.to-.035,yy,hh,m.dark,.05)));}
    hang.door(parent,o.door[0],{what:o.door[1],leaves:[o.hung?{parts,hinge:hinge(o.to-.035,.155),turn:turning(back,inward)}:{parts,hinge:hinge(o.from+.035,.155),turn:turning(along,inward)}]});}
   // A window bench: a timber board along the opening at the frame's foot, from the glass to just proud of the room's
   // wall face, and the outside sill beyond the glass.
   if(o.bench){const run=(lo:number,hi:number,y:number,h:number,inner:number,outer:number,mat:T.Material,name:string)=>{const mid=(lo+hi)/2,depth=(inner+outer)/2,x=a[0]+dx*mid-dz*side*depth,z=a[1]+dz*mid+dx*side*depth;const obj=box(parent,x,y,z,hi-lo,h,inner-outer,mat,region);obj.rotation.y=-Math.atan2(dz,dx);obj.name=name;return obj;};
    run(o.from,o.to,.12+o.sill-BENCH,BENCH,.355+.08,.12,m.wood,'window-bench');run(o.from,o.to,.12+o.sill-BENCH,BENCH,.12,-.145,realistic?m.stone:m.wall,'window-sill');}cursor=o.to;}part(cursor,len,.12,2.67,m.wall);
 }
 const N=-9.61,S=9.61,W=-6,E=6,BENCH=.06;
 // Upper rooms have a plastered ceiling this far (vertically) below the roof slab: the insulated build-up.
 const CEILING=realistic?.28:0;
 // The east knee wall is 0.55 m high under a spruce sill, with the lowest roof windows just above it (owner photo of
 // the south-east room); it stands further out than the plan's line, which would make it 1.2 m high.
 const eastKnee=((8-.045-CEILING-3.07-.55)*6.55/(8-2.95)-UPPER_PLAN_X_OFFSET)/PLAN_SCALE+1012;
 // The west knee wall, along the gallery, is 0.4 m high under a deep spruce shelf of books, the rafters landing on it
 // (owner photographs of the gallery); on the plan's line it would be 1.1 m high.
 const WEST_KNEE=.4,westKnee=(-(8-.045-CEILING-3.07-WEST_KNEE)*6.55/(8-2.95)-UPPER_PLAN_X_OFFSET)/PLAN_SCALE+1012;
 // The dining alcove's stretch of the east wall, between its partitions, belongs to Office Nook Window Expansion, not to
 // the east façade: its window and garden door stay as they are until that option makes them one pane.
 const alcoveNorth=p(1229,524)[1]-N,alcoveSouth=p(1229,669)[1]-N;
 capture('east',ground,()=>{facade(ground,[E,N],[E,N+alcoveNorth],[{from:1.9,to:4.6,sill:.1,head:2.2,kind:'french',door:['door-bedroom-garden','bedroom’s garden doors']},{from:6.45,to:8.95,sill:0,head:2.2,kind:'lift',door:['door-bath-garden','bathroom’s garden door']}],'main');facade(ground,[E,N+alcoveSouth],[E,S],[{from:15-alcoveSouth,to:17.45-alcoveSouth,sill:.1,head:2.25,kind:'lift',door:['door-sitting-garden','living room’s garden door']}],'main');});
 capture('nookWindow',ground,()=>facade(ground,[E,N+alcoveNorth],[E,N+alcoveSouth],[{from:10.3-alcoveNorth,to:11.15-alcoveNorth,sill:.95,head:2.2},{from:12-alcoveNorth,to:13-alcoveNorth,sill:0,head:2.2,door:['door-dining-garden','dining room’s garden door']}],'main'));
 const kitchenSouth=p(795,464)[1],kitchenEast=p(970,182)[0],westSplit=kitchenSouth-N,northSplit=kitchenEast-W;
 capture('kitchen',ground,()=>facade(ground,[W,N],[W,kitchenSouth],[{from:2.75,to:5.74,sill:0,head:2.1,kind:'sliding',door:['door-kitchen-terrace','kitchen’s terrace door']}],'kitchen'));
 facade(ground,[W,kitchenSouth],[W,S],[{from:9.1-westSplit,to:9.93-westSplit,sill:1.05,head:2.1},{from:11.92-westSplit,to:12.89-westSplit,sill:0,head:2.3,kind:'passage'},{from:14.86-westSplit,to:15.94-westSplit,sill:0,head:2.2,door:['door-sitting-courtyard','living room’s courtyard door']}],'main');
 // The breakfast window is two casements on a centre mullion (owner photographs of the kitchen).
 capture('kitchen',ground,()=>facade(ground,[W,N],[kitchenEast,N],[{from:1.8,to:3,sill:.7,head:2.15,mullion:2.4}],'kitchen'));
 // The garden bedroom's north wall, behind the bed, has no window (owner).
 facade(ground,[kitchenEast,N],[E,N],[{from:5.48-northSplit,to:6.55-northSplit,sill:0,head:2.2,door:['door-north','north door'],hung:'to'}],'main');
 // The living room's two south windows (SOUTH_WINDOWS).
 capture('east',ground,()=>facade(ground,[W,S],[E,S],SOUTH_WINDOWS,'main'));
 for(const [a,b,c,d] of [[965,194,965,382],[964,386,1003,386],[1030,388,1043,388],[988,389,988,464],[814,464,833,464],[868,464,906,464],[946,464,952,464],[980,464,1001,464],[1029,464,1043,464],[1043,388,1126,388],[1175,388,1218,388],[1050,388,1050,462],[1114,428,1114,462],[1050,462,1114,462],[1050,470,1050,620],[1050,653,1050,669],[1050,524,1215,524],[1037,669,1078,669],[814,669,959,669],[893,464,893,609],[893,652,893,669],[829,507,893,507],[869,559,893,559],[869,598,893,598],[829,598,833,598]])wall(ground,a,b,c,d);
 // The walk-in pantry's doorway sits behind the hidden door in the kitchen's tall-cabinet wall (interiors.ts).
 // The walk-in pantry's west side is solid down to its wall with the WC: the thick wall drawn between it and the facade.
 wall(ground,816,466,816,505).scale.z=26*PLAN_SCALE;
 // The dining alcove opens into the sitting room between two piers, as drawn on the plan.
 wall(ground,1166,669,1215,669);
 // Opening the east façade takes away the outside wall these partitions stop at: each runs on to the oak post at the
 // new glass, 0.12 m inside the façade line (renovations.ts).
 for(const [x,z] of [[1218,388],[1215,524],[1215,669]]){const run=wall(ground,x,z,1012+(E-.12)/PLAN_SCALE,z);run.visible=false;(additions.east??=[]).push(run);}
 // Door leaves: thin panels cut with the walls in floor views. Steel-framed glazed leaves follow the photographs.
 const panel=(x1:number,z1:number,x2:number,z2:number,y:number,h:number,t:number,mat:T.Material,door=true)=>{const o=wall(ground,x1,z1,x2,z2,h,y,mat);o.scale.z=t;return door?passable(o):o;};
 // Steel glazed leaves: six panes between slim bars, and a black lever on both faces of doors (owner photos).
 const glazedLeaf=(x1:number,z1:number,x2:number,z2:number,height=2.1,door=true)=>{const at=(t:number):[number,number]=>[x1+(x2-x1)*t,z1+(z2-z1)*t];const pane=panel(x1,z1,x2,z2,.14,height,.02,glass,door);for(const [a,b] of [[0,.07],[.93,1]])panel(...at(a),...at(b),.14,height,.05,m.dark,door);for(const [y,h] of [[.14,.14],[.14+height-.06,.06],...[1,2,3,4,5].map(k=>[.28+k*(height-.34)/6-.015,.03])])panel(x1,z1,x2,z2,y,h,.05,m.dark,door);
  if(door){const [ax,az]=p(...at(.86)),[bx,bz]=p(x2,z2),[cx,cz]=p(x1,z1),len=Math.hypot(bx-cx,bz-cz),nx=-(bz-cz)/len,nz=(bx-cx)/len;for(const d of [-1,1]){const lever=passable(box(ground,ax+nx*d*.045,1.04,az+nz*d*.045,.13,.022,.022,m.switch));lever.rotation.y=-Math.atan2(bz-cz,bx-cx);}}return pane;};
 // A door indoors: what `build` adds to `floor`, hung at the plan's (x, z) and turned from one direction of the plan to
 // another. A leaf built first as it stands open turns shut.
 type Swing={build:()=>void;at:[number,number];from:[number,number];to:[number,number]};
 const indoor=(floor:T.Group,key:HouseDoor,what:string,swings:Swing[],drawnOpen=false,y?:number)=>hang.door(floor===basement?cellarDoors:floor,key,{what,drawnOpen,y,leaves:swings.map(({build,at,from,to})=>{const start=floor.children.length;build();return {parts:floor.children.slice(start),hinge:p(...at),turn:turning(from,to)};})});
 // A door between two rooms, hung at the face of the wall it opens from: hinged at the first point of the plan and shutting
 // toward the second, 2.03 m high from `y`, opening to the right of that line (`side` 1) or to its left (-1). Spruce boards laid across, as in the owner's
 // photographs, or `glazed` in black steel; a black lever on each face. Drawn open unless `shut`.
 const boardSeam=material('#a98a5d','#7d5528',.8),jamb=.045;
 const roomDoor=(floor:T.Group,key:HouseDoor,what:string,[from,to]:[[number,number],[number,number]],side:1|-1,y:number,{shut=false,glazed=false,face=.125}:{shut?:boolean;glazed?:boolean;face?:number}={})=>{
  const a=p(...from),b=p(...to),len=Math.hypot(b[0]-a[0],b[1]-a[1]),line=[(b[0]-a[0])/len,(b[1]-a[1])/len] as const,into=[-line[1]*side,line[0]*side] as const;
  const hinge=[a[0]+line[0]*jamb+into[0]*face,a[1]+line[1]*jamb+into[1]*face] as const,along=shut?line:into,off=shut?[-into[0],-into[1]]:line,W=len-2*jamb,H=2.03,parts:T.Object3D[]=[];
  const piece=(lo:number,hi:number,at:number,h:number,t:number,mat:T.Material,d=0)=>{const u=(lo+hi)/2,o=passable(box(floor,hinge[0]+along[0]*u+off[0]*(.0225+d),y+at,hinge[1]+along[1]*u+off[1]*(.0225+d),hi-lo,h,t,mat));
   o.rotation.y=-Math.atan2(along[1],along[0]);o.userData.base=y+at;o.userData.height=h;cutWalls.push(o);parts.push(o);return o;};
  if(glazed){piece(0,W,.01,H,.012,glass);for(const [lo,hi] of [[0,.05],[W-.05,W],[W/2-.0125,W/2+.0125]])piece(lo,hi,.01,H,.045,m.dark);for(const [at,h] of [[.01,.07],[H-.04,.05],...[.25,.5,.75].map(k=>[k*H,.025])])piece(0,W,at,h,.045,m.dark);}
  else{piece(0,W,.01,H,.045,m.spruce).name='spruce-door';if(realistic)for(let k=1;k<9;k++)piece(0,W,.01+H*k/9,.004,.047,boardSeam);}
  for(const d of [-.045,.045])piece(W-.17,W-.05,1.03,.022,.022,m.switch,d).name='room-door-lever';
  hang.door(floor===basement?cellarDoors:floor,key,{what,drawnOpen:!shut,leaves:[{parts,hinge,turn:shut?turning(line,into):turning(into,line)}]});};
 // The spruce frame round such a door, cut with the walls in floor views, and the wall over it, whose top is `top`.
 const roomDoorway=(floor:T.Group,[a,b]:[[number,number],[number,number]],y:number,top:number,framed=true)=>{
  const [ax,az]=p(...a),[bx,bz]=p(...b),len=Math.hypot(bx-ax,bz-az),k=.04/len,at=(t:number):[number,number]=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
  passable(wall(floor,...a,...b,top-y-2.05,y+2.05));
  if(framed){for(const [lo,hi,yy,h] of [[-k,k,0,2.05],[1-k,1+k,0,2.05],[-2*k,1+2*k,2.05,.08]]){const o=wall(floor,...at(lo),...at(hi),h,y+yy,m.spruce);o.scale.z=.25;o.name='room-door-frame';if(yy)passable(o);}}};
 // Kitchen to hall: black steel glazed door, open against the Flur wall (CA9A8382).
 // Link to hall: a black steel glazed door hinged on the passage's south jamb, standing open into the hall (8D147C45).
 indoor(ground,'door-passage','hall door',[{build:()=>{glazedLeaf(808,647,843,647,2.25).name='hall-passage-door';},at:[808,647],from:[1,0],to:[0,-1]}],true);
 indoor(ground,'door-kitchen','kitchen door',[{build:()=>glazedLeaf(978,464,978,437),at:[978,464],from:[0,-1],to:[-1,0]}],true);
 indoor(ground,'door-bedroom','bedroom door',[{build:()=>panel(1001,464,1001,437,.14,2.08,.045,m.wood),at:[1001,464],from:[0,-1],to:[1,0]}],true);
 // Bedroom to bath: glazed steel double doors, both leaves open into the bath (IMG_1451).
 indoor(ground,'door-bath','bathroom’s doors',([[1128,1],[1174,-1]] as const).map(([x,way])=>({build:()=>glazedLeaf(x,391,x,414),at:[x,391],from:[0,1],to:[way,0]})),true);
 // Hall to dining room: a black steel glazed door, closed at the dining room's face of the wall, under a plaster head
 // level with the sitting-room doors (owner photograph of the hall; hinged on the north jamb on the ground plan).
 indoor(ground,'door-dining','dining room’s door',[{build:()=>{glazedLeaf(1052,620,1052,653,2.3).name='hall-dining-door';},at:[1052,620],from:[0,1],to:[1,0]}]);panel(1050,620,1050,653,2.44,.35,.18,m.plaster,false);
 // The hall's opening into the west corridor has a plaster head at the same height (owner photograph from the hall).
 panel(893,609,893,652,2.44,.35,.18,m.plaster,false);
 // Hall to sitting room: steel-framed glazed double doors between fixed side panels (IMG_1461).
 {for(const [x1,x2] of [[959,978],[1018,1037]])glazedLeaf(x1,669,x2,669,2.3,false);
  indoor(ground,'door-sitting','living room’s doors',([[978,1],[1018,-1]] as const).map(([x,way])=>({build:()=>glazedLeaf(x,669,998,669,2.3),at:[x,669],from:[way,0],to:[0,1]})));panel(959,669,1037,669,2.44,.35,.18,m.plaster,false);}
 const at=(x:number,z:number)=>p(x,z);let q:[number,number];
 mainStair(ground);
 // Hall WC: the south doorway opens from the Diele; the east partition ends before the hall passage.
 indoor(ground,'door-wc','WC’s door',[{build:()=>{panel(833,598,833,563,.14,2.1,.045,m.wood).name='hall-wc-open-door';},at:[833,598],from:[0,-1],to:[1,0]}],true);
 // The living room's chimney breast stands 0.35 m proud of the south wall; its open firebox, a third of a metre deep, is
 // pale firebrick sooted at the back, over a raised brick floor (owner photograph of the fire).
 q=at(1010,877);{const face=S-.345-.35,back=q[1]+.4,mid=(face+back)/2,open=.575,top=1.18,deep=.33,brick=material('#d9cfbd','#c9b89a',.9),soot=material('#6b6760','#2e2a26',.95);
  for(const d of [-1,1])box(ground,q[0]+d*(open+.125),.1,mid,.25,2.9,back-face,m.plaster);box(ground,q[0],top,face+deep/2,open*2,3-top,deep,m.plaster);box(ground,q[0],.1,(face+deep+back)/2,open*2,2.9,back-face-deep,m.plaster);
  const lining=(o:T.Mesh)=>{o.name='living-firebrick';return o;};lining(box(ground,q[0],.16,face+deep-.01,open*2,top-.16,.02,brick));for(const d of [-1,1])lining(box(ground,q[0]+d*(open-.01),.16,face+deep/2,.02,top-.16,deep,brick));
  lining(box(ground,q[0],.16,face+deep/2,open*2,.12,deep,brick));box(ground,q[0],.62,face+deep-.021,open*2-.04,top-.62,.002,soot);
  for(const [x,turn] of [[-.12,.25],[.1,-.2]]){const log=box(ground,q[0]+x,.33,face+deep/2,.42,.09,.09,m.trunk);log.rotation.y=turn;}}
 // Entrance link and the angled garage / guest wing traced in source coordinates.
 const guestOutline=[[116,535],[475,573],[461,668],[367,671],[316,1228],[49,1208]].map(([x,z])=>p(x,z));poly(guestOutline,.16,0,m.floor,ground,'guest');
 // The garage floor is a glossy white poured resin (owner photographs of the garage).
 {const resin=material('#f2f1ec','#ecebe5',.16);resin.name='garage-resin';poly([[116,535],[475,573],[461,668],[367,671],[350,790],[106,766]].map(([x,z])=>p(x,z)),.02,.165,resin,ground).name='garage-resin-floor';}
 const linkOutline=[[459,574],[811,574],[811,672],[367,671],[370,647],[449,646]].map(([x,z])=>p(x,z));poly(linkOutline,.16,0,m.tile,ground,'courtyard');
 // The front door: one flush leaf of pale spruce, hinged at the west corner, its lever on the east side, then a
 // full-height glazed side light up to the first glazing post (owner photographs from the walk and the corridor).
 facade(ground,p(478,574),p(811,574),[{from:.05,to:1.15,sill:0,head:2.3,kind:'oak',door:['door-front','front door']},{from:1.15,to:2,sill:0,head:2.3,kind:'fixed'},{from:2,to:4.2,sill:0,head:2.3,kind:'fixed'},{from:4.2,to:6.41,sill:0,head:2.3,kind:'fixed'},{from:6.41,to:8.7,sill:0,head:2.3,kind:'lift',full:true,door:['door-link-north','entrance’s sliding door']}],'courtyard');
 // The courtyard door matches the entrance glazing opposite: a 2.30 m two-leaf lift-and-slide door (James, Dec 2026).
 facade(ground,p(464,667),p(811,667),[{from:6.9,to:8.9,sill:0,head:2.3,kind:'lift',full:true,door:['door-link-courtyard','courtyard door']}],'courtyard');
 // The guest hall's outside door: one flush leaf, pale spruce toward the hall in a plastered reveal and stained brown
 // outside (BCB428AA, 332A1D1B). Hinged on its south side: the stair's foot stands beside the north one.
 facade(ground,p(93,766),p(49,1208),[{from:3.05,to:4.2,sill:0,head:2.2,kind:'oak',door:['door-guest-garden','guest wing’s outside door'],hung:'to'},{from:5,to:5.9,sill:1,head:2.15},{from:9.1,to:10,sill:1,head:2.15}],'guest');
 facade(ground,p(367,671),p(316,1228),[{from:4.45,to:7.15,sill:0,head:2.3,kind:'lift',door:['door-yoga','yoga room’s door']},{from:10.1,to:12.9,sill:0,head:2.3,kind:'lift',door:['door-wellness','wellness room’s door']}],'guest');
 facade(ground,p(49,1208),p(316,1228),[],'guest');
 facade(ground,p(116,535),p(475,573),[{from:5,to:5.85,sill:.95,head:2.05},{from:6.15,to:7,sill:.95,head:2.05},{from:7.3,to:8.15,sill:.95,head:2.05}],'guest');
 // The door from the garage passage sits in the south half of the guest wing's east wall, 1.03–2.04 m from its north
 // corner (exposé ground plan; owner, 2026-12-10).
 // The wall runs on past the door to the link's south wall, so no slot opens between the two beside the door.
 facade(ground,p(475,573),GUEST_EAST_END,[{from:GARAGE_DOOR[0],to:GARAGE_DOOR[1],sill:0,head:2.2,kind:'passage'}],'guest');
 // The walls the link meets at either end are plastered on its side, round their passages (photographs from the hall
 // and the link's east end): the main house's west wall and the guest wing's east wall.
 if(realistic){const inLink=p(625,620),linkFace=(a:number[],b:number[],t0:number,t1:number,y0:number,y1:number)=>{const len=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/len,uz=(b[1]-a[1])/len,mx=a[0]+ux*(t0+t1)/2,mz=a[1]+uz*(t0+t1)/2;
   let nx=-uz,nz=ux;if(nx*(inLink[0]-mx)+nz*(inLink[1]-mz)<0){nx=-nx;nz=-nz;}const o=box(ground,mx+nx*.111,y0,mz+nz*.111,t1-t0,y1-y0,.012,m.plaster);o.rotation.y=-Math.atan2(uz,ux);o.name='link-wall-plaster';o.castShadow=false;};
  const north=p(0,574)[1]+.345,south=p(0,667)[1]-.345,main=[W,north],mainEnd=[W,south];
  linkFace(main,mainEnd,0,2.31-north,.16,2.75);linkFace(main,mainEnd,3.28-north,south-north,.16,2.75);linkFace(main,mainEnd,2.31-north,3.28-north,2.42,2.75);
  const [ga,gb]=[p(475,573),p(466,647)],start=(north-ga[1])/(gb[1]-ga[1])*Math.hypot(gb[0]-ga[0],gb[1]-ga[1]);
  const end=(south-ga[1])/(gb[1]-ga[1])*Math.hypot(gb[0]-ga[0],gb[1]-ga[1]);linkFace(ga,gb,start,GARAGE_DOOR[0],.16,2.75);linkFace(ga,gb,GARAGE_DOOR[1],end,.16,2.75);linkFace(ga,gb,GARAGE_DOOR[0],GARAGE_DOOR[1],2.32,2.75);}
 // Garage south wall toward the loggia, cladding outside and plaster inside.
 facade(ground,p(367,671),p(464,667),[],'courtyard');
 // Where it meets the wall facing the garage doors, the corner is plastered on the garage side (owner photographs).
 {const [ax,az]=p(354.3,656.3),[bx,bz]=p(370,671.5),corner=box(ground,(ax+bx)/2,.12,(az+bz)/2,bx-ax,2.67,bz-az,m.plaster);corner.name='garage-corner-plaster';corner.userData.base=.12;corner.userData.height=2.67;cutWalls.push(corner);}
 // At the link's west end a full-height timber door stands closed in the passage to the garage corridor (photographs from
 // the hall and the link's east end).
 {const [ax,az]=p(475,573),[bx,bz]=p(466,647),len=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/len,uz=(bz-az)/len,t=(GARAGE_DOOR[0]+GARAGE_DOOR[1])/2;
  const garageDoor=passable(box(ground,ax+ux*t-uz*.12,.16,az+uz*t+ux*.12,.05,2.04,GARAGE_DOOR[1]-GARAGE_DOOR[0]-.02,m.wood));garageDoor.name='garage-corridor-door';garageDoor.rotation.y=Math.atan2(ux,uz);
  const t0=GARAGE_DOOR[0]+.01;hang.door(ground,'door-garage-corridor',{what:'door to the garage',leaves:[{parts:[garageDoor],hinge:[ax+ux*t0-uz*.15,az+uz*t0+ux*.15],turn:turning([ux,uz],[-uz,ux])}]});}
 // Two opaque boarded garage doors on the west façade.
 facade(ground,p(116,535),p(93,766),[{from:.7,to:3.3,sill:0,head:2.05,kind:'garage'},{from:3.85,to:6.35,sill:0,head:2.05,kind:'garage'}],'guest');
 // The guest hall's end walls, along the stair in the north and by the bedroom in the south, run flush from the hall floor
 // up to the slope, with no ledge between (BCB428AA, IMG_1594). Their center lines, in the upper plan's trace pixels.
 const atriumNorth=(x:number)=>780+(x-207)*9/85,atriumSouth=(x:number)=>934+(x-193)*9.4/84.5;
 for(const a of [[106,766,350,790],[210,781,198,893],[92,929,193,940],[80,987,183,997],[189,981,188,1000],[145,1000,143,1052],[80,1078,145,1082]])wall(ground,...a as [number,number,number,number]);
 // The hall's north wall stands flush under the study's wall above it (BCB428AA).
 wall(ground,90,atriumNorth(142),207,atriumNorth(259));
 // The middle wall between the yoga room and the wellness room, in a group of its own so the Pilates studio, and the Open
 // Yoga & Wellness Rooms change, can take it out.
 {const middle=new T.Group();middle.name='guest-middle-wall';middle.userData.studioWall=true;middle.userData.replacedBy='guestOpen';ground.add(middle);wall(middle,236,945,338,956);
  // With the wall out, a single steel post at its middle carries the floor above, like the wellness room's column; shown
  // by the studio (studioPost) and by the Open Yoga & Wellness Rooms change (guestOpen). It stays visible here so static
  // batching keeps it; the viewer hides it.
  const post=new T.Group();post.name='guest-middle-post';post.userData.studioPost=true;post.userData.addedBy='guestOpen';ground.add(post);
  const [px,pz]=p(287,950.5),column=add(cylinderGeo,m.dark,post);column.scale.set(.07,2.67,.07);column.position.set(px,.12+1.335,pz);column.name='guest-middle-post-column';column.userData.base=.12;column.userData.height=2.67;cutWalls.push(column);}
 // From the guest hall to the yoga room, opening into the hall, as on the ground plan (the owner's photograph from the hall
 // shows its spruce frame). Between the yoga and wellness rooms the plan has a sliding door on the yoga room's side of the
 // middle wall, and it goes with that wall.
 {const way:[[number,number],[number,number]]=[[193.6,935],[198,894]];roomDoorway(ground,way,.12,2.79);roomDoor(ground,'door-yoga-hall','yoga room’s hall door',way,-1,.14);
  const middle=new T.Group();middle.name='guest-middle-door';middle.userData.studioWall=true;middle.userData.replacedBy='guestOpen';ground.add(middle);const [ax,az]=p(236,945),[bx,bz]=p(338,956),len=Math.hypot(bx-ax,bz-az),x=(bx-ax)/len,z=(bz-az)/len,W=1.12;passable(wall(middle,194,940.4,236,945,.62,.12+2.05));
  const parts:T.Object3D[]=[],piece=(lo:number,hi:number,y:number,h:number,t:number,mat:T.Material,d=0)=>{const u=(lo+hi)/2,off=.125+d,o=passable(box(middle,ax+x*u+z*off,y,az+z*u-x*off,hi-lo,h,t,mat));o.rotation.y=-Math.atan2(z,x);o.userData.base=y;o.userData.height=h;cutWalls.push(o);parts.push(o);return o;};
  piece(.02,W+.02,.14,2.06,.04,m.spruce).name='spruce-door';if(realistic)for(let k=1;k<9;k++)piece(.02,W+.02,.14+2.06*k/9,.004,.042,boardSeam);piece(.07,.095,1.02,.3,.02,m.switch,.03);
  hang.door(middle,'door-yoga-wellness',{what:'sliding door to the wellness room',drawnOpen:true,leaves:[{parts,slide:[-x*(W-.02),0,-z*(W-.02)]}],seconds:1.3});}
 // Guest WC door on its east wall, open against the WC's north wall.
 indoor(ground,'door-guest-wc','guest WC’s door',[{build:()=>{panel(191,945,156,947.5,.16,2.05,.045,m.wood).name='guest-wc-door';},at:[191,945],from:[-35,2.5],to:[-2,35]}],true);
 // The sauna's glass front opens onto the wellness room beside a black steel column (10064ED8).
 {q=at(183,1083);const column=add(cylinderGeo,m.dark,ground);column.scale.set(.07,2.67,.07);column.position.set(q[0],.12+1.335,q[1]);column.name='wellness-steel-column';column.userData.base=.12;column.userData.height=2.67;cutWalls.push(column);}
 ground.add(guestStair(m.wood,m.dark));
 // Loggia slabs, existing posts and fireplace; roof remains part of the connection. The paving lies flush with the lawn
 // beside it, 0.14 m below the link and guest-wing floors (IMG_1563, photographs 15 and 69).
 const terrace=[[393,676],[810,676],[810,846],[446,846],[408,1235],[318,1224]].map(([x,z])=>p(x,z));poly(terrace,.09,-.07,m.paving,ground,'courtyard');
 for(const [x,z] of [[447,761],[574,761],[690,761],[435,873],[422,987],[413,1102]]){q=at(x,z);box(ground,q[0],.02,q[1],.2,.2,.2,m.stone,'courtyard').name='courtyard-post-plinth';box(ground,q[0],.22,q[1],.14,2.58,.14,m.wall,'courtyard').name='courtyard-post';}
 // Stone block steps up from the paving to the link's courtyard opening and the guest wing's two courtyard doors, their
 // tops just below the thresholds (IMG_1431, IMG_1563).
 for(const [a,b,from,to] of [[p(464,667),p(811,667),6.9,8.9],[p(367,671),p(316,1228),4.45,7.15],[p(367,671),p(316,1228),10.1,12.9]] as const){
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),ux=(b[0]-a[0])/len,uz=(b[1]-a[1])/len,mid=(from+to)/2,centre=p(625,800),s=Math.sign(-uz*(centre[0]-a[0]-ux*mid)+ux*(centre[1]-a[1]-uz*mid));
  const step=box(ground,a[0]+ux*mid-uz*s*.28,.02,a[1]+uz*mid+ux*s*.28,to-from+.2,.13,.35,m.paving,'courtyard');step.rotation.y=-Math.atan2(uz,ux);step.name='courtyard-step';}
 // Cream mantel-style fireplace at the guest and link corner (FDE39D63), standing on the paving.
 q=at(380,772);box(ground,q[0],.02,q[1],.55,1.15,1.1,m.plaster,'courtyard').name='courtyard-fireplace';box(ground,q[0]+.04,1.17,q[1],.66,.07,1.28,m.plaster);box(ground,q[0]+.28,.22,q[1],.02,.55,.62,m.dark);
 // Upper-floor cutaway: layout under the roof, at an inferred 2.95 m floor level.
 // Open stairwell in the slab, rather than an opaque dark patch.
 const slabShape=new T.Shape([[westKnee-3,183],[eastKnee+3,183],[eastKnee+3,875],[westKnee-3,875]].map(([x,z])=>{const a=p(x,z);return new T.Vector2(a[0],-a[1])}));
 const voidPath=new T.Path([[958,458],[1000,458],[1000,466],[1096,466],[1096,668],[958,668]].map(([x,z])=>{const a=p(x,z);return new T.Vector2(a[0],-a[1])}));slabShape.holes.push(voidPath);const slabGeo=new T.ExtrudeGeometry(slabShape,{depth:.15,bevelEnabled:false});slabGeo.rotateX(-Math.PI/2);const slab=add(slabGeo,m.floor,upper);slab.position.y=2.92;slab.name='main-floor-with-atrium';
 const upperWalls=[[westKnee,407,964,407],[1064,196,1064,279],[1000,282,1128,282],[1000,282,1000,345],[1000,379,1000,407],[1128,282,1128,345],[1128,379,1128,407],[1064,341,1064,407],[992,407,1136,407],[westKnee,668,1100,668],[1132,668,eastKnee,668],[1042,669,1042,824],[1042,860,1042,875],[925,674,925,721],[925,721,938,721],[974,674,974,721],[1164,409,eastKnee,409],[1164,409,1164,425],[1164,449,1164,487],[1164,487,eastKnee,487]];
 const partitions:{walls:number[][];floor:number;roof:'main'|'guest'}[]=[{walls:upperWalls,floor:3.07,roof:'main'}];
 // Full double-height Luftraum from the upper plan, with galleries on both sides.
 for(const rail of [[958,458,958,668],[1000,466,1096,466],[1096,466,1096,668]])galleryRail(upper,...rail as [number,number,number,number]);
 // A steel hanger rod ties the stair-side rail up to the ceiling a little south of the stair's head (owner photograph).
 bar(upper,p(958,0)[0],4.08,p(0,505)[1],5.27-4.08).name='gallery-rail-hanger';
 // The upper-floor view keeps the real ground floor beneath, seen through the atrium.
 // The guest gallery has a real open stair atrium along its west side, from the study's wall to the bedroom's.
 const guestUpper=[[222,544],[397,563],[332,1221],[163,1209],[188,atriumSouth(188)],[253,atriumSouth(253)],[267,802],[246,797],[246,atriumNorth(246)],[202,atriumNorth(202)]].map(([x,z])=>p(x,z));
 const guestSlabShape=new T.Shape(guestUpper.map(([x,z])=>new T.Vector2(x,-z)));
 const guestSlabGeo=new T.ExtrudeGeometry(guestSlabShape,{depth:.15,bevelEnabled:false});guestSlabGeo.rotateX(-Math.PI/2);const guestSlab=add(guestSlabGeo,m.floor,upper,'guest');guestSlab.position.y=2.95;guestSlab.name='guest-floor-with-atrium';
 // The bedroom's door lines up with the study's across the gallery, and the shower room's east wall with its west jamb;
 // the shower room's door is at the shower's side (upper plan; owner photographs from the study door and the bedroom).
 partitions.push({walls:[[207,780,292,789],[324,793,371,798],[193,934,277.5,943.4],[309.6,946.4,356,951],[186,1035,264.8,1043.9],[193,934,186,1035],[274.3,943,271.7,971.1],[268.8,1001.7,264.8,1043.9]],floor:3.07,roof:'guest'});
 // Named without "stair": the whole-house view leaves out upper-floor pieces named for stairs (duplicates of the ground ones).
 const guestLanding=poly([[246,797],[267,802],[263,839],[242,836]].map(([x,z])=>p(x,z)),.15,2.95,m.floor,upper);guestLanding.name='guest-upper-landing';
 {const a=p(263,839),b=p(253.5,936.5);
  for(const y of [3.28,3.52,3.76,4.02])segment(upper,[a[0],y,a[1]],[b[0],y,b[1]],.025,m.dark);
  for(let t=0;t<=1.01;t+=.25)box(upper,a[0]+(b[0]-a[0])*t,3.1,a[1]+(b[1]-a[1])*t,.045,.96,.045,m.dark);
 }


 // Basement is displayed as its own cutaway; surrounding land hides it in the other views, where it is still drawn, so the
 // hall's stairwell leads down into it. Walls rise to the ground floor; the basement view cuts them 1.3 m up.
 const BASEMENT_WALL=2.27;
 rectFloor(basement,835,189,1227,868,-2.45,m.stone);
 // The hobby room's window (owner photographs, December 2026): a tall window in the south wall's light well, two equal
 // larch-coloured casements on a deep timber sill set well back in a plastered reveal, the west casement's handle on the
 // meeting stiles; full-length linen curtains hang open at both sides from a black rod just under the ceiling. Outside,
 // the light well's concrete shaft rises to the grate. Pieces taller than the basement cutaway are cut with its walls.
 // Sizes are read from the photographs: about 1.30 m wide, sill 0.32 m and head 2.10 m above the floor.
 function tallBasementWindow(from:number,to:number,sill:number,head:number){
  const y0=-2.3,[xa]=p(from,0),[xb]=p(to,0),[,line]=p(0,861),inner=line-.09,outer=p(0,877)[1]+.105,frame=inner+.38;
  const cut=(o:T.Mesh,y:number,h:number)=>{o.userData.base=y;o.userData.height=h;cutWalls.push(o);return o;};
  const part=(x1:number,x2:number,y:number,h:number,z1:number,z2:number,mat:T.Material)=>cut(box(basement,(x1+x2)/2,y,(z1+z2)/2,x2-x1,h,z2-z1,mat),y,h);
  const yS=y0+sill,yH=y0+head;
  // Reveal: plaster below the sill board, over the head and at both sides, from the room's face out to the façade.
  part(xa,xb,y0,sill-.04,inner,outer,m.plaster);part(xa,xb,yH,BASEMENT_WALL-head,inner,outer,m.plaster);
  for(const [a,b] of [[xa-.12,xa],[xb,xb+.12]])part(a,b,y0,BASEMENT_WALL,inner,outer,m.plaster);
  // The deep sill board, proud of the wall by 3 cm, and the frame with its two casements.
  part(xa-.02,xb+.02,yS-.04,.04,inner-.03,frame-.03,m.wood).name='hobby-window-sill';
  const t=.07,s=.065,mid=(xa+xb)/2,fz=[frame-.035,frame+.035] as const;
  for(const [a,b] of [[xa,xa+t],[xb-t,xb]])part(a,b,yS,head-sill,...fz,m.spruce);
  for(const [y,h] of [[yS,t],[yH-t,t]])part(xa,xb,y,h,...fz,m.spruce);
  for(const [a,b] of [[xa+t,mid],[mid,xb-t]]){
   for(const [c,d] of [[a,a+s],[b-s,b]])part(c,d,yS+t,head-sill-2*t,fz[0]-.012,fz[1]-.02,m.spruce);
   for(const y of [yS+t,yH-t-s])part(a,b,y,s,fz[0]-.012,fz[1]-.02,m.spruce);
   const pane=part(a+s,b-s,yS+t+s,head-sill-2*t-2*s,frame-.006,frame+.006,glass);pane.name='hobby-window-glass';}
  // Black lever on the west casement's meeting stile.
  part(mid-.05,mid-.025,yS+1.05,.03,fz[0]-.05,fz[0]-.012,m.dark);part(mid-.045,mid-.03,yS+.92,.16,fz[0]-.07,fz[0]-.05,m.dark).name='hobby-window-handle';
  // The light well's shaft: concrete ends and back wall from below the sill up to the grate, and a gravel floor.
  const [wa]=p(1069,0),[wb]=p(1165,0),back=outer+.75;
  part(wa,wb,yS-.25,.05,outer,back,m.stone);
  for(const [a,b] of [[wa-.15,wa],[wb,wb+.15]])part(a,b,yS-.25,-(yS-.25),outer,back,m.stone);
  part(wa-.15,wb+.15,yS-.25,-(yS-.25),back,back+.15,m.stone);
  // Rod and curtains: a 2.5 m rod on two brackets, and two pleated linen panels gathered open beside the glass.
  const rodY=y0+2.16,rodZ=inner-.12;
  const rod=add(cylinderGeo,m.dark,basement);rod.scale.set(.012,xb-xa+1.1,.012);rod.rotation.z=Math.PI/2;rod.position.set(mid,rodY,rodZ);cut(rod,rodY,.024).name='hobby-curtain-rod';
  for(const x of [xa-.45,xb+.45])part(x-.01,x+.01,rodY-.02,.04,rodZ,inner,m.dark);
  const drop=rodY-.02-(y0+.01),linen=material('#e2dbcd','#d4cab7',.95);linen.side=T.DoubleSide;linen.userData.photo='linen';
  for(const [a,b] of [[xa-.55,xa+.12],[xb-.2,xb+.55]]){
   const w=b-a,folds=Math.round(w/.15),geo=new T.PlaneGeometry(w,1,folds*6,1),pos=geo.attributes.position;
   for(let i=0;i<pos.count;i++){const u=(pos.getX(i)+w/2)/w;pos.setZ(i,.025*Math.sin(u*folds*Math.PI*2));}
   geo.computeVertexNormals();
   const panel=add(geo,linen,basement);panel.position.set((a+b)/2,y0+.01+drop/2,rodZ+.01);panel.scale.y=drop;cut(panel,y0+.01,drop).name='hobby-curtain';}
 }
  // Outer walls carry the light-well windows as a glazed band at the top of the cutaway.
 for(const [side,x1,z1,x2,z2] of [['north',841,195,1220,195],['south',841,861,1220,861],['west',841,195,841,861],['east',1220,195,1220,861]] as const){
  const along=z1===z2,windows=BASEMENT_WINDOWS.filter(w=>w.wall===side).sort((a,b)=>a.from-b.from);let from:number=along?x1:z1;
  const piece=(a:number,b:number,h:number,y:number,mat:T.Material=m.plaster)=>along?wall(basement,a,z1,b,z2,h,y,mat):wall(basement,x1,a,x2,b,h,y,mat);
  for(const w of windows){piece(from,w.from,BASEMENT_WALL,-2.3);from=w.to;
   if(w.sill!==undefined&&w.head!==undefined){piece(w.from,w.to,w.sill,-2.3);piece(w.from,w.to,BASEMENT_WALL-w.head,-2.3+w.head);tallBasementWindow(w.from,w.to,w.sill,w.head);continue;}
   piece(w.from,w.to,1,-2.3);piece(w.from,w.to,.3,-1.3,glass).scale.z=.03;piece(w.from,w.to,BASEMENT_WALL-1.3,-1);}
  piece(from,along?x2:z2,BASEMENT_WALL,-2.3);
 }
 // Doors from the Diele into Abstell, HWR, wine room and hobby room; Abstell and HWR are separate rooms.
 for(const a of [[983,199,983,287],[1065,199,1065,322],[841,344,984,344],[984,318,984,415],[984,447,984,456],[1065,352,1065,407],[1065,439,1065,497],[1065,524,1065,669],[1065,387,1220,387],[1065,462,1220,462],[841,460,1023,460],[1054,460,1065,460],[914,463,914,630],[841,669,1011,669],[1051,669,1220,669]])wall(basement,...a as [number,number,number,number],BASEMENT_WALL,-2.3);
 // Their doors, as on the basement plan: spruce in spruce frames off the hallway, and to the laundry a black steel glazed leaf
 // that stands open (owner photographs from the Diele, the boiler room and the laundry). The store room's door opens on the
 // plan's other jamb, clear of the cabinets.
 for(const [key,what,way,side,glazed] of [
  ['door-cellar-hall','cellar hallway’s door',[[1054,460],[1023,460]],1],['door-boiler','boiler room door',[[983.5,318],[983.5,287]],-1],['door-storage','storage room door',[[984,447],[984,415]],1],
  ['door-cellar','cellar room’s door',[[1065,322],[1065,352]],-1],['door-store','small store room’s door',[[1065,439],[1065,407]],1],['door-laundry','laundry door',[[1065,497],[1065,524]],-1,true],
 ] as [HouseDoor,string,[[number,number],[number,number]],1|-1,boolean?][]){roomDoorway(basement,way,-2.3,-2.3+BASEMENT_WALL,!glazed);roomDoor(basement,key,what,way,side,-2.3,{shut:!glazed,glazed});}
 // The wine cellar's door off the Diele (owner photograph, December 2026): a black steel leaf glazed in two columns of
 // five panes, the top row tallest, filling the opening in the cellar's east wall under a plaster head; a black lock
 // case over the north pane of the middle row.
 wall(basement,914,628,914,669,BASEMENT_WALL-2.08,-2.3+2.08);
 indoor(basement,'door-wine','wine cellar’s door',[{at:[914,665.7],from:[0,-1],to:[1,-.14],build:()=>{const x=914,z1=630,z2=665.7,H=2.08,y0=-2.3,f=.05/PLAN_SCALE,mid=(z1+z2)/2;
  const pane=(za:number,zb:number,y:number,h:number,t:number,mat:T.Material)=>{const o=wall(basement,x,za,x,zb,h,y,mat);o.scale.z=t;return passable(o);};
  pane(z1,z2,y0,H,.012,glass);
  for(const [a,b] of [[z1,z1+f],[z2-f,z2],[mid-.0125/PLAN_SCALE,mid+.0125/PLAN_SCALE]])pane(a,b,y0,H,.045,m.dark);
  for(const [y,h] of [[0,.07],[H-.05,.05],...[.18,.365,.552,.75].map(k=>[k*H-.0125,.025])])pane(z1,z2,y0+y,h,.045,m.dark);
  pane(z1+f,z1+f+.2/PLAN_SCALE,y0+.4*H,.33,.06,m.dark);
  for(const d of [-1,1]){const lever=passable(box(basement,p(x,0)[0]+d*.045,y0+1.02,p(0,z1+f+.05/PLAN_SCALE)[1],.022,.022,.12,m.dark));lever.name='wine-door-lever';}}}],false,-1.02);
 // The hobby room's door off the Diele (owner photograph from the room's east end, December 2026): the same black steel
 // glazed leaf as the wine cellar's, two columns of four panes, filling the opening in the room's north wall under a
 // plaster head, its lever on the west side. Pane rows are read from the photograph.
 wall(basement,1011,669,1051,669,BASEMENT_WALL-2.08,-2.3+2.08);
 indoor(basement,'door-hobby','hobby room’s door',[{at:[1051,669],from:[-1,0],to:[0,-1],build:()=>{const z=669,x1=1011,x2=1051,H=2.08,y0=-2.3,f=.05/PLAN_SCALE,mid=(x1+x2)/2;
  const pane=(xa:number,xb:number,y:number,h:number,t:number,mat:T.Material)=>{const o=wall(basement,xa,z,xb,z,h,y,mat);o.scale.z=t;return passable(o);};
  pane(x1,x2,y0,H,.012,glass);
  for(const [a,b] of [[x1,x1+f],[x2-f,x2],[mid-.0125/PLAN_SCALE,mid+.0125/PLAN_SCALE]])pane(a,b,y0,H,.045,m.dark);
  for(const [y,h] of [[0,.07],[H-.05,.05],...[.25,.5,.75].map(k=>[k*H-.0125,.025])])pane(x1,x2,y0+y,h,.045,m.dark);
  pane(x1+f,x1+f+.2/PLAN_SCALE,y0+.4*H,.33,.06,m.dark);
  for(const d of [-1,1]){const lever=passable(box(basement,p(x1+f+.05/PLAN_SCALE,0)[0],y0+1.02,p(0,z)[1]+d*.045,.12,.022,.022,m.dark));lever.name='hobby-door-lever';}}}],false,-1.02);
 // The flight down, under the flight up and against the same wall (owner photographs, December 2026): a deep square oak
 // landing one step below the hall in the corner of the kitchen and WC walls, entered from the hall, then twelve open oak
 // treads between a flat steel plate on the wall and a deep one on the open side, down to the Diele. Basement sheet
 // x 926-966 is hall x 906-946; 14 risers of 0.17 m.
 {const flight=new T.Group();flight.name='basement-flight';basement.add(flight);
  const [x0]=p(926,0),[x1]=p(966,0),x=(x0+x1)/2,width=x1-x0,[,north]=p(0,467.25),[,edge]=p(0,503),[,end]=p(0,612),step=(.142+2.3)/14,run=(end-edge)/12,landing=.142-step;
  const nose=(at:number)=>landing-step-(at-edge)*step/run;
  box(flight,x,landing-.07,(north+edge)/2,width,.07,edge-north,m.wood);
  for(const [px,pz,w,d] of [[x,north+.006,width,.012],[x0+.006,(north+edge)/2,.012,edge-north]])box(flight,px,landing-.07,pz,w,.072,d,m.dark);
  for(let i=1;i<=12;i++)box(flight,x,landing-i*step-.07,edge+(i-.5)*run,width-.03,.07,run+.04,m.wood);
  pitched(flight,x0+.008,edge,nose(edge)-.1,end,nose(end)-.1,.016,.26,m.dark);
  pitched(flight,x1+.008,edge-.03,nose(edge-.03)-.17,end,nose(end)-.17,.016,.4,m.dark);
  wall(basement,921.8,463.25,921.8,612,BASEMENT_WALL,-2.3).scale.z=9.1*PLAN_SCALE;}
 const guestBasement=[[110,930],[353,955],[326,1226],[79,1205]];poly(guestBasement.map(([x,z])=>p(x,z)),.15,-2.45,m.stone,basement,'guest');
 guestBasement.forEach((a,i)=>{const b=guestBasement[(i+1)%4],run=(t0:number,t1:number,h=BASEMENT_WALL,y=-2.3)=>wall(basement,a[0]+(b[0]-a[0])*t0,a[1]+(b[1]-a[1])*t0,a[0]+(b[0]-a[0])*t1,a[1]+(b[1]-a[1])*t1,h,y);
  if(i!==2){run(0,1);return;}
  // The south wall is open behind the door at the foot of the external stair (site-openings.ts).
  const [ax,az]=p(a[0],a[1]),[bx,bz]=p(b[0],b[1]),len=Math.hypot(bx-ax,bz-az),[t0,t1]=basementDoorway().map(([x,z])=>((x-BASEMENT_PLAN_X_OFFSET-ax)*(bx-ax)+(z-az)*(bz-az))/len/len).sort((s,t)=>s-t);
  run(0,t0);run(t1,1);run(t0,t1,BASEMENT_WALL-1.9,-2.3+1.9);});
 {q=at(262,1074);const column=add(cylinderGeo,m.plaster,basement);column.scale.set(.15,BASEMENT_WALL,.15);column.position.set(q[0],-2.3+BASEMENT_WALL/2,q[1]);column.userData.base=-2.3;column.userData.height=BASEMENT_WALL;cutWalls.push(column);}
 const fixedKitchen=furnishHouse(ground,upper,basement,material,hang,garageFaces);
 // What a lived-in house has lying about (lived-in.ts), in the photographic settings.
 if(realistic)dressHouse(root,material);
 // The light fittings upstairs (ceiling-lights.ts); the section cut clips their materials with the roof's.
 const fittingMaterials=realistic&&FITTINGS.mesh?upperFixtures(upper):[];
 // Upper-floor furniture that a renovation adds or replaces, and the doors that open there, stand in a group of its own beside the upper floor's: its
 // batches hang from its own groups (static-batch.ts), which the upper floor's group, hidden in the whole-house view,
 // would hide with it.
 const upperSwaps=new T.Group();upperSwaps.name='upper-floor-swaps';upperSwaps.position.copy(upper.position);root.add(upperSwaps);
 for(const o of [...upper.children])if(o.userData.addedBy||o.userData.replacedBy||o.userData.hung)upperSwaps.add(o);
 // `cars`: modelled cars for the garage's bays; false leaves the garage empty, for addCars to fill once they are loaded.
 if(cars!==false)ground.add(garageCars(cars));
 const addCars=(models?:CarModels)=>{const group=garageCars(models);ground.add(group);return group;};
 const within=(x:number,z:number,points:number[][])=>{let inside=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [xi,zi]=points[i],[xj,zj]=points[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)inside=!inside;}return inside;};
 const mainFootprint=[[W-.11,N-.11],[E+.11,N-.11],[E+.11,S+.11],[W-.11,S+.11]],indoors=(x:number,z:number)=>within(x,z,mainFootprint)||within(x,z,guestOutline)||within(x,z,linkOutline);
 // Pitched roofs: the main pitch follows the upper plan's height lines; other heights are model assumptions.
 function pitchedRoof(cx:number,cz:number,width:number,length:number,eave:number,ridge:number,rotation=0,kind:'main'|'guest'|'link'='main',footprint?:[number,number][],above:((x:number,z:number)=>number)[]=[]){
  const g=new T.Group();g.name=kind+'-roof';g.position.set(cx,0,cz);g.rotation.y=rotation;roofs.add(g);const rise=ridge-eave,half=width/2,slope=Math.atan2(rise,half),span=Math.hypot(half,rise);
  const windows=kind==='link'?[]:roofSkylights(kind);
  // The Guest Wing Skylights renovation adds windows to the guest roof's west slope. That slope and its ceiling are drawn
  // twice, as they are and with the new openings, each version in a group of its own with the new windows' frames and
  // reveals; the renovation shows one group or the other.
  const added=kind==='guest'?guestSkylightsAdded:[],swap=added.length?[false,true].map(on=>{const t=new T.Group();t.name=on?'guest-skylights-added':'guest-skylights-original';g.add(t);((on?additions:originals).skylights??=[]).push(t);return t;}):[];
  const versions=(side:number,openings:Skylight[]):[T.Group,Skylight[]][]=>swap.length&&added.some(w=>w.side===side)?[[swap[0],openings],[swap[1],[...openings,...added]]]:[[g,openings]];
  for(const side of [-1,1]){
   if(realistic)for(const [parent,openings] of versions(side,windows)){const mesh=add(roofSlopeWithOpenings(half,length,eave,ridge,side,openings),m.roof,parent,'main');mesh.name=kind+'-roof-slope-'+side;outline(mesh);}
   else{const mesh=box(g,side*half/2,(eave+ridge)/2-.075,0,span,.15,length,m.roof,'main');mesh.rotation.z=-side*slope;mesh.name=kind+'-roof-slope-'+side;outline(mesh);}
   box(g,side*half,eave-.06,0,.14,.18,length,m.edge).name='roof-eave-fascia';}
  // A downpipe or gutter never stands inside a building: test eave points against the main and guest footprints.
  // One that would stand inside the Winter Garden goes when that renovation is on.
  const world=(side:number,z:number)=>{const lx=side*(half-.1);return [cx+lx*Math.cos(rotation)+z*Math.sin(rotation),cz-lx*Math.sin(rotation)+z*Math.cos(rotation)] as const;};
  if(realistic)roofTrim(g,half,length,eave,(side,z)=>!indoors(...world(side,z)),(side,z)=>within(...world(side,z),winterGardenOutline)?'kitchen':undefined);
  // Close the whole upper envelope on the actual wall planes. Roof eaves
  // overhang these walls; gable faces must never be placed at the roof ends.
  const outlinePoints=footprint??[[W,N],[E,N],[E,S],[W,S]];
  const local=outlinePoints.map(([x,z])=>{const dx=x-cx,dz=z-cz;return [dx*Math.cos(rotation)-dz*Math.sin(rotation),dx*Math.sin(rotation)+dz*Math.cos(rotation)];});
  // Wall tops follow the underside at the wall's outer face (0.12 m further out), so they stay inside the roof slab.
  const underside=(x:number)=>ridge-rise*(Math.abs(x)+.12)/half-.045;
  for(let index=0;index<local.length;index++){
   const a=local[index],b=local[(index+1)%local.length],dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz);
   const profile=[new T.Vector2(0,2.74),new T.Vector2(len,2.74),new T.Vector2(len,underside(b[0]))];
   const cross=-a[0]/dx;if(Number.isFinite(cross)&&cross>0&&cross<1)profile.push(new T.Vector2(cross*len,ridge-.045));
   profile.push(new T.Vector2(0,underside(a[0])));const shape=new T.Shape(profile);
   const windows=kind==='main'&&index===2?[[-2.35,3.1,.9,1.9],[2.35,3.1,.9,1.9]]:kind==='main'&&index===0?[[-2.27,3.1,1.1,2.1],[2.21,3.1,1,2.1]]:kind==='guest'&&index===0?[[0,2.95,2,2.15]]:kind==='guest'&&index===4?[[0,3.05,2.4,2.25]]:[];
   const face=new T.Group();face.position.set(a[0],0,a[1]);face.rotation.y=-Math.atan2(dz,dx);g.add(face);
   // Master Bedroom & Bath Windows glaze the main south gable on both sides of the chimney, the master bedroom east of it
   // and the master bathroom west of it, instead of their single windows. The gable as built is a group of its own.
   const southGable=kind==='main'&&index===2,holes:T.Path[]=[],asBuilt=new T.Group();
   if(southGable){asBuilt.name='south-gable-as-built';face.add(asBuilt);(originals.masterWindows??=[]).push(asBuilt);}
   for(const [x,y,w,h] of windows){const u=(x-a[0])/dx*len;const hole=new T.Path();hole.moveTo(u-w/2,y);hole.lineTo(u-w/2,y+h);hole.lineTo(u+w/2,y+h);hole.lineTo(u+w/2,y);hole.closePath();
    const start=face.children.length;box(face,u,y,0,w,h,.05,glass).name='gable-window';for(const offset of [-w/2,w/2])box(face,u+offset,y,0,.05,h,.25,m.dark);for(const dy of [0,h])box(face,u,y+dy,0,w,.05,.25,m.dark);
    if(southGable)for(const o of face.children.slice(start))asBuilt.add(o);else holes.push(hole);shape.holes.push(hole);}
   // Rooms under the roof are plastered: line the inner face so the cladding never shows between wall head and ceiling.
   // The room side is whichever side of the face's midpoint lies inside the footprint (the guest wing is not convex).
   const probe=[(a[0]+b[0])/2-dz/len*.3,(a[1]+b[1])/2+dx/len*.3];let inside=false;
   for(let i=0,j=local.length-1;i<local.length;j=i++){const [xi,zi]=local[i],[xj,zj]=local[j];if((zi>probe[1])!==(zj>probe[1])&&probe[0]<(xj-xi)*(probe[1]-zi)/(zj-zi)+xi)inside=!inside;}
   const inward=inside?1:-1;
   const skin=(outline:T.Shape,parent:T.Object3D)=>{
    const wallGeometry=new T.ExtrudeGeometry(outline,{depth:.21,bevelEnabled:false});wallGeometry.translate(0,0,-.105);const mesh=add(wallGeometry,m.wall,face,kind==='guest'?'guest':'main');mesh.name=kind+'-roof-wall-'+index;
    const lining=new T.ShapeGeometry(outline);
    if(inward<0){const idx=lining.index!;for(let t=0;t<idx.count;t+=3){const k=idx.getX(t+1);idx.setX(t+1,idx.getX(t+2));idx.setX(t+2,k);}const n=lining.attributes.normal;for(let v=0;v<n.count;v++)n.setZ(v,-1);}
    lining.translate(0,0,inward*.107);const inner=add(lining,m.plaster,face);inner.castShadow=false;inner.name=kind+'-roof-wall-lining-'+index;
    parent.attach(mesh);parent.attach(inner);return [mesh,inner];
   };
   skin(shape,southGable?asBuilt:face);
   if(southGable){
    const opened=new T.Group();opened.name='south-gable-glazing';opened.visible=false;face.add(opened);(additions.masterWindows??=[]).push(opened);
    // Glass from 5 cm above the floor to 3 m, and 12 cm under the sloped ceiling. The knee walls are 0.55 m high to the
    // east, 0.4 m to the west.
    const sill=3.15,cap=6.1,top=(x:number)=>Math.min(cap,ridge-rise*Math.abs(x)/half-.045-CEILING-.12),knee=(ridge-.045-CEILING-.12-cap)*half/rise;
    const u=(x:number)=>(x-a[0])/dx*len,bar=(x1:number,y1:number,x2:number,y2:number,parent:T.Group=opened)=>segment(parent,[u(x1),y1,0],[u(x2),y2,0],.07,m.dark);
    // A glazed version of the gable: the wall with the given panes cut out, the glass and a frame round each pane.
    const glaze=(parent:T.Group,panes:{name:string;points:number[][]}[])=>{
     const outlines=panes.map(({points})=>points.map(([x,y])=>new T.Vector2(u(x),y)));
     const glazed=new T.Shape(profile);glazed.holes.push(...holes,...outlines.map(o=>new T.Path(o)));skin(glazed,parent);
     outlines.forEach((outline,i)=>{const pane=new T.ExtrudeGeometry(new T.Shape(outline),{depth:.03,bevelEnabled:false});pane.translate(0,0,-.015);add(pane,glass,parent).name=panes[i].name;
      outline.forEach((q,j)=>{const r=outline[(j+1)%outline.length];bar(a[0]+q.x*dx/len,q.y,a[0]+r.x*dx/len,r.y,parent);});});};
    // The pane between x0 < x1 from the sill up to 3 m or the sloped ceiling, whichever is lower (corners at the knees).
    const span=(x0:number,x1:number)=>[[x0,sill],[x1,sill],[x1,top(x1)],...[knee,-knee].filter(k=>k>x0&&k<x1).map(k=>[k,cap]),[x0,top(x0)]];
    // Master Bedroom & Bath Windows: each side from 15 cm beside the chimney to its knee wall, with an upright over each
    // frame line of the living room's south windows below (both sides and the division of each). With Master Windows ·
    // Aligned Mullions this version gives way to the one below.
    const full=new T.Group();full.name='south-gable-full-glazing';full.userData.replacedBy='alignedGable';opened.add(full);
    const sides=[{side:1,inner:.5,kneeHeight:.55,name:'master-bedroom-gable-glass'},{side:-1,inner:-.6,kneeHeight:WEST_KNEE,name:'master-bathroom-gable-glass'}].map(({side,inner,kneeHeight,name})=>{
     const outer=side*((ridge-.045-CEILING-3.07-kneeHeight)*half/rise-.1);return {inner,outer,name,points:span(Math.min(inner,outer),Math.max(inner,outer))};});
    glaze(full,sides);
    for(const {inner,outer} of sides)for(const x of SOUTH_WINDOW_SPANS.flat())if(x>Math.min(inner,outer)+.2&&x<Math.max(inner,outer)-.2)bar(x,sill,x,top(x),full);
    // Master Windows · Aligned Mullions: glass only straight above the living room's two south windows below, as wide as
    // each, with an upright over each window's division; beside the chimney and out to the knee walls the gable is wall.
    const aligned=new T.Group();aligned.name='south-gable-aligned-glazing';aligned.visible=false;opened.add(aligned);(additions.alignedGable??=[]).push(aligned);
    glaze(aligned,SOUTH_WINDOW_SPANS.map(([x0,x1])=>({name:x0>0?'master-bedroom-gable-glass':'master-bathroom-gable-glass',points:span(x0,x1)})));
    for(const [,,x] of SOUTH_WINDOW_SPANS)bar(x,sill,x,top(x),aligned);
   }
  }
  // The east roof has three groups and one high window; the photos rule out an even row.
  const skylights=kind==='link'?[]:roofSkylights(kind);
  const roofWindow=(g:T.Group,{side,z,fraction}:Skylight)=>{const x=side*half*fraction,y=ridge-rise*fraction;if(realistic){const frame=new T.Group();frame.position.set(x,y,z);frame.rotation.z=-side*slope;frame.name='open-roof-window';g.add(frame);passable(frame);for(const a of [-.655,.655])box(frame,a,-.03,0,.09,.12,.78,m.dark);for(const a of [-.345,.345])box(frame,0,-.03,a,1.4,.12,.09,m.dark);box(frame,0,.05,0,1.32,.028,.7,glass);}else{// The schematic slab is centred on the pitch. Offset the surround and pane along its normal.
   const lift=(offset:number,w:number,h:number,d:number,mat:T.Material)=>{
    const part=box(g,x+side*rise/span*offset,y+half/span*offset-h/2,z,w,h,d,mat);
    part.rotation.z=-side*slope;part.name='model-roof-window';
   };
   lift(.055,1.4,.11,.78,m.dark);lift(.116,1.3,.04,.7,glass);}};
  for(const w of skylights)roofWindow(g,w);for(const w of added)roofWindow(swap[1],w);

  box(g,0,ridge-.01,0,.15,.12,length,m.edge).name='roof-ridge-cap';
  // Inside, a plastered ceiling hangs a build-up below the slab, with plastered reveals and blinds at the roof windows,
  // and pale spruce is exposed: in the main house rafters between the windows, a ridge beam and collar-tied rafter pairs over the atrium
  // placed clear of the windows (IMG_1558, IMG_1579); in the guest wing a ridge beam on posts with braces, the slopes
  // plain plaster (A58F5DA7, the owner's photographs of its upper rooms).
  if(realistic&&kind!=='link'){
   // The main roof overhangs its gables; its ceiling and ridge beam stop at the gable walls' inner faces.
   const ceiling=(x:number)=>ridge-rise*Math.abs(x)/half-.045-CEILING,depth=CEILING*half/span,lined=footprint?length:S-N-.21;
   // Ceilings and reveals never stop a walk: the knee walls do, and a walk back in from a roof window passes under them.
   for(const side of [-1,1])for(const [parent,openings] of versions(side,skylights)){const lining=passable(add(roofLining(half,lined,eave,ridge,side,openings,depth,half-.3),m.upperPlaster,parent));lining.castShadow=false;lining.name=kind+'-ceiling-'+side;}
   for(const [parent,list] of [[g,skylights],[swap[1],added]] as const)for(const {side,z,fraction} of list){
    const reveal=new T.Group();reveal.position.set(side*half*fraction,ridge-rise*fraction,z);reveal.rotation.z=-side*slope;parent.add(reveal);const y=-.15-depth;
    for(const d of [-1,1]){box(reveal,0,y,d*.415,1.47,depth,.03,m.upperPlaster).castShadow=false;box(reveal,d*.735,y,0,.03,depth,.86,m.upperPlaster).castShadow=false;}
    // The rolled blind sits up inside the reveal at the window head.
    box(reveal,-side*.63,y+.02,0,.12,.1,.84,m.blind).castShadow=false;
    passable(reveal);
   }
   if(kind!=='guest')box(g,0,ceiling(0)-.22,0,.16,.22,Math.min(length-.3,lined),m.spruce);
   // Windows sit at different heights, so one window's flanking rafter can pass another: it stops at that window's reveal.
   // Rafters run down into the knee walls and end behind them, before the upper floor and inside the outer walls: none
   // shows in a ground-floor room or out under the eaves (the guest wing's reach 2.8 m past its courtyard wall).
   const floor=kind==='guest'?3.1:3.07;
   const outerWall=(side:number,z:number)=>{let near=Infinity;for(let i=0;i<local.length;i++){const [ax,az]=local[i],[bx,bz]=local[(i+1)%local.length];if((az>z)!==(bz>z)){const x=ax+(z-az)*(bx-ax)/(bz-az);if(x*side>0)near=Math.min(near,Math.abs(x));}}return near;};
   // The rafters stand proud of the plaster, 12 cm wide and 22 cm deep below it, and meet at the ridge (owner photographs
   // IMG_1558 and the bedrooms'); `drop` is how far a rafter's axis sits below the roof's top.
   const cos=half/span,RAFTER=[.12,.24] as const,drop=.15/cos+CEILING+(RAFTER[1]/2-.02)/cos,low=(ridge-drop-RAFTER[1]/2/cos-floor)*half/rise;
   const rafter=(side:number,z:number)=>{
    if(kind==='guest'||Math.abs(z)>lined/2-.08)return;
    const foot=Math.min(half-.35,low,outerWall(side,z)-.25);
    // Reveals run square to the slope, so at the rafters' depth a window's edges sit nearer the ridge than on the roof.
    const reach=.76*half/span,shift=drop*half*rise/(span*span),cuts=skylights.filter(w=>w.side===side&&Math.abs(w.z-z)<.5).map(w=>[half*w.fraction-shift-reach,half*w.fraction-shift+reach]).sort((a,b)=>a[0]-b[0]);
    let from=0;for(const [a,b] of [...cuts,[foot,Infinity]]){const to=Math.min(a,foot);if(to>from+.2){beam(g,[side*from,ridge-rise*from/half-drop,z],[side*to,ridge-rise*to/half-drop,z],RAFTER[0],RAFTER[1],m.spruce).name='roof-rafter';}from=Math.max(from,b);}
   };
   const clear=(side:number,z:number)=>skylights.every(w=>w.side!==side||Math.abs(w.z-z)>.55);
   // Each roof window sits between two rafters (owner photos); the regular rafters keep clear of them.
   const flanks=skylights.flatMap(w=>[-1,1].map(d=>({side:w.side,z:w.z+d*.52}))).filter(f=>Math.abs(f.z)<length/2-.3);
   const free=(side:number,z:number)=>clear(side,z)&&flanks.every(f=>f.side!==side||Math.abs(f.z-z)>.45);
   // Over the gallery and atrium, open to the ridge, rafters stand in pairs that meet at the ridge, each pair tied by a
   // collar about a third of the way down, closing a triangle (IMG_1558). A pair stands only where it clears the roof
   // windows of both slopes; the single rafters beside it give way.
   const pairs:number[]=[],near=(side:number,z:number)=>skylights.some(w=>w.side===side&&Math.abs(w.z-z)<.42);
   if(kind==='main'){
    const spots=[...flanks.map(f=>f.z),...Array.from({length:Math.ceil((length-.75)/.9)},(_,i)=>-length/2+.45+i*.9)].filter(z=>z>-2.4&&z<4.1&&!near(-1,z)&&!near(1,z)).sort((x,y)=>x-y);
    for(const z of spots){const last=pairs.length-1;if(last>=0&&z-pairs[last]<.4){const mid=(pairs[last]+z)/2;if(!near(-1,mid)&&!near(1,mid))pairs[last]=mid;}else pairs.push(z);}
   }
   const paired=(z:number)=>pairs.some(t=>Math.abs(t-z)<.3);
   for(let z=-length/2+.45;z<length/2-.3;z+=.9)for(const side of [-1,1])if(free(side,z)&&!paired(z))rafter(side,z);
   for(const f of flanks)if(!paired(f.z))rafter(f.side,f.z);
   for(const z of pairs){
    for(const side of [-1,1])rafter(side,z);
    const y=6.15,reach=(ridge-y-.15/cos-CEILING)*half/rise;
    box(g,0,y-.22,z,reach*2,.22,RAFTER[0]*.9,m.spruce).name='roof-collar-tie';
   }
   // The guest wing's frame stands west of the ridge, not under it (upper plan's post marks; owner photographs of the
   // study, gallery, bedroom and shower room): a purlin under the west slope 1.2 m from the ridge, on posts at the two
   // gables, in the study, at the stair's head and in the bedroom, each with braces along the purlin, a tie beam across
   // to the east wall and a raking strut down to the west knee wall. A sixth frame stands in the bedroom's north wall,
   // its tie beam on the bedroom side. The ridge itself is plain plaster.
   if(kind==='guest'){
    const along=([x,z]:number[])=>{const [px,pz]=p(x,z),dx=px+UPPER_PLAN_X_OFFSET-cx,dz=pz-cz;return dx*Math.sin(rotation)+dz*Math.cos(rotation);};
    const x=-GUEST_FRAME.offset,head=ceiling(x)-.19,east=GUEST_FRAME.east,west=GUEST_FRAME.west,ends=lined/2-.25,pitch=rise/half;
    box(g,x,head,0,.16,.21,ends*2,m.spruce).name='guest-purlin';
    const tie=(z:number,from:number)=>{box(g,(from+east)/2,head-.02,z,east-from,.2,.16,m.spruce).name='guest-tie-beam';};
    const brace=(z:number,d:number)=>segment(g,[x,head-.95,z],[x,head-.02,z+d*.93],.1,m.spruce);
    for(const z of GUEST_FRAME.posts.map(along)){
     box(g,x,3.1,z,.16,head-3.1,.16,m.spruce).name='guest-post';tie(z,x+.08);
     for(const d of [-1,1])if(Math.abs(z+d*.93)<ends)brace(z,d);
     segment(g,[x-.06,head-.14,z],[west,head-.14-(x-.06-west)*pitch,z],.13,m.spruce).name='guest-strut';
    }
    const wall=along(GUEST_FRAME.wall);tie(wall+.17,GUEST_FRAME.door);brace(wall-.09,-1);
   }
  }
  for(const surface of above)keepAbove(g,surface);
  return (x:number,z:number)=>{const dx=x-cx,dz=z-cz;return ridge-rise*Math.abs(dx*Math.cos(rotation)-dz*Math.sin(rotation))/half-.045;};
 }
 // Cuts away every part of a group below a surface (world heights), splitting triangles where it crosses: a roof that
 // dies into another keeps only what shows above that roof's underside. Exact where the surface is flat over the group.
 function keepAbove(group:T.Object3D,surface:(x:number,z:number)=>number){
  group.updateMatrixWorld(true);const meshes:T.Mesh[]=[];group.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o);});
  for(const mesh of meshes){
   const world=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();world.applyMatrix4(mesh.matrixWorld);
   const pos=world.attributes.position,height=(i:number)=>pos.getY(i)-surface(pos.getX(i),pos.getZ(i));
   let below=0;for(let i=0;i<pos.count;i++)if(height(i)<0)below++;
   if(!below){world.dispose();continue;}
   if(below===pos.count){mesh.removeFromParent();world.dispose();continue;}
   const names=Object.keys(world.attributes),out:Record<string,number[]>=Object.fromEntries(names.map(n=>[n,[]]));
   const vertex=(i:number,j:number,t:number)=>{for(const n of names){const a=world.attributes[n];for(let k=0;k<a.itemSize;k++)out[n].push(a.getComponent(i,k)*(1-t)+a.getComponent(j,k)*t);}};
   for(let t=0;t<pos.count;t+=3){
    const kept:[number,number,number][]=[];
    for(let e=0;e<3;e++){const i=t+e,j=t+(e+1)%3,hi=height(i),hj=height(j);if(hi>=0)kept.push([i,i,0]);if((hi>=0)!==(hj>=0))kept.push([i,j,hi/(hi-hj)]);}
    for(let k=1;k<kept.length-1;k++)for(const v of [kept[0],kept[k],kept[k+1]])vertex(...v);
   }
   const clipped=new T.BufferGeometry();for(const n of names)clipped.setAttribute(n,new T.Float32BufferAttribute(out[n],world.attributes[n].itemSize));
   clipped.applyMatrix4(mesh.matrixWorld.clone().invert());world.dispose();mesh.geometry=clipped;
   for(const child of mesh.children)if(child instanceof T.LineSegments)child.geometry=new T.EdgesGeometry(clipped,24);
  }
 }
 const mainUnder=pitchedRoof(0,0,13.1,20.2,2.95,8);
 const guest=guestRoofFrame;const guestUnder=pitchedRoof(guest.center[0],guest.center[1],guest.width+GUEST_ROOF.overhang*2,guest.length+GUEST_ROOF.overhang*2,GUEST_ROOF.eave,GUEST_ROOF.ridge,guest.rotation,'guest',guestOutline);
 // Knee walls close the low edge of the upper rooms, as drawn on the upper plan.
 const knee=(under:(x:number,z:number)=>number,floor:number,x1:number,z1:number,x2:number,z2:number,sill=false)=>{const top=Math.max(.2,Math.min(...[[x1,z1],[x2,z2]].map(([x,z])=>{const [px,pz]=p(x,z);return under(px+UPPER_PLAN_X_OFFSET,pz);}))-CEILING-floor+.01);const w=wall(upper,x1,z1,x2,z2,top,floor);w.userData.alsoExterior=true;
  if(sill&&realistic){const [ax,az]=p(x1,z1),[bx,bz]=p(x2,z2);segment(upper,[ax,floor+top+.06,az],[bx,floor+top+.06,bz],.13,m.spruce);}return top;};
 {const top=knee(mainUnder,3.07,westKnee,185,westKnee,873),[kx]=p(westKnee,0),shelf=3.07+top+.035,front=kx+.5;
  // The shelf reaches 0.5 m out from the wall's line, on a spruce plate along the wall's head.
  const [,za]=p(0,185),[,zb]=p(0,873),board=box(upper,(kx-.09+front)/2,shelf-.035,(za+zb)/2,front-kx+.09,.035,zb-za,m.spruce);board.name='gallery-shelf';
  if(realistic)box(upper,kx+.1,shelf-.035-.17,(za+zb)/2,.04,.17,zb-za,m.spruce);
  // Books stand at the shelf's front in the bays between the rafters, each clear of the slope over it, and lie in stacks on
  // the floor in front (owner photographs). Spines of varied width, height and colour; one merged mesh per colour; a
  // fixed seed keeps every visit the same.
  const colours=[material('#c3b5a5','#a35f49'),material('#b4bac4','#3b4a66'),material('#ece7da','#e9e2d0'),material('#ced0bd','#8e9a76'),material('#8a8f88','#2f3432'),material('#e3d6b8','#c39a53'),material('#d9c9c1','#9b3b35')];
  const books=new T.Group();books.name='gallery-books';upper.add(books);const parts:T.BufferGeometry[][]=colours.map(()=>[]);const rand=oldRandom(29);
  const rafters:number[]=[];roofs.getObjectByName('main-roof')?.traverse(o=>{if(o.name==='roof-rafter'&&o.position.x<0)rafters.push(o.position.z);});
  const [,from]=p(0,411),[,to]=p(0,664),slope=(8-2.95)/6.55;
  // Black twin spotlights hang from the west slope above the gallery's edge, in the bays between the rafters (owner
  // photographs of the gallery).
  if(realistic){const roof=roofs.getObjectByName('main-roof') as T.Group,x=-2.6,y=8-slope*2.6-.045-CEILING,sorted=[...rafters].sort((a,b)=>a-b);
   for(const near of [-1.6,.6,2.6]){const i=sorted.findIndex(r=>r>near),z=i>0?(sorted[i-1]+sorted[i])/2:near;
    for(const d of [-.07,.07]){const spot=add(cylinderGeo,m.dark,roof);spot.scale.set(.035,.13,.035);spot.position.set(x,y-.09,z+d);spot.name='gallery-spot';spot.castShadow=false;}}}
  for(let z=from;z<to;){const t=.022+rand()*.03;if(rafters.some(r=>Math.abs(r-z)<.11)||rand()<.04){z+=.06;continue;}
   const deep=.14+rand()*.06,back=front-.02-deep,h=Math.min(.17+rand()*.08,(back-kx)*slope+top-.035-.045);if(h>.1)parts[Math.floor(rand()*colours.length)].push(new T.BoxGeometry(deep,h,t-.003).translate(back+deep/2,shelf+h/2,z+t/2));z+=t;}
  parts.forEach((list,k)=>{if(!list.length)return;const o=new T.Mesh(mergeGeometries(list),colours[k]);list.forEach(g=>g.dispose());o.name='gallery-books';o.castShadow=o.receiveShadow=true;books.add(o);});
  const looseBooks=new T.Group();looseBooks.userData.coolingBooks=true;upper.add(looseBooks);
  for(let z=from+.25;z<to-.2;z+=.62+rand()*.2){const stack=new T.Group();stack.name='gallery-book-stack';(z<.53?looseBooks:upper).add(stack);const pile:T.BufferGeometry[][]=colours.map(()=>[]);
   const x=front+.08+rand()*.12;let y=3.07;const high=3.07+.15+rand()*.2;while(y<high){const w=.2+rand()*.1,d=.15+rand()*.08,t=.018+rand()*.03,turn=(rand()-.5)*.25;
    pile[Math.floor(rand()*colours.length)].push(new T.BoxGeometry(d,t,w).rotateY(turn).translate(x+(rand()-.5)*.02,y+t/2,z+(rand()-.5)*.02));y+=t;}
   pile.forEach((list,k)=>{if(!list.length)return;const o=new T.Mesh(mergeGeometries(list),colours[k]);list.forEach(g=>g.dispose());o.castShadow=o.receiveShadow=true;stack.add(o);});}
 }
 knee(mainUnder,3.07,eastKnee,185,eastKnee,873,true);knee(mainUnder,3.07,eastKnee,185,eastKnee,873,true);
 knee(guestUnder,3.1,222,546,201,atriumNorth(201));knee(guestUnder,3.1,188,936,163,1207);knee(guestUnder,3.1,395,565,334,1219);
 // Upper partitions rise to the ceiling. Doorways (gaps of 0.55–1.45 m between wall runs on one line) get a head piece,
 // a pale spruce frame and a black round switch on each side (owner photos).
 const partition=(under:(x:number,z:number)=>number,floor:number,a:[number,number],b:[number,number],from=0,pieces=0)=>{
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len,steps=pieces||Math.max(2,Math.ceil(len/.1));
  const outline=[new T.Vector2(0,from),new T.Vector2(len,from)];
  for(let i=steps;i>=0;i--){const u=len*i/steps;outline.push(new T.Vector2(u,Math.max(from+.05,under(a[0]+dx*u+UPPER_PLAN_X_OFFSET,a[1]+dz*u)-CEILING+.01-floor)));}
  const geometry=new T.ExtrudeGeometry(new T.Shape(outline),{depth:.18,bevelEnabled:false});geometry.translate(0,0,-.09);
  const mesh=add(geometry,m.upperPlaster,upper);mesh.position.set(a[0],floor,a[1]);mesh.rotation.y=-Math.atan2(dz,dx);mesh.name='upper-partition';return mesh;
 };
 const doorways=(walls:number[][])=>{const found:[[number,number],[number,number]][]=[];
  for(const w1 of walls)for(const w2 of walls){
   const d1=[w1[2]-w1[0],w1[3]-w1[1]],d2=[w2[2]-w2[0],w2[3]-w2[1]],g=[w2[0]-w1[2],w2[1]-w1[3]],l1=Math.hypot(d1[0],d1[1]),l2=Math.hypot(d2[0],d2[1]),gap=Math.hypot(g[0],g[1]);
   if(w1===w2||gap*PLAN_SCALE<.55||gap*PLAN_SCALE>1.45)continue;
   if(Math.abs(d1[0]*d2[1]-d1[1]*d2[0])/(l1*l2)>.05||Math.abs(g[0]*d1[1]-g[1]*d1[0])/(gap*l1)>.08||g[0]*d1[0]+g[1]*d1[1]<=0)continue;
   found.push([p(w1[2],w1[3]),p(w2[0],w2[1])]);
  }
  return found;};
 const doorFrame=(floor:number,a:[number,number],b:[number,number])=>{
  const len=Math.hypot(b[0]-a[0],b[1]-a[1]),frame=new T.Group();frame.position.set(a[0],floor,a[1]);frame.rotation.y=-Math.atan2(b[1]-a[1],b[0]-a[0]);frame.name='upper-door-frame';upper.add(frame);
  for(const u of [0,len])box(frame,u,0,0,.08,2.05,.25,m.spruce);box(frame,len/2,2.05,0,len+.16,.08,.25,m.spruce);
  for(const [u,face] of [[-.22,1],[len+.22,-1]]){const plate=add(cylinderGeo,m.switch,frame);plate.scale.set(.04,.018,.04);plate.rotation.x=Math.PI/2;plate.position.set(u,1.05,face*.1);}
 };
 const unders={main:mainUnder,guest:guestUnder};
 for(const {walls,floor,roof} of partitions){
  for(const [x1,z1,x2,z2] of walls)partition(unders[roof],floor,p(x1,z1),p(x2,z2));
  for(const [a,b] of doorways(walls)){passable(partition(unders[roof],floor,a,b,2.05));if(realistic)doorFrame(floor,a,b);}
 }
 // The upper rooms' doors, as the owner's photographs show them (the gallery WC's and the second children's room's as on the
 // upper plan). The guest bedroom's door stands deep in its frame, clear of the shower room's door beside it.
 for(const [key,what,way,side,face] of [
  ['door-kid-west','first children’s room’s door',[[992,407],[964,407]],1],['door-kid-east','second children’s room’s door',[[1136,407],[1164,409]],-1],
  ['door-bath-west','first children’s bathroom door',[[1000,379],[1000,345]],1],['door-bath-east','second children’s bathroom door',[[1128,379],[1128,345]],-1],
  ['door-gallery-wc','gallery WC’s door',[[1164,449],[1164,425]],-1],['door-master','master bedroom door',[[1132,668],[1100,668]],-1],['door-master-bath','master bathroom door',[[1042,860],[1042,824]],-1],
  ['door-guest-study','guest study door',[[292,789],[324,793]],-1],['door-guest-bedroom','guest bedroom door',[[277.5,943.4],[309.6,946.4]],1,0],['door-guest-bath','guest bathroom door',[[271.7,971.1],[268.8,1001.7]],-1],
 ] as [HouseDoor,string,[[number,number],[number,number]],1|-1,number?][])roomDoor(upperSwaps,key,what,way,side,3.07,{face});
 // The atrium's end walls run on west to the outer wall and close the low space behind the knee walls, each with one
 // straight top under the slope. Strips fill the depth of the floor under the study's and bedroom's walls, and the outer
 // wall reaches up to the slope.
 for(const [line,west,knee,floorEdge] of [[atriumNorth,143,207,246],[atriumSouth,130,193,254]] as const){
  partition(guestUnder,2.79,p(west,line(west)),p(knee,line(knee)),0,1).userData.alsoExterior=true;
  wall(upper,knee,line(knee),floorEdge,line(floorEdge),.28,2.79,m.upperPlaster).userData.alsoExterior=true;}
 wall(upper,153.6,774,138.3,928,.21,2.79,m.upperPlaster).userData.alsoExterior=true;
 // The entrance roof runs east–west and covers the north courtyard loggia.
 // The entrance roof's ridge dies into the guest and main roof slopes; its ends sit just inside them.
 const connector=p(625,663),linkRidge=4.75,meets=(under:(x:number,z:number)=>number,from:number,to:number)=>{let a=from,b=to;for(let i=0;i<40;i++){const mid=(a+b)/2;if((under(mid,connector[1])+.045>linkRidge)===(under(a,connector[1])+.045>linkRidge))a=mid;else b=mid;}return (a+b)/2;};
 const linkWest=meets(guestUnder,connector[0]-12,connector[0])-.15,linkEast=meets(mainUnder,connector[0],0)+.15;
 pitchedRoof((linkWest+linkEast)/2,connector[1],5.6,linkEast-linkWest,2.85,linkRidge,Math.PI/2,'link',linkOutline,[mainUnder,guestUnder]);
 q=at(1010,885);box(roofs,q[0],.15,q[1],.8,9.15,.75,m.plaster,'main').name='chimney';
 // A black flue pipe climbs the north gable 0.8 m from the north-west corner, 12 cm off the cladding on brackets, through
 // the verge to a metre above the roof beside it (owner photograph from the north-west corner; its top is estimated).
 {const flue=new T.Group();flue.name='north-gable-flue';roofs.add(flue);const black=material('#4b4e4f','#2c2e2f',.5),x=-5.3,z=-9.715-.12-.1,top=2.95+(6.55-5.3)*(8-2.95)/6.55+1;
  // The Winter Garden's glass room takes in the foot of the gable: there the flue leaves the wall above its glass roof
  // (2.94 m at its glazing bars) through a short elbow, and the run below goes with the house as it is.
  const asBuilt=new T.Group();asBuilt.name='flue-as-built';flue.add(asBuilt);(originals.kitchen??=[]).push(asBuilt);
  const above=new T.Group();above.name='flue-above-winter-garden';above.visible=false;flue.add(above);(additions.kitchen??=[]).push(above);
  const pipe=new T.Mesh(new T.CylinderGeometry(.1,.1,top-.3,20),black);pipe.position.set(x,.3+(top-.3)/2,z);pipe.name='flue-pipe';
  const foot=3.1,upperPipe=new T.Mesh(new T.CylinderGeometry(.1,.1,top-foot,20),black);upperPipe.position.set(x,foot+(top-foot)/2,z);upperPipe.name='flue-pipe';
  const elbow=new T.Mesh(new T.CylinderGeometry(.1,.1,.18,20),black);elbow.rotation.x=Math.PI/2;elbow.position.set(x,foot,z+.09);elbow.name='flue-pipe';
  const cap=new T.Mesh(new T.ConeGeometry(.17,.12,20),black);cap.position.set(x,top+.14,z);cap.name='flue-cap';
  asBuilt.add(pipe);above.add(upperPipe,elbow);flue.add(cap);
  for(const y of [1,2.2])box(asBuilt,x,y,z+.11,.04,.04,.14,black).name='flue-bracket';
  box(flue,x,3.4,z+.11,.04,.04,.14,black).name='flue-bracket';
  flue.traverse(o=>{if(o instanceof T.Mesh){o.castShadow=true;o.receiveShadow=true;}});}
 // Fine cladding rhythm, deliberately restrained in the pale model finish.
 const slats=new T.Group();ground.add(slats);for(let z=N;z<S;z+=.23){for(const x of [W-.025,E+.025]){const bar=box(slats,x,2.4,z,.035,.38,.025,m.wood);bar.castShadow=false;if(x>0)(originals.east??=[]).push(bar);else if(z<kitchenSouth)(originals.kitchen??=[]).push(bar);}}
 // Low-poly crowns, open trunks and gentle variation, fixed to the source planting plan.
 // Detailed trees: instanced leaf-card archetypes. Pines and the Japanese maples follow the owner photos.
 const foliage=realistic?(foliageIn??foliageMaterials()):undefined;
 // The small fruit trees and shrubs around the well follow the owner photos (front-garden.ts), the two small meadow trees
 // the aerial photograph (site-data.ts), the trees round the house both (site-data.ts, east-garden.ts); they carry
 // their own height, and some their kind and lean. The trees the front garage clears, and the cherries it plants, stand
 // in groups of their own.
 const gardenTrees:readonly (readonly [number,number,number,number?,TreeKind?,(readonly [number,number,number])?,(readonly [number,number])?])[]=[...treePositions,...FRUIT_TREES,...SHRUBS,...MEADOW_TREES,...EAST_GARDEN_TREES,...ENTRANCE_TREES];
 const cleared=(x:number,z:number)=>GARAGE_CLEARS.some(([a,b])=>a===x&&b===z);
 // A tree whose trunk would stand in the Winter Garden, at the ground or where it leans through the glass roof, is
 // felled for it: it goes when that renovation is on.
 const inWinterGarden=(x:number,z:number,height:number,[lx,lz]:readonly [number,number]=[0,0])=>[0,2.8].some(y=>[[0,0],[.35,0],[-.35,0],[0,.35],[0,-.35]].some(([dx,dz])=>within(x+lx*y/height+dx,z+lz*y/height+dz,winterGardenOutline)));
 const specs:TreeSpec[]=[...gardenTrees.map((t,i)=>{const [px,pz,r,height,kind,tint,lean]=t,[x,z]=s(px,pz),seed=171+i*927;const tall=height??r*1.35+1.7;return {x,z,r,height:tall,seed,tint,lean,part:cleared(px,pz)?'garden-trees-cleared':inWinterGarden(x,z,tall,lean)?'garden-trees-winter-garden':undefined,kind:kind??([171,1098,2025,4806,5733].includes(seed)?'pine':i%5===3&&i<treePositions.length?'maple':'broadleaf')} as TreeSpec;}).filter((_,i)=>!UNSEEN_TREES.some(([a,b])=>gardenTrees[i][0]===a&&gardenTrees[i][1]===b)),
  ...CHERRIES.map(([px,pz,r,height,kind],i)=>{const [x,z]=s(px,pz);return {x,z,r,height,kind,seed:7001+i*389,part:'garden-trees-cherries'} as TreeSpec;})];
 const treeParts={cleared:new T.Group(),cherries:new T.Group(),glazed:new T.Group()};
 if(foliage){const built=buildTrees(specs,foliage,'garden-trees');trees.add(built);treeParts.cleared=built.getObjectByName('garden-trees-cleared') as T.Group;treeParts.cherries=built.getObjectByName('garden-trees-cherries') as T.Group;treeParts.glazed=(built.getObjectByName('garden-trees-winter-garden')??treeParts.glazed) as T.Group;}
 else{treeParts.cleared.name='garden-trees-cleared';treeParts.cherries.name='garden-trees-cherries';treeParts.glazed.name='garden-trees-winter-garden';trees.add(treeParts.cleared,treeParts.cherries,treeParts.glazed);}
 (originals.garage??=[]).push(treeParts.cleared);(additions.garage??=[]).push(treeParts.cherries);treeParts.cherries.visible=false;(originals.kitchen??=[]).push(treeParts.glazed);
 specs.forEach((t,i)=>{if(realistic)return;const {x,z,r,height,kind,lean:[lx,lz]=[0,0]}=t,parent=t.part==='garden-trees-cleared'?treeParts.cleared:t.part==='garden-trees-winter-garden'?treeParts.glazed:t.part?treeParts.cherries:trees,lean=(y:number)=>[lx*y/height,lz*y/height];const trunk=add(cylinderGeo,m.trunk,parent);
  const maple=kind==='maple',pine=kind==='pine'||kind==='mugo',cherry=kind==='cherry';
  const fork=height*(maple?.17:cherry?.29:.46),width=Math.min(.15,.042+.009*height);
  trunk.scale.set(width,fork,width);trunk.position.set(x,fork/2,z);
  for(let k=0;k<5;k++){
   const angle=k*2.4+i,reach=r*(maple?.7:.52),h=height-r*(.16+.1*(k%3));
   segment(parent,[x,fork-.04,z],[x+Math.cos(angle)*reach+lean(h)[0],h,z+Math.sin(angle)*reach+lean(h)[1]],width*(maple?.84:.69),m.trunk);
  }
  // Seeded, overlapping lobes give each crown an irregular, airy silhouette; a cherry's are its blossom.
  const rand=random(t.seed);
  const foliage=new T.InstancedMesh(sphereGeo,kind==='cherry'?m.blossom:m.leaf,65);foliage.castShadow=true;foliage.receiveShadow=true;foliage.name='tree-crown';foliage.userData.gardenTree=[x,z,kind];const dummy=new T.Object3D();
  const hue=pine?new T.Color(.72,.85,.8):maple?new T.Color(1.03,.98,.75):new T.Color(1,1,1);
  for(let k=0;k<65;k++){
   const angle=rand()*Math.PI*2,vertical=rand()*2-1,radial=Math.sqrt(1-vertical*vertical)*Math.sqrt(rand());
   const shelf=maple?.16*Math.cos(angle+i)*radial:0;
   const y=height+r*(vertical*(pine?.43:maple?.39:.59)+shelf-.36);
   const reach=radial*r*(maple?.87:pine?.82-.21*vertical:.75);
   dummy.position.set(x+Math.cos(angle)*reach+lean(y)[0],y,z+Math.sin(angle)*reach*.94+lean(y)[1]);
   const size=r*(.16+rand()*.18);
   dummy.scale.set(size*(.8+rand()*.5),size*(.75+rand()*.55)*(maple||pine?.64:1),size);
   dummy.rotation.set(rand()*.34,rand()*Math.PI,rand()*.32);dummy.updateMatrix();foliage.setMatrixAt(k,dummy.matrix);
   const tint=new T.Color().setRGB(.88+rand()*.12,.9+rand()*.1,.86+rand()*.14);
   foliage.setColorAt(k,tint.multiply(hue).multiplyScalar(1+.08*vertical));
  }
  parent.add(foliage);
 });

 trees.add(boundaryHedge(foliage));
 trees.add(buildEntranceShrubs(ENTRANCE_SHRUBS,foliage));
 const frontGarden=buildFrontGarden(foliage);trees.add(frontGarden.planting);site.add(frontGarden.ground);
 // The front garage clears the well garden to lawn, and the last of the south hedge by the lane.
 originals.garage!.push(frontGarden.planting,frontGarden.ground,trees.getObjectByName('south-hedge-by-the-lane')!,trees.getObjectByName('roadside-hedge-by-the-garage')!);
 additions.garage!.push(trees.getObjectByName('south-hedge-behind-the-bin-room')!);
 // It also turns the drive's south end to lawn with a rose bed; the drive's cobbles there go with its originals.
 const roses=buildRoseGarden(foliage);roses.visible=false;site.add(roses);additions.garage!.push(roses);
 trees.add(buildEastGarden(foliage));
 const renovation=buildRenovations(ground,roofs,site,material,m.roof,hang);
 (additions.oakCorner??=[]).push(renovation.oakRoof);
 // The Zinc Roof Winter Garden's roof: its walls are its group, the glass walls and roof it replaces are tagged replacedBy.
 (additions.catslide??=[]).push(renovation.catslideRoof);
 (additions.wideGlass??=[]).push(renovation.wideRoof);
 // The retained fireplace and a pier either side of it, between the two runs of south glazing (renovations.ts).
 facade(renovation.groups.east,[-.93,S],[.82,S],[],'main');
 // Office Nook Window Expansion: the alcove's window and garden door become one fixed pane from the floor, from the
 // window's north jamb to the door's south jamb, in the oak-and-black frame.
 facade(renovation.groups.nookWindow,[E,N+alcoveNorth],[E,N+alcoveSouth],[{from:10.3-alcoveNorth,to:13-alcoveNorth,sill:0,head:2.2,kind:'fixed'}],'main');
 for(const part of [ground,site,upperSwaps])part.traverse(o=>{const id=o.userData.replacedBy as RenovationId|undefined;if(id)(originals[id]??=[]).push(o);});
 // The front garage's roof and cobbles, built with the roofs and the drive.
 additions.garage!.push(renovation.garageRoof,site.getObjectByName('garage-cobbles')!,site.getObjectByName('garage-beds')!);
 // Furniture a renovation adds outside its own group (Layout Updates' family room and living room) is shown with it.
 for(const part of [ground,upperSwaps])part.traverse(o=>{const id=o.userData.addedBy as RenovationId|undefined;if(id)(additions[id]??=[]).push(o);});
 // Ground-floor ceilings over the whole footprint, open above the two stairs. They close the ground floor
 // under the upper floor in the whole-house and upper-floor views, and lift off for the ground-floor cutaway.
 const ceilings=new T.Group();ceilings.name='interior-ceilings';ground.add(ceilings);
 // The main basement's plastered ceiling, just under the ground floor's slab (2.25 m clear), open over the hall's
 // stairwell. The soil is cut away above the whole basement (mainBasementFootprint), so nothing hangs lower; with the
 // ceilings it stays out of the cutaways, the basement's included.
 {const corner=(x:number,z:number)=>{const q=p(x,z);return new T.Vector2(q[0],-q[1]);},[bx0,bz0,bx1,bz1]=MAIN_BASEMENT,[x0,z0,x1,z1]=HALL_WELL;
  const shape=new T.Shape([corner(bx0,bz0),corner(bx1,bz0),corner(bx1,bz1),corner(bx0,bz1)]);shape.holes.push(new T.Path([corner(x0,z0),corner(x1,z0),corner(x1,z1),corner(x0,z1)]));
  const geo=new T.ExtrudeGeometry(shape,{depth:.015,bevelEnabled:false});geo.rotateX(-Math.PI/2);const under=add(geo,m.plaster,ceilings);under.position.y=-.05;under.name='basement-ceiling';under.castShadow=false;}
 // The hobby room's duct and spots hang from the basement ceiling and lift off with it (hobby-room.ts).
 {const overhead=basement.getObjectByName('hobby-room-ceiling-fixtures');if(overhead){root.updateMatrixWorld(true);ceilings.attach(overhead);}}
 // The garage's ceiling-hung openers and tracks hide with the room ceilings in the ground-floor view (garage-fitout.ts).
 {const hung:T.Object3D[]=[];ground.traverse(o=>{if(o.userData.underCeiling)hung.push(o);});if(hung.length){ground.updateMatrixWorld(true);for(const o of hung)ceilings.attach(o);}}
 // The sauna's ceiling hides with the room ceilings in the ground-floor view.
 {const sauna=ground.getObjectByName('guest-sauna-ceiling');if(sauna){ground.updateMatrixWorld(true);ceilings.attach(sauna);}}
 const ceiling=(outline:number[][],opening:number[][])=>{const plan=(points:number[][])=>points.map(([x,z])=>{const a=p(x,z);return new T.Vector2(a[0],-a[1]);});const shape=new T.Shape(plan(outline));shape.holes.push(new T.Path(plan(opening)));const geo=new T.ExtrudeGeometry(shape,{depth:.06,bevelEnabled:false});geo.rotateX(-Math.PI/2);const mesh=add(geo,m.plaster,ceilings);mesh.position.y=2.79;return mesh;};
 // Around each stair opening the edge is plastered from the ceiling up to the floor above: seen from the stairs at that
 // height, the gap between ceiling and floor (and the openings' uncapped sides) never shows through.
 const edge=(opening:number[][],top:number)=>opening.forEach((a,i)=>{const b=opening[(i+1)%opening.length],u=p(a[0],a[1]),v=p(b[0],b[1]);
  const band=box(ceilings,(u[0]+v[0])/2,2.79,(u[1]+v[1])/2,Math.hypot(v[0]-u[0],v[1]-u[1])+.03,top-2.79,.03,m.plaster);band.rotation.y=-Math.atan2(v[1]-u[1],v[0]-u[0]);band.name='stair-opening-edge';band.castShadow=false;passable(band);});
 const mainOpening=[[906,458],[948,458],[948,466],[1044,466],[1044,668],[906,668]],guestOpening=[[97,atriumNorth(149)],[215,atriumNorth(267)],[201,atriumSouth(253)],[81,atriumSouth(133)]];
 ceiling([[795,182],[1229,182],[1229,877],[795,877]],mainOpening).name='main-ground-ceiling';edge(mainOpening,3.07);
 ceiling([[116,535],[475,573],[461,668],[367,671],[316,1228],[49,1208]],guestOpening).name='guest-ground-ceiling';edge(guestOpening,2.95);
 // The link's ceiling is plastered and pitched over the corridor, rising from the wall heads to a ridge along its middle,
 // with two black steel beams across at the wall heads and a black track of spotlights along the ridge (photographs
 // from the hall and the link's east end). It runs from the guest wing's wall into the main house's.
 {const north=p(0,574)[1]+.345,south=p(0,667)[1]-.345,mid=(north+south)/2,foot=2.85,ridge=3.45,west=-15.05,east=-6,run=east-west;
  const pitch=Math.atan2(ridge-foot,mid-north),slope=Math.hypot(ridge-foot,mid-north);
  for(const side of [-1,1]){const plane=box(ceilings,(west+east)/2,(foot+ridge)/2-.015,mid+side*(mid-north)/2,run,.03,slope,m.plaster);plane.rotation.x=side*pitch;plane.name='link-ceiling';plane.castShadow=false;passable(plane);}
  // Where the main roof's eave, fascia and gutter reach over the link, a plastered bulkhead boxes them in at its east end.
  const profile=new T.Shape([[north,2.73],[south,2.73],[south,foot+.02],[mid,ridge+.02],[north,foot+.02]].map(([z,y])=>new T.Vector2(-z,y)));
  const bulkhead=add(new T.ExtrudeGeometry(profile,{depth:.66,bevelEnabled:false}).rotateY(Math.PI/2).translate(-6.66,0,0),m.plaster,ceilings);bulkhead.name='link-ceiling';bulkhead.castShadow=false;passable(bulkhead);
  // At its west end the pitched ceiling meets the guest wing's east wall above the wall head, where the guest roof's eave
  // and fascia reach into the link: the gable is plastered from the wall head up to the ceiling, standing just proud of
  // the wall to box the eave in, along the wall's slant.
  {const [ax,az]=p(475,573),[bx,bz]=p(466,647),len=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/len,uz=(bz-az)/len,face=(z:number)=>{const t=(z-az+ux*.345)/uz;return ax+ux*t+uz*.345;};
   const gable=new T.ExtrudeGeometry(profile,{depth:.5,bevelEnabled:false}).rotateY(Math.PI/2),pos=gable.getAttribute('position');
   for(let i=0;i<pos.count;i++)pos.setX(i,pos.getX(i)+face(pos.getZ(i))-.3);pos.needsUpdate=true;gable.computeVertexNormals();
   const west=add(gable,m.plaster,ceilings);west.name='link-ceiling';west.castShadow=false;passable(west);}
  for(const x of [-12.8,-9.2])box(ceilings,x,foot-.14,mid,.1,.14,south-north,m.dark).name='link-beam';
  box(ceilings,(west-6.75)/2,ridge-.08,mid,-6.75-west-.6,.03,.04,m.dark).name='link-light-track';
  for(let x=west+1;x<-6.75;x+=1.2){const spot=add(cylinderGeo,m.dark,ceilings);spot.scale.set(.035,.12,.035);spot.position.set(x,ridge-.16,mid);spot.name='link-spot';}}
 const detail=realistic?architecturalDetails(ground,ceilings):undefined;
 if(realistic&&FITTINGS.mesh)groundFixtures(ground,ceilings);
 // Details added after the renovations were collected, such as the family-room curtains, join them here, as do the
 // downpipes on the roofs that a renovation builds around.
 for(const part of [ground.getObjectByName('photo-led-interior-details'),roofs])part?.traverse(o=>{const id=o.userData.replacedBy as RenovationId|undefined;if(id)(originals[id]??=[]).push(o);});
 // Roofs-on views still contain the real upper-floor furnishings and gallery.
 // Omit the cutaway's duplicated lower hall and stairs; the ground model supplies those.
 if(realistic){upper.updateMatrixWorld(true);upper.traverse(o=>{if(!(o instanceof T.Mesh))return;let parent:T.Object3D|null=o;while(parent&&parent!==upper){if(parent.name.includes('stair'))return;parent=parent.parent;}if(new T.Box3().setFromObject(o).min.y>=2.85)o.userData.alsoExterior=true;});}
 if(setting){setting.name||='surrounding-setting';root.add(setting);const byGarage=setting.getObjectByName('avenue-by-the-garage');if(byGarage)originals.garage!.push(byGarage);}

 // The upper-floor view is a section: roofs, gables and roof windows stay, cut at the same height as the walls,
 // so the envelope rises from the ground-floor cladding in both wings.
 const sectionCut=new T.Plane(new T.Vector3(0,-1,0),4.12),roofMaterials=new Set<T.Material>();
 roofs.traverse(o=>{if(o instanceof T.Mesh)for(const mat of [o.material].flat())roofMaterials.add(mat);});roofMaterials.add(m.upperPlaster);roofMaterials.add(m.spruce);roofMaterials.add(boardSeam);for(const mat of fittingMaterials)roofMaterials.add(mat);
 // The WebGPU renderer ignores a material's clipping planes: there the same materials mask out what lies above the cut,
 // at a height that is out of reach except on the upper floor. One uniform, so no shader changes with the floor.
 let cutHeight:{value:number}|undefined;
 if(drawsWithNodes())for(const mat of roofMaterials)addShaderFeature(mat,{key:'section-cut',variant:'',compile:()=>{},nodes:slots=>{
  cutHeight??=slots.tsl.uniform(1e6);const below=slots.tsl.positionWorld.y.lessThanEqual(cutHeight);slots.mask=slots.mask?slots.mask.and(below):below;
 }});
 let active=renovationState(),currentLevel:Level='exterior';
 // Where the grass gives way: soil in the beds and round the trunks, trodden edges along the paving, longer grass where
 // no mower reaches (ground-wear.ts).
 const wear=realistic?buildGroundWear(((): GroundFeature[]=>{
  const inset=(i:number,j:number,by:number):[number[],number[]]=>{const [ax,az]=plotOutline[i],[bx,bz]=plotOutline[j],l=Math.hypot(bx-ax,bz-az),nx=-(bz-az)/l*by,nz=(bx-ax)/l*by;return [[ax+nx,az+nz],[bx+nx,bz+nz]];};
  const rect=(x0:number,z0:number,x1:number,z1:number):number[][]=>[[x0,z0],[x1,z0],[x1,z1],[x0,z1]],ring=(x:number,z:number,r:number):number[][]=>Array.from({length:24},(_,i)=>[x+r*Math.cos(i*Math.PI/12),z+r*Math.sin(i*Math.PI/12)]);
  const {x,z,width,depth}=poolOpening,[wellX,wellZ]=s(340,765);
  return [{bed:MULCH},...garden.beds.map(({points,gone})=>({bed:points,when:gone&&((on:Record<string,boolean>)=>!on[gone])})),
   ...specs.map(t=>({tree:[t.x,t.z,t.r] as const,when:t.part==='garden-trees-cleared'?(on:Record<string,boolean>)=>!on.garage:t.part==='garden-trees-winter-garden'?(on:Record<string,boolean>)=>!on.kitchen:t.part==='garden-trees-cherries'?(on:Record<string,boolean>)=>on.garage:undefined})),
   ...([[0,1],[1,2],[2,3]] as const).map(([i,j])=>({hedge:[...inset(i,j,.62),.625] as const})),...([[7,0],[3,4]] as const).map(([i,j])=>({hedge:[...inset(i,j,.5),.45] as const})),
   // The main house with its gravel strip; the path through the well garden, as wide as its gravel.
   ...[rect(W-.61,N-.61,E+.61,S+.61),guestOutline,linkOutline].map(floor=>({floor})),
   ...WELL_PATH.slice(1).map((b,i)=>{const [ax,az]=s(...WELL_PATH[i]),[bx,bz]=s(...b),l=Math.hypot(bx-ax,bz-az),ux=(bx-ax)/l*.55,uz=(bz-az)/l*.55;return {paving:[[ax-ux-uz,az-uz+ux],[bx+ux-uz,bz+uz+ux],[bx+ux+uz,bz+uz-ux],[ax-ux+uz,az-uz-ux]],when:(on:Record<string,boolean>)=>!on.garage};}),{floor:winterGardenOutline,when:on=>on.kitchen},
   {paving:terrace},{paving:rect(...p(1233,240),...p(1319,421))},{paving:rect(...p(1233,421),...p(1254,533))},{paving:rect(...p(1233,533),...p(1301,877)),when:on=>!on.terrace},
   {paving:entranceFootprint},{paving:drivewayFootprint},{paving:rect(x-width/2-.45,z-depth/2-.45,x+width/2+.45,z+depth/2+.45)},{paving:rect(...s(746,398),...s(782,548)),when:on=>!on.kitchen},
   {paving:rect(...s(455,719),...s(478,803))},{paving:ring(wellX,wellZ,2.6),when:on=>!on.garage}];
 })()):undefined;
 if(wear)site.add(wear.fringe);
 const applyRenovations=()=>{for(const id of Object.keys(originals) as RenovationId[])for(const o of originals[id]!)o.visible=!active[id];for(const id of Object.keys(additions) as RenovationId[])for(const o of additions[id]!)o.visible=active[id];fixedKitchen.visible=!active.kitchen||active.oakCorner;renovation.set(active,currentLevel);garden.setRenovations(active);wear?.set(active as Record<RenovationId,boolean>);};
 const setRenovations=(next:RenovationState)=>{active={...next};applyRenovations();};
 // One consistent natural-material palette across the original house and all proposals.
 for(const mat of materials)mat.color.set(mat.userData.timber);garden.setFinish('timber');lineMat.opacity=.2;
 const floorOf=(o:T.Object3D)=>{let at=o.parent;while(at&&at!==upper&&at!==basement&&at!==cellarDoors)at=at.parent;return at===cellarDoors?basement:at;};
 const setLevel=(level:Level,changes?:RenovationState)=>{if(changes)active={...changes};currentLevel=level;if(setting)setting.visible=level==='exterior';ceilings.visible=level==='exterior'||level==='upper';slats.visible=level==='exterior'||level==='upper';site.visible=level!=='basement';trees.visible=level==='exterior';roofs.visible=level==='exterior'||level==='upper';for(const mat of roofMaterials){mat.clippingPlanes=level==='upper'?[sectionCut]:null;mat.clipShadows=true;}if(cutHeight)cutHeight.value=level==='upper'?sectionCut.constant:1e6;ground.visible=level!=='basement';upper.visible=level==='upper';upperSwaps.visible=level==='exterior'||level==='upper';basement.visible=level==='basement';for(const mesh of cutWalls){const h=mesh.userData.height as number,y=mesh.userData.base as number;const floor=floorOf(mesh),cap=floor===upper?4.12:floor===basement?-1:1.17;const full=level==='exterior'||(level==='upper'&&floor!==upper),shown=full?h:Math.max(0,Math.min(h,cap-y));mesh.visible=shown>0;mesh.scale.y=Math.max(.001,shown);mesh.position.y=y+shown/2;}applyRenovations();};
 const dispose=()=>{const gs=new Set<T.BufferGeometry>(),ms=new Set<T.Material>();root.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Line){gs.add(o.geometry);(Array.isArray(o.material)?o.material:[o.material]).forEach(a=>ms.add(a));}});gs.forEach(g=>g.dispose());ms.forEach(m=>{if(m instanceof T.MeshStandardMaterial){m.map?.dispose();m.emissiveMap?.dispose();}m.dispose();});};
 // Every floor × renovation combination, for static batching: state = floor*combinations + renovation bits.
 // A renovation whose parts each sit in a group of their own (its group and its additions), as do its originals, toggles
 // outside the states: all those groups stay shown while states are enumerated, and the batches parented to them follow
 // their visibility, on top of the states of any group around them (the east façade's centred dining table).
 const renovationIds=Object.keys(renovationState()) as RenovationId[],grouped=new Set<RenovationId>(['masterWindows','alignedGable','nook','nookWindow','garage','skylights','catslide','wideGlass','oakCorner','guestSuite','reformer','fourPoster','artWall','guestOpen','guestOffice','guestOfficeBed','guestTable']);
 const stateIds=renovationIds.filter(id=>!grouped.has(id)),combinations=1<<stateIds.length;
 const toggled=[...leaves,fixedKitchen,...renovation.doors,...[...grouped].flatMap(id=>[renovation.groups[id],...(originals[id]??[]),...(additions[id]??[])])];
 const stateOf=(level:Level,state:RenovationState)=>levels.indexOf(level)*combinations+stateIds.reduce((bits,id,i)=>bits|(state[id]?1<<i:0),0);
 const applyState=(index:number)=>{
  // Renovations toggle already-built groups. Only floor changes resize walls and piers.
  const next=levels[Math.floor(index/combinations)],moved=next!==currentLevel;
  const changes={...renovationState(),...Object.fromEntries(stateIds.map((id,i)=>[id,!!(index&(1<<i))]))};
  if(moved||index===0)setLevel(next,changes);else setRenovations(changes);
  for(const o of toggled)o.visible=true;
  return moved||index===0;
 };
 // Upper-floor rooms stay visible behind the roofs in the whole-house view.
 const rendered=(mesh:T.Object3D)=>{for(let o:T.Object3D|null=mesh;o;o=o.parent){if(o.visible||o===basement)continue;if(o===upper&&currentLevel==='exterior'&&mesh.userData.alsoExterior)continue;return false;}return true;};
 return {meadow:garden.meadow,root,site,trees,upper,basement,ceilings,pickables,solidWalls:cutWalls.filter(o=>o.geometry===boxGeo),detail,setRenovations,setLevel,dispose,/** The house's parts in plan (main house, guest wing, link), and whether a point is inside one. */footprints:{outlines:[mainFootprint,guestOutline,linkOutline],indoors},stateCount:levels.length*combinations,stateOf,applyState,rendered,toggled,addCars};
}
export const levels:Level[]=['exterior','ground','upper','basement'];
