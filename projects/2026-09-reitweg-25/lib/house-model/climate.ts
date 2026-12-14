/** Screening calculations, SI except where marked. See notes/climate.md for
 * survey gaps, boundary conditions and the annual weather replay. */
import type {RenovationState} from './renovation-data';
import {solarPosition,SUN_SITE} from './sun-position';
import {roofSkylights,guestSkylightsAdded} from './solar-layout';
import {planPoint,PLAN_SCALE,UPPER_PLAN_X_OFFSET,BASEMENT_PLAN_X_OFFSET} from './site-data';

type Changes=Partial<RenovationState>;
type Floor='upper'|'ground'|'basement';
type Face=[number,number,number,number]; // gross window area N E S W, m²
// Exposé pp. 36–41. Use usable floor area under slopes, not the credited living
// area. Heights and gross exposed areas are estimates, not a measured section.
export function zones(c:Changes){
 const main=roofSkylights('main'),guest=roofSkylights('guest').concat(c.skylights?guestSkylightsAdded:[]);
 const lights=(from:number,to:number,side=0,wing=false)=>(wing?guest:main).filter(w=>w.z>=from&&w.z<to&&(!side||side===w.side));
 // Gross openings from build-model.ts facade runs and renovation glazing.
 const eastGlass=(pixels:number)=>pixels*PLAN_SCALE*(2.71-.12);
 const glassRoof=c.kitchen&&!c.oakCorner&&!c.catslide;
 function room(id:string,name:string,floor:Floor,area:number,height:number,wall:number,roof:number,windows:Face,sky:typeof main,
               x:number,z:number,unitX:number,unitZ:number,angle:number,detail:string,beds=0,wing=false,wet=false){
  const offset=floor==='upper'?UPPER_PLAN_X_OFFSET:floor==='basement'?BASEMENT_PLAN_X_OFFSET:0;
  const point=(u:number,v:number)=>{const [a,b]=planPoint(u,v);return [a+offset,b] as const;};
  const horizontal=id==='winter'&&glassRoof?area:0;
  const glazing=windows.reduce((a,b)=>a+b,0)+sky.length*.7*1.32+horizontal;
  return {id,name,floor,area,volume:area*height,wall,roof,windows,sky,skylights:sky.length,horizontal,glazing,
   center:point(x,z),unit:point(unitX,unitZ),angle,detail,beds,wing,wet,base:floor==='upper'?3.07:floor==='ground'?0:-2.45,
   ground:floor==='basement'?area+wall:floor==='ground'?area*(id==='winter'||id==='entry'?1:.35):0};
 }
 return [
  room('west','West child’s room','upper',19,2.65,18,34,[1.1*2.1,0,0,0],lights(-10,-3.4,-1),973,281,985,315,-90,'New oak bay beside the shared bathroom. Check the desk, door swing and bed clearance.',1),
  room('east','East child’s room','upper',19,2.65,18,34,[2.1,0,0,0],lights(-10,-3.4,1).filter(w=>w.fraction>.2),1155,281,1143,315,90,'Mirror the west bay. Keep return air independent of the shower and other bedroom.',1),
  room('northBath','Shared bathroom','upper',6.9,3.7,0,13,[0,0,0,0],main.filter(w=>w.fraction<.2),1064,343,1064,401,180,'Dry-side service void. Use separate bathroom exhaust and transfer air.',0,false,true),
  room('gallery','Gallery & dressing','upper',35.6,3.25,17,106,[0,0,0,0],lights(-3.4,4),1125,548,1165,568,-90,'Dressing joinery carries the riser beside the atrium. Allow for heat rising through the stair.'),
  room('master','South bedroom','upper',24.5,2.8,19,44,[0,0,c.masterWindows?(c.alignedGable?6.5:10.5):.9*1.9,0],lights(4,10,1),1133,766,1092,683,0,'Supply from the dressing side. Measure the clear wall above the doorway and check bed position.',2),
  room('southBath','South bathroom','upper',16.8,2.8,17,38,[0,0,c.masterWindows?(c.alignedGable?6:9.5):.9*1.9,0],lights(4,10,-1),974,764,1009,686,0,'Use the dry side of the dressing partition. Keep exhaust independent.',0,false,true),
  room('kitchen','Kitchen & pantry','ground',26.9,2.67,c.kitchen?0:31,0,c.kitchen?[0,0,0,0]:[1.2*1.45,0,0,2.99*2.1],[],882,315,867,438,180,'Pantry edge, clear of the range and hood. Verify make-up air with the fireplace operating.'),
  ...(c.kitchen?[room('winter','Winter garden','ground',39.672,2.48,55.425,39.672,[7.7*2.5,2.26*2.5,3.4*2.5,8.81*2.5],[],740,262,779,357,-90,'Locate services against the original kitchen, clear of sliding tracks. Interlock cooling with the doors.')]:[]),
  room('garden',c.nook?'Garden TV room':'Garden bedroom','ground',30.6,2.67,34,0,[1.07*2.2,c.east?eastGlass(206):2.7*2.1,0,0],[],1100,300,993,346,90,'Use the inner wardrobe line. Resolve the damp window reveal before adding cold services.',c.nook?0:2),
  room('bath','Garden bathroom','ground',13.5,2.67,10,0,[0,c.east?eastGlass(136):2.5*2.2,0,0],[],1137,441,1089,462,90,'Keep cold services off the window reveal. Supply dry air and exhaust locally.',0,false,true),
  room('dining',c.nook?'Library':'Dining alcove','ground',14.8,2.67,15,0,[0,c.nookWindow?2.7*2.2:.85*1.25+2.2,0,0],[],1132,579,1082,578,90,'Test a short route up from the laundry to a hall-side cabinet. Keep seating clear of the jet.'),
  room('living','Living room','ground',49,2.67,55,0,[0,c.east?eastGlass(208):2.45*2.15,c.east?10.25*2.59:5.03*1.7,1.08*2.2],[],1014,773,1011,682,0,'Spread supply along the hall lintel. Test two outlets for throw and keep the fireplace wall clear.'),
  room('hall','Hall, stairs & WC','ground',27.1,2.67,14,0,[0,0,0,.83*1.05],[],963,576,895,520,90,'Riser candidate near the WC. Keep the open stair and return path clear.'),
  room('entry','Entrance link','ground',21.3,2.67,47,31,[6,0,2*2.3,0],[],598,611,557,631,180,'Check the entry closet and a buried connection between separate basements. Avoid glazing.'),
  room('yoga','Yoga & stairs','ground',19,2.67,22,0,[0,2.7*2.3,0,1.15*2.2],[],252,865,214,821,0,'Stair partition, above the guest plant room. Check clearance to the reformer.',0,true),
  room('spa','Wellness lounge','ground',38.9,2.67,50,0,[0,2.8*2.3,0,1.25*1.15+1.2*2.2],[],204,1104,199,1001,0,'Condition the lounge only. Isolate the sauna and design dedicated moisture extraction.',0,true),
  room('study','Guest study','upper',27.9,2.48,27,47,[2*2.15,0,0,0],lights(-12,-2,0,true),304,666,364,709,-85,'East desk side. Keep the split frame and braces untouched pending structural review.',0,true),
  room('landing','Guest kitchenette','upper',12.1,2.55,10,32,[0,0,0,0],lights(-2,2,0,true),285,848,336,870,-85,'Investigate the dry gallery side above the guest stair. Keep clear of cooking equipment.',0,true),
  room('guest','Guest bedroom','upper',24.9,2.45,24,45,[0,0,2.4*2.25,0],lights(4,12,0,true),279,1110,c.guestSuite?312:320,1092,-85,c.guestSuite?'Use the proposed east wardrobe run, clear of the shower door.':'Test a shallow east cabinet and check settlement cracks before fixing anything.',2,true),
  room('guestBath','Guest shower','upper',5.3,2.3,4,12,[0,0,0,0],lights(2,4,0,true),229,990,255,1021,-85,'Use dry-side access and extract humid air independently.',0,true,true),
  room('hobby','Hobby room','basement',50.4,2.18,48,0,[0,1,1,1],[],1030,767,1042,707,0,'Low perimeter cabinet. Check below-grade drainage and headroom.'),
  room('laundry','Laundry','basement',22.2,2.18,11,0,[0,1,0,0],[],1145,557,1140,501,0,'Leave the machines accessible. Inspect drain levels and the east riser.')
 ];
}
export type Zone=ReturnType<typeof zones>[number];
export const comfort=(hour:number,economy:boolean)=>{
 const ramp=hour<7?1:Math.max(0,Math.min(1,(hour-19)/3));
 return (75+(economy?5:0)-5*ramp-32)/1.8;
};
// Humidity ratio kg/kg dry air at the assumed site pressure of 94 kPa.
export function humidity(t:number,rh:number){
 const p=rh*.61094*Math.exp(17.625*t/(243.04+t));
 return .622*p/(94-p);
}
const rad=Math.PI/180;
export function weather(day:number,hour:number,temp:number,water:number,beam?:number,diffuse?:number,dst=1){
 const pos=solarPosition(new Date(Date.UTC(2026,0,day,hour-1-dst,30)));
 const el=pos.elevation*rad,s=Math.max(0,Math.sin(el));
 const direct=beam===undefined?850*s**.22:Math.min(950,beam/Math.max(s,.08));
 const sky=diffuse??120*s;
 function plane(bearing:number,tilt:number){
  const t=tilt*rad;
  const incidence=Math.max(0,s*Math.cos(t)+Math.cos(el)*Math.sin(t)*Math.cos((pos.azimuth-bearing)*rad));
  return (s>0?direct*incidence:0)+sky*(1+Math.cos(t))/2+.2*(direct*s+sky)*(1-Math.cos(t))/2;
 }
 const surfaces=(north:number)=>[0,90,180,270].map(a=>plane(a+north,90)).concat(plane(90+north,36),plane(270+north,36));
 return {hour,temp,water,main:surfaces(SUN_SITE.planNorthBearing),guest:surfaces(SUN_SITE.planNorthBearing+5.3),roof:plane(0,0)};
}
type Weather=ReturnType<typeof weather>;
// Seven repeated hot days, peak at 16:00 local. Run the sequence twice for warm-up.
export const designWeek=Array.from({length:168},(_,i)=>weather(199+Math.floor(i/24),i%24,29+7*Math.cos((i%24-16)*Math.PI/12),humidity(18,1)));
function coefficients(z:Zone,leaky:boolean){
 const air=z.volume*(leaky?.8:.5)*1.12/3600;
 const opaque=Math.max(0,z.wall-z.windows.reduce((a,b)=>a+b,0));
 const roof=Math.max(0,z.roof-z.horizontal-z.skylights*.924);
 const fabric=(z.floor==='basement'?0:opaque*(leaky?.5:.3))+roof*(leaky?.35:.22)+z.glazing*(leaky?1.9:1.4);
 return {air,outside:fabric*1.1+air*1006,ground:z.ground*(leaky?.5:.35),roof};
}
export const winterTarget=(z:Zone)=>z.wet?24:z.floor==='basement'?18:21;
export function heatLoss(z:Zone,outdoor:number,leaky:boolean){
 const k=coefficients(z,leaky),target=winterTarget(z);
 return k.outside*(target-outdoor)+k.ground*(target-10)+(z.id==='study'?z.area*.4*(target-5):0);
}
// Hourly backward Euler, implicit air / fabric coupling. Coefficients W/K,
// capacities Wh/K. Float between thermostats, no free night temperature reset.
export function calculate(z:Zone,sequence:Weather[],economy:boolean,shade:boolean,leaky:boolean,offsetF=0,annual=false){
 const k=coefficients(z,leaky),h=6*z.area,cm=35*z.area,ca=1.5*z.area;
 const linked=h*cm/(cm+h),garage=z.id==='study'?.4*z.area:0;
 let mass=23,air=23,water=humidity(23,.55);
 const infiltration=k.air*3600,airMass=1.12*z.volume;
 // A two-pipe heat pump cannot simultaneously heat and cool separate zones.
 // Change over by daily mean in the reference year. The stress week is cooling only.
 let winter=false;
 return sequence.map((w,index)=>{
  if(annual&&index%24===0)winter=sequence.slice(index,index+24).reduce((s,v)=>s+v.temp,0)/24<15;
  const {hour:t,temp}=w,night=t>=22||t<7;
  const flux=z.wing?w.guest:w.main;
  const incident=z.windows.reduce((sum,a,i)=>sum+a*flux[i],0)+z.sky.reduce((sum,s)=>sum+.924*flux[s.side>0?4:5],0)+z.horizontal*w.roof;
  const solar=incident*.55*.78*(shade&&temp>20?.32:.85);
  const people=night?z.beds:({living:2,kitchen:1,study:1,garden:1,dining:1,yoga:1} as Record<string,number>)[z.id]??0;
  const internal=(night?1:3)*z.area+people*75+(z.id==='kitchen'&&[12,18,19].includes(t)?1000:0);
  const stored=.65*solar+.4*internal+.025*w.roof*k.roof*(leaky?.35:.22);
  const source=(cm*mass+stored)/(cm+h);
  const conductance=ca+k.outside+k.ground+linked+garage;
  const free=(ca*air+k.outside*temp+k.ground*10+garage*Math.max(5,temp)+h*source+.35*solar+.6*internal)/conductance;
  const minimum=winter?winterTarget(z):-Infinity;
  const limit=winter?Infinity:comfort(t,economy)+offsetF/1.8;
  const sensible=Math.max(0,free-limit)*conductance;
  const heating=Math.max(0,minimum-free)*conductance;
  air=Math.min(limit,Math.max(free,minimum));
  mass=source+h*air/(cm+h);
  const mixed=(water*airMass+w.water*infiltration+people*55*3600/2450000)/(airMass+infiltration);
  water=winter?mixed:Math.min(mixed,humidity(air,.55));
  const latent=(mixed-water)*(airMass+infiltration)*2450000/3600;
  return {hour:t,solar,internal,air,heating,sensible,latent,total:sensible+latent};
 });
}
export type Reading=ReturnType<typeof calculate>[number];
export function study(c:Changes,economy=false,shade=true,leaky=false,offsets:Record<string,number>={}){
 const hours=designWeek.map(()=>0);
 const rooms=zones(c).map(z=>{
  const hoursZ=calculate(z,designWeek.concat(designWeek),economy,shade,leaky,offsets[z.id]).slice(168);
  hoursZ.forEach((r,i)=>hours[i]+=r.total);
  return {...z,heat:heatLoss(z,-14,leaky),hours:hoursZ,peak:Math.max(...hoursZ.map(h=>h.total))};
 });
 const peak=Math.max(...hours),peakAt=hours.indexOf(peak);
 return {rooms,leaky,hours,peak,peakAt,day:Math.max(...hours.filter((_,i)=>i%24>=7&&i%24<22)),heat:rooms.reduce((s,r)=>s+r.heat,0),night:Math.max(...hours.filter((_,i)=>i%24<7||i%24>=22))};
}
export type Study=ReturnType<typeof study>;
export type ZoneResult=Study['rooms'][number];

// Cost inputs in thousands of gross euros. Provisional scope allowances,
// separate by plant, distribution and builder's work. No subsidy assumed.
export const systems=[
 {id:'air',name:'Air to water',source:'air',delivery:'coil',cost:[32,55,20,40],spf:3.3,seer:3.8,
  idea:'One reversible outdoor heat pump, separate hot water cylinder and insulated water loop. Reuse proven heating emitters. Concealed coils cool and dry each zone.',
  risk:'Allow a screened air path and test sound at neighboring windows. Verify winter capacity during defrost and summer minimum output with one bedroom calling.'},
 {id:'ground',name:'Ground source',source:'ground',delivery:'coil',cost:[36,58,22,44],spf:4.3,seer:5,
  idea:'One indoor brine heat pump with boreholes. The same hidden coils provide active cooling. Use passive exchange only while ground temperature permits.',
  risk:'Check the Bavarian geological atlas, water authority, drilling access, groundwater and bore spacing. Model seasonal recharge and require active drying during humid weather.'},
 {id:'hybrid',name:'Ground + radiant',source:'ground',delivery:'radiant',cost:[36,58,36,68],spf:4.3,seer:5.5,
  idea:'Mix warmer water for selected plaster surfaces. Concealed coils take humidity and remaining peaks. Test the existing wall heating before reuse.',
  risk:'Separate dew-point controls and insulation are essential. Disable cold surfaces on sensor failure or open doors. Retain full coil backup if wall output is uncertain.'},
 {id:'airHybrid',name:'Air + radiant',source:'air',delivery:'radiant',cost:[32,55,34,64],spf:3.3,seer:4.1,
  idea:'An air-source heat pump feeds two temperature circuits. Quiet surfaces carry part of the load beside smaller airflow paths.',
  risk:'Requires both outdoor sound control and surface condensation protection. Check usable wall area after the glazing changes.'},
 {id:'split',name:'Hidden splits',source:'split',delivery:'dx',cost:[15,28,14,32],spf:0,seer:4,
  idea:'Two concealed refrigerant systems, one per wing. Keep gas for winter and hot water in this retrofit benchmark. Short ducts and drains still need space.',
  risk:'Check refrigerant charge limits for the smallest occupied room, pipe lengths and two outdoor positions. This scheme retains gas.'},
 {id:'duct',name:'Central air',source:'air',delivery:'duct',cost:[32,55,58,100],spf:3.3,seer:3.3,
  idea:'One reversible water plant supplies two air handlers. Dedicated supply and return trunks with room dampers replace bedroom fans. Retain water heating emitters.',
  risk:'Find two continuous air paths per wing. Check fire separations, cross-talk, balancing and access. The low basement and exposed rafters make this the highest spatial risk.'}
] as const;
export type System=typeof systems[number];
export const groundSystems=systems.filter(s=>s.source==='ground');

// Net heat available to the rooms at each test condition, independent of
// summer capacity. Keep the ground field and cost case at the full load.
export function winterReserve(st:Study,outputKW:number){
 const cold=st.rooms.reduce((sum,z)=>sum+heatLoss(z,-18,st.leaky),0);
 return {design:Math.max(0,st.heat-outputKW*1000),cold:Math.max(0,cold-outputKW*1000)};
}

// The pump leads. Only the coincident shortfall calls for another source.
// Count hours of demand, not boiler runtime or burner starts.
export function backupDuty(loadKW:number[],outputKW:number){
 let hours=0,kWh=0,peak=0;
 for(const load of loadKW){
  const gap=load-outputKW;
  if(gap>0){hours++;kWh+=gap;peak=Math.max(peak,gap);}
 }
 return {hours,kWh,peak};
}
// Nominal surface test at 55% RH. Assume an 18 °C minimum surface and
// a 2 K condensation margin. A real controller must use measured dew point.
export function terminal(z:Zone,h:Reading,s:System){
 const x=Math.log(.55)+17.625*h.air/(243.04+h.air);
 const dew=243.04*x/(17.625-x);
 const watts=s.delivery==='radiant'&&!z.wet&&z.id!=='winter'?Math.min(h.sensible,z.area*.5*7*Math.max(0,h.air-Math.max(18,dew+2))):0;
 // Size both the sensible air path and the moisture path. A coil supplying
 // 2 g/kg drier air may require separate dehumidification or neutral reheat.
 const dry=h.latent*3600/(1.12*2450000*.002);
 const flow=Math.max(dry,(h.sensible-watts)*3600/(1.12*1006*9));
 return {watts,flow,free:flow/3600/1.5}; // m³/h and m² minimum free return at 1.5 m/s
}
export function plant(st:Study,s:System){
 const [a,b,c,d]=s.cost;
 const ground=s.source==='ground',duct=s.delivery==='duct';
 const cool=st.peak/1000,heat=st.heat/1000;
 const source=heat*(1-1/4); // kW extracted at illustrative design COP 4
 const depths=ground?[source*1000/55,source*1000/35]:[0,0];
 // One extra concealed air path for each 450 m³/h beyond the first.
 const terminals=st.rooms.filter(z=>!z.wet).reduce((n,z)=>n+Math.max(1,Math.ceil(Math.max(...z.hours.map(h=>terminal(z,h,s).flow))/450)),0);
 const air=Math.max(...st.hours.map((_,i)=>st.rooms.reduce((sum,z)=>sum+terminal(z,z.hours[i],s).flow,0)));
 const budget=(high:boolean)=>{
  const unit=duct?(high?1.5:.7):s.delivery==='dx'?(high?4:2):(high?5:2.5);
  const bore=depths[+high]*(high?.13:.08);
  return Math.round(((high?b+d:a+c)+terminals*unit+bore)*(high?1.3:1.15));
 };
 return {cool,heat,air,depths,terminals,low:budget(false),high:budget(true),flow:cool/1.163/5};
}
