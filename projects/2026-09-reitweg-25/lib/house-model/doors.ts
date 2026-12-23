import * as T from 'three';
import {moves} from './moving-parts';
import type {HouseDoor} from './renovation-data';
import {passable} from './walk';

/** The house's doors, garage doors and gates, each opened and closed by a tap (moving-parts.ts). A leaf's parts are built
 * where the house shows them and then hung in a group of their own, which turns on its hinge or slides. The model gives
 * that group its own batches (build-model.ts, `toggled`), so an open door costs no second copy and no other batch moves. */

/** One leaf: its parts, in the frame of the group the door is hung in, and how it moves from where it was drawn. */
export type Leaf={parts:T.Object3D[];
 /** The hinge line's place (x, z) and the turn round it, in radians. */
 hinge?:readonly [number,number];turn?:number;
 /** Or the way a sliding leaf goes, and what it first moves off its line to pass behind what it slides along. */
 slide?:readonly [number,number,number];aside?:readonly [number,number,number]};
export type DoorSpec={name?:string;/** What the hint calls it: 'front door'. */what:string;leaves:Leaf[];/** Drawn standing open. */drawnOpen?:boolean;seconds?:number;summer?:boolean;/** The dot's height. */y?:number;/** Where the dot stands on the open leaf, from its middle: what a wall it slides into leaves in sight. */shows?:readonly [number,number]};

const eased=(t:number)=>t<=0?0:t>=1?1:t*t*t*(t*(6*t-15)+10);
const yaw=([x,z]:readonly [number,number])=>Math.atan2(-z,x);
/** The turn, at most half a circle, that takes a leaf lying along `from` (x, z) to lie along `to`. */
export const turning=(from:readonly [number,number],to:readonly [number,number])=>{const a=yaw(to)-yaw(from);return Math.atan2(Math.sin(a),Math.cos(a));};
const labels=(what:string,drawnOpen=false):[string,string]=>{const l:[string,string]=[`Open the ${what}`,`Close the ${what}`];return drawnOpen?[l[1],l[0]]:l;};

/** `hung` collects the groups that need batches of their own. */
export function hangDoors(hung:T.Object3D[]){
 const group=(parent:T.Object3D,parts:T.Object3D[],x=0,y=0,z=0)=>{const g=new T.Group();g.position.set(x,y,z);parent.add(g);for(const o of parts){o.position.x-=x;o.position.y-=y;o.position.z-=z;g.add(o);}passable(g);hung.push(g);return g;};
 const door=(parent:T.Object3D,key:HouseDoor,{name=key,what,leaves,drawnOpen,seconds=1.1,summer,y,shows=[0,0]}:DoorSpec)=>{
  const g=new T.Group();g.name=name;
  const hang=leaves.map(l=>{const leaf=group(g,l.parts,l.hinge?.[0],0,l.hinge?.[1]);return {...l,leaf,at:leaf.position.clone()};});
  const pose=(t:number)=>{for(const {leaf,at,turn=0,slide,aside} of hang){
   leaf.rotation.y=turn*eased(t);leaf.position.copy(at);
   if(slide){const off=aside?eased(t/.25):0,k=eased(aside?(t-.15)/.85:t);leaf.position.x+=slide[0]*k+(aside?.[0]??0)*off;leaf.position.y+=slide[1]*k;leaf.position.z+=slide[2]*k+(aside?.[2]??0)*off;}}};
  // The dot floats at the middle of the leaves, a little over a metre up: just under the height at which a floor is cut.
  const middle=(t:number):[number,number,number]=>{pose(t);const c=new T.Vector3(),box=new T.Box3();let foot=Infinity;
   for(const {leaf} of hang){g.updateMatrixWorld(true);box.setFromObject(leaf);foot=Math.min(foot,box.min.y);c.add(box.getCenter(new T.Vector3()));}
   c.divideScalar(hang.length);return [c.x+shows[0]*t,y??foot+1,c.z+shows[1]*t];};
  const dot=[middle(0),middle(1)] as const;
  parent.add(g);moves(g,{key,seconds,dot,labels:labels(what,drawnOpen),targets:[],pose,still:true,summer});
  return g;};
 /** A garage door that goes up under the ceiling: sections on tracks inside, four one over the other, their lower edges at
  * `y`, `head` in all; and the boarded face outside, which rises behind the lintel, so what shows of it shortens from
  * below. `cut` is where a cut-open floor ends the walls. The sections stand in `inside`, whose z runs into the garage. */
 const lift=(parent:T.Object3D,key:HouseDoor,{name=key,what,face,top,inside,sections,z,y,head,cutAt,dot}:{name?:string;what:string;face:T.Object3D[];top:number;inside:T.Object3D;sections:T.Object3D[][];z:number;y:number;head:number;cutAt:number;dot:readonly [readonly [number,number,number],readonly [number,number,number]]})=>{
  const g=new T.Group(),front=group(g,face);g.name=name;const tall=head/sections.length,rows=sections.map((parts,i)=>group(inside,parts,0,y+i*tall,z));
  const R=.12,arc=R*Math.PI/2,travel=head+arc+.06;
  // Where the track is, `u` metres along it from the floor: up, round a quarter circle, and level into the garage.
  const track=(u:number)=>{if(u<=head)return [0,u];const a=(u-head)/R;return a<Math.PI/2?[R*(1-Math.cos(a)),head+R*Math.sin(a)]:[R+u-head-arc,head+R];};
  parent.add(g);
  moves(g,{key,seconds:2.6,dot,labels:labels(what),targets:[],still:true,pose:(t,cut)=>{
   const gone=travel*eased(t),end=cut?Math.min(cutAt,top):top,share=Math.max(.001,1-gone/head);
   front.visible=share>.002;front.scale.y=share;front.position.y=end*(1-share);
   rows.forEach((row,i)=>{const [z0,y0]=track(gone+i*tall),[z1,y1]=track(gone+(i+1)*tall);row.position.set(0,y+y0,z+z0);row.rotation.x=Math.atan2(z1-z0,y1-y0);row.visible=!cut||y0<cutAt-top+head;});
  }});
  g.userData.also=rows;
  return g;};
 return {door,lift};
}
