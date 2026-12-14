import assert from 'node:assert/strict';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/climate.ts'],outfile:'tmp/climate.mjs',bundle:true,platform:'node',format:'esm'});
const {study,zones,heatLoss,designWeek,systems,calculate,humidity,comfort,plant,groundSystems,winterReserve,backupDuty}=await import('../tmp/climate.mjs');
const base=study({},false,true),easy=study({},true,true);
assert.equal(comfort(22,false),(70-32)/1.8);
assert.equal(comfort(7,false),(75-32)/1.8);
assert.equal(comfort(0,true),(75-32)/1.8);
assert.equal(comfort(12,true),(80-32)/1.8);
assert.equal(designWeek.length,168);
assert.equal(new Set(base.rooms.map(r=>r.id)).size,base.rooms.length);
assert.ok(base.rooms.length>=19);
assert.equal(base.rooms.reduce((s,r)=>s+r.skylights,0),21);
assert.ok(base.peak>easy.peak && base.heat===easy.heat);
assert.ok(study({},false,false).peak>base.peak);
assert.ok(study({kitchen:true,oakCorner:true},false,true).peak>base.peak);
assert.ok(study({kitchen:true},false,true).peak>study({kitchen:true,oakCorner:true},false,true).peak);
assert.ok(study({masterWindows:true,east:true,skylights:true},false,true).peak>base.peak);
assert.ok(study({},false,true,true).heat>base.heat);
assert.ok(Math.abs(humidity(20,.5)-.0078)<.0001);
assert.ok(Math.abs(base.peak-Math.max(...base.hours))<.001);
assert.ok(base.peak<base.rooms.reduce((s,r)=>s+r.peak,0));
for(const r of base.rooms){
 assert.ok(r.heat>0&&r.area>0&&r.peak>0);
 for(const h of r.hours){
  assert.ok(h.sensible>=0&&h.latent>=0&&Number.isFinite(h.solar));
  assert.ok(h.air<=comfort(h.hour,false)+.001);
 }
}
const z=zones({})[0];
assert.ok(heatLoss(z,-17,false)>heatLoss(z,-12,false));
assert.equal(calculate(z,designWeek,false,true,false).length,168);
for(const system of systems){
 const p=plant(base,system);
 assert.ok(p.low>0&&p.high>p.low&&p.air>0&&p.cool>0);
}
console.log('Climate schedules, heat and moisture balance, renovations, envelopes, simultaneous peaks and alternatives checked.');
assert.equal(base.peak,Math.max(base.day,base.night));
const roofAndWalls=(z.wall-z.windows[0])*.3+(z.roof-2*.924)*.22+z.glazing*1.4;
const heat=(roofAndWalls*1.1+.5*z.volume*1.12*1006/3600)*35;
assert.ok(Math.abs(heat-base.rooms[0].heat)<1e-6);
assert.ok(study({},false,true,false,{west:-1}).rooms[0].peak>base.rooms[0].peak);
assert.ok(designWeek.every(w=>w.hour!==1||w.roof===0));
assert.ok(base.rooms.every(r=>r.hours.every(h=>h.heating===0)));
const annual=calculate(z,[...designWeek.slice(0,24).map(w=>({...w,temp:-14})),...designWeek.slice(24)],false,true,false,0,true);
assert.ok(annual.slice(0,24).every(h=>h.total===0));
assert.ok(annual.slice(24).every(h=>h.heating===0));
await build({entryPoints:['lib/house-model/climate-scene.ts'],outfile:'tmp/climate-scene.mjs',bundle:true,platform:'node',format:'esm',packages:'external'});
const {layers,climateScene}=await import('../tmp/climate-scene.mjs');
assert.equal(layers.length,7);
const house=study({kitchen:true,oakCorner:true,guestSuite:true,skylights:true});
for(const layer of layers)for(const system of systems)for(const room of house.rooms){
 const v=climateScene(layer,house,room,system,house.peakAt,false);
 assert.ok(v.group.children.length>0&&v.peakFlow>0);
 v.animate?.(1700);
 v.group.updateMatrixWorld(true);
 let count=0;
 v.group.traverse(o=>{
  if(!o.isMesh)return;
  count++;
  assert.ok(o.matrixWorld.elements.every(Number.isFinite));
 });
 assert.ok(count>0);
 assert.equal(!!v.animate,layer==='Airflow');
 if(layer==='Thermal')assert.equal(v.pins.length,house.rooms.filter(r=>r.floor===room.floor).length);
 v.dispose();
}
console.log('Room-level transmission, annual changeover, 22 zones × six systems × seven scene layers verified.');

assert.deepEqual(groundSystems.map(s=>s.id),['ground','hybrid']);
const oak=study({kitchen:true,oakCorner:true});
const testReserve=winterReserve(oak,20);
assert.equal(testReserve.design,oak.heat-20000);
assert.ok(Math.abs(testReserve.cold-7934)<1);
assert.ok(winterReserve(study({kitchen:true,oakCorner:true},false,true,true),20).cold>22000);
assert.deepEqual(winterReserve(base,30),{design:0,cold:0});
assert.deepEqual(backupDuty([0,19,20,21.5,28],20),{hours:2,kWh:9.5,peak:8});
assert.deepEqual(backupDuty([0,19,20],20),{hours:0,kWh:0,peak:0});
console.log('Ground shortlist, winter reserve and coincident backup duty checked.');
