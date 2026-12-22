import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/device-tier.ts'],outdir:'tmp/wet-mirror-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {tiers,tierFor}=await import('../tmp/wet-mirror-check/device-tier.mjs');
const read=f=>fs.readFileSync(`lib/house-model/${f}`,'utf8'),surfaces=read('surface-materials.ts'),pass=read('post-gpu.ts'),viewer=read('viewer.ts');

// Extreme on a computer only: a phone's Extreme keeps the sky's reflection.
for(const q of ['detailed','balanced','model'])assert.equal(tiers[q].wetMirror,false,`${q} has no mirror pass`);
assert.equal(tiers.extreme.wetMirror,true);assert.equal(tierFor('extreme',true,true).wetMirror,false,'not on a phone');
// Wet paving says in the frame's alpha how far it mirrors (1: not at all; a half: standing water), and only paving does.
assert(/if\(aged&&weather==='paving'\)\{const before=slots\.output;[^\n]*aged\.mirror\.mul\(-\.5\)\.add\(1\)/.test(surfaces),'paving writes its mirror into alpha');
assert(surfaces.includes('mirror=rain.mul(flat).mul(mix(WET_FILM,1,pool))'),'the mirror follows the rain, level ground and the puddles');
// The pass reads it back, leaves leaf edges alone (their coverage alpha runs below a half), mirrors level ground only,
// and hands on an opaque frame.
assert(/mirror=clamp\(\(1\.0-colour\.a\)\*2\.0,0\.0,1\.0\)/.test(pass)&&/colour\.a<0\.49/.test(pass)&&/level<0\.9/.test(pass),'reads the mirror, on level ground');
assert(pass.includes('quadOf(vec4(sRGBTransferOETF(grained),1))'),'the finished frame is opaque');
// It runs only while something is wet, after the contact shadows and before the mist.
assert(pass.includes('if(amount<=0.0||')&&pass.includes('misted(mirrored(touched(frame)))'),'runs while wet, in its place in the chain');
assert(/wetMirror:tier\.wetMirror/.test(viewer),'the viewer asks for it by tier');
console.log('Passed: in Extreme on a computer, wet paving mirrors the scene through the frame’s own depth while it rains; puddles wholly, the film between them partly.');
