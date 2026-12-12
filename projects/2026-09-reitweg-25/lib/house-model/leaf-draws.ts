import {W,H,type overview} from './overview';
import * as T from 'three';

// Five vertices per folded blade. The breeze can displace them by at most
// hypot(.09,.054) local metres. Leave a little room for float rounding.
export function bladeBounds(position:T.BufferAttribute|T.InterleavedBufferAttribute){
 const data=new Float32Array(position.count/5*4),p=new T.Vector3(),centre=new T.Vector3();
 for(let i=0;i<position.count;i+=5){
  centre.setScalar(0);
  for(let j=0;j<5;j++)centre.add(p.fromBufferAttribute(position,i+j));
  centre.multiplyScalar(.2);let r=0;
  for(let j=0;j<5;j++)r=Math.max(r,centre.distanceToSquared(p.fromBufferAttribute(position,i+j)));
  const offset=i/5*4;centre.toArray(data,offset);data[offset+3]=Math.sqrt(r)+.11;
 }
 return data;
}

// One command per instance in a partially visible stand. Keep vertex and
// instance numbers intact: they also address leaf veins and wind phases.
// Whole trees can all use the prefix of the same uncut index buffer.
const blades=16000,slots=7,commands=128,words=44; // at most 7 clipped crowns, 5.86 MiB of index storage
export const selectLeaves=`
struct Tree { planes:array<vec4f,6>, data:vec4f, clip:mat4x4f }
struct Draw { count:u32, instances:u32, first:u32, base:i32, tree:u32 }
@group(0) @binding(0) var<storage,read> trees:array<Tree>;
@group(0) @binding(1) var<storage,read> spheres:array<vec4f>;
@group(0) @binding(2) var<storage,read_write> indices:array<u32>;
@group(0) @binding(3) var<storage,read_write> draws:array<Draw>;
@group(0) @binding(4) var<storage,read_write> bits:array<u32>;
@group(0) @binding(5) var<storage,read> depth:array<f32>;
// Project a padded local sphere through all four homogeneous rows. The
// enclosing box includes wind. Both depth conventions use increasing Z,
// but this path is native WebGPU only. Any uncertain footprint survives.
fn hidden(m:mat4x4f, ball:vec4f)->bool{
 let c=m*vec4f(ball.xyz,1);
 let r=(abs(m[0])+abs(m[1])+abs(m[2]))*ball.w;
 let a=c-r;let b=c+r;
 if(a.w<=0.01 || a.z<=0.0){return false;}
 let size=vec2f(${W},${H});
 let lo=vec2i(floor((min(a.xy/a.w,a.xy/b.w)+1.0)*size*0.5-0.01));
 let hi=vec2i(floor((max(b.xy/a.w,b.xy/b.w)+1.0)*size*0.5+0.01));
 if(any(lo<vec2i(0))||any(hi>=vec2i(size))||any(hi-lo>vec2i(7))){return false;}
 // z increases with w in the perspective projection. Compute the nearest
 // z/w at the near side (the independent quotient bound is much looser).
 let near=(c.z-r.z)/(c.w-r.w)-0.00001;
 let coarse=any(hi-lo>vec2i(2));
 let stride=select(${W},${W/2},coarse);
 let factor=select(1,2,coarse);
 let offset=select(0,${W*H},coarse);
 for(var y=lo.y/factor;y<=hi.y/factor;y++){
  for(var x=lo.x/factor;x<=hi.x/factor;x++){
   if(depth[offset+y*stride+x]>=near){return false;}
  }
 }
 return true;
}
var<workgroup> mask:array<atomic<u32>,2>;
var<workgroup> preceding:atomic<u32>;
@compute @workgroup_size(64)
fn selectLeaves(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) lane:u32){
 let tree=id.y;
 let info=vec3u(trees[tree].data.xyz);

 var keep=id.x<info.y;
 if(keep){
  let sphere=spheres[info.x+id.x];
  for(var k=0u;k<6u;k++){
   if(dot(trees[tree].planes[k],vec4f(sphere.xyz,1)) < -sphere.w){keep=false;break;}
  }
  if(keep && trees[tree].data.w>0.5 && hidden(trees[tree].clip,sphere)){keep=false;}
 }
 if(keep){atomicOr(&mask[lane/32u],1u<<(lane%32u));}
 workgroupBarrier();
 if(lane<2u){bits[tree*${blades/32}u+id.x/64u*2u+lane]=atomicLoad(&mask[lane]);}
}
// Prefix counts give every blade its original place relative to every
// other blade, including equal-depth fragments. No atomic append order.
@compute @workgroup_size(64)
fn packLeaves(@builtin(global_invocation_id) id:vec3u,@builtin(local_invocation_index) lane:u32){
 let cmd=u32(trees[id.y].data.z);
 let base=id.y*${blades/32}u;
 let block=id.x/64u*2u;
 var count=0u;
 for(var i=lane;i<block;i+=64u){count+=countOneBits(bits[base+i]);}
 atomicAdd(&preceding,count);
 workgroupBarrier();
 let word=bits[base+block+lane/32u];
 let flag=1u<<(lane%32u);
 let slot=atomicLoad(&preceding)+select(0u,countOneBits(bits[base+block]),lane>=32u)+countOneBits(word&(flag-1u));
 let keep=(word&flag)!=0u;
 if(id.x==${blades-1}u){draws[cmd].count=(slot+select(0u,1u,keep))*12u;}
 if(keep){
  let corners=array<u32,12>(0,1,2,1,3,2,0,2,4,2,3,4);
  let dst=draws[cmd].first+slot*12u;
  for(var i=0u;i<12u;i++){indices[dst+i]=id.x*5u+corners[i];}
 }
}`;

// Native compute uses the same device and queue as three. No mapped buffer,
// readback or CPU wait in the frame loop. Three owns the draw attributes.
/* eslint-disable @typescript-eslint/no-explicit-any */
export async function leafDraws(root:T.Object3D,renderer:unknown,waitForOrbit?:()=>Promise<void>,cancelled=()=>false){
 const backend=(renderer as any).backend,device=backend?.device;
 if(!backend?.isWebGPUBackend||!device?.createComputePipelineAsync)return;
 const firstInstance=device.features.has('indirect-first-instance');
 const WebGPU=await import('three/webgpu');
 const shader=device.createShaderModule({code:selectLeaves});
 const [select,pack]=await Promise.all(['selectLeaves','packLeaves'].map(entryPoint=>device.createComputePipelineAsync({label:entryPoint,layout:'auto',compute:{module:shader,entryPoint}})));
 await waitForOrbit?.();if(cancelled())return;
 const sources:T.InstancedMesh[]=[],offsets=new Map<T.BufferGeometry,number>();
 let count=0;
 root.traverse(o=>{
  if(!(o instanceof T.InstancedMesh)||!/^tree-leaves(-close|-edged)?$/.test(o.name))return;
  const g=o.geometry,n=g.attributes.position.count/5;
  if(!Number.isInteger(n)||n>blades||g.index?.count!==n*12)return;
  if(!offsets.has(g)){offsets.set(g,count);count+=n;}
  sources.push(o);
 });
 if(!count)return;
 const spheres=new Float32Array(count*4);
 let slice=performance.now();
 for(const [g,start] of offsets){
  spheres.set(bladeBounds(g.attributes.position),start*4);
  if(performance.now()-slice>5){
   await new Promise(resolve=>setTimeout(resolve,0));
   await waitForOrbit?.();if(cancelled())return;
   slice=performance.now();
  }
 }
 const params=new Float32Array(words*slots),args=new Uint32Array(commands*5);
 const indices=new WebGPU.StorageBufferAttribute(new Uint32Array((slots+1)*blades*12),1),indirect=new WebGPU.IndirectStorageBufferAttribute(args,1);
 let longest=0;
 for(const g of offsets.keys())if(g.index!.count>longest){indices.array.set(g.index!.array);longest=g.index!.count;}
 backend.createIndexAttribute(indices);backend.createIndirectStorageAttribute(indirect);
 const storage=(data:Float32Array)=>{
  const b=device.createBuffer({size:data.byteLength,usage:0x80|0x08}); // STORAGE | COPY_DST
  device.queue.writeBuffer(b,0,data);return b;
 };
 const plans=storage(params),bounds=storage(spheres),draws=backend.get(indirect).buffer;
 const depth=storage(new Float32Array(W*H*1.25));
 const bits=storage(new Float32Array(slots*blades/32)),buffers=[plans,bounds,backend.get(indices).buffer,draws,bits,depth];
 const bind=(pipeline:any,bindings:number[])=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:bindings.map(binding=>({binding,resource:{buffer:buffers[binding]}}))});
 const choose=bind(select,[0,1,4,5]),emit=bind(pack,[0,2,3,4]);
 const frustum=new T.Frustum(),vp=new T.Matrix4(),m=new T.Matrix4(),local=new T.Matrix4();
 const proxies=new Map<T.InstancedMesh,T.InstancedMesh>(),active:T.InstancedMesh[]=[];
 const proxy=(o:T.InstancedMesh)=>{
  let copy=proxies.get(o);if(copy)return copy;
  const g=new T.BufferGeometry();
  for(const [name,a] of Object.entries(o.geometry.attributes))g.setAttribute(name,a as T.BufferAttribute);
  g.setIndex(indices);g.setDrawRange(0,o.geometry.index!.count);
  copy=new T.InstancedMesh(g,o.material,1);copy.name=o.name;
  copy.matrixAutoUpdate=false;copy.frustumCulled=false;copy.receiveShadow=o.receiveShadow;
  copy.instanceColor=o.instanceColor;copy.instanceMatrix=o.instanceMatrix;
  proxies.set(o,copy);return copy;
 };
 let partial=0,used=0,useDepth=false;
 // Spend the bounded scratch space on crowns most likely to be clipped.
 // Interior trees still share one direct draw, and the order and original
 // instance number survive split runs (the wind uses the instance number).
 const stands=sources.map(o=>{
  if(!o.geometry.boundingBox)o.geometry.computeBoundingBox();
  const box=o.geometry.boundingBox!;
  const instances=Array.from({length:o.instanceMatrix.count},()=>({planes:new Float32Array(24),clip:new Float32Array(16),score:0,selected:false}));
  return {o,instances,centre:box.getCenter(new T.Vector3()),half:box.getSize(new T.Vector3()).multiplyScalar(.5),visible:false};
 });
 type Stand=typeof stands[number];
 const candidates:Stand['instances']=[];
 const classify=(stand:Stand)=>{
  stand.visible=false;
  const {o,instances,centre,half}=stand;
  if(!o.visible||!o.parent||!o.count||(!firstInstance&&o.count>1))return;
  for(let p:T.Object3D|null=o.parent;p;p=p.parent)if(!p.visible)return;
  stand.visible=true;
  for(let i=0;i<o.count;i++){
   const item=instances[i];item.score=0;item.selected=false;
   o.getMatrixAt(i,m);m.premultiply(o.matrixWorld);
   frustum.setFromProjectionMatrix(local.multiplyMatrices(vp,m),T.WebGPUCoordinateSystem);
   for(const p of frustum.planes){
    const n=p.normal,r=Math.abs(n.x)*half.x+Math.abs(n.y)*half.y+Math.abs(n.z)*half.z+.11;
    item.score=Math.max(item.score,1-p.distanceToPoint(centre)/r);
   }
   if(item.score<=0||item.score>2)continue;
   for(let j=0;j<6;j++){const p=frustum.planes[j];p.normal.toArray(item.planes,4*j);item.planes[4*j+3]=p.constant;}
   local.toArray(item.clip);candidates.push(item);
  }
 };
 const arrange=({o,instances,visible}:Stand)=>{
  if(!visible||!o.parent||used+o.count>commands)return;
  const g=o.geometry,total=g.index!.count,before=used;
  for(let i=0;i<o.count;i++){
   const item=instances[i];
   if(item.score>2)continue;
   const cmd=used,k=cmd*5;
   if(!item.selected&&cmd>before&&args[k-5]===total&&args[k-1]+args[k-4]===i){args[k-4]++;continue;}
   args[k]=total;args[k+1]=1;args[k+2]=0;args[k+3]=0;args[k+4]=i;used++;
   if(!item.selected)continue;
   const at=partial*words;
   params.set(item.planes,at);
   params[at+24]=offsets.get(g)!;params[at+25]=total/12;params[at+26]=cmd;params[at+27]=+useDepth;params.set(item.clip,at+28);
   args[k]=0;args[k+2]=++partial*blades*12;
  }
  if(used===before+1&&args[before*5]===total&&args[before*5+1]===o.count){used=before;return;}
  active.push(o);o.visible=false;
  if(used===before)return;
  const part=proxy(o);part.material=o.material;part.count=o.count;part.layers.mask=o.layers.mask;
  part.matrix.copy(o.matrix);part.matrixWorld.copy(o.matrixWorld);
  part.geometry.setIndirect(indirect,Array.from({length:used-before},(_,i)=>(before+i)*20));
  o.parent.add(part);
 };
 return {
  get partial(){return partial;},
  draw(camera:T.Camera,render:()=>void,coverage?:ReturnType<typeof overview>){
   useDepth=!!coverage&&camera instanceof T.PerspectiveCamera&&camera.coordinateSystem===T.WebGPUCoordinateSystem&&!camera.reversedDepth;
   partial=used=0;
   vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   try{
    candidates.length=0;
    for(const stand of stands)classify(stand);
    candidates.sort((a,b)=>b.score-a.score);
    for(let i=0;i<Math.min(candidates.length,slots);i++)candidates[i].selected=true;
    for(const stand of stands)arrange(stand);
    if(used)device.queue.writeBuffer(draws,0,args,0,used*5);
    if(partial){
     if(useDepth)device.queue.writeBuffer(depth,0,coverage!.pyramid().data);
     device.queue.writeBuffer(plans,0,params,0,partial*words);
     const encoder=device.createCommandEncoder(),pass=encoder.beginComputePass();
     pass.setPipeline(select);pass.setBindGroup(0,choose);pass.dispatchWorkgroups(blades/64,partial);
     pass.setPipeline(pack);pass.setBindGroup(0,emit);pass.dispatchWorkgroups(blades/64,partial);pass.end();
     device.queue.submit([encoder.finish()]);
    }
    render();
   }finally{
    for(const o of active){proxies.get(o)?.removeFromParent();o.visible=true;}
    active.length=0;
   }
  },
  dispose(){
   plans.destroy();bounds.destroy();bits.destroy();depth.destroy();
   for(const p of proxies.values()){p.geometry.dispose();p.dispose();}
   for(const a of [indices,indirect])if(backend.get(a).buffer)backend.destroyAttribute(a);
  }
 };
}
