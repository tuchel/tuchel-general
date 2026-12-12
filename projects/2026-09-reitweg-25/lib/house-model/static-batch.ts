import * as T from 'three';
import {indexExact} from './mesh-storage';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

/** Merges static meshes into one draw per material and visibility pattern.
 * Every model state (floor × renovation combination) is enumerated once. Meshes
 * that are shown in exactly the same states, with the same world transform in
 * each, share a batch. Source meshes stay in the graph for logic and checks but
 * leave render layer 0, so neither the camera, the shadow map nor picking sees them.
 * They also leave the per-frame matrix update, which thousands of them made a cost of every frame; `sync` settles
 * their matrices after a change of state. */
export type StaticModel={
 root:T.Object3D;
 states:number;
 /** False when only visibility changed since the preceding state. */
 apply:(state:number)=>boolean|void;
 rendered:(mesh:T.Mesh)=>boolean;
 /** Groups toggled outside the enumerated states; batches are parented to them. */
 externalRoots?:T.Object3D[];
};
export type StaticBatches={meshes:T.Mesh[];sync:(state:number)=>void;sourceCount:number;compiled:boolean;streamed:number};

const words=(states:number)=>Math.ceil(states/32);
function sameMatrix(a:T.Matrix4,b:T.Matrix4){
 for(let i=0;i<16;i++)if(Math.abs(a.elements[i]-b.elements[i])>1e-6)return false;
 return true;
}
function eligible(o:T.Object3D):o is T.Mesh{
 return o instanceof T.Mesh&&!(o instanceof T.InstancedMesh)&&!o.userData.dynamic&&o.layers.isEnabled(0)&&!!o.geometry.attributes.position;
}
function needsUV(m:T.Material){
 const s=m as T.MeshStandardMaterial;
 return !!(s.map||s.emissiveMap||s.metalnessMap||s.alphaMap||s.normalMap||s.roughnessMap||s.bumpMap||s.aoMap);
}
function prepared(source:T.BufferGeometry,matrix:T.Matrix4,uv:boolean,colors:boolean,group?:{start:number;count:number}){
 let g=source.index?source.toNonIndexed():source.clone();
 if(group){
  const part=new T.BufferGeometry();
  for(const [name,a] of Object.entries(g.attributes))part.setAttribute(name,new T.BufferAttribute((a.array as Float32Array).slice(group.start*a.itemSize,(group.start+group.count)*a.itemSize),a.itemSize,a.normalized));
  g.dispose();g=part;
 }
 for(const name of Object.keys(g.attributes))if(!['position','normal',...(uv?['uv']:[]),...(colors?['color']:[])].includes(name))g.deleteAttribute(name);
 if(!g.attributes.normal)g.computeVertexNormals();
 if(uv&&!g.attributes.uv)g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*2),2));
 if(colors&&!g.attributes.color)g.setAttribute('color',new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count*3).fill(1),3));
 g.clearGroups();
 g.applyMatrix4(matrix);
 // A mirrored transform flips winding; restore front faces for single-sided materials.
 if(matrix.determinant()<0){const p=g.attributes.position.array as Float32Array;for(let i=0;i<p.length;i+=9)for(let k=0;k<3;k++){const t=p[i+3+k];p[i+3+k]=p[i+6+k];p[i+6+k]=t;}g.computeVertexNormals();}
 return g;
}

type Item={geometry:T.BufferGeometry;matrix:T.Matrix4;group?:{start:number;count:number}};
// A compiled run of compatible parts writes straight into one triangle
// stream. Avoid thousands of expanded geometry clones and attribute copies.
// Use exactly the same normal matrix, vertex rounding and final indexing as
// prepared(). Leave mirrored, coloured and grain-sensitive runs on that path.
function joined(items:Item[],uv:boolean){
 let count=0;
 for(const {geometry:g,matrix,group} of items){
  const a=g.attributes;
  if(group||matrix.determinant()<0||!a.normal||uv&&!a.uv)return;
  for(const key of uv?['position','normal','uv']:['position','normal']){
   const attr=a[key];
   if(!(attr instanceof T.BufferAttribute)||!(attr.array instanceof Float32Array)||attr.normalized||attr.itemSize!==(key==='uv'?2:3))return;
  }
  count+=g.index?.count??a.position.count;
 }
 const g=new T.BufferGeometry(),position=new T.BufferAttribute(new Float32Array(count*3),3),normal=new T.BufferAttribute(new Float32Array(count*3),3);
 const tex=uv?new T.BufferAttribute(new Float32Array(count*2),2):undefined;
 const v=new T.Vector3(),turn=new T.Matrix3();let k=0;
 for(const {geometry:{index,attributes:a},matrix} of items){
  turn.getNormalMatrix(matrix);
  for(let i=0,n=index?.count??a.position.count;i<n;i++,k++){
   const j=index?index.getX(i):i;
   v.fromBufferAttribute(a.position,j).applyMatrix4(matrix);position.setXYZ(k,v.x,v.y,v.z);
   v.fromBufferAttribute(a.normal,j).applyNormalMatrix(turn);normal.setXYZ(k,v.x,v.y,v.z);
   if(tex)tex.setXY(k,a.uv.getX(j),a.uv.getY(j));
  }
 }
 g.setAttribute('position',position);g.setAttribute('normal',normal);if(tex)g.setAttribute('uv',tex);
 return g;
}

type Variant={matrix:T.Matrix4;signature:Uint32Array;epoch:number};
export type BatchPlan={shape:string;dictionary:number[][][];ids:number[]};
function sources(root:T.Object3D){
 const meshes:T.Mesh[]=[];root.traverse(o=>{if(eligible(o))meshes.push(o);});return meshes;
}
function shape(meshes:T.Mesh[],states:number,root:T.Object3D){
 // Only visibility and transform epochs are compiled. Match the ordered
 // paths up to this root, independent of vertex counts (the wine cellar's
 // procedural bottle packing can differ across engines) and scene parents.
 let h=2166136261;
 for(const m of meshes){
  let tag=m.name+';';
  for(let p=m.parent;p&&p!==root;p=p.parent)tag=p.name+'|'+tag;
  for(let i=0;i<tag.length;i++)h=Math.imul(h^tag.charCodeAt(i),16777619);
 }
 return states+'-'+meshes.length+'-'+h;
}
function enumerate(model:StaticModel,meshes:T.Mesh[]){
 const variants=meshes.map(()=>[] as Variant[]);
 let epoch=0;
 for(let s=0;s<model.states;s++){
  const moved=model.apply(s);
  if(!s||moved!==false){model.root.updateMatrixWorld(true);epoch=s;}
  meshes.forEach((mesh,i)=>{
   if(!model.rendered(mesh))return;
   const list=variants[i];let part=list.find(v=>sameMatrix(v.matrix,mesh.matrixWorld));
   if(!part){part={matrix:mesh.matrixWorld.clone(),signature:new Uint32Array(words(model.states)),epoch};list.push(part);}
   part.signature[s>>5]|=1<<(s&31);
  });
 }
 return variants;
}
export function compilePlan(model:StaticModel):BatchPlan{
 const meshes=sources(model.root),dictionary:number[][][]=[],lookup=new Map<string,number>();
 const ids=enumerate(model,meshes).map(list=>{
  const row=list.map(v=>[v.epoch,...v.signature]),key=JSON.stringify(row);
  let index=lookup.get(key);
  if(index===undefined){index=dictionary.length;dictionary.push(row);lookup.set(key,index);}
  return index;
 });
 return {shape:shape(meshes,model.states,model.root),dictionary,ids};
}
function expand(plan:BatchPlan,model:StaticModel,meshes:T.Mesh[]){
 const epochs=new Set<number>();
 const variants=plan.ids.map(id=>plan.dictionary[id].map(([epoch,...mask])=>{
  epochs.add(epoch);return {epoch,signature:Uint32Array.from(mask),matrix:new T.Matrix4()};
 }));
 for(const s of Array.from(epochs).sort((a,b)=>a-b)){
  model.apply(s);model.root.updateMatrixWorld(true);
  variants.forEach((list,i)=>{for(const v of list)if(v.epoch===s)v.matrix.copy(meshes[i].matrixWorld);});
 }
 // Preserve the enumerator's final state for parenting and subsequent setup.
 model.apply(model.states-1);model.root.updateMatrixWorld(true);
 return variants;
}
export function batchStatic(model:StaticModel,plan?:BatchPlan):StaticBatches{
 const {root,states}=model,external=new Set(model.externalRoots||[]),meshes=sources(root);
 const valid=plan&&plan.shape===shape(meshes,states,root)?plan:undefined;
 const variants=valid?expand(valid,model,meshes):enumerate(model,meshes);
 const buckets=new Map<string,{items:Item[];material:T.Material;signature:Uint32Array;mesh:T.Mesh;parent:T.Object3D}>();
 meshes.forEach((mesh,i)=>{
  let parent:T.Object3D=root;for(let o=mesh.parent;o;o=o.parent)if(external.has(o)){parent=o;break;}
  const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
  const parts=Array.isArray(mesh.material)&&mesh.geometry.groups.length?mesh.geometry.groups.map(g=>({material:materials[g.materialIndex??0],group:{start:g.start,count:g.count}})):[{material:materials[0],group:undefined}];
  variants[i].forEach(({matrix,signature})=>{
   for(const part of parts){
    if(!part.material)continue;
    const key=[signature.join(','),part.material.uuid,mesh.castShadow,mesh.receiveShadow,mesh.renderOrder,mesh.userData.region||'',!!mesh.userData.passable,parent.uuid].join('|');
    let bucket=buckets.get(key);
    if(!bucket){bucket={items:[],material:part.material,signature,mesh,parent};buckets.set(key,bucket);}
    // Group ranges count indices (or vertices); after expansion both address the same triangles.
    bucket.items.push({geometry:mesh.geometry,matrix,group:part.group});
   }
  });
 });
 // Grain follows the long axis of an individual piece before it is merged. On a top
 // face the normal projection runs along z. On an upright face it runs along y.
 const grain=(g:T.BufferGeometry)=>{
  g.computeBoundingBox();const size=g.boundingBox!.getSize(new T.Vector3()),normal=g.attributes.normal;
  const turn=new Float32Array(normal.count);
  for(let i=0;i<normal.count;i++){
   const x=Math.abs(normal.getX(i)),y=Math.abs(normal.getY(i)),z=Math.abs(normal.getZ(i));
   const horizontal=y>=x&&y>=z;
   if((horizontal?size.x:x>=z?size.z:size.x)>1.5*(horizontal?size.z:size.y))turn[i]=1;
  }
  g.setAttribute('grainTurn',new T.BufferAttribute(turn,1));
 };
 const batches:T.Mesh[]=[];let runs=0;
 for(const {items,material,signature,mesh,parent} of buckets.values()){
  const uv=needsUV(material),colors=!!(material as T.MeshStandardMaterial).vertexColors;
  const oak=material.userData.photo==='oak';
  let merged=valid&&!oak&&!colors&&items.length>1?joined(items,uv):undefined;
  if(merged)runs+=items.length;
  else{
   const geometries=items.map(it=>prepared(it.geometry,it.matrix,uv,colors,it.group));
   if(oak)geometries.forEach(grain);
   merged=geometries.length===1?geometries[0]:mergeGeometries(geometries,false)??undefined;
   if(geometries.length>1)geometries.forEach(g=>g.dispose());
  }
  if(!merged)continue;
  indexExact(merged);merged.computeBoundingSphere();merged.computeBoundingBox();
  const batch=new T.Mesh(merged,material);
  batch.name='batch-'+(mesh.userData.region||'static')+'-'+batches.length;
  batch.castShadow=mesh.castShadow;batch.receiveShadow=mesh.receiveShadow;batch.renderOrder=mesh.renderOrder;
  batch.userData={region:mesh.userData.region,signature,batch:true,passable:!!mesh.userData.passable};
  batch.matrixAutoUpdate=false;
  if(parent!==root){parent.updateMatrixWorld(true);batch.applyMatrix4(parent.matrixWorld.clone().invert());batch.updateMatrix();}
  parent.add(batch);batches.push(batch);
 }
 for(const mesh of meshes){mesh.layers.disableAll();mesh.matrixAutoUpdate=false;mesh.matrixWorldAutoUpdate=false;}
 const sync=(state:number)=>{
  for(const b of batches){const sig=b.userData.signature as Uint32Array;b.visible=!!(sig[state>>5]&(1<<(state&31)));}
  // Parents come before children in `meshes`, so a mesh under another finds its parent settled.
  for(const m of meshes){m.updateMatrix();m.parent?.updateWorldMatrix(true,false);if(m.parent)m.matrixWorld.multiplyMatrices(m.parent.matrixWorld,m.matrix);else m.matrixWorld.copy(m.matrix);for(const c of m.children)c.matrixWorldNeedsUpdate=true;}
 };
 return {meshes:batches,sync,sourceCount:meshes.length,compiled:!!valid,streamed:runs};
}
