import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
await build({entryPoints:['components/studio/model/model-panels.tsx'],outfile:'tmp/controls.mjs',bundle:true,platform:'node',jsx:'automatic',format:'esm',packages:'external',alias:{'@':process.cwd()}});
const {MorePanel}=await import('../tmp/controls.mjs');
for(const quality of ['model','balanced','detailed','extreme']){
 for(const on of [true,false]){
  const extreme=quality==='extreme',html=renderToStaticMarkup(createElement(MorePanel,{quality,computer:true,capture:{},neighbors:on,sims:on,smooth:on,clouds:extreme?on:undefined,onSmooth:extreme?()=>{}:undefined}));
  const buttons=html.match(/<button\b.*?<\/button>/g);
  for(const label of ['Neighbors','Sims Mode','Clouds','Smooth motion']){
   const toggle=buttons.find(b=>b.includes('>'+label+'<'));
   if(!extreme&&['Clouds','Smooth motion'].includes(label))assert(!toggle);
   else assert(toggle?.includes('aria-pressed="'+on+'"'),quality+' '+label);
  }
  assert(buttons.some(b=>b.includes('1 MB</button>'))&&html.includes('Save image'));
 }
}
console.log('Passed: server-rendered More controls, preset availability, pressed states and 1 MB export.');
