'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {showerOn,localClock,conditions,weatherUrl,type World,type Conditions} from '@/lib/house-model/scenes';
import {clockLabel} from '@/lib/house-model/sun-position';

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

type Props={world:World;error:boolean;fire:(lit:boolean)=>void;lines:()=>void;planets:string[];dark:boolean;day:number;visit:(view:'fireside'|'stargaze'|'court'|'dining'|'living')=>void};
/** What belongs to the weather or moment that is on: the live reading, where Christmas is, what is in the sky, the fire. */
export function SceneControls({world,error,fire,lines,planets,dark,day,visit}:Props){
 const {mode,weather}=world,live=mode==='live';
 const skyLabel=[planets.length?'Above the horizon: '+planets.join(', '):'',showerOn(day)?.name].filter(Boolean).join(' · ');
 const go=(label:string,view:Parameters<Props['visit']>[0])=><button onClick={()=>visit(view)}>{label}<ArrowUpRight size={14} aria-hidden/></button>;
 return <>
  {live&&<p role="status" className="model-note">
   {weather?<>{weather.temp.toFixed(1)} °C · {Math.round(weather.cover*100)}% cloud cover · {bearings[Math.round(weather.bearing/45)%8]} {weather.speed.toFixed(1)} m/s
    {weather.raining&&<> · Rain {weather.rainMM} mm</>}{weather.snowing&&<> · Snowfall {weather.snowCM} cm</>}
    {weather.depthCM>0&&<> · Snow on ground {weather.depthCM.toFixed(1)} cm</>}
    {' '}· Estimate at {clockLabel(localClock(weather.time).minutes)}, </>:error?'Weather unavailable. Showing local time with seasonal defaults. ':'Updating weather… '}
   <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>
  </p>}
  {mode==='christmas'&&<div className="model-buttons">{go('Courtyard','court')}{go('Tree','living')}{go('Dinner','dining')}</div>}
  {dark&&<div className="model-buttons"><button aria-pressed={world.lines} onClick={lines}>Constellations</button>{go('Look up','stargaze')}</div>}
  {dark&&skyLabel&&<p className="model-note">{skyLabel}</p>}
  {!!world.fire&&<div className="model-buttons">{go('Sit by the fire','fireside')}<button title="Burns for 30 minutes" onClick={()=>fire(true)}>Add logs</button></div>}
 </>;
}
