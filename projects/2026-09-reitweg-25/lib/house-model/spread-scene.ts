import type * as T from 'three';
import {StorageBufferAttribute,StructTypeNode} from 'three/webgpu';
import {storage} from 'three/tsl';
import {MeshBVH,SAH} from 'three-mesh-bvh';
import {BVHComputeData} from 'three-mesh-bvh/webgpu';
import {PathtracerBVHComputeData} from 'three-gpu-pathtracer/src/webgpu/nodes/PathtracerBVHComputeData.js';
import {setCommonAttributes} from 'three-gpu-pathtracer/src/core/utils/GeometryPreparationUtils.js';

/**
 * `WebGPUPathTracer.setScene` in the library's own steps and order, with `pause` awaited between them: on the page's
 * thread the one call held the view about 0.9 s (M3 Max, 2.5 M vertices). It repeats the bodies of `setScene` and of
 * `PathtracerBVHComputeData.update`; scripts/check-house-spread-scene.mjs fails when the library changes either.
 * Resolves false, with nothing set, when `cancelled` turns true on the way.
 */
// A struct's length is worked out from its members at every call, twice for each transform and material written
// (a sixth of the whole); while the scene is taken, each struct's is worked out once.
const lengths=new WeakMap<object,number>();
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function setSceneSpread(t:any,scene:T.Scene,camera:T.Camera,pause:()=>Promise<void>,cancelled:()=>boolean=()=>false):Promise<boolean>{
 let skinned=false;scene.traverse(o=>{skinned||=!!(o as T.SkinnedMesh).isSkinnedMesh;});if(skinned){t.setScene(scene,camera);return true;}
 scene.updateMatrixWorld(true);camera.updateMatrixWorld();
 scene.traverse(o=>{
  const g=(o as T.Mesh).geometry as T.BufferGeometry|undefined;
  if(t.generateMissingAttributes&&g?.isBufferGeometry)setCommonAttributes(g,t.commonAttributes);
  if((o as T.Mesh).isMesh&&g&&!g.boundsTree)g.boundsTree=new MeshBVH(g,{strategy:SAH,targetLeafSize:5});
 });
 await pause();if(cancelled())return false;
 const d=new PathtracerBVHComputeData(scene),{structs}=d;
 const own=StructTypeNode.prototype.getLength;StructTypeNode.prototype.getLength=function(this:StructTypeNode){let length=lengths.get(this);if(length===undefined)lengths.set(this,length=own.call(this));return length;};
 try{
 d.storage.materials=(storage as unknown as (value:unknown,type:unknown)=>{toReadOnly():{setName(name:string):unknown}})(new StorageBufferAttribute(new Uint8Array(),structs.material.getLength()),structs.material).toReadOnly().setName('bvh_materials');
 d.updateUvAttributesFromScene();
 (BVHComputeData.prototype.update as ()=>void).call(d);
 await pause();
 d.updateUvSampleFunction();d.updateColorSampleFn();d.updateMaterials();d.bvhMap.clear();d.useTransparencyRaycastFn();
 }finally{StructTypeNode.prototype.getLength=own;}
 await pause();
 d.textureAtlas.setTextures(t._renderer,d.textures);
 await pause();
 if(cancelled()){d.dispose();d.textureAtlas.dispose();return false;}
 if(t._bvhData){t._bvhData.dispose();t._bvhData.textureAtlas.dispose();}
 t.scene=scene;t._bvhData=d;t._pathTracer.setBVHData(d);t.setCamera(camera);t.updateEnvironment();t.updateLights();
 t._denoiser?.setScene(scene,camera);
 return true;
}
