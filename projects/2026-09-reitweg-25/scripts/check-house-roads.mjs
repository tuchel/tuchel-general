import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {build} from 'esbuild';
// The roads and the railway round Bernried (roads.ts): the map's own places are met, the line passes under the road to
// Seeshaupt with room for a train and its wire, the land is made up to it, no tree of the country's stands on any of
// them, nothing reaches into the garden's setting, and the meshes stay small.
await build({entryPoints:['roads','bernried','far-shore'].map(n=>`lib/house-model/${n}.ts`),outdir:'tmp/roads-check',outExtension:{'.js':'.mjs'},bundle:true,splitting:true,platform:'node',format:'esm',packages:'external',logLevel:'error',loader:{'.json':'json'}});
const {atBridge,countryRoads,onRoad,roadLand}=await import('../tmp/roads-check/roads.mjs'),{BERNRIED,builtOn}=await import('../tmp/roads-check/bernried.mjs'),data=JSON.parse(fs.readFileSync('lib/house-model/country-roads.json','utf8'));
const corners=l=>Array.from({length:(l.length-1)/3},(_,i)=>l.slice(1+i*3,4+i*3));
const [line]=data.rail.map(corners);let length=0;
line.forEach(([x,z,y],i)=>{assert(Math.hypot(x,z)<1357&&Math.hypot(x,z)>600);if(!i)return;const [a,b,c]=line[i-1],d=Math.hypot(x-a,z-b);length+=d;assert(Math.abs(y-c)<.03*d+.11,`the line rises ${(y-c).toFixed(1)} m in ${d.toFixed(0)} m`);});
assert(length>2000&&length<2400);
const railAt=(x,z)=>line.reduce((best,p)=>{const d=Math.hypot(p[0]-x,p[1]-z);return d<best[0]?[d,p[2]]:best;},[1e9,0])[1];
assert.equal(data.bridges.length,1);const deck=corners(data.bridges[0]),over=deck.reduce((a,b)=>Math.hypot(a[0]+537,a[1]-444)<Math.hypot(b[0]+537,b[1]-444)?a:b);
assert(over[2]-railAt(-537,444)>6.4&&over[2]-railAt(-537,444)<9.5,`the road crosses ${(over[2]-railAt(-537,444)).toFixed(1)} m over the rails`);
for(const [x,z,what] of [[-266,-500,'the road junction in the village'],[-253,-252,'Seeshaupter Straße'],[line[20][0],line[20][1],'the railway']])assert(onRoad(x,z)&&builtOn(x,z),`no tree on ${what}`);
assert.equal(roadLand(0,0,1),1);assert.equal(roadLand(300,300,7),7);assert(Math.abs(roadLand(line[20][0],line[20][1],20)-line[20][2])<.3,'the land is cut to the railway');
for(const l of [...data.paved,...data.gravel])for(const [x,z] of corners(l))assert(Math.max(Math.abs(x),Math.abs(z))>164.9&&Math.hypot(x,z)<1357,`a road at ${x}, ${z}`);
assert(atBridge(-532,433)&&!atBridge(-590,430),'the survey’s own low roof at the bridge is left out');
let inside=0;for(let i=0;i<BERNRIED.rects.length;i+=5)if(data.paved.some(l=>corners(l).some(([x,z])=>Math.hypot(x-BERNRIED.rects[i]/10,z-BERNRIED.rects[i+1]/10)<2)))inside++;
assert(inside<5,`${inside} roads run into the middle of a building`);
const land=(x,z)=>roadLand(x,z,2*Math.sin(x/90)),from=performance.now(),group=countryRoads(land,()=>0),took=performance.now()-from;let triangles=0;
for(const mesh of group.children){const g=mesh.geometry,p=g.attributes.position;assert(p.array.every(Number.isFinite),mesh.name);triangles+=(g.index?.count??p.count)/3;
 if(/^(country|railway)/.test(mesh.name))for(let i=0;i<p.count;i++)assert(Math.max(Math.abs(p.getX(i)),Math.abs(p.getZ(i)))>158);}
const bed=group.getObjectByName('railway-bed').geometry.attributes.position;for(let i=1;i<bed.count;i+=4)assert(bed.getY(i)>land(bed.getX(i),bed.getZ(i))+.2,'the ballast lies on the land');
assert(triangles<150000,`${triangles} triangles`);assert(new T.Box3().setFromObject(group.getObjectByName('railway-platform')).getSize(new T.Vector3()).length()>120);
console.log(`Passed: ${data.paved.length+data.gravel.length} streets and tracks and ${length.toFixed(0)} m of railway, the road to Seeshaupt ${(over[2]-railAt(-537,444)).toFixed(1)} m over it, clear of trees; ${Math.round(triangles/1000)}k triangles laid in ${took.toFixed(0)} ms.`);
