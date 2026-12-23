import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
await build({entryPoints:['components/studio/model/model-panels.tsx'],outfile:'tmp/controls.mjs',bundle:true,platform:'node',jsx:'automatic',format:'esm',packages:'external',alias:{'@':process.cwd()}});
const {MorePanel}=await import('../tmp/controls.mjs');
for(const quality of ['model','balanced','detailed','extreme']){
 for(const on of [true,false]){
  const extreme=quality==='extreme',html=renderToStaticMarkup(createElement(MorePanel,{quality,computer:true,air:{},sims:on,map:on,smooth:on,onSmooth:extreme?()=>{}:undefined}));
  const buttons=html.match(/<button\b.*?<\/button>/g);
  for(const label of ['People','Map','Smooth motion']){
   const toggle=buttons.find(b=>b.includes('>'+label));
   if(!extreme&&label==='Smooth motion')assert(!toggle);
   else assert(toggle?.includes('aria-checked="'+on+'"'),quality+' '+label);
  }
  assert(!html.includes('Neighbors'),'the neighbors’ houses are always there');
  assert(buttons.some(b=>b.includes('1 MB</button>'))&&html.includes('Save picture'));
 }
}
// Light: the weather that is on, and only the kinds this quality draws. Plans: one row a plan, "Show" beside those that are on.
const {LightPanel,RoomsPanel}=await import('../tmp/controls.mjs'),light=(weather,offered)=>renderToStaticMarkup(createElement(LightPanel,{day:253,minutes:1050,onChange(){},weather,offered,onWeather(){},scene:'manual',onScene(){}}));
for(const weather of ['clear','clouds','rain','snow','live'])assert.equal(light(weather,['clear','clouds','rain','snow','live']).split('aria-label="Weather"')[1].match(/aria-pressed="true"/g).length>=1,true,weather);
assert(!light('clear',['clear','rain']).includes('Clouds')&&!light(undefined,[]).includes('Weather'));assert(light('clear',['clear']).includes('value="2026-09-10"')||/value="\d{4}-09-10"/.test(light('clear',['clear'])),'the exact day');
assert(!light('clear',['clear']).includes('Fireplace'),'the fire is lit at the hearth (viewer.ts, touchAt), not in the panel');
// Four marks stand on the hours' band and four on the year's; the one the slider is at shows as on.
{const at=(day,minutes)=>renderToStaticMarkup(createElement(LightPanel,{day,minutes,onChange(){},weather:'clear',offered:['clear'],onWeather(){},scene:'manual',onScene(){}})),bands=html=>html.split('model-band ').slice(1).map(b=>b.split('model-tiles')[0].match(/<button\b.*?<\/button>/g)),on=b=>b.filter(x=>x.includes('aria-pressed="true"')).map(x=>x.match(/aria-label="(\w+)/)[1]);
 const [hours,year]=bands(at(253,1050));assert.deepEqual([...hours,...year].map(x=>x.match(/aria-label="(\w+)/)[1]),['Morning','Midday','Golden','Dusk','Spring','Summer','Autumn','Winter']);assert.deepEqual([on(hours),on(year)],[[],[]]);
 assert.deepEqual(bands(at(15,1037)).map(on),[['Dusk'],['Winter']]);}
for(const level of ['exterior','ground','upper','basement']){const html=renderToStaticMarkup(createElement(RoomsPanel,{level,view:null,onView(){},onLevel(){}}));assert.equal(html.match(/role="tab"/g).length,4);assert(level==='basement'?html.includes('Wine cellar'):html.includes('view-map-marker'));}
await build({entryPoints:['components/studio/model/renovation-controls.tsx'],outfile:'tmp/plans.mjs',bundle:true,platform:'node',jsx:'automatic',format:'esm',packages:'external',alias:{'@':process.cwd()}});
const plans=await import('../tmp/plans.mjs'),{changeMenu,renovationState,rowToggled}=await import('../lib/house-model/renovation-data.ts').catch(async()=>{await build({entryPoints:['lib/house-model/renovation-data.ts'],outfile:'tmp/plans-data.mjs',bundle:true,platform:'node',format:'esm',alias:{'@':process.cwd()}});return import('../tmp/plans-data.mjs');});
const rows=changeMenu.flatMap(p=>p.rows),off=renovationState(),list=value=>renderToStaticMarkup(createElement(plans.default,{value,ready:true,onChange(){},onHighlight(){},onCompare(){}}));
assert.equal(list(off).match(/class="plan-row"/g).length,rows.length);assert(!list(off).includes('plan-look')&&!list(off).includes('plan-count'),'no count with no plan on');
const garden={...off,oakCorner:true,kitchen:true},gable={...off,masterWindows:true};assert.equal(list(garden).match(/plan-look/g).length,1);
// A plan's versions stand under it in the list while it is on, and nowhere else; so do its Highlight button and Compare.
for(const label of ['Full Gable','Aligned Mullions','Hold to compare','Turn all off'])assert(list(gable).includes(label)&&!list(off).includes(label),label);
// The one Winter Garden offered has no versions to choose from; its doors open on a tap in the model, not from here.
assert(!list(garden).includes('Doors open')&&!list(garden).includes('Winter Garden version'));
{const on=renderToStaticMarkup(createElement(plans.default,{value:rowToggled(off,rows[0]),highlight:'oakCorner',ready:true,onChange(){},onHighlight(){},onCompare(){}}));
 assert(/plan-look" aria-pressed="true"/.test(on),'the highlighted plan shows as such');}
// Every plan is a button with a picture, as in Light.
assert.equal(list(off).match(/class="plan-row"><button[^>]*><svg/g).length,rows.length,'a picture on each plan');
// Only the Highlight button moves the view, and the way out of a cutaway is always on screen.
{const page=fs.readFileSync('components/studio/model/house-model.tsx','utf8');
 assert(page.includes('<RenovationControls value={changes} onChange={setChanges} highlight={highlight?.id}'),'switching a plan leaves the view alone');
 assert(/ready&&!busy&&\(highlight\|\|level!=='exterior'\)&&<button className="model-leave"/.test(page),'a button out of every cutaway');}
// No panel spends a row on its own title; the close button shares the first row of controls.
{const page=fs.readFileSync('components/studio/model/house-model.tsx','utf8'),close=createElement('button',{'aria-label':'Close'});
 assert(!page.includes('<header><h2>{panelTitles'));
 for(const html of [renderToStaticMarkup(createElement(RoomsPanel,{level:'exterior',view:null,onView(){},onLevel(){},close})),renderToStaticMarkup(createElement(MorePanel,{quality:'balanced',computer:true,air:{},close})),
  renderToStaticMarkup(createElement(LightPanel,{day:253,minutes:1050,onChange(){},offered:[],scene:'manual',close})),renderToStaticMarkup(createElement(plans.default,{value:gable,ready:true,onChange(){},onHighlight(){},onCompare(){},close}))])
  assert(/<div class="model-head[^"]*">(?:(?!<\/div>(?:<div|<section)).)*<button aria-label="Close">/.test(html),'close button in the first row');}
console.log('Passed: menu, Rooms, Plans and Light rendered: offered only where they work, showing what is on, with a 1 MB picture.');
