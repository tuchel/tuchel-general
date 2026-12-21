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
// The middle wall between the yoga and wellness rooms sits alone in a group the studio can hide, and its skirting with it.
const middle=model.root.getObjectByName('guest-middle-wall');
assert(middle?.userData.studioWall&&middle.children.length===1,'the middle wall is in its own group');
assert.equal(middle.userData.replacedBy,'guestOpen','the Open Yoga & Wellness Rooms change takes the wall out too');
assert(model.root.getObjectByName('wellness-fireplace').userData.studioWall,'the fireplace against it opens with it');
const post=model.root.getObjectByName('guest-middle-post');
{const real=buildHouseModel(true),trim=real.root.getObjectByName('guest-middle-wall-skirting');
 assert(trim?.userData.studioWall&&trim.isGroup&&trim.children.length===1,'the middle wall\'s skirting sits in a tagged group, so it hides with the wall');}
assert(post?.userData.studioPost&&post.children.length===1,'a single post, in its own group, for the open wall');
const ceiling=new T.Box3().setFromObject(model.root.getObjectByName('guest-ground-ceiling'));
assert(Math.abs(ceiling.min.y-.16-C.STUDIO_CEILING)<.01,'ceiling height matches the model ('+(ceiling.min.y-.16).toFixed(2)+')');

// The plan cut is current: regenerate it and compare.
const before=fs.readFileSync('lib/house-model/studio-floor.ts','utf8');
const {execFileSync}=await import('node:child_process');execFileSync(process.execPath,['scripts/build-studio-floor.mjs']);
assert.equal(fs.readFileSync('lib/house-model/studio-floor.ts','utf8'),before,'studio-floor.ts is up to date (run scripts/build-studio-floor.mjs)');
const names=new Set(S.studioPlan.fixed.map(f=>f.name));
for(const n of ['Stair','Sauna','Shower','WC'])assert(names.has(n),'plan shows the '+n);
assert(S.studioPlan.walls.length>=12,'plan has the walls');
assert.deepEqual([...new Set(S.studioPlan.opening.map(o=>o.name))],['Fireplace','Middle wall'],'plan has the middle wall and its fireplace on their own');
assert(!names.has('Fireplace'),'the fireplace comes out with the wall');
{const w=S.studioPlan.opening.find(o=>o.name==='Middle wall').poly,xs=w.map(p=>p[0]),zs=w.map(p=>p[1]);
 assert(Math.min(...xs)>-20.4&&Math.max(...xs)<-17.4&&Math.min(...zs)>13.2&&Math.max(...zs)<13.7,'the middle wall runs between the yoga and wellness rooms');}

// The catalogue: real products with sizes, a page and a shop.
assert(C.products.length>=15,'catalogue has products');
const ids=new Set();
for(const p of C.products){
 assert(!ids.has(p.id),'unique id '+p.id);ids.add(p.id);
 assert(S.kinds[p.kind]&&p.kind!=='custom',p.id+' has a kind');
 assert(p.size.every(v=>v>0&&v<3),p.id+' has a size');
 assert(p.vendors.length&&p.vendors.every(v=>C.vendors[v]),p.id+' is sold by a listed shop');
 assert(p.url===''||p.url.startsWith('https://'),p.id+' links over https');
 assert(!/€|eur|price|preis/i.test(p.note+JSON.stringify(p.facts??{})),p.id+' names no price');
 for(const l of p.links??[])assert(l.url.startsWith('https://')&&l.label&&['specs','guide','video'].includes(l.type),p.id+' link '+l.label);
 for(const [v,url] of Object.entries(p.shop??{}))assert(p.vendors.includes(v)&&url.startsWith('https://'),p.id+' shop page at '+v);
 for(const k of Object.keys(p.facts??{}))assert(C.facts.some(([f])=>f===k),p.id+' fact '+k+' has a row');
}
for(const c of C.comparisons)assert(C.products.filter(p=>c.kinds.includes(p.kind)).length>=2,'comparison '+c.id+' has two or more products');
for(const p of C.products)if(S.kinds[p.kind].group==='Machines')assert(C.comparisonOf(p.kind)&&Object.keys(p.facts??{}).length>=3,p.id+' has a comparison page and facts');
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
// Across the middle wall: a reformer straddling it clashes only while the wall is up.
assert.equal(S.studioPlan.post.length,1,'the plan has the post');
{const [px,pz]=S.studioPlan.post[0].reduce((a,p)=>[a[0]+p[0]/S.studioPlan.post[0].length,a[1]+p[1]/S.studioPlan.post[0].length],[0,0]);
 assert(px>-19.1&&px<-18.7&&Math.abs(pz-13.45)<.1,'the post stands in the middle of the old wall ('+px.toFixed(2)+', '+pz.toFixed(2)+')');
 assert(S.clashes([{id:'p',product:'bb-exo',x:px,z:pz,turn:0}],true).hit.has('p'),'a chair on the post clashes');}
const across={id:'x',product:'bb-allegro2',x:-17.95+(-.4),z:13.45,turn:0};
assert(S.clashes([across]).hit.has('x'),'a reformer through the middle wall clashes');
assert(!S.clashes([across],true).hit.has('x'),'with the wall open it fits');
const shop=S.basket([...start,...start.map(i=>({...i,id:i.id+'2'})),{id:'c',product:'custom',x:-20,z:16,turn:0,custom:{name:'Bench',w:1.2,l:.4,h:.45}}]);
assert.equal(shop.flatMap(s=>s.lines).find(l=>l.product.id==='bb-allegro2').count,2,'the shopping list counts duplicates');
assert(!shop.some(s=>s.lines.some(l=>l.product.id==='custom')),'own pieces are not shopping-list lines');

// Share link: the layout survives the round trip, and junk is rejected.
const layout=[...start,{id:'c',product:'custom',x:-20,z:16,turn:90,custom:{name:'Bänkchen',w:1.2,l:.4,h:.45}}];
const back=S.decodeLayout(S.encodeLayout('Bianca’s studio',layout));
assert.equal(back.name,'Bianca’s studio');
assert.deepEqual(back.items.map(({id,...i})=>i),layout.map(({id,...i})=>i),'share link round trip');
assert.equal(back.open,false,'a plain link keeps the wall');
assert.equal(S.decodeLayout(S.encodeLayout('Open plan',layout,true)).open,true,'a link carries the open wall');
assert.equal(S.decodeLayout('not-a-layout'),undefined,'a broken link opens nothing');
assert.equal(S.cleanLayout([{product:'nope',x:0,z:0,turn:0}]).length,0,'unknown products are dropped');
console.log('studio checks passed');
