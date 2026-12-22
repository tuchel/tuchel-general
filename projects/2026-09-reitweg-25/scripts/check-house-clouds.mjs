import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/clouds.ts','lib/house-model/device-tier.ts','lib/house-model/sun-position.ts'],outdir:'tmp/clouds-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {CLOUDS,SWEEP,coverageThreshold}=await import('../tmp/clouds-check/clouds.mjs');
const {tiers,tierFor}=await import('../tmp/clouds-check/device-tier.mjs');
const {sunDirection,sunStudyReading,initialSunStudy}=await import('../tmp/clouds-check/sun-position.mjs');

// The cloud field of clouds.ts (its shader, without the fine erosion), in JavaScript.
const fract=x=>x-Math.floor(x),mix=(a,b,t)=>a+(b-a)*t,smooth=(e0,e1,x)=>{const t=Math.min(1,Math.max(0,(x-e0)/(e1-e0)));return t*t*(3-2*t);};
const hash3=(x,y,z)=>{x=fract(x*.3183099+.1)*17;y=fract(y*.3183099+.1)*17;z=fract(z*.3183099+.1)*17;return fract(x*y*z*(x+y+z));};
const noise3=(x,y,z)=>{const ix=Math.floor(x),iy=Math.floor(y),iz=Math.floor(z),h=(a,b,c)=>hash3(ix+a,iy+b,iz+c);let fx=x-ix,fy=y-iy,fz=z-iz;fx=fx*fx*(3-2*fx);fy=fy*fy*(3-2*fy);fz=fz*fz*(3-2*fz);
 return mix(mix(mix(h(0,0,0),h(1,0,0),fx),mix(h(0,1,0),h(1,1,0),fx),fy),mix(mix(h(0,0,1),h(1,0,1),fx),mix(h(0,1,1),h(1,1,1),fx),fy),fz);};
const fbm3=(x,y,z,o)=>{let s=0,a=.5;for(let i=0;i<o;i++){s+=a*noise3(x,y,z);x=x*2.03+17.1;y=y*2.03+3.7;z=z*2.03+9.3;a*=.5;}return s;};
const density=(x,y,z,wind=CLOUDS.start)=>{
 const h=(y-CLOUDS.base)/(CLOUDS.top-CLOUDS.base);if(h<0||h>1)return 0;
 const qx=x+wind[0],qz=z+wind[1],groups=(fbm3(qx/9000,qz/9000,1.7,3)-.438)/.091,cells=(fbm3(qx/CLOUDS.cell,y/2400,qz/CLOUDS.cell,3)-.438)/.091;
 const excess=cells-(coverageThreshold(CLOUDS.coverage)-groups*.35);if(excess<=0)return 0;
 const top=.25+.75*Math.min(1,excess/1.6);return Math.min(1,excess/.8)*smooth(0,.05,h)*(1-smooth(top*.55,top,h));
};
const shade=(x,z,sun,wind)=>{const t0=CLOUDS.base/sun[1],t1=CLOUDS.top/sun[1],st=(t1-t0)/16;let tau=0;for(let i=0;i<16;i++){const t=t0+st*(i+.5);tau+=density(x+sun[0]*t,sun[1]*t,z+sun[2]*t,wind)*st;}return Math.exp(-tau*CLOUDS.extinction);};

// Fair-weather cumulus: a layer about a kilometre thick with its base near 1.4 km, a third of the sky covered, drifting
// at a spring breeze's 5–10 m/s.
assert(CLOUDS.base>=1000&&CLOUDS.base<=2000&&CLOUDS.top-CLOUDS.base>=800&&CLOUDS.top-CLOUDS.base<=1500,'cumulus heights');
assert(CLOUDS.coverage>=.25&&CLOUDS.coverage<=.5,'about a third of the sky');
// The coverage setting holds: over a 40 km square, the share of columns with cloud is within five points of it.
let columns=0,clouded=0;for(let x=-20000;x<20000;x+=400)for(let z=-20000;z<20000;z+=400){columns++;let c=0;for(let y=CLOUDS.base+20;y<CLOUDS.top;y+=120)c=Math.max(c,density(x,y,z));if(c>.05)clouded++;}
assert(Math.abs(clouded/columns-CLOUDS.coverage)<.05,`${(clouded/columns*100).toFixed(0)}% of the sky clouded`);
// At the opening hour the house stands in sunshine, with cloud shadows on the field toward the lake.
const reading=sunStudyReading({...initialSunStudy,enabled:true}),dir=sunDirection(reading.azimuth,reading.apparentElevation),len=Math.hypot(...dir),sun=dir.map(v=>v/len);
for(const [x,z] of [[0,0],[-45,0],[45,0],[0,-40],[0,45]])assert(shade(x,z,sun)>.98,`sunlight reaches the house at ${x},${z}`);
let near=0,nearN=0;// The field between the garden and the woods, as the opening view sees it (site-data.ts, alps).
for(const r of [160,190,220,255,295,340])for(let i=-6;i<=6;i++){const a=Math.atan2(61,31)+i*.087;nearN++;if(shade(-35+Math.cos(a)*r,-52+Math.sin(a)*r,sun)<.5)near++;}
assert(near/nearN>.15&&near/nearN<.67,`cloud shadows on part of the field toward the lake (${(near/nearN*100).toFixed(0)}%)`);
const speed=Math.hypot(...CLOUDS.wind);assert(speed>=5&&speed<=10,`wind ${speed.toFixed(1)} m/s`);
assert(CLOUDS.wind[0]>0&&CLOUDS.wind[1]<0,'clouds travel east-north-east');
const clouds=fs.readFileSync('lib/house-model/clouds.ts','utf8');
assert(/wind\.value\.set\(CLOUDS\.start\[0\]-flow\[0\]\*seconds/.test(clouds)&&clouds.includes('flow:readonly number[]=CLOUDS.wind'),'the sampling offset moves against the wind, so the clouds move with it');
// The sky texture gives the horizon most of its rows (rows follow the square root of the sine of elevation): the lowest
// 10° get two fifths, and at 5° elevation a row spans under 0.1°.
const row=e=>Math.sqrt(Math.sin(e*Math.PI/180));
assert(row(10)>.4,'the lowest 10° get two fifths of the rows');
const perRow=(row(5.01)-row(5))*CLOUDS.sky.height;assert(1/(perRow/.01)<.1,`${(1/(perRow/.01)).toFixed(3)}° a row at 5°`);
// Cloud shadows cover the lot with room to spare, at a few metres a texel.
const texel=CLOUDS.shadow.span/CLOUDS.shadow.size;assert(CLOUDS.shadow.span>=2000&&texel<=8,`${texel.toFixed(1)} m a shadow texel`);
// Detailed and Extreme, not on a phone; the sky and the sky light both read the clouds, which replace the flat layer; every lit surface takes
// their shadow, the breeze moves them and the path tracer's sun is dimmed by what is over the house.
for(const q of ['extreme','detailed'])assert(tiers[q].clouds,`${q} has clouds`);assert.equal(tierFor('detailed',true).clouds,false,'not on a phone');for(const q of ['balanced','model'])assert.equal(tiers[q].clouds,false,`${q} keeps the flat layer`);
// A new sun re-bakes the sky a few bands a frame, round the sky in a few frames, so dragging the time stays smooth.
const bands=CLOUDS.sky.height/CLOUDS.sky.band;assert(CLOUDS.sky.perFrame>=1&&bands/CLOUDS.sky.perFrame<=4,`${CLOUDS.sky.perFrame} of ${bands} bands a frame`);
assert(!/for\(let i=0;i<bands;i\+\+\)drawBand\(\)/.test(clouds),'no frame bakes the whole sky');
// The shader cannot be compiled here; at least it balances its braces.
const source=fs.readFileSync('lib/house-model/clouds.ts','utf8');
for(const [,glsl] of source.matchAll(/_WGSL=`([^`]*)`/g)){const body=glsl.replace(/\$\{[^}]*\}/g,'0');assert.equal((body.match(/\{/g)||[]).length,(body.match(/\}/g)||[]).length,'balanced braces in a cloud shader');}
const lighting=fs.readFileSync('lib/house-model/lighting.ts','utf8'),viewer=fs.readFileSync('lib/house-model/viewer.ts','utf8'),scene=fs.readFileSync('lib/house-model/photographic-scene.ts','utf8');
assert(/clouds\.toward\(gpu\.tsl,direction\)/.test(lighting)&&/cloudCoverage\.value=clouds\?0:SKY\.clouds/.test(lighting),'the sky shows the clouds instead of the flat layer');
assert(/clouds\?\.shade\(\[scene\]\)/.test(viewer),'lit surfaces take cloud shadows');
assert(/pace=breeze\?\.breezeOn\?1:sweeping&&!reduced\?SWEEP:0;/.test(viewer)&&/cloudClock\+=delta\*pace;if\(pace===SWEEP\)lighting\?\.sweep\(cloudClock\);else lighting\?\.drift\(cloudClock\);/.test(viewer),'the breeze moves the clouds, and so does a moving view; at rest without a breeze they stand');
assert(SWEEP>1&&SWEEP<=8);assert(/else if\(swept\)\{swept=false;lighting\?\.restClouds\(\);settleClouds\(\);\}/.test(viewer),'the traced picture follows once they stop');
// The traced light knows only the cloud over the house: the ground's shadows come with the colours it is multiplied by.
assert(/mix\(1,here,colourPassNode\(slots\.tsl\)\)/.test(clouds));
assert(/intensity\*=sunScale/.test(scene),'the traced sun is dimmed by cloud over the house');

// The Clouds toggle (More): off by default, so the sun's light reads alone while the time of day is scanned. Off, the
// field is empty, so the sky is clear and no shadow falls; the traced sun is at full strength. Switching re-bakes the
// sky as a new sun does, then the sky light, the room reflections and the traced image follow.
{const {createClouds}=await import('../tmp/clouds-check/clouds.mjs'),reads=[];
 const renderer={getRenderTarget:()=>null,setRenderTarget(){},render(){},readRenderTargetPixelsAsync:async()=>{reads.push(1);return new Uint8Array([128,0,0,0]);}};
 const c=createClouds(renderer,{tsl:await import('three/tsl'),NodeMaterial:T.Material,QuadMesh:class{render(){}}});
 assert.equal(c.enabled,false,'clouds start off');assert.equal(c.sky.image.width,1);assert.equal(c.shadow.image.height,1);assert.equal(c.atHouse(),1,'off, the sun reaches the house in full');assert.equal(reads.length,0,'without reading the graphics card');
 for(let i=0;i<8&&c.baking;i++)c.update(CLOUDS.sky.perFrame);c.drift(5);assert.equal(c.update(),false,'off, the breeze re-bakes nothing');
 assert.equal(c.setEnabled(true),true,'switching them on is a change');assert(c.baking,'on, the sky re-bakes');assert.equal(c.sky.image.width,CLOUDS.sky.width);
 for(let i=0;i<8&&c.baking;i++)c.update(CLOUDS.sky.perFrame);assert(!c.baking,'in a few frames');
 await Promise.resolve();await Promise.resolve();assert.equal(c.atHouse(),128/255,'on, what is over the house dims the traced sun');assert.equal(c.setEnabled(true),false,'switching on again changes nothing');
 c.sweep(9);assert.equal(c.update(4),'shadow','a moving view moves the shadow alone');assert(!c.baking&&c.update()===false);assert(c.rest()&&c.baking,'at rest the sky follows');for(let i=0;i<8&&c.baking;i++)c.update(CLOUDS.sky.perFrame);assert(!c.baking&&!c.rest());
 assert.equal(c.setEnabled(false),true,'and off again re-bakes');assert(c.baking&&c.atHouse()===1,'to a clear sky');assert.equal(c.sky.image.width,1);c.update();assert(!c.baking);c.dispose();
 assert(/fn cloudDensity\([^)]*\)->f32\{\n if\(field\.w<0\.5\)\{return 0\.0;\}/.test(source),'off, the field is empty: no cloud in the sky and no shadow on the ground');
 assert(/setClouds:\(on:boolean\)=>\{if\(!clouds\?\.setEnabled\(on\)\)return false;cloudsAll=true;return true;\}/.test(lighting),'the sky light follows once the sky is re-baked');
 assert(/setClouds:\(on:boolean\)=>\{if\(!lighting\?\.setClouds\(on\)\)return;settleClouds\(\);changed\(\);\}/.test(viewer)&&/settleClouds=\(\)=>\{clearTimeout\(cloudSettle\);cloudSettle=setTimeout\(\(\)=>\{void motionTrace\?\.relight\(\);probes\?\.request\(\);live\?\.relight\(\);changed\(\);\},SUN_SETTLE\);\}/.test(viewer),'room reflections and the traced image follow');
 const page=fs.readFileSync('components/studio/model/house-model.tsx','utf8'),panels=fs.readFileSync('components/studio/model/model-panels.tsx','utf8');
 assert(/\[clouds,setClouds\]=useState\(false\)/.test(page)&&/drifting=liveMode\?\(world\.weather\?\.cover\?\?0\)>\.25:clouds;/.test(page)&&/if\(ready\)api\.current\?\.setClouds\(!cooling&&drifting\);/.test(page),'off by default, kept across a change of detail');
 assert(/\.\.\.\(tiers\[quality\]\.clouds\?\['clouds' as const\]:\[\]\)/.test(page)&&/setClouds\(w==='clouds'\)/.test(page)&&/\['clouds','Clouds',Cloud\]/.test(panels),'Clouds among the weathers in Light, where the detail setting has them');}
console.log(`Passed: cumulus from ${CLOUDS.base} to ${CLOUDS.top} m covering ${CLOUDS.coverage*100}% of the sky, drifting ${speed.toFixed(1)} m/s with the breeze; ${(row(10)*100).toFixed(0)}% of the sky texture's rows for the lowest 10°; cloud shadows ${CLOUDS.shadow.span/1000} km across at ${texel.toFixed(1)} m a texel; off by default, with a Clouds toggle in More.`);
