import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
// The guest wing's upper floor as photographed: its roof frame stands under the west slope, not under the ridge.
await build({entryPoints:['lib/house-model/build-model.ts','lib/house-model/renovation-data.ts','lib/house-model/site-data.ts'],outdir:'tmp/guest-suite-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const {buildHouseModel}=await import('../tmp/guest-suite-check/build-model.mjs');
const {renovationState}=await import('../tmp/guest-suite-check/renovation-data.mjs');
const {GUEST_FRAME}=await import('../tmp/guest-suite-check/site-data.mjs');
const model=buildHouseModel(true),root=model.root;model.setLevel('exterior');model.setRenovations(renovationState());root.updateMatrixWorld(true);
const roof=root.getObjectByName('guest-roof');assert(roof,'guest roof exists');
const parts=name=>{const list=[];roof.traverse(o=>{if(o.name===name)list.push({at:roof.worldToLocal(o.getWorldPosition(new T.Vector3())),size:o.scale});});return list;};
const posts=parts('guest-post'),ties=parts('guest-tie-beam'),purlin=parts('guest-purlin'),struts=parts('guest-strut');
assert.equal(posts.length,GUEST_FRAME.posts.length,'a post at each mark on the upper plan');
for(const {at,size} of posts){
 assert(Math.abs(at.x+GUEST_FRAME.offset)<.01,`post stands ${GUEST_FRAME.offset} m west of the ridge (${at.x.toFixed(2)} m)`);
 assert(Math.abs(at.y-size.y/2-3.1)<.01&&size.y>2.1&&size.y<2.5,`post rises from the upper floor to the purlin (${size.y.toFixed(2)} m)`);
}
assert.equal(purlin.length,1,'one purlin');assert(Math.abs(purlin[0].at.x+GUEST_FRAME.offset)<.01&&purlin[0].size.z>17,'the purlin runs the length of the wing over the posts');
assert.equal(ties.length,posts.length+1,'a tie beam at each post and one on the bedroom wall');
for(const {at,size} of ties){assert(Math.abs(at.x+size.x/2-GUEST_FRAME.east)<.01,'tie beam reaches the east wall');assert(at.y-size.y/2-3.1>2.1,`tie beam clears a head (${(at.y-size.y/2-3.1).toFixed(2)} m)`);}
assert.equal(struts.length,posts.length,'a raking strut at each post');
// Nothing of the frame stands or runs under the ridge: the only timber crossing it is the tie beams, overhead.
for(const {at,size} of [...posts,...purlin])assert(at.x+size.x/2<-.5,'posts and purlin keep west of the ridge');
for(const {at} of struts)assert(at.x<-1.5,'struts run down to the west');
console.log(`Passed: the guest wing's roof frame stands ${GUEST_FRAME.offset} m west of the ridge on ${posts.length} posts, with ${ties.length} tie beams to the east wall clear of a head and ${struts.length} raking struts; nothing stands under the ridge.`);

// Guest Suite Updates: the bedroom's washbasin goes and the shower room's comes, in the whole-house view (where the upper
// floor's own group is hidden) and on the upper floor; neither shows on the ground floor.
{const visible=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};
 const basin=root.getObjectByName('guest-bedroom-corner-vanity'),moved=root.getObjectByName('guest-suite-bath-vanity');assert(basin&&moved,'both washbasins exist');
 for(const level of ['exterior','upper']){model.setLevel(level);
  model.setRenovations(renovationState());assert(visible(basin)&&!visible(moved),`${level}: the washbasin stands in the bedroom`);
  model.setRenovations({...renovationState(),guestSuite:true});assert(!visible(basin)&&visible(moved),`${level}: Guest Suite Updates moves it into the shower room`);}
 model.setLevel('ground');assert(!visible(basin)&&!visible(moved),'neither shows on the ground floor');
 for(const o of [basin,moved])assert(model.toggled.includes(o),'each toggles with the option, outside the batched states');
 console.log('Passed: Guest Suite Updates swaps the bedroom washbasin for one in the shower room, in the whole-house and upper-floor views.');}

// The gallery kitchenette stands in the corner: its worktop meets the east wall along its length and the bedroom wall at its end.
{const counter=root.getObjectByName('guest-gallery-kitchenette');assert(counter,'the kitchenette exists');
 const own=new Set();counter.traverse(o=>own.add(o));const solids=[];root.getObjectByName('upper-floor').traverse(o=>{if(o.isMesh&&!own.has(o))solids.push(o);});
 // Local axes: +z to the east wall, −x to the bedroom wall. From inside the counter to the wall's face, just above the worktop.
 const reach=(from,to)=>{const a=counter.localToWorld(new T.Vector3(...from)),b=counter.localToWorld(new T.Vector3(...to)).sub(a).normalize();const hit=new T.Raycaster(a,b,0,3).intersectObjects(solids,false)[0];assert(hit,'a wall stands behind the counter');return hit.distance;};
 for(const x of [-1.3,0,1.3]){const gap=reach([x,1.2,0],[x,1.2,1])-.325;assert(gap<.001&&gap>-.02,`the worktop meets the east wall (${(gap*100).toFixed(1)} cm)`);}
 for(const z of [-.3,.3]){const gap=reach([0,1.2,z],[-1,1.2,z])-1.4;assert(gap<.005&&gap>-.01,`the cabinets meet the bedroom wall (${(gap*100).toFixed(1)} cm)`);}
 console.log('Passed: the gallery kitchenette meets the east wall and the bedroom wall.');}
