// Fitted cooling study. Coordinates are finished front centers at plinth level
// in viewer metres. Site dimensions and the part schedule are in millimeters.
import type {Study} from './climate';
import {network,hydraulics,waterSize,type XYZ} from './services';
import {guestRoofFrame} from './site-data';
import type {RenovationState} from './renovation-data';

type Site={front:XYZ;angle:number;size:XYZ};
type Spec=Site&{
 location:string;check:string;way:XYZ[];hand?:1|-1;pair?:boolean;remote?:Site;
 source?:string;bar?:boolean;bevel?:number;pan?:number;localDrain?:boolean;
};
const east=Math.PI/2,west=-east,north=Math.PI;
const guest=(x:number,y:number,z:number):XYZ=>{
 const {center:[a,b],rotation:t}=guestRoofFrame;
 return [a+x*Math.cos(t)+z*Math.sin(t),y,b-x*Math.sin(t)+z*Math.cos(t)];
};
const wing=guestRoofFrame.rotation;
export function world(s:Site,x:number,y:number,z:number):XYZ{
 const c=Math.cos(s.angle),t=Math.sin(s.angle);
 return [s.front[0]+x*c+z*t,s.front[1]+y,s.front[2]-x*t+z*c];
}
const bay=(front:XYZ,angle:number,...size:XYZ):Site=>({front,angle,size});
function locations(changes:Partial<RenovationState>):Record<string,Spec>{
 const W:XYZ=[-4.88,3.29,-1.31],E:XYZ=[3.16,3.29,-2.875],G=guest(-2.74,3.29,2.86);
 const child=(side:1|-1):Spec=>({
  ...bay([side*4.56,3.07,-4.54],-side*east,1600,450,540),hand:side,pan:180,bevel:300,
  location:(side<0?'West':'East')+' eave · matched oak cabinet',
  check:'Mirrored service doors face the room. The valve bay sits at the south end. Check roof window reach, the door swing and noise at the pillow.',
  way:side<0?[[-5.01,3.29,-1.31],W]:[[5.01,3.29,E[2]],E]
 });
 const sh=changes.guestSuite;
 return {
  west:child(-1),east:child(1),
  gallery:{...bay([-4.56,3.07,-1.31],east,3200,450,540),pair:true,pan:155,bevel:300,
   location:'West bookshelf · two air sections',check:'Keep the full wardrobe. Aim one outlet toward each end of the gallery. Test throw over the stair void and temperature at the dressing doors.',way:[W]},
  master:{...bay([4.56,3.07,5],west,1720,520,540),hand:-1,pan:240,bevel:380,
   location:'East eave · low oak console',check:'Raise the drain pan and keep services behind the dressing cabinets. Check the TV, curtains and the drain invert at the WC.',way:[[5.01,3.29,E[2]],E]},
  southBath:{...bay([-4.73,3.07,8.60],east,1500,450,390),hand:1,pan:220,bevel:300,
   location:'West eave · beyond the bathtub',check:'Keep the pull-out path south of the tub. Verify splash limits, electrical protection, roof window access and a trapped local waste before placing any live equipment.',way:[[-5.04,3.29,-1.31],W],localDrain:true},
  northBath:{...bay([.955,5.22,-2.75],0,1310,470,510),
   location:'Gallery side · over shared bathroom',check:'Service above the door. Provide separate bathroom grilles, acoustic separation and independent extraction. Verify the lintel.',way:[[3.16,5.39,-3],E],localDrain:true},
  // With the Guest Office the daybed is gone: the unit is the base of the dining bench under the slope.
  study:changes.guestOffice?{...bay(guest(-2.14,3.10,-4.26),wing+east,2060,450,560),hand:-1,
   location:'Dining bench · base',check:'Lift-off seat cushions give access. Keep feet and bags off the grille. Check the garage fire separation, door tracks and frost risk.',
   way:[guest(-2.35,2.49,-3.45),guest(-1.46,2.49,-3.2),guest(-1.46,2.49,1.25),guest(-2.74,2.49,1.25),guest(-2.74,2.49,2.86)]}:{...bay(guest(-1.25,3.10,-4.26),wing+east,2060,450,560),hand:-1,
   location:'Daybed · south drawer fronts',check:'Keep the mattress and braces. Drop at the south end, below the stair edge. Check the garage fire separation, door tracks and frost risk.',
   way:[guest(-1.46,2.49,-3.45),guest(-1.46,2.49,1.25),guest(-2.74,2.49,1.25),guest(-2.74,2.49,2.86)]},
  landing:{...bay(guest(.53,4.86,.35),wing+west,1240,420,560),hand:1,
   location:'Kitchenette · high dry cupboard',check:'Reserve the shower load here. Feed a separate dry supply above its door and keep shower extract independent. Verify overhead access and avoid the hob.',
   way:[guest(1,5.02,1.33),guest(-2.74,5.02,1.33),G],localDrain:true},
  guestBath:{...bay(guest(-.998,5.21,2.73),wing+west,610,180,120),source:'landing',
   location:'Shower · supply only from kitchenette',check:'No local fan coil or return. Use dedicated extract with humidity boost. Confirm airflow with door shut and no reverse flow. The shower has no independent setpoint.',way:[]},
  guest:{...bay(guest(-2.255,3.10,sh?4.92:4.89),wing,1690,450,450),hand:-1,pan:150,
   location:'Shower partition · fitted bench',check:'Work from the bedroom. Leave the head of the bed and timber braces clear. Check the shallow chassis and access to the valve end.',way:[guest(-2.74,3.29,4.15),G]},
  kitchen:{...bay([-3.89,2.39,-2.54],north,1760,360,490),hand:1,
   location:'Kitchen · above the pantry door',check:'Replace the high shelf and pull the filter into the kitchen. Check the short chassis and the pantry crossing. Keep grease extract, the hidden door and flue separate.',way:[[-4.88,2.27,-1.31],[-4.88,-.27,-1.31]]},
  winter:changes.oakCorner?{...bay([-3.255,.142,-9.636],north,2320,740,270),pair:true,bar:true,
   location:'Oak Corner · fixed breakfast bar',check:'Two shallow sections face the garden. Keep three stool bays and the sliding corner clear. Connect through the fixed coffee end. Verify shallow wet-coil capacity, spill protection and air throw to the west glass.',
   way:[[-2.17,.32,-9.44],[-1.77,.32,-9.44],[-1.77,.32,-9.09],[-1.77,-.28,-9.09]]}
   :{...bay([-5.1,1.89,-8.93],east,2320,590,420),pair:true,location:'Garden · fixed kitchen return',check:'The breakfast counter belongs to Oak Corner only. Recheck the kitchen return and the beam for this roof.',way:[[-4.8,2.52,-8.6],[-4.8,-.27,-8.6]]},
  garden:{...bay([-.535,2.14,-5.19],east,1660,495,590),
   location:'South wardrobe · top rail',check:'Preserve the lower doors. Confirm shaft capacity beside the wardrobe and avoid the shower overhead.',way:[[-.88,2.42,-6.3],[-.88,-.27,-6.3]]},
  bath:{...bay([2.932,1.58,-2.405],east,720,480,300),remote:bay([2.42,-1.18,-2.79],0,1180,510,510),
   location:'Mirror return · storage below',check:'Box the supply and return behind the vanity. Check wet zones, the adjacent chilled riser and separate extract.',way:[[3.16,-.82,-2.875]]},
  dining:{...bay([1.20,1.64,1.14],east,1280,430,139),remote:bay([1.58,-1.14,1.16],east,1180,510,490),
   location:'Hall end panel · laundry below',check:'Keep the air above seated heads. Use dedicated ducts without drawing laundry air. Check the floor crossing and sideboard behind.',way:[[1.5,-.66,1.94]]},
  living:{...bay([-3.035,.16,4.56],0,2770,560,550),pair:true,
   location:'North wall · low library',check:'Two outlets along the new library. Keep the doors, sofa and fireplace clear. Trace the spiral duct below before drilling.',way:[[-3.04,-.34,4.23]]},
  hall:{...bay([.414,.25,.47],west,1390,724,485),
   location:'Elm sideboard · drawer bank',check:'Keep the silhouette and artwork. Confirm removal from the hall and offset the drop from the basement wall.',way:[[.65,-.34,.20]]},
  entry:{...bay([-9.89,1.909,2.794],north,1700,490,580),hand:-1,
   location:'Entrance · upper storage bays',check:'Keep the bench and shoes. Check the slider head for an insulated crossing and prove a local waste at the WC.',way:[[-8.78,2.61,3.20],[-5.32,2.61,3.20],[-5.32,2.61,1.38],[-3.71,2.61,1.38]],localDrain:true},
  yoga:{...bay(guest(-1.02,1.975,-1.86),wing+east,1490,532,505),
   location:'Studio · high stair partition',check:'Keep the filter path off the reformer. Check clearance and fire separation at the garage.',way:[guest(-1.36,2.48,1.23),guest(-2.74,2.48,1.23),guest(-2.74,2.48,2.86)]},
  spa:{...bay(guest(-2.18,1.28,4.02),wing+east,1340,518,465),remote:bay(guest(-2.06,-1.32,4.02),wing+east,1490,540,510),
   location:'Dry shower return · plant room below',check:'Serve the lounge only. Keep the sauna, toilet and moisture extraction separate. Check the flue and floor.',way:[guest(-2.74,-.55,2.86)]},
  hobby:{...bay([2.105,-1.56,3.982],0,1450,510,165),remote:bay([2.105,-1.56,3.21],north,1450,510,540),
   location:'Laundry rack · through the hobby wall',check:'Pull out the filter in the laundry. Check the spiral duct, wall openings and low leaving temperature before selecting equipment.',way:[[2.19,-.53,3.51]]},
  laundry:{...bay([3.52,-1.56,3.21],north,1060,510,540),
   location:'Laundry · shared rack, separate air',check:'Keep appliance doors and dryer exhaust clear. Prove the local waste height or provide monitored lift.',way:[[3.52,-.53,3.51]]}
 };
}

export type Fit=ReturnType<typeof coordinates>;
function coordinates(id:string,s:Spec,design:ReturnType<typeof network>){
 const u=design.units.find(a=>a.id===id)!;
 const extra=id==='landing'?design.units.find(a=>a.id==='guestBath'):undefined;
 // Size the host for both rooms. Preserve the shower as its own thermal zone.
 const air=u.air+(extra?.air??0),night=u.night+(extra?.night??0);
 const water=s.source?0:Math.max(...u.hourly.map((v,i)=>v+(extra?.hourly[i]??0)));
 const machine=s.remote??s,bays=s.source?0:s.pair?2:1;
 const hand=s.hand??1;
 const [w,h,d]=s.size;
 const margin=s.source?25:s.remote?65:s.bar?130:200;
 const active=w-2*margin*Math.max(1,bays);
 const supply=s.source?100:s.bar?166:h>510?110:90;
 const intake=s.bar?206:h>510?140:110;
 const localAir=air-(extra?.air??0);
 const speed=localAir/3600/(active*supply*.60e-6);
 // The kitchenette must also draw the air sent to the shower.
 const inlet=s.source?0:air/3600/(active*intake*.60e-6);
 const fans=bays*Math.ceil(air/(105*Math.max(1,bays)));
 const pan=s.pan??110;
 const bank=machine.size[0]/Math.max(1,bays)-(s.bar?260:400);
 const circuits=bays*4;
 const winding=circuits?hydraulics(water/circuits,9.52-1.4):undefined;
 // Six straight passes, five hairpins and the two 36 mm leads.
 const pathLength=circuits?(6*bank+5*Math.PI*19.05/2+72)/1000:0;
 const coilLoss=winding?winding.gradient*pathLength+5*1.5*999.8*winding.velocity**2/2:0;
 const valveX=bays===2?0:hand*(machine.size[0]/2-170);
 const port=world(machine,valveX/1000,(pan+55)/1000,-(machine.size[2]-75)/1000);
 const waterPath=bays?[port,...s.way]:[];
 const length=waterPath.slice(1).reduce((l,p,i)=>l+Math.hypot(p[0]-waterPath[i][0],p[2]-waterPath[i][2]),0);
 const fall=length*12;
 const dims=w+' × '+h+' × '+d+' mm';
 return {...s,id,name:u.name,hand,bays,air,localAir,night,water,coil:water*5.815,litres:bays?u.litres+(extra?.litres??0):0,
  circuits,pathLength,coilLoss,bank,leaving:Math.min(u.leaving,extra?.leaving??Infinity),
  fans,active,intake,supply,speed,inlet,waterPath,length,fall,pan,machine,valveX,dims,
  bar:!!s.bar,tube:bays?waterSize(water):undefined,depth:d};
}
export function fitOut(st:Study,changes:Partial<RenovationState>,design=network(st)){
 const sites=locations(changes);
 return Object.fromEntries(st.rooms.map(({id})=>[id,coordinates(id,sites[id],design)])) as Record<string,Fit>;
}

// Object-space cut list, origin on the finished face, +Z toward the room.
// A remote assembly has its own installation frame in the service room.
export type Piece={key:string;center:XYZ;size:XYZ;paint:string;machine:boolean;
 shape:'board'|'tube'|'bend'|'wheel';rotation:XYZ};
export function parts(a:Fit){
 const out:Piece[]=[];
 let machine=false;
 function add(key:string,center:XYZ,size:XYZ,paint:string,shape:Piece['shape']='board',rotation:XYZ=[0,0,0]){
  out.push({key,center,size,paint,machine,shape,rotation});
 }
 const oak=a.id==='hall'?'#805739':a.id==='kitchen'?'#a5ad8d':'#d8b183';
 const edge=a.id==='hall'?'#986f4c':a.id==='kitchen'?'#b5b99e':'#e7c69e';
 const dark='#38281d',silver='#9eb1ac',copper='#d78349',brass='#bf9157';
 const [w,h,d]=a.size,n=a.bays||1,span=w/n,L=a.active/n;
 const top=h-(a.bar?128:78),bottom=a.bar?152:100;
 const inset=a.bevel??0,drop=inset*.78;
 if(!a.source){
  add('Oak base',[0,10,-(d+26)/2],[w,20,d-26],oak);
  add('Plinth reveal',[0,10,-25],[w-38,20,3],dark);
  add('Oak lid',[0,h-9,-(d-inset)/2],[w,18,d-inset],edge);
  if(inset)add('Oak bevel',[0,h-9-drop/2,-d+inset/2],[w,18,Math.hypot(inset,drop)],oak,'board',[-Math.atan2(drop,inset),0,0]);
  for(const side of [-1,1]){
   add('Oak end',[side*(w/2-9),(h+2)/2,-(d-inset)/2],[18,h-38,d-inset],oak);
   if(inset)add('Oak end',[side*(w/2-9),(h+2-drop)/2,-d+inset/2],[18,h-38-drop,inset],oak);
  }
 }
 for(let j=0;j<n;j++){
  const side=n===1?a.hand:j===0?1:-1;
  const mid=(j-(n-1)/2)*span,access=a.source||a.remote?0:a.bar?190:310;
  const active=mid-side*access/2;
  const rail=(span-access-L)/2;
  // Depth cue behind the grille only. Never export as a backing board.
  add('Recess shade',[mid,h/2,-21],[span-2,h-40,1],dark);
  for(const sign of [-1,1])add('Oak frame',[active+sign*(L+rail)/2,h/2,-10],[rail-2,h-40,18],oak);
  if(access){
   const x=mid+side*(span-access)/2;
   add('Oak service door',[x,h/2,-10],[access-4,h-44,18],oak);
   add('Oak finger pull',[x-side*(access/2-46),h-56,-.8],[54,8,3],dark);
   add('Oak brass edge',[x-side*(access/2-46),h-60,0],[54,2,2],brass);
  }
  let y=a.source?0:20;
  const rows=a.source?[[h/2,a.supply]]:[[bottom,a.intake],[top,a.supply]];
  for(const [axis,height] of rows){
   const gap=axis-height/2-y;
   add('Oak face',[active,y+gap/2,-10],[L,gap,18],oak);
   const count=Math.ceil(L/20),pitch=L/count;
   for(let k=0;k<count;k++){
    add(axis===bottom?'Oak intake':'Oak supply',[active+(k+.5-count/2)*pitch,axis,-9],[pitch*.4,height,18],k%4===0?edge:oak);
   }
   y=axis+height/2;
  }
  const limit=h-(a.source?0:18);
  add('Oak face',[active,(y+limit)/2,-10],[L,limit-y,18],oak);
 }
 if(!a.bays){
  // Sheet-metal boot over the shower door. Leave an open 326 x 91 mm
  // rear connection for the insulated crossover, centred at +5.270.
  const length=d-20;
  for(const side of [-1,1]){
   add('Boot side',[side*279.5,81,-20-length/2],[1,150,length],silver);
   add('Boot fold',[0,81+side*75.5,-20-length/2],[560,1,length],silver);
   add('Boot back',[side*221,81,-d+.5],[116,150,1],silver);
  }
  add('Boot back',[0,10.25,-d+.5],[326,8.5,1],silver);
  add('Boot back',[0,130.75,-d+.5],[326,50.5,1],silver);
  return out;
 }
 machine=true;
 const [mw,mh,md]=a.machine.size;
 const each=mw/n,bank=a.bank,per=a.fans/n;
 // Wet pack. Each of four parallel rows has six passes, 19.05 mm centers.
 // Copper centerlines end at the tangent of each return bend.
 const pitch=19.05,OD=9.52,z=-Math.min(181,md-77),y=a.pan+24;
 for(let j=0;j<n;j++){
  const sign=n===1?a.hand:j===0?1:-1;
  const x=(j-(n-1)/2)*each-sign*(a.bar?95:155),end=x+sign*(bank/2+36);
  add('Back liner',[x,30+(mh-60-(a.bevel??0))/2,-md+22],[bank+58,mh-60-(a.bevel??0),6],'#455552');
  add('Pan',[x,a.pan,z],[bank+54,3,104],'#966eaf');
  for(const side of [-1,1]){
   add('Pan rim',[x,a.pan+8,z+side*51],[bank+54,16,2],'#966eaf');
   add('Pan rim',[x+side*(bank/2+26),a.pan+8,z],[2,16,100],'#966eaf');
  }
  const panEnd=x+sign*(bank/2+26);
  add('Pan outlet',[(panEnd+a.valveX)/2,a.pan,z],[Math.abs(panEnd-a.valveX),20,20],'#966eaf','tube',[0,0,Math.PI/2]);
  for(let row=0;row<4;row++){
   const zz=z+(row-1.5)*20;
   for(let pass=0;pass<6;pass++){
    const yy=y+pass*pitch;
    add('Tube',[x,yy,zz],[bank,OD,OD],copper,'tube',[0,0,Math.PI/2]);
    if(pass===5)continue;
    const turn=pass%2?sign:-sign;
    add('Bend',[x+turn*bank/2,yy+pitch/2,zz],[OD,pitch,OD],copper,'bend',[0,0,-turn*Math.PI/2]);
   }
   for(const side of [0,1])add('Lead',[(x+sign*bank/2+end)/2,y+side*pitch*5,zz],[36,OD,OD],side?copper:'#189dd8','tube',[0,0,Math.PI/2]);
  }
  for(const side of [0,1]){
   const yy=y+side*pitch*5,color=side?copper:'#189dd8';
   add('Header',[end,yy,z],[18,18,78],color,'tube',[Math.PI/2,0,0]);
   const tail=a.valveX+sign*(n===2?-32:0);
   add('Union',[(end+tail)/2,yy,z],[Math.abs(tail-end),18,18],color,'tube',[0,0,Math.PI/2]);
   add('Isolation',[tail,yy,z],[38,35,35],brass,'tube',[0,0,Math.PI/2]);
   if(n===2&&j===0)add('Tee',[0,yy,z],[64,18,18],color,'tube',[0,0,Math.PI/2]);
  }
  const strip=bank/Math.ceil(bank/480);
  for(let k=0;k<Math.ceil(bank/480);k++)add('Filter',[x-bank/2+(k+.5)*strip,104,-58],[strip-3,145,15],silver);
  // Front-discharge fans sit forward of the wet pack. Leave a separate
  // lower inlet plenum and a continuous discharge baffle.
  const fanY=mh-(a.bar?128:88);
  add('Baffle',[x,fanY-71,-92],[bank,4,122],'#68817a');
  for(let k=0;k<per;k++){
   const cx=x+bank*((k+.5)/per-.5),radius=Math.min(60,bank/per*.42);
   add('Hub',[cx,fanY,-72],[33,33,30],silver,'tube',[Math.PI/2,0,0]);
   add('Ring',[cx,fanY,-72],[radius*2,5,5],silver,'wheel');
   for(let blade=0;blade<7;blade++){
    const angle=blade*Math.PI*2/7;
    add('Blade',[cx+.61*radius*Math.cos(angle),fanY+.61*radius*Math.sin(angle),-72],[.71*radius,.32*radius,6],'#78988e','board',[.24,0,angle+.33]);
   }
  }
 }
 return out;
}

export type Line={kind:'Supply'|'Return'|'Drain'|'Air'|'Room air';path:XYZ[];radius:number;flat?:[number,number]};
// Local routes end at coordination points. No pressure or capacity credit
// for a riser that has not been opened up. Dimensions include service wrap.
export function runs(a:Fit):Line[]{
 const lines:Line[]=[];
 const m=a.machine;
 if(a.source){
  // Low profile crossover through the 139 mm gap above the lobby trim.
  const p=world(a,0,.06,-a.depth/1000);
  return [{kind:'Air',path:[p,guest(-.34,5.27,2.73),guest(-.34,5.27,1.15),guest(.81,5.27,1.15),guest(.81,5.27,.94)],radius:.0455,flat:[.326,.091]}];
 }
 for(const sign of [-1,1]){
  const path=a.waterPath.map(([x,y,z]):XYZ=>[x+sign*.039,y+sign*.043,z]);
  const start=world(m,a.valveX/1000,(a.pan+24+(sign>0?95.25:0))/1000,-Math.min(.181,m.size[2]/1000-.077));
  const [x,y,z]=path[0];
  const radius=(a.tube!.outside/2+a.tube!.insulation)/1000;
  lines.push({kind:sign===-1?'Supply':'Return',path:[start,[start[0],start[1],z],[x,start[1],z],[x,y,z],...path.slice(1)],radius});
 }
 const start=world(m,a.valveX/1000,a.pan/1000,-Math.min(.181,m.size[2]/1000-.077));
 const drain=[start];
 for(const [x,y,z] of a.waterPath){
  const [px,py,pz]=drain[drain.length-1];
  const level=py-.012*Math.hypot(x-px,z-pz);
  drain.push([x,Math.min(level,y-.095),z]);
  if(a.localDrain)break;
 }
 const [x,y,z]=drain[drain.length-1];
 drain.push([x,Math.min(y-.05,m.front[1]<0?-2.05:a.localDrain?m.front[1]-.09:m.front[1]>3?2.36:-.41),z]);
 lines.push({kind:'Drain',path:drain,radius:.025});
 if(a.remote){
  for(const side of [-1,1]){
   const start=world(m,side*.18,.24,-.23),end=world(a,side*.18,.22,-a.depth/2000);
   lines.push({kind:side===1?'Air':'Room air',path:[start,[end[0],start[1],end[2]],end],radius:Math.ceil(Math.sqrt(a.air/3600/(2.3*Math.PI))*100)/100});
  }
 }
 return lines;
}
