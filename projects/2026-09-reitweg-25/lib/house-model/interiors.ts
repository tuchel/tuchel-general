import * as T from 'three';
import {oldRandom,solid,type Material} from './kit';
import {WG_WEST,WG_NORTH,WG_FLOOR} from './renovations';
import {passable} from './walk';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {planPoint as p,guestRoofFrame,UPPER_PLAN_X_OFFSET} from './site-data';
import {loungeChair} from './lounge-chair';
import {wineCellar} from './wine-cellar';
import {hobbyRoom} from './hobby-room';
import {garageFitout} from './garage-fitout';
import {turning,type hangDoors} from './doors';
import {guestOffice} from './guest-office';
import {guestBooth} from './guest-kitchenette';

/** Recognizable existing pieces reconstructed from the original photo library.
 * Room registration follows the exposé. Furniture dimensions are visual estimates.
 * Proposed renovation renders are deliberately not used as existing-state evidence.
 */
export function furnishHouse(ground:T.Group,upper:T.Group,basement:T.Group,material:Material,hang:ReturnType<typeof hangDoors>,garageFaces:T.Object3D[][]){
 const m={outdoorWood:material('#c1baa7','#827e71'),oak:material('#c4b69f','#af8555'),pine:material('#d7c8ad','#c4a276'),cream:material('#ede9de','#eee6d5'),sage:material('#ced0bd','#a5ad8d'),charcoal:material('#737970','#323a35'),grey:material('#cecec3','#a2a493'),rust:material('#c3b5a5','#a35f49'),pink:material('#dacbc3','#c79992'),navy:material('#9ca7a5','#3b5260'),white:material('#f0eee5','#eeeae1'),brass:material('#c0b49b','#ad8c48'),marble:material('#9da79b','#45614f'),leaf:material('#95a382','#6e865a')};
 for(const [key,surface] of Object.entries({outdoorWood:'oak',oak:'oak',pine:'oak',cream:'linen',grey:'linen'}))m[key as keyof typeof m].userData.photo=surface;
 // The master bedroom rug in the photographed pink (IMG_1502).
 const rugPink=material('#e6d2d6','#dc8f9f');rugPink.userData.finish='rug';
 const nickel=material('#d5d8d6','#c3c7c6',.25);nickel.metalness=.85;const zellige=material('#b8afa3','#76695b',.18);const clay=material('#dccdb6','#b99c7c',.95);
 // Worktops are solid oak, without the floorboards' seams (owner photographs of the kitchen).
 const worktop=material('#c4b69f','#af8555',.8);const tile=material('#e2ddd2','#d4cbbb',.4);
 // The gallery's bistro table in its photographed coral red.
 const coral=material('#d9aaa2','#d4483e');
 const clear=new T.MeshPhysicalMaterial({color:'#cfddda',roughness:.12,transparent:true,opacity:.4,depthWrite:false,side:T.DoubleSide});
 const unit=new T.BoxGeometry(1,1,1),soft=new RoundedBoxGeometry(1,1,1,2,.08),cyl=new T.CylinderGeometry(1,1,1,20),ball=new T.SphereGeometry(1,12,8);
 const box=(g:T.Group,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,round=false)=>solid(g,round?soft:unit,mat,x,y+h/2,z,w,h,d);
 const round=(g:T.Group,x:number,y:number,z:number,r:number,h:number,mat:T.Material)=>solid(g,cyl,mat,x,y+h/2,z,r,h,r);
 const group=(parent:T.Group,x:number,y:number,z:number,angle=0)=>{const g=new T.Group();g.position.set(x,y,z);g.rotation.y=angle;parent.add(g);return g;};
 const place=(parent:T.Group,x:number,z:number,angle=0)=>{const q=p(x,z);return group(parent,q[0],parent===upper?3.1:parent===basement?-2.3:.16,q[1],angle);};
 /** A spot on the guest wing's upper floor in its roof's frame: x across (0 under the ridge, west negative), z along the
  * wing (north negative), metres; the group's x and z run the same way. */
 const wing=(x:number,z:number,turn=0)=>{const {center:[cx,cz],rotation:r}=guestRoofFrame;return group(upper,cx+x*Math.cos(r)+z*Math.sin(r)-UPPER_PLAN_X_OFFSET,3.1,cz-x*Math.sin(r)+z*Math.cos(r),r+turn);};
 const rod=(g:T.Group,a:number[],b:number[],width:number,mat:T.Material)=>{const u=new T.Vector3(...a),v=new T.Vector3(...b),len=u.distanceTo(v);const o=solid(g,cyl,mat,...u.clone().add(v).multiplyScalar(.5).toArray() as [number,number,number],width/2,len,width/2);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.sub(u).normalize());return o;};
 const rug=(g:T.Group,w:number,d:number,mat=m.cream,pattern=false)=>{box(g,0,.01,0,w,.012,d,mat);if(pattern)for(let i=-w/2+.15;i<w/2;i+=.24){const stripe=box(g,i,.024,0,.025,.006,d,m.charcoal);stripe.rotation.y=.12;} };
 function chair(parent:T.Group,x:number,z:number,angle=0,mat=m.white){const g=group(parent,x,0,z,angle);box(g,0,.43,0,.48,.06,.46,m.pine,true);for(const a of [-.2,.2])for(const b of [-.19,.19])rod(g,[a,0,b],[a*.86,.48,b*.86],.038,mat);rod(g,[-.23,.45,.2],[-.23,.86,.22],.035,mat);rod(g,[.23,.45,.2],[.23,.86,.22],.035,mat);box(g,0,.8,.22,.49,.09,.045,mat,true);rod(g,[-.18,.47,.21],[0,.79,.22],.026,mat);rod(g,[.18,.47,.21],[0,.79,.22],.026,mat);return g;}
 function table(g:T.Group,w:number,d:number,height=.75,mat=m.oak){box(g,0,height-.07,0,w,.07,d,mat,true);for(const x of [-w/2+.12,w/2-.12])for(const z of [-d/2+.12,d/2-.12])box(g,x,0,z,.065,height-.07,.065,mat===clear?m.charcoal:mat);}
 function sofa(parent:T.Group,x:number,z:number,w:number,angle=0,mat=m.cream,arms=true){const g=group(parent,x,0,z,angle);box(g,0,.11,0,w,.28,.95,mat,true);box(g,0,.36,.39,w,.4,.2,mat,true);const n=Math.max(2,Math.round(w/.8));for(let i=0;i<n;i++)box(g,-w/2+(i+.5)*w/n,.39,-.04,w/n-.035,.12,.66,mat,true);if(arms)for(const dx of [-w/2+.08,w/2-.08])box(g,dx,.28,0,.16,.34,.96,mat,true);for(const [x,color] of [[-w*.3,m.grey],[w*.3,m.rust]] as [number,T.Material][]){const o=box(g,x,.53,.28,.34,.3,.15,color,true);o.rotation.z=x<0?-.13:.15;}return g;}
 function bed(g:T.Group,w=1.8,fourPoster=false,low=false,nightstandSides=[-1,1]){const base=low?.12:.29;box(g,0,.04,0,w+.12,base,2.18,m.oak);box(g,0,base+.04,0,w,.19,2.09,m.cream,true);box(g,0,.14,-1.08,w+.1,.76,.12,fourPoster?m.oak:m.cream,true);box(g,0,base+.245,.38,w-.04,.04,1.2,low?m.rust:m.cream,true);for(const x of [-w/4,w/4])box(g,x,base+.25,-.65,w*.4,.13,.44,m.white,true);if(fourPoster){for(const x of [-w/2-.05,w/2+.05])for(const z of [-1.1,1.1])box(g,x,0,z,.085,2.05,.085,m.oak);for(const x of [-w/2-.05,w/2+.05])box(g,x,2,0,.075,.07,2.27,m.oak);for(const z of [-1.1,1.1])box(g,0,2,z,w+.18,.07,.075,m.oak);}for(const side of nightstandSides)round(g,side*(w/2+.42),0,-.73,.23,.42,m.oak);}
 function cabinets(g:T.Group,w:number,height=.88,mat=m.pine,top=true,fronts=true){box(g,0,0,0,w,height,.6,mat);const n=Math.round(w/.55);if(fronts)for(let i=0;i<n;i++){const x=-w/2+(i+.5)*w/n;box(g,x,.04,-.307,w/n-.018,height-.08,.015,mat);box(g,x+.13,height*.75,-.326,.11,.018,.025,m.brass);}if(top)box(g,0,height,0,w+.04,.055,.65,worktop);}
 function sink(g:T.Group,x=0,z=0,y=.95){box(g,x,y,z,.5,.08,.37,m.white,true);box(g,x,y+.045,z,.39,.02,.27,m.grey,true);rod(g,[x,y,z+.22],[x,y+.31,z+.22],.024,m.charcoal);rod(g,[x,y+.31,z+.22],[x,y+.31,z+.04],.024,m.charcoal);}
 function tub(g:T.Group){const shape=new T.Shape();shape.absellipse(0,0,.43,.9,0,Math.PI*2,false,0);const hole=new T.Path();hole.absellipse(0,0,.35,.78,0,Math.PI*2,true,0);shape.holes.push(hole);const geo=new T.ExtrudeGeometry(shape,{depth:.45,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.035,bevelThickness:.035,curveSegments:32});geo.rotateX(-Math.PI/2);solid(g,geo,m.white,0,.12,0);solid(g,cyl,m.white,0,.12,0,.35,.05,.78);rod(g,[-.58,0,0],[-.58,.78,0],.025,m.brass);rod(g,[-.58,.78,0],[-.27,.78,0],.025,m.brass);}
 function vanity(g:T.Group,w=1.8,double=true){box(g,0,.79,0,w,.075,.52,m.oak);box(g,0,.16,0,w,.05,.46,m.oak);for(const x of [-w/2+.035,w/2-.035])for(const z of [-.22,.22])box(g,x,0,z,.03,.83,.03,m.charcoal);for(const x of double?[-w*.25,w*.25]:[0]){box(g,x,.865,0,double?.5:.45,.12,.4,m.white,true);box(g,x,.97,0,.34,.008,.26,m.grey);rod(g,[x,.89,.24],[x,1.13,.24],.018,m.brass);rod(g,[x,1.13,.24],[x,1.13,.05],.018,m.brass);}}
 function desk(g:T.Group,w=2.6){g.userData.coolingDesk=true;box(g,0,.73,0,w,.07,.62,m.oak);for(const x of [-w/2+.28,w/2-.28]){box(g,x,0,0,.45,.73,.52,m.white);for(const y of [.15,.32,.49])box(g,x,y,-.267,.39,.009,.015,m.grey);}chair(g,0,-.75,Math.PI,m.charcoal);box(g,.35,.8,0,.48,.04,.3,m.charcoal);box(g,.35,.84,.19,.48,.29,.025,m.charcoal);}
 /** An L-shaped couch with its outer corner at the origin: the long leg runs along +x with its back at z = 0 (seats
  * facing −z), the short leg along −z with its back at x = 0 (seats facing +x); 0.95 m deep, an arm at each open end. */
 function lCouch(g:T.Group,long:number,short:number,mat:T.Material,accents:T.Material[]){
  const D=.95,back=.22,arm=.16,seat=.37;
  for(const [x0,x1,z0,z1] of [[0,long,-D,0],[0,D,-short,-D]]){box(g,(x0+x1)/2,0,(z0+z1)/2,x1-x0-.1,.07,z1-z0-.06,m.charcoal);box(g,(x0+x1)/2,.07,(z0+z1)/2,x1-x0,.3,z1-z0,mat,true);}
  box(g,long/2,seat,-back/2,long,.43,back,mat,true);box(g,back/2,seat,-(short+back)/2,back,.43,short-back,mat,true);
  box(g,long-arm/2,.07,-D/2,arm,.55,D,mat,true);box(g,D/2,.07,-short+arm/2,D,.55,arm,mat,true);
  // Seat cushions about 0.8 m wide along each leg; the corner square belongs to the long leg.
  const run=(from:number,to:number,put:(a:number,b:number)=>void)=>{const n=Math.max(1,Math.round((to-from)/.8));for(let i=0;i<n;i++)put(from+(to-from)*i/n+.01,from+(to-from)*(i+1)/n-.01);};
  run(back,long-arm,(a,b)=>box(g,(a+b)/2,seat,-(D+back)/2-.01,b-a,.13,D-back-.02,mat,true));
  run(D,short-arm,(a,b)=>box(g,(back+D)/2+.01,seat,-(a+b)/2,D-back-.02,.13,b-a,mat,true));
  // Loose pillows against the back, one turned into the corner.
  [[long*.42,-back-.07,0],[long*.7,-back-.07,0],[back+.2,-back-.2,Math.PI/4]].forEach(([x,z,turn],i)=>{const o=box(g,x,.47,z,.42,.4,.13,accents[i%accents.length],true);o.rotation.set(-.18,turn,0);});
 }
 /** Bolia's Cosima sofa bed with a chaise longue, "rechts" (kaschkasch; bolia.com 01-054-54_00131): 3.82 m wide, 1.04 m
  * deep, 0.65 m high to the back and the arms, seat 0.40 m high and 0.74 m deep, arms 0.31 m wide; the chaise is 1.34 m
  * wide with its arm and 1.80 m deep. The back's middle is at the origin, at z = 0, seats facing −z; seen from the front,
  * the chaise is on the right (−x). Low square modules on hidden feet: a base, a loose seat cushion and a back bolster
  * on each, and a block arm at each end. */
 function cosima(g:T.Group,mat:T.Material){
  const W=3.82,D=1.04,H=.65,arm=.31,chaise=1.34,deep=1.8,back=.3,base=.27,seat=.4,left=-W/2,right=W/2;
  const cut=left+chaise,middle=(right-arm-cut)/2;
  for(const x of [left+.05,cut-.05,cut+.05,right-.05])for(const z of [-.06,x<cut?-deep+.06:-D+.06])box(g,x,0,z,.04,.025,.04,m.charcoal);
  for(const x of [left+arm/2,right-arm/2])box(g,x,.02,-D/2,arm,H-.02,D,mat,true);
  const seatModule=(x0:number,x1:number,depth:number)=>{const x=(x0+x1)/2,w=x1-x0-.01;
   box(g,x,.02,-depth/2,w,base-.02,depth-.01,mat,true);// the base
   box(g,x,base,-(back+depth)/2,w-.02,seat-base,depth-back-.02,mat,true);// the seat cushion
   box(g,x,.02,-.075,w,.5,.15,mat,true);box(g,x,.38,-.225,w-.02,H-.38,.15,mat,true);};// the frame and the back bolster
  seatModule(left+arm,cut,deep);seatModule(cut,cut+middle,D);seatModule(cut+middle,right-arm,D);
 }
 function plant(g:T.Group){round(g,0,0,0,.24,.43,m.rust);for(let i=0;i<7;i++){const a=i*2.4,x=Math.cos(a)*.35,z=Math.sin(a)*.35;rod(g,[0,.35,0],[x,1+i*.07,z],.018,m.leaf);const leaf=solid(g,ball,m.leaf,x,1+i*.07,z,.16,.26,.08);leaf.rotation.z=a;}}
 /** The kitchen's sage joinery (owner photographs, Dec 2026): framed doors and drawer fronts of vertical tongue-and-groove
  * boards, small black knobs. In a group whose fronts face −z, the face's plane is z = front. */
 const groove=material('#c4c7b3','#929a7d');
 const leaf=(g:T.Group,x0:number,x1:number,y0:number,y1:number,front:number,mat=m.sage,lines=groove)=>{const w=x1-x0-.006,h=y1-y0-.006,x=(x0+x1)/2,y=y0+.003,z=front+.012,s=.075;
  box(g,x,y,z,w,h,.024,mat);for(const dx of [-w/2+s/2,w/2-s/2])box(g,x+dx,y,z-.016,s,h,.008,mat);
  box(g,x,y+h-s,z-.016,w-2*s,s,.008,mat);box(g,x,y,z-.016,w-2*s,s*1.2,.008,mat);
  const inner=w-2*s,n=Math.max(2,Math.round(inner/.075));for(let i=1;i<n;i++)box(g,x-inner/2+inner*i/n,y+s*1.2,z-.0125,.007,h-s*2.2,.002,lines);};
 const knob=(g:T.Group,x:number,y:number,front:number)=>{rod(g,[x,y,front-.004],[x,y,front-.03],.012,m.charcoal);solid(g,ball,m.charcoal,x,y,front-.034,.017,.017,.012);};
 const fixedKitchen=group(ground,0,0,0);fixedKitchen.name='retained-kitchen-joinery';
 const kitchenStart=ground.children.length;
 // Ground: sage kitchen, butcher-block island, Lacanche-style range and breakfast banquette.
 // The island, with the sink at the hall end, in a paler mint than the sage units (owner photographs from the island and
 // the garden door, Dec 2026): along each long side three pairs of panelled tongue-and-groove doors over a recessed
 // plinth, black knobs near the top where each pair meets, and a panelled end at each end. One solid oak top, 4.5 cm
 // thick, with the fireclay sink's rim just proud of it.
 let g=place(ground,870,337);g.name='kitchen-island';
 {const D=.95,L=3.05,H=.86,kick=.08,mint=material('#eceee6','#d3dbcd'),lines=material('#d4d8cc','#b1bba9');
  box(g,0,0,0,D-.12,kick,L-.12,mint);box(g,0,kick,0,D-.048,H-kick,L-.048,mint);
  for(const side of [1,-1]){const face=group(g,side*D/2,0,0,-side*Math.PI/2),n=6;
   for(let i=0;i<n;i++){const x0=-L/2+L*i/n,x1=x0+L/n;leaf(face,x0,x1,kick,H,0,mint,lines);knob(face,i%2?x0+.04:x1-.04,H-.09,0);}}
  for(const end of [1,-1])leaf(group(g,0,0,end*L/2,end>0?Math.PI:0),-D/2+.03,D/2-.03,kick,H,0,mint,lines);}
 box(g,0,.86,0,1.07,.045,3.15,worktop).name='kitchen-island-top';sink(g,0,.8,.86);
 // Range run from the north wall to the pier, cooker opposite the island; chrome trim (IMG_1448). Its oak top's back edge
 // meets the plaster of the kitchen's east wall (inner face x 961.75), the cabinets 2.5 cm off it.
 g=place(ground,949.9,297,Math.PI/2);g.name='kitchen-range-run';fixedKitchen.add(g);
 // Its base units in the same sage joinery (owner photograph from the garden door, Dec 2026): in each 0.55 m bay a shallow
 // drawer over a panelled door, black knobs, under one oak top.
 {cabinets(g,5.1,.88,m.sage,true,false);const w=5.1,n=Math.round(w/.55),front=-.324;
  for(let i=0;i<n;i++){const x0=-w/2+w*i/n,x1=x0+w/n,x=(x0+x1)/2;leaf(g,x0,x1,.72,.88,front);knob(g,x,.8,front);leaf(g,x0,x1,.04,.72,front);knob(g,x,.62,front);}}
const cooker=group(g,-1.1,0,-.03);box(cooker,0,0,-.04,1.13,.91,.64,m.charcoal);for(const x of [-.28,.28]){box(cooker,x,.15,-.366,.5,.49,.025,m.charcoal);box(cooker,x,.58,-.4,.35,.028,.045,nickel);}box(cooker,0,.91,-.04,1.16,.035,.67,m.charcoal);for(const x of [-.33,.33])for(const z of [-.22,.15])round(cooker,x,.946,z,.115,.018,m.charcoal);for(let i=0;i<5;i++)round(group(cooker,-.43+i*.215,.77,-.37,0),0,0,0,.035,.04,nickel).rotation.x=Math.PI/2;
 // The hood: a broad sage box about 2.1 m wide and 0.7 m deep on a black band 2 m up, its front sloping back to the
 // ceiling, over open sage shelf units either side of the cooker (ground plan; owner photograph of the range).
 {const hood=group(g,0,0,0);hood.name='kitchen-hood';const side=new T.Shape([[-.3,1.96],[.42,1.96],[.12,2.63],[-.3,2.63]].map(([x,y])=>new T.Vector2(x,y)));
  const body=new T.Mesh(new T.ExtrudeGeometry(side,{depth:2.1,bevelEnabled:false}).rotateY(Math.PI/2).translate(-2.15,0,0),m.sage);body.castShadow=true;body.receiveShadow=true;hood.add(body);
  // Its sloping front is boarded like the joinery: vertical tongue-and-groove lines.
  for(let i=1;i<26;i++){const x=-2.15+2.1*i/26;rod(hood,[x,1.96,-.4225],[x,2.63,-.1225],.006,groove);}
  box(hood,-1.1,1.84,-.06,2.12,.12,.74,m.charcoal);}
 for(const x of [-1.87,-.33]){const shelves=group(g,x,.935,.15);shelves.name='kitchen-open-shelves';for(const d of [-.19,.19])box(shelves,d,0,0,.02,.9,.3,m.sage);box(shelves,0,0,.145,.38,.9,.01,m.sage);for(const y of [.3,.6])box(shelves,0,y,0,.38,.02,.3,m.sage);}
 // Glossy taupe zellige (owner photograph from the garden door, Dec 2026) between the shelf units up to the hood; a floating oak shelf over the counter's north end (D546F362).
 box(g,-1.1,.94,.29,1.13,.9,.02,zellige);box(g,.75,1.48,.17,1.4,.04,.26,m.oak);
 // The tall-cabinet wall (owner photograph from the island, Dec 2026): one sage run, floor to ceiling, from the west
 // façade's inner face to the hall doorway's jamb. Five panelled bays over a plinth, west to east 0.70, 0.97, 0.66,
 // 0.97 and 0.69 m: the second from the west is the walk-in pantry's hidden door (the plan's door, build-model.ts),
 // split low down like the fourth, which is a door over a drawer front. Across the top an open shelf strip in three
 // bays (the three eastern bays share one), lit by LED strips under its top.
 {const run=group(fixedKitchen,0,.16,0);run.name='kitchen-tall-wall';
  const west=-6+.12+.225,east=p(952,0)[0],back=p(0,464)[1]-.09,depth=.62,front=back-depth;
  const H=2.79-.16,plinth=.09,doorTop=2.19,niche=2.22,top=H-.04;
  const led=new T.MeshStandardMaterial({color:'#fff1d6',emissive:'#ffd9a0',emissiveIntensity:0});led.userData.lamp=true;
  const widths=[.70,.97,.66,.97],edges=[west];for(const w of widths)edges.push(edges[edges.length-1]+w);edges.push(east);
  // Carcass sides at the ends and between the bays, full depth; those that also divide the shelf strip run to the top.
  edges.forEach((x,i)=>box(run,Math.min(Math.max(x,west+.01),east-.01),0,(front+back)/2,.02,i<3||i===5?H:doorTop,depth,m.sage));
  // Behind every door but the pantry's, the units' body; a recessed plinth under the doors.
  edges.slice(0,-1).forEach((x0,i)=>{const x1=edges[i+1];if(i===1)return;box(run,(x0+x1)/2,plinth,(front+.03+back)/2,x1-x0-.02,doorTop-plinth,back-front-.03,m.sage);box(run,(x0+x1)/2,0,(front+.05+back)/2,x1-x0-.02,plinth,back-front-.05,m.sage);});
  edges.slice(0,-1).forEach((x0,i)=>{const x1=edges[i+1];
   if(i===1){// The pantry's door: one leaf, its false split and plinth with it, clear to walk through.
    const door=group(run,0,0,0);box(door,(x0+x1)/2,0,front+.04,x1-x0-.03,plinth,.02,m.sage);leaf(door,x0,x1,plinth,.8,front);leaf(door,x0,x1,.8,doorTop,front);box(door,(x0+x1)/2,.797,front-.0015,x1-x0,.006,.002,groove);knob(door,x1-.05,1.01,front);
    hang.door(run,'door-pantry',{name:'kitchen-pantry-door',what:'pantry’s hidden door',leaves:[{parts:[door],hinge:[x0+.002,front-.003],turn:turning([1,0],[0,-1])}]});return;}
   if(i===3){leaf(run,x0,x1,plinth,.8,front);leaf(run,x0,x1,.8,doorTop,front);knob(run,(x0+x1)/2,.71,front);knob(run,x1-.05,1.01,front);return;}
   leaf(run,x0,x1,plinth,doorTop,front);knob(run,i===4?x0+.05:x1-.05,1.01,front);});
  // Shadow lines between the doors, at the false splits and under the shelf.
  for(const x of edges.slice(1,-1))box(run,x,plinth,front-.0015,.008,doorTop-plinth,.002,groove);
  box(run,(edges[3]+edges[4])/2,.797,front-.0015,edges[4]-edges[3],.006,.002,groove);
  box(run,(west+east)/2,doorTop-.004,front-.0015,east-west,.006,.002,groove);
  // The shelf strip: a deep shelf over the doors, a top rail to the ceiling, a back, and dividers into three bays.
  box(run,(west+east)/2,doorTop,(front+back)/2,east-west,niche-doorTop,depth,m.sage);box(run,(west+east)/2,top,(front+back)/2,east-west,H-top,depth,m.sage);
  box(run,(west+east)/2,niche,back-.01,east-west,top-niche,.02,m.sage);
  for(const [x0,x1] of [[edges[0],edges[1]],[edges[1],edges[2]],[edges[2],east]])box(run,(x0+x1)/2,top-.012,front+.05,x1-x0-.06,.008,.014,led);
  // On the shelves, as photographed: cast-iron pots, a tagine, cookbooks lying and standing.
  const yellow=material('#ead79a','#e2b929',.4),red=material('#d6a59c','#b8322a',.4),books=[m.rust,m.navy,m.cream,coral,m.leaf,m.pink,m.brass,m.white];
  const z=(front+back)/2,pot=(x:number,r:number,h:number,mat:T.Material)=>{round(run,x,niche,z,r,h,mat);round(run,x,niche+h,z,r*.92,.025,mat);round(run,x,niche+h+.025,z,.025,.02,m.charcoal);};
  pot(east-.45,.15,.13,yellow);pot(edges[2]-.2,.1,.09,yellow);
  for(const [x,n] of [[east-1,4],[edges[2]+.45,5]] as const)for(let i=0;i<n;i++)box(run,x,niche+i*.035,z+.02,.24-i%2*.02,.033,.19,books[(i*3+Math.round(x*7))%books.length]);
  for(let i=0;i<11;i++)box(run,edges[1]+.08+i*.042,niche,z+.04,.035,.2+(i*7%5)*.012,.16,books[i%books.length]);
  round(run,edges[0]+.35,niche,z,.12,.06,m.charcoal);solid(run,new T.ConeGeometry(.11,.17,20),red,edges[0]+.35,niche+.145,z);}
 g=place(ground,872,238);g.name='kitchen-breakfast-table';
 // An oak top on one black pedestal with a cross foot (owner photograph from the garden door, Dec 2026).
 box(g,0,.71,0,1.6,.04,.87,worktop);round(g,0,.04,0,.05,.67,m.charcoal);box(g,0,.66,0,.5,.05,.05,m.charcoal);box(g,0,.66,0,.05,.05,.5,m.charcoal);for(const r of [0,Math.PI/2])box(g,0,0,0,r?.06:.7,.04,r?.7:.06,m.charcoal);chair(g,.35,.8);chair(g,1.12,0,Math.PI/2);
 // The breakfast corner's built-in bench (owner photograph from the garden door, Dec 2026): one solid pine L pressed into
 // the north-west corner, its long leg under the window from the west wall to past the east curtain, its short leg down
 // the west wall to just past the table. Boxed bases to the floor, a seat board with a lip, plank backs up to the sill,
 // pale seat pads and loose cushions.
 {const bench=group(ground,0,.16,0);bench.name='kitchen-corner-bench';
  const west=-6+.345,north=-9.61+.345,east=-2.5,south=-7.3,deep=.6,back=.06,seat=.42,top=.62,pad=material('#e9e6de','#d8d4ca');
  const leg=(x0:number,x1:number,z0:number,z1:number)=>{const x=(x0+x1)/2,z=(z0+z1)/2,w=x1-x0,d=z1-z0;box(bench,x,0,z,w,seat-.03,d,m.pine);box(bench,x,seat-.03,z,w+.02,.03,d+.02,m.pine);};
  leg(west+back,east,north+back,north+deep);leg(west+back,west+deep,north+deep,south);
  // Plank backs against both walls, and end boards at the open ends.
  box(bench,(west+east)/2,0,north+back/2,east-west,top,back,m.pine);box(bench,west+back/2,0,(north+south)/2,back,top,south-north,m.pine);
  for(let y=.12;y<top;y+=.12){box(bench,(west+east)/2,y,north+back+.001,east-west,.004,.002,m.oak);box(bench,west+back+.001,y,(north+south)/2,.002,.004,south-north,m.oak);}
  box(bench,east-.015,0,north+deep/2,.03,seat+.02,deep,m.pine);box(bench,west+deep/2,0,south-.015,deep,seat+.02,.03,m.pine);
  box(bench,(west+east+back)/2,seat,north+(back+deep)/2,east-west-back-.02,.05,deep-back-.04,pad,true);box(bench,west+(back+deep)/2,seat,(north+deep+south)/2,deep-back-.04,.05,south-north-deep-.02,pad,true);
  const cushions:[number,number,number,T.Material][]=[[-5.2,north+back+.08,0,m.leaf],[-4.6,north+back+.08,0,m.pink],[-3.1,north+back+.08,0,m.rust],[-2.75,north+back+.08,0,m.pink],[west+back+.08,-8.75,Math.PI/2,m.pink],[west+back+.08,-8.2,Math.PI/2,m.sage],[west+back+.08,-7.7,Math.PI/2,m.pink]];
  for(const [x,z,turn,mat] of cushions){const o=turn?box(bench,x,seat+.05,z,.13,.38,.42,mat,true):box(bench,x,seat+.05,z,.42,.38,.13,mat,true);if(turn)o.rotation.z=.2;else o.rotation.x=-.2;}}
 // Long outdoor table on the kitchen terrace, with room to pass the sliding leaf.
 g=place(ground,747,345,Math.PI/2);g.name='kitchen-terrace-table';table(g,2.85,.88,.75,m.outdoorWood);for(const z of [-.78,.78]){box(g,0,.4,z,2.7,.05,.34,m.outdoorWood);for(const x of [-1.15,1.15])box(g,x,0,z,.06,.4,.28,m.outdoorWood);}
 rod(g,[0,0,0],[0,2.3,0],.045,m.white);solid(g,new T.ConeGeometry(1.4,.38,16),m.cream,0,2.2,0);
 for(const o of ground.children.slice(kitchenStart))o.userData.replacedBy='kitchen';
 // Oak Corner, Layout 2. Dimensions from the northwest outside corner of EP01,
 // x east and z south. The original range and the pantry wall remain in place.
 const layout=group(ground,WG_WEST,WG_FLOOR,WG_NORTH);
 layout.name='oak-corner-layout';layout.userData.addedBy='oakCorner';
 const limestone=material('#e4ddcf','#ded5c3',.48);limestone.userData.photo='stone';
 const dining=group(layout,1.8,0,5.1);dining.name='oak-table';
 box(dining,0,.705,0,1.04,.055,3.6,m.pine,true);
 // Two trestles between chair positions leave the heads of the table clear.
 for(const z of [-.9,.9]){
  box(dining,0,.65,z,.87,.055,.11,m.pine);
  for(const side of [-1,1])rod(dining,[side*.37,0,z],[side*.22,.68,z],.095,m.pine);
 }
 box(dining,0,.32,0,.07,.09,1.85,m.pine);
 for(const side of [-1,1]){
  for(const z of [3.75,4.65,5.55,6.45])chair(layout,1.8+side*.82,z,side*Math.PI/2,m.pine).name='oak-chair';
  chair(layout,1.8,5.1+side*2.1,side<0?Math.PI:0,m.pine).name='oak-chair';
 }
 // The bar faces north. A waterfall end and a narrow rail support it without
 // boxing in the three knee spaces. Continue the range worktop up to its end.
 const bar=group(layout,6.22,0,2.63);bar.name='oak-breakfast';
 box(bar,0,.865,0,2.44,.055,.62,m.pine,true);
 box(bar,-1.19,0,0,.06,.865,.59,m.pine);box(bar,0,.77,-.23,2.34,.095,.065,m.pine);
 box(layout,7.765,0,2.74,.62,.898,.47,m.sage);
 box(layout,7.765,.898,2.73,.65,.055,.47,worktop);
 for(const x of [5.4,6.18,6.96]){
  const stool=group(layout,x,0,3.24);stool.name='oak-stool';
  round(stool,0,.61,0,.205,.04,m.pine);round(stool,0,.65,0,.2,.035,m.cream);
  for(const dx of [-1,1])for(const dz of [-1,1])rod(stool,[dx*.18,0,dz*.18],[dx*.125,.62,dz*.125],.035,m.pine);
  rod(stool,[-.16,.22,-.16],[.16,.22,-.16],.025,m.brass);
 }
 // Espresso machine and tray on the east wall.
 const coffee=group(layout,7.8,0,3.76);
 box(coffee,0,.935,0,.38,.42,.35,m.charcoal,true);box(coffee,-.22,.935,0,.16,.035,.34,nickel);
 box(coffee,-.23,1.24,0,.14,.09,.32,nickel,true);round(coffee,-.24,.97,0,.04,.065,m.white);
 // 3.00 x 1.30 m, with a dishwasher in the first east bay and the prep
 // surface continuous south of the inset 70 x 44 cm basin.
 const island=group(layout,5.43,0,6.34);island.name='oak-island';
 box(island,0,0,0,1.07,.09,2.76,m.sage);box(island,0,.09,0,1.15,.78,2.86,m.sage);
 for(const side of [-1,1]){
  const face=group(island,.6*side,0,0,-side*Math.PI/2);
  for(let i=0;i<5;i++){
   const center=(i-2)*.58,door=group(face,center,0,0);
   leaf(door,-.29,.29,.09,.87,0);
   if(side===1&&i===0){door.name='oak-dishwasher';box(door,0,.78,-.026,.38,.018,.035,nickel);}
   else knob(door,0,.77,0);
  }
 }
 for(const side of [-1,1])leaf(group(island,0,0,1.45*side,side>0?Math.PI:0),-.6,.6,.09,.87,0);
 const slab=(left:number,right:number,top:number,bottom:number)=>box(island,(left+right)/2,.87,(top+bottom)/2,right-left,.055,bottom-top,limestone);
 slab(-.65,.65,-1.5,-.73);slab(-.65,.65,-.03,1.5);slab(-.65,.06,-.73,-.03);slab(.5,.65,-.73,-.03);
 box(island,.28,.87,-.38,.44,.003,.7,nickel);round(island,.28,.873,-.59,.04,.003,m.charcoal);
 rod(island,[.01,.925,-.38],[.01,1.24,-.38],.032,m.brass);
 rod(island,[.01,1.24,-.38],[.26,1.24,-.38],.032,m.brass);
 rod(island,[.26,1.24,-.38],[.26,1.18,-.38],.032,m.brass);
 // Four-poster bedroom and twin-basin bathroom.
 g=place(ground,1124,236);g.name='garden-bedroom-bed';g.userData.replacedBy='nook';bed(g,1.85,true);
 g=place(ground,1124,330);g.name='garden-bedroom-rug';g.userData.replacedBy='nook';rug(g,2.5,1.15,m.cream,true);
 // Linen-panelled pine wardrobes against the kitchen wall, either side of a service shaft (800A78C1).
 cabinets(place(ground,980,245,-Math.PI/2),2.68,2.05,m.pine,false);cabinets(place(ground,980,346,-Math.PI/2),2,2.05,m.pine,false);box(place(ground,980,301.5),0,0,0,.6,2.6,.42,m.white);
 tub(place(ground,1190,464));vanity(place(ground,1128,455,-Math.PI/2),1.85);g=place(ground,1086,487);box(g,0,0,0,.42,.43,.63,m.white,true);box(g,0,.43,-.22,.43,.5,.14,m.white,true);
 // Small hallway WC behind the stair: fixtures and doorway traced from the ground plan.
 g=place(ground,878,531,Math.PI/2);g.name='hall-wc-toilet';box(g,0,.02,0,.39,.34,.57,m.white,true);box(g,0,.35,0,.42,.07,.6,m.white,true);box(g,0,.06,.26,.43,.75,.12,m.white,true);
 // The vanity, a spruce top and shelf about 1 m long, fills the recess east of the room under a black-framed mirror, facing
 // the window (ground plan; photographs from the WC door): a white vessel basin, a brass spout from the tiled wall.
 g=place(ground,881,578,Math.PI/2);g.name='hall-wc-basin';box(g,0,.74,.02,1,.05,.42,m.pine);box(g,0,.3,.02,1,.03,.4,m.pine);solid(g,ball,m.white,0,.86,0,.24,.08,.17);rod(g,[0,1.06,.23],[0,1.06,.07],.018,m.brass);box(g,0,.77,.235,1.02,.48,.012,tile);
 {const mirror=box(g,0,1.15,.225,.6,.8,.03,m.charcoal);mirror.name='hall-wc-mirror';const silver=material('#dfe3e2','#b9bfbf',.05);silver.metalness=.9;box(g,0,1.19,.205,.52,.72,.01,silver);}
 // Dining alcove: a built-in U banquette, three white chairs on the open side.
 g=place(ground,1132,578);g.name='dining-alcove';g.userData.replacedBy='nook';table(g,2.65,1.02);for(const x of [-.9,0,.9])chair(g,x,.98);
 // The banquette is built in (owner photographs from the hall door, Dec 2026): pale knotty spruce boxes pressed into
 // the west wall (hall side), the north wall and the east façade, its west leg ending short of the hall door and its east
 // leg short of the garden door's curtain. The seat overhangs a recessed plinth; beige linen seat and back cushions in
 // panels, the backs straight against the plaster and topping out at the east window's sill; a solid spruce end board,
 // taller at the back, closes each leg. World metres, set in the alcove group's frame.
 {const bench=group(g,-g.position.x,0,-g.position.z);bench.name='dining-banquette';
  const west=p(1050,0)[0]+.09,north=p(0,524)[1]+.09,east=6-.345,westEnd=2.1,eastEnd=2.2;
  const D=.56,plinth=D-.1,board=.38,seat=.4,pad=.075,back=.09,top=.93,end=.045,linen=material('#e2d8c6','#bfae92');linen.userData.photo='linen';
  const span=(x0:number,x1:number,y0:number,y1:number,z0:number,z1:number,mat:T.Material,soft=false)=>box(bench,(x0+x1)/2,y0,(z0+z1)/2,x1-x0,y1-y0,z1-z0,mat,soft);
  // Plinths, seat boards and the end boards.
  span(west,east,0,board,north,north+plinth,m.pine);span(west,west+plinth,0,board,north,westEnd,m.pine);span(east-plinth,east,0,board,north,eastEnd,m.pine);
  span(west,east,board,seat,north,north+D,m.pine);span(west,west+D,board,seat,north+D,westEnd-end,m.pine);span(east-D,east,board,seat,north+D,eastEnd-end,m.pine);
  for(const [x0,x1,z1] of [[west,west+D,westEnd],[east-D,east,eastEnd]] as const){span(x0,x1,0,seat,z1-end,z1,m.pine);const [a,b]=x0===west?[x0,x0+.14]:[x1-.14,x1];span(a,b,seat,top+.02,z1-end,z1,m.pine);}
  // Cushion panels about a metre wide, with a finger's gap between them.
  const panels=(from:number,to:number,size:number,put:(a:number,b:number)=>void)=>{const n=Math.max(1,Math.round((to-from)/size));for(let i=0;i<n;i++)put(from+(to-from)*i/n+.006,from+(to-from)*(i+1)/n-.006);};
  panels(west+back,east-back,1.05,(a,b)=>span(a,b,seat,seat+pad,north+back,north+D,linen,true));
  panels(north+D,westEnd-end,1.05,(a,b)=>span(west+back,west+D,seat,seat+pad,a,b,linen,true));
  panels(north+D,eastEnd-end,1.05,(a,b)=>span(east-D,east-back,seat,seat+pad,a,b,linen,true));
  panels(west+back,east-back,.82,(a,b)=>span(a,b,seat+pad,top,north,north+back,linen,true));
  panels(north,westEnd-end,.82,(a,b)=>span(west,west+back,seat+pad,top,a,b,linen,true));
  panels(north,eastEnd-end,.82,(a,b)=>span(east-back,east,seat+pad,top,a,b,linen,true));
  // Loose velvet cushions in rust and pink, as photographed, leaning on the backs.
  const lean:[number,number,number,T.Material][]=[[west+back+.08,north+.75,1,m.rust],[west+back+.08,north+1.2,1,m.pink],[2.05,north+back+.08,0,m.rust],[2.5,north+back+.08,0,m.pink],[3.75,north+back+.08,0,m.pink],[4.15,north+back+.08,0,m.rust],[east-back-.08,north+.8,-1,m.pink]];
  for(const [x,z,side,mat] of lean){const o=side?box(bench,x,seat+pad,z,.13,.4,.43,mat,true):box(bench,x,seat+pad,z,.43,.4,.13,mat,true);if(side)o.rotation.z=.2*side;else o.rotation.x=-.2;}}
 // Living: two facing sofas, transparent coffee table and woven chair by the garden.
 g=place(ground,1020,784);
 {const west=sofa(g,-2.05,0,2.9,-Math.PI/2);west.name='living-west-sofa';west.userData.replacedBy='nook';}
 {const east=sofa(g,2.05,0,2.9,Math.PI/2);east.name='living-east-sofa';east.userData.replacedBy='nook';}
 {const glassTable=group(g,0,0,0);glassTable.name='living-glass-table';glassTable.userData.replacedBy='nook';table(glassTable,1.45,1.05,.42,clear);}
 const cane=place(ground,1190,827,-.5);chair(cane,0,0,0,m.oak);box(cane,0,.47,0,.5,.13,.48,m.cream,true);plant(place(ground,1194,700));g=place(ground,920,841);round(g,0,0,0,.22,.025,m.charcoal);rod(g,[0,0,0],[0,1.5,0],.025,m.charcoal);solid(g,new T.ConeGeometry(.25,.2,20),m.charcoal,.13,1.53,0);
 // Layout Updates (renovation-data.ts), shown only with it. The garden bedroom becomes a family room: a television hangs
 // low on the north wall where the bed stood, just over an oak console, Bolia's Cosima sofa with a chaise faces it, and the
 // striped rug lies between them.
 const screen=material('#2b2e30','#14171a',.28),walnut=material('#8a6a4f','#5e4130',.5),leather=material('#3b3532','#26201d',.42);
 const darkMetal=material('#4a4d4c','#2e3131',.35);darkMetal.metalness=.6;
 const dustGreen=material('#cfd2c6','#5c6555',.95);dustGreen.userData.photo='linen';dustGreen.userData.piping='#55584a';
 const wool=material('#ece4d4','#e6dac3'),terracotta=material('#d9b6a0','#b4664b'),ochreWool=material('#e2cfa6','#c7994e');
 const northFace=-9.61+.12+.225,southFace=9.61-.12-.225,westFace=-6+.12+.225;
 {const family=group(ground,0,.16,0);family.name='family-room';family.userData.addedBy='nook';const [bx]=p(1124,0);
  // An 85-inch screen (1.885 × 1.06 m) over a console a little wider.
  const media=group(family,bx,0,northFace+.21);media.name='family-room-console';box(media,0,0,0,2.1,.08,.36,m.charcoal);box(media,0,.08,0,2.2,.38,.42,m.oak);for(const x of [-.55,.55])box(media,x,.11,.212,1.07,.32,.008,m.oak);
  const tv=group(family,bx,0,northFace+.025);tv.name='family-room-tv';box(tv,0,.58,0,1.905,1.08,.035,m.charcoal);box(tv,0,.59,.019,1.885,1.06,.004,screen).name='family-room-tv-screen';
  // Bolia's Cosima with its chaise in Globa corduroy, Dust Green, centred on the television (no armchair).
  const couch=group(family,bx,0,-5.4);couch.name='family-room-couch';cosima(couch,dustGreen);
  const mat=group(family,3,0,-7.45);mat.name='family-room-rug';rug(mat,2.6,2.2,m.cream,true);
 }
 // In the living room: an L-shaped couch pressed into the south-west corner with the glass coffee table inside the L,
 // a second lounge chair and ottoman beside it, and a warm wool rug before the fire. The east façade's dining table
 // moves to the middle of the room (renovations.ts).
 {const living=group(ground,0,.16,0);living.name='living-room-layout';living.userData.addedBy='nook';
  const corner=[westFace+.02,southFace-.02];
  const couch=group(living,corner[0],0,corner[1]);couch.name='living-l-couch';lCouch(couch,-2.9-corner[0],corner[1]-6.75,m.cream,[m.rust,m.grey,m.sage]);
  const glassTable=group(living,-3.61,0,7.42);glassTable.name='living-glass-table-in-l';table(glassTable,1.45,1.05,.42,clear);
  const facing=2.267,{chair,ottoman}=loungeChair({walnut,leather,metal:darkMetal});
  const easy=group(living,-1.8,0,5.85,facing);easy.name='living-lounge-chair';easy.add(chair);
  const rest=group(living,-2.41,0,6.36,facing);rest.name='living-lounge-ottoman';rest.add(ottoman);
  // Terracotta wool with a cream border and an ochre line, centred on the fireplace.
  const fire=group(living,-.055,0,7.55);fire.name='living-fireside-rug';box(fire,0,.004,0,3,.012,2.2,wool);box(fire,0,.006,0,2.76,.012,1.96,ochreWool);box(fire,0,.008,0,2.66,.012,1.86,terracotta);
 }
 // The entrance closet (owner photograph down the corridor, Dec 2026): one knotty spruce unit about 3.9 m long against the
 // corridor's south wall, ending clear of the courtyard doorway. West to east: a pair of tall doors with long bar pulls,
 // a column of four drawers, an open coat niche with a shoe shelf, a narrow column of four drawers and a single tall
 // door; open cubbies over the drawers and the niche, under a deep top band. Module widths are read off the photo's
 // perspective; heights, pulls and contents are estimates.
 {const x0=-12.56,x1=-8.66,L=x1-x0,H=2.35,D=.6,kick=.07,band=2.25,shelf=1.83,f=-D/2,side=.04,div=.025;
  const run=group(ground,(x0+x1)/2,.16,3.44-D/2);run.name='entry-storage-clear-of-courtyard-door';run.userData.replacedBy='artWall';
  const spruce=material('#e3d3b3','#dcb98c',.7);spruce.userData.photo='oak';const knot=material('#8a7560','#7a5230',.8);
  const seam=material('#a99272','#7a5a36',.9),bronze=material('#6e665c','#3a2f26',.45);bronze.metalness=.6;
  box(run,0,0,D/2-.01,L,H,.02,spruce);box(run,0,band,0,L,H-band,D,spruce);box(run,0,0,.02,L-.02,kick,D-.04,seam);
  for(const dx of [-1,1])box(run,dx*(L/2-side/2),0,0,side,H,D,spruce);
  const modules:[number,'pair'|'drawers'|'niche'|'door'][]=[[1.18,'pair'],[.67,'drawers'],[.78,'niche'],[.5,'drawers'],[.69,'door']];
  // Sparse dark knots, placed by a fixed hash so they stay put between builds.
  const rnd=oldRandom(7);
  const slab=(a:number,b:number,y0:number,y1:number)=>{box(run,(a+b)/2,y0+.002,f-.01,b-a-.006,y1-y0-.004,.02,spruce);
   for(let k=Math.round((b-a)*(y1-y0)*3*rnd()+.4);k>0;k--){const r=.008+.01*rnd(),o=solid(run,cyl,knot,a+.04+(b-a-.08)*rnd(),y0+.04+(y1-y0-.08)*rnd(),f-.0205,r,.002,r*1.5);o.rotation.x=Math.PI/2;}};
  const bar=(x:number,y0:number,y1:number)=>{box(run,x,y0,f-.045,.02,y1-y0,.012,bronze);for(const y of [y0+.05,y1-.07])box(run,x,y,f-.035,.014,.02,.03,bronze);};
  let a=-L/2+side;
  modules.forEach(([w,kind],i)=>{const b=a+w,l=a+(i?div/2:0),r=b-(i<modules.length-1?div/2:0),cx=(l+r)/2;
   if(i<modules.length-1)box(run,b,kick,0,div,band-kick,D,spruce);
   if(kind==='pair'||kind==='door'){box(run,cx,kick,f+.005,r-l,band-kick,.01,seam);
    if(kind==='pair'){slab(l,cx,kick,band);slab(cx,r,kick,band);bar(cx-.05,.28,1.38);bar(cx+.05,.28,1.38);}
    else{slab(l,r,kick,band);bar(l+.06,.28,1.38);}}
   else{box(run,cx,shelf-.025,0,r-l,.025,D-.02,spruce);
    if(kind==='drawers'){box(run,cx,kick,f+.005,r-l,shelf-.025-kick,.01,seam);const h=(shelf-.025-kick)/4;
     for(let k=0;k<4;k++){const y0=kick+k*h;slab(l,r,y0,y0+h);box(run,cx,y0+h-.075,f-.021,.11,.018,.004,m.charcoal);}}
    else{box(run,cx,kick,0,r-l,.02,D-.02,spruce);box(run,cx,.17,0,r-l,.025,D-.04,spruce);
     rod(run,[l,1.7,0],[r,1.7,0],.022,m.charcoal);
     [[.14,m.navy],[.3,m.charcoal],[.46,material('#a7a58e','#55573c',.95)]].forEach(([dx,mat],k)=>{const coat=box(run,l+(dx as number),.72+k*.05,.02,.13,.94-k*.05,.44,mat as T.Material,true);coat.rotation.z=(k-1)*.04;});
     for(const [dx,y] of [[.2,.195],[.48,.195],[.3,kick+.02]])for(const s of [-.055,.055])box(run,l+dx+s,y,-.02,.09,.09,.27,m.charcoal,true);}
    // Odds and ends in the cubbies: a cap, a pair of trainers.
    if(kind==='niche')solid(run,ball,m.cream,cx-.15,shelf+.02,0,.1,.08,.11);else for(const s of [-.055,.055])box(run,cx+s,shelf,.02,.09,.08,.26,i===1?m.white:m.grey,true);}
   a=b;});
  // A small spruce bench against the same wall, just west of the closet.
  const seat=group(ground,x0-.12-.55,.16,3.44-.19);seat.name='entry-closet-bench';
  box(seat,0,.405,0,1.1,.045,.38,spruce);for(const dx of [-.53,.53])box(seat,dx,0,0,.04,.405,.38,spruce);box(seat,0,.1,.16,1.02,.06,.04,spruce);
  // Entrance Art Wall (James, 2026-12-20): with the closet out, one large colour-field canvas hangs centred on the bare
  // wall, 2.8 × 1.7 m from 0.6 m above the floor. Two stacked fields, deep ultramarine over burnt orange, each with a
  // softer inner block, on a raw linen ground with a thin vermilion seam between them: a nod to the big abstract
  // paintings of the 1950s, not a copy of any one work. Gallery-wrapped, 4.5 cm deep, hung flat on the wall.
  {const art=group(ground,(x0+x1)/2,.16,3.44-.03);art.name='entry-art-wall';art.userData.addedBy='artWall';
   const W=2.8,Hc=1.7,y0=.6,fz=-.0235,paint=(c:string,r=.85)=>material(c,c,r);
   const linen=paint('#d9cfbc',.95),blue=paint('#1f2f6b'),blueSoft=paint('#2c3f86'),orange=paint('#c25a24'),orangeSoft=paint('#d4722f'),seam=paint('#b8321f',.8);
   box(art,0,y0,0,W,Hc,.045,linen);
   const field=(y:number,h:number,outer:T.Material,inner:T.Material)=>{box(art,0,y,fz,W-.24,h,.003,outer);box(art,0,y+.1,fz-.002,W-.5,h-.2,.003,inner);};
   field(y0+.66,Hc-.78,blue,blueSoft);field(y0+.12,.46,orange,orangeSoft);box(art,0,y0+.6,fz,W-.24,.025,.003,seam);}}
 plant(place(ground,781,600));
 // A long dark elm sideboard of drawers against the dining-room wall, clear of the doorway at its south end, a large pale
 // green canvas leaning on the wall above it (owner photograph from the hall).
 {g=place(ground,1037.5,557.5,Math.PI/2);g.name='hall-sideboard';const elm=material('#8a7766','#4d3d2f',.75);
  box(g,0,.84,0,2.45,.05,.5,elm);for(const x of [-1.15,1.15])for(const z of [-.2,.2])box(g,x,0,z,.07,.84,.07,elm);
  box(g,0,.44,.01,2.36,.4,.46,elm);box(g,0,.08,.01,2.36,.03,.46,elm);for(const x of [-.4,.4])box(g,x,.11,.01,.04,.33,.46,elm);
  for(const [y,count] of [[.64,5],[.46,4]] as const)for(let i=0;i<count;i++){const w=2.3/count,x=-1.15+w*(i+.5);box(g,x,y+.01,-.225,w-.03,.16,.02,elm);round(group(g,x,y+.09,-.24),0,0,0,.018,.012,m.charcoal).rotation.x=Math.PI/2;}
  const lean=place(ground,1037.5,557.5,Math.PI/2);lean.name='hall-canvas';const canvas=group(lean,.35,.89,.12);canvas.rotation.x=.08;box(canvas,0,0,0,1.25,1.55,.035,m.oak);box(canvas,0,.03,-.019,1.19,1.49,.004,material('#d8dbc4','#bcc192',.9));}
 // Garage: worktop wall, shoe shelves, coat rail, door insides and openers as photographed (garage-fitout.ts).
 garageFitout(ground,material,hang,garageFaces);
 // Guest yoga room, rust lounge modules and glazed sauna. The Pilates Design Studio (studio.ts) hides the movable
 // pieces through their own group, which no Change switches.
 const clearable=group(ground,0,0,0);clearable.name='studio-clearable';clearable.userData.studioLoose=true;
 g=place(clearable,256,865,-.093);g.name='yoga-mat';g.userData.replacedBy='reformer';rug(g,.72,1.8,m.grey);round(g,.05,.04,-.63,.17,.55,m.rust).rotation.x=Math.PI/2;
 // Pilates Reformer (James's concept A, 2026-11-30): a 2.41 × 0.70 m studio reformer along the stair wall, head to the
 // north, 0.6 m off the west and north walls, leaving a 1.41 m walkway at its foot from the Entrée and wellness doors to
 // the garden door. The mat moves east beside it, 0.81 m clear. Only the model's own materials.
 g=place(clearable,292.05,868.45,-.093);g.name='reformer-yoga-mat';g.userData.addedBy='reformer';rug(g,.72,1.8,m.grey);round(g,.05,.04,-.63,.17,.55,m.rust).rotation.x=Math.PI/2;
 {const r=place(clearable,240.94,847.88,-.093);r.name='pilates-reformer';r.userData.addedBy='reformer';
  // Local frame: x across (0.70 m), z along (2.41 m), head end at z −1.205 (north), foot end at +1.205.
  const L=2.41,half=L/2,top=.3,maple=m.pine,steel=nickel,pad=m.charcoal;
  // Maple frame: two side rails and two end boards on low black feet.
  for(const x of [-.32,.32])box(r,x,.1,0,.06,.2,L,maple);
  for(const z of [-half+.03,half-.03])box(r,0,.1,z,.7,.2,.06,maple);
  for(const x of [-.32,.32])for(const z of [-half+.08,0,half-.08])box(r,x,0,z,.08,.1,.12,m.charcoal);
  // Aluminium tracks along the rails' inner edges, with a centre stop at the foot end.
  for(const x of [-.27,.27])box(r,x,top-.035,0,.035,.035,L-.12,steel);
  // Carriage at rest near the foot end: a black upholstered bed on a steel chassis with four wheels in the tracks, a
  // headrest at its north end, two shoulder blocks and a cleat each side for the ropes.
  const c0=-.345,c1=.585,cz=(c0+c1)/2,cl=c1-c0;
  box(r,0,top,cz,.58,.04,cl,steel);
  for(const x of [-.27,.27])for(const z of [c0+.12,c1-.12])solid(r,cyl,m.charcoal,x,top-.01,z,.028,.02,.028).rotation.z=Math.PI/2;
  box(r,0,top+.04,cz+.07,.58,.06,cl-.14,pad,true);
  const head=box(r,0,top+.06,c0+.08,.4,.05,.18,pad,true);head.rotation.x=-.18;
  for(const x of [-.13,.13]){box(r,x,top+.1,c0+.26,.1,.13,.12,pad,true);box(r,x,top+.1,c0+.26,.06,.015,.06,steel);}
  for(const x of [-.3,.3])box(r,x,top+.02,c0+.12,.03,.05,.08,steel);
  // Gear bar across the foot end and five springs from it to the carriage, colour-coded by tension (two red, green, blue
  // and yellow, as on studio reformers): each a rod wound with rings.
  const gear=c1+.2;rod(r,[-.26,top-.03,gear],[.26,top-.03,gear],.025,steel);
  [m.rust,m.rust,m.sage,m.navy,m.brass].forEach((mat,i)=>{const x=-.2+i*.1;rod(r,[x,top-.03,gear],[x,top-.03,c1],.012,steel);
   for(let k=0;k<7;k++){const ring=solid(r,cyl,mat,x,top-.03,c1+.025+k*.025,.018,.016,.018);ring.rotation.x=Math.PI/2;}});
  // Padded footbar on two uprights rising from the rails, leaning slightly towards the carriage.
  const fz=half-.34;for(const x of [-.31,.31])rod(r,[x,top,fz+.04],[x,.62,fz-.04],.035,steel);
  rod(r,[-.33,.62,fz-.04],[.33,.62,fz-.04],.055,pad);
  // Standing platform over the foot end.
  box(r,0,top,half-.15,.58,.035,.24,pad,true);
  // Rope risers at the head end, a pulley on each, the ropes running from the carriage's cleats up over the pulleys and
  // down to the loop straps hanging on the risers' hooks.
  for(const s of [-1,1]){const x=s*.33,zr=-half+.04;
   box(r,x,top-.1,zr,.04,.62,.04,steel);
   const wheel=solid(r,cyl,m.charcoal,x,top+.5,zr+.03,.035,.02,.035);wheel.rotation.z=Math.PI/2;
   rod(r,[s*.3,top+.04,c0+.12],[x,top+.53,zr+.03],.008,m.charcoal);
   rod(r,[x,top+.53,zr+.03],[x+s*.03,top+.3,zr+.02],.008,m.charcoal);
   const loop=solid(r,new T.TorusGeometry(.06,.012,6,16),pad,x+s*.03,top+.22,zr+.02);loop.rotation.y=Math.PI/2;
   box(r,x+s*.03,top+.28,zr+.02,.015,.04,.02,steel);}}
 g=place(clearable,245,1117,-.093);g.name='wellness-lounge';sofa(g,0,1.28,2.1,0,m.rust);sofa(g,.86,-.15,1.75,Math.PI/2,m.rust,false);table(group(g,-.24,0,-.24),.73,.73,.31,m.charcoal);
 // Full corner sauna, 2.1 m high: timber lining, stepped L benches, glazed front and stone heater.
 // Clay-plastered walls and ceiling inside; timber only on the benches and the spruce front frame (IMG_1582).
 g=place(ground,127,1143,-.093);g.name='guest-corner-sauna';
 box(g,0,0,0,2.72,.06,3.03,m.pine);box(g,-1.3,0,0,.12,2.1,3.03,clay);box(g,0,0,1.46,2.72,2.1,.1,clay);box(g,0,0,-1.46,2.72,2.1,.1,clay);
 box(g,0,2.1,0,2.72,.08,3.03,clay).name='guest-sauna-ceiling';
 passable(box(g,1.32,0,-.9,.03,2.1,1.2,clear));passable(box(g,1.32,0,1,.03,2.1,1,clear));for(const z of [-1.46,-.3,.5,1.46])box(g,1.34,0,z,.05,2.1,.045,m.pine);box(g,1.34,2.1,0,.05,.05,3,m.pine);
 hang.door(g,'door-sauna',{what:'sauna’s door',leaves:[{parts:[box(g,1.32,0,.1,.03,2.1,.8,clear),box(g,1.37,1,.4,.045,.28,.045,m.oak)],hinge:[1.34,-.3],turn:turning([0,1],[1,0])}]});
 box(g,-.94,0,0,.65,.42,2.8,m.pine);box(g,-.64,0,1.08,1.94,.75,.69,m.pine);box(g,-.95,0,.1,.62,.75,2.63,m.pine);
 for(let i=0;i<12;i++)box(g,-.64,.755,.77+i*.054,1.93,.018,.025,m.oak);
 for(let i=0;i<11;i++)box(g,-1.25+i*.054,.755,.1,.026,.018,2.63,m.oak);
 box(g,.81,0,-1,.4,.66,.45,m.charcoal);for(let i=0;i<9;i++)solid(g,ball,m.grey,.7+(i%3)*.1,.68,-1.1+Math.floor(i/3)*.1,.066,.05,.06);

 // Guest WC: wall-hung toilet under the west window and a long green-marble trough on the south wall (IMG_1588).
 g=place(ground,98,960,-Math.PI/2-.093);g.name='guest-wc-toilet';box(g,0,.25,-.02,.37,.15,.52,m.white,true);box(g,0,.4,-.02,.4,.05,.55,m.white,true);box(g,0,.1,.27,.45,.9,.08,m.white,true);
 g=place(ground,140,982,-.093);g.name='guest-wc-trough';box(g,0,.72,0,2.3,.16,.42,m.marble);box(g,0,.86,-.02,2,.012,.3,m.charcoal);for(const x of [-.5,.5]){rod(g,[x,.88,.2],[x,1.1,.2],.018,m.brass);rod(g,[x,1.1,.2],[x,1.1,.06],.018,m.brass);}
 // Shower room beside the WC.
 g=place(ground,114,1038,-.093);g.name='guest-shower';box(g,0,.015,0,1.45,.04,1.95,m.white,true);rod(g,[-.68,.08,0],[-.68,2,0],.023,m.charcoal);rod(g,[-.68,2,0],[-.4,2,0],.023,m.charcoal);box(g,-.4,1.97,0,.22,.03,.22,m.charcoal);
 // Wellness fireplace (James's photo from the sauna, 2026-12-15): a low spruce hearth platform with a black top along
 // the yoga partition's south face, wall to wall; on it an open black steel firebox, closed at the back and west, open
 // to the front and east under a steel lintel; above, a pale spruce hood whose front slopes back to the ceiling.
 // Local frame: x east, z south, the partition face at z −0.45, the east wall at x +1.29, the partition's end at −1.28.
 g=place(ground,280,970,-.093);g.name='wellness-fireplace';g.userData.studioWall=true;g.userData.replacedBy='guestOpen';
 {const x0=-.68,x1=.62,w=x1-x0,cx=(x0+x1)/2,back=-.45,top=.33,lintel=1.15,ceiling=2.63;
  box(g,0,0,.05,2.57,.3,1,m.pine);box(g,0,.3,.05,2.57,.03,1,m.charcoal);
  box(g,cx,top,back+.02,w,lintel-top,.04,m.charcoal);box(g,x0+.02,top,-.1,.04,lintel-top,.7,m.charcoal);box(g,cx,lintel-.15,-.1,w,.15,.7,m.charcoal);
  // The hood narrows as it rises: its front slopes back and its east side draws in; the west side stays plumb.
  const frustum=new T.BoxGeometry(1,1,1),pos=frustum.attributes.position;
  for(let i=0;i<pos.count;i++){const up=pos.getY(i)>0,east=pos.getX(i)>0,front=pos.getZ(i)>0;
   pos.setXYZ(i,east?(up?x1-.2:x1):(up?x0+.03:x0),up?ceiling:lintel,front?(up?-.1:.25):back);}
  frustum.computeVertexNormals();
  const hood=new T.Mesh(frustum,m.pine);hood.name='wellness-fireplace-hood';hood.castShadow=true;hood.receiveShadow=true;g.add(hood);}
 // Kettlebells on a rubber mat in front of the hearth; loose, so the Pilates studio clears them.
 g=place(clearable,275.45,999.36,-.093);g.name='wellness-kettlebells';rug(g,1.7,.5,m.grey);
 for(let i=0;i<9;i++){const r=.075+(i%3)*.012,x=-.72+i*.18;solid(g,ball,m.charcoal,x,.02+r,0,r,r,r);rod(g,[x-.05,.02+r*1.6,0],[x-.05,.02+r*2.5,0],.025,m.charcoal);rod(g,[x+.05,.02+r*1.6,0],[x+.05,.02+r*2.5,0],.025,m.charcoal);rod(g,[x-.06,.02+r*2.5,0],[x+.06,.02+r*2.5,0],.025,m.charcoal);}
 const courtyardStart=ground.children.length;
 // Existing covered courtyard has a long built-in lounge, rather than the proposed dining layout.
 g=place(ground,620,693);sofa(g,0,0,4.8,Math.PI,m.grey,false);for(const x of [-.5,.5])round(g,x,0,1.25,.2,.42,m.oak);
 // Guest-side loggia: rattan bench against the wall between the yoga and wellness doors, two armchairs and a small side
 // table (FDE39D63).
 g=place(ground,352,982,-Math.PI/2-.093);g.name='loggia-rattan-seating';box(g,0,0,0,1.9,.4,.46,m.oak,true);box(g,0,.4,0,1.85,.09,.44,m.cream,true);
 for(const x of [-.62,.62]){const c=group(g,x,0,-1.05,Math.PI);box(c,0,0,0,.72,.42,.7,m.oak,true);box(c,0,.42,.27,.72,.4,.16,m.oak,true);for(const side of [-.33,.33])box(c,side,.42,0,.08,.2,.66,m.oak,true);box(c,0,.42,-.04,.56,.09,.52,m.cream,true);}
 round(g,0,0,-1.05,.24,.45,m.oak);
 // On the loggia paving, 0.14 m below the link floor.
 for(const o of ground.children.slice(courtyardStart)){o.userData.replacedBy='courtyard';o.position.y-=.14;}
 // The owner confirms the two mirrored north bedrooms. Each four-poster runs north–south with its long side along the
 // dividing wall and its head against the bathroom wall, its foot clear of the gable window; the bedside table stands
 // on the open side by the head (owner's sketch, 30 Nov 2026).
 g=place(upper,1028,236,Math.PI);g.name='northwest-bed-against-divider';bed(g,1.6,true,false,[1]);desk(place(upper,925,337,-Math.PI/2),2.55);
 g=place(upper,1100,236,Math.PI);g.name='northeast-bed-against-divider';bed(g,1.6,true,false,[-1]);desk(place(upper,1203,337,Math.PI/2),2.55);
 // Northwest bedroom, in the corner under the west slope beside the gable window (owner photograph): a folding love
 // seat of pale round timber with a grey sling cushion, a sheepskin over its back, and a black wire side table with a
 // glass top. The seat faces into the room, turned toward the south-east.
 g=place(upper,927,220,.6);g.name='northwest-bedroom-love-seat';
 {const half=.64,lean=(t:number)=>[.95*t,.35-.8*t] as const;
  for(const x of [-half,half]){rod(g,[x,0,.35],[x,.95,-.45],.04,m.pine);rod(g,[x,0,-.35],[x,.42,.4],.04,m.pine);}
  for(const [y,z] of [[.03,-.35],[.03,.35],[.42,.4],[.95,-.45]])rod(g,[-half-.03,y,z],[half+.03,y,z],.035,m.pine);
  const seat=box(g,0,.33,.06,1.2,.07,.6,m.grey,true);seat.rotation.x=-.12;
  const [by,bz]=lean(.7);const back=box(g,0,by-.3,bz+.05,1.2,.6,.06,m.grey,true);back.rotation.x=-.7;
  // The sheepskin: a soft, uneven fleece over the right of the back, its tail on the seat.
  for(const [x,dy,rx,ry,turn] of [[.2,.1,.22,.3,-.3],[.36,-.08,.24,.24,.4],[.12,-.14,.18,.16,0]])solid(g,ball,m.white,x,by+dy,bz+.1-dy*.8,rx,ry,.06).rotation.set(-.7,0,turn);solid(g,ball,m.white,.36,.42,.06,.24,.04,.22).rotation.set(-.12,.4,0);
  for(const [x,mat,turn] of [[-.36,m.white,.12],[.02,m.navy,-.1]] as [number,T.Material,number][]){const o=box(g,x,.38,-.12,.38,.34,.12,mat,true);o.rotation.set(-.55,turn,0);}
  const t=group(g,-1.02,0,.34);const r=.24;round(t,0,.5,0,r,.012,clear);
  for(let i=0;i<8;i++){const a=i*Math.PI/4,b=a+Math.PI/4,c=a+Math.PI*.55;rod(t,[r*Math.cos(a),.5,r*Math.sin(a)],[r*Math.cos(b),.5,r*Math.sin(b)],.012,m.charcoal);rod(t,[.17*Math.cos(a),.22,.17*Math.sin(a)],[.17*Math.cos(b),.22,.17*Math.sin(b)],.012,m.brass);rod(t,[r*Math.cos(a),.5,r*Math.sin(a)],[.19*Math.cos(c),0,.19*Math.sin(c)],.012,m.charcoal);}
  round(t,.06,.506,.02,.06,.08,m.white);}
 g=place(upper,1128,766);rug(g,4,4.4,rugPink);
 // The bed's headboard stands against the west wall, facing the television across the rug.
 g=place(upper,1087,760,Math.PI/2);g.name='south-bedroom-bed-against-west-wall';g.userData.replacedBy='fourPoster';bed(g,1.8,false,true,[]);
 // Four-Poster Bed (James's photos, 2026-12-09): his framed Swiss stone pine (Zirbe) bed, tried in the low bed's place,
 // head to the west wall. Estimated from the photos, not measured: a 1.80 × 2.00 m mattress in a frame 1.98 × 2.20 m
 // outside, 2.15 m high, on 9 cm square posts joined by a full top rail; solid knotty boards 0.42 m high along the sides
 // and foot, an upholstered linen headboard between the head posts, and a round tree-stump table with a brass disc lamp
 // each side. Local frame as bed(): x across, head at −z.
 {const b=place(upper,1087,760,Math.PI/2);b.name='south-bedroom-four-poster';b.userData.addedBy='fourPoster';
  const zirbe=material('#e3d3b3','#dcb98c',.7);zirbe.userData.photo='oak';const knot=material('#8a7560','#6e4526',.8);
  const stump=material('#dcc6a0','#cfa06a',.75);stump.userData.photo='oak';
  const linen=material('#ebe6dc','#e4ddcf',.95);linen.userData.photo='linen';const lilac=material('#e4dadc','#d6c4c9',.95);const olive=material('#d6d3bd','#b8ae78',.95);
  const marble=material('#efede8','#e9e6df',.35);
  const W=1.98,L=2.2,P=.09,H=2.15,z0=-1.12,z1=z0+L,zc=(z0+z1)/2,xs=W/2-P/2,head=z0+P/2,foot=z1-P/2,panel=.42;
  // Posts and the top rail.
  for(const x of [-xs,xs])for(const z of [head,foot])box(b,x,0,z,P,H,P,zirbe);
  for(const x of [-xs,xs])box(b,x,H-P,zc,P,P,L-2*P,zirbe);
  for(const z of [head,foot])box(b,0,H-P,z,W-2*P,P,P,zirbe);
  // Solid side and foot boards between the posts, flush with their outer faces, and a low board under the headboard.
  for(const x of [-W/2+.02,W/2-.02])box(b,x,.05,zc,.04,panel-.05,L-2*P,zirbe);
  box(b,0,.05,z1-.02,W-2*P,panel-.05,.04,zirbe);box(b,0,.05,z0+.06,W-2*P,.3,.04,zirbe);
  // Dark knots scattered over the boards and posts, as on Zirbe.
  {const rnd=oldRandom(7);
   const dot=(x:number,y:number,z:number,axis:'x'|'z',r:number)=>{const o=solid(b,cyl,knot,x,y,z,r,.006,r*(.8+rnd()*.4));o.rotation[axis==='x'?'z':'x']=Math.PI/2;};
   for(const s of [-1,1])for(let i=0;i<12;i++)dot(s*(W/2+.001),.09+rnd()*(panel-.13),z0+P+.05+rnd()*(L-2*P-.1),'x',.008+rnd()*.012);
   for(let i=0;i<10;i++)dot(-W/2+P+.05+rnd()*(W-2*P-.1),.09+rnd()*(panel-.13),z1+.001,'z',.008+rnd()*.012);
   for(const x of [-xs,xs])for(const z of [head,foot])for(let i=0;i<5;i++)dot(x+(rnd()<.5?-1:1)*(P/2+.001),.2+rnd()*(H-.4),z,'x',.006+rnd()*.006);
   for(const x of [-xs,xs])for(let i=0;i<6;i++)dot(x+(rnd()<.5?-1:1)*(P/2+.001),H-P/2,z0+P+.1+rnd()*(L-2*P-.2),'x',.007+rnd()*.007);}
  // Upholstered headboard, mattress, bedding and pillows.
  box(b,0,.36,z0+.12,W-2*P-.04,.8,.08,linen,true);
  box(b,0,.3,zc+.04,1.8,.24,2,m.white,true);
  box(b,0,.53,zc+.3,1.84,.06,1.5,lilac,true);
  {const t=box(b,.15,.585,zc+.55,1.6,.035,.7,m.cream,true);t.rotation.y=-.12;}
  for(const x of [-.45,.45]){const o=box(b,x,.55,z0+.42,.7,.13,.42,olive,true);o.rotation.x=-.25;const q=box(b,x,.63,z0+.5,.66,.12,.38,lilac,true);q.rotation.x=-.3;}
  // Tree-stump bedside tables with brass disc lamps on square marble feet.
  for(const s of [-1,1]){const t=group(b,s*(W/2+.1+.27),0,z0+.3);t.rotation.y=s*.7;
   solid(t,new T.CylinderGeometry(.26,.28,.5,11),stump,0,.25,0);round(t,0,.5,0,.24,.006,m.cream);
   box(t,.05,.5,-.05,.09,.07,.09,marble);rod(t,[.05,.57,-.05],[.05,1.02,-.05],.012,m.brass);
   rod(t,[.05,.98,-.05],[-.06,.98,-.05],.01,m.brass);solid(t,ball,m.white,-.06,1.02,-.05,.045,.05,.045);
   const disc=solid(t,cyl,m.brass,-.06,1.02,-.11,.085,.006,.085);disc.rotation.x=Math.PI/2;}}
 // The television on its stand, which goes when the four-poster is tried (James, 2026-12-09).
 g=place(upper,1201,768,Math.PI/2);g.name='south-bedroom-television';g.userData.replacedBy='fourPoster';box(g,0,.72,0,1.15,.66,.055,m.charcoal);rod(g,[0,.72,0],[0,.22,0],.04,m.charcoal);box(g,0,.18,0,.75,.025,.42,m.charcoal);
 tub(place(upper,930,770));vanity(place(upper,1020,770,Math.PI/2),1.75);g=place(upper,1179,576,Math.PI/2);cabinets(g,4.8,2,m.pine,false);
 // South bathroom: a separate WC and shower occupy the strip beside the atrium.
 g=place(upper,939,697,-Math.PI/2);g.name='upper-south-wc';box(g,0,.02,0,.39,.34,.57,m.white,true);box(g,0,.35,0,.42,.07,.6,m.white,true);box(g,0,.06,.26,.43,.75,.12,m.white,true);
 g=place(upper,1007,697);g.name='upper-south-shower';box(g,0,.015,0,62*12/434,.045,44*12/434,m.white,true);
 box(g,.48,.065,.65,.65,1.98,.025,clear);box(g,.48,2.045,.65,.65,.025,.026,m.charcoal);
 rod(g,[0,.08,-.58],[0,2.12,-.58],.023,m.charcoal);rod(g,[0,2.12,-.58],[0,2.12,-.26],.023,m.charcoal);box(g,0,2.09,-.26,.22,.035,.22,m.charcoal);
 // The south screen leaves a clear walk-in opening beside the vanity.
 // The small east-side room off the gallery contains a WC and a single basin.
 g=place(upper,1184,472);g.name='upper-gallery-wc';box(g,0,.02,0,.39,.34,.57,m.white,true);box(g,0,.35,0,.42,.07,.6,m.white,true);box(g,0,.06,.26,.43,.75,.12,m.white,true);
 g=place(upper,1183,421,Math.PI);g.name='upper-gallery-basin';vanity(g,.62,false);
 // Owner-annotated north bathroom: two bedroom entrances and vanities,
 // a central privacy partition, and one continuous shower across the north side.
 g=place(upper,1064,345);g.name='north-shared-bathroom';
 box(g,0,.005,0,122*12/434,.015,119*12/434,m.grey);
 for(const x of [1032,1096]){const unit=place(upper,x,393);unit.name='north-bath-vanity-'+x;vanity(unit,1.12,false);}
 const shower=place(upper,1064,313);shower.name='north-bath-shared-shower';
 box(shower,0,.025,0,118*12/434,.045,49*12/434,m.white,true);
 box(shower,0,.073,-.53,2.6,.007,.035,m.charcoal);
 // One shower zone: screens stop short of both side entrances, with no middle wall.
 for(const [x,w] of [[1008,8],[1064,40],[1120,8]]){const screen=place(upper,x,340);box(screen,0,.05,0,w*12/434,2,.025,clear);box(screen,0,2.05,0,w*12/434,.022,.026,m.charcoal);}
 rod(shower,[0,.08,-.67],[0,2.12,-.67],.023,m.charcoal);rod(shower,[0,2.12,-.67],[0,2.12,-.34],.023,m.charcoal);box(shower,0,2.095,-.34,.22,.035,.22,m.charcoal);
 for(const [x,side] of [[1000,1],[1128,-1]]){const door=place(upper,x,379);door.name='north-bath-bedroom-door-'+x;box(door,side*.46,.015,0,.92,2.03,.045,m.pine);box(door,side*.78,1.02,-.047,.12,.023,.03,m.charcoal);
  door.userData.hung=true;hang.door(door,x===1000?'door-bath-west':'door-bath-east',{what:'bathroom door',drawnOpen:true,leaves:[{parts:[...door.children],hinge:[0,0],turn:turning([side,0],[0,-1])}]});}
 // Guest upper study (owner photograph from its door). A built-in spruce daybed fills the west side under the slope from
 // the gable to the door wall: a platform about 1.9 m deep and 0.45 m high, drawers in its front, its front edge just
 // behind the roof's posts, a grey mattress and cushions along the knee wall. A white desk about 2.4 m long stands on
 // the east wall between the door wall and the tie beam: drawer unit and printer at the north end, two white shelves
 // above, a black chair. No invented double bed.
 g=wing(-2.255,-6.05);g.name='guest-study-daybed-against-wall';g.userData.replacedBy='guestOffice';box(g,0,0,0,1.91,.45,6.2,m.pine);box(g,-.45,.45,-.45,.95,.12,5,m.grey,true);
 for(const [z,mat] of [[-2.6,m.grey],[-2.1,m.navy],[-1.5,m.grey],[-.6,m.rust],[.4,m.navy],[1.3,m.grey]] as [number,T.Material][]){const o=box(g,-.78,.57,z,.14,.36,.44,mat,true);o.rotation.z=-.3;}
 for(const z of [-2.3,-.75,.8,2.35]){box(g,.957,.06,z,.012,.33,1.5,m.pine);for(const d of [-.06,.06])round(group(g,.975,.3,z+d,0),0,0,0,.022,.02,m.charcoal).rotation.z=Math.PI/2;}
 g=wing(1.08,-4.25);g.name='guest-study-desk';g.userData.replacedBy='guestOffice';box(g,0,.71,0,.62,.04,2.4,m.white);box(g,.02,0,-.94,.56,.71,.5,m.white);for(const y of [.1,.3,.5])box(g,-.266,y+.14,-.94,.012,.02,.16,m.charcoal);box(g,.02,0,1.17,.56,.71,.04,m.white);
 box(g,.02,.75,-.92,.4,.19,.46,m.charcoal,true);for(const y of [1.25,1.62])box(g,.185,y,-.2,.25,.035,1.7,m.white);chair(g,-.72,.25,-Math.PI/2,m.charcoal);
 g=wing(.05,-6.9);g.name='guest-study-rug';g.userData.replacedBy='guestOffice';rug(g,1.75,3.2,m.cream,true);
 // The study refitted: a long desk, a sofa bed and a table for four (guest-office.ts).
 g=wing(0,0);g.name='guest-office';g.userData.addedBy='guestOffice';guestOffice(g,material,chair);
 // Gallery kitchenette, wall to wall along the east side as on the upper plan and in the owner's photographs (IMG_1600,
 // IMG_1601, DDB63751): its oak top's back edge meets the east wall (inner face x 1.39), its ends the study's wall
 // (z −2.64) and the bedroom's (z 1.435). The sink stands at the middle, a black tray north of it.
 g=wing(1.07,-.603,Math.PI/2);g.name='guest-gallery-kitchenette';cabinets(g,4.076,.86,m.white);sink(g,0,0,.92);box(g,.85,.925,0,.47,.023,.44,m.charcoal);
 // The red folding bistro table, about 0.7 m across, stands against the bedroom wall between its door and the atrium
 // rail, a pink vase on it; a striped kilim runs down the middle of the gallery (owner photograph from the study door).
 g=wing(-1.1,1.04);g.name='guest-gallery-bistro-table';g.userData.replacedBy='guestTable';round(g,0,.7,0,.34,.02,coral);
 for(const d of [-.2,.2]){rod(g,[-.24,0,d],[.24,.7,d],.018,coral);rod(g,[.24,0,d],[-.24,.7,d],.018,coral);}for(const x of [-.24,.24]){rod(g,[x,.012,-.2],[x,.012,.2],.018,coral);rod(g,[x*.4,.4,-.2],[x*.4,.4,.2],.014,coral);}
 round(g,.05,.72,0,.055,.1,m.pink);solid(g,ball,m.pink,.05,.85,0,.045,.045,.045);
 g=wing(-.32,-.62);g.name='guest-gallery-kilim';g.userData.replacedBy='guestTable';box(g,0,.004,0,1.2,.012,2.4,m.pink);[m.rust,m.grey,rugPink,m.rust,m.cream,m.grey,rugPink,m.rust,m.grey].forEach((mat,i)=>box(g,0,.016,-1.04+i*.26,1.2,.004,.13,mat));
 // The table for four with built-in benches, in the bistro table's and the kilim's place (guest-kitchenette.ts).
 g=wing(0,0);g.name='guest-booth';g.userData.addedBy='guestTable';guestBooth(g,material);
 // Guest bedroom: the bed turned across the room, its head to the west knee wall, centred under the west slope's roof windows
 // (owner's request); a stump table either side.
 g=place(upper,214.6,1149.2,Math.PI/2-.093);g.name='guest-bedroom-bed-under-skylights';bed(g,1.8);
 g=place(upper,343,977,Math.PI/2-.093);g.name='guest-bedroom-corner-vanity';g.userData.replacedBy='guestSuite';vanity(g,.75,false);
 // Guest shower room (owner photographs from its door and from inside), inner faces at x −2.98 to −0.96, z 1.6 to 4.21:
 // pale stone tiles; a wall-hung toilet on the north wall, about 0.8 m from the east wall, its paper holder beside it; a
 // low open spruce shelf along the west wall under the roof window; a glazed shower about 0.9 m square in the south-east
 // corner, its door hung on a narrow fixed pane beside the room's door, its west pane cut under the slope, brass fittings
 // on the south wall and a brass towel rail beside it. The room's door opens out into the bedroom.
 g=wing(-1.97,2.905);g.name='guest-upper-bath-tiles';box(g,0,.004,0,2.02,.012,2.61,tile);
 g=wing(-1.75,1.6,Math.PI);g.name='guest-upper-bath-toilet';box(g,0,.2,-.29,.37,.2,.54,m.white,true);box(g,0,.4,-.29,.39,.035,.56,m.white,true);box(g,0,.95,-.012,.25,.16,.012,m.white);
 box(g,.42,.72,-.03,.16,.03,.05,m.brass);round(group(g,.42,.66,-.06,0),0,0,0,.055,.11,m.white).rotation.z=Math.PI/2;
 g=wing(-2.78,2.75);g.name='guest-upper-bath-shelf';box(g,0,0,0,.4,.1,2.3,m.pine);box(g,0,.42,0,.4,.05,2.3,m.pine);for(const z of [-1.13,1.13])box(g,0,.1,z,.4,.32,.04,m.pine);
 const showerGlass=clear.clone();showerGlass.opacity=.14;
 g=wing(-.96,4.21);g.name='guest-upper-bath-shower';box(g,-.45,.006,-.475,.9,.012,.95,m.grey);box(g,-.45,.02,-.06,.7,.006,.06,m.brass);
 box(g,-.1,.02,-.95,.2,1.93,.012,showerGlass);box(g,-.55,.02,-.95,.69,1.93,.012,showerGlass);box(g,-.9,.02,-.475,.012,1.93,.95,showerGlass);
 for(const y of [.3,1.65])box(g,-.2,y,-.95,.07,.06,.03,m.brass);round(group(g,-.84,1.02,-.97,0),0,0,0,.02,.04,m.brass).rotation.x=Math.PI/2;
 rod(g,[-.45,1.15,-.04],[-.45,2,-.04],.022,m.brass);rod(g,[-.45,1.9,-.04],[-.45,1.84,-.16],.02,m.brass);round(g,-.45,1.8,-.17,.05,.03,m.brass);rod(g,[-.58,1,-.05],[-.32,1,-.05],.025,m.brass);
 g=wing(-2.3,4.21);g.name='guest-upper-bath-towel-rail';for(const x of [-.24,.24])rod(g,[x,.58,-.07],[x,1.26,-.07],.03,m.brass);for(const y of [.64,.84,1.02,1.2])rod(g,[-.24,y,-.07],[.24,y,-.07],.025,m.brass);
 g=wing(-.87,2.19);g.name='guest-upper-bath-open-door';box(g,.44,.015,0,.8,2.03,.045,m.pine);box(g,.74,1.03,.04,.11,.024,.035,m.charcoal);
 g.userData.hung=true;hang.door(g,'door-guest-bath',{what:'bathroom door',drawnOpen:true,leaves:[{parts:[...g.children],hinge:[.04,0],turn:turning([1,0],[0,1])}]});
 // Guest Suite Updates. The washbasin leaves the bedroom for the shower room: the same oak stand, 0.55 m wide, on the
 // north wall between the toilet and the east wall, an oak mirror cabinet over it.
 g=wing(-1.235,1.87,Math.PI);g.name='guest-suite-bath-vanity';g.userData.addedBy='guestSuite';vanity(g,.55,false);box(g,0,1.3,.2,.42,.6,.12,m.oak);box(g,0,1.33,.138,.36,.54,.006,nickel);
 // Built-in wardrobes along the bedroom's east wall, where the washbasin stood, in the style of the main house's (800A78C1):
 // four pairs of spruce-framed doors with linen panels and long brass pulls, on a plinth under a cornice; 4.8 m long,
 // 0.6 m deep and 2.2 m high, under the tie beams.
 {const run=wing(1.09,4.2);run.name='guest-suite-wardrobes';run.userData.addedBy='guestSuite';const doors=8,long=4.8,w=long/doors;
  box(run,.02,0,0,.56,.08,long,m.pine);box(run,0,.08,0,.6,2.06,long,m.pine);box(run,-.01,2.14,0,.62,.06,long+.02,m.pine);
  for(let i=0;i<doors;i++){const z=-long/2+(i+.5)*w,meet=i%2?-1:1;box(run,-.306,.12,z,.012,1.98,w-.012,m.pine);box(run,-.314,.2,z,.008,1.82,w-.16,m.cream);rod(run,[-.33,.8,z+meet*(w/2-.05)],[-.33,1.4,z+meet*(w/2-.05)],.018,m.brass);}}
 // A built-in oak bench along the shower room's wall in the bedroom, from the knee wall to that wall's corner (owner's
 // sketch): 2.4 m long, 0.45 m deep and high, four drawers under an oak top.
 {const seat=wing(-1.995,4.645);seat.name='guest-suite-bench';seat.userData.addedBy='guestSuite';const long=2.4,n=4,w=(long-.04)/n;
  box(seat,0,0,-.03,long-.04,.06,.37,m.charcoal);box(seat,0,.06,-.01,long,.35,.43,m.oak);box(seat,0,.41,0,long+.02,.04,.47,m.oak);
  for(let i=0;i<n;i++){const x=-long/2+.02+(i+.5)*w;box(seat,x,.08,.21,w-.012,.31,.012,m.oak);for(const d of [-.07,.07])round(group(seat,x+d,.235,.222,0),0,0,0,.016,.02,m.charcoal).rotation.x=Math.PI/2;}}
 // Basement: laundry matches the labelled HWR; the narrow Wein room is the wine cellar.
 g=place(basement,1140,480,Math.PI);cabinets(g,3.8,.88,m.navy);for(let i=0;i<4;i++){const x=-1.02+i*.66;box(g,x,.03,-.03,.6,.81,.6,m.white);const drum=solid(g,new T.TorusGeometry(.19,.036,8,24),m.charcoal,x,.46,-.345);drum.rotation.set(0,0,0);solid(g,new T.CircleGeometry(.15,24),m.grey,x,.46,-.349);}box(g,0,.89,0,3.85,.05,.65,m.oak);
 // The wine cellar: spruce racks, bottles and the clinker floor (wine-cellar.ts).
 wineCellar(basement,material);hobbyRoom(basement,material);
 // The hobby room's worktable stands along the open shelves on the west wall, its chairs on the room side (owner photograph).
 g=place(basement,885,800,Math.PI/2);table(g,2,.95);for(const x of [-.6,.6])chair(g,x,.85,0,m.charcoal);rug(place(basement,1130,782),.7,1.8,m.grey);
 cabinets(place(basement,902,219,Math.PI),2.3,1.7,m.white,false);
 // Heating room: network rack and a small wall-mounted gas vessel (78D1A634, 0AAC2C54).
 g=place(basement,969,300,-Math.PI/2);box(g,0,0,0,.6,1.2,.6,m.charcoal);round(place(basement,950,207),0,1.05,0,.18,.55,m.white);
 cabinets(place(basement,1142,401,Math.PI),3.5,2.1,m.pink,false);
 return fixedKitchen;
}
