'use client';
import {useState} from 'react';
import {ArrowUpRight,Check} from 'lucide-react';
import {allMainOn,mainOn,mainChanges,otherOffered,offered,renovationState,shownOn,toggled,renovationVisibleOn,type RenovationId,type RenovationState} from '@/lib/house-model/renovation-data';
import type {Level} from '@/lib/house-model/site-data';
export type RenovationControlsProps={value:RenovationState;onChange:(value:RenovationState)=>void;onFocus:(id:RenovationId)=>void;level:Level;ready:boolean};
// The tab stays as it was left while the page is open, so closing and reopening the panel comes back to it.
let lastTab:'main'|'other'='main';
export default function RenovationControls({value,onChange,onFocus,level,ready}:RenovationControlsProps){
 const [tab,setTab]=useState(lastTab),other=tab==='other';
 const pick=(t:'main'|'other')=>{lastTab=t;setTab(t);};
 // "All on" fills the main list; "Original house" turns everything off, both tabs.
 const count=offered.filter(r=>shownOn(value,r.id)).length,allOn=mainOn(value);
 const otherOn=otherOffered.filter(r=>shownOn(value,r.id)).length,list=other?otherOffered:mainChanges;
 return <div className="renovation-controls">
  <div className="renovation-actions"><button disabled={!ready||allOn} onClick={()=>{onChange(allMainOn(value));pick('main');}}>All on</button><button disabled={!ready||count===0} onClick={()=>onChange(renovationState())}>Original house</button>
   <button className={'renovation-tab'+(other?' is-on':'')} aria-pressed={other} title={other?'Back to the main changes':'The permitted Winter Garden, aligned master windows, Pilates reformer, four-poster bed and entrance art wall'} onClick={()=>pick(other?'main':'other')}>Other Changes{otherOn>0&&<b aria-label={`${otherOn} on`}>{otherOn}</b>}</button></div>
  {!renovationVisibleOn(level)&&<p className="renovation-floor-note">These are on the ground floor and outside; the arrow shows one.</p>}
  {/* One tile per design: the name switches it on or off; the arrow flies to it. Both keep a full touch target. */}
  <div className="renovation-grid">{list.map(r=><div key={r.id} className={'renovation-tile'+(r.id==='oakCorner'?' oak-corner':'')+(shownOn(value,r.id)?' is-on':'')}>
   <button className="renovation-toggle" aria-pressed={shownOn(value,r.id)} title={r.detail} disabled={!ready} onClick={()=>onChange(toggled(value,r.id))}><i aria-hidden>{shownOn(value,r.id)&&<Check size={13} strokeWidth={3}/>}</i><span>{r.title}</span></button>
   <button className="renovation-look" aria-label={`Look closer: ${r.title}`} title="Look closer" disabled={!ready} onClick={()=>onFocus(r.id)}><ArrowUpRight size={17}/></button>
   {r.id==='oakCorner'&&value.oakCorner&&<div className="garden-doors" role="group" aria-label="Oak Corner doors">
    {[false,true].map(open=><button key={String(open)} disabled={!ready} aria-pressed={!!value.oakDoorsOpen===open} onClick={()=>onChange({...value,oakDoorsOpen:open})}>{open?'Doors open':'Doors closed'}</button>)}
   </div>}
  </div>)}</div>
 </div>;
}
