import * as T from 'three';
import {addShaderFeature,after,type NodeSlots} from './shader-features';
import {leafTint,shedOn} from './foliage';
import {persistent} from './downloads';
import {snowNodes,snowUniforms} from './snow';

/** Trees too far off to be modelled, each a picture of the model's own trees that turns to face the camera. The sheet
 * (scripts/far-trees/bake.mjs) holds `columns` trees seen from `heights` degrees above the horizon, `frame` pixels
 * each: in red the light an even sky leaves on it, in green and blue the way its leaves face, in alpha its outline.
 * The sun, the season and the snow are the model's own, so nothing of the light is in the picture. */
export const FAR_TREES={
 frame:256,/** Of a frame, left clear at each side. */margin:.03,columns:8,heights:[4,29,54,79],
 /** Crown radius and height each tree was photographed at (m), as foliage.ts has them. */
 size:{woodland:[7,20],spruce:[3.6,24]} as const,
 /** First column of each kind, and how many follow. */
 sets:{woodland:[0,4],bare:[4,2],spruce:[6,2]} as const,
 /** Half of what a picture spans across and up, for a tree of this radius and height seen from `e` radians above. */
 extent:(radius:number,height:number,e:number):[number,number]=>[radius*FAR_TREES.reach,(height/2*Math.cos(e)+radius*Math.sin(Math.abs(e)))*FAR_TREES.reach],
 reach:1.16,/** The red channel's middle brightness. */middle:.4,/** How much the light in the picture is spread. */contrast:1.4,/** Metres over which a tree appears in its picture, before its model goes. */fade:12,
};
export type FarKind=keyof typeof FAR_TREES.sets;
const F=FAR_TREES,INSET=(1-2*F.margin).toFixed(4),g=(v:number)=>v.toFixed(4);
const START=F.heights[0]*Math.PI/180,EACH=(F.heights[1]-F.heights[0])*Math.PI/180,ROWS=F.heights.length;

/** The sheet, for the materials that draw from it. */
/** `small`: the sheet at half size, a quarter of the memory. */
export function farTreeSheet(small=false){
 const sheet=new T.Texture();sheet.colorSpace=T.NoColorSpace;sheet.anisotropy=4;sheet.premultiplyAlpha=false;
 return {sheet,load:async()=>{sheet.image=await persistent(async()=>{const image=new Image();image.src=small?'/assets/alps/far-trees-small.webp':'/assets/alps/far-trees.webp';await image.decode();return image;});sheet.needsUpdate=true;}};
}
export type FarTreeSheet=ReturnType<typeof farTreeSheet>;
/** `from`: how near (m) the pictures begin; they are there at any distance without it. */
export function farTreeMaterial({sheet}:FarTreeSheet,from=-F.fade){
 const material=new T.MeshStandardMaterial({color:'#ffffff',roughness:.95,alphaTest:.5});
 addShaderFeature(material,{key:'far-trees',compile:shader=>{
  shader.uniforms.uSheet={value:sheet};shader.uniforms.uFarSnow=snowUniforms.uSnow;
  shader.vertexShader='attribute vec4 farPlace;attribute vec4 farLook;attribute vec2 farSet;varying vec3 vFarUv;varying vec3 vFarTint;varying vec4 vFarRight;varying vec3 vFarUp;varying vec3 vFarOut;varying vec2 vFarFade;\n'+
   after(shader.vertexShader,'begin_vertex',`{vec3 centre=farPlace.xyz+vec3(0.0,farLook.w*.5,0.0),off=cameraPosition-centre;float away=length(off);vec3 o=off/away;
   vec3 r=normalize(vec3(o.z,0.0,-o.x)+vec3(1e-5,0.0,0.0)),u=cross(o,r);float e=asin(clamp(o.y,-1.0,1.0)),s=fract(farPlace.x*.731+farPlace.z*.417);
   transformed=centre+r*(position.x*farPlace.w*${g(F.reach)})+u*(position.y*(farLook.w*.5*cos(e)+farPlace.w*abs(sin(e)))*${g(F.reach)});
   float side=s*2.0-floor(s*2.0)<.5?1.0:-1.0,column=farSet.x+floor(fract(s*7.0)*farSet.y);
   vFarUv=vec3((column+.5+.5*side*position.x*${INSET})/${g(F.columns)},.5-.5*position.y*${INSET},clamp((e-${g(START)})/${g(EACH)},0.0,${g(ROWS-1)}));
   vFarTint=farLook.rgb;vFarRight=vec4(r,side);vFarUp=u;vFarOut=o;vFarFade=vec2(smoothstep(${g(from)},${g(from+F.fade)},away),farSet.x==${g(F.sets.bare[0])}?1.0:0.0);}`);
  shader.fragmentShader='uniform sampler2D uSheet;uniform float uFarSnow;varying vec3 vFarUv;varying vec3 vFarTint;varying vec4 vFarRight;varying vec3 vFarUp;varying vec3 vFarOut;varying vec2 vFarFade;vec3 farNormal;\n'+
   after(after(shader.fragmentShader,'color_fragment',`{float row=min(floor(vFarUv.z),${g(ROWS-2)}),size=${g(F.frame)};
   vec2 at=vec2(vFarUv.x,vFarUv.y),dx=dFdx(at)*vec2(1.0,${g(1/ROWS)}),dy=dFdy(at)*vec2(1.0,${g(1/ROWS)});
   vec4 t=mix(textureGrad(uSheet,vec2(at.x,1.0-(row+at.y)/${g(ROWS)}),dx,dy),textureGrad(uSheet,vec2(at.x,1.0-(row+1.0+at.y)/${g(ROWS)}),dx,dy),vFarUv.z-row);
   float lod=max(0.0,.5*log2(max(dot(dx,dx),dot(dy,dy))*size*size*${g(F.columns**2)}));
   vec2 n=t.gb*2.0-1.0;farNormal=normalize(vFarRight.xyz*(n.x*vFarRight.w)+vFarUp*n.y+vFarOut*sqrt(max(.02,1.0-dot(n,n))));
   diffuseColor=vec4(vFarTint*pow(t.r/${g(F.middle)},${g(F.contrast)}),t.a*(1.0+.22*lod));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.84,.9)*(.55+.45*t.r/${g(F.middle)}),uFarSnow*.6*(1.0-.7*vFarFade.y)*smoothstep(.15,1.0,farNormal.y));
   float grain=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
   // Bare limbs finer than a pixel are drawn on the share of pixels they cover.
   if(vFarFade.y>.5)diffuseColor.a=t.a>.08+.6*grain?1.0:0.0;
   if(vFarFade.x<1.0&&grain>=vFarFade.x)discard;}`),
   'normal_fragment_maps','normal=normalize((viewMatrix*vec4(farNormal,0.0)).xyz);');
 },nodes:(slots:NodeSlots)=>{
  /* eslint-disable @typescript-eslint/no-explicit-any */
  const {attribute,cameraPosition,positionGeometry,vec2,vec3,vec4,float,floor,fract,min,max,dot,mix,asin,sin,cos,abs,cross,normalize,length,sqrt,log2,clamp,smoothstep,select,step,varying,texture,screenCoordinate,dFdx,dFdy}=slots.tsl;
  const place=attribute('farPlace','vec4'),look=attribute('farLook','vec4'),set=attribute('farSet','vec2'),p=positionGeometry;
  const centre=place.xyz.add(vec3(0,look.w.mul(.5),0)),off=cameraPosition.sub(centre),away=length(off),o=off.div(away),r=normalize(vec3(o.z,0,o.x.negate()).add(vec3(1e-5,0,0))),u=cross(o,r),e=asin(clamp(o.y,-1,1)),s=fract(place.x.mul(.731).add(place.z.mul(.417)));
  slots.position=centre.add(r.mul(p.x.mul(place.w).mul(F.reach))).add(u.mul(p.y.mul(look.w.mul(.5).mul(cos(e)).add(place.w.mul(abs(sin(e))))).mul(F.reach)));
  const side=select(fract(s.mul(2)).lessThan(.5),float(1),float(-1)),column=set.x.add(floor(fract(s.mul(7)).mul(set.y))),inset=1-2*F.margin;
  const uv=varying(vec3(column.add(.5).add(p.x.mul(side).mul(.5*inset)).div(F.columns),float(.5).sub(p.y.mul(.5*inset)),clamp(e.sub(START).div(EACH),0,ROWS-1)));
  const tint=varying(look.xyz),right=varying(vec4(r,side)),up=varying(u),out=varying(o),fade=varying(vec2(smoothstep(from,from+F.fade,away),select(set.x.equal(F.sets.bare[0]),float(1),float(0))));
  const row=min(floor(uv.z),ROWS-2),dx=dFdx(uv.xy).mul(vec2(1,1/ROWS)),dy=dFdy(uv.xy).mul(vec2(1,1/ROWS)),frame=(n:any)=>texture(sheet,vec2(uv.x,float(1).sub(n.add(uv.y).div(ROWS)))).grad(dx,dy);
  const t=mix(frame(row),frame(row.add(1)),uv.z.sub(row)).toVar(),lod=max(0,log2(max(dot(dx,dx),dot(dy,dy)).mul((F.frame*F.columns)**2)).mul(.5));
  const n=t.yz.mul(2).sub(1),facing=normalize(right.xyz.mul(n.x.mul(right.w)).add(up.mul(n.y)).add(out.mul(sqrt(max(.02,float(1).sub(dot(n,n))))))),shade=t.x.div(F.middle);
  const lies=snowNodes(slots.tsl).amount.mul(.6).mul(fade.y.mul(-.7).add(1)).mul(smoothstep(.15,1,facing.y)),grain=fract(fract(dot(screenCoordinate.xy,vec2(.06711056,.00583715))).mul(52.9829189));
  slots.colour=vec4(mix(tint.mul(shade.pow(F.contrast)),vec3(.8,.84,.9).mul(shade.mul(.45).add(.55)),lies),select(fade.y.greaterThan(.5),step(grain.mul(.6).add(.08),t.w),t.w.mul(lod.mul(.22).add(1))).mul(step(grain.add(1e-3),fade.x)));
  slots.normal=facing;
  /* eslint-enable @typescript-eslint/no-explicit-any */
 }});
 return material;
}
/** A tree's color (linear) on `day`, light or dark by `shade`; `vary` (0–1) is its own timing in the seasons. */
export function farTreeTint(spruce:boolean,day:number,shade:number,vary:number,out:T.Color){
 if(spruce)return out.setRGB(.017*shade,.031*shade,.016*shade);
 if(shedOn(day)>.5)return out.setRGB(.085*shade,.071*shade,.06*shade);
 const [r,g,b]=leafTint('woodland',day,vary);return out.setRGB(.030*shade*r,.056*shade*g,.0125*shade*b);
}

/** `count` such trees in one draw. */
export function farTreeMesh(kind:FarKind,count:number,material:T.Material){
 const geometry=new T.InstancedBufferGeometry(),place=new T.InstancedBufferAttribute(new Float32Array(count*4),4),look=new T.InstancedBufferAttribute(new Float32Array(count*4),4);
 geometry.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3));geometry.setAttribute('normal',new T.Float32BufferAttribute([0,1,0,0,1,0,0,1,0,0,1,0],3));geometry.setIndex([0,1,2,0,2,3]);
 geometry.setAttribute('farPlace',place);geometry.setAttribute('farLook',look);
 const set=new T.BufferAttribute(new Float32Array(8),2);geometry.setAttribute('farSet',set);
 const mesh=new T.Mesh(geometry,material);Object.assign(mesh.userData,{dynamic:true,skipPhotographic:true,skipSnow:true,passable:true});
 const show=(k:FarKind)=>{for(let i=0;i<4;i++)set.setXY(i,F.sets[k][0],F.sets[k][1]);set.needsUpdate=true;};show(kind);
 return {mesh,place,look,/** Which pictures, for the season. */show};
}
