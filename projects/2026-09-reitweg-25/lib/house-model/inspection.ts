import {roofSkylights} from './solar-layout';
import {type Level,GUEST_ROOF,planPoint,sitePoint,guestRoofFrame as g,GUEST_FRAME,UPPER_PLAN_X_OFFSET,BASEMENT_PLAN_X_OFFSET} from './site-data';

export const priorities=['Critical','Urgent','Minor'] as const;
export type XYZ=[number,number,number];
export type Finding={
 title:string;note:string;severity:typeof priorities[number];room:string;level:Level;
 page:number;scope:'Approx. area'|'Component'|'Representative';
 point:XYZ;eye:XYZ;photos:number[];
};

export const filterFindings=(items:Finding[],severity:string,room:string)=>
 items.filter(f=>(!severity||f.severity===severity)&&(!room||f.room===room));
export const stepFinding=(items:Finding[],current:Finding,delta:number)=>
 items[(items.indexOf(current)+delta+items.length)%items.length];

// 9 Dec 2026 inspection. Use printed pages, excluding the executive summary.
// The two photos per page start on p. 2 after the entrance photo (index 0).
// Priority follows the summary, grouping lesser settlement cracks with minor items.
// Coordinates in metres. Component identifies a fixture, approximate pins infer a
// location from the photo sequence, representative pins stand for a wider area.
export const photoUrl=(id:number)=>`/assets/inspection/${id}.jpg`;
const plan=(x:number,z:number,y:number,shift=0):XYZ=>{const [a,b]=planPoint(x,z);return [a+shift,y,b]};
const up=(x:number,z:number,y:number)=>plan(x,z,y,UPPER_PLAN_X_OFFSET);
const c=Math.cos(g.rotation),s=Math.sin(g.rotation);
const wing=(x:number,y:number,z:number):XYZ=>[g.center[0]+x*c+z*s,y,g.center[1]-x*s+z*c];
const [px,,pz]=up(GUEST_FRAME.posts[1][0],GUEST_FRAME.posts[1][1],0),beamZ=(px-g.center[0])*s+(pz-g.center[1])*c;
const half=g.width/2+GUEST_ROOF.overhang,rise=GUEST_ROOF.ridge-GUEST_ROOF.eave;
const beamY=GUEST_ROOF.ridge-rise*GUEST_FRAME.offset/half-.045-.28-.19-.02;
const skylight=roofSkylights('guest')[2];
const [poolX,poolZ]=sitePoint(916,815);
export const findings:Finding[]=[];
const M='Minor',U='Urgent',C='Critical',area='Approx. area',part='Component',broad='Representative';
let level:Level='upper';
function add(room:string,severity:Finding['severity'],ids:number|number[],title:string,note:string,point:XYZ,eye:XYZ,scope:Finding['scope']=area){
 const photos=[ids].flat(),page=Math.floor((photos[0]+3)/2);
 findings.push({room,level,severity,title,note,page,scope,point,eye,photos});
}
const bath='South bathroom',kid='Children’s bedroom 2';
add('South bedroom',M,6,'Rafter junctions','Minor settlement cracks where the timber meets the ceiling lining.',[3,5.33,6.97],[1.4,4.59,8.18]);
add(bath,U,9,'Sagging French door','The bathroom door needs adjustment.',[-2.35,4.08,9.58],[-2.1,4.64,7.26],part);
add(bath,M,10,'Window junctions','Settlement cracks on both sides of the window opening.',[-2.81,4.35,9.48],[-2.1,4.6,7.45]);
add(bath,M,11,'Rafter junctions','Settlement cracks where the rafters meet the lining.',[-3.2,5.14,7.4],[-1.75,4.52,8.22]);
add(bath,M,12,'Hairline ceiling crack','The surveyor measured a 0.1 mm settlement crack in the lining.',[-2.8,5.51,8.2],[-1.55,4.58,7.36]);
add(bath,M,15,'Wall-hung WC','Small crack at the toilet mounting.',up(930,697,3.51),up(960,704,4.25),part);
add(bath,M,[17,18],'Shower fittings','Light limescale on the shower head and mixer.',up(1007,688,5.19),up(996,724,4.69),part);
add('Gallery WC',M,22,'Wall and ceiling joint','Several settlement cracks above the vanity where the lining meets the wall.',up(1183,424,4.93),up(1190,463,4.47));
add(kid,M,24,'Ceiling lining','Settlement cracks of 0.1–0.3 mm throughout the room.',[3.2,5.2,-8.58],up(1150,312,4.72),broad);
add(kid,U,25,'Sagging French door','This door sags. Adjust windows and French doors throughout the main house.',[2.21,4.15,-9.58],up(1150,312,4.72),part);
add('Children’s bedroom 1',U,31,'French door alignment','The door needs adjustment.',[-2.27,4.15,-9.58],up(996,312,4.72),part);
level='ground';
add('Kitchen',M,37,'Loose skirting tile','A tile is loose along the base of the wall by a timber jamb.',plan(984,431,.23),plan(956,419,1.18));
add('Garden bedroom',C,41,'Moisture at the window','Moisture was detected at the base of the reveal. The cause still needs investigation.',[5.83,.23,-7.7],[4.5,1.44,-6.1]);
add('Hallway',M,50,'Missing thermostat','The hallway room thermostat is missing.',plan(872,602,1.38),plan(852,636,1.6));
add('Living room',U,55,'Terrace door stuck','The door would not open during the visit. Repairs were underway. Confirm it opens now.',[-5.96,1.28,5.81],[-3.44,1.55,6.25]);
level='basement';
add('Light wells',U,59,'Leaves blocking drainage','Clear leaves from the basement light wells urgently to restore drainage.',[-6.48,.025,-.07],[-8.7,2.4,-1.12],broad);
add('Boiler room',U,68,'Floor drain','The heating room floor drain needs cleaning.',plan(924,270,-2.29,BASEMENT_PLAN_X_OFFSET),plan(946,308,-.74,BASEMENT_PLAN_X_OFFSET));
level='upper';
add('Guest study',C,[73,74],'Severely cracked beam','The surveyor recommends a structural engineer inspect the split timber crossbeam.',wing(-.81,beamY,beamZ),up(318,755,4.75));
add('Guest study',U,75,'Window and door alignment','Adjust all windows and French doors throughout the guest house.',wing(0,4.16,-9.4),wing(-.4,4.65,-6.54),broad);
add('Guest kitchenette',C,76,'Kitchen approval','The summary flags a kitchen absent from the guest house permit. Verify approval. The photo documents the installation.',up(342,878,4.02),up(292,927,4.75),part);
add('Guest bedroom',C,78,'Heavy settlement cracks','Pronounced cracking in the ceiling area above the bedroom window.',wing(-.64,5.81,8.99),wing(.26,4.64,6.42));
add('Guest shower room',U,80,'Skylight stuck','The roof window above the bathroom shelf could not be opened.',wing(-half*skylight.fraction,GUEST_ROOF.ridge-rise*skylight.fraction,skylight.z),wing(-1.58,4.25,3.24),part);
level='ground';
add('Guest fitness room',M,83,'Settlement cracks','Minor cracks occur throughout the guest house. This pin shows one example area.',plan(215,781,1.45),plan(214,848,1.65),broad);
level='exterior';
const paint='Sand and repaint the timber cladding.',urgent='The timber cladding urgently needs sanding and repainting.';
add('South façade',U,99,'Weathered cladding',urgent,[-3.9,3,9.72],[-5.2,3.4,17.15],broad);
add('Outdoor pool',U,100,'Pool liner renewal','Waterproofing was reportedly being renewed. Confirm the scope and completion.',[poolX,.01,poolZ-1.95],[poolX-6,3.3,poolZ+3],broad);
add('East façade',U,101,'Weathered cladding',paint,[6.11,1.9,-4],[13.8,3.16,-6],broad);
add('East façade',U,102,'Sagging gutter','Inspect the sagging sections along the eaves.',[6.55,2.87,4],[12.1,2.4,4.4]);
add('North façade',U,103,'Weathered cladding',urgent,[-3,2.72,-9.72],[-2,3.9,-16.55],broad);
add('Guest south façade',U,104,'Weathered cladding',paint,wing(-2.3,3.4,9.32),wing(-3.72,3.6,16.1),broad);
add('West façade',U,105,'Weathered cladding',urgent,[-6.11,1.83,-2.5],[-11.45,2.02,-4.5],broad);
