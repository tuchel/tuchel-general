import * as T from 'three';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

/** The camera behind Extreme's image: a full-frame body (36 × 24 mm) with its focal length set by the field of view,
 * at f/2.8; it meters the scene and focuses on what is in the middle of the frame. */
export const LENS={sensor:.024,fNumber:2.8,maxBlur:10,
 /** Metering eases exposure by half the difference from a sunlit garden view (whose centre-weighted log average meters
  * 0.12 under the light model's exposure), at most half a stop either way: a camera's response on top of the light
  * model and the room exposure (lighting.ts), which keep rooms as photographed. */
 meter:{strength:.5,stops:.5,key:.12,seconds:.45},
 /** Air with a little dust: shafts of sunlight through windows and between trees. Scattering per metre outdoors, and in
  * a room for its first `room` metres from the camera; marched `reach` metres. */
 air:{outdoors:.0005,indoors:.012,room:5,forward:.4,reach:20,steps:24},
 /** Grain on the finished image, as a fraction of display brightness at mid-tones. */
 grain:.035,
};
const sharedVertex='varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.0,1.0);}';

/** Focal length (metres) for a vertical field of view on the 24 mm-high sensor. */
export const focalLength=(fovDegrees:number)=>LENS.sensor/2/Math.tan(T.MathUtils.degToRad(fovDegrees)/2);
/** Blur diameter on screen, in pixels, of a point `distance` metres away when the lens focuses at `focus` metres. */
export function circleOfConfusion(distance:number,focus:number,fovDegrees:number,heightPixels:number){
 const f=focalLength(fovDegrees),onSensor=f*f/(LENS.fNumber*Math.max(focus-f,1e-3))*Math.abs(distance-focus)/Math.max(distance,1e-3);
 return Math.min(LENS.maxBlur,onSensor/LENS.sensor*heightPixels);
}
/** The exposure factor metering asks for, given the scene's centre-weighted log-average luminance and the exposure the
 * physical light model set. */
export function meterCorrection(logAverage:number,exposure:number){
 const {strength,stops,key}=LENS.meter,difference=Math.log2(key/Math.max(exposure*Math.pow(2,logAverage),1e-6));
 return Math.pow(2,T.MathUtils.clamp(difference*strength,-stops,stops));
}
/** Light scattered toward the camera per metre of sunlit air, per unit of sun irradiance (Henyey–Greenstein); `indoor`
 * is room air, near the camera. */
export function inScatter(cosAngle:number,indoor:number){
 const {outdoors,indoors,forward:g}=LENS.air,sigma=T.MathUtils.lerp(outdoors,indoors,indoor);
 return sigma*(1-g*g)/(4*Math.PI*Math.pow(1+g*g-2*g*cosAngle,1.5));
}

/** Linear depth (metres along the view) of the frame just rendered, kept for passes that run after the scene, and for
 * a path-traced image of the same view. */
export class DepthCapture extends Pass{
 target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,format:T.RedFormat,depthBuffer:false});
 private material=new T.ShaderMaterial({uniforms:{depth:{value:null},near:{value:.1},far:{value:1000}},vertexShader:sharedVertex,
  fragmentShader:`#include <packing>
   uniform sampler2D depth;uniform float near;uniform float far;varying vec2 vUv;
   void main(){float d=texture2D(depth,vUv).r;gl_FragColor=vec4(d>=1.0?far:-perspectiveDepthToViewZ(d,near,far),0.0,0.0,1.0);}`,depthTest:false,depthWrite:false});
 private quad=new FullScreenQuad(this.material);
 constructor(private camera:T.PerspectiveCamera){super();this.needsSwap=false;}
 setSize(width:number,height:number){this.target.setSize(width,height);}
 render(renderer:T.WebGLRenderer,_w:T.WebGLRenderTarget,read:T.WebGLRenderTarget){
  if(!read.depthTexture)return;
  const u=this.material.uniforms;u.depth.value=read.depthTexture;u.near.value=this.camera.near;u.far.value=this.camera.far;
  const previous=renderer.getRenderTarget();renderer.setRenderTarget(this.target);this.quad.render(renderer);renderer.setRenderTarget(previous);
 }
 dispose(){this.target.dispose();this.material.dispose();this.quad.dispose();}
}
