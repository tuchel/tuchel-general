'use client';
import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,ClipboardCheck,Expand,Layers,LocateFixed,ScanEye,X} from 'lucide-react';
import {Dialog} from 'radix-ui';
import {Vector3,type Camera} from 'three';
import {findings,filterFindings,photoUrl,priorities,stepFinding,type Finding} from '@/lib/house-model/inspection';
import {renovationState,type RenovationState} from '@/lib/house-model/renovation-data';
import type {HouseViewer} from '@/lib/house-model/viewer';
import type {Level} from '@/lib/house-model/site-data';
import './inspection.css';

const floors={upper:'Upper floor',ground:'Ground floor',basement:'Basement',exterior:'Outside'};
const rooms=Array.from(new Set(findings.map(f=>f.room)));
type Props={viewer:HouseViewer;level:Level;changes:RenovationState;schematic:boolean;onClose:()=>void};

// In cutaway views project overhead findings onto the section, keeping the same plan position.
function anchor(f:Finding,overview:boolean){
 const [x,y,z]=f.point;
 const cap={upper:4.1,ground:1.16,basement:-1,exterior:Infinity}[f.level];
 return new Vector3(x,overview?Math.min(y,cap):y,z);
}

function Photos({item}:{item:Finding}){
 const [index,setIndex]=useState(0);
 const count=item.photos.length,alt=item.room+' · '+item.title;
 return <Dialog.Root>
  <Dialog.Trigger className="inspection-thumb" aria-label={'Enlarge photo, '+alt}>
   <img src={photoUrl(item.photos[0])} alt={alt}/>
   <span>{count>1&&count}<Expand size={14}/></span>
  </Dialog.Trigger>
  <Dialog.Portal>
   <Dialog.Overlay className="inspection-scrim"/>
   <Dialog.Content className="inspection-lightbox">
    <Dialog.Close aria-label="Close photo"><X size={21}/></Dialog.Close>
    <img src={photoUrl(item.photos[index])} alt={alt}/>
    <Dialog.Title>{item.title}</Dialog.Title>
    <Dialog.Description>{item.room} · Report p. {item.page}</Dialog.Description>
    {count>1&&<button onClick={()=>setIndex((index+1)%count)}>Photo {index+1} of {count}<ChevronRight size={18}/></button>}
   </Dialog.Content>
  </Dialog.Portal>
 </Dialog.Root>;
}

export default function InspectionOverlay({viewer,level,changes,schematic,onClose}:Props){
 const [severity,setSeverity]=useState(''),[room,setRoom]=useState('');
 const [chosen,choose]=useState(findings[0]),[overview,setOverview]=useState(schematic);
 const filtered=useMemo(()=>filterFindings(findings,severity,room),[severity,room]);
 const item=filtered.includes(chosen)?chosen:filtered[0];
 const [reset,recenter]=useState(0);
 const layer=useRef<HTMLDivElement>(null),card=useRef<HTMLElement>(null),leader=useRef<SVGLineElement>(null);
 const draw=useRef<Parameters<HouseViewer['trackInspection']>[0]>(()=>{});
 // Model omits the upstairs interior with roofs on. Its section shows the room furnishings.
 const sectionOnly=schematic&&item?.level==='upper',map=overview||sectionOnly;
 const pins=useMemo(()=>item?(map?[item,...filtered.filter(f=>f!==item&&f.level===item.level)]:[item]):[],[item,map,filtered]);

 useLayoutEffect(()=>{
  const stop=viewer.trackInspection((camera,canvas)=>draw.current(camera,canvas));
  viewer.setRenovations(renovationState());
  return ()=>{viewer.setLevel(level);viewer.setRenovations(changes);stop();};
 },[viewer,level,changes]);

 useLayoutEffect(()=>{
  if(!item)return;
  viewer.setLevel(map?item.level:'exterior');
  viewer.inspect(anchor(item,map).toArray(),item.eye,map);
 },[item,map,reset,viewer]);

 useLayoutEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if(e.target instanceof HTMLSelectElement||document.querySelector('.inspection-lightbox'))return;
   if(e.key==='Home')recenter(n=>n+1);
   if(e.key==='Escape')onClose();
  };
  window.addEventListener('keydown',key);
  return ()=>window.removeEventListener('keydown',key);
 },[onClose]);

 // Project only on frames the renderer draws. Use the real canvas bounds, including the iPhone overdraw.
 useLayoutEffect(()=>{
  const root=layer.current,box=card.current,line=leader.current;
  if(!root||!box||!line)return;
  const nodes=Array.from(root.querySelectorAll<HTMLButtonElement>('.inspection-pin'));
  const points=pins.map(f=>anchor(f,map)),pos=new Vector3();
  draw.current=(camera:Camera,canvas:HTMLCanvasElement)=>{
   const stage=root.getBoundingClientRect(),rect=canvas.getBoundingClientRect(),panel=box.getBoundingClientRect();
   const visible:{x:number;y:number}[]=[];
   for(const [i,p] of points.entries()){
    pos.copy(p).project(camera);
    const x=rect.left+(pos.x+1)*rect.width/2,y=rect.top+(1-pos.y)*rect.height/2;
    const show=Math.abs(pos.z)<=1&&x>stage.left&&x<stage.right&&y>stage.top&&y<stage.bottom
     &&!visible.some(q=>Math.hypot(q.x-x,q.y-y)<32);
    const node=nodes[i];
    node.hidden=!show;
    if(i===0)line.style.display=show?'':'none';
    if(!show)continue;
    visible.push({x,y});
    node.style.transform='translate('+ (x-stage.left)+'px,'+(y-stage.top)+'px) translate(-50%,-50%)';
    if(i===0){
     line.setAttribute('x1',String(x-stage.left));line.setAttribute('y1',String(y-stage.top));
     line.setAttribute('x2',String(panel.left-stage.left+panel.width/2));line.setAttribute('y2',String(panel.top-stage.top+panel.height/2));
    }
   }
  };
  viewer.projectInspection();
  return ()=>{draw.current=()=>{};};
 },[pins,map,viewer]);

 return <div className="inspection" ref={layer} data-severity={item?.severity}>
  <div className="inspection-bar">
   <strong><ClipboardCheck size={18}/><span>Inspection</span></strong>
   <select aria-label="Filter by severity" value={severity} onChange={e=>setSeverity(e.target.value)}>
    <option value="">All priorities</option>
    {priorities.map(s=><option value={s} key={s}>{s} ({filterFindings(findings,s,room).length})</option>)}
   </select>
   <select aria-label="Filter by room" value={room} onChange={e=>setRoom(e.target.value)}>
    <option value="">All rooms</option>
    {Object.entries(floors).map(([l,label])=><optgroup key={l} label={label}>
     {rooms.filter(r=>findings.some(f=>f.room===r&&f.level===l)).map(r=><option key={r}>{r}</option>)}
    </optgroup>)}
   </select>
   <button aria-label="Exit inspection" title="Exit inspection" onClick={onClose}><X size={20}/></button>
  </div>
  {item?<>
   <svg className="inspection-leader" width="100%" height="100%" aria-hidden><line ref={leader}/></svg>
   {pins.map(f=><button key={f.photos[0]} className="inspection-pin" data-severity={f.severity} aria-current={f===item}
    title={f.title} aria-label={f.room+', '+f.title+', '+f.severity} onClick={()=>{choose(f);if(f===item)recenter(n=>n+1);}}>
    {findings.indexOf(f)+1}
   </button>)}
   <article className="inspection-card" ref={card}>
    <div className="inspection-body">
     <Photos item={item} key={item.photos[0]}/>
     <div aria-live="polite">
      <div className="inspection-meta"><b>{item.severity}</b> · p. {item.page} · {item.scope}</div>
      <h2>{item.title}</h2>
      <strong>{item.room} · {floors[item.level]}</strong>
      <p>{item.note}</p>
     </div>
    </div>
    <div className="inspection-actions">
     <button aria-label="Recenter finding" title="Recenter finding" onClick={()=>recenter(n=>n+1)}><LocateFixed size={18}/></button>
     {sectionOnly?<span title="Use Balanced or higher for the upstairs interior">Cutaway</span>:
      <button title={map?'See this location up close':'Show nearby findings'} onClick={()=>setOverview(!map)}>
       {map?<ScanEye size={17}/>:<Layers size={17}/>}{map?'Detail':'Overview'}
      </button>}
     <button aria-label="Previous finding" disabled={filtered.length<2} onClick={()=>choose(stepFinding(filtered,item,-1))}><ChevronLeft size={19}/></button>
     <span aria-live="polite">{filtered.indexOf(item)+1} / {filtered.length}</span>
     <button aria-label="Next finding" disabled={filtered.length<2} onClick={()=>choose(stepFinding(filtered,item,1))}><ChevronRight size={19}/></button>
    </div>
   </article>
  </>:<div className="inspection-empty" role="status">No findings match these filters.
   <button onClick={()=>{setRoom('');setSeverity('');}}>Clear filters</button>
  </div>}
 </div>;
}
