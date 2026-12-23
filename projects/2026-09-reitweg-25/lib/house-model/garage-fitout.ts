import * as T from 'three';
import {planPoint as p} from './site-data';
import type {hangDoors} from './doors';
import {palette,random,rowBuilder,span,wallFrame,type Material,type Row} from './kit';

/**
 * The garage as photographed by the owner (December 2026). Ground-plan coordinates; the outer walls grow 0.345 m inward
 * from the traced lines (build-model.ts facade).
 * - Glossy white poured floor with a round drain between the bays.
 * - Inside, each sectional door is a dark brown panel with horizontal section joints, on side tracks that run back under
 *   the ceiling; an opener motor hangs on a rail behind each door.
 * - The wall facing the doors: a black base-unit run with a sink and a tall tap, a black drawer chest at its south end
 *   under the same worktop, and a long oak shelf above, hung from the ceiling on black steel flats.
 * - The north wall's three windows: low oak shoe shelves on dark steel posts from the second window east, a taller
 *   section beside the third, stopping short of the corner so the door to the entrance hall opens against the wall.
 * - The passage's south wall: an oak bench, a coat rail on steel posts under a hat shelf, and a boot tray.
 * - A red runner along the north wall from the doors to the entrance-hall door.
 * Everything stands in a wall's own frame, metres: x along it, z into the room, y from the floor.
 */
export const GARAGE={/** Inner faces sit this far inside the traced outer-wall lines. */wallIn:.345,
 north:[[116,535],[475,573]],west:[[93,766],[116,535]],end:[[367,671],[350,790]],passage:[[464,667],[367,671]],
 /** Garage door spans along the west façade from its north corner, metres. */
 doors:[[.7,3.3],[3.85,6.35]],floorY:.185,ceiling:2.79} as const;
const H=GARAGE.ceiling-GARAGE.floorY,HIGH={data:{underCeiling:true}};

export function garageFitout(ground:T.Group,material:Material,hang:ReturnType<typeof hangDoors>,faces:T.Object3D[][]){
 const g=new T.Group();g.name='garage-fitout';ground.add(g);
 const m=palette(material,{resin:['#f2f1ec','#ecebe5',.16,{name:'garage-resin'}],black:['#4a4c4a','#1c1d1d',.55],top:['#55575a','#2b2c2d',.3],chrome:['#dcdedd','#c9cccb',.15,{metalness:.9}],
  steel:['#666a67','#2e3130',.45,{metalness:.55}],rail:['#b9bcbb','#9a9e9e',.35,{metalness:.8}],oak:['#d4c3a4','#c39a62',.7,{data:{photo:'oak'}}],door:['#5c4d40','#2b221c',.5],joint:['#3c332b','#140f0c',.6],
  motor:['#5b6168','#38404a',.45],runner:['#c49a91','#8f2622',1,{data:{finish:'rug'}}],dish:['#c9c7bf','#a9a69c',.5],bowl:['#9fa3a3','#7d8282',.3],socket:['#e9e9e4','#d9d9d4',.5],crate:['#f2f1ec','#eeede6',.8],
  ...Object.fromEntries(['#3b3532','#e9e6df','#7c5a3e','#23262b','#a8a39a','#5a2f2a','#c8b9a2','#30404f'].map((c,i)=>['shoe'+i,[c,c,.7]])),
  ...Object.fromEntries(['#3a3a3c','#5c4330','#b6452b','#8f6a46','#4f6a8a','#2c2f33','#6b6e62'].map((c,i)=>['coat'+i,[c,c,.9]]))});
 const build=rowBuilder(m),wall=(name:string,line:'north'|'west'|'end'|'passage',rows:(length:number)=>Row[])=>{
  const {group,length}=wallFrame(g,name,GARAGE[line],p(250,650),GARAGE.wallIn,GARAGE.floorY);build(group,rows(length));return {group,length};};

 {const drain=new T.Group(),[x,z]=p(236,664);drain.name='garage-floor-drain';drain.position.set(x,GARAGE.floorY,z);g.add(drain);
  build(drain,[['cyl','dish',0,.001,0,.13,.002,.13],['cyl','chrome',0,.003,0,.075,.003,.075],...span(7).map((i):Row=>['box','joint',(i-3)*.02,.0045,0,.006,.001,Math.sqrt(Math.max(0,.075*.075-((i-3)*.02)**2))*2])]);}

 // Sectional doors from inside: tracks turning back under the ceiling, and the opener on its rail; then the sections with
 // their joints, which a tap runs up the tracks (doors.ts).
 const head=2.17-GARAGE.floorY+.025,{group:insides,length}=wall('garage-door-insides','west',len=>GARAGE.doors.flatMap(([from,to],door):Row[]=>{
  const lo=len-to,hi=len-from,x=(lo+hi)/2;
  return [...[lo-.05,hi+.05].flatMap((t):Row[]=>[['box','rail',t,0,.04,.05,head+.12,.06],['box','rail',t,head+.08,1.55,.05,.06,3.05,'garage-door-track',HIGH]]),
   ['box','rail',x,H-.2,1.75,.045,.035,3.3,'garage-opener-rail',HIGH],...[.12,3.35].map((z):Row=>['box','steel',x,H-.165,z,.03,.165,.03,'',HIGH]),
   ['box','motor',x,H-.33,3.45,.3,.15,.42,'garage-opener-motor',{data:{underCeiling:true,door}}],['box','steel',x,H-.18,3.45,.03,.18,.03,'',HIGH]];}));
 GARAGE.doors.forEach(([from,to],door)=>{const x=length-(from+to)/2,w=to-from,tall=head/4;
  const sections=span(4).map(k=>{const start=insides.children.length,rows:Row[]=[['box','door',x,k*tall,.012,w,tall,.022,'garage-door-inside']];
   if(k)rows.push(['box','joint',x,k*tall-.001,.024,w,.012,.004,'garage-door-section-joint']);if(k===1)rows.push(['box','chrome',x,.78,.03,.12,.05,.02,'garage-door-handle']);
   build(insides,rows);return insides.children.slice(start);});
  const at=faces[door][0].position;
  hang.lift(ground,door?'door-garage-south':'door-garage-north',{what:door?'south garage door':'north garage door',face:faces[door],top:2.17,inside:insides,sections,z:0,y:0,head,cutAt:1.17,dot:[[at.x,1.12,at.z],[at.x,1.95,at.z]]});});

 // Facing the doors: base run 0.05–2.1 m, drawer chest to 2.82 m, worktop with sink and tap, oak shelf on two black flats.
 wall('garage-worktop-run','end',()=>[['box','black',1.075,0,.31,2.05,.86,.62,'garage-base-units'],
  ...span(4).flatMap((i):Row[]=>{const w=2.05/4,x=.05+(i+.5)*w;return [['box','black',x,.04,.626,w-.008,.78,.012],['box','steel',x+(i%2?-1:1)*(w/2-.06),.64,.64,.016,.16,.016]];}),
  ['box','black',2.46,0,.31,.72,.86,.62,'garage-drawer-chest'],
  ...[[.03,.12],[.15,.12],[.27,.16],[.43,.2],[.63,.2]].flatMap(([y,h]):Row[]=>[['box','black',2.46,y,.626,.7,h-.01,.012],['box','chrome',2.46,y+h-.045,.64,.72*.6,.014,.014]]),
  ['box','top',1.42,.86,.32,2.82,.03,.65,'garage-worktop'],['box','chrome',1.526,.886,.33,.52,.008,.4,'garage-sink'],['box','bowl',1.526,.887,.33,.46,.004,.34],
  ['post','chrome',1.526,.89,.1,.014,.4,.014],['box','chrome',1.526,1.26,.18,.025,.025,.2],['post','chrome',1.776,.89,.08,.012,.42,.012],['cyl','chrome',1.776,1.33,.08,.022,.06,.022],
  ['box','oak',1.41,1.9,.16,2.77,.04,.3,'garage-hung-shelf'],...[.15,2.67].flatMap((x):Row[]=>[['box','steel',x,1.87,.16,.04,.03,.3],['box','steel',x,1.87,.3,.04,H-1.87,.01,'garage-shelf-hanger',HIGH]]),
  ['box','socket',2.57,1.11,.005,.22,.08,.01]]);

 // Oak shoe shelves on black posts: a low run under the windows and a tall section, shoes in pairs, a storage box on top.
 wall('garage-shoe-shelves','north',()=>{const D=.38,rnd=random(41),L=[6.1,8.17],R=[8.17,8.62],low=[.08,.43,.78],tall=[...low,1.2,1.62,2.06];
  const posts=(xs:number[],h:number)=>xs.flatMap(x=>[.04,D-.04].map((z):Row=>['box','steel',x,0,z,.03,h,.03]));
  const shelves=([a,b]:number[],ys:number[])=>ys.map((y):Row=>['box','oak',(a+b)/2,y,D/2,b-a,.032,D,'garage-shoe-shelf']);
  const pairs=([a,b]:number[],y:number)=>{const rows:Row[]=[];for(let x=a+.08;x<b-.15;x+=.26){if(rnd()<.15)continue;const c='shoe'+Math.floor(rnd()*8),h=rnd()<.15?.2:.1;for(const dx of [.06,.165])rows.push(['box',c,x+dx,y+.032,D/2+.02,.095,h,.27,'garage-shoes']);}return rows;};
  return [...posts([L[0]+.03,L[1]-.03,(L[0]+L[1])/2],.81),...shelves(L,low),...posts([R[0]+.03,R[1]-.03],2.25),...shelves(R,tall),...low.flatMap(y=>pairs(L,y)),...[...low,1.2].flatMap(y=>pairs(R,y)),['box','crate',(R[0]+R[1])/2,2.092,D/2,.5,.28,.34,'garage-storage-box']];});

 // The passage: oak bench, boot tray, and coats on a rail under a hat shelf on two round posts.
 wall('garage-coat-rail','passage',len=>{const D=.4,a=.6,b=len-.35,mid=(a+b)/2,bench=a+1.3,coats:Row[]=[];
  for(let x=a+.2,i=0;x<b-.2;x+=.12+((i*37)%5)*.025,i++){const c='coat'+i%7,long=i%3===1?1.05:.82,deep=.44+((i*13)%3)*.03;coats.push(['soft',c,x,1.78-long/2,D-.12,.09,long,deep,'garage-coat'],['soft',c,x,1.72,D-.12,.1,.1,deep+.02,'garage-coat'],['box','steel',x,1.8,D-.12,.006,.05,.006]);}
  return [['box','oak',(a+bench)/2,.42,D/2,1.3,.04,D-.04,'garage-bench'],...[a+.05,bench-.05].map((x):Row=>['box','steel',x,0,D/2,.04,.42,D-.1]),['box','black',(bench+b)/2+.05,0,D/2,b-bench-.1,.02,D-.04,'garage-boot-tray'],
   ...[.3,.62].flatMap(x=>[-1,1].map((k):Row=>['box','black',bench+x+k*.06,.02,D/2+k*.05,.1,.4,.26,'garage-boots'])),...[a+.03,b-.03].map((x):Row=>['post','steel',x,0,D-.05,.022,2.02,.022]),
   ['box','oak',mid,2.02,D/2,b-a,.035,D,'garage-hat-shelf'],['cyl','steel',mid,1.82,D-.12,.014,b-a,.014,'garage-coat-rail-bar',{turn:[0,0,Math.PI/2]}],...coats];});

 wall('garage-runner','north',()=>[['box','runner',4.95,.002,1.05,8.9,.008,.85,'garage-red-runner']]);
 return g;
}
