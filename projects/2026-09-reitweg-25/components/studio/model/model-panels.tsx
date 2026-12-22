'use client';
import {useMemo,useState,type CSSProperties} from 'react';
import {Sun,Sunrise,Sunset,Moon,Sprout,TreeDeciduous,Leaf,Snowflake,CloudRain,Cloud,Radio,Stars,TreePine,Flame,Download,Box,ChevronRight,type LucideIcon} from 'lucide-react';
import {Slider} from '@/components/ui/slider';
import {viewpoints,type Level,type Viewpoint} from '@/lib/house-model/site-data';
import type {Place,AirState} from '@/lib/house-model/experience-data';
import {interiorRooms} from '@/lib/house-model/interior-data';
import {sheets,mapMarkers,sheetOf,wholeViews,type Sheet} from '@/lib/house-model/view-map';
import {localClock,scenes} from '@/lib/house-model/scenes';
import {sunDayEvents,clockLabel,studyDate,sunStudyReading} from '@/lib/house-model/sun-position';
import type {Quality} from '@/lib/house-model/device-tier';
import {parkPlaces,type ParkPlace} from '@/lib/house-model/park-places';
import {PHOTO_LIMIT} from '@/lib/house-model/photo-size';

export const floors:{id:Level;label:string;short:string}[]=[{id:'exterior',label:'Whole house',short:'House'},{id:'ground',label:'Ground floor',short:'Ground'},{id:'upper',label:'Upper floor',short:'Upper'},{id:'basement',label:'Basement',short:'Basement'}];
export type ViewKey=Viewpoint|Place|'spot'|`room:${string}`|`park:${ParkPlace}`;
const FLOOR_TABS:[Level,Sheet|undefined,string][]=[['exterior','grounds','Outside'],['ground','ground','Ground'],['upper','upper','Upper'],['basement',undefined,'Basement']];
/** Where to go: one map a floor, with a pin for each place. A pin flies there and closes the panel; the button under the
 * map opens that floor from above. The basement has no map, so its rooms are a list. */
export function RoomsPanel({level,view,park,onView,onLevel}:{level:Level;/** Whether the park is drawn. */park:boolean;view:ViewKey|null;onView:(v:ViewKey)=>void;onLevel:(l:Level)=>void}){
 const here=view&&sheetOf(view),[floor,setFloor]=useState<Level>(()=>here?FLOOR_TABS.find(t=>t[1]===here)![0]:level);
 const sheet=FLOOR_TABS.find(t=>t[0]===floor)![1];
 return <div className="model-panel-body">
  <div className="model-tabs" role="tablist" aria-label="Floor">{FLOOR_TABS.map(([id,,label])=><button key={id} role="tab" aria-selected={floor===id} onClick={()=>setFloor(id)}>{label}</button>)}</div>
  {sheet?<ViewMap key={sheet} sheet={sheet} view={view} onView={v=>{if(floor==='exterior'&&level!=='exterior')onLevel('exterior');onView(v);}}/>:<div className="model-list">{interiorRooms.filter(r=>r.level===floor).map(r=>
   <button key={r.id} aria-pressed={view===`room:${r.id}`} onClick={()=>{onLevel(floor);onView(`room:${r.id}`);}}>{r.label.replace(/^.*· /,'').replace(/^./,c=>c.toUpperCase())}<ChevronRight size={16} aria-hidden/></button>)}</div>}
  <div className="model-buttons">{floor==='exterior'?wholeViews.map(id=><button key={id} aria-pressed={level==='exterior'&&view===id} onClick={()=>{if(level!=='exterior')onLevel('exterior');onView(id);}}>{viewpoints[id].label}</button>)
   :<button aria-pressed={level===floor&&view==='top'} onClick={()=>onLevel(floor)}>Whole {floor==='basement'?'basement':`${floor} floor`} from above</button>}</div>
  {floor==='exterior'&&park&&<><h3>Bernried Park</h3><div className="model-buttons">{(Object.keys(parkPlaces) as ParkPlace[]).map(id=><button key={id} aria-pressed={view===`park:${id}`} onClick={()=>{if(level!=='exterior')onLevel('exterior');onView(`park:${id}`);}}>{parkPlaces[id].label}</button>)}</div></>}
 </div>;
}

/** An exposé plan (a floor map holds the main house and the guest wing) with a dot where each eye-level view stands, its cone the way it looks, and overview arrows on the frame. */
function ViewMap({sheet,view,onView}:{sheet:Sheet;view:ViewKey|null;onView:(v:ViewKey)=>void}){
 const {src,crop,cover=[]}=sheets[sheet],markers=mapMarkers(sheet,true);
 // A finger anywhere near a pin means the nearest one, so pins that stand close together are as easy to hit as any.
 const nearest=(e:React.MouseEvent<HTMLElement>)=>{
  if(e.detail===0||(e.target as Element).closest('.view-map-label'))return;
  const box=e.currentTarget.getBoundingClientRect(),far=(m:typeof markers[number])=>Math.hypot(m.x*box.width-(e.clientX-box.left),m.y*box.height-(e.clientY-box.top));
  const m=markers.reduce((a,b)=>far(b)<far(a)?b:a);e.stopPropagation();if(far(m)<34)onView(m.id);
 };
 return <figure className="view-map" onClickCapture={nearest} style={{aspectRatio:`${crop[2]} / ${crop[3]}`}}>
  <svg viewBox={crop.join(' ')} aria-hidden><image href={'/assets/'+src} width="2200" height="1556"/>{cover.map(([x,y,w,h])=><rect key={`${x},${y}`} x={x} y={y} width={w} height={h} fill="#fff"/>)}</svg>
  {markers.map(m=><button key={m.id} className="view-map-marker" data-kind={m.kind} data-side={m.side} aria-pressed={view===m.id} onClick={()=>onView(m.id)}
   style={{left:`${m.x*100}%`,top:`${m.y*100}%`,'--heading':`${m.heading}deg`} as CSSProperties}>
   {m.kind==='eye'&&<span className="view-map-cone" aria-hidden/>}<span className="view-map-pin" aria-hidden/><span className="view-map-label">{m.label}<span className="sr-only">{m.kind==='eye'?', eye level':', from above'}</span></span>
  </button>)}
 </figure>;
}

const presets=(events:ReturnType<typeof sunDayEvents>)=>[
 {label:'Morning',icon:Sunrise,minutes:Math.round(events.morning.minutes)},
 {label:'Midday',icon:Sun,minutes:Math.round(events.peak.minutes)},
 {label:'Golden',icon:Sunset,minutes:Math.round(events.golden.minutes)},
 {label:'Dusk',icon:Moon,minutes:Math.round(events.dusk.minutes)},
];
export type Weather='clear'|'clouds'|'rain'|'snow'|'live';
const weathers:[Weather,string,typeof Sun][]=[['clear','Clear',Sun],['clouds','Clouds',Cloud],['rain','Rain',CloudRain],['snow','Snow',Snowflake],['live','Live',Radio]];
const seasons=[['spring',Sprout],['summer',TreeDeciduous],['autumn',Leaf],['winter',Snowflake]] as const;
type Mark={label:string;icon:LucideIcon;value:number;title:string;dark?:boolean};
/** A slider whose band carries buttons: each stands where the thumb's middle (10 px wide) lands for its value, and once
 * the thumb is there it is drawn as the thumb and lets the drag through. */
function Band({name,className,min,max,step,value,marks,near,onChange,style}:{name:string;className:string;min:number;max:number;step:number;value:number;marks:Mark[];near:number;onChange:(v:number)=>void;style?:CSSProperties}){
 const at=(v:number)=>{const p=(v-min)/(max-min);return `calc(${p*100}% + ${(.5-p)*10}px)`;};
 return <div className={`model-band ${className}`} style={style}>
  <Slider aria-label={name} min={min} max={max} step={step} value={[value]} onValueChange={v=>onChange(v[0])}/>
  {marks.map(m=><button key={m.label} aria-label={m.title} title={m.title} aria-pressed={Math.abs(value-m.value)<near} data-dark={m.dark||undefined} style={{left:at(m.value)}} onClick={()=>onChange(m.value)}><m.icon size={16} aria-hidden/></button>)}
 </div>;
}
/** When: the hour on a band of day and night and the day on a band of the year, each with four marks as buttons; and the
 * weather.
 * `weather`: undefined where the picture quality draws none (Model); `offered`: the kinds this quality can draw. */
export function LightPanel({instant,day,minutes,onChange,weather,offered,onWeather,scene,onScene,fire,onFire,children}:{instant?:number;day:number;minutes:number;onChange:(day:number,minutes:number)=>void;weather?:Weather;offered:Weather[];onWeather:(w:Weather)=>void;
 scene:string;onScene:(s:'christmas'|'stars'|'manual')=>void;fire:boolean;onFire:(lit:boolean)=>void;children?:React.ReactNode}){
 const events=useMemo(()=>sunDayEvents(day),[day]),reading=sunStudyReading({enabled:true,day,minutes,instant});
 const direction=['north','northeast','east','southeast','south','southwest','west','northwest'][Math.round(reading.azimuth/45)%8];
 // "Now" at the house: the date and clock time in Bernried, whatever the viewer's time zone.
 const now=()=>{const local=localClock();onChange(local.day,local.minutes);};
 const times=presets(events),mark=times.find(p=>Math.abs(minutes-p.minutes)<6)?.label,high=reading.apparentElevation.toFixed(0);
 const sun=reading.apparentElevation< -.833?'Sun below the horizon':mark?`Sun ${high}°, ${direction}`:`Sun ${high}° high in the ${direction}`;
 const date=studyDate(day),season=seasons.map(s=>s[0]).reduce((a,b)=>{const far=(s:typeof a)=>{const d=Math.abs(scenes[s].day-day);return Math.min(d,365-d);};return far(b)<far(a)?b:a;});
 return <div className="model-panel-body model-light">
  <div className="model-light-heading"><strong>{clockLabel(reading.minutes)}</strong><span>{mark&&<><b>{mark}</b>{' '}</>}{sun}</span><button className="model-link" onClick={now}>Now</button></div>
  <Band name="Time of day" className="model-band-day" min={0} max={1435} step={5} value={minutes} near={6} onChange={v=>onChange(day,v)}
   marks={times.map(p=>({label:p.label,icon:p.icon,value:p.minutes,title:`${p.label}, ${clockLabel(p.minutes)}`,dark:p.minutes>events.sunset.minutes}))}
   style={{'--sunrise':`${events.sunrise.minutes/1435*100}%`,'--sunset':`${events.sunset.minutes/1435*100}%`} as CSSProperties}/>
  <div className="model-label"><span>{scenes[season].label}</span><input type="date" aria-label="Exact day" value={date.toISOString().slice(0,10)} onChange={e=>{const d=e.target.valueAsDate;if(d)onChange(Math.min(365,Math.max(1,Math.round((Date.UTC(date.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())-Date.UTC(date.getUTCFullYear(),0,1))/86400000)+1)),minutes);}}/></div>
  <Band name="Day of the year" className="model-band-year" min={1} max={365} step={1} value={day} near={2} onChange={v=>onChange(v,minutes)}
   marks={seasons.map(([id,icon])=>({label:scenes[id].label,icon,value:scenes[id].day,title:scenes[id].label}))}/>
  {weather&&<><div className="model-label"><span>Weather</span></div>
  <div className="model-tiles" role="group" aria-label="Weather">{weathers.filter(w=>offered.includes(w[0])).map(([id,label,Icon])=><button key={id} aria-pressed={weather===id} title={id==='live'?'The weather in Bernried now, with the time there':undefined} onClick={()=>onWeather(id)}><Icon size={18} aria-hidden/>{label}</button>)}</div>
  <div className="model-label"><span>Moments</span></div>
  <div className="model-tiles model-tiles-wide" role="group" aria-label="Moments">
   <button aria-pressed={scene==='christmas'} onClick={()=>onScene(scene==='christmas'?'manual':'christmas')}><TreePine size={18} aria-hidden/>Christmas</button>
   <button aria-pressed={scene==='stars'} onClick={()=>onScene(scene==='stars'?'manual':'stars')}><Stars size={18} aria-hidden/>Night sky</button>
   <button aria-pressed={fire} onClick={()=>onFire(!fire)}><Flame size={18} aria-hidden/>Fireplace</button>
  </div></>}
  {children}
 </div>;
}

export type MoreActions={
 onCooling?:()=>void;
 onInspect?:()=>void;
 onStudio?:()=>void;
 quality:Quality;detected:Quality;onQuality:(q:Quality)=>void;
 /** On a computer Extreme is chosen like any setting; on a phone, past a warning. */
 computer:boolean;
 air:AirState;heavy:boolean;
 /** `limit`: the largest PNG within that many bytes. */
 onSave:(limit?:number)=>void;onBreeze:(on:boolean)=>void;onSound:(on:boolean)=>void;onAbout:()=>void;
 /** Whether the neighbors' buildings are shown. */
 neighbors:boolean;onNeighbors:(on:boolean)=>void;
 /** Whether the two figures wander the house and grounds (Sims Mode). */
 sims:boolean;onSims:(on:boolean)=>void;
 /** Whether the map in the corner is shown. */
 map:boolean;onMap:(on:boolean)=>void;
 /** Offered with Extreme on a computer. */
 smooth?:boolean;onSmooth?:(on:boolean)=>void;
};
function Switch({on,label,note,onChange}:{on:boolean;label:string;note?:string;onChange:(on:boolean)=>void}){
 return <button className="model-item" role="switch" aria-checked={on} onClick={()=>onChange(!on)}><span>{label}{note&&<small>{note}</small>}</span><i aria-hidden/></button>;
}
/** The corner menu: keep a picture, sound and people, the three studies, then the settings. */
export function MorePanel(p:MoreActions){
 const realistic=p.quality!=='model';
 const [warning,setWarning]=useState(false),labels={extreme:'Extreme',detailed:'Detailed',balanced:'Balanced',model:'Model'} as const;
 const study=(label:string,note:string,open?:()=>void)=>open&&<button className="model-item" onClick={open}><span>{label}<small>{note}</small></span><ChevronRight size={16} aria-hidden/></button>;
 // Model, the simplest drawing, is offered to a device it suits; `?quality=model` asks for it anywhere. Extreme needs WebGPU.
 const levels=(['extreme','detailed','balanced','model'] as const).filter(id=>p.quality===id||p.detected===id||(id==='extreme'?'gpu' in navigator:id!=='model'));
 return <div className="model-panel-body model-more">
  <div className="model-item model-save"><span>Save picture</span>
   <button title={p.heavy?'A 3840 px wide PNG of this view':'A PNG at twice the screen size'} onClick={()=>p.onSave()}><Download size={15} aria-hidden/>Full size</button>
   <button title="The largest PNG that fits in 1 MB, for email and messages" onClick={()=>p.onSave(PHOTO_LIMIT)}><Download size={15} aria-hidden/>1 MB</button>
  </div>
  {realistic&&<Switch on={p.air.sound} label="Sound" onChange={p.onSound}/>}
  <Switch on={p.sims} label="People" onChange={p.onSims}/>
  <h3>Studies</h3>
  {study('Pilates studio','Plan the guest wing room',p.onStudio)}
  {study('Heating and cooling','Systems hidden in the house',p.onCooling)}
  {study('Inspection','Findings and photographs',p.onInspect)}
  <h3>Settings</h3>
  <Switch on={p.map} label="Map" note="Where you are in the house, garden and park" onChange={p.onMap}/>
  <Switch on={p.neighbors} label="Northern neighbors’ houses" onChange={p.onNeighbors}/>
  {realistic&&<Switch on={p.air.breeze} label="Breeze" onChange={p.onBreeze}/>}
  {p.onSmooth&&<Switch on={!!p.smooth} label="Smooth motion" note="Softer while turning, sharp at rest" onChange={p.onSmooth}/>}
  <div className="model-label"><span>Picture quality</span></div>
  <div className="model-tiles model-tiles-low" role="radiogroup" aria-label="Picture quality">
   {levels.map(id=><button key={id} role="radio" aria-checked={p.quality===id} title={p.detected===id?'Suits this device':undefined} onClick={()=>{if(id==='extreme'&&!p.computer&&p.quality!=='extreme')setWarning(true);else{setWarning(false);p.onQuality(id);}}}>{id==='model'&&<Box size={16} aria-hidden/>}{labels[id]}</button>)}
  </div>
  {warning&&<div className="model-warning" role="alertdialog" aria-label="Extreme on a phone">
   <p>Extreme is made for a computer’s graphics card. On a phone it can be slow, warm the phone and drain its battery, or make the browser reload the page.</p>
   <div><button onClick={()=>{setWarning(false);p.onQuality('extreme');}}>Use Extreme</button><button onClick={()=>setWarning(false)}>Keep {labels[p.quality]}</button></div>
  </div>}
  <button className="model-item" onClick={p.onAbout}><span>About this model</span><ChevronRight size={16} aria-hidden/></button>
 </div>;
}
