// Compose the real WebGPU nodes before any adapter is acquired. This catches control-flow
// nodes built outside a shader function and differences in three's exported node API.
import assert from 'node:assert/strict';
import * as T from 'three';
import * as tsl from 'three/tsl';
import {PhysicalLightingModel} from 'three/webgpu';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/shader-features.ts','lib/house-model/surface-materials.ts','lib/house-model/atmosphere.ts'],outdir:'tmp/node-surfaces',bundle:true,splitting:true,platform:'node',format:'esm',outExtension:{'.js':'.mjs'},packages:'external'});
const {drawWithNodes}=await import('../tmp/node-surfaces/shader-features.mjs');
const {finishSurfaces}=await import('../tmp/node-surfaces/surface-materials.mjs');
const {atmosphere}=await import('../tmp/node-surfaces/atmosphere.mjs');
drawWithNodes({...tsl,PhysicalLightingModel});
const sets={scanned:true,get:name=>({color:new T.Texture(),normal:new T.Texture(),metres:name==='cladding'?1.57:1.5})};
for(const surface of ['roof','lawn','stone','deck','cladding','oak']){
 const material=new T.MeshStandardMaterial(),mesh=new T.Mesh(new T.BoxGeometry(),material);
 material.userData.photo=surface;
 finishSurfaces(mesh,sets,{value:0},true,true);
 assert(material.roughnessNode&&material.normalNode&&material.colorNode&&material.aoNode,surface);
 const width=material.userData.surfaceUniforms.uSurfaceMetres.value;
 if(surface==='cladding')assert.deepEqual(width.toArray(),[2.1,1.57]);
}
const tufts=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),3);
tufts.name='meadow-grass';tufts.geometry.setAttribute('plantNumber',new T.InstancedBufferAttribute(new Float32Array(3),1));
const wind=atmosphere(tufts);assert(tufts.material.positionNode);wind.dispose();
console.log('Passed: actual three/tsl surface and wind node composition, board spacing and aspect.');
