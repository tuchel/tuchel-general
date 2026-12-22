import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
// The page's own script (index.html), run against a stand-in for the browser: a page whose files are gone is loaded
// again only when the site has a newer one, so it can neither loop nor interrupt a view that is up to date.
const html=fs.readFileSync('index.html','utf8'),script=/<script>([\s\S]*?)<\/script>/.exec(html)?.[1];
assert(script&&html.indexOf('<script>')<html.indexOf('type="module"'),'it stands before the scripts it watches');
class HTMLScriptElement{} class HTMLLinkElement{} class HTMLImageElement{}
const open=(answer)=>{
 const heard={},seen={reloads:0,asked:[]};
 vm.runInNewContext(script,{HTMLScriptElement,HTMLLinkElement,addEventListener:(type,f,capture)=>{heard[type]=f;if(type==='error')assert.equal(capture,true,'a file that fails to load is heard only on the way down');},
  document:{querySelector:()=>({getAttribute:()=>'/assets/index-old.js'})},location:{href:'https://site/?quality=model',reload:()=>{seen.reloads++;}},
  fetch:async(url,options)=>{seen.asked.push([url,options.cache]);return answer();}});
 return {seen,fails:async(type,target)=>{heard[type]({target});await new Promise(r=>setTimeout(r));}};
};
const page=name=>async()=>({ok:true,text:async()=>`<script type="module" src="/assets/${name}.js">`});
{const p=open(page('index-new'));await p.fails('error',new HTMLScriptElement());await p.fails('vite:preloadError');
 assert.equal(p.seen.reloads,1,'a newer page is loaded, once');assert.deepEqual(p.seen.asked,[['https://site/?quality=model','reload']],'past the copy the browser kept');}
{const p=open(page('index-new'));await p.fails('vite:preloadError');assert.equal(p.seen.reloads,1,'a part of the page that loads later counts too');}
{const p=open(page('index-old'));await p.fails('vite:preloadError');await p.fails('vite:preloadError');assert.equal(p.seen.reloads,0,'the same page is left alone');}
{const p=open(page('index-new'));await p.fails('error',new HTMLImageElement());assert.equal(p.seen.asked.length,0,'so is one with a missing picture');}
for(const answer of [async()=>{throw new TypeError('offline');},async()=>({ok:false,text:async()=>''})]){const p=open(answer);await p.fails('vite:preloadError');assert.equal(p.seen.reloads,0,'and one without a connection');}
console.log('Passed: a page from before an update is loaded again once, and only where the site has a newer one.');
