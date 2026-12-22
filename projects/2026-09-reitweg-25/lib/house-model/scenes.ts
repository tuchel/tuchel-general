import {SUN_SITE,sunDirection} from './sun-position';

const showers=[{name:'Perseids',peak:224,radiant:[48,58]},{name:'Geminids',peak:348,radiant:[112,33]},{name:'Quadrantids',peak:3,radiant:[230,49]}];
export const showerOn=(day:number)=>showers.find(s=>Math.abs(s.peak-day)<=2);

export const scenes={
 spring:{label:'Spring',day:115,minutes:475},
 summer:{label:'Summer',day:192,minutes:1190},
 autumn:{label:'Autumn',day:288,minutes:1030},
 winter:{label:'Winter',day:15,minutes:990},
 christmas:{label:'Christmas',day:358,minutes:1010},
 stars:{label:'Night sky',day:224,minutes:1380},
};
/** The Night sky moment draws the sky at this share of the night's own brightness, which is set so that the garden stays
 * legible and leaves the sky grey behind the stars. 1 brings that back. */
export const STARLIT_SKY=.3;
export type Preset=keyof typeof scenes;
export type SceneMode=Preset|'manual'|'live';
export type World={mode:SceneMode;weather?:Conditions;lines:boolean;fire:number};
export const defaultWorld:World={mode:'manual',lines:false,fire:0};
export const fireLevel=(seconds:number)=>Math.max(0,1-(Math.max(seconds,0)/1800)**1.6);

export function localClock(instant=Date.now()){
 const civil=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:SUN_SITE.timeZone,month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',hourCycle:'h23'}).formatToParts(instant).map(p=>[p.type,p.value]));
 // The manual season slider uses the project's 365-day reference year. Keep the real instant for astronomy.
 const day=(Date.UTC(SUN_SITE.year,+civil.month-1,+civil.day)-Date.UTC(SUN_SITE.year,0,0))/864e5;
 return {day,minutes:+civil.hour*60+ +civil.minute,instant};
}

const fields=['temperature_2m','cloud_cover','wind_speed_10m','wind_direction_10m','rain','showers','snowfall','snow_depth'];
export const weatherUrl='https://api.open-meteo.com/v1/forecast?latitude=47.86&longitude=11.29&timeformat=unixtime&wind_speed_unit=ms&current='+fields.join(',');
export function conditions(data:{current?:Record<string,number>},now=Date.now()){
 const c=data.current;
 if(!c||!['time',...fields].every(k=>Number.isFinite(c[k]))||Math.abs(now-c.time*1000)>3600000)throw new Error('Missing or stale conditions');
 const [east,,south]=sunDirection(c.wind_direction_10m+180,0);
 const snowing=c.snowfall>0,raining=!snowing&&c.rain+c.showers>0;
 // Twelve centimetres gives the artist's full winter cover. A dusting is lighter.
 return {time:c.time*1000,temp:c.temperature_2m,cover:c.cloud_cover/100,speed:c.wind_speed_10m,
  bearing:c.wind_direction_10m,wind:[east*c.wind_speed_10m,south*c.wind_speed_10m] as [number,number],
  snowing,raining,rainMM:c.rain+c.showers,snowCM:c.snowfall,depthCM:c.snow_depth*100,snow:Math.min(1,Math.max(snowing?.12:0,c.snow_depth/.12))};
}
export type Conditions=ReturnType<typeof conditions>;
