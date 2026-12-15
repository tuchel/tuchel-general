// Pilates Design Studio: the plan cut, the catalogue, the layout rules and the share link. node scripts/check-house-studio.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/studio.ts','lib/house-model/studio-catalogue.ts','lib/house-model/build-model.ts'],outdir:'tmp/studio-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const S=await import('../tmp/studio-check/studio.mjs');
const C=await import('../tmp/studio-check/studio-catalogue.mjs');
const {buildHouseModel}=await import('../tmp/studio-check/build-model.mjs');

// The model: today's movable pieces sit in one group the studio hides, which no Change switches.
const model=buildHouseModel(false);
const clearable=model.root.getObjectByName('studio-clearable');
assert(clearable?.userData.studioLoose,'movable yoga and wellness furniture is grouped for the studio');
for(const n of ['yoga-mat','pilates-reformer','reformer-yoga-mat','wellness-lounge'])assert(clearable.getObjectByName(n),n+' is in the studio group');
assert(!clearable.userData.addedBy&&!clearable.userData.replacedBy,'no Change switches the studio group itself');
const ceiling=new T.Box3().setFromObject(model.root.getObjectByName('guest-ground-ceiling'));
assert(Math.abs(ceiling.min.y-.16-C.STUDIO_CEILING)<.01,'ceiling height matches the model ('+(ceiling.min.y-.16).toFixed(2)+')');

// The plan cut is current: regenerate it and compare.
const before=fs.readFileSync('lib/house-model/studio-floor.ts','utf8');
const {execFileSync}=await import('node:child_process');execFileSync(process.execPath,['scripts/build-studio-floor.mjs']);
assert.equal(fs.readFileSync('lib/house-model/studio-floor.ts','utf8'),before,'studio-floor.ts is up to date (run scripts/build-studio-floor.mjs)');
const names=new Set(S.studioPlan.fixed.map(f=>f.name));
for(const n of ['Stair','Sauna','Fireplace','Shower','WC'])assert(names.has(n),'plan shows the '+n);
assert(S.studioPlan.walls.length>=12,'plan has the walls');

// The catalogue: real products with sizes, a page and a shop.
assert(C.products.length>=15,'catalogue has products');
const ids=new Set();
for(const p of C.products){
 assert(!ids.has(p.id),'unique id '+p.id);ids.add(p.id);
 assert(S.kinds[p.kind]&&p.kind!=='custom',p.id+' has a kind');
 assert(p.size.every(v=>v>0&&v<3),p.id+' has a size');
 assert(p.vendors.length&&p.vendors.every(v=>C.vendors[v]),p.id+' is sold by a listed shop');
 assert(p.url===''||p.url.startsWith('https://'),p.id+' links over https');
 assert(!/€|eur|price|preis/i.test(p.note),p.id+' names no price');
}
for(const k of Object.keys(S.kinds))if(k!=='custom')assert(C.products.some(p=>p.kind===k),'something to buy for '+k);
assert(S.headroom({id:'a',product:'ys-cadillac',x:0,z:0,turn:0}).ok,'the Cadillac fits under the ceiling');
assert(S.headroom({id:'a',product:'mer-spx-max',x:0,z:0,turn:0}).ok,'standing work on the SPX Max fits');

// Layout rules.
const start=S.startingLayout();
assert.equal(S.clashes(start).hit.size,0,'the starting reformer and mat clash with nothing');
const sauna={id:'s',product:'bb-allegro2',x:-22.8,z:19.2,turn:0};
assert(S.clashes([sauna]).hit.has('s'),'a reformer in the sauna clashes');
const pair=[{id:'a',product:'bb-allegro2',x:-20.5,z:11,turn:0},{id:'b',product:'bb-allegro2',x:-20.1,z:11,turn:0}];
assert.equal(S.clashes(pair).hit.size,2,'overlapping reformers both clash');
const mirror=S.toWall({id:'m',product:'studio-mirror',x:-19.5,z:20.3,turn:0});
assert(mirror.turn===180&&mirror.z>20.3,'a mirror near the south wall turns its back to it ('+mirror.turn+', '+mirror.z.toFixed(2)+')');
const spot=S.freeSpot('ys-cadillac',start);
assert.equal(S.clashes([...start,spot]).hit.size,0,'a new piece lands clear of the rest');
const shop=S.basket([...start,...start.map(i=>({...i,id:i.id+'2'})),{id:'c',product:'custom',x:-20,z:16,turn:0,custom:{name:'Bench',w:1.2,l:.4,h:.45}}]);
assert.equal(shop.flatMap(s=>s.lines).find(l=>l.product.id==='bb-allegro2').count,2,'the shopping list counts duplicates');
assert(!shop.some(s=>s.lines.some(l=>l.product.id==='custom')),'own pieces are not shopping-list lines');

// Share link: the layout survives the round trip, and junk is rejected.
const layout=[...start,{id:'c',product:'custom',x:-20,z:16,turn:90,custom:{name:'Bänkchen',w:1.2,l:.4,h:.45}}];
const back=S.decodeLayout(S.encodeLayout('Bianca’s studio',layout));
assert.equal(back.name,'Bianca’s studio');
assert.deepEqual(back.items.map(({id,...i})=>i),layout.map(({id,...i})=>i),'share link round trip');
assert.equal(S.decodeLayout('not-a-layout'),undefined,'a broken link opens nothing');
assert.equal(S.cleanLayout([{product:'nope',x:0,z:0,turn:0}]).length,0,'unknown products are dropped');
console.log('studio checks passed');
