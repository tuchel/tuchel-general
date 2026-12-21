'use client';
import {ArrowUpRight,Check} from 'lucide-react';
import {changeMenu,renovationState,renovationVisibleOn,rowOn,rowPicked,rowToggled,rowVersion,rowsOn,type RenovationId,type RenovationState} from '@/lib/house-model/renovation-data';
import type {Level} from '@/lib/house-model/site-data';
export type RenovationControlsProps={value:RenovationState;onChange:(value:RenovationState)=>void;onFocus:(id:RenovationId)=>void;level:Level;ready:boolean};
/** One list in four parts. Each row: the name switches it on or off, the arrow flies to it; a change with versions
 * shows them as a strip under the row while it is on. "Original house" turns everything off. */
export default function RenovationControls({value,onChange,onFocus,level,ready}:RenovationControlsProps){
 const count=rowsOn(value);
 return <div className="renovation-controls">
  <div className="renovation-actions"><span>{count===0?'Original house':count===1?'1 change on':`${count} changes on`}</span>
   {count>0&&<button disabled={!ready} onClick={()=>onChange(renovationState())}>Back to original</button>}</div>
  {!renovationVisibleOn(level)&&<p className="renovation-floor-note">Some of these are on the ground floor and outside; the arrow shows one.</p>}
  {changeMenu.map(part=><section key={part.title} className="renovation-part" aria-label={part.title}>
   {part.rows[0].title!==part.title&&<h3>{part.title}</h3>}
   <div className="renovation-rows">{part.rows.map(row=>{const on=rowOn(value,row),version=rowVersion(value,row);
    return <div key={row.id} className={'renovation-tile'+(on?' is-on':'')}>
     <button className="renovation-toggle" aria-pressed={on} disabled={!ready} onClick={()=>onChange(rowToggled(value,row))}><i aria-hidden>{on&&<Check size={13} strokeWidth={3}/>}</i><span>{row.title}</span></button>
     <button className="renovation-look" aria-label={`Look closer: ${row.title}`} title="Look closer" disabled={!ready} onClick={()=>onFocus(version??row.versions?.[0].id??row.id)}><ArrowUpRight size={17}/></button>
     {on&&row.versions&&<div className="renovation-versions" role="group" aria-label={`${row.title} version`}>
      {row.versions.map(v=><button key={v.id} disabled={!ready} aria-pressed={version===v.id} onClick={()=>onChange(rowPicked(value,row,v.id))}>{v.label}</button>)}
     </div>}
     {on&&version==='oakCorner'&&<div className="renovation-versions" role="group" aria-label="Oak Corner doors">
      {[false,true].map(open=><button key={String(open)} disabled={!ready} aria-pressed={!!value.oakDoorsOpen===open} onClick={()=>onChange({...value,oakDoorsOpen:open})}>{open?'Doors open':'Doors closed'}</button>)}
     </div>}
    </div>;})}</div>
  </section>)}
 </div>;
}
