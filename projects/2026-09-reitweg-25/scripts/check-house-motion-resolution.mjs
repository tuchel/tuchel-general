import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
// Extreme draws moving frames at the largest of a few scales that holds 60 frames a second, by the time between
// frames. The scale moves at most one step every half second, and resting frames stay
// at full resolution.
await build({entryPoints:['lib/house-model/motion-resolution.ts'],outdir:'tmp/motion-resolution-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const {createMotionResolution,MOTION_RESOLUTION:M}=await import('../tmp/motion-resolution-check/motion-resolution.mjs');
assert.deepEqual(M.steps,[...M.steps].sort((a,b)=>a-b),'steps rise');assert(M.steps.at(-1)===1&&M.steps[0]>=.5,'from half to full resolution');
assert(Math.abs(M.budget-1000/60)<.01,'a 60-frames-a-second budget');

/** Runs `seconds` of continuous motion at 60 Hz; returns the scales drawn, frame by frame. */
const move=(steer,seconds,cost)=>{const drawn=[];let now=steer.clock??0;
 for(let i=0;i<seconds*60;i++){const s=steer.start(now);drawn.push(s);
  // The interval to the next frame: the display's, or the frame's own cost rounded up to whole refreshes.
  const took=cost(s),interval=Math.ceil(Math.max(took,1)/(1000/60))*(1000/60);
  steer.finish(now+Math.min(took,interval)*.3);now+=interval;}
 steer.clock=now;return drawn;};

// A light view climbs to full resolution, one step at a time and at most one each half second; one that is heavy even at
// the lowest scale stays there.
{
 const up=move(createMotionResolution(.5),12,s=>3+8*s*s);assert.equal(up.at(-1),1,'a light view moves at full resolution');
 assert.deepEqual([...new Set(up)],M.steps.filter(s=>s>=.5),'climbing through each step');
 let last=0;up.forEach((s,i)=>{if(i&&s!==up[i-1]){assert(i-last>=M.period/(1000/60)-1,'one step a half second at most');last=i;}});
 assert.equal(move(createMotionResolution(.7),4,s=>30+10*s*s).at(-1),M.steps[0],'the heaviest view moves at the lowest scale');
}
// A view that drops frames steps down; one that holds 60 steps up; a step up that
// drops frames is taken back and not tried again for a while.
{
 const cost=s=>4+16*s*s,steer=createMotionResolution(.7);
 const drawn=move(steer,12,cost),holds=Math.max(...M.steps.filter(s=>cost(s)<=1000/60));
 assert.equal(drawn.at(-1),holds,`settles at ${holds}, the largest that holds 60 frames a second`);
 const count=d=>d.filter((s,i)=>i&&s>holds&&d[i-1]===holds).length,tries=count(drawn);assert(tries<=1,`tries the step above ${tries} times in 12 s`);
 // One resolution is held: each try is two changes of size and half a second of dropped frames, so a step that dropped
 // frames is left alone for a minute, then two, four and eight.
 const long=count(move(createMotionResolution(.7),600,cost));
 assert(long>=2&&long<=4,`${long} tries in ten minutes`);assert(M.retry===60000&&M.longest===480000);
 // Only that step is left alone, and another view starts afresh: one that is lighter climbs again at once.
 {const changing=createMotionResolution(.7);move(changing,12,cost);move(changing,6,s=>cost(s)+8);
  const lower=changing.scale;changing.forget();const back=move(changing,6,cost);assert(lower<holds&&back.at(-1)===holds,`from ${lower} back to ${holds} within 6 s`);}
 // Processor-bound frames: lowering the resolution would not help, so it does not.
 const cpuBound=createMotionResolution(.85);let now=0;
 for(let i=0;i<300;i++){cpuBound.start(now);cpuBound.finish(now+30);now+=33.3;}
 assert.equal(cpuBound.scale,.85,'frames held up by the processor keep their resolution');
}
// Script and graphics card work in parallel, so a frame that costs a little over a refresh does not halve the frame rate:
// every so often one frame is late. A scale that drops one frame in twelve does not hold 60 and is not kept; one late
// frame as a new scale's buffers are made is not a reason to leave it.
{
 const T=1000/60,late=(steer,seconds,cost,hitch=()=>0)=>{const drawn=[];let now=0,debt=0,before=NaN;
  for(let i=0;i<seconds*60;i++){const s=steer.start(now);drawn.push(s);debt+=Math.max(0,cost(s)-T)+(s!==before?hitch(s):0);before=s;
   steer.finish(now+5);const whole=Math.floor(debt/T);debt-=whole*T;now+=(1+whole)*T;}
  return drawn;};
 const cost=s=>6+12*s*s,drawn=late(createMotionResolution(.5),20,cost);
 assert.equal(cost(1),18);assert(drawn.includes(1),'full resolution is tried');
 assert(drawn.slice(-600).filter(s=>s===.85).length>=500,'18 ms a frame is not 60 frames a second: it stays at the scale below');
 const light=late(createMotionResolution(.5),8,s=>4+8*s*s,()=>120);
 assert.equal(light.at(-1),1,'a stall as each scale starts does not count against it');
}
// A rest between moves: the interval across it is not a slow frame.
{
 const steer=createMotionResolution(.7);let now=0;
 for(let r=0;r<10;r++){for(let i=0;i<20;i++){steer.start(now);steer.finish(now+2);now+=16.7;}steer.rest();now+=2000;}
 assert(steer.scale>=.7,'rests do not count as slow frames');
}
// Each move starts with slow frames whatever the scale (the buffers change size, the moving parts start): they are not
// counted.
{
 const steer=createMotionResolution(.85);let now=0;
 for(let r=0;r<10;r++){for(let i=0;i<60;i++){steer.start(now);steer.finish(now+5);now+=i<14?20:1000/60;}steer.rest();now+=2000;}
 assert(steer.scale>=.85,'the slow start of each move does not lower the resolution');
 assert(M.settle>=14);
}
// The wiring: Extreme steers; moving frames use the steered scale; resting frames full resolution; the readout shows it.
{
 const read=f=>fs.readFileSync(`lib/house-model/${f}`,'utf8'),viewer=read('viewer.ts'),tiers=read('device-tier.ts');
 assert(/extreme:\{[^}]*steerMotion:true/.test(tiers)&&/detailed:\{[^}]*steerMotion:false/.test(tiers),'Extreme steers');
 assert(/const view=\(key:Viewpoint\|Place,instant=false\)=>\{\s*steer\?\.forget\(\);/.test(viewer)&&/setLevel:\(l:Level\)=>\{steer\?\.forget\(\);/.test(viewer),'a change of view or floor starts afresh');
 assert(/createMotionResolution\(/.test(viewer)&&/steer\?\.start\(/.test(viewer)&&/steer\?\.finish\(/.test(viewer)&&/steer\?\.rest\(/.test(viewer),'the viewer brackets moving frames');
 assert(/scaleFor=\(moving:boolean\)=>moving\?\(steer\?\.scale\?\?tier\.motionScale\):1/.test(viewer),'moving frames at the steered scale, resting ones at full');
 assert(/get motionScale\(\)/.test(viewer),'the readout shows the scale in use');
 assert(!/WEBGPU_PENDING=\[[^\]]*'steerMotion'/.test(tiers),'steering is on under WebGPU');
}
// Smooth motion (Extreme on a computer; the default, turned off in the More menu or by `&motion=steered`): moving frames at one fixed half size, never
// resized or retried while the view moves, with the softness of the smaller frames taken back by sharpening the
// screen's copy.
{
 await build({entryPoints:['lib/house-model/device-tier.ts'],outdir:'tmp/motion-resolution-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
 const {smoothMotion,forWebGPU,tiers,SMOOTH_MOTION}=await import('../tmp/motion-resolution-check/device-tier.mjs');
 const smooth=smoothMotion(forWebGPU(tiers.extreme));
 assert(SMOOTH_MOTION.scale===.5&&smooth.motionScale===.5&&smooth.steerMotion===false&&smooth.crisp===true&&forWebGPU(tiers.extreme).steerMotion===true&&forWebGPU(tiers.extreme).crisp===false,'half size, held, sharpened');
 assert.equal(smoothMotion(tiers.detailed),tiers.detailed,'only where the resolution is steered');
 const read=f=>fs.readFileSync(f,'utf8'),viewer=read('lib/house-model/viewer.ts'),page=read('components/studio/model/house-model.tsx'),panels=read('components/studio/model/model-panels.tsx');
 assert(/options\.smooth\?smoothMotion\(/.test(viewer)&&/get\('motion'\)!=='steered'/.test(page)&&/if\(on\)url\.searchParams\.delete\('motion'\);else url\.searchParams\.set\('motion','steered'\)/.test(page)&&page.includes('api.current?.setSmooth(on)')&&page.includes('[quality,computer,session]')&&viewer.includes('setSmooth:'),'asked for in the address, and switched inside the same viewer');
 assert(/p\.onSmooth&&<Switch on=\{!!p\.smooth\}.*onChange=\{p\.onSmooth\}/.test(panels)&&/onSmooth=\{quality==='extreme'&&computer\?/.test(page),'offered in the menu with Extreme on a computer');
}
console.log(`Passed: by the time between frames, a view settles at the largest scale that holds 60 a second, a light one climbs to full resolution a step each ${M.period} ms, the heaviest stays at ${M.steps[0]}, and failed steps up are not retried at once; processor-bound frames and rests change nothing.`);
