import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from 'three';
import {build} from 'esbuild';
// Interiors have the finish of a photograph of a sunlit room: a mildly warm white balance indoors, a gentle S-curve, lighter corner shading, more bounced sunlight and the photographed timber and rug colours.
await build({entryPoints:['lib/house-model/look.ts','lib/house-model/build-model.ts'],outdir:'tmp/look-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const {finish,sCurve,shadowLift}=await import('../tmp/look-check/look.mjs');
const luma=c=>.2126*c[0]+.7152*c[1]+.0722*c[2];
const out=finish(0),inside=finish(1);
assert.deepEqual(out.balance,[1,1,1],'outdoors keeps daylight white balance');
assert(inside.balance[0]>1.05&&inside.balance[2]<.9&&inside.balance[2]>.85,`indoors the balance warms (${inside.balance.map(v=>v.toFixed(3))})`);
assert(Math.abs(luma(inside.balance)-1)<.01,'white balance keeps brightness');
// In the evening the lamps are the room's light: the balance turns part of the way towards them, cooler than by day,
// keeping brightness; outdoors nothing changes.
{const lamplit=finish(1,1),lamp=[1,.694,.392],seen=lamp.map((c,i)=>c*lamplit.balance[i]),before=lamp.map((c,i)=>c*inside.balance[i]);
 assert(lamplit.balance[0]<1&&lamplit.balance[2]>1.15,`by lamplight the balance cools (${lamplit.balance.map(v=>v.toFixed(3))})`);
 assert(Math.abs(luma(lamplit.balance)-1)<.01,'and keeps brightness');
 assert(seen[0]/seen[2]<2.1&&seen[0]/seen[2]>1.6&&before[0]/before[2]>3,`lamplight reads warm, not orange (red to blue ${(seen[0]/seen[2]).toFixed(2)}, was ${(before[0]/before[2]).toFixed(2)})`);
 assert.deepEqual(finish(0,1).balance,[1,1,1],'outdoors keeps daylight white balance at dusk');
 assert.deepEqual(finish(1,0).balance,inside.balance,'by day the indoor balance is unchanged');}
for(const f of [out,inside]){for(const x of [0,.5**2.2,1])assert(Math.abs(sCurve(x,f.contrast)-x)<1e-6,`the S-curve holds ${x.toFixed(3)}`);
 assert(sCurve(.1,f.contrast)<.1&&sCurve(.5,f.contrast)>.5,'the S-curve deepens shadows and lifts light tones');assert(f.saturation>1);}
assert(inside.contrast>out.contrast,'interiors get more contrast');
// Wood, warm plaster and sunlight bring their own colour: with more on top, plaster went yellow and floors orange.
assert(inside.saturation<out.saturation&&inside.saturation>1,'and a little less added colour');
assert(inside.occlusion<out.occlusion-.2,`corner shading is lighter indoors (${inside.occlusion} vs ${out.occlusion})`);
const post=fs.readFileSync('lib/house-model/post.ts','utf8');assert(/finish\(/.test(post)&&/uBalance/.test(post)&&/uLook/.test(post),'the output pass applies the finish');
// Leaf edges anti-aliased by alpha-to-coverage leave alpha below one; the finished image is opaque, or the page shows
// through them as grey specks.
assert(/gl_FragColor = texture2D\( tDiffuse, vUv \);gl_FragColor\.a=1\.0;/.test(post),'the output pass writes an opaque image');
// The shadow lift raises what the sun misses: the far side of a room, and outdoors by day the house's shaded side (dark
// slate and stained wood under the sky alone take about a fiftieth of the sunlit lawn's light and showed near black).
// Black and the sunlit tones stay; as the lamps come on outdoors it fades, so the night stays dark.
assert.equal(out.lift,inside.lift,'by day the shaded side is raised outdoors as indoors');assert.equal(finish(0,1).lift,0,'not at night');assert(finish(0,.5).lift>0&&finish(0,.5).lift<out.lift);assert.equal(finish(1,1).lift,inside.lift);
{const roof=12/255,raised=shadowLift(roof,out.lift);assert(raised>roof*1.5&&raised<roof*2,`a shaded roof at 12 of 255 shows at ${(raised*255).toFixed(0)}`);assert(shadowLift(.6,out.lift)-.6<.015,'the sunlit lawn stays');}
assert(shadowLift(0,inside.lift)===0&&shadowLift(.25,inside.lift)>.3&&shadowLift(.9,inside.lift)-.9<.001,`the shadow lift raises dark tones only (0.25 → ${shadowLift(.25,inside.lift).toFixed(3)})`);
for(let m=0;m<1;m+=.01)assert(shadowLift(m+.01,inside.lift)>shadowLift(m,inside.lift),'the shadow lift keeps tones in order');
assert(/float m=dot\(e,vec3\(0\.2126,0\.7152,0\.0722\)\),f=1\.0-m;e=min\(e\*\(1\.0\+uLook\.z\*f\*f\*f\*f\),vec3\(1\.0\)\);/.test(post),'the output pass lifts luminance, keeping hue');
const bounce=fs.readFileSync('lib/house-model/sun-bounce-core.ts','utf8'),reflectance=+(/REFLECTANCE=([\d.]+)/.exec(bounce)?.[1]??0),gain=1/(1-reflectance);assert(gain>1.4&&gain<2.2,`bounced sunlight stands in for further bounces (gain ${gain})`);
// Timber and rug take the photographed hue and saturation (IMG_1502): honey-orange spruce, a pink rug.
const {buildHouseModel}=await import('../tmp/look-check/build-model.mjs');const model=buildHouseModel(true),hsl=c=>c.getHSL({h:0,s:0,l:0},T.SRGBColorSpace);
const colour=name=>{let found;model.root.traverse(o=>{if(!found&&o.isMesh&&[o.material].flat().some(m=>m.userData?.finish===name))found=[o.material].flat().find(m=>m.userData.finish===name);});assert(found,`${name} material`);return found.color;};
const spruce=hsl(colour('spruce')),rug=hsl(colour('rug'));
assert(spruce.h*360>24&&spruce.h*360<38&&spruce.s>.5,`spruce is honey-orange (hue ${(spruce.h*360).toFixed(0)}°, saturation ${spruce.s.toFixed(2)})`);
assert((rug.h*360>335||rug.h*360<5)&&rug.s>.45,`the rug is pink (hue ${(rug.h*360).toFixed(0)}°, saturation ${rug.s.toFixed(2)})`);
console.log(`Passed: indoor white balance ×(${inside.balance.map(v=>v.toFixed(2)).join(', ')}), S-curve ${out.contrast.toFixed(2)}→${inside.contrast.toFixed(2)}, saturation ${out.saturation.toFixed(2)}→${inside.saturation.toFixed(2)}, corner shading ${out.occlusion.toFixed(2)}→${inside.occlusion.toFixed(2)}, bounce gain ${gain}; spruce ${(spruce.h*360).toFixed(0)}°, rug ${(rug.h*360).toFixed(0)}°.`);
