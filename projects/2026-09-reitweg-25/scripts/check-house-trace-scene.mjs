import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
// The scene handed to the resting path tracer (photographic-scene.ts) is prepared on the page's thread, so it must
// never hold that thread long enough to delay a click; it carries its own tangents, so neither tracer computes them on
// that thread; and for the WebGPU tracer instanced trees and planting stay instanced, so each archetype is converted,
// indexed and given a ray-tracing tree once rather than once per tree.
await build({entryPoints:['lib/house-model/build-model.ts','lib/house-model/landscape-context.ts','lib/house-model/foliage.ts','lib/house-model/photographic-scene.ts','lib/house-model/surface-materials.ts'],outdir:'tmp/trace-scene-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const load=name=>import(`../tmp/trace-scene-check/${name}.mjs`);
const [{buildHouseModel},{landscapeContext},{foliageMaterials,finishFoliage},{photographicScene,standardMaps,LEAF},{finishSurfaces}]=await Promise.all(['build-model','landscape-context','foliage','photographic-scene','surface-materials'].map(load));
// Texture sets as a browser would have them: a small grey image read back through a canvas.
globalThis.ImageData??=class ImageData{};
globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({drawImage(){},fillRect(){},translate(){},rotate(){},scale(){},createLinearGradient(){return {addColorStop(){}};},getImageData:(x,y,w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4).fill(128)})})})};
const texture=()=>new T.Texture({width:4,height:4}),set={color:texture(),normal:texture()};
const textures={size:512,get:()=>set,water:texture(),ready:Promise.resolve(),dispose(){}};
// A texture set is converted on the page's thread, so quickly: a 2048 px set took 60 to 140 ms a set there (M3 Max,
// an array made per pixel per map) and now takes a fraction of that. Here: 1024 px, the best of three, with the
// roughness from the colour's alpha and the normal's third part worked out from its first two.
{const side=1024,image={width:side,height:side},was=globalThis.document,data=new Uint8ClampedArray(side*side*4).map((_,i)=>[100,120,30,40][i%4]);
 globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},fillRect(){},translate(){},rotate(){},scale(){},createLinearGradient(){return {addColorStop(){}};},getImageData:()=>({width:side,height:side,data})})})};
 let best=Infinity,maps;for(let i=0;i<3;i++){const t=performance.now();maps=standardMaps(new T.Texture(image),new T.Texture(image));best=Math.min(best,performance.now()-t);}
 globalThis.document=was;const at=4*777,part=m=>[...m.image.data.slice(at,at+4)],k=127.5/Math.hypot(1,100/127.5-1,120/127.5-1);
 assert.deepEqual([part(maps.map),part(maps.roughness),part(maps.normal)],[[100,120,30,255],[40,40,40,255],[...[100/127.5-1,120/127.5-1,1].map(v=>Math.round(v*k+127.5)),255]],'colour, roughness and live unit-slope normal');
 assert(best<40,`a 1024 px texture set converts in under 40 ms (${best.toFixed(0)} ms)`);}
const foliage=foliageMaterials('leaves'),setting=landscapeContext({foliage,density:1});
// Sunlight passes through leaves in the traced scene as in the live view: each leaf material becomes a thin-walled
// transmissive one, passing a share LEAF.transmission of the light it scatters, tinted by its colour, with the colour
// raised so that it reflects as before.
{const leafScene=new T.Scene(),leaf=new T.Mesh(new T.PlaneGeometry(1,1),foliage.leaves);leafScene.add(leaf);
 const traced=await photographicScene(leafScene,new T.Texture(),new AbortController().signal,()=>{});let m;traced.scene.traverse(o=>{if(o.isMesh)m=o.material;});
 assert(m?.isMeshPhysicalMaterial&&m.transmission===LEAF.transmission&&LEAF.transmission>=.3&&LEAF.transmission<=.5,'leaves pass light in the trace');
 assert(m.thickness===0&&m.attenuationDistance===Infinity,'as thin walls');
 const lift=1/(1-LEAF.transmission);assert(['r','g','b'].every(c=>Math.abs(m.color[c]-foliage.leaves.color[c]*lift)<1e-6),'reflecting as before');
 assert(m.alphaTest===foliage.leaves.alphaTest&&m.side===foliage.leaves.side&&m.vertexColors,'with their cut-outs, both faces and colours');
 traced.dispose();}
// A material's own data is not copied with it: three copies it by writing it out as text, which for a material that
// holds its textures there (the weathered surfaces) encoded every image as a data URL, 60 to 130 ms each on the page's
// thread (M3 Max), a second of stutter whenever a trace took its scene.
{const one=new T.Scene(),m=new T.MeshStandardMaterial();let written=0;m.userData.held={toJSON(){written++;return {};}};one.add(new T.Mesh(new T.PlaneGeometry(1,1),m));
 const traced=await photographicScene(one,new T.Texture(),new AbortController().signal,()=>{});
 assert(written===0&&m.userData.held,'a material is copied without writing out what it holds');traced.dispose();}
const model=buildHouseModel(true,setting.group,foliage);model.setLevel('exterior');
finishSurfaces(model.root,textures,{value:0});finishFoliage(model.root,set,set);
const source=new T.Scene();source.add(model.root);
const options={maxDistance:120,origin:new T.Vector3(-5,0,8)};

/** Converts, timing the longest stretch the event loop could not run. */
async function convert(extra={}){
 let longest=0,last=performance.now();const tick=setInterval(()=>{const now=performance.now();longest=Math.max(longest,now-last);last=now;},1);
 const started=performance.now(),local=await photographicScene(source,new T.Texture(),new AbortController().signal,()=>{},{...options,...extra});
 const total=performance.now()-started;clearInterval(tick);
 let traced=0,unique=0;const seen=new Set(),meshes=[];
 local.scene.traverse(o=>{if(!o.isMesh)return;meshes.push(o);const n=o.geometry.attributes.position.count/3;traced+=n*(o.isInstancedMesh?o.count:1);if(!seen.has(o.geometry)){seen.add(o.geometry);unique+=n;}});
 return {local,longest,total,traced,unique,meshes};
}
const flat=await convert(),kept=await convert({instances:true});
// The checks run with the clock of whatever machine runs them, perhaps busy with other work; 100 ms is about where a
// delay starts to be noticed.
assert(flat.longest<100,`conversion holds the thread for ${flat.longest.toFixed(0)} ms at a stretch`);
assert(kept.longest<100,`instanced conversion holds the thread for ${kept.longest.toFixed(0)} ms at a stretch`);

// Tangents: unit length, square to the normal, w = ±1, and along the texture's u direction on projected surfaces.
let checked=0;
for(const mesh of flat.meshes){
 const g=mesh.geometry,t=g.attributes.tangent,p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
 assert(t&&t.itemSize===4,`${mesh.name||'a mesh'} carries tangents`);
 // Projected surfaces are the ones given a roughness map from their texture set.
 const projected=!!mesh.material.roughnessMap;
 for(let f=0;f<Math.min(p.count/3,40);f++){
  const i=f*3,tan=new T.Vector3().fromBufferAttribute(t,i),w=t.getW(i);
  if(tan.lengthSq()===0)continue;
  assert(Math.abs(tan.length()-1)<1e-3&&Math.abs(Math.abs(w)-1)<1e-6,`${mesh.name} tangent is unit with w ±1`);
  assert(Math.abs(tan.dot(new T.Vector3().fromBufferAttribute(n,i)))<1e-2,`${mesh.name} tangent is square to the normal`);
  if(!projected||!uv)continue;
  const [a,b,c]=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(p,i+k)),[ua,ub,uc]=[0,1,2].map(k=>new T.Vector2().fromBufferAttribute(uv,i+k));
  const e1=b.clone().sub(a),e2=c.clone().sub(a),d1=ub.clone().sub(ua),d2=uc.clone().sub(ua),r=d1.x*d2.y-d2.x*d1.y;if(Math.abs(r)<1e-9)continue;
  // On a face square to its projection axis (walls, floors), the texture's u runs exactly along the tangent.
  const face=e1.clone().cross(e2).normalize();if(Math.max(Math.abs(face.x),Math.abs(face.y),Math.abs(face.z))<.999)continue;
  // Measured in the plane square to the vertex normal, as the tangent is (smooth-shaded faces).
  const normal=new T.Vector3().fromBufferAttribute(n,i),dPdu=e1.clone().multiplyScalar(d2.y).addScaledVector(e2,-d1.y).divideScalar(r);
  dPdu.addScaledVector(normal,-normal.dot(dPdu)).normalize();
  assert(tan.dot(dPdu)>.99,`${mesh.name} tangent follows the texture`);checked++;
 }
}
assert(checked>100,'projected surfaces were checked');

// Instanced: the same triangles traced, a fraction of them converted.
assert(kept.meshes.some(o=>o.isInstancedMesh&&o.name==='tree-leaves'),'modelled leaves stay instanced');
assert.equal(kept.traced,flat.traced,'instancing traces the same triangles');
assert(kept.unique<flat.unique*.25,`instanced conversion keeps ${(kept.unique/1e6).toFixed(2)} M of ${(flat.unique/1e6).toFixed(2)} M triangles`);
for(const o of kept.meshes)if(o.isInstancedMesh){const m=new T.Matrix4();for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);assert(Math.abs(m.determinant())>1e-12,'no collapsed instances');}}
flat.local.dispose();kept.local.dispose();
// Kept between rebuilds (sceneCache): converting the same scene again reuses every mesh; a hidden mesh is let go; moved
// instances are converted again; nothing else is.
const {sceneCache}=await load('photographic-scene'),cache=sceneCache(),opts={...options,instances:true,cache};
const first=await photographicScene(source,new T.Texture(),new AbortController().signal,()=>{},opts),firstMeshes=[];first.scene.traverse(o=>{if(o.isMesh)firstMeshes.push(o);});
const t0=performance.now(),again=await photographicScene(source,new T.Texture(),new AbortController().signal,()=>{},opts),secondMs=performance.now()-t0,againMeshes=[];again.scene.traverse(o=>{if(o.isMesh)againMeshes.push(o);});
assert.equal(againMeshes.length,firstMeshes.length,'the same meshes');assert(againMeshes.every(m=>firstMeshes.includes(m)),'every mesh reused');
let hidden;source.traverse(o=>{if(!hidden&&o.isMesh&&!o.isInstancedMesh&&o.visible&&o.geometry.attributes.position.count>100)hidden=o;});hidden.visible=false;
let grass;source.traverse(o=>{if(!grass&&o.isInstancedMesh&&o.userData.instances===undefined&&o.count>100)grass=o;});
const m4=new T.Matrix4();grass.getMatrixAt(0,m4);m4.elements[12]+=.5;grass.setMatrixAt(0,m4);grass.instanceMatrix.needsUpdate=true;
const third=await photographicScene(source,new T.Texture(),new AbortController().signal,()=>{},opts),thirdMeshes=[];third.scene.traverse(o=>{if(o.isMesh)thirdMeshes.push(o);});
const fresh=thirdMeshes.filter(m=>!firstMeshes.includes(m));
assert.equal(thirdMeshes.length,firstMeshes.length-1,'the hidden mesh is let go');assert.equal(fresh.length,1,`only the moved instances are converted again (${fresh.map(m=>m.name).join(', ')})`);assert.equal(fresh[0].name,grass.name);
hidden.visible=true;first.dispose();again.dispose();third.dispose();cache.dispose();
// Weathered and relief surfaces (Extreme) keep their textures in the traced scene as plain ones do.
{const mapped=meshes=>new Set(meshes.flatMap(o=>[o.material].flat()).filter(m=>m.map)).size,plain=mapped(flat.meshes);
 const worn=buildHouseModel(true,landscapeContext({foliage,density:1}).group,foliage);worn.setLevel('exterior');finishSurfaces(worn.root,textures,{value:0},true,true);
 const scene=new T.Scene();scene.add(worn.root);const local=await photographicScene(scene,new T.Texture(),new AbortController().signal,()=>{},options),meshes=[];
 local.scene.traverse(o=>{if(o.isMesh)meshes.push(o);});
 assert(plain>3&&mapped(meshes)===plain,`weathered surfaces keep their textures in the trace (${mapped(meshes)} of ${plain})`);local.dispose();}
console.log(`Passed: ${(flat.traced/1e6).toFixed(2)} M traced triangles; a kept conversion reuses every mesh (${secondMs.toFixed(0)} ms) and converts only what changed; longest hold ${flat.longest.toFixed(0)} ms (${(flat.total/1000).toFixed(1)} s in all), instanced ${kept.longest.toFixed(0)} ms (${(kept.total/1000).toFixed(1)} s) converting ${(kept.unique/1e6).toFixed(2)} M; tangents unit, square to normals, along the texture on ${checked} projected faces.`);
