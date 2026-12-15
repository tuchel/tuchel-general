'use client';
import {Fragment,useEffect,useLayoutEffect,useMemo,useRef,useState,type PointerEvent as ReactPointerEvent,type Ref} from 'react';
import {ArrowUpRight,BookOpen,Check,ClipboardList,Columns2,Copy,Eye,FileText,Info,LayoutGrid,Map as MapIcon,PlayCircle,Plus,RotateCcw,RotateCw,Save,Scale,Share2,ShoppingBag,Trash2,X} from 'lucide-react';
import type {HouseViewer} from '@/lib/house-model/viewer';
import type {Level} from '@/lib/house-model/site-data';
import {fromStudio} from '@/lib/house-model/studio-frame';
import {CUSTOM,STUDIO_CEILING,comparisonOf,comparisons,facts,products,vendors,type Link,type Product} from '@/lib/house-model/studio-catalogue';
import {basket,clampItem,clashes,coverage,decodeLayout,encodeLayout,freeSpot,groups,headroom,kindOf,kinds,loadBought,loadLayout,loadOpen,loadSaved,newId,productOf,saveLayout,sizeOf,startingLayout,storeBought,storeOpen,storeSaved,studioPlan,studioScene,toWall,zoneOf,type Custom,type Item,type Kind,type Saved} from '@/lib/house-model/studio';
import './studio.css';

type Props={viewer:HouseViewer;level:Level;onClose:()=>void};
type Tab='plan'|'compare'|'shop'|'layouts';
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

/** One product in the catalogue or the model comparison. */
function ProductCard({p,onPick,onInfo,current}:{p:Product;onPick:()=>void;onInfo:()=>void;current?:boolean}){
 const room=headroom({id:'',product:p.id,x:0,z:0,turn:0});
 return <div className="studio-product" data-current={current||undefined}>
  <Thumb kind={p.kind} size={p.size}/>
  <button className="studio-product-text" onClick={onInfo} aria-label={'Details for '+p.brand+' '+p.model}>
   <small>{p.brand}</small>
   <b>{p.model}</b>
   <span>{dims(p.size)}{p.estimated&&' · '+p.estimated+' estimated'}</span>
   <span>{p.vendors.map(v=>vendors[v].name).join(' · ')}{!room.ok&&<em> · too tall for the {cm(STUDIO_CEILING)} ceiling</em>}</span>
   <span className="studio-more"><Info size={12}/>Details, spec sheets, videos</span>
  </button>
  <button className="studio-pill" onClick={onPick} aria-label={(current?'Using ':'Use ')+p.brand+' '+p.model}>{current?<Check size={16}/>:<Plus size={16}/>}</button>
 </div>;
}

const linkIcons={specs:FileText,guide:BookOpen,video:PlayCircle};
/** Where a product can be bought: its own page at each shop, or the shop's range. */
const shopsOf=(p:Product)=>p.vendors.map(v=>({vendor:vendors[v],url:p.shop?.[v]??vendors[v].url}));
/** What the ceiling means for a product, in a few words. */
function ceilingLine(p:Product){
 const room=headroom({id:'',product:p.id,x:0,z:0,turn:0});
 return {ok:room.ok,text:(room.standing?'Standing work needs '+cm(room.need):cm(room.need)+' high')+(room.ok?': fits':': too tall')};
}
function LinkRow({href,icon:Icon,children}:{href:string;icon:typeof FileText;children:React.ReactNode}){
 return <a className="studio-doc" href={href} target="_blank" rel="noreferrer"><Icon size={16}/><span>{children}</span><ArrowUpRight size={14}/></a>;
}

/** Everything about one product: what the maker publishes, its spec sheets, guides and videos, and where to buy it. */
function Details({p,onClose,onAdd,onUse,onCompare,count}:{p:Product;onClose:()=>void;onAdd:()=>void;onUse?:()=>void;onCompare?:()=>void;count:number}){
 const ceiling=ceilingLine(p),known=facts.filter(([k])=>p.facts?.[k]),group=comparisonOf(p.kind);
 const docs:Link[]=p.links??[];
 return <div className="studio-catalogue studio-details" role="dialog" aria-label={p.brand+' '+p.model}>
  <div className="studio-catalogue-head"><b>{kinds[p.kind].label.replace(/s$/,'')}</b><button aria-label="Close" onClick={onClose}><X size={19}/></button></div>
  <div className="studio-scroll">
   <div className="studio-details-head">
    <Thumb kind={p.kind} size={p.size}/>
    <div><small>{p.brand}</small><b>{p.model}</b>{count>0&&<span className="studio-tag">{count} in this layout</span>}</div>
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
   <p className="studio-lead">Figures are the maker’s or the shop’s own. No prices: each shop quotes on request.</p>
  </div>
  <div className="studio-details-actions">
   {group&&products.filter(x=>group.kinds.includes(x.kind)).length>1&&<button className="studio-pill" onClick={onCompare}><Scale size={16}/>Compare {group.label.toLowerCase()}</button>}
   {onUse?<button className="studio-pill studio-go" onClick={onUse}><Check size={16}/>Use this one</button>
    :<button className="studio-pill studio-go" onClick={onAdd}><Plus size={16}/>Add to plan</button>}
  </div>
 </div>;
}

/** One kind of machine, the makers side by side. */
function Comparison({group,setGroup,items,onInfo,onAdd}:{group:string;setGroup:(g:string)=>void;items:Item[];onInfo:(id:string)=>void;onAdd:(id:string)=>void}){
 const g=comparisons.find(c=>c.id===group)??comparisons[0],list=products.filter(p=>g.kinds.includes(p.kind));
 const rows=facts.filter(([k])=>list.some(p=>p.facts?.[k]));
 const count=(id:string)=>items.filter(i=>i.product===id).length;
 return <div className="studio-scroll">
  <div className="studio-chips" role="group" aria-label="Kind of equipment">
   {comparisons.map(c=><button key={c.id} aria-pressed={c.id===g.id} onClick={()=>setGroup(c.id)}>{c.label}</button>)}
  </div>
  <div className="studio-table-wrap">
   <table className="studio-spec">
    <thead><tr><th/>{list.map(p=><th key={p.id} scope="col">
     <button onClick={()=>onInfo(p.id)} aria-label={'Details for '+p.brand+' '+p.model}><Thumb kind={p.kind} size={p.size}/><small>{p.brand}</small><b>{p.model}</b></button>
     {count(p.id)>0&&<span className="studio-tag">{count(p.id)} in layout</span>}
    </th>)}</tr></thead>
    <tbody>
     <tr><th scope="row">Size</th>{list.map(p=><td key={p.id}>{cm(p.size[0])} × {cm(p.size[1])}</td>)}</tr>
     <tr><th scope="row">Height</th>{list.map(p=><td key={p.id}>{cm(p.size[2])}{p.estimated&&' (est.)'}</td>)}</tr>
     <tr><th scope="row">Ceiling here</th>{list.map(p=>{const c=ceilingLine(p);return <td key={p.id} className={c.ok?'studio-ok':'studio-bad'}>{c.text}</td>;})}</tr>
     {rows.map(([k,label])=><tr key={k}><th scope="row">{label}</th>{list.map(p=><td key={p.id}>{p.facts?.[k]??<span className="studio-na">Not published</span>}</td>)}</tr>)}
     <tr><th scope="row">Where to buy</th>{list.map(p=><td key={p.id}>{shopsOf(p).map(({vendor,url},i)=><Fragment key={vendor.id}>{i>0&&' · '}{url?<a href={url} target="_blank" rel="noreferrer">{vendor.name}</a>:vendor.name}</Fragment>)}</td>)}</tr>
     <tr><th scope="row">Look closer</th>{list.map(p=><td key={p.id} className="studio-spec-links">
      {p.url&&<a href={p.url} target="_blank" rel="noreferrer">Maker’s page</a>}
      {(p.links??[]).map(l=><a key={l.label+l.url} href={l.url} target="_blank" rel="noreferrer">{l.label.replace(/^Balanced Body 2026 /,'').replace(/^Ask Merrithew for its /,'Request ')}</a>)}
     </td>)}</tr>
     <tr><th/>{list.map(p=><td key={p.id}><button className="studio-pill studio-go" onClick={()=>onAdd(p.id)} aria-label={'Add '+p.brand+' '+p.model+' to the plan'}><Plus size={15}/>Add</button></td>)}</tr>
    </tbody>
   </table>
  </div>
  <p className="studio-lead">Figures are the makers’ and shops’ own. “Not published” means the maker does not give it; ask the shop. Tap a name for its spec sheets, guides and videos.</p>
 </div>;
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

export default function StudioOverlay({viewer,level,onClose}:Props){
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
 const [tab,setTab]=useState<Tab>('plan');
 const [adding,setAdding]=useState(false),[eye,setEye]=useState(false),[zones,showZones]=useState(false),[models,showModels]=useState(false);
 const [pair,setPair]=useState<string[]>([]),[showing,show]=useState<string|undefined>();
 const [info,setInfo]=useState<string|undefined>(),[group,setGroup]=useState(comparisons[0].id);
 const scene=useMemo(()=>studioScene(),[]);
 const plan=useRef<SVGSVGElement>(null);
 const drag=useRef<{id:string;mode:'move'|'turn';dx:number;dz:number;moved:boolean}|null>(null);
 const marks=useMemo(()=>clashes(items,open),[items,open]);
 const chosen=items.find(i=>i.id===selected);
 const comparing=useMemo(()=>pair.length===2?pair.map(id=>id==='current'?{id,name:name||'This layout',items,saved:0,open}:saved.find(s=>s.id===id)).filter((s):s is Saved=>!!s):[],[pair,name,items,saved,open]);
 const compared=useMemo(()=>comparing.map(s=>({...stats(s.items,!!s.open),marks:clashes(s.items,!!s.open)})),[comparing]);
 const shownLayout=comparing.find(s=>s.id===showing),shown=shownLayout?.items??items,shownOpen=shownLayout?!!shownLayout.open:open;

 // The studio shows the guest wing's ground floor without today's movable furniture (the reformer Change's included).
 useLayoutEffect(()=>{
  const stop=viewer.trackInspection(()=>{});
  const detach=viewer.services({group:scene.group,clearStudio:true});
  return ()=>{detach();scene.dispose();viewer.setLevel(level);stop();};
 },[viewer,level,scene]);
 useLayoutEffect(()=>{scene.sync(shown,shown===items?selected:undefined);viewer.servicesChanged();},[scene,shown,items,selected,viewer]);
 useEffect(()=>{saveLayout(items);},[items]);
 useEffect(()=>{storeOpen(open);},[open]);
 useLayoutEffect(()=>{viewer.studioWall(shownOpen);},[viewer,shownOpen]);
 useEffect(()=>{if(!note)return;const t=setTimeout(()=>setNote(undefined),6000);return ()=>clearTimeout(t);},[note]);
 // The camera: from the south above the wing, the plan's way up; or standing in the yoga room.
 useLayoutEffect(()=>{
  if(eye){viewer.view('yoga');return;}
  viewer.setLevel('ground');
  // Leave the floor clear of the panel. Beside it (a computer, a phone on its side): look from the south, the plan's
  // way up. Above it (a phone upright): look from the east, so the long wing runs across the narrow strip left.
  const side=window.innerWidth>700||window.innerHeight<=560;
  const [x,z]=fromStudio((X0+X1)/2+(side?W*.3:W*1.05),(Z0+Z1)/2+(side?.4:0)),[ax,az]=fromStudio(side?0:1,side?1:0);
  viewer.serviceFrame(x,.6,z,side?H*.92:H*.85,Math.atan2(ax,az),false,'Pilates studio');
 },[viewer,eye]);

 const update=(id:string,change:(i:Item)=>Item)=>setItems(list=>list.map(i=>i.id===id?change(i):i));
 const turnBy=(deg:number)=>{if(selected)update(selected,i=>({...i,turn:((i.turn+deg)%360+360)%360}));};
 const add=(product:string,custom?:Custom)=>{const item=freeSpot(product,items,custom,open);setItems(list=>[...list,item]);select(item.id);setAdding(false);setInfo(undefined);setTab('plan');show(undefined);};
 const compare=(product:string)=>{const c=comparisonOf(productOf({id:'',product,x:0,z:0,turn:0}).kind);if(c)setGroup(c.id);setInfo(undefined);setAdding(false);setTab('compare');};
 const duplicate=()=>{if(!chosen)return;const copy=freeSpot(chosen.product,items,chosen.custom,open);setItems(list=>[...list,{...copy,turn:kinds[kindOf(chosen)].wall?copy.turn:chosen.turn}]);select(copy.id);};
 const remove=()=>{setItems(list=>list.filter(i=>i.id!==selected));select(undefined);};
 const swap=(product:string)=>{if(selected)update(selected,i=>{const next={...i,product};return kinds[kindOf(next)].wall?toWall(next,open):next;});};
 const reset=()=>{setItems(startingLayout());setOpen(false);setName('');select(undefined);};
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{
   if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement)return;
   if(e.key==='Escape'){if(info)setInfo(undefined);else if(adding)setAdding(false);else if(selected)select(undefined);else onClose();}
   if(!selected)return;
   if(e.key==='Delete'||e.key==='Backspace'){setItems(list=>list.filter(i=>i.id!==selected));select(undefined);}
   if(e.key==='r'||e.key==='R')turnBy(e.shiftKey?-15:15);
  };
  window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
 });

 const toPlan=(e:{clientX:number;clientY:number})=>{
  const m=plan.current!.getScreenCTM()!.inverse(),p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m);return [p.x,p.y] as const;
 };
 const grab=(e:ReactPointerEvent,item:Item,mode:'move'|'turn')=>{
  e.stopPropagation();e.preventDefault();
  const [x,z]=toPlan(e);drag.current={id:item.id,mode,dx:item.x-x,dz:item.z-z,moved:false};select(item.id);
  plan.current?.setPointerCapture(e.pointerId);
 };
 const move=(e:ReactPointerEvent)=>{
  const d=drag.current;if(!d)return;
  const [x,z]=toPlan(e);d.moved=true;
  if(d.mode==='move')update(d.id,i=>clampItem({...i,x:x+d.dx,z:z+d.dz}));
  else update(d.id,i=>{const a=Math.atan2(x-i.x,-(z-i.z))*180/Math.PI,step=e.shiftKey?1:15;return {...i,turn:((Math.round(a/step)*step)%360+360)%360};});
 };
 const drop=()=>{const d=drag.current;drag.current=null;if(d?.moved&&d.mode==='move')update(d.id,i=>kinds[kindOf(i)].wall?toWall(i,open):i);};

 // Layouts: save under a name (the same name updates it), open, share, compare two.
 const keep=(list:Saved[])=>{setSaved(list);storeSaved(list);};
 const saveAs=()=>{
  const label=name.trim()||'Layout '+(saved.length+1),existing=saved.find(s=>s.name===label);
  keep(existing?saved.map(s=>s===existing?{...s,items,open,saved:Date.now()}:s):[{id:newId(),name:label,items,open,saved:Date.now()},...saved]);
  setName(label);setNote('Saved “'+label+'”.');
 };
 const openSaved=(s:Saved)=>{setItems(s.items.map(i=>({...i,id:newId()})));setOpen(!!s.open);setName(s.name);select(undefined);setPair([]);show(undefined);setTab('plan');};
 const share=async(label:string,list:Item[],wallOpen:boolean)=>{
  const url=new URL(window.location.href);url.search='';url.searchParams.set('pilates',encodeLayout(label||'Pilates studio',list,wallOpen));
  const link=url.toString();
  try{
   if(navigator.share&&window.matchMedia('(pointer: coarse)').matches){await navigator.share({title:label||'Pilates studio',url:link});return;}
   await navigator.clipboard.writeText(link);setNote('Link copied. It opens this layout on any device.');
  }catch(e){if((e as Error).name!=='AbortError')window.prompt('Copy this link',link);}
 };
 const togglePair=(id:string)=>{setPair(p=>p.includes(id)?p.filter(x=>x!==id):[...p.slice(-1),id]);show(undefined);};

 const cart=useMemo(()=>basket(items),[items]);
 const own=items.filter(i=>i.product===CUSTOM);
 const listText=()=>cart.map(({shop,lines})=>vendors[shop].name+(vendors[shop].url?' ('+vendors[shop].url+')':'')+'\n'+lines.map(l=>{const url=l.product.shop?.[shop]??l.product.url;return '  '+l.count+' × '+l.product.brand+' '+l.product.model+(url?' – '+url:'');}).join('\n')).join('\n\n')
  +(own.length?'\n\nOwn pieces\n'+own.map(i=>'  '+productOf(i).model).join('\n'):'');
 const copyList=async()=>{const text=(name?name+'\n\n':'')+listText();try{await navigator.clipboard.writeText(text);setNote('Shopping list copied.');}catch{window.prompt('Copy the list',text);}};
 const toggleBought=(id:string)=>{const next=bought.includes(id)?bought.filter(b=>b!==id):[...bought,id];setBought(next);storeBought(next);};

 const infoProduct=info?products.find(p=>p.id===info):undefined;
 const room=chosen&&headroom(chosen),sameKind=chosen?products.filter(p=>p.kind===kindOf(chosen)):[],about=chosen&&productOf(chosen);
 return <div className="studio" data-eye={eye||undefined}>
  <div className="studio-bar">
   <strong><svg viewBox="-.5 -1.3 1 2.6" width="12" height="22" aria-hidden><Glyph kind="reformer" size={[.7,2.41,.4]}/></svg><span>Pilates Studio</span></strong>
   <div className="studio-views" role="group" aria-label="View">
    <button aria-pressed={!eye} onClick={()=>setEye(false)}><MapIcon size={17}/><span>Above</span></button>
    <button aria-pressed={eye} onClick={()=>setEye(true)}><Eye size={17}/><span>Stand inside</span></button>
   </div>
   <button aria-label="Exit studio" title="Exit studio" onClick={onClose}><X size={20}/></button>
  </div>
  {note&&<div className="studio-note" role="status">{note}</div>}
  <section className="studio-panel" aria-label="Pilates studio">
   <div className="studio-tabs" role="tablist">
    <button role="tab" aria-selected={tab==='plan'} onClick={()=>setTab('plan')}><LayoutGrid size={16}/>Plan</button>
    <button role="tab" aria-selected={tab==='compare'} onClick={()=>setTab('compare')}><Scale size={16}/>Compare</button>
    <button role="tab" aria-selected={tab==='shop'} onClick={()=>setTab('shop')}><ShoppingBag size={16}/>Shopping<span className="studio-count">{items.filter(i=>i.product!==CUSTOM).length}</span></button>
    <button role="tab" aria-selected={tab==='layouts'} onClick={()=>setTab('layouts')}><Columns2 size={16}/>Layouts</button>
   </div>

   {tab==='plan'&&<>
    <div className="studio-plan-wrap">
     <Plan items={items} open={open} selected={selected} zones={zones} marks={marks} svgRef={plan} onGrab={grab} onMove={move} onDrop={drop} onEmpty={()=>{if(!drag.current)select(undefined);}}/>
     <div className="studio-switches">
      <label className="studio-switch"><input type="checkbox" checked={zones} onChange={e=>showZones(e.target.checked)}/>Working space</label>
      <label className="studio-switch" title="Take out the wall between the yoga room and the wellness room, and the fireplace against it"><input type="checkbox" checked={open} onChange={e=>{setOpen(e.target.checked);setNote(e.target.checked?'Middle wall and fireplace out, one steel post in their place: the yoga and wellness rooms are one space. A structural engineer would need to size the post and beam, and the chimney flue would need closing.':undefined);}}/>Open the middle wall</label>
     </div>
    </div>
    {chosen&&about&&room?<div className="studio-selected" aria-live="polite">
     <div className="studio-selected-head">
      <Thumb kind={about.kind} size={about.size}/>
      <div><small>{about.brand}</small><b>{about.model}</b><span>{dims(about.size)}</span></div>
      <button aria-label="Close" onClick={()=>select(undefined)}><X size={17}/></button>
     </div>
     <p className={room.ok?'studio-ok':'studio-bad'}>{room.standing?'Standing work needs '+cm(room.need):'Stands '+cm(room.need)+' high'}; the ceiling is {cm(STUDIO_CEILING)}. {room.ok?'Fits.':'Too low.'}</p>
     {marks.hit.has(chosen.id)&&<p className="studio-bad">Runs into a wall, a fitting or another piece.</p>}
     {marks.tight.has(chosen.id)&&<p className="studio-warn">Tight: its working space meets a wall or another piece.</p>}
     <div className="studio-actions">
      <button aria-label="Turn left" title="Turn left (Shift R)" onClick={()=>turnBy(-15)}><RotateCcw size={18}/></button>
      <button aria-label="Turn right" title="Turn right (R)" onClick={()=>turnBy(15)}><RotateCw size={18}/></button>
      <button aria-label="Duplicate" title="Duplicate" onClick={duplicate}><Copy size={18}/></button>
      <button aria-label="Remove" title="Remove (Delete)" onClick={remove}><Trash2 size={18}/></button>
      {sameKind.length>1&&<button className="studio-pill" aria-expanded={models} onClick={()=>showModels(!models)}>Compare {sameKind.length} models</button>}
     </div>
     {models&&sameKind.length>1&&<div className="studio-models">
      {sameKind.map(p=><ProductCard key={p.id} p={p} current={p.id===chosen.product} onPick={()=>swap(p.id)} onInfo={()=>setInfo(p.id)}/>)}
     </div>}
     {chosen.product===CUSTOM&&<CustomForm key={chosen.id} initial={chosen.custom} label="Update" onDone={c=>update(chosen.id,i=>({...i,custom:c}))}/>}
     <p className="studio-link">{about.note}</p>
     {chosen.product!==CUSTOM&&<button className="studio-pill studio-details-open" onClick={()=>setInfo(about.id)}><Info size={15}/>Details, spec sheets, videos</button>}
    </div>:<div className="studio-selected studio-hint">
     <div><b>{name||'This layout'} · {pieces(items.length)}</b><span>Drag to move · drag the dot to turn · tap for details</span></div>
     <button className="studio-pill" onClick={reset} title="Back to one reformer and a mat">Start over</button>
    </div>}
    <button className="studio-add" onClick={()=>setAdding(true)}><Plus size={18}/>Add equipment</button>
   </>}

   {tab==='compare'&&<Comparison group={group} setGroup={setGroup} items={items} onInfo={setInfo} onAdd={id=>add(id)}/>}

   {tab==='shop'&&<div className="studio-scroll">
    <p className="studio-lead">Everything in {name?'“'+name+'”':'this layout'}, by shop. Every shop here delivers to Bernried. Ask each for a quote and a delivery date.</p>
    {cart.length===0&&<p className="studio-empty">Nothing to buy yet. Add equipment on the plan.</p>}
    {cart.map(({shop,lines})=><div key={shop} className="studio-shop">
     <h3>{vendors[shop].url?<a href={vendors[shop].url} target="_blank" rel="noreferrer">{vendors[shop].name}<ArrowUpRight size={13}/></a>:vendors[shop].name}</h3>
     <small>{vendors[shop].where}</small>
     {lines.map(({product:p,count})=><label key={p.id} className="studio-line" data-bought={bought.includes(p.id)||undefined}>
      <input type="checkbox" checked={bought.includes(p.id)} onChange={()=>toggleBought(p.id)} aria-label={'Bought '+p.model}/>
      <Thumb kind={p.kind} size={p.size}/>
      <span><b>{count} × {p.model}</b><small>{p.brand} · {dims(p.size)}{p.vendors.length>1&&' · also at '+p.vendors.slice(1).map(v=>vendors[v].name).join(', ')}</small></span>
      <button className="studio-line-info" onClick={e=>{e.preventDefault();setInfo(p.id);}} aria-label={'Details for '+p.model}><Info size={16}/></button>
     </label>)}
    </div>)}
    {own.length>0&&<div className="studio-shop"><h3>Your own pieces</h3>{own.map(i=><div key={i.id} className="studio-line"><span><b>{productOf(i).model}</b><small>{dims(sizeOf(i))}</small></span></div>)}</div>}
    {cart.length>0&&<button className="studio-add" onClick={copyList}><ClipboardList size={18}/>Copy the list</button>}
   </div>}

   {tab==='layouts'&&<div className="studio-scroll">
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
   </div>}

   {adding&&<div className="studio-catalogue" role="dialog" aria-label="Add equipment">
    <div className="studio-catalogue-head"><b>Add equipment</b><button aria-label="Close" onClick={()=>setAdding(false)}><X size={19}/></button></div>
    <div className="studio-scroll">
     {groups.map(g=><div key={g}>{(Object.keys(kinds) as Kind[]).filter(k=>k!=='custom'&&kinds[k].group===g).map(k=><div key={k} className="studio-group">
      <h3>{kinds[k].label}</h3>
      {products.filter(p=>p.kind===k).map(p=><ProductCard key={p.id} p={p} onPick={()=>add(p.id)} onInfo={()=>setInfo(p.id)}/>)}
     </div>)}</div>)}
     <div className="studio-group"><h3>Your own piece</h3><CustomForm onDone={c=>add(CUSTOM,c)}/></div>
     <p className="studio-lead">Sizes are the makers’ published figures. No prices: each shop quotes on request.</p>
    </div>
   </div>}
   {infoProduct&&<Details p={infoProduct} count={items.filter(i=>i.product===infoProduct.id).length} onClose={()=>setInfo(undefined)}
    onAdd={()=>add(infoProduct.id)} onCompare={()=>compare(infoProduct.id)}
    onUse={chosen&&!adding&&tab==='plan'&&kindOf(chosen)===infoProduct.kind&&chosen.product!==infoProduct.id?()=>{swap(infoProduct.id);setInfo(undefined);}:undefined}/>}
  </section>
 </div>;
}
