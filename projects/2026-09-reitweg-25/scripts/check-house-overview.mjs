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
