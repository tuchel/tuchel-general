'use client';
import {useMemo,useState,type CSSProperties} from 'react';
import {Sun,Sunrise,Sunset,Moon,Snowflake,CloudRain,Wind,Volume2,VolumeX,Cloud,CloudOff,Building2,Users,Gauge,Fan,ClipboardCheck,PersonStanding,Download,Box,Info,type LucideIcon} from 'lucide-react';
import {Slider} from '@/components/ui/slider';
import {viewpoints,type Level,type Viewpoint} from '@/lib/house-model/site-data';
import type {Place,CaptureState} from '@/lib/house-model/experience-data';
import {interiorRooms} from '@/lib/house-model/interior-data';
import {sheets,mapMarkers,sheetOf,wholeViews,type Sheet} from '@/lib/house-model/view-map';
import {localClock} from '@/lib/house-model/scenes';
import {sunDayEvents,clockLabel,studyDate,sunStudyReading} from '@/lib/house-model/sun-position';
import {snowOn} from '@/lib/house-model/snow-season';
import type {Quality} from '@/lib/house-model/device-tier';
import {PHOTO_LIMIT} from '@/lib/house-model/photo-size';

export const floors:{id:Level;label:string;short:string}[]=[{id:'exterior',label:'Whole house',short:'House'},{id:'ground',label:'Ground floor',short:'Ground'},{id:'upper',label:'Upper floor',short:'Upper'},{id:'basement',label:'Basement',short:'Basement'}];
export type ViewKey=Viewpoint|Place|`room:${string}`;
/** Built but hidden for now: the reference photographs in captions and the room and floor shortcuts above the Views
 * map. Set either to true to show it again. */
export const SHOWN={referencePhotos:false,roomShortcuts:false};

export function ViewsPanel({level,view,onView}:{level:Level;view:ViewKey|null;onView:(v:ViewKey)=>void}){
 const rooms=interiorRooms.filter(r=>r.level===level),whole=level==='exterior';
 const [tab,setTab]=useState<Sheet>(()=>(view&&sheetOf(view))||(level==='ground'||level==='upper'?level:'grounds'));
 const chip=(id:ViewKey,label:string)=><button key={id} className="model-chip" aria-pressed={view===id} onClick={()=>onView(id)}>{label}</button>;
 return <div className="model-panel-body">
  {SHOWN.roomShortcuts&&!whole&&<div className="model-chips">{[chip('top','Whole floor'),...rooms.map(r=>chip(`room:${r.id}`,r.label))]}</div>}
  <div className="view-map-tabs" role="tablist" aria-label="Map">
   {([['grounds','Outside'],['ground','Ground floor'],['upper','Upper floor']] as const).map(([id,label])=><button key={id} role="tab" aria-selected={tab===id} onClick={()=>setTab(id)}>{label}</button>)}
  </div>
  {tab==='grounds'?<ViewMap sheet="grounds" overviews={whole} view={view} onView={onView}>{whole&&<div className="view-map-whole">{wholeViews.map(id=>chip(id,viewpoints[id].label))}</div>}</ViewMap>
   :<ViewMap key={tab} sheet={tab} overviews={false} view={view} onView={onView}/>}
 </div>;
}

/** An exposé plan (a floor map holds the main house and the guest wing) with a dot where each eye-level view stands, its cone the way it looks, and overview arrows on the frame. */
function ViewMap({sheet,overviews,view,onView,children}:{sheet:Sheet;overviews:boolean;view:ViewKey|null;onView:(v:ViewKey)=>void;children?:React.ReactNode}){
 const {src,crop,cover=[]}=sheets[sheet];
 return <figure className="view-map" style={{aspectRatio:`${crop[2]} / ${crop[3]}`}}>
  <svg viewBox={crop.join(' ')} aria-hidden><image href={'/assets/'+src} width="2200" height="1556"/>{cover.map(([x,y,w,h])=><rect key={`${x},${y}`} x={x} y={y} width={w} height={h} fill="#fff"/>)}</svg>
  {mapMarkers(sheet,overviews).map(m=><button key={m.id} className="view-map-marker" data-kind={m.kind} data-side={m.side} aria-pressed={view===m.id} onClick={()=>onView(m.id)}
   style={{left:`${m.x*100}%`,top:`${m.y*100}%`,'--heading':`${m.heading}deg`} as CSSProperties}>
   {m.kind==='eye'&&<span className="view-map-cone" aria-hidden/>}<span className="view-map-pin" aria-hidden/><span className="view-map-label">{m.label}<span className="sr-only">{m.kind==='eye'?', eye level':', from above'}</span></span>
  </button>)}
  {children}
 </figure>;
}

export function FloorPanel({level,onLevel}:{level:Level;onLevel:(l:Level)=>void}){
 return <div className="model-panel-body"><div className="model-floors" role="radiogroup" aria-label="Floor">
  {floors.map(f=><button key={f.id} role="radio" aria-checked={level===f.id} title={f.label} onClick={()=>onLevel(f.id)}>{f.short}</button>)}
 </div></div>;
}

const presets=(events:ReturnType<typeof sunDayEvents>)=>[
 {label:'Morning',icon:Sunrise,minutes:Math.round(events.sunrise.minutes+120)},
 {label:'Midday',icon:Sun,minutes:Math.round(events.peak.minutes)},
 {label:'Golden hour',icon:Sunset,minutes:Math.round(events.sunset.minutes-45)},
 {label:'Dusk',icon:Moon,minutes:Math.round(events.sunset.minutes+25)},
];
/** `snowing`: snow mode, where the detail setting has it; it falls in winter only, so turning it on moves the date there.
 * `raining`: rain mode, on any date. */
export function LightPanel({snowCover,instant,day,minutes,onChange,snowing,onSnowing,raining,onRaining}:{snowCover?:number;instant?:number;day:number;minutes:number;onChange:(day:number,minutes:number)=>void;snowing?:boolean;onSnowing:(on:boolean)=>void;raining?:boolean;onRaining?:(on:boolean)=>void}){
 const events=useMemo(()=>sunDayEvents(day),[day]),reading=sunStudyReading({enabled:true,day,minutes,instant});
 const date=studyDate(day).toLocaleDateString('en-GB',{timeZone:'UTC',day:'numeric',month:'long'});
 const direction=['north','northeast','east','southeast','south','southwest','west','northwest'][Math.round(reading.azimuth/45)%8];
 // "Now" at the house: the date and clock time in Bernried, whatever the viewer's time zone.
 const now=()=>{const local=localClock();onChange(local.day,local.minutes);};
 const sun=reading.apparentElevation< -.833?'Sun below the horizon':`Sun ${reading.apparentElevation.toFixed(0)}°, ${direction}`;
 // The presets sit on the time band where the thumb's centre lands for their time (the thumb is 8 px wide).
 const at=(m:number)=>`calc(${m/1435*100}% + ${(.5-m/1435)*8}px)`;
 return <div className="model-panel-body model-light">
  <div className="model-light-heading"><span>{date}{(snowing||(snowCover??snowOn(day))>.05)&&' · snow'}{raining&&' · rain'}</span><span>{sun}</span>
   {snowing!==undefined&&<button className="model-snow" aria-pressed={snowing} aria-label={snowing?'Stop the snow':'Let it snow'} title={snowing?'Stop the snow':'Let it snow'} onClick={()=>onSnowing(!snowing)}><Snowflake size={15} aria-hidden/></button>}
   {raining!==undefined&&onRaining&&<button className="model-snow model-rain" aria-pressed={raining} aria-label={raining?'Stop the rain':'Let it rain'} title={raining?'Stop the rain':'Let it rain'} onClick={()=>onRaining(!raining)}><CloudRain size={15} aria-hidden/></button>}
   <button className="model-link" onClick={now}>Now</button></div>
  <div className="model-light-time" style={{'--sunrise':`${events.sunrise.minutes/1435*100}%`,'--sunset':`${events.sunset.minutes/1435*100}%`} as React.CSSProperties}>
   <Slider aria-label="Time of day" min={0} max={1435} step={5} value={[minutes]} onValueChange={v=>onChange(day,v[0])}/>
   {presets(events).map(p=><button key={p.label} className="model-light-mark" data-night={p.minutes<events.sunrise.minutes||p.minutes>events.sunset.minutes||undefined} style={{left:at(p.minutes)}}
    aria-label={`${p.label}, ${clockLabel(p.minutes)}`} title={`${p.label} · ${clockLabel(p.minutes)}`} aria-pressed={Math.abs(minutes-p.minutes)<6} onClick={()=>onChange(day,p.minutes)}><p.icon size={12} aria-hidden/></button>)}
  </div>
  <Slider className="model-light-year" aria-label="Day of the year" min={1} max={365} step={1} value={[day]} onValueChange={v=>onChange(v[0],minutes)}/>
  <div className="model-light-months"><span>Jan</span><span>Apr</span><span>Jul</span><span>Oct</span><span>Dec</span></div>
 </div>;
}

export type MoreActions={
 onCooling?:()=>void;
 onInspect?:()=>void;
 onStudio?:()=>void;
 quality:Quality;detected:Quality;onQuality:(q:Quality)=>void;
 /** On a computer Extreme is chosen like any setting; on a phone, past a warning. */
 computer:boolean;
 capture:CaptureState;heavy:boolean;eyeLevel:boolean;
 /** `limit`: the largest PNG within that many bytes. */
 onSave:(limit?:number)=>void;onPhotograph:(panorama:boolean)=>void;onFilm:()=>void;onExport:()=>void;onBreeze:(on:boolean)=>void;onSound:(on:boolean)=>void;onAbout:()=>void;
 /** Whether clouds are shown, where the detail setting has them (Extreme). */
 clouds?:boolean;onClouds:(on:boolean)=>void;
 /** Whether the neighbors' buildings are shown. */
 neighbors:boolean;onNeighbors:(on:boolean)=>void;
 /** Whether the two figures wander the house and grounds (Sims Mode). */
 sims:boolean;onSims:(on:boolean)=>void;
 /** Offered with Extreme on a computer. */
 smooth?:boolean;onSmooth?:(on:boolean)=>void;
};
/** Built but hidden from the More menu for now. Set any to true to offer it again; the handlers stay wired. */
export const MORE_SHOWN={photograph:false,panorama:false,film:false,export:false};
/** Signal-strength bars for the detail settings: more bars, more detail. */
function DetailBars({n}:{n:number}){
 return <svg width="18" height="14" viewBox="0 0 18 14" aria-hidden className="model-detail-bars">{[0,1,2,3].map(i=><rect key={i} x={i*4.6} y={10-i*3.2} width="3.4" height={4+i*3.2} rx="1" data-on={i<n||undefined}/>)}</svg>;
}
function Toggle({on,icon:Icon,offIcon,label,title,onChange}:{on:boolean;icon:LucideIcon;offIcon?:LucideIcon;label:string;title:string;onChange:(on:boolean)=>void}){
 const I=on||!offIcon?Icon:offIcon;
 return <button className="model-toggle" aria-pressed={on} title={title} onClick={()=>onChange(!on)}><I size={18} aria-hidden/><span>{label}</span><i aria-hidden/></button>;
}
export function MorePanel(p:MoreActions){
 const realistic=p.quality!=='model',busy=p.capture.busy||p.capture.recording;
 const [warning,setWarning]=useState(false),labels={extreme:'Extreme',detailed:'Detailed',balanced:'Balanced',model:'Model'} as const;
 const extras=[
  MORE_SHOWN.photograph&&realistic&&p.heavy&&<button key="photo" className="model-row" disabled={busy} onClick={()=>p.onPhotograph(false)}>Photograph<small>path-traced light</small></button>,
  MORE_SHOWN.panorama&&realistic&&p.heavy&&<button key="pano" className="model-row" disabled={busy||!p.eyeLevel} onClick={()=>p.onPhotograph(true)}>360° panorama<small>{p.eyeLevel?'from this view':'eye-level views only'}</small></button>,
  MORE_SHOWN.film&&realistic&&<button key="film" className="model-row" disabled={p.capture.busy} onClick={p.onFilm}>{p.capture.recording?'Finish film':'Film'}<small>20-second orbit</small></button>,
  MORE_SHOWN.export&&realistic&&p.heavy&&<button key="glb" className="model-row" disabled={busy} onClick={p.onExport}>Export 3D model<small>textured GLB for Blender</small></button>,
 ].filter(Boolean);
 return <div className="model-panel-body model-more">
  <div className="model-more-save">
   <span className="model-more-label">Save image</span>
   <button title={p.heavy?'A 3840 px wide PNG of this view':'A PNG at twice the screen size'} onClick={()=>p.onSave()}><Download size={15} aria-hidden/>{p.heavy?'3840 px':'Full size'}</button>
   <button title="The largest PNG that fits in 1 MB, for email and messages" onClick={()=>p.onSave(PHOTO_LIMIT)}><Download size={15} aria-hidden/>1 MB</button>
  </div>
  {extras}
  <span className="model-more-label">Show</span>
  <div className="model-more-toggles" data-four={[realistic,realistic,p.clouds!==undefined,true,true,!!p.onSmooth,!!p.onInspect,!!p.onCooling,!!p.onStudio].filter(Boolean).length===4||undefined}>
   {p.onStudio&&<button className="model-toggle" onClick={p.onStudio} title="Plan the Pilates and yoga studio in the guest wing"><PersonStanding size={18} aria-hidden/><span>Studio</span></button>}
   {p.onCooling&&<button className="model-toggle" onClick={p.onCooling} title="Heating, cooling and concealed systems"><Fan size={18} aria-hidden/><span>Cooling</span></button>}
   {p.onInspect&&<button className="model-toggle" onClick={p.onInspect} title="Explore inspection findings and photographs"><ClipboardCheck size={18} aria-hidden/><span>Inspection</span></button>}
   {realistic&&<Toggle on={p.capture.breeze} icon={Wind} label="Breeze" title="Leaves, grass and water move" onChange={p.onBreeze}/>}
   {realistic&&<Toggle on={p.capture.sound} icon={Volume2} offIcon={VolumeX} label="Sound" title="Garden ambience and fireplace crackle" onChange={p.onSound}/>}
   {p.clouds!==undefined&&<Toggle on={p.clouds} icon={Cloud} offIcon={CloudOff} label="Clouds" title="Drifting clouds and their shadows; off, the sun's light reads alone" onChange={p.onClouds}/>}
   <Toggle on={p.neighbors} icon={Building2} label="Neighbors" title="The neighbors' buildings to the north and south, in plain massing from the state survey" onChange={p.onNeighbors}/>
   <Toggle on={p.sims} icon={Users} label="Sims Mode" title="Two figures in Bavarian dress wander the house and garden" onChange={p.onSims}/>
   {p.onSmooth&&<Toggle on={!!p.smooth} icon={Gauge} label="Smooth motion" title="While the view moves it is drawn at half size and sharpened, so motion stays even; the full picture returns at rest" onChange={p.onSmooth}/>}
  </div>
  <span className="model-more-label">Detail</span>
  <div className="model-segments model-detail" role="radiogroup" aria-label="Detail">
   {(['extreme','detailed','balanced','model'] as const).map((id,i)=><button key={id} role="radio" aria-checked={p.quality===id} title={id==='extreme'?'Path-traced when the camera rests, where the browser has WebGPU; asks a lot of the graphics card':id==='model'?'The simplest drawing, for older devices: no grass, soft shading or reflections':p.detected===id?'Suits this device':undefined} onClick={()=>{if(id==='extreme'&&!p.computer&&p.quality!=='extreme')setWarning(true);else{setWarning(false);p.onQuality(id);}}}>{id==='model'?<Box size={16} aria-hidden/>:<DetailBars n={4-i}/>}<span>{labels[id]}</span>{p.detected===id&&<small aria-label="suits this device" title="Suits this device"/>}</button>)}
  </div>
  {warning&&<div className="model-warning" role="alertdialog" aria-label="Extreme on a phone">
   <p>Extreme is made for a computer’s graphics card. On a phone it can be slow, warm the phone and drain its battery, or make the browser reload the page.</p>
   <div><button onClick={()=>{setWarning(false);p.onQuality('extreme');}}>Use Extreme</button><button onClick={()=>setWarning(false)}>Keep {labels[p.quality]}</button></div>
  </div>}
  <button className="model-link" onClick={p.onAbout}><Info size={13} aria-hidden/>About this model</button>
 </div>;
}
