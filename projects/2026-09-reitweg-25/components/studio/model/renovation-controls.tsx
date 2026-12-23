'use client';
import {Fragment,useEffect,useState,type ReactNode} from 'react';
import {AppWindow,BedDouble,BedSingle,Blinds,Car,Dumbbell,Flower2,Frame,Grid2x2,LampDesk,LayoutDashboard,PanelsTopLeft,ScanSearch,UnfoldHorizontal,Utensils,type LucideIcon} from 'lucide-react';
import {changeMenu,renovationState,rowOn,rowPicked,rowToggled,rowVersion,rowsOn,type ChangeRow,type RenovationId,type RenovationState} from '@/lib/house-model/renovation-data';
/** `highlight`: the plan seen up close, if any. `onHighlight` without one goes back to the view before. */
type Props={value:RenovationState;onChange:(value:RenovationState)=>void;highlight?:RenovationId;onHighlight:(id?:RenovationId)=>void;onCompare:(on:boolean)=>void;ready:boolean;/** The panel's close button, at the end of the first row. */close?:ReactNode};
/** A plan's picture on its button, by the row's id. */
const icons:Partial<Record<RenovationId,LucideIcon>>={kitchen:Flower2,east:PanelsTopLeft,nookWindow:AppWindow,nook:LayoutDashboard,artWall:Frame,masterWindows:Blinds,fourPoster:BedDouble,
 guestOpen:UnfoldHorizontal,reformer:Dumbbell,guestOffice:LampDesk,guestTable:Utensils,guestSuite:BedSingle,skylights:Grid2x2,garage:Car};
const has=(row:ChangeRow,id?:RenovationId)=>row.id===id||!!row.versions?.some(v=>v.id===id);
/** One list in three parts, a button for each plan as in Light, two a row; a plan that is on is filled, with Highlight at
 * its end. Switching a plan on or off, or picking one of its versions under it, leaves the view alone;
 * Highlight takes the view to the change and back. */
export default function RenovationControls({value,onChange,highlight,onHighlight,onCompare,ready,close}:Props){
 const count=rowsOn(value),[held,setHeld]=useState(false);
 const hold=(on:boolean)=>{if(on!==held){setHeld(on);onCompare(on);}};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>()=>onCompare(false),[]);
 const line=(row:ChangeRow)=>{
  const on=rowOn(value,row),version=rowVersion(value,row),seen=on&&has(row,highlight),Icon=icons[row.id];
  return <div className="plan-row" data-on={on||undefined}>
   <button aria-pressed={on} disabled={!ready} onClick={()=>onChange(rowToggled(value,row))}>{Icon&&<Icon size={16} aria-hidden/>}<span data-long={row.title.length>24||undefined}>{row.title}</span></button>
   {on&&<button className="plan-look" aria-pressed={seen} aria-label={`Highlight ${row.title}`} title={seen?'Back to your view':'Highlight: see this change up close'} disabled={!ready} onClick={()=>onHighlight(seen?undefined:version??row.id)}><ScanSearch size={16} aria-hidden/></button>}
  </div>;
 };
 const versions=(row:ChangeRow)=>rowOn(value,row)&&row.versions&&row.versions.length>1&&<div className="model-tiles plan-versions" role="group" aria-label={`${row.title} version`}>{row.versions.map(v=><button key={v.id} aria-pressed={rowVersion(value,row)===v.id} disabled={!ready} onClick={()=>onChange(rowPicked(value,row,v.id))}>{v.label}</button>)}</div>;
 return <div className="renovation-controls">
  {changeMenu.map((part,p)=>{
   // The first plan shares its row with the heading and the close button; a plan on its own stands beside its heading.
   const lead=p===0||part.rows.length===1,rest=lead?part.rows.slice(1):part.rows;
   return <section key={part.title} aria-label={part.title}>
    {lead?<div className={p===0?'model-head':'plan-lead'}><h3>{part.title}</h3>{line(part.rows[0])}{p===0&&close}</div>:<h3>{part.title}</h3>}
    {lead&&versions(part.rows[0])}
    {rest.length>0&&<div className="plan-grid">{rest.map(row=><Fragment key={row.id}>{line(row)}{versions(row)}</Fragment>)}</div>}
   </section>;})}
  {count>0&&<div className="plan-count">
   <button className="model-link plan-compare" aria-pressed={held} disabled={!ready} title="Hold to see the house without any plans" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);hold(true);}} onPointerUp={()=>hold(false)} onPointerCancel={()=>hold(false)} onContextMenu={e=>e.preventDefault()}
    onKeyDown={e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();hold(true);}}} onKeyUp={()=>hold(false)} onBlur={()=>hold(false)}>{held?'Without plans':'Hold to compare'}</button>
   <button className="model-link" disabled={!ready} onClick={()=>onChange(renovationState())}>Turn all off</button></div>}
 </div>;
}
