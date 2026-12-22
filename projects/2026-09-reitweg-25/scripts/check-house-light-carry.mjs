import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
import * as T from 'three';
await build({entryPoints:['lib/house-model/device-tier.ts','lib/house-model/carry.ts'],outdir:'tmp/light-carry-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',loader:{'.json':'json'}});
const {tiers,tierFor}=await import('../tmp/light-carry-check/device-tier.mjs'),{LIGHT_CARRY,lightCarried}=await import('../tmp/light-carry-check/carry.mjs');
const post=fs.readFileSync('lib/house-model/post-gpu.ts','utf8'),viewer=fs.readFileSync('lib/house-model/viewer.ts','utf8');

// Extreme on a computer only (it needs the live trace).
for(const q of ['detailed','balanced','model'])assert.equal(tiers[q].lightCarry,false,`${q} has no traced light to carry`);
assert.equal(tiers.extreme.lightCarry,true);assert.equal(tierFor('extreme',true,true).lightCarry,false,'not on a phone');
// How much of the traced light a view keeps: all of it near the view it was traced for, none past `move` m or `turn`.
const at=(x,turn=0)=>{const c=new T.PerspectiveCamera();c.position.set(x,1.6,0);c.rotation.y=turn;c.updateMatrixWorld();return c;};
const kept=at(0);
assert.equal(lightCarried(kept,at(0)),1);assert.equal(lightCarried(kept,at(LIGHT_CARRY.move*LIGHT_CARRY.full*.9)),1,'full through most of the range');
assert.equal(lightCarried(kept,at(LIGHT_CARRY.move*1.01)),0);assert.equal(lightCarried(kept,at(0,LIGHT_CARRY.turn*1.01)),0);
const mid=lightCarried(kept,at(LIGHT_CARRY.move*(1+LIGHT_CARRY.full)/2));assert(mid>.3&&mid<.7,`it fades out toward the limit (${mid})`);
assert(LIGHT_CARRY.move>=3,'several steps');
// From the air a small turn of the orbit moves the camera many metres: the range grows with the distance to what the
// traced view looked at.
assert.equal(lightCarried(kept,at(9),60),1,'9 m is little when looking from 60 m');assert.equal(lightCarried(kept,at(9),2),0);
assert(post.includes('light.reach=meter&&Number.isFinite(meter.focus)?meter.focus:0;')&&post.includes('lightCarried(light.camera,camera,light.reach)'));
// Only the broad light is carried: the kept image is read `fine` levels down, so a traced leaf or ripple leaves no print.
assert(LIGHT_CARRY.fine>=1&&LIGHT_CARRY.fine<LIGHT_CARRY.coarse);
// What is carried is the traced image over the live one it replaced, point by point: light, not surface. In a moving
// frame each pixel's point is looked up where the traced view saw it; a point that view did not see, or saw near its
// edge, takes the light of its part of the frame.
assert(post.includes('clamp(aired.add(.004).div(was.add(.004)),LIGHT_CARRY.least,LIGHT_CARRY.most)'),'the ratio is bounded');
assert(post.includes('abs(keptDepth.sample(to).r.sub(expected)).lessThan(')&&post.includes('valid=select(seen,smoothstep(0,LIGHT_CARRY.edge,min(min(to.x,to.y),min(to.x.oneMinus(),to.y.oneMinus()))),0);'));
assert(post.includes('mix(broad.sample(clamp(to,0,1)).level(LIGHT_CARRY.coarse-1).rgb,broad.sample(to).level(LIGHT_CARRY.fine-1).rgb,valid)'),'an unseen point takes the light of its part of the frame');
assert(post.includes('ratio:new T.RenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})'));
// Only under the scene, sun and weather the image was traced for.
// `?carry=off` is the comparison.
assert(/const carrying=tier\.lightCarry&&new URLSearchParams\(location\.search\)\.get\('carry'\)!=='off';/.test(viewer));
assert(/carry:!special&&carrying&&live&&!inPark\(\)&&level!=='upper'&&!snow\.amount&&!raining&&!wet\.value\?live\.generation:undefined/.test(viewer));
assert(post.includes('light.generation===view.carry'));
// A kept image moved into a rested view lies over the live frame with the carried light, and fades out toward the edge
// of what the traced view saw: no strip of live light beside it.
assert(post.includes('traced.live.value=(reproject&&light&&carriedLight>0?light.lit:settled[0]).texture;')&&post.includes('valid=select(moved.lessThan(.5),1,select(seen,smoothstep(0,LIGHT_CARRY.edge,min(min(to.x,to.y),min(to.x.oneMinus(),to.y.oneMinus()))),0))'),'the kept image over the relit frame, faded at its border');
console.log(`Passed: in Extreme on a computer, a path-traced view's light stays on the surfaces it lit while the camera moves up to ${LIGHT_CARRY.move} m or turns ${Math.round(LIGHT_CARRY.turn*180/Math.PI)}°, fading out toward that limit.`);
