import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/meadow-view.ts'],outfile:'tmp/meadow.mjs',bundle:true,platform:'node',format:'esm',packages:'external'});
const {meadowView}=await import('../tmp/meadow.mjs');
const scene=new T.Scene(),eye=new T.OrthographicCamera(-2,2,2,-2,.1,100);
const source=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),4);
source.name='meadow-grass';scene.add(source);
for(const [i,x] of [40,1,50,2.59].entries()){
 source.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,-10));source.setColorAt(i,new T.Color(i,0,0));
}
const view=meadowView(scene,true),all=source.instanceMatrix.array.slice();
let version;
for(let i=0;i<2;i++)view.draw(eye,()=>{
 const mesh=scene.children.find(o=>o.visible);
 assert.equal(mesh.count,2);assert.deepEqual([...mesh.geometry.attributes.plantNumber.array.slice(0,2)],[1,3]);
 assert.equal(mesh.instanceColor.getX(1),3);
 if(i)assert.equal(mesh.instanceMatrix.version,version);version=mesh.instanceMatrix.version;
});
source.setMatrixAt(1,new T.Matrix4().makeScale(0,0,0));source.instanceMatrix.needsUpdate=true;
view.draw(eye,()=>assert.equal(scene.children.find(o=>o.visible).count,1));
eye.position.x=-30;
assert.throws(()=>view.draw(eye,()=>{assert(!scene.children.some(o=>o.visible));throw Error('cancel');}),/cancel/);
assert(source.visible);assert.equal(source.count,4);assert.deepEqual(source.instanceMatrix.array.slice(32),all.slice(32));
view.dispose();console.log('Passed: padded meadow bounds, stable GPU wind IDs, colours and ordering, hidden beds, no extra upload, canonical scene restored.');
{
 const root=new T.Scene(),camera=new T.OrthographicCamera(-3,3,3,-3,.1,100);
 for(const gpu of [true,false]){
  const plants=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),4);plants.name='entrance-arching-ornamental-grasses';plants.castShadow=true;
  for(const [i,x] of [-2,2,25,27].entries())plants.setMatrixAt(i,new T.Matrix4().makeTranslation(x,0,-5));
  root.add(plants);const pass=meadowView(root,gpu,true);
  pass.draw(camera,()=>assert.equal(plants.visible,true));
  pass.draw(camera,()=>{
   assert(!plants.visible);const shown=root.children.find(m=>m.visible);
   assert.equal(shown.count,1);
   if(gpu)assert.equal(shown.geometry.attributes.plantNumber.getX(0),1);
  },box=>box.max.x<0);
  assert(plants.visible&&plants.count===4);pass.dispose();root.remove(plants);
 }
}
