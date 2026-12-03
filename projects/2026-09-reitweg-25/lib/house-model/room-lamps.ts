import * as T from 'three';
import {addShaderFeature,after,before,hasShaderFeature,materialsOf} from './shader-features';

/**
 * The rooms' own lamps (ceiling-lights.ts, FIXTURE_LIGHTS) lit inside the surfaces' shaders, as one loop over a short
 * list, instead of as scene lights. Safari's WebGPU on an Apple GPU drew no lit surface at all once the scene held 14
 * spot lights (Extreme went flat grey); three writes each scene light into every lit shader, and these nine would make
 * 17. Here they add nothing to the light count.
 *
 * Each lamp lights a surface as three's unshadowed spot light pointing straight down does (lighting.ts): cone of
 * `angle` with `penumbra`, inverse-square falloff ending smoothly at its reach, times the surface's facing. Diffuse
 * only: the lamps are small and high, and a matt room shows little of their sheen. The path tracer still gets them as
 * spot lights (`traced`).
 */
export const ROOM_LAMP={color:'#ffd9a8',angle:Math.PI*.42,penumbra:.75,
 /** World height (m) parting the storeys: a lamp lights only surfaces on its own side of it, so an upstairs lamp's light
  * never falls through the upper floor (house lights cast no shadows) and its reach can span the room. */
 storey:3};
/** `lights`: the storey it lights, where that is not the one it hangs in (a lamp high over an open hall). */
export type Lamp={at:[number,number,number];reach:number;gain:number;lights?:'upper'|'ground'};
/** Whether a lamp lights the upper storey. */
export const lightsUpper=(l:{at:[number,number,number];lights?:'upper'|'ground'})=>l.lights?l.lights==='upper':l.at[1]>ROOM_LAMP.storey;

export function roomLamps(root:T.Object3D,lamps:Lamp[]){
 const n=lamps.length;
 const uniforms={uRoomLamps:{value:lamps.map(l=>new T.Vector4(...l.at,l.reach))},uRoomLampGain:{value:lamps.map(l=>l.gain)},uRoomLampUpper:{value:lamps.map(l=>lightsUpper(l)?1:0)},uRoomLampLight:{value:new T.Color(0,0,0)}};
 const coneCos=Math.cos(ROOM_LAMP.angle),penumbraCos=Math.cos(ROOM_LAMP.angle*(1-ROOM_LAMP.penumbra));
 const patched=new Set<T.Material>();
 let shared:any; // eslint-disable-line @typescript-eslint/no-explicit-any
 if(n)root.traverse(o=>{for(const m of materialsOf(o)){
  // Not the leaves: no room lamp reaches a tree, and their shaders already carry the backlit glow for every scene
  // light (foliage.ts); with the lamp loop on top, Safari's WebGPU drew no leaf at all (bare trees in midsummer).
  if(patched.has(m)||!(m instanceof T.MeshStandardMaterial)||m.transparent||m.userData.foliage||hasShaderFeature(m,'leaf-translucency'))continue;patched.add(m);
  addShaderFeature(m,{key:'room-lamps',variant:'',last:true,compile:shader=>{
   Object.assign(shader.uniforms,uniforms);
   // World position from the view-space one three has just made, instancing and batching included.
   shader.vertexShader='varying vec3 vRoomLampWorld;\n'+after(shader.vertexShader,'project_vertex','vRoomLampWorld=transpose(mat3(viewMatrix))*(mvPosition.xyz-viewMatrix[3].xyz);');
   shader.fragmentShader=`uniform vec4 uRoomLamps[${n}];uniform float uRoomLampGain[${n}];uniform float uRoomLampUpper[${n}];uniform vec3 uRoomLampLight;varying vec3 vRoomLampWorld;\n`+before(shader.fragmentShader,'lights_fragment_end',`
    if(uRoomLampLight.r>0.0){
     vec3 roomLampN=inverseTransformDirection(normal,viewMatrix);
     for(int i=0;i<${n};i++){
      vec3 toLamp=uRoomLamps[i].xyz-vRoomLampWorld;float d=length(toLamp);vec3 l=toLamp/max(d,1e-4);
      float cone=smoothstep(${coneCos.toFixed(6)},${penumbraCos.toFixed(6)},l.y);
      float fade=1.0-pow(d/uRoomLamps[i].w,4.0);fade=fade>0.0?fade*fade:0.0;
      float above=step(${ROOM_LAMP.storey.toFixed(2)},vRoomLampWorld.y),storey=mix(1.0-above,above,uRoomLampUpper[i]);
      irradiance+=uRoomLampLight*uRoomLampGain[i]*cone*fade*storey/max(d*d,0.01)*max(dot(roomLampN,l),0.0);
     }
    }`);
  },nodes:slots=>{
   /* eslint-disable @typescript-eslint/no-explicit-any */
   const {If,Loop,uniform,uniformArray,renderGroup,vec3,float,max,dot,mix,step,smoothstep,positionWorld,normalWorld}=slots.tsl;
   // One set of values for every material, bound once a render (as room-probes.ts): a set per material is a buffer
   // and an update per drawn object each frame.
   const {light,at,gain,upper}=shared??={light:uniform(new T.Color()).setGroup(renderGroup).onRenderUpdate(()=>uniforms.uRoomLampLight.value),
    at:uniformArray(uniforms.uRoomLamps.value,'vec4').setGroup(renderGroup),gain:uniformArray(uniforms.uRoomLampGain.value,'float').setGroup(renderGroup),
    upper:uniformArray(uniforms.uRoomLampUpper.value,'float').setGroup(renderGroup)};
   slots.indirect.push((context:any)=>{
    // A real loop with the lamps off as a branch, not one written-out term per lamp: Safari's WebGPU drew the house
    // without walls or roofs once the written-out terms reached twelve lamps (3 Dec 2026), and this keeps every
    // wall and roof shader the same size however many lamps there are.
    If(light.x.add(light.y).add(light.z).greaterThan(0),()=>{
     const sum=vec3(0).toVar(),above=step(ROOM_LAMP.storey,positionWorld.y);
     Loop(n,({i}:any)=>{
      const lamp=at.element(i),toLamp=lamp.xyz.sub(positionWorld),d=toLamp.length(),l=toLamp.div(max(d,1e-4));
      const cone=smoothstep(float(coneCos),float(penumbraCos),l.y),f=max(float(1).sub(d.div(lamp.w).pow(4)),0);
      const storey=mix(above.oneMinus(),above,upper.element(i));
      sum.addAssign(light.mul(gain.element(i)).mul(cone).mul(f.mul(f)).mul(storey).div(max(d.mul(d),.01)).mul(max(dot(normalWorld,l),0)));
     });
     context.irradiance.addAssign(sum);
    });
   });
   /* eslint-enable @typescript-eslint/no-explicit-any */
  }});
 }});
 const colour=new T.Color(ROOM_LAMP.color);
 // The same lamps as spot lights for the path tracer only: under a hidden group, so the live renderers never count them.
 const traced=new T.Group();traced.name='room-lamps-traced';traced.visible=false;traced.userData.tracedOnly=true;
 for(const l of lamps){const s=new T.SpotLight(ROOM_LAMP.color,0,l.reach,ROOM_LAMP.angle,ROOM_LAMP.penumbra,2);s.position.set(...l.at);s.target.position.set(l.at[0],l.at[1]-3,l.at[2]);s.userData.gain=l.gain;s.userData.upper=lightsUpper(l);traced.add(s,s.target);}
 return {traced,
  /** `level`: the lamps' intensity, as the evening lamps' (lighting.ts). */
  set(level:number){uniforms.uRoomLampLight.value.copy(colour).multiplyScalar(level);for(const s of traced.children)if(s instanceof T.SpotLight)s.intensity=level*s.userData.gain;},
 };
}
