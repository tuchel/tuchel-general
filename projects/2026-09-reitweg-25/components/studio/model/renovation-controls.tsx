'use client';
import {useEffect,useState} from 'react';
import {Check,ScanSearch} from 'lucide-react';
import {changeMenu,renovationState,rowOn,rowPicked,rowToggled,rowVersion,rowsOn,type ChangeRow,type RenovationId,type RenovationState} from '@/lib/house-model/renovation-data';
/** `highlight`: the plan seen up close, if any. `onHighlight` without one goes back to the view before. */
type Props={value:RenovationState;onChange:(value:RenovationState)=>void;highlight?:RenovationId;onHighlight:(id?:RenovationId)=>void;onCompare:(on:boolean)=>void;ready:boolean};
const has=(row:ChangeRow,id?:RenovationId)=>row.id===id||!!row.versions?.some(v=>v.id===id);
/** One list in three parts. Switching a plan on or off, or picking one of its versions under it, leaves the view alone;
 * Highlight takes the view to the change and back. */
export default function RenovationControls({value,onChange,highlight,onHighlight,onCompare,ready}:Props){
 const count=rowsOn(value),[held,setHeld]=useState(false);
 const hold=(on:boolean)=>{if(on!==held){setHeld(on);onCompare(on);}};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>()=>onCompare(false),[]);
 return <div className="renovation-controls">
  {count>0&&<div className="model-label plan-count"><span>{held?'Without plans':count===1?'1 plan on':`${count} plans on`}</span>
   <button className="model-link plan-compare" aria-pressed={held} disabled={!ready} title="Hold to see the house without any plans" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);hold(true);}} onPointerUp={()=>hold(false)} onPointerCancel={()=>hold(false)} onContextMenu={e=>e.preventDefault()}
    onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();hold(true);}}} onKeyUp={()=>hold(false)} onBlur={()=>hold(false)}>Hold to compare</button>
   <button className="model-link" disabled={!ready} onClick={()=>onChange(renovationState())}>Turn all off</button></div>}
  {changeMenu.map(part=><section key={part.title} aria-label={part.title}>
   <h3>{part.title}</h3>
   {part.rows.map(row=>{const on=rowOn(value,row),version=rowVersion(value,row),seen=on&&has(row,highlight);return <div key={row.id}>
    <div className="plan-row" data-on={on||undefined}>
     <button aria-pressed={on} disabled={!ready} onClick={()=>onChange(rowToggled(value,row))}><i aria-hidden>{on&&<Check size={13} strokeWidth={3}/>}</i>{row.title}</button>
     {on&&<button className="plan-look" aria-pressed={seen} aria-label={`Highlight ${row.title}`} title={seen?'Back to your view':'See this change up close'} disabled={!ready} onClick={()=>onHighlight(seen?undefined:version??row.id)}><ScanSearch size={15} aria-hidden/>Highlight</button>}
    </div>
    {on&&row.versions&&(row.versions.length>1||version==='oakCorner')&&<div className="plan-versions">
     {row.versions.length>1&&<div className="model-tiles model-tiles-low" role="group" aria-label={`${row.title} version`}>{row.versions.map(v=><button key={v.id} aria-pressed={version===v.id} disabled={!ready} onClick={()=>onChange(rowPicked(value,row,v.id))}>{v.label}</button>)}</div>}
     {version==='oakCorner'&&<div className="model-tiles model-tiles-low"><button aria-pressed={!!value.oakDoorsOpen} disabled={!ready} onClick={()=>onChange({...value,oakDoorsOpen:!value.oakDoorsOpen})}>Doors open</button></div>}
    </div>}
   </div>;})}
  </section>)}
 </div>;
}
