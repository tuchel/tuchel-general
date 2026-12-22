import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
await build({entryPoints:['components/studio/model/model-panels.tsx'],outfile:'tmp/controls.mjs',bundle:true,platform:'node',jsx:'automatic',format:'esm',packages:'external',alias:{'@':process.cwd()}});
const {MorePanel}=await import('../tmp/controls.mjs');
for(const quality of ['model','balanced','detailed','extreme']){
 for(const on of [true,false]){
  const extreme=quality==='extreme',html=renderToStaticMarkup(createElement(MorePanel,{quality,computer:true,air:{},neighbors:on,sims:on,map:on,smooth:on,onSmooth:extreme?()=>{}:undefined}));
  const buttons=html.match(/<button\b.*?<\/button>/g);
  for(const label of ['Northern neighbors’ houses','People','Map','Smooth motion']){
   const toggle=buttons.find(b=>b.includes('>'+label));
   if(!extreme&&label==='Smooth motion')assert(!toggle);
   else assert(toggle?.includes('aria-checked="'+on+'"'),quality+' '+label);
  }
  assert(buttons.some(b=>b.includes('1 MB</button>'))&&html.includes('Save picture'));
 }
}
// Light: the weather that is on, and only the kinds this quality draws. Plans: one row a plan, "Show" beside those that are on.
const {LightPanel,RoomsPanel}=await import('../tmp/controls.mjs'),light=(weather,offered)=>renderToStaticMarkup(createElement(LightPanel,{day:253,minutes:1050,onChange(){},weather,offered,onWeather(){},scene:'manual',onScene(){},fire:false,onFire(){}}));
for(const weather of ['clear','clouds','rain','snow','live'])assert.equal(light(weather,['clear','clouds','rain','snow','live']).split('aria-label="Weather"')[1].match(/aria-pressed="true"/g).length>=1,true,weather);
assert(!light('clear',['clear','rain']).includes('Clouds')&&!light(undefined,[]).includes('Weather'));assert(light('clear',['clear']).includes('value="2026-09-10"')||/value="\d{4}-09-10"/.test(light('clear',['clear'])),'the exact day');
// Four marks stand on the hours' band and four on the year's; the one the slider is at shows as on.
{const at=(day,minutes)=>renderToStaticMarkup(createElement(LightPanel,{day,minutes,onChange(){},weather:'clear',offered:['clear'],onWeather(){},scene:'manual',onScene(){},fire:false,onFire(){}})),bands=html=>html.split('model-band ').slice(1).map(b=>b.split('model-label')[0].match(/<button\b.*?<\/button>/g)),on=b=>b.filter(x=>x.includes('aria-pressed="true"')).map(x=>x.match(/aria-label="(\w+)/)[1]);
 const [hours,year]=bands(at(253,1050));assert.deepEqual([...hours,...year].map(x=>x.match(/aria-label="(\w+)/)[1]),['Morning','Midday','Golden','Dusk','Spring','Summer','Autumn','Winter']);assert.deepEqual([on(hours),on(year)],[[],[]]);
 assert.deepEqual(bands(at(15,1037)).map(on),[['Dusk'],['Winter']]);}
for(const level of ['exterior','ground','upper','basement']){const html=renderToStaticMarkup(createElement(RoomsPanel,{level,view:null,onView(){},onLevel(){}}));assert.equal(html.match(/role="tab"/g).length,4);assert(level==='basement'?html.includes('Wine cellar'):html.includes('view-map-marker'));}
await build({entryPoints:['components/studio/model/renovation-controls.tsx'],outfile:'tmp/plans.mjs',bundle:true,platform:'node',jsx:'automatic',format:'esm',packages:'external',alias:{'@':process.cwd()}});
const plans=await import('../tmp/plans.mjs'),{changeMenu,renovationState}=await import('../lib/house-model/renovation-data.ts').catch(async()=>{await build({entryPoints:['lib/house-model/renovation-data.ts'],outfile:'tmp/plans-data.mjs',bundle:true,platform:'node',format:'esm',alias:{'@':process.cwd()}});return import('../tmp/plans-data.mjs');});
const rows=changeMenu.flatMap(p=>p.rows),off=renovationState(),list=value=>renderToStaticMarkup(createElement(plans.default,{value,ready:true,onChange(){},onFocus(){}}));
assert.equal(list(off).match(/class="plan-row"/g).length,rows.length);assert(!list(off).includes('plan-look')&&!list(off).includes('plan-count'),'no count with no plan on');
const garden={...off,wideGlass:true,kitchen:true};assert.equal(list(garden).match(/plan-look/g).length,1);
const strip=renderToStaticMarkup(createElement(plans.PlanStrip,{id:'wideGlass',value:garden,onChange(){},onCompare(){},onClose(){}}));for(const label of ['Large Panes','As Permitted','Oak Corner','Hold to compare','Turn off'])assert(strip.includes(label),label);
assert.equal(renderToStaticMarkup(createElement(plans.PlanStrip,{id:'wideGlass',value:off,onChange(){},onCompare(){},onClose(){}})),'','no strip for a plan that is off');
console.log('Passed: menu, Rooms, Plans and Light rendered: offered only where they work, showing what is on, with a 1 MB picture.');
