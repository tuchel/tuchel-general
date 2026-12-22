import {BASEMENT_PLAN_X_OFFSET,PLAN_SCALE,planPoint,type Level,type Point} from './site-data';

/** The map in the corner (mini-map.tsx): what it shows for a place in the model. It keeps the plans' own way up, with the
 * camera's place in the middle at eye level. Metres, x east and z south along the plan. */
/** `heading`: the way the camera looks, in radians from +x toward +z. `target`: what an overview looks at. */
export type Where={x:number;y:number;z:number;heading:number;target?:[number,number]};
export type MapFloor='basement'|'ground'|'upper';
export type MapFrame={x:number;z:number;/** Metres across the map. */span:number;floor:MapFloor};

const trace=(points:Point[]):Point[]=>points.map(([x,z])=>planPoint(x,z));
/** The buildings' walls on the ground plan: the main house, the entrance corridor, the guest wing. */
export const FOOTPRINT:Point[][]=[
 trace([[796,181],[1227,181],[1227,876],[796,876]]),
 trace([[440,568],[800,568],[800,672],[430,672]]),
 trace([[120,531],[467,568],[405,1247],[46,1205]]),
];
/** The basement's outer walls, traced on its own sheet: under the main house and under the south end of the guest wing. */
export const BASEMENT:Point[][]=[
 [[835,189],[1227,189],[1227,868],[835,868]],[[113,925],[359,949],[332,1230],[81,1203]],
].map(ring=>ring.map(([x,z]):Point=>{const [a,b]=planPoint(x,z);return [a+BASEMENT_PLAN_X_OFFSET,b];}));

/** Metres from a point to the nearest building; 0 inside. */
export function fromHouse(x:number,z:number){
 let best=Infinity;
 for(const ring of FOOTPRINT){
  let inside=false;
  ring.forEach(([ax,az],i)=>{
   const [bx,bz]=ring[(i+1)%ring.length],dx=bx-ax,dz=bz-az,t=Math.min(1,Math.max(0,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));
   best=Math.min(best,Math.hypot(ax+dx*t-x,az+dz*t-z));
   if(az>z!==bz>z&&x<dx*(z-az)/dz+ax)inside=!inside;
  });
  if(inside)return 0;
 }
 return best;
}

/** Metres across the map by metres from the house: a few rooms indoors, the garden outside, a stretch of the park beyond. */
const SPANS=[[0,24],[8,46],[40,110],[150,420]];
export function mapSpan(away:number){
 for(let i=1;i<SPANS.length;i++){const [a,from]=SPANS[i-1],[b,to]=SPANS[i];if(away<b)return from+(to-from)*(away-a)/(b-a);}
 return SPANS[SPANS.length-1][1];
}

/** Floors by the height of the eyes: upstairs stands at about 3 m, the basement at about -2.4 m. The park's ground falls
 * below both, so a floor other than the ground floor counts only by the house. */
export function mapFrame(at:Where,level:Level):MapFrame{
 if(at.target){
  // An overview: what it looks at in the middle, and wide enough to hold the camera.
  const [x,z]=at.target;
  return {x,z,span:Math.min(1200,Math.max(56,2.5*Math.max(Math.abs(at.x-x),Math.abs(at.z-z)))),floor:level==='exterior'?'ground':level};
 }
 const away=fromHouse(at.x,at.z);
 return {x:at.x,z:at.z,span:mapSpan(away),floor:away>1?'ground':at.y>3.3?'upper':at.y<.4?'basement':'ground'};
}

/** Where the line from the map's middle to a place off the map meets its edge, `inset` pixels in; undefined when the place is on the map. */
export function atEdge(px:number,py:number,size:number,inset:number):[number,number]|undefined{
 const half=size/2,dx=px-half,dy=py-half,k=(half-inset)/Math.max(Math.abs(dx),Math.abs(dy));
 return k>=1?undefined:[half+dx*k,half+dy*k];
}
