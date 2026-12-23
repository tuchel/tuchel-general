'use client';
import {useLayoutEffect,useRef,useState} from 'react';
import type {HouseViewer,PartDot} from '@/lib/house-model/viewer';

/** Small floating dots on the parts of the house that a tap opens and closes (moving-parts.ts), over the view. */
export function PartDots({viewer,onTouch}:{viewer:HouseViewer;onTouch:(key:PartDot['key'])=>void}){
 const layer=useRef<HTMLDivElement>(null),places=useRef<PartDot[]>([]),[dots,setDots]=useState<PartDot[]>([]);
 const place=()=>{
  if(!layer.current)return;const r=layer.current.getBoundingClientRect();
  for(const b of layer.current.children as HTMLCollectionOf<HTMLElement>){const d=places.current.find(d=>d.key===b.dataset.key);if(d)b.style.transform=`translate(${(d.x-r.left).toFixed(1)}px,${(d.y-r.top).toFixed(1)}px)`;}
 };
 useLayoutEffect(()=>viewer.trackDots(next=>{
  places.current=next;place();const seen=next.filter(d=>d.seen);
  setDots(now=>now.length===seen.length&&now.every((d,i)=>d.key===seen[i].key&&d.label===seen[i].label)?now:seen);
 }),[viewer]);
 useLayoutEffect(place,[dots]);
 return <div ref={layer} className="model-part-dots">{dots.map(d=><button key={d.key} data-key={d.key} aria-label={d.label} title={d.label} onClick={()=>onTouch(d.key)}><i aria-hidden/></button>)}</div>;
}
