// Every door, garage door and gate of the house opens and closes on a tap (doors.ts): each has a key and a name of its own
// for both ways, a dot over a floor, leaves that batch by themselves, and a way that keeps clear of walls and furniture.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
import * as T from 'three';
fs.mkdirSync('tmp/doors-check',{recursive:true});
await build({entryPoints:['build-model','moving-parts','renovation-data'].map(n=>`lib/house-model/${n}.ts`),outdir:'tmp/doors-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {buildHouseModel}=await import('../tmp/doors-check/build-model.mjs'),{movingParts}=await import('../tmp/doors-check/moving-parts.mjs'),{offeredState}=await import('../tmp/doors-check/renovation-data.mjs');
const model=buildHouseModel(true),{root}=model,parts=movingParts(root),doors=parts.parts.filter(p=>p.moving.still);
const shown=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};
const HOUSE=['front','link-north','link-courtyard','passage','kitchen','bedroom','bath','dining','sitting','wc','pantry','bedroom-garden','bath-garden','sitting-garden','sitting-courtyard','dining-garden','kitchen-terrace','north','garage-corridor','guest-garden','guest-wc','yoga','wellness','sauna','bath-west','bath-east','guest-bath','guest-basement','wine','hobby','garage-north','garage-south',
 'yoga-hall','yoga-wellness','kid-west','kid-east','gallery-wc','master','master-bath','guest-study','guest-bedroom','cellar-hall','boiler','storage','cellar','store','laundry'];
const GATES=['gate-walk','gate-yard','gate-drive'],GARAGE=['front-garage-west','front-garage-east','bins-lane','bins-garden','drive-gate','walk-gate'];
const present=(ids,level)=>{model.setLevel(level,offeredState(ids));return doors.filter(parts.present);};
const keys=ids=>[...new Set(['exterior','basement'].flatMap(level=>present(ids,level)).map(p=>p.moving.key.slice(5)))].sort();
assert.deepEqual(keys([]),[...HOUSE,...GATES].sort(),'the house as it is');assert.deepEqual(keys(['garage']),[...HOUSE,...GARAGE].sort(),'with the front garage');
for(const p of doors)assert(p.moving.labels.every(l=>/^(Open|Close) the /.test(l))&&p.moving.labels[0].split(' ')[0]!==p.moving.labels[1].split(' ')[0],p.moving.key);
// A link carries a door by its key; junk is dropped.
{const s=offeredState(['door-front','door-<b>','garage']);assert(s['door-front']&&s.garage);assert.equal(Object.keys(s).filter(k=>k.startsWith('door')).length,1);}
const solid=[];root.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&!o.userData.dynamic){solid.push(o);o.geometry.boundingBox??o.geometry.computeBoundingBox();}});
const q=new T.Vector3(),point=new T.Vector3(),box=new T.Box3();
for(const [ids,level] of [[[],'exterior'],[['garage'],'exterior'],[[],'basement']])for(const p of present(ids,level)){
 const {key,pose,dot}=p.moving;root.updateMatrixWorld(true);
 const own=new Set(),reach=new T.Box3(),move=t=>{pose(t,false);p.targets.forEach(o=>o.updateMatrixWorld(true));};for(const t of p.targets)t.traverse(o=>own.add(o));
 for(const o of own)if(o.isMesh)assert(o.userData.passable&&[...model.toggled].some(g=>{for(let a=o;a;a=a.parent)if(a===g)return true;}),`${key}: its leaves batch by themselves and let the walker through`);
 for(const t of [0,.5,1]){move(t);p.targets.forEach(o=>reach.union(box.setFromObject(o)));}
 for(const d of dot){p.group.localToWorld(point.set(...d));assert(reach.clone().expandByScalar(.5).containsPoint(point),`${key}: the dot floats at the door`);}
 // Points through each leaf as it travels: none may enter a box of the house that it does not already touch at rest; a
 // hinge's own jamb and the edge that comes to the frame may graze by 4 cm.
 // The entrance hall's courtyard door slides into the wall beside it.
 const others=solid.filter(o=>!own.has(o)&&!(key==='door-link-courtyard'&&o.userData.height)&&shown(o)&&!o.userData.passable&&(o.geometry.type==='BoxGeometry'||o.name==='upper-partition')&&box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld).intersectsBox(reach)),size=new T.Vector3();
 const inside=(t,seen)=>{move(t);for(const o of own){if(!o.isMesh||!shown(o))continue;const {min,max}=o.geometry.boundingBox;
  for(const a of [.02,.25,.5,.75,.98])for(const b of [.1,.5,.9])for(const c of [.02,.25,.5,.75,.98]){point.set(min.x+(max.x-min.x)*a,min.y+(max.y-min.y)*b,min.z+(max.z-min.z)*c);o.localToWorld(point);
   for(const f of others){const {min:lo,max:hi}=f.geometry.boundingBox;q.copy(point);f.worldToLocal(q);f.getWorldScale(size);
    if(['x','y','z'].every(k=>Math.min(q[k]-lo[k],hi[k]-q[k])*Math.abs(size[k])>.04))seen(f);}}}};
 const rest=new Set();inside(0,f=>{assert(f.name!=='upper-partition',`${key} stands clear of the walls`);rest.add(f);});
 for(const t of [.2,.35,.5,.65,.8,1])inside(t,f=>{if(!rest.has(f)){const names=[box.copy(f.geometry.boundingBox).applyMatrix4(f.matrixWorld).getCenter(q).toArray().map(v=>v.toFixed(2))+' '+box.getSize(point).toArray().map(v=>v.toFixed(2))];for(let a=f;a&&a!==root;a=a.parent)if(a.name)names.push(a.name);assert.fail(`${key} runs into ${names.join(' < ')} at ${t}`);}});
 move(0);
}
// The entrance hall's sliding doors clear their bays but for the stile with the lever.
present([],'exterior');for(const n of ['north','courtyard']){const p=doors.find(d=>d.moving.key==='door-link-'+n),wide=t=>{p.moving.pose(t,false);root.updateMatrixWorld(true);return box.setFromObject(p.group);},shut=wide(0).clone(),left=wide(1).max.x-shut.min.x;assert(left>.05&&left<.15,`${n}: ${left.toFixed(2)} m of the leaf stays in the bay`);p.moving.pose(0,false);}
// Garage doors end under the ceiling, out of the opening; in the cut-open floor what is lifted is out of sight.
present([],'exterior');for(const n of ['north','south']){const p=doors.find(d=>d.moving.key==='door-garage-'+n);p.moving.pose(1,false);root.updateMatrixWorld(true);
 const [front,...rows]=[p.group.children[0],...p.targets.slice(1)];assert(!front.visible&&rows.length===4);for(const r of rows){box.setFromObject(r);assert(box.min.y>2.15&&box.max.y<2.79,`a section hangs between the head and the ceiling (${box.min.y.toFixed(2)}–${box.max.y.toFixed(2)})`);}
 p.moving.pose(1,true);assert(rows.every(r=>!r.visible));p.moving.pose(0,false);assert(front.visible&&rows.every(r=>r.visible));}
// The summer scene stands the sliding doors to the courtyard open, and a tap then closes them.
{const state=offeredState([]),summer=doors.filter(p=>p.moving.summer);assert.equal(summer.length,4);assert(parts.shown({summer:true}));parts.rest(state);
 for(const p of doors)assert.equal(p.t,p.moving.summer?1:0);assert(!parts.open(summer[0],{...state,[summer[0].moving.key]:true}));parts.shown({summer:false});parts.rest(state);assert(summer.every(p=>p.t===0));}
model.dispose();
console.log(`Passed: ${HOUSE.length+GATES.length} doors, garage doors and gates open on a tap in the house as it is, ${HOUSE.length+GARAGE.length} with the front garage, each clear of what stands round it.`);
