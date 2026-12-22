import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
// The neighbors' hedges, fences and shrubs, where the owner's photographs show them: along the lane No. 27's two tall
// hedges either side of its drive, the first behind a wire fence, and No. 21's shrubs and fence; No. 27's shrubs behind the
// plot's south-east corner. Outside the plot, off the asphalt, clear of the neighbors' houses. Beyond the plot the lane
// follows its mapped course, with no tree trunk on it.
await build({entryPoints:['lib/house-model/landscape-context.ts','lib/house-model/site-data.ts','lib/house-model/neighbors.ts','lib/house-model/foliage.ts'],outdir:'tmp/neighbor-boundaries-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error',loader:{'.json':'json'}});
const load=name=>import(`../tmp/neighbor-boundaries-check/${name}.mjs`);
const {landscapeContext}=await load('landscape-context'),{foliageMaterials}=await load('foliage'),{NEIGHBORS}=await load('neighbors');
const {plotOutline,NEIGHBOR_LANE,CORNER_SHRUBS,PLOT_ROAD,ROAD_WIDTH,MAPPED_LANE,streetPoint,fromLane}=await load('site-data');
const inside=([x,z],poly)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,zi]=poly[i],[xj,zj]=poly[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;};
const houses=NEIGHBORS.buildings.map(b=>Array.from({length:b.footprint.length/2},(_,i)=>[b.footprint[i*2],b.footprint[i*2+1]]));
const {group}=landscapeContext({foliage:foliageMaterials('leaves')});group.updateMatrixWorld(true);
const ours=group.getObjectByName('neighbor-boundaries');assert(ours,'the neighbors’ boundaries stand in the setting');

const point=new T.Vector3(),clear=(mesh,what)=>{const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++){point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);const at=[point.x,point.z];
 assert(!inside(at,plotOutline),`${what} outside the plot`);assert(fromLane(at)>ROAD_WIDTH/2,`${what} off the asphalt`);assert(!houses.some(h=>inside(at,h)),`${what} clear of the houses`);}};
const down=new T.Vector3(0,-1,0),ray=new T.Raycaster(),bodies=[];ours.traverse(o=>{if(o.name==='hedge-body')bodies.push(o);});
const top=m=>{const [x,z]=streetPoint(PLOT_ROAD[1]+m,NEIGHBOR_LANE.across);ray.set(new T.Vector3(x,9,z),down);return ray.intersectObjects(bodies,false)[0]?.point.y;};
const [near,far]=NEIGHBOR_LANE.south.hedges;
for(const {from,to,height} of [near,far])for(let m=from+.5;m<to;m+=1)assert(Math.abs(top(m)-height)<.25,`a hedge ${height} m tall ${m} m south of the plot (${top(m)?.toFixed(2)} m)`);
for(let m=near.to+.4;m<far.from-.3;m+=.5)assert.equal(top(m),undefined,'the drive to No. 27 is open');
assert(near.height>1.8+.4&&far.height>near.height,'taller than the plot’s own roadside hedge, the second taller still');
for(const body of bodies)clear(body,'a hedge');
for(const [name,[from,to]] of [['neighbor-fence-south',NEIGHBOR_LANE.south.fence],['neighbor-fence-north',NEIGHBOR_LANE.north.fence]]){const fence=ours.getObjectByName(name);assert(fence,name);clear(fence,name);fence.geometry.computeBoundingBox();const s=fence.geometry.boundingBox.getSize(new T.Vector3());assert(s.y>1&&s.y<1.3&&Math.abs(Math.hypot(s.x,s.z)-(to-from))<2,`${name}: about 1.1 m tall and ${to-from} m long`);}

const trunks=root=>{const at=[],q=new T.Quaternion(),k=new T.Vector3();root.traverse(o=>{for(const set of o.userData.treeSets??[])for(const m of set.matrices){m.decompose(point,q,k);at.push([point.x,point.z]);}});return at;};
const shrubs=ours.getObjectByName('neighbor-shrubs').children.filter(o=>o.name==='neighbor-shrub').map(o=>[o.position.x,o.position.z]);
assert(shrubs.length>=2*(CORNER_SHRUBS.length+8),`${shrubs.length} mounds of shrubs`);
for(const p of shrubs)assert(!inside(p,plotOutline)&&fromLane(p)>ROAD_WIDTH/2+1&&!houses.some(h=>inside(p,h)),`a shrub at (${p.map(v=>v.toFixed(1))}) in the neighbors' gardens`);

for(const [x,z] of [...MAPPED_LANE.north.slice(1),...MAPPED_LANE.south.slice(0,-1)])assert(fromLane([x,z])<1.5,`the lane passes its mapped point (${x}, ${z}): ${fromLane([x,z]).toFixed(2)} m off`);
const all=trunks(group),onRoad=all.filter(p=>fromLane(p)<ROAD_WIDTH/2+.4);
assert(all.length>100);assert.deepEqual(onRoad.map(p=>p.map(v=>+v.toFixed(1))),[],'no trunk stands on the lane');
console.log(`Passed: No. 27's hedges ${near.height} and ${far.height} m tall either side of an open drive, wire fences, ${shrubs.length/2} shrubs, all outside the plot and off the asphalt; the lane on its mapped course with none of ${all.length} trunks on it.`);
