import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/device-tier.ts','lib/house-model/foliage.ts'],outdir:'tmp/leaves-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',loader:{'.json':'json'}});
const {tiers,tierFor}=await import('../tmp/leaves-check/device-tier.mjs'),{LEAF_DETAIL,detailLeaves,foliageMaterials}=await import('../tmp/leaves-check/foliage.mjs');
const viewer=fs.readFileSync('lib/house-model/viewer.ts','utf8'),source=fs.readFileSync('lib/house-model/foliage.ts','utf8');

// Extreme on a computer only.
for(const q of ['detailed','balanced','model'])assert.equal(tiers[q].leafDetail,false,`${q} keeps plain leaves`);
assert.equal(tiers.extreme.leafDetail,true);assert.equal(tierFor('extreme',true,true).leafDetail,false,'not on a phone');
assert(/if\(tier\.leafDetail&&foliage\)detailLeaves\(foliage\);/.test(viewer));
// Only the modelled leaves take it, and only once.
const m=foliageMaterials();detailLeaves(m);detailLeaves(m);
const has=x=>(x.userData.shaderFeatures??[]).filter(f=>f.key==='leaf-detail').length;
assert.equal(has(m.close),1);assert.equal(has(m.edged),1);assert.equal(has(m.solid),0);assert.equal(has(m.leaves),0);assert.equal(has(m.bark),0);
// Where on its blade each of a leaf's five shared vertices lies, read from the vertex's number: no attribute is stored.
// Across (-1 to 1), along (0 at the stalk, 1 at the tip); the three corners of each of the four triangles.
const blades=eval(/const BLADE=(\[\[.*?\]\])/.exec(source)[1]),at=blades.map(b=>[b[0]/.34,b[2]]);
assert.equal(at.length,5);assert(source.includes('BLADE.map((_,k)=>new T.Vector2(BLADE[k][0]/.34,BLADE[k][2]))).element(vertexIndex.toFloat().mod(5).toInt())'));
assert.deepEqual(at.slice(0,3),[[0,0],[-1,.42],[0,.5]],'the first triangle: stalk, left corner, the rib');
assert.deepEqual(at.slice(3),[[0,1],[1,.42]],'shared tip and right corner');
// The rib and veins are paler than the blade, a leaf turns its own two faces to the light, and its upper face has a
// sheen; all of it fades out before a leaf is a few pixels long, so a far crown is as it was.
assert(LEAF_DETAIL.vein>0&&LEAF_DETAIL.vein<.5&&LEAF_DETAIL.face>0&&LEAF_DETAIL.face<=.7&&LEAF_DETAIL.sheen<.78&&LEAF_DETAIL.sheen>=.4);
assert(source.includes('near=float(1).sub(smoothstep(D.fades[0],D.fades[1],px))')&&LEAF_DETAIL.fades[1]<=.5,'gone before a leaf is two pixels long');
assert(source.includes('flat=normalize(cross(dFdx(positionWorld),dFdy(positionWorld)))')&&source.includes('select(dot(flat,round).lessThan(0),flat.negate(),flat)'),'the face is turned to the side the leaf is lit from');
// A leaf's outline: the blade's two side corners are rounded off and its margin toothed, by coverage, never wider than
// the blade that is drawn. The same arithmetic as the shader's.
const blade=v=>v<.42?v/.42:(1-v)/.58,width=v=>Math.min(blade(v),LEAF_DETAIL.shoulder-LEAF_DETAIL.round*(v-.44)**2)-LEAF_DETAIL.tooth*Math.abs((v*LEAF_DETAIL.teeth)%1-.5)*2;
for(let v=0;v<=1;v+=.01)assert(width(v)<=blade(v)+1e-9,'inside the blade');
assert(width(.44)<.85&&width(.44)>.6,'the corners are rounded off');assert(Math.abs(width(.1)-blade(.1))<=LEAF_DETAIL.tooth,'the base keeps its wedge');
assert(source.includes('width=min(blade,off.mul(off).mul(-D.round).add(D.shoulder)).sub(abs(fract(along.mul(D.teeth)).sub(.5)).mul(2*D.tooth))')&&source.includes('if(outline)slots.opacity=(slots.opacity??materialOpacity).mul(mix(1,'));
assert.equal(m.edged.alphaToCoverage,true);assert.equal(m.leaves.alphaToCoverage,true);
// Edges smoothed by coverage keep a graphics card from skipping the leaves hidden behind others, and a crown is many
// leaves deep. So a tree takes the outline only once its leaves are large enough for it to show (LEAF_EDGE); nearer
// than LEAF_CLOSE and short of that it has the veins, faces and sheen on leaves drawn solid; farther, the plain leaves.
assert.equal(m.solid.alphaToCoverage,false);assert.equal(m.close.alphaToCoverage,false);assert.equal(m.close.userData.detailed,true);
const {LEAF_CLOSE,LEAF_EDGE}=await import('../tmp/leaves-check/foliage.mjs');
assert(Math.abs(LEAF_CLOSE-1/LEAF_DETAIL.fades[1])<1e-9,'from where the detail starts to show');
const [e0,e1]=LEAF_DETAIL.edges;assert(e0<e1&&e1<=LEAF_DETAIL.fades[0],'the outline comes in after the veins are full');
assert(LEAF_EDGE>LEAF_CLOSE&&LEAF_EDGE<1/e1,'a tree takes the outline a little before it starts to show');
assert(source.includes('float(1).sub(smoothstep(D.edges[0],D.edges[1],px))'));
assert(/fine=!!set\.close&&!!\(set\.close\.material as T\.Material\)\.userData\.detailed/.test(source)&&/nearest=fine\|\|cards\?set\.leaf\[i\]\/\(Math\.max\(\.5,set\.centres\[i\]\.distanceTo\(from\)-set\.radii\[i\]\)\*pixel\):Infinity;/.test(source)&&/else if\(fine&&nearest>=LEAF_EDGE\)edged\.push\(i\);\s*else if\(fine&&size>=LEAF_CLOSE\)close\.push\(i\);/.test(source)&&/close\.name='tree-leaves-close'/.test(source)&&/edged\.name='tree-leaves-edged'/.test(source));
console.log('Passed: in Extreme on a computer, a modelled leaf seen close has a leaf\'s outline, a pale rib and veins, catches the light on its own two faces and has a sheen; far crowns are unchanged.');
