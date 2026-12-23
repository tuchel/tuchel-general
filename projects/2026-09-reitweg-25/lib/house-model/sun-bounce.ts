import * as T from 'three';
import {lightingGeometry} from './mesh-storage';
import {addShaderFeature,before,materialsOf} from './shader-features';
import {PROBE_GRID} from './sky-visibility';
import {bounceGain,SUN_DEPTH_SIZE,type Grid} from './sun-bounce-core';

/** Sunlight that enters a room lands on a floor or wall and lights the rest of the room from there.
 * Every point of the sky-light grid under a roof casts rays against the house; where a ray lands on a sunlit surface,
 * that surface's colour times its sunlight arrives from the ray's direction. The tracing runs on the processor, in
 * background workers (sun-bounce-core.ts): the graphics card only reads the finished result, since Safari on Apple
 * silicon drops the WebGL context when a shader runs as long as tracing takes. Each point keeps the colour of the
 * gathered light plus its main direction, per unit of sunlight: materials scale it by the live sun's strength and
 * colour; a new sun direction re-lights the kept rays, and a new floor, renovation or level traces them again.
 * `bounces` beyond the first are traced through the grid itself, each landing lit by the bounce before (every preset that
 * bakes traces four); the rest are extrapolated from the last two (addTail), or with a single bounce a factor stands in
 * for them (bounceGain). */
const {box:BOX,cell:CELL}=PROBE_GRID;
const visibleIn=(o:T.Object3D)=>{for(let a:T.Object3D|null=o;a;a=a.parent)if(!a.visible)return false;return true;};

export function bakeSunBounce(occluders:T.Mesh[],receivers:T.Object3D[],sun:T.DirectionalLight,rays:number,bounces=1){
 const size=BOX.getSize(new T.Vector3()),nx=Math.round(size.x/CELL),ny=Math.round(size.y/CELL),nz=Math.round(size.z/CELL);
 const grid:Grid={min:BOX.min.toArray() as [number,number,number],cell:CELL,nx,ny,nz};
 // The atlases the materials read: half floats filter on every WebGL2 device, including iOS. The light atlas carries the
 // surfaces' colour below the light, so that no further texture unit is needed: Apple's GPUs give a material 16.
 const atlas=(rows:number)=>{const t=new T.DataTexture(new Uint16Array(nx*ny*nz*rows*4),nx*ny,nz*rows,T.RGBAFormat,T.HalfFloatType);t.minFilter=t.magFilter=T.LinearFilter;return t;};
 const lightTexture=atlas(2),directionTexture=atlas(1);
 const uniforms={uBounceLight:{value:lightTexture},uBounceDirection:{value:directionTexture},uBounceSun:{value:new T.Color(0,0,0)},
  uBounceMin:{value:BOX.min.clone()},uBounceGrid:{value:new T.Vector3(nx,ny,nz)},uBounceCell:{value:CELL},uBounceReady:{value:0}};
 const patched=new Set<T.Material>();
 let shared:any; // eslint-disable-line @typescript-eslint/no-explicit-any
 const receive=(root:T.Object3D)=>root.traverse(o=>{for(const m of materialsOf(o)){
  if(patched.has(m)||!(m instanceof T.MeshStandardMaterial)||m.transparent)continue;patched.add(m);
  addShaderFeature(m,{key:'sun-bounce',variant:'',compile:shader=>{
   Object.assign(shader.uniforms,uniforms);
   shader.vertexShader='varying vec3 vBounceWorld;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
    vec4 bounceWorld=vec4(transformed,1.0);
    #ifdef USE_INSTANCING
     bounceWorld=instanceMatrix*bounceWorld;
    #endif
    vBounceWorld=(modelMatrix*bounceWorld).xyz;`);
   shader.fragmentShader=`#define BOUNCE_TINT
    uniform sampler2D uBounceLight;uniform sampler2D uBounceDirection;uniform vec3 uBounceSun;uniform vec3 uBounceMin;uniform vec3 uBounceGrid;uniform float uBounceCell;uniform float uBounceReady;varying vec3 vBounceWorld;
    // Block 1 is the second grid down the atlas: the surfaces' colour, below the light.
    vec4 bounceAt(sampler2D t,vec3 g,float block){
     float j0=clamp(floor(g.y),0.0,uBounceGrid.y-1.0),j1=min(j0+1.0,uBounceGrid.y-1.0);
     vec2 xz=clamp(g.xz+0.5,vec2(0.5),uBounceGrid.xz-0.5),atlas=vec2(textureSize(t,0));xz.y+=block*uBounceGrid.z;
     return mix(texture(t,vec2(j0*uBounceGrid.x+xz.x,xz.y)/atlas),texture(t,vec2(j1*uBounceGrid.x+xz.x,xz.y)/atlas),clamp(g.y-j0,0.0,1.0));
    }
    // The colour light takes on going round a room, for the sky light bounced indoors (sky-visibility.ts), at the
    // brightness of the fallback: halfway between one bounce off surfaces of reflectance ρ and all of them, ρ/(1 − ρ) per
    // colour channel. All of them alone outdo the owner's photographs of the guest study, whose camera balanced some of
    // the warmth away.
    vec3 bounceTint(vec3 n,vec3 fallback){
     vec3 g=(vBounceWorld+n*0.35-uBounceMin)/uBounceCell-0.5;
     if(uBounceReady<0.5||any(lessThan(g,vec3(-0.5)))||any(greaterThan(g,uBounceGrid-0.5)))return fallback;
     vec4 t=bounceAt(uBounceLight,g,1.0);if(t.w<1e-3)return fallback;
     const vec3 Y=vec3(0.2126,0.7152,0.0722);
     vec3 rho=min(t.rgb/t.w,vec3(0.85)),all=rho/(1.0-rho),m=0.5*(rho/max(dot(rho,Y),1e-4)+all/max(dot(all,Y),1e-4));
     return m*dot(fallback,Y);
    }\n`+before(shader.fragmentShader,'lights_fragment_end',`
    if(uBounceReady>0.5){
     vec3 bounceN=inverseTransformDirection(normal,viewMatrix),g=(vBounceWorld+bounceN*0.35-uBounceMin)/uBounceCell-0.5;
     if(all(greaterThan(g,vec3(-0.5)))&&all(lessThan(g,uBounceGrid-0.5))){
      vec4 d=bounceAt(uBounceDirection,g,0.0);
      // First-order spherical harmonics: the gathered light's average colour, stronger on the side it comes from.
      if(d.w>1e-6)iblIrradiance+=uBounceSun*bounceAt(uBounceLight,g,0.0).rgb*max(0.0,1.0+2.0*dot(d.xyz,bounceN)/d.w);
     }
    }`);
  },nodes:slots=>{
   // The same as nodes, from the same atlases.
   /* eslint-disable @typescript-eslint/no-explicit-any */
   const {If,texture,uniform,renderGroup,vec2,vec3,float,clamp,floor,min,max,mix,dot,select,positionWorld,normalWorld}=slots.tsl;
   // One set of values and textures for every material, bound once a render (as room-probes.ts), not a set per material.
   const {ready,sunlight,maps}=shared??={ready:uniform(0).setGroup(renderGroup).onRenderUpdate(()=>uniforms.uBounceReady.value),
    sunlight:uniform(new T.Color()).setGroup(renderGroup).onRenderUpdate(()=>uniforms.uBounceSun.value),
    maps:new Map([directionTexture,lightTexture].map(t=>[t,texture(t).setUpdateMatrix(false)]))};
   const Y=vec3(.2126,.7152,.0722);
   const at=(t:T.DataTexture,g:any,block:number)=>{
    const j0=clamp(floor(g.y),0,ny-1),j1=min(j0.add(1),ny-1),xz=clamp(g.xz.add(.5),vec2(.5),vec2(nx-.5,nz-.5)).add(vec2(0,block*nz)),size=vec2(t.image.width,t.image.height);
    const read=(j:any)=>maps.get(t).sample(vec2(j.mul(nx).add(xz.x),xz.y).div(size)).level(0);
    return mix(read(j0),read(j1),clamp(g.y.sub(j0),0,1));
   };
   const g=positionWorld.add(normalWorld.mul(.35)).sub(BOX.min).div(CELL).sub(.5);
   const inside=ready.greaterThan(.5).and(min(g.x,min(g.y,g.z)).greaterThan(-.5)).and(g.x.lessThan(nx-.5)).and(g.y.lessThan(ny-.5)).and(g.z.lessThan(nz-.5));
   // The atlases are read only inside the baked box, as a branch: a selection read all six at every pixel, the sky's
   // and the far garden's included.
   slots.indirect.push(context=>{
    If(inside,()=>{
     const d=at(directionTexture,g,0),toward=max(0,float(1).add(dot(d.xyz,normalWorld).mul(2).div(max(d.w,1e-6))));
     If(d.w.greaterThan(1e-6),()=>{context.iblIrradiance.addAssign(at(lightTexture,g,0).rgb.mul(sunlight).mul(toward));});
    });
   });
   slots.tint=fallback=>{
    const tinted=vec3(fallback).toVar();
    If(inside,()=>{
     const t=at(lightTexture,g,1),rho=min(t.rgb.div(max(t.w,1e-3)),vec3(.85)),all=rho.div(rho.oneMinus());
     const m=rho.div(max(dot(rho,Y),1e-4)).add(all.div(max(dot(all,Y),1e-4))).mul(.5);
     tinted.assign(select(t.w.greaterThan(1e-3),m.mul(dot(fallback,Y)),fallback));
    });
    return tinted;
   };
   /* eslint-enable @typescript-eslint/no-explicit-any */
  }});
 }});
 for(const root of receivers)receive(root);

 // Workers start on the first request: each gets the house once, in world space, tagged with its batch.
 let workers:Worker[]=[],leaderOnly=false,job=0,busy=false,pending=false,fresh=false,sent='';
 const start=()=>{
  const {positions,batch,indices}=lightingGeometry(occluders,true,true);
  const albedo=new Float32Array(occluders.length*3);
  occluders.forEach((o,b)=>{
   const m=materialsOf(o)[0] as T.MeshStandardMaterial,c=(m.userData.albedo??m.color??new T.Color(.5,.5,.5)) as T.Color;
   albedo.set([Math.min(c.r,.9),Math.min(c.g,.9),Math.min(c.b,.9)],b*3);
  });
  // Two cores stay free for the page; a phone's six cores give it four workers at most.
  const parts=Math.max(1,Math.min(4,(navigator.hardwareConcurrency||4)-2));
  // The first worker gathers each bounce from the others over message ports, so bounces never pass through the page.
  // One 4 MiB sun map for the whole group on isolated hosts. The first worker tells
  // the others when it is readable. Only one job can run at a time.
  leaderOnly=parts>1&&typeof SharedArrayBuffer!=='undefined'&&positions.buffer instanceof SharedArrayBuffer;
  const depth=leaderOnly?new Float32Array(new SharedArrayBuffer(SUN_DEPTH_SIZE*4)):undefined;
  const channels=Array.from({length:parts-1},()=>new MessageChannel());
  workers=Array.from({length:parts},(_,part)=>{
   const w=new Worker(new URL('./sun-bounce.worker.ts',import.meta.url),{type:'module'});
   const peers=part===0?channels.map(c=>c.port1):[channels[part-1].port2];
   w.postMessage({kind:'init',positions,batch,indices,albedo,grid,rays,part,parts,bounces,peers,depth},peers);
   if(part===0)w.onmessage=({data}:MessageEvent<{kind:'atlas';job:number;light:Uint16Array;direction:Uint16Array}>)=>{
    if(data.job!==job)return;
    lightTexture.image.data=data.light;directionTexture.image.data=data.direction;lightTexture.needsUpdate=directionTexture.needsUpdate=true;
    uniforms.uBounceReady.value=1;busy=false;fresh=true;
   };
   return w;
  });
 };
 const send=()=>{
  if(!workers.length)start();
  const visible=Uint8Array.from(occluders,o=>visibleIn(o)?1:0),key=visible.join('');
  const targets=leaderOnly?[workers[0]]:workers;
  if(key!==sent){sent=key;for(const w of targets)w.postMessage({kind:'geometry',visible});}
  const s=sun.position.clone().sub(sun.target.position).normalize();
  job++;busy=true;pending=false;
  for(const w of targets)w.postMessage({kind:'sun',sun:s.toArray(),job});
 };
 return {
  /** Starts a fresh bake after the current one; call when the sun or the shown geometry changes. */
  request:()=>{pending=true;},
  get baking(){return pending||busy;},
  /** Lights by the bounce what is not part of the house (a season's dressing). */
  receive,
  /** Meshes that arrive after the house (the garage's cars): lit by the bounced light and part of what it bounces off.
   * The workers start again with them, and a fresh bake follows. */
  add:(meshes:T.Mesh[],lit:T.Object3D[])=>{
   for(const root of lit)receive(root);
   occluders.push(...meshes);
   for(const w of workers)w.terminate();
   workers=[];sent='';job++;busy=false;pending=true;
  },
  /** Keeps the sun's strength live and starts waiting bakes; true when a finished result was swapped in. */
  update:()=>{
   uniforms.uBounceSun.value.copy(sun.color).multiplyScalar(sun.intensity*bounceGain(bounces));
   if(pending&&!busy)send();
   if(!fresh)return false;fresh=false;return true;
  },
  dispose:()=>{workers.forEach(w=>w.terminate());lightTexture.dispose();directionTexture.dispose();},
 };
}
