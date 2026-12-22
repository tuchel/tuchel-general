import * as T from 'three';
import {buildTrees,finishFoliage,foliageMaterials,seasonTrees,type TreeSpec} from '../../lib/house-model/foliage';
import {FAR_TREES as F} from '../../lib/house-model/far-trees';

// Photographs the model's own trees for far-trees.ts: each from four heights, the light an even sky leaves on it in red,
// the way its leaves face in green and blue, its outline in alpha. bake.mjs opens this page and saves the picture.
declare global{interface Window{bake:(column:number)=>Promise<string>}}
const SKY=24;
const load=(name:string,color:boolean)=>new T.TextureLoader().loadAsync('/materials/'+name+'.webp').then(t=>{t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=color?T.SRGBColorSpace:T.NoColorSpace;t.anisotropy=8;return t;});
window.bake=async only=>{
 const [leafColor,leafNormal,barkColor,barkNormal]=await Promise.all([load('leaves-1024-color',true),load('leaves-1024-normal',false),load('bark-512-color',true),load('bark-512-normal',false)]);
 const size=F.frame*2,pad=F.frame*F.margin,renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true});renderer.setSize(size,size,false);renderer.setClearColor(0,0);renderer.outputColorSpace=T.LinearSRGBColorSpace;renderer.shadowMap.enabled=true;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.type=T.PCFShadowMap;
 const gl=renderer.getContext(),shot=()=>{const b=new Uint8Array(size*size*4);gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,b);return b;};
 const wide=F.frame*F.columns,high=F.frame*F.heights.length,light=new Float32Array(wide*high*2),facing=new Float32Array(wide*high*2),cover=new Float32Array(wide*high);
 const plan=[...[0,1,2,3].map(v=>['woodland',v,200] as const),...[0,1].map(v=>['woodland',v,15] as const),...[0,1].map(v=>['spruce',v,200] as const)];
 for(const [column,[kind,variant,day]] of plan.entries()){
  if(column!==only)continue;
  const materials=foliageMaterials('leaves'),spec:TreeSpec={x:0,z:0,r:F.size[kind][0],height:F.size[kind][1],seed:3000+variant%3,kind,far:kind==='spruce'};
  const group=buildTrees([spec],materials,'far-tree-bake');finishFoliage(group,{color:leafColor,normal:leafNormal},{color:barkColor,normal:barkNormal,metres:1});seasonTrees(group,materials,day);
  // A fourth broadleaf is the first from its other side.
  group.rotation.y=variant*1.9;
  group.traverse(o=>{const m=o as T.InstancedMesh;if(!m.isInstancedMesh)return;m.onBeforeRender=()=>{};m.onBeforeShadow=()=>{};m.count=1;m.frustumCulled=false;m.castShadow=m.receiveShadow=true;if(['tree-lod-core','tree-lod-cards','tree-leaves-close','tree-leaves-edged'].includes(m.name))m.visible=false;if(m.instanceColor)m.setColorAt(0,new T.Color(1,1,1));});
  const scene=new T.Scene();scene.add(group);
  const [radius,height]=F.size[kind],sun=new T.DirectionalLight(0xffffff,1);sun.castShadow=true;sun.shadow.mapSize.setScalar(1024);sun.shadow.bias=-.002;sun.shadow.normalBias=.05;Object.assign(sun.shadow.camera,{left:-16,right:16,top:16,bottom:-16,near:1,far:90});scene.add(sun,sun.target);sun.target.position.set(0,height/2,0);
  const ambient=new T.AmbientLight(0xffffff,0);scene.add(ambient);
  const views=F.heights.map(degrees=>{
   const e=degrees*Math.PI/180,[halfWide,halfHigh]=F.extent(radius,height,e),camera=new T.OrthographicCamera(-halfWide,halfWide,halfHigh,-halfHigh,1,200);
   camera.position.set(0,height/2+Math.sin(e)*80,Math.cos(e)*80);camera.lookAt(0,height/2,0);camera.updateMatrixWorld();return {camera,sum:new Float32Array(size*size*3)};
  });
  renderer.setViewport(pad*2,pad*2,size-pad*4,size-pad*4);
  for(let k=0;k<=SKY;k++){
   // The sky brightest overhead; the last a little light from every side, the ground's.
   if(k<SKY){const y=Math.sqrt((k+.5)/SKY),a=k*2.399963;sun.position.set(Math.cos(a)*Math.sqrt(1-y*y)*45,height/2+y*45,Math.sin(a)*Math.sqrt(1-y*y)*45);sun.intensity=Math.PI*3/SKY/Math.max(y,.3);ambient.intensity=0;}else{sun.intensity=0;ambient.intensity=Math.PI*.6;}
   renderer.shadowMap.needsUpdate=true;
   for(const {camera,sum} of views){renderer.render(scene,camera);const b=shot();for(let i=0;i<size*size;i++)for(let c=0;c<3;c++)sum[i*3+c]+=b[i*4+c]/255;}
  }
  for(const [row,{camera,sum}] of views.entries()){
   const kept:[T.Mesh,T.Material|T.Material[]][]=[];
   group.traverse(o=>{const m=o as T.Mesh;if(!m.isMesh)return;kept.push([m,m.material]);const own=m.material as T.MeshStandardMaterial,n=own.clone();n.onBeforeCompile=s=>{own.onBeforeCompile(s,renderer);s.fragmentShader=s.fragmentShader.replace('#include <dithering_fragment>','gl_FragColor=vec4(normalize(vNormal)*(gl_FrontFacing||'+(own.side===T.DoubleSide?'false':'true')+'?1.0:-1.0)*.5+.5,1.0);');};n.customProgramCacheKey=()=>'facing'+own.uuid;n.alphaToCoverage=false;m.material=n;});
   renderer.render(scene,camera);const n=shot();kept.forEach(([m,own])=>{m.material=own;});
   // Every four samples make one point of the picture, weighed by what the tree covers of it.
   for(let y=0;y<F.frame;y++)for(let x=0;x<F.frame;x++){
    let hit=0,l=0,nx=0,ny=0;
    for(let k=0;k<4;k++){const i=((y*2+(k>>1))*size+x*2+(k&1)),a=n[i*4+3]/255;if(!a)continue;hit+=a;l+=a*(sum[i*3]*.25+sum[i*3+1]*.65+sum[i*3+2]*.1);nx+=a*(n[i*4]/127.5-1);ny+=a*(n[i*4+1]/127.5-1);}
    const at=(high-1-(row*F.frame+(F.frame-1-y)))*wide+column*F.frame+x;cover[at]=hit/4;if(hit){light[at]=l/hit;facing[at*2]=nx/hit;facing[at*2+1]=ny/hit;}
   }
  }
 }
 Object.assign(window,{sheet:{width:wide,height:high}});
 // Bare limbs count for more than they cover, or the thin ones would drop out of the picture.
 // Each column at the same middle brightness, so that the instance's own tint sets the color.
 const out=new Uint8Array(wide*high*4);
 {const c=only;
  const all:number[]=[];for(let y=0;y<high;y++)for(let x=0;x<F.frame;x++){const i=y*wide+c*F.frame+x;if(cover[i]>.5)all.push(light[i]);}
  all.sort((a,b)=>a-b);const mean=all.reduce((a,b)=>a+b,0)/all.length;
  for(let y=0;y<high;y++)for(let x=0;x<F.frame;x++){const i=y*wide+c*F.frame+x;out[i*4]=Math.min(255,light[i]/mean*.4*255);out[i*4+1]=(facing[i*2]*.5+.5)*255;out[i*4+2]=(facing[i*2+1]*.5+.5)*255;out[i*4+3]=Math.min(1,cover[i]*(plan[c][2]===15?2.2:1))*255;}
 }
 // Rows run from the bottom, as read; the picture's from the top.
 let text='';for(let y=high-1;y>=0;y--){const row=out.subarray(y*wide*4,(y+1)*wide*4);for(let i=0;i<row.length;i+=32768)text+=String.fromCharCode(...row.subarray(i,i+32768));}
 return btoa(text);
};
