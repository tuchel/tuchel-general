/** Moving frames' resolution, steered by how long they take (Extreme). `steps`: the scales a moving frame may draw at;
 * `budget`: 60 frames a second; `period`: how long a scale is kept, at least, before the next step; `late`, the mean interval over
 * the budget that counts as dropping frames (one late frame in sixteen); `held`, the one that counts as holding 60;
 * `settle`, the frames after a step or at the start of a move that are not counted, while buffers are made and the
 * moving parts start; `retry`: how long a step up that dropped frames is left alone, doubling each time up to `longest`
 * (each try is two changes of size and half a second of dropped frames, so one resolution is held). */
export const MOTION_RESOLUTION={steps:[.5,.6,.7,.85,1],budget:1000/60,period:500,late:1.06,held:1.03,settle:16,retry:60000,longest:480000};
/** Picks the largest step that holds the budget. The time between moving frames decides: frames dropped at this scale step
 * it down; a run that holds 60 frames a second tries the step above, and a try that drops frames is taken back and not
 * made again for a minute (twice as long each time). Frames the processor holds up are left alone: fewer pixels would
 * not help them. */
export function createMotionResolution(initial:number){
 const {steps,budget,period,late,held:holds,settle,retry,longest}=MOTION_RESOLUTION;
 let step=steps.reduce((best,s,i)=>Math.abs(s-initial)<Math.abs(steps[best]-initial)?i:best,0);
 // Measurements at the current step since it was taken: intervals between moving frames, and how many
 // of those the processor filled.
 let since=-1,intervals:number[]=[],busy=0,lastStart=NaN,started=0;
 let tried=-1,failed=-1,blockedUntil=0,block=retry,held=0;
 const mean=(v:number[])=>v.reduce((a,b)=>a+b,0)/v.length;
 const take=(next:number,now:number)=>{step=Math.max(0,Math.min(steps.length-1,next));since=now;intervals=[];busy=0;};
 const decide=(now:number)=>{
  if(since<0){since=now;return;}
  if(now-since<period)return;
  if(intervals.length<8+settle)return;
  const interval=mean(intervals.slice(settle)),bound=busy/intervals.length>.5;
  if(interval>budget*late&&!bound){
   // A try that dropped frames: back, and that step not again for a while.
   if(step===tried){failed=step;blockedUntil=now+block;block=Math.min(block*2,longest);tried=-1;}
   take(step-1,now);held=0;return;
  }
  if(interval<=budget*holds){held++;if(held>=2&&step<steps.length-1&&(now>=blockedUntil||step+1!==failed)){tried=step+1;take(step+1,now);held=0;return;}}
  else held=0;
  since=now;intervals=[];busy=0;
 };
 return {
  get scale(){return steps[step];},
  /** A moving frame starts at `now` (ms); the scale to draw it at. */
  start(now:number){
   if(Number.isFinite(lastStart)){intervals.push(now-lastStart);}
   lastStart=now;started=now;
   decide(now);
   return steps[step];
  },
  /** That frame's drawing is done at `now`; the processor's share of it counts against lowering the resolution. */
  finish(now:number){
   const last=intervals.at(-1);if(last!==undefined&&now-started>.8*last)busy++;
  },
  /** Another view, with another cost: steps up that dropped frames in the last one may be tried again. */
  forget(){failed=-1;blockedUntil=0;block=retry;},
  /** The view came to rest: the next moving frame starts a new run, so the pause is not a slow frame. */
  rest(){lastStart=NaN;intervals=[];busy=0;},
 };
}
export type MotionResolution=ReturnType<typeof createMotionResolution>;
