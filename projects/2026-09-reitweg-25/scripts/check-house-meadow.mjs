import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/meadow.ts','lib/house-model/site-data.ts'],outdir:'tmp/meadow-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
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
// The tall meadow (meadow.ts), as in the owner's June photographs: thick enough to hide the ground, waist to knee high,
// gold over green, mown round, with small flowers in summer only.
{
 const {buildMeadow,meadowDepth,meadowYear,MEADOW,IN_FLOWER}=await import('../tmp/meadow-check/meadow.mjs'),{plotOutline}=await import('../tmp/meadow-check/site-data.mjs');
 const field=buildMeadow(true),find=name=>field.group.children.filter(o=>o.name===name),[tufts]=find('meadow-grass'),flowers=find('meadow-flowers'),m=new T.Matrix4(),p=new T.Vector3();
 let area=0;for(let x=10;x<56;x+=.25)for(let z=-14;z<34;z+=.25)if(meadowDepth(x,z)>0)area+=.0625;
 assert(tufts.count/area>14&&tufts.count/area<18,`${(tufts.count/area).toFixed(1)} tufts a square metre`);
 const triangles=[tufts,...flowers].reduce((n,o)=>n+o.count*o.geometry.index.count/3,0);assert(triangles<1050000,`${triangles} triangles`);
 const toHedge=(x,z)=>Math.min(...[0,1,2].map(i=>{const [ax,az]=plotOutline[i],[bx,bz]=plotOutline[i+1];return ((bx-ax)*(z-az)-(bz-az)*(x-ax))/Math.hypot(bx-ax,bz-az);}));
 for(let i=0;i<tufts.count;i++){tufts.getMatrixAt(i,m);p.setFromMatrixPosition(m);assert(toHedge(p.x,p.z)>=(p.z<8?MEADOW.hedge:MEADOW.close)-1e-6||p.z<8&&p.x>49&&toHedge(p.x,p.z)>=MEADOW.close-1e-6,'clear of the hedges, and a mown strip along them north of the path');const h=m.getMaxScaleOnAxis();assert(h<2);}
 // One mown path, and no other, between two sections (aerial photograph): from the lawn by the pine to the east hedge.
 {const runs=x=>{const bare=[];let was=true;for(let z=-9;z<27;z+=.1){const mown=meadowDepth(x,z)<=0;if(mown&&!was)bare.push([z,z]);if(mown&&bare.length)bare.at(-1)[1]=z;was=mown;}return bare;};
  for(const x of [25,28,31,34,37,47.5]){const paths=runs(x);assert.equal(paths.length,1,`one path across x = ${x}`);const wide=paths[0][1]-paths[0][0];assert(wide>1.2&&wide<5,`${wide.toFixed(1)} m of path at x = ${x}`);}
  for(const [x,z] of [[21.1,6.4],[14,5]])assert(meadowDepth(x,z)<=0,'the pine stands in mown lawn');
  // From it a narrower one branches to the deck, with tall grass on both sides.
  for(const [x,z] of [[41.6,10],[42,12.2],[43.7,15.4],[45.1,18],[44.9,19.6]])assert(meadowDepth(x,z)<-.5,`a mown path to the deck at ${x},${z}`);
  for(const [x,z] of [[40,12.5],[44,12],[41.5,15.5],[46.6,16.5],[47,20]])assert(meadowDepth(x,z)>0,`tall grass beside it at ${x},${z}`);}
 // By the swing set the grass stands on every side, as photographed.
 for(const [x,z] of [[44.4,-3.3],[47.5,-4.5],[41,-4],[45,1]])assert(meadowDepth(x,z)>.3,`tall grass by the swing set at ${x},${z}`);
 const mean=day=>{field.season(day);const c=tufts.instanceColor.array;let r=0,g=0;for(let i=0;i<tufts.count;i++){r+=c[i*3];g+=c[i*3+1];}return r/g;};
 assert(mean(118)<mean(172)&&mean(172)<mean(290)&&mean(290)<mean(15),'fresh green in spring, golden by summer, tawny in autumn, bleached in winter');
 field.season(172);assert(flowers.every(f=>f.visible&&f.count>100));assert(field.group.scale.y>.95);field.season(15);assert(flowers.every(f=>!f.visible),'no flowers in January');field.season(118);assert(field.group.scale.y<.6,'half grown in April');
 assert(meadowYear(1).every((v,i)=>Math.abs(v-meadowYear(366)[i])<1e-9),'the year closes');assert(IN_FLOWER[0]>100&&IN_FLOWER[1]<280);
 assert([tufts,...flowers].every(o=>o.material.userData.photo==='foliage'),'grass is a plant, not pale plaster');
 const full=tufts.count;field.thin(.5);assert.equal(tufts.count,Math.round(full/2));
 console.log(`Passed: ${full} tufts over ${area.toFixed(0)} m² of meadow (${(triangles/1000).toFixed(0)}k triangles), mown round, golden or green by the season, in flower from May to September.`);
}
