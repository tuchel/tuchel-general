import assert from 'node:assert/strict';
import {build} from 'esbuild';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
await build({entryPoints:['lib/house-model/orbit-pacing.ts'],outfile:'tmp/orbit-pacing.mjs',bundle:true,platform:'node',format:'esm',packages:'external'});
const {paceOrbit}=await import('../tmp/orbit-pacing.mjs');

// OrbitControls applies damping in every pointer handler as well as the animation loop.
// The same gesture should trace the same path regardless of input sampling rate.
function drag(events,hz){
 const camera=new T.PerspectiveCamera();camera.position.set(0,8,25);
 const controls=new OrbitControls(camera);
 controls.enableDamping=true;controls.dampingFactor=.085;
 const orbit=paceOrbit(controls);
 let changes=0;controls.addEventListener('change',()=>changes++);
 const angles=[];
 controls.dispatchEvent({type:'start'});
 for(let i=0;i<hz;i++){
  for(let j=0;j<events;j++)controls.rotateLeft(1/(events*hz));
  controls.update(1/hz);angles.push(controls.getAzimuthalAngle());
 }
 controls.dispatchEvent({type:'end'});
 assert.equal(changes,hz,'one camera update per displayed tick');
 for(let i=0;i<hz*2;i++)controls.update(1/hz);
 assert(Math.abs(controls.getAzimuthalAngle()+1)<1e-6,'all input is retained');
 orbit.moved(100);assert(orbit.busy(100)&&orbit.busy(180)&&!orbit.busy(500),'a short pause keeps work off the orbit, then idle work resumes');
 return angles;
}
const normal=drag(1,60),fast=drag(8,60),high=drag(1,120);
assert(normal.every((v,i)=>Math.abs(fast[i]-v)<1e-10),'60 Hz and 480 Hz input agree');
assert(normal.every((v,i)=>Math.abs(high[2*i+1]-v)<.006),'similar travel across display refresh rates');
console.log('Passed: 480 input deltas, 60 camera updates, same path at 60 Hz input. Damping adapts to refresh rate.');

// Cross from outside to a lamp while the first still image is being prepared.
// Use the real conversion, with a stand-in GPU reporting the lamps in its first sample.
await build({entryPoints:['lib/house-model/live-trace.ts'],outfile:'tmp/orbit-trace.mjs',bundle:true,platform:'node',format:'esm',packages:'external',plugins:[{
 name:'sample-lamps',setup(b){
  b.onResolve({filter:/^\.\/live-trace-webgpu$/},()=>({path:'gpu',namespace:'mock'}));
  b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:`
   export const createWorkerTracer=async scene=>({
    reset(){},dispose(){},relight(){},step:()=>scene.children.filter(o=>o.isSpotLight).length
   });
   export const createWebGPUTracer=createWorkerTracer;`}));
 }
}]});
const {createLiveTrace}=await import('../tmp/orbit-trace.mjs');
if(!globalThis.navigator)globalThis.navigator={};
if(!('gpu' in navigator))Object.defineProperty(navigator,'gpu',{value:{}});
const scene=new T.Scene(),camera=new T.PerspectiveCamera(),lamps=new T.Group();
lamps.name='room-lamps-traced';lamps.userData.tracedOnly=true;lamps.add(new T.SpotLight());scene.add(lamps);
camera.position.set(30,10,0);
let pauses=0;
const live=createLiveTrace({scene,camera,renderer:{getSize:v=>v.set(640,400)},lighting:{equirect:async()=>new T.Texture(),sunThroughClouds:1},
 waitForOrbit:async()=>{if(++pauses===2)camera.position.set(0,1,0);}
});
let sample;
for(let i=0;i<40&&sample===undefined;i++){
 sample=live.step();await new Promise(resolve=>setImmediate(resolve));
}
live.dispose();
assert.equal(sample,1,'the resumed trace lights the new camera position');
console.log('Passed: lights follow a camera change while the trace waits.');
// Feed the DOM handlers as well, including releases before the very first tick.
for(const kind of ['orbit','pan','wheel']){
 const ownerDocument=new EventTarget(),canvas=Object.assign(new EventTarget(),{ownerDocument,getRootNode:()=>ownerDocument,
  style:{},clientHeight:400,clientWidth:640,setPointerCapture(){},releasePointerCapture(){},
  getBoundingClientRect:()=>({left:0,top:0,width:640,height:400})});
 const send=(to,type,x=300)=>to.dispatchEvent(Object.assign(new Event(type,{cancelable:true}),{
  pointerId:1,pointerType:'mouse',button:kind==='pan'?2:0,clientX:x,clientY:200,deltaMode:0,deltaY:-10,
 }));
 const camera=new T.PerspectiveCamera();camera.position.set(0,8,25);
 const controls=new OrbitControls(camera,canvas);
 controls.enableDamping=true;controls.dampingFactor=.085;controls.zoomToCursor=true;
 paceOrbit(controls);
 let updates=0;controls.addEventListener('change',()=>updates++);
 const start=controls.getDistance();
 if(kind==='wheel')for(let i=0;i<8;i++)send(canvas,'wheel');
 else{
  send(canvas,'pointerdown');
  for(let i=1;i<=8;i++)send(ownerDocument,'pointermove',300+i*4);
  send(ownerDocument,'pointerup');
 }
 assert.equal(updates,0,kind+' queued until next tick');
 controls.update(1/60);
 assert.equal(updates,1,kind+' applied once');
 if(kind==='pan')assert(controls.target.length()>0);
 if(kind==='wheel')assert(controls.getDistance()<start);
 if(kind==='orbit')assert(controls.getAzimuthalAngle()<0);
 controls.dispose();
}
console.log('Passed: orbit, pan and zoom survive release between frames.');
