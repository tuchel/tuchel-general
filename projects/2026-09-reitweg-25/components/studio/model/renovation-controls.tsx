'use client';
import {useState} from 'react';
import {ArrowUpRight,Check,X} from 'lucide-react';
import {changeMenu,renovationState,rowOn,rowPicked,rowToggled,rowVersion,rowsOn,type ChangeRow,type RenovationId,type RenovationState} from '@/lib/house-model/renovation-data';
type Props={value:RenovationState;onChange:(value:RenovationState)=>void;onFocus:(id:RenovationId)=>void;ready:boolean};
const shownVersion=(value:RenovationState,row:ChangeRow)=>rowVersion(value,row)??row.versions?.[0].id??row.id;
/** One list in four parts. A plan switched on is flown to, and the list gives way to a strip (PlanStrip) so the house
 * is in sight; one that is on can be looked at again or switched off here. */
export default function RenovationControls({value,onChange,onFocus,ready}:Props){
 const count=rowsOn(value);
 return <div className="renovation-controls">
  <div className="model-label"><span>{count===0?'The house as it is':count===1?'1 plan on':`${count} plans on`}</span>{count>0&&<button className="model-link" disabled={!ready} onClick={()=>onChange(renovationState())}>Turn all off</button>}</div>
  {changeMenu.map(part=><section key={part.title} aria-label={part.title}>
   {part.rows[0].title!==part.title&&<h3>{part.title}</h3>}
   {part.rows.map(row=>{const on=rowOn(value,row);return <div key={row.id} className="plan-row" data-on={on||undefined}>
    <button aria-pressed={on} disabled={!ready} onClick={()=>{if(on)onChange(rowToggled(value,row));else onFocus(shownVersion(value,row));}}><i aria-hidden>{on&&<Check size={13} strokeWidth={3}/>}</i>{row.title}</button>
    {on&&<button className="plan-look" aria-label={`Show ${row.title}`} disabled={!ready} onClick={()=>onFocus(shownVersion(value,row))}>Show<ArrowUpRight size={15} aria-hidden/></button>}
   </div>;})}
  </section>)}
 </div>;
}
/** The plan being looked at, in one line over the dock: its versions, the house without it while Compare is held, and off. */
export function PlanStrip({id,value,onChange,onCompare,onClose}:{id:RenovationId;value:RenovationState;onChange:(value:RenovationState)=>void;onCompare:(on:boolean)=>void;onClose:()=>void}){
 const [held,setHeld]=useState(false),row=changeMenu.flatMap(part=>part.rows).find(r=>r.id===id||r.versions?.some(v=>v.id===id));
 if(!row||!rowOn(value,row))return null;
 const version=rowVersion(value,row),hold=(on:boolean)=>{if(on!==held){setHeld(on);onCompare(on);}};
 return <section className="plan-strip" aria-label={row.title}>
  <strong>{held?'The house as it is':row.title}</strong>
  {row.versions&&<div className="model-tiles model-tiles-low" role="group" aria-label="Version">{row.versions.map(v=><button key={v.id} aria-pressed={version===v.id} onClick={()=>onChange(rowPicked(value,row,v.id))}>{v.label}</button>)}</div>}
  <div className="plan-strip-actions">
   {version==='oakCorner'&&<button aria-pressed={!!value.oakDoorsOpen} onClick={()=>onChange({...value,oakDoorsOpen:!value.oakDoorsOpen})}>Doors open</button>}
   <button aria-pressed={held} title="Hold to see the house without any plans" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);hold(true);}} onPointerUp={()=>hold(false)} onPointerCancel={()=>hold(false)} onContextMenu={e=>e.preventDefault()}
    onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();hold(true);}}} onKeyUp={()=>hold(false)} onBlur={()=>hold(false)}>Hold to compare</button>
   <button onClick={()=>{onChange(rowToggled(value,row));onClose();}}>Turn off</button>
   <button className="plan-strip-close" aria-label="Close" onClick={onClose}><X size={18}/></button>
  </div>
 </section>;
}
