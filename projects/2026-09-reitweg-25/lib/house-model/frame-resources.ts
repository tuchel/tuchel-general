import type {BufferGeometry,Mesh,WebGLRenderer,WebGLRenderTarget} from 'three';

// The post chains supply completed HDR passes in execution order. A pass
// cannot overwrite its input or a value still needed later (e.g. replay).
// The graph owns only spill targets. Depth and multisampled attachments
// never enter this pool.
export function frameGraph(make:()=>WebGLRenderTarget){
 const spill:WebGLRenderTarget[]=[];
 return {
  write(input:WebGLRenderTarget,expired:WebGLRenderTarget[],...live:WebGLRenderTarget[]){
   const available=(t:WebGLRenderTarget)=>t!==input&&!live.includes(t);
   const fits=(t:WebGLRenderTarget)=>available(t)&&t.width===input.width&&t.height===input.height;
   const slot=expired.find(fits)??spill.find(fits);
   if(slot)return slot;
   let target=spill.find(available);
   if(!target){target=make();spill.push(target);}
   target.setSize(input.width,input.height);
   return target;
  },
  dispose(){for(const t of spill)t.dispose();spill.length=0;},
 };
}

// Only static batches can cross a preset boundary. Identity by name alone is
// insufficient (texture UVs, clipped parts and even triangle order can differ).
// Compare raw bits, including signed zero, before keeping uploaded buffers and
// their optional collision BVH. Ignore all dynamic and temporary draws.
function identical(a:BufferGeometry,b:BufferGeometry){
 if(a.drawRange.start!==b.drawRange.start||a.drawRange.count!==b.drawRange.count||a.groups.length||b.groups.length)return false;
 const names=Object.keys(a.attributes);
 if(names.length!==Object.keys(b.attributes).length||!!a.index!==!!b.index)return false;
 for(const key of [...names,'']){
  const x=key?a.attributes[key]:a.index,y=key?b.attributes[key]:b.index;
  if(!x&&!y)continue;
  if(!x||!y||x.itemSize!==y.itemSize||x.normalized!==y.normalized||x.array.constructor!==y.array.constructor||x.array.length!==y.array.length)return false;
  // Index arrays may begin on a two-byte boundary.
  const bytes=(v:typeof x)=>new Uint8Array(v.array.buffer,v.array.byteOffset,v.array.byteLength);
  const left=bytes(x),right=bytes(y);
  for(let j=0;j<left.length;j++)if(left[j]!==right[j])return false;
 }
 return true;
}

// One WebGL context per mounted studio. Only the two compatible camera
// presets may exchange it. Never keep a second renderer waiting in memory.
export function rendererSession(){
 let idle:WebGLRenderer|undefined;
 const pending=new Map<string,BufferGeometry>();
 const discard=()=>{for(const g of pending.values())g.dispose();pending.clear();};
 const dispose=()=>{discard();if(idle){idle.dispose();idle.forceContextLoss();idle.domElement.remove();idle=undefined;}};
 return {
  release(renderer:WebGLRenderer,batches:Mesh[]=[],deleting?:Set<BufferGeometry>){
   dispose();idle=renderer;
   let room=16*1024*1024;
   for(const {name,geometry:g} of batches){
    if(!deleting?.has(g)||pending.has(name))continue;
    const size=Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index?.array.byteLength??0);
    if(size>room)continue;
    pending.set(name,g);deleting.delete(g);room-=size;
   }
  },
  reuse(batches:Mesh[]){
   let reused=0;
   for(const mesh of batches){
    const candidate=pending.get(mesh.name);
    if(candidate&&identical(candidate,mesh.geometry)){
     pending.delete(mesh.name);mesh.geometry.dispose();mesh.geometry=candidate;reused++;
    }
   }
   discard();return reused;
  },
  take(compatible:boolean){
   if(!compatible||idle?.getContext().isContextLost())dispose();
   const value=idle;idle=undefined;return value;
  },
  dispose,
 };
}

// At most one batch of noninteractive work in flight. The camera never
// awaits a fence and is always free to submit the next user-facing frame.
type Queue={onSubmittedWorkDone():Promise<unknown>};
export function backgroundBudget(){
 let busy=false;
 const clear=()=>{busy=false;};
 return {
  get busy(){return busy;},
  submitted(queue?:Queue){
   if(!queue||busy)return;
   busy=true;void queue.onSubmittedWorkDone().then(clear,clear);
  },
 };
}
