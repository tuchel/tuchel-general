import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/device-tier.ts','lib/house-model/post-gpu.ts'],outdir:'tmp/temporal-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {TEMPORAL}=await import('../tmp/temporal-check/post-gpu.mjs');
const {tiers,tierFor}=await import('../tmp/temporal-check/device-tier.mjs');
const read=f=>fs.readFileSync(`lib/house-model/${f}`,'utf8'),pass=read('post-gpu.ts'),viewer=read('viewer.ts');

// Extreme on a computer only.
for(const q of ['detailed','balanced','model'])assert.equal(tiers[q].temporal,false,`${q} keeps no image in motion`);
assert.equal(tiers.extreme.temporal,true);assert.equal(tierFor('extreme',true,true).temporal,false,'not on a phone');
// The kept image is as large as the canvas whatever size the moving frame was drawn at, and the chain ends there:
// the focus and the finish run on it at full size.
assert(pass.includes('const f=renderer.getDrawingBufferSize(size);')&&pass.includes('for(const t of settled)t.setSize(f.x,f.y);'),'the kept image is the canvas size');
assert(pass.includes('if(kept&&!rest)kept.blend(next,moved);')&&pass.includes('showing=near&&focus?focus.render(lit):lit;\n   toScreen();'),'the finish runs on the kept image');
// In motion each pixel's point is looked up where the last frame saw it, by depth; a kept colour is held to the new
// frame's colours around it, and only where the last frame saw the same point may it stand a little past them.
assert(pass.includes('clip=lastViewProj.mul(world)')&&pass.includes('abs(last.sample(at).r.sub(expected)).lessThan(expected.mul(TEMPORAL.tolerance).add(.05))'),'looked up by depth');
assert(pass.includes('held=clamp(keptAt(at),lo.sub(slack),hi.add(slack))')&&pass.includes('slack=hi.sub(lo).mul(TEMPORAL.slack).add(.002)'),'held to the new frame');
// A point the move uncovered has no kept colour of its own: it shows the new frame at once, so nothing trails behind
// what passes in front. Elsewhere the kept colour may stand only a fifth of the local range past the new frame's.
assert(pass.includes('select(seen.and(carried.greaterThan(.5)),mix(held,mine,share.mul(exp(dot(off,off).mul(-TEMPORAL.falloff)))),c)'),'uncovered points show the new frame');
assert(TEMPORAL.slack>0&&TEMPORAL.slack<=.2,'history stays within a fifth of the local range');
// A changed light or scene under a still camera shows at once; the camera's own move carries the image, and so do
// frames that follow one another without such a change.
assert(pass.includes('carried.value=valid&&haveDepth&&(moved||!fresh)?1:0')&&pass.includes('reset(){fresh=true;}')&&pass.includes('reset:()=>{frames=0;kept?.reset();'),'only a camera move carries');
// Moving frames are jittered by a part of their own (larger) pixels, and the pass undoes the shift it reads from the lens.
assert(/const jitter=still\?post\.accumulated>0:post\.temporal;/.test(viewer)&&/k=still\?1:1\/drawnScale/.test(viewer),'moving frames are jittered');
assert(pass.includes('q=at0.sub(jitter)')&&pass.includes('jitter.value.set(e[8]/2,-e[9]/2)'),'the jitter is undone');
// `?taa=off` is the comparison.
assert(/temporal:tier\.temporal&&new URLSearchParams\(location\.search\)\.get\('taa'\)!=='off'/.test(viewer));
console.log('Passed: in Extreme on a computer, moving frames are blended into a full-size image that travels with the camera; a point the move uncovers shows the new frame.');
