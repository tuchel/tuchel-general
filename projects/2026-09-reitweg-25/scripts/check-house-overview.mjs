import assert from 'node:assert/strict';
import {build} from 'esbuild';
import * as T from 'three';
await build({entryPoints:['lib/house-model/overview.ts','lib/house-model/leaf-draws.ts','lib/house-model/perf-readout.ts'],outdir:'tmp/extreme-visibility',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {overview}=await import('../tmp/extreme-visibility/overview.mjs');
const eye=new T.PerspectiveCamera(50,1,.1,300);
eye.position.z=12;eye.lookAt(0,0,0);eye.updateMatrixWorld();
const box=(w,h,d,x,y,z)=>{
 const m=new T.Mesh(new T.BoxGeometry(w,h,d),new T.MeshStandardMaterial());
 m.position.set(x,y,z);m.updateMatrixWorld();m.geometry.computeBoundingBox();return m;
};
const wall=box(9,8,.4,0,0,4),hidden=box(1,1,1,0,0,0),near=box(.5,.5,.5,0,0,6);
const scene=new T.Scene();scene.add(wall,hidden,near);
const list=[wall,hidden,near];
const check=(expected)=>{
 const view=overview(list);
 const draw=()=>view.draw(eye,()=>{
  assert.equal(near.visible,true,'nearer object stays');
  assert.equal(hidden.visible,expected,'visibility behind a blocker');
  throw Error('stop');
 });
 assert.throws(draw,/^Error: stop$/);
 assert(hidden.visible&&near.visible&&wall.visible,'visibility restored on error');
};
check(false);
// A partial visibility list is safe while the rest of the scene prepares.
const deferred=overview([wall,hidden,near],true);
deferred.draw(eye,()=>assert(hidden.visible));
assert.equal(deferred.prepare(0),false);
deferred.draw(eye,()=>assert(hidden.visible));
assert.equal(deferred.prepare(),true);
deferred.draw(eye,()=>assert(!hidden.visible));
// WebGL has negative clip depths throughout most of the model's parallel view.
// Test both APIs and a side view with the eye far off the optical axis.
const parallel=new T.OrthographicCamera(-7,7,7,-7,.1,450);
parallel.position.z=12;
for(const space of [T.WebGLCoordinateSystem,T.WebGPUCoordinateSystem]){
 parallel.coordinateSystem=space;parallel.updateProjectionMatrix();
 const view=overview(list);
 view.draw(parallel,()=>{assert.equal(hidden.visible,false,'orthographic hidden');assert(near.visible);});
 assert(hidden.visible);
 wall.visible=false;
 view.draw(parallel,()=>assert(hidden.visible,'invisible wall must leave an opening'));wall.visible=true;
}
const slope=new T.Mesh(new T.PlaneGeometry(10,10),new T.MeshStandardMaterial());
slope.rotation.y=Math.PI*.27;slope.position.z=4;
parallel.position.x=-14;parallel.left=7;parallel.right=21;parallel.updateProjectionMatrix();
const sideView=overview([slope,hidden]);
sideView.draw(parallel,()=>assert(!hidden.visible,'parallel rays use the same facing across the view'));
slope.material.side=T.BackSide;
sideView.draw(parallel,()=>assert(hidden.visible,'a culled back face cannot block a batch'));
wall.material.transparent=true;check(true);
wall.material.transparent=false;wall.material.alphaTest=.4;check(true);
wall.material.alphaTest=0;wall.material.clippingPlanes=[new T.Plane()];check(true);
wall.material.clippingPlanes=null;
eye.position.x=18;eye.lookAt(0,0,0);eye.updateMatrixWorld();check(true);
eye.position.x=0;eye.lookAt(0,0,0);eye.updateMatrixWorld();
list.splice(0,1,box(4,8,.4,-2.02,0,4),box(4,8,.4,2.02,0,4));check(true);
console.log('Passed opaque coverage, near geometry, glass, cutouts, clipping, movement, openings and restoration.');
const {bladeBounds}=await import('../tmp/extreme-visibility/leaf-draws.mjs');
const p=Float32Array.from({length:150},(_,i)=>Math.sin(i)*3),centres=bladeBounds(new T.BufferAttribute(p,3));
for(let i=0;i<10;i++)for(let j=0;j<5;j++){
 const c=new T.Vector3().fromArray(centres,i*4),v=new T.Vector3().fromArray(p,i*15+j*3);
 assert(c.distanceTo(v)+.106<=centres[i*4+3],'every vertex plus maximum wind displacement is enclosed');
}
const {horizonRange}=await import('../tmp/extreme-visibility/overview.mjs');
const {alpineTerrain,sceneCache,photographicScene}=await (async()=>{
 await build({entryPoints:['lib/house-model/alpine-terrain.ts','lib/house-model/photographic-scene.ts'],outdir:'tmp/extreme-visibility',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
 return {...await import('../tmp/extreme-visibility/alpine-terrain.mjs'),...await import('../tmp/extreme-visibility/photographic-scene.mjs')};
})();
const land=alpineTerrain(),pan=land.getObjectByName('alpine-panorama'),scope=horizonRange(pan);
const world=new T.Scene();world.add(land);
eye.far=3000;eye.updateProjectionMatrix();eye.position.set(0,20,20);eye.lookAt(20,20,20);eye.updateMatrixWorld();
pan.userData.anchor(20);const original=pan.geometry;
scope(eye,()=>{assert(pan.geometry.drawRange.count>0&&pan.geometry.drawRange.count<pan.geometry.index.count);});
assert.equal(pan.geometry.drawRange.count,Infinity);
// Tilted and translated views must include every terrain vertex that
// projects onto the screen, including the wrap across north.
const witness=new T.Vector3(),included=new Uint8Array(original.attributes.position.count);
for(const space of [T.WebGLCoordinateSystem,T.WebGPUCoordinateSystem]){
 const view=new T.PerspectiveCamera(42,1.7,.1,3000);
 view.coordinateSystem=space;view.updateProjectionMatrix();
 for(let i=0;i<12;i++){
  const angle=i*Math.PI/6;
  view.position.set(22,5+i*4,-17);
  view.lookAt(22+Math.sin(angle),view.position.y-.06,-17+Math.cos(angle));view.updateMatrixWorld();
  const vp=new T.Matrix4().multiplyMatrices(view.projectionMatrix,view.matrixWorldInverse);
  scope(view,()=>{
   const {start,count}=original.drawRange;
   included.fill(0);
   for(let k=start;k<start+count;k++)included[original.index.getX(k)]=1;
   for(let k=0;k<included.length;k++)if(!included[k]){
    witness.fromBufferAttribute(original.attributes.position,k);
    witness.x+=view.position.x;witness.z+=view.position.z;
    witness.y+=(pan.userData.anchorHeight()-view.position.y)*original.attributes.panoramaLift.getX(k);
    witness.applyMatrix4(vp);
    assert(witness.z>1||witness.z<(space===T.WebGLCoordinateSystem?-1:0)||Math.abs(witness.x)>1||Math.abs(witness.y)>1,'all visible terrain vertices retained');
   }
  });
  assert.equal(original.drawRange.count,Infinity);
 }
}
const cache=sceneCache(),convert=async()=>photographicScene(world,new T.Texture(),new AbortController().signal,()=>{},{cache,instances:true});
const one=await convert(),mesh=one.scene.children[0],geometry=mesh.geometry;
pan.position.x=25;pan.userData.anchor(20);
assert.equal(pan.geometry===original,true,'height is unchanged');
const two=await convert(),m=two.scene.children[0];assert.equal(m.geometry===geometry,true,'cached horizon triangles');
two.scene.updateMatrixWorld();assert.equal(m.matrixWorld.elements[12],25);
pan.userData.anchor(30);assert.notEqual(pan.geometry,original);
one.dispose();two.dispose();cache.dispose();
console.log('Passed blade bounds, temporary horizon range and panorama reuse after a horizontal move.');

const fs=await import('node:fs'),post=fs.readFileSync('lib/house-model/post-gpu.ts','utf8');
assert(post.includes('kept?settled[1]')&&post.includes('streaks.raw.value=from.texture;renderer.setRenderTarget(settled[0])'),'recycle expired history for blur and trace');
assert(post.includes('gpu.tsl.outputStruct(')&&post.includes('limits?.quad'),'share moving neighbourhood bounds');
assert(post.includes('If(len.greaterThanEqual(.0008)')&&post.includes('If(on.and(touch.amount.greaterThan(0))'),'bypass zero shutter and unlit contact searches');

// Exercise the actual WebGL passes without a browser. The final colour
// pass reads the average directly, including after a motion-scale resize.
await build({entryPoints:['lib/house-model/post.ts'],outdir:'tmp/extreme-visibility',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {createPost}=await import('../tmp/extreme-visibility/post.mjs');
const chain=createPost({getPixelRatio:()=>2},scene,eye,{samples:4,ao:true,bloom:false});
const pass=new Map(chain.passes),average=pass.get('accumulate'),ao=pass.get('ao');
let draws=0,into;
const renderer={setRenderTarget:t=>{into=t;},render:()=>draws++};
chain.setSize(321,223,1.5);
assert.equal(chain.composer.readBuffer.width,321*1.5);
for(let i=0;i<3;i++){
 const before=draws;
 average.render(renderer,chain.composer.writeBuffer,chain.composer.readBuffer);
 assert.equal(draws-before,1,'only one draw to average the frame');
 chain.composer.swapBuffers();
 assert.equal(chain.composer.readBuffer,average.settled);
 assert.equal(into,average.settled);
 chain.composer.readBuffer=chain.composer.renderTarget2;chain.composer.writeBuffer=chain.composer.renderTarget1;
}
assert.equal(ao.gtaoRenderTarget.texture.format,T.RedFormat);
assert.equal(ao.pdRenderTarget.texture.format,T.RedFormat);
assert(ao.pdMaterial.fragmentShader.includes('sampleTexel.rrr')&&ao.blendMaterial.fragmentShader.includes('texel.rrr'));
// The scene keeps the preset's samples while it moves and for the first frames of a rest. The average smooths edges by
// itself after that, and the multisampled copy is given back.
{
 const drawnWith=[],freed=[];let scene=chain.composer.readBuffer;scene.addEventListener('dispose',()=>freed.push(scene.samples));
 chain.composer.render=()=>{assert.equal(chain.composer.readBuffer,scene);drawnWith.push(scene.samples);average.frames++;};
 average.frames=0;
 for(let i=0;i<6;i++)chain.render(true,1);chain.render(false,1);chain.render(true,1);
 assert.deepEqual(drawnWith,[4,4,4,0,0,0,4,4]);assert.deepEqual(freed,[0,4],'allocated anew only where the samples change');
 chain.reset();drawnWith.length=0;for(let i=0;i<3;i++){chain.render(true,1);chain.reset();}
 assert.deepEqual(drawnWith,[4,4,4],'a resting view that changes with every frame, by firelight, keeps its smooth edges');
}
chain.dispose();
console.log('Passed WebGL single-draw accumulation, pixel ratio and single-channel occlusion, and samples only while they are needed.');
{
 const blocker=box(8,8,.4,0,0,4),car=box(2,1,2,0,0,0);
 const view=overview([blocker,car]);view.focus([car]);
 eye.position.set(0,0,12);eye.lookAt(0,0,0);
 view.draw(eye,()=>{
  assert(!car.visible);
  assert(view.blocked(car.geometry.boundingBox));
  const {data,width,height}=view.pyramid();
  assert.equal(data.length,width*height*1.25);
  for(let j=0;j<height;j+=2)for(let i=0;i<width;i+=2){
   const a=j*width+i;
   assert.equal(data[width*height+a/4+i/4],Math.max(data[a],data[a+1],data[a+width],data[a+width+1]));
  }
 });
 blocker.visible=false;
 view.draw(eye,()=>{assert(car.visible);assert(!view.blocked(car.geometry.boundingBox));});
}
