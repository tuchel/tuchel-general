import assert from 'node:assert/strict';
import fs from 'node:fs';
import {join} from 'node:path';
import {build} from 'vite';

// The public site: every file the portal asks for, and of the photographs of the house only those the About page lists.
const out='tmp/published';
await build({configFile:'vite.pages.config.ts',logLevel:'error',build:{outDir:out,emptyOutDir:true}});
const {photoChecks}=await (async()=>{const {build:bundle}=await import('esbuild');await bundle({entryPoints:['lib/house-model/site-data.ts'],outfile:'tmp/site-data.mjs',bundle:true,platform:'node',format:'esm'});return import('../tmp/site-data.mjs');})();
const files=fs.readdirSync(out,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).map(f=>join(f.parentPath,f.name).slice(out.length+1)),published=new Set(files);
const house=JSON.parse(fs.readFileSync('lib/photos.json','utf8')).map(p=>p.src.slice(1));
assert.deepEqual(house.filter(f=>published.has(f)).sort(),photoChecks.map(p=>'assets/'+p.file).sort(),'house photographs on the site');
const code=files.filter(f=>/\.(js|css|html)$/.test(f)).map(f=>fs.readFileSync(join(out,f),'utf8')).join('\n');
const named=new Set([...code.matchAll(/\/tuchel-general\/reitweg-25\/([\w./-]+\.\w+)/g)].map(m=>m[1]));
for(const f of named)assert(published.has(f),`${f} is asked for but not published`);
for(const f of ['favicon.svg','assets/ground-floor.png','assets/upper-floor.png','assets/grounds.png'])assert(published.has(f),`${f} is published`);
const all=dir=>fs.readdirSync(dir,{recursive:true,withFileTypes:true}).filter(f=>f.isFile()).length;
for(const dir of ['materials','models','oidn','inspection'])assert.equal(all(`${out}/assets/${dir}`),all(`public/assets/${dir}`),`${dir} is whole`);
const size=files.reduce((sum,f)=>sum+fs.statSync(join(out,f)).size,0)/1e6;
assert(size<60,`the site is ${size.toFixed(1)} MB`);
console.log(`Passed: ${files.length} files, ${size.toFixed(1)} MB; ${named.size} addresses in the code all answer; ${photoChecks.length} of ${house.length} house photographs, those on the About page.`);
