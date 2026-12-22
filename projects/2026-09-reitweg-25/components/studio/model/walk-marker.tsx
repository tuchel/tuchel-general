'use client';
import {useLayoutEffect,useRef} from 'react';
import {Footprints} from 'lucide-react';
import type {HouseViewer} from '@/lib/house-model/viewer';
import type {WalkSpot} from '@/lib/house-model/walk-spot';

const lines=<><circle r="20"/><path d="M0-28v12M0 28V16M-28 0h12M28 0H16" strokeLinecap="round"/></>;

/** A reticle on the clicked spot, lying on the ground as the view sees it, with the button that starts a walk there. */
export function WalkMarker({spot,viewer,onWalk}:{spot:WalkSpot;viewer:HouseViewer;onWalk:()=>void}){
 const layer=useRef<HTMLDivElement>(null),marker=useRef<HTMLButtonElement>(null),ring=useRef<SVGGElement>(null),pressed=useRef(false);
 useLayoutEffect(()=>viewer.trackSpot((x,y,tilt)=>{
  if(!layer.current||!marker.current)return;
  const r=layer.current.getBoundingClientRect();
  marker.current.style.transform=`translate(${(x-r.left).toFixed(1)}px,${(y-r.top).toFixed(1)}px)`;
  ring.current?.setAttribute('transform',`scale(1 ${Math.max(.3,tilt).toFixed(3)})`);
 }),[spot,viewer]);
 return <div ref={layer} className="model-walk-marker-layer">
  <button ref={marker} className="model-walk-marker" onPointerDown={()=>{pressed.current=true;}}
   // The tap that placed the marker can still arrive as a click on it, however late: a walk needs a press begun here, or a key.
   onClick={e=>{if(pressed.current||e.detail===0)onWalk();pressed.current=false;}}>
   <svg key={spot.feet.join()} viewBox="-32 -32 64 64" aria-hidden><g ref={ring} fill="none">
    <g stroke="#1c2a20" strokeOpacity=".6" strokeWidth="6">{lines}</g><g stroke="#fff" strokeWidth="2.75">{lines}</g><circle r="4" fill="#fff" stroke="#1c2a2099" strokeWidth="1.5"/>
   </g></svg>
   <span><Footprints size={18} aria-hidden/><span><strong>Walk here</strong><small>{spot.where}</small></span></span>
  </button>
 </div>;
}
