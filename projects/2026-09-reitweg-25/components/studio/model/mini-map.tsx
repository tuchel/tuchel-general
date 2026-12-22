'use client';
import {useEffect,useRef,type RefObject} from 'react';
import park from '@/lib/house-model/park.json';
import neighbors from '@/lib/house-model/neighbors.json';
import {atEdge,BASEMENT,FOOTPRINT,fromHouse,mapFrame,type MapFloor,type Where} from '@/lib/house-model/mini-map';
import {sheets,type Sheet} from '@/lib/house-model/view-map';
import {interiorRooms} from '@/lib/house-model/interior-data';
import {poolOpening} from '@/lib/house-model/pool';
import {BASEMENT_PLAN_X_OFFSET,planPoint,plotOutline,ROAD_WIDTH,streetPoint,type Level,type Point} from '@/lib/house-model/site-data';
import {sunDirection} from '@/lib/house-model/sun-position';

const INK='#26382c',LAND='#dfe6d6',PARK='#d0dec1',LAWN='#cfdfc8',TREE='#a3bd92',PATH='#fbf8ef',LANE='#f6f3ea',WATER='#a9c9d8',WALL='#85877f',ROOM='#f0ede6',YOU='#a34b31';
/** Pixels a metre the floor plans are kept at, enough for the closest map on a sharp screen. */
const FINE=20;
/** On the site plan (sheet pixels, view-map.ts), painted over as lawn: its pool, which the model has where the aerial photograph shows it, and the lines to its captions. */
const PAINTED=[[840,872,288,94],[993,262,16,184],[560,962,22,150]];
const pairs=(flat:number[]):Point[]=>Array.from({length:flat.length/2},(_,i)=>[flat[i*2],flat[i*2+1]]);
const line=(points:Point[],closed=false)=>{const p=new Path2D();points.forEach(([x,z],i)=>i?p.lineTo(x,z):p.moveTo(x,z));if(closed)p.closePath();return p;};
const all=(parts:Path2D[])=>{const p=new Path2D();for(const part of parts)p.addPath(part);return p;};

/** What never changes, in metres: the lake east of its shore, the park, its paths and trees, the lane, the plot. */
function country(){
 const [south,north]=park.shore.map(pairs),trees=new Path2D(),list=new Int16Array(Uint8Array.from(atob(park.trees),c=>c.charCodeAt(0)).buffer);
 for(let i=0;i<list.length;i+=4){const x=list[i]/10,z=list[i+1]/10,r=(list[i+3]&4095)/10;trees.moveTo(x+r,z);trees.arc(x,z,r,0,7);}
 return {
  lake:line([[north[0][0],-3000],...north,...south,[south[south.length-1][0],4000],[4000,4000],[4000,-3000]],true),
  park:line(pairs(park.outline),true),trees,paths:park.paths.map(([wide,...rest])=>({wide,path:line(pairs(rest))})),
  piers:all(park.piers.map(p=>line(pairs(p)))),
  buildings:all([...park.buildings,...neighbors.buildings.map(b=>b.footprint)].map(f=>line(pairs(f),true))),
  lane:line(Array.from({length:91},(_,i)=>streetPoint(-180+i*4))),plot:line(plotOutline,true),
  house:all(FOOTPRINT.map(f=>line(f,true))),basement:all(BASEMENT.map(f=>line(f,true))),
 };
}
/** A plan's crop at `FINE` pixels a metre, and where it lies in the model. */
type Plan={image:HTMLCanvasElement;x:number;z:number;width:number;height:number};
async function loadPlan(sheet:Sheet):Promise<Plan>{
 const {src,crop:[cx,cy,cw,ch],toSheet}=sheets[sheet],image=new Image();image.src='/assets/'+src;await image.decode();
 const [ox,oz]=toSheet(0,0),scale=toSheet(1,0)[0]-ox,x=(cx-ox)/scale,z=(cy-oz)/scale,width=cw/scale,height=ch/scale;
 const canvas=document.createElement('canvas'),fine=Math.min(FINE,scale);canvas.width=Math.round(width*fine);canvas.height=Math.round(height*fine);
 const c=canvas.getContext('2d')!;c.imageSmoothingQuality='high';c.drawImage(image,cx,cy,cw,ch,0,0,canvas.width,canvas.height);
 if(sheet==='grounds'){c.setTransform(fine/scale,0,0,fine/scale,-cx*fine/scale,-cy*fine/scale);c.fillStyle=LAWN;for(const [px,pz,w,h] of PAINTED)c.fillRect(px,pz,w,h);}
 return {image:canvas,x,z,width,height};
}
const floorNames:Record<MapFloor,string>={basement:'basement',ground:'ground floor',upper:'upper floor'};

/** The map in the corner: the plans round the house, the park to the lake, and a mark where the camera is, pointing the way it looks. */
export default function MiniMap({where,draw,level}:{where:RefObject<Where|null>;draw:RefObject<(()=>void)|null>;level:Level}){
 const canvas=useRef<HTMLCanvasElement>(null),floor=useRef(level);
 useEffect(()=>{floor.current=level;draw.current?.();},[level,draw]);
 useEffect(()=>{
  const view=canvas.current!,c=view.getContext('2d')!,land=country(),plans:Partial<Record<Sheet,Plan>>={},asked=new Set<Sheet>();
  let closed=false,last='';
  const plan=(sheet:Sheet)=>{
   if(!asked.has(sheet)){asked.add(sheet);loadPlan(sheet).then(p=>{if(closed)return;plans[sheet]=p;last='';paint();}).catch(()=>{});}
   return plans[sheet];
  };
  const [nx,,nz]=sunDirection(0,0);
  const paint=()=>{
   const at=where.current,size=view.clientWidth;if(!at||!size)return;
   const f=mapFrame(at,floor.current),k=size/f.span,ratio=Math.min(3,devicePixelRatio||1);
   // The view redraws many times where it stands; the map only when something on it moves.
   const now=[f.x*k,f.z*k,at.x*k,at.z*k,at.heading*20,k*10].map(v=>v.toFixed(1)).join()+f.floor+size+ratio;if(now===last)return;last=now;
   if(view.width!==Math.round(size*ratio))view.width=view.height=Math.round(size*ratio);
   const metres=()=>c.setTransform(k*ratio,0,0,k*ratio,(size/2-f.x*k)*ratio,(size/2-f.z*k)*ratio),pixels=()=>c.setTransform(ratio,0,0,ratio,0,0);
   const px=(x:number,z:number):Point=>[(x-f.x)*k+size/2,(z-f.z)*k+size/2];
   const fill=(p:Path2D,colour:string)=>{c.fillStyle=colour;c.fill(p);},stroke=(p:Path2D,colour:string,wide:number)=>{c.strokeStyle=colour;c.lineWidth=wide;c.stroke(p);};
   const lay=(p?:Plan)=>{if(p)c.drawImage(p.image,p.x,p.z,p.width,p.height);};
   pixels();c.fillStyle=LAND;c.fillRect(0,0,size,size);
   metres();c.lineJoin=c.lineCap='round';c.imageSmoothingQuality='high';
   fill(land.park,PARK);fill(land.trees,TREE);fill(land.lake,WATER);
   stroke(land.lane,LANE,Math.max(ROAD_WIDTH,2.5/k));
   for(const {wide,path} of land.paths)stroke(path,PATH,Math.max(wide,1.5/k));
   stroke(land.piers,WALL,Math.max(1.8,1.5/k));fill(land.buildings,'#c3c4ba');
   // The garden is the exposé's site plan inside the plot; each floor's plan covers the buildings on it.
   fill(land.plot,LAWN);c.save();c.clip(land.plot);lay(plan('grounds'));c.restore();
   c.fillStyle=WATER;c.fillRect(poolOpening.x-poolOpening.width/2,poolOpening.z-poolOpening.depth/2,poolOpening.width,poolOpening.depth);
   if(k<1.2)fill(land.house,WALL);
   else if(f.floor==='basement'){fill(land.house,'#e3e5dc');fill(land.basement,ROOM);stroke(land.basement,WALL,.36);}
   else{fill(land.house,ROOM);c.save();c.clip(land.house);lay(plan(f.floor));c.restore();}
   pixels();c.textAlign='center';c.textBaseline='middle';
   if(f.floor==='basement'&&size>150){
    c.font='9px Arial,sans-serif';c.fillStyle='#55634f';
    for(const r of interiorRooms)if(r.level==='basement'){const [x,z]=planPoint(...r.center),[a,b]=px(x+BASEMENT_PLAN_X_OFFSET,z);c.fillText(r.label.replace(/^.*· /,'').replace(/^./,l=>l.toUpperCase()),a,b);}
   }
   const halo=(text:string,x:number,y:number,colour:string)=>{c.lineWidth=3;c.strokeStyle='#fffffff0';c.strokeText(text,x,y);c.fillStyle=colour;c.fillText(text,x,y);};
   // Off the map, the house is a mark on the edge toward it, with how far away it is.
   const home=fromHouse(at.x,at.z)>f.span/2?atEdge(...px(-10,3),size,14):undefined;
   if(home){
    const [x,y]=home;c.beginPath();c.moveTo(x,y-6);c.lineTo(x+7,y);c.lineTo(x+4.5,y);c.lineTo(x+4.5,y+5);c.lineTo(x-4.5,y+5);c.lineTo(x-4.5,y);c.lineTo(x-7,y);c.closePath();
    c.lineWidth=3;c.strokeStyle='#fffffff0';c.stroke();c.fillStyle=INK;c.fill();
    c.font='600 11px Arial,sans-serif';c.textAlign=x<size/2?'left':'right';halo(`${Math.round(Math.hypot(at.x+10,at.z-3)/10)*10} m`,x<size/2?x+11:x-11,y,INK);c.textAlign='center';
   }
   const [x,y]=px(at.x,at.z),reach=size*.17,cone=c.createRadialGradient(x,y,4,x,y,reach);cone.addColorStop(0,YOU+'a0');cone.addColorStop(1,YOU+'00');
   c.fillStyle=cone;c.beginPath();c.moveTo(x,y);c.arc(x,y,reach,at.heading-.5,at.heading+.5);c.closePath();c.fill();
   c.beginPath();c.arc(x,y,5.5,0,7);c.fillStyle=YOU;c.fill();c.lineWidth=2;c.strokeStyle='#fff';c.stroke();
   const north=atEdge(size/2+nx*size*9,size/2+nz*size*9,size,10)!;c.font='700 11px Arial,sans-serif';halo('N',north[0],north[1],INK);
   view.setAttribute('aria-label',at.target?'Map; the red mark is the camera.':home?'Map; you are at the red mark, away from the house.':`Map; you are at the red mark, ${floorNames[f.floor]}.`);
  };
  draw.current=paint;paint();
  const resized=new ResizeObserver(()=>paint());resized.observe(view);
  return()=>{closed=true;draw.current=null;resized.disconnect();};
 },[where,draw]);
 return <canvas ref={canvas} className="mini-map" role="img" aria-label="Map"/>;
}
