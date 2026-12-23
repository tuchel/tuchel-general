import * as T from 'three';
import {kit,random,type Material} from './kit';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {hangDoors,turning} from './doors';
import type {HouseDoor} from './renovation-data';
import {ASPHALT,dressAsphalt} from './lanes';
import {COUNTRY_EDGE,sitePoint as s,streetPoint,ROAD_WIDTH,ROAD_AXIS,ROAD_CENTER} from './site-data';

/** The proposed boundary's language, the house's: upright slats in the main house's cladding colour and finish, both
 * faces, over a dark backing, under a slim dark cap. `boards` fills `lo`–`hi` along a group's x axis, `z` off its line,
 * the backing from 0.16 m to `top` and the cap 0.045 m above it; one merged mesh of slats per section. */
export function timberBoards(material:Material,metal=material('#727970','#343d38')){
 const cladding=material('#8a6d57','#6e5946'),backing=material('#3d342c','#2c2520');cladding.userData.photo='cladding';
 const {box}=kit();
 const boards=(g:T.Group,lo:number,hi:number,top=2.1,z=0)=>{
  box(g,(lo+hi)/2,.16,z,hi-lo,top-.16,.1,backing);
  const count=Math.max(1,Math.round((hi-lo)/.12)),pitch=(hi-lo)/count,parts:T.BufferGeometry[]=[];
  for(let i=0;i<count;i++)for(const side of [-1,1])parts.push(new T.BoxGeometry(.085,top-.16,.03).translate(lo+(i+.5)*pitch,(top+.16)/2,z+side*.065));
  const slats=new T.Mesh(mergeGeometries(parts),cladding);parts.forEach(part=>part.dispose());slats.name='arrival-wall-slats';slats.castShadow=slats.receiveShadow=true;g.add(slats);
  box(g,(lo+hi)/2,top,z,hi-lo,.045,.2,metal);
 };
 return {boards,box,metal};
}

/** Existing wall, not the proposed higher timber replacement.
 * Gate locations follow the overview; finish and openings follow IMG_1625/1627.
 * The photograph supplies proportions, not surveyed heights.
 * The runs round the notch sit in a group of their own, which the front garage replaces.
 */
export function buildFrontWall(material:Material,renovated=false,hang=hangDoors([])){
 const group=new T.Group();group.name=renovated?'proposed-timber-roadside-wall':'existing-roadside-wall';
 const lane=new T.Group();lane.name=(renovated?'proposed':'existing')+'-wall-on-the-road-line';lane.userData.replacedBy='garage';group.add(lane);
 const render=material('#dedcd2','#d7d2bc'),cap=material('#aaa99f','#686b65'),metal=material('#727970','#343d38'),road=material('#aaa99f',ASPHALT);
 dressAsphalt(road);
 const {boards,box}=timberBoards(material,metal);
 const run=(start:[number,number],end:[number,number],parent=group,height=1.25)=>{const a=s(...start),b=s(...end),len=Math.hypot(b[0]-a[0],b[1]-a[1]);const g=new T.Group();g.position.set(a[0],0,a[1]);g.rotation.y=-Math.atan2(b[1]-a[1],b[0]-a[0]);parent.add(g);if(renovated){boards(g,0,len);return g;}box(g,len/2,0,0,len,.18,.3,cap);box(g,len/2,.18,0,len,height-.18,.26,render);box(g,len/2,height,0,len+.04,.045,.33,cap);return g;};
 // North and south of the notch the road line is hedged (boundaryHedge), not walled; the wall wraps the notch alone.
 run([336,399],[365,422],lane);
 // Recessed arrival frontage, north to south: pedestrian gate, service doors, vehicle gate.
 const a=s(365,422),b=s(346,610),len=Math.hypot(b[0]-a[0],b[1]-a[1]);const g=new T.Group();g.position.set(a[0],0,a[1]);g.rotation.y=-Math.atan2(b[1]-a[1],b[0]-a[0]);lane.add(g);
 const wall=(lo:number,hi:number)=>{if(renovated){boards(g,lo,hi);return;}box(g,(lo+hi)/2,0,0,hi-lo,.18,.31,cap);box(g,(lo+hi)/2,.18,0,hi-lo,1.14,.28,render);box(g,(lo+hi)/2,1.32,0,hi-lo+.035,.045,.34,cap);};
 wall(0,1.15);wall(2.45,3.45);wall(5.7,7.65);wall(11.85,len);
 // Gate leaves let the walker through; the posts stay solid. Each opens on a tap (doors.ts): the pedestrian
 // gate as one leaf hinged on the north, the other two as pairs that meet in the middle. The yard's pair opens to the
 // lane, as the shrubs stand close behind it; the others into the garden.
 const gate=(key:HouseDoor,what:string,lo:number,hi:number,barred:boolean,pair:boolean)=>{for(const x of [lo,hi])if(renovated)box(g,x,0,0,.09,2.15,.3,metal);else box(g,x,.05,0,.09,1.31,.1,metal);
  const mid=(lo+hi)/2,way=pair&&!barred?1:-1;
  hang.door(g,key,{what,y:.8,seconds:barred?2:1.4,leaves:(pair?[[lo,mid],[mid,hi]]:[[lo,hi]]).map(([a,b])=>{const start=g.children.length,first=a===lo;leaf(a,b,barred,first,lo,hi);
   return {parts:g.children.slice(start),hinge:[first?a+.05:b-.05,.04*way] as const,turn:turning([first?1:-1,0],[0,way])};})});};
 // Half a pair is drawn from its post to the middle, its lock beside the meeting stiles.
 const leaf=(a:number,b:number,barred:boolean,first:boolean,lo:number,hi:number)=>{const lock=first?b-.14:a+.14;
  if(renovated){boards(g,a+(a===lo?.05:0),b-(b===hi?.05:0));box(g,lock,.92,-.17,.045,.27,.04,metal);return;}
  if(barred){for(let x=lo+.12;x<hi;x+=.13)if(x>=a&&x<b)box(g,x,.16,0,.035,1.04,.055,metal);for(const y of [.16,1.2])box(g,(a+b)/2,y,0,b-a,.065,.065,metal);}
  else{const from=a+(a===lo?.035:.004),to=b-(b===hi?.035:.004);box(g,(from+to)/2,.08,0,to-from,1.21,.06,metal);box(g,lock,.71,-.055,.12,.03,.025,cap);}};
 gate('door-gate-walk','garden gate',1.15,2.45,false,false);gate('door-gate-yard','yard gate',3.45,5.7,false,true);gate('door-gate-drive','driveway gate',7.65,11.85,true,true);
 box(g,2.98,.88,-.16,.31,.36,.06,metal); // inset mailbox/intercom, facing the road
 run([346,610],[246,626],lane);
 // Road and cobbled approach, just outside the source-plan boundary.
 // The asphalt follows the road line (site-data: streetPoint) to the edges of the level ground, where the country's own begins.
 {const ends=[-COUNTRY_EDGE,COUNTRY_EDGE].map(z=>{let a=(z-ROAD_CENTER[1])/ROAD_AXIS[1];for(let i=0;i<20;i++)a+=(z-streetPoint(a)[1])/ROAD_AXIS[1];return a;}),from=Math.min(...ends),to=Math.max(...ends),steps=Math.ceil(to-from);
  const position:number[]=[],uv:number[]=[],index:number[]=[];
  for(let i=0;i<=steps;i++){const along=from+(to-from)*i/steps;for(const side of [-1,1]){const [x,z]=streetPoint(along,side*ROAD_WIDTH/2);position.push(x,-.015,z);uv.push(along-from,(side+1)/2);}
   if(i)index.push(2*i-2,2*i-1,2*i,2*i-1,2*i+1,2*i);}
  const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(position,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.setIndex(index);
  // Wind the triangles so the surface faces up.
  const [p0,p1,p2]=[0,3,6].map(i=>new T.Vector3().fromArray(position,i));
  if(new T.Vector3().subVectors(p1,p0).cross(new T.Vector3().subVectors(p2,p0)).y<0)geo.setIndex(index.reverse());
  geo.computeVertexNormals();const asphaltRoad=new T.Mesh(geo,road);asphaltRoad.name='lane-asphalt';asphaltRoad.receiveShadow=true;group.add(asphaltRoad);}
 // The complete recessed forecourt is cobbled by buildEntranceGarden,
 // shared by the existing and renovated walls.
 return group;
}
