import * as T from 'three';

/** A transient draw for the main camera. The canonical draws remain available to the mirror,
 * room probes, picking, export and tracing. Shadow casters must never use this shortcut. */
export function meadowView(root:T.Object3D,gpu:boolean,clusters=false){
 const frustum=new T.Frustum(),projection=new T.Matrix4();
 const draws:ReturnType<typeof prepare>[]=[];
 let blocked:((box:T.Box3)=>boolean)|undefined;
 function prepare(source:T.InstancedMesh,extra:boolean){
  const spacing=extra?1:3;
  const count=source.count,geometry=gpu?source.geometry.clone():source.geometry;
  const mesh=new T.InstancedMesh(geometry,source.material,count);
  mesh.name=source.name;mesh.receiveShadow=source.receiveShadow;mesh.frustumCulled=false;
  mesh.matrixAutoUpdate=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  if(source.instanceColor)mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(count*3),3).setUsage(T.DynamicDrawUsage);
  // WebGPU's breeze uses the original instance number. Keep it stable when packing a subset.
  const ids=new T.InstancedBufferAttribute(Float32Array.from({length:source.instanceMatrix.count},(_,i)=>i),1);
  if(gpu){
   if((source.geometry.getAttribute('plantNumber')?.count??0)<ids.count)source.geometry.setAttribute('plantNumber',ids.clone());
   geometry.setAttribute('plantNumber',ids);
  }
  const local=new T.Box3().setFromBufferAttribute(geometry.attributes.position as T.BufferAttribute).expandByScalar(.13);
  const world=new T.Matrix4(),m=new T.Matrix4(),bounds=new T.Box3(),centre=new T.Vector3();
  const bins:{box:T.Box3;shown:boolean}[]=[],binOf=new Int32Array(count);
  let version=-1,colour=-1,packed=0,swapped=false;
  const group=()=>{
   const lookup=new Map<string,number>();bins.length=0;
   for(let i=0;i<count;i++){
    source.getMatrixAt(i,m);
    if(m.elements[0]===0&&m.elements[1]===0&&m.elements[2]===0){binOf[i]=-1;continue;}
    m.premultiply(world);
    bounds.copy(local).applyMatrix4(m).expandByScalar(.02).getCenter(centre);
    const key=Math.floor(centre.x/spacing)+','+Math.floor(centre.z/spacing);
    let bin=lookup.get(key);
    if(bin===undefined){bin=bins.length;bins.push({box:new T.Box3(),shown:false});lookup.set(key,bin);}
    bins[bin].box.union(bounds);binOf[i]=bin;
   }
  };
  const show=()=>{
   if(!source.visible||!source.parent||extra&&!blocked||source.count!==count)return;
   for(let p:T.Object3D|null=source.parent;p;p=p.parent)if(!p.visible)return;
   source.updateWorldMatrix(true,false);
   let changed=version!==source.instanceMatrix.version||!world.equals(source.matrixWorld);
   if(changed){version=source.instanceMatrix.version;world.copy(source.matrixWorld);group();}
   if(source.instanceColor&&source.instanceColor.version!==colour){colour=source.instanceColor.version;changed=true;}
   let any=false;
   for(const bin of bins){
    const visible=frustum.intersectsBox(bin.box)&&!blocked?.(bin.box);
    if(bin.shown!==visible){changed=true;bin.shown=visible;}
    any||=visible;
   }
   if(!any)packed=0;
   else if(changed){
    packed=0;
    for(let i=0;i<count;i++){
     if(binOf[i]<0||!bins[binOf[i]].shown)continue;
     mesh.instanceMatrix.copyAt(packed,source.instanceMatrix,i);
     if(mesh.instanceColor&&source.instanceColor)mesh.instanceColor.copyAt(packed,source.instanceColor,i);
     if(gpu)ids.setX(packed,i);packed++;
    }
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor,gpu?ids:null])if(attr){
     attr.clearUpdateRanges();attr.addUpdateRange(0,packed*attr.itemSize);attr.needsUpdate=true;
    }
   }
   if(packed===count)return;
   source.visible=false;swapped=true;
   if(packed){
    mesh.count=packed;mesh.matrix.copy(source.matrix);mesh.matrixWorld.copy(world);
    mesh.material=source.material;mesh.layers.mask=source.layers.mask;source.parent.add(mesh);
   }
  };
  const restore=()=>{if(swapped){mesh.removeFromParent();source.visible=true;swapped=false;}};
  return {show,restore,dispose:()=>{mesh.dispose();if(gpu)geometry.dispose();}};
 }
 // Shadow casters may only be narrowed inside a camera-only scope.
 // Preserve the original plant numbers for WebGPU wind and the source
 // matrices for the next shadow, export or picking pass.
 root.traverse(o=>{
  if(!(o instanceof T.InstancedMesh))return;
  if(!o.castShadow&&(o.name==='meadow-grass'||o.name==='meadow-flowers'))draws.push(prepare(o,false));
  else if(clusters&&/^(entrance-arching-ornamental-grasses|garage-bed-grasses|fountain-grass(-plumes)?|tree-crown|.*cobbles)$/.test(o.name))draws.push(prepare(o,true));
 });
 return {
  draw(camera:T.Camera,render:()=>void,hidden?:(box:T.Box3)=>boolean){
   blocked=hidden;
   camera.updateMatrixWorld();
   frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem);
   try{for(const d of draws)d.show();render();}
   finally{blocked=undefined;for(const d of draws)d.restore();}
  },
  dispose(){for(const d of draws)d.dispose();},
 };
}
