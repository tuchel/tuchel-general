import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
// The performance readout (`?debug=perf`): graphics-card time per render pass, processor time per frame, what is drawn,
// and how a resting path trace progresses. It costs nothing unless asked for.
await build({entryPoints:['lib/house-model/perf-readout.ts'],outdir:'tmp/perf-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const {createPerfReadout,rolling,traceClock,readoutText}=await import('../tmp/perf-check/perf-readout.mjs');

// Rolling means over the last frames.
const r=rolling(3);assert(Number.isNaN(r.mean),'no reading before a value');
for(const v of [1,2,3,10])r.add(v);assert.equal(r.mean,5,'mean of the last three');

// The trace clock runs from the moment the view rests.
const c=traceClock();
c.step(500,{samples:4,denoised:0},false);assert(Number.isNaN(c.firstImage),'nothing counts before a rest');
c.rest(1000);c.ready(2500);
c.step(1100,undefined,false);
c.step(4000,{samples:8,denoised:0},false);
c.step(6000,{samples:64,denoised:64},false);
c.step(9000,{samples:256,denoised:256},false);
c.step(12000,{samples:512,denoised:512},true);
assert.equal(c.sceneReady,1500,'scene ready 1.5 s into the rest');
assert.equal(c.firstImage,3000,'first image at 3 s');
assert.equal(c.firstDenoised,5000,'first denoised image at 5 s');
assert.equal(c.finished,11000,'finished at 11 s');
assert.equal(Math.round(c.samplesPerSecond),63,'504 samples in 8 s after the first image');
assert.equal(c.stage,512,'the denoised stage on show');
c.rest(20000);assert(Number.isNaN(c.firstImage)&&Number.isNaN(c.finished),'a new rest starts afresh');

// A WebGPU viewer has no WebGL context, even before init. Count its submitted draws.
globalThis.document={createElement:()=>({setAttribute(){},style:{},remove(){}})};
const renderer={isWebGPURenderer:true,backend:{},info:{render:{drawCalls:7,triangles:42},reset(){}},domElement:{width:200,height:100,dataset:{}},getContext(){throw Error('WebGL context requested')}};
const panel=createPerfReadout(renderer,{appendChild(){}},{quality:'extreme',motionScale:.5});
panel.begin();panel.background('bake',()=>{});panel.end(false);
assert.equal(renderer.domElement.dataset.draws,undefined,'a background bake is not a submitted frame');
panel.begin();panel.time('render',()=>{});panel.end(true);panel.dispose();
assert.equal(renderer.domElement.dataset.draws,'7');
assert.equal(renderer.info.autoReset,true);
// The text: unknown values read as a dash, never NaN.
const text=readoutText({quality:'extreme',pixelRatio:2,motionScale:.7,moving:true,fps:58.6,cpu:4.12,gpu:new Map([['scene',6.23],['ao',1.1]]),gpuAvailable:true,draws:412,triangles:3.1e6,programs:124,trace:{phase:'sampling',clock:c}});
assert(/extreme · 2× pixels, 0\.7× while moving · 59 fps · 4\.1 ms processor a frame/.test(text),text);
assert(/scene 6\.2 · ao 1\.1/.test(text)&&/412 draws · 3\.10 M triangles · 124 programs/.test(text),text);
assert(/trace sampling · scene –/.test(text)&&!/NaN/.test(text),text);
assert(/graphics-card timers unavailable/.test(readoutText({quality:'detailed',pixelRatio:2,motionScale:1,moving:false,fps:0,cpu:NaN,gpu:new Map(),gpuAvailable:false,draws:0,triangles:0,programs:0})),'says when the browser has no timers');

// Wiring: only `?debug=perf` builds it; each pass of the chain, the mirror and the bakes are timed; draws are counted
// over the whole frame.
const viewer=fs.readFileSync('lib/house-model/viewer.ts','utf8'),post=fs.readFileSync('lib/house-model/post.ts','utf8');
assert(/new URLSearchParams\(location\.search\)\.get\('debug'\)==='perf'\?createPerfReadout\(/.test(viewer),'only on request');
assert(/passes:\(?\[\['scene',scenePass\]/.test(post),'the chain names its passes');
assert(/perf\?\.watch\(post\.passes\)/.test(viewer)&&/timed\('mirror',/.test(viewer)&&/timed\('trace blend',/.test(viewer),'passes, the mirror and the traced image are timed');
// Bakes and the sky are polled every frame and mostly idle: only calls that did work are kept, and they do not count
// as drawn frames.
assert(/baked\('sky bake',\(\)=>bake\.update\(/.test(viewer)&&/baked\('bounce bake',\(\)=>bounce\.update\(\)\)/.test(viewer)&&/baked\('sky',\(\)=>!!\(lit=lighting\.update\(camera,now\)\)\)/.test(viewer),'bakes and the sky are timed when they work');
assert(/renderer\.info\.autoReset=false/.test(fs.readFileSync('lib/house-model/perf-readout.ts','utf8')),'draws are counted over the whole frame');
console.log('Passed: rolling means; the trace clock from rest to scene, first image, first denoised image and finish, with samples per second; readable text without NaN; built only for ?debug=perf, timing each pass, the mirror and the bakes.');

// Only consecutive movement frames count. A pause between gestures is not a missed frame.
const {motionStats}=await import('../tmp/perf-check/perf-readout.mjs');
const stats=motionStats();
let now=0;stats.add(now,true);
for(let i=0;i<99;i++)stats.add(now+=16,true);
stats.add(now+=55,true);stats.add(now+=4,false);stats.add(now+=2000,true);
assert.deepEqual(stats.read(),{count:100,p50:16,p95:16,p99:16,over33:1,over50:1});
const timings=new Map([['a',2],['b',1.25],['c',.75]]);
const begin=()=>{},inspector={beginRender:begin};
const device={...renderer,inspector,backend:{trackTimestamp:true,hasTimestampQuery:id=>timings.has(id),getTimestamp:id=>timings.get(id)},resolveTimestampsAsync:async()=>4};
const report=createPerfReadout(device,{appendChild(){}},{quality:'extreme',motionScale:.5});
report.begin();
report.time('render',()=>{for(const [id,name] of [['a','scene'],['b','history'],['c','history']])inspector.beginRender(id,null,null,{texture:{name}});});
report.end(true);await new Promise(r=>setImmediate(r));
assert.deepEqual(JSON.parse(device.domElement.dataset.gpuPasses),{scene:2,history:2});
report.dispose();assert.equal(inspector.beginRender,begin);
console.log('Passed moving intervals and WebGPU render-pass timings.');
// Keep a bounded record of input, resource creation and submission. No
// reference to a texture or buffer may live on the readout after a frame.
const canvas=Object.assign(new EventTarget(),{dataset:{}});
const createTexture=function(){this.memory.total+=4096;};
const info={...renderer.info,memory:{total:0},createTexture};
const monitored=createPerfReadout({...renderer,info,domElement:canvas},{appendChild(){}},{quality:'extreme',motionScale:.5});
const input=new Event('wheel');
canvas.dataset.trace='128';
canvas.dispatchEvent(input);
const last=new Event('wheel');canvas.dispatchEvent(last);
canvas.dataset.trace='live';
for(let i=0;i<241;i++){
 monitored.begin();info.createTexture();monitored.time('render',()=>{});monitored.end(true);
 if(!i){
  const f=canvas.perfFrames[0];assert(f.input===input.timeStamp&&f.submitted>=f.input);
  assert(f.afterTrace);assert.equal(f.latestInput,last.timeStamp);
  assert.equal(+canvas.dataset.afterTraceMs,f.submitted-input.timeStamp);
  assert.equal(f.textureCreates,1);assert.equal(f.bytes,4096);
 }
}
assert.equal(canvas.perfFrames.length,240);assert.equal(canvas.perfFrames.at(-1).input,undefined);
assert.equal(canvas.perfFrames.at(-1).textureCreates,1);
assert(!canvas.perfFrames.at(-1).afterTrace);
monitored.dispose();assert.equal(info.createTexture,createTexture);assert(!canvas.perfFrames);
console.log('Passed input and allocation recording, history limit and disposal.');
