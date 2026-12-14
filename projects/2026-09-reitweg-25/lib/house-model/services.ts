// Proposed indoor two-pipe distribution. World metres (x east, y up, z south in plan).
// Hydraulics use L/h, diameters in mm and pressure in Pa. See notes/services.md.
import {humidity,systems,terminal,type Study,type ZoneResult} from './climate';

export type XYZ=[number,number,number];
export const BAY=.34,DEPTH=.38,HEIGHT=.69,PITCH=.17,ACCESS=.75;
type Station=[number,number,number,number,1|-1,string,string];
// x,z at the center of the end service bay. y is the underside of the cabinet.
// Front is local +z. Hand is the direction from the valve bay to the air section.
const stations:Record<string,Station>={
 west:[-2.21,-4.00,3.10,180,1,'West bookcase beside the bathroom','Continue the oak end panel beside the kitchen joinery below. Verify the bedroom door arc.'],
 east:[2.10,-5.90,3.10,90,1,'East side of the shower partition','Box the drop against the bathroom partition below. Keep the bed clear.'],
 northBath:[-1.5,-3.72,5.24,180,-1,'High rail over the west vanity','Confirm splash zone, dual vanity access and shower separation.'],
 gallery:[2.53,2.90,3.10,-90,-1,'Dressing bench on the wardrobe side','Preserve the clear aisle to the bedroom and the atrium rail.'],
 master:[1.48,4.19,3.10,0,-1,'Low console on the gallery wall','Check the bed approach and the living room header below.'],
 southBath:[-3.04,5.64,3.10,0,1,'Dry side of the shower return','Verify clearances to the shower and the vanity.'],
 kitchen:[-5.09,-2.705,1.87,90,1,'West pantry end above the counter','Keep the tall doors, range extraction and terrace head clear.'],
 winter:[-5.625,-8.98,2.00,0,1,'Over the old north opening beside the inner oak post','Do not cut the lintel. Confirm support, headroom and the pocket of stacked doors.'],
 garden:[-.36,-6.92,2.02,90,1,'Wardrobe head at the kitchen partition','Rebuild the upper carcass only. Retain access to the range flue.'],
 bath:[1.36,-.69,1.92,180,-1,'South dry wall above the WC','Check bathroom electrical zones, mirror and return clearance.'],
 dining:[4.84,.215,1.92,0,-1,'North banquette head rail','Notch the banquette back for the riser. Keep the east glazing and the seated head zone clear.'],
 living:[-1.21,4.62,.16,0,-1,'Low library on the hall partition','Keep the sliding opening, fireplace and the sofa approach clear.'],
 hall:[-.74,3.55,.16,180,1,'South hall shoe bench','Verify the opening into the living room. Keep the stair void clear.'],
 entry:[-14.13,3.18,1.90,180,-1,'High cabinet above the entrance bench','Rework the shoe bench and wardrobe ends. Sleeve under the link before replacing stone.'],
 yoga:[-21.47,7.37,1.80,-6,1,'Garage partition high rail','Check fire separation, headroom and the reformer envelope.'],
 spa:[-19.55,13.14,.16,-95.3,1,'Low console on the east pier','Keep the fireplace, slider pocket and sauna exhaust clear.'],
 study:[-19.73,3.72,3.10,-95.3,-1,'East knee wall beyond the desk','Leave the daybed, purlin, braces and posts untouched. Check garage rails.'],
 landing:[-20.07,7.78,4.16,-6,1,'Study partition beside the kitchenette','Check stair landing, door and sink service access.'],
 guest:[-21.57,13.82,3.10,85,1,'Bedroom side of the shower partition','Box the offset above the wellness partition. Maintain wardrobe access and avoid the exposed frame.'],
 guestBath:[-23.005,12.16,4.10,90,1,'Mid-height service shelf beside the guest WC','Tight fit at the slope and optional vanity. Measure both. Keep clear of spray, posts and braces.'],
 hobby:[-1.54,4.40,-2.30,0,-1,'Low sideboard on the hall wall','Prove the adjacent waste invert or provide a monitored lift.'],
 laundry:[4.76,3.42,-2.30,180,1,'Utility base cabinet opposite machines','Confirm a trapped laundry connection and appliance access.']
};

function demand(r:ZoneResult){
 let air=0,coil=0,reheat=0,litres=0,night=0,leaving=100;
 const hourly=r.hours.map(h=>{
  // Size for complete loss of radiant duty. Account for downstream fan heat at each time step.
  const v=terminal(r,h,systems[1]).flow;
  if(v<1e-6)return 0;
  const m=v*1.12/3600;
  const w=humidity(h.air,.55)-h.latent/(2450000*m);
  const ln=Math.log(94*w/(.622+w)/(.61094*.95));
  const off=243.04*ln/(17.625-ln);
  const fan=v*.15;
  const target=h.air-(h.sensible+fan)/(m*1006);
  // At low leaving temperatures the sensible load alone may force more
  // condensation than the moisture balance requests. Size the pan for both.
  const leavingAir=Math.min(off,target);
  const trim=(target-leavingAir)*m*1006;
  const condensate=m*(humidity(h.air,.55)-Math.min(w,humidity(leavingAir,.95)));
  const duty=h.sensible+condensate*2450000+trim+fan;
  leaving=Math.min(leaving,leavingAir);
  air=Math.max(air,v);coil=Math.max(coil,duty);reheat=Math.max(reheat,trim);
  if(h.hour>=22||h.hour<7)night=Math.max(night,v);
  litres=Math.max(litres,condensate*3600);
  return duty/(1.163*5);
 });
 return {air,coil,reheat,litres,night,leaving,hourly,water:Math.max(...hourly)};
}

function unit(r:ZoneResult){
 const load=demand(r);
 const [x,z,y,deg,hand,location,check]=r.id==='winter'&&r.horizontal?[-5.03,-8.93,1.65,90,-1,'West return under the kitchen lintel','Confirm headroom and doors.'] as Station:stations[r.id];
 // Turn above the ground-floor lining to bring each riser to the wall.
 const stack=({east:-4.205,gallery:-.48,southBath:4.045,guest:12.83} as Record<string,number>)[r.id]??z;
 const riserX=r.id==='guest'?-22.305:x;
 const angle=deg*Math.PI/180;
 const fans=Math.max(1,Math.ceil(load.air/105)),face=fans*PITCH,width=face+BAY+.12;
 const mid=hand*(width-BAY)/2;
 // Increase parallel passes before increasing tube OD. Preserve a full
 // ten-tube row between circuit breaks. Return-bend K is a trial value.
 const choices=[9.52,12.7,15.88].flatMap(tubeOD=>[1,2,4].map(circuits=>{
  const passes=40/circuits,coilLength=(face+.02)*passes+Math.PI*(passes-4/circuits)*.0127+Math.PI*(4/circuits-1)*.011;
  const tube=hydraulics(load.water/circuits,tubeOD-1.4);
  const coilLoss=tube.gradient*coilLength+1.5*(passes-1)*density*tube.velocity**2/2;
  return {circuits,coilLength,tubeOD,coilLoss,tubeVelocity:tube.velocity};
 }));
 const winding=choices.find(t=>t.coilLoss<=25000&&t.tubeVelocity<=1.1)??choices[choices.length-1];
 const center:XYZ=[x+mid*Math.cos(angle),y+HEIGHT/2,z-mid*Math.sin(angle)];
 return {...load,...winding,id:r.id,name:r.name,floor:r.floor,x,y,z,stack,riserX,angle,hand,location,check,center,fans,face,width,
  inletSpeed:load.air/3600/(face*.30*.55),outletSpeed:load.air/3600/(face*.15*.60),
  head:0,length:0,drainLength:0,wet:r.wet};
}
export type Unit=ReturnType<typeof unit>;
export type Pipe={id:string;side:'S'|'R'|'D';path:XYZ[];length:number;users:string[];flow:number;bore:number;
 outside:number;insulation:number;velocity:number;gradient:number;loss:number;fittings:number;note:string};
const density=999.8,viscosity=.00135;
export function hydraulics(flow:number,bore:number){
 const d=bore/1000,velocity=flow/3.6e6/(Math.PI*d*d/4);
 const re=density*velocity*d/viscosity;
 const friction=re<2300?64/re:.25/Math.log10(.0000015/(3.7*d)+5.74/re**.9)**2;
 return {velocity,gradient:friction*density*velocity**2/(2*d)};
}
export function waterSize(flow:number){
 // EN 1057 copper tube trial schedule, OD and wall in mm. Smooth drawn tube.
 for(const [outside,wall] of [[12,1],[15,1],[18,1],[22,1],[28,1],[35,1.5],[42,1.5],[54,2],[64,2],[76.1,2]]){
  const bore=outside-2*wall,{velocity,gradient}=hydraulics(flow,bore);
  if(gradient<=200&&velocity<=1.2)return {outside,bore,velocity,gradient,insulation:outside<=22?19:25};
 }
 throw Error('Water duty exceeds tube schedule');
}

const span=(p:XYZ[])=>p.slice(1).reduce((s,[a,b,c],i)=>s+Math.hypot(a-p[i][0],b-p[i][1],c-p[i][2]),0);
const peak=(list:Unit[])=>Math.max(...list[0].hourly.map((_,i)=>list.reduce((s,u)=>s+u.hourly[i],0)));
const cache=new WeakMap<Study,Network>();
type Chase={id:string;x:number;y:number;z:number;w:number;h:number;d:number};
export type Network={chases:Chase[];units:Unit[];pipes:Pipe[];peakFlow:number;head:number;critical:string};
export function network(st:Study):Network{
 const previous=cache.get(st);if(previous)return previous;
 const units=st.rooms.map(unit),pipes:Pipe[]=[];
 function add(side:Pipe['side'],id:string,users:Unit[],points:XYZ[],note:string,k=0){
  if(!users.length)return;
  const path=points.filter((p,i)=>!i||p.some((v,j)=>Math.abs(v-points[i-1][j])>.00001));
  const length=span(path);if(length<.00001)return;
  const drain=side==='D',flow=drain?users.reduce((s,u)=>s+u.litres,0):peak(users);
  const dim=drain?{outside:users.length>1?40:32,bore:users.length>1?36:28,insulation:9,gradient:0,velocity:0}:waterSize(flow);
  const fittings=k+.9*(path.length-2);
  const loss=length*dim.gradient+fittings*density*dim.velocity**2/2;
  pipes.push({side,id:side+'-'+id,users:users.map(u=>u.id),path,length,flow,...dim,fittings,loss,note});
 }
 const wing=units.filter(u=>u.x< -17),main=units.filter(u=>u.x>=-17);
 const high=wing.filter(u=>u.z<11),low=wing.filter(u=>u.z>=11);
 const MX=.56,GX=-22.61,HX=-21.91,MZ=-8.06,GZ=12.01,highEnd=12.46;
 // Separate supply and return planes. A tee always carries the sum at the
 // same hour, including latent load and reheating, never a sum of maxima.
 for(const side of ['S','R'] as const){
  const send=side==='S',y=send?-.098:-.224,up=send?2.68:2.56;
  const trench=send?-1.22:-1.46,north=send?-8.53:-8.28;
  add(side,'header',units,[[-3.74,y,MZ],[-1.94,y,MZ]],'Plant isolation union',.3);
  add(side,'main',main,[[-1.94,y,MZ],[MX,y,MZ]],'Boiler room to basement spine',1.2);
  const arrival=send?11.64:11.84;
  add(side,'link',wing,[[-1.94,y,MZ],[-1.94,y,north],[-1.94,trench,north],[-1.94,trench,-13.35],[-16.45,trench,-13.35],[-16.45,trench,8.52],[GX,trench,8.52],[GX,trench,arrival],[GX,y,arrival],[GX,y,GZ]],'Buried twin route. Scan services and verify link foundation crossing.',1.8);
  add(side,'lift',high,[[GX,y,GZ],[HX+(send?-.18:0),y,GZ],[HX+(send?-.18:0),y,highEnd],[HX+(send?-.18:0),up,highEnd],[HX,up,highEnd]],'Guest riser to garage and yoga head rail',1.8);
  function spine(group:Unit[],x:number,start:number,level:number,tag:string){
   for(const dir of [-1,1]){
    const arms=group.filter(u=>(u.stack<start?-1:1)===dir).sort((a,b)=>dir*(a.stack-b.stack));
    let last=start;
    for(const [i,u] of arms.entries()){
     add(side,tag+'-'+u.id,arms.slice(i),[[x,level,last],[x,level,u.stack]],tag+' spine',i?.3:.9);
     last=u.stack;
     const rise=u.y>level;
     const end=u.riserX-(u.id==='northBath'?.056:0)+Math.sign(u.x-x)*(send===rise?-.071:.071);
     const port=rise?u.y:u.y+HEIGHT;
     const rail=send?2.66:2.54;
     const top=end+(u.x-u.riserX);
     const jog:XYZ[]=u.stack===u.z?[]:[[end,rail,u.stack],[end,rail,u.z],[top,rail,u.z]];
     // Rise above the last wine shelf before crossing the cellar.
     const step:XYZ[]=u.id==='entry'&&!send?[[-4.05,level,u.stack],[-4.05,-.160,u.stack]]:[];
     add(side,u.id,[u],[[x,level,u.stack],...step,[end,step.length?-.160:level,u.stack],...jog,[top,port,u.z]],u.location,1.8);
    }
   }
  }
  spine(main,MX,MZ,y,'Main');spine(low,GX,GZ,y,'Guest');spine(high,HX,highEnd,up,'High');
 }
 // Gravity laterals go to a lower collection rail on their own side of the
 // water spine. Terminate at proposed air gaps, never at an assumed soil pipe.
 function drains(group:Unit[],x:number,end:number,below:number,tag:string){
  for(const side of [-1,1]){
   const list=group.filter(u=>u.y>below&&Math.sign(u.x-x)===side);
   for(const dir of [-1,1]){
    const a=x+side*(dir<0&&tag==='Main'?.34:.205);
    const arms=list.filter(u=>(u.stack+.115<end?-1:1)===dir).sort((a,b)=>dir*(b.stack-a.stack));
    if(!arms.length)continue;
    const first=arms[0].stack+.115;
    const height=(z:number)=>below-.012*Math.abs(first-z);
    for(const [i,u] of arms.entries()){
     const z=u.stack+.115,y=u.id==='entry'?-.067:below+.18;
     const next=arms[i+1]?arms[i+1].stack+.115:end;
     const entry=u.id==='entry';
     const x0=entry?-8.70:u.riserX;
     const offsets:XYZ[]=entry?[[u.x,.405,z],[x0,.335,z]]:u.stack===u.z?[]:[[u.x,2.445,u.z+.115],[x0,2.445-.012*Math.abs(x0-u.x),u.z+.115],[x0,2.445-.012*(Math.abs(x0-u.x)+Math.abs(u.stack-u.z)),z]];
     add('D',u.id,[u],[[u.x,u.y,u.z+.115],...offsets,[x0,y,z],[a,y-.012*Math.abs(x0-a),z],[a,height(z),z]],'Gravity branch to collector');
     add('D',tag+'-'+u.id,arms.slice(0,i+1),[[a,height(z),z],[a,height(next),next]],'Gravity collector');
    }
    const last=height(end);
    const active=arms;
    const receptor=tag==='High'?-1.36:-1.42;
    const outlet=tag==='Main'?-2.27:a;
    const shift=tag==='Main'?side*.20+dir*.09:0;
    const yy=last-(tag==='Main'?.125:0);
    add('D',tag+'-out-'+side+'-'+dir,active,tag==='Main'?[[a,last,end],[a,yy,end],[a,yy-.02,end+shift],[outlet,yy-.02-.012*Math.abs(outlet-a),end+shift],[outlet,receptor,end+shift]]:[[a,last,end],[a,receptor,end]],'Proposed indirect waste receptor. Prove invert and trap.');
   }
  }
 }
 drains(main,MX,MZ,-.34,'Main');drains(low,GX,GZ, -.29,'Guest');drains(high,HX,highEnd,2.43,'High');
 const yoga=units.find(u=>u.id==='yoga')!;
 add('D','yoga',[yoga],[[yoga.x,yoga.y,yoga.z+.115],[yoga.x,1.75,yoga.z+.115],[-22.26,1.74,yoga.z+.115],[-22.26,1.66,12.62],[-22.26,-1.36,12.62]],'Guest stair partition to proposed wet core receptor');
 for(const u of units.filter(u=>u.y<0)){
  add('D',u.id,[u],[[u.x,u.y+.050,u.z+.115],[u.x,u.y+.039,u.z+.55]],'Low waste outlet. Confirm pumped connection.');
 }
 for(const u of units){
  const route=pipes.filter(p=>p.users.includes(u.id));
  const water=route.filter(p=>p.side!=='D');
  u.length=water.reduce((s,p)=>s+p.length,0);
  u.drainLength=route.filter(p=>p.side==='D').reduce((s,p)=>s+p.length,0);
  u.head=water.reduce((s,p)=>s+p.loss,0)+u.coilLoss+20000;
 }
 const critical=units.reduce((a,b)=>a.head>b.head?a:b);
 // Three insulated services in one joinery chase. Allow removable 15 mm
 // cheeks around the cold pipe pair and separate gravity outlet.
 const chases:Chase[]=[];
 for(const u of units){
  function box(x:number,z:number,bottom:number,top:number){
   if(top<=bottom) return;
   const shift=u.id==='northBath'?-.060:0;
   chases.push({id:u.id,x:x+shift,y:(bottom+top)/2,z:z+.046,w:shift?.232:.30,h:top-bottom,d:.26});
  }
  if(u.y>=3.1){
   if(u.x>=-17||u.z>=11)box(u.riserX,u.stack,.16,u.stack===u.z?2.8:2.42);
   box(u.x,u.z,3.10,u.y);
  }else if(u.y>.16&&u.id!=='yoga')box(u.x,u.z,.16,u.y);
 }
 const net={units,pipes,chases,peakFlow:peak(units),head:critical.head,critical:critical.id};
 cache.set(st,net);return net;
}
