import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';

await build({entryPoints:['lib/house-model/mesh-storage.ts','lib/house-model/sun-bounce-core.ts'],outdir:'tmp/storage-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {indexExact,lightingGeometry,visibleIndices}=await import('../tmp/storage-check/mesh-storage.mjs');
const {createTracer,smooth}=await import('../tmp/storage-check/sun-bounce-core.mjs');

// Same corner positions occur across a normal seam, a UV seam, a signed zero and a custom attribute.
const flat=new T.BoxGeometry(2,1,1,4,3,2).toNonIndexed();
const grain=new Float32Array(flat.attributes.position.count);
grain[0]=-0;grain[1]=1;flat.setAttribute('grainTurn',new T.BufferAttribute(grain,1));
const saved=flat.clone();
indexExact(flat);
assert(flat.index?.array instanceof Uint16Array);
const expanded=flat.toNonIndexed();
for(const [key,attr] of Object.entries(saved.attributes)){
 assert.deepEqual(new Uint32Array(expanded.attributes[key].array.buffer),new Uint32Array(attr.array.buffer),key+' bitwise identical');
}
const oneOff=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(Array.from({length:36},(_,i)=>i),3));
assert.equal(indexExact(oneOff).index,null,'keep the smaller unindexed representation');

// Two horizontal surfaces open to the sun from the side, plus a hidden wall.
const meshes=[0,2.8,1.4].map((y,i)=>{
 const g=i===2?new T.BoxGeometry(.1,3,4):new T.BoxGeometry(5,.1,5);
 const m=new T.Mesh(g);m.position.y=y;return m;
});
const mask=Uint8Array.of(1,1,0);
const portable=lightingGeometry(meshes,true,true);
assert(portable.positions.buffer instanceof ArrayBuffer,'portable fallback outside isolation');
globalThis.crossOriginIsolated=true;
const shared=lightingGeometry(meshes,true,true);
for(const [key,value] of Object.entries(shared)){
 assert(value.buffer instanceof SharedArrayBuffer,key);
 assert.deepEqual([...value],[...portable[key]]);
}
const kept=visibleIndices(shared.indices,shared.batch,mask);
assert.equal(kept.length,72);
assert.equal(visibleIndices(shared.indices,shared.batch,mask,1,2).length,36);
const grid={min:[-2,0,-2],cell:.5,nx:8,ny:5,nz:8},reflectance=new Float32Array(9).fill(.5);
const sun=[1,.5,.1],run=(data,parts)=>{
 const tracers=Array.from({length:parts},(_,part)=>{
  const t=createTracer(data.positions,data.batch,reflectance,grid,24,part,parts,data.indices);
  t.setVisible(mask);return t;
 });
 const shade=s=>smooth(tracers.map(t=>t.shade(s)),grid);
 const first=shade(sun);
 assert(first.light.some((v,i)=>i%4!==3&&v>0),'floor lit through the open side');
 shade([-1,.15,0]);
 assert.deepEqual(shade(sun),first,'reused depth buffer must be clear for a new sun');
 return [first,smooth(tracers.map(t=>t.bounce(first)),grid)];
};
assert.deepEqual(run(shared,4),run(portable,1),'the partition preserves both full fields');
assert.deepEqual(shared.indices,portable.indices,'worker BVHs never reorder shared triangles');
console.log('Passed: bitwise triangle round trip with seams, portable and shared lighting, one or four workers, identical first and second bounces.');

// Run the real message protocol. Geometry changes and later bounces must stay ordered on
// each port, including when a new sun reuses a previously published depth map.
const {Worker,MessageChannel}=await import('node:worker_threads');
const {once}=await import('node:events');
const {SUN_DEPTH_SIZE}=await import('../tmp/storage-check/sun-bounce-core.mjs');
assert(SUN_DEPTH_SIZE>0);
await build({entryPoints:['lib/house-model/sun-bounce.worker.ts'],outfile:'tmp/storage-check/test-worker.mjs',platform:'node',format:'esm',bundle:true,packages:'external',
 banner:{js:`import {parentPort} from 'node:worker_threads';
 globalThis.self={postMessage:(m,t)=>parentPort.postMessage(m,t)};
 parentPort.on('message',data=>self.onmessage({data}));`}});
async function execute(data,share){
 const channels=Array.from({length:3},()=>new MessageChannel());
 const depth=share?new Float32Array(new SharedArrayBuffer(SUN_DEPTH_SIZE*4)):undefined;
 const workers=Array.from({length:4},(_,part)=>{
  const worker=new Worker(new URL('../tmp/storage-check/test-worker.mjs',import.meta.url));
  const peers=part?[channels[part-1].port2]:channels.map(c=>c.port1);
  worker.postMessage({kind:'init',...data,albedo:reflectance,grid,rays:24,part,parts:4,bounces:2,peers,depth},peers);
  return worker;
 });
 const send=msg=>{for(const w of share?[workers[0]]:workers)w.postMessage(msg);};
 const output=[];
 try{
  for(let job=1;job<=3;job++){
   const reply=once(workers[0],'message',{signal:AbortSignal.timeout(20000)});
   if(job!==2)send({kind:'geometry',visible:job===1?mask:Uint8Array.of(1,1,1)});
   send({kind:'sun',job,sun:job===2?[-1,.1,.2]:sun});
   const [atlas]=await reply;assert.equal(atlas.job,job);
   if(share)assert(depth.some(x=>x===Infinity)&&depth.some(Number.isFinite),'leader rasterized the shared depth map');
   output.push(atlas);
  }
  assert.notDeepEqual(output[0].light,output[1].light);
  assert.notDeepEqual(output[0].light,output[2].light);
  return output;
 }finally{await Promise.all(workers.map(w=>w.terminate()));}
}
assert.deepEqual(await execute(shared,true),await execute(portable,false));
console.log('Passed: four real workers return identical half-float atlases with shared and private sun depth across sun and geometry changes.');
