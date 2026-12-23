import * as T from 'three';
import {HORIZON,pixels} from './alpine-terrain';
import {COUNTRY} from './open-country';
import {persistent} from './downloads';
import {addShaderFeature,after,before,type NodeSlots} from './shader-features';

/** The land and the lake from 1.4 to 6 km round the house (scripts/panorama/8-banks.py), in place of the panorama's as far as
 * `reach` metres from the camera. The panorama holds what is seen from the house, 42 m above the lake; from the park's lower
 * half its far shore would float over the water, and from above its painted water would not meet the country's. Farther
 * than `true` it is drawn in at the panorama's own distances (alpine-terrain.ts), at its true angles. */
export const BANKS={half:6000,posts:201,step:.7,reach:5200,true:1793};
const reach={value:0};
const NEAR=1400,EACH=1500/Math.log(125000/400);
const g=(v:number)=>v.toFixed(3),pull=(banks:boolean)=>banks?1:.985,haze=(banks:boolean)=>banks?.34:.16;

/** Draws a material's points, given where they really are, at the panorama's distances and their true angles, in haze.
 * `banks`: only within the banks' reach. Otherwise a little nearer than the land they stand on, whose own points are far
 * apart, so that it does not cover them. */
export const drawnIn=(material:T.Material,banks=false)=>addShaderFeature(material,{key:banks?'far-banks':'far-places',compile:shader=>{
 shader.uniforms.uBanks=reach;
 shader.vertexShader='varying float vBank;\n'+before(shader.vertexShader,'project_vertex',`{vec3 off=transformed-cameraPosition;float d=length(off.xz);vBank=d;if(d>${g(BANKS.true)})transformed=cameraPosition+off*((${g(NEAR)}+${g(EACH)}*log(d/400.0))/d*${g(pull(banks))});}`);
 shader.fragmentShader='varying float vBank;uniform float uBanks;\n'+before(before(shader.fragmentShader,'roughnessmap_fragment',`diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.36,.44,.52),${haze(banks)}*(1.0-exp(-vBank/5000.0)));`),'clipping_planes_fragment',banks?'if(vBank>uBanks)discard;':'');
},nodes:(slots:NodeSlots)=>{
 const {positionLocal,cameraPosition,length,log,select,float,varying,uniform,materialColor,vec3,vec4,mix,exp}=slots.tsl,reached=uniform(0).onRenderUpdate(()=>reach.value);
 const at=slots.position??positionLocal,off=at.sub(cameraPosition),d=length(off.xz),bank=varying(d);
 slots.position=select(d.greaterThan(BANKS.true),cameraPosition.add(off.mul(log(d.div(400)).mul(EACH).add(NEAR).div(d).mul(pull(banks)))),at);
 if(banks)slots.mask=bank.lessThanEqual(reached);
 const hazed=(rgb:unknown)=>mix(rgb,vec3(.36,.44,.52),float(1).sub(exp(bank.div(-5000))).mul(haze(banks)));
 // Colors of the vertices' own come in after the material's.
 if(material.vertexColors)slots.tinted=hazed;
 else{const base=vec4(slots.colour??materialColor);slots.colour=vec4(hazed(base.rgb),base.a);}
}});
/** Sets what the panorama holds nearer than the banks reach back to that distance, behind them, so that it closes any gap
 * between them and the land beyond. */
function setBack(material:T.Material){
 addShaderFeature(material,{key:'behind-the-banks',compile:shader=>{
  shader.uniforms.uBanks=reach;
  shader.vertexShader='uniform float uBanks;\n'+after(shader.vertexShader,'begin_vertex',`{float r=length(position.xz),d=r/panoramaLift;if(d<uBanks){
   float to=${g(NEAR)}+${g(EACH)}*log(uBanks/400.0),s=to/r,h=cameraPosition.y-${g(HORIZON.height)};transformed=vec3(position.x*s,(transformed.y-cameraPosition.y+h*panoramaLift)*s-h*to/uBanks+cameraPosition.y,position.z*s);}}`);
 },nodes:(slots:NodeSlots)=>{
  const {positionGeometry,positionLocal,cameraPosition,attribute,length,log,uniform,vec3,select}=slots.tsl;
  const at=slots.position??positionLocal,lift=attribute('panoramaLift','float'),far=uniform(0).onRenderUpdate(()=>reach.value),r=length(positionGeometry.xz),to=log(far.max(400).div(400)).mul(EACH).add(NEAR),s=to.div(r),h=cameraPosition.y.sub(HORIZON.height);
  slots.position=select(r.div(lift).lessThan(far),vec3(positionGeometry.x.mul(s),at.y.sub(cameraPosition.y).add(h.mul(lift)).mul(s).sub(h.mul(to).div(far.max(400))).add(cameraPosition.y),positionGeometry.z.mul(s)),at);
 }});
}

export function farBanks(){
 const group=new T.Group();group.name='far-banks';group.visible=false;let loaded=false,outside=true,drawn:(x:number,z:number)=>number=()=>0;
 return {
  group,
  /** The land's height as it is drawn, on the flat triangles between its posts; once loaded. */
  drawnAt:(x:number,z:number)=>drawn(x,z),
  /** Shown with the country. */
  show:(on:boolean)=>{outside=on;reach.value=loaded&&outside?BANKS.reach:0;group.visible=reach.value>0;},
  load:async(panorama?:T.Mesh)=>{
   const [stored,image]=await Promise.all([pixels('/assets/alps/banks-heights.webp'),persistent(async()=>{const image=new Image();image.src='/assets/alps/banks.webp';await image.decode();return image;})]);
   const {half,posts,step}=BANKS,each=2*half/(posts-1),position=new Float32Array(posts*posts*3),uv=new Float32Array(posts*posts*2),index:number[]=[];
   for(let j=0;j<posts;j++)for(let i=0;i<posts;i++){const v=j*posts+i;position.set([i*each-half,stored[v*4]*step+COUNTRY.low,j*each-half],v*3);uv.set([i/(posts-1),1-j/(posts-1)],v*2);}
   // The country's own land ends at a circle; this begins just inside it, a little lower.
   for(let v=0;v<posts*posts;v++)if(Math.hypot(position[v*3],position[v*3+2])<COUNTRY.half)position[v*3+1]-=3;
   for(let j=0;j<posts-1;j++)for(let i=0;i<posts-1;i++){
    const a=j*posts+i,x=(i+.5)*each-half,z=(j+.5)*each-half,off=Math.hypot(x,z);if(off<COUNTRY.half-each||off>half)continue;
    if([a,a+1,a+posts,a+posts+1].every(v=>stored[v*4]===0))continue;
    index.push(a,a+posts,a+1,a+1,a+posts,a+posts+1);
   }
   const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(position,3));geometry.setAttribute('uv',new T.BufferAttribute(uv,2));geometry.setIndex(index);geometry.computeVertexNormals();
   const map=new T.Texture(image);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;map.needsUpdate=true;
   const land=new T.Mesh(geometry,new T.MeshPhysicalMaterial({map,roughness:1,specularIntensity:0,/** Its haze is its own. */fog:false}));land.name='far-banks-land';
   const water=new T.Mesh(new T.RingGeometry(COUNTRY.half-2,half,96,24).rotateX(-Math.PI/2).translate(0,COUNTRY.lake,0),new T.MeshStandardMaterial({color:'#1c3a40',roughness:.22}));water.name='far-banks-lake';water.userData.skipSnow=true;
   for(const mesh of [land,water]){drawnIn(mesh.material as T.Material,true);mesh.frustumCulled=false;Object.assign(mesh.userData,{dynamic:true,skipPhotographic:true,passable:true});group.add(mesh);}
   drawn=(x,z)=>{
    const f=(v:number)=>T.MathUtils.clamp((v+half)/each,0,posts-1.001),i=Math.floor(f(x)),j=Math.floor(f(z)),u=f(x)-i,v=f(z)-j,y=(a:number,b:number)=>position[(b*posts+a)*3+1],p=y(i+1,j),q=y(i,j+1);
    if(u+v<=1){const o=y(i,j);return o+u*(p-o)+v*(q-o);}const o=y(i+1,j+1);return o+(1-u)*(q-o)+(1-v)*(p-o);
   };
   if(panorama)setBack(panorama.material as T.Material);
   loaded=true;
  },
 };
}
