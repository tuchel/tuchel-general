import * as T from 'three';
import type {Lamp} from './room-lamps';
import {planPoint as p,guestRoofFrame,GUEST_ROOF,UPPER_PLAN_X_OFFSET} from './site-data';

/**
 * The house's light fittings that the first models left out: the black spots on the rafters and collar ties upstairs,
 * the black ceiling cylinders downstairs, and the few hanging and wall lights (owner photographs, November 2026; the
 * repository's house photos where named). Positions are read from the photographs against the plans, to about half a
 * metre. Fittings marked GUESS stand where no photograph shows the ceiling.
 *
 * Every lit part takes a lamp material (`userData.lamp`), which lighting.ts brightens with the evening; the room light
 * itself comes from `FIXTURE_LIGHTS`, lit inside the surfaces' shaders (room-lamps.ts) rather than as scene lights.
 */

/** The fittings and their light are on; `?fittings=off` leaves both out. */
/** `?lamps=more`: the room lamps marked `trial` (garage, main hall, yoga room) on the WebGPU renderer too. Safari's WebGPU
 * drew the house without walls or roofs with them (30 Nov 2026), so there they wait for a check. */
export const MORE_LAMPS=(()=>{try{return new URLSearchParams(globalThis.location?.search??'').get('lamps')==='more';}catch{return false;}})();
export const FITTINGS=(()=>{let asked='';try{asked=new URLSearchParams(globalThis.location?.search??'').get('fittings')??'';}catch{/* no page */}
 return {mesh:!asked.split(',').includes('off')};})();

/** Main roof: the plastered ceiling's height (world m) at world x; ridge at x = 0 (build-model.ts, pitchedRoof(0,0,13.1,20.2,2.95,8)). */
const CEILING=.28;
const mainCeiling=(x:number)=>8-(8-2.95)*Math.abs(x)/6.55-.045-CEILING;
/** A point in the guest roof's frame (x across, 0 at the ridge, west negative; z along, north negative) in world m. */
const wingPoint=(x:number,z:number):[number,number]=>{const {center:[cx,cz],rotation:r}=guestRoofFrame;return [cx+x*Math.cos(r)+z*Math.sin(r),cz-x*Math.sin(r)+z*Math.cos(r)];};
const guestCeiling=(x:number)=>GUEST_ROOF.ridge-(GUEST_ROOF.ridge-GUEST_ROOF.eave)*Math.abs(x)/((guestRoofFrame.width+GUEST_ROOF.overhang*2)/2)-.045-CEILING;
/** Upper plan pixels to world m (the upper plan is drawn 52 px east of the ground plan). */
const up=(px:number,pz:number):[number,number]=>{const q=p(px,pz);return [q[0]+UPPER_PLAN_X_OFFSET,q[1]];};

/** The upper rooms' and garden bedroom's own light, as unshadowed downward spots (room-lamps.ts): world
 * x, y, z; `reach` (m), the distance at which three's falloff ends; `gain` on the lamps' intensity. Each lights only
 * its own storey (room-lamps.ts, `storey`), so an upstairs spot's reach spans its room without lighting the rooms below. */
export const FIXTURE_LIGHTS:Lamp[]=[
 // Upstairs, main house: four-poster room, its mirror, south bedroom, south bathroom, gallery.
 {at:[-2.6,5.35,-6.8],reach:6,gain:1.25},{at:[2.6,5.35,-6.8],reach:6,gain:1.25},
 {at:[2,5.4,6.8],reach:6,gain:1.25},{at:[-2.4,5.4,6.6],reach:6,gain:1.25},
 {at:[-2.9,5.2,.6],reach:6,gain:1.25},
 // Guest wing upstairs: study, kitchenette, bedroom.
 ...[[0,-6],[.4,-.6],[0,6.5]].map(([x,z])=>{const [wx,wz]=wingPoint(x,z);return {at:[wx,5.4,wz] as [number,number,number],reach:6,gain:1.25};}),
 // Garden bedroom (ground floor), under its ceiling cylinders.
 {at:[...((q)=>[q[0],2.62,q[1]])(p(1100,286))] as [number,number,number],reach:11,gain:1},
 // Main hall: the gallery's rafter spots over the open stairwell light the hall floor through it (owner photograph of the
 // main hall). One lamp high over the opening, lighting the ground floor only.
 {at:[...((q)=>[q[0],6.6,q[1]])(p(975,563))] as [number,number,number],reach:9,gain:4,lights:'ground',trial:true},
 // Garage: its pairs of black ceiling cylinders (photograph of the garage).
 {at:[...((q)=>[q[0],2.62,q[1]])(p(252,657))] as [number,number,number],reach:11,gain:1.5,trial:true},
 // Guest yoga room: the three pendants by the garden door.
 {at:[...((q)=>[q[0],2.4,q[1]])(p(330,810))] as [number,number,number],reach:7,gain:.8,trial:true},
];

export type FixtureMaterials={black:T.MeshStandardMaterial;glow:T.MeshStandardMaterial;shade:T.MeshStandardMaterial;brass:T.MeshStandardMaterial};
const makeMaterials=():FixtureMaterials=>{
 const black=new T.MeshStandardMaterial({color:'#1e1f1f',roughness:.45,metalness:.3});
 const glow=new T.MeshStandardMaterial({color:'#ffdb9b',emissive:'#ffc77d',emissiveIntensity:0});glow.userData.lamp=true;
 // Large glowing surfaces (paper, woven and ribbed-glass shades) glow far less per square metre than a bare lamp.
 const shade=new T.MeshStandardMaterial({color:'#efe4cf',roughness:.9,emissive:'#3a2a18',emissiveIntensity:0});shade.userData.lamp=true;
 const brass=new T.MeshStandardMaterial({color:'#a8874a',roughness:.35,metalness:.8});
 return {black,glow,shade,brass};
};
const cylinder=new T.CylinderGeometry(1,1,1,16),sphere=new T.SphereGeometry(1,16,10),disc=new T.CircleGeometry(1,16);

function kit(parent:T.Object3D,offset:number,m:FixtureMaterials){
 const add=(geo:T.BufferGeometry,mat:T.Material,x:number,y:number,z:number,sx:number,sy:number,sz:number,name:string)=>{const o=new T.Mesh(geo,mat);o.position.set(x-offset,y,z);o.scale.set(sx,sy,sz);o.name=name;o.receiveShadow=true;parent.add(o);return o;};
 const cord=(x:number,top:number,bottom:number,z:number,mat=m.black,width=.006)=>add(cylinder,mat,x,(top+bottom)/2,z,width,top-bottom,width,'light-cord');
 return {
  /** A black cylinder spot (about 9 cm across) on a short stem under the ceiling at `ceiling`, lit at its foot. */
  spot(x:number,z:number,ceiling:number,stem=.1,name='ceiling-spot'){
   cord(x,ceiling+.02,ceiling-stem,z,m.black,.012);
   add(cylinder,m.black,x,ceiling-stem-.07,z,.045,.14,.045,name).castShadow=true;
   add(disc,m.glow,x,ceiling-stem-.141,z,.034,.034,.034,name+'-glow').rotation.x=Math.PI/2;
  },
  /** A pair of spots on one rafter, 0.36 m apart along the roof (owner photographs of the gallery and bedrooms). */
  pair(x:number,z:number,ceiling:number,name:string){for(const d of [-.18,.18])this.spot(x,z+d,ceiling,.12,name);},
  /** The surface-mounted black cylinders of the ground floor (as architectural-details.ts draws the family room's). */
  downlight(x:number,z:number,ceiling=2.79,name='ceiling-downlight'){
   add(cylinder,m.black,x,ceiling-.075,z,.07,.15,.07,name);
   add(disc,m.glow,x,ceiling-.151,z,.058,.058,.058,name+'-glow').rotation.x=Math.PI/2;
  },
  /** A pendant on a cord from `ceiling` down to `bottom`: a black cylinder shade, a woven drum or a glass lantern. */
  pendant(x:number,z:number,ceiling:number,bottom:number,kind:'black'|'woven'|'glass',name:string){
   const [r,h]=kind==='woven'?[.16,.38]:kind==='glass'?[.08,.24]:[.05,.16];
   cord(x,ceiling,bottom+h,z);
   if(kind==='black'){add(cylinder,m.black,x,bottom+h/2,z,r,h,r,name);add(disc,m.glow,x,bottom-.001,z,r*.8,r*.8,r*.8,name+'-glow').rotation.x=Math.PI/2;}
   else{
    // A woven or ribbed-glass shade glows through: the shade itself is lit, with a dark cap where the cord meets it.
    add(cylinder,m.shade,x,bottom+h/2,z,r,h,r,name);add(cylinder,m.black,x,bottom+h+.01,z,r*.35,.03,r*.35,name+'-cap');
   }
  },
  add,cord,
 };
}

/** Upstairs fittings, into the upper floor's group (offset by UPPER_PLAN_X_OFFSET). Returns the materials, which the
 * upper-floor section cut has to clip with the roof (build-model.ts). */
export function upperFixtures(upper:T.Group){
 const m=makeMaterials();
 const fittings=new T.Group();fittings.name='upper-light-fittings';
 const g=kit(fittings,UPPER_PLAN_X_OFFSET,m);upper.add(fittings);
 const rafterSpot=(x:number,z:number,name:string)=>g.pair(x,z,mainCeiling(x),name);
 // Four-poster room and the room mirrored east of it: pairs on the rafters of the outer slope (IMG_1449 and others;
 // owner photograph of the room).
 for(const side of [-1,1])for(const z of [-8.1,-5.7])rafterSpot(side*2.4,z,side<0?'northwest-bedroom-spot':'northeast-bedroom-spot');
 // Gallery and atrium: pairs on the rafters of both slopes along the library and over the wardrobes (owner photographs
 // of the gallery and the main hall).
 for(const side of [-1,1])for(const z of [-1.7,.5,2.7])rafterSpot(side*2.5,z,'gallery-spot');
 // South bedroom: pairs on the rafters, and the woven drum pendant hanging low beside the door by the bed's head.
 for(const z of [5.4,7.8])rafterSpot(2.2,z,'south-bedroom-spot');
 {const [x,z]=[.45,5.05];g.pendant(x,z,mainCeiling(x),3.1+1.5,'woven','south-bedroom-woven-pendant');}
 // South bathroom: pairs on the rafters over the bath, and two ribbed-glass pendants either side of the round mirror,
 // over the ends of the double vanity (IMG_1567, IMG_1600 and the owner's photograph of the room).
 for(const z of [5.6,7.6])rafterSpot(-2.3,z,'south-bath-spot');
 for(const d of [-.8,.8]){const [x,z]=[-1.5,6.64+d];g.pendant(x,z,mainCeiling(x),3.1+1.85,'glass','south-bath-glass-pendant');}
 // GUESS: the shared north bathroom (no photograph shows its ceiling): two spots under the ridge, like the rooms beside it.
 for(const x of [-.55,.55])g.spot(x,-5,mainCeiling(x),.15,'north-bath-spot-guess');
 // Gallery bathroom: one spot (IMG_1594 shows one in its corner).
 g.spot(3.5,-2.2,mainCeiling(3.5),.1,'gallery-bath-spot');
 // Guest wing: single spots on the slopes and gables (IMG_1557 to IMG_1563, IMG_1601, IMG_1625, owner photographs).
 const wingSpot=(x:number,z:number,name:string)=>{const [wx,wz]=wingPoint(x,z);g.spot(wx,wz,guestCeiling(x),.1,name);};
 for(const [x,z] of [[.8,-7.6],[-.8,-6.1],[.8,-4.4]])wingSpot(x,z,'guest-study-spot');
 for(const [x,z] of [[.8,-1.8],[-.6,-.4],[.8,.6]])wingSpot(x,z,'guest-gallery-spot');
 for(const [x,z] of [[.8,5.3],[.8,7.6],[0,8.6]])wingSpot(x,z,'guest-bedroom-spot');
 // A black swing-arm wall light with a glass globe over the guest bedroom's washbasin (IMG_1563, IMG_1615); it goes with
 // the basin when Guest Suite Updates moves it.
 const basin=upper.getObjectByName('guest-bedroom-corner-vanity');
 if(basin){const s=kit(basin,0,m);s.add(cylinder,m.black,0,1.78,.27,.03,.08,.012,'guest-basin-wall-light-plate').rotation.x=Math.PI/2;
  s.add(cylinder,m.black,0,1.8,.14,.008,.26,.008,'guest-basin-wall-light-arm').rotation.x=Math.PI/2;s.add(sphere,m.glow,0,1.74,0,.06,.06,.06,'guest-basin-wall-light-globe');}
 return [m.black,m.glow,m.shade,m.brass];
}

/** Ground-floor fittings: ceiling ones into `ceilings` (shown with the ceilings), standing and wall lights into `ground`. */
export function groundFixtures(ground:T.Group,ceilings:T.Group){
 const m=makeMaterials(),c=kit(ceilings,0,m),f=kit(ground,0,m);
 // Family room: the photographs show three cylinders across the room in each row; the two rows of two (architectural-
 // details.ts) gain their middle ones.
 for(const z of [5,8.3])c.downlight(.05,z,2.845,'living-downlight');
 // The black arched floor lamp beside the fireplace, its shade reaching out into the room (owner photographs).
 {const [fx]=p(1010,877),x=fx-1.35,z=8.55;
  f.add(cylinder,m.black,x,.17,z,.14,.02,.14,'living-floor-lamp-foot');f.cord(x,1.75,.18,z,m.black,.012);
  const arm=f.add(cylinder,m.black,x,1.9,z-.28,.008,.62,.008,'living-floor-lamp-arm');arm.rotation.x=-1.1;
  const shade=f.add(sphere,m.black,x,1.98,z-.56,.13,.09,.13,'living-floor-lamp-shade');shade.rotation.x=-.5;
  f.add(disc,m.glow,x,1.93,z-.58,.1,.1,.1,'living-floor-lamp-glow').rotation.x=Math.PI/2+.5;}
 // Dining alcove: a brass branching pendant with clear glass globes over the long table; it goes with the table when
 // the Office Nook changes the alcove.
 const dining=ground.getObjectByName('dining-alcove');
 if(dining){const d=kit(dining,0,m),top=2.79-.16;d.cord(0,top,1.9,0,m.brass,.008);d.add(cylinder,m.brass,0,1.9,0,.012,.012,.012,'dining-pendant-hub');
  for(const [x,z,y] of [[-.75,.1,1.72],[-.35,-.2,1.62],[.15,.15,1.78],[.5,-.12,1.66],[.85,.08,1.74]]){
   const from=new T.Vector3(0,1.9,0),to=new T.Vector3(x,y,z),arm=d.add(cylinder,m.brass,(x)/2,(1.9+y)/2,z/2,.006,from.distanceTo(to),.006,'dining-pendant-arm');
   arm.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),to.clone().sub(from).normalize());
   d.add(sphere,m.glow,x,y-.06,z,.06,.06,.06,'dining-pendant-globe');}}
 // Garden bedroom: black ceiling cylinders, and a brass wall light above the bedside table (owner photograph); the wall
 // light goes with the bed when the Office Nook replaces it.
 {const [x,z]=p(1100,286);for(const dx of [-1.1,1.1])for(const dz of [-1.2,1.2])c.downlight(x+dx,z+dz,2.79,'garden-bedroom-downlight');}
 const bed=ground.getObjectByName('garden-bedroom-bed');
 if(bed){const b=kit(bed,0,m);for(const side of [-1,1]){const x=side*1.32;
  b.add(cylinder,m.brass,x,1.25,-1.25,.035,.012,.035,'garden-bedroom-wall-light-plate').rotation.x=Math.PI/2;
  b.add(cylinder,m.brass,x,1.25,-1.17,.007,.16,.007,'garden-bedroom-wall-light-arm').rotation.x=Math.PI/2;
  b.add(sphere,m.glow,x,1.22,-1.08,.045,.045,.045,'garden-bedroom-wall-light-bulb');}}
 // Garage: pairs of black ceiling cylinders over the bays and the storage wall (photograph of the garage, 4DBC069B).
 for(const [x,z] of [[185,605],[320,620],[180,705],[315,720]]){const [wx,wz]=p(x,z);for(const d of [-.2,.2])c.downlight(wx+d,wz,2.79,'garage-downlight');}
 // Guest yoga room: three small black pendants hang in the corner by the garden door, over paper-globe floor lanterns
 // (owner photographs; position along the east wall to about a metre).
 {const [x,z]=p(330,800);for(const [dx,dz,y] of [[0,0,2.05],[.22,.2,2.2],[-.2,.24,2.12]])c.pendant(x+dx,z+dz,2.79,y,'black','yoga-pendant');
  for(const [dx,dz,s] of [[.05,.5,.22],[-.25,.75,.17]])for(let i=0,y=.16;i<3;i++){const r=s*(1-i*.15);f.add(sphere,m.shade,x+dx,y+r,z+dz,r,r*.92,r,'yoga-paper-lantern');y+=r*1.8;}}
 return m;
}
