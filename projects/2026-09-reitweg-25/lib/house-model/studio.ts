import * as T from 'three';
import {planPoint} from './site-data';
import {STUDIO_BOUNDS,STUDIO_TURN,fromStudio,toStudio} from './studio-frame';
import {studioFixed,studioOpening,studioPost,studioWalls} from './studio-floor';
import {CUSTOM,STUDIO_CEILING,productById,zones,type Product} from './studio-catalogue';

/** Pilates Design Studio: equipment Bianca places on the guest wing's ground floor (Entrée, yoga and wellness rooms).
 * Positions are in the studio frame (studio-frame.ts): metres, x east and z south along the wing. `turn` is degrees
 * clockwise in the plan. Each piece is a real product (studio-catalogue.ts) or one of her own (`custom`). */
export type Kind='reformer'|'towerReformer'|'cadillac'|'chair'|'ladderBarrel'|'spineCorrector'|'mat'|'yogaMat'|'springWall'|'mirror'|'propShelf'|'plant'|'custom';
export type Group='Machines'|'Mats & props'|'Room';
export type Custom={name:string;w:number;l:number;h:number};
export type Item={id:string;product:string;x:number;z:number;turn:number;custom?:Custom};
/** Each kind's drawing and the size it is drawn at before scaling to a product: [across, along, height] in metres.
 * `wall`: stands against a wall, its back at local −z. */
export const kinds:Record<Kind,{label:string;group:Group;size:[number,number,number];wall?:boolean}>={
 reformer:{label:'Reformers',group:'Machines',size:[.7,2.41,.4]},
 towerReformer:{label:'Reformers with tower',group:'Machines',size:[.7,2.41,2.05]},
 cadillac:{label:'Cadillacs',group:'Machines',size:[.75,2.2,2.1]},
 chair:{label:'Chairs',group:'Machines',size:[.62,.75,.65]},
 ladderBarrel:{label:'Ladder barrels',group:'Machines',size:[.75,1.35,.95]},
 spineCorrector:{label:'Spine correctors',group:'Mats & props',size:[.5,.9,.35]},
 mat:{label:'Pilates mats',group:'Mats & props',size:[.62,1.85,.03]},
 yogaMat:{label:'Yoga mats',group:'Mats & props',size:[.61,1.83,.01]},
 springWall:{label:'Spring walls',group:'Room',size:[1.2,.3,2.1],wall:true},
 mirror:{label:'Mirrors',group:'Room',size:[1.8,.05,1.9],wall:true},
 propShelf:{label:'Prop shelves',group:'Room',size:[1.2,.4,1.6],wall:true},
 plant:{label:'Plants',group:'Room',size:[.5,.5,1.5]},
 custom:{label:'Your own pieces',group:'Room',size:[1,1,1]},
};
export const groups:Group[]=['Machines','Mats & props','Room'];
export const STUDIO_FLOOR=.16;
/** `opening`: the wall between the yoga room and the wellness room and the fireplace against it, which a layout may take
 * out (`open`). */
export const studioPlan={bounds:STUDIO_BOUNDS,walls:studioWalls,opening:studioOpening,post:studioPost,fixed:studioFixed};
const middleWall=studioOpening.filter(o=>o.name==='Middle wall').map(o=>o.poly);

/** What an item is: its product, or a stand-in for Bianca's own piece. */
export function productOf(item:Item):Product{
 if(item.product===CUSTOM||!productById.has(item.product)){const c=item.custom??{name:'My piece',w:.6,l:.6,h:.6};
  return {id:CUSTOM,kind:'custom',brand:'Own piece',model:c.name,size:[c.w,c.l,c.h],vendors:[],url:'',note:'Added by hand.'};}
 return productById.get(item.product)!;
}
export const kindOf=(item:Item)=>productOf(item).kind;
export const sizeOf=(item:Item)=>productOf(item).size;
/** The height a piece needs under the ceiling, and whether the studio gives it. */
export function headroom(item:Item){const p=productOf(item),need=Math.max(p.size[2],p.standing??0);return {need,ok:need<=STUDIO_CEILING,standing:!!p.standing};}

const at=(x:number,z:number)=>toStudio(...planPoint(x,z));
let counter=0;
export const newId=()=>Date.now().toString(36)+(counter++).toString(36);
/** Where the studio starts: a reformer and a yoga mat where today's stand in the yoga room (PR #416). */
export function startingLayout():Item[]{
 const [rx,rz]=at(240.94,847.88),[mx,mz]=at(292.05,868.45);
 return [{id:newId(),product:'bb-allegro2',x:rx,z:rz,turn:0},{id:newId(),product:'manduka-pro',x:mx,z:mz,turn:0}].map(clampItem);
}

/** Plan-frame corners of an item's footprint, grown by `grow` ([sides, head, foot]) for its working space. */
export function footprint(item:Item,grow:[number,number,number]=[0,0,0]):[number,number][]{
 const [w,d]=sizeOf(item),[s,h,f]=grow,a=item.turn*Math.PI/180,c=Math.cos(a),n=Math.sin(a);
 return [[-w/2-s,-d/2-h],[w/2+s,-d/2-h],[w/2+s,d/2+f],[-w/2-s,d/2+f]].map(([x,z])=>[item.x+x*c-z*n,item.z+x*n+z*c]);
}
export const zoneOf=(item:Item)=>footprint(item,zones[kindOf(item)]);
/** Keep an item's centre inside the plan, and snap it to 5 cm. */
export function clampItem(item:Item):Item{
 const [x0,z0,x1,z1]=STUDIO_BOUNDS,snap=(v:number)=>Math.round(v*20)/20;
 return {...item,x:snap(Math.min(x1-.2,Math.max(x0+.2,item.x))),z:snap(Math.min(z1-.2,Math.max(z0+.2,item.z)))};
}
const clean=(i:Item):Item|undefined=>{
 if(!i||typeof i!=='object'||!Number.isFinite(i.x)||!Number.isFinite(i.z))return;
 const custom=i.custom&&{name:String(i.custom.name||'My piece').slice(0,40),w:Math.min(5,Math.max(.1,+i.custom.w||.6)),l:Math.min(5,Math.max(.1,+i.custom.l||.6)),h:Math.min(2.6,Math.max(.01,+i.custom.h||.6))};
 if(i.product!==CUSTOM&&!productById.has(i.product))return;
 return clampItem({id:newId(),product:i.product,x:i.x,z:i.z,turn:((+i.turn||0)%360+360)%360,...(custom?{custom}:{})});
};
export const cleanLayout=(list:unknown):Item[]=>Array.isArray(list)?list.slice(0,80).map(clean).filter((i):i is Item=>!!i):[];

// ---- Saved layouts, the shopping list and the share link ---------------------------------------------------------

export type Saved={id:string;name:string;items:Item[];saved:number;open?:boolean};
const KEYS={open:'reitweg-studio-open-v1',current:'reitweg-studio-current-v1',saved:'reitweg-studio-saved-v1',bought:'reitweg-studio-bought-v1'};
const read=<T,>(key:string,fallback:T):T=>{try{const v=localStorage.getItem(key);return v?JSON.parse(v) as T:fallback;}catch{return fallback;}};
const write=(key:string,value:unknown)=>{try{localStorage.setItem(key,JSON.stringify(value));}catch{/* storage blocked or full */}};
export const loadLayout=():Item[]=>{const items=cleanLayout(read(KEYS.current,null));return items.length||read(KEYS.current,null)?items:startingLayout();};
export const saveLayout=(items:Item[])=>write(KEYS.current,items);
export const loadSaved=():Saved[]=>read<Saved[]>(KEYS.saved,[]).filter(s=>s&&s.id&&s.name).map(s=>({...s,items:cleanLayout(s.items)}));
export const storeSaved=(list:Saved[])=>write(KEYS.saved,list);
export const loadOpen=():boolean=>read<unknown>(KEYS.open,false)===true;
export const storeOpen=(open:boolean)=>write(KEYS.open,open);
export const loadBought=():string[]=>read<string[]>(KEYS.bought,[]);
export const storeBought=(ids:string[])=>write(KEYS.bought,ids);

/** The layout in a link: compact JSON in URL-safe base64, readable on any device without an account. */
export function encodeLayout(name:string,items:Item[],open=false){
 const rows=items.map(i=>[i.product,+i.x.toFixed(2),+i.z.toFixed(2),Math.round(i.turn),...(i.custom?[i.custom.name,i.custom.w,i.custom.l,i.custom.h]:[])]);
 const bytes=new TextEncoder().encode(JSON.stringify({n:name,i:rows,...(open?{o:1}:{})}));
 let bin='';bytes.forEach(b=>{bin+=String.fromCharCode(b);});
 return btoa(bin).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function decodeLayout(code:string):{name:string;items:Item[];open:boolean}|undefined{
 try{
  const bin=atob(code.replace(/-/g,'+').replace(/_/g,'/')),data=JSON.parse(new TextDecoder().decode(Uint8Array.from(bin,c=>c.charCodeAt(0))));
  const items=cleanLayout((data.i as unknown[][]).map(([product,x,z,turn,name,w,l,h])=>({product,x,z,turn,...(name!==undefined?{custom:{name,w,l,h}}:{})})));
  return items.length?{name:String(data.n||'Shared layout').slice(0,60),items,open:data.o===1}:undefined;
 }catch{return undefined;}
}

/** The shopping list: each product with how many, grouped under the first shop that sells it. */
export function basket(items:Item[]){
 const counts=new Map<string,number>();
 for(const i of items)if(i.product!==CUSTOM)counts.set(i.product,(counts.get(i.product)??0)+1);
 const shops=new Map<string,{product:Product;count:number}[]>();
 for(const [id,count] of counts){const product=productById.get(id)!;const shop=product.vendors[0];if(!shops.has(shop))shops.set(shop,[]);shops.get(shop)!.push({product,count});}
 return [...shops].map(([shop,lines])=>({shop,lines}));
}
/** Floor covered by the pieces, and by their working space (overlaps counted once on a 10 cm grid). */
export function coverage(items:Item[]){
 const [x0,z0,x1,z1]=STUDIO_BOUNDS,step=.1;let body=0,zone=0;
 const feet=items.map(i=>footprint(i)),grown=items.map(zoneOf);
 for(let x=x0+step/2;x<x1;x+=step)for(let z=z0+step/2;z<z1;z+=step){
  const p:[number,number][]=[[x,z],[x+.001,z],[x,z+.001]];
  if(feet.some(f=>overlaps(f,p,0)))body++;if(grown.some(f=>overlaps(f,p,0)))zone++;
 }
 return {body:body*step*step,zone:zone*step*step};
}

// ---- 3D equipment -------------------------------------------------------------------------------------------------

const mat=(color:string,roughness=.7,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
function palette(){
 const wood=(c:string)=>{const m=mat(c,.55);m.userData.photo='oak';return m;};
 return {maple:wood('#cfa877'),pad:mat('#2b2b2d',.82),steel:mat('#b9bec2',.32,.75),white:mat('#efede6',.6),
  mat:mat('#6f7f73',.95),yoga:mat('#b98d84',.95),bolster:mat('#8c4a32',.9),mirror:mat('#dde5e8',.04,1),
  oak:wood('#a77d52'),leaf:mat('#4b7442',.8),pot:mat('#c9bba5',.85),springs:['#a5402f','#a5402f','#5f7d55','#2f4a6d','#c39a3d'].map(c=>mat(c,.5)),
  pick:new T.MeshBasicMaterial({color:'#2e9c8a',transparent:true,opacity:.35,depthWrite:false})};
}
type Palette=ReturnType<typeof palette>;
const unitBox=new T.BoxGeometry(1,1,1),unitCyl=new T.CylinderGeometry(.5,.5,1,18),unitBall=new T.SphereGeometry(.5,16,12);
/** A box sitting on y (its base), centred on x and z. */
function box(g:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material){
 const o=new T.Mesh(unitBox,m);o.scale.set(w,h,d);o.position.set(x,y+h/2,z);o.castShadow=o.receiveShadow=true;g.add(o);return o;
}
function rod(g:T.Object3D,a:number[],b:number[],r:number,m:T.Material){
 const A=new T.Vector3(...a),B=new T.Vector3(...b),o=new T.Mesh(unitCyl,m),len=A.distanceTo(B);
 o.scale.set(r*2,len,r*2);o.position.copy(A).add(B).multiplyScalar(.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),B.sub(A).normalize());
 o.castShadow=true;g.add(o);return o;
}
function ball(g:T.Object3D,x:number,y:number,z:number,r:number,m:T.Material,sy=1){const o=new T.Mesh(unitBall,m);o.scale.set(r*2,r*2*sy,r*2);o.position.set(x,y,z);o.castShadow=true;g.add(o);return o;}

/** Local frame: x across, z along (head at −z), y up from the floor. */
function reformer(g:T.Group,p:Palette,L=2.41){
 const half=L/2,top=.3;
 for(const x of [-.32,.32])box(g,x,.1,0,.06,.2,L,p.maple);
 for(const z of [-half+.03,half-.03])box(g,0,.1,z,.7,.2,.06,p.maple);
 for(const x of [-.32,.32])for(const z of [-half+.08,half-.08])box(g,x,0,z,.08,.1,.12,p.pad);
 for(const x of [-.27,.27])box(g,x,top-.035,0,.035,.035,L-.12,p.steel);
 const c0=-.35,c1=.58;box(g,0,top,(c0+c1)/2,.58,.04,c1-c0,p.steel);box(g,0,top+.04,(c0+c1)/2+.07,.58,.06,c1-c0-.14,p.pad);
 box(g,0,top+.04,c0+.08,.4,.05,.18,p.pad);for(const x of [-.13,.13])box(g,x,top+.1,c0+.26,.1,.13,.12,p.pad);
 p.springs.forEach((m,i)=>rod(g,[-.2+i*.1,top-.03,c1+.2],[-.2+i*.1,top-.03,c1],.014,m));
 const fz=half-.34;for(const x of [-.31,.31])rod(g,[x,top,fz+.04],[x,.62,fz-.04],.035,p.steel);rod(g,[-.33,.62,fz-.04],[.33,.62,fz-.04],.055,p.pad);
 box(g,0,top,half-.15,.58,.035,.24,p.pad);
 for(const s of [-1,1]){box(g,s*.33,top-.1,-half+.04,.04,.62,.04,p.steel);ball(g,s*.33,top+.5,-half+.07,.035,p.pad);}
}
const builders:Record<Kind,(g:T.Group,p:Palette,product:Product)=>void>={
 reformer:(g,p)=>reformer(g,p),
 towerReformer:(g,p)=>{reformer(g,p);const z=-1.17;
  for(const x of [-.33,.33])box(g,x,0,z,.06,2.05,.06,p.steel);box(g,0,2.0,z,.72,.05,.06,p.steel);
  for(let y=.75;y<1.9;y+=.2)box(g,0,y,z,.62,.015,.015,p.steel);
  rod(g,[-.33,1.3,z+.03],[.33,1.3,z+.03],.02,p.steel);rod(g,[-.33,1.3,z+.03],[-.33,1.05,z+.5],.02,p.steel);rod(g,[.33,1.3,z+.03],[.33,1.05,z+.5],.02,p.steel);rod(g,[-.33,1.05,z+.5],[.33,1.05,z+.5],.03,p.pad);
  for(const s of [-1,1])rod(g,[s*.2,1.85,z],[s*.2,1.1,z+.02],.012,p.springs[2]);},
 cadillac:(g,p)=>{const L=2.2,W=.75;
  for(const x of [-W/2+.05,W/2-.05])for(const z of [-L/2+.05,L/2-.05])box(g,x,0,z,.06,.6,.06,p.maple);
  box(g,0,.48,0,W,.12,L,p.maple);box(g,0,.6,0,W-.04,.1,L-.04,p.pad);
  for(const x of [-W/2,W/2])for(const z of [-L/2,L/2])box(g,x,.6,z,.05,1.5,.05,p.steel);
  for(const x of [-W/2,W/2])box(g,x,2.07,0,.05,.05,L,p.steel);for(const z of [-L/2,L/2])box(g,0,2.07,z,W,.05,.05,p.steel);
  for(let z=-L/2+.3;z<L/2-.2;z+=.35)box(g,0,2.07,z,W,.03,.03,p.steel);
  rod(g,[-.2,2.05,-.1],[-.2,1.6,-.1],.008,p.pad);rod(g,[.2,2.05,-.1],[.2,1.6,-.1],.008,p.pad);rod(g,[-.24,1.6,-.1],[.24,1.6,-.1],.025,p.maple);
  rod(g,[-W/2,1.1,-L/2+.02],[W/2,1.1,-L/2+.02],.025,p.steel);for(const s of [-1,1])rod(g,[s*.25,1.9,-L/2+.02],[s*.25,1.15,-L/2+.02],.012,p.springs[0]);},
 chair:(g,p)=>{box(g,0,0,.05,.62,.58,.62,p.maple);box(g,0,.58,.05,.6,.07,.6,p.pad);
  const pz=-.31;for(const x of [-.14,.14])rod(g,[x,.12,pz-.02],[x,.32,pz-.2],.02,p.steel);box(g,0,.3,pz-.25,.5,.03,.12,p.pad);
  for(const s of [-1,1])rod(g,[s*.33,.25,.25],[s*.33,.95,.25],.018,p.steel);
  p.springs.slice(0,2).forEach((m,i)=>rod(g,[-.1+i*.2,.1,pz+.02],[-.1+i*.2,.35,pz+.02],.014,m));},
 ladderBarrel:(g,p)=>{box(g,0,0,0,.75,.04,1.35,p.maple);
  const barrel=new T.Mesh(new T.CylinderGeometry(.42,.42,.62,24,1,false,0,Math.PI),p.pad);barrel.rotation.z=Math.PI/2;barrel.position.set(0,.5,.3);barrel.castShadow=true;g.add(barrel);box(g,0,.04,.3,.62,.46,.84,p.maple);
  for(const x of [-.3,.3])box(g,x,0,-.5,.05,.95,.05,p.maple);for(let y=.2;y<.95;y+=.17)rod(g,[-.3,y,-.5],[.3,y,-.5],.017,p.maple);},
 spineCorrector:(g,p)=>{box(g,0,0,.2,.48,.08,.48,p.maple);const arc=new T.Mesh(new T.CylinderGeometry(.24,.24,.46,24,1,false,0,Math.PI),p.pad);arc.rotation.z=Math.PI/2;arc.position.set(0,.08,.2);g.add(arc);box(g,0,0,-.25,.46,.22,.4,p.pad);},
 mat:(g,p)=>{box(g,0,0,0,.62,.03,1.85,p.mat);},
 yogaMat:(g,p)=>{box(g,0,0,0,.61,.008,1.83,p.yoga);const b=rod(g,[-.27,.09,-.65],[.27,.09,-.65],.09,p.bolster);b.castShadow=true;},
 springWall:(g,p)=>{box(g,0,0,-.12,1.2,2.1,.06,p.white);for(const x of [-.6,.6])box(g,x,0,-.08,.05,2.1,.05,p.steel);
  for(let y=.25;y<2;y+=.25)box(g,0,y,-.08,1.2,.02,.02,p.steel);
  rod(g,[-.55,1.2,-.05],[-.55,1.,.15],.018,p.steel);rod(g,[.55,1.2,-.05],[.55,1.,.15],.018,p.steel);rod(g,[-.55,1.,.15],[.55,1.,.15],.028,p.pad);
  for(const s of [-1,1])rod(g,[s*.35,1.8,-.06],[s*.35,.9,-.04],.012,p.springs[3]);box(g,0,0,.05,1.2,.02,.3,p.mat);},
 mirror:(g,p)=>{box(g,0,.05,0,1.8,1.9,.03,p.oak);box(g,0,.09,.012,1.72,1.82,.012,p.mirror);},
 propShelf:(g,p,product)=>{const shelf=product.finish==='white'?p.white:product.finish==='dark'?p.pad:p.oak;
  for(const x of [-.6,.6])box(g,x,0,0,.03,1.6,.4,shelf);for(const y of [0,.4,.8,1.2,1.57])box(g,0,y,0,1.2,.03,.4,shelf);
  ball(g,-.35,.6,0,.18,p.yoga);ball(g,.1,.53,0,.1,p.springs[3]);ball(g,.3,.53,0,.1,p.springs[3]);
  for(let i=0;i<4;i++)box(g,-.4+i*.12,.83,0,.1,.15,.23,p.maple);
  const ring=new T.Mesh(new T.TorusGeometry(.17,.02,8,24),p.pad);ring.position.set(.3,1.4,0);g.add(ring);
  for(let i=0;i<5;i++){const m=rod(g,[-.4+i*.08,1.23,-.1],[-.4+i*.08,1.23,.15],.045,i%2?p.mat:p.yoga);m.castShadow=true;}},
 custom:(g,p)=>{box(g,0,0,0,1,.96,1,p.white);box(g,0,.96,0,.96,.04,.96,p.oak);},
 plant:(g,p)=>{rod(g,[0,0,0],[0,.45,0],.2,p.pot);for(let i=0;i<9;i++){const a=i*2.4,r=.05+(i%3)*.06;ball(g,Math.cos(a)*r,.75+i*.07,Math.sin(a)*r,.16-.008*i,p.leaf,1.3);}
  rod(g,[0,.4,0],[0,1.1,0],.02,p.oak);},
};

/** The studio's equipment as one group for the viewer's service layer. Updated in place as Bianca edits. */
export function studioScene(){
 const p=palette(),group=new T.Group();group.name='pilates-studio';
 const made=new Map<string,{key:string;node:T.Group}>();
 const pick=new T.Mesh(new T.PlaneGeometry(1,1),p.pick);pick.rotation.x=-Math.PI/2;pick.renderOrder=5;pick.visible=false;group.add(pick);
 // One hidden swatch per material, so the viewer finishes every surface (wood grain) when the layer is added.
 const swatches=new T.Group();swatches.visible=false;group.add(swatches);
 for(const m of Object.values(p).flat())swatches.add(new T.Mesh(unitBox,m as T.Material));
 const place=(node:T.Object3D,x:number,z:number,turn:number)=>{const [wx,wz]=fromStudio(x,z);node.position.set(wx,STUDIO_FLOOR,wz);node.rotation.y=STUDIO_TURN-turn*Math.PI/180;};
 return {group,
  sync(items:Item[],selected?:string){
   const keep=new Set(items.map(i=>i.id));
   for(const [id,m] of made)if(!keep.has(id)){group.remove(m.node);made.delete(id);}
   for(const item of items){
    const kind=kindOf(item),key=item.product;
    let m=made.get(item.id);
    if(m&&m.key!==key){group.remove(m.node);m=undefined;}
    if(!m){const node=new T.Group(),inner=new T.Group();node.name='studio-'+item.product;node.userData.studioId=item.id;builders[kind](inner,p,productOf(item));node.add(inner);group.add(node);m={key,node};made.set(item.id,m);}
    // Drawn at the kind's size, then scaled to the product's (or Bianca's own) measurements.
    const [w,d,h]=sizeOf(item),[bw,bd,bh]=kinds[kind].size;m.node.children[0].scale.set(w/bw,h/bh,d/bd);
    place(m.node,item.x,item.z,item.turn);
   }
   const chosen=items.find(i=>i.id===selected);pick.visible=!!chosen;
   if(chosen){const [w,d]=sizeOf(chosen);place(pick,chosen.x,chosen.z,chosen.turn);pick.position.y=STUDIO_FLOOR+.004;pick.scale.set(w+.16,d+.16,1);pick.rotation.set(-Math.PI/2,0,STUDIO_TURN-chosen.turn*Math.PI/180);}
  },
  dispose(){group.traverse(o=>{if(o instanceof T.Mesh&&o.geometry!==unitBox&&o.geometry!==unitCyl&&o.geometry!==unitBall)o.geometry.dispose();});Object.values(p).flat().forEach(m=>(m as T.Material).dispose());},
 };
}

// ---- Plan checks ---------------------------------------------------------------------------------------------------

type Poly=[number,number][];
/** Do two convex polygons overlap by more than `slack` metres (separating axis test)? */
export function overlaps(a:Poly,b:Poly,slack=.01){
 for(const poly of [a,b])for(let i=0;i<poly.length;i++){
  const [x1,z1]=poly[i],[x2,z2]=poly[(i+1)%poly.length],nx=z1-z2,nz=x2-x1,len=Math.hypot(nx,nz)||1;
  const span=(p:Poly)=>{let lo=Infinity,hi=-Infinity;for(const [x,z] of p){const v=(x*nx+z*nz)/len;lo=Math.min(lo,v);hi=Math.max(hi,v);}return [lo,hi];};
  const [a0,a1]=span(a),[b0,b1]=span(b);if(a1-slack<=b0||b1-slack<=a0)return false;
 }
 return true;
}
const fixedPolys:Poly[]=[...studioWalls,...studioFixed.map(f=>f.poly)],closedPolys:Poly[]=[...fixedPolys,...studioOpening.map(o=>o.poly)];
/** Walls and fittings, with or without the middle wall. */
const openPolys:Poly[]=[...fixedPolys,...studioPost];
const obstaclesFor=(open:boolean)=>open?openPolys:closedPolys;
/** Items that run into a wall, a fixed fitting or another item (`hit`), and items whose working space does (`tight`):
 * another piece's body inside it, or a wall or fitting. Mats may share working space; bodies may not. */
export function clashes(items:Item[],open=false){
 const obstacles=obstaclesFor(open),feet=items.map(i=>footprint(i)),grown=items.map(zoneOf),hit=new Set<string>(),tight=new Set<string>();
 items.forEach((item,i)=>{
  if(obstacles.some(o=>overlaps(feet[i],o)))hit.add(item.id);
  else if(obstacles.some(o=>overlaps(grown[i],o,.02)))tight.add(item.id);
  for(let j=i+1;j<items.length;j++){
   if(overlaps(feet[i],feet[j])){hit.add(item.id);hit.add(items[j].id);}
   else{if(overlaps(grown[i],feet[j],.02))tight.add(item.id);if(overlaps(grown[j],feet[i],.02))tight.add(items[j].id);}
  }
 });
 for(const id of hit)tight.delete(id);
 return {hit,tight};
}
/** A clear spot for a new item: the first on a 25 cm grid, from the middle of the yoga room outward. */
export function freeSpot(product:string,items:Item[],custom?:Custom,open=false):Item{
 const obstacles=obstaclesFor(open),feet=items.map(i=>footprint(i)),[x0,z0,x1,z1]=STUDIO_BOUNDS,start:[number,number]=[-19.6,11.1],spots:[number,number][]=[];
 for(let x=x0+.3;x<x1-.3;x+=.25)for(let z=z0+.3;z<z1-.3;z+=.25)spots.push([x,z]);
 spots.sort((a,b)=>Math.hypot(a[0]-start[0],a[1]-start[1])-Math.hypot(b[0]-start[0],b[1]-start[1]));
 for(const turn of [0,90])for(const [x,z] of spots){
  const item=clampItem({id:newId(),product,x,z,turn,...(custom?{custom}:{})}),f=footprint(item);
  if(!obstacles.some(o=>overlaps(f,o,0))&&!feet.some(o=>overlaps(f,o,-.1)))return kinds[kindOf(item)].wall?toWall(item,open):item;
 }
 return clampItem({id:newId(),product,x:start[0],z:start[1],turn:0,...(custom?{custom}:{})});
}
/** Wall pieces (mirror, spring wall, shelf) turn their back to the nearest wall face within 60 cm and stand against it. */
export function toWall(item:Item,open=false):Item{
 const [,d]=sizeOf(item);let best:Item|undefined,gap=.6;
 for(const w of open?studioWalls:[...studioWalls,...middleWall]){
  const xs=w.map(p=>p[0]),zs=w.map(p=>p[1]),ax=Math.min(...xs),bx=Math.max(...xs),az=Math.min(...zs),bz=Math.max(...zs);
  // Faces of the wall's box with their outward normals.
  for(const [nx,nz,fx,fz,lo,hi,along] of [[0,-1,0,az,ax,bx,'x'],[0,1,0,bz,ax,bx,'x'],[-1,0,ax,0,az,bz,'z'],[1,0,bx,0,az,bz,'z']] as const){
   const run=along==='x'?item.x:item.z;if(run<lo-.2||run>hi+.2)continue;
   const dist=along==='x'?(item.z-fz)*nz:(item.x-fx)*nx;if(dist<-.05||dist-d/2>gap)continue;
   gap=Math.max(0,dist-d/2);
   const turn=((Math.round(Math.atan2(-nx,nz)*180/Math.PI)%360)+360)%360;
   best=along==='x'?{...item,z:fz+nz*(d/2+.005),turn}:{...item,x:fx+nx*(d/2+.005),turn};
  }
 }
 return best??item;
}
