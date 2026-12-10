import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {planPoint as p} from './site-data';

type Material=(pale:string,natural?:string,roughness?:number)=>T.MeshStandardMaterial;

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
 */
export const GARAGE={
 /** Inner faces sit this far inside the traced outer-wall lines, metres. */
 wallIn:.345,
 north:[[116,535],[475,573]] as const,
 west:[[93,766],[116,535]] as const,
 /** The wall facing the doors, from the passage's corner to the south wall. */
 end:[[367,671],[350,790]] as const,
 /** The passage's south wall, toward the loggia. */
 passage:[[464,667],[367,671]] as const,
 /** Garage door spans along the west façade from its north corner (build-model.ts), metres. */
 doors:[[.7,3.3],[3.85,6.35]] as const,
 floorY:.185,
 ceiling:2.79,
};

export function garageFitout(ground:T.Group,material:Material){
 const g=new T.Group();g.name='garage-fitout';ground.add(g);
 const unit=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(1,1,1,16),soft=new RoundedBoxGeometry(1,1,1,2,.3);
 const mesh=(parent:T.Object3D,geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,w:number,h:number,d:number,name?:string)=>{const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=true;o.receiveShadow=true;if(name)o.name=name;parent.add(o);return o;};
 /** A box standing on y, centred on x and z. */
 const box=(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,name?:string)=>mesh(parent,unit,mat,x,y+h/2,z,w,h,d,name);
 const post=(parent:T.Object3D,x:number,y:number,z:number,r:number,h:number,mat:T.Material)=>mesh(parent,cyl,mat,x,y+h/2,z,r,h,r);

 // Materials: the pale set for the plain model, the natural set for Detailed and Extreme.
 const resin=material('#f2f1ec','#ecebe5',.16);resin.name='garage-resin';
 const black=material('#4a4c4a','#1c1d1d',.55),top=material('#55575a','#2b2c2d',.3),chrome=material('#dcdedd','#c9cccb',.15);chrome.metalness=.9;
 const steel=material('#666a67','#2e3130',.45);steel.metalness=.55;const rail=material('#b9bcbb','#9a9e9e',.35);rail.metalness=.8;
 const oak=material('#d4c3a4','#c39a62',.7);oak.userData.photo='oak';
 const door=material('#5c4d40','#2b221c',.5),joint=material('#3c332b','#140f0c',.6),motor=material('#5b6168','#38404a',.45);
 const runner=material('#c49a91','#8f2622',1);runner.userData.finish='rug';
 const shoes=['#3b3532','#e9e6df','#7c5a3e','#23262b','#a8a39a','#5a2f2a','#c8b9a2','#30404f'].map(c=>material(c,c,.7));
 const coats=['#3a3a3c','#5c4330','#b6452b','#8f6a46','#4f6a8a','#2c2f33','#6b6e62'].map(c=>material(c,c,.9));

 /** A frame on a wall line: local x along the wall from `a`, local z into the garage from the wall's inner face,
  * y from the garage floor. */
 const inside=p(250,650);
 const frame=(line:readonly (readonly [number,number])[],name:string)=>{
  const a=p(line[0][0],line[0][1]),b=p(line[1][0],line[1][1]),len=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len;
  let nx=-dz,nz=dx;if(nx*(inside[0]-a[0])+nz*(inside[1]-a[1])<0){nx=-nx;nz=-nz;}
  const f=new T.Group();f.name=name;f.position.set(a[0]+nx*GARAGE.wallIn,GARAGE.floorY,a[1]+nz*GARAGE.wallIn);
  // Local x along (dx, dz); local z along the normal into the room (mirrored when the normal is on the other side).
  f.rotation.y=-Math.atan2(dz,dx);if(nx*-dz+nz*dx<0)f.scale.z=-1;g.add(f);return {f,len};
 };
 const H=GARAGE.ceiling-GARAGE.floorY;

 // Drain: a round stainless grate in a shallow dish, between the bays (photographs 6278FB4B and 1378A405).
 {const [x,z]=p(236,664);const drain=new T.Group();drain.name='garage-floor-drain';drain.position.set(x,GARAGE.floorY,z);g.add(drain);
  mesh(drain,cyl,material('#c9c7bf','#a9a69c',.5),0,.001,0,.13,.002,.13);mesh(drain,cyl,chrome,0,.003,0,.075,.003,.075);
  for(let i=-3;i<=3;i++)box(drain,i*.02,.0045,0,.006,.001,Math.sqrt(Math.max(0,.075*.075-(i*.02)**2))*2,joint);}

 // The sectional doors' inner faces, side tracks and openers.
 {const {f}=frame(GARAGE.west,'garage-door-insides'),[wa,wb]=GARAGE.west.map(q=>p(q[0],q[1])),wall=Math.hypot(wa[0]-wb[0],wa[1]-wb[1]),head=2.05+.12-GARAGE.floorY+.025;
  GARAGE.doors.forEach(([from,to],i)=>{
   // Spans are measured from the north corner; this frame runs from the south one.
   const lo=wall-to,hi=wall-from,w=hi-lo,mid=(lo+hi)/2;
   box(f,mid,0,.012,w,head,.022,door,'garage-door-inside');
   for(let k=1;k<4;k++)box(f,mid,head*k/4-.006,.024,w,.012,.004,joint,'garage-door-section-joint');
   box(f,mid,.98,.03,.12,.05,.02,chrome,'garage-door-handle');
   // Vertical tracks on the jambs, turning back under the ceiling as horizontal tracks.
   // Parts under the ceiling are marked to hide with the ceilings in the floor cutaways (build-model.ts).
   const high=(o:T.Mesh)=>{o.userData.underCeiling=true;return o;};
   for(const t of [lo-.05,hi+.05]){box(f,t,0,.04,.05,head+.12,.06,rail);high(box(f,t,head+.08,1.55,.05,.06,3.05,rail,'garage-door-track'));}
   // The opener: a C-rail from over the door's middle to a motor hung from the ceiling 3.4 m back.
   high(box(f,mid,H-.2,1.75,.045,.035,3.3,rail,'garage-opener-rail'));
   for(const z of [.12,3.35])high(box(f,mid,H-.165,z,.03,.165,.03,steel));
   high(box(f,mid,H-.33,3.45,.3,.15,.42,motor,'garage-opener-motor')).userData.door=i;
   high(box(f,mid,H-.18,3.45,.03,.18,.03,steel));
  });}

 // The wall facing the doors: base run, drawer chest, sink, tap and the hung oak shelf (4DBC069B, 6278FB4B).
 {const {f}=frame(GARAGE.end,'garage-worktop-run');const D=.62,start=.05,cab=2.05,chest=.72,end=start+cab+chest,h=.86;
  box(f,start+cab/2,0,D/2,cab,h,D,black,'garage-base-units');
  for(let i=0;i<4;i++){const w=cab/4,x=start+(i+.5)*w;box(f,x,.04,D+.006,w-.008,h-.08,.012,black);box(f,x+(i%2?-1:1)*(w/2-.06),h-.22,D+.02,.016,.16,.016,steel);}
  box(f,start+cab+chest/2,0,D/2,chest,h,D,black,'garage-drawer-chest');
  [.12,.12,.16,.2,.2].reduce((y,dh)=>{box(f,start+cab+chest/2,y,D+.006,chest-.02,dh-.01,.012,black);box(f,start+cab+chest/2,y+dh-.045,D+.02,chest*.6,.014,.014,chrome);return y+dh;},.03);
  box(f,end/2+.01,h,D/2+.01,end,.03,D+.03,top,'garage-worktop');
  // Inset stainless sink about 60% along, with a tall chrome tap and a pull-out spray.
  const sx=start+cab*.72;box(f,sx,h+.026,D/2+.02,.52,.008,.4,chrome,'garage-sink');box(f,sx,h+.027,D/2+.02,.46,.004,.34,material('#9fa3a3','#7d8282',.3));
  post(f,sx,h+.03,.1,.014,.4,chrome);box(f,sx,h+.4,.18,.025,.025,.2,chrome);post(f,sx+.25,h+.03,.08,.012,.42,chrome);mesh(f,cyl,chrome,sx+.25,h+.47,.08,.022,.06,.022);
  // The shelf: oak 0.30 m deep at 1.9 m, hung on two black flats from the ceiling.
  const sy=1.9;box(f,end/2,sy,.16,end-.05,.04,.3,oak,'garage-hung-shelf');
  for(const x of [.15,end-.15]){box(f,x,sy-.03,.16,.04,.03,.3,steel);box(f,x,sy-.03,.3,.04,H-sy+.03,.01,steel,'garage-shelf-hanger').userData.underCeiling=true;}
  // A grey socket strip and a white tile splashback strip over the tap.
  box(f,end-.25,h+.25,.005,.22,.08,.01,material('#e9e9e4','#d9d9d4',.5));}

 // North wall shoe shelves (4DBC069B, 3903751D): low run under the second and third windows, tall section beside the third.
 {const {f}=frame(GARAGE.north,'garage-shoe-shelves');const D=.38,low=[6.1,8.17],tall=[8.17,8.62];
  const rnd=((s:number)=>()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;})(41);
  const shelf=(x0:number,x1:number,y:number,name='garage-shoe-shelf')=>box(f,(x0+x1)/2,y,D/2,x1-x0,.032,D,oak,name);
  const posts=(x0:number,x1:number,hgt:number)=>{for(const x of [x0+.03,x1-.03])for(const z of [.04,D-.04])box(f,x,0,z,.03,hgt,.03,steel);};
  // The low run's top stays under the windows' sills (0.885 m above this floor).
  posts(low[0],low[1],.81);if(low[1]-low[0]>1.2)for(const z of [.04,D-.04])box(f,(low[0]+low[1])/2,0,z,.03,.81,.03,steel);
  for(const y of [.08,.43,.78])shelf(low[0],low[1],y);
  posts(tall[0],tall[1],2.25);for(const y of [.08,.43,.78,1.2,1.62,2.06])shelf(tall[0],tall[1],y);
  // Shoes in pairs on the low shelves and the tall section's lower half; a storage box on top.
  const pairs=(x0:number,x1:number,y:number)=>{for(let x=x0+.08;x<x1-.15;x+=.26){if(rnd()<.15)continue;const c=shoes[Math.floor(rnd()*shoes.length)],tall=rnd()<.15?.2:.1;
   box(f,x+.06,y+.032,D/2+.02,.095,tall,.27,c,'garage-shoes');box(f,x+.165,y+.032,D/2+.02,.095,tall,.27,c,'garage-shoes');}};
  for(const y of [.08,.43,.78])pairs(low[0],low[1],y);for(const y of [.08,.43,.78,1.2])pairs(tall[0],tall[1],y);
  box(f,(tall[0]+tall[1])/2,2.092,D/2,.5,.28,.34,material('#f2f1ec','#eeede6',.8),'garage-storage-box');}

 // The passage's south wall: oak bench, coat rail under a hat shelf on round steel posts, boot tray (3903751D).
 {const {f,len}=frame(GARAGE.passage,'garage-coat-rail');const D=.4,x0=.6,x1=len-.35;
  // Measured from the passage's east end, clear of the entrance-hall door's south jamb: the bench toward that door,
  // the boots nearer the garage.
  const bench1=x0+1.3;box(f,(x0+bench1)/2,.42,D/2,bench1-x0,.04,D-.04,oak,'garage-bench');for(const x of [x0+.05,bench1-.05])box(f,x,0,D/2,.04,.42,D-.1,steel);
  box(f,(bench1+x1)/2+.05,0,D/2,x1-bench1-.1,.02,D-.04,black,'garage-boot-tray');
  for(const x of [bench1+.3,bench1+.62])for(const k of [-1,1]){box(f,x+k*.06,.02,D/2+k*.05,.1,.4,.26,black,'garage-boots');}
  post(f,x0+.03,0,D-.05,.022,2.02,steel);post(f,x1-.03,0,D-.05,.022,2.02,steel);
  box(f,(x0+x1)/2,2.02,D/2,x1-x0,.035,D,oak,'garage-hat-shelf');
  const ry=1.82,rail=mesh(f,cyl,steel,(x0+x1)/2,ry,D-.12,.014,x1-x0,.014,'garage-coat-rail-bar');rail.rotation.z=Math.PI/2;
  // Coats on hangers, shoulders across the rail: a soft body, a shoulder roll and a hook over the bar.
  let x=x0+.2,i=0;while(x<x1-.2){const c=coats[i%coats.length],long=i%3===1?1.05:.82,deep=.44+((i*13)%3)*.03;
   mesh(f,soft,c,x,ry-.04-long/2,D-.12,.09,long,deep,'garage-coat');mesh(f,soft,c,x,ry-.1,D-.12,.1,.1,deep+.02,'garage-coat');
   box(f,x,ry-.02,D-.12,.006,.05,.006,steel);x+=.12+((i*37)%5)*.025;i++;}}

 // The red runner along the north wall, from beside the doors to the entrance-hall door.
 {const {f}=frame(GARAGE.north,'garage-runner');box(f,(.5+9.4)/2,.002,1.05,8.9,.008,.85,runner,'garage-red-runner');}

 return g;
}
