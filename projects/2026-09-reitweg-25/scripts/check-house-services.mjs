import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('tmp/services',{recursive:true});
await build({entryPoints:['lib/house-model/services.ts','lib/house-model/climate.ts','lib/house-model/cassette.ts'],outdir:'tmp/services',bundle:true,platform:'node',format:'esm',packages:'external',outExtension:{'.js':'.mjs'}});
const {network}=await import('../tmp/services/services.mjs');
const {cassette}=await import('../tmp/services/cassette.mjs');
const {study}=await import('../tmp/services/climate.mjs');
for(const [name,changes] of Object.entries({base:{},oak:{kitchen:true,oakCorner:true},glass:{kitchen:true},expanded:{kitchen:true,oakCorner:true,masterWindows:true,east:true,skylights:true,nookWindow:true,guestSuite:true}})){
 const st=study(changes),net=network(st);
 assert.equal(net.units.length,st.rooms.length);
 assert.equal(net.pipes[0].flow,net.peakFlow);
 assert.ok(net.peakFlow*5.815>=st.peak);
 assert.equal(net.head,Math.max(...net.units.map(u=>u.head)));
 assert.ok(net.chases.every(c=>c.h>0&&c.d>.23&&c.w>.22));
 if(name==='oak'){
  assert.equal(net.pipes.length,143);
  assert.equal(net.chases.length,17);
  assert.equal(net.pipes[0].outside,54);
  assert.equal(net.units.find(u=>u.id==='winter').width,2.5);
  assert.ok(Math.abs(net.peakFlow-3672.92)<.1);
 }
 for(const p of net.pipes.filter(p=>p.side!=='D')){
  const flows=st.hours.map((_,h)=>net.units.filter(u=>p.users.includes(u.id)).reduce((a,u)=>a+u.hourly[h],0));
  assert.ok(Math.abs(p.flow-Math.max(...flows))<1e-6);
  assert.ok(p.loss>=p.length*p.gradient);
 }
 assert.equal(new Set(net.pipes.map(p=>p.id)).size,net.pipes.length);
 for(const u of net.units){
  assert.ok(u.air>0&&u.water>0&&u.coil>=st.rooms.find(r=>r.id===u.id).peak-.01);
  assert.ok(u.air<=u.fans*105+.01);
  assert.ok(u.head>0&&u.coilLoss<=25000&&u.tubeVelocity<=1.1);
  const bill=cassette(u,net.pipes);
  for(const b of bill){
   assert.ok(b.center.every(Number.isFinite)&&b.size.every(v=>Number.isFinite(v)&&v>0));
   if(b.key==='Filter')assert.ok(b.size[0]<=510);
  }
  assert.equal(bill.filter(b=>b.key==='Hub').length,u.fans);
  assert.equal(bill.filter(b=>b.key==='Tube').length,40);
  assert.equal(bill.filter(b=>b.key==='Bend'||b.key==='Cross bend').length,40-u.circuits);
  for(const side of ['S','R','D']){
   const route=net.pipes.filter(p=>p.side===side&&p.users.includes(u.id));
   assert.ok(route.length,u.id+side);
   const end=p=>p.join(',');
   const open=new Set(route.map(p=>end(p.path[0])));
   assert.equal(open.size,route.length);
   for(const p of route)open.delete(end(p.path.at(-1)));
   assert.equal(open.size,1,'one connected start per path '+u.id+side);
   let point=[...open][0];
   const visited=new Set();
   while(route.some(p=>end(p.path[0])===point)){
    assert.ok(!visited.has(point));visited.add(point);
    point=end(route.find(p=>end(p.path[0])===point).path.at(-1));
   }
   assert.equal(visited.size,route.length);
   for(const p of route){
    assert.ok(p.length>0&&p.outside>p.bore&&p.flow>0);
    if(side!=='D')assert.ok(p.velocity<=1.21&&p.gradient<=200.01);
    else for(let i=1;i<p.path.length;i++){
      const [x,y,z]=p.path[i-1],[a,b,c]=p.path[i];
      assert.ok(y-b>=.01*Math.hypot(a-x,c-z)-1e-7,p.id);
    }
   }
  }
 }
 writeFileSync('tmp/services/'+name+'.json',JSON.stringify({...net,roomPeak:st.peak,units:net.units.map(u=>({...u,roomPeak:st.rooms.find(r=>r.id===u.id).peak,bill:cassette(u,net.pipes)}))}));
 console.log(name,net.units.length,net.pipes.length);
}

// Optional UI scenarios recompute demands. Geometry still needs a fresh
// coordination run when the user changes a boundary condition.
for(const warm of [true,false])for(const shade of [true,false])for(const leaky of [true,false]){
 const st=study({kitchen:true},warm,shade,leaky,{west:2,hobby:-2,winter:-2});
 const net=network(st);
 assert.ok(net.units.every(u=>u.hourly.length===168&&Number.isFinite(u.head)&&u.water>0));
 assert.ok(net.pipes.every(p=>Number.isFinite(p.loss)));
}
