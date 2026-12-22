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
// Glass seen from a room, and the pool's caustics in the traced image's colour pass, build as nodes too.
{const glass=new T.MeshPhysicalMaterial({transparent:true,opacity:.38,roughness:.14}),liner=new T.MeshStandardMaterial();liner.userData.caustics=true;
 for(const m of [glass,liner])finishSurfaces(new T.Mesh(new T.BoxGeometry(),m),sets,{value:0},true,true);
 assert(glass.opacityNode&&typeof glass.setupLightingModel==='function','a pane changes the light it reflects');assert(liner.colorNode);}
const tufts=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),3);
tufts.name='meadow-grass';tufts.geometry.setAttribute('plantNumber',new T.InstancedBufferAttribute(new Float32Array(3),1));
const wind=atmosphere(tufts);assert(tufts.material.positionNode);wind.dispose();
console.log('Passed: actual three/tsl surface and wind node composition, board spacing and aspect.');
// Dry tile weathering should disappear in the overview, without fading rain or the scan.
drawWithNodes(undefined);
const roof=new T.MeshStandardMaterial({color:'#3d3e40'});
roof.userData.photo='roof';
finishSurfaces(new T.Mesh(new T.BoxGeometry(),roof),sets,{value:0},true,true);
const shader={uniforms:{},vertexShader:T.ShaderLib.physical.vertexShader,fragmentShader:T.ShaderLib.physical.fragmentShader};
roof.onBeforeCompile(shader,null);
const {WEATHER,RELIEF}=await import('../tmp/node-surfaces/surface-materials.mjs');
assert(WEATHER.lichen>0&&WEATHER.lichen<=.05);
assert(shader.fragmentShader.includes('float wear=1.0-smoothstep('+RELIEF.near.toFixed(3)+','+RELIEF.far.toFixed(3)));
assert(shader.fragmentShader.includes('surfaceAlbedo*=1.0+vec3(')&&shader.fragmentShader.includes('surfaceAlbedo*=1.0-0.22*uWet'));
console.log('Passed: roof wear is a bounded relative tint, only close up. Rain remains active.');
