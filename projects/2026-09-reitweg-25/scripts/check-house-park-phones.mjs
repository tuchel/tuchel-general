// Phones have Bernrieder Park too, in the light version; its small pictures are half the full ones.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/device-tier.ts'],outdir:'tmp/park-phones-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm'});
const {tierFor,tiers,lacking}=await import('../tmp/park-phones-check/device-tier.mjs');
for(const quality of ['balanced','detailed','extreme'])assert.equal(tierFor(quality,true).park,'light',`${quality} on a phone`);
assert.equal(tierFor('extreme',true,true).park,'light');assert.equal(tiers.detailed.park,'full');assert.equal(tiers.extreme.park,'full');assert.equal(tiers.model.park,false);
assert.equal(lacking(tiers.detailed,['park']).park,false,'&without=park');
// WebP sizes: the lossy frame's header, or the extended one's canvas.
const size=name=>{const b=readFileSync(`public/assets/alps/${name}.webp`);return b.toString('latin1',12,16)==='VP8X'?[b.readUIntLE(24,3)+1,b.readUIntLE(27,3)+1]:[b.readUInt16LE(26)&0x3fff,b.readUInt16LE(28)&0x3fff];};
for(const name of ['far-trees','park']){const full=size(name),small=size(`${name}-small`);assert.deepEqual(small,full.map(v=>v>>1),`${name}-small.webp is half ${name}.webp (${full})`);}
console.log('Passed: the light park on phones and in Balanced, the full one in Detailed and Extreme on computers.');
