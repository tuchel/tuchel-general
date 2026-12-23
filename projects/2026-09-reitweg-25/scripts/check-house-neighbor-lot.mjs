import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
// No. 27's lot, traced from the owner's aerial photograph: its surveyed houses under closed roofs that reach past the
// walls, dormers and panels lying on the slopes, the court open to the lane, the pond, the trees by the field. All of it
// outside the plot and off the lane, with no tree set by rule in its garden or court.
await build({entryPoints:['lib/house-model/landscape-context.ts','lib/house-model/neighbor-lot.ts','lib/house-model/site-data.ts','lib/house-model/neighbors.ts','lib/house-model/foliage.ts'],outdir:'tmp/neighbor-lot-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error',loader:{'.json':'json'}});
const load=name=>import(`../tmp/neighbor-lot-check/${name}.mjs`);
const {landscapeContext}=await load('landscape-context'),{NEIGHBOR_LOT,neighborLotHouses}=await load('neighbor-lot'),{NEIGHBORS,neighborHouses,neighborVillage}=await load('neighbors'),{foliageMaterials}=await load('foliage'),{plotOutline,ROAD_WIDTH,fromLane}=await load('site-data');
const inside=([x,z],poly)=>{let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [xi,zi]=poly[i],[xj,zj]=poly[j];if((zi>z)!==(zj>z)&&x<(xj-xi)*(z-zi)/(zj-zi)+xi)c=!c;}return c;};
const {group}=landscapeContext({foliage:foliageMaterials('leaves')});group.updateMatrixWorld(true);
const lot=group.getObjectByName('neighbor-lot');assert(lot,'No. 27’s lot stands in the setting');
// Its houses wait for the menu's neighbors switch; the court, garden and trees are always there.
const lotHouses=neighborLotHouses();assert(!group.getObjectByName('neighbor-lot-roofs'),'no houses in the setting');
for(const [part,names] of [[lotHouses,['neighbor-lot-white-walls','neighbor-lot-cream-walls','neighbor-lot-roofs','neighbor-lot-roof-glass','neighbor-garage-doors','neighbor-garage-frames']],[lot,['neighbor-lot-grass','neighbor-forecourt','neighbor-paving','neighbor-pond','neighbor-lot-trees']]])for(const name of names)assert(part.getObjectByName(name),`${name} in ${part.name}`);

const v=new T.Vector3(),houses=NEIGHBORS.buildings.filter(b=>b.lot===27).map(b=>Array.from({length:b.footprint.length/2},(_,i)=>[b.footprint[i*2],b.footprint[i*2+1]]));
for(const part of [lot,lotHouses])part.traverse(o=>{if(!o.isMesh||o.isInstancedMesh)return;const p=o.geometry.attributes.position,s=/leaf|shrub/.test(o.name)?3:1;
 for(let i=0;i<p.count;i+=s){v.fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);assert(Number.isFinite(v.x+v.y+v.z),`${o.name}: finite`);
  if(/roof|leaf|shrub/.test(o.name))continue;assert(!inside([v.x,v.z],plotOutline),`${o.name} at (${v.x.toFixed(1)}, ${v.z.toFixed(1)}) outside the plot`);assert(fromLane([v.x,v.z])>ROAD_WIDTH/2-.6,`${o.name} at (${v.x.toFixed(1)}, ${v.z.toFixed(1)}) off the lane`);}});

// Roofs: over every part of the houses a ray from above meets a roof facing up, no higher than the survey's ridges and
// the dormers, and it reaches past the walls.
const roof=lotHouses.getObjectByName('neighbor-lot-roofs'),ray=new T.Raycaster(),down=new T.Vector3(0,-1,0);let covered=0,tested=0,past=0,sides=0;
for(const h of houses){const xs=h.map(p=>p[0]),zs=h.map(p=>p[1]);
 for(let x=Math.min(...xs)+.3;x<Math.max(...xs);x+=.8)for(let z=Math.min(...zs)+.3;z<Math.max(...zs);z+=.8){if(!inside([x,z],h))continue;tested++;
  ray.set(new T.Vector3(x,20,z),down);const hit=ray.intersectObject(roof)[0];if(hit&&hit.face.normal.y>.3&&hit.point.y<10.6&&hit.point.y>3.5)covered++;}
 h.forEach((a,i)=>{const b=h[(i+1)%h.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]);if(l<4)return;const n=[(b[1]-a[1])/l,-(b[0]-a[0])/l];
  for(const s of [-1,1]){const p=[(a[0]+b[0])/2+n[0]*s*.45,(a[1]+b[1])/2+n[1]*s*.45];if(houses.some(q=>inside(p,q)))continue;sides++;ray.set(new T.Vector3(p[0],20,p[1]),down);if(ray.intersectObject(roof)[0])past++;}});}
assert(tested>900&&covered/tested>.985,`${(covered/tested*100).toFixed(1)}% of the houses under a roof facing up`);
assert(past>=sides-1,`the roofs reach past ${past} of ${sides} long walls`);
const glass=lotHouses.getObjectByName('neighbor-lot-roof-glass').geometry.attributes;for(let i=0;i<glass.position.count;i++)assert(glass.position.getY(i)>3&&glass.position.getY(i)<10.6,'panels and panes on the roofs');

const trunks=[],q=new T.Quaternion(),k=new T.Vector3();group.traverse(o=>{for(const set of o.userData.treeSets??[])for(const m of set.matrices){m.decompose(v,q,k);trunks.push({at:[v.x,v.z],own:(()=>{for(let p=o;p;p=p.parent)if(p===lot)return true;return false;})()});}});
assert.deepEqual(trunks.filter(t=>!t.own&&(inside(t.at,NEIGHBOR_LOT.forecourt)||inside(t.at,NEIGHBOR_LOT.outline))).map(t=>t.at.map(n=>+n.toFixed(1))),[],'no tree set by rule in the garden or the court');
assert.equal(trunks.filter(t=>t.own).length,NEIGHBOR_LOT.trees.length,'the lot’s own trees');
for(const t of trunks)assert(!houses.some(h=>inside(t.at,h)),'no tree in a house');
for(const [x,z] of NEIGHBOR_LOT.shrubs)assert(!houses.some(h=>inside([x,z],h))&&!inside([x,z],NEIGHBOR_LOT.pond),`a shrub at (${x}, ${z}) clear of the houses and the pond`);
assert(NEIGHBOR_LOT.forecourt.some(p=>fromLane(p)<3.6),'the court opens to the lane');
// With the setting, the plain massing is only the houses to the north.
const span=lots=>new T.Box3().setFromObject(lots?neighborVillage(()=>0,lots):neighborHouses(()=>0));
assert(span([21,23]).max.z<0&&span().max.z>80,'no plain massing where No. 27 stands');
console.log(`Passed: No. 27's lot outside the plot and off the lane; ${(covered/tested*100).toFixed(1)}% of its houses roofed, roofs past ${past} of ${sides} long walls; none of ${trunks.length} trees misplaced.`);
