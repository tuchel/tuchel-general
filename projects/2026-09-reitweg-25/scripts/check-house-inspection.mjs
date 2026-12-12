import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {build} from 'esbuild';

await build({entryPoints:['lib/house-model/inspection.ts'],outfile:'tmp/inspection.mjs',bundle:true,platform:'node',format:'esm'});
const {findings,filterFindings,stepFinding,photoUrl}=await import('../tmp/inspection.mjs');
assert.deepEqual(findings.map(f=>f.page),[4,6,6,7,7,9,10,12,13,14,17,20,22,26,29,31,35,38,39,39,40,41,43,51,51,52,52,53,53,54]);
const critical=filterFindings(findings,'Critical','');
assert.deepEqual(critical.map(f=>f.page),[22,38,39,40]);
assert.equal(filterFindings(findings,'Minor','South bathroom').length,5);
assert.deepEqual(filterFindings(findings,'Critical','South bathroom'),[]);
assert.equal(stepFinding(critical,critical[0],-1),critical.at(-1));
assert.equal(stepFinding(critical,critical.at(-1),1),critical[0]);
assert.equal(new Set(findings.flatMap(f=>f.photos)).size,32);
for(const item of findings){
 assert(item.title&&item.note&&item.scope&&item.room);
 assert([...item.point,...item.eye].every(Number.isFinite));
 assert(Math.hypot(...item.point.map((v,i)=>v-item.eye[i]))>.5);
 assert(item.photos.length>0);
 for(const id of item.photos){
  assert.equal(Math.floor((id+3)/2),item.page);
  const jpg=await readFile('public'+photoUrl(id));
  assert.equal(jpg.readUInt16BE(),0xffd8);assert.equal(jpg.readUInt16BE(jpg.length-2),0xffd9);
 }
}
console.log('Inspection order, filters, anchors and 32 photos verified.');
