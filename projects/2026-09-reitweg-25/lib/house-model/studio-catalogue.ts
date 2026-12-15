import type {Kind} from './studio';

/** Shops that deliver to Bernried (Bavaria). No prices, by design. */
export type Vendor={id:string;name:string;where:string;url:string};
export const vendors:Record<string,Vendor>={
 sissel:{id:'sissel',name:'SISSEL',where:'Balanced Body’s distributor for Germany · showroom in Bad Dürkheim · online shop',url:'https://www.sissel.de/collections/balanced-body'},
 merrithew:{id:'merrithew',name:'Merrithew',where:'Direct from the maker · German-speaking sales team · ships from Canada',url:'https://www.merrithew.com/shop/pilates-reformers'},
 yogistar:{id:'yogistar',name:'YOGISTAR',where:'German yoga and Pilates shop · large pieces come by freight, crated, to the kerb',url:'https://www.yogistar.com/en/collections/pilates-gerate'},
 galaxus:{id:'galaxus',name:'Galaxus',where:'Online shop · delivers in Germany',url:'https://www.galaxus.de'},
 manduka:{id:'manduka',name:'Manduka',where:'Maker’s EU online store',url:'https://www.manduka.com/eu/yoga-mats/pro.html'},
 ikea:{id:'ikea',name:'IKEA',where:'Munich-area stores · home delivery',url:'https://www.ikea.com/de/de/'},
 local:{id:'local',name:'Local trades',where:'A glazier or garden centre near Bernried',url:''},
};

/** A real product. size: [across, along, height] in metres (the across figure includes a footbar or handles where the
 * maker gives one). `estimated`: a figure the maker does not publish. `standing`: the ceiling height the maker asks for
 * standing exercises. */
export type Product={id:string;kind:Kind;brand:string;model:string;size:[number,number,number];vendors:string[];url:string;note:string;estimated?:string;standing?:number};
export const products:Product[]=[
 {id:'bb-allegro2',kind:'reformer',brand:'Balanced Body',model:'Allegro 2 Reformer',size:[.79,2.39,.38],vendors:['sissel'],url:'https://www.pilates.com/products/allegro-2-pilates-reformer/',note:'Aluminium frame on 38 cm legs; the most common home and studio reformer. Tower and mat kit can be added later.'},
 {id:'bb-studio',kind:'reformer',brand:'Balanced Body',model:'Studio Reformer',size:[.67,2.35,.38],vendors:['sissel'],url:'https://www.pilates.com/products/pilates-studio-reformer/',note:'Maple frame, classic footbar; the studio workhorse.'},
 {id:'mer-spx-max',kind:'reformer',brand:'Merrithew',model:'SPX Max Reformer',size:[.66,2.53,.38],vendors:['merrithew','galaxus'],url:'https://www.merrithew.com/shop/ProductDetail/ST01077_Spx-Max-Reformer',note:'Light aluminium reformer that stands upright for storage.',estimated:'frame height',standing:2.48},
 {id:'ys-reformer',kind:'reformer',brand:'YOGISTAR',model:'Reformer Maple “Short Leg”',size:[.69,2.34,.29],vendors:['yogistar'],url:'https://www.yogistar.com/en/products/pilates-reformer-ahorn-short-leg-inkl-sitting-box-und-jump-board-schwarz',note:'Maple reformer with sitting box and jump board; black or cream upholstery.'},
 {id:'bb-allegro2-tower',kind:'towerReformer',brand:'Balanced Body',model:'Allegro 2 Reformer with Tower',size:[.79,2.39,1.93],vendors:['sissel'],url:'https://www.pilates.com/products/allegro-2-pilates-reformer/',note:'Allegro 2 with the tower and mat kit: push-through bar, roll-down bar and springs over a mat platform.'},
 {id:'mer-spx-vertical',kind:'towerReformer',brand:'Merrithew',model:'SPX Max Reformer with Vertical Stand',size:[.72,2.53,1.71],vendors:['merrithew'],url:'https://www.merrithew.com/shop/ProductDetail/ST11078_Spx-Max-Reformer-Bundle-With-Vertical-Stand-jet-Black',note:'SPX Max with a vertical frame for Cadillac-style springs and bars.',standing:2.48},
 {id:'bb-trapeze',kind:'cadillac',brand:'Balanced Body',model:'Trapeze Table (Cadillac)',size:[.76,2.17,2.1],vendors:['sissel'],url:'https://www.pilates.com/products/pilates-cadillac-trapeze-table/',note:'Full Cadillac: 65 cm high table under a canopy with trapeze, bars and springs.',estimated:'canopy height'},
 {id:'ys-cadillac',kind:'cadillac',brand:'YOGISTAR',model:'Cadillac Maple',size:[.7,2.18,2.18],vendors:['yogistar'],url:'https://www.yogishop.com/en/products/pilates-cadillac-ahorn-black',note:'Maple Cadillac with a 62 cm bed; black or cream.'},
 {id:'bb-exo',kind:'chair',brand:'Balanced Body',model:'EXO Chair, split pedal',size:[.6,.75,.62],vendors:['sissel'],url:'https://www.pilates.com/products/exo-pilates-chair/',note:'Compact chair that turns on its side for storage.'},
 {id:'mer-chair',kind:'chair',brand:'Merrithew',model:'Split-Pedal Stability Chair',size:[.79,.84,1.41],vendors:['merrithew'],url:'https://www.merrithew.com/shop/ProductDetail/ST11111_Splitpedal-Stability-Chair-jet-Black',note:'Chair with handles for standing and balance work.'},
 {id:'bb-ladder',kind:'ladderBarrel',brand:'Balanced Body',model:'Ladder Barrel',size:[.92,1.2,.97],vendors:['sissel'],url:'https://pilates.com/products/pilates-ladder-barrel',note:'Maple ladder and padded barrel; the gap adjusts to her height.'},
 {id:'mer-ladder',kind:'ladderBarrel',brand:'Merrithew',model:'Ladder Barrel',size:[.61,1.28,.99],vendors:['merrithew'],url:'https://www.merrithew.com/shop/ProductDetail/ST01010',note:'Adjustable 1.07–1.28 m long; drawn at its longest.'},
 {id:'mer-spine',kind:'spineCorrector',brand:'Merrithew',model:'Spine Corrector',size:[.55,.78,.31],vendors:['merrithew'],url:'https://www.merrithew.com/shop/ProductDetail/ST11113_Spine-Corrector-jet-Black',note:'Step barrel for mat classes; 81 cm wide with handles.'},
 {id:'airex-coronella',kind:'mat',brand:'AIREX',model:'Coronella 185',size:[.6,1.85,.015],vendors:['galaxus'],url:'https://www.galaxus.de/en/s3/product/airex-coronella-185-15-mm-yoga-mats-409220',note:'15 mm studio mat with hanging eyelets.'},
 {id:'manduka-pro',kind:'yogaMat',brand:'Manduka',model:'PRO yoga mat',size:[.66,1.8,.006],vendors:['manduka'],url:'https://www.manduka.com/eu/yoga-mats/pro.html',note:'6 mm dense yoga mat.'},
 {id:'bb-springboard',kind:'springWall',brand:'Balanced Body',model:'Pilates Springboard',size:[.51,.2,1.83],vendors:['sissel'],url:'https://checkout.pilates.com/products/pilates-springboard',note:'Wall-mounted board with springs and bars for standing and mat work.',estimated:'depth from the wall'},
 {id:'ikea-kallax',kind:'propShelf',brand:'IKEA',model:'KALLAX shelf, 2 × 4',size:[.77,.39,1.47],vendors:['ikea'],url:'https://www.ikea.com/de/de/',note:'Cubbies for rings, balls, blocks and bands.'},
 {id:'studio-mirror',kind:'mirror',brand:'Made to measure',model:'Studio mirror',size:[1.8,.05,1.9],vendors:['local'],url:'',note:'Safety-backed mirror glass on the wall; any size.'},
 {id:'plant',kind:'plant',brand:'Garden centre',model:'Large plant',size:[.5,.5,1.5],vendors:['local'],url:'',note:'An olive tree or fig in a planter.'},
];
export const productById=new Map(products.map(p=>[p.id,p]));
/** Bianca's own pieces: anything with a name and a size. */
export const CUSTOM='custom';

/** Planning allowance around each kind of piece: [each side, head (local −z), foot (local +z)] in metres. A rule of
 * thumb for moving round a machine and for its moving parts, not a maker's figure. */
export const zones:Record<Kind,[number,number,number]>={
 reformer:[.6,.6,.9],towerReformer:[.6,.3,.9],cadillac:[.6,.6,.6],chair:[.5,.9,.5],ladderBarrel:[.5,.9,.6],spineCorrector:[.4,.6,.6],
 mat:[.15,.3,.3],yogaMat:[.15,.3,.3],springWall:[.3,0,1.9],mirror:[0,0,0],propShelf:[0,0,.6],plant:[0,0,0],custom:[.3,.3,.3],
};
/** Clear height of the guest wing's ground floor in the model: ceiling 2.79 m over a floor at 0.16 m. */
export const STUDIO_CEILING=2.63;
