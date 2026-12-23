import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
import * as T from 'three';
fs.mkdirSync('tmp/renovation-check',{recursive:true});
await build({entryPoints:['lib/house-model/build-model.ts','lib/house-model/solar-layout.ts','lib/house-model/renovation-data.ts','lib/house-model/site-data.ts','lib/house-model/renovations.ts','lib/house-model/landscape-context.ts'],outdir:'tmp/renovation-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {buildHouseModel}=await import('../tmp/renovation-check/build-model.mjs');
const {solarPanels,solarRoofs,solarModule,roofSkylights}=await import('../tmp/renovation-check/solar-layout.mjs');
const {renovations,renovationState,offered,offeredState}=await import('../tmp/renovation-check/renovation-data.mjs');
// The panel offers several renovations (two of them master windows, one at a time) for now, with the Oak Corner as the only
// Winter Garden; the other Winter Gardens, terrace dining, fireside lounge, arrival wall (superseded by the front garage) and
// solar stay in the model, set aside: off with "All on" and when a link names them.
assert.deepEqual(offered.map(r=>r.id),['oakCorner','east','masterWindows','alignedGable','nookWindow','nook','garage','skylights','guestSuite','guestOffice','guestOfficeBed','guestTable','guestOpen','reformer','fourPoster','artWall'],'offered renovations');
assert.deepEqual(offered.map(r=>r.title),['Winter Garden · Oak Corner','Lower East Façade Glass','Master Bedroom & Bath Windows','Master Windows · Aligned Mullions','Office Nook Window Expansion','Layout Updates','Front Garage','Guest Wing Skylights','Guest Suite Updates','Guest Office','Guest Office · Bed Open','Kitchenette Table','Open Yoga & Wellness Rooms','Pilates Reformer','Four-Poster Bed','Entrance Art Wall'],'short names in the Changes panel');
for(const id of ['wideGlass','terrace','courtyard','front','solar','catslide'])assert.equal(offeredState()[id],false,`${id} stays off with All on`);
{const old=offeredState(['kitchen','wideGlass']);assert(!old.kitchen&&!old.wideGlass,'a link to a Winter Garden set aside shows the house without one');
 const oak=offeredState(['oakCorner']);assert(oak.kitchen&&oak.oakCorner,'an Oak Corner link brings its base');assert(offeredState().oakCorner,'All on has the Oak Corner');
 const doors=ids=>{const s=offeredState(ids);return [s.oakNorthOpen,s.oakWestOpen,s.oakSouthOpen].map(Boolean);};
 assert.deepEqual([doors(['oakCorner','oakDoorsOpen']),doors(['oakCorner','oakWestOpen']),doors(['oakCorner']),doors(['oakDoorsOpen','east'])],[[true,true,true],[false,true,false],[false,false,false],[false,false,false]],'a link opens all the doors or one face, and none without the Oak Corner');}
// The Large Panes, set aside, are the Winter Garden with other glazing: only one of the two is on at a time.
{const {toggled,shownOn}=await import('../tmp/renovation-check/renovation-data.mjs'),panes=toggled(renovationState(),'wideGlass');
 assert(panes.kitchen&&panes.wideGlass,'the Large Panes bring their Winter Garden');assert(!shownOn(panes,'kitchen')&&shownOn(panes,'wideGlass'),'only the Large Panes tile shows on');
 const permitted=toggled(panes,'kitchen');assert(permitted.kitchen&&!permitted.wideGlass,'the As Permitted tile swaps the glazing');
 assert.deepEqual([toggled(permitted,'kitchen'),toggled(panes,'wideGlass')].map(s=>[s.kitchen,s.wideGlass]),[[false,false],[false,false]],'either tile turns the Winter Garden off');}
// The aligned master windows are a version of the glazed gable: a link naming them turns the gable on too, and the
// two tiles are one at a time; "All on" shows the evenly divided gable.
{const {toggled,shownOn}=await import('../tmp/renovation-check/renovation-data.mjs'),aligned=offeredState(['alignedGable']);
 assert(aligned.masterWindows&&aligned.alignedGable,'an aligned link brings its glazed gable');assert(!shownOn(aligned,'masterWindows')&&shownOn(aligned,'alignedGable'),'only the aligned tile shows on');
 const even=toggled(aligned,'masterWindows');assert(even.masterWindows&&!even.alignedGable,'the even tile swaps the uprights');
 assert.deepEqual([toggled(even,'masterWindows'),toggled(aligned,'alignedGable')].map(s=>[s.masterWindows,s.alignedGable]),[[false,false],[false,false]],'either tile turns the glazed gable off');
 assert(offeredState().masterWindows&&!offeredState().alignedGable,'All on shows the evenly divided gable');
 assert.deepEqual(toggled(aligned,'kitchen').alignedGable,true,'a Winter Garden tile leaves the master windows as they are');}
// Looking closer at the arrival wall flies low over the far verge of the road, the wall square in front: an overview,
// not an eye-level place, held close enough on a narrow screen to stay clear of the trees beyond the road.
{const {viewpoints}=await import('../tmp/renovation-check/site-data.mjs'),wall=renovations.find(r=>r.id==='front'),v=viewpoints[wall.view];
 assert.equal(wall.view,'wall','the arrival wall has its own overview');assert(v.position[1]>2.5&&v.position[1]<6,'a low flying view');assert(v.reach&&v.reach<=20,'held close on narrow screens');}
// The panel is one list in four parts; a change with versions is one row. Switching a row on picks its first version
// (Oak Corner, the full gable); a version strip swaps them; switching it off clears every version and the Oak doors.
{const {changeMenu,rowOn,rowToggled,rowPicked,rowVersion,rowsOn,toggled}=await import('../tmp/renovation-check/renovation-data.mjs');
 const rows=changeMenu.flatMap(p=>p.rows),ids=rows.flatMap(r=>r.versions?r.versions.map(v=>v.id):[r.id]);
 assert.deepEqual([...ids].sort(),offered.map(r=>r.id).filter(id=>id!=='guestOfficeBed').sort(),'every offered change is in the menu once, but for the sofa bed, which opens on a tap');
 assert.deepEqual(changeMenu.map(p=>p.title),['Main house','Guest wing','Outside']);assert.equal(changeMenu[0].rows[0].title,'Winter Garden');
 const garden=rows.find(r=>r.id==='kitchen'),gable=rows.find(r=>r.id==='masterWindows'),none=renovationState();
 const on=rowToggled(none,garden);assert(on.kitchen&&on.oakCorner&&rowVersion(on,garden)==='oakCorner','the Winter Garden is the Oak Corner');
 assert.deepEqual(garden.versions.map(v=>v.id),['oakCorner'],'the Winter Gardens set aside are out of the list');
 const permitted=toggled(on,'kitchen');assert(permitted.kitchen&&!permitted.oakCorner&&!permitted.wideGlass);
 const oak={...rowPicked(permitted,garden,'oakCorner'),oakWestOpen:true};assert(oak.oakCorner&&!oak.wideGlass&&rowVersion(oak,garden)==='oakCorner');
 const off=rowToggled(oak,garden);assert(!off.kitchen&&!off.oakCorner&&!off.wideGlass&&!off.oakWestOpen&&!rowOn(off,garden),'off clears every version');
 assert.equal(rowToggled(rowToggled(none,garden),garden).kitchen,false);
 const g=rowToggled(none,gable);assert(g.masterWindows&&!g.alignedGable);const al=rowPicked(g,gable,'alignedGable');assert(al.masterWindows&&al.alignedGable);
 assert(!rowToggled(al,gable).masterWindows&&!rowToggled(al,gable).alignedGable);
 const office=rows.find(r=>r.id==='guestOffice'),bed={...rowToggled(none,office),guestOfficeBed:true};assert(!office.versions&&rowOn(bed,office)&&rowsOn(bed)===1);
 const gone=rowToggled(bed,office);assert(!gone.guestOffice&&!gone.guestOfficeBed,'the office goes in one press with its bed open');assert(!rowToggled(gone,office).guestOfficeBed,'and comes back with the sofa closed');
 assert.equal(rowsOn(offeredState()),rows.length,'every row on counts once');assert.equal(rowsOn(none),0);
 assert.deepEqual(toggled(al,'kitchen').alignedGable,true,'a Winter Garden leaves the master windows as they are');}
assert.deepEqual(Object.entries(offeredState(['east','solar'])).filter(([,on])=>on).map(([id])=>id),['east'],'a link turns on only offered renovations');
const realistic=process.argv.includes('--realism');
// Change the keys that rebuild the meadow last in the enumeration.
const model=buildHouseModel(realistic),ids=Object.keys(renovationState()).sort((a,b)=>Number(['terrace','kitchen'].includes(a))-Number(['terrace','kitchen'].includes(b)));
if(realistic){assert(model.root.getObjectByName('tree-leaves'),'instanced modelled-leaf trees');assert(model.root.getObjectByName('hedge-leaf-cards'),'leafy hedge');}
const visible=o=>{while(o){if(!o.visible)return false;o=o.parent;}return true;};
model.setLevel('exterior');model.setRenovations(renovationState());
const snapshot=()=>{const data=[];model.root.traverse(o=>data.push([o.uuid,o.visible,...o.position.toArray(),...o.scale.toArray(),...(o.isInstancedMesh?o.instanceMatrix.array:[])]));return data;};
const before=snapshot();
// Layout 2 dimensions are measured from EP01's outside northwest corner, in metres.
{
 const {WG_WEST:x,WG_NORTH:z}=await import('../tmp/renovation-check/renovations.mjs');
 const seen=name=>{const list=[];model.root.traverseVisible(o=>{if(o.name===name)list.push(o);});return list;};
 const bounds=name=>new T.Box3().setFromObject(seen(name)[0]);
 const near=(a,b)=>assert(Math.abs(a-b)<.001,`${a} expected ${b}`);
 const range=bounds('kitchen-range-run');
 for(const open of [false,true]){
  model.setLevel('exterior',offeredState(open?['oakCorner','oakDoorsOpen']:['oakCorner']));model.root.updateMatrixWorld(true);
  assert(bounds('kitchen-range-run').equals(range));assert.equal(seen('kitchen-pantry-door').length,1);
  for(const name of ['winter-garden-roof-glass','kitchen-island','garden-kitchen-island','winter-garden-pane'])assert.equal(seen(name).length,0,name);
  for(const [name,left,top,w,d] of [['oak-table',1.28,3.3,1.04,3.6],['oak-island',4.78,4.84,1.3,3],['oak-breakfast',5,2.32,2.44,.62],['oak-inner-post',3.4,2.26,.3,.3]]){
   const b=bounds(name);near(b.min.x-x,left);near(b.min.z-z,top);near(b.max.x-b.min.x,w);near(b.max.z-b.min.z,d);
  }
  assert.equal(seen('oak-stool').length,3);assert.equal(seen('oak-chair').length,10);
  const roof=seen('oak-roof-slope');assert.equal(roof.length,2);
  let area=0;
  for(const slope of roof){
   assert.equal(slope.material.userData.photo,'roof');
   const {position,normal}=slope.geometry.attributes;
   for(let i=0;i<position.count;i+=3)if(normal.getY(i)>0){
    near(normal.getY(i),Math.cos(3*Math.PI/180));
    const [a,b,c]=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(position,i+j));
    area+=b.sub(a).cross(c.sub(a)).y/2;
   }
  }
  near(area,3.4*8.81+(7.70-3.4)*2.26);
  const ray=new T.Raycaster(),hits=(u,v,dx, dz)=>{ray.set(new T.Vector3(x+u,1.4,z+v),new T.Vector3(dx,0,dz));ray.far=1;return ray.intersectObject(model.root,true).filter(h=>h.object.isMesh&&visible(h.object));};
  const above=new T.Raycaster(new T.Vector3(-6.55,1.6,-6),new T.Vector3(0,1,0));
  assert.equal(above.intersectObject(model.root,true).find(h=>h.object.isMesh&&visible(h.object)).object.name,'oak-eave-lining');
  for(const path of [[4.35,-.4,0,1],[-.4,2.6,1,0],[2.65,9.2,0,-1]]){
   const panes=hits(...path);assert.equal(panes.length===0,open,'doorway '+path);
   if(!open)assert(panes.some(h=>h.object.material.transparent));
  }
  for(const path of [[6.8,-.4,0,1],[-.4,7.8,1,0]])assert.equal(new Set(hits(...path).filter(h=>h.object.material.transparent).map(h=>h.object)).size,open?4:1);
  model.setLevel('ground');assert.equal(seen('oak-roof-slope').length,0);assert.equal(seen('oak-table').length,1);
 }
 // The loose leaves that show while a face's doors travel start where the shut ones stand and end where the open ones do,
 // move one way only, never past the ends, and their dot rests on them at both. Each face opens by itself.
 model.setLevel('exterior',offeredState(['oakCorner']));
 const moving=[];model.root.traverse(o=>{if(o.userData.moving)moving.push(o);});
 const parts=moving.filter(o=>o.userData.moving.key.startsWith('oak'));
 assert.deepEqual(parts.map(o=>o.userData.moving.key),['oakNorthOpen','oakWestOpen','oakSouthOpen']);
 const box=o=>{o.updateWorldMatrix(true,true);const b=new T.Box3().setFromObject(o,true);return [...b.min.toArray(),...b.max.toArray()];};
 const same=(a,b,what)=>a.forEach((v,i)=>assert(Math.abs(v-b[i])<1e-5,`${what}: ${a} is not ${b}`));
 for(const o of parts){
  const {key,seconds,dot,targets,pose}=o.userData.moving,[shut,open]=targets.map(name=>model.root.getObjectByName(name));
  assert(!o.visible&&seconds>1&&seconds<4);o.traverse(m=>{if(m.isMesh)assert(m.userData.dynamic&&m.userData.skipPhotographic);});
  for(const name of targets)assert(model.root.getObjectByName(name),name);
  pose(0);same(box(o),box(shut),key+' shut');const near=(at,b)=>{const v=o.localToWorld(new T.Vector3(...at)).toArray();v.forEach((c,i)=>assert(c>b[i]-.12&&c<b[i+3]+.12,key+' dot'));};near(dot[0],box(shut));
  const leaves=[];o.traverse(m=>{if(m.isMesh)leaves.push(m);});
  const limit=[box(shut),box(open)],lo=[0,1,2].map(i=>Math.min(limit[0][i],limit[1][i])-.04),hi=[3,4,5].map(i=>Math.max(limit[0][i],limit[1][i])+.04);
  const travel=leaves[0].parent,where=()=>travel.localToWorld(new T.Vector3(-.4,0,0)),from=where();let last=0;for(let k=1;k<=60;k++){pose(k/60);const b=box(o),gone=where().distanceTo(from);
   assert(gone>=last-1e-6,key+' goes one way');last=gone;for(let i=0;i<3;i++)assert(b[i]>lo[i]&&b[i+3]<hi[i],key+' stays in its opening');}
  same(box(o),box(open),key+' open');near(dot[1],box(open));assert(last>.5);pose(0);
  model.setRenovations({...offeredState(['oakCorner']),[key]:true});
  for(const p of parts){const [a,b]=p.userData.moving.targets.map(name=>model.root.getObjectByName(name).visible);assert.deepEqual([a,b],p===o?[false,true]:[true,false],`${key} opens by itself`);}
 }
 model.setLevel('exterior',renovationState());assert.deepEqual(snapshot(),before);
}
// The scene topology is fixed. Resolve the references once, then verify every state.
const groups=ids.map(id=>model.root.getObjectByName('renovation-'+id));
const swaps=[];model.root.traverse(o=>{if(o.userData.replacedBy)swaps.push(o);});
const [solarGroup,kitchenGroup,catslideGroup]=['solar','kitchen','catslide'].map(n=>model.root.getObjectByName('renovation-'+n+'-roof'+(n==='solar'?'s':'')));
for(const o of [...groups,solarGroup,kitchenGroup,catslideGroup])assert(o);
// Resize the cutaway walls once per floor, then exercise every switch combination.
for(const level of ['exterior','ground','upper','basement']){
 model.setLevel(level);
 const state=renovationState();
 for(let bits=0;bits<1<<ids.length;bits++){
  ids.forEach((id,i)=>state[id]=!!(bits&(1<<i)));model.setRenovations(state);
  for(let i=0;i<ids.length;i++)if(visible(groups[i])!==(state[ids[i]]&&level!=='basement'))assert.fail(`${bits}/${level}/${ids[i]}`);
  const roof=level==='exterior'||level==='upper';
  assert.equal(visible(solarGroup),state.solar&&roof);
  assert.equal(visible(kitchenGroup),state.kitchen&&roof);
  assert.equal(visible(catslideGroup),state.kitchen&&state.catslide&&roof);
  for(const o of swaps)assert.equal(o.visible,!state[o.userData.replacedBy]);
 }
}
model.setLevel('exterior');model.setRenovations(renovationState());assert.deepEqual(snapshot(),before,'all original visibility, geometry and meadow instances restore');
assert.equal(solarPanels.length,50);let count=0;model.root.traverse(o=>{if(o.name.startsWith('solar-module-'))count++;});assert.equal(count,50);
for(const roof of solarRoofs){const span=Math.hypot(roof.width/2,roof.ridge-roof.eave),panels=solarPanels.filter(p=>p.roof===roof.id);
 for(const panel of panels){assert(panel.u-solarModule.width/2>=.45-1e-8);assert(panel.u+solarModule.width/2<=span-.45+1e-8);assert(Math.abs(panel.z)+solarModule.length/2<=roof.length/2-.45+1e-8);
  for(const w of roofSkylights(roof.id).filter(w=>w.side===panel.side))assert(Math.abs(panel.u-w.fraction*span)>=(solarModule.width+1.4)/2+.25||Math.abs(panel.z-w.z)>=(solarModule.length+.78)/2+.25,'panel clears skylight');
 }
 for(let i=0;i<panels.length;i++)for(let j=i+1;j<panels.length;j++){const a=panels[i],b=panels[j];if(a.side===b.side)assert(Math.abs(a.u-b.u)>=solarModule.width+.024||Math.abs(a.z-b.z)>=solarModule.length+.024,'panels do not overlap');}
}
model.root.updateMatrixWorld(true);
if(realistic){const ray=new T.Raycaster();for(const roof of solarRoofs)for(const win of roofSkylights(roof.id)){
 const mesh=model.root.getObjectByName(roof.id+'-roof-slope-'+win.side),half=roof.width/2,rise=roof.ridge-roof.eave;
 const local=new T.Vector3(win.side*half*win.fraction,roof.ridge-rise*win.fraction,win.z),normal=new T.Vector3(win.side*rise,half,0).normalize();
 const start=local.clone().add(normal).applyMatrix4(mesh.parent.matrixWorld),end=local.clone().sub(normal).applyMatrix4(mesh.parent.matrixWorld);ray.set(start,end.clone().sub(start).normalize());ray.far=start.distanceTo(end);
 assert.equal(ray.intersectObject(mesh,false).length,0,'skylight is an actual hole through the roof');
 const solid=new T.Vector3(win.side*half*.15,roof.ridge-rise*.15,-roof.length/2+.3);ray.set(solid.clone().add(normal).applyMatrix4(mesh.parent.matrixWorld),normal.clone().negate().transformDirection(mesh.parent.matrixWorld));assert(ray.intersectObject(mesh,false).length>0,'roof surface winding faces the sky on both slopes');
}}
model.root.traverse(o=>{for(const n of o.matrixWorld.elements)assert(Number.isFinite(n));});model.dispose();
const study=JSON.parse(fs.readFileSync('public/assets/solar-feasibility.json','utf8'));
const load=study.scenarios.find(s=>s.name==='Working case').annualDemand;
for(const b of study.batteries){const standby=b.units*.01*study.hours/19;assert(Math.abs(study.annualPV+b.annualImport-load-standby-b.annualExport-b.annualBatteryLoss-b.endingSocKwh/19)<.001,'hourly energy conservation');}
assert.equal(study.scenarios[1].components.cars,2000);
assert.equal(study.scenarios[1].components.existingElectricity, (412*12-180)/.35);
assert.equal(Object.keys(study.scenarios[1].components).length,2,'no new heating or cooling loads');
for(const b of study.fullRoof.batteries){const standby=b.units*.01*study.hours/19;assert(Math.abs(study.fullRoof.annualPV+b.annualImport-load-standby-b.annualExport-b.annualBatteryLoss-b.endingSocKwh/19)<.001,'full-roof energy conservation');}
assert(Math.abs(study.monthly.reduce((sum,m)=>sum+m.generation,0)-study.annualPV)<.001);
// The east glazing wraps the south wall on both sides of the retained fireplace; the pier beside it stays solid.
model.setLevel('exterior');model.setRenovations({...renovationState(),east:true});model.root.updateMatrixWorld(true);
const southRay=new T.Raycaster(),southAt=x=>{southRay.set(new T.Vector3(x,.6,10.4),new T.Vector3(0,0,-1));southRay.far=1.6;return southRay.intersectObject(model.root,true).filter(h=>h.object.isMesh&&visible(h.object));};
for(const x of [-4.5,-2.5,2.5,4.5]){const hits=southAt(x);assert(hits.length&&hits.every(h=>[h.object.material].flat().every(m=>m.transparent)),`south wall at x ${x} is glazed`);}
assert(southAt(-.7).some(h=>[h.object.material].flat().some(m=>!m.transparent)),'the pier west of the fireplace stays solid');
// Light oak frames the opened façade, as in the portal render: a head along the top of the glass and a post at the
// south-east corner, where the east and south glass meet.
{const oak=model.root.getObjectByName('living-dining-table').children[0].material.color.getHexString(),first=(from,to)=>{const u=new T.Vector3(...from),v=new T.Vector3(...to);southRay.set(u,v.clone().sub(u).normalize());southRay.far=u.distanceTo(v);return southRay.intersectObject(model.root,true).find(h=>h.object.isMesh&&visible(h.object));};
 for(const z of [-6,-2,6]){const head=first([5.9,1.5,z],[5.9,3,z]);assert(head&&head.object.material.color.getHexString()===oak&&head.point.y<2.72,`an oak head runs along the top of the east glass at z ${z} (${head?.object.material.color.getHexString()} at ${head?.point.y.toFixed(2)} m)`);}
 const post=first([5.3,1.5,8.9],[6.2,1.5,9.8]);assert(post&&post.object.material.color.getHexString()===oak,`an oak post stands at the south-east corner (${post?.object.material.color.getHexString()})`);
 // Outside, the same frame wears the house's cladding.
 const skin=model.root.getObjectByName('main-roof-wall-0').material.color.getHexString();
 for(const z of [-6,-2,6]){const head=first([6.4,2.71,z],[5.5,2.71,z]);assert(head&&head.object.material.color.getHexString()===skin,`outside, the head is clad like the house at z ${z} (${head?.object.material.color.getHexString()})`);}
 for(const [from,to,where] of [[[6.8,1.5,10.4],[5.95,1.5,9.55],'south-east corner'],[[6.6,1.5,-3.91],[5.5,1.5,-3.91],'east post'],[[-.93,1.5,10.3],[-.93,1.5,9.2],'post by the fireplace']]){
  const hit=first(from,to);assert(hit&&hit.object.material.color.getHexString()===skin,`outside, the ${where} is clad like the house (${hit?.object.material.color.getHexString()})`);}}
// Opening the east façade takes away the outside wall the partitions stopped at; each runs on to the glass, with no gap
// between its end and the post at the glass (bedroom and bath, bath and dining, the dining alcove's pier). The alcove keeps
// its own wall, so its pier is approached from the living room.
{const ray=new T.Raycaster(),gaps=[];
 for(const [plan,d] of [[388,1],[524,1],[669,-1]]){const z=(plan-529.5)*12/434;
  for(const x of [5.7,5.78,5.85])for(const y of [.5,1.5,2.5]){ray.set(new T.Vector3(x,y,z-.5*d),new T.Vector3(0,0,d));ray.far=1;
   const hit=ray.intersectObject(model.root,true).find(h=>h.object.isMesh&&visible(h.object)&&![h.object.material].flat().some(m=>m.transparent));
   if(!hit||Math.abs(hit.point.z-z)>.15)gaps.push(`${plan}: x ${x}, y ${y}`);}}
 assert.equal(gaps.length,0,`partitions reach the east glass (open: ${gaps.join('; ')})`);}
// The glass stands on the floor slab: no slot under it to the lawn, along the east run and both south runs.
{const ray=new T.Raycaster(),slots=[];
 const runs=[...[-8.5,-6,-2,-1,6,8.5].map(z=>({at:[5.75,z],dir:[1,0],line:6})),...[-4.5,-2.5,2.5,4.5].map(x=>({at:[x,9.36],dir:[0,1],line:9.61}))];
 for(const {at,dir,line} of runs)for(const y of [.125,.14,.155]){
  ray.set(new T.Vector3(at[0],y,at[1]),new T.Vector3(dir[0],0,dir[1]));ray.far=1;
  const hit=ray.intersectObject(model.root,true).find(h=>h.object.isMesh&&visible(h.object)),reach=hit&&(dir[0]?hit.point.x:hit.point.z);
  if(!hit||reach>line+.07)slots.push(`${at.join(',')} at ${y} m`);}
 assert.equal(slots.length,0,`the glass meets the floor (open under it: ${slots.join('; ')})`);}
// Upstairs, Master Bedroom & Bath Windows glaze the south gable on both sides of the chimney: the master bedroom's from the
// chimney to the east knee wall and the master bathroom's from the chimney to the west knee wall, up to about 3 m and
// under the roof slope. As built, each keeps its single window, and the wall beside the chimney stays solid. The ground
// floor's east façade leaves the gable as it is.
// The master bathroom's door, open beside the gable, is not part of it.
const gableAt=(x,y)=>{southRay.set(new T.Vector3(x,y,8.6),new T.Vector3(0,0,1));southRay.far=1.4;return southRay.intersectObject(model.root,true).filter(h=>h.object.isMesh&&visible(h.object)&&h.object.name!=='spruce-door');};
const opaque=hits=>hits.some(h=>[h.object.material].flat().some(m=>!m.transparent));
const bedroom=[[.75,3.3],[1.2,5.95],[3.65,4.2],[3,4.9],[4.7,3.35],[4.6,3.6]],bathroom=bedroom.map(([x,y])=>[-.11-x,y]);
for(const [east,masterWindows] of [[false,false],[true,false],[false,true],[true,true]]){model.setRenovations({...renovationState(),east,masterWindows});model.setLevel('exterior');model.root.updateMatrixWorld(true);
 for(const [room,points] of [['bedroom',bedroom],['bathroom',bathroom]])for(const [x,y] of points)assert.equal(opaque(gableAt(x,y)),!masterWindows,`master ${room} gable at x ${x.toFixed(2)}, y ${y} is ${masterWindows?'glazed':'solid'} with the option ${masterWindows?'on':'off'} (east façade ${east?'on':'off'})`);
 for(const x of [.3,-.53])assert(opaque(gableAt(x,4.5)),`the wall beside the chimney stays solid at x ${x}`);
 for(const x of [1,-1.11])assert(opaque(gableAt(x,6.45)),`the gable above the new glass stays solid at x ${x}`);
 for(const x of [-2.35,2.35])assert.equal(gableAt(x,4).some(h=>h.object.name==='gable-window'),!masterWindows,`the single window at x ${x} is ${masterWindows?'gone':'there'}`);}
// Master Windows · Aligned Mullions: the gable is glazed only straight above the living room's two south windows, as wide
// as each, with an upright over each window's division and frame edge; beside the chimney and out to the knee walls it is
// wall again.
{const {SOUTH_WINDOW_SPANS}=await import('../tmp/renovation-check/build-model.mjs');assert.equal(SOUTH_WINDOW_SPANS.length,2);
 const lit=hits=>hits.length&&!opaque(hits);
 model.setRenovations({...renovationState(),masterWindows:true,alignedGable:true});model.setLevel('exterior');model.root.updateMatrixWorld(true);
 assert(!visible(model.root.getObjectByName('south-gable-full-glazing'))&&visible(model.root.getObjectByName('south-gable-aligned-glazing')),'the aligned glazing replaces the full one');
 for(const [x0,x1,mid] of SOUTH_WINDOW_SPANS){
  for(const x of [x0,mid,x1]){assert(opaque(gableAt(x,3.6)),`an upright stands over the window frame at x ${x.toFixed(2)}`);
   southRay.set(new T.Vector3(x,1.5,10.4),new T.Vector3(0,0,-1));southRay.far=1.2;assert(southRay.intersectObject(model.root,true).some(h=>h.object.isMesh&&visible(h.object)&&![h.object.material].flat().some(m=>m.transparent)&&h.point.y<2.4),`the window below has a frame at x ${x.toFixed(2)}`);}
  for(const x of [(x0+mid)/2,(mid+x1)/2])for(const y of [3.4,4])assert(lit(gableAt(x,y)),`the gable is glazed above the window at x ${x.toFixed(2)}, y ${y}`);
  for(const x of [x0-.3,x1+.3])assert(opaque(gableAt(x,3.6)),`the gable is wall beside the window at x ${x.toFixed(2)}`);}
 for(const [x,y] of [[.75,3.3],[-.85,3.3],[4.7,3.35],[-4.9,3.35]])assert(opaque(gableAt(x,y)),`the gable is wall at x ${x}, y ${y}, outside the windows' widths`);
 model.setRenovations({...renovationState(),masterWindows:true});model.root.updateMatrixWorld(true);
 assert(visible(model.root.getObjectByName('south-gable-full-glazing'))&&!visible(model.root.getObjectByName('south-gable-aligned-glazing')),'the full glazing is back without the aligned version');
 // The full glazing has its uprights over the same frame lines, its glass running on beside them to the chimney and the knee walls.
 for(const x of SOUTH_WINDOW_SPANS.flat())assert(opaque(gableAt(x,3.6)),`with the full glazing an upright stands over the window frame at x ${x.toFixed(2)}`);
 for(const [x,y] of [[.75,3.3],[-.85,3.3],[4.7,3.35],[-4.9,3.35]])assert(!opaque(gableAt(x,y)),`with the full glazing the gable is glass at x ${x}, y ${y}`);}
model.setRenovations(renovationState());
// Layout Updates' library takes the dining alcove: bookshelves, a desk and a lounge chair inside the alcove's walls, the hall
// doorway and the opening to the family room kept clear, the same with the east façade open or closed.
{const {planPoint:p}=await import('../tmp/renovation-check/site-data.mjs'),nook=model.root.getObjectByName('renovation-nook'),alcove=model.root.getObjectByName('dining-alcove');
 assert(nook&&alcove,'the library and the original dining alcove exist');for(const part of ['nook-bookshelves','nook-desk','nook-lounge-chair','nook-ottoman'])assert(nook.getObjectByName(part),`nook has ${part}`);
 const [w,n]=p(1052,526),[e,s]=p(1218,666),probe=new T.Raycaster(),across=(a,b,y)=>{const u=new T.Vector3(a[0],y,a[1]),v=new T.Vector3(b[0],y,b[1]);probe.set(u,v.clone().sub(u).normalize());probe.far=u.distanceTo(v);return probe.intersectObject(nook,true).filter(h=>h.object.isMesh);};
 for(const east of [false,true]){model.setRenovations({...renovationState(),east,nook:true});model.setLevel('exterior');model.root.updateMatrixWorld(true);
  assert(visible(nook)&&!visible(alcove),'nook shows and the dining table goes');const box=new T.Box3().setFromObject(nook);
  assert(box.min.x>=w-.01&&box.max.x<=e+.01&&box.min.z>=n-.01&&box.max.z<=s+.01,`nook stays inside the alcove (${box.min.x.toFixed(2)}..${box.max.x.toFixed(2)}, ${box.min.z.toFixed(2)}..${box.max.z.toFixed(2)})`);
  for(const y of [.3,.8])assert.equal(across(p(1040,641),p(1150,641),y).length,0,`hall doorway into the nook is clear at ${y} m`);
  for(const y of [.3,.8])assert.equal(across(p(1140,600),p(1140,700),y).length,0,`opening to the family room is clear at ${y} m`);}
 model.setRenovations(renovationState());}
// The timber arrival wall follows the house: upright slats (a ray skimming the face crosses one every ~12 cm) in the
// main house's own cladding colour and photographed finish.
{const {sitePoint}=await import('../tmp/renovation-check/site-data.mjs');model.setRenovations({...renovationState(),front:true});model.setLevel('exterior');model.root.updateMatrixWorld(true);
 const wall=model.root.getObjectByName('proposed-timber-roadside-wall');assert(wall&&visible(wall),'timber arrival wall shows');
 const a=sitePoint(346,610),b=sitePoint(246,626),len=Math.hypot(b[0]-a[0],b[1]-a[1]),u=[(b[0]-a[0])/len,(b[1]-a[1])/len],n=[-u[1],u[0]];
 for(const side of [1,-1]){const start=new T.Vector3(a[0]+u[0]*.5+n[0]*side*.065,1.2,a[1]+u[1]*.5+n[1]*side*.065);southRay.set(start,new T.Vector3(u[0],0,u[1]));southRay.far=len-1;
  const crossings=southRay.intersectObject(wall,true).filter(h=>h.object.isMesh).length;assert(crossings>(len-1)/.3,`arrival wall slats are upright on both faces (${crossings} crossings over ${(len-1).toFixed(1)} m)`);}
 const house=model.root.getObjectByName('main-roof-wall-0').material,slat=model.root.getObjectByName('arrival-wall-slats')?.material;
 assert(slat&&slat.userData.photo==='cladding'&&slat.color.equals(house.color),'arrival wall slats share the house cladding');
 // From its look-closer camera, wherever it stops between a wide screen (about 10 m out) and a narrow one (its reach),
 // the wall is in clear view: no roadside tree trunk or crown, nor anything of the house's, stands in front of it.
 {const {viewpoints}=await import('../tmp/renovation-check/site-data.mjs'),{landscapeContext}=await import('../tmp/renovation-check/landscape-context.mjs');
  const roadside=landscapeContext({}).group;roadside.updateMatrixWorld(true);const v=viewpoints.wall,target=new T.Vector3(...v.target),away=new T.Vector3(...v.position).sub(target);
  for(const reach of [10,12,14,v.reach]){const eye=target.clone().add(away.clone().setLength(reach));
   for(const z of [-5,-2.5,0,2.5]){const to=new T.Vector3(-34.5,1.2,z);southRay.set(eye,to.clone().sub(eye).normalize());southRay.far=eye.distanceTo(to)+2;
    const hit=[...southRay.intersectObject(model.root,true),...southRay.intersectObject(roadside,true)].filter(h=>h.object.isMesh&&visible(h.object)&&h.object.name!=='meadow-grass').sort((a,b)=>a.distance-b.distance)[0];
    let o=hit?.object;while(o&&o!==wall)o=o.parent;
    assert(o===wall,`the arrival wall is in clear view from ${reach} m out toward z ${z} (${hit?.object.name||hit?.object.parent?.name} at ${hit?.distance.toFixed(1)} m)`);}}}
 model.setRenovations(renovationState());}
// The garden kitchen: the island in the cabinets' sage, ending 0.85 m short of the retained pier so the way past its
// end is open, with no stools in it.
{const {kitchenPoint,WG_WEST,HOUSE_WEST,WG_NORTH,WG_SOUTH}=await import('../tmp/renovation-check/renovations.mjs');model.setRenovations({...renovationState(),kitchen:true});model.setLevel('exterior');model.root.updateMatrixWorld(true);
 const kitchen=model.root.getObjectByName('renovation-kitchen'),island=kitchen.getObjectByName('garden-kitchen-island'),counter=kitchen.getObjectByName('garden-kitchen-counter');
 assert.equal(island.children[0].material,counter.children[0].material,'the island matches the cabinets');
 const probe=new T.Raycaster();for(const y of [.3,.7,1.1]){const a=kitchenPoint(345,638),b=kitchenPoint(470,638),u=new T.Vector3(a[0],y,a[1]),v=new T.Vector3(b[0],y,b[1]);probe.set(u,v.clone().sub(u).normalize());probe.far=u.distanceTo(v);
  assert.equal(probe.intersectObject(kitchen,true).filter(h=>h.object.isMesh).length,0,`the way between the island's end and the pier is open at ${y} m`);}
 const [,southZ]=kitchenPoint(0,600);let stools=0;kitchen.traverse(o=>{if(o.name==='garden-kitchen-chair'&&o.getWorldPosition(new T.Vector3()).z>southZ)stools++;});assert.equal(stools,0,'no stools at the island end');
 // The kitchen's south wall keeps its sage tall units and integrated fridge either side of the walk-in pantry's door.
 {const {planPoint:p}=await import('../tmp/renovation-check/site-data.mjs'),sage=island.children[0].material.color.getHexString();
  for(const [x,what] of [[917,'tall units'],[841,'fridge']]){const a=p(x,425),b=p(x,463),u=new T.Vector3(a[0],1.8,a[1]);probe.set(u,new T.Vector3(b[0],1.8,b[1]).sub(u).normalize());probe.far=u.distanceTo(new T.Vector3(b[0],1.8,b[1]));
   const hit=probe.intersectObject(model.root,true).find(h=>{for(let o=h.object;o;o=o.parent)if(!o.visible)return false;return h.object.isMesh;});
   assert(hit&&hit.object.material.color.getHexString()===sage,`sage ${what} on the kitchen's south wall (${hit?.object.material.color.getHexString()})`);}
  assert(kitchen.getObjectByName('garden-kitchen-fridge'),'the fridge is there');}
 // The confirmed perimeter supersedes the provisional kitchen sketch.
 {const set=new T.Box3(),armEast=HOUSE_WEST;kitchen.traverse(o=>{if((o.name==='garden-kitchen-table'||o.name==='garden-kitchen-chair')&&o.getWorldPosition(new T.Vector3()).x<armEast)set.expandByObject(o);});
  const c=set.getCenter(new T.Vector3()),ax=(WG_WEST+HOUSE_WEST)/2,az=(WG_NORTH+WG_SOUTH)/2;assert(Math.hypot(c.x-ax,c.z-az)<.03,`the dining set is centred in the glazed arm (${(c.x-ax).toFixed(2)}, ${(c.z-az).toFixed(2)} m off)`);}
 model.setRenovations(renovationState());}
console.log(`Passed: all ${1<<ids.length} renovation combinations across four floors; original scene and meadow restored; 50 panels clear skylights, perimeter and each other; finite transforms; partitions running on to the east glass, south glazing on both sides of the fireplace, standing on the floor slab, in a frame of light oak inside and the house's cladding outside, and the master bedroom and bathroom gable glazed from the chimney to each knee wall; Layout Updates' library replaces the dining alcove with bookshelves, a desk and a lounge chair, clear of the doorways, with or without the east façade; the arrival wall has upright slats in the house cladding; Oak Corner has two working door states and the Layout 2 kitchen; the garden kitchen's sage island leaves the way past its end open; sage tall units and a fridge line the kitchen's south wall, and the dining set is centred in the glazed arm.`);
