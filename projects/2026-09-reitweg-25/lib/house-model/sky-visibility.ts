import {packedRows} from './sky-cache';
import * as T from 'three';
import {lightingGeometry} from './mesh-storage';
import {addShaderFeature,after,materialsOf} from './shader-features';
import type {LinkGrid} from './sky-links';

/** Precomputed sky light around the house. A 0.5 m grid of probes covers the buildings;
 * for 256 directions the building is drawn into a depth map and every probe records whether
 * it sees the sky that way. Indoors a probe sees the sky through a window or roof window in only a few
 * of them: with fewer directions, neighbouring probes differ by a whole direction and walls show the grid
 * as 0.5 m blocks. Each probe keeps that visibility as a constant plus a direction
 * (first-order spherical harmonics), so a surface receives sky light according to its
 * normal: a floor under a roof far less than a terrace, a wall beside a window more than
 * one facing a corridor. Direct sun and its shadows stay live; this scales only sky light.
 * A surface blends only the probes on its own side of walls and roofs (sky-links.ts).
 * Geometry is untouched, so there are no seams or cracks. */
const DIRECTIONS=256,CELL=.5,MAP=2048;
/** Directions baked a frame: few while the view moves, so its frames stay short; more while it rests, where a longer
 * frame goes unseen and the bake lands sooner. */
export const SKY_BAKE={moving:6,resting:16};
const BOX=new T.Box3(new T.Vector3(-27,-3,-11),new T.Vector3(8,8.5,21));
/** The probe grid, shared with the sun bounce (sun-bounce.ts). */
export const PROBE_GRID={box:BOX,cell:CELL};
// Light bounced between walls, floors and furniture keeps enclosed rooms from reading as black. It arrives from every
// direction, so a surface that cannot see the sky gets a share of the sky's overhead light whichever way it faces,
// scaled by how much of the sky its room sees through windows (a closed basement stays dim). The share is .7 alone,
// and .55 where bounced sunlight is traced as well (sun-bounce.ts).

/** The same function for the WebGPU renderer, in its own shading language. */
const skyAtWgsl=`fn skyAt(p:vec3<f32>,n:vec3<f32>,low:vec3<f32>,grid:vec3<f32>,cell:f32,linked:f32,volume:texture_2d<f32>,reach:texture_3d<f32>)->vec4<f32>{
 let g=(p+n*0.35-low)/cell-0.5;let g0=floor(g);let f=g-g0;
 var v:array<vec4<f32>,8>;var w:array<f32,8>;
 for(var k:i32=0;k<8;k++){
  let o=vec3<f32>(f32(k&1),f32((k>>1u)&1),f32((k>>2u)&1));let c=clamp(g0+o,vec3<f32>(0.0),grid-1.0);let t=mix(1.0-f,f,o);
  v[k]=textureLoad(volume,vec2<i32>(i32(c.x),i32(c.z+c.y*grid.z)),0);
  w[k]=t.x*t.y*t.z*clamp(dot(low+(c+0.5)*cell-p,n)/0.15,0.0,1.0);
 }
 var group:i32=255;
 if(linked>0.5){
  let at=vec3<i32>(g0)+1;
  let lower=vec4<i32>(textureLoad(reach,vec3<i32>(at.x*2,at.z,at.y),0)*255.0+0.5);
  group=lower.x;
  if(group!=255){
   let upper=vec4<i32>(textureLoad(reach,vec3<i32>(at.x*2+1,at.z,at.y),0)*255.0+0.5);
   var most=-1.0;
   for(var a:i32=0;a<8;a++){
    var joined:i32=upper[max(a-4,0)];if(a<4){joined=lower[a];}
    var m=0.0;var open=0.0;
    for(var k:i32=0;k<8;k++){if((joined&(1i<<u32(k)))!=0){m+=w[k];open+=w[k]*v[k].x;}}
    m*=m/max(m+open/${DIRECTIONS}.0,1e-6);
    if(m>most){most=m;group=joined;}
   }
  }
 }
 var s=vec4<f32>(0.0);var total=0.0;
 for(var k:i32=0;k<8;k++){if((group&(1i<<u32(k)))!=0){s+=w[k]*v[k];total+=w[k];}}
 if(total>1e-3){return s/total;}
 return mix(mix(mix(v[0],v[1],f.x),mix(v[2],v[3],f.x),f.y),mix(mix(v[4],v[5],f.x),mix(v[6],v[7],f.x),f.y),f.z);
}`;
/* eslint-disable @typescript-eslint/no-explicit-any */
/** `panes`: the glass, which the sky light passes but snow does not (sky-links.ts, COVER). `gpu`: baked and read by the
 * WebGPU renderer, with three's `tsl` and `NodeMaterial`. */
export function bakeSkyVisibility(renderer:T.WebGLRenderer,occluders:T.Mesh[],receivers:T.Object3D[],bounce=.7,panes:T.Mesh[]=[],gpu?:{tsl:any;NodeMaterial:new()=>T.Material}){
 const size=BOX.getSize(new T.Vector3()),nx=Math.round(size.x/CELL),ny=Math.round(size.y/CELL),nz=Math.round(size.z/CELL);
 // Each y layer occupies nz rows. Integer corner reads never bleed across the seams.
 const atlas={type:T.HalfFloatType,depthBuffer:false,minFilter:T.NearestFilter,magFilter:T.NearestFilter} as const;
 const volumes=[0,1].map(()=>gpu?new T.RenderTarget(nx,nz*ny,atlas) as T.WebGLRenderTarget:new T.WebGLRenderTarget(nx,nz*ny,atlas));
 const probes=new Float32Array(nx*ny*nz*3),cells=new Float32Array(nx*ny*nz*2);
 for(let j=0,k=0;j<ny;j++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++,k++){
  probes.set([BOX.min.x+(x+.5)*CELL,BOX.min.y+(j+.5)*CELL,BOX.min.z+(z+.5)*CELL],k*3);cells.set([x,z+j*nz],k*2);
 }
 const grid=new T.BufferGeometry();grid.setAttribute('position',new T.BufferAttribute(probes,3));grid.setAttribute('cell',new T.BufferAttribute(cells,2));
 // Only depth is read; the colour layer is one byte a texel.
 const depth=gpu?new T.RenderTarget(MAP,MAP,{format:T.RedFormat,depthTexture:new T.DepthTexture(MAP,MAP,T.FloatType)}) as unknown as T.WebGLRenderTarget:new T.WebGLRenderTarget(MAP,MAP,{format:T.RedFormat,depthTexture:new T.DepthTexture(MAP,MAP,T.FloatType)});
 const extent=size.length()/2+1,eye=new T.OrthographicCamera(-extent,extent,extent,-extent,1,extent*2+60);eye.layers.set(2);
 const center=BOX.getCenter(new T.Vector3()),blocker=new T.MeshBasicMaterial({colorWrite:false,side:T.DoubleSide,blending:T.NoBlending});
 const blend={blending:T.CustomBlending,blendEquation:T.AddEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,blendEquationAlpha:T.AddEquation,blendSrcAlpha:T.OneFactor,blendDstAlpha:T.OneFactor,depthTest:false,depthWrite:false} as const;
 // The same gathering as nodes. That renderer's rows run top down and its depth from 0 to 1, so a probe's row and its
 // place in the depth map are turned over and its depth is read as it is.
 const gather=gpu?(()=>{
  const {vec2,vec4,float,uniform,attribute,positionGeometry,varying,texture,select}=gpu.tsl;
  const lightMatrix=uniform(new T.Matrix4()),direction=uniform(new T.Vector3()),material=Object.assign(new gpu.NodeMaterial(),blend) as any;
  const cell=attribute('cell','vec2').add(.5).div(vec2(nx,nz*ny)).mul(2).sub(1),l=lightMatrix.mul(vec4(positionGeometry,1));
  const at=varying(vec4(l.x.div(l.w).mul(.5).add(.5),float(.5).sub(l.y.div(l.w).mul(.5)),l.z.div(l.w),1));
  material.vertexNode=vec4(cell.x,cell.y.negate(),0,1);
  const inside=at.x.greaterThan(0).and(at.y.greaterThan(0)).and(at.x.lessThan(1)).and(at.y.lessThan(1));
  const lit=select(inside.not().or(at.z.lessThanEqual(texture(depth.depthTexture,at.xy).r.add(.001))),float(1),float(0));
  material.fragmentNode=vec4(lit,direction.mul(lit));
  return {material:material as T.Material,uniforms:{lightMatrix,direction}};
 })():undefined;
 const accumulate=gather?gather.material as T.ShaderMaterial:new T.ShaderMaterial({
  uniforms:{depthMap:{value:depth.depthTexture},lightMatrix:{value:new T.Matrix4()},direction:{value:new T.Vector3()},resolution:{value:new T.Vector2(nx,nz*ny)}},
  vertexShader:`attribute vec2 cell;uniform mat4 lightMatrix;uniform vec2 resolution;varying vec3 vLight;
   void main(){vec4 l=lightMatrix*vec4(position,1.0);vLight=l.xyz/l.w*0.5+0.5;gl_Position=vec4((cell+0.5)/resolution*2.0-1.0,0.0,1.0);gl_PointSize=1.0;}`,
  fragmentShader:`uniform sampler2D depthMap;uniform vec3 direction;varying vec3 vLight;
   void main(){
    bool inside=all(greaterThan(vLight.xy,vec2(0.0)))&&all(lessThan(vLight.xy,vec2(1.0)));
    float lit=(!inside||vLight.z<=texture2D(depthMap,vLight.xy).r+0.001)?1.0:0.0;
    gl_FragColor=vec4(lit,lit*direction);
   }`,
  ...blend,
 });
 const gathering=gather?gather.uniforms:accumulate.uniforms;
 const cloud=new T.Points(grid,accumulate);cloud.frustumCulled=false;
 const pointScene=new T.Scene();pointScene.add(cloud);const pointCamera=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const directions=Array.from({length:DIRECTIONS},(_,i)=>{const y=1-2*(i+.5)/DIRECTIONS,r=Math.sqrt(1-y*y),a=i*2.399963;return new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);});
 // Which probes round a surface are joined to one another (sky-links.ts, reachTable), worked out off the page's thread
 // for each shown state: two texels a cell, for cells from one below the grid; and a last layer of what stands over the
 // grid (sky-links.ts, COVER), which snow reads (snow.ts).
 const links=new T.Data3DTexture(new Uint8Array((nx+1)*(nz+1)*(ny+2)*8),(nx+1)*2,nz+1,ny+2);links.format=T.RGBAFormat;links.minFilter=links.magFilter=T.NearestFilter;
 // The WebGPU renderer stands a flat texture in for one never marked for upload, which a material cannot read as a volume.
 if(gpu)links.needsUpdate=true;
 // Under the WebGPU renderer the same values are nodes, which hold a `value` as well.
 const held=<V,>(value:V):{value:V}=>gpu?gpu.tsl.uniform(value):{value};
 const uniforms={uSkyVolume:(gpu?gpu.tsl.texture(volumes[0].texture):{value:volumes[0].texture}) as {value:T.Texture},uSkyReach:{value:links},uSkyMin:held(BOX.min.clone()),uSkyGrid:held(new T.Vector3(nx,ny,nz)),uSkyCell:held(CELL),uSkyReady:held(0),uSkyLinked:held(0),uSkyBounce:held(bounce)};
 const skyAtNode=gpu?gpu.tsl.wgslFn(skyAtWgsl):undefined;
 const patched=new Set<T.Material>();
 const receive=(root:T.Object3D)=>root.traverse(o=>{for(const m of materialsOf(o)){
  if(patched.has(m)||!(m instanceof T.MeshStandardMaterial)||m.transparent)continue;patched.add(m);
  addShaderFeature(m,{key:'sky-visibility',variant:'',compile:shader=>{
   Object.assign(shader.uniforms,uniforms);
   shader.vertexShader='varying vec3 vSkyWorld;\n'+after(shader.vertexShader,'project_vertex',`
    vec4 skyWorld=vec4(transformed,1.0);
    #ifdef USE_INSTANCING
     skyWorld=instanceMatrix*skyWorld;
    #endif
    vSkyWorld=(modelMatrix*skyWorld).xyz;`);
   shader.fragmentShader=`uniform highp sampler2D uSkyVolume;uniform highp sampler3D uSkyReach;uniform vec3 uSkyMin;uniform vec3 uSkyGrid;uniform float uSkyCell;uniform float uSkyReady;uniform float uSkyLinked;uniform float uSkyBounce;varying vec3 vSkyWorld;
    // The eight probes around a surface, blended as filtering would, but only those in front of it and joined to one
    // another, the group that weighs most: a probe behind the surface, or past a wall or roof beside it, stands in
    // another room or outdoors. Of two groups that weigh about the same, the one that sees less sky counts for more: in
    // the last centimetre of a floor before an outside wall the probes beyond the wall come out just ahead, which drew
    // a bright line along the wall's foot. Which corners of the cell each corner is joined to is looked up (sky-links.ts,
    // reachTable): a byte per corner, in two texels.
    vec4 skyAt(vec3 p,vec3 n){
     vec3 g=(p+n*0.35-uSkyMin)/uSkyCell-0.5,g0=floor(g),f=g-g0;
     vec4 v[8];float w[8];
     for(int k=0;k<8;k++){
      vec3 o=vec3(float(k&1),float((k>>1)&1),float((k>>2)&1)),c=clamp(g0+o,vec3(0.0),uSkyGrid-1.0),t=mix(1.0-f,f,o);
      v[k]=texelFetch(uSkyVolume,ivec2(c.x,c.z+c.y*uSkyGrid.z),0);
      w[k]=t.x*t.y*t.z*clamp(dot(uSkyMin+(c+0.5)*uSkyCell-p,n)/0.15,0.0,1.0);
     }
     int group=255;
     if(uSkyLinked>0.5){
      ivec3 cell=ivec3(g0)+1;
      ivec4 lower=ivec4(texelFetch(uSkyReach,ivec3(cell.x*2,cell.z,cell.y),0)*255.0+0.5);
      group=lower.x;
      if(group!=255){
       ivec4 upper=ivec4(texelFetch(uSkyReach,ivec3(cell.x*2+1,cell.z,cell.y),0)*255.0+0.5);
       float most=-1.0;
       for(int a=0;a<8;a++){
        int joined=a<4?lower[a]:upper[a-4];float m=0.0,open=0.0;
        for(int k=0;k<8;k++)if((joined&(1<<k))!=0){m+=w[k];open+=w[k]*v[k].r;}
        m*=m/max(m+open/${DIRECTIONS.toFixed(1)},1e-6);
        if(m>most){most=m;group=joined;}
       }
      }
     }
     vec4 s=vec4(0.0);float total=0.0;
     for(int k=0;k<8;k++)if((group&(1<<k))!=0){s+=w[k]*v[k];total+=w[k];}
     return total>1e-3?s/total:mix(mix(mix(v[0],v[1],f.x),mix(v[2],v[3],f.x),f.y),mix(mix(v[4],v[5],f.x),mix(v[6],v[7],f.x),f.y),f.z);
    }\n`+after(shader.fragmentShader,'lights_fragment_maps',`
    {
     vec3 skyN=inverseTransformDirection(normal,viewMatrix);
     vec3 skyG=(vSkyWorld+skyN*0.35-uSkyMin)/uSkyCell;
     float open=1.0,bounce=uSkyBounce;
     if(uSkyReady>0.5&&all(greaterThan(skyG,vec3(0.0)))&&all(lessThan(skyG,uSkyGrid))){
      vec4 s=skyAt(vSkyWorld,skyN)/${DIRECTIONS.toFixed(1)};
      open=clamp(s.r+2.0*dot(s.gba,skyN),0.0,1.0);bounce=uSkyBounce*mix(0.15,1.0,clamp(s.r*5.0,0.0,1.0));
     }
     vec3 overhead=iblIrradiance;
     #if defined( USE_ENVMAP ) && defined( STANDARD )
      overhead=getIBLIrradiance((viewMatrix*vec4(0.0,1.0,0.0,0.0)).xyz);
     #endif
     float skyVisible=mix(bounce,1.0,open);
     // Oak floors and warm plaster make bounced light warmer than the sky; where sunlight is traced indoors, by the colours
     // of the very surfaces round the point (sun-bounce.ts, bounceTint).
     vec3 bounceColour=vec3(1.08,.97,.84);
     #ifdef BOUNCE_TINT
      bounceColour=bounceTint(skyN,bounceColour);
     #endif
     iblIrradiance=iblIrradiance*open+overhead*bounce*bounceColour*(1.0-open);irradiance*=skyVisible;radiance*=mix(1.0,skyVisible,0.85);
     // A clear coat (car paint) sees as little of the sky indoors as the layer beneath it.
     #ifdef USE_CLEARCOAT
     clearcoatRadiance*=mix(1.0,skyVisible,0.85);
     #endif
    }`);
  },nodes:slots=>{
   // The same as nodes: the light from all round is scaled before three uses it. Not yet there: the clear coat.
   const {If,vec3,float,clamp,mix,dot,positionWorld,normalWorld,texture3D,pmremTexture,materialEnvIntensity}=slots.tsl;
   const reach=texture3D(links);
   slots.sky={low:uniforms.uSkyMin,grid:uniforms.uSkyGrid,cell:uniforms.uSkyCell,linked:uniforms.uSkyLinked,reach};
   slots.indirect.push(context=>{
    const p=positionWorld,n=normalWorld,g=p.add(n.mul(.35)).sub(uniforms.uSkyMin).div(uniforms.uSkyCell),grid=uniforms.uSkyGrid as any;
    const inside=(uniforms.uSkyReady as any).greaterThan(.5).and(g.x.greaterThan(0)).and(g.y.greaterThan(0)).and(g.z.greaterThan(0)).and(g.x.lessThan(grid.x)).and(g.y.lessThan(grid.y)).and(g.z.lessThan(grid.z));
    // The sky search runs only inside the baked grid, as a branch: a selection ran it at every pixel, sky and far
    // garden included, and threw the answer away there.
    const open=float(1).toVar(),lift=float(1).toVar();
    If(inside,()=>{
     const s=skyAtNode({p,n,low:uniforms.uSkyMin,grid,cell:uniforms.uSkyCell,linked:uniforms.uSkyLinked,volume:uniforms.uSkyVolume,reach}).div(DIRECTIONS).toVar();
     open.assign(clamp(s.x.add(dot(s.yzw,n).mul(2)),0,1));lift.assign(mix(.15,1,clamp(s.x.mul(5),0,1)));
    });
    lift.mulAssign(uniforms.uSkyBounce as any);
    const environment=world instanceof T.Scene?world.environment:null;
    const overhead=environment?pmremTexture(environment,vec3(0,1,0),float(1)).mul(Math.PI).mul(materialEnvIntensity):context.iblIrradiance;
    const visible=mix(lift,1,open),warm=vec3(1.08,.97,.84);
    context.iblIrradiance.assign(context.iblIrradiance.mul(open).add(overhead.mul(lift).mul(slots.tint?slots.tint(warm):warm).mul(open.oneMinus())));
    context.irradiance.mulAssign(visible);context.radiance.mulAssign(mix(1,visible,.85));
   });
  }});
 }});
 for(const root of receivers)receive(root);
 for(const o of occluders)o.layers.enable(2);
 let world:T.Object3D|undefined=occluders[0];while(world?.parent)world=world.parent;
 let step=-1,write=1;
 const run=(count:number)=>{
  if(!(world instanceof T.Scene))return;
  const target=renderer.getRenderTarget(),auto=renderer.autoClear,clear=renderer.getClearColor(new T.Color()),alpha=renderer.getClearAlpha();
  const shadowNeeds=renderer.shadowMap.needsUpdate,override=world.overrideMaterial,background=world.background,fog=world.fog;
  renderer.shadowMap.needsUpdate=false;renderer.setClearColor(0x000000,0);
  if(step===0){renderer.setRenderTarget(volumes[write]);renderer.clear(true,false,false);}
  for(let i=0;i<count&&step<DIRECTIONS;i++,step++){
   const d=directions[step];
   eye.position.copy(center).addScaledVector(d,extent+30);eye.lookAt(center);eye.updateMatrixWorld();
   world.overrideMaterial=blocker;world.background=null;world.fog=null;
   renderer.setRenderTarget(depth);renderer.autoClear=true;renderer.render(world,eye);
   world.overrideMaterial=override;world.background=background;world.fog=fog;
   gathering.lightMatrix.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);gathering.direction.value.copy(d);
   renderer.autoClear=false;
   renderer.setRenderTarget(volumes[write]);renderer.render(pointScene,pointCamera);
  }
  renderer.setRenderTarget(target);renderer.autoClear=auto;renderer.setClearColor(clear,alpha);renderer.shadowMap.needsUpdate=shadowNeeds;
 };
 // The links worker gets the house once, in world space, tagged with its batch; leaves and other cut-out cards let light
 // through and are left out.
 let linker:Worker|undefined,job=0;
 const solid=(o:T.Mesh)=>materialsOf(o).every(m=>!m.alphaTest),linkable=occluders.filter(solid);let linked=[...linkable,...panes];
 const shown=(o:T.Object3D)=>{for(let a:T.Object3D|null=o;a;a=a.parent)if(!a.visible)return false;return true;};
 // The two existing render targets double as a two-state cache. Never reuse a partially drawn atlas,
 // or install a worker reply belonging to a different floor. Geometry is static across visibility changes.
 type Entry={key:string;reach?:Uint8Array;complete:boolean;atlas?:Uint16Array;save?:boolean};
 const cache:(Entry|undefined)[]=[];
 let current:Entry|undefined,geometryKey='',linkedLate=false;
 // What stands over the grid for the snow (COVER) is the whole house's, even while a floor is cut away: the visibility
 // last seen from outside stands in for the roofs the cut hides.
 let outdoors=true;const outside=new WeakMap<T.Object3D,boolean>();
 const install=(entry:Entry)=>{
  if(entry.reach){links.image.data=entry.reach;links.needsUpdate=true;}
  uniforms.uSkyLinked.value=entry.reach?1:0;
 };
 // Snapshot only a completed bake, outside the camera pass. The
 // asynchronous read may finish after the next renovation or disposal.
 const persist=(entry:Entry)=>{
  if(!entry.save||!entry.complete||!renderer.readRenderTargetPixelsAsync)return;
  entry.save=false;
  const index=cache.indexOf(entry),at=job;
  if(index<0)return;
  const w=nx,h=nz*ny;
  const copy=async()=>{
   const target=volumes[index];
   const values=gpu?await (renderer as any).readRenderTargetPixelsAsync(target,0,0,w,h):
    await renderer.readRenderTargetPixelsAsync(target,0,0,w,h,new Uint16Array(w*h*4));
   if(at!==job||!(values instanceof Uint16Array))return;
   const volume=packedRows(values,w,h);
   if(!volume||!volume.some(x=>x!==0))return;
   linker?.postMessage({kind:'volume',volume,job},[volume.buffer]);
  };
  void copy().catch(()=>{});
 };
 const relink=()=>{
  if(!linker){
   linked=[...linkable,...panes,...occluders.filter(o=>!solid(o))];
   const {positions,batch,indices}=lightingGeometry(linked,true);
   const linkGrid:LinkGrid={min:BOX.min.toArray() as [number,number,number],cell:CELL,nx,ny,nz};
   linker=new Worker(new URL('./sky-links.worker.ts',import.meta.url),{type:'module'});
   // All inputs to the directional visibility bake are fixed for
   // these static batches. Keep API conventions and shader revisions apart.
   const recipe=linked.every(o=>!o.geometry.drawRange.start&&!Number.isFinite(o.geometry.drawRange.count))?
    ['sky-1',gpu?'webgpu':'webgl',MAP,DIRECTIONS].join('-'):'';
   linker.postMessage({kind:'init',positions,batch,indices,grid:linkGrid,panes:linkable.length,end:linkable.length+panes.length,recipe},[positions.buffer,batch.buffer,indices!.buffer]);
   linker.onmessage=({data}:MessageEvent<{kind:'reach';job:number;reach:Uint8Array;cacheable?:boolean;volume?:Uint16Array}>)=>{
    if(data.job!==job||!current)return;
    current.reach=data.reach;current.save=data.cacheable;
    if(!current.complete)current.atlas=data.volume;
    persist(current);
    if(current.complete){install(current);linkedLate=true;}
   };
  }
  const visible=Uint8Array.from(linked,o=>shown(o)?1:0);
  if(outdoors)linked.forEach((o,i)=>outside.set(o,!!visible[i]));
  const cover=outdoors?undefined:Uint8Array.from(linked,(o,i)=>outside.get(o)??!!visible[i]?1:0);
  linker.postMessage({kind:'visible',visible,cover,job:++job});
 };
 return {
  probes:nx*ny*nz,
  /** The uniforms that read the height standing over a point from the links' last layer (sky-links.ts, COVER). */
  cover:{uSkyReach:uniforms.uSkyReach,uSkyMin:uniforms.uSkyMin,uSkyGrid:uniforms.uSkyGrid,uSkyCell:uniforms.uSkyCell,uSkyLinked:uniforms.uSkyLinked},
  /** Whether the house is seen whole (not cut away at a floor); set before `request`. */
  set outdoors(v:boolean){outdoors=v;},
  request:()=>{
   const all=[...occluders,...panes];
   const revision=all.map(o=>{
    o.updateWorldMatrix(true,false);
    const g=o.geometry;
    return [o.id,g.id,(g.attributes.position as T.BufferAttribute).version,g.index?.version,...o.matrixWorld.elements].join(',');
   }).join('|');
   if(revision!==geometryKey){geometryKey=revision;cache.length=0;linker?.terminate();linker=undefined;}
   const key=all.map(o=>shown(o)?'1':'0').join('');
   if(step>=0&&cache[write]===current&&current?.key===key)return;
   ++job;linkedLate=false;
   const hit=cache.findIndex(e=>e?.complete&&e.key===key);
   if(hit>=0){
    current=cache[hit]!;step=-1;write=1-hit;
    uniforms.uSkyVolume.value=volumes[hit].texture;install(current);
    if(!current.reach)relink();
    return;
   }
   current=cache[write]={key,complete:false};step=0;relink();
  },
  /** Allocate both sampling targets after the GPU device is ready. */
  prepare:()=>{const r=renderer as unknown as {initRenderTarget(t:object):void};for(const v of volumes)r.initRenderTarget(v);},
  /** Lights by the sky what neither stands in its way nor belongs to the house (a season's dressing). */
  receive,
  /** Meshes that arrive after the house (the garage's cars): lit by the sky light and in its way from the next bake,
   * which the caller requests. The links worker starts again with them. */
  add:(meshes:T.Mesh[])=>{
   for(const o of meshes){receive(o);o.layers.enable(2);if(solid(o))linkable.push(o);}
   occluders.push(...meshes);linker?.terminate();linker=undefined;cache.length=0;geometryKey='';++job;
  },
  /** Compiles the bake's two shaders in the background, as a bake draws them: the blocker in place of every material in
   * the world, without fog, and the points that gather. Drawn cold, they would compile inside the first frame. */
  compileAsync:()=>{
   if(gpu||!(world instanceof T.Scene))return Promise.resolve();
   const target=renderer.getRenderTarget(),fog=world.fog,stand=new T.Mesh(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(9,3)).setAttribute('normal',new T.Float32BufferAttribute(9,3)),blocker);
   renderer.setRenderTarget(depth);world.fog=null;
   const blocked=renderer.compileAsync(stand,eye,world);world.fog=fog;
   renderer.setRenderTarget(volumes[write]);
   const gathered=renderer.compileAsync(pointScene,pointCamera);renderer.setRenderTarget(target);
   return Promise.all([blocked,gathered]).finally(()=>stand.geometry.dispose());
  },
  /** A bake is under way: what the materials show is about to be replaced. */
  get baking(){return step>=0;},
  /** Advances a bake `count` directions. A late connectivity reply also needs a fresh frame. */
  update:(count=SKY_BAKE.moving)=>{
   if(step<0){const changed=linkedLate;linkedLate=false;return changed;}
   // Retain the smaller per-frame direction budget on WebGPU.
   const saved=current?.atlas;
   if(current&&saved){
    current.atlas=undefined;
    const source=new T.DataTexture(saved as Uint16Array<ArrayBuffer>,nx,nz*ny,T.RGBAFormat,T.HalfFloatType);
    source.needsUpdate=true;
    try{
     renderer.initRenderTarget(volumes[write]);
     renderer.copyTextureToTexture(source,volumes[write].texture);
     step=DIRECTIONS;
    }catch{step=0;}finally{source.dispose();}
   }
   if(step<DIRECTIONS)run(gpu?Math.max(1,Math.round(count/3)):count);
   if(step<DIRECTIONS)return false;
   const entry=cache[write];if(!entry){step=-1;return false;}
   entry.complete=true;install(entry);persist(entry);
   // The depth map waits for the next bake as a description only, 21 MB of graphics memory lighter.
   uniforms.uSkyVolume.value=volumes[write].texture;uniforms.uSkyReady.value=1;write=1-write;step=-1;depth.dispose();return true;
  },
  dispose:()=>{++job;linker?.terminate();links.dispose();volumes.forEach(v=>v.dispose());depth.dispose();grid.dispose();accumulate.dispose();blocker.dispose();},
 };
}
