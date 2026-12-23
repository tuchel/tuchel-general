import assert from 'node:assert/strict';
import {Vector3,Quaternion,Matrix3,Matrix4,Euler} from 'three';
import {OBB} from 'three/addons/math/OBB.js';
import {build} from 'esbuild';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('tmp/services',{recursive:true});
await build({entryPoints:['lib/house-model/build-model.ts','lib/house-model/climate.ts','lib/house-model/joinery.ts','lib/house-model/climate-scene.ts'],bundle:true,platform:'node',packages:'external',format:'esm',outdir:'tmp/services',outExtension:{'.js':'.mjs'}});
const {study,systems}=await import('../tmp/services/climate.mjs');
const {fitOut,parts,world,runs}=await import('../tmp/services/joinery.mjs');
const {climateScene,layers}=await import('../tmp/services/climate-scene.mjs');
// Use actual oriented roof members. A square section through the whole
// south case would hit the rafters, so test every beveled board separately.
const {buildHouseModel}=await import('../tmp/services/build-model.mjs');
const model=buildHouseModel(true,undefined,undefined,false);
model.root.updateMatrixWorld(true);
const timbers=[];
const rotation=q=>new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(q));
for(const key of ['main-roof','guest-roof']){
 const roof=model.root.getObjectByName(key);
 roof.traverse(o=>{
  if(!o.isMesh||!(/^(guest-(purlin|tie-beam|post|strut)|roof-rafter)$/.test(o.name)||
   (o.parent===roof&&!o.name&&o.geometry.type==='BoxGeometry'&&o.position.y>3.15)))return;
  o.geometry.computeBoundingBox();
  const b=o.geometry.boundingBox,q=new Quaternion(),scale=new Vector3();
  o.matrixWorld.decompose(new Vector3(),q,scale);
  const half=b.getSize(new Vector3()).multiply(scale).multiplyScalar(.5);
  timbers.push({name:o.name,box:new OBB(b.getCenter(new Vector3()).applyMatrix4(o.matrixWorld),new Vector3(...half.toArray().map(Math.abs)),rotation(q))});
 });
}
assert.ok(timbers.some(t=>t.name==='roof-rafter')&&timbers.some(t=>t.name==='guest-tie-beam'));
model.dispose();
const clear=(label,box)=>{
 for(const t of timbers)assert.ok(!t.box.intersectsOBB(box),label+' hits '+t.name);
};
for(const [name,options] of Object.entries({base:{},oak:{kitchen:true,oakCorner:true},glass:{kitchen:true},expanded:{kitchen:true,oakCorner:true,masterWindows:true,east:true,skylights:true,guestSuite:true,guestOffice:true,guestTable:true,nookWindow:true}})){
 const st=study(options),plan=fitOut(st,options);
 const {west,east,gallery,guestBath,landing,master,southBath,winter}=plan;
 assert.equal(Object.keys(plan).length,st.rooms.length);
 assert.equal(west.front[0],-east.front[0]);
 assert.deepEqual(west.front.slice(1),east.front.slice(1));
 assert.equal(west.angle,-east.angle);
 assert.equal(west.hand,-east.hand);
 assert.deepEqual(west.size,east.size);
 assert.deepEqual(west.size,[1600,450,540]);
 assert.ok(gallery.front[0]<-4.5&&gallery.bays===2&&gallery.air>=540);
 assert.ok(gallery.waterPath.every(p=>p[0]<-4.5));
 assert.ok(master.front[0]>4.5&&master.size[1]===520);
 assert.ok(southBath.front[0]<-4.5&&southBath.front[2]-southBath.size[0]/2000>7.58);
 assert.equal(guestBath.bays,0);
 assert.equal(guestBath.tube,undefined);
 assert.equal(guestBath.water,0);
 assert.equal(guestBath.fans,0);
 assert.equal(guestBath.litres,0);
 assert.equal(landing.localAir+guestBath.air,landing.air);
 const thermal=climateScene('Thermal',st,st.rooms[0],systems[1],st.peakAt,false,'branch',options);
 const {net}=thermal;
 thermal.dispose();
 const load=id=>net.units.find(u=>u.id===id);
 assert.equal(landing.water,Math.max(...load('landing').hourly.map((v,i)=>v+load('guestBath').hourly[i])));
 for(const a of [west,east]){
  const valve=world(a,a.valveX/1000,0,0);
  assert.ok(valve[2]>a.front[2]);
  assert.equal(parts(a).filter(p=>p.key==='Oak service door').length,1);
 }
 assert.equal(guestBath.waterPath.length,0);
 assert.ok(landing.air>=guestBath.air+160);
 assert.equal(guestBath.source,'landing');
 if(options.oakCorner){
  assert.equal(winter.bays,2);
  assert.ok(winter.front[2]<-9.5&&winter.front[2]+winter.size[2]/1000<-9.36);
  assert.ok(winter.front[1]+winter.size[1]/1000<.912);
  assert.ok(winter.size[0]<2380);
 }else if(winter)assert.equal(winter.bar,false);
 for(const r of st.rooms){
  const a=plan[r.id];
  assert.ok(a.air>0&&a.speed>0);
  const pieces=parts(a);
  const paths=runs(a);
  for(const {kind,path,flat} of paths){
   assert.ok(path.length>1&&path.flat().every(Number.isFinite));
   for(let i=1;i<path.length;i++){
    const p=new Vector3(...path[i-1]),v=new Vector3(...path[i]).sub(p);
    if(kind==='Drain')assert.ok(-v.y+1e-6>=.012*Math.hypot(v.x,v.z));
    if(flat)clear('Guest shower duct',new OBB(p.addScaledVector(v,.5),
     new Vector3(...flat,v.length()).multiplyScalar(.5),rotation(new Quaternion().setFromEuler(new Euler(0,Math.atan2(v.x,v.z),0)))));
   }
  }
  if(a.source)assert.deepEqual(paths.map(l=>l.kind),['Air']);
  else assert.deepEqual(paths.slice(0,3).map(l=>l.kind),['Supply','Return','Drain']);
  if(r.floor==='upper')for(const p of pieces){
   const site=p.machine?a.machine:a;
   const q=new Quaternion().setFromEuler(new Euler(0,site.angle,0)).multiply(new Quaternion().setFromEuler(new Euler(...p.rotation)));
   const center=new Vector3(...world(site,...p.center.map(v=>v/1000)));
   if(p.shape==='board')clear(a.id+' '+p.key,new OBB(center,new Vector3(...p.size).multiplyScalar(.0005),rotation(q)));
  }
  for(const p of pieces)assert.ok(p.center.every(Number.isFinite)&&p.size.every(v=>v>0),r.id+' '+p.key);
  for(const [key,height] of [['Oak supply',a.supply],['Oak intake',a.intake]]){
   if(a.source&&key==='Oak intake')continue;
   const blocked=pieces.filter(p=>p.key===key).reduce((n,p)=>n+p.size[0]*p.size[1],0);
   assert.ok(Math.abs(blocked/(a.active*height)-.4)<1e-6);
  }
  assert.equal(pieces.filter(p=>p.key==='Hub').length,a.fans);
  assert.equal(pieces.filter(p=>p.key==='Pan').length,a.bays);
  if(!a.bays)assert.ok(!pieces.some(p=>p.key==='Tube'));
  if(a.bays)assert.ok(a.fans*105>=a.air&&a.waterPath.length>1);
  for(const layer of layers){
   const v=climateScene(layer,st,r,systems[1],st.peakAt,false,'branch',options);
   assert.equal(v.fit?.id,a.id);
   v.group.updateMatrixWorld(true);
   v.animate?.(1000);
   let count=0;
   v.group.traverse(o=>{if(o.isMesh){count++;assert.ok(o.matrixWorld.elements.every(Number.isFinite));}});
   assert.ok(count,r.id+' '+layer);v.dispose();
  }
 }
 writeFileSync('tmp/services/'+name+'-fitted.json',JSON.stringify(Object.values(plan).map(a=>({...a,parts:parts(a),lines:runs(a)}))));
 console.log(name,st.rooms.length,'zones',gallery.air.toFixed(1),'gallery m³/h');
}
