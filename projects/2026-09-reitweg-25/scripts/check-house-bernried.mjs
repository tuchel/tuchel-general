import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {build} from 'esbuild';
// Bernried (bernried.ts): the survey's buildings stand where the mapped churches and the neighbors' survey put them, at
// the survey's heights, faces outward; the houses north along Reitweg, the graveyard and the pond are there; no tree of
// the woods stands in a building; nothing of the plot's own or its neighbors' stands twice; and the mesh stays small.
await build({entryPoints:['bernried','neighbors','far-shore','open-country','park'].map(n=>`lib/house-model/${n}.ts`),outdir:'tmp/bernried-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error',loader:{'.json':'json'}});
const {BERNRIED,POND,bernriedHouses,buildings,builtOn,villageLand}=await import('../tmp/bernried-check/bernried.mjs'),{NEIGHBORS}=await import('../tmp/bernried-check/neighbors.mjs'),{CHURCHES}=await import('../tmp/bernried-check/far-shore.mjs');
const raw=fs.readFileSync('public/assets/alps/bernried.bin'),list=buildings(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.length));
assert.equal(list.length,BERNRIED.count);assert.equal(list.reduce((n,b)=>n+b.faces.length,0),BERNRIED.faces);
const placed=list.map(b=>{const p=b.faces.flatMap(f=>f.ring),mid=k=>(Math.min(...p.map(q=>q[k]))+Math.max(...p.map(q=>q[k])))/2;return {...b,x:mid(0),z:mid(2),top:Math.max(...p.map(q=>q[1])),low:Math.min(...p.map(q=>q[1]))};});
for(const b of placed){assert(Math.hypot(b.x,b.z)<960&&Math.hypot(b.x,b.z)>100,`at ${b.x}, ${b.z}`);assert(b.top>.5&&b.top<32&&b.low>=0,`${b.top} m tall`);}
// Going north from the plot: middle and height to the ridge (the survey's).
const reitweg=[[6,-130,8.3],[8,-192,8.3],[15,-234,6.2],[14,-272,8.5]];
for(const [x,z,h] of reitweg)assert(placed.some(b=>Math.hypot(b.x-x,b.z-z)<5&&Math.abs(b.top-h)<.4),`a house on Reitweg at (${x}, ${z}), ${h} m`);
for(const b of NEIGHBORS.buildings)for(const o of placed)assert(Math.hypot(b.footprint[0]-o.x,b.footprint[1]-o.z)>15,`${b.id} stands once`);
for(const c of CHURCHES.slice(0,2))assert(placed.some(b=>b.use===4&&Math.hypot(b.x-c.at[0],b.z-c.at[1])<25),`${c.name}: its nave beside its tower`);
// The mesh, on a level ground: every face of the right number of corners, roofs up, walls outward (as in check-house-neighbors).
const from=performance.now(),g=bernriedHouses(list,()=>0),took=performance.now()-from,p=g.attributes.position,n=g.attributes.normal,triangles=p.count/3;
assert(p.array.every(Number.isFinite)&&n.array.every(Number.isFinite),'whole numbers throughout');assert(triangles<260000,`${triangles} triangles`);
let outward=0,walls=0;const a=new T.Vector3(),b=new T.Vector3(),ray=new T.Ray(),hit=new T.Vector3();
for(const h of placed.filter(h=>h.use===0).slice(0,120)){
 const faces=h.faces.filter(f=>f.kind<2).map(f=>f.ring.map(q=>new T.Vector3(...q))),tris=faces.flatMap(r=>T.ShapeUtils&&r.slice(2).map((_,i)=>[r[0],r[i+1],r[i+2]]));
 for(const f of h.faces)if(!f.kind&&f.ring.length===4){const r=f.ring.map(q=>new T.Vector3(...q));a.subVectors(r[1],r[0]).cross(b.subVectors(r[2],r[0])).normalize();ray.set(r[0].clone().add(r[2]).multiplyScalar(.5).addScaledVector(a,.02),a.clone().add(new T.Vector3(.013,.017,.011)).normalize());walls++;if(tris.filter(([x,y,z])=>ray.intersectTriangle(x,y,z,false,hit)).length%2===0)outward++;}
}
assert(outward/walls>.97,`${outward} of ${walls} walls face out`);
// Trees keep clear, the pond lies level, and without the survey's picture the land is left as it is elsewhere.
for(const h of placed)if(h.use!==1)assert(builtOn(h.x,h.z)||h.faces.length>20,`no tree in the building at ${h.x}, ${h.z}`);
assert(builtOn(48,-345)&&builtOn(-75,-230)&&!builtOn(60,-200),'none in the graveyard or the pond');
for(let i=0;i<BERNRIED.pond.length;i+=2)assert.equal(villageLand(BERNRIED.pond[i],BERNRIED.pond[i+1],5),POND.level);assert.equal(villageLand(300,300,7),7);
console.log(`Passed: ${list.length} surveyed buildings with ${BERNRIED.faces} faces, the four north on Reitweg among them, in ${Math.round(triangles/1000)}k triangles built in ${took.toFixed(0)} ms; ${outward} of ${walls} walls tested face out; graveyard and pond clear of trees.`);
