// The roads round the garden join up: the lane reaches both edges of the setting's level ground, where the park's road
// carries on from it; the side road leaves the lane without a gap; and no trunk stands on any of them.
import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
import {readFileSync} from 'node:fs';
await build({entryPoints:['front-wall','lanes','landscape-context','site-data'].map(n=>`lib/house-model/${n}.ts`),outdir:'tmp/lanes-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',loader:{'.json':'json'}});
const load=n=>import(`../tmp/lanes-check/${n}.mjs`),{buildFrontWall}=await load('front-wall'),{fromPaths,sideRoads}=await load('lanes'),{landscapeContext}=await load('landscape-context'),{COUNTRY_EDGE,ROAD_WIDTH,fromLane}=await load('site-data');
const points=mesh=>{const p=mesh.geometry.attributes.position;return Array.from({length:p.count},(_,i)=>[p.getX(i),p.getZ(i)]);};
const lane=points(buildFrontWall(color=>new T.MeshStandardMaterial({color})).getObjectByName('lane-asphalt')),{paths}=JSON.parse(readFileSync('lib/house-model/park.json','utf8')),roads=paths.filter(p=>p[0]===3.6);
for(const side of [-1,1]){const end=lane.filter(([,z])=>z*side>COUNTRY_EDGE-3);assert(end.length>=2&&end.some(([,z])=>z*side>COUNTRY_EDGE-.6),`the lane reaches z = ${side*COUNTRY_EDGE}`);
 const x=end.reduce((a,p)=>a+p[0],0)/end.length;assert(fromPaths(x,side*(COUNTRY_EDGE+2),roads)<0,`the park's road carries on from it at z = ${side*COUNTRY_EDGE}`);}
const start=points(sideRoads(()=>0).getObjectByName('side-road-asphalt')).slice(0,3);assert(start.every(p=>fromLane(p)<ROAD_WIDTH/2+.6)&&fromLane(start[1])<ROAD_WIDTH/2,'the side road starts within the lane');
let trunks=0;landscapeContext().group.traverse(o=>{for(const set of o.userData.treeSets??[])for(const at of set.origins){trunks++;assert(fromPaths(at.x,at.z)>.4,`a trunk at (${at.x.toFixed(1)}, ${at.z.toFixed(1)}) on a road or path`);}});
assert(trunks>100);console.log(`Passed: the lane runs on into the park's roads both ways, the side road joins it, none of ${trunks} trunks stands on them.`);
