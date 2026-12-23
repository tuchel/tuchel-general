import * as T from 'three';
import type {RenovationState} from './renovation-data';

/** A part of the house that a tap or click moves between two states: a sofa that folds out, a door that slides.
 * The two resting states are ordinary parts of the model, one shown at a time by `key` of the renovation state. The group
 * that carries `userData.moving` holds a third copy that can take any pose between them. It is shown only while the part
 * moves, so that the light bakes, the path tracer and the walker keep reading still parts. */
export type Moving={
 /** What of the renovation state the part flips: false at pose 0, true at pose 1. */
 key:keyof RenovationState;
 seconds:number;
 /** Where the hint's dot floats, at pose 0 and at pose 1, in the group's own frame. Read afresh each frame. */
 dot:readonly [readonly [number,number,number],readonly [number,number,number]];
 /** What a tap does, at pose 0 and at pose 1. */
 labels:readonly [string,string];
 /** Names of the parts of the model that a tap may land on; hidden ones do not count. */
 targets:readonly string[];
 /** Places the group's meshes, from 0 to 1. The time is linear: any easing is the part's own. */
 pose:(t:number)=>void;
 /** Where someone standing at (x, z) in the group's frame steps to before the part opens onto them. */
 aside?:(x:number,z:number)=>readonly [number,number]|undefined;
};
export const smooth=(t:number,from:number,to:number)=>{const s=Math.min(1,Math.max(0,(t-from)/(to-from)));return s*s*(3-2*s);};
/** Makes `group` the moving copy: hidden at rest, outside the static batches and the traced pictures. */
export function moves(group:T.Object3D,moving:Moving){
 group.userData.moving=moving;moving.pose(0);group.visible=false;
 group.traverse(o=>{if(o!==group)Object.assign(o.userData,{dynamic:true,skipPhotographic:true,passable:true});});
}

/** What two renovation states disagree on; a key that is missing counts as false. */
export const changedKeys=(a:RenovationState,b:RenovationState)=>[...new Set([...Object.keys(a),...Object.keys(b)] as (keyof RenovationState)[])].filter(k=>!!a[k]!==!!b[k]);

export type MovingPart={group:T.Object3D;moving:Moving;targets:T.Object3D[];t:number;active:boolean;step?:{by:T.Vector3;turn:[number,number];done:number}};
const shown=(o:T.Object3D|null)=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};

/** The moving parts of a model, and their clock. */
export function movingParts(root:T.Object3D){
 const parts:MovingPart[]=[];
 root.traverse(o=>{const moving=o.userData.moving as Moving|undefined;if(moving)parts.push({group:o,moving,targets:[],t:0,active:false});});
 for(const p of parts)root.traverse(o=>{if(p.moving.targets.includes(o.name))p.targets.push(o);});
 const ray=new T.Raycaster();ray.layers.enableAll();
 const keys=new Set<string>(parts.map(p=>p.moving.key));
 return {
  parts,
  get active(){return parts.some(p=>p.active);},
  /** Whether the part is there to be tapped, as the model now stands. */
  present:(p:MovingPart)=>shown(p.group.parent)&&(p.active||p.targets.some(shown)),
  /** The parts between two states, where nothing else differs; undefined where something else does. */
  between:(a:RenovationState,b:RenovationState)=>{
   const differ=changedKeys(a,b);
   if(!differ.length||differ.some(k=>!keys.has(k)))return undefined;
   return parts.filter(p=>differ.includes(p.moving.key));
  },
  start:(p:MovingPart,open:boolean)=>{if(!p.active){p.t=open?0:1;p.active=true;}p.group.visible=true;p.moving.pose(p.t);},
  /** Moves every active part on by `dt` seconds towards its state; true once all have arrived. */
  step:(dt:number,state:RenovationState)=>{
   let arrived=true;
   for(const p of parts)if(p.active){
    const to=state[p.moving.key]?1:0,by=dt/p.moving.seconds;p.t=to>p.t?Math.min(to,p.t+by):Math.max(to,p.t-by);p.moving.pose(p.t);if(p.t!==to)arrived=false;
   }
   return arrived;
  },
  /** Every part at rest where `state` has it; the moving copy goes out of sight in that pose. */
  rest:(state:RenovationState)=>{for(const p of parts){p.active=false;p.step=undefined;p.group.visible=false;p.t=state[p.moving.key]?1:0;p.moving.pose(p.t);}},
  /** The part a sight line meets first, and how far away. */
  hit:(line:T.Ray)=>{
   ray.ray.copy(line);let best:{part:MovingPart;distance:number}|undefined;
   for(const part of parts){
    if(!shown(part.group.parent))continue;
    const h=ray.intersectObjects([...part.targets,...(part.active?[part.group]:[])],true).find(h=>shown(h.object));
    if(h&&!(best&&best.distance<=h.distance))best={part,distance:h.distance};
   }
   return best;
  },
 };
}
