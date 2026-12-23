import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {random} from './kit';
import {persistent} from './downloads';
import {drawnIn} from './far-banks';
import {farTreeMaterial,farTreeMesh,farTreeTint,type FarTreeSheet} from './far-trees';
import {shedOn} from './foliage';
import {isSpruce} from './open-country';
import {BERNRIED,bernried,builtOn} from './bernried';

/** What stands on the land round the house and across the lake: the churches of Bernried, Seeshaupt and Holzhausen,
 * the villages' houses, Bernried's in more detail (bernried.ts), and the woods beyond the country's own (scripts/panorama/9-far-shore.py). Everything stands at its
 * mapped place and true size; beyond 1.8 km it is drawn in with the panorama (far-banks.ts). */
export type Church={name:string;/** Middle of the tower in plan and the ground there (m from the house). */at:[number,number];ground:number;/** How the church is turned: the tower's sides, radians. */turn:number;
 /** Side and height of the square shaft; across the flats and height of the eight-sided storey on it; width and height of the onion, then of its ball and cross. Heights are read off photographs against the mapped outlines (notes/far-shore.md). */
 shaft:[number,number];belfry:[number,number];onion:[number,number];cross:number;
 colors:{wall:string;trim:string;cap:string;roof:string};clock:boolean;
 /** Buildings with a ridge: from, to, width, eaves, ridge (m). Bernried's are the survey's (bernried.ts). */
 naves:[number,number,number,number,number,number,number][]};
export const CHURCHES:Church[]=[
 {name:'St. Martin, Bernried',at:[151.6,-712.8],ground:-31.6,turn:.4,shaft:[8.5,26],belfry:[7.4,9.9],onion:[9,10.7],cross:2.5,colors:{wall:'#d6ab55',trim:'#ece6d8',cap:'#24282b',roof:'#653a2c'},clock:true,naves:[]},
 {name:'Mariä Himmelfahrt, Bernried',at:[107.7,-620.4],ground:-27,turn:.69,shaft:[3.7,13.7],belfry:[3.4,5.3],onion:[4.2,4.2],cross:1.6,colors:{wall:'#d9d6cc',trim:'#c9c5b9',cap:'#5d5b54',roof:'#77432b'},clock:false,naves:[]},
 {name:'St. Michael, Seeshaupt',at:[1334,3777],ground:-31.3,turn:.14,shaft:[7,17],belfry:[6.2,11],onion:[7.6,6.2],cross:2.6,colors:{wall:'#e4e3de',trim:'#d3d2cc',cap:'#4f7a68',roof:'#8f4a30'},clock:true,
  naves:[[1301,3779,1338,3783,12.5,9.5,16.5]]},
 {name:'St. Johann Baptist und Georg, Holzhausen',at:[3576,-2419],ground:28,turn:.17,shaft:[6.4,20],belfry:[6.1,2.5],onion:[7.2,7.2],cross:2.6,colors:{wall:'#e7e5df',trim:'#d6d3ca',cap:'#6c6a64',roof:'#8a4a32'},clock:false,
  naves:[[3557,-2408,3578,-2412,9,6.5,12.5]]},
];
export const towerHeight=(c:Church)=>c.shaft[1]+c.belfry[1]+c.onion[1]+c.cross;

type Paint=[T.BufferGeometry,T.Color];
const tinted=(parts:Paint[])=>mergeGeometries(parts.map(([g,c])=>{
 const flat=g.index?g.toNonIndexed():g,n=flat.attributes.position.count,colors=new Float32Array(n*3);for(let i=0;i<n;i++)c.toArray(colors,i*3);
 const out=new T.BufferGeometry();out.setAttribute('position',flat.attributes.position);out.setAttribute('normal',flat.attributes.normal);out.setAttribute('color',new T.BufferAttribute(colors,3));return out;}))!;
/** Walls `eave` tall (from 3 m below the ground) under a roof with its ridge along x, about the middle of its foot: [walls, roof]. */
function house(long:number,wide:number,eave:number,ridge:number,over=.35):[T.BufferGeometry,T.BufferGeometry]{
 const a=long/2,b=wide/2,o=b+over,low=eave-over*(ridge-eave)/b,face=(corners:number[][])=>corners.length===4?[0,1,2,0,2,3].flatMap(i=>corners[i]):corners.flat();
 const make=(at:number[])=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(at,3));g.computeVertexNormals();return g;};
 const side=(s:number)=>face([[-a*s,-3,b*s],[a*s,-3,b*s],[a*s,eave,b*s],[-a*s,eave,b*s]]),end=(s:number)=>[...face([[a*s,-3,b*s],[a*s,-3,-b*s],[a*s,eave,-b*s],[a*s,eave,b*s]]),...face([[a*s,eave,b*s],[a*s,eave,-b*s],[a*s,ridge-.1,0]])];
 const e=a+over,slope=(s:number)=>face([[-e*s,low,o*s],[e*s,low,o*s],[e*s,ridge,0],[-e*s,ridge,0]]);
 return [make([...side(1),...side(-1),...end(1),...end(-1)]),make([...slope(1),...slope(-1)])];
}
/** Half widths up an onion, as shares of its width, by share of its height. */
const ONION=[[.4,0],[.43,.05],[.36,.09],[.42,.16],[.49,.27],[.5,.36],[.465,.47],[.37,.58],[.24,.68],[.13,.78],[.06,.89],[.02,1]];
export function church(c:Church){
 const parts:Paint[]=[],{wall,trim,cap,roof}=c.colors,W=new T.Color(wall),TRIM=new T.Color(trim),CAP=new T.Color(cap),ROOF=new T.Color(roof),DARK=new T.Color('#1c1d1f'),GOLD=new T.Color('#b58a35');
 const [side,tall]=c.shaft,[across,rise]=c.belfry,[wide,high]=c.onion,box=(w:number,h:number,d:number,x:number,y:number,z:number)=>new T.BoxGeometry(w,h,d).translate(x,y,z);
 const eight=(flat:number,h:number,y:number)=>new T.CylinderGeometry(flat/2/Math.cos(Math.PI/8),flat/2/Math.cos(Math.PI/8),h,8,1,false,Math.PI/8).translate(0,y+h/2,0);
 parts.push([box(side,tall+4,side,0,tall/2-2,0),W],[box(side+.7,.7,side+.7,0,tall-.2,0),TRIM]);
 if(side>5)for(const x of [-1,1])for(const z of [-1,1])parts.push([box(.9,tall+4,.9,x*(side/2-.4),tall/2-2,z*(side/2-.4)),TRIM]);
 parts.push([eight(across,rise,tall),W],[eight(across+.5,.5,tall+rise-.5),TRIM]);
 if(rise>8)parts.push([eight(across+.4,.45,tall+rise*.42),TRIM]);
 // Corners in the trim's color, sound openings on every other face, and the clock below or above them.
 for(let i=0;i<8;i++){
  const turn=(g:T.BufferGeometry,a:number)=>g.rotateY(a),r=across/2,a=i*Math.PI/4;
  parts.push([turn(box(.55,rise,.2,0,tall+rise/2,r/Math.cos(Math.PI/8)-.06),a+Math.PI/8),TRIM]);
  if(i%2===0){const h=Math.min(2.6,rise*.42),y=tall+rise*(rise>8?.68:.5);parts.push([turn(box(across*.17,h,.12,0,y,r),a),DARK]);
   if(c.clock)parts.push([turn(new T.CylinderGeometry(.95,.95,.14,14).rotateX(Math.PI/2).translate(0,tall+rise*.22,r),a),new T.Color('#e9e4d4')],[turn(box(.16,.8,.1,0,tall+rise*.22+.3,r+.09),a),DARK]);}
 }
 const top=tall+rise;
 parts.push([new T.LatheGeometry(ONION.map(([w,h])=>new T.Vector2(w*wide,top+h*high)),16),CAP],[new T.SphereGeometry(.42,8,6).translate(0,top+high+.2,0),GOLD],[box(.16,c.cross,.16,0,top+high+c.cross/2,0),GOLD],[box(c.cross*.42,.16,.16,0,top+high+c.cross*.68,0),GOLD]);
 const tower=tinted(parts).rotateY(c.turn).translate(c.at[0],c.ground,c.at[1]);
 return mergeGeometries([tower,...c.naves.map(([ax,az,bx,bz,width,eave,ridge])=>{
  const [walls,cover]=house(Math.hypot(bx-ax,bz-az),width,eave,ridge,.5);
  return tinted([[walls,W],[cover,ROOF]]).rotateY(-Math.atan2(bz-az,bx-ax)).translate((ax+bx)/2,c.ground,(az+bz)/2);})])!;
}

const numbers=(name:string)=>persistent(async()=>{const answer=await fetch(name);if(!answer.ok)throw new Error(`${name}: ${answer.status}`);return new Int16Array(await answer.arrayBuffer());});
const WALLS=['#c2bdb0','#cbc6b8','#b8ac95','#bfb18e','#b0ada4','#75593f'],ROOFS=['#6f3d2d','#643527','#7a4833','#573a31','#4b4743'];
/** The villages in one mesh: seven numbers to a house (9-far-shore.py). Halls over 900 m² get low gray roofs; beyond
 * 1360 m the walls are darker, for the gardens in front of them. */
export function village(list:Int16Array){
 const each=42,n=list.length/7,position=new Float32Array(n*each*3),normal=new Float32Array(n*each*3),color=new Uint8Array(n*each*4),rand=random(8101),tone=new T.Color(),shade=new T.Color();
 for(let i=0;i<n;i++){
  const [x,z,y,long,wide,angle,eave]=list.subarray(i*7,i*7+7),w=wide/10,h=eave/10,hall=long*wide>90000,parts=house(long/10,w,h,h+(hall?1.8:Math.min(6,w*.36)));
  tone.set(WALLS[Math.floor(rand()*WALLS.length)]).multiplyScalar(Math.hypot(x,z)>2720?.7:1);shade.set(ROOFS[Math.floor(rand()*ROOFS.length)]).multiplyScalar(.85+.3*rand());if(hall)shade.set('#6d6a66');
  let v=i*each;
  parts.forEach((g,k)=>{g.rotateY(-angle/1000).translate(x/2,y/50,z/2);const c=k?shade:tone,p=g.attributes.position.array,q=g.attributes.normal.array;position.set(p,v*3);normal.set(q,v*3);
   for(let j=0;j<p.length/3;j++)color.set([c.r*255,c.g*255,c.b*255,255],(v+j)*4);v+=p.length/3;});
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(position,3));g.setAttribute('normal',new T.BufferAttribute(normal,3));g.setAttribute('color',new T.BufferAttribute(color,4,true));return g;
}

/** `holds`: ground whose trees are the park's own. The woods are drawn where there is a `sheet` of far trees. */
export function farShore(sheet?:FarTreeSheet,holds:(x:number,z:number)=>boolean=()=>false){
 const group=new T.Group();group.name='far-shore';group.visible=false;
 const add=(mesh:T.Mesh,name:string)=>{mesh.name=name;mesh.frustumCulled=false;Object.assign(mesh.userData,{dynamic:true,skipPhotographic:true,passable:true});group.add(mesh);};
 let day=253;let dress:(day:number)=>void=()=>{};
 return {
  group,
  season:(d:number)=>{day=d;dress(d);},
  /** `at`: the ground as it is drawn. */
  load:async(at:(x:number,z:number)=>number)=>{
   const [houses,woods,town]=await Promise.all([numbers('/assets/alps/far-houses.bin'),sheet&&numbers('/assets/alps/far-woods.bin'),bernried(at)]);
   const plain=new T.MeshPhysicalMaterial({vertexColors:true,roughness:1,specularIntensity:.3,/** Its haze is its own. */fog:false});drawnIn(plain);
   add(new T.Mesh(mergeGeometries(CHURCHES.map(church))!,plain),'far-churches');add(new T.Mesh(village(houses),plain),'far-villages');for(const mesh of town(plain))add(mesh,mesh.name);
   if(!sheet||!woods)return;
   const material=farTreeMaterial(sheet);material.fog=false;drawnIn(material);
   const lists:[number,number,number,number][][]=[[],[]];
   for(let i=0;i<woods.length;i+=4){const x=woods[i]/2,z=woods[i+1]/2;if(!holds(x,z)&&!builtOn(x,z)){const y=woods[i+2]/50;lists[isSpruce(x,z,(i*.381966)%1)?0:1].push([x,Math.hypot(x,z)<BERNRIED.reach?Math.min(y,at(x,z)):y,z,woods[i+3]/10]);}}
   const tint=new T.Color(),kinds=lists.map((list,broad)=>{
    const far=farTreeMesh(broad?'woodland':'spruce',list.length,material);far.mesh.geometry.instanceCount=list.length;
    // Farther trees stand for more of the wood and are as much wider.
    list.forEach(([x,y,z,tall],i)=>{const r=Math.min(tall*(broad?.8:.42),(broad?5:3.6)+Math.hypot(x,z)/(broad?480:900));far.place.setXYZW(i,x,y,z,r);far.look.setW(i,broad?tall:tall*1.2);});
    add(far.mesh,broad?'far-broadleaves':'far-spruces');return far;});
   dress=d=>{kinds.forEach((far,broad)=>{if(broad)far.show(shedOn(d)>.5?'bare':'woodland');for(let i=0;i<lists[broad].length;i++){farTreeTint(!broad,d,.75+.5*((i*.618034)%1),(i*.381966)%1,tint);far.look.setXYZ(i,tint.r,tint.g,tint.b);}far.look.needsUpdate=true;});};
   dress(day);
  },
 };
}
