import type {Kind} from './studio';

/** Shops that deliver to Bernried (Bavaria). No prices, by design. */
export type Vendor={id:string;name:string;where:string;url:string};
export const vendors:Record<string,Vendor>={
 sissel:{id:'sissel',name:'SISSEL',where:'Balanced Body’s distributor for Germany · showroom in Bad Dürkheim · online shop',url:'https://www.sissel.de/collections/balanced-body'},
 merrithew:{id:'merrithew',name:'Merrithew',where:'Direct from the maker · German-speaking sales team · ships from Canada',url:'https://www.merrithew.com/shop/pilates-reformers'},
 yogistar:{id:'yogistar',name:'YOGISTAR',where:'German yoga and Pilates shop · large pieces come by freight, crated, to the kerb',url:'https://www.yogistar.com/en/collections/pilates-gerate'},
 galaxus:{id:'galaxus',name:'Galaxus',where:'Online shop · delivers in Germany',url:'https://www.galaxus.de'},
 manduka:{id:'manduka',name:'Manduka',where:'Maker’s EU online store',url:'https://eu.manduka.com/collections/yoga-mats-pro-series'},
 ikea:{id:'ikea',name:'IKEA',where:'Munich-area stores · home delivery',url:'https://www.ikea.com/de/de/'},
 smow:{id:'smow',name:'smow',where:'German design shop and USM Haller dealer · free delivery in Germany',url:'https://www.smow.com/home/usm-haller-storage-unit-open.html'},
 connox:{id:'connox',name:'Connox',where:'German online design shop · String stockist',url:'https://www.connox.com/categories/furniture/shelves/string-shelfsystem-oak.html'},
 local:{id:'local',name:'Local trades',where:'A glazier or garden centre near Bernried',url:''},
};

/** A real product. size: [across, along, height] in metres (the across figure includes a footbar or handles where the
 * maker gives one). `estimated`: a figure the maker does not publish. `standing`: the ceiling height the maker asks for
 * standing exercises. */
export type Product={id:string;
 /** The maker's or shop's own product photo, shown in Add, Compare and the details sheet (hotlinked; the drawn plan
  * symbol stands in when it does not load). */
 photo?:string;
 /** The surface drawn in 3D where a kind comes in more than one (prop shelves): oak unless white or dark. */
 finish?:'white'|'dark';kind:Kind;brand:string;model:string;size:[number,number,number];vendors:string[];url:string;note:string;estimated?:string;standing?:number;
 /** What the maker or shop publishes, for the details sheet and the comparisons. A fact left out is not published. */
 facts?:Partial<Record<Fact,string>>;
 /** Spec sheets, guides and videos beyond the maker's page (`url`), and the product's own page at a shop (`shop`). */
 links?:Link[];shop?:Partial<Record<string,string>>};
export type Fact='weight'|'frame'|'springs'|'bed'|'adjust'|'user'|'storage'|'warranty'|'comes';
/** Comparison rows, in order. */
export const facts:[Fact,string][]=[['weight','Weight'],['frame','Frame'],['springs','Springs'],['bed','Carriage · bed · seat'],['adjust','Adjusts'],
 ['user','Takes up to'],['storage','Storage'],['warranty','Warranty'],['comes','Comes with']];
export type Link={type:'specs'|'guide'|'video';label:string;url:string};
/** Balanced Body's 2026 catalogue: specs, model numbers and warranties for every machine. */
const BB_CATALOGUE='https://s3.amazonaws.com/s3.pilates.com/resources/2026-catalog/2026-catalog-popu33tnp.pdf';
const bbCatalogue=(page:number):Link=>({type:'specs',label:'Balanced Body 2026 catalogue, p. '+page+' (PDF)',url:BB_CATALOGUE});
const MERRITHEW_WARRANTY:Link={type:'specs',label:'Merrithew warranty terms',url:'https://www.merrithew.com/support/warranty'};
const MERRITHEW_CATALOGUE:Link={type:'specs',label:'Ask Merrithew for its catalogue',url:'https://www.merrithew.com/about/catalog'};
const ALLEGRO:Pick<Product,'links'|'shop'>={
 links:[bbCatalogue(10),{type:'guide',label:'Assembly instructions (PDF)',url:'https://s3.amazonaws.com/s3.pilates.com/resources/17292_Allegro2_AssemblyInstructions-low-rez-5-20-21.pdf'},
  {type:'video',label:'Unboxing and assembly video',url:'https://video.pilates.com/programs/unbox-assemble-allegro-2'}],
 shop:{sissel:'https://www.sissel.de/collections/balanced-body/products/allegro-2-produktserie'}};
const SPX_MAX={weight:'58 kg',frame:'Aluminium C-channel rails; 25 mm birch standing platform',springs:'5: three full, one half, one quarter',
 bed:'Carriage 98 × 56 cm, 24 cm off the floor',adjust:'Gearbar 3 · carriage stops 6 · headrest 3 · footbar 4',user:'159 kg',
 warranty:'Lifetime on rails and frame · 2 years other parts · 90 days upholstery'};
export const products:Product[]=[
 {id:'bb-allegro2',photo:'https://cdn.shopify.com/s/files/1/0539/1476/3457/files/product01_6d846cd1-9f94-48c0-8641-e06f40c0b686.jpg?v=1715382923',kind:'reformer',brand:'Balanced Body',model:'Allegro 2 Reformer',size:[.79,2.39,.38],vendors:['sissel'],url:'https://www.pilates.com/products/allegro-2-pilates-reformer/',note:'Aluminium frame on 38 cm legs; the most common home and studio reformer. Tower and mat kit can be added later.',facts:{weight:'70 kg with legs',frame:'Powder-coated aluminium; maple standing platform',springs:'5: 3 red, 1 blue, 1 yellow',bed:'Carriage 100 × 60 cm; 22 cm off the floor, 38 cm on the leg kit',adjust:'Footbar 4 heights × 9 positions · headrest 3',warranty:'10 years on the frame',comes:'Tower and mat kit can be added later'},...ALLEGRO},
 {id:'bb-studio',photo:'https://cdn.shopify.com/s/files/1/0539/1476/3457/products/product01_62e36ae4-8ef4-4029-a8e1-29337e4daec5.jpg?v=1679003923',kind:'reformer',brand:'Balanced Body',model:'Studio Reformer',size:[.67,2.35,.38],vendors:['sissel'],url:'https://www.pilates.com/products/pilates-studio-reformer/',note:'Maple frame, classic footbar; the studio workhorse.',facts:{weight:'68 kg',frame:'Solid rock maple (cherry, mahogany or walnut to order); 36, 46 or 61 cm high',springs:'5: 3 red, 1 blue, 1 green; 46 settings',bed:'Carriage 77 × 58 cm; 104 cm of travel',adjust:'Choice of four footbars',storage:'Stays on the floor; no transport wheels',warranty:'Lifetime on the frame',comes:'CE class 1 medical device'},
 links:[bbCatalogue(16),{type:'guide',label:'Assembly instructions (PDF)',url:'https://s3.amazonaws.com/s3.pilates.com/resources/17293_StudioReformerTower_AssemblyInstructions_web_9-9-21.pdf'},
  {type:'video',label:'Unboxing and assembly video',url:'https://video.pilates.com/programs/how-to-unbox-a-studio-reformer?categoryId=9626'},
  {type:'video',label:'Footbar and springbar options',url:'https://www.youtube.com/watch?v=WGPgpZIKXVo'}],
 shop:{sissel:'https://www.sissel.de/collections/balanced-body/products/pilates-studio-reformer-customized'}},
 {id:'mer-spx-max',photo:'https://www.merrithew.com/images/items/Large/ST01077.jpg',kind:'reformer',brand:'Merrithew',model:'SPX Max Reformer',size:[.66,2.53,.38],vendors:['merrithew','galaxus'],url:'https://www.merrithew.com/shop/ProductDetail/ST01077_Spx-Max-Reformer',note:'Light aluminium reformer that stands upright for storage.',estimated:'frame height',standing:2.48,facts:{...SPX_MAX,storage:'Stands on end; needs 2.55 m of ceiling (this room has 2.63 m)',comes:'Box with footstrap, platform extender, roll-up pole, 60 days of Merrithew Connect classes'},links:[MERRITHEW_WARRANTY,MERRITHEW_CATALOGUE]},
 {id:'ys-reformer',photo:'https://www.yogistar.com/cdn/shop/files/pilates_reformer_short_leg_schwarz_studio_mit_jump_board_web2500_e3e51a44-fba4-4741-8fec-2ed9484deac6.jpg?v=1792329248&width=900',kind:'reformer',brand:'YOGISTAR',model:'Reformer Maple “Short Leg”',size:[.69,2.34,.29],vendors:['yogistar'],url:'https://www.yogistar.com/en/products/pilates-reformer-ahorn-short-leg-inkl-sitting-box-und-jump-board-schwarz',note:'Maple reformer with sitting box and jump board; black or cream upholstery.',facts:{frame:'Solid maple; stainless steel and anodised aluminium',springs:'5: 2 yellow, 2 green, 1 red',bed:'Carriage on 8 PU wheels with ball bearings',adjust:'Footbar 5 · spring mount 4 · headrest · pulley height',storage:'Comes by freight on a booked day',comes:'Jump board, sitting box, standing platform, resistance band'},shop:{yogistar:'https://www.yogistar.com/en/products/pilates-reformer-ahorn-short-leg-inkl-sitting-box-und-jump-board-schwarz'}},
 {id:'bb-allegro2-tower',photo:'https://cdn.shopify.com/s/files/1/0539/1476/3457/products/product01_c8289011-5930-4330-8935-3aa896eb188b.jpg?v=1678300032',kind:'towerReformer',brand:'Balanced Body',model:'Allegro 2 Reformer with Tower',size:[.79,2.39,1.93],vendors:['sissel'],url:'https://www.pilates.com/products/allegro-2-pilates-reformer/',note:'Allegro 2 with the tower and mat kit: push-through bar, roll-down bar and springs over a mat platform.',facts:{weight:'80.5 kg',frame:'Powder-coated aluminium; tower adds 1.55 m of height on the same footprint',springs:'5 on the reformer, plus tower springs',bed:'Carriage 100 × 60 cm; 22 cm off the floor, 38 cm on the leg kit',adjust:'Footbar 4 heights × 9 positions · headrest 3',warranty:'10 years on the frame',comes:'Push-through bar, roll-down bar, mat conversion'},...ALLEGRO},
 {id:'mer-spx-vertical',photo:'https://www.merrithew.com/images/items/Large/ST11078.jpg',kind:'towerReformer',brand:'Merrithew',model:'SPX Max Reformer with Vertical Stand',size:[.72,2.53,1.71],vendors:['merrithew'],url:'https://www.merrithew.com/shop/ProductDetail/ST11078_Spx-Max-Reformer-Bundle-With-Vertical-Stand-jet-Black',note:'SPX Max with a vertical frame for Cadillac-style springs and bars.',standing:2.48,facts:{...SPX_MAX,comes:'Vertical stand for Cadillac-style springs and bars, reformer box, platform extender, roll-up pole'},links:[MERRITHEW_WARRANTY,MERRITHEW_CATALOGUE]},
 {id:'bb-trapeze',photo:'https://cdn.shopify.com/s/files/1/0539/1476/3457/products/product01_97603384-4377-4bb2-b054-92c7a3f212ca.jpg?v=1652907079',kind:'cadillac',brand:'Balanced Body',model:'Trapeze Table (Cadillac)',size:[.76,2.17,2.2],vendors:['sissel'],url:'https://www.pilates.com/products/pilates-cadillac-trapeze-table/',note:'Full Cadillac: 65 cm high table under a canopy with trapeze, bars and springs.',facts:{weight:'86 kg',frame:'Stainless-steel canopy over a rock maple table',springs:'12: 8 regular, 4 long',bed:'Table 206 × 74 cm, 65 cm high; 36 or 46 cm frames to order',warranty:'Lifetime on the frame'},
 links:[bbCatalogue(40),{type:'guide',label:'Assembly instructions (PDF)',url:'https://s3.amazonaws.com/s3.pilates.com/resources/17302_TrapTable_AssemblyInstructions_lo-rez_4-1-21.pdf'}]},
 {id:'ys-cadillac',photo:'https://www.yogishop.com/cdn/shop/files/pilates_cadillac_ahorn_black_studio_web2500.jpg?crop=center&height=900&v=1780048886&width=900',kind:'cadillac',brand:'YOGISTAR',model:'Cadillac Maple',size:[.7,2.18,2.18],vendors:['yogistar'],url:'https://www.yogishop.com/en/products/pilates-cadillac-ahorn-black',note:'Maple Cadillac with a 62 cm bed; black or cream.',facts:{frame:'Solid maple; stainless steel and anodised aluminium',springs:'8: 4 short, 4 long',bed:'Bed 62 cm high',storage:'Comes by freight on a booked day'},shop:{yogistar:'https://www.yogishop.com/en/products/pilates-cadillac-ahorn-black'}},
 {id:'bb-exo',photo:'https://cdn.shopify.com/s/files/1/0539/1476/3457/files/product02_fb8842f6-5782-4518-9cd3-c18ea7bf63b1.jpg?v=1706222602',kind:'chair',brand:'Balanced Body',model:'EXO Chair, split pedal',size:[.6,.75,.62],vendors:['sissel'],url:'https://www.pilates.com/products/exo-pilates-chair/',note:'Compact chair that turns on its side for storage.',facts:{weight:'16.3 kg',springs:'2 heavy; 8 resistances',bed:'Seat 60 × 41 cm',storage:'Light; stacks, or turns on its side',warranty:'5 years'},
 links:[bbCatalogue(32),{type:'guide',label:'Assembly and support',url:'https://www.pilates.com/support/exo-chair/'},{type:'video',label:'Unboxing and set-up video',url:'https://video.pilates.com/programs/exo_unboxassemble_24-b8fbee'}],
 shop:{sissel:'https://www.sissel.de/collections/balanced-body/products/pilates-exo-chair-mit-split-pedal'}},
 {id:'mer-chair',photo:'https://www.merrithew.com/images/items/Large/ST11111.jpg',kind:'chair',brand:'Merrithew',model:'Split-Pedal Stability Chair',size:[.79,.84,1.41],vendors:['merrithew'],url:'https://www.merrithew.com/shop/ProductDetail/ST11111_Splitpedal-Stability-Chair-jet-Black',note:'Chair with handles for standing and balance work.',facts:{weight:'37 kg',frame:'Double steel frame',springs:'4: 2 light, 2 heavy',bed:'Seat 55 × 38 cm, 62 cm high',user:'159 kg',warranty:'Lifetime on the frame · 2 years other parts · 90 days upholstery',comes:'Handles for standing and balance work'},links:[MERRITHEW_WARRANTY,MERRITHEW_CATALOGUE]},
 {id:'bb-ladder',photo:'https://cdn.shopify.com/s/files/1/0539/1476/3457/files/product01_2ea5234c-df08-46a5-b559-4a1db05f13e8.jpg?v=1726860217',kind:'ladderBarrel',brand:'Balanced Body',model:'Ladder Barrel',size:[.92,1.2,.97],vendors:['sissel'],url:'https://pilates.com/products/pilates-ladder-barrel',note:'Maple ladder and padded barrel; the gap adjusts to her height.',facts:{weight:'36 kg',frame:'Solid rock maple',adjust:'Ladder to barrel up to 25 cm, 10 marked stops',warranty:'5 years'},
 links:[bbCatalogue(43),{type:'guide',label:'User guide (PDF)',url:'https://s3.amazonaws.com/s3.pilates.com/User%20Guides/17656_UG_ladder_barrel%20FINAL%20web%207-23-24.pdf'},
  {type:'guide',label:'Set-up instructions (PDF)',url:'https://s3.amazonaws.com/s3.pilates.com/resources/instructions/15467_Ladder_Barrel_Setup_lo-rez_6-4-21.pdf'}]},
 {id:'mer-ladder',photo:'https://www.merrithew.com/images/items/Large/ST01010.jpg',kind:'ladderBarrel',brand:'Merrithew',model:'Ladder Barrel',size:[.61,1.28,.99],vendors:['merrithew'],url:'https://www.merrithew.com/shop/ProductDetail/ST01010',note:'Adjustable 1.07–1.28 m long; drawn at its longest.',facts:{weight:'50 kg',frame:'Steel frame, birch rungs',adjust:'Length 1.07–1.28 m · 6 rungs',user:'193 kg',warranty:'Lifetime on the frame · 2 years other parts · 90 days upholstery'},links:[MERRITHEW_WARRANTY,MERRITHEW_CATALOGUE]},
 {id:'mer-spine',photo:'https://www.merrithew.com/images/items/Large/ST11113.jpg',kind:'spineCorrector',brand:'Merrithew',model:'Spine Corrector',size:[.55,.78,.31],vendors:['merrithew'],url:'https://www.merrithew.com/shop/ProductDetail/ST11113_Spine-Corrector-jet-Black',note:'Step barrel for mat classes; 81 cm wide with handles.',facts:{weight:'11 kg',frame:'Birch panels, maple handgrips',user:'193 kg',warranty:'2 years · 90 days upholstery'},links:[MERRITHEW_WARRANTY]},
 {id:'airex-coronella',photo:'https://static01.galaxus.com/productimages/5/7/2/5/1/6/5/7/6/4/4/8/2/2/7/4/5/5/4/01a04668-e297-75bc-902c-bc2bc29b9cdb_sea.jpeg',kind:'mat',brand:'AIREX',model:'Coronella 185',size:[.6,1.85,.015],vendors:['galaxus'],url:'https://www.galaxus.de/en/s3/product/airex-coronella-185-15-mm-yoga-mats-409220',shop:{galaxus:'https://www.galaxus.de/en/s3/product/airex-coronella-185-15-mm-yoga-mats-409220'},note:'15 mm studio mat with hanging eyelets.',facts:{weight:'2.3 kg',frame:'Closed-cell foam, 15 mm',storage:'Hangs from its eyelets'}},
 {id:'manduka-pro',photo:'https://eu.manduka.com/cdn/shop/files/111011880-PRO71-CAFFE_02.1.jpg?v=1781856176&width=900',kind:'yogaMat',brand:'Manduka',model:'PRO yoga mat',size:[.66,1.8,.006],vendors:['manduka'],url:'https://eu.manduka.com/products/manduka-pro-yoga-mat',note:'6 mm dense yoga mat.',facts:{weight:'3.4 kg',frame:'PVC, 6 mm; made in Germany; OEKO-TEX certified',warranty:'Lifetime'},shop:{manduka:'https://eu.manduka.com/products/manduka-pro-yoga-mat'}},
 {id:'bb-springboard',photo:'https://checkout.pilates.com/cdn/shop/products/product05_8e9b2aa4-f09a-4717-81af-3de8587cd5ae.jpg?v=1662743538',kind:'springWall',brand:'Balanced Body',model:'Pilates Springboard',size:[.51,.2,1.83],vendors:['sissel'],url:'https://checkout.pilates.com/products/pilates-springboard',note:'Wall-mounted board with springs and bars for standing and mat work.',estimated:'depth from the wall',facts:{frame:'Maple-faced board, maple roll-down bar and footbar',springs:'4: 2 regular, 2 long; 22 hook points',storage:'Screws to the wall studs'},
 links:[bbCatalogue(27),{type:'video',label:'Video',url:'https://player.vimeo.com/video/1187087527'}]},
 {id:'ikea-kallax',finish:'white',photo:'https://www.ikea.com/de/de/images/products/kallax-regal-weiss__0644757_pe702939_s5.jpg',kind:'propShelf',brand:'IKEA',model:'KALLAX shelf, 2 × 4',size:[.77,.39,1.47],vendors:['ikea'],url:'https://www.ikea.com/de/de/p/kallax-regal-weiss-80275887/',note:'Cubbies for rings, balls, blocks and bands.'},
 {id:'usm-haller-tall',finish:'white',photo:'https://www.smow.com/pics/w414/d39ec525/uh-008-000/usm-haller-aktenregal-m-offen-reinweiss.jpg',kind:'propShelf',brand:'USM Haller',model:'Storage unit, open, 5 high',size:[.78,.38,1.79],vendors:['smow'],url:'https://www.smow.com/home/usm-haller-storage-unit-open.html',shop:{smow:'https://www.smow.com/home/usm-haller-storage-unit-open.html'},
  note:'Swiss steel modular shelf: five open compartments for rings, balls, blocks and rollers. Grows sideways or upward later.',
  facts:{frame:'Chrome-plated steel tubes and brass balls; powder-coated steel panels',adjust:'Extends in every direction with more modules',storage:'5 open compartments, 75 cm wide and 35 cm deep'}},
 {id:'usm-haller-high',finish:'dark',photo:'https://www.smow.com/pics/w414/11f825d5/uh-012-000/usm-haller-highboard-m-offen-graphitschwarz.jpg',kind:'propShelf',brand:'USM Haller',model:'Highboard M, open',size:[.78,.38,1.09],vendors:['smow'],url:'https://smow.com/work/usm-haller-highboard-m-open.html',shop:{smow:'https://smow.com/work/usm-haller-highboard-m-open.html'},
  note:'Hip-high version: three open compartments, with a top for towels and a speaker.',
  facts:{frame:'Chrome-plated steel tubes and brass balls; powder-coated steel panels',adjust:'Extends in every direction with more modules',storage:'3 open compartments, 75 cm wide and 35 cm deep'}},
 {id:'string-floor-oak',photo:'https://media.fds.fi/product_image/7830-05-3_landscape.jpg',kind:'propShelf',brand:'String',model:'String System, oak, floor-standing',size:[.8,.3,2],vendors:['connox'],url:'https://www.stringfurniture.com/en-la/series/system/shelves',estimated:'overall width (78 cm shelves between the panels)',
  shop:{connox:'https://www.connox.com/de/products/string-regalboden-78-x-30-cm-3er-set'},
  note:'Swedish shelving: two 200 cm steel floor panels with oak shelves, set at any heights. Screws to the floor.',
  facts:{frame:'Powder-coated steel floor panels, 200 × 30 cm; oak-veneer shelves 78 × 30 cm',user:'150 kg per pair of panels',adjust:'Shelves hook in at any of the panel’s rungs',comes:'Panels and shelves sold separately: 2 panels, 3-shelf packs'}},
 {id:'studio-mirror',kind:'mirror',brand:'Made to measure',model:'Studio mirror',size:[1.8,.05,1.9],vendors:['local'],url:'',note:'Safety-backed mirror glass on the wall; any size.'},
 {id:'plant',kind:'plant',brand:'Garden centre',model:'Large plant',size:[.5,.5,1.5],vendors:['local'],url:'',note:'An olive tree or fig in a planter.'},
];
/** The comparison pages: each kind of machine, the makers side by side. */
export const comparisons:{id:string;label:string;kinds:Kind[]}[]=[
 {id:'reformers',label:'Reformers',kinds:['reformer']},{id:'towers',label:'With tower',kinds:['towerReformer']},
 {id:'cadillacs',label:'Cadillacs',kinds:['cadillac']},{id:'chairs',label:'Chairs',kinds:['chair']},
 {id:'barrels',label:'Barrels',kinds:['ladderBarrel','spineCorrector']},{id:'mats',label:'Mats',kinds:['mat','yogaMat']},
];
export const comparisonOf=(kind:Kind)=>comparisons.find(c=>c.kinds.includes(kind));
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
