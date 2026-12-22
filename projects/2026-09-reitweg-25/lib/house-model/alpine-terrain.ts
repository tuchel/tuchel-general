import * as T from 'three';
import {persistent} from './downloads';
import panorama from './panorama.json';
import {addShaderFeature} from './shader-features';
import {SUN_SITE,sunDirection} from './sun-position';

/** The land around the house out to 125 km as it is seen from it: the Alps from the Wendelstein (east-southeast) round
 * to the Wetterstein and Ammergau ranges (south-southwest), the lake and the foreland. Every point keeps its true bearing
 * and elevation angle, with the earth's curvature and refraction (scripts/build-panorama.sh, from a 30 m elevation model).
 * Distances are drawn compressed into 1.4–2.9 km, nearer land always in front of farther. The backdrop moves with
 * the camera, up and down too, and lowers by the camera's height over each point's true distance, so the angles hold from any view.
 * Its picture is worked out here, not photographed: the ground's own colour from cloud-free satellite images, lit by the
 * study's sun with the mountains' own shadows, whitened above the season's snow line, and seen through the air. */
export const HORIZON=panorama;
const RADIUS:[number,number]=[1400,2900],EARTH=6371000,WIDTH=8192,HEIGHT=256,SOUTH=6144,rad=Math.PI/180;
const bytes=(text:string)=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
/** The height the earth's curvature, less refraction, lowers a point `d` metres away. */
const drop=(d:number)=>d*d*(1-panorama.refraction)/(2*EARTH);
/** True distance (m) of a stored distance, 0 to 255, even in its logarithm. */
export const storedDistance=(v:number)=>panorama.near*(panorama.far/panorama.near)**(v/255);
/** True bearing (degrees) at a picture column. The south, 95° to 245°, takes three quarters of the picture. */
export const columnBearing=(c:number)=>c<SOUTH?95+c*150/SOUTH:245+(c-SOUTH)*210/(WIDTH-SOUTH);
const LEVEL=196,rowAngle=(r:number)=>r<=LEVEL?panorama.top-r*3.12/LEVEL:-.5-(r-LEVEL)*.025-((r-LEVEL)/60)**2*2;
const angleRow=(a:number)=>a>=-.5?(panorama.top-a)*LEVEL/3.12:LEVEL+(-.025+Math.sqrt(.000625+(-.5-a)*8/3600))*1800/4;

/** How clear the air is: the share of light lost per kilometre, red to blue. */
const HAZE=[.0085,.0112,.0152];
/** The height (m above the sea) from which snow lies on the northern Alps, by day of the year: an average winter's. */
const SNOW_LINE:[number,number][]=[[1,950],[46,850],[75,1000],[105,1400],[135,1850],[166,2350],[196,2800],[235,3000],[265,2650],[290,2150],[315,1550],[340,1100],[366,950]];
export const snowLine=(day:number)=>{const i=Math.max(1,SNOW_LINE.findIndex(([d])=>d>=day)),[a,x]=SNOW_LINE[i-1],[b,y]=SNOW_LINE[i];return x+(y-x)*Math.min(1,Math.max(0,(day-a)/(b-a)));};
const ramp=(v:number,a:number,b:number)=>{const t=Math.min(1,Math.max(0,(v-a)/(b-a)));return t*t*(3-2*t);};

/** The light of the moment, in the scene's own units (lighting.ts). */
export type FarLight={
 /** Toward the sun, or the moon after dark. */direction:T.Vector3;
 /** That light on a surface facing it, where it stands `extra` degrees higher than at the house (a summit sees farther round the earth). */
 sunlight:(extra:number)=>T.Color;
 /** The sky's light on level ground. */sky:T.Color;
 /** The air's own colour toward a direction. */air:(toward:T.Vector3)=>T.Color;
 day:number;/** 0 to 1: snow lying at the house. */snow:number;/** 0 to 1: cloud over the whole sky. */overcast:number;
};
/** The picture's sources, one byte per value: ground colour (four to a point: the square root of reflectance over 0.8, and
 * one unused); slope toward the east, slope toward the north and open water, one under another; distance; and at half
 * the size, one under another, the height of the land toward eight bearings (75° to 285°, 60° at most). */
export type FarPicture={color:Uint8ClampedArray;slope:Uint8Array;distance:Uint8Array;shade:Uint8Array};
/** Lights the picture into `out`, handing control back every few columns; returns what its full brightness stands for. */
export function* lightPanorama(picture:FarPicture,light:FarLight,skyline:Int16Array,out:Uint8Array):Generator<void,number>{
 const {color,shade}=picture,{direction:to}=light;
 const elevation=Math.asin(Math.min(1,Math.max(-1,to.y)))/rad,azimuth=Math.atan2(to.x,-to.z)/rad+SUN_SITE.planNorthBearing,flat=Math.hypot(to.x,to.z);
 const east=Math.sin(azimuth*rad)*flat,north=Math.cos(azimuth*rad)*flat;
 // The two bearings whose land may stand before the sun, and the share of the second.
 const turn=Math.min(6.999,Math.max(0,(((azimuth%360)+360)%360-75)/30)),near=Math.floor(turn),share=turn-near,TILE=WIDTH*HEIGHT/4,shadeA=near*TILE,shadeB=shadeA+TILE,NORTH=WIDTH*HEIGHT;
 // Tables: distance, what the air leaves of a colour, slopes, reflectances, sunlight by height, and the screen's curve.
 const distance=new Float32Array(256),lower=new Float32Array(256),clear=new Float32Array(768),slope=new Float32Array(256),ground=new Float32Array(256);
 for(let v=0;v<256;v++){
  const d=storedDistance(v),n=(v/255-.5)*2;distance[v]=d;lower[v]=drop(d);slope[v]=n/Math.max(.02,1-Math.abs(n));ground[v]=(v/255)**2*.8;
  for(let k=0;k<3;k++)clear[v*3+k]=Math.exp(-HAZE[k]*(1+2.2*light.overcast)*d/1000);
 }
 const BINS=128,BIN=30,sun=new Float32Array(BINS*3);
 for(let b=0;b<BINS;b++){const h=Math.max(0,b*BIN-panorama.ground),extra=Math.sqrt(2*h/EARTH)/rad;light.sunlight(extra).toArray(sun,b*3);}
 const white=.85/Math.PI,scale=Math.max(1e-6,...[0,1,2].map(k=>white*(sun[(BINS-1)*3+k]+[light.sky.r,light.sky.g,light.sky.b][k])))*1.1;
 const curve=new Uint8Array(4097);for(let i=0;i<=4096;i++){const x=i/4096;curve[i]=Math.round(255*(x<=.0031308?x*12.92:1.055*x**(1/2.4)-.055));}
 const tan=Float32Array.from({length:HEIGHT},(_,r)=>Math.tan(rowAngle(r+.5)*rad)),line=snowLine(light.day)*(1-light.snow),toward=new T.Vector3();
 const skyR=light.sky.r,skyG=light.sky.g,skyB=light.sky.b,k4=4096/scale;
 for(let c=0;c<WIDTH;c++){
  if(c%128===127)yield;
  toward.set(...sunDirection(columnBearing(c+.5),1.6));const air=light.air(toward),airR=air.r,airG=air.g,airB=air.b;
  const first=Math.min(HEIGHT-1,Math.max(0,Math.floor(angleRow(skyline[c]/1000))-6)),half=c>>1;
  for(let r=first;r<HEIGHT;r++){
   const p=r*WIDTH+c,i=p*4,s=(r>>1)*(WIDTH/2)+half,v=picture.distance[p],e=slope[picture.slope[p]],n=slope[picture.slope[NORTH+p]];
   const height=panorama.ground+panorama.height+distance[v]*tan[r]+lower[v],length=1/Math.sqrt(1+e*e+n*n);
   let R=ground[color[i]],G=ground[color[i+1]],B=ground[color[i+2]];
   const water=picture.slope[2*NORTH+p]/255;
   // Snow: later in the year only high up, first on slopes that face north, thin on steep rock, and shed by forest.
   const broken=((c*7919+(r*104729))%97)/97-.5,lies=ramp(height+n*260*length+broken*90,line-170,line+260);
   if(lies>0&&water<.5){
    const forest=1-ramp(R*.3+G*.5+B*.2,.035,.075),cover=lies*(1-.62*forest)*(.35+.65*ramp(length,.5,.78));
    R+=(.78-R)*cover;G+=(.81-G)*cover;B+=(.86-B)*cover;
   }
   // The sun, where no nearer summit stands before it, and the sky by how much of it the slope sees.
   const facing=(e*east+n*north+to.y)*length;let lit=0;
   if(facing>0){const block=(shade[s+shadeA]*(1-share)+shade[s+shadeB]*share)*60/255;lit=facing*ramp(elevation-block,-.9,1.1);}
   const bin=Math.min(BINS-1,Math.max(0,(height/BIN)|0))*3,open=.35+.65*(1+length)/2;
   let x=R/Math.PI*(sun[bin]*lit+skyR*open),y=G/Math.PI*(sun[bin+1]*lit+skyG*open),z=B/Math.PI*(sun[bin+2]*lit+skyB*open);
   // Open water seen at a low angle mirrors the sky over it.
   if(water>0){const m=water*.5;x+=(airR-x)*m;y+=(airG-y)*m;z+=(airB-z)*m;}
   const a=v*3,tr=clear[a],tg=clear[a+1],tb=clear[a+2];
   x=x*tr+airR*(1-tr);y=y*tg+airG*(1-tg);z=z*tb+airB*(1-tb);
   out[i]=curve[Math.min(4096,x*k4|0)];out[i+1]=curve[Math.min(4096,y*k4|0)];out[i+2]=curve[Math.min(4096,z*k4|0)];out[i+3]=255;
  }
  // Above the skyline its own colour goes on, so none of the sky's bleeds into the edge.
  const edge=(first*WIDTH+c)*4;for(let r=0;r<first;r++)out.copyWithin((r*WIDTH+c)*4,edge,edge+4);
 }
 return scale;
}

/** The pixels of a data picture, as stored. The page opens on the land around the house, so its pictures are asked for
 * ahead of the surfaces', which have a plain color to stand in for them. */
export const pixels=async(name:string)=>{
 const file=await persistent(async()=>{const answer=await fetch(name,{priority:'high'});if(!answer.ok)throw new Error(`${name}: ${answer.status}`);return answer.blob();});
 const image=await createImageBitmap(file,{colorSpaceConversion:'none',premultiplyAlpha:'none'}),canvas=document.createElement('canvas');
 canvas.width=image.width;canvas.height=image.height;const at=canvas.getContext('2d',{willReadFrequently:true})!;at.drawImage(image,0,0);image.close();
 return at.getImageData(0,0,canvas.width,canvas.height).data;
};
const grey=(data:Uint8ClampedArray)=>{const one=new Uint8Array(data.length/4);for(let i=0;i<one.length;i++)one[i]=data[i*4];return one;};

export function alpineTerrain(){
 const group=new T.Group();group.name='atmospheric-alpine-terrain';
 const {columns,rows}=panorama,line=new Int16Array(bytes(panorama.skyline).buffer),far=bytes(panorama.distances),wide=columns+1,count=wide*rows;
 const flat=new Float32Array(count*3),lift=new Float32Array(count),uv=new Float32Array(count*2),pixel=new Uint32Array(count);
 // Picture column of a mesh column: every second one over the south, every fourth over the rest.
 const column=(i:number)=>i<=panorama.south?i*2:SOUTH+(i-panorama.south)*4;
 for(let i=0;i<wide;i++){
  const c=column(i),k=i%columns,top=line[k]/1000,dir=new T.Vector3(...sunDirection(columnBearing(c),0));
  for(let j=0;j<rows;j++){
   const v=i*rows+j,angle=top+(panorama.bottom-top)*(j/(rows-1))**.8,s=far[k*rows+j],d=storedDistance(s),r=RADIUS[0]+(RADIUS[1]-RADIUS[0])*s/255,row=angleRow(angle);
   lift[v]=r/d;flat[v*3]=dir.x*r;flat[v*3+1]=r*Math.tan(angle*rad)+panorama.height*lift[v];flat[v*3+2]=dir.z*r;
   uv[v*2]=c/WIDTH;uv[v*2+1]=row/HEIGHT;pixel[v]=Math.min(HEIGHT-1,Math.floor(row))*WIDTH+c%WIDTH;
  }
 }
 // Drawn from the north round, so a view of the south or over the lake is one unbroken run (overview.ts, horizonRange).
 const indices:number[]=[],first=panorama.south+Math.round((columns-panorama.south)*115/210);
 for(let n=0;n<columns;n++)for(let j=0;j<rows-1;j++){const a=(first+n)%columns*rows+j,b=a+rows;indices.push(a,a+1,b,b,a+1,b+1);}
 const colours=new Float32Array(count*3).fill(.6),geometry=new T.BufferGeometry();geometry.setIndex(indices);geometry.setAttribute('uv',new T.BufferAttribute(uv,2));
 geometry.setAttribute('color',new T.BufferAttribute(colours,3));geometry.setAttribute('panoramaLift',new T.BufferAttribute(lift,1));
 const out=new Uint8Array(WIDTH*HEIGHT*4).fill(190),map=new T.DataTexture(out,WIDTH,HEIGHT);
 map.colorSpace=T.SRGBColorSpace;map.wrapS=T.RepeatWrapping;map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;map.generateMipmaps=true;map.anisotropy=4;map.needsUpdate=true;
 // Light and air are in the picture, so the scene's near fog and its shadows leave it alone.
 const material=new T.MeshBasicMaterial({map,side:T.DoubleSide,fog:false,toneMapped:false}),anchorHeight={value:0};
 addShaderFeature(material,{key:'camera-anchored-panorama',compile:shader=>{
  shader.uniforms.panoramaAnchor=anchorHeight;
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float panoramaLift;\nuniform float panoramaAnchor;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\n transformed.y-=(cameraPosition.y-panoramaAnchor)*(panoramaLift-1.0);');
 },nodes:slots=>{
  const {attribute,uniform,vec3,positionLocal,cameraPosition}=slots.tsl,anchor=uniform(0).onRenderUpdate(()=>anchorHeight.value);
  slots.position=(slots.position??positionLocal).sub(vec3(0,cameraPosition.y.sub(anchor).mul(attribute('panoramaLift','float').sub(1)),0));
 }});
 const mesh=new T.Mesh(geometry,material);mesh.name='alpine-panorama';mesh.frustumCulled=false;
 mesh.userData={scenicBackdrop:true,dynamic:true};group.add(mesh);
 /** Places the backdrop for a camera at `height` (m above the house's ground): the geometry is built for that height,
  * which the path tracer reads, and the live view corrects the rest. A fresh geometry, so a traced scene converts it
  * again. */
 const anchor=(height:number)=>{
  if(mesh.geometry!==geometry&&Math.abs(height-anchorHeight.value)<1e-5)return;
  const positions=new Float32Array(flat);for(let v=0;v<count;v++)positions[v*3+1]-=height*(lift[v]-1);
  const next=geometry.clone();next.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  if(mesh.geometry!==geometry)mesh.geometry.dispose();mesh.geometry=next;anchorHeight.value=height;
 };
 anchor(0);mesh.userData.anchor=anchor;mesh.userData.anchorHeight=()=>anchorHeight.value;
 // The skyline at every picture column, between the mesh's.
 const skyline=new Int16Array(WIDTH);for(let i=0;i<columns;i++){const a=column(i),b=column(i+1),y=line[i],z=line[(i+1)%columns];for(let c=a;c<b;c++)skyline[c]=y+(z-y)*(c-a)/(b-a);}
 let picture:FarPicture|undefined,latest:FarLight|undefined,busy=false,over=false;
 const linear=Float32Array.from({length:256},(_,i)=>{const x=i/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;}),work=new Uint8Array(out.length);
 // Worked out a few milliseconds at a time between frames, in longer steps while the model still loads or where frames are slow anyway; while the sun is being moved, each picture is finished
 // before the next begins, so the land follows it.
 const relight=async()=>{
  if(busy||!picture)return;busy=true;
  while(latest&&!over){
   const light=latest;latest=undefined;const job=lightPanorama(picture,light,skyline,work);let step=job.next(),slice=performance.now(),spend=mesh.userData.lit?6:40;
   while(!step.done){if(performance.now()-slice>spend){const from=performance.now();await new Promise(done=>setTimeout(done,0));slice=performance.now();if(slice-from>60)spend=40;}step=job.next();}
   if(over)break;
   out.set(work);material.color.setScalar(step.value);map.needsUpdate=true;
   // The path tracer shrinks a picture this wide, so it reads the same colours at the mesh's own points.
   for(let v=0;v<count;v++){const p=pixel[v]*4;for(let k=0;k<3;k++)colours[v*3+k]=linear[out[p+k]];}
   (mesh.geometry.attributes.color.array as Float32Array).set(colours);mesh.geometry.attributes.color.needsUpdate=true;mesh.userData.lit=(mesh.userData.lit??0)+1;
   mesh.userData.changed?.();
  }
  busy=false;
 };
 map.addEventListener('dispose',()=>{over=true;});
 /** Lights the land for the moment; until its picture has loaded it stands in the air's own colour. */
 mesh.userData.light=(light:FarLight)=>{
  latest=light;
  if(!picture)material.color.copy(light.air(new T.Vector3(...sunDirection(180,1.6)))).multiplyScalar(1/linear[190]);
  else void relight();
 };
 /** Fetches the land's picture. */
 mesh.userData.load=async()=>{
  const [color,slope,distance,shade]=await Promise.all(['/assets/alps/color.webp','/assets/alps/slope.webp','/assets/alps/distance.webp','/assets/alps/shade.webp'].map(pixels));
  picture={color,slope:grey(slope),distance:grey(distance),shade:grey(shade)};void relight();
 };
 return group;
}
