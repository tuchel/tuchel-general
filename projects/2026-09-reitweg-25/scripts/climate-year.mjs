// Use demandlib 0.2.2's TRY2010_13_Jahr.dat. See notes/climate.md.
import {build} from 'esbuild';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

await build({entryPoints:['lib/house-model/climate.ts'],outfile:'tmp/year.mjs',bundle:true,platform:'node',format:'esm'});
const {study,systems,terminal,plant,calculate,weather,designWeek,heatLoss,comfort,backupDuty,winterReserve}=await import('../tmp/year.mjs');
const raw=await readFile(process.argv[2]);
assert.equal(createHash('sha256').update(raw).digest('hex'),'9338d6eed3eab91481ba49ddc6110ee43421bcc26897ca5e7a86c7947c95e833');
const year=raw.toString().split('***')[1].trim().split('\n').map((row,i)=>{
 const fields=row.trim().split(/\s+/).map(Number);
 assert.equal(fields[4],i%24+1);
 return weather(1+Math.floor(i/24),i%24,fields[8],fields[10]/1000,fields[13],fields[14],0);
});
assert.equal(year.length,8760);
const sum=xs=>xs.reduce((a,b)=>a+b,0);
const hotWater=6*45*35*1.163*365*1.2/1000; // kWh heat per year, includes 20% storage and distribution
const results=[];
const winter=process.argv.includes('--winter');
for(const [name,c,shade,leak] of [
 ['Existing',{},true,false],['Oak Corner',{kitchen:true,oakCorner:true},true,false],
 ['Oak + glazing',{kitchen:true,oakCorner:true,masterWindows:true,east:true,skylights:true,nookWindow:true},true,false],
 ['Glass roof',{kitchen:true},true,false],['No screens',{},false,false],['High loss',{},true,true],
 ['High loss + Oak',{kitchen:true,oakCorner:true},true,true]
]){
 if(!winter&&name==='High loss + Oak')continue;
 if(winter&&(!shade||name==='Glass roof'))continue;
 for(const eco of winter?[false]:[false,true]){
  const st=study(c,eco,shade,leak);
  const spaceKW=year.map(()=>0);
  const rooms=st.rooms.map(r=>{
   const annual=calculate(r,year.slice(-168).concat(year),eco,shade,leak,0,true).slice(168);
   if(winter)annual.forEach((h,i)=>spaceKW[i]+=h.heating/1000);
   const flows=systems.map(s=>Math.max(...r.hours.map(h=>terminal(r,h,s).flow)));
   return {id:r.id,name:r.name,area:r.area,glass:r.glazing,heat:r.heat,cool:r.peak,flows,
    annualHeat:sum(annual.map(h=>h.heating))/1000,annualCool:sum(annual.map(h=>h.total))/1000,
    dry:sum(annual.map(h=>h.latent))/1000,nightAir:Math.max(...r.hours.filter(h=>h.hour>=22||h.hour<7).map(h=>terminal(r,h,systems[0]).flow))};
  });
  const heat=sum(rooms.map(r=>r.annualHeat)),cool=sum(rooms.map(r=>r.annualCool));
  if(winter){
   assert.ok(Math.abs(sum(spaceKW)-heat)<1e-6);
   const trials=[14,16,18,20,22,24,26,28,30].map(outputKW=>{
    const duty=backupDuty(spaceKW,outputKW);
    const {design,cold}=winterReserve(st,outputKW);
    assert.ok(duty.kWh>=0&&duty.kWh<=heat);
    return {outputKW,...duty,designGapKW:design/1000,coldGapKW:cold/1000};
   });
   results.push({name,heat,cool,hotWater,heatLoadKW:st.heat/1000,coolingPeakKW:st.peak/1000,
    coldLoadKW:winterReserve(st,0).cold/1000,trials,spaceKW});
   continue;
  }
  const options=systems.map(s=>{
   const source=s.source==='ground';
   const electric=cool/s.seer+(s.spf?heat/s.spf+hotWater/(source?3.2:2.6):0);
   const gas=s.spf?0:(heat+hotWater)/.90;
   const cost=electric*.35+gas*.12+(s.spf?0:240);
   return {id:s.id,name:s.name,...plant(st,s),electric,gas,cost};
  });
  const design=(seq)=>Math.max(...seq.map((_,i)=>sum(st.rooms.map(r=>r.hours[i].total))));
  assert.equal(design(designWeek),st.peak);
  // Compare equipment curves against simultaneous sensible and latent duty,
  // including the evening pull-down. No oversizing factor or unmet-hours claim.
  const hourly=designWeek.map((w,i)=>{
   const sensible=sum(st.rooms.map(z=>z.hours[i].sensible));
   const drying=sum(st.rooms.map(z=>z.hours[i].latent));
   assert.ok(Math.abs(st.hours[i]-sensible-drying)<1e-6);
   return {day:Math.floor(i/24)+1,hour:w.hour,outdoor:w.temp,target:comfort(w.hour,eco),sensible,drying,total:st.hours[i]};
  });
  results.push({name,eco,rooms,options,hourly,hotWater,heat,cool,latent:sum(rooms.map(r=>r.dry)),peak:st.peak,night:st.night,
   time:st.peakAt%24,heatLoad:st.heat,heatCold:sum(st.rooms.map(z=>heatLoss(z,-18,leak))),
   daytime:st.day,
   dryingAtPeak:sum(st.rooms.map(r=>r.hours[st.peakAt].latent))});
 }
}
console.log(JSON.stringify(results,null,2));
