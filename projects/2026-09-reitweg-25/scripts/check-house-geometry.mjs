import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
const modules=['build-model','renovation-data','static-batch'];
await build({entryPoints:modules.map(n=>'lib/house-model/'+n+'.ts'),outdir:'tmp/geometry-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const [{buildHouseModel},{renovationState},{batchStatic}]=await Promise.all(modules.map(n=>import('../tmp/geometry-check/'+n+'.mjs')));
for(const realistic of [false,true]){
 const model=buildHouseModel(realistic),root=model.root;
 for(const skylights of [false,true]){
  model.setLevel('exterior');model.setRenovations({...renovationState(),skylights});root.updateMatrixWorld(true);
  for(const tag of ['main-roof','guest-roof']){
   const items=[];
   root.getObjectByName(tag).traverseVisible(o=>{if(o.isMesh)items.push(o)});
   const panes=items.filter(o=>o.material.transparent&&Math.abs(new T.Vector3(0,1,0).transformDirection(o.matrixWorld).y)<.99);
   assert.equal(panes.length,tag==='main-roof'?18:skylights?7:3);
   for(const pane of panes){
    const n=new T.Vector3(0,1,0).transformDirection(pane.matrixWorld),at=pane.getWorldPosition(new T.Vector3());
    const hit=new T.Raycaster(at.addScaledVector(n,.4),n.negate(),0,.7).intersectObjects(items,false)[0];
    assert(hit?.object===pane,`${tag} glass hidden behind ${hit?.object.name}`);
   }
  }
 }
 if(realistic){
  // IMG_1403.jpg at 1280 × 960. Pinhole fit to the north ridge/eave and the east
  // door jambs. Ten hand-picked roof-window centres are independent validation points.
  const eye=new T.Vector3(19.95062,1.71711,10.71760),rotation=new T.Vector3(.0474415,.3932257,-.0431993);
  const length=rotation.length(),axis=rotation.normalize();
  const image=[[1140,417],[1033,406],[942,399],[944,326],[812,351],[747,345],[683,340],[629,369],[551,361],[459,350]];
  const errors=[];
  root.getObjectByName('main-roof').traverseVisible(o=>{
   if(o.name!=='open-roof-window'||o.position.x<0)return;
   const v=o.getWorldPosition(new T.Vector3()).sub(eye);
   v.set(-v.z,-v.y,-v.x).applyAxisAngle(axis,-length);
   const [x,y]=image[errors.length];
   errors.push(Math.hypot(640+947.344*v.x/v.z-x,480+947.344*v.y/v.z-y));
  });
  const rms=Math.sqrt(errors.reduce((s,x)=>s+x*x,0)/errors.length);
  console.log('East roof reference residual (px)',rms.toFixed(1),'RMS,',Math.max(...errors).toFixed(1),'maximum');
  assert.equal(errors.length,10);assert(rms<17&&Math.max(...errors)<28);
 }
 const crown=root.getObjectByName(realistic?'tree-leaves':'tree-crown').geometry;
 assert(crown.index,'indexed crown');
 if(realistic)assert.deepEqual([...crown.index.array.slice(0,12)],[0,1,2,1,3,2,0,2,4,2,3,4]);
 // The browser creates the shelf glow with CanvasTexture. Stand in for it in Node.
 const glow=new T.Texture();
 root.getObjectByName('wine-racks').traverse(o=>{if(o.isMesh&&o.material.emissiveIntensity===2.2)o.material.emissiveMap=glow;});
 const {meshes}=batchStatic({root,states:model.stateCount,apply:model.applyState,rendered:model.rendered,externalRoots:[model.trees,...model.toggled]});
 const shelves=meshes.filter(m=>m.material.emissiveMap===glow);
 assert(shelves.length&&shelves.every(m=>m.geometry.attributes.uv?.array.includes(1)),'shelf emissive gradient keeps UVs');
 if(realistic){
  const timber=meshes.filter(b=>b.material.userData.photo==='oak');
  assert(timber.length&&timber.every(b=>b.geometry.hasAttribute('grainTurn')));
  assert(timber.some(b=>b.geometry.attributes.grainTurn.array.includes(1)),'grain follows horizontal treads');
  assert(timber.some(b=>b.geometry.attributes.grainTurn.array.includes(0)),'uprights keep vertical grain');
 }
 let stored=0,expanded=0;
 for(const {geometry:g} of meshes){
  const bytes=Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0);
  stored+=bytes+(g.index?.array.byteLength??0);
  expanded+=bytes*(g.index?.count??g.attributes.position.count)/g.attributes.position.count;
 }
 assert(stored<expanded*.6,'at least 40% smaller static geometry');
 console.log(realistic?'Realistic':'Model','skylights and crowns passed, static geometry MiB', (stored/1048576).toFixed(2),'from',(expanded/1048576).toFixed(2));
 model.dispose();
}
