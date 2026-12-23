'use client';
import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Fan,LocateFixed,Pause,Play,SlidersHorizontal,X} from 'lucide-react';
import {Dialog} from 'radix-ui';
import {Vector3} from 'three';
import type {HouseViewer} from '@/lib/house-model/viewer';
import type {Level} from '@/lib/house-model/site-data';
import {doorsShut,oakDoors,renovationState,type RenovationState} from '@/lib/house-model/renovation-data';
import {study,comfort,designWeek,plant,terminal,systems,groundSystems,winterReserve,type System} from '@/lib/house-model/climate';
import {climateScene,layers,type Layer} from '@/lib/house-model/climate-scene';
import {runs,type Fit} from '@/lib/house-model/joinery';
import './cooling.css';

const kw=(w:number)=>(w/1000).toFixed(1)+' kW';
const time=(t:number)=>String(t%24).padStart(2,'0')+':00';
const names={ground:'Ground',upper:'Upstairs',basement:'Basement'};
const f=(c:number)=>Math.round(c*1.8+32)+'°F';
const targets=['70° / 75°F','75° / 80°F'];
type Props={schematic:boolean;viewer:HouseViewer;level:Level;changes:RenovationState;onClose:()=>void};

function builtInNote(a:Fit,mode:Layer){
 if(mode==='Finished')return a.location+' · '+a.dims;
 if(a.source)return 'Dry supply from the kitchenette · '+Math.round(a.air)+' m³/h · separate extract';
 if(mode==='Service')return '750 mm withdrawal study. '+a.check;
 if(mode==='Airflow')return Math.round(a.air)+' m³/h peak · '+a.speed.toFixed(2)+' m/s at supply · illustrative throw';
 if(mode==='Distribution')return 'To proposed connections · blue supply, copper return, violet drain'+(a.remote?' · green and gold air paths':'');
 return (a.remote?'Remote unit':a.bays===2?'Two sections':'One section')+' · '+kw(a.coil)+' wet duty · '+Math.round(a.water)+' L/h';
}

function FittedDetails({a}:{a:Fit}){
 const machine=a.machine.size.join(' × ')+' mm';
 const pair=a.bays===2;
 return <>
  <Dialog.Description>Fitted cooling · {a.location}</Dialog.Description>
  <div className="cool-metrics">
   <span>{a.remote||a.source?'Room face':'Width × height × depth'}<b>{a.dims}</b></span>
   <span>{a.source?'Shared equipment':'Required coil duty'}<b>{a.source?'Kitchenette':kw(a.coil)}</b></span>
   <span>Air · peak / night<b>{Math.round(a.air)} / {Math.round(a.night)} m³/h</b></span>
   <span>{a.source?'Local return':'Water at 6 / 11°C'}<b>{a.source?'None':Math.round(a.water)+' L/h'}</b></span>
  </div>
  <p>{a.check}</p>
  {a.remote&&<p>The remote cabinet measures {machine}. Confirm both insulated air paths, acoustic lining and service access at the cabinet.</p>}
  {a.id==='landing'&&<p>The kitchenette supplies {Math.round(a.localAir)} m³/h locally and reserves {Math.round(a.air-a.localAir)} m³/h for the shower. Check make-up air for extraction. Coil duty uses the coincident water demand of the kitchenette and guest shower.</p>}
  {a.id==='gallery'&&<p>Both sections are on the west wall. The east wardrobe keeps every drawer and shelf.</p>}
  {(a.id==='west'||a.id==='east')&&<p>The study leaves out the loose desks and chairs. Reserve 750 mm in front of each cabinet for servicing, wherever the desks go.</p>}
  {a.bar&&<p>Both sections sit under the fixed 2.44 m counter. The 270 mm depth leaves about 330 mm on the stool side. Check fan sound, knee clearance and capacity at the full summer load.</p>}
  <h3>Air openings</h3>
  <p>{a.active} mm active width across {pair?'two sections':'one section'} at 60% free area. Supply {a.supply} mm high at {a.speed.toFixed(2)} m/s.{!a.source&&' Return '+a.intake+' mm high at '+a.inlet.toFixed(2)+' m/s.'} Verify air throw, drafts and noise.</p>
  {a.speed>2&&<p><strong>Supply exceeds the 2 m/s design screen. Enlarge the opening or split the duty before selection.</strong></p>}
  {!a.tube?<p>The load stays in the house total. Test a 300 × 65 mm clear duct with 13 mm wrap above the lobby door. Check the tie beam and lintel. Verify the exhaust and make-up air with the door shut. An independent temperature is not guaranteed.</p>:<>
   <h3>Inside the joinery</h3>
   <p>{a.fans} fan positions at {Math.ceil(a.air/a.fans)} m³/h each. {a.bays} wet {pair?'coils':'coil'} with four rows and six passes per row. Allow 750 mm for withdrawal. Test capacity with a loaded filter and measure at the pillow against 25 dB(A).</p>
   <p>{a.circuits} parallel circuits of {a.pathLength.toFixed(2)} m each in Ø9.52 mm copper. Estimated tube and bend loss {(a.coilLoss/1000).toFixed(2)} kPa before headers and valves. Check minimum leaving air of {a.leaving.toFixed(1)}°C.</p>
   <h3>Local connections</h3>
   <p>Ø{a.tube.outside} mm copper pair with {a.tube.insulation} mm radial insulation. {a.tube.velocity.toFixed(2)} m/s at {Math.round(a.tube.gradient)} Pa/m. Allow {a.litres.toFixed(2)} L/h of condensate.</p>
   <table><thead><tr><th>Path</th><th>Diameter¹</th><th>Length</th></tr></thead><tbody>
    {runs(a).map(l=><tr key={l.kind}><td>{l.kind}</td><td>{Math.round(l.radius*2000)} mm</td><td>{l.path.slice(1).reduce((s,p,i)=>s+Math.hypot(...p.map((v,j)=>v-l.path[i][j])),0).toFixed(2)} m</td></tr>)}
   </tbody></table>
   <p>¹ Water and drain include insulation. Air is clear diameter. Local routes end at proposed connections. Confirm risers, supports, floor heating and structural openings. Recalculate the plant circuit after survey.</p>
   <p>{a.localDrain?'Prove a nearby trapped waste.':a.front[1]>=3?'Allow '+Math.ceil(a.fall)+' mm of fall over '+a.length.toFixed(2)+' m in plan at 12 mm/m before fittings.':'Prove a trapped waste or monitored lift.'} Verify drain height, overflow shutoff and vapor seals.</p>
  </>}
  <p>Concept dimensions. Check all clearances and wet-area restrictions on site. The calculated duties still require verified equipment selections.</p>
 </>;
}

export default function CoolingOverlay({schematic,viewer,level,changes,onClose}:Props){
 const [extent,setExtent]=useState<'branch'|'circuit'|'all'>('branch');
 const [schedule,inspect]=useState(false);
 const [original,setOriginal]=useState(false);
 const [scheme,pick]=useState<System>(groundSystems[0]),[mode,show]=useState<Layer>('Finished');
 const [all,includeAll]=useState(false),[output,setOutput]=useState(20);
 const choices=all?systems:groundSystems;
 const [room,choose]=useState('west'),[building,setBuilding]=useState('current');
 const [shade,setShade]=useState(true),[leaky,setLeaky]=useState(false),[eco,setEco]=useState(false);
 const [offsets,setOffsets]=useState<Record<string,number>>({});
 const [hour,setHour]=useState(16),[playing,play]=useState(false),[heat,setHeat]=useState(false);
 const [minimal,minimize]=useState(false);
 const [reset,recenter]=useState(0),[open,setOpen]=useState(false);
 const selected=useMemo(()=>building==='current'?doorsShut(changes):{...renovationState(),kitchen:building==='oak',oakCorner:building==='oak'},[building,changes]);
 const pair=useMemo(()=>(all?[false,true]:[false]).map(economy=>study(selected,economy,shade,leaky,offsets)),[all,selected,shade,leaky,offsets]);
 const st=pair[+eco],r=st.rooms.find(a=>a.id===room)??st.rooms[0],i=st.rooms.indexOf(r);
 const daily=mode==='Summer day',thermal=mode==='Thermal',winter=thermal&&heat;
 // Use the hottest coincident day, keeping the full 24 hours in chronological order.
 const index=st.peakAt-st.peakAt%24+hour;
 const h=r.hours[index],term=terminal(r,h,scheme),offset=offsets[r.id]??0;
 const route=!original&&extent==='circuit'&&r.id!=='guestBath'&&r.id!=='landing'?'branch':extent;
 const scene=useMemo(()=>climateScene(mode,st,r,scheme,index,winter,route,original?undefined:selected),[mode,st,r,scheme,index,winter,route,original,selected]);
 const sizing=useMemo(()=>choices.map(s=>({...plant(st,s),s})),[st,choices]);
 const reserve=winterReserve(st,output);
 const selectedPlant=sizing.find(a=>a.s===scheme)!;
 const {unit:u,supply,net,fit}=scene;
 const width=fit?fit.size[0]/1000:u.width;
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
  if(finished)viewer.serviceDetail(scene.at,scene.eye,width);
  else viewer.serviceFrame(x,y,z,span,angle,scene.detail);
  // The room owns the camera. Preserve the user's orbit while changing the hour or load.
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[viewer,mode,schematic,r.id,finished,x,y,z,span,angle,reset,width]);
 const minute=daily?hour*60+30:870;
 const day=199+Math.floor(index/24);
 useEffect(()=>{viewer.setSun({enabled:true,day,minutes:minute});},[viewer,day,minute]);
 useEffect(()=>{
  if(!daily||!playing||open||schedule)return;
  const timer=setInterval(()=>setHour(t=>(t+1)%24),1600);
  return ()=>clearInterval(timer);
 },[daily,playing,open,schedule]);
 useEffect(()=>{
  const close=(e:KeyboardEvent)=>{if(!open&&!schedule&&e.key==='Escape'&&!(e.target instanceof HTMLSelectElement))onClose();};
  window.addEventListener('keydown',close);
  return ()=>window.removeEventListener('keydown',close);
 },[onClose,open,schedule]);
 const next=(dir:number)=>choose(st.rooms[(i+dir+st.rooms.length)%st.rooms.length].id);
 const distribution=mode==='Distribution';
 const earlier=scheme.delivery==='duct'||scheme.delivery==='dx';
 const dims=Math.round(1000*u.width)+' × 690 × 380 mm';
 const note=thermal||daily?'Load per floor area · teal <15, ochre 15–35, orange 35–60, plum ≥60 W/m².'
  :earlier?'Cost comparison only. The geometry shows the two-pipe ground-source reference.'
  :fit?builtInNote(fit,mode)
  :finished?u.location+' · '+dims
  :mode==='Airflow'?Math.round(u.air)+' m³/h peak · '+u.outletSpeed.toFixed(2)+' m/s through supply slots. Illustrative paths.'
  :mode==='Service'?'750 mm front withdrawal zone. '+u.check
  :distribution?'Blue supply · copper return · violet drain. Insulated tube Ø'+(supply.outside+2*supply.insulation)+' mm at the unit.'
  :'Front row · '+dims+' · '+kw(u.coil)+' wet coil · '+Math.round(u.water)+' L/h';
 return <section className="cooling" aria-label="Cooling study">
  <div ref={pins} className="cool-pins">{scene.pins.map((p,n)=>p.room?
   <button key={n} style={{background:p.color}} aria-pressed={r.id===p.room} aria-label={st.rooms.find(a=>a.id===p.room)?.name+' '+p.text} onClick={()=>choose(p.room!)}>{p.text}</button>
   :<span key={n} style={{background:p.color}}>{p.text}</span>)}</div>
  <div className="cool-top cool-paper">
   <div className="cool-row"><strong aria-label="Cooling" title="Cooling"><Fan size={18}/></strong>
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
   {distribution&&<div className="cool-row cool-route">{(['branch','circuit','all'] as const).map((id,i)=>fit&&id==='circuit'&&r.id!=='guestBath'&&r.id!=='landing'?null:<button key={id} aria-pressed={route===id} onClick={()=>setExtent(id)}>{(fit?['Local','Shared air','All local']:['Branch','To plant','All lines'])[i]}</button>)}</div>}
   <p>{note} <small>· {fit?'Fitted study':'Original pipe study'} · {targets[+eco]} night / day{Object.values(offsets).some(Boolean)?' + room settings':''} · {shade?'shaded':'no screens'}</small></p>
   <div className="cool-row cool-totals">
    <span>{winter?'Zone loss':daily||thermal?'Zone now':'Zone peak'}<b>{kw(winter?r.heat:thermal||daily?h.total:r.peak)}</b></span>
    <span>{winter?'House loss':daily||thermal?'House now':'House peak'}<b>{kw(winter?st.heat:thermal||daily?st.hours[index]:st.peak)}</b></span>
    <Dialog.Root open={schedule} onOpenChange={inspect}>
     <Dialog.Trigger className="cool-switch">Details</Dialog.Trigger>
     <Dialog.Portal>
      <Dialog.Overlay className="cool-scrim"/>
      <Dialog.Content className="cool-sheet cool-paper cool-data">
       <header className="cool-row"><Dialog.Title>{r.name}</Dialog.Title>{!fit&&<Dialog.Description>Original pipe study · {u.location}</Dialog.Description>}<Dialog.Close aria-label="Close details"><X size={20}/></Dialog.Close></header>
       {fit?<FittedDetails a={fit}/>:<>
       <div className="cool-metrics">
        <span>Width × height × depth<b>{dims}</b></span><span>Coil duty<b>{kw(u.coil)}</b></span>
        <span>Air · peak / night<b>{Math.ceil(u.air)} / {Math.ceil(u.night)} m³/h</b></span><span>Water at 6 / 11°C<b>{Math.ceil(u.water)} L/h</b></span>
       </div>
       <p>{u.check} Allow 750 mm in front to remove the filter. Confirm actual doors, wall heating, sleeves and drain levels on site.</p>
       {net.chases.filter(c=>c.id===u.id).map(c=><p key={c.y}>{c.y>3?'Upper':'Ground'} floor pipe enclosure {Math.round(c.w*1000)} × {Math.round(c.d*1000)} mm, {(c.h).toFixed(2)} m high. Allow for finishing and access at bends.</p>)}
       <h3>Inside the joinery</h3>
       <p>{u.fans} fan positions on 170 mm centers. Select each for {Math.ceil(u.air/u.fans)} m³/h at a trial 120 Pa. The four-row coil has {u.circuits} circuit{u.circuits>1?'s':''} with {u.coilLength.toFixed(1)} m of Ø{u.tubeOD} mm tube each and {(u.coilLoss/1000).toFixed(1)} kPa drop. The grille needs {u.inletSpeed.toFixed(2)} m/s at the return and {u.outletSpeed.toFixed(2)} m/s at the supply.</p>
       <p>Allow {kw(u.reheat)} of trim heat and {u.litres.toFixed(2)} L/h condensate. Test {u.leaving.toFixed(1)}°C minimum leaving air. Require a wet-coil selection, sound test and confirmation of humidity control. The custom unit has no certified performance yet. {u.leaving<9&&<strong>Cold air approaches within {(u.leaving-6).toFixed(1)} K of the water. Prove dehumidification at part load.</strong>}</p>
       <h3>Branch to plant</h3>
       <p>Supply and return total {u.length.toFixed(1)} m. The circuit needs an estimated {(u.head/1000).toFixed(1)} kPa including the coil and a 20 kPa valve allowance. Target valve Kv {(u.water/1000/Math.sqrt(.2)).toFixed(2)} m³/h. Gravity route {u.drainLength.toFixed(1)} m to a proposed handoff. Check fall and trap depth.</p>
       <table><thead><tr><th>Line</th><th>OD + wrap¹</th><th>Run</th><th>Flow</th><th>Loss²</th></tr></thead>
        <tbody>{scene.branches.map(p=><tr key={p.id}><td>{p.id}</td><td>{p.outside} + {p.insulation}</td><td>{p.length.toFixed(2)}</td><td>{p.side==='D'?p.flow.toFixed(2):Math.round(p.flow)}</td><td>{p.side==='D'?'Fall':Math.round(p.gradient)}</td></tr>)}</tbody>
       </table>
       <p>¹ Outside diameter and radial insulation in mm. Length in m, flow in L/h. ² Straight pipe in Pa/m. S supply, R return, D condensate.</p>
       <h3>Shared plant</h3>
       <p>{(net.peakFlow/1000).toFixed(2)} m³/h simultaneous for {kw(net.peakFlow*5.815)} gross coil duty, {(net.head/1000).toFixed(1)} kPa to {net.units.find(q=>q.id===net.critical)?.name.toLowerCase()} before plant losses. Allow full cooling on radiant lockout. Verify the buried connection, electrical service, heat rejection and low basement headroom.</p>
       <p>Model checks flag the dining bench and entrance storage for alteration. Check the kitchen cupboards with a glass roof. Changes to glazing, loads or finishes require a fresh fit check. Radiant circuits, ground loops and final waste connections need measured site data.</p>
       </>}
       <Dialog.Close className="cool-compare">Back to room</Dialog.Close>
      </Dialog.Content>
     </Dialog.Portal>
    </Dialog.Root>
    <Dialog.Root open={open} onOpenChange={setOpen}>
     <Dialog.Trigger className="cool-compare"><SlidersHorizontal size={15}/>Compare</Dialog.Trigger>
     <Dialog.Portal>
      <Dialog.Overlay className="cool-scrim"/>
      <Dialog.Content className="cool-sheet cool-paper">
       <header className="cool-row"><Dialog.Title>Cooling & heating</Dialog.Title><Dialog.Description>{st.rooms.length} zones · doors closed</Dialog.Description><Dialog.Close aria-label="Close comparison"><X size={20}/></Dialog.Close></header>
       <label>Installation<select aria-label="Installation" value={original?'original':'fitted'} onChange={e=>{setOriginal(e.target.value==='original');setExtent('branch');}}>
        <option value="fitted">Fitted cabinetry</option><option value="original">Original pipe study</option>
       </select></label>
       {original&&<p>The earlier cabinets and full plant routes are retained for comparison. They do not describe the fitted layout.</p>}
       <label>House<select aria-label="House" value={building} onChange={e=>{setBuilding(e.target.value);if(room==='winter'&&e.target.value==='base')choose('kitchen');}}><option value="current">Current changes</option><option value="base">As built</option><option value="oak">As built + Oak Corner</option></select></label>
       {building==='current'&&oakDoors.some(d=>changes[d])&&<p>Oak Corner sliders are closed for sizing. Cooling pauses locally with the doors open.</p>}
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
       <label>{fit?.source?'Guest shower load test':r.name}<select aria-label="Zone adjustment" value={offset} onChange={e=>setOffsets({...offsets,[r.id]:Number(e.target.value)})}>
        {[-2,-1,0,1,2].map(n=><option key={n} value={n}>{n===0?'House setting':(n>0?'+':'')+n+'°F'}</option>)}
       </select></label>
       <p>{r.area.toFixed(1)} m² floor · {r.glazing.toFixed(1)} m² glass · {kw(r.heat)} winter loss. {fit?.location??u.location}. {fit?.check??u.check}</p>
       <p>At {time(hour)} for {scheme.name.toLowerCase()}, {Math.round(h.solar)} W solar gain, {Math.round(h.sensible)} W sensible cooling and {Math.round(h.latent)} W drying. {Math.round(term.watts)} W radiant and {Math.round(term.flow)} m³/h airflow. Check moisture capacity separately.</p>
       <h3>Installed cost scenarios</h3>
       <p>Earlier allowances in thousands of euros. Reprice custom units and building work. Includes concealment, plant, routes and 15–30% contingency. Excludes screens and subsidies. Prices and bores assume full heating duty without backup. No contractor bids yet.</p>
       {sizing.map(({s,low,high})=><button key={s.id} className="cool-option" aria-pressed={s===scheme} onClick={()=>pick(s)}><b>{s.name}</b><span>€{low}–{high}k</span></button>)}
       <p>{scheme.idea}</p><p>{scheme.risk}</p>
       {scheme.source==='ground'&&<p>Trial total bore length {Math.round(selectedPlant.depths[0])}–{Math.round(selectedPlant.depths[1])} m at 55–35 W/m extracted. Subject to local approval and long-term thermal modeling.</p>}
       {scheme.source!=='split'&&<p>At a 5 K temperature difference the concealed coil design needs {(net.peakFlow/1000).toFixed(2)} m³/h including drying, trim and fan heat. Confirm domestic hot water, pool duty, emitter temperatures and power supply before retiring gas.</p>}
       <p>{earlier?selectedPlant.terminals+' outlet allowances at 450 m³/h each.':fit?'Fitted study with shared guest shower supply and full duty on radiant lockout.':net.units.length+' original coil allowances.'} Combined peak airflow for this scheme {Math.round(selectedPlant.air)} m³/h. Bedroom target ≤25 dB(A) at the pillow at night. Verify with a full-size mock-up.</p>
       <label><input type="checkbox" checked={all} onChange={e=>{
        includeAll(e.target.checked);
        if(!e.target.checked){setEco(false);if(scheme.source!=='ground')pick(groundSystems[0]);}
       }}/> Include earlier systems and warmer targets</label>
       <details><summary>Basis & limitations</summary>
        <p>Plan areas and estimated exposures. Hourly air and thermal mass balance, local July sun, clear skies, 18°C dew point. Transmission through walls, roof and glass uses {leaky?'0.50 / 0.35 / 1.90':'0.30 / 0.22 / 1.40'} W/m²K, plus 10% for thermal bridges and {leaky?'0.8':'0.5'} air changes per hour.</p>
        <p>Temperatures are targets. Survey the envelope, chases, drainage, structural clearances and utilities before selecting plant. These are proposed routes. Confirm wet-room electrical zones, receiver inverts and access. Excludes sauna operation, garage, wine storage and unoccupied plant rooms.</p>
       </details>
       <Dialog.Close className="cool-compare">View {scheme.name.toLowerCase()}</Dialog.Close>
      </Dialog.Content>
     </Dialog.Portal>
    </Dialog.Root>
   </div>
   </>}
   {minimal&&<div className="cool-mini">{r.name} · {kw(winter?r.heat:thermal||daily?h.total:r.peak)}</div>}
  </div>
 </section>;
}
