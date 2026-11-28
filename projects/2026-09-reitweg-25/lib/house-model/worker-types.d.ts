declare module 'three-mesh-bvh/src/workers/GenerateMeshBVHWorker.js' {
 import type {BufferGeometry} from 'three';
 import type {MeshBVH,MeshBVHOptions} from 'three-mesh-bvh';
 export class GenerateMeshBVHWorker {generate(geometry:BufferGeometry,options?:MeshBVHOptions):Promise<MeshBVH>;dispose():void;}
}
declare module 'three-gpu-pathtracer/src/webgpu/nodes/PathtracerBVHComputeData.js' {
 // Only what spread-scene.ts calls.
 export class PathtracerBVHComputeData {constructor(scene:import('three').Object3D);[key:string]:any;}
}
declare module 'three-gpu-pathtracer/src/core/utils/GeometryPreparationUtils.js' {
 export function setCommonAttributes(geometry:import('three').BufferGeometry,attributes:unknown):void;
}
