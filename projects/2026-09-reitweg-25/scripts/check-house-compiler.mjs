import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createHash} from 'node:crypto';
await build({entryPoints:['build/compile-house.ts'],outdir:'tmp/compiled-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {sample,batchStatic,compilePlan}=await import('../tmp/compiled-check/compile-house.mjs');
function digest(result){
 const hash=createHash('sha256');
 for(const mesh of result.meshes){
  const g=mesh.geometry;
  hash.update(JSON.stringify([mesh.name,mesh.parent.name,mesh.userData,mesh.matrix.elements,mesh.material.name]));
  for(const [k,a] of Object.entries(g.attributes))hash.update(k).update(a.array);
  if(g.index)hash.update(g.index.array);
 }
 return hash.digest('hex');
}
for(const quality of ['model','balanced','detailed','extreme']){
 const raw=sample(quality),plan=JSON.parse(JSON.stringify(compilePlan(raw)));
 const base=batchStatic(raw),goal=digest(base);
 const fast=sample(quality);let calls=0;
 const next=batchStatic({...fast,apply:s=>{calls++;return fast.apply(s);}},plan);
 assert(next.compiled);assert(next.streamed>100);assert(calls<=6);assert.equal(digest(next),goal);
 for(let i=0;i<fast.states;i++){
  base.sync(i);next.sync(i);
  assert.deepEqual(base.meshes.map(m=>m.visible),next.meshes.map(m=>m.visible));
 }
 if(quality==='model'){
  const other=sample(quality);
  other.root.getObjectByName('wine-cellar').name='other-room';
  assert.equal(batchStatic(other,plan).compiled,false,'different hierarchy falls back to enumeration');
  const variable=sample(quality);
  const bottles=variable.root.getObjectByName('wine-bottles');
  bottles.geometry=variable.root.getObjectByName('wine-labels').geometry;
  assert(batchStatic(variable,plan).compiled,'runtime geometry can change without changing visibility');
 }
 console.log(quality,fast.states,'states,',calls,'runtime applications,',next.streamed,'parts streamed,',JSON.stringify(plan).length,'bytes,',goal);
}
