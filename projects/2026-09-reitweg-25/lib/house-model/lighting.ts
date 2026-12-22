import * as T from 'three';
import {Sky} from 'three/addons/objects/Sky.js';
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {sunStudyReading,sunDirection,type SunStudy} from './sun-position';
import {CLOUDS,type Clouds} from './clouds';
import {SHADOW_RANGE,packShadow,softShadowFilter} from './soft-shadows';
import {FIXTURE_LIGHTS,FITTINGS} from './ceiling-lights';
import {roomLamps} from './room-lamps';
import type {FarLight} from './alpine-terrain';

/** One sky drives everything: the visible sky, image-based light and reflections,
 * sun colour and strength, haze and exposure. Sky scattering follows three's
 * Preetham sky (r186); direct sunlight uses Kasten–Young air mass extinction. */
export const SKY={turbidity:3,rayleigh:1.4,mie:.005,g:.8,clouds:.22};
/** Light over lying snow (snow.ts), at its full: the air a little hazier and the sky paler toward the horizon, the sun a
 * little softer against a sky light that keeps more of its blue, so shadows on snow read blue; the ground returns
 * `ground` of the light that falls on it, where lawn and paving return about 15%; and the view is exposed by `exposure`
 * more, as a photographer opens up for snow so that it reads white. */
/** While snow falls (snowfall.ts): cloud closes the sky (`coverage`, `density` of the calculated sky's own clouds), `sun`
 * of the sunlight comes through it, the sky light loses its colour (`saturation`), and the
 * view is exposed by `exposure` less than so dim a sun would ask, so that the day reads grey. */
export const OVERCAST={coverage:1,density:.9,sun:.1,saturation:.3,exposure:.78};
export const WINTER={turbidity:3.8,mie:.007,sun:.9,saturation:.8,ground:[.6,.64,.7],exposure:1.2};
const totalRayleigh=[5.804542996261093e-6,1.3562911419845635e-5,3.0265902468824876e-5];
const mieConst=[1.8399918514433978e14,2.7798023919660528e14,4.0790479543861094e14];
const clamp=T.MathUtils.clamp;

/** Linear sky radiance for a direction, excluding sun disc and clouds (a port of Sky.SkyShader). */
/** A deep blue night sky; the Preetham model alone fades to grey. Shared with the sky shader. */
const NIGHT=[.0006,.0012,.003];
const nightSky=`texColor+=vec3(${NIGHT.join(',')})*(1.0-smoothstep(-0.1,0.05,vSunDirection.y));`;
/** Twilight. The calculated sky ends with the sun at 2 degrees below the horizon and leaves an even gray. The real one goes
 * on for forty minutes: the whole sky a deep blue, and over the place where the sun went down a band of orange under
 * rose that sinks and narrows, where `clear` takes the blue out. `body` and `glow` are the strengths of the two for a sun `y` high (sine of its elevation). */
export const TWILIGHT={blue:[.0014,.0048,.018],warm:[1,.36,.07],rose:[.5,.14,.12],low:.13,rosy:[.17,.11],glow:.17,clear:[1,.8,.3]};
export function twilight(y:number){
 const e=Math.asin(clamp(y,-1,1))*180/Math.PI,s=T.MathUtils.smoothstep;
 return {body:(1-s(e,-1.5,2.5))*s(e,-13,-4),glow:TWILIGHT.glow*(1-s(e,-2.2,.5))*Math.exp(Math.min(0,e+2)/2.1)*s(e,-14,-8)};
}
const v3=(c:number[])=>`vec3(${c.join(',')})`;
const twilightSky=`{float up=max(direction.y,0.0),toward=0.5+0.5*dot(normalize(direction.xz+vec2(1e-5)),normalize(vSunDirection.xz+vec2(1e-5))),low=1.0-up;
 texColor+=${v3(TWILIGHT.blue)}*uTwilight.x*(0.75+0.7*low*low*low);texColor*=mix(vec3(1.0),${v3(TWILIGHT.clear)},uTwilight.x*toward*toward*exp(-up*5.0));
 texColor+=uTwilight.y*(${v3(TWILIGHT.warm)}*exp(-up/${TWILIGHT.low})*pow(toward,4.0)+${v3(TWILIGHT.rose)}*exp(-pow((up-${TWILIGHT.rosy[0]})/${TWILIGHT.rosy[1]},2.0))*toward*toward);}`;
/** The night sky above the garden: the moon where it stands for the date and
 * hour (sun-position.ts, moonPosition), its lit side turned to the sun. The moon is drawn at `MOON.scale` times its true
 * half-degree so that its phase reads on a screen; by day it is the pale disc seen in a blue sky. Drawn with the sky, in
 * the same pass. */
export const MOON={scale:1.5,radius:.2725,/** Its lit surface against the June noon zenith sky. */brightness:.35};
const celestial=`
{
 if(dot(direction,uMoon.xyz)>0.999){
  vec3 mx=normalize(cross(vec3(0.0,1.0,0.0),uMoon.xyz)),my=cross(uMoon.xyz,mx);
  vec2 q=vec2(dot(direction,mx),dot(direction,my))/${Math.sin(MOON.radius*MOON.scale*Math.PI/180).toFixed(6)};float r2=dot(q,q);
  if(r2<1.0){
   vec3 n=q.x*mx+q.y*my-sqrt(1.0-r2)*uMoon.xyz;
   // Maria: broad darker patches, fixed on the disc.
   float seas=0.82+0.18*sin(q.x*5.1+1.3)*sin(q.y*4.3-0.7)+0.08*sin(q.x*11.0-q.y*9.0);
   texColor+=uMoon.w*seas*(smoothstep(-0.04,0.12,dot(n,vSunDirection))+0.012)*(1.0-smoothstep(0.86,1.0,r2))*smoothstep(-0.01,0.06,direction.y);
  }
 }
}`;
export function skyRadiance(dir:T.Vector3,sun:T.Vector3,out=new T.Color()){
 const night=1-T.MathUtils.smoothstep(sun.y,-.1,.05);
 const sunE=1000*Math.max(0,1-Math.exp(-((1.6110731556870734-Math.acos(clamp(sun.y,-1,1)))/1.5)));
 const zenith=Math.acos(Math.max(0,dir.y)),inverse=1/(Math.cos(zenith)+.15*Math.pow(93.885-zenith*180/Math.PI,-1.253));
 const cosT=dir.dot(sun),rPhase=3/(16*Math.PI)*(1+Math.pow(cosT*.5+.5,2)),g2=SKY.g*SKY.g;
 const mPhase=(1-g2)/(4*Math.PI*Math.pow(1-2*SKY.g*cosT+g2,1.5)),fade=clamp(Math.pow(1-sun.y,5),0,1);
 const dusk=twilight(sun.y),up=Math.max(dir.y,0),flat=Math.hypot(dir.x,dir.z)*Math.hypot(sun.x,sun.z),toward=.5+.5*(flat>1e-6?(dir.x*sun.x+dir.z*sun.z)/flat:0);
 const glow=Math.exp(-up/TWILIGHT.low)*toward**4,clear=dusk.body*toward**2*Math.exp(-up*5),rosy=Math.exp(-(((up-TWILIGHT.rosy[0])/TWILIGHT.rosy[1])**2))*toward**2;
 const c=[0,1,2].map(i=>{
  const bR=totalRayleigh[i]*SKY.rayleigh,bM=.434*(.2*SKY.turbidity*10e-18)*mieConst[i]*SKY.mie;
  const fex=Math.exp(-(bR*8.4e3*inverse+bM*1.25e3*inverse)),ratio=(bR*rPhase+bM*mPhase)/(bR+bM);
  const lin=Math.pow(sunE*ratio*(1-fex),1.5)*((1-fade)+fade*Math.pow(sunE*ratio*fex,.5));
  return ((lin+.1*fex)*.04+[0,.0003,.00075][i]+NIGHT[i]*night+TWILIGHT.blue[i]*dusk.body*(.75+.7*(1-up)**3))*T.MathUtils.lerp(1,TWILIGHT.clear[i],clear)+dusk.glow*(TWILIGHT.warm[i]*glow+TWILIGHT.rose[i]*rosy);
 });
 return out.setRGB(c[0],c[1],c[2]);
}
/** Cosine-weighted sky irradiance on a horizontal surface. */
const hemisphere=Array.from({length:96},(_,i)=>{const y=1-(i+.5)/96,r=Math.sqrt(1-y*y),a=i*2.399963;return new T.Vector3(Math.cos(a)*r,y,Math.sin(a)*r);});
export function skyIrradiance(sun:T.Vector3){
 const sum=new T.Color(),c=new T.Color();
 for(const d of hemisphere)sum.add(skyRadiance(d,sun,c).multiplyScalar(d.y));
 return sum.multiplyScalar(2*Math.PI/hemisphere.length);
}
/** Direct sun transmittance per channel from air mass (Kasten & Young 1989). */
export function sunTransmittance(elevation:number){
 if(elevation<-.833)return new T.Color(0,0,0);
 const h=Math.max(elevation,-.5),mass=1/(Math.sin(h*Math.PI/180)+.50572*Math.pow(h+6.07995,-1.6364));
 return new T.Color(Math.exp(-.14*mass),Math.exp(-.22*mass),Math.exp(-.38*mass));
}
const luminance=(c:T.Color)=>.2126*c.r+.7152*c.g+.0722*c.b;
const NOON=new T.Vector3(...sunDirection(171,65)).normalize(),noonSky=luminance(skyIrradiance(NOON));
const noonSun=luminance(sunTransmittance(65));
/** Sun strength in sky units: 4:1 direct to diffuse on a horizontal surface at a June noon. */
const SUN_SCALE=4*noonSky/(noonSun*Math.sin(65*Math.PI/180));
const NOON_KEY=noonSky*5;
/** Exposure that places an 18% grey card at 0.25 linear under the June noon key. */
const NOON_EXPOSURE=.25/(.18/Math.PI*NOON_KEY);
/** How much further the eye opens in twilight than by the general rule, which left the garden black under a bright sky. */
const DUSK_EXPOSURE=1.55;

/** Moonlight: once the sun is `dark` degrees below the horizon (from sunset to the end of civil twilight it fades in), the
 * sun's own light stands where the moon does and shines with its light, so the garden has moon shadows, and the same
 * shadow map and bounced light serve both. A full moon high in the sky lights the ground `full` times as brightly as
 * the night sky does, far less than in nature's ratio and enough for shadows to read; the light follows the lit share
 * of the disc and fades as the moon nears the horizon (`rise`, degrees). The eye adapts to it almost wholly (`adapt`,
 * against the day's partial adaptation), so a moonlit night reads a little brighter than a moonless one, and darker
 * than sunset. */
export const MOONLIGHT={full:.9,dark:[-6,-.833] as const,rise:[0,10] as const,adapt:.85,color:[.62,.76,1] as const};
const moonless=luminance(skyIrradiance(new T.Vector3(0,-1,0)));
/** Rooms are exposed up to about two and a half stops brighter than outdoors, as a photographer would, by how little sky
 * the camera sees (walk.ts): 5.5× in a closed room, so white walls read white, easing to 1× once a fifth of the sky is
 * open, so a terrace or the eaves are exposed as outdoors. */
const ROOM_BOOST=4.5;
export const roomExposure=(openness:number)=>1+ROOM_BOOST*(1-T.MathUtils.smoothstep(openness,.03,.2));
/** How far indoors a room exposure puts the camera: 0 outdoors, 1 in a closed room (the interior finish, look.ts). */
export const indoorOf=(room:number)=>T.MathUtils.clamp((room-1)/ROOM_BOOST,0,1);
/** The brightest the drawn sky gets. Its sun's disc is worth 60,800 before the sky's own glow round a low sun is added; a
 * half-float image holds 65,504, and one pixel past that spread through the bloom as a black square over the sunset.
 * Half as bright still blooms and flares, in the disc's own colour. */
export const SUN_DISC=32000;
/** The brightest haze, as a multiple of a white wall lit by the sun and sky of the moment. */
export const HAZE_CAP=2;
export type LightReading=ReturnType<typeof sunStudyReading>&{exposure:number;dusk:number;daylight:number;key:number};
/** `clouds` (Extreme) replaces the sky's flat cloud layer with ray-marched cumulus (clouds.ts), in the visible sky and in
 * the sky light. */
/** What the sky needs from `three/webgpu`, `three/tsl` and three's node sky to be drawn by the WebGPU renderer. */
export type LightingGPU={
 SkyMesh:new()=>T.Mesh;tsl:typeof import('three/tsl');
 CubeRenderTarget:new(size:number,options:object)=>T.WebGLCubeRenderTarget;
 PMREMGenerator:new(renderer:never)=>Pick<T.PMREMGenerator,'fromCubemap'|'fromScene'|'dispose'>;
 NodeMaterial?:new()=>T.Material;QuadMesh?:new(material:T.Material)=>{render(renderer:unknown):void};
};
type Uniforms=Record<string,{value:any}>; // eslint-disable-line @typescript-eslint/no-explicit-any
export function createLighting(renderer:T.WebGLRenderer,scene:T.Scene,root:T.Object3D,options:{shadowSize:number;clouds?:Clouds;/** Shadows that soften with distance (soft-shadows.ts). */soft?:boolean;/** Drawn by the WebGPU renderer. */gpu?:LightingGPU}){
 const clouds=options.clouds,gpu=options.gpu;
 // The node sky keeps the same values as the shader sky, on itself.
 const makeSky=()=>(gpu?new gpu.SkyMesh():new Sky()) as Sky,valuesOf=(s:Sky):Uniforms=>gpu?s as unknown as Uniforms:s.material.uniforms;
 const sky=makeSky();sky.name='calculated-sun-sky';sky.userData.skipPhotographic=true;sky.scale.setScalar(20000);sky.frustumCulled=false;scene.add(sky);
 const envSky=makeSky();envSky.scale.setScalar(20000);const envScene=new T.Scene();envScene.add(envSky);
 // Image light: skylight is less saturated than the visible sky, and the ground below the
 // horizon returns neutral bounce light (lawn, paving and floors averaged) instead of Preetham's dark lower sphere.
 const ground:{value:T.Color}=gpu?gpu.tsl.uniform(new T.Color()):{value:new T.Color()},saturation:{value:number}=gpu?gpu.tsl.uniform(.55):{value:.55};
 // The moon's direction and the radiance of its lit surface; no direction while it is below the horizon.
 const moon={value:new T.Vector4()},moonRadiance=MOON.brightness*luminance(skyRadiance(new T.Vector3(0,1,0),NOON));
 const evening={value:new T.Vector2()};
 for(const [s,disc] of [[sky,1],[envSky,0]] as const){
  const env=disc===0;
  if(gpu){
   // The same additions as nodes: the night's blue, and for the image light its saturation and the ground's return.
   const {vec2,vec3,vec4,float,normalize,smoothstep,mix,dot,cross,sin,sqrt,max,exp,select,uniform,positionWorld,cameraPosition}=gpu.tsl,material=s.material as unknown as {colorNode:ReturnType<typeof vec4>};
   const direction=normalize(positionWorld.sub(cameraPosition)),toSun=normalize(valuesOf(s).sunPosition as unknown as ReturnType<typeof vec3>),sunUp=toSun.y;
   let colour=material.colorNode.rgb.add(vec3(...NIGHT).mul(float(1).sub(smoothstep(-.1,.05,sunUp))));
   // Twilight, as `twilightSky` draws it.
   {const t=uniform(evening.value),up=max(direction.y,0),toward=dot(normalize(direction.xz.add(1e-5)),normalize(toSun.xz.add(1e-5))).mul(.5).add(.5),away=up.sub(TWILIGHT.rosy[0]).div(TWILIGHT.rosy[1]);
    colour=colour.add(vec3(...TWILIGHT.blue as [number,number,number]).mul(t.x).mul(float(1).sub(up).pow(3).mul(.7).add(.75)));
    colour=colour.mul(mix(vec3(1),vec3(...TWILIGHT.clear as [number,number,number]),t.x.mul(toward.mul(toward)).mul(exp(up.mul(-5)))));
    colour=colour.add(vec3(...TWILIGHT.warm as [number,number,number]).mul(exp(up.div(-TWILIGHT.low))).mul(toward.pow(4)).add(vec3(...TWILIGHT.rose as [number,number,number]).mul(exp(away.mul(away).negate())).mul(toward.mul(toward))).mul(t.y));}
   // The moon, as `celestial` draws them.
   if(!env){
    const m=uniform(moon.value),mx=normalize(cross(vec3(0,1,0),m.xyz)),my=cross(m.xyz,mx),q=vec2(dot(direction,mx),dot(direction,my)).div(Math.sin(MOON.radius*MOON.scale*Math.PI/180)),r2=dot(q,q);
    const facing=mx.mul(q.x).add(my.mul(q.y)).sub(m.xyz.mul(sqrt(max(float(1).sub(r2),0)))),seas=sin(q.x.mul(5.1).add(1.3)).mul(sin(q.y.mul(4.3).sub(.7))).mul(.18).add(.82).add(sin(q.x.mul(11).sub(q.y.mul(9))).mul(.08));
    const disc=m.w.mul(seas).mul(smoothstep(-.04,.12,dot(facing,toSun)).add(.012)).mul(float(1).sub(smoothstep(.86,1,r2))).mul(smoothstep(-.01,.06,direction.y));
    colour=colour.add(select(dot(direction,m.xyz).greaterThan(.999).and(r2.lessThan(1)),disc,float(0)));
   }
   if(clouds){const cloud=clouds.toward(gpu.tsl,direction);colour=colour.mul(cloud.a).add(cloud.rgb);}
   if(env){colour=mix(vec3(dot(colour,vec3(.2126,.7152,.0722))),colour,saturation as never);colour=mix(colour,ground as never,smoothstep(0,-.06,direction.y));}
   if(!env){const c=colour;colour=c.mul(float(SUN_DISC).div(max(max(c.r,c.g),max(c.b,1))).min(1));}
   material.colorNode=vec4(colour,1);
  }
  else s.material.onBeforeCompile=shader=>{
   shader.uniforms.uTwilight=evening;shader.fragmentShader='uniform vec2 uTwilight;\n'+shader.fragmentShader;
   if(env){shader.uniforms.uGround=ground;shader.uniforms.uEnvSaturation=saturation;shader.fragmentShader='uniform vec3 uGround;uniform float uEnvSaturation;\n'+shader.fragmentShader;}
   else{shader.uniforms.uMoon=moon;shader.fragmentShader='uniform vec4 uMoon;\n'+shader.fragmentShader;}
   if(clouds){shader.uniforms.uClouds={value:clouds.sky};shader.fragmentShader=shader.fragmentShader.replace('void main() {','uniform sampler2D uClouds;\n'+clouds.sample+'\nvoid main() {');}
   shader.fragmentShader=shader.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );',nightSky+twilightSky+(env?'':celestial)+(clouds?'\n{vec4 cloud=cloudsToward(direction);texColor=texColor*cloud.a+cloud.rgb;}':'')+(env?'\ntexColor=mix(vec3(dot(texColor,vec3(0.2126,0.7152,0.0722))),texColor,uEnvSaturation);texColor=mix(texColor,uGround,smoothstep(0.0,-0.06,direction.y));':`\ntexColor*=min(1.0,${SUN_DISC.toFixed(1)}/max(max(texColor.r,texColor.g),max(texColor.b,1.0)));`)+'\ngl_FragColor = vec4( texColor, 1.0 );');
  };
  if(!gpu)s.material.customProgramCacheKey=()=>(env?'reitweg-env-sky':'reitweg-sky')+(clouds?'-clouds':'');
  const u=valuesOf(s);u.turbidity.value=SKY.turbidity;u.rayleigh.value=SKY.rayleigh;u.mieCoefficient.value=SKY.mie;u.mieDirectionalG.value=SKY.g;u.showSunDisc.value=disc;u.cloudCoverage.value=clouds?0:SKY.clouds;
  // The clouds stand still: three's sky for the WebGPU renderer would drift them with its own clock, and a still frame's
  // average would smear them.
  if(gpu)u.cloudSpeed.value=0;u.cloudDensity.value=.35;}
 const cubeTarget=gpu?new gpu.CubeRenderTarget(128,{type:T.HalfFloatType}):new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType}),cubeCamera=new T.CubeCamera(.1,40000,cubeTarget);
 const pmrem=gpu?new gpu.PMREMGenerator(renderer as never):new T.PMREMGenerator(renderer);let envTarget:T.WebGLRenderTarget|null=null,envDirty=true,envAt=0;
 const sun=new T.DirectionalLight('#fff4de',3);sun.name='sun';sun.castShadow=true;
 // The softened lookup, which the WebGPU renderer takes as the shadow's own filter rather than as a change to three's shaders.
 if(gpu&&options.soft)(sun.shadow as unknown as {filterNode:unknown}).filterNode=softShadowFilter(gpu.tsl);
 sun.shadow.mapSize.set(options.shadowSize,options.shadowSize);sun.shadow.radius=2.2;sun.shadow.blurSamples=12;
 scene.add(sun,sun.target);
 scene.fog=new T.Fog('#dce4e2',500,5960);
 // Interior lamps: recessed ceiling lights and lamp discs, on as daylight fades.
 // One set of lights at every hour: the lamps and the sun stay in the scene and are dimmed to nothing, by day and after
 // sunset. A light switched off changes every lit material's shader, and the first dusk and the first night each
 // held the page for seconds while some forty were made ready.
 const lamps=new T.Group();lamps.name='evening-interior-light';root.add(lamps);
 // The ground floor's recessed lights, lit inside the surfaces' shaders with the fittings' lamps (room-lamps.ts): as
 // scene lights each wrote a whole light's shading into every lit shader, eight times over. Diffuse only, as those are.
 const DOWNLIGHTS=[[-2.2,2.66,5],[2.3,2.66,5],[-2.2,2.66,8.3],[2.3,2.66,8.3],[3,2.45,1.7],[-4,2.45,-5.4],[-14,2.35,4.4],[-22,2.4,15]].map(at=>({at:at as [number,number,number],reach:11,gain:1}));
 // The upper rooms' and the garden bedroom's (ceiling-lights.ts) are lit inside the surfaces' shaders, not as more scene
 // lights: Safari's WebGPU drew nothing lit with 14 spot lights (room-lamps.ts).
 const rooms=roomLamps(root,[...DOWNLIGHTS,...(FITTINGS.mesh?FIXTURE_LIGHTS:[])]);lamps.add(rooms.traced);
 const spills:T.Material[]=[],lampMaterials:T.MeshStandardMaterial[]=[],lines:{material:T.LineBasicMaterial;base:T.Color}[]=[],backdrops:T.Object3D[]=[];
 root.traverse(o=>{
  const mats=(o as T.Mesh).material?(Array.isArray((o as T.Mesh).material)?(o as T.Mesh).material as T.Material[]:[(o as T.Mesh).material as T.Material]):[];
  for(const m of mats){
   if(m instanceof T.MeshStandardMaterial&&m.userData.lamp&&!lampMaterials.includes(m))lampMaterials.push(m);
   if(m.userData.lampSpill&&!spills.includes(m))spills.push(m);
   if(m instanceof T.LineBasicMaterial&&!lines.some(l=>l.material===m))lines.push({material:m,base:m.color.clone()});
  }
  if(o.userData.scenicBackdrop)backdrops.push(o);
 });
 const sunVector=new T.Vector3(),lightVector=new T.Vector3(),horizon=new T.Color(),view=new T.Vector3(),probe=new T.Vector3(),winterGround=new T.Color(...WINTER.ground);
 let reading:LightReading|undefined,room=1,viewAzimuth=NaN,cloudsAll=false;
 const updateFog=(azimuth:number)=>{
  if(!scene.fog)return;viewAzimuth=azimuth;
  probe.set(Math.cos(azimuth),.035,Math.sin(azimuth)).normalize();
  hazeToward(probe,horizon);
  scene.fog.color.copy(horizon);
 };
 /** The air's colour toward a direction near the horizon. */
 const hazeToward=(direction:T.Vector3,out:T.Color,sunAt=sunVector,key=reading?.key??Infinity)=>{
  skyRadiance(direction,sunAt,out);
  // Toward a low sun the horizon glows many times brighter than anything the sun still lights, and haze of that colour
  // whites out the tree line. Haze is lit by the same light as the ground: it is held to the brightness of a white wall
  // in that light (HAZE_CAP), keeping its colour.
  const cap=HAZE_CAP*key/Math.PI,lum=luminance(out);if(lum>cap)out.multiplyScalar(cap/lum);
  return out;
 };
 const apply=(study:SunStudy,snow=0,overcast=0):LightReading=>{
  const r=sunStudyReading(study);
  sunVector.set(...sunDirection(r.azimuth,r.apparentElevation)).normalize();
  for(const s of [sky,envSky]){const u=valuesOf(s);u.sunPosition.value.copy(sunVector);u.turbidity.value=T.MathUtils.lerp(SKY.turbidity,WINTER.turbidity,snow);u.mieCoefficient.value=T.MathUtils.lerp(SKY.mie,WINTER.mie,snow);
   u.cloudCoverage.value=T.MathUtils.lerp(clouds?0:SKY.clouds,OVERCAST.coverage,overcast);u.cloudDensity.value=T.MathUtils.lerp(.35,OVERCAST.density,overcast);}
  {const t=twilight(sunVector.y);evening.value.set(t.body,t.glow);}
  if(r.moon.elevation>-1){const [x,y,z]=sunDirection(r.moon.azimuth,r.moon.elevation);moon.value.set(x,y,z,moonRadiance);}else moon.value.set(0,0,0,0);
  const transmittance=sunTransmittance(r.apparentElevation),strength=SUN_SCALE*luminance(transmittance);
  const peak=Math.max(transmittance.r,transmittance.g,transmittance.b,1e-6);
  sun.color.setRGB(transmittance.r/peak,transmittance.g/peak,transmittance.b/peak);
  sun.intensity=strength*T.MathUtils.smoothstep(r.apparentElevation,-.833,1.5)*T.MathUtils.lerp(1,WINTER.sun,snow)*T.MathUtils.lerp(1,OVERCAST.sun,overcast);
  // After dark the same light is the moon's (MOONLIGHT).
  const moonlit=(1-T.MathUtils.smoothstep(r.apparentElevation,...MOONLIGHT.dark))*T.MathUtils.smoothstep(r.moon.elevation,...MOONLIGHT.rise)*r.moon.lit;
  lightVector.copy(sunVector);let moonKey=0;
  if(!(sun.intensity>0)&&moonlit>0){
   lightVector.set(...sunDirection(r.moon.azimuth,r.moon.elevation)).normalize();sun.color.setRGB(...MOONLIGHT.color);
   sun.intensity=MOONLIGHT.full*moonless*moonlit*T.MathUtils.lerp(1,OVERCAST.sun,overcast);moonKey=sun.intensity*Math.max(0,lightVector.y);
  }
  sun.position.copy(sun.target.position).addScaledVector(lightVector,160);
  const irradiance=luminance(skyIrradiance(sunVector)),key=irradiance+sun.intensity*Math.max(0,lightVector.y);
  // Lawn, paving and planting average to a mid-dark, green-leaning albedo; lying snow returns most of the light.
  ground.value.setRGB(.15,.145,.13).lerp(winterGround,snow).multiplyScalar(key/Math.PI);saturation.value=T.MathUtils.lerp(T.MathUtils.lerp(.55,WINTER.saturation,snow),OVERCAST.saturation,overcast);
  // Partial adaptation: dusk reads as dusk, night stays legible.
  const exposure=clamp(NOON_EXPOSURE*Math.pow(NOON_KEY/Math.max(key-moonKey,1e-6),.72),.02,30)*Math.pow((key-moonKey)/Math.max(key,1e-6),MOONLIGHT.adapt)*T.MathUtils.lerp(1,DUSK_EXPOSURE,twilight(sunVector.y).body)*T.MathUtils.lerp(1,WINTER.exposure,snow)*T.MathUtils.lerp(1,OVERCAST.exposure,overcast);
  const daylight=T.MathUtils.smoothstep(r.elevation,-8,10),dusk=1-T.MathUtils.smoothstep(r.elevation,-3,7);
  // Interior lamps light a floor to roughly 0.2% of the noon key, like 200 lux against 100 klx: at the evening's exposure
  // a pale sofa under one keeps its shape instead of burning out.
  for(const o of lamps.children)if(o instanceof T.SpotLight)o.intensity=dusk;
  rooms.set(dusk);
  for(const m of lampMaterials){m.emissiveIntensity=dusk*3;}
  for(const m of spills){m.opacity=dusk;m.visible=dusk>.02;}
  for(const {material,base} of lines)material.color.copy(base).multiplyScalar(clamp(Math.pow(key/NOON_KEY,.3),.03,1)*NOON_EXPOSURE/exposure);
  reading={...r,exposure,dusk,daylight,key};
  clouds?.setSun(lightVector,sun.color.clone().multiplyScalar(sun.intensity),skyIrradiance(sunVector));cloudsAll=true;
  envDirty=true;renderer.shadowMap.needsUpdate=true;
  updateFog(Number.isFinite(viewAzimuth)?viewAzimuth:0);
  // The Alps and the land before them (alpine-terrain.ts) are lit by the same sun, sky and air.
  const share=T.MathUtils.lerp(1,WINTER.sun,snow)*T.MathUtils.lerp(1,OVERCAST.sun,overcast),moonrise=sun.color.clone().multiplyScalar(moonKey>0?sun.intensity:0);
  const sunAt=sunVector.clone();
  const far:FarLight={direction:lightVector.clone(),sky:skyIrradiance(sunVector),air:toward=>hazeToward(toward,new T.Color(),sunAt,key),day:study.enabled?study.day:172,snow,overcast,
   sunlight:extra=>{const at=r.apparentElevation+extra,seen=T.MathUtils.smoothstep(at,-.833,1.5);return moonKey>0||!seen?moonrise.clone():sunTransmittance(at).multiplyScalar(SUN_SCALE*seen*share);}};
  for(const o of backdrops)o.userData.light(far);
  return reading;
 };
 const refreshEnvironment=()=>{
  cubeCamera.update(renderer,envScene);
  envTarget=pmrem.fromCubemap(cubeTarget.texture,envTarget);
  scene.environment=envTarget.texture;scene.environmentIntensity=1;envDirty=false;
 };
 // Softened shadows: the frame's turn of the sampling pattern, with the map's scale (soft-shadows.ts).
 let fitted=1;const turnShadow=(turn:number)=>{if(options.soft)sun.shadow.radius=packShadow(turn,fitted);};
 const fitShadow=(center:T.Vector3,radius:number)=>{
  const cam=sun.shadow.camera;sun.target.position.copy(center);sun.target.updateMatrixWorld();
  sun.position.copy(center).addScaledVector(lightVector,radius*2.4+60);
  Object.assign(cam,{left:-radius,right:radius,top:radius,bottom:-radius,near:1,far:1+radius*SHADOW_RANGE.perRadius+SHADOW_RANGE.fixed});cam.updateProjectionMatrix();fitted=radius;turnShadow(0);
  const texel=radius*2/sun.shadow.mapSize.x;sun.shadow.normalBias=texel*1.6;sun.shadow.bias=-texel*.02;
  renderer.shadowMap.needsUpdate=true;
 };
 return {
  sun,sky,lamps,apply,fitShadow,turnShadow,
  get reading(){return reading;},
  get exposure(){return (reading?.exposure??1)*room;},
  /** Extra exposure for where the camera stands (roomExposure). */
  setRoom:(value:number)=>{room=value;},
  /** Keeps haze matched to the horizon the camera faces; regenerates sky light when the sun moves. Returns what changed:
   * only the 'air' (haze, clouds), which every object reads from one shared place, or the 'light' on them. */
  update:(camera:T.Camera,now:number)=>{
   camera.getWorldDirection(view);const azimuth=Math.atan2(view.z,view.x);
   let changed:false|'air'|'light'=false;
   // A new sun re-bakes the cloud sky a few bands a frame, then the sky light is regenerated; drifting clouds re-bake a
   // band a frame and refresh the sky light every two seconds.
   const drawn=clouds?.update(CLOUDS.sky.perFrame);
   if(clouds&&drawn){changed='air';if(drawn==='shadow'){/* A moving view: the sky follows at rest. */}else if(cloudsAll){if(!clouds.baking){envDirty=true;cloudsAll=false;}}else if(now-envAt>2000)envDirty=true;}
   if(!Number.isFinite(viewAzimuth)||Math.abs(Math.atan2(Math.sin(azimuth-viewAzimuth),Math.cos(azimuth-viewAzimuth)))>.03){updateFog(azimuth);changed='air';}
   if(envDirty&&now-envAt>140){envAt=now;refreshEnvironment();changed='light';}
   return changed;
  },
  get envPending(){return envDirty;},
  /** Shows or clears the clouds (clouds.ts); the sky light follows once the sky is re-baked. False when nothing changed. */
  setClouds:(on:boolean)=>{if(!clouds?.setEnabled(on))return false;cloudsAll=true;return true;},
  /** Moves the clouds with the breeze (clouds.ts). */
  drift:(seconds:number,flow?:readonly number[])=>clouds?.drift(seconds,flow),
  /** Their shadows alone, while the view moves; at rest the sky follows, and its light after it. */
  sweep:(seconds:number)=>clouds?.sweep(seconds),
  restClouds:()=>{if(clouds?.rest())cloudsAll=true;},
  /** Sunlight reaching the house through the clouds (0–1). */
  get sunThroughClouds(){return clouds?clouds.atHouse():1;},
  /** The sky without its sun disc as a float equirectangular texture, for the path tracer. Filtered: the WebGPU tracer
   * keeps the sky's filtering, and its shader cannot sample a nearest-filtered sky. */
  equirect:(width=1024)=>{
   cubeCamera.update(renderer,envScene);
   const height=width/2,target=new T.WebGLRenderTarget(width,height,{type:T.FloatType,depthBuffer:false});
   const material=new T.ShaderMaterial({uniforms:{cube:{value:cubeTarget.texture}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:'uniform samplerCube cube;varying vec2 vUv;void main(){float phi=(vUv.x-0.5)*6.283185307;float theta=(vUv.y-0.5)*3.141592654;vec3 d=vec3(cos(phi)*cos(theta),sin(theta),sin(phi)*cos(theta));gl_FragColor=vec4(textureCube(cube,d).rgb,1.0);}'});
   const quad=new FullScreenQuad(material),previous=renderer.getRenderTarget();
   renderer.setRenderTarget(target);quad.render(renderer);renderer.setRenderTarget(previous);
   const data=new Float32Array(width*height*4);renderer.readRenderTargetPixels(target,0,0,width,height,data);
   target.dispose();material.dispose();quad.dispose();
   const texture=new T.DataTexture(data,width,height,T.RGBAFormat,T.FloatType);texture.mapping=T.EquirectangularReflectionMapping;texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
   return texture;
  },
  /** The same image from the WebGPU renderer, which reads its targets back a moment later. Each pixel's direction comes
   * from its place on the target, whose rows that renderer reads top down: row 0 looks straight down, as above. */
  equirectGPU:async(width=1024)=>{
   const {tsl,NodeMaterial,QuadMesh}=gpu!,{cubeTexture,screenCoordinate,vec3,vec4,cos,sin}=tsl;
   cubeCamera.update(renderer,envScene);
   const height=width/2,target=new T.RenderTarget(width,height,{type:T.FloatType,depthBuffer:false}) as unknown as T.WebGLRenderTarget;
   const phi=screenCoordinate.x.div(width).sub(.5).mul(Math.PI*2),theta=screenCoordinate.y.div(height).sub(.5).mul(Math.PI);
   const material=new NodeMaterial!();Object.assign(material,{fragmentNode:vec4(cubeTexture(cubeTarget.texture,vec3(cos(phi).mul(cos(theta)),sin(theta),sin(phi).mul(cos(theta)))).rgb,1),depthTest:false,depthWrite:false});
   const previous=renderer.getRenderTarget(),mapping=renderer.toneMapping,space=renderer.outputColorSpace;
   renderer.toneMapping=T.NoToneMapping;renderer.outputColorSpace=T.LinearSRGBColorSpace;
   renderer.setRenderTarget(target);new QuadMesh!(material).render(renderer);renderer.setRenderTarget(previous);
   renderer.toneMapping=mapping;renderer.outputColorSpace=space;
   const read=await (renderer as unknown as {readRenderTargetPixelsAsync(t:unknown,x:number,y:number,w:number,h:number):Promise<Float32Array>}).readRenderTargetPixelsAsync(target,0,0,width,height);
   target.dispose();material.dispose();
   const texture=new T.DataTexture(new Float32Array(read.buffer,read.byteOffset,width*height*4),width,height,T.RGBAFormat,T.FloatType);texture.mapping=T.EquirectangularReflectionMapping;texture.minFilter=texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
   return texture;
  },
  dispose:()=>{sky.geometry.dispose();sky.material.dispose();envSky.geometry.dispose();envSky.material.dispose();sky.removeFromParent();cubeTarget.dispose();envTarget?.dispose();pmrem.dispose();lamps.removeFromParent();scene.remove(sun,sun.target);},
 };
}
export type Lighting=ReturnType<typeof createLighting>;
