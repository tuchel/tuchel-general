import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
// How the viewer paces its work so the rest of the computer keeps up: nothing heavy runs in the background while the
// browser is not the focused app, moving frames draw at a lower resolution and still frames at full, a dragged sun
// re-traces bounced light once it settles, and shaders for other floors, eye level and dusk are compiled ahead of use.
await build({entryPoints:['lib/house-model/device-tier.ts'],outdir:'tmp/pacing-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const {tiers}=await import('../tmp/pacing-check/device-tier.mjs');
const viewer=fs.readFileSync('lib/house-model/viewer.ts','utf8');

// 1. Away: a blur hands the graphics card and processor back; focus resumes. Path tracing and the sky and bounce bakes
// wait while away.
assert(/addEventListener\('blur',away\)/.test(viewer)&&/addEventListener\('focus',back\)/.test(viewer),'focus is followed');
assert(/!interfaceOpen&&!elsewhere&&now-lastChange>LIVE_TRACE\.rest/.test(viewer),'tracing waits while away');
assert(viewer.includes('background=!elsewhere&&!orbiting&&!budget.busy')&&viewer.includes("if(background){\n   if(bake&&baked('sky bake'")&&viewer.includes("if(bounce&&baked('bounce bake'")&&viewer.includes('budget.submitted(queue())'),'bakes yield to navigation and the work already submitted');
assert(viewer.includes('probes.baking&&background&&!skyWork&&(calm||probes.near(rig.camera))'),'sky and room reflections take turns');
assert(viewer.includes('await waitForOrbit()')&&viewer.includes('paceOrbit(controls)'),'warmup yields to orbit gestures');
// 2. After a renovation, floor or sun change the sky light re-bakes. A resting view draws once and waits for it rather
// than refining frames the bake will replace; the bake takes more directions a frame at rest than in motion; and when a
// bake lands on a resting view, the view stays at rest (full resolution, no moving frame in between).
const sky=fs.readFileSync('lib/house-model/sky-visibility.ts','utf8'),bakeRates=/export const SKY_BAKE=\{moving:(\d+),resting:(\d+)\}/.exec(sky);
assert(bakeRates&&+bakeRates[1]>=4&&+bakeRates[2]>+bakeRates[1]&&+bakeRates[2]<=32,'more sky directions a frame at rest than in motion');
assert(/get baking\(\)\{return step>=0;\}/.test(sky),'the bake says when it is under way');
assert(/waiting=!!bake\?\.baking&&!elsewhere,refine=!!post&&still&&post\.accumulated<\(waiting\?1:tier\.refineFrames\)/.test(viewer),'a resting view draws once while the sky bakes');
assert(/const relit=\(\)=>\{const since=lastChange;probes\?\.request\(\);changed\(\);if\(performance\.now\(\)-since>REST\)lastChange=since;\};/.test(viewer),'a landed bake refreshes room reflections and leaves a resting view at rest');

// 6. Motion: a lower resolution while the view moves, full resolution the moment it rests; computers only.
for(const q of ['extreme','detailed'])assert(tiers[q].motionScale>=.6&&tiers[q].motionScale<1,`${q} draws moving frames at ${tiers[q].motionScale}×`);
for(const q of ['balanced','model'])assert.equal(tiers[q].motionScale,1,`${q} keeps one resolution`);
assert(/const scaleFor=\(moving:boolean\)=>/.test(viewer)&&/post\?\.setSize\(width,height,renderer\.getPixelRatio\(\)\*scaleFor\(/.test(viewer),'the post chain resizes with motion');

// 8. A dragged sun: shadows and sky follow each step; bounced light and the traced scene wait for 150 ms of stillness.
assert(/setSun:[^\n]*clearTimeout\(sunSettle\);sunSettle=setTimeout\(\(\)=>\{void motionTrace\?\.relight\(\);bounce\?\.request\(\);probes\?\.request\(\);live\?\.relight\(\);changed\(\);\},SUN_SETTLE\)/.test(viewer),'bounce, room reflections and tracing wait for the sun to settle');
assert(/const SUN_SETTLE=150/.test(viewer),'150 ms');

// 9. Shaders for every floor, renovation, eye level and dusk compile in the background after the first frame.
assert(/const precompile=async\(\)=>/.test(viewer)&&/for\(const floor of \['upper','exterior'\] as const\)/.test(viewer),'upper floor and whole house');
assert(/canvas\.dataset\.programs=/.test(viewer),'tests can read how many programs exist');
// The first view's own shaders compile the same way before its first frame, once the sky light they are built for is set.
assert(/const begin=\(\)=>\{if\(!disposed\)frame=requestAnimationFrame\(render\);\};[\s\S]*?else if\(lighting\)\{\n(  \/\/.*\n)*  const passes=\[post\?\.compilePasses\(\),bake\?\.compileAsync\(\)\];\n  lighting\.update\(camera,performance\.now\(\)\);cullTrees\(false\);\n  Promise\.all\(\[post\?post\.compileAsync\(scene\):renderer\.compileAsync\(scene,camera\),\.\.\.passes\]\)\.then\(begin,begin\);\n \}/.test(viewer),'the first view, the image chain and the sky bake compile before the first frame');
// The chain's passes compile on a quad like the one they draw with (position and uv only: a normal would make another
// shader), into one of its targets; the last pass, which draws to the screen, is left to its first draw. The bake's
// blocker compiles as it replaces the batches' materials (with normals, without fog), its points in their own scene.
{const post=fs.readFileSync('lib/house-model/post.ts','utf8'),sky=fs.readFileSync('lib/house-model/sky-visibility.ts','utf8');
 assert(/compilePasses:\(\)=>\{[\s\S]*?setAttribute\('position',[^)]*\)\)\.setAttribute\('uv',[\s\S]*?if\(pass!==output&&pass!==scenePass\)for\(const material of passMaterials\(pass\)\)quads\.add\(new T\.Mesh\(plane,material\)\);[\s\S]*?renderer\.setRenderTarget\(target\);\s*const done=renderer\.compileAsync\(quads,/.test(post),'the passes compile as they draw');
 assert(/compileAsync:\(\)=>\{[\s\S]*?setAttribute\('normal',[\s\S]*?renderer\.setRenderTarget\(depth\);world\.fog=null;\s*const blocked=renderer\.compileAsync\(stand,eye,world\);world\.fog=fog;[\s\S]*?renderer\.compileAsync\(pointScene,pointCamera\)/.test(sky),'the bake compiles as it draws');}
// With a post stack the scene is drawn into its own target, without tone mapping: compiled for the screen instead, the
// programs would not be the ones the scene pass uses, and each floor's first visit would compile its own again.
assert(/const done=post\?post\.compileAsync\(scene\):renderer\.compileAsync\(scene,camera\)/.test(viewer),'precompiled as the scene pass draws');
console.log(`Passed: tracing and bakes pause while the browser is not focused; a resting view waits for the sky bake (${bakeRates[2]} directions a frame at rest, ${bakeRates[1]} in motion); moving frames at ${tiers.extreme.motionScale}× on computers; bounce and tracing follow a dragged sun after 150 ms; shaders for other floors and dusk compile ahead.`);
