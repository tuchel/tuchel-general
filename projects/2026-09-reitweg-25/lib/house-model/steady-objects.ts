import type * as T from 'three';
import {materialsOf} from './shader-features';

/** Turning the view changes the camera, which every object reads from one shared place, and nothing about the walls and
 * plants themselves. three's WebGPU renderer still writes out each object's own values again on every frame, because
 * every material here is made of nodes: at Extreme that was half of a frame's script time. In a frame where only the view
 * moved, a fixed object is drawn with the values it already has. Each still gets its turn every `every` frames, so
 * nothing can stay out of date while a turn lasts, and any other frame writes all of them.
 *
 * What moves by itself (the breeze, the pool's ripples) must keep its clock in three's `renderGroup`, which is written
 * once a frame for all objects of a shader. */
export const STEADY={every:30};

// What three's needsRefresh answers: nothing, only what all objects share, or everything.
const NONE=0,SHARED=1;
type Drawn={object:T.Object3D,getMonitor:()=>object};
type Nodes={needsRefresh:(o:Drawn)=>number,nodeFrame:{renderId:number}};

export function createSteadyObjects(renderer:unknown,fixed:Iterable<T.Mesh>){
 // The water is left out: it reads the mirror's image, whose view changes with every frame.
 const meshes=new Set<T.Object3D>([...fixed].filter(m=>!materialsOf(m).some(x=>x.userData.water)));
 const written=new WeakMap<Drawn,{epoch:number,turn:number,version:number}>(),shared=new WeakMap<object,number>();
 let steady=false,epoch=0,frame=0,turns=0,kept=0,wrote=0,undo:(()=>void)|undefined;
 const version=(o:T.Object3D)=>{const i=o as T.InstancedMesh;return i.isInstancedMesh?i.instanceMatrix.version+(i.instanceColor?.version??0):0;};
 // The renderer makes its nodes when it starts, after this.
 const watch=(nodes:Nodes)=>{
  const ask=nodes.needsRefresh;undo=()=>{nodes.needsRefresh=ask;};
  nodes.needsRefresh=function(o){
   if(!steady||!(meshes.has(o.object)||(o.object as T.InstancedMesh).isInstancedMesh))return ask.call(nodes,o);
   const monitor=o.getMonitor(),id=nodes.nodeFrame.renderId,first=shared.get(monitor)!==id,now=version(o.object);
   if(first)shared.set(monitor,id);
   let w=written.get(o);
   if(!w)written.set(o,w={epoch:-1,turn:turns++%STEADY.every,version:now});
   if(w.epoch===epoch&&w.version===now&&w.turn!==frame%STEADY.every){kept++;return first?SHARED:NONE;}
   w.epoch=epoch;w.version=now;wrote++;
   return ask.call(nodes,o);
  };
 };
 return {
  /** Draws with `render`; `only` says that nothing but the view changed since the last frame. */
  draw(only:boolean,render:()=>void){
   const nodes=(renderer as {_nodes:Nodes|null})._nodes;if(!undo&&nodes)watch(nodes);
   if(!only)epoch++;
   steady=only;frame++;kept=wrote=0;
   try{render();}finally{steady=false;}
  },
  /** Objects drawn with the values they had, and written again, in the last frame. */
  get counts(){return `${kept},${wrote}`;},
  dispose(){undo?.();},
 };
}
