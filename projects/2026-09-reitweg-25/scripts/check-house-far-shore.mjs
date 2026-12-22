import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {build} from 'esbuild';
// The churches, villages and woods round the lake (far-shore.ts) stand where the map has them: each tower's bearing and
// distance from the house match its mapped coordinates, and its top the height given. The houses' and trees' numbers
// (scripts/panorama/9-far-shore.py) stay within reach, on land, clear of the churches and of the house's own ground.
await build({entryPoints:['far-shore','sun-position','open-country'].map(n=>`lib/house-model/${n}.ts`),outdir:'tmp/far-shore-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error',loader:{'.json':'json'}});
const {CHURCHES,church,towerHeight,village}=await import('../tmp/far-shore-check/far-shore.mjs'),{SUN_SITE}=await import('../tmp/far-shore-check/sun-position.mjs'),{COUNTRY}=await import('../tmp/far-shore-check/open-country.mjs');
const rad=Math.PI/180,said=[],[shiftX,shiftNorth]=JSON.parse(fs.readFileSync('lib/house-model/neighbors.json','utf8')).fit.shift;
// Coordinates from OpenStreetMap; Bernried's are of the churches, a few steps from their towers.
const mapped={'St. Martin, Bernried':[47.86684,11.29594,25],'Mariä Himmelfahrt, Bernried':[47.86615,11.295,20],'St. Michael, Seeshaupt':[47.8253461,11.3022155,3],'St. Johann Baptist und Georg, Holzhausen':[47.8773803,11.3443784,3]};
for(const c of CHURCHES){
 const [la,lo,within]=mapped[c.name],north=(la-SUN_SITE.latitude)*111190,east=(lo-SUN_SITE.longitude)*rad*Math.cos(la*rad)*6378137,turn=SUN_SITE.planNorthBearing*rad;
 const x=east*Math.cos(turn)-north*Math.sin(turn)+shiftX,z=-(east*Math.sin(turn)+north*Math.cos(turn))-shiftNorth,off=Math.hypot(x-c.at[0],z-c.at[1]);
 assert(off<within+Math.hypot(x,z)*.004,`${c.name}: ${off.toFixed(0)} m from its mapped place (${x.toFixed(0)}, ${z.toFixed(0)})`);
 const g=church(c);g.computeBoundingBox();const {min,max}=g.boundingBox;
 assert(Math.abs(max.y-c.ground-towerHeight(c))<1&&min.y<c.ground,`${c.name}: ${(max.y-c.ground).toFixed(1)} m tall, rooted in the ground`);assert(g.attributes.color&&g.attributes.position.count<6000);
 said.push(`${c.name.split(', ')[1]} ${towerHeight(c).toFixed(0)} m at ${Math.hypot(...c.at).toFixed(0)} m`);
}
const read=name=>{const b=fs.readFileSync(`public/assets/alps/${name}.bin`);return new Int16Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length));};
const houses=read('far-houses'),woods=read('far-woods');
assert(houses.length%7===0&&woods.length%4===0&&houses.length/7>3000&&houses.length/7<6000&&woods.length/4<25000);
for(let i=0;i<houses.length;i+=7){const x=houses[i]/2,z=houses[i+1]/2,d=Math.hypot(x,z);assert(d>=329&&d<6201&&houses[i+2]/50>COUNTRY.lake-1);assert(CHURCHES.every(c=>Math.hypot(x-c.at[0],z-c.at[1])>8),'clear of the towers');}
for(let i=0;i<woods.length;i+=4){const d=Math.hypot(woods[i]/2,woods[i+1]/2);assert(d>=329&&d<5201&&woods[i+3]>0&&woods[i+3]<700);}
const g=village(houses);assert.equal(g.attributes.position.count,houses.length/7*42);assert(g.attributes.position.array.every(Number.isFinite));
const up=new T.Vector3(),n=g.attributes.normal;for(let v=30;v<42;v++)assert(up.fromBufferAttribute(n,v).y>.3,'roofs face up');
console.log(`Passed: the towers stand at their mapped places (${said.join(', ')}); ${houses.length/7} houses and ${woods.length/4} trees within reach, on land, clear of the churches.`);
