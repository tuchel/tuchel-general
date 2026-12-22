import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/device-tier.ts','lib/house-model/mist.ts'],outdir:'tmp/air-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {tiers,tierFor}=await import('../tmp/air-check/device-tier.mjs'),{AIR_GLOW,MIST,mistAmount,mistGlsl}=await import('../tmp/air-check/mist.mjs');
const read=f=>fs.readFileSync(`lib/house-model/${f}`,'utf8'),post=read('post-gpu.ts'),webgl=read('post.ts'),viewer=read('viewer.ts');

// Extreme on a computer only.
for(const q of ['detailed','balanced','model'])assert.equal(tiers[q].lampGlow,false,`${q} has no glow in the air`);
assert.equal(tiers.extreme.lampGlow,true);assert.equal(tierFor('extreme',true,true).lampGlow,false,'not on a phone');
// What a ray gathers from one lamp, as the shader sums it: the angle the lamp sees the ray under, over its distance.
const gathered=(along,h,dist)=>{h=Math.max(h,AIR_GLOW.nearest);return (Math.atan((dist-along)/h)+Math.atan(along/h))/h*Math.exp(-h/AIR_GLOW.reach);};
assert(gathered(5,.5,50)>gathered(5,2,50)&&gathered(5,2,50)>gathered(5,8,50),'fainter the farther the ray passes');
assert(gathered(5,1,4)<gathered(5,1,50)*.5,'a ray that ends at a wall before the lamp gathers less than half of one that passes it');
assert(Math.abs(gathered(5,1,1e6)-Math.PI*Math.exp(-1/AIR_GLOW.reach))<.25,'a long ray passing at 1 m gathers nearly the whole half turn, less what the air between takes');
// The air takes the light on its way to the ray, so a halo stays round its lamp and thirty lamps do not fog the garden.
assert(AIR_GLOW.most*gathered(20,12,1e6)<gathered(5,.5,50)*.05,'every lamp at 12 m together: under a twentieth of one lamp at half a metre');
assert(Number.isFinite(gathered(3,0,10)),'a ray through the lamp stays finite');
assert(post.includes('for(let i=0;i<lampsAt.length;i++){')&&post.includes('sum.addAssign(atan(far.sub(along).div(h)).add(atan(along.div(h))).div(h).mul(exp(h.div(-AIR_GLOW.reach))));')&&post.includes('AIR_GLOW.nearest)'),'the shader sums the same');
assert(post.includes('if(lamps)If(glowing.x.greaterThan(0)'),'no lamps, or none lit: nothing summed');
// The glow stands where lamplight reaches the outdoor air: outside lit glazing and at the path lights, nowhere invented.
assert(/glowLamps:tier\.lampGlow\?lampsOutdoors\(\):undefined/.test(viewer));
// As strong as the lamps are on, in mist, rain or falling snow; a faint part of it on a clear night; none by day.
assert(/outdoors\?r\.dusk\*Math\.max\(lies,snowing\|\|raining\?1:0,AIR_GLOW\.clear\):0/.test(viewer)&&AIR_GLOW.clear>0&&AIR_GLOW.clear<.3);
assert(post.includes('If(mist.a.greaterThan(0).or(glowing.x.greaterThan(0))'),'worked out for either');
// The path-traced still has no air of its own and is given the same glow.
assert(post.includes('shafted(misted(vec4(mix(light,fogColour,smoothstep(fogRange.x,fogRange.y,d)),1)))'));
// Mist in Detailed and Extreme, and it still lies at the Morning light, the sun 12° up; none by day, less in the evening.
for(const q of ['extreme','detailed'])assert(tiers[q].mist);for(const q of ['balanced','model'])assert(!tiers[q].mist);assert(!tierFor('detailed',true).mist,'not on a phone');
assert(mistAmount(5,430,253)>.7&&mistAmount(12,480,253)>.4&&mistAmount(12,480,172)>.25&&mistAmount(23,560,253)===0&&mistAmount(5,1120,253)<.35);
// On WebGL the depth copy the mist reads is made only while there is mist, or something falls.
assert(/mistPass\.enabled=amount>\.002;depth\.enabled=mistPass\.enabled\|\|falling;/.test(webgl)&&/made\.enabled=false;/.test(webgl)&&/if\(depth\)depth\.enabled=on\|\|!!mistPass\?\.enabled;/.test(webgl));
// It lies deeper over the low country by the lake, in both renderers.
assert(MIST.bank.to<42.2&&mistGlsl.includes('-point.y')&&/\{bank\}=MIST/.test(post));
// Mist lies unevenly near by and evenly far off, round its mean.
assert(MIST.patch[0]<1&&MIST.patch[1]>1&&Math.abs((MIST.patch[0]+MIST.patch[1])/2-1)<.05&&post.includes('smoothstep(90,150,far)'));
console.log(`Passed: in Extreme on a computer, lit windows and the path lights hang a glow in mist, rain and snowfall (${AIR_GLOW.clear*100}% of it on a clear night), in the live view and the traced still; mist lies in pools.`);
