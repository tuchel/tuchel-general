// While the view turns, WebGPU's fixed objects keep the values they were drawn with; everything else is written again.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {build} from 'esbuild';
const outfile=new URL('../tmp/steady-check.mjs',import.meta.url).pathname;
await build({entryPoints:[new URL('../lib/house-model/steady-objects.ts',import.meta.url).pathname],bundle:true,platform:'node',format:'esm',external:['three','three/*'],outfile,logLevel:'error'});
const {createSteadyObjects,STEADY}=await import(outfile);
const FULL=2,SHARED=1,NONE=0,mesh=water=>{const m=new T.MeshStandardMaterial();m.userData.water=water;return new T.Mesh(new T.BufferGeometry(),m);};
const walls=Array.from({length:16},()=>mesh()),pool=mesh(true),walker=mesh(),leaves=new T.InstancedMesh(new T.BufferGeometry(),new T.MeshStandardMaterial(),2);
const renderer={_nodes:null},steady=createSteadyObjects(renderer,[...walls,pool]),shader={};
// The renderer's nodes come later than the viewer's own parts.
const ask=()=>FULL;renderer._nodes={needsRefresh:ask,nodeFrame:{renderId:0}};
const drawn=[...walls,pool,walker,leaves].map(object=>({object,getMonitor:()=>shader}));
const frame=only=>{renderer._nodes.nodeFrame.renderId++;let answers;steady.draw(only,()=>{answers=drawn.map(o=>renderer._nodes.needsRefresh(o));});return answers;};
assert(frame(false).every(a=>a===FULL),'a change of the scene writes everything');
assert(frame(true).every(a=>a===FULL),'the first turning frame writes everything once');
const since=new Array(16).fill(0);
for(let i=0;i<STEADY.every*3;i++){
 const answers=frame(true);assert(answers[16]===FULL&&answers[17]===FULL,'the water and what moves are written on every frame');
 assert(answers.includes(SHARED)||answers.slice(0,16)[0]===FULL,'what all objects share is written once a frame');assert(answers.filter(a=>a===SHARED).length<=1);
 assert(answers.slice(0,16).filter(a=>a===NONE).length>=12,'most walls are left alone');
 answers.slice(0,16).forEach((a,k)=>{since[k]=a===FULL?0:since[k]+1;assert(since[k]<STEADY.every,'each wall gets its turn');});
}
for(let i=0;i<STEADY.every;i++){leaves.instanceMatrix.needsUpdate=true;assert.equal(frame(true)[18],FULL,'plants whose places changed are written');}
assert(frame(false).every(a=>a===FULL)&&frame(true).every(a=>a===FULL),'after any change everything is written again');
steady.dispose();assert.equal(renderer._nodes.needsRefresh,ask);
// The parts of three this stands on, and the viewer's side of it.
const read=f=>fs.readFileSync(new URL(`../${f}`,import.meta.url),'utf8'),viewer=read('lib/house-model/viewer.ts');
assert(/const refreshType = this\._nodes\.needsRefresh\( renderObject \)/.test(read('node_modules/three/src/renderers/common/Renderer.js')),'three asks needsRefresh for each object');
assert(/needsFrame=stale=true/.test(viewer)&&/steady\.draw\(!stale&&!still&&/.test(viewer),'only frames in which nothing but the view moved');
for(const file of ['atmosphere.ts','surface-materials.ts'])assert(!/uniform\(0\)\.onRenderUpdate\(\(\)=>(clock|time|strength)\.value\)/.test(read(`lib/house-model/${file}`)),`${file}: clocks are shared by all objects`);
console.log(`Passed: fixed objects are left alone while only the view turns, each written every ${STEADY.every} frames, and all of them after any change.`);
