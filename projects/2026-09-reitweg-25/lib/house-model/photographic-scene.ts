import * as T from 'three';
import {hasShaderFeature,materialsOf} from './shader-features';

/** A standalone copy of what the camera sees, with ordinary UVs and PBR maps, for the
 * path tracer and GLB export. World-projected surfaces become baked UVs; the texture sets
 * are converted once to standard colour, roughness and normal maps. */
type Standard={map:T.Texture;roughness:T.Texture;normal:T.Texture;metres:T.Vector2;slope:boolean};
function pixels(texture:T.Texture){
 if(texture.image instanceof ImageData)return texture.image;
 const image=texture.image as CanvasImageSource&{width:number;height:number};
 const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!;ctx.drawImage(image,0,0);
 return ctx.getImageData(0,0,canvas.width,canvas.height);
}
export function standardMaps(color:T.Texture,normal:T.Texture,bump=1){
 const work=mapChunks(color,normal,bump);
 for(;;){const step=work.next();if(step.done)return step.value;}
}
function* mapChunks(color:T.Texture,normal:T.Texture,bump:number,bias=0){
 const c=pixels(color);yield;
 const n=pixels(normal),w=c.width,h=c.height,size=w*h;yield;
 const rgb=new Uint8Array(size*4),rough=new Uint8Array(size*4),nrm=new Uint8Array(size*4);
 // Written number by number: an array made per pixel per map held the page's thread 60 to 140 ms a set (M3 Max).
 const cd=c.data,nd=n.data;
 // Only 65536 byte pairs are possible. Normalize each slope once per material.
 const lut=new Uint8Array(65536*4);
 for(let i=0;i<65536;i++){
  const x=((i&255)/127.5-1)*bump,y=((i>>8)/127.5-1)*bump,k=127.5/Math.sqrt(1+x*x+y*y);
  lut[i*4]=Math.round(x*k+127.5);lut[i*4+1]=Math.round(y*k+127.5);lut[i*4+2]=Math.round(k+127.5);lut[i*4+3]=255;
 }
 const normals=new Uint32Array(nrm.buffer),directions=new Uint32Array(lut.buffer),roughness=new Uint32Array(rough.buffer);
 const alpha=new Uint32Array(new Uint8Array([0,0,0,255]).buffer)[0],offset=Math.round(255*bias);// 13: a roughness of .05, the live view's least
 // Keep the pixel loop out of the generator's suspension points. Each slice converts 256 KiB per map.
 function convert(start:number,end:number){
  rgb.set(cd.subarray(start*4,end*4),start*4);
  for(let i=start;i<end;i++){
   const j=i*4;
   rgb[j+3]=255;
   roughness[i]=alpha|(0x01010101*Math.max(13,Math.min(255,cd[j+3]+offset)));
   normals[i]=directions[nd[j]|(nd[j+1]<<8)];
  }
 }
 for(let start=0;start<size;start+=65536){convert(start,Math.min(size,start+65536));yield;}
 // Canvas pixel rows run top-down, as the loaded images do; keep three's default flip.
 const make=(data:Uint8Array,srgb:boolean)=>{const t=new T.DataTexture(data,w,h);t.flipY=true;t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.generateMipmaps=true;if(srgb)t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true;return t;};
 return {map:make(rgb,true),roughness:make(rough,false),normal:make(nrm,false)};
}

/** Of the lamps kept for the tracer alone (`tracedOnly`, room-lamps.ts), those that light a view from `eye`: on its
 * storey and within `across` m of it, level. The tracer takes one light at random for each bounce, so every lamp that
 * cannot reach the view thins the samples of those that do. */
export const TRACED_LAMPS={storey:3.1,across:8};
const tracedLit=(lamp:T.Object3D,eye:T.Vector3,at=new T.Vector3())=>{lamp.getWorldPosition(at);return (lamp.userData.upper??at.y>TRACED_LAMPS.storey)===(eye.y>TRACED_LAMPS.storey)&&Math.hypot(at.x-eye.x,at.z-eye.z)<TRACED_LAMPS.across;};
/** Which of those lamps a view from `eye` takes, as a key that changes when the set does. */
export function tracedLampsKey(source:T.Scene,eye:T.Vector3){
 const group=source.getObjectByName('room-lamps-traced');if(!group)return '';
 let key='';group.children.forEach((o,i)=>{if(o instanceof T.SpotLight&&tracedLit(o,eye))key+=i+',';});return key;
}
/** The sun and the lit lamps, in world space, as the path tracer reads them; replaces the lights `target` had.
 * `sunScale` dims the sun, for clouds over the house (clouds.ts); `eye`, where given, leaves out the tracer-only lamps
 * that cannot light its view. */
export function copyLights(source:T.Scene,target:T.Scene,sunScale=1,eye?:T.Vector3){
 for(const o of target.children.filter(c=>c.userData.copiedLight))o.removeFromParent();
 source.updateMatrixWorld(true);
 // Visible lights, and those kept hidden from the live view for the tracer alone (`tracedOnly`, room-lamps.ts).
 const visit=(o:T.Object3D,each:(o:T.Object3D)=>void,traced=false)=>{traced||=!!o.userData.tracedOnly;if(!o.visible&&!traced)return;if(traced&&eye&&o instanceof T.SpotLight&&!tracedLit(o,eye))return;each(o);for(const c of o.children)visit(c,each,traced);};
 visit(source,o=>{
  if(!o.layers.isEnabled(0)||o.userData.skipPhotographic)return;
  if(!(o instanceof T.DirectionalLight||(o instanceof T.SpotLight&&o.intensity>0)))return;
  const light=o.clone();o.getWorldPosition(light.position);light.target=new T.Object3D();o.target.getWorldPosition(light.target.position);
  if(light instanceof T.DirectionalLight)light.intensity*=sunScale;
  light.userData.copiedLight=light.target.userData.copiedLight=true;target.add(light.target,light);
 });
}
type Maps=ReturnType<typeof standardMaps>;
/** Leaves pass light, as the live view's leaf translucency shows (foliage.ts): in the traced scene each leaf material is
 * a thin wall passing a share `transmission` of the light it scatters, tinted by its colour, and its colour is raised so
 * the leaf reflects as before. Two thirds as much light passes through as is reflected, as in real leaves. */
export const LEAF={transmission:.4,ior:1.4};
function leafForTracer(m:T.MeshStandardMaterial){
 const leaf=new T.MeshPhysicalMaterial();T.MeshStandardMaterial.prototype.copy.call(leaf,m);leaf.defines={STANDARD:'',PHYSICAL:''};
 Object.assign(leaf,{transmission:LEAF.transmission,thickness:0,ior:LEAF.ior});leaf.color.multiplyScalar(1/(1-LEAF.transmission));
 return leaf;
}
/** What a resting path trace keeps between rebuilds (live-trace.ts): converted meshes by source mesh, materials, texture
 * sets and instanced archetypes, so a new floor, renovation or walk converts only what changed and the tracer reuses
 * those meshes' ray-tracing trees. */
export type SceneCache=ReturnType<typeof sceneCache>;
export function sceneCache(){
 const meshes=new Map<T.Object3D,{key:string;mesh:T.Mesh}>(),materials=new Map<T.Material,{material:T.Material;ready:boolean}>(),textures=new Map<T.Texture,Maps>(),archetypes=new Map<T.BufferGeometry,T.BufferGeometry>();
 return {meshes,materials,textures,archetypes,dispose:()=>{
  for(const {mesh} of meshes.values())if(!(mesh as T.InstancedMesh).isInstancedMesh)mesh.geometry.dispose();
  archetypes.forEach(g=>g.dispose());materials.forEach(m=>m.material.dispose());textures.forEach(t=>{t.map.dispose();t.roughness.dispose();t.normal.dispose();});
  meshes.clear();archetypes.clear();materials.clear();textures.clear();
 }};
}
/** `instances`: instanced meshes without a projected surface stay instanced (the WebGPU tracer traces instances; the
 * WebGL tracer and GLB export need them flattened). `cache`: keep conversions for the next call (sceneCache); the
 * returned dispose then frees only the scene, and the cache its contents. */
export async function photographicScene(source:T.Scene,environment:T.Texture,signal:AbortSignal,progress:(text:string)=>void,options:{maxDistance?:number;origin?:T.Vector3;sunScale?:number;instances?:boolean;cache?:SceneCache;waitForOrbit?:()=>Promise<void>;/** The view's eye, for which lamps are taken (copyLights). */eye?:T.Vector3}={}){
 const cache=options.cache,scene=new T.Scene(),geometries:T.BufferGeometry[]=[],textures:T.Texture[]=[];
 const materials=cache?.materials??new Map<T.Material,{material:T.Material;ready:boolean}>(),converted=cache?.textures??new Map<T.Texture,Maps>();
 scene.environment=environment;scene.background=environment;
 const cleanup=()=>{if(cache){scene.clear();return;}geometries.forEach(g=>g.dispose());materials.forEach(m=>m.material.dispose());textures.forEach(t=>t.dispose());};
 const surfaceOf=(m:T.Material):Standard|undefined=>{
  if(!m.userData.surfaceUniforms)return;
  const u=(m.userData.surfaceUniforms||{}) as Record<string,{value:unknown}>;
  const color=u.uSurfaceColor?.value as T.Texture|undefined,normal=u.uSurfaceNormal?.value as T.Texture|undefined;
  if(!color?.image||!normal?.image||color.userData.standIn||normal.userData.standIn)return;
  const maps=converted.get(color);if(!maps)return;
  return {...maps,metres:u.uSurfaceMetres.value as T.Vector2,slope:(u.uSurfaceSlope.value as number)>.5};
 };
 // A surface whose textures have not loaded yet is converted again once they have.
 const ready=(m:T.Material)=>!m.userData.surfaceUniforms||!!surfaceOf(m);
 const material=(m:T.Material)=>{
  const known=materials.get(m);if(known&&(known.ready||!ready(m)))return known.material;
  known?.material.dispose();
  // Copied without its own data: three copies that by writing it out as text, and a surface holds its textures there,
  // so every image was encoded as a data URL on the page's thread (60 to 130 ms each, M3 Max).
  const leaf=hasShaderFeature(m,'leaf-translucency'),held=m.userData;m.userData={};
  const c=(leaf?leafForTracer(m as T.MeshStandardMaterial):m.clone()) as T.MeshPhysicalMaterial;m.userData=held;c.onBeforeCompile=()=>{};c.customProgramCacheKey=()=>'';
  // The Alps' wide picture is read at the mesh's own points (alpine-terrain.ts).
  if(hasShaderFeature(m,'camera-anchored-panorama')){c.map=null;c.vertexColors=true;}
  const surface=surfaceOf(m);
  if(surface&&c instanceof T.MeshStandardMaterial){
   c.map=surface.map;c.roughnessMap=surface.roughness;c.normalMap=surface.normal;c.roughness=1;
   const tint=(m.userData.surfaceUniforms.uSurfaceTint.value as T.Color);c.color.copy(tint);
  }
  if(hasShaderFeature(m,'fresnel-glass')){Object.assign(c,{transparent:false,opacity:1,transmission:1,ior:1.5,thickness:.02,roughness:.03,side:T.DoubleSide});c.color.set('#ffffff');}
  if(hasShaderFeature(m,'pool-water')){Object.assign(c,{transparent:false,opacity:1,transmission:.9,ior:1.33,thickness:1.4,roughness:.03});c.color.set('#7fc6c9');}
  if(c instanceof T.MeshStandardMaterial&&(c.map||m.userData.surfaceUniforms))c.vertexColors=!!(m as T.MeshStandardMaterial).vertexColors||!!m.userData.instanceTint;
  materials.set(m,{material:c,ready:ready(m)});return c;
 };
 source.updateMatrixWorld(true);
 const meshes:T.Mesh[]=[];
 source.traverseVisible(o=>{if(o.layers.isEnabled(0)&&!o.userData.skipPhotographic&&o instanceof T.Mesh)meshes.push(o);});
 copyLights(source,scene,options.sunScale,options.eye);
 const v=new T.Vector3(),n=new T.Vector3(),nm=new T.Matrix3(),color=new T.Color(),matrix=new T.Matrix4(),instance=new T.Matrix4(),tu=new T.Vector3(),tv=new T.Vector3(),up=new T.Vector3(0,1,0);
 const e1=new T.Vector3(),e2=new T.Vector3(),t=new T.Vector3(),b=new T.Vector3(),a0=new T.Vector3(),a1=new T.Vector3(),a2=new T.Vector3();
 // The page's thread is handed back every 8 ms, so a click is never held up for longer than about one frame.
 let slice=performance.now(),counter=0;
 const pause=async()=>{
  if(performance.now()-slice<8)return;
  if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  await new Promise(r=>setTimeout(r,0));
  if(options.waitForOrbit)await options.waitForOrbit();
  if(signal.aborted)throw new DOMException('Cancelled','AbortError');
  slice=performance.now();
 };
 /** Tangents along the texture's u direction, square to each vertex normal: the tracers read them for normal maps.
  * A face without texture coordinates gets none (zero), which both tracers take as no normal map. */
 const faceTangents=async(position:Float32Array,normal:Float32Array,uv:Float32Array,tangent:Float32Array,from:number,to:number)=>{
  for(let f=from;f<to;f+=3){
   if((f-from)%12288===12285)await pause();
   a0.fromArray(position,f*3);a1.fromArray(position,f*3+3);a2.fromArray(position,f*3+6);e1.subVectors(a1,a0);e2.subVectors(a2,a0);
   const du1=uv[f*2+2]-uv[f*2],dv1=uv[f*2+3]-uv[f*2+1],du2=uv[f*2+4]-uv[f*2],dv2=uv[f*2+5]-uv[f*2+1],det=du1*dv2-du2*dv1;
   if(Math.abs(det)<1e-12)continue;
   t.copy(e1).multiplyScalar(dv2).addScaledVector(e2,-dv1).divideScalar(det);b.copy(e2).multiplyScalar(du1).addScaledVector(e1,-du2).divideScalar(det);
   for(let k=f;k<f+3;k++){
    n.fromArray(normal,k*3);tu.copy(t).addScaledVector(n,-n.dot(t));if(tu.lengthSq()<1e-20)continue;tu.normalize();
    tangent[k*4]=tu.x;tangent[k*4+1]=tu.y;tangent[k*4+2]=tu.z;tangent[k*4+3]=tv.crossVectors(n,tu).dot(b)<0?-1:1;
   }
  }
 };
 const geometry=(count:number)=>{
  const g={position:new Float32Array(count*3),normal:new Float32Array(count*3),uv:new Float32Array(count*2),color:new Float32Array(count*4),tangent:new Float32Array(count*4)};
  const made=new T.BufferGeometry();
  made.setAttribute('position',new T.BufferAttribute(g.position,3));made.setAttribute('normal',new T.BufferAttribute(g.normal,3));made.setAttribute('uv',new T.BufferAttribute(g.uv,2));
  made.setAttribute('color',new T.BufferAttribute(g.color,4));made.setAttribute('tangent',new T.BufferAttribute(g.tangent,4));if(!cache)geometries.push(made);
  return {...g,made};
 };
 // Instanced geometry kept as instances (options.instances) is converted once per source geometry.
 const archetypes=cache?.archetypes??new Map<T.BufferGeometry,T.BufferGeometry>();
 // What makes a converted mesh still right: its geometry, materials (and whether their textures had loaded), place, and
 // instances. Trees reorder their instances for drawing (drawTrees) but always hold the same ones.
 // A horizontal orbit only translates the backdrop. Keep its vertices and
 // ray-tracing tree local and send the new transform with the mesh list.
 const localBackdrop=(mesh:T.Mesh)=>!!(cache&&options.instances&&mesh.userData.scenicBackdrop);
 const placeBackdrop=(out:T.Mesh,source:T.Mesh)=>{
  out.matrixAutoUpdate=false;out.matrix.copy(source.matrixWorld);out.matrixWorldNeedsUpdate=true;
 };
 const keyOf=(mesh:T.Mesh)=>{
  const inst=mesh as T.InstancedMesh;
  let key=`${mesh.geometry.uuid}|${mesh.userData.lit??''}|${materialsOf(mesh).map(m=>m.uuid+(ready(m)?'':'~')).join(',')}|${localBackdrop(mesh)?'local':mesh.matrixWorld.elements.map(e=>e.toFixed(4)).join(',')}`;
  if(inst.isInstancedMesh)key+=mesh.userData.instances!==undefined?`|trees ${mesh.userData.instances} ${mesh.userData.season??''}`:`|${inst.count} ${inst.instanceMatrix.version} ${inst.instanceColor?.version??0}`;
  return key;
 };
 const used=new Set<T.Object3D>();
 try{
  for(const mesh of meshes){
   if(signal.aborted)throw new DOMException('Cancelled','AbortError');
   const mats=materialsOf(mesh);
   for(const mat of mats){
    const u=mat.userData.surfaceUniforms,color=u?.uSurfaceColor?.value,normal=u?.uSurfaceNormal?.value;
    if(!color?.image||!normal?.image||color.userData.standIn||normal.userData.standIn||converted.has(color))continue;
    const chunks=mapChunks(color,normal,u.uSurfaceBump?.value??1,mat.userData.roughnessBias);
    let next=chunks.next();while(!next.done){await pause();next=chunks.next();}
    const maps=next.value;converted.set(color,maps);
    if(!cache)textures.push(maps.map,maps.roughness,maps.normal);
   }
   const key=cache?keyOf(mesh):'',known=cache?.meshes.get(mesh);
   if(known&&known.key===key){if(localBackdrop(mesh))placeBackdrop(known.mesh,mesh);scene.add(known.mesh);used.add(mesh);continue;}
   const base=mesh.geometry,pos=base.attributes.position,nor=base.attributes.normal,uv0=base.attributes.uv,vc=base.attributes.color;
   if(!pos)continue;
   const corners=base.index?.count??pos.count;
   const instanced=mesh instanceof T.InstancedMesh,surface=surfaceOf(mats[0]);
   // Trees draw only what the view sees (drawTrees); the tracer takes every one.
   const count=instanced?(mesh.userData.instances as number|undefined)??mesh.count:1;
   const valid:number[]=[];
   for(let j=0;j<count;j++){
    if(instanced){mesh.getMatrixAt(j,instance);if(Math.abs(instance.determinant())<1e-12)continue;}
    matrix.copy(mesh.matrixWorld);if(instanced)matrix.multiply(instance);
    // Distant instanced trees add little to a photograph near the house but a lot to its memory.
    if(instanced&&options.maxDistance&&options.origin){v.setFromMatrixPosition(matrix);if(v.distanceTo(options.origin)>options.maxDistance)continue;}
    valid.push(j);
   }
   if(!valid.length)continue;
   let baked:T.Mesh;
   if(instanced&&!surface&&options.instances){
    // Trees and planting stay instances of one converted archetype: the WebGPU tracer traces instances directly.
    let shared=archetypes.get(mesh.geometry);
    if(!shared){
     const g=geometry(corners);
     for(let i=0;i<corners;i++){
      const sourceIndex=base.index?base.index.getX(i):i;
      g.position[i*3]=pos.getX(sourceIndex);g.position[i*3+1]=pos.getY(sourceIndex);g.position[i*3+2]=pos.getZ(sourceIndex);
      if(nor){g.normal[i*3]=nor.getX(sourceIndex);g.normal[i*3+1]=nor.getY(sourceIndex);g.normal[i*3+2]=nor.getZ(sourceIndex);}else g.normal[i*3+1]=1;
      g.color[i*4]=vc?vc.getX(sourceIndex):1;g.color[i*4+1]=vc?vc.getY(sourceIndex):1;g.color[i*4+2]=vc?vc.getZ(sourceIndex):1;g.color[i*4+3]=1;
      if(uv0){g.uv[i*2]=uv0.getX(sourceIndex);g.uv[i*2+1]=uv0.getY(sourceIndex);}
      if(i%4096===4095)await pause();
     }
     if(uv0)await faceTangents(g.position,g.normal,g.uv,g.tangent,0,corners);
     shared=g.made;archetypes.set(mesh.geometry,shared);
    }
    const copy=new T.InstancedMesh(shared,material(mats[0]),valid.length);
    for(let k=0;k<valid.length;k++){
     mesh.getMatrixAt(valid[k],instance);copy.setMatrixAt(k,matrix.multiplyMatrices(mesh.matrixWorld,instance));if(mesh.instanceColor){mesh.getColorAt(valid[k],color);copy.setColorAt(k,color);}
     if(k%2048===2047)await pause();
    }
    baked=copy;
   }else{
    const g=geometry(corners*valid.length);
    for(let a=0;a<valid.length;a++){
     const j=valid[a];if(localBackdrop(mesh))matrix.identity();else matrix.copy(mesh.matrixWorld);color.set(0xffffff);
     if(instanced){mesh.getMatrixAt(j,instance);matrix.multiply(instance);if(mesh.instanceColor)mesh.getColorAt(j,color);}
     nm.getNormalMatrix(matrix);
     for(let i=0;i<corners;i++){
      const sourceIndex=base.index?base.index.getX(i):i;
      const k=a*corners+i;v.fromBufferAttribute(pos,sourceIndex).applyMatrix4(matrix);n.set(0,1,0);if(nor)n.fromBufferAttribute(nor,sourceIndex).applyNormalMatrix(nm);
      g.position[k*3]=v.x;g.position[k*3+1]=v.y;g.position[k*3+2]=v.z;g.normal[k*3]=n.x;g.normal[k*3+1]=n.y;g.normal[k*3+2]=n.z;
      g.color[k*4]=color.r*(vc?vc.getX(sourceIndex):1);g.color[k*4+1]=color.g*(vc?vc.getY(sourceIndex):1);g.color[k*4+2]=color.b*(vc?vc.getZ(sourceIndex):1);g.color[k*4+3]=1;
      if(surface){
       // Same projection as the live shader (surface-materials.ts); the texture's u runs along tu, its v along tv = n × tu.
       const ax=Math.abs(n.x),ay=Math.abs(n.y),az=Math.abs(n.z);
       if(surface.slope&&ay<.97&&ay>.08){tu.crossVectors(up,n).normalize();tv.crossVectors(n,tu).normalize();}
       else if(ay>=ax&&ay>=az){tu.set(1,0,0);tv.set(0,0,-1);}
       else if(ax>=az){tu.set(0,0,-Math.sign(n.x));tv.set(0,1,0);}
       else{tu.set(Math.sign(n.z),0,0);tv.set(0,1,0);}
       if(base.attributes.grainTurn?.getX(sourceIndex)>.5){t.copy(tu);tu.copy(tv).negate();tv.copy(t);}
       g.uv[k*2]=v.dot(tu)/surface.metres.x;g.uv[k*2+1]=v.dot(tv)/surface.metres.y;
       t.copy(tu).addScaledVector(n,-n.dot(tu)).normalize();g.tangent[k*4]=t.x;g.tangent[k*4+1]=t.y;g.tangent[k*4+2]=t.z;g.tangent[k*4+3]=b.crossVectors(n,t).dot(tv)<0?-1:1;
      }else if(uv0){g.uv[k*2]=uv0.getX(sourceIndex);g.uv[k*2+1]=uv0.getY(sourceIndex);}
      if(k%4096===4095)await pause();
     }
     if(!surface&&uv0)await faceTangents(g.position,g.normal,g.uv,g.tangent,a*corners,(a+1)*corners);
    }
    baked=new T.Mesh(g.made,material(mats[0]));if(localBackdrop(mesh))placeBackdrop(baked,mesh);
   }
   baked.name=mesh.name;baked.castShadow=mesh.castShadow;baked.receiveShadow=true;
   if(baked.material instanceof T.MeshStandardMaterial)baked.material.vertexColors=true;
   scene.add(baked);
   if(cache){if(known&&!(known.mesh as T.InstancedMesh).isInstancedMesh)known.mesh.geometry.dispose();cache.meshes.set(mesh,{key,mesh:baked});used.add(mesh);}
   if(++counter%40===0)progress('Preparing geometry · '+Math.round(counter/meshes.length*100)+'%');
   await pause();
  }
 }catch(error){cleanup();throw error;}
 // Conversions nothing showed this time are let go.
 if(cache)for(const [mesh,entry] of cache.meshes)if(!used.has(mesh)){if(!(entry.mesh as T.InstancedMesh).isInstancedMesh)entry.mesh.geometry.dispose();cache.meshes.delete(mesh);}
 if(cache){const shapes=new Set([...cache.meshes.values()].map(e=>e.mesh.geometry));for(const [source,shape] of archetypes)if(!shapes.has(shape)){shape.dispose();archetypes.delete(source);}}
 return {scene,dispose:cleanup};
}
