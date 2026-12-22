import {persistent} from './downloads';
import * as T from 'three';

/** Modelled cars for the photographic presets (Detailed and Extreme), in place of the traced-profile ones
 * (garage-cars.ts), in the colours they were modelled in. Each glTF file in public/assets/models is credited in
 * CREDITS.md and compressed (meshopt, quantized, WebP textures); it is scaled to its car's published length:
 * 4,796 mm for the Model Y Performance, 4,291 mm for the 1975 911 Turbo (930). */
export const CAR_MODELS={
 modelY:{url:'/assets/models/tesla-model-y-performance.glb',name:'Tesla Model Y Performance',length:4.796},
 porsche:{url:'/assets/models/porsche-911-turbo-1975.glb',name:'Porsche 911 Turbo (930, 1975)',length:4.291},
} as const;
type CarModel=(typeof CAR_MODELS)[keyof typeof CAR_MODELS];
export type CarModels={modelY?:T.Object3D;porsche?:T.Object3D};
/** The cars parked in the garage, and their bays. The 911 is hidden for now (owner, 2026-12-10). The Model Y parks
 * nose-in through the south door, its tail about 0.5 m inside it (owner, 2026-12-11): the north door is only about
 * 1.1 m from its centre line to the north wall, too tight for the Model Y's doors, and the shoe shelves stand beyond it.
 * Add 'porsche' back with a bay to show it again. */
export const PARKED:{car:keyof CarModels;bay:[number,number]}[]=[{car:'modelY',bay:[215,714]}];

/** Plain float attributes in place of quantized ones: the batching and the path tracer read floats. */
function floats(geometry:T.BufferGeometry){
 for(const [name,a] of Object.entries(geometry.attributes)){
  if(a.array instanceof Float32Array&&!(a as T.InterleavedBufferAttribute).isInterleavedBufferAttribute&&!a.normalized)continue;
  const out=new Float32Array(a.count*a.itemSize);
  for(let i=0;i<a.count;i++)for(let k=0;k<a.itemSize;k++)out[i*a.itemSize+k]=a.getComponent(i,k);
  geometry.setAttribute(name,new T.BufferAttribute(out,a.itemSize));
 }
 geometry.computeBoundingBox();geometry.computeBoundingSphere();
}

/** `model`, a glTF scene with its nose along +z and y up, turned for the garage (nose along +x, as the traced cars),
 * centred on its footprint with its wheels on y = 0 and scaled to `spec.length`. Flat props on the ground (a baked
 * shadow, a name plate beside the car) are left out; lamp lenses are see-through without the transmission pass. */
export function fitCar(model:T.Object3D,spec:CarModel){
 model.updateMatrixWorld(true);
 const meshes:T.Mesh[]=[];model.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o);});
 for(const m of meshes)floats(m.geometry);
 const boxes=new Map(meshes.map(m=>[m,new T.Box3().setFromObject(m,true)]));
 const floor=Math.min(...[...boxes.values()].map(b=>b.min.y));
 for(const [m,b] of boxes)if(b.max.y-b.min.y<.02&&b.max.y<floor+.2){m.removeFromParent();boxes.delete(m);}
 const box=new T.Box3();for(const b of boxes.values())box.union(b);
 const size=box.getSize(new T.Vector3()),centre=box.getCenter(new T.Vector3());
 const shift=new T.Group();shift.position.set(-centre.x,-box.min.y,-centre.z);shift.add(model);
 const turn=new T.Group();turn.rotation.y=Math.PI/2;turn.scale.setScalar(spec.length/size.z);turn.add(shift);
 const car=new T.Group();car.name=spec.name;car.add(turn);
 for(const m of boxes.keys()){
  m.castShadow=m.receiveShadow=true;
  for(const material of [m.material].flat())if(material instanceof T.MeshPhysicalMaterial&&material.transmission>0){material.transmission=0;material.transparent=true;material.depthWrite=false;}
 }
 return car;
}

/** The parked cars, loaded and fitted; a car whose file fails to load is left out, and the garage keeps its traced one. */
export async function loadCarModels():Promise<CarModels>{
 const [{GLTFLoader},{MeshoptDecoder}]=await Promise.all([import('three/addons/loaders/GLTFLoader.js'),import('three/addons/libs/meshopt_decoder.module.js')]);
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 const keys=PARKED.map(p=>p.car),loaded=await Promise.allSettled(keys.map(async key=>{
  // The largest download, for a car behind the garage door: everything the page opens on goes first.
  const file=await persistent(async()=>{const answer=await fetch(CAR_MODELS[key].url,{priority:'low'});if(!answer.ok)throw new Error(`${key}: ${answer.status}`);return answer.arrayBuffer();});
  return fitCar((await loader.parseAsync(file,'')).scene,CAR_MODELS[key]);
 }));
 const models:CarModels={};
 loaded.forEach((r,i)=>{if(r.status==='fulfilled')models[keys[i]]=r.value;else console.warn('Car model unavailable',r.reason);});
 return models;
}
