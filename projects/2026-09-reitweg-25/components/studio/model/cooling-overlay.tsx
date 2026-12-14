'use client';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Fan,LocateFixed,Pause,Play,SlidersHorizontal,X} from 'lucide-react';
import {Dialog} from 'radix-ui';
import {Vector3} from 'three';
import type {HouseViewer} from '@/lib/house-model/viewer';
import type {Level} from '@/lib/house-model/site-data';
import {renovationState,type RenovationState} from '@/lib/house-model/renovation-data';
import {study,comfort,designWeek,plant,terminal,systems,groundSystems,winterReserve,type System} from '@/lib/house-model/climate';
import {climateScene,layers,type Layer} from '@/lib/house-model/climate-scene';
import './cooling.css';

const kw=(w:number)=>(w/1000).toFixed(1)+' kW';
const time=(t:number)=>String(t%24).padStart(2,'0')+':00';
const names={ground:'Ground',upper:'Upstairs',basement:'Basement'};
const f=(c:number)=>Math.round(c*1.8+32)+'°F';
const targets=['70° / 75°F','75° / 80°F'];
type Props={schematic:boolean;viewer:HouseViewer;level:Level;changes:RenovationState;onClose:()=>void};

export default function CoolingOverlay({schematic,viewer,level,changes,onClose}:Props){
 const [scheme,pick]=useState<System>(groundSystems[0]),[mode,show]=useState<Layer>('X-ray');
 const [all,includeAll]=useState(false),[output,setOutput]=useState(20);
 const choices=all?systems:groundSystems;
 const [room,choose]=useState('west'),[building,setBuilding]=useState('current');
 const [shade,setShade]=useState(true),[leaky,setLeaky]=useState(false),[eco,setEco]=useState(false);
 const [offsets,setOffsets]=useState<Record<string,number>>({});
 const [hour,setHour]=useState(16),[playing,play]=useState(false),[heat,setHeat]=useState(false);
 const [minimal,minimize]=useState(false);
 const [reset,recenter]=useState(0),[open,setOpen]=useState(false);
 const selected=useMemo(()=>building==='current'?{...changes,oakDoorsOpen:false}:{...renovationState(),kitchen:building==='oak',oakCorner:building==='oak'},[building,changes]);
 const pair=useMemo(()=>(all?[false,true]:[false]).map(economy=>study(selected,economy,shade,leaky,offsets)),[all,selected,shade,leaky,offsets]);
 const st=pair[+eco],r=st.rooms.find(a=>a.id===room)??st.rooms[0],i=st.rooms.indexOf(r);
 const daily=mode==='Summer day',thermal=mode==='Thermal',winter=thermal&&heat;
 // Use the hottest coincident day, keeping the full 24 hours in chronological order.
 const index=st.peakAt-st.peakAt%24+hour;
 const h=r.hours[index],term=terminal(r,h,scheme),offset=offsets[r.id]??0;
 const scene=useMemo(()=>climateScene(mode,st,r,scheme,index,winter),[mode,st,r,scheme,index,winter]);
 const sizing=useMemo(()=>choices.map(s=>({...plant(st,s),s})),[st,choices]);
 const reserve=winterReserve(st,output);
 const selectedPlant=sizing.find(a=>a.s===scheme)!;
 const pins=useRef<HTMLDivElement>(null);
 const camera=useRef<Parameters<HouseViewer['trackInspection']>[0]>(()=>{});
 useLayoutEffect(()=>{
  const stop=viewer.trackInspection((cam,c)=>camera.current(cam,c));
  return ()=>{viewer.setLevel(level);viewer.setRenovations(changes);stop();};
 },[viewer,level,changes]);
 useLayoutEffect(()=>{viewer.setRenovations(selected);},[viewer,selected]);
 useLayoutEffect(()=>{
  const detach=viewer.services(scene),v=new Vector3();
  camera.current=(cam,canvas)=>{
   if(!pins.current)return;
   const rect=canvas.getBoundingClientRect(),stage=pins.current.getBoundingClientRect();
   const {width,height}=rect;
   const placed:{x:number;y:number;w:number}[]=[];
   const order=scene.pins.map((p,id)=>({...p,id})).sort((a,b)=>Number(b.room===room)-Number(a.room===room));
   for(const p of order){
    const el=pins.current.children[p.id] as HTMLElement;
    if(!el)continue;
    v.copy(p.point).project(cam);
    const x=rect.left-stage.left+(v.x+1)*width/2,y=rect.top-stage.top+(1-v.y)*height/2,w=p.text.length*3.6+10;
    el.hidden=Math.abs(v.z)>1||x<w||x>width-w||y<0||y>height||placed.some(a=>Math.abs(x-a.x)<a.w+w&&Math.abs(y-a.y)<31);
    if(!el.hidden){el.style.transform='translate('+x+'px,'+y+'px) translate(-50%,-50%)';placed.push({x,y,w});}
   }
  };
  viewer.projectInspection();
  return ()=>{detach();scene.dispose();};
 },[scene,viewer,room]);
 const {x,y,z,angle,span}=scene.frame;
 const finished=mode==='Finished';
 useLayoutEffect(()=>{
  viewer.setLevel(finished&&r.floor!=='basement'&&!(schematic&&r.floor==='upper')?'exterior':r.floor);
  if(finished)viewer.serviceDetail(scene.at,scene.eye);
  else viewer.serviceFrame(x,y,z,span,angle);
  // The room owns the camera. Preserve the user's orbit while changing the hour or load.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[viewer,mode,schematic,r.id,finished,x,y,z,span,angle,reset]);
 const minute=daily?hour*60+30:870;
 const day=199+Math.floor(index/24);
 useEffect(()=>{viewer.setSun({enabled:true,day,minutes:minute});},[viewer,day,minute]);
 useEffect(()=>{
  if(!daily||!playing||open)return;
  const timer=setInterval(()=>setHour(t=>(t+1)%24),1600);
  return ()=>clearInterval(timer);
 },[daily,playing,open]);
 useEffect(()=>{
  const close=(e:KeyboardEvent)=>{if(!open&&e.key==='Escape'&&!(e.target instanceof HTMLSelectElement))onClose();};
  window.addEventListener('keydown',close);
  return ()=>window.removeEventListener('keydown',close);
 },[onClose,open]);
 const next=(dir:number)=>choose(st.rooms[(i+dir+st.rooms.length)%st.rooms.length].id);
 const slot=Math.ceil(scene.slot*1000);
 const note=finished?(scene.transom?'Lintel study · ':'Joinery study · ')+slot+' mm equivalent supply gap at 2.5 m/s.'+(slot>45?' Split across longer runs.':'')
  :mode==='Airflow'?Math.round(scene.peakFlow)+' m³/h peak air · blue supply, copper return. Illustrative paths.'
  :mode==='Service'?'Allow 0.9 m clear for removal. Check access, drain fall and leak shutoff.'
  :mode==='Distribution'?(scheme.delivery==='duct'?'Blue supply · copper return air · central drains':scheme.delivery==='dx'?'Blue & copper refrigerant pair · violet drain':'Blue flow · copper return · violet drain')+' · routes unverified'
  :thermal||daily?'Load per floor area · teal <15, ochre 15–35, orange 35–60, plum ≥60 W/m².'
  :r.detail;
 return <section className="cooling" aria-label="Cooling study">
  <div ref={pins} className="cool-pins">{scene.pins.map((p,n)=>p.room?
   <button key={n} style={{background:p.color}} aria-pressed={r.id===p.room} aria-label={st.rooms.find(a=>a.id===p.room)?.name+' '+p.text} onClick={()=>choose(p.room!)}>{p.text}</button>
   :<span key={n} style={{background:p.color}}>{p.text}</span>)}</div>
  <div className="cool-top cool-paper">
   <div className="cool-row"><strong><Fan size={17}/> Cooling</strong>
    <select aria-label="System" value={scheme.id} onChange={e=>pick(choices.find(s=>s.id===e.target.value)!)}>
     {choices.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
    </select>
    <button aria-label="Recenter cooling view" onClick={()=>recenter(n=>n+1)}><LocateFixed size={18}/></button>
    <button aria-label="Close cooling" onClick={onClose}><X size={20}/></button>
   </div>
   <div className="cool-tabs">{layers.map(l=><button key={l} aria-pressed={l===mode} onClick={()=>{show(l);play(false);}}>{l}</button>)}</div>
  </div>
  <div className="cool-bottom cool-paper" data-compact={minimal||undefined}>
   <button aria-label={minimal?'Show zone details':'Hide zone details'} aria-expanded={!minimal} className="cool-handle" onClick={()=>minimize(!minimal)}><span/></button>
   {!minimal&&<>
   <div className="cool-row">
    <button aria-label="Previous room" onClick={()=>next(-1)}><ChevronLeft size={18}/></button>
    <select aria-label="Zone" value={r.id} onChange={e=>choose(e.target.value)}>{st.rooms.map(a=><option key={a.id} value={a.id}>{a.name} · {names[a.floor]}</option>)}</select>
    <button aria-label="Next room" onClick={()=>next(1)}><ChevronRight size={18}/></button>
    {thermal&&<button className="cool-switch" aria-label="Winter heat loss" aria-pressed={heat} onClick={()=>setHeat(!heat)}>{heat?'Winter':'Summer'}</button>}
   </div>
   {(daily||thermal&&!winter)&&<div className="cool-row cool-clock">
    {daily&&<button aria-label={playing?'Pause day':'Play day'} onClick={()=>play(!playing)}>{playing?<Pause size={16}/>:<Play size={16}/>}</button>}
    <b>{time(hour)}</b><input aria-label="Summer hour" type="range" min="0" max="23" value={hour} onChange={e=>{play(false);setHour(+e.target.value);}}/>
    <span>{f(designWeek[index].temp)} out · {f(comfort(hour,eco)+offset/1.8)} set</span>
   </div>}
   <p>{note}</p>
   <div className="cool-row cool-totals">
    <span>{winter?'Zone loss':daily||thermal?'Zone now':'Zone peak'}<b>{kw(winter?r.heat:thermal||daily?h.total:r.peak)}</b></span>
    <span>{winter?'House loss':daily||thermal?'House now':'House peak'}<b>{kw(winter?st.heat:thermal||daily?st.hours[index]:st.peak)}</b></span>
    <Dialog.Root open={open} onOpenChange={setOpen}>
     <Dialog.Trigger className="cool-compare"><SlidersHorizontal size={15}/>Compare</Dialog.Trigger>
     <Dialog.Portal>
      <Dialog.Overlay className="cool-scrim"/>
      <Dialog.Content className="cool-sheet cool-paper">
       <header className="cool-row"><Dialog.Title>Cooling & heating</Dialog.Title><Dialog.Close aria-label="Close comparison"><X size={20}/></Dialog.Close></header>
       <Dialog.Description>Whole-house screening · {st.rooms.length} zones · doors closed</Dialog.Description>
       <label>House<select aria-label="House" value={building} onChange={e=>{setBuilding(e.target.value);if(room==='winter'&&e.target.value==='base')choose('kitchen');}}><option value="current">Current changes</option><option value="base">As built</option><option value="oak">As built + Oak Corner</option></select></label>
       {building==='current'&&changes.oakDoorsOpen&&<p>Oak Corner sliders are closed for sizing. Cooling pauses locally with the doors open.</p>}
       <label><input type="checkbox" checked={shade} onChange={e=>setShade(e.target.checked)}/> Exterior screens on sunlit glass</label>
       <label><input type="checkbox" checked={leaky} onChange={e=>setLeaky(e.target.checked)}/> Test higher heat loss and air leakage</label>
       <h3>Heat wave · 22–36°C outside</h3>
       <div className="cool-grid cool-head"><span>Night / day</span><span>Day peak</span><span>Night</span><span>Peak time</span></div>
       {pair.map((p,j)=><button key={j} className="cool-grid" aria-pressed={eco===!!j} onClick={()=>setEco(!!j)}><b>{targets[j]}</b><span>{kw(p.day)}</span><span>{kw(p.night)}</span><span>{time(p.peakAt)}</span></button>)}
       <p>Night runs 22:00–07:00 with a three-hour pull-down. Coincident peaks include drying to 55% relative humidity. Winter space heat at −14°C is <b>{kw(st.heat)}</b>.</p>
       {scheme.source==='ground'&&<section className="cool-reserve" aria-label="Winter reserve">
        <strong>Winter reserve</strong>
        <label>Heat pump <input type="range" aria-label="Delivered heating output" min="12" max="44" step="1" value={output} aria-valuetext={output+' kW'} onChange={e=>setOutput(+e.target.value)}/><b>{output} kW</b></label>
        <div aria-live="polite">
         <span>Extra at −14°C<b>{kw(reserve.design)}</b></span>
         <span>Extra at −18°C<b>{kw(reserve.cold)}</b></span>
        </div>
        <p>Test net heating output at both temperatures. A boiler or electric heater could cover these gaps. Check hot water and {kw(st.peak)} summer cooling separately.</p>
       </section>}
       <label>{r.name}<select aria-label="Zone adjustment" value={offset} onChange={e=>setOffsets({...offsets,[r.id]:Number(e.target.value)})}>
        {[-2,-1,0,1,2].map(n=><option key={n} value={n}>{n===0?'House setting':(n>0?'+':'')+n+'°F'}</option>)}
       </select></label>
       <p>{r.area.toFixed(1)} m² floor · {r.glazing.toFixed(1)} m² glass · {kw(r.heat)} winter loss. {r.detail}</p>
       <p>At {time(hour)} for {scheme.name.toLowerCase()}, {Math.round(h.solar)} W solar gain, {Math.round(h.sensible)} W sensible cooling and {Math.round(h.latent)} W drying. {Math.round(term.watts)} W radiant and {Math.round(term.flow)} m³/h airflow. Check moisture capacity separately.</p>
       <h3>Installed cost scenarios</h3>
       <p>Gross allowances in thousands of euros. Includes concealment, plant, routes and 15–30% contingency. Excludes screens and subsidies. Prices and bores assume full heating duty without backup. No contractor bids yet.</p>
       {sizing.map(({s,low,high})=><button key={s.id} className="cool-option" aria-pressed={s===scheme} onClick={()=>pick(s)}><b>{s.name}</b><span>€{low}–{high}k</span></button>)}
       <p>{scheme.idea}</p><p>{scheme.risk}</p>
       {scheme.source==='ground'&&<p>Trial total bore length {Math.round(selectedPlant.depths[0])}–{Math.round(selectedPlant.depths[1])} m at 55–35 W/m extracted. Subject to local approval and long-term thermal modeling.</p>}
       {scheme.source!=='split'&&<p>At a 5 K water temperature difference allow {selectedPlant.flow.toFixed(1)} m³/h on the cooling loop. Confirm domestic hot water, pool duty, emitter temperatures and power supply before retiring gas.</p>}
       <p>{selectedPlant.terminals} outlet allowances at 450 m³/h each. Combined peak airflow {Math.round(selectedPlant.air)} m³/h. Bedroom target ≤25 dB(A) at the pillow at night. Verify with a full-size mock-up.</p>
       <label><input type="checkbox" checked={all} onChange={e=>{
        includeAll(e.target.checked);
        if(!e.target.checked){setEco(false);if(scheme.source!=='ground')pick(groundSystems[0]);}
       }}/> Include earlier systems and warmer targets</label>
       <details><summary>Basis & limitations</summary>
        <p>Plan areas and estimated exposures. Hourly air and thermal mass balance, local July sun, clear skies, 18°C dew point. Transmission through walls, roof and glass uses {leaky?'0.50 / 0.35 / 1.90':'0.30 / 0.22 / 1.40'} W/m²K, plus 10% for thermal bridges and {leaky?'0.8':'0.5'} air changes per hour.</p>
        <p>Temperatures are targets. Survey the envelope, chases, drainage, structural clearances and utilities before selecting plant. Individual routes and opening sizes are concepts. Bathrooms use dry-side service zones. Excludes sauna operation, garage, wine storage and unoccupied plant rooms.</p>
       </details>
       <Dialog.Close className="cool-compare">View {scheme.name.toLowerCase()}</Dialog.Close>
      </Dialog.Content>
     </Dialog.Portal>
    </Dialog.Root>
   </div>
   <small>Concept · {targets[+eco]} night / day{Object.values(offsets).some(Boolean)?' + room settings':''} · {shade?'shaded':'no screens'}</small></>}
   {minimal&&<div className="cool-mini">{r.name} · {kw(winter?r.heat:thermal||daily?h.total:r.peak)}</div>}
  </div>
 </section>;
}
