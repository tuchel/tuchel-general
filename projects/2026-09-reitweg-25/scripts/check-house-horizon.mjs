import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import sharp from 'sharp';
import {build} from 'esbuild';
// The distant land (alpine-terrain.ts) stands where it is seen from the house: every point at its true bearing and
// elevation angle, so the Alps rise to the south, from the Wendelstein (east-southeast) round to the Zugspitze
// (south-southwest), at their real apparent heights. Published peaks (Wikidata coordinates and heights) meet the skyline
// within 0.15°. The backdrop moves with the camera and lowers by the camera's height over each point's true
// distance, so from high up the horizon still lies at eye level. Its picture is lit by the study's sun, with snow above the season's snow line. The country
// around the garden (open-country.ts) stands on its own heights.
await build({entryPoints:['alpine-terrain','sun-position','open-country'].map(n=>`lib/house-model/${n}.ts`),outdir:'tmp/horizon-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error',loader:{'.json':'json'}});
const {alpineTerrain,HORIZON,storedDistance,columnBearing,lightPanorama,snowLine}=await import('../tmp/horizon-check/alpine-terrain.mjs'),{SUN_SITE,sunDirection}=await import('../tmp/horizon-check/sun-position.mjs'),{COUNTRY,WOODS,countryHeight}=await import('../tmp/horizon-check/open-country.mjs');
const group=alpineTerrain(),mesh=group.getObjectByName('alpine-panorama'),EYE=1.65;
mesh.userData.anchor(EYE);group.updateMatrixWorld(true);
const R=6371000,rad=Math.PI/180,lat0=SUN_SITE.latitude*rad,lon0=SUN_SITE.longitude*rad,drop=d=>d*d*(1-HORIZON.refraction)/(2*R);

// Published peaks: bearing and elevation angle from the house's eye, with curvature and refraction.
const peaks=[['Zugspitze',47.421217,10.986314,2962],['Herzogstand',47.613667,11.307667,1731],['Benediktenwand',47.653056,11.465556,1801],['Wendelstein',47.702778,12.012222,1838],['Krottenkopf',47.545281,11.192781,2086],['Birkkarspitze',47.411389,11.4375,2749]];
const ray=new T.Raycaster(),eye=new T.Vector3(0,EYE,0),seen=[];
for(const [name,la,lo,h] of peaks){
 const p=la*rad,l=lo*rad,d=Math.acos(Math.sin(lat0)*Math.sin(p)+Math.cos(lat0)*Math.cos(p)*Math.cos(l-lon0))*R;
 const bearing=(Math.atan2(Math.sin(l-lon0)*Math.cos(p),Math.cos(lat0)*Math.sin(p)-Math.sin(lat0)*Math.cos(p)*Math.cos(l-lon0))/rad+360)%360;
 const angle=Math.atan((h-HORIZON.ground-EYE-drop(d))/d)/rad,hits=a=>{ray.set(eye,new T.Vector3(...sunDirection(bearing,a)));ray.far=4000;return ray.intersectObject(mesh,false).length>0;};
 assert(hits(angle-.15),`${name}: land at ${(angle-.15).toFixed(2)}°, bearing ${bearing.toFixed(1)}°`);
 assert(!hits(angle+.15),`${name}: sky at ${(angle+.15).toFixed(2)}°, bearing ${bearing.toFixed(1)}°`);
 seen.push(`${name} ${bearing.toFixed(0)}° ${angle.toFixed(2)}°`);
}
// The skyline by bearing: the highest land lies south (bearings 140–210°).
const p=mesh.geometry.attributes.position,{columns,rows}=HORIZON,skyline=Array.from({length:columns},(_,i)=>Math.atan2(p.getY(i*rows)-EYE,Math.hypot(p.getX(i*rows),p.getZ(i*rows)))/rad);
const highest=skyline.indexOf(Math.max(...skyline)),top=columnBearing(highest<HORIZON.south?highest*2:6144+(highest-HORIZON.south)*4);
assert(top>=140&&top<=210,`the highest skyline at ${top}°`);
// Nearer land in front: the drawn radius never grows down a column, from the skyline to the foreground.
for(let i=0;i<columns;i+=7)for(let j=1;j<rows;j++){const v=i*rows+j;assert(Math.hypot(p.getX(v),p.getZ(v))<=Math.hypot(p.getX(v-1),p.getZ(v-1))+.01);}
assert(storedDistance(0)===HORIZON.near&&Math.abs(storedDistance(255)-HORIZON.far)<1);
// The camera's height: anchoring higher raises every point with the camera, and lowers it by height × drawn radius ÷ true distance; the live view
// corrects from the anchor in the vertex shader; the viewer keeps it under the camera and re-anchors at rest.
{const lift=mesh.geometry.attributes.panoramaLift,before=p.getY(rows*100+20);mesh.userData.anchor(EYE+10);
 assert(Math.abs(before+10-mesh.geometry.attributes.position.getY(rows*100+20)-10*lift.getX(rows*100+20))<1e-3,'10 m higher lowers the land by 10 × r/d below the camera');
 const read=f=>fs.readFileSync(f,'utf8'),terrain=read('lib/house-model/alpine-terrain.ts'),viewer=read('lib/house-model/viewer.ts');
 assert(/transformed\.y-=\(cameraPosition\.y-panoramaAnchor\)\*\(panoramaLift-1\.0\)/.test(terrain)&&mesh.userData.dynamic&&!mesh.frustumCulled,'lowered by the camera height in the shader, kept out of the static batches');
 assert(/panorama\.onBeforeRender=\(_r,_s,view\)=>\{if\(view!==rig\.camera\)return;panorama\.position\.set\(view\.position\.x,0,view\.position\.z\)/.test(viewer),'centred under the camera');
 assert(/panorama\.userData\.anchor\(p\.y\);panoramaAt\.copy\(p\);live\?\.invalidate\(\);/.test(viewer),'re-anchored at rest for the path tracer');
 const about=read('components/studio/model/house-model.tsx');
 assert(/Copernicus WorldDEM-30 © DLR e\.V\. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018/.test(about)&&/modified Copernicus Sentinel data/.test(about),'the elevation and satellite data credited in About this model');}

// The picture, as published: lit from the west in the evening and from the east in the morning, whiter in winter.
const stored=async(name,one)=>{const data=await sharp(`public/assets/alps/${name}.webp`).ensureAlpha().raw().toBuffer();return one?Uint8Array.from({length:data.length/4},(_,i)=>data[i*4]):new Uint8ClampedArray(data);};
const picture={color:await stored('color'),slope:await stored('slope',true),distance:await stored('distance',true),shade:await stored('shade',true)};
const line=new Int16Array(8192).fill(2600),out=new Uint8Array(8192*256*4);
const lit=(azimuth,elevation,day)=>{const job=lightPanorama(picture,{direction:new T.Vector3(...sunDirection(azimuth,elevation)),sunlight:()=>new T.Color(3,3,3),sky:new T.Color(.6,.7,.9),air:()=>new T.Color(0,0,0),day,snow:0,overcast:0},line,out);let step=job.next();while(!step.done)step=job.next();
 return (test)=>{let sum=0,n=0;for(let c=1500;c<5000;c+=3)for(let r=0;r<150;r++){const i=r*8192+c;if(picture.distance[i]<180||!test(i))continue;sum+=(out[i*4+1]/255)**2.2*step.value;n++;}return sum/n;};};
const east=i=>picture.slope[i]>165,west=i=>picture.slope[i]<90,any=()=>true,evening=lit(255,20,200),e=[evening(east),evening(west),evening(any)],morning=lit(100,20,200),m=[morning(east),morning(west)];
assert(m[0]>m[1]*1.3&&e[1]>e[0]*1.3,`slopes face the sun: morning ${m.map(v=>v.toFixed(3))}, evening ${e.map(v=>v.toFixed(3))} (east, west)`);
assert(lit(255,20,20)(any)>e[2]*1.5,'snow in January');assert(snowLine(20)<1000&&snowLine(200)>2700);

// The country: level with the model's ground where that ends, on its own heights beyond, over the lake 42 m down.
const ground=x=>-5*T.MathUtils.smoothstep(x,55,140);
assert(countryHeight(200,-COUNTRY.from,0,ground)===ground(-COUNTRY.from)&&countryHeight(0,900,0,ground)===COUNTRY.low&&COUNTRY.low<COUNTRY.lake);
const heights=await stored('heights');assert.equal(heights.length,COUNTRY.posts**2*4);
const at=(x,z)=>heights[(Math.round((z+COUNTRY.half)/(2*COUNTRY.half)*(COUNTRY.posts-1))*COUNTRY.posts+Math.round((x+COUNTRY.half)/(2*COUNTRY.half)*(COUNTRY.posts-1)))*4]*COUNTRY.step+COUNTRY.low;
assert(at(1000,-300)<COUNTRY.lake&&at(-600,0)>0,'the lake lies east, higher land west');
// Its woods: the trees stand from 120 m out, clear of the neighbors, and from the east roof window the tallest top out a few
// degrees above eye level, as the owner's photographs show, with the mountains in view between them.
{const list=new Int16Array(Uint8Array.from(Buffer.from(JSON.parse(fs.readFileSync('lib/house-model/country-woods.json','utf8')).trees,'base64')).buffer),eye=[4.26,5.05,2.8],tops=[];
 const houses=JSON.parse(fs.readFileSync('lib/house-model/neighbors.json','utf8')).buildings.map(b=>b.footprint);
 for(let i=0;i<list.length;i+=4){const x=list[i]/10,z=list[i+1]/10,d=Math.hypot(x-eye[0],z-eye[2]),bearing=Math.atan2(x-eye[0],eye[2]-z)*180/Math.PI;
  assert(Math.hypot(x,z)>=119.9&&Math.hypot(x,z)<=350.1);assert(houses.every(f=>f.every((v,k)=>k%2||Math.hypot(v-x,f[k+1]-z)>5)),'clear of the neighbors');
  if(list[i+3]&&bearing>95&&bearing<115)tops.push(Math.atan2(list[i+2]/10-WOODS.rooted+WOODS.spruce[1]-eye[1],d)*180/Math.PI);}
 const highest=Math.max(...tops);assert(tops.length>50&&highest>2&&highest<7,`the spruces east top out ${highest.toFixed(1)}° above the roof window`);}
console.log(`Passed: published peaks meet the skyline within 0.15° (${seen.join(', ')}); the highest land lies at ${top.toFixed(0)}°; nearer land is drawn in front; the camera's height lowers each point by its true distance; slopes brighten toward the sun and whiten in winter; the country meets the model's ground and falls to the lake.`);
