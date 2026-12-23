'use client';
import {parkPlaces,type ParkPlace} from '@/lib/house-model/park-places';
import {lazy,Suspense,useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {ArrowLeft,ArrowUpRight,Bird,Box,Layers,MapPin,Menu,Sun,X} from 'lucide-react';
import {Dialog} from 'radix-ui';
import {defaultWorld,scenes,type World} from '@/lib/house-model/scenes';
import {SceneControls,useBernried} from './scene-controls';
import RenovationControls from './renovation-controls';
import {WalkJoysticks} from './walk-joysticks';
import {WalkMarker} from './walk-marker';
import {PartDots} from './part-dots';
import {RoomsPanel,LightPanel,MorePanel,floors,type ViewKey,type Weather} from './model-panels';
import {renovations,offered,offeredState,shownOn,renovationState,type RenovationState,type RenovationId} from '@/lib/house-model/renovation-data';
import {places,initialAir,type Place,type AirState} from '@/lib/house-model/experience-data';
import {viewpoints,regions,sourceNotes,photoChecks,planPoint,UPPER_PLAN_X_OFFSET,BASEMENT_PLAN_X_OFFSET,type Level,type Region,type Viewpoint} from '@/lib/house-model/site-data';
import {interiorRooms} from '@/lib/house-model/interior-data';
import {clockLabel,initialSunStudy,sunStudyReading} from '@/lib/house-model/sun-position';
import {snowOn} from '@/lib/house-model/snow-season';
import {rendererSession} from '@/lib/house-model/frame-resources';
import {detectQuality,qualityFromParam,isPhone,tiers,type Quality} from '@/lib/house-model/device-tier';
import type {HouseViewer,TouchKey} from '@/lib/house-model/viewer';
import type {WalkSpot} from '@/lib/house-model/walk-spot';
import type {Where} from '@/lib/house-model/mini-map';

const CoolingOverlay=lazy(()=>import('./cooling-overlay'));
const StudioOverlay=lazy(()=>import('./studio-overlay'));
const MiniMap=lazy(()=>import('./mini-map'));
const InspectionOverlay=lazy(()=>import('./inspection-overlay'));

type Panel='rooms'|'plans'|'light'|'more';
const panelTitles:Record<Panel,string>={rooms:'Rooms',plans:'Plans',light:'Light',more:'Menu'};
/** Late on a September afternoon: warm light on the roofs, long shadows on the meadow. */
/** The narrow layouts of pages/globals.css, where a panel covers the house. */
const PHONE='(max-width:767px),(max-width:950px) and (max-height:500px)';
const START={day:initialSunStudy.day,minutes:initialSunStudy.minutes};
/** 12:30, when the studio opens. */
const STUDIO_MIDDAY=750;
/** Snow mode can be asked for in the address, ?snow=on; out of season it opens on `SNOW_DAY`, the 15th of January. */
const SNOW_DAY=15,asksForSnow=()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('snow')==='on';
/** Rain mode likewise, ?rain=on, on whatever date. */
const asksForRain=()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('rain')==='on'&&!asksForSnow();

/** iPhone Safari in a browser tab: the model is laid out as a scrolling page there (globals.css, data-bars). */
const safariBars=()=>typeof window!=='undefined'&&/iPhone/.test(navigator.userAgent)&&matchMedia('(display-mode: browser)').matches;
/** The status bar stays solid at rest, painted in the page colour and that of a pinned strip at the top edge; both take
 * the colour of the view just below the bar (viewer.ts, `edge`). */
const barColour=(css:string)=>{
 document.documentElement.style.backgroundColor=css;document.body.style.backgroundColor=css;
 const strip=document.querySelector<HTMLElement>('.model-bar-tint');if(strip)strip.style.backgroundColor=css;
};

/** Within the design studio `onNavigate` leads to its other pages; on its own (the public site) the model is the whole site. */
export default function HouseModel({onNavigate}:{onNavigate?:(id:string)=>void}){
 const host=useRef<HTMLDivElement>(null),compass=useRef<HTMLSpanElement>(null),api=useRef<HouseViewer|null>(null),saved=useRef<ReturnType<HouseViewer['snapshot']>|null>(null);
 // Safari can paint behind translucent bars outside the dynamic viewport.
 // iPhone screen dimensions can stay in portrait order after rotation.
 useEffect(()=>{
  const canvas=host.current;
  if(!canvas||!safariBars())return;
  // Safari shows the page behind its bars only when the page scrolls (globals.css, data-bars), so the model sits
  // in a page a runway taller than the screen, scrolled down by that runway.
  const root=document.documentElement,RUNWAY=64;
  root.dataset.bars='scroll';root.style.setProperty('--bars-runway',RUNWAY+'px');
  const strip=document.createElement('div');strip.className='model-bar-tint';strip.setAttribute('aria-hidden','true');document.body.appendChild(strip);
  const fit=()=>{
   const side=innerWidth>innerHeight?Math.min:Math.max,tall=side(screen.width,screen.height);
   canvas.style.setProperty('--phone-height',tall+'px');
   root.style.setProperty('--bars-screen',Math.max(tall,innerHeight)+'px');
   if(Math.abs(scrollY-RUNWAY)>1)scrollTo(0,RUNWAY);
  };
  // The page itself never moves: a swipe may scroll only a panel that has more to show, never the page. (The
  // canvas takes its touches already, touch-action:none.)
  const hold=(e:TouchEvent)=>{
   const at=e.target instanceof Element?e.target:null;
   if(at?.closest('input,textarea,select,[role="slider"]'))return;
   for(let el=at;el&&el!==document.body;el=el.parentElement){
    const c=getComputedStyle(el),can=(o:string)=>o==='auto'||o==='scroll';
    if(can(c.overflowY)&&el.scrollHeight>el.clientHeight+1||can(c.overflowX)&&el.scrollWidth>el.clientWidth+1)return;
   }
   if(e.cancelable)e.preventDefault();
  };
  fit();const late=setTimeout(fit,300);
  window.addEventListener('resize',fit);window.addEventListener('pageshow',fit);
  document.addEventListener('touchmove',hold,{passive:false});
  return()=>{
   clearTimeout(late);window.removeEventListener('resize',fit);window.removeEventListener('pageshow',fit);
   document.removeEventListener('touchmove',hold);
   strip.remove();root.style.backgroundColor='';document.body.style.backgroundColor='';
   delete root.dataset.bars;root.style.removeProperty('--bars-runway');root.style.removeProperty('--bars-screen');
  };
 },[]);
 // The model page renders only in the browser, so presets and URL choices are read at mount.
 const [detected]=useState<Quality>(()=>typeof window==='undefined'?'model':detectQuality());
 // Extreme is for computers; a phone given it in the address runs Detailed, and can choose it in the menu past a warning.
 const [computer]=useState(()=>typeof window!=='undefined'&&!isPhone());
 const [quality,setQuality]=useState<Quality>(()=>{
  if(typeof window==='undefined')return 'model';
  const q=qualityFromParam(new URLSearchParams(window.location.search).get('quality'))??detected;
  return q==='extreme'&&isPhone()?'detailed':q;
 });
 // Smooth motion: Extreme's moving frames at a fixed half size (device-tier.ts, SMOOTH_MOTION), unless turned off (`&motion=steered`).
 const [smooth,setSmooth]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('motion')!=='steered');
 const currentSmooth=useRef(smooth),[session]=useState(rendererSession);
 const [ready,setReady]=useState(false),[failed,setFailed]=useState(false),[materials,setMaterials]=useState<'loading'|'ready'>('ready');
 // The preset that could not run here, when the model dropped to a lighter one.
 const [fellBack,setFellBack]=useState<Quality|false>(false);
 // A part of the house that moves was tapped, or its dot.
 const touchPart=useCallback((key:TouchKey)=>{if(key==='fire')setWorld(w=>({...w,fire:w.fire?0:Date.now()}));else setChanges(c=>({...c,[key]:!c[key]}));},[]);
 const [level,setLevel]=useState<Level>('exterior'),[view,setView]=useState<ViewKey|null>('alps'),levelRef=useRef<Level>('exterior');
 const fly=useRef(()=>{});
 useEffect(()=>{levelRef.current=level;},[level]);
 // The bar takes the view's colour only once the model is drawn, not the blank canvas before.
 const shown=useRef(false);useEffect(()=>{shown.current=ready;},[ready]);
 useEffect(()=>{if(!fellBack||!ready)return;const t=setTimeout(()=>setFellBack(false),9000);return()=>clearTimeout(t);},[fellBack,ready]);
 const [changes,setChanges]=useState<RenovationState>(()=>{
  const ids=typeof window==='undefined'?[]:new URLSearchParams(window.location.search).get('renovations')?.split(',')||[];
  return offeredState(ids);
 });
 // Clouds start off, so the sun's light reads alone while the time of day is scanned.
 const [manualSun,setSun]=useState(()=>asksForSnow()?{...START,day:SNOW_DAY}:START),[clouds,setClouds]=useState(false),[sims,setSims]=useState(false),[air,setAir]=useState<AirState>(initialAir);
 const [manualSnow,setSnowing]=useState(asksForSnow);
 const [manualRain,setRaining]=useState(asksForRain);
 const [settings,setWorld]=useState<World>(defaultWorld),[planets,setPlanets]=useState<string[]>([]);
 const liveMode=settings.mode==='live'&&quality!=='model',bernried=useBernried(liveMode);
 const sun=liveMode?bernried.clock:manualSun;
 const world=useMemo(()=>({...settings,weather:bernried.weather}),[settings,bernried.weather]);
 const snowing=liveMode?!!world.weather?.snowing:manualSnow,raining=liveMode?!!world.weather?.raining:manualRain;
 const drifting=liveMode?(world.weather?.cover??0)>.25:clouds;
 const fire=(lit:boolean)=>{const start=lit?Date.now():0;setWorld(prev=>({...prev,fire:start}));};
 useEffect(()=>{
  if(!settings.fire)return;
  const timer=setTimeout(()=>fire(false),Math.max(0,settings.fire+1800000-Date.now()));
  return ()=>clearTimeout(timer);
 },[settings.fire]);
 const manual=()=>{
  if(liveMode){
   setSun({day:sun.day,minutes:sun.minutes});setSnowing(snowing);setRaining(raining);
  }
  setWorld(prev=>({...prev,mode:'manual'}));
 };
 // Snow falls in winter only. Turned on in another season it takes the date to mid-January, and gives the date back when
 // it stops; a date moved out of the winter stops the snow.
 const summer=useRef<number|undefined>(undefined);
 const letItSnow=(on:boolean)=>{
  if(liveMode||on&&snowOn(sun.day)<=.05)manual();
  if(on&&snowOn(sun.day)<=.05){summer.current=sun.day;setSun({minutes:sun.minutes,day:SNOW_DAY});}
  else if(!on&&summer.current!==undefined&&sun.day===SNOW_DAY)setSun({minutes:sun.minutes,day:summer.current});
  if(!on)summer.current=undefined;
  setSnowing(on);if(on)setRaining(false);
 };
 // Rain or snow, not both: rain turned on stops the snow, and gives back the date the snow took.
 const setDate=(day:number,minutes:number)=>{if(liveMode||day!==sun.day)manual();setSun({day,minutes});if(snowing&&snowOn(day)<=.05){summer.current=undefined;setSnowing(false);}};
 // A place's caption is taken down once the walker leaves where it starts (the viewer reports it), until a place is
 // chosen again.
 const [cooling,setCooling]=useState<HouseViewer|null>(null);
 const [inspecting,setInspecting]=useState<HouseViewer|null>(null);
 // Pilates Design Studio; `?pilates` opens it once the model is ready.
 const [studio,setStudio]=useState<HouseViewer|null>(null);
 const askedStudio=useRef(typeof window!=='undefined'&&new URLSearchParams(window.location.search).has('pilates'));
 const [wandered,setWandered]=useState(false);
 // A place clicked in an overview, offered as the start of a walk; and the walk taken from one.
 const [spot,setSpot]=useState<WalkSpot|undefined>(undefined);
 const walk=useRef<{spot:WalkSpot;yaw:number;/** Begun in a floor's section. */section:boolean}|null>(null);
 const [panel,setPanel]=useState<Panel|null>(null),[highlight,setHighlight]=useState<{id:RenovationId;level:Level;view:ViewKey|null;back:()=>void}|null>(null),[comparing,setComparing]=useState(false),[region,setRegion]=useState<Region|null>(null),[about,setAbout]=useState(false);
 // Touch screens walk with thumbsticks; keyboards with W A S D.
 // The map in the corner, `?map=on`: the viewer reports each drawn frame's place, and the open map draws it.
 const [map,setMap]=useState(()=>typeof window!=='undefined'&&new URLSearchParams(window.location.search).get('map')==='on');
 const where=useRef<Where|null>(null),drawMap=useRef<(()=>void)|null>(null);
 const [touch]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(pointer: coarse)').matches);
 const apply=(v:ViewKey,instant=false)=>{
  const viewer=api.current;if(!viewer)return;
  if(v.startsWith('room:')){
   const r=interiorRooms.find(room=>`room:${room.id}`===v);if(!r)return;
   const [x,z]=planPoint(...r.center);viewer.focus(x+(r.level==='upper'?UPPER_PLAN_X_OFFSET:r.level==='basement'?BASEMENT_PLAN_X_OFFSET:0),z,r.level==='upper'?3.4:r.level==='basement'?-2:.4,r.span);return;
  }
  if(v.startsWith('park:')){viewer.visitPark?.(v.slice(5) as ParkPlace);return;}
  if(v==='spot'){if(walk.current)viewer.walkFrom(walk.current.spot,walk.current.yaw);return;}
  viewer.view(v as Viewpoint|Place,instant);
 };
 // Keep the WebGL context across compatible preset changes. Motion changes stay in the viewer.
 useEffect(()=>{
  let cancelled=false;
  // Detailed can ask more of the graphics memory than a phone browser gives a page; Balanced is the same scene, lighter.
  // Extreme drops to Detailed the same way.
  // Extreme is drawn by three's WebGPU renderer, and needs an adapter for it; `?renderer=webgpu` asks for that renderer at any preset.
  const extreme=quality==='extreme';
  const fail=()=>{
   setInspecting(null);setStudio(null);
   const lighter:Quality|undefined=extreme?'detailed':quality==='detailed'?'balanced':undefined;
   if(!lighter){setFailed(true);return;}
   setFellBack(quality);setReady(false);setQuality(lighter);
   const url=new URL(window.location.href);url.searchParams.set('quality',lighter);window.history.replaceState(null,'',url);
  };
  // Detailed and Extreme show modelled cars, loaded beside the viewer's code; the viewer starts without waiting for them
  // and adds them once its first frame is drawn.
  const cars=tiers[quality].cars==='modelled'?import('@/lib/house-model/car-models').then(m=>m.loadCarModels()).catch(error=>{console.warn('Car models',error);return undefined;}):undefined;
  import('@/lib/house-model/viewer').then(async({createHouseViewer})=>{
   type WebGPUKit=NonNullable<Parameters<typeof createHouseViewer>[1]['webgpu']>;
   const webgpu=extreme||new URLSearchParams(window.location.search).get('renderer')==='webgpu'?await Promise.all([import('three/webgpu'),import('three/tsl'),import('three/addons/objects/SkyMesh.js'),import('three/addons/tsl/display/GTAONode.js'),import('three/addons/tsl/display/BloomNode.js'),(navigator as Navigator&{gpu?:{requestAdapter(options:object):Promise<{limits:Record<string,number>}|null>}}).gpu?.requestAdapter({powerPreference:'high-performance'}).catch(()=>null)]).then(([gpu,tsl,{SkyMesh},{ao},{bloom},adapter])=>extreme&&!adapter?undefined:({ao,bloom,limits:adapter?{maxStorageBufferBindingSize:adapter.limits.maxStorageBufferBindingSize,maxBufferSize:adapter.limits.maxBufferSize}:undefined,WebGPURenderer:gpu.WebGPURenderer,PMREMGenerator:gpu.PMREMGenerator,CubeRenderTarget:gpu.CubeRenderTarget,PhysicalLightingModel:gpu.PhysicalLightingModel,NodeMaterial:gpu.NodeMaterial,QuadMesh:gpu.QuadMesh,SkyMesh,tsl}) as unknown as WebGPUKit).catch(()=>undefined):undefined;
   if(cancelled||!host.current)return;
   if(extreme&&!webgpu){fail();return;}
   try{
    api.current=createHouseViewer(host.current,{
     quality,extremeOnPhone:extreme&&!computer,smooth:currentSmooth.current,session,cars,webgpu,onSelect:r=>{setRegion(r);setPanel(null);},onReady:()=>setReady(true),onError:fail,onAir:setAir,onPlanets:setPlanets,onMaterials:setMaterials,
     edge:safariBars()?{row:()=>-(host.current?.getBoundingClientRect().top??0),colour:css=>{if(shown.current)barColour(css);}}:undefined,
     onWander:setWandered,onHeading:deg=>{if(compass.current)compass.current.style.transform=`rotate(${deg}deg)`;},
     onSpot:next=>{setSpot(next);if(next){setRegion(null);setPanel(null);}},
     onTouch:touchPart,
     onRequest:request=>{if(request==='exit'){fly.current();return;}const next=levelRef.current==='exterior'?'alps':'top';setView(next);setRegion(null);api.current?.view(next);},
     onWhere:at=>{where.current=at;drawMap.current?.();},
    });
   }catch(error){console.warn('3D model',error);fail();}
  }).catch(()=>{if(!cancelled)setFailed(true);});
  return()=>{cancelled=true;api.current?.dispose();api.current=null;};
  // The viewer is rebuilt only for a new preset.
 },[quality,computer,session]);
 useEffect(()=>()=>session.dispose(),[session]);
 // Keep the viewer in step with React state once it is ready (also after a rebuild).
 useEffect(()=>{if(!ready)return;const v=api.current;if(!v)return;v.setLevel(level);v.setRenovations(changes);v.setSun({enabled:true,...sun});
  if(saved.current)v.restore(saved.current);
  else if(view)apply(view,true);
  saved.current=null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[ready]);
 useEffect(()=>{if(ready)api.current?.setRenovations(comparing?renovationState():changes);},[ready,changes,comparing]);
 useEffect(()=>{if(ready)api.current?.setWorld(cooling?defaultWorld:world);},[ready,world,cooling]);
 useEffect(()=>{if(ready&&!cooling)api.current?.setSun({enabled:true,...sun});},[ready,sun,cooling]);
 useEffect(()=>{if(ready)api.current?.setClouds(!cooling&&drifting);},[ready,drifting,cooling]);
 useEffect(()=>{if(ready)api.current?.setSims(!cooling&&sims);},[ready,sims,cooling]);
 useEffect(()=>{if(ready)api.current?.setSnowing(!cooling&&snowing);},[ready,snowing,cooling]);
 useEffect(()=>{if(ready)api.current?.setRaining(!cooling&&raining);},[ready,raining,cooling]);
 // The studio opens on Christmas Eve at midday: snow on the ground (by the date), the garlands up, full daylight. Snow
 // falls only while it flies in (the overlay's onSnowing).
 const openStudio=()=>{
  summer.current=undefined;bernried.clear();
  setWorld({mode:'christmas',fire:Date.now(),lines:false});setRaining(false);
  setSun({day:scenes.christmas.day,minutes:STUDIO_MIDDAY});
  setStudio(api.current);
 };
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{if(ready&&askedStudio.current&&api.current){askedStudio.current=false;openStudio();}},[ready]);
 // Extreme's path tracing waits while a panel or the About dialog is open, so menus stay quick.
 useEffect(()=>{if(ready)api.current?.setInterface(!!panel||about);},[ready,panel,about]);
 useEffect(()=>{
  // Escape closes the panel and gives the focus back to the button that opened it; 1, 2 and 3 open the three.
  const key=(e:KeyboardEvent)=>{
   if(e.key==='Escape'&&spot&&!panel){api.current?.clearSpot();return;}
   if(e.key==='Escape'&&panel){setPanel(null);document.querySelector<HTMLElement>(`[data-panel="${panel}"]`)?.focus();return;}
   if(!ready||e.metaKey||e.ctrlKey||e.altKey||about||cooling||studio||inspecting||(e.target as Element).closest?.('input,textarea,select'))return;
   const p=(['rooms','plans',...(quality==='model'?[]:['light'])] as Panel[])[Number(e.key)-1];if(p)setPanel(now=>now===p?null:p);
  };
  window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
 },[panel,ready,about,cooling,studio,inspecting,quality,spot]);

 const chooseView=(v:ViewKey)=>{
  setRegion(null);setHighlight(null);
  if(v in places&&level!=='exterior'){setLevel('exterior');api.current?.setLevel('exterior');}
  setView(v);apply(v);
 };
 const walkHere=()=>{
  const viewer=api.current;if(!viewer||!spot)return;
  walk.current={spot,yaw:viewer.yaw,section:level!=='exterior'};
  setHighlight(null);setRegion(null);setLevel('exterior');viewer.setLevel('exterior');setView('spot');apply('spot');
 };
 // Out of a walk to the overview over where it ended: the whole house, or that floor's section if the walk began in one.
 const flyOut=()=>{
  const viewer=api.current;if(!viewer)return;
  const to:Level=view==='spot'&&walk.current?.section?viewer.floor:'exterior';
  setRegion(null);setHighlight(null);setLevel(to);setView(null);viewer.flyOut(to);
 };
 useEffect(()=>{fly.current=flyOut;});
 const chooseLevel=(l:Level)=>{
  setRegion(null);setHighlight(null);setLevel(l);api.current?.setLevel(l);
  const next:ViewKey=l==='exterior'?'alps':'top';setView(next);apply(next);
 };
 const chooseScene=(mode:World['mode'])=>{
  const winter=mode==='christmas'||mode==='winter';
  summer.current=undefined;
  bernried.clear();
  setWorld({mode,fire:winter?Date.now():0,lines:mode==='stars'});
  setSnowing(winter);setRaining(false);
  const {day,minutes}=mode==='manual'||mode==='live'?START:scenes[mode];
  setSun({day,minutes});
  if(mode==='stars')chooseView('stargaze');
  else if(mode==='christmas')chooseView('court');
  else if(level!=='exterior'||view==='stargaze')chooseLevel('exterior');
  if(mode!=='live')setPanel(null);
 };
 // A change seen up close, in a cutaway where it is indoors. Asked for by its button only: switching a plan on leaves the
 // view alone. Leaving it goes back to where the first one was asked for.
 const highlightPlan=(id:RenovationId)=>{
  const viewer=api.current;if(!viewer)return;
  const from=highlight??{level,view,back:viewer.keepView()};
  showPlan(id);setHighlight({...from,id});
  if(window.matchMedia(PHONE).matches)setPanel(null);
 };
 const leaveHighlight=()=>{
  if(!highlight){chooseLevel('exterior');return;}
  setRegion(null);setLevel(highlight.level);api.current?.setLevel(highlight.level);setView(highlight.view);highlight.back();setHighlight(null);
 };
 const showPlan=(id:RenovationId)=>{
  setRegion(null);
  const r=renovations.find(item=>item.id===id)!;
  // The arrival wall, the front garage, the guest roof's windows, the master suite's gable and the roof's solar array are
  // seen from outside, each from its own overview.
  // The guest suite's changes are seen from inside it, standing in the bedroom.
  if(id==='guestSuite'){chooseView('guest');return;}
  // The office is seen standing in it, from beside its door.
  if(id==='guestOffice'||id==='guestOfficeBed'){chooseView('guestStudy');return;}
  if(id==='guestTable'){chooseView('kitchenette');return;}
  // The reformer is seen standing in the yoga room.
  if(id==='reformer'){chooseView('yoga');return;}
  // The four-poster is seen standing in the master bedroom.
  if(id==='fourPoster'){chooseView('bedroom');return;}
  if(id==='front'||id==='garage'||id==='skylights'||id==='masterWindows'||id==='alignedGable'||id==='solar'){chooseLevel('exterior');setView(r.view);apply(r.view);return;}
  setLevel('ground');api.current?.setLevel('ground');setView(null);api.current?.focus(r.center[0],r.center[1],.5,r.span);
 };
 const weather:Weather=liveMode?'live':snowing?'snow':raining?'rain':clouds?'clouds':'clear';
 const chooseWeather=(w:Weather)=>{
  if(w==='live'){chooseScene('live');return;}
  if(liveMode)manual();
  letItSnow(w==='snow');if(w!=='snow')setRaining(w==='rain');setClouds(w==='clouds');
 };
 const chooseQuality=(q:Quality)=>{
  if(q===quality)return;setHighlight(null);saved.current=q!=='model'&&quality!=='model'&&!api.current?.eyeLevel?api.current?.snapshot()??null:null;setAir(initialAir);setReady(false);setFailed(false);setFellBack(false);setQuality(q);
  // A phone's Extreme is not kept in the address: opened again, or reloaded by a browser short of memory, the page starts in the phone's own setting.
  const url=new URL(window.location.href);if(q===detected||(q==='extreme'&&!computer))url.searchParams.delete('quality');else url.searchParams.set('quality',q);window.history.replaceState(null,'',url);
 };
 const chooseSmooth=(on:boolean)=>{
  currentSmooth.current=on;api.current?.setSmooth(on);setSmooth(on);
  const url=new URL(window.location.href);if(on)url.searchParams.delete('motion');else url.searchParams.set('motion','steered');window.history.replaceState(null,'',url);
 };
 const chooseMap=(on:boolean)=>{
  setMap(on);
  const url=new URL(window.location.href);if(on)url.searchParams.set('map','on');else url.searchParams.delete('map');window.history.replaceState(null,'',url);
 };
 // A lost 3D view can refuse to restart inside the same page, so a reload loads the page afresh, keeping the renovations.
 const reloadPage=()=>{
  const url=new URL(window.location.href),on=Object.entries(changes).filter(([,value])=>value).map(([id])=>id);
  if(on.length)url.searchParams.set('renovations',on.join(','));else url.searchParams.delete('renovations');
  window.location.replace(url);
 };
 const toggle=(p:Panel)=>setPanel(current=>current===p?null:p);
 const activeCount=offered.filter(r=>shownOn(changes,r.id)).length,realistic=quality!=='model';
 const place=view==='spot'?{label:'On foot',caption:'Standing height'}:view&&view in places?places[view as Place]:view?.startsWith('park:')?parkPlaces[view.slice(5) as ParkPlace]:undefined,room=view?.startsWith('room:')?interiorRooms.find(r=>`room:${r.id}`===view):undefined;
 const reading=sunStudyReading({enabled:true,...sun}),selected=region?regions[region]:undefined;
 const caption=place?{title:place.label,detail:place.caption}:room?{title:room.label,detail:room.detail}:view&&view in viewpoints?{title:level==='exterior'?viewpoints[view as Viewpoint].label:view==='top'?floors.find(f=>f.id===level)!.label:viewpoints[view as Viewpoint].label,detail:level==='exterior'?'':'Walls cut at window height'}:level!=='exterior'?{title:floors.find(f=>f.id===level)!.label,detail:'Walls cut at window height'}:undefined;
 const busy=!!air.message;
 const close=<button className="model-panel-close" aria-label="Close" onClick={()=>setPanel(null)}><X size={18}/></button>;
 return <div className="house-model-page">
  <div className="model-stage">
   <div ref={host} className="model-canvas"/>
   {!ready&&!failed&&<div className="model-loading" role="status"><Box size={30} aria-hidden/><span>{realistic?'Building the house and its setting…':'Assembling the house…'}</span></div>}
   {failed&&<div className="model-error" role="alert"><h3>The 3D view couldn’t start.</h3><p>Reload the model, or open the original plans.</p><button className="btn" onClick={reloadPage}>Reload model</button>{onNavigate&&<button className="text-btn" onClick={()=>onNavigate('plans')}>Open the plans</button>}</div>}
   {cooling&&ready?<Suspense fallback={<div className="model-loading">Calculating room loads…</div>}>
    <CoolingOverlay schematic={!realistic} viewer={cooling} level={level} changes={changes} onClose={()=>setCooling(null)}/>
   </Suspense>:studio&&ready?<Suspense fallback={<div className="model-loading">Opening the studio…</div>}>
    <StudioOverlay viewer={studio} level={level} onClose={()=>setStudio(null)} onSnowing={setSnowing}/>
   </Suspense>:inspecting&&ready?<Suspense fallback={<div className="model-loading">Opening inspection…</div>}>
    <InspectionOverlay viewer={inspecting} level={level} changes={changes} schematic={!realistic} onClose={()=>setInspecting(null)}/>
   </Suspense>:<>
   <div className="model-top">
    {onNavigate&&<button className="model-round model-back" aria-label="Back to the design studio" onClick={()=>onNavigate('studio')}><ArrowLeft size={20}/></button>}
    {caption&&!selected&&!(place&&wandered)&&<div className="model-caption" aria-live="polite"><strong>{caption.title}</strong>{caption.detail&&<span>{caption.detail}</span>}
     {place&&!touch&&<small className="model-walk-hint">Walk with W A S D · Shift to run · drag to look</small>}
    </div>}
    {selected&&<div className="model-caption" aria-live="polite"><strong>{selected.title}</strong><span>{selected.detail}</span>
     <div className="model-caption-links"><a href={'/assets/'+selected.source} target="_blank" rel="noreferrer">Source plan <ArrowUpRight size={13}/></a>{onNavigate&&selected.renovation&&<button className="model-link" onClick={()=>onNavigate(selected.renovation!)}>The renovation <ArrowUpRight size={13}/></button>}</div>
     <button className="model-caption-close" aria-label="Close" onClick={()=>setRegion(null)}><X size={16}/></button>
    </div>}
    <div className="model-top-right">
     {place&&ready&&<button className="model-round model-fly" title="Back to the view from above (Esc)" onClick={flyOut}><Bird size={20} aria-hidden/><span>Fly</span></button>}
     <span className="model-compass" aria-label="Compass; the arrow points north" role="img"><span ref={compass}>N</span></span>
     <button className="model-round" aria-label="Menu" data-panel="more" aria-expanded={panel==='more'} onClick={()=>toggle('more')}><Menu size={20}/></button>
    </div>
   </div>
   {map&&ready&&<Suspense fallback={null}><MiniMap where={where} draw={drawMap} level={level}/></Suspense>}
   {liveMode&&!panel&&!busy&&<div className="model-scene-status" role="status">Bernried · {world.weather?`${world.weather.temp.toFixed(1)} °C`:bernried.error?'Weather unavailable':'Updating…'}</div>}
   {busy&&<div className="model-status" role="status"><div><small>{air.message}</small></div><button onClick={()=>api.current?.breeze?.quiet()}>Close</button></div>}
   {panel&&<section className={'model-panel model-panel-'+panel} role="dialog" aria-label={panelTitles[panel]}>
    {panel==='rooms'&&<RoomsPanel close={close} level={level} view={view} park={!!api.current?.visitPark} onView={v=>{chooseView(v);setPanel(null);}} onLevel={l=>{chooseLevel(l);setPanel(null);}}/>}
    {panel==='plans'&&<RenovationControls value={changes} onChange={setChanges} highlight={highlight?.id} onHighlight={id=>id?highlightPlan(id):leaveHighlight()} onCompare={setComparing} ready={ready&&!failed} close={close}/>}
    {panel==='light'&&<LightPanel close={close} instant={liveMode?bernried.clock.instant:undefined} day={sun.day} minutes={sun.minutes} onChange={setDate} weather={realistic?weather:undefined} offered={['clear',...(tiers[quality].clouds?['clouds' as const]:[]),'rain','snow','live']} onWeather={chooseWeather}
     scene={world.mode} onScene={chooseScene}>
     <SceneControls world={world} error={bernried.error} day={sun.day} dark={reading.elevation< -5} planets={planets} lines={()=>setWorld(prev=>({...prev,lines:!prev.lines}))} visit={v=>{chooseView(v);setPanel(null);}} fire={fire}/>
    </LightPanel>}
    {panel==='more'&&<MorePanel close={close} onStudio={ready&&!busy?()=>{setPanel(null);setRegion(null);openStudio();}:undefined} onCooling={ready&&!busy?()=>{setPanel(null);setRegion(null);setCooling(api.current);}:undefined} onInspect={ready&&!busy?()=>{setPanel(null);setRegion(null);setInspecting(api.current);}:undefined} quality={quality} detected={detected} computer={computer} onQuality={chooseQuality} smooth={smooth} onSmooth={quality==='extreme'&&computer?chooseSmooth:undefined} air={air} heavy={tiers[quality].photographic} sims={sims} onSims={setSims} map={map} onMap={chooseMap}
     onSave={limit=>{setPanel(null);void api.current?.saveImage(limit);}} onBreeze={on=>api.current?.breeze?.breeze(on)} onSound={on=>void api.current?.breeze?.sound(on)} onAbout={()=>{setPanel(null);setAbout(true);}}/>}
   </section>}
   {ready&&!panel&&!comparing&&api.current&&<PartDots viewer={api.current} onTouch={touchPart}/>}
   {spot&&ready&&!panel&&api.current&&<WalkMarker spot={spot} viewer={api.current} onWalk={walkHere}/>}
   {place&&touch&&ready&&!panel&&<WalkJoysticks onChange={(move,look)=>api.current?.joystick(move,look)}/>}
   {ready&&!busy&&(highlight||level!=='exterior')&&<button className="model-leave" onClick={leaveHighlight}><X size={17} aria-hidden/>{level!=='exterior'?'Close cutaway':'Back to your view'}</button>}
   <nav className="model-dock" aria-label="Model controls">
    <button data-panel="rooms" aria-expanded={panel==='rooms'} onClick={()=>toggle('rooms')} disabled={!ready}><MapPin size={20} aria-hidden/><span>Rooms</span></button>
    <button data-panel="plans" aria-expanded={panel==='plans'} onClick={()=>toggle('plans')} disabled={!ready}><Layers size={20} aria-hidden/><span>Plans</span>{activeCount>0&&<b aria-label={`${activeCount} on`}>{activeCount}</b>}</button>
    {realistic&&<button data-panel="light" title={clockLabel(reading.minutes)} aria-expanded={panel==='light'} onClick={()=>toggle('light')} disabled={!ready}><Sun size={20} aria-hidden/><span>Light {clockLabel(reading.minutes)}</span></button>}
   </nav>
   {ready&&realistic&&(fellBack?<div className="model-hint" role="status">{fellBack==='extreme'?'Extreme couldn’t run on this device, so the model is showing Detailed.':'Detailed couldn’t run on this device, so the model is showing Balanced.'}</div>:materials==='loading'&&<div className="model-hint" role="status">Loading surface detail…</div>)}
   </>}
  </div>
  <Dialog.Root open={about} onOpenChange={setAbout}><Dialog.Portal><Dialog.Overlay className="model-about-scrim"/><Dialog.Content className="model-about">
   <Dialog.Title>About this model</Dialog.Title>
   <Dialog.Description>Plan-based geometry, the owner’s photographs and calculated sunlight. It is not a laser scan or a measured survey.</Dialog.Description>
   <div className="model-about-photos">{photoChecks.map(photo=><a key={photo.file} href={'/assets/'+photo.file} target="_blank" rel="noreferrer"><img loading="lazy" src={'/assets/'+photo.file} alt={photo.label}/><span>{photo.label}</span></a>)}</div>
   <ul>{sourceNotes.map(note=><li key={note}>{note}</li>)}
    <li>The garage’s cars are “2026 Tesla Model Y Performance” by BloxBloger (CC BY-NC 4.0) and “FREE 1975 Porsche 911 (930) Turbo” by Lionsharp Studios (CC BY 4.0), both from Sketchfab, scaled to their published lengths and compressed.</li>
    <li>The two figures of Sims Mode are built from MakeHuman’s base mesh, skins and system assets (CC0) and clothes from the MakeHuman community (makehumancommunity.org): the shirt, short trousers and trilby by Elvaerwyn (CC BY); the knee socks by Joel Palmius and the beard by grinsegold (CC0). Their movements are motion captures from Microsoft Rocketbox, © 2020 Microsoft (MIT License). <a href="/assets/models/CREDITS.md" target="_blank" rel="noreferrer">Figure credits</a></li>
    <li>The neighbors’ buildings, and Bernried’s within 900 m, come from the Bavarian survey’s 3D building models (LoD2), © Bayerische Vermessungsverwaltung, geodaten.bayern.de, CC BY 4.0. Bernried’s roof colors are read off an aerial photograph where it shows them; walls, windows and chimneys are estimates. The neighbors’ hedges, fence and shrubs stand only where the owner’s photographs show them, placed to about 2 m. No. 27’s lot is traced from an aerial photograph, to about 1.5 m; its plants’ heights are estimates, and its walls are blank because no photograph shows their windows. The lane beyond the plot follows <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a> (ODbL), by way of Overture Maps.</li>
    <li>The distant land, the Alps included, stands at its true bearing and height as seen from the house, and the country around the garden on its own heights: Copernicus DEM GLO-30, produced using Copernicus WorldDEM-30 © DLR e.V. 2010–2014 and © Airbus Defence and Space GmbH 2014–2018 provided under COPERNICUS by the European Union and ESA; all rights reserved. A few cut-off summits come from Terrain Tiles (Mapzen, on AWS Open Data): Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich. Its colors contain modified Copernicus Sentinel data 2022–2025.</li>
    <li>Bernried Park’s outline, paths, benches, jetty, shore and buildings come from <a href="https://overturemaps.org/" target="_blank" rel="noreferrer">Overture Maps</a>, © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a>, ODbL. Its trees stand where, and as tall as, the canopy height map by Meta and the World Resources Institute (CC BY 4.0) has them; their species are a guess.</li>
    <li>The churches of Bernried, Seeshaupt and Holzhausen, the villages’ houses and the woods round the lake stand where the same two maps have them. The towers’ shapes and heights are read off photographs; the houses’ roofs and colors are a guess.</li>
    <li>The roads round Bernried, the Kochelseebahn, its platform and the road bridge over it follow the same map. Their widths are estimates, and where the masts of the overhead line stand is a guess.</li>
    <li>Live Bernried uses <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> weather estimates for the town. Snow cover, skyglow and meteor showers are illustrative. <a href="/assets/sky-credits.txt" target="_blank" rel="noreferrer">Night sky credits</a></li>
    <li>Surfaces use tileable textures generated to match the photographed cladding, roof slates, oak, limestone and lawn. Sunlight follows the calculated sun for the address; sky light inside rooms is precomputed from the building’s openings.</li></ul>
   <div className="button-row"><a href="/assets/expose.pdf#page=18" target="_blank" rel="noreferrer">Original exposé ↗</a><a href="/assets/house-model-source-notes.json" target="_blank" rel="noreferrer">Model assumptions ↗</a></div>
   <Dialog.Close className="btn">Back to the house</Dialog.Close>
  </Dialog.Content></Dialog.Portal></Dialog.Root>
 </div>;
}
