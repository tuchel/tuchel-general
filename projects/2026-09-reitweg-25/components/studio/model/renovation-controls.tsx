'use client';
import {Fragment,useEffect,useState,type ReactNode} from 'react';
import {Check,ScanSearch} from 'lucide-react';
import {changeMenu,renovationState,rowOn,rowPicked,rowToggled,rowVersion,rowsOn,type ChangeRow,type RenovationId,type RenovationState} from '@/lib/house-model/renovation-data';
/** `highlight`: the plan seen up close, if any. `onHighlight` without one goes back to the view before. */
type Props={value:RenovationState;onChange:(value:RenovationState)=>void;highlight?:RenovationId;onHighlight:(id?:RenovationId)=>void;onCompare:(on:boolean)=>void;ready:boolean;/** The panel's close button, at the end of the first row. */close?:ReactNode};
const has=(row:ChangeRow,id?:RenovationId)=>row.id===id||!!row.versions?.some(v=>v.id===id);
/** One list in three parts, two plans a row. Switching a plan on or off, or picking one of its versions under it, leaves the view alone;
 * Highlight takes the view to the change and back. */
export default function RenovationControls({value,onChange,highlight,onHighlight,onCompare,ready,close}:Props){
 const count=rowsOn(value),[held,setHeld]=useState(false);
 const hold=(on:boolean)=>{if(on!==held){setHeld(on);onCompare(on);}};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>()=>onCompare(false),[]);
 const line=(row:ChangeRow,wide=false)=>{
  const on=rowOn(value,row),version=rowVersion(value,row),seen=on&&has(row,highlight);
  return <div className="plan-row" data-on={on||undefined} data-wide={wide||undefined}>
   <button aria-pressed={on} disabled={!ready} onClick={()=>onChange(rowToggled(value,row))}><i aria-hidden>{on&&<Check size={12} strokeWidth={3}/>}</i>{row.title}</button>
   {version==='oakCorner'&&<button className="plan-doors" aria-pressed={!!value.oakDoorsOpen} disabled={!ready} onClick={()=>onChange({...value,oakDoorsOpen:!value.oakDoorsOpen})}>Doors open</button>}
   {on&&<button className="plan-look" aria-pressed={seen} aria-label={`Highlight ${row.title}`} title={seen?'Back to your view':'Highlight: see this change up close'} disabled={!ready} onClick={()=>onHighlight(seen?undefined:version??row.id)}><ScanSearch size={16} aria-hidden/><span>Highlight</span></button>}
  </div>;
 };
 const versions=(row:ChangeRow)=>rowOn(value,row)&&row.versions&&row.versions.length>1&&<div className="model-tiles plan-versions" role="group" aria-label={`${row.title} version`}>{row.versions.map(v=><button key={v.id} aria-pressed={rowVersion(value,row)===v.id} disabled={!ready} onClick={()=>onChange(rowPicked(value,row,v.id))}>{v.label}</button>)}</div>;
 return <div className="renovation-controls">
  {changeMenu.map((part,p)=><section key={part.title} aria-label={part.title}>
   {/* The first plan shares its row with the close button; a plan on its own stands beside its heading. */}
   {p===0&&<div className="model-head">{line(part.rows[0],true)}{close}</div>}
   <div className="plan-grid" data-single={part.rows.length===1||undefined}>
    {p===0?versions(part.rows[0]):<h3>{part.title}</h3>}
    {part.rows.slice(p===0?1:0).map(row=><Fragment key={row.id}>{line(row)}{versions(row)}</Fragment>)}
   </div>
  </section>)}
  {count>0&&<div className="model-buttons plan-count">
   <button className="plan-compare" aria-pressed={held} disabled={!ready} title="Hold to see the house without any plans" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);hold(true);}} onPointerUp={()=>hold(false)} onPointerCancel={()=>hold(false)} onContextMenu={e=>e.preventDefault()}
    onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();hold(true);}}} onKeyUp={()=>hold(false)} onBlur={()=>hold(false)}>{held?'Without plans':'Hold to compare'}</button>
   <button disabled={!ready} onClick={()=>onChange(renovationState())}>Turn all off</button></div>}
 </div>;
}
