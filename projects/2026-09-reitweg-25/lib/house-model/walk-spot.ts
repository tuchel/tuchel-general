import * as T from 'three';
import {createMover} from './walk';
import {materialsOf} from './shader-features';

/** Where a click or tap in an overview would put a walker: feet on a floor or the ground, in world metres. */
export type WalkSpot={feet:[number,number,number];where:'Outside'|'Ground floor'|'Upper floor'|'Basement'};

/** The house's floors stand within these heights (m); furniture tops, walls' cut tops and roofs do not. */
const FLOORS:[number,number][]=[[-2.7,-1.9],[-.6,.3],[2.9,3.3]];
/** Headroom to stand in, and the space kept to walls and furniture at knee and chest height. */
const HEAD=1.8,CLEAR=.35,HEIGHTS=[.5,1.2];
/** A click on something that cannot be stood on finds the nearest place within this distance. */
const SEARCH=2.5;
const EYE=1.65;

/** Finds standing places on the visible static scene. `land` is the open ground, stood on at any height. */
export function createSpotFinder(surfaces:()=>T.Mesh[],land:()=>T.Object3D[]){
 const {solids}=createMover(surfaces),ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),up=new T.Vector3(0,1,0),from=new T.Vector3(),normal=new T.Vector3();
 const clipped=(h:T.Intersection)=>materialsOf(h.object as T.Mesh).some(m=>m.clippingPlanes?.some(p=>p.distanceToPoint(h.point)<0));
 const water=(o:T.Object3D)=>materialsOf(o as T.Mesh).some(m=>m.userData.water);
 const glass=(o:T.Object3D)=>materialsOf(o as T.Mesh).every(m=>m.transparent);
 const cast=(origin:T.Vector3,direction:T.Vector3,far:number,meshes:T.Mesh[])=>{ray.set(origin,direction);ray.near=0;ray.far=far;return ray.intersectObjects(meshes,false).filter(h=>!clipped(h));};
 const around=(n:number)=>Array.from({length:n},(_,i)=>new T.Vector3(Math.cos(i/n*Math.PI*2),0,Math.sin(i/n*Math.PI*2)));
 const eight=around(8),sixteen=around(16);
 /** The highest floor at (x, z) no higher than `top`, if it has room to stand: a floor below it is another room. */
 const standing=(x:number,z:number,top:number,meshes:T.Mesh[],ground:T.Object3D[])=>{
  for(const hit of cast(from.set(x,top+.05,z),down,60,meshes)){
   const y=hit.point.y;
   if(water(hit.object))return undefined;
   if(!ground.includes(hit.object)&&!FLOORS.some(([a,b])=>y>=a&&y<=b))continue;
   if(cast(from.set(x,y+.05,z),up,HEAD,meshes).length)return undefined;
   if(HEIGHTS.some(h=>eight.some(d=>cast(from.set(x,y+h,z),d,CLEAR,meshes).length)))return undefined;
   return new T.Vector3(x,y,z);
  }
 };
 /** The nearest standing place to (x, z), one in sight of it before one behind a wall. */
 const near=(x:number,z:number,top:number,meshes=solids(),ground=land())=>{
  const here=standing(x,z,top,meshes,ground);if(here)return here;
  let behind:T.Vector3|undefined;const toward=new T.Vector3();
  for(let r=.35;r<=SEARCH;r+=.35)for(const d of sixteen){
   const at=standing(x+d.x*r,z+d.z*r,top,meshes,ground);if(!at)continue;
   if(!cast(from.set(at.x,at.y+EYE,at.z),toward.copy(d).negate(),r,meshes).length)return at;
   behind??=at;
  }
  return behind;
 };
 return {
  /** Whether nothing solid stands on a sight line before `far` metres; glass does not count. A door or gate that a walker
   * passes hides what is behind it all the same, except the one looked at (`part`). */
  clear:(line:T.Ray,far:number,part:T.Object3D[]=[])=>{
   if(cast(line.origin,line.direction,far,solids()).some(h=>!glass(h.object)))return false;
   const seen=(o:T.Object3D|null)=>{for(;o;o=o.parent)if(!o.visible||part.includes(o))return false;return true;};
   return !cast(line.origin,line.direction,far,surfaces().filter(o=>o.userData.passable&&!glass(o)&&seen(o))).length;
  },
  /** The spot a sight line leads to. It passes through glass; under a roof it is the room below. */
  pick:(line:T.Ray,blockers:T.Object3D[]=[]):WalkSpot|undefined=>{
   const meshes=solids(),hit=cast(line.origin,line.direction,3000,meshes).find(h=>water(h.object)||!glass(h.object));
   if(!hit?.face)return undefined;
   ray.far=hit.distance;if(blockers.length&&ray.intersectObjects(blockers,false).length)return undefined;
   // A wall is stood in front of, on the side that was clicked.
   normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);if(normal.dot(line.direction)>0)normal.negate();
   const {x,y,z}=hit.point,off=Math.abs(normal.y)<.3?CLEAR+.1:0;
   const at=near(x+normal.x*off,z+normal.z*off,y,meshes);if(!at)return undefined;
   const covered=cast(from.set(at.x,at.y+HEAD,at.z),up,12,meshes).length>0;
   const inside=covered||at.y>2||at.y<-1.5;
   return {feet:[at.x,at.y,at.z],where:!inside?'Outside':at.y>2?'Upper floor':at.y<-1.5?'Basement':'Ground floor'};
  },
  /** An eye-level view from a spot, as the scene now stands: facing `yaw` (radians, 0 along +z), or the most open
   * direction where that one faces something close. */
  stand:({feet}:WalkSpot,yaw:number)=>{
   const meshes=solids(),at=near(feet[0],feet[2],feet[1]+.2,meshes)??new T.Vector3(...feet),eye=at.clone();eye.y+=EYE;
   // How far it is open to the eye, over a narrow fan: a closed door shuts the view, though a walker passes it; glass does not.
   const seen=surfaces().filter(o=>{for(let a:T.Object3D|null=o;a;a=a.parent)if(!a.visible)return false;return !glass(o);});
   const open=(a:number)=>Math.min(...[-.3,0,.3].map(d=>cast(eye,new T.Vector3(Math.sin(a+d),0,Math.cos(a+d)),8,seen)[0]?.distance??8));
   let best=yaw,room=open(yaw);
   if(room<2.5)for(let i=1;i<=8;i++)for(const side of [1,-1]){const a=yaw+side*i*Math.PI/8,d=open(a);if(d>room+.5){room=d;best=a;}}
   return {position:eye.toArray(),target:[eye.x+Math.sin(best)*5,eye.y-.45,eye.z+Math.cos(best)*5]};
  },
 };
}
