import * as T from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {GTAOPass} from 'three/addons/postprocessing/GTAOPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';
import {finish} from './look';
import {DepthCapture} from './lens';
import {MIST,MistPass} from './mist';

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
 get settled(){return this.targets[0];}
 dispose(){for(const t of this.targets)t.dispose();this.material.dispose();this.quad.dispose();}
}
/** Tone mapping with the finish of a photograph (look.ts): white balance on the scene's light before tone mapping, then
 * the S-curve and colour on display values, before the sRGB encoding. */
class FinishedOutput extends OutputPass{
 constructor(){
  super();
  Object.assign(this.uniforms,{uBalance:{value:new T.Vector3(1,1,1)},uLook:{value:new T.Vector3(1,1,0)}});
  const patch=(shader:string,anchor:string,code:string)=>{if(!shader.includes(anchor))throw new Error(`output shader has no ${anchor}`);return shader.replace(anchor,code);};
  let shader=this.material.fragmentShader;
  shader=patch(shader,'uniform sampler2D tDiffuse;','uniform sampler2D tDiffuse;uniform vec3 uBalance;uniform vec3 uLook;');
  // Leaf edges are anti-aliased by alpha-to-coverage (foliage.ts), which leaves their pixels' alpha below one; kept to the
  // canvas, the page behind shows through them as grey specks, plain at dusk. The finished image is opaque.
  shader=patch(shader,'gl_FragColor = texture2D( tDiffuse, vUv );','gl_FragColor = texture2D( tDiffuse, vUv );gl_FragColor.a=1.0;gl_FragColor.rgb*=uBalance;');
  shader=patch(shader,'#ifdef SRGB_TRANSFER',`{vec3 e=pow(clamp(gl_FragColor.rgb,0.0,1.0),vec3(1.0/2.2));
   // Shadow lift (look.ts, shadowLift), on luminance so that colours keep their hue.
   float m=dot(e,vec3(0.2126,0.7152,0.0722)),f=1.0-m;e=min(e*(1.0+uLook.z*f*f*f*f),vec3(1.0));
   vec3 p=pow(e,vec3(uLook.x)),q=pow(1.0-e,vec3(uLook.x));
   vec3 c=pow(p/max(p+q,vec3(1e-5)),vec3(2.2));float l=dot(c,vec3(0.2126,0.7152,0.0722));vec3 g=l+uLook.y*(c-l);gl_FragColor.rgb=max(vec3(0.0),g);}
  #ifdef SRGB_TRANSFER`);
  this.material.fragmentShader=shader;
 }
 lamps=()=>0;
 set(indoor:number){const f=finish(indoor,this.lamps());(this.uniforms.uBalance.value as T.Vector3).set(f.balance[0],f.balance[1],f.balance[2]);(this.uniforms.uLook.value as T.Vector3).set(f.contrast,f.saturation,f.lift);return f;}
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
/** `lamps`: how far the evening lamps are on (0–1), for the white balance indoors (look.ts). */
export type ImageOptions={lamps?:()=>number;samples:number;ao:boolean;bloom:boolean;/** Ground mist at daybreak (mist.ts). */mist?:boolean};
export type PostView={eyeLevel:boolean;/** The trace generation whose kept light this frame may carry (carry.ts, LIGHT_CARRY). */carry?:number;};
/** What the viewer asks of an image chain: this one, or Extreme's (post-gpu.ts). */
export type Post={
 /** The chain's passes by name, for the performance readout (perf-readout.ts). */
 passes:[string,Pass][];
 setSize(width:number,height:number,ratio:number):void;
 /** Compiles `object`'s shaders in the background (renderer.compileAsync) as the scene pass draws it: into the chain's
  * own target, so without tone mapping or output encoding, which belong to the last pass. */
 compileAsync(object:T.Object3D):Promise<unknown>;
 /** Compiles the chain's own shaders in the background. */
 compilePasses():Promise<unknown>;
 /** Draws what `lens` sees once into a corner of the chain's target and nothing else of the frame. The graphics card
  * prepares a shader at its first draw, which can hold the page for a moment: this spends that moment out of sight,
  * before the object is shown. */
 warm(lens:T.Camera):void;
 /** Still frames refine towards a clean image. `indoor` (0–1) eases in the interior finish (look.ts). */
 render(refining:boolean,exposure:number,indoor?:number,view?:PostView):void;
 /** Frames averaged into the image since the view came to rest. */
 readonly accumulated:number;
 /** Moving frames are jittered too, and blended into the kept image. */
 readonly temporal:boolean;
 /** The settled image to the canvas again, as its last refined frame showed it and without drawing the scene: under
  * what moves over a resting view (snowfall.ts). Only while frames are accumulated. */
 replay():void;
 /** How much mist lies (0–1, mist.ts) and its colour, and how far the lamps' glow hangs in the air (Extreme). */
 setMist(amount:number,colour:T.Color,lampGlow?:number):void;
 /** Keeps the scene's depth for what falls over the frame, or stops keeping it. */
 keepDepth(on:boolean):void;
 /** The scene's depth as last drawn. */
 readonly depth:T.Texture|null;
 /** Something small moved in a resting view (the fire): its average goes on, counted as `most` frames at the most, so the
  * new frames weigh enough to show the motion and the rest of the picture stays smooth. */
 ease(most:number):void;
 reset():void;dispose():void;
};
/** How many frames of a resting view are drawn with the preset's samples. By then the average of shifted frames smooths
 * the edges itself, and the scene's multisampled copy is given back until the view moves or changes: with a pixel ratio of
 * 2 on a laptop it is 249 MB, a third of what Detailed holds on the graphics card. */
export const SAMPLED_FRAMES=3;
/** The image chain of the WebGL renderer (Detailed and Balanced). */
export function createPost(renderer:T.WebGLRenderer,scene:T.Scene,camera:T.Camera,options:ImageOptions):Post{
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,samples:options.samples,depthTexture:new T.DepthTexture(1,1)});
 const composer=new EffectComposer(renderer,target);
 // Pass physical dimensions once. setPixelRatio also resizes every pass.
 composer.setPixelRatio(1);
 // Always start the next frame on the same MSAA scene buffer, even if the
 // number of enabled passes changed. The other buffer receives fullscreen quads.
 const sceneBuffer=composer.readBuffer;
 target.samples=0;target.depthTexture=null;target.depthBuffer=false;
 const scenePass=new RenderPass(scene,camera);composer.addPass(scenePass);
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
 // What falls over the finished frame (snowfall.ts) hides behind the scene by this copy of its depth, in metres from the
 // camera, taken as the scene is drawn: the scene's own depth buffer does not outlast every pass after it.
 let depth:DepthCapture|undefined,mistPass:MistPass|undefined,falling=false;
 const keep=(lens:T.PerspectiveCamera)=>{const made=new DepthCapture(lens);made.enabled=false;made.setSize(composer.readBuffer.width,composer.readBuffer.height);composer.insertPass(made,1);return made;};
 // Mist reads the same copy; none is made while the air is clear and nothing falls.
 const mist={value:new T.Vector4()};
 if(options.mist&&camera instanceof T.PerspectiveCamera){depth=keep(camera);mistPass=new MistPass(camera,depth.target.texture,mist);mistPass.enabled=false;composer.addPass(mistPass);}
 let bloom:QuarterResolutionBloom|undefined;
 // Faint and tight: a glow at the sun, glints and sunlit glass, never a veil over the room.
 if(options.bloom){bloom=new QuarterResolutionBloom(new T.Vector2(1,1),.06,.1,1);composer.addPass(bloom);}
 const accumulate=new AccumulatePass(composer);composer.addPass(accumulate);
 const output=new FinishedOutput();composer.addPass(output);if(options.lamps)output.lamps=options.lamps;
 return {
  passes:([['scene',scenePass],['ao',ao],['mist',mistPass],['bloom',bloom],['accumulate',accumulate],['output',output]] as [string,Pass|undefined][]).filter((p):p is [string,Pass]=>!!p[1]),
  setSize:(width:number,height:number,ratio:number)=>{composer.setSize(width*ratio,height*ratio);},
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
  warm:(lens:T.Camera)=>{
   const previous=renderer.getRenderTarget(),test=target.scissorTest,box=target.scissor.clone(),shadows=renderer.shadowMap.needsUpdate;
   target.scissorTest=true;target.scissor.set(0,0,1,1);renderer.shadowMap.needsUpdate=false;
   renderer.setRenderTarget(target);renderer.render(scene,lens);renderer.setRenderTarget(previous);
   target.scissorTest=test;target.scissor.copy(box);renderer.shadowMap.needsUpdate=shadows;
  },
  /** Moving frames skip AO and accumulation. */
  render:(refining,exposure,indoor=0)=>{
   const f=output.set(indoor);
   if(ao){ao.enabled=refining;ao.blendIntensity=f.occlusion;}
   if(!refining)accumulate.frames=0;
   accumulate.enabled=refining;renderer.toneMappingExposure=exposure;
   // Bloom threshold in display terms: only highlights two and a half times brighter than white bloom.
   if(bloom)bloom.threshold=2.5/Math.max(renderer.toneMappingExposure,1e-4);
   const samples=refining&&accumulate.frames>=SAMPLED_FRAMES?0:options.samples;if(sceneBuffer.samples!==samples){sceneBuffer.samples=samples;sceneBuffer.dispose();}
   composer.readBuffer=sceneBuffer;composer.writeBuffer=target;
   composer.render();
  },
  get accumulated(){return accumulate.frames;},
  temporal:false,
  replay:()=>{output.renderToScreen=true;output.render(renderer,null as unknown as T.WebGLRenderTarget,accumulate.settled,0,false);},
  setMist:(amount,colour)=>{
   if(!mistPass||!depth)return;mist.value.set(colour.r,colour.g,colour.b,amount/MIST.reach);
   mistPass.enabled=amount>.002;depth.enabled=mistPass.enabled||falling;
  },
  keepDepth:(on:boolean)=>{
   falling=on;if(!depth&&on&&camera instanceof T.PerspectiveCamera)depth=keep(camera);
   if(depth)depth.enabled=on||!!mistPass?.enabled;
  },
  /** In metres from the camera (keepDepth). */
  get depth(){return depth?.enabled?depth.target.texture:null;},
  ease:most=>{accumulate.frames=Math.min(accumulate.frames,most);},
  reset:()=>{accumulate.frames=0;},
  dispose:()=>{for(const p of composer.passes)(p as Pass&{dispose?:()=>void}).dispose?.();composer.dispose();target.dispose();},
 };
}
