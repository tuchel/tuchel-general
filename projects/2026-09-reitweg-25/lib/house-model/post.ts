import {frameGraph} from './frame-resources';
import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {DisplayP3ColorSpace} from 'three/addons/math/ColorSpaces.js';
import {finish} from './look';
import {LENS,DepthCapture,SunShafts,Meter,DepthOfField,focalLength,meterCorrection} from './lens';
import {renderAlbedo,SHARP} from './albedo-pass';
import {CARRY,LAND,carryApplies,LIGHT_CARRY,lightCarried,lightCarryGlsl} from './carry';
import {ContactShadows} from './contact-shadows';
import {MistPass,MIST,AIR_GLOW,mistGlsl,glowGlsl} from './mist';
import {MotionBlur} from './motion-blur';
import {WetReflections} from './wet-reflections';
import {TemporalPass} from './temporal';
import {HDR} from './hdr';

/** Ambient occlusion at half resolution, with normals reconstructed from the main pass's
 * depth; no second scene render. */
class HalfResolutionGTAO extends GTAOPass{
 setSize(width:number,height:number){super.setSize(Math.max(1,Math.round(width/2)),Math.max(1,Math.round(height/2)));}
 // three r186 reads normalRenderTarget even when depth comes from outside; give it an unused one.
 setGBuffer(depthTexture?:T.DepthTexture,normalTexture?:T.Texture){const self=this as unknown as {normalRenderTarget?:T.WebGLRenderTarget};self.normalRenderTarget??=new T.WebGLRenderTarget(1,1);super.setGBuffer(depthTexture,normalTexture);}
}
class QuarterResolutionBloom extends UnrealBloomPass{
 setSize(width:number,height:number){super.setSize(Math.max(2,Math.round(width/2)),Math.max(2,Math.round(height/2)));}
}
/** Points the AO pass at whichever buffer the scene was just rendered into. */
class DepthHandoff extends Pass{
 constructor(private ao:GTAOPass){super();this.needsSwap=false;}
 render(_r:T.WebGLRenderer,_w:T.WebGLRenderTarget,read:T.WebGLRenderTarget){
  const depth=read.depthTexture;if(!depth||this.ao.depthTexture===depth)return;
  this.ao.depthTexture=depth;this.ao.gtaoMaterial.uniforms.tDepth.value=depth;this.ao.pdMaterial.uniforms.tDepth.value=depth;
 }
}
/** The scene, then whatever must see its depth before anything else draws over it (tree-occlusion.ts). */
class ScenePass extends RenderPass{
 afterScene?:(renderer:T.WebGLRenderer,camera:T.Camera)=>void;
 /** The depth of the scene as last drawn. */
 depth:T.DepthTexture|null=null;
 render(renderer:T.WebGLRenderer,writeBuffer:T.WebGLRenderTarget,readBuffer:T.WebGLRenderTarget,deltaTime:number,maskActive:boolean){
  super.render(renderer,writeBuffer,readBuffer,deltaTime,maskActive);this.depth=readBuffer.depthTexture;this.afterScene?.(renderer,this.camera);
 }
}
/** Averages sub-pixel-jittered frames while the camera is still: clean edges and settled AO. */
class AccumulatePass extends Pass{
 private targets:[T.WebGLRenderTarget,T.WebGLRenderTarget];
 private quad:FullScreenQuad;
 private material:T.ShaderMaterial;
 frames=0;
 constructor(private composer:EffectComposer){
  super();
  const make=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  this.targets=[make(),make()];
  this.material=new T.ShaderMaterial({uniforms:{current:{value:null},history:{value:null},weight:{value:1}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'uniform sampler2D current;uniform sampler2D history;uniform float weight;varying vec2 vUv;void main(){gl_FragColor=mix(texture2D(history,vUv),texture2D(current,vUv),weight);}',depthTest:false,depthWrite:false});
  this.quad=new FullScreenQuad(this.material);
 }
 setSize(width:number,height:number){for(const t of this.targets)t.setSize(width,height);this.frames=0;}
 render(renderer:T.WebGLRenderer,_write:T.WebGLRenderTarget,read:T.WebGLRenderTarget){
  const [history,next]=this.targets,u=this.material.uniforms;
  u.current.value=read.texture;u.history.value=this.frames?history.texture:read.texture;u.weight.value=1/(this.frames+1);
  renderer.setRenderTarget(next);this.quad.render(renderer);
  this.targets=[next,history];this.frames++;
  // Publish the result through the composer's normal swap instead of
  // copying it back into the multisampled scene buffer. The next frame
  // always resets both composer slots before drawing the scene.
  this.composer.writeBuffer=next;
 }
 /** The settled image, before the finish. */
 get latest(){return this.targets[0].texture;}
 get settled(){return this.targets[0];}
 dispose(){for(const t of this.targets)t.dispose();this.material.dispose();this.quad.dispose();}
}
/** Blends a path-traced image over the settled live one. While the traced image is grainy, an edge-aware filter smooths
 * it within surfaces the live image shows as one: taps whose live colour differs by more than about half a stop count
 * for little, so edges stay sharp. A denoised image arrives divided by its surface colours (live-trace-webgpu.ts) and is
 * multiplied by the live view's, drawn at full resolution (albedo-pass.ts), for the texture detail its pixels lack.
 * `reproject`: the image was traced for an earlier view (carry.ts); each pixel's point, from this view's depth, is looked
 * up where that view saw it, and where its kept depth disagrees (the move uncovered it) the live image shows, as it
 * does toward the border of what that view saw. */
class TracedBlend{
 target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
 material:T.ShaderMaterial;quad:FullScreenQuad;
 /** `lamps`: where lamplight reaches the outdoor air (mist.ts, AIR_GLOW). */
 constructor(lamps:T.Vector3[]=[]){this.material=new T.ShaderMaterial({
  uniforms:{raster:{value:null},traced:{value:null},amount:{value:0},radius:{value:0},texel:{value:new T.Vector2()},shafts:{value:null},shafted:{value:0},albedo:{value:null},demodulated:{value:0},
   depth:{value:null},hasDepth:{value:0},far:{value:3000},fogColor:{value:new T.Color()},fogRange:{value:new T.Vector2(1e9,1e9)},
   mist:{value:new T.Vector4()},glow:{value:new T.Vector3()},glowLamps:{value:lamps.length?lamps:[new T.Vector3()]},located:{value:0},asRatio:{value:0},reproject:{value:0},prevViewProj:{value:new T.Matrix4()},prevView:{value:new T.Matrix4()},invProj:{value:new T.Matrix4()},camWorld:{value:new T.Matrix4()},prevDepth:{value:null}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
  fragmentShader:`uniform sampler2D raster;uniform sampler2D traced;uniform float amount;uniform float radius;uniform vec2 texel;uniform sampler2D shafts;uniform float shafted;uniform sampler2D albedo;uniform float demodulated;
   uniform sampler2D depth;uniform float hasDepth;uniform float far;uniform vec3 fogColor;uniform vec2 fogRange;varying vec2 vUv;
   uniform float reproject;uniform mat4 prevViewProj;uniform mat4 prevView;uniform mat4 invProj;uniform mat4 camWorld;uniform sampler2D prevDepth;uniform vec4 mist;uniform float located;uniform float asRatio;${mistGlsl}${glowGlsl(lamps.length)}
   vec3 guide(vec2 uv){vec3 c=max(texture2D(raster,uv).rgb,vec3(0.0));float s=c.r+c.g+c.b+1e-4;return vec3(log2(s/3.0+1e-4)*2.0,c.r/s*6.0,c.g/s*6.0);}
   void main(){
    vec3 live=texture2D(raster,vUv).rgb,t;vec2 at=vUv;float valid=1.0;
    if(reproject>0.5){
     vec4 ray=invProj*vec4(vUv*2.0-1.0,1.0,1.0);ray.xyz/=ray.w;
     vec4 world=camWorld*vec4(ray.xyz*(texture2D(depth,vUv).r/-ray.z),1.0),clip=prevViewProj*world;
     at=clip.xy/clip.w*0.5+0.5;float expected=-(prevView*world).z;
     valid=clip.w>0.0&&all(greaterThan(at,vec2(0.0)))&&all(lessThan(at,vec2(1.0)))&&abs(texture2D(prevDepth,at).r-expected)<${CARRY.tolerance}*expected+0.05?smoothstep(0.0,${LIGHT_CARRY.edge.toFixed(2)},min(min(at.x,at.y),min(1.0-at.x,1.0-at.y))):0.0;
    }
    if(radius<0.05)t=texture2D(traced,at).rgb;
    else{
     vec3 g0=guide(vUv),sum=vec3(0.0);float w=0.0;
     for(int y=-2;y<=2;y++)for(int x=-2;x<=2;x++){
      vec2 o=vec2(float(x),float(y))*radius*0.5*texel;vec3 d=guide(vUv+o)-g0;
      float k=exp(-dot(d,d)-float(x*x+y*y)/4.5);sum+=k*texture2D(traced,vUv+o).rgb;w+=k;
     }
     t=sum/w;
    }
    if(demodulated>0.5)t*=max(texture2D(albedo,vUv).rgb,vec3(${SHARP.floor}));
    // The traced scene has no air: the live view's haze and sun shafts are added to it, and where no surface is hit
    // the live view's sky shows (the tracer sees the softer sky that lights the scene).
    if(hasDepth>0.5){
     float d=texture2D(depth,vUv).r;
     t=d>=${LAND.toFixed(1)}?live:mix(t,fogColor,smoothstep(fogRange.x,fogRange.y,d));
     // Nor has it the morning's mist or the lamps' glow in the air (mist.ts), which the live view was drawn through.
     if(located>0.5&&d<far*0.999){vec4 ray=invProj*vec4(vUv*2.0-1.0,1.0,1.0);ray.xyz/=ray.w;vec3 eye=(camWorld*vec4(0.0,0.0,0.0,1.0)).xyz,point=(camWorld*vec4(ray.xyz*(d/-ray.z),1.0)).xyz;t=mistOver(t,eye,point,mist)+lampGlow(eye,normalize(point-eye),length(point-eye));}
    }
    t+=shafted*texture2D(shafts,vUv).rgb;
    // What the traced image changed, for moving frames to keep (carry.ts, LIGHT_CARRY).
    gl_FragColor=asRatio>0.5?vec4(clamp((t+0.004)/(live+0.004),${LIGHT_CARRY.least.toFixed(2)},${LIGHT_CARRY.most.toFixed(1)}),1.0):vec4(mix(live,t,amount*valid),1.0);
   }`,
  depthTest:false,depthWrite:false,
 });this.quad=new FullScreenQuad(this.material);}
 /** The live view's surface colours, multisampled like its edges; drawn once a rest, freed when the view moves. */
 colours:T.WebGLRenderTarget|undefined;
 dispose(){this.target.dispose();this.colours?.dispose();this.material.dispose();this.quad.dispose();}
}

/** Tone mapping with the finish of a photograph (look.ts): white balance on the scene's light before tone mapping, then
 * the S-curve and colour on display values, before the sRGB encoding. Extreme adds film grain (lens.ts), strongest in
 * the mid-tones, different every frame. On a Display P3 canvas (Extreme on a wide-gamut screen) the graded colour moves
 * to P3's primaries before it is clamped, so what the grade saturates past sRGB is kept; three's output pass applies
 * only the transfer curve. */
class FinishedOutput extends OutputPass{
 constructor(){
  super();
  Object.assign(this.uniforms,{uBalance:{value:new T.Vector3(1,1,1)},uLook:{value:new T.Vector3(1,1,0)},uGrain:{value:0},uSeed:{value:0},uP3:{value:0},uHdr:{value:0}});
  const patch=(shader:string,anchor:string,code:string)=>{if(!shader.includes(anchor))throw new Error(`output shader has no ${anchor}`);return shader.replace(anchor,code);};
  let shader=this.material.fragmentShader;
  // Linear sRGB to linear Display P3 (three's XYZ matrices), column by column.
  shader=patch(shader,'uniform sampler2D tDiffuse;','uniform sampler2D tDiffuse;uniform vec3 uBalance;uniform vec3 uLook;uniform float uGrain;uniform float uSeed;uniform float uP3;uniform float uHdr;const mat3 P3_FROM_SRGB=mat3(0.8225927,0.0331996,0.0170853,0.1775340,0.9667835,0.0723957,0.0000000,0.0000000,0.9103014);');
  // Leaf edges are anti-aliased by alpha-to-coverage (foliage.ts), which leaves their pixels' alpha below one; kept to the
  // canvas, the page behind shows through them as grey specks, plain at dusk. The finished image is opaque.
  shader=patch(shader,'gl_FragColor = texture2D( tDiffuse, vUv );','gl_FragColor = texture2D( tDiffuse, vUv );gl_FragColor.a=1.0;gl_FragColor.rgb*=uBalance;float sceneLight=dot(gl_FragColor.rgb,vec3(0.2126,0.7152,0.0722))*toneMappingExposure;');
  shader=patch(shader,'#ifdef SRGB_TRANSFER',`{vec3 e=pow(clamp(gl_FragColor.rgb,0.0,1.0),vec3(1.0/2.2));
   // Shadow lift (look.ts, shadowLift), on luminance so that colours keep their hue.
   float m=dot(e,vec3(0.2126,0.7152,0.0722)),f=1.0-m;e=min(e*(1.0+uLook.z*f*f*f*f),vec3(1.0));
   vec3 p=pow(e,vec3(uLook.x)),q=pow(1.0-e,vec3(uLook.x));
   vec3 c=pow(p/max(p+q,vec3(1e-5)),vec3(2.2));float l=dot(c,vec3(0.2126,0.7152,0.0722));vec3 g=l+uLook.y*(c-l);if(uP3>0.5)g=P3_FROM_SRGB*g;gl_FragColor.rgb=max(vec3(0.0),g);
   // A screen that shows above white (hdr.ts): light the scene holds above white is shown brighter, up to uHdr times.
   if(uHdr>1.0)gl_FragColor.rgb*=clamp(pow(sceneLight/${HDR.knee.toFixed(2)},${HDR.curve.toFixed(2)}),1.0,uHdr);}
  if(uGrain>0.0){
   // Two hashes summed: triangular noise in −1…1 (float only; the output pass compiles as GLSL ES 1.0).
   vec3 h=fract(vec3(gl_FragCoord.xyx+uSeed*vec3(17.0,59.0,23.0))*0.1031);h+=dot(h,h.yzx+33.33);
   vec3 k=fract(vec3(gl_FragCoord.yxy*1.37+uSeed*vec3(91.0,7.0,41.0))*0.1031);k+=dot(k,k.yzx+33.33);
   float n=fract((h.x+h.y)*h.z)+fract((k.x+k.y)*k.z)-1.0;
   vec3 e=pow(gl_FragColor.rgb,vec3(1.0/2.2));float m=clamp(dot(e,vec3(0.2126,0.7152,0.0722)),0.0,1.0);
   gl_FragColor.rgb=pow(max(e+n*uGrain*(0.3+2.8*m*(1.0-m)),vec3(0.0)),vec3(2.2));
  }
  #ifdef SRGB_TRANSFER`);
  this.material.fragmentShader=shader;
 }
 lamps=()=>0;
 set(indoor:number){const f=finish(indoor,this.lamps());(this.uniforms.uBalance.value as T.Vector3).set(f.balance[0],f.balance[1],f.balance[2]);(this.uniforms.uLook.value as T.Vector3).set(f.contrast,f.saturation,f.lift);return f;}
}

/** Depth of field as a step of the chain (lens.ts). */
class FocusPass extends Pass{
 focus=5;scale=0;
 constructor(public dof:DepthOfField){super();}
 render(renderer:T.WebGLRenderer,write:T.WebGLRenderTarget,read:T.WebGLRenderTarget){this.dof.render(renderer,read.texture,this.renderToScreen?null:write,this.focus,this.scale);}
 dispose(){this.dof.dispose();}
}

/** The materials a pass draws its full-screen quads with: those it holds, alone or in lists, and those on its quads. */
function passMaterials(pass:Pass){
 const found=new Set<T.Material>();
 const look=(value:unknown,lists:boolean)=>{
  if(value instanceof T.Material)found.add(value);
  else if(value instanceof FullScreenQuad)found.add(value.material);
  else if(lists&&Array.isArray(value))for(const item of value)look(item,false);
 };
 for(const value of Object.values(pass))look(value,true);
 return found;
}
/** `lens` (Extreme) adds the camera of lens.ts: metered exposure, autofocus depth of field at eye level, sun shafts and
 * grain. */
/** `afterScene`: runs right after the scene is drawn, its target still bound. */
/** `lamps`: how far the evening lamps are on (0–1), for the white balance indoors (look.ts). */
export type PostOptions={lamps?:()=>number;samples:number;/** Moving frames sharpened for the screen (temporal.ts, CRISP; WebGPU renderer). */crisp?:boolean;sharpen?:()=>boolean;ao:boolean;bloom:boolean;lens?:{sun:T.DirectionalLight};/** Short shadows where things touch (contact-shadows.ts); needs `lens`. */contact?:boolean;/** Ground mist at daybreak (mist.ts); with `lens`, the shutter's smear too. */mist?:boolean;/** Where lamplight reaches the outdoor air, for its glow there (mist.ts, AIR_GLOW); needs `mist`. */glowLamps?:T.Vector3[];/** Wet ground mirrors the scene (wet-reflections.ts); needs `lens`. */wetMirror?:boolean;/** Moving frames build on the image the view has gathered (temporal.ts); needs `lens`. */temporal?:boolean;/** How many times white the screen is given now (hdr.ts); 0: white at most. */hdr?:()=>number;afterScene?:(renderer:T.WebGLRenderer,camera:T.Camera)=>void};
export type PostView={eyeLevel:boolean;/** The trace generation whose kept light this frame may carry (carry.ts, LIGHT_CARRY). */carry?:number;/** It may carry the moving trace's light too (move-trace.ts). */moving?:boolean};
/** How many frames of a resting view are drawn with the preset's samples. By then the average of shifted frames smooths
 * the edges itself, and the scene's multisampled copy is given back until the view moves or changes: with a pixel ratio of
 * 2 on a laptop it is 249 MB, a third of what Detailed holds on the graphics card. */
export const SAMPLED_FRAMES=3;
export function createPost(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,options:PostOptions){
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:options.samples,depthTexture:new T.DepthTexture(1,1)});
 const composer=new EffectComposer(renderer,target);
 // Pass physical dimensions once. setPixelRatio also resizes every pass.
 composer.setPixelRatio(1);
 // Always start the next frame on the same MSAA scene buffer, even if the
 // number of enabled passes changed. The other buffer receives fullscreen quads.
 const sceneBuffer=composer.readBuffer;
 target.samples=0;target.depthTexture=null;target.depthBuffer=false;
 const scenePass=new ScenePass(scene,camera);scenePass.afterScene=options.afterScene;composer.addPass(scenePass);
 let ao:HalfResolutionGTAO|undefined;
 if(options.ao){
  ao=new HalfResolutionGTAO(scene,camera,1,1,{depthTexture:composer.readBuffer.depthTexture??undefined});
  // GTAO writes vec4(vec3(ao),1). Both half-resolution intermediates
  // need only R16F. Reconstruct the identical RGB triplet before *all*
  // denoiser colour comparisons and when multiplying the final AO.
  const denoise=ao.pdMaterial,blend=ao.blendMaterial;
  if(ao.gtaoMaterial.fragmentShader.includes('vec4(vec3(ao), 1.)')&&denoise.fragmentShader.includes('sampleTexel.rgb')&&denoise.fragmentShader.includes('texel.rgb')&&blend.fragmentShader.includes('texel.rgb')){
   ao.gtaoRenderTarget.texture.format=ao.pdRenderTarget.texture.format=T.RedFormat;
   denoise.fragmentShader=denoise.fragmentShader.replaceAll('sampleTexel.rgb','sampleTexel.rrr').replaceAll('texel.rgb','texel.rrr');
   blend.fragmentShader=blend.fragmentShader.replaceAll('texel.rgb','texel.rrr');
  }
  // None far off, where 70 cm is less than a pixel and the depth too coarse to tell: it streaked the distant land.
  ao.gtaoMaterial.fragmentShader=ao.gtaoMaterial.fragmentShader.replace('vec3 viewNormal =','if(viewPos.z<-110.0)discard;\n\t\t\tvec3 viewNormal =');
  ao.updateGtaoMaterial({radius:.7,distanceExponent:1.6,thickness:1.4,scale:1,samples:12,distanceFallOff:1});
  ao.updatePdMaterial({lumaPhi:10,depthPhi:2,normalPhi:3,radius:6,rings:2,samples:12});
  composer.addPass(new DepthHandoff(ao));composer.addPass(ao);
 }
 const lensCamera=(options.lens||options.mist)&&camera instanceof T.PerspectiveCamera?camera:undefined;
 const depth=lensCamera?new DepthCapture(lensCamera):undefined;
 if(depth)composer.insertPass(depth,1);
 const contact=depth&&lensCamera&&options.lens&&options.contact?new ContactShadows(lensCamera,options.lens.sun,depth.target.texture):undefined;
 if(contact)composer.addPass(contact);
 const mirror=depth&&lensCamera&&options.wetMirror?new WetReflections(lensCamera,depth.target.texture):undefined;
 if(mirror){mirror.enabled=false;composer.addPass(mirror);}
 const mist={value:new T.Vector4()},glow={value:new T.Vector3()},mistPass=depth&&lensCamera&&options.mist?new MistPass(lensCamera,depth.target.texture,mist,glow,options.glowLamps?.slice(0,AIR_GLOW.most)):undefined;
 if(mistPass){mistPass.enabled=false;composer.addPass(mistPass);}
 // Without the lens, only the mist reads this copy of the depth: none is made while the air is clear.
 if(depth&&!options.lens)depth.enabled=false;
 const glowColour=new T.Vector3().setFromColor(new T.Color(AIR_GLOW.colour));
 const blur=depth&&lensCamera&&options.lens&&options.mist?new MotionBlur(lensCamera,depth.target.texture):undefined;
 if(blur){blur.enabled=false;composer.addPass(blur);}
 // What falls over the finished frame (snowfall.ts) hides behind the scene by this copy of its depth, in metres from the
 // camera, taken as the scene is drawn: the scene's own depth buffer does not outlast every pass after it (the lens's).
 let fallDepth=depth,falling=false;
 let bloom:QuarterResolutionBloom|undefined;
 // Faint and tight: a glow at the sun, glints and sunlit glass, never a veil over the room.
 if(options.bloom){bloom=new QuarterResolutionBloom(new T.Vector2(1,1),.06,.1,1);composer.addPass(bloom);}
 const shafts=lensCamera&&depth&&options.lens?new SunShafts(lensCamera,options.lens.sun,depth.target.texture):undefined;
 if(shafts)composer.addPass(shafts);
 const meter=options.lens&&lensCamera&&depth?new Meter(depth.target.texture,()=>lensCamera.aspect):undefined;
 if(meter)composer.addPass(meter);
 const temporal=depth&&lensCamera&&options.temporal?new TemporalPass(lensCamera,depth.target.texture):undefined;
 const accumulate=temporal??new AccumulatePass(composer);composer.addPass(accumulate);
 const focusPass=depth&&options.lens?new FocusPass(new DepthOfField(depth.target.texture)):undefined;
 if(focusPass)composer.addPass(focusPass);
 const output=new FinishedOutput();composer.addPass(output);if(options.lamps)output.lamps=options.lamps;
 // With the kept image (temporal.ts) the chain ends there: that image is at full resolution whatever size the moving
 // frame was drawn at, and goes to the canvas through the focus and the finish from there (finishToScreen).
 let focusing=false;
 if(temporal){output.enabled=false;if(focusPass)focusPass.enabled=false;}
 if(meter)output.uniforms.uGrain.value=LENS.grain;
 const graph=frameGraph(()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}));
 let traced:TracedBlend|undefined,scale=1,focus=NaN,last=0,seed=0;
 // The last denoised traced image, with its view and depth (keep, carry).
 let kept:{/** How far (m) the view was from what it looked at. */reach:number;light:T.WebGLRenderTarget;depth:T.WebGLRenderTarget;ratio:T.WebGLRenderTarget;camera:T.PerspectiveCamera;demodulated:boolean;generation:number;version:number}|undefined;
 const copying=new T.ShaderMaterial({uniforms:{source:{value:null as T.Texture|null}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',
  fragmentShader:'uniform sampler2D source;varying vec2 vUv;void main(){gl_FragColor=texture2D(source,vUv);}',depthTest:false,depthWrite:false}),copy=new FullScreenQuad(copying);
 /** Eases exposure toward the meter's reading and focus toward the middle of the frame. */
 const adapt=(exposure:number,view:PostView)=>{
  const now=performance.now(),dt=Math.min(.1,(now-(last||now))/1000);last=now;
  if(meter&&Number.isFinite(meter.logAverage)){
   const target=meterCorrection(meter.logAverage,exposure),k=Math.min(1,dt/LENS.meter.seconds);
   scale=scale*Math.pow(target/scale,k);
  }
  if(meter&&Number.isFinite(meter.focus))focus=Number.isFinite(focus)?focus+(meter.focus-focus)*Math.min(1,dt/.2):meter.focus;
  if(focusPass&&lensCamera&&depth){
   const f=focalLength(lensCamera.fov),at=Number.isFinite(focus)?Math.max(focus,.3):5;
   focusPass.focus=at;focusPass.scale=f*f/(LENS.fNumber*Math.max(at-f,1e-3))/LENS.sensor*depth.target.height;
   // At eye level only: from the air a point 30 m off focus blurs less than a pixel.
   focusing=view.eyeLevel;if(!temporal)focusPass.enabled=focusing;
  }
  output.uniforms.uSeed.value=seed=(seed+1)%64;
  renderer.toneMappingExposure=exposure*scale;
 };
 /** `image` to the canvas through the lens's focus, where it is on, and the finish, with new grain. */
 const finishToScreen=(image:T.WebGLRenderTarget)=>{
  output.uniforms.uSeed.value=seed=(seed+1)%64;
  let finished=image;
  if(focusPass&&focusing){
   // The last composer quad has finished. Its scratch is free unless
   // the light pass needs it again for a subsequent reprojection.
   const focused=graph.write(image,[target],...(lit?[lit]:[]));
   focusPass.dof.render(renderer,image.texture,focused,focusPass.focus,focusPass.scale);finished=focused;
  }
  output.renderToScreen=true;output.render(renderer,null as unknown as T.WebGLRenderTarget,finished,0,false);
 };
 // A moving frame under the light of the last traced view (carry.ts, LIGHT_CARRY).
 const lighting=new T.ShaderMaterial({uniforms:{frame:{value:null},ratio:{value:null},depth:{value:null},prevDepth:{value:null},amount:{value:0},prevViewProj:{value:new T.Matrix4()},prevView:{value:new T.Matrix4()},invProj:{value:new T.Matrix4()},camWorld:{value:new T.Matrix4()}},
  vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}',fragmentShader:lightCarryGlsl,depthTest:false,depthWrite:false}),relight=new FullScreenQuad(lighting);
 let lit:T.WebGLRenderTarget|undefined,carriedLight=0;
 const carryLight=(image:T.WebGLRenderTarget,view:PostView)=>{
  carriedLight=kept&&depth&&lensCamera&&view.carry!==undefined&&kept.generation===view.carry&&kept.ratio.width>1?lightCarried(kept.camera,lensCamera,kept.reach):0;
  if(!kept||!depth||!lensCamera||carriedLight<=0)return image;
  lit??=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});if(lit.width!==image.width||lit.height!==image.height)lit.setSize(image.width,image.height);
  const u=lighting.uniforms;u.frame.value=image.texture;u.ratio.value=kept.ratio.texture;u.depth.value=depth.target.texture;u.prevDepth.value=kept.depth.texture;u.amount.value=carriedLight;
  u.prevViewProj.value.multiplyMatrices(kept.camera.projectionMatrix,kept.camera.matrixWorldInverse);u.prevView.value.copy(kept.camera.matrixWorldInverse);u.invProj.value.copy(lensCamera.projectionMatrixInverse);u.camWorld.value.copy(lensCamera.matrixWorld);
  renderer.setRenderTarget(lit);relight.render(renderer);
  return lit;
 };
 /** Draws `image` over the settled live image through the finish (TracedBlend); `reproject`: it is the kept image. */
 const present=(image:T.Texture,amount:number,radius:number,exposure:number,indoor:number,demodulated:boolean,reproject:boolean)=>{
   output.set(indoor);output.uniforms.uP3.value=renderer.outputColorSpace===DisplayP3ColorSpace?1:0;output.uniforms.uHdr.value=options.hdr?.()??0;
   traced??=new TracedBlend(options.glowLamps);
   const size=renderer.getDrawingBufferSize(new T.Vector2()),u=traced.material.uniforms,source=image.image as {width:number;height:number};
   if(traced.target.width!==size.x||traced.target.height!==size.y)traced.target.setSize(size.x,size.y);
   u.reproject.value=reproject&&kept?1:0;
   if(reproject&&kept&&lensCamera){
    u.prevViewProj.value.multiplyMatrices(kept.camera.projectionMatrix,kept.camera.matrixWorldInverse);u.prevView.value.copy(kept.camera.matrixWorldInverse);
    u.invProj.value.copy(lensCamera.projectionMatrixInverse);u.camWorld.value.copy(lensCamera.matrixWorld);u.prevDepth.value=kept.depth.texture;
   }
   // A kept image lies over the frame as it was last shown, with the kept light where there was any.
   u.raster.value=reproject&&kept&&lit&&carriedLight>0?lit.texture:accumulate.latest;u.traced.value=image;u.amount.value=amount;u.radius.value=radius;u.texel.value.set(1/source.width,1/source.height);
   if(demodulated&&(traced.colours?.width!==size.x||traced.colours.height!==size.y)){
    traced.colours?.dispose();traced.colours=new T.WebGLRenderTarget(size.x,size.y,{samples:4,colorSpace:T.SRGBColorSpace});renderAlbedo(renderer,scene,camera,traced.colours);
   }
   u.albedo.value=traced.colours?.texture??null;u.demodulated.value=demodulated&&traced.colours?1:0;
   u.shafts.value=shafts?.active?shafts.texture:null;u.shafted.value=shafts?.active?1:0;
   u.depth.value=depth?.target.texture??null;u.hasDepth.value=depth?1:0;u.far.value=lensCamera?.far??3000;
   u.mist.value=mist.value;u.glow.value=glow.value;u.located.value=mistPass?.enabled&&lensCamera?1:0;
   if(mistPass?.enabled&&lensCamera&&!(reproject&&kept)){u.invProj.value.copy(lensCamera.projectionMatrixInverse);u.camWorld.value.copy(lensCamera.matrixWorld);}
   if(scene.fog instanceof T.Fog){u.fogColor.value.copy(scene.fog.color);u.fogRange.value.set(scene.fog.near,scene.fog.far);}
   renderer.setRenderTarget(traced.target);traced.quad.render(renderer);
   // Exposure and focus hold while the view rests; the grain keeps moving.
   renderer.toneMappingExposure=exposure*scale;
   finishToScreen(traced.target);
 };
 return {
  composer,
  /** The chain's passes by name, for the performance readout (perf-readout.ts). */
  passes:([['scene',scenePass],['depth',depth],['ao',ao],['contact',contact],['mist',mistPass],['motion blur',blur],['wet mirror',mirror],['bloom',bloom],['shafts',shafts],['meter',meter],['accumulate',accumulate],['focus',focusPass],['output',output]] as [string,Pass|undefined][]).filter((p):p is [string,Pass]=>!!p[1]),
  setSize:(width:number,height:number,ratio:number)=>{composer.setSize(width*ratio,height*ratio);},
  /** Compiles `object`'s shaders in the background (renderer.compileAsync) as the scene pass draws it: into the chain's
   * own target, so without tone mapping or output encoding, which belong to the last pass. */
  compileAsync:(object:T.Object3D)=>{
   const previous=renderer.getRenderTarget();renderer.setRenderTarget(target);
   const done=renderer.compileAsync(object,camera,scene);renderer.setRenderTarget(previous);return done;
  },
  /** Compiles the chain's own shaders in the background, as its passes draw them: on a quad of their own, without
   * lights, into a target of the chain's. Drawn cold, each would compile in turn inside the first frame. The last pass
   * is left out: it draws to the screen and picks its shader as it does. */
  compilePasses:()=>{
   const quads=new T.Group(),plane=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-1,3,0,-1,-1,0,3,-1,0],3)).setAttribute('uv',new T.Float32BufferAttribute([0,2,0,0,2,0],2));
   for(const pass of composer.passes)if(pass!==output&&pass!==scenePass)for(const material of passMaterials(pass))quads.add(new T.Mesh(plane,material));
   const previous=renderer.getRenderTarget();renderer.setRenderTarget(target);
   const done=renderer.compileAsync(quads,new T.OrthographicCamera(-1,1,1,-1,0,1));renderer.setRenderTarget(previous);
   return done.finally(()=>plane.dispose());
  },
  /** Draws what `lens` sees once into a corner of the chain's target and nothing else of the frame. The graphics card
   * prepares a shader at its first draw, which can hold the page for a moment: this spends that moment out of sight,
   * before the object is shown. */
  warm:(lens:T.Camera)=>{
   const previous=renderer.getRenderTarget(),test=target.scissorTest,box=target.scissor.clone(),shadows=renderer.shadowMap.needsUpdate;
   target.scissorTest=true;target.scissor.set(0,0,1,1);renderer.shadowMap.needsUpdate=false;
   renderer.setRenderTarget(target);renderer.render(scene,lens);renderer.setRenderTarget(previous);
   target.scissorTest=test;target.scissor.copy(box);renderer.shadowMap.needsUpdate=shadows;
  },
  /** Moving frames skip AO and accumulation; still frames refine towards a clean image. `indoor` (0–1) eases in the
   * interior finish (look.ts). With the lens, exposure follows the meter while the view moves and for the first frames
   * of a rest, then holds, so a settling image never changes brightness. */
  render:(refining:boolean,exposure:number,indoor=0,view:PostView={eyeLevel:false})=>{
   const f=output.set(indoor);output.uniforms.uP3.value=renderer.outputColorSpace===DisplayP3ColorSpace?1:0;output.uniforms.uHdr.value=options.hdr?.()??0;
   // Corner shading is drawn in motion too where the kept image smooths its grain.
   if(ao){ao.enabled=refining||!!temporal;ao.blendIntensity=f.occlusion;}
   if(!refining){if(!temporal)accumulate.frames=0;shafts?.reset();}
   if(mirror)mirror.enabled=mirror.wet;
   blur?.frame(!refining);
   if(temporal)temporal.refining=refining;else accumulate.enabled=refining;
   if(shafts)shafts.indoor=indoor;
   if(meter)meter.enabled=!refining||accumulate.frames<6;
   adapt(exposure,view);
   // Bloom threshold in display terms: only highlights two and a half times brighter than white bloom.
   if(bloom)bloom.threshold=2.5/Math.max(renderer.toneMappingExposure,1e-4);
   if(!temporal){const samples=refining&&accumulate.frames>=SAMPLED_FRAMES?0:options.samples;if(sceneBuffer.samples!==samples){sceneBuffer.samples=samples;sceneBuffer.dispose();}}
   composer.readBuffer=sceneBuffer;composer.writeBuffer=target;
   composer.render();
   if(temporal)finishToScreen(carryLight(temporal.settled,view));
  },
  /** How much of a traced view's light the last frame carried (carry.ts, LIGHT_CARRY). */
  get lightCarried(){return carriedLight;},
  get accumulated(){return accumulate.frames;},
  /** Moving frames are jittered too, and blended into the kept image (temporal.ts). */
  temporal:!!temporal,
  /** The settled image to the canvas again, as its last refined frame showed it and without drawing the scene: under
   * what moves over a resting view (snowfall.ts). Only while frames are accumulated. */
  replay:()=>finishToScreen(accumulate.settled),
  /** How much mist lies (0–1, mist.ts) and its colour, and how far the lamps' glow hangs in the air (0–1: lamps on,
   * in thick air). The pass runs only while there is some of either. */
  setMist:(amount:number,colour:T.Color,lampGlow=0)=>{
   if(!mistPass)return;mist.value.set(colour.r,colour.g,colour.b,amount/MIST.reach);
   const lit=options.glowLamps?.length?lampGlow*AIR_GLOW.strength:0;glow.value.copy(glowColour).multiplyScalar(lit);
   mistPass.enabled=amount>.002||lit>0;if(depth&&!options.lens)depth.enabled=mistPass.enabled||falling;
  },
  /** Keeps the scene's depth for what falls over the frame, or stops keeping it; the lens keeps it anyway. */
  keepDepth:(on:boolean)=>{
   falling=on;if(depth&&!options.lens){depth.enabled=on||!!mistPass?.enabled;return;}
   if(!fallDepth&&on&&camera instanceof T.PerspectiveCamera){fallDepth=new DepthCapture(camera);fallDepth.setSize(composer.readBuffer.width,composer.readBuffer.height);composer.insertPass(fallDepth,1);}
   if(fallDepth&&fallDepth!==depth)fallDepth.enabled=on;
  },
  /** The scene's depth as last drawn, in metres from the camera (keepDepth). */
  get depth(){return fallDepth?.enabled?fallDepth.target.texture:null;},
  /** Shows a path-traced image (linear, before exposure) over the settled live image, through the same finish. `amount`
   * 0–1 blends it in; `radius` (traced pixels) smooths its grain (TracedBlend). */
  present:(image:T.Texture,amount:number,radius:number,exposure:number,indoor=0,demodulated=false)=>present(image,amount,radius,exposure,indoor,demodulated,false),
  /** Keeps a denoised traced image with the view it was traced for and that view's depth, to carry through small moves;
   * `generation`: the trace's scene and sun (live-trace.ts). */
  keep:(image:T.Texture,demodulated:boolean,generation:number)=>{
   if(!depth||!lensCamera)return;
   const source=image.image as {width:number;height:number},size=depth.target;
   kept??={light:new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}),depth:new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RedFormat,depthBuffer:false}),ratio:new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter}),
    camera:new T.PerspectiveCamera(),demodulated:false,generation:-1,version:-1,reach:0};
   if(kept.version===image.version&&kept.generation===generation)return;
   kept.light.setSize(source.width,source.height);kept.depth.setSize(size.width,size.height);
   const previous=renderer.getRenderTarget();
   copying.uniforms.source.value=image;renderer.setRenderTarget(kept.light);copy.render(renderer);
   copying.uniforms.source.value=depth.target.texture;renderer.setRenderTarget(kept.depth);copy.render(renderer);
   // The blend is still set as it was for showing this image (present).
   if(traced&&temporal){kept.ratio.setSize(Math.ceil(traced.target.width/2),Math.ceil(traced.target.height/2));traced.material.uniforms.asRatio.value=1;renderer.setRenderTarget(kept.ratio);traced.quad.render(renderer);traced.material.uniforms.asRatio.value=0;}
   renderer.setRenderTarget(previous);
   kept.camera.copy(lensCamera);kept.camera.updateMatrixWorld();kept.demodulated=demodulated;kept.generation=generation;kept.version=image.version;kept.reach=Number.isFinite(focus)?focus:0;
  },
  /** Whether a kept image can stand in for `camera`'s view: the same scene and sun, and a small move (carry.ts). */
  carries:(camera:T.Camera,generation:number)=>!!kept&&kept.generation===generation&&carryApplies(kept.camera,camera),
  /** Shows the kept image moved into the current view; the live image where the move uncovered something. */
  carry:(exposure:number,indoor=0)=>{if(kept)present(kept.light.texture,1,0,exposure,indoor,kept.demodulated,true);},

  reset:()=>{if(temporal)temporal.reset();else accumulate.frames=0;shafts?.reset();traced?.colours?.dispose();if(traced)traced.colours=undefined;},
  dispose:()=>{traced?.dispose();graph.dispose();kept?.light.dispose();kept?.depth.dispose();kept?.ratio.dispose();lit?.dispose();lighting.dispose();relight.dispose();copy.dispose();copying.dispose();for(const p of composer.passes)(p as Pass&{dispose?:()=>void}).dispose?.();composer.dispose();target.dispose();},
 };
}
export type Post=ReturnType<typeof createPost>;
