import assert from 'node:assert/strict';
import {build} from 'esbuild';
await build({entryPoints:['mini-map','experience-data','park-places'].map(f=>`lib/house-model/${f}.ts`),outdir:'tmp/mini-map-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm'});
const load=name=>import(`../tmp/mini-map-check/${name}.mjs`),{fromHouse,mapSpan,mapFrame,atEdge}=await load('mini-map'),{places}=await load('experience-data'),{parkPlaces}=await load('park-places');
const stand=([x,y,z])=>mapFrame({x,y,z,heading:0},'exterior');
// Every indoor place is on its own floor's plan, close enough to read the room; you are always in the middle.
const upstairs=['kid1','kid2','gallery','bedroom','guestStudy','kitchenette','guest'],outside=['stargaze','lane','entrance','pool','court'];
for(const [id,{position:p}] of Object.entries(places)){
 const f=stand(p);assert.deepEqual([f.x,f.z],[p[0],p[2]],`${id} is in the middle`);
 assert.equal(f.floor,upstairs.includes(id)?'upper':'ground',`${id}'s floor`);
 if(outside.includes(id))assert(f.span>24&&f.span<130,`${id} shows the garden`);else assert.equal(f.span,24,`${id} is indoors`);
}
assert.equal(stand([places.living.position[0],-.7,places.living.position[2]]).floor,'basement');
// The park lies as low as the basement, and is still the ground floor's map, wide enough for its paths.
for(const [id,{at:[x,z]}] of Object.entries(parkPlaces)){const f=stand([x,-38,z]);assert.equal(f.floor,'ground',id);assert(f.span>=180,`${id} shows the park`);}
// Walking away from the house the map widens without a jump.
for(let d=0;d<200;d+=.1){const step=mapSpan(d+.1)-mapSpan(d);assert(step>=0&&step<.5,`${d.toFixed(1)} m`);}
assert.equal(fromHouse(0,0),0);assert(Math.abs(fromHouse(60,0)-54.05)<.1);
// An overview keeps the camera on the map, whichever side it looks from, and shows the cut-away floor.
for(const [x,z] of [[-60,20],[0,1],[40,-90]]){const f=mapFrame({x,y:40,z,heading:0,target:[0,0]},'upper');assert(Math.max(Math.abs(x),Math.abs(z))<f.span/2);assert.equal(f.floor,'upper');}
// The house is marked on the edge once it is off the map, and not before.
assert.equal(atEdge(100,60,200,14),undefined);assert.deepEqual(atEdge(-900,100,200,14),[14,100]);assert.deepEqual(atEdge(100,1000,200,14),[100,186]);
console.log('Passed: the corner map finds the floor for every place, widens from the rooms to the park without a jump, and points back to the house.');
