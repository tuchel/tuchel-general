'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,Flower2,Sun,Leaf,Snowflake,TreePine,Stars,Radio,Flame,Volume2,VolumeX,RotateCcw} from 'lucide-react';
import {showerOn,scenes,localClock,conditions,weatherUrl,type World,type Preset,type Conditions} from '@/lib/house-model/scenes';
import {clockLabel} from '@/lib/house-model/sun-position';
import './scenes.css';

const icons={spring:Flower2,summer:Sun,autumn:Leaf,winter:Snowflake,christmas:TreePine,stars:Stars};
const bearings=['N','NE','E','SE','S','SW','W','NW'];

// Fixed town coordinates. No permission prompt or location/IP lookup. Time and weather have separate cadences.
export function useBernried(enabled:boolean){
 const [weather,setWeather]=useState<Conditions>(),[error,fail]=useState(false);
 const [clock,setClock]=useState(()=>localClock());
 useEffect(()=>{
  if(!enabled)return;
  let closed=false,busy=false,last=0;
  const controller=new AbortController();
  const read=async()=>{
   if(document.hidden||busy)return;
   const now=Date.now();
   setClock(localClock(now));
   if(now-last<900000)return;
   busy=true;last=now;
   const request=new AbortController(),cancel=()=>request.abort();
   controller.signal.addEventListener('abort',cancel);
   const timer=setTimeout(cancel,12000);
   try{
    const response=await fetch(weatherUrl,{signal:request.signal,referrerPolicy:'no-referrer',credentials:'omit'});
    if(!response.ok)throw new Error('Weather unavailable');
    const current=conditions(await response.json());
    if(!closed){setWeather(current);fail(false);}
   }catch{if(!closed){setWeather(undefined);fail(true);}}
   finally{clearTimeout(timer);controller.signal.removeEventListener('abort',cancel);busy=false;}
  };
  const interval=setInterval(read,60000);
  document.addEventListener('visibilitychange',read);
  void read();
  return ()=>{closed=true;controller.abort();clearInterval(interval);document.removeEventListener('visibilitychange',read);};
 },[enabled]);
 return {weather:enabled?weather:undefined,error:enabled&&error,clock,clear:()=>{setWeather(undefined);fail(false);}};
}

type Props={world:World;choose:(id:World['mode'])=>void;error:boolean;sound:boolean;onSound:()=>void;
 fire:(lit:boolean)=>void;lines:()=>void;planets:string[];dark:boolean;day:number;visit:(view:'fireside'|'stargaze'|'court'|'dining'|'living')=>void};
export function SceneControls({world,choose,error,sound,onSound,fire,lines,planets,dark,day,visit}:Props){
 const {mode,weather}=world;
 const live=mode==='live';
 const skyLabel=[planets.length?'Above horizon · '+planets.join(', '):'',showerOn(day)?.name].filter(Boolean).join(' · ');
 return <div className="season-controls">
  <div className="season-title"><strong>Scenes</strong>
   {mode!=='manual'&&<button onClick={()=>choose('manual')}><RotateCcw size={13}/>Reset</button>}
   <button aria-pressed={live} onClick={()=>choose(live?'manual':'live')}><Radio size={15}/>Live Bernried</button>
  </div>
  <div className="season-grid">
   {(Object.keys(scenes) as Preset[]).map(id=>{
    const Icon=icons[id];
    return <button key={id} data-season={id} aria-pressed={id===mode} onClick={()=>choose(id)}><Icon size={17}/>{scenes[id].label}</button>;
   })}
  </div>
  {live&&<p role="status" className="season-readout">
   {weather?<>{weather.temp.toFixed(1)} °C · {Math.round(weather.cover*100)}% cloud cover · {bearings[Math.round(weather.bearing/45)%8]} {weather.speed.toFixed(1)} m/s<br/>
    {weather.raining&&<>Rain {weather.rainMM} mm · </>}{weather.snowing&&<>Snowfall {weather.snowCM} cm · </>}
    {weather.depthCM>0&&<>Snow on ground {weather.depthCM.toFixed(1)} cm · </>}
    Local estimate at {clockLabel(localClock(weather.time).minutes)} · </>:error?'Weather unavailable. Showing local time with seasonal defaults. ':'Updating weather… '}
   <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
  </p>}
  {dark&&<div className="season-sky">
   <button aria-pressed={world.lines} onClick={lines}>Constellations</button>
   <button onClick={()=>visit('stargaze')}>Look up<ArrowUpRight size={13} aria-hidden/></button>
   {skyLabel&&<p>{skyLabel}</p>}
  </div>}
  {mode==='christmas'&&<div className="season-row"><button onClick={()=>visit('court')}>Courtyard<ArrowUpRight size={13} aria-hidden/></button><button onClick={()=>visit('living')}>Tree<ArrowUpRight size={13} aria-hidden/></button><button onClick={()=>visit('dining')}>Dinner<ArrowUpRight size={13} aria-hidden/></button></div>}
  <div className="season-row">
   <button aria-pressed={!!world.fire} onClick={()=>fire(!world.fire)}><Flame size={16}/>Fire</button>
   <button onClick={()=>visit('fireside')}>Hearth<ArrowUpRight size={13} aria-hidden/></button>
   <button aria-pressed={sound} onClick={onSound}>{sound?<Volume2 size={16}/>:<VolumeX size={16}/>}Sound</button>
  </div>
  {!!world.fire&&<p className="season-readout">Burns for 30 minutes · <button onClick={()=>fire(true)}>Add logs</button></p>}
 </div>;
}
