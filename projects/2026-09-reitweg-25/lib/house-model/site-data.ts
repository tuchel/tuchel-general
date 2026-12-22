import type {StandKind,TreeKind} from './foliage';
/** Source tracing in the 1888px-wide presentation of the exposé spreads.
 * Ground plan is calibrated to its labelled ~12 m main-house width.
 * Plot tracing uses the same house width as a registration anchor.
 * Heights, terrain and vegetation are interpretations, not a survey.
 */
export type Point = [number, number];
export const GARAGE_DOOR=[1.03,2.04] as const;
export const PLAN_SCALE = 12 / 434;
export const planPoint = (x:number,z:number):Point => [(x-1012)*PLAN_SCALE,(z-529.5)*PLAN_SCALE];
// The upper spread is shifted 52 trace pixels east of the ground spread.
// Main stair and chimney axes provide the registration anchors.
export const UPPER_PLAN_X_OFFSET = -52 * PLAN_SCALE;
// The basement sheet is drawn 20 px east of the ground sheet (stair, light wells and footprint agree).
export const BASEMENT_PLAN_X_OFFSET = -20 * PLAN_SCALE;
// Guest roof eaves on the upper spread, registered to the ground plan.
// Includes the roof over the courtyard-side loggia.
export const guestRoofCorners:Point[] = [[160,535],[525,570],[466,1247],[92,1213]].map(([x,z])=>planPoint(x-52,z));
/** The guest roof's eave and ridge heights (m) and how far its slopes reach past the traced eave outline, each side. */
export const GUEST_ROOF={eave:2.94,ridge:6.75,overhang:.09};
/** The guest wing's exposed roof frame, in the roof's own frame (m, across the ridge): the purlin's distance west of the
 * ridge, and where the upper rooms' east wall and west knee wall stand (x; west is negative). Posts as marked on the upper
 * plan (trace pixels), with the point where the bedroom's north wall meets the purlin, and that wall's doorway edge. */
export const GUEST_FRAME={offset:1.2,east:1.45,west:-3.22,posts:[[299.5,567],[287.5,684.7],[272.4,832.7],[248,1079.8],[236,1199]],wall:[268,942],door:-.78};
export const guestRoofFrame = (()=>{
 const [nw,ne,se,sw]=guestRoofCorners;
 const north:Point=[(nw[0]+ne[0])/2,(nw[1]+ne[1])/2];
 const south:Point=[(sw[0]+se[0])/2,(sw[1]+se[1])/2];
 return {center:[(north[0]+south[0])/2,(north[1]+south[1])/2] as Point,
  width:(Math.hypot(ne[0]-nw[0],ne[1]-nw[1])+Math.hypot(se[0]-sw[0],se[1]-sw[1]))/2,
  length:Math.hypot(south[0]-north[0],south[1]-north[1]),
  rotation:Math.atan2(south[0]-north[0],south[1]-north[1])};
})();
export const sitePoint = (x:number,z:number):Point => [(x-874)*(12/181),(z-531.5)*(12/181)];
export const plotOutline:Point[] = [[441,220],[1717,417],[1599,1016],[199,849],[246,626],[346,610],[365,422],[336,399]].map(([x,z])=>sitePoint(x,z));
/** The lane past the plot's west side. Its axis is the line the roadside avenue, verges and lamps are set out from (a
 * straight line from the grounds plan). The asphalt, ROAD_WIDTH wide, does not run straight along it: its east edge
 * follows the plot's road line 0.3 m out, past the hedges and across the walled notch's mouth (owner's photos, Dec 2026:
 * a thin verge between the asphalt and the hedges, the notch's cobbles out to the asphalt), bending by under 10° at the
 * corners. Beyond the plot it follows the lane as mapped (MAPPED_LANE). */
export const ROAD_WIDTH=4;
/** How far each way (m) the model's own level ground reaches before the country's begins (open-country.ts). */
export const COUNTRY_EDGE=165;
const roadA=sitePoint(392,203),roadB=sitePoint(155,845),roadLength=Math.hypot(roadB[0]-roadA[0],roadB[1]-roadA[1]);
export const ROAD_AXIS:Point=[(roadB[0]-roadA[0])/roadLength,(roadB[1]-roadA[1])/roadLength];
/** Across the axis, toward the plot. */
export const ROAD_NORMAL:Point=[ROAD_AXIS[1],-ROAD_AXIS[0]];
export const ROAD_CENTER:Point=[(roadA[0]+roadB[0])/2,(roadA[1]+roadB[1])/2];
/** The lane's centre line beyond the plot, north then south, from OpenStreetMap (by way of Overture Maps, release
 * 2026-12-16), in the model's frame by the turn and shift that place the neighbors' buildings (neighbors.json, `fit`). It
 * lies within 1 m of the photographs' road line at the plot's south-west corner; at the north-west corner, 3 m west. */
export const MAPPED_LANE:{north:Point[];south:Point[]}={north:[[-18.9,-178.4],[-16.6,-130.2],[-9.3,-74.1],[-14.7,-53]],south:[[-48.05,46],[-48.9,64.3],[-44.8,149.1],[-38.3,199.6]]};
const onRoad=([x,z]:Point):[number,number]=>{const dx=x-ROAD_CENTER[0],dz=z-ROAD_CENTER[1];return [dx*ROAD_AXIS[0]+dz*ROAD_AXIS[1],dx*ROAD_NORMAL[0]+dz*ROAD_NORMAL[1]];};
const plotBends=([[441,220],[336,399],[246,626],[199,849]] as const).map(([x,z]):[number,number]=>{const [along,across]=onRoad(sitePoint(x,z));return [along,across-.3-ROAD_WIDTH/2];});
const roadBends=[...MAPPED_LANE.north.map(onRoad),...plotBends,...MAPPED_LANE.south.map(onRoad)];
/** The plot's stretch of the lane, in metres along the axis: its north-west and south-west corners. */
export const PLOT_ROAD=[plotBends[0][0],plotBends[3][0]] as const;
const bentOffset=(along:number)=>{
 for(let i=1;i<roadBends.length;i++)if(along<=roadBends[i][0]||i===roadBends.length-1){const [a0,o0]=roadBends[i-1],[a1,o1]=roadBends[i];return o0+(o1-o0)*Math.min(1,Math.max(0,(along-a0)/(a1-a0)));}
 return 0;};
/** The asphalt's centre line: its offset across the axis (toward the plot) at `along` metres along the axis. Beyond the
 * plot its bends are rounded over up to 24 m. */
export const roadOffset=(along:number)=>{
 const reach=Math.min(12,Math.max(0,PLOT_ROAD[0]-along,along-PLOT_ROAD[1]));if(!reach)return bentOffset(along);
 let sum=0;for(let i=-6;i<=6;i++)sum+=bentOffset(along+reach*i/6);return sum/13;};
/** How far the lane has swung from the axis since it left the plot: what stands along it beyond the plot moves with it. */
export const laneSwing=(along:number)=>roadOffset(along)-roadOffset(Math.min(PLOT_ROAD[1],Math.max(PLOT_ROAD[0],along)));
/** Beyond the plot the lane runs at up to 25° to the axis: what a metre square to the lane measures along the axis's normal. */
const slant=(along:number)=>along<PLOT_ROAD[0]||along>PLOT_ROAD[1]?Math.hypot(1,(roadOffset(along+3)-roadOffset(along-3))/6):1;
/** How far a point lies from the asphalt's centre line (m). */
export const fromLane=(p:Point)=>{const [along,across]=onRoad(p);return Math.abs(across-roadOffset(along))/slant(along);};
/** A point `across` metres from the asphalt's centre line (toward the plot), `along` metres along the axis. */
export const streetPoint=(along:number,across=0):Point=>{const n=roadOffset(along)+across*slant(along);
 return [ROAD_CENTER[0]+ROAD_AXIS[0]*along+ROAD_NORMAL[0]*n,ROAD_CENTER[1]+ROAD_AXIS[1]*along+ROAD_NORMAL[1]*n];};
/** The north boundary hedge stands taller from the arrival wall to the main house's north gable (owner photographs and
 * aerial photograph): its height (m) as far east as x = until (world m), the gable's west end. */
export const TALL_HEDGE={until:-6.1,height:3.2};
/** The north hedge's height (m) from there to the north-east corner: 1.75–2.05 m in the owner's photographs from the
 * north-west corner (against the fence at the north-east corner), the east meadow and the east terrace (cameras fitted to
 * the main house), against the neighbors' buildings behind it. */
export const NORTH_HEDGE=1.9;
/** The neighbors' boundaries where photographs show them; nothing stands where none does. Along the lane, in metres from
 * the plot's corner (from the owner's photographs down the lane both ways, sized on No. 27's surveyed buildings, a 1.8 m
 * hedge and the camera's height, to about 2 m). `across`: from the asphalt's centre line.
 * No. 27, south of the plot: the hedge goes on from ours, taller, behind a wire fence, to the drive; beyond the drive
 * another, taller still. No. 21, north of it: shrubs, then a wire fence in front of them as far as the bend. */
export const NEIGHBOR_LANE={across:3.1,
 south:{hedges:[{from:.5,to:9.6,height:2.45,width:1.2},{from:16,to:24.5,height:3.4,width:1.6}],fence:[.5,9.6]},
 north:{shrubs:[1.5,17],fence:[17,37]}} as const;
/** No. 27's shrubs behind the plot's south-east corner: [x, z, crown radius, height]. The photographs from the east roof
 * window and from the meadow show the row start just left of the corner and rise over the hedge to the right; that it
 * follows the lot's east edge (OpenStreetMap's edge of the built-up land) is inferred. */
export const CORNER_SHRUBS:[number,number,number,number][]=[[52.4,34.4,1.9,2.6],[49.6,36.3,2.1,3],[49.3,40.2,1.8,2.6],[48,43.6,2.2,3.3]];
/** Trees traced from the owner's aerial photograph (north up, calibrated on the house and the neighbours' surveyed
 * buildings to about 2 m): [x, z, height, crown radius, kind], world metres. Heights from the owner's photographs: from
 * the east roof window the canopy's skyline caps each tree in view (camera fitted to the neighbours' buildings, the roof
 * verge and the north hedge to 8 px). Kinds as photographed: broadleaves grown in a wood, a silver birch, spruces.
 * North of the boundary: a spruce in No. 21's garden behind the main house's north gable, and the wood round and behind
 * Nos. 21 and 23, two of its trees set 3 m west of their crowns' middles so that their trunks stand beside the lane; the silver birch behind No. 23's west end, under the wood's canopy from above, is placed from the roof
 * window photograph (its bearing and height, at the house it stands behind). */
export const NORTH_TREES:[number,number,number,number,StandKind][]=[
 [-3,-31,26,3,'spruce'],[18.5,-52,18,4.5,'woodland'],[20.5,-66.5,23.5,6.5,'woodland'],[7.5,-76,23,7.5,'woodland'],[-4.5,-78,26,8,'woodland'],
 [-19.8,-52.2,24,6.5,'woodland'],[-25.8,-39.4,22,6,'woodland'],[27.5,-65.5,23.5,6,'woodland'],[52.5,-72,24.5,8.5,'woodland'],[67,-57.5,26,9.5,'woodland'],[63.5,-40.5,23.5,7.5,'woodland'],
 [28,-50.5,18.5,6,'birch'],
];
/** East of the garden: a dense wood beyond the north-east corner that ends about halfway down the east hedge, with a
 * silver birch at its foot; a large broadleaf and a few small spruces in the pasture; a clump beyond the south-east
 * corner. */
export const EAST_TREES:[number,number,number,number,StandKind][]=[
 [55.5,-30,20.5,7.5,'woodland'],[68,-33,23.5,8.5,'woodland'],[79.5,-37.5,22,7.5,'woodland'],[61.5,-16,20,8,'woodland'],[75.5,-17,23,8.5,'woodland'],[85,-25,21,6,'woodland'],
 [69,-2.5,19,6.5,'woodland'],[59,1.5,19,5.5,'birch'],[54.5,7,14,3.5,'woodland'],[74,6,18,5.5,'woodland'],
 [102,-17.5,25,10.5,'woodland'],[125,-16.5,20,7.5,'woodland'],[101.5,-58.5,10,3,'spruce'],[116,-52,10,3,'spruce'],[108.5,-36.5,11,3.5,'woodland'],
 [49.5,51.5,14,7.5,'woodland'],[53,66,16,8.5,'woodland'],[48.5,84.5,13,6,'woodland'],
];
/** Two trees in the east meadow (aerial photograph), in site-plan units as treePositions: [x, z, radius, height,
 * kind]. The northern one stands beside the mown path, its crown over it. The southern one is a bushy pine about 4 m tall, needled nearly to the grass, beside a boulder and a timber deck
 * (the owner's photograph from the meadow's north end). */
export const MEADOW_TREES:[number,number,number,number,TreeKind?][]=[[1450,625,2.9,5.6],[1497,794,1.6,4.1,'mugo']];
/** Garden trees from the grounds plan, in site-plan units: [x, z, crown radius, height?, kind?, tint?, lean?]. Round the
 * main house they stand where the owner's photographs and the aerial photograph put them (cameras fitted to the house,
 * crossed bearings from two photographs, to about 1 m), as tall as photographed: a cherry about 1.8 m off the north
 * gable, its crown grown away from the wall; a pine north of the link; a Japanese dogwood in front of the north hedge,
 * two hawthorns by the north-east corner, a broad mugo pine in the east lawn and a Japanese maple over the south-east
 * corner, clear of its roof; a maple about 9 m tall on the lawn beside the courtyard, forking low; and beside the entrance
 * walk, north of it, the Japanese-style pine with ivy up its trunk (photographs along the walk, summer to snow). */
export const treePositions:readonly (readonly [number,number,number,number?,TreeKind?,(readonly [number,number,number])?,(readonly [number,number])?])[] = [
 [473,294,2.8],[480,363,2.3],[421,426,2],[524,458,1.9,5.5,'pine'],[613,329,2.8],[619,442,2.6],[843.8,358,1.6,7.5,'broadleaf',undefined,[0,-1.3]],[708,500,2.2,7.8,'pine'],
 [1052,341.5,2.2,4.5],[1000.5,390,1.5,4,'hawthorn'],[1050.5,420,2.1,4,'hawthorn'],[1020,578,2],[1192.5,628,2.25,2.5,'mugo'],[969,723,3,8],[667,713,3.7,9,'maple'],
 [690,858,2.7],[747,881,2],[793,895,2],[841,904,1.8],[931,918,1.4],[967,905,1.5],[992,929,1.4],[1045,934,1.4],
 [579,878,1.7],[357,846,1.4],[308,839,1.3],[256,833,1.3],[246,690,3.9]
];
/** Garden trees from the grounds plan that the owner's photographs do not show, in site-plan units: left out of the model.
 * Their entries stay in treePositions so that every other tree keeps its own build. North of the pedestrian gate the
 * photographs show rounded shrubs rather than the plan's tree (ENTRANCE_SHRUBS, entrance-garden.ts). */
export const UNSEEN_TREES:[number,number][]=[[421,426]];
export const viewpoints = {
 /** The opening view: over the entrance court to the lot, Lake Starnberg and the Alps, clear of the avenue's trees. */
 alps:{label:'Toward the Alps',position:[-35,34,-52],target:[-4,11.5,9],span:77,reach:72,fov:45},
 courtyard:{label:'From above',position:[24,25,44],target:[-10,1,9],span:36},
 east:{label:'East garden',position:[48,20,21],target:[-1,2,1],span:41},
 arrival:{label:'Arrival',position:[-47,24,-35],target:[-14,1,0],span:48},
 estate:{label:'Whole lot',position:[65,62,89],target:[8,0,8],span:115},
 garden:{label:'By the garden',position:[24,4.5,15],target:[0,2.5,0],span:19},
 poolside:{label:'By the pool',position:[-5,4,25],target:[-17,2,10],span:22},
 top:{label:'Plan view',position:[-5,85,6.01],target:[-5,0,6],span:45},
 // Low over the far verge of the road, between two avenue trees, the arrival wall in front; `reach` keeps narrow screens
 // this close, clear of the trees beyond.
 wall:{label:'Arrival wall',position:[-45,2.8,2.5],target:[-34.4,1.2,-1],span:8,reach:16},
 // From the south, over the neighbour's garden and clear of the avenue's crowns: the bin room and the garage's south gable,
 // the path and the lawn with its cherries, the drive and the gates beyond.
 garage:{label:'Front garage',position:[-37,18.4,35.6],target:[-37,1.2,13.5],span:17.5,reach:30},
 // From high over the forecourt to the west: the guest roof's west slope and its row of roof windows end to end.
 guestRoof:{label:'Guest wing roof',position:[-44,19,13],target:[-23.5,3.8,9.6],span:21,reach:34},
 // From the south lawn, the main house's south gable square on: the master bathroom west of the chimney, the master
 // bedroom east of it.
 masterGable:{label:'Master suite gable',position:[3,6.5,28],target:[0,4.2,9.6],span:15,reach:24}
} as const;
export type Viewpoint = keyof typeof viewpoints;
export type Level = 'exterior'|'ground'|'upper'|'basement';
export type Region = 'main'|'guest'|'courtyard'|'pool'|'kitchen'|'grounds';
export const regions:Record<Region,{title:string;detail:string;source:string;renovation?:string}>= {
 main:{title:'The main house',detail:'Kitchen, bedroom, bath, dining and family room below a long pitched roof. Explore the ground floor, upper floor or basement.',source:'ground-floor.png',renovation:'east'},
 guest:{title:'The guest & wellness wing',detail:'The angled second wing holds the garage, wellness rooms and upstairs guest spaces. Its connection to the main house encloses the courtyard.',source:'ground-floor.png'},
 courtyard:{title:'The sheltered courtyard',detail:'Two covered bays form the courtyard edge, with the existing outdoor fireplace in the west wing and the pool beyond.',source:'grounds.png',renovation:'courtyard'},
 pool:{title:'The pool',detail:'The exposé labels the pool approximately 16 × 4 m. Its position follows the aerial photograph and the owner’s pool-side photograph.',source:'ground-floor.png'},
 kitchen:{title:'Kitchen & west terrace',detail:'The existing kitchen and terrace sit northwest of the entrance connection. The renovation brief develops the confirmed west-and-north extension.',source:'ground-floor.png',renovation:'kitchen'},
 grounds:{title:'The whole property',detail:'The lot boundary, drive, fountain and principal planting positions are traced from the exposé overview. The model uses level ground; surveyed contours and exact tree heights are unavailable.',source:'grounds.png'}
};
export const sourceNotes = [
 'Footprints, room relationships and lot outline: traced from the exposé ground, upper, basement and grounds plans. The pool’s position: from the aerial photograph.',
 'Main-house plan calibration: approximately 12 × 19.3 m. Pool: approximately 16 × 4 m, using the dimensions printed in the exposé.',
 'The upper-floor spread is registered 52 trace pixels west to align its stair and chimney axes with the ground-floor spread. The guest roof outline includes the courtyard loggia.',
 'Photo checks: two separate timber garage doors; three lower guest-gable windows and the wide upper window; main chimney-gable windows; entrance glazing; staggered east roof windows. Frames and dimensions remain approximate.',
 'Existing roadside wall: cream render, dark plinth and coping, pedestrian gate, solid service doors and barred driveway gate. Gate positions follow the plan; heights are estimated from IMG_1625/1627.',
 'Interior photo review covers the 201 original library images. Furnishings are based on the photographed existing state, with room-by-room references available in each cutaway. Small loose items are simplified.',
 'Owner-confirmed corrections: mirrored north bedrooms, kitchen sliding door and terrace table, open dining/sitting-room connection, clear entrance walkway, shorter corridor storage, guest stair atrium and yoga-to-wellness door.',
 'Roof heights and joinery are approximate. The guest roof footprint follows the registered eave outline, including the covered loggia.',
 'Meadow islands, mown routes, sparse wildflowers and ornamental grass drifts are photo-led interpretations. Plant species and exact bed edges have not been surveyed.',
 'The detailed view uses the same geometry. Cladding, roof slates, oak, limestone, lawn, linen and plaster are generated tileable textures matched to the average colour of the owner’s photographs; Extreme uses photo-scanned textures from Poly Haven and ambientCG (CC0) instead, scaled to the same average colours, with scanned bark on the trees. Trees have modelled leaves on computers and leafy solid crowns on phones. It is not a measured or scanned reconstruction.',
 'Terrain is shown level. Trees are simplified, with indicative heights and canopies. The boundary is a plan tracing, not a cadastral survey.',
 'Renovations are independently switchable spatial concepts, using the selected portal briefs. The kitchen follows the confirmed A+B+C outline with one uniform plan registration. New roof form, supports, terrace extent and boundary height are illustrative and need an architect’s measured design. Cutaway walls are lowered to make rooms readable.'
];

/** The house photographs the public site carries: no others (build/published-assets.ts). */
export const photoChecks = [
 {file:'IMG_1627.jpg',label:'Existing roadside wall & gates'},
 {file:'IMG_1403.jpg',label:'East façade & roof windows'},
 {file:'D49F9E4C-E7C1-48A1-8F18-B41D1EB45792_1_105_c.jpg',label:'Meadow beside the mown lawn'},
 {file:'7DEB0B61-9B56-4D64-87F0-E9750E13ACD8_1_105_c.jpg',label:'Tall grasses & scattered flowers'},
];
