'use client';
import {Fragment,useEffect,useLayoutEffect,useMemo,useRef,useState,type PointerEvent as ReactPointerEvent,type CSSProperties,type ReactNode,type Ref} from 'react';
import {Plane,Raycaster,Vector2,Vector3,type Camera,type Object3D} from 'three';
import {ArrowUpRight,BookOpen,BrickWall,Check,Mail,Columns2,Copy,Eye,FileText,Info,Map as MapIcon,PlayCircle,Plus,RefreshCw,RotateCcw,RotateCw,Save,Scale,Share2,ShoppingBag,Trash2,X} from 'lucide-react';
import type {HouseViewer} from '@/lib/house-model/viewer';
import type {Level} from '@/lib/house-model/site-data';
import {fromStudio,toStudio} from '@/lib/house-model/studio-frame';
import {CUSTOM,STUDIO_CEILING,facts,products,vendors,type Fact,type Link,type Product} from '@/lib/house-model/studio-catalogue';
import {STUDIO_FLOOR,basket,clampItem,clashes,coverage,decodeLayout,encodeLayout,freeSpot,headroom,kindOf,kinds,loadBought,loadLayout,loadOpen,loadSaved,newId,productOf,saveLayout,sizeOf,startingLayout,storeBought,storeOpen,storeSaved,studioPlan,studioScene,toWall,zoneOf,type Custom,type Item,type Kind,type Saved} from '@/lib/house-model/studio';
import {WalkJoysticks} from './walk-joysticks';
import {StudioSparkle,StudioWelcome,welcomeSeen} from './studio-welcome';
/** The flight down from above the house to the studio after the welcome, in ms. */
const FLY=2600;
import './studio.css';


/** `onSnowing`: snow falls during the fly-in and stops for editing (it still lies, by the Christmas date). */
type Props={viewer:HouseViewer;level:Level;onClose:()=>void;onSnowing:(on:boolean)=>void};
type Menu='plan'|'shop'|'layouts'|'add';
type Marks={hit:Set<string>;tight:Set<string>};
const [X0,Z0,X1,Z1]=studioPlan.bounds,W=X1-X0,H=Z1-Z0;
const cm=(v:number)=>v>=1?v.toFixed(2).replace(/0$/,'')+' m':v<.1?+(v*100).toFixed(1)+' cm':Math.round(v*100)+' cm';
const dims=(s:[number,number,number])=>cm(s[0])+' × '+cm(s[1])+' · '+cm(s[2])+' high';
const points=(poly:[number,number][])=>poly.map(([x,z])=>x.toFixed(3)+','+z.toFixed(3)).join(' ');
const pieces=(n:number)=>n+(n===1?' piece':' pieces');
const machine=(k:Kind)=>kinds[k].group==='Machines';
/** Room names on the plan, in the studio frame. */
const roomLabels:[string,number,number][]=[['Entrée',-23.05,12.75],['Yoga room',-19.55,9.4],['Wellness',-19.55,14.95]];
const labelsOf=(list:{name:string;poly:[number,number][]}[])=>{
 const byName=new Map<string,[number,number,number,number]>();
 for(const f of list){const b=byName.get(f.name)??[Infinity,Infinity,-Infinity,-Infinity];
  for(const [x,z] of f.poly){b[0]=Math.min(b[0],x);b[1]=Math.min(b[1],z);b[2]=Math.max(b[2],x);b[3]=Math.max(b[3],z);}byName.set(f.name,b);}
 return [...byName].filter(([n])=>n!=='Column'&&n!=='Garden door'&&n!=='Middle wall').map(([name,[a,b,c,d]])=>({name,x:(a+c)/2,z:(b+d)/2}));
};
const fixedLabels=labelsOf(studioPlan.fixed),openingLabels=labelsOf(studioPlan.opening);

/** A top view of a piece at its true size (metres), its details placed on the kind's own drawing. */
function Glyph({kind,size}:{kind:Kind;size:[number,number,number]}){
 const [w,d]=size,[bw,bd]=kinds[kind].size;
 return <g className={'studio-glyph glyph-'+kind}>
  <rect x={-w/2} y={-d/2} width={w} height={d} rx={kind==='plant'?w/2:Math.min(.04,w/4)}/>
  <g transform={`scale(${w/bw} ${d/bd})`}>
   {(kind==='reformer'||kind==='towerReformer')&&<><rect className="pad" x={-.29} y={-.4} width={.58} height={.9} rx={.03}/><line x1={-.32} x2={.32} y1={.84} y2={.84}/></>}
   {kind==='towerReformer'&&<rect className="steel" x={-.36} y={-1.2} width={.72} height={.1}/>}
   {kind==='cadillac'&&<rect className="pad" x={-.34} y={-1.07} width={.68} height={2.14} rx={.03}/>}
   {kind==='chair'&&<rect className="pad" x={-.29} y={-.23} width={.58} height={.58} rx={.03}/>}
   {kind==='ladderBarrel'&&<><rect className="pad" x={-.31} y={-.12} width={.62} height={.84} rx={.3}/><line x1={-.3} x2={.3} y1={-.5} y2={-.5}/></>}
   {kind==='spineCorrector'&&<rect className="pad" x={-.23} y={-.05} width={.46} height={.5} rx={.22}/>}
   {kind==='yogaMat'&&<rect className="pad" x={-.27} y={-.74} width={.54} height={.18} rx={.09}/>}
   {kind==='springWall'&&<line x1={-.55} x2={.55} y1={.12} y2={.12}/>}
  </g>
 </g>;
}
/** A glyph fitted into a small square, for lists. */
function Thumb({kind,size}:{kind:Kind;size:[number,number,number]}){
 const s=Math.max(size[0],size[1],.4)*1.15;
 return <svg className="studio-thumb" viewBox={`${-s/2} ${-s/2} ${s} ${s}`} aria-hidden><Glyph kind={kind} size={size}/></svg>;
}

type PlanProps={items:Item[];marks:Marks;open?:boolean;selected?:string;zones?:boolean;svgRef?:Ref<SVGSVGElement>;
 onGrab?:(e:ReactPointerEvent,item:Item,mode:'move'|'turn')=>void;onMove?:(e:ReactPointerEvent)=>void;onDrop?:()=>void;onEmpty?:()=>void};
/** The floor plan: walls and fixed fittings cut from the model, then the pieces. Interactive when given handlers. */
function Plan({items,marks,open,selected,zones,svgRef,onGrab,onMove,onDrop,onEmpty}:PlanProps){
 return <svg ref={svgRef} className="studio-plan" viewBox={`${X0} ${Z0} ${W} ${H}`} role={onGrab?'application':'img'}
  aria-label={onGrab?'Plan of the guest wing ground floor. Drag equipment to move it.':'Plan of a layout'}
  onPointerMove={onMove} onPointerUp={onDrop} onPointerCancel={onDrop} onPointerDown={onEmpty}>
  <rect className="studio-floor" x={X0+.3} y={Z0+.15} width={W-.6} height={H-.4}/>
  {roomLabels.map(([name,x,z])=><text key={name} className="studio-room" x={x} y={z}>{name}</text>)}
  {items.filter(i=>zones||i.id===selected).map(i=><polygon key={'z'+i.id} className="studio-zone" data-tight={marks.tight.has(i.id)||undefined} points={points(zoneOf(i))}/>)}
  {studioPlan.fixed.map((f,i)=><polygon key={i} className={'studio-fixed'+(f.name==='Garden door'?' studio-door':'')} points={points(f.poly)}/>)}
  {studioPlan.walls.map((w,i)=><polygon key={i} className="studio-wall" points={points(w)}/>)}
  {studioPlan.opening.map((o,i)=><polygon key={'o'+i} className={open?'studio-wall-open':o.name==='Middle wall'?'studio-wall':'studio-fixed'} points={points(o.poly)}/>)}
  {open&&studioPlan.post.map((w,i)=><polygon key={'p'+i} className="studio-wall" points={points(w)}/>)}
  {!open&&openingLabels.map(f=><text key={f.name} className="studio-fixed-label" x={f.x} y={f.z}>{f.name}</text>)}
  {fixedLabels.map(f=><text key={f.name} className="studio-fixed-label" x={f.x} y={f.z}>{f.name}</text>)}
  {items.map(item=>{
   const size=sizeOf(item),[w,d]=size,on=item.id===selected;
   return <g key={item.id} className="studio-item" data-selected={on||undefined} data-clash={marks.hit.has(item.id)||undefined} data-tight={marks.tight.has(item.id)||undefined}
    transform={`translate(${item.x} ${item.z}) rotate(${item.turn})`} onPointerDown={onGrab&&(e=>onGrab(e,item,'move'))}>
    <rect className="studio-hit" x={-w/2-.08} y={-d/2-.08} width={w+.16} height={d+.16}/>
    <Glyph kind={kindOf(item)} size={size}/>
    {on&&onGrab&&<><line className="studio-handle-line" x1={0} x2={0} y1={-d/2} y2={-d/2-.38}/>
     <circle className="studio-handle" cx={0} cy={-d/2-.45} r={.17} onPointerDown={e=>onGrab(e,item,'turn')}/></>}
   </g>;
  })}
  <g className="studio-north" transform={`translate(${X1-.75} ${Z0+.75})`}><path d="M0 -.3 L.14 .14 L0 .05 L-.14 .14Z"/><text y={.48}>N</text></g>
 </svg>;
}


/** The maker's or shop's photo of a product; the drawn plan symbol when there is none or it does not load. */
function Photo({p,className=''}:{p:Product;className?:string}){
 const [failed,setFailed]=useState<string>();
 const img=useRef<HTMLImageElement>(null);
 const drawn=!p.photo||failed===p.photo;
 // A photo that failed before React was listening (a known-bad address fails at once) is caught here.
 useEffect(()=>{const el=img.current;if(el&&el.complete&&!el.naturalWidth)setFailed(p.photo);},[p.photo]);
 return <div className={'studio-photo '+className} data-drawn={drawn||undefined}>
  {drawn?<Thumb kind={p.kind} size={p.size}/>
   :<img ref={img} src={p.photo} alt={p.brand+' '+p.model} loading="lazy" decoding="async" referrerPolicy="no-referrer" draggable={false} onError={()=>setFailed(p.photo)}/>}
 </div>;
}

/** The rows a kind's cards line up when comparing: size, height against the ceiling, then up to four published facts. */
const preferred:Fact[]=['weight','springs','adjust','user','warranty','frame','storage'];
const specRows=(k:Kind)=>{const list=products.filter(p=>p.kind===k);return preferred.filter(f=>list.some(p=>p.facts?.[f])).slice(0,4);};
const factLabel=Object.fromEntries(facts) as Record<Fact,string>;

/** One product as a card in the Add menu: its photo and what it is. With `rows`, its key specs line up with the cards
 * beside it, so the carousel doubles as the comparison. */
function ProductCard({p,rows,count,swapping,onAdd,onUse,onInfo}:{p:Product;rows?:Fact[];count:number;swapping?:Item;onAdd:()=>void;onUse:()=>void;onInfo:()=>void}){
 const ceiling=ceilingLine(p),current=swapping?.product===p.id;
 return <article className="studio-card" data-current={current||undefined}>
  <button className="studio-card-look" onClick={onInfo} aria-label={'Details for '+p.brand+' '+p.model}>
   <Photo p={p}/>
   {count>0&&<span className="studio-tag studio-card-count">{count} in layout</span>}
   <small>{p.brand}</small>
   <b>{p.model}</b>
   {!rows&&<span>{cm(p.size[0])} × {cm(p.size[1])} · {cm(p.size[2])} high</span>}
   {!rows&&!ceiling.ok&&<em>Too tall for the {cm(STUDIO_CEILING)} ceiling</em>}
  </button>
  {rows&&<>
   <div className="studio-card-spec"><small>Size</small><span>{cm(p.size[0])} × {cm(p.size[1])}</span></div>
   <div className="studio-card-spec"><small>Height</small><span className={ceiling.ok?undefined:'studio-bad'}>{cm(p.size[2])}{ceiling.ok?'':' · too tall'}{p.standing&&ceiling.ok?' · standing work fits':''}</span></div>
   {rows.map(f=><div key={f} className="studio-card-spec"><small>{factLabel[f]}</small><span>{p.facts?.[f]??<i className="studio-na">Not published</i>}</span></div>)}
  </>}
  <div className="studio-card-actions">
   {swapping?current?<span className="studio-tag">Selected now</span>
    :<><button className="studio-pill studio-go" onClick={onUse} aria-label={'Use '+p.brand+' '+p.model+' instead'}><RefreshCw size={14}/>Use this</button>
     <button className="studio-pill studio-card-plus" onClick={onAdd} aria-label={'Add another: '+p.brand+' '+p.model}><Plus size={15}/></button></>
    :<><button className="studio-pill" onClick={onInfo} aria-label={'More about '+p.model}><Info size={15}/>Details</button>
     <button className="studio-pill studio-go" onClick={onAdd} aria-label={'Add '+p.brand+' '+p.model}><Plus size={15}/>Add</button></>}
  </div>
 </article>;
}

const linkIcons={specs:FileText,guide:BookOpen,video:PlayCircle};
/** Where a product can be bought: its own page at each shop, or the shop's range. */
const shopsOf=(p:Product)=>p.vendors.map(v=>({vendor:vendors[v],url:p.shop?.[v]??vendors[v].url}));
/** What the ceiling means for a product, in a few words. */
function ceilingLine(p:Product){
 const room=headroom({id:'',product:p.id,x:0,z:0,turn:0});
 return {ok:room.ok,text:(room.standing?'Standing work needs '+cm(room.need):cm(room.need)+' high')+(room.ok?': fits':': too tall')};
}
function LinkRow({href,icon:Icon,children}:{href:string;icon:typeof FileText;children:ReactNode}){
 return <a className="studio-doc" href={href} target="_blank" rel="noreferrer"><Icon size={16}/><span>{children}</span><ArrowUpRight size={14}/></a>;
}

/** A floating card with a title and a close button. */
function Card({label,className='',onClose,children,actions}:{label:string;className?:string;onClose:()=>void;children:ReactNode;actions?:ReactNode}){
 return <section className={'studio-card-menu '+className} role="dialog" aria-label={label}>
  <header><b>{label}</b>{actions}<button className="studio-close" aria-label={'Close '+label.toLowerCase()} onClick={onClose}><X size={18}/></button></header>
  {children}
 </section>;
}

/** Everything about one product: its photo, what the maker publishes, spec sheets, guides and videos, where to buy it. */
function Details({p,onClose,onAdd,onUse,onCompare,count}:{p:Product;onClose:()=>void;onAdd:()=>void;onUse?:()=>void;onCompare?:()=>void;count:number}){
 const ceiling=ceilingLine(p),known=facts.filter(([k])=>p.facts?.[k]),others=products.filter(x=>x.kind===p.kind).length;
 const docs:Link[]=p.links??[];
 return <Card label={single(p.kind)} className="studio-details" onClose={onClose}>
  <div className="studio-scroll">
   <Photo p={p} className="studio-photo-big"/>
   <div className="studio-details-head">
    <small>{p.brand}</small><b>{p.model}</b>{count>0&&<span className="studio-tag">{count} in this layout</span>}
   </div>
   <p className="studio-details-note">{p.note}</p>
   <dl className="studio-facts">
    <dt>Size</dt><dd>{cm(p.size[0])} across × {cm(p.size[1])} long</dd>
    <dt>Height</dt><dd>{cm(p.size[2])}{p.estimated&&' ('+p.estimated+' estimated)'}</dd>
    <dt>Ceiling here</dt><dd className={ceiling.ok?'studio-ok':'studio-bad'}>{ceiling.text} under {cm(STUDIO_CEILING)}</dd>
    {known.map(([k,label])=><Fragment key={k}><dt>{label}</dt><dd>{p.facts![k]}</dd></Fragment>)}
   </dl>
   <h3 className="studio-subhead">Look closer</h3>
   {p.url&&<LinkRow href={p.url} icon={ArrowUpRight}>Maker’s page</LinkRow>}
   {docs.map(l=><LinkRow key={l.label+l.url} href={l.url} icon={linkIcons[l.type]}>{l.label}</LinkRow>)}
   {!p.url&&!docs.length&&<p className="studio-lead">Made to measure or bought locally: no maker’s page.</p>}
   <h3 className="studio-subhead">Where to buy</h3>
   {shopsOf(p).map(({vendor,url})=>url?<LinkRow key={vendor.id} href={url} icon={ShoppingBag}><b>{vendor.name}</b><small>{vendor.where}</small></LinkRow>
    :<div key={vendor.id} className="studio-doc"><ShoppingBag size={16}/><span><b>{vendor.name}</b><small>{vendor.where}</small></span></div>)}
   <p className="studio-lead">Photos, figures and pages are the maker’s or the shop’s own. No prices: each shop quotes on request.</p>
  </div>
  <div className="studio-details-actions">
   {others>1&&<button className="studio-pill" onClick={onCompare}><Scale size={16}/>Compare {kinds[p.kind].label.toLowerCase()}</button>}
   {onUse?<button className="studio-pill studio-go" onClick={onUse}><Check size={16}/>Use this one</button>
    :<button className="studio-pill studio-go" onClick={onAdd}><Plus size={16}/>Add to the room</button>}
  </div>
 </Card>;
}

/** Bianca's own piece: a name and a size. */
function CustomForm({onDone,initial,label='Add'}:{onDone:(c:Custom)=>void;initial?:Custom;label?:string}){
 const [c,setC]=useState<Custom>(initial??{name:'',w:.6,l:1.2,h:.5});
 const num=(k:'w'|'l'|'h',v:string)=>setC({...c,[k]:Math.max(.05,Math.min(k==='h'?2.6:5,(+v||0)/100))});
 return <form className="studio-custom" onSubmit={e=>{e.preventDefault();onDone({...c,name:c.name.trim()||'My piece'});}}>
  <input aria-label="Name" placeholder="Name, e.g. bench, Bosu, speaker" value={c.name} maxLength={40} onChange={e=>setC({...c,name:e.target.value})}/>
  <label>Wide<input type="number" inputMode="numeric" min={5} max={500} value={Math.round(c.w*100)} onChange={e=>num('w',e.target.value)}/>cm</label>
  <label>Long<input type="number" inputMode="numeric" min={5} max={500} value={Math.round(c.l*100)} onChange={e=>num('l',e.target.value)}/>cm</label>
  <label>High<input type="number" inputMode="numeric" min={1} max={260} value={Math.round(c.h*100)} onChange={e=>num('h',e.target.value)}/>cm</label>
  <button className="studio-pill studio-go" type="submit">{label}</button>
 </form>;
}


function stats(list:Item[],open=false){
 const c=coverage(list),m=clashes(list,open);
 return {count:list.length,machines:list.filter(i=>machine(kindOf(i))).length,...c,hit:m.hit.size,tight:m.tight.size,shops:basket(list).length};
}

/** A kind's name for one piece. */
const single=(k:Kind)=>kinds[k].label.replace(/s( with tower)?$/,'$1');
/** The Add menu's chips: each kind that has products, then Bianca's own piece. */
const addKinds=(Object.keys(kinds) as Kind[]).filter(k=>k==='custom'||products.some(p=>p.kind===k));
/** Where “Send to James” addresses its email. Empty: the mail app opens with the list and James fills in the To line. */
const SEND_TO='';
const snap=(v:number)=>Math.round(v*20)/20;
const ray=new Raycaster(),ndc=new Vector2(),floorPlane=new Plane(new Vector3(0,1,0),-STUDIO_FLOOR),onFloor=new Vector3();
type Drag={id:string;mode:'move'|'turn';dx:number;dz:number;moved:boolean;from:'plan'|'room';x0:number;y0:number};

export default function StudioOverlay({viewer,level,onClose,onSnowing}:Props){
 // A layout in the link (`?pilates=<code>`) opens in place of the working one, which is kept as a saved layout.
 const [start]=useState(()=>{
  const code=new URLSearchParams(window.location.search).get('pilates'),shared=code?decodeLayout(code):undefined;
  let saved=loadSaved();const mine=loadLayout();
  if(shared){
   saved=[{id:newId(),name:'My layout before the link',items:mine,saved:Date.now(),open:loadOpen()},...saved].slice(0,40);storeSaved(saved);
   const url=new URL(window.location.href);url.searchParams.set('pilates','');window.history.replaceState(null,'',url);
  }
  return {items:shared?.items??mine,open:shared?shared.open:loadOpen(),name:shared?.name??'',saved,shared:shared?.name};
 });
 const [items,setItems]=useState<Item[]>(start.items);
 const [name,setName]=useState(start.name);
 const [open,setOpen]=useState(start.open);
 const [saved,setSaved]=useState<Saved[]>(start.saved);
 const [bought,setBought]=useState<string[]>(loadBought);
 const [note,setNote]=useState<string|undefined>(start.shared&&'Opened “'+start.shared+'” from a link. Your own layout is saved under Layouts.');
 const [selected,select]=useState<string|undefined>();
 const [menu,setMenu]=useState<Menu|undefined>();
 const [touch]=useState(()=>window.matchMedia('(pointer: coarse)').matches);
 const [welcome,setWelcome]=useState(()=>!welcomeSeen());
 // Behind the welcome the camera waits high over the snowy house; tapping through flies down to the guest wing and lifts
 // the roof off ('fly'), then the studio's buttons arrive with a burst of stars ('sparkle').
 const [intro,setIntro]=useState<'wait'|'fly'|'sparkle'|undefined>(()=>welcomeSeen()?undefined:'wait');
 const [eye,setEye]=useState(false),[zones,showZones]=useState(false);
 const [pair,setPair]=useState<string[]>([]),[showing,show]=useState<string|undefined>();
 const [info,setInfo]=useState<string|undefined>(),[addKind,setAddKind]=useState<Kind>('reformer'),[specs,showSpecs]=useState(false),[swapping,setSwapping]=useState(false);
 const scene=useMemo(()=>studioScene(),[]);
 const layer=useRef<HTMLDivElement>(null),handle=useRef<HTMLButtonElement>(null),label=useRef<HTMLDivElement>(null),plan=useRef<SVGSVGElement>(null);
 const view=useRef<{camera?:Camera;canvas?:HTMLCanvasElement}>({});
 const draw=useRef<(camera:Camera,canvas:HTMLCanvasElement)=>void>(()=>{});
 const drag=useRef<Drag|null>(null),tap=useRef<{x:number;y:number;t:number}|null>(null);
 const marks=useMemo(()=>clashes(items,open),[items,open]);
 const chosen=items.find(i=>i.id===selected);
 const comparing=useMemo(()=>pair.length===2?pair.map(id=>id==='current'?{id,name:name||'This layout',items,saved:0,open}:saved.find(s=>s.id===id)).filter((s):s is Saved=>!!s):[],[pair,name,items,saved,open]);
 const compared=useMemo(()=>comparing.map(s=>({...stats(s.items,!!s.open),marks:clashes(s.items,!!s.open)})),[comparing]);
 const shownLayout=comparing.find(s=>s.id===showing),shown=shownLayout?.items??items,shownOpen=shownLayout?!!shownLayout.open:open;

 // The studio shows the guest wing's ground floor without today's movable furniture (the reformer Change's included).
 useLayoutEffect(()=>{
  const stop=viewer.trackInspection((camera,canvas)=>{view.current={camera,canvas};draw.current(camera,canvas);});
  const detach=viewer.services({group:scene.group,clearStudio:true});
  return ()=>{detach();scene.dispose();viewer.setLevel(level);stop();};
 },[viewer,level,scene]);
 useLayoutEffect(()=>{scene.sync(shown,shown===items?selected:undefined);viewer.servicesChanged();},[scene,shown,items,selected,viewer]);
 useEffect(()=>{saveLayout(items);},[items]);
 useEffect(()=>{storeOpen(open);},[open]);
 useLayoutEffect(()=>{viewer.studioWall(shownOpen);},[viewer,shownOpen]);
 useEffect(()=>{if(!note)return;const t=setTimeout(()=>setNote(undefined),7000);return ()=>clearTimeout(t);},[note]);
 // Snow falls through the welcome and the fly-in, then stops while she edits.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 useEffect(()=>{onSnowing(!!intro);},[!!intro]);
 // Christmas snow lies and falls round the open floor while the studio is up.
 useEffect(()=>{viewer.snowInCutaway(true);return ()=>viewer.snowInCutaway(false);},[viewer]);
 // The camera: above the wing, the whole floor in view with room for the buttons; or standing in the yoga room.
 useLayoutEffect(()=>{
  // Inside: the whole house, nothing cut away, standing in the yoga room and free to walk.
  if(eye&&!intro){viewer.setLevel('exterior');viewer.view('yoga');return;}
  // From the south, the plan's way up: the long wing runs up the screen. The floor sits a little left of the buttons
  // and, on a phone, above the piece's card.
  const tall=window.innerHeight>window.innerWidth*1.1;
  const [x,z]=fromStudio((X0+X1)/2+.55,(Z0+Z1)/2+(tall?.9:-.2)),[ax,az]=fromStudio(0,1),angle=Math.atan2(ax,az),span=H*(tall?.95:1.15);
  if(intro==='wait'){viewer.setLevel('exterior');viewer.serviceFrame(x,.6,z,span*3.6,angle+.75,false,'Pilates studio');return;}
  if(intro==='fly'){
   viewer.setLevel('exterior');viewer.serviceFrame(x,.6,z,span,angle,false,'Pilates studio',FLY);
   const t=setTimeout(()=>setIntro('sparkle'),FLY);return ()=>clearTimeout(t);
  }
  viewer.setLevel('ground');
  viewer.serviceFrame(x,.6,z,span,angle,false,'Pilates studio');
  if(intro==='sparkle'){const t=setTimeout(()=>setIntro(undefined),1600);return ()=>clearTimeout(t);}
 },[viewer,eye,intro]);

 const update=(id:string,change:(i:Item)=>Item)=>setItems(list=>list.map(i=>i.id===id?change(i):i));
 const turnBy=(deg:number)=>{if(selected)update(selected,i=>({...i,turn:((i.turn+deg)%360+360)%360}));};
 const add=(product:string,custom?:Custom)=>{const item=freeSpot(product,items,custom,open);setItems(list=>[...list,item]);select(item.id);setMenu(undefined);setInfo(undefined);show(undefined);};
 const compare=(product:string)=>{setAddKind(productOf({id:'',product,x:0,z:0,turn:0}).kind);showSpecs(true);setSwapping(false);setInfo(undefined);setMenu('add');};
 const duplicate=()=>{if(!chosen)return;const copy=freeSpot(chosen.product,items,chosen.custom,open);setItems(list=>[...list,{...copy,turn:kinds[kindOf(chosen)].wall?copy.turn:chosen.turn}]);select(copy.id);};
 const remove=()=>{setItems(list=>list.filter(i=>i.id!==selected));select(undefined);};
 const swap=(product:string)=>{if(selected)update(selected,i=>{const next={...i,product};return kinds[kindOf(next)].wall?toWall(next,open):next;});};
 const reset=()=>{setItems(startingLayout());setOpen(false);setName('');select(undefined);};
 const toggle=(m:Menu)=>{setMenu(now=>now===m?undefined:m);setInfo(undefined);setSwapping(false);};
 const swapMenu=()=>{if(!chosen)return;setAddKind(kindOf(chosen));showSpecs(true);setSwapping(true);setInfo(undefined);setMenu('add');};
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement||e.target instanceof HTMLTextAreaElement)return;
   if(e.key==='Escape'){if(info)setInfo(undefined);else if(menu)setMenu(undefined);else if(selected)select(undefined);else onClose();}
   if(!selected)return;
   if(e.key==='Delete'||e.key==='Backspace'){setItems(list=>list.filter(i=>i.id!==selected));select(undefined);}
   if(e.key==='r'||e.key==='R')turnBy(e.shiftKey?-15:15);
  };
  window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
 });

 // ---- Moving pieces in the 3D view: press on a piece to pick it up, slide it along the floor, turn it by the handle.
 const aim=(e:{clientX:number;clientY:number})=>{
  const {camera,canvas}=view.current;if(!camera||!canvas)return false;
  const r=canvas.getBoundingClientRect();ndc.set((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1);ray.setFromCamera(ndc,camera);return true;
 };
 const floorAt=(e:{clientX:number;clientY:number})=>aim(e)&&ray.ray.intersectPlane(floorPlane,onFloor)?toStudio(onFloor.x,onFloor.z):undefined;
 const pieceAt=(e:{clientX:number;clientY:number})=>{
  if(!aim(e))return;
  for(const h of ray.intersectObject(scene.group,true)){
   let id:string|undefined,shows=true;
   for(let o:Object3D|null=h.object;o;o=o.parent){if(!o.visible)shows=false;if(o.userData.studioId)id=o.userData.studioId as string;}
   if(shows&&id)return id;
  }
 };
 const moveTo=(d:Drag,x:number,z:number,fine:boolean)=>{
  if(d.mode==='move')update(d.id,i=>clampItem({...i,x:snap(x+d.dx),z:snap(z+d.dz)}));
  else update(d.id,i=>{const a=Math.atan2(x-i.x,-(z-i.z))*180/Math.PI,step=fine?1:15;return {...i,turn:((Math.round(a/step)*step)%360+360)%360};});
 };
 const drop=()=>{const d=drag.current;drag.current=null;if(d?.moved&&d.mode==='move')update(d.id,i=>kinds[kindOf(i)].wall?toWall(i,open):i);};
 type Handler=(e:PointerEvent)=>void;
 const pointer=useRef<{down:Handler;move:Handler;up:Handler}>({down:()=>{},move:()=>{},up:()=>{}});
 pointer.current={
  down(e){
   if(e.target!==view.current.canvas||e.button>0||!e.isPrimary||shownLayout)return;
   const id=pieceAt(e),item=id&&items.find(i=>i.id===id),at=item&&floorAt(e);
   if(!item||!at){tap.current={x:e.clientX,y:e.clientY,t:performance.now()};return;}
   // The piece is taken from the orbit controls: the view holds still while it moves.
   e.stopPropagation();e.preventDefault();tap.current=null;
   drag.current={id:item.id,mode:'move',dx:item.x-at[0],dz:item.z-at[1],moved:false,from:'room',x0:e.clientX,y0:e.clientY};
   select(item.id);setMenu(m=>m==='add'?undefined:m);
  },
  move(e){
   const d=drag.current;if(!d||d.from!=='room')return;
   e.stopPropagation();
   if(!d.moved&&Math.hypot(e.clientX-d.x0,e.clientY-d.y0)<4)return;
   const at=floorAt(e);if(!at)return;d.moved=true;moveTo(d,at[0],at[1],e.shiftKey);
  },
  up(e){
   if(drag.current?.from==='room'){e.stopPropagation();drop();return;}
   const t=tap.current;tap.current=null;
   if(t&&e.target===view.current.canvas&&Math.hypot(e.clientX-t.x,e.clientY-t.y)<6&&performance.now()-t.t<450)select(undefined);
  },
 };
 useEffect(()=>{
  const down=(e:PointerEvent)=>pointer.current.down(e),move=(e:PointerEvent)=>pointer.current.move(e),up=(e:PointerEvent)=>pointer.current.up(e);
  window.addEventListener('pointerdown',down,true);window.addEventListener('pointermove',move,true);
  window.addEventListener('pointerup',up,true);window.addEventListener('pointercancel',up,true);
  return ()=>{window.removeEventListener('pointerdown',down,true);window.removeEventListener('pointermove',move,true);
   window.removeEventListener('pointerup',up,true);window.removeEventListener('pointercancel',up,true);};
 },[]);
 const grabHandle=(e:ReactPointerEvent)=>{
  if(!chosen)return;e.stopPropagation();e.preventDefault();
  drag.current={id:chosen.id,mode:'turn',dx:0,dz:0,moved:true,from:'room',x0:e.clientX,y0:e.clientY};
 };
 // The turn handle and the name tag follow the piece on every frame the viewer draws.
 const tagged=shownLayout?undefined:chosen;
 useLayoutEffect(()=>{
  const pos=new Vector3();
  draw.current=(camera,canvas)=>{
   const root=layer.current,h=handle.current,t=label.current;if(!root||!h||!t||!tagged)return;
   const stage=root.getBoundingClientRect(),rect=canvas.getBoundingClientRect();
   const screen=(x:number,z:number,y:number)=>{const [wx,wz]=fromStudio(x,z);pos.set(wx,y,wz).project(camera);
    return {x:rect.left-stage.left+(pos.x+1)*rect.width/2,y:rect.top-stage.top+(1-pos.y)*rect.height/2,shown:Math.abs(pos.z)<=1};};
   const [,d]=sizeOf(tagged),reach=d/2+.5,a=tagged.turn*Math.PI/180;
   // The handle beyond the head end, the name beyond the foot end, both on the floor.
   const turn=screen(tagged.x+reach*Math.sin(a),tagged.z-reach*Math.cos(a),STUDIO_FLOOR+.05),foot=screen(tagged.x-(d/2+.15)*Math.sin(a),tagged.z+(d/2+.15)*Math.cos(a),STUDIO_FLOOR+.05);
   h.hidden=!turn.shown;t.hidden=!foot.shown;
   h.style.transform='translate('+turn.x+'px,'+turn.y+'px) translate(-50%,-50%)';
   t.style.transform='translate('+foot.x+'px,'+foot.y+'px) translate(-50%,'+(foot.y>turn.y?'0':'-100%')+')';
  };
  viewer.projectInspection();
  return ()=>{draw.current=()=>{};};
 },[tagged,viewer]);

 // ---- The plan card: the same moves on the floor plan.
 const toPlan=(e:{clientX:number;clientY:number})=>{
  const m=plan.current!.getScreenCTM()!.inverse(),p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m);return [p.x,p.y] as const;
 };
 const grab=(e:ReactPointerEvent,item:Item,mode:'move'|'turn')=>{
  e.stopPropagation();e.preventDefault();
  const [x,z]=toPlan(e);drag.current={id:item.id,mode,dx:item.x-x,dz:item.z-z,moved:false,from:'plan',x0:e.clientX,y0:e.clientY};select(item.id);
  plan.current?.setPointerCapture(e.pointerId);
 };
 const planMove=(e:ReactPointerEvent)=>{const d=drag.current;if(!d||d.from!=='plan')return;const [x,z]=toPlan(e);d.moved=true;moveTo(d,x,z,e.shiftKey);};

 // Layouts: save under a name (the same name updates it), open, share, compare two.
 const keep=(list:Saved[])=>{setSaved(list);storeSaved(list);};
 const saveAs=()=>{
  const label=name.trim()||'Layout '+(saved.length+1),existing=saved.find(s=>s.name===label);
  keep(existing?saved.map(s=>s===existing?{...s,items,open,saved:Date.now()}:s):[{id:newId(),name:label,items,open,saved:Date.now()},...saved]);
  setName(label);setNote('Saved “'+label+'”.');
 };
 const openSaved=(s:Saved)=>{setItems(s.items.map(i=>({...i,id:newId()})));setOpen(!!s.open);setName(s.name);select(undefined);setPair([]);show(undefined);setMenu(undefined);};
 const share=async(label:string,list:Item[],wallOpen:boolean)=>{
  const url=new URL(window.location.href);url.search='';url.searchParams.set('pilates',encodeLayout(label||'Pilates studio',list,wallOpen));
  const link=url.toString();
  try{
   if(navigator.share&&window.matchMedia('(pointer: coarse)').matches){await navigator.share({title:label||'Pilates studio',url:link});return;}
   await navigator.clipboard.writeText(link);setNote('Link copied. It opens this layout on any device.');
  }catch(e){if((e as Error).name!=='AbortError')window.prompt('Copy this link',link);}
 };
 const togglePair=(id:string)=>{setPair(p=>p.includes(id)?p.filter(x=>x!==id):[...p.slice(-1),id]);show(undefined);};
 const setWall=(next:boolean)=>{setOpen(next);setNote(next?'Middle wall and fireplace out; one steel post carries the beam. A structural engineer would size the post and beam, and the chimney flue would need closing.':'Middle wall back up.');};

 const cart=useMemo(()=>basket(items),[items]);
 const own=items.filter(i=>i.product===CUSTOM);
 // The list goes to James by email: every piece and how many, by shop, and a link that opens the layout.
 const mailList=()=>{
  const url=new URL(window.location.href);url.search='';url.searchParams.set('pilates',encodeLayout(name||'Pilates studio',items,open));
  const body=[(name||'Pilates studio')+': '+pieces(items.length),'',
   ...cart.flatMap(({shop,lines})=>[vendors[shop].name,...lines.map(l=>'  '+l.count+' × '+l.product.brand+' '+l.product.model),'']),
   ...(own.length?['Own pieces',...own.map(i=>'  1 × '+productOf(i).model),'']:[]),
   'Open the layout: '+url.toString()].join('\n');
  return 'mailto:'+SEND_TO+'?subject='+encodeURIComponent('Pilates studio: '+(name||'shopping list'))+'&body='+encodeURIComponent(body);
 };
 const toggleBought=(id:string)=>{const next=bought.includes(id)?bought.filter(b=>b!==id):[...bought,id];setBought(next);storeBought(next);};

 const infoProduct=info?products.find(p=>p.id===info):undefined;
 const room=chosen&&headroom(chosen),about=chosen&&productOf(chosen);
 const sheet=menu==='add'||!!infoProduct;
 const count=(id:string)=>items.filter(i=>i.product===id).length;
 const buying=items.filter(i=>i.product!==CUSTOM).length;
 const rail:[Menu,string,typeof MapIcon,number?][]=[['plan','Plan',MapIcon],['shop','Shopping list',ShoppingBag,buying],['layouts','Layouts',Columns2]];
 const fit=chosen&&room?marks.hit.has(chosen.id)?{tone:'bad',text:'Runs into a wall or another piece'}
  :!room.ok?{tone:'bad',text:(room.standing?'Standing work needs ':'Stands ')+cm(room.need)+'; the ceiling is '+cm(STUDIO_CEILING)}
  :marks.tight.has(chosen.id)?{tone:'warn',text:'Tight: little room to work around it'}
  :{tone:'ok',text:'Fits, with room to work around it'}:undefined;

 return <div className="studio" ref={layer} data-intro={intro} data-eye={eye||undefined} data-sheet={sheet||undefined} data-menu={menu}>
  <header className="studio-bar">
   <button className="studio-close" aria-label="Exit studio" title="Exit studio" onClick={onClose}><X size={20}/></button>
   <button className="studio-title" title="About this studio" onClick={()=>{setWelcome(true);setEye(false);setIntro('wait');}}><b>Pilates Studio</b><small>{name||'This layout'} · {pieces(items.length)}</small></button>
   <div className="studio-views" role="group" aria-label="View">
    <button aria-pressed={!eye} onClick={()=>setEye(false)} title="From above"><MapIcon size={17}/><span>Above</span></button>
    <button aria-pressed={eye} onClick={()=>setEye(true)} title="Stand inside the yoga room"><Eye size={17}/><span>Inside</span></button>
   </div>
  </header>
  {welcome&&<StudioWelcome onStart={()=>setIntro(i=>i&&'fly')} onGone={()=>setWelcome(false)}/>}
  {intro==='sparkle'&&<StudioSparkle/>}
  {note&&<div className="studio-note" role="status">{note}</div>}
  {shownLayout&&<div className="studio-note studio-showing" role="status">Showing “{shownLayout.name}” <button className="studio-pill" onClick={()=>show(undefined)}>Back to mine</button></div>}

  {tagged&&about&&<>
   <div ref={label} className="studio-label" data-tone={fit?.tone} hidden>{about.model}</div>
   <button ref={handle} className="studio-turn" aria-label="Turn: drag around the piece" title="Drag to turn (R)" onPointerDown={grabHandle} hidden><RotateCw size={18}/></button>
  </>}

  <nav className="studio-rail" aria-label="Studio tools">
   {rail.map(([id,text,Icon,badge])=><button key={id} className="studio-thumb-button" aria-expanded={menu===id} aria-label={text} onClick={()=>toggle(id)}>
    <Icon size={21}/>{!!badge&&<i className="studio-badge">{badge}</i>}<span className="studio-tip">{text}</span>
   </button>)}
   <button className="studio-thumb-button studio-wall-button" aria-pressed={open} aria-label={open?'Put the middle wall back':'Take out the middle wall'} onClick={()=>setWall(!open)}>
    <BrickWall size={21}/>{open&&<i className="studio-wall-gone" aria-hidden/>}<span className="studio-tip">{open?'Middle wall out · tap to put it back':'Take out the middle wall'}</span>
   </button>
   <button className="studio-thumb-button studio-fab" aria-expanded={menu==='add'} aria-label="Add equipment" onClick={()=>toggle('add')}><Plus size={30}/><span className="studio-tip">Add equipment</span></button>
  </nav>

  {chosen&&about&&fit&&!sheet&&!shownLayout&&<section className="studio-selection" aria-live="polite" aria-label={about.model}>
   <div className="studio-selection-head">
    <Photo p={about}/>
    <div><small>{about.brand}</small><b>{about.model}</b><span className={'studio-'+fit.tone}>{fit.text}</span></div>
    <button className="studio-close" aria-label="Done" onClick={()=>select(undefined)}><X size={18}/></button>
   </div>
   <div className="studio-actions">
    <button aria-label="Turn left" title="Turn left (Shift R)" onClick={()=>turnBy(-15)}><RotateCcw size={19}/></button>
    <button aria-label="Turn right" title="Turn right (R)" onClick={()=>turnBy(15)}><RotateCw size={19}/></button>
    <button aria-label="Duplicate" title="Duplicate" onClick={duplicate}><Copy size={19}/></button>
    {chosen.product!==CUSTOM&&<button aria-label="Swap for another model" title="Swap for another model" onClick={swapMenu}><RefreshCw size={19}/></button>}
    {chosen.product!==CUSTOM&&<button aria-label="Details" title="Details, spec sheets, videos" onClick={()=>setInfo(about.id)}><Info size={19}/></button>}
    <button aria-label="Remove" title="Remove (Delete)" className="studio-remove" onClick={remove}><Trash2 size={19}/></button>
   </div>
   {chosen.product===CUSTOM&&<CustomForm key={chosen.id} initial={chosen.custom} label="Update" onDone={c=>update(chosen.id,i=>({...i,custom:c}))}/>}
  </section>}
  {eye&&touch&&!chosen&&!sheet&&<WalkJoysticks className="studio-sticks" lookStick={false} onChange={(move,look)=>viewer.joystick(move,look)}/>}
  {!chosen&&!menu&&!infoProduct&&!shownLayout&&!(eye&&touch)&&<p className="studio-hint">{eye?(touch?'Walk with the stick, drag to look around. Press a piece to move it.':'Walk with W A S D, drag to look around. Press a piece to move it.'):'Press a piece and slide it to move it. Tap + to add equipment.'}</p>}

  {menu==='plan'&&<Card label="Plan" className="studio-menu studio-menu-plan" onClose={()=>setMenu(undefined)}>
   <Plan items={items} open={open} selected={selected} zones={zones} marks={marks} svgRef={plan} onGrab={grab} onMove={planMove} onDrop={drop} onEmpty={()=>{if(!drag.current)select(undefined);}}/>
   <div className="studio-menu-foot">
    <label className="studio-switch"><input type="checkbox" checked={zones} onChange={e=>showZones(e.target.checked)}/>Working space</label>
    <button className="studio-pill" onClick={reset} title="Back to one reformer and a mat">Start over</button>
   </div>
  </Card>}

  {menu==='shop'&&<Card label="Shopping list" className="studio-menu" onClose={()=>setMenu(undefined)}>
   <div className="studio-scroll">
    <p className="studio-lead">Everything in {name?'“'+name+'”':'this layout'}, by shop. Every shop here delivers to Bernried. Ask each for a quote and a delivery date.</p>
    {cart.length===0&&<p className="studio-empty">Nothing to buy yet. Tap + to add equipment.</p>}
    {cart.map(({shop,lines})=><div key={shop} className="studio-shop">
     <h3>{vendors[shop].url?<a href={vendors[shop].url} target="_blank" rel="noreferrer">{vendors[shop].name}<ArrowUpRight size={13}/></a>:vendors[shop].name}</h3>
     <small>{vendors[shop].where}</small>
     {lines.map(({product:p,count:n})=><label key={p.id} className="studio-line" data-bought={bought.includes(p.id)||undefined}>
      <input type="checkbox" checked={bought.includes(p.id)} onChange={()=>toggleBought(p.id)} aria-label={'Bought '+p.model}/>
      <Photo p={p}/>
      <span><b>{n} × {p.model}</b><small>{p.brand}{p.vendors.length>1&&' · also at '+p.vendors.slice(1).map(v=>vendors[v].name).join(', ')}</small></span>
      <button className="studio-line-info" onClick={e=>{e.preventDefault();setInfo(p.id);}} aria-label={'Details for '+p.model}><Info size={16}/></button>
     </label>)}
    </div>)}
    {own.length>0&&<div className="studio-shop"><h3>Your own pieces</h3>{own.map(i=><div key={i.id} className="studio-line"><span><b>{productOf(i).model}</b><small>{dims(sizeOf(i))}</small></span></div>)}</div>}
   </div>
   {(cart.length>0||own.length>0)&&<a className="studio-wide studio-go studio-send" href={mailList()}><Mail size={18}/>Send to James</a>}
  </Card>}

  {menu==='layouts'&&<Card label="Layouts" className="studio-menu" onClose={()=>setMenu(undefined)}>
   <div className="studio-scroll">
    <form className="studio-save" onSubmit={e=>{e.preventDefault();saveAs();}}>
     <input aria-label="Layout name" placeholder="Name this layout" value={name} maxLength={60} onChange={e=>setName(e.target.value)}/>
     <button className="studio-pill studio-go" type="submit"><Save size={16}/>Save</button>
     <button className="studio-pill" type="button" onClick={()=>share(name,items,open)} aria-label="Share this layout" title="Share a link"><Share2 size={16}/></button>
    </form>
    <p className="studio-lead">Layouts stay on this device. Share sends a link that opens the layout on any phone or computer. Tick two to compare.</p>
    <div className="studio-saved">
     {[{id:'current',name:(name||'This layout')+' (open now)',items,saved:0,open},...saved].map(s=><div key={s.id} className="studio-row" data-picked={pair.includes(s.id)||undefined}>
      <input type="checkbox" checked={pair.includes(s.id)} onChange={()=>togglePair(s.id)} aria-label={'Compare '+s.name}/>
      <div><b>{s.name}</b><small>{pieces(s.items.length)}{s.open?' · wall open':''}{s.saved?' · '+new Date(s.saved).toLocaleDateString():''}</small></div>
      {s.id!=='current'&&<>
       <button className="studio-pill" onClick={()=>openSaved(s)}>Open</button>
       <button aria-label={'Share '+s.name} onClick={()=>share(s.name,s.items,!!s.open)}><Share2 size={16}/></button>
       <button aria-label={'Delete '+s.name} onClick={()=>{keep(saved.filter(x=>x!==s));setPair(p=>p.filter(x=>x!==s.id));}}><Trash2 size={16}/></button>
      </>}
     </div>)}
    </div>
    {comparing.length===2&&<div className="studio-compare">
     <div className="studio-compare-plans">{comparing.map((s,k)=><button key={s.id} aria-pressed={shown===s.items} onClick={()=>show(showing===s.id?undefined:s.id)}>
      <Plan items={s.items} open={!!s.open} marks={compared[k].marks}/><span>{'AB'[k]} · {s.name}</span>
     </button>)}</div>
     <p className="studio-lead">Tap a plan to see it in 3D; tap it again to go back.</p>
     <table><thead><tr><th/>{comparing.map((s,k)=><th key={s.id}>{'AB'[k]}</th>)}</tr></thead><tbody>
      <tr><td>Pieces</td>{compared.map((c,k)=><td key={k}>{c.count}</td>)}</tr>
      <tr><td>Machines</td>{compared.map((c,k)=><td key={k}>{c.machines}</td>)}</tr>
      <tr><td>Floor under equipment</td>{compared.map((c,k)=><td key={k}>{c.body.toFixed(1)} m²</td>)}</tr>
      <tr><td>With working space</td>{compared.map((c,k)=><td key={k}>{c.zone.toFixed(1)} m²</td>)}</tr>
      <tr><td>Clashes · tight spots</td>{compared.map((c,k)=><td key={k}>{c.hit} · {c.tight}</td>)}</tr>
      <tr><td>Middle wall</td>{comparing.map((s,k)=><td key={k}>{s.open?'Open':'Up'}</td>)}</tr>
      <tr><td>Shops</td>{compared.map((c,k)=><td key={k}>{c.shops}</td>)}</tr>
     </tbody></table>
    </div>}
   </div>
  </Card>}

  {menu==='add'&&!infoProduct&&<Card label={swapping&&chosen?'Swap '+productOf(chosen).model:'Add equipment'} className="studio-sheet" onClose={()=>setMenu(undefined)}
   actions={addKind!=='custom'&&products.filter(p=>p.kind===addKind).length>1&&<button className="studio-pill studio-compare-switch" aria-pressed={specs} onClick={()=>showSpecs(!specs)}><Scale size={15}/>Compare</button>}>
   <div className="studio-chips" role="group" aria-label="Kind of equipment">
    {addKinds.map(k=><button key={k} aria-pressed={k===addKind} onClick={()=>{setAddKind(k);if(swapping&&chosen&&k!==kindOf(chosen))setSwapping(false);}}>{k==='custom'?'Your own':kinds[k].label}</button>)}
   </div>
   {addKind==='custom'?<div className="studio-scroll"><p className="studio-lead">A piece of your own: a bench, a speaker, a Bosu. Give it a name and a size.</p><CustomForm onDone={c=>add(CUSTOM,c)}/></div>
    :<div className="studio-carousel" data-specs={specs||undefined} style={{'--rows':specs?specRows(addKind).length+4:2} as CSSProperties}>
     {products.filter(p=>p.kind===addKind).map(p=><ProductCard key={p.id} p={p} rows={specs?specRows(addKind):undefined} count={count(p.id)}
      swapping={swapping&&chosen&&kindOf(chosen)===addKind?chosen:undefined} onAdd={()=>add(p.id)} onUse={()=>{swap(p.id);setMenu(undefined);setSwapping(false);}} onInfo={()=>setInfo(p.id)}/>)}
    </div>}
   {specs&&addKind!=='custom'&&<p className="studio-foot">Makers’ and shops’ own figures. Tap a card for spec sheets and videos.</p>}
  </Card>}

  {infoProduct&&<Details p={infoProduct} count={count(infoProduct.id)} onClose={()=>setInfo(undefined)}
   onAdd={()=>add(infoProduct.id)} onCompare={()=>compare(infoProduct.id)}
   onUse={swapping&&chosen&&kindOf(chosen)===infoProduct.kind&&chosen.product!==infoProduct.id?()=>{swap(infoProduct.id);setInfo(undefined);setMenu(undefined);setSwapping(false);}:undefined}/>}
 </div>;
}
