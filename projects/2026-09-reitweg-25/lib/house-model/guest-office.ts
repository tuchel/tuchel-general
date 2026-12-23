import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {kit,oldRandom,palette,solid,span,type Material} from './kit';
import {moves,smooth} from './moving-parts';

/**
 * The guest wing's upstairs study refitted as an office that sleeps and dines guests (James's pick, layout A with a
 * straight desk, December 2026). All in the guest roof's frame, metres from the upper floor: x across (0 under the ridge,
 * west negative), z along the wing (north negative). The room runs from the knee wall at x −3.21 to the tall wall at 1.39
 * and from the gable at z −9 to the kitchenette's wall at −2.77.
 * - East wall: an oak desk, then cupboards to the door wall. The desk starts 0.85 m from the gable, so that the glass
 *   door beside it can swing in.
 * - Under the slope: a low spruce ledge along the knee wall, a sofa bed in the north bay, and a dining bench with a table
 *   for four in the south bay. The bays are the ones between the roof frame's struts; nothing hangs from the frame.
 * The sofa bed's size is a real range's (Diotti Jeremie Evo): 2.14 m wide for a 1.60 × 2.00 m mattress, 1.05 m deep
 * closed and 2.45 m open.
 */
export const GUEST_OFFICE={west:-3.2,east:1.385,
 desk:{z:[-8.15,-5.22],depth:.7,height:.75},cupboards:{z:[-5.2,-2.82],depth:.5,height:2.2},
 sofa:{back:-2.86,z:[-8.74,-6.6],closed:1.05,open:2.45},bench:{back:-2.76,front:-2.15,z:[-5.5,-2.85]},
 table:{x:[-2.25,-1.45],z:[-4.95,-3.55],height:.75}} as const;

export function guestOffice(office:T.Group,material:Material,chair:(parent:T.Group,x:number,z:number,angle:number,mat:T.MeshStandardMaterial)=>T.Group){
 const O=GUEST_OFFICE,{unit,cyl}=kit(20),soft=new RoundedBoxGeometry(1,1,1,2,.08),plump=new RoundedBoxGeometry(1,1,1,3,.24);
 const m=palette(material,{spruce:['#d7c8ad','#d0a067',.72],spruce1:['#d9cbb1','#d7a970',.72],spruce2:['#d3c4a8','#c8965c',.72],groove:['#a8987a','#8a683f',.9],oak:['#c4b69f','#9c7044',.6],black:['#6f7471','#262827',.5],
  sage:['#c2c6b8','#8b9482',.95,{data:{photo:'linen'}}],sageDark:['#b2b8a9','#727c6c',.95,{data:{photo:'linen'}}],linen:['#ede9de','#e6decd',.95,{data:{photo:'linen'}}],sheet:['#f4f2ec','#f1ede4',.95],
  ochre:['#d8c49c','#b98f4b',.95],rug:['#e6dfd1','#d3c7b1',1,{data:{finish:'rug'}}],rugLine:['#a9a292','#6f6a5d',1,{data:{finish:'rug'}}],screen:['#565b5b','#14181a',.25],paper:['#f1eee6','#ece7da',.9],
  ...Object.fromEntries(([['#c9bfb0','#7a4a3a'],['#b9c0bd','#3f5560'],['#d6d0bf','#c9b98f'],['#bdbfb2','#58614a'],['#d9cbc6','#b88379'],['#e9e5da','#e4ddcc']] as const).map(([a,b],i)=>['book'+i,[a,b,.85]]))} as Parameters<typeof palette>[1]);
 const glow=new T.MeshStandardMaterial({color:'#fff1d6',emissive:'#ffd9a0',emissiveIntensity:0});glow.userData.lamp=true;
 const part=(name:string)=>{const g=new T.Group();g.name=name;office.add(g);return g;};
 /** A box between two corners. */
 const put=(g:T.Object3D,mat:T.Material,[x0,x1]:readonly number[],[y0,y1]:readonly number[],[z0,z1]:readonly number[],geo:T.BufferGeometry=unit)=>
  solid(g,geo,mat,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,x1-x0,y1-y0,z1-z0);
 /** A short black pull on a front that faces along x (`to` 1 east, −1 west). */
 const knob=(g:T.Object3D,x:number,y:number,z:number,to:number)=>{const o=solid(g,cyl,m.black,x+to*.014,y,z,.007,.028,.007);o.rotation.z=Math.PI/2;const bar=solid(g,cyl,m.black,x+to*.03,y,z,.008,.05,.008);bar.rotation.x=Math.PI/2;};
 const board=(i:number)=>m[['spruce','spruce1','spruce2','spruce1','spruce'][i%5]];
 /** Upright spruce boards, no two neighbours quite alike, over a face that looks along x. */
 const boards=(g:T.Object3D,x:readonly number[],y:readonly number[],[z0,z1]:readonly number[],step:number,from=0)=>{const n=Math.round((z1-z0)/step);for(const i of span(n))put(g,board(i+from),x,y,[z0+(z1-z0)*i/n,z0+(z1-z0)*(i+1)/n]);joints(g,x[0]<0?x[1]:x[0],y,[z0,z1],step);};
 /** The joints between them. */
 const joints=(g:T.Object3D,x:number,y:readonly number[],[z0,z1]:readonly number[],step:number)=>{const n=Math.round((z1-z0)/step);for(let i=1;i<n;i++){const z=z0+(z1-z0)*i/n;put(g,m.groove,[x-.0015,x+.0015],y,[z-.002,z+.002]).castShadow=false;}};

 // The desk: a 2.9 m oak top between two spruce drawer units, a spruce-boarded wall behind it and two oak shelves.
 {const g=part('guest-office-desk'),{z:[z0,z1],depth,height}=O.desk,front=O.east-depth;
  put(g,m.oak,[front,O.east],[height-.045,height],[z0,z1]);
  for(const [a,b] of [[z0+.02,z0+.52],[z1-.52,z1-.02]]){
   put(g,m.black,[front+.09,O.east],[0,.07],[a+.02,b-.02]);put(g,m.groove,[front+.05,O.east],[.07,height-.045],[a,b]);
   for(const [y0,y1] of [[.075,.36],[.366,.53],[.536,height-.055]]){put(g,m.spruce,[front+.03,front+.05],[y0,y1],[a+.002,b-.002]);knob(g,front+.03,y1-.06,(a+b)/2,-1);}
   for(const z of [a-.001,b-.009])put(g,m.spruce,[front+.051,O.east],[.07,height-.046],[z,z+.01]);}
  const wall=O.east-.02;boards(g,[wall,O.east],[height,2.06],[z0,z1],.2);
  for(const y of [1.32,1.7])put(g,m.oak,[wall-.25,wall],[y,y+.035],[z0,z1]);
  put(g,glow,[wall-.05,wall-.03],[1.312,1.32],[z0+.08,z1-.08]).castShadow=false;
  // Books in runs, with room left between them.
  const rand=oldRandom(4711);for(const [y,from,to] of [[1.355,z0+.12,z0+.95],[1.355,z1-1,z1-.35],[1.735,z0+.5,z0+1.35],[1.735,z1-.7,z1-.1]] as const)for(let z=from;z<to;){const w=.018+rand()*.026,h=.2+rand()*.09,d=.15+rand()*.05;put(g,m['book'+Math.floor(rand()*6)],[wall-.02-d,wall-.02],[y,y+h],[z,z+w-.002]);z+=w;}
  put(g,m.black,[wall-.03,wall-.012],[1.355,1.62],[z0+1.2,z0+1.56]);put(g,m.paper,[wall-.033,wall-.03],[1.375,1.6],[z0+1.22,z0+1.54]);
  // One screen, keyboard and mouse at the middle, on the side nearer the window.
  const at=-6.85;put(g,m.screen,[1.12,1.145],[.88,1.26],[at-.35,at+.35]);put(g,m.black,[1.145,1.17],[.76,1.1],[at-.03,at+.03]);put(g,m.black,[1.06,1.24],[height,height+.01],[at-.12,at+.12]);
  put(g,m.paper,[.83,.95],[height,height+.014],[at-.22,at+.2]);put(g,m.paper,[.84,.94],[height,height+.022],[at+.28,at+.34],soft);
  // The chair, turned a little to the garden.
  const c=new T.Group();c.position.set(.3,0,at);c.rotation.y=-Math.PI/2+.35;g.add(c);
  put(c,m.sageDark,[-.24,.24],[.43,.51],[-.23,.23],soft);put(c,m.sageDark,[-.22,.22],[.6,1.02],[.21,.27],soft);put(c,m.black,[-.03,.03],[.44,.7],[.27,.3]);
  solid(c,cyl,m.black,0,.27,0,.028,.32,.028);for(const i of span(5)){const a=i*Math.PI*.4,o=solid(c,unit,m.black,Math.sin(a)*.15,.085,Math.cos(a)*.15,.035,.03,.3);o.rotation.y=a;solid(c,cyl,m.black,Math.sin(a)*.29,.035,Math.cos(a)*.29,.03,.07,.03);}
  for(const x of [-.27,.27]){put(c,m.black,[x-.02,x+.02],[.66,.69],[-.13,.13]);put(c,m.black,[x-.012,x+.012],[.46,.66],[-.01,.03]);}}

 // Cupboards for bedding, files and the printer: two pairs of tall spruce doors, boarded like the wall behind the desk.
 {const g=part('guest-office-cupboards'),{z:[z0,z1],depth,height}=O.cupboards,front=O.east-depth,w=(z1-z0-.04)/4;
  put(g,m.black,[front+.06,O.east],[0,.08],[z0+.02,z1-.02]);put(g,m.groove,[front+.022,O.east],[.08,height-.03],[z0+.02,z1-.02]);
  for(const z of [z0,z1-.02])put(g,m.spruce,[front,O.east],[.08,height-.03],[z,z+.02]);put(g,m.spruce,[front-.005,O.east],[height-.03,height],[z0,z1]);
  for(const i of span(4)){const a=z0+.02+i*w+.002,b=a+w-.004;boards(g,[front,front+.02],[.085,height-.035],[a,b],.145,i*2);knob(g,front,1.05,i%2?a+.045:b-.045,-1);}}

 // The low ledge along the knee wall, its fronts showing beside the sofa, and the table lamp's place.
 {const g=part('guest-office-ledge'),x1=O.sofa.back-.01;
  put(g,m.spruce,[O.west,x1],[0,.82],[-8.8,-5.73]);put(g,m.oak,[O.west,x1+.015],[.82,.85],[-8.8,-5.73]);boards(g,[x1,x1+.012],[0,.82],[-6.55,-5.73],.2);
  const side=solid(g,cyl,m.oak,-2.4,.47,-6.2,.21,.03,.21);side.name='guest-office-side-table';solid(g,cyl,m.black,-2.4,.23,-6.2,.016,.46,.016);solid(g,cyl,m.black,-2.4,.01,-6.2,.14,.02,.14);
  const {bench}=O;put(g,m.spruce,[O.west,bench.back],[0,.82],bench.z);put(g,m.oak,[O.west,bench.back+.015],[.82,.85],bench.z);}

 // The dining bench, its table on two oak panel legs, and two chairs across from it.
 {const g=part('guest-office-dining'),{bench,table}=O,[x0,x1]=table.x,[z0,z1]=table.z,mid=(z0+z1)/2;
  put(g,m.black,[bench.back,bench.front-.07],[0,.07],[bench.z[0]+.03,bench.z[1]-.03]);put(g,m.spruce,[bench.back,bench.front],[.07,.38],bench.z);
  for(const i of span(4)){const w=(bench.z[1]-bench.z[0])/4,z=bench.z[0]+i*w;if(i)put(g,m.groove,[bench.front-.001,bench.front+.0015],[.07,.38],[z-.003,z+.003]);knob(g,bench.front,.3,z+w/2,1);}
  const n=3,w=(bench.z[1]-bench.z[0])/n;for(const i of span(n)){const z:[number,number]=[bench.z[0]+i*w+.004,bench.z[0]+(i+1)*w-.004];put(g,m.sage,[bench.back+.09,bench.front+.01],[.38,.47],z,soft);put(g,m.sage,[bench.back,bench.back+.1],[.44,.86],z,soft);}
  for(const [z,mat] of [[-5.2,m.linen],[-3.12,m.ochre]] as const){const o=solid(g,plump,mat,bench.back+.19,.66,z,.13,.38,.4);o.rotation.z=.2;}
  put(g,m.oak,[x0,x1],[table.height-.04,table.height],[z0,z1]);
  for(const z of [z0+.24,z1-.24]){put(g,m.oak,[x0+.14,x1-.14],[0,table.height-.04],[z-.025,z+.025]);}
  put(g,m.oak,[(x0+x1)/2-.02,(x0+x1)/2+.02],[.5,.58],[z0+.26,z1-.26]);
  for(const z of [mid-.35,mid+.35])chair(g,-1.3,z,Math.PI/2,m.black);}

 // A woven rug under the sofa's front, wide enough for the bed.
 {const g=part('guest-office-rug');put(g,m.rug,[-2.3,-.1],[.002,.014],[-8.6,-6.45]);for(const z of [-8.5,-8.44,-6.61,-6.55])put(g,m.rugLine,[-2.3,-.1],[.014,.017],[z-.012,z+.012]);}

 // The sofa bed: what stays put, then the closed seat and the open bed, one at a time.
 const {back,z:[s0,s1],closed,open}=O.sofa,mid=(s0+s1)/2,arm=.2;
 {const g=part('guest-office-sofa-frame');
  put(g,m.sageDark,[back,back+.24],[.1,.84],[s0,s1],soft);for(const z of [[s0,s0+arm],[s1-arm,s1]])put(g,m.sageDark,[back,back+closed-.04],[.1,.62],z,soft);
  for(const z of [s0+.08,s1-.08])for(const x of [back+.1,back+closed-.14])solid(g,cyl,m.black,x,.05,z,.018,.1,.018);}
 const closedParts=part('guest-office-sofa-closed'),openParts=part('guest-office-bed-open');
 {const g=closedParts;g.userData.replacedBy='guestOfficeBed';
  put(g,m.sageDark,[back+.2,back+closed-.02],[.12,.31],[s0+arm,s1-arm],soft);
  for(const z of [[s0+arm+.004,mid-.003],[mid+.003,s1-arm-.004]]){put(g,m.sage,[back+.28,back+closed],[.31,.48],z,soft);const o=solid(g,plump,m.sage,back+.33,.66,(z[0]+z[1])/2,.2,.42,z[1]-z[0]-.01);o.rotation.z=.14;}
  for(const [z,mat] of [[s0+arm+.24,m.ochre],[s1-arm-.24,m.linen]] as const){const o=solid(g,plump,mat,back+.52,.66,z,.14,.4,.42);o.rotation.z=.3;}}
 {const g=openParts;g.userData.addedBy='guestOfficeBed';const foot=back+open,head=foot-2,z=[mid-.8,mid+.8];
  put(g,m.black,[back+.24,foot-.02],[.24,.3],[z[0]+.01,z[1]-.01]);for(const x of [head+.75,foot-.1])for(const q of [z[0]+.08,z[1]-.08])solid(g,cyl,m.black,x,.12,q,.016,.24,.016);
  put(g,m.sheet,[back+.22,foot],[.3,.46],z,soft);
  // A linen duvet turned back at the pillows, and a folded throw across the foot.
  put(g,m.linen,[head+.62,foot+.025],[.36,.52],[z[0]-.035,z[1]+.035],soft);put(g,m.sheet,[head+.5,head+.8],[.47,.535],[z[0]-.03,z[1]+.03],soft);put(g,m.sage,[foot-.5,foot+.035],[.34,.535],[z[0]-.045,z[1]+.045],soft);
  for(const q of [mid-.4,mid+.4]){const o=solid(g,plump,m.sheet,head+.2,.555,q,.46,.17,.7);o.rotation.z=.12;}}
 // The same sofa in motion, when it is tapped (moving-parts.ts): the cushions lift away into the back, the mattress folds
 // out in three on its steel deck, puffing up as it goes, and the bedding settles on it.
 const g=part('guest-office-sofa-moving'),start=back+.22,length=(open-.22)/3,foot=back+open,copies=(from:T.Group)=>from.children.map(o=>{const c=(o as T.Mesh).clone();g.add(c);return {o:c,at:c.position.clone(),size:c.scale.clone()};});
 const [seat,...cushions]=copies(closedParts),bed=copies(openParts),legs=bed.slice(1,5),[duvet,turnback,throwOver,...pillows]=bed.slice(6);
 // The bed's one deck and mattress, which three folding sections stand in for.
 g.remove(bed[0].o,bed[5].o);
 const sections=span(3).map(()=>{const s=new T.Group();g.add(s);return {s,deck:solid(s,unit,m.black),mattress:solid(s,soft,m.sheet)};});
 type Piece=(typeof bed)[number];
 /** A piece at `p` of its size, `lift` metres above its place while it is small. */
 const grown=({o,at,size}:Piece,p:number,lift:number,scale=p)=>{o.visible=p>.01;if(!o.visible)return;o.position.copy(at);o.position.y+=lift*(1-p);o.scale.copy(size).multiplyScalar(scale);};
 const pose=(t:number)=>{
  // Loose cushions first, then the back's, then the seat's.
  cushions.forEach((c,i)=>{const from=i>3?0:i%2?.05:.12,p=smooth(t,from,from+.17);grown(c,1-p,.16);if(c.o.visible)c.o.position.x-=(c.at.x-back-.2)*p*.7;});
  const drawn=1-smooth(t,.24,.5);seat.o.visible=drawn>.01;seat.o.scale.x=seat.size.x*Math.max(drawn,.01);seat.o.position.x=seat.at.x-seat.size.x*(1-drawn)/2;
  // Folded, the three sections lie on each other as thin as the seat; the middle one turns over and carries the last.
  const turn=Math.PI*(1-smooth(t,.26,.64)),k=.3+.7*smooth(t,.34,.7),thick=.16*k,deck=.06*k,top=.3+thick,deep=thick+deck;
  const [a,b,c]=sections;a.s.position.set(start,top,mid);b.s.position.set(start+length,top,mid);b.s.rotation.z=turn;
  c.s.position.set(start+length+length*Math.cos(turn)+deep*Math.sin(turn),top+length*Math.sin(turn)-deep*Math.cos(turn)+deep,mid);
  for(const {s,deck:steel,mattress} of sections){s.visible=t>.1;mattress.position.set(length/2,-thick/2,0);mattress.scale.set(length,thick,1.6);steel.position.set(length/2,-thick-deck/2,0);steel.scale.set(length-.004,deck,1.58);}
  const down=smooth(t,.56,.72);for(const {o,size} of legs){o.visible=down>.01;o.scale.y=size.y*Math.max(down,.01);o.position.y=.24-o.scale.y/2;}
  // The duvet draws down from the pillows to the foot.
  const cover=smooth(t,.64,.88),from=duvet.at.x-duvet.size.x/2;duvet.o.visible=cover>.01;duvet.o.scale.x=duvet.size.x*Math.max(cover,.01);duvet.o.position.x=from+duvet.o.scale.x/2;
  grown(turnback,smooth(t,.62,.74),.1);grown(throwOver,smooth(t,.8,.96),.22);
  pillows.forEach((o,i)=>{const p=smooth(t,.76+i*.06,.94+i*.06);grown(o,p,.3,p+.12*Math.sin(Math.PI*p));});
 };
 moves(g,{key:'guestOfficeBed',seconds:2.4,dot:[[back+.95,.62,s0+.5],[foot-.5,.72,mid]],labels:['Open the sofa bed','Fold the sofa bed away'],
  targets:['guest-office-sofa-frame','guest-office-sofa-closed','guest-office-bed-open'],pose,
  // Off the rug to the south, where the way to the door is.
  aside:(x,z)=>x<back+open+.35&&z<s1+.3?[Math.max(x,back+.95),s1+.7]:undefined});
}
