import type {OrbitControls} from 'three/addons/controls/OrbitControls.js';

/** Collect the deltas that OrbitControls queues during a pointer or wheel gesture.
 * Only the animation loop advances damping. A high-rate mouse must not advance
 * the camera four or eight times between two pictures. */
export function paceOrbit(controls:OrbitControls){
 const step=controls.update.bind(controls),decay=1-controls.dampingFactor;
 let gesture=false,last=-Infinity;
 controls.addEventListener('start',()=>{gesture=true;});
 controls.addEventListener('end',()=>{gesture=false;});
 controls.update=seconds=>{
  if(gesture&&seconds==null)return false;
  // Preserve the feel of one input event plus one animation tick at 60 Hz.
  if(seconds!=null)controls.dampingFactor=1-Math.pow(decay,120*Math.min(1/30,Math.max(1/240,seconds)));
  return step(seconds);
 };
 return {
  moved(now:number){last=now;},
  busy(now:number){return now-last<180;},
 };
}
