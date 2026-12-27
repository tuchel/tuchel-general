import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
// The guest wing's upper floor as photographed: its roof frame stands under the west slope, not under the ridge.
await build({entryPoints:['lib/house-model/build-model.ts','lib/house-model/renovation-data.ts','lib/house-model/site-data.ts','lib/house-model/guest-office.ts','lib/house-model/guest-kitchenette.ts','lib/house-model/moving-parts.ts','lib/house-model/ceiling-lights.ts'],outdir:'tmp/guest-suite-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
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

// The stair hall beside the gallery is one open space up to the slope: its north, south and west walls each stand in one
// plane from the hall floor to the ceiling (BCB428AA, IMG_1594), nothing stands boxed in under the slope, and the low
// spaces behind the knee walls are closed.
{const {guestRoofFrame:F}=await import('../tmp/guest-suite-check/site-data.mjs'),cos=Math.cos(F.rotation),sin=Math.sin(F.rotation);
 const at=(x,y,z)=>new T.Vector3(F.center[0]+x*cos+z*sin,y,F.center[1]-x*sin+z*cos),slope=x=>6.29-.73*Math.abs(x);
 model.setLevel('exterior');model.setRenovations(renovationState());root.updateMatrixWorld(true);
 const shown=o=>{if(o.userData.alsoExterior)return true;for(;o;o=o.parent)if(!o.visible)return false;return true;},hall=new T.Box3().setFromPoints([at(-5,1.2,-3.5),at(-1.4,5,-3.5),at(-5,1.2,2),at(-1.4,5,2)]),walls=[];
 root.traverse(o=>{if(!o.isMesh||!shown(o)||/-roof-slope-/.test(o.name))return;for(let a=o;a;a=a.parent)if(/stair$|bookshelves|strut|purlin|window|guest-hall-bar/.test(a.name))return;if(new T.Box3().setFromObject(o).intersectsBox(hall))walls.push(o);});
 const ray=new T.Raycaster(),reach=(from,to)=>{const d=to.clone().sub(from);ray.set(from,d.clone().normalize());ray.far=6;return ray.intersectObjects(walls,false)[0]?.distance??Infinity;};
 let rays=0;for(const [name,dir,z] of [['north',-1,-1.7],['south',1,1.22]])for(const x of [-2.2,-2.6,-3,-3.18,-3.4,-3.8,-4.2]){const found=[];
  for(let y=2.25;y<slope(x)-.01;y+=.06){found.push(reach(at(x,y,z),at(x,y,z+dir)));rays++;}
  assert(Math.max(...found)-Math.min(...found)<.03,`the hall's ${name} wall is flush up to the slope ${-x} m west of the ridge (${Math.min(...found).toFixed(2)} to ${Math.max(...found).toFixed(2)} m away)`);}
 for(const z of [-2.4,-1.5,-.6,.3,1.1]){const found=[];for(let y=2.42;y<2.9;y+=.04){found.push(reach(at(-3.5,y,z),at(-4.5,y,z)));rays++;}
  assert(Math.max(...found)-Math.min(...found)<.03,`the hall's outer wall is flush up to the slope at ${z} m`);}
 console.log(`Passed: the guest stair hall's three outer walls are flush from the hall to the slope (${rays} sightlines).`);}

// The stair hall's bar runs from end wall to end wall on the outer wall, and its two spots hang from the slope above it.
{const {GUEST_HALL_LIGHTS:L}=await import('../tmp/guest-suite-check/ceiling-lights.mjs'),{guestRoofFrame:F}=await import('../tmp/guest-suite-check/site-data.mjs'),cos=Math.cos(F.rotation),sin=Math.sin(F.rotation);
 const at=(x,y,z)=>new T.Vector3(F.center[0]+x*cos+z*sin,y,F.center[1]-x*sin+z*cos),hall=new T.Box3().setFromPoints([at(-5,2.3,-3.5),at(-3.5,3.6,-3.5),at(-5,2.3,2),at(-3.5,3.6,2)]),around=[],bars=[],spots=[];
 root.traverse(o=>{if(!o.isMesh)return;if(o.name==='guest-hall-bar')bars.push(o);else if(o.name==='guest-hall-spot')spots.push(o);else if(!/^guest-hall|light-cord/.test(o.name)&&new T.Box3().setFromObject(o).intersectsBox(hall))around.push(o);});
 assert.equal(bars.length,1,'one bar');assert(bars[0].userData.alsoExterior,'the bar shows in the hall in the whole-house view');assert.equal(spots.length,L.spots.length,'two spots');
 const ray=new T.Raycaster(),gap=(from,to)=>{ray.set(from,to.clone().sub(from).normalize());ray.far=3;return ray.intersectObjects(around,false)[0]?.distance??Infinity;},y=L.y,mid=(L.from+L.to)/2,x=L.x+.1;
 const wall=[-2.4,mid,1.1].map(z=>gap(at(x,y,z),at(x-1,y,z))-.1-.025),ends=[gap(at(x,y,mid),at(x,y,mid-1))-(mid-L.from),gap(at(x,y,mid),at(x,y,mid+1))-(L.to-mid)];
 assert(wall.every(g=>Math.abs(g)<.04),`the bar lies on the outer wall (${wall.map(g=>g.toFixed(3))})`);assert(ends.every(g=>Math.abs(g)<.06),`the bar reaches both end walls (${ends.map(g=>g.toFixed(3))})`);
 for(const [sx,sz] of L.spots){const slope=2.6+gap(at(sx,2.6,sz),at(sx,4,sz)),drop=Math.min(...spots.map(o=>Math.abs(slope-new T.Box3().setFromObject(o).max.y-.1)));assert(drop<.02,`the spot hangs 0.1 m under the slope (off by ${drop.toFixed(3)} m)`);}
 console.log(`Passed: the stair hall's bar on the outer wall (gaps ${wall.map(g=>g.toFixed(3))}; ends ${ends.map(g=>g.toFixed(3))}) and its two spots.`);}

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

// Guest Office: the study's furniture goes and the new comes; the sofa is either closed or open; every piece keeps under
// the slope, clear of the roof's posts and struts, out of the door's swing, and the bed leaves a way past the desk.
{const {GUEST_OFFICE:O}=await import('../tmp/guest-suite-check/guest-office.mjs'),{offeredState}=await import('../tmp/guest-suite-check/renovation-data.mjs');
 const visible=name=>{let o=root.getObjectByName(name);assert(o,name+' exists');for(;o;o=o.parent)if(!o.visible)return false;return true;};
 const old=['guest-study-daybed-against-wall','guest-study-desk','guest-study-rug'],fresh=['guest-office-desk','guest-office-cupboards','guest-office-dining','guest-office-sofa-frame'];
 for(const level of ['exterior','upper'])for(const [ids,office,open] of [[[],false,false],[['guestOffice'],true,false],[['guestOfficeBed'],true,true]]){
  model.setLevel(level);model.setRenovations(offeredState(ids));
  for(const name of old)assert.equal(visible(name),!office,`${level} ${ids}: ${name}`);for(const name of fresh)assert.equal(visible(name),office,`${level} ${ids}: ${name}`);
  assert.equal(visible('guest-office-sofa-closed'),office&&!open);assert.equal(visible('guest-office-bed-open'),office&&open);}
 model.setLevel('exterior');root.updateMatrixWorld(true);const frame=[];roof.traverse(o=>{if(['guest-post','guest-strut'].includes(o.name))frame.push(o);});
 const toRoof=roof.matrixWorld.clone().invert(),point=new T.Vector3(),half=(o,p)=>{const q=o.worldToLocal(p.clone());return Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z));};
 let pieces=0;root.getObjectByName('guest-office').traverse(o=>{if(!o.isMesh)return;pieces++;o.geometry.computeBoundingBox();const {min,max}=o.geometry.boundingBox;
  for(const a of [0,.25,.5,.75,1])for(const b of [0,.5,1])for(const c of [0,.25,.5,.75,1]){point.set(min.x+(max.x-min.x)*a,min.y+(max.y-min.y)*b,min.z+(max.z-min.z)*c);o.localToWorld(point);
   for(const f of frame)assert(half(f,point)>.5,`${o.parent.name} stands clear of ${f.name}`);
   const p=point.clone().applyMatrix4(toRoof),y=p.y-3.1;assert(y<3.325-.73*Math.abs(p.x)+.01,`${o.parent.name} under the slope at ${p.toArray().map(v=>v.toFixed(2))}`);
   assert(p.x>-3.215&&p.x<1.395&&p.z>-8.95&&p.z<-2.76,`${o.parent.name} inside the room at ${p.toArray().map(v=>v.toFixed(2))}`);
   assert(!(p.x>-.78&&p.x<.1&&p.z>-3.6),`${o.parent.name} out of the door's swing`);}});
 const gap=O.east-O.desk.depth-(O.sofa.back+O.sofa.open);assert(gap>1,`a way past the open bed (${gap.toFixed(2)} m)`);
 console.log(`Passed: Guest Office swaps the study's furniture for ${pieces} parts clear of the roof frame, the slope and the door; ${gap.toFixed(2)} m between the open bed and the desk.`);}

// The sofa bed in motion (moving-parts.ts): at its ends it fills what the resting sofa and bed fill, and on the way it stays
// under the slope and clear of the roof frame. It is hidden at rest and outside the batches and the traced pictures.
{const {movingParts}=await import('../tmp/guest-suite-check/moving-parts.mjs'),{offeredState}=await import('../tmp/guest-suite-check/renovation-data.mjs');
 model.setLevel('exterior');model.setRenovations(offeredState(['guestOffice']));root.updateMatrixWorld(true);
 const parts=movingParts(root),part=parts.parts.find(p=>p.moving.key==='guestOfficeBed');assert(part,'the sofa bed moves');assert(!part.group.visible&&parts.present(part));
 part.group.traverse(o=>{if(o.isMesh)assert(o.userData.dynamic&&o.userData.skipPhotographic&&o.userData.passable,'the moving copy stays out of batches, traced pictures and the walker’s way');});
 const box=(g,all=true)=>{const b=new T.Box3(),q=new T.Box3(),toOffice=g.parent.matrixWorld.clone().invert();g.updateMatrixWorld(true);const add=o=>{if(!o.visible)return;if(o.isMesh){o.geometry.computeBoundingBox();b.union(q.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld.clone().premultiply(toOffice)));}o.children.forEach(add);};g.children.forEach(add);return b;};
 const frame=[];roof.traverse(o=>{if(['guest-post','guest-strut'].includes(o.name))frame.push(o);});const toRoof=roof.matrixWorld.clone().invert(),point=new T.Vector3();
 const office=offeredState(['guestOffice']),open=offeredState(['guestOfficeBed']);
 assert.deepEqual(parts.between(office,open),[part],'the bed alone differs');assert.equal(parts.between(offeredState([]),open),undefined,'a whole plan does not fold in');
 for(const [name,t] of [['guest-office-sofa-closed',0],['guest-office-bed-open',1]]){part.moving.pose(t);const a=box(part.group),b=box(root.getObjectByName(name));
  for(const k of ['min','max'])for(const x of ['x','y','z'])assert(Math.abs(a[k][x]-b[k][x])<.03,`${name}: the moving copy ends where it rests (${k} ${x} ${a[k][x].toFixed(3)}, ${b[k][x].toFixed(3)})`);}
 parts.start(part,true);let steps=0;
 while(!parts.step(1/30,open)){steps++;part.group.updateMatrixWorld(true);part.group.traverse(o=>{for(let a=o;a!==part.group;a=a.parent)if(!a.visible)return;if(!o.isMesh)return;assert(o.matrixWorld.elements.every(Number.isFinite));const {min,max}=o.geometry.boundingBox??(o.geometry.computeBoundingBox(),o.geometry.boundingBox);
   for(const x of [min.x,0,max.x])for(const y of [min.y,max.y])for(const z of [min.z,0,max.z]){point.set(x,y,z).applyMatrix4(o.matrixWorld);for(const f of frame){const q=f.worldToLocal(point.clone());assert(Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))>.5,`the moving bed misses ${f.name}`);}
    const p=point.clone().applyMatrix4(toRoof);assert(p.y-3.1<3.325-.73*Math.abs(p.x)&&p.y>3.09,`the moving bed keeps under the slope and above the floor (${p.toArray().map(v=>v.toFixed(2))})`);}});}
 assert(Math.abs(steps/30-part.moving.seconds)<.1);
 // Tapped again half way, it turns back from where it is.
 parts.rest(office);parts.start(part,true);for(let i=0;i<30;i++)parts.step(1/30,open);const half=part.t;parts.start(part,false);parts.step(1/30,office);assert(part.t<half&&part.t>half-.05,'it turns back without a jump');
 // A sight line onto the sofa finds it, and none does while the plan is off.
 parts.rest(office);const eye=part.group.localToWorld(new T.Vector3(.2,1.6,-6)),seat=part.group.localToWorld(new T.Vector3(-2.2,.45,-7.7)),line=new T.Ray(eye,seat.sub(eye).normalize());
 assert.equal(parts.hit(line)?.part,part);model.setRenovations(offeredState([]));assert.equal(parts.hit(line),undefined);assert(!parts.present(part));
 const aside=part.moving.aside(-1.2,-7.7);assert(aside&&aside[1]>-6.6);assert.equal(part.moving.aside(.3,-7.7),undefined);
 console.log(`Passed: a tap folds the sofa bed out in ${part.moving.seconds} s, clear of the roof frame and the slope, and back.`);}

// The gallery kitchenette runs wall to wall: its worktop meets the east wall along its length, its ends the study's and the bedroom's walls.
{const counter=root.getObjectByName('guest-gallery-kitchenette');assert(counter,'the kitchenette exists');
 const own=new Set();counter.traverse(o=>own.add(o));const solids=[];root.getObjectByName('upper-floor').traverse(o=>{if(o.isMesh&&!own.has(o))solids.push(o);});
 // Local axes: +z to the east wall, −x to the bedroom wall, +x to the study's. From inside the counter to the wall's face, just above the worktop.
 const reach=(from,to)=>{const a=counter.localToWorld(new T.Vector3(...from)),b=counter.localToWorld(new T.Vector3(...to)).sub(a).normalize();const hit=new T.Raycaster(a,b,0,3).intersectObjects(solids,false)[0];assert(hit,'a wall stands behind the counter');return hit.distance;};
 for(const x of [-1.95,-.9,.4,1.95]){const gap=reach([x,1.2,0],[x,1.2,1])-.325;assert(gap<.001&&gap>-.02,`the worktop meets the east wall (${(gap*100).toFixed(1)} cm)`);}
 for(const z of [-.3,.3])for(const [to,wall] of [[-1,'bedroom'],[1,'study']]){const gap=reach([0,1.2,z],[to,1.2,z])-2.038;assert(gap<.005&&gap>-.02,`the cabinets meet the ${wall}'s wall (${(gap*100).toFixed(1)} cm)`);}
 console.log('Passed: the gallery kitchenette runs from the study wall to the bedroom wall along the east wall.');}

// Kitchenette Table: the bistro table and kilim go and the benches and table come; every piece stands on the gallery's
// floor clear of the roof frame, the stair's rail and the counter, with 0.95 m or more to the counter and the bedroom wall.
{assert(!root.getObjectByName('guest-booth-panel'),'nothing closes the rail beside the benches');
 const {GUEST_BOOTH:B}=await import('../tmp/guest-suite-check/guest-kitchenette.mjs'),{offeredState}=await import('../tmp/guest-suite-check/renovation-data.mjs');
 const visible=name=>{let o=root.getObjectByName(name);assert(o,name+' exists');for(;o;o=o.parent)if(!o.visible)return false;return true;};
 for(const level of ['exterior','upper'])for(const on of [false,true]){model.setLevel(level);model.setRenovations(offeredState(on?['guestTable']:[]));
  for(const name of ['guest-gallery-bistro-table','guest-gallery-kilim'])assert.equal(visible(name),!on,`${level}: ${name}`);assert.equal(visible('guest-booth'),on,`${level}: guest-booth`);}
 model.setLevel('exterior');root.updateMatrixWorld(true);const frame=[];roof.traverse(o=>{if(/^guest-(post|strut|purlin|tie-beam)$/.test(o.name))frame.push(o);});assert(frame.length>10);
 const toRoof=roof.matrixWorld.clone().invert(),box=new T.Box3(),point=new T.Vector3(),q=new T.Vector3();
 root.getObjectByName('guest-booth').traverse(o=>{if(!o.isMesh)return;o.geometry.computeBoundingBox();const {min,max}=o.geometry.boundingBox;
  for(const a of [0,.25,.5,.75,1])for(const b of [0,.5,1])for(const c of [0,.5,1]){point.set(min.x+(max.x-min.x)*a,min.y+(max.y-min.y)*b,min.z+(max.z-min.z)*c);o.localToWorld(point);
   for(const f of frame){q.copy(point);f.worldToLocal(q);assert(Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))>.5,`${o.parent.name} clear of ${f.name}`);}
   box.expandByPoint(point.applyMatrix4(toRoof));}});
 const counter=.745-box.max.x,south=1.435-box.max.z,post=box.min.z+1.43;
 assert(box.min.y>3.09,'it stands on the floor');assert(box.min.x>-1.43,`clear of the rail (${box.min.x.toFixed(3)})`);assert(post>.2,`clear of the post (${post.toFixed(2)})`);
 assert(counter>.95&&south>.95,`walkways (${counter.toFixed(2)}, ${south.toFixed(2)})`);
 const knees=B.table.z[1]-B.table.z[0],seats=B.bench.south[0]-B.bench.north[1];assert(knees-seats>0&&seats>=.55,'the tabletop laps the seats, with room for knees between them');
 console.log(`Passed: Kitchenette Table swaps the bistro table for two benches and a table for four, ${counter.toFixed(2)} m from the counter and ${south.toFixed(2)} m from the bedroom wall.`);}
