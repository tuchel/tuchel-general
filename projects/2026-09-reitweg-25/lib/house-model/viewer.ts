import * as T from 'three';
import {overview,horizonRange} from './overview';
import {COUNTRY,openCountry} from './open-country';
import {createPark,parkLand,PARK,PARK_LIGHT} from './park';
import {parkPlaces,type ParkPlace} from './park-places';
import {TRACED} from './carry';
import {farTreeSheet} from './far-trees';
import {farBanks} from './far-banks';
import {farShore} from './far-shore';
import {villageLand} from './bernried';
import {countryRoads} from './roads';
import {leafDraws} from './leaf-draws';
import {paceOrbit} from './orbit-pacing';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {sunDirection,initialSunStudy,type SunStudy} from './sun-position';
import {terrainWithPoolOpening} from './pool';
import {groundOpenings} from './site-openings';
import {landscapeContext} from './landscape-context';
import {buildHouseModel} from './build-model';
import {backgroundBudget,type rendererSession} from './frame-resources';
import {plans} from './house-plans';
import {batchStatic} from './static-batch';
import {createLighting,roomExposure,indoorOf,type LightReading} from './lighting';
import {createPost,type Post} from './post';
import {createSteadyObjects} from './steady-objects';
import {createPostGPU,type PostGPU} from './post-gpu';
import type {LightingGPU} from './lighting';
import {createCameraRig,type Framing} from './camera-rig';
import {createBreeze} from './breeze';
import {meadowView} from './meadow-view';
import {STIR} from './atmosphere';
import {createLiveTrace,traceFade,LIVE_TRACE} from './live-trace';
import {addAlbedoOutput} from './albedo-pass';
import {createPoolReflection} from './pool-reflection';
import {hasShaderFeature,materialsOf,drawWithNodes} from './shader-features';
import {createClouds,SWEEP} from './clouds';
import {fitPng} from './photo-size';
import type {CarModels} from './car-models';
import {places,type Place,type AirState} from './experience-data';
import {foliageMaterials,finishFoliage,detailLeaves,drawTrees,treeReflection,seasonTrees} from './foliage';
import {createMotionResolution,type MotionResolution} from './motion-resolution';
import {createRoomProbes,ROOM_PROBES} from './room-probes';
import {loadSurfaceTextures,finishSurfaces,glassRoom,wet} from './surface-materials';
import {bakeSkyVisibility,SKY_BAKE} from './sky-visibility';
import {bakeSunBounce} from './sun-bounce';
import {eyeLevelGrass} from './grass';
import {GRASS_SHEEN} from './meadow';
import {snow,snowOn,snowSurfaces,snowCovers,underCover} from './snow';
import {insideEntrancePolygon} from './entrance-garden';
import {winterGardenOutline} from './renovations';
import {createSnowfall,SNOWFALL,type Snowfall} from './snowfall';
import {createRainfall,RAINFALL,type Rainfall} from './rainfall';
import {createSmoke,FLUE_VAPOUR,SMOKE,type Smoke} from './smoke';
import {mistAmount,AIR_GLOW} from './mist';
import {gardenLightPoints,GARDEN_LIGHTS} from './garden-lights';
import {snowDrifts} from './snow-drift';
import {snowSlabs} from './snow-slab';
import {FIREBOX,FIRE_DOT,hearth} from './hearth';
import {defaultWorld,fireLevel,STARLIT_SKY,type World} from './scenes';
import {christmasTree} from './christmas-tree';
import {buildPoolCover} from './pool-cover';
import {createWalker,type WalkInput} from './walk';
import {createSpotFinder,type WalkSpot} from './walk-spot';
import {changedKeys,movingParts,smooth,type MovingPart} from './moving-parts';
import {forWebGPU,lacking,smoothMotion,tierFor,type Quality} from './device-tier';
import {createPerfReadout} from './perf-readout';
import {neighborHouses,neighborVillage} from './neighbors';
import {neighborLotHouses} from './neighbor-lot';
import {renovationState,type RenovationState} from './renovation-data';
import type {createRoutines,loadSims} from './sims';
import type {Where} from './mini-map';
import {endStaleTouches} from './touches';
import {HDR,hdrWanted} from './hdr';
import {viewpoints,type Level,type Region,type Viewpoint} from './site-data';

/** A hint on a part that moves when tapped: where it stands on the page. */
/** What a tap can work: a part that moves, by its key in the renovation state, or the family room's fire. */
export type TouchKey=MovingPart['moving']['key']|'fire';
export type PartDot={key:TouchKey;label:string;x:number;y:number;seen:boolean};
/** A part's hint shows once a metre there is this many pixels long. */
const DOT_SCALE=20;
/** At most this many dots show at once: with a dot on every door, a whole floor would be strewn with them. */
const DOTS=8;
/** And none closer than this to one before it, in pixels: a finger must tell them apart. */
const DOT_GAP=40;
/** Seconds to step out of the way of a part that opens. */
const STEP_ASIDE=.8;

export type ViewerOptions={
 quality:Quality;
 session?:ReturnType<typeof rendererSession>;
 /** On a phone, Extreme was chosen past the menu's warning (device-tier.ts, PHONE_EXTREME). */
 extremeOnPhone?:boolean;
 /** Moving frames at one fixed half size, sharpened (device-tier.ts, SMOOTH_MOTION). */
 smooth?:boolean;
 onPlanets?:(names:string[])=>void;
 onSelect:(region:Region)=>void;onReady:()=>void;onError:()=>void;
 onAir?:(state:AirState)=>void;
 /** The viewer asks to leave an eye-level view (Escape) or reset (Home). */
 onRequest?:(request:'exit'|'reset')=>void;
 onHeading?:(degrees:number)=>void;
 /** Where the camera is, after each drawn frame (the map in the corner, mini-map.ts). */
 onWhere?:(where:Where)=>void;
 /** True once the walker has left the start of an eye-level place (WANDER), where its caption no longer applies; false
  * on entering a place. */
 onWander?:(away:boolean)=>void;
 /** Modelled cars for the garage (car-models.ts), still loading: they are added after the first frame; the traced cars
  * stand in for any missing. */
 cars?:Promise<CarModels|undefined>;
 /** A click or tap in an overview found a place to stand (walk-spot.ts), or the last one no longer applies. */
 onSpot?:(spot:WalkSpot|undefined)=>void;
 /** A part of the house that moves was tapped (moving-parts.ts), or the fire: what it stands for should flip. */
 onTouch?:(key:TouchKey)=>void;
 onMaterials?:(status:'loading'|'ready')=>void;
 /** iPhone Safari paints its status bar solid: the mean colour of the drawn row `edge.row()` CSS pixels from the canvas
  * top, as a CSS colour, at most every 300 ms after a new frame, so the bar can take the colour of the view below it.
  * WebGL only. */
 edge?:{row:()=>number;colour:(css:string)=>void};
 /** `?renderer=webgpu`: three's WebGPU renderer and its environment filter, loaded by the caller. Drawn with it are the
  * presets whose every shader it can build; so far that is Model. */
 webgpu?:WebGPUKit;
};
/** What the viewer needs from `three/webgpu`. */
export type WebGPUKit=Partial<LightingGPU>&{
 PhysicalLightingModel?:unknown;NodeMaterial?:new()=>T.Material;QuadMesh?:PostGPU['QuadMesh'];ao?:PostGPU['ao'];bloom?:PostGPU['bloom'];
 WebGPURenderer:new(options:{trackTimestamp?:boolean;antialias:boolean;powerPreference:'high-performance';requiredLimits?:Record<string,number>;/** Half floats: a canvas that shows above white (hdr.ts). */outputType?:T.TextureDataType})=>unknown;
 /** The graphics card's own buffer limits: the path tracer's scene passes WebGPU's default 128 MB per buffer. */
 limits?:Record<string,number>;
 PMREMGenerator:new(renderer:never)=>{fromScene(scene:T.Scene,sigma:number):{texture:T.Texture;dispose():void};dispose():void};
};
/** A dragged sun re-traces bounced light and the traced scene once it has been still this long (ms). */
const SUN_SETTLE=150;
/** A view is at rest once nothing has changed for this long (ms). */
const REST=110;
/** How long (ms) preparing the scene's shaders waits for the moments' files. */
const MOMENTS_WAIT=3000;
/** The resting picture is the average of this many frames while the fire burns: enough to smooth edges and shadows, few
 * enough that the flames stay flames (at 7 they blurred to a pale haze). Not under SAMPLED_FRAMES (post.ts), where the
 * WebGL renderer would change its samples on every frame. */
const FIRE_AVERAGE=3;
/** How far (m) the walker goes from where a place starts before its caption is taken down. */
const WANDER=1;
const OVERVIEW_LABEL='Interactive 3D model of Reitweg 25. Drag to orbit, pinch or scroll to zoom, click or tap a place to walk from it. Arrow keys rotate, plus and minus zoom, Home resets.';
const halton=(i:number,b:number)=>{let f=1,r=0;while(i>0){f/=b;r+=f*(i%b);i=Math.floor(i/b);}return r;};
const SITE_CENTER=new T.Vector3(-5,0,8),SITE_RADIUS=70;

export function createHouseViewer(host:HTMLDivElement,options:ViewerOptions){
 const chosen=tierFor(options.quality,undefined,options.extremeOnPhone),gpu=options.webgpu;
 const built=gpu?forWebGPU(chosen,new URLSearchParams(window.location.search).get('try')?.split(','),new URLSearchParams(window.location.search).get('without')?.split(',')):lacking(chosen,new URLSearchParams(window.location.search).get('without')?.split(',')),tier={...(options.smooth?smoothMotion(built):built)},realistic=tier.quality!=='model';
 // What the WebGPU renderer cannot draw yet is left out there: of the image passes all but corner shading, the averaging of still frames and the finish (post-gpu.ts).
 drawWithNodes(gpu?.tsl&&{...gpu.tsl,PhysicalLightingModel:gpu.PhysicalLightingModel});
 // Whether to try for a screen brighter than white (hdr.ts).
 const bright=tier.hdr&&!!gpu&&hdrWanted();
 // The WebGPU renderer is used through the calls the two share; where they differ, `gpu` decides.
 const compatible=!gpu&&realistic;
 const retained=options.session?.take(compatible);
 const renderer=retained??(gpu?new gpu.WebGPURenderer({trackTimestamp:new URLSearchParams(location.search).get('debug')==='perf',antialias:!realistic,powerPreference:'high-performance',requiredLimits:gpu.limits,...(bright?{outputType:T.HalfFloatType}:{})}):new T.WebGLRenderer({antialias:!realistic,alpha:false,stencil:false,powerPreference:'high-performance'})) as T.WebGLRenderer;
 // Floor views cut roofs at the wall height with per-material clipping.
 renderer.localClippingEnabled=true;
 renderer.setPixelRatio(Math.min(window.devicePixelRatio,tier.pixelRatio));
 // A traced view's light stays while the camera moves (carry.ts, LIGHT_CARRY): asked for until judged on a real graphics card.
 const carrying=tier.lightCarry&&new URLSearchParams(location.search).get('carry')!=='off';
 // `?soft=off`: three's filtered shadows, for comparison.
 const softened=tier.softShadows&&new URLSearchParams(location.search).get('soft')!=='off';
 // The WebGPU renderer keeps a shadow's redraw on the light: the viewer's own switch is passed on to the sun's.
 let sunShadow:T.DirectionalLightShadow|undefined;
 // three's shadow pass multiplies a cutout's texture alpha by its colour node's alpha; ours already holds the texture's
 // (shader-features.ts), so leaf cards would be cut by the alpha squared and cast next to nothing.
 if(gpu){const r=renderer as unknown as {_getShadowNodes:(m:T.Material&{map?:T.Texture|null;colorNode?:unknown})=>unknown},nodes=r._getShadowNodes.bind(r);r._getShadowNodes=m=>{const map=m.map;if(!m.colorNode||!map)return nodes(m);m.map=null;try{return nodes(m);}finally{m.map=map;}};}
 // three gives each instanced mesh of a few hundred its matrices in a buffer named after it, so no two share a shader;
 // as vertex attributes, as it does for larger ones, they share one (230 pipelines at Balanced otherwise).
 if(gpu)(renderer as unknown as {backend:{capabilities:{getUniformBufferLimit:()=>number}}}).backend.capabilities.getUniformBufferLimit=()=>0;
 if(gpu)Object.defineProperty(renderer.shadowMap,'needsUpdate',{set:(on:boolean)=>{if(on&&sunShadow)sunShadow.needsUpdate=true;},get:()=>!!sunShadow?.needsUpdate});
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=softened?T.BasicShadowMap:T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;renderer.shadowMap.needsUpdate=true;
 renderer.toneMapping=realistic?T.AgXToneMapping:T.ACESFilmicToneMapping;renderer.toneMappingExposure=.9;
 renderer.outputColorSpace=T.SRGBColorSpace;
 const canvas=renderer.domElement;
 if(retained){
  for(const k of Object.keys(canvas.dataset))if(k!=='engine')delete canvas.dataset[k];
  canvas.dataset.reused='true';
 }
 canvas.setAttribute('aria-label',OVERVIEW_LABEL);
 canvas.setAttribute('role','img');canvas.tabIndex=0;host.appendChild(canvas);
 // `?debug=perf`: what each pass costs the graphics card, what a frame costs the processor, how a trace progresses.
 let steer:MotionResolution|undefined;
 const perf=new URLSearchParams(location.search).get('debug')==='perf'?createPerfReadout(renderer,host,{quality:tier.quality,steered:built.steerMotion,get motionScale(){return steer?.scale??tier.motionScale;}}):undefined;
 // Extreme: moving frames at the largest scale that holds 60 frames a second, by the time between frames.
 const configureMotion=()=>{
  steer=undefined;
  if(tier.steerMotion)steer=createMotionResolution(tier.motionScale);
 };
 configureMotion();
 const timed=<R,>(label:string,work:()=>R):R=>perf?perf.time(label,work):work();
 const baked=(label:string,work:()=>boolean|undefined)=>{
  if(!perf)return work();
  // Sky updates report a completed swap only on the last frame. Time all intermediate directions too.
  if(label==='sky bake'&&bake?.baking)return perf.background(label,work);
  return perf.baked(label,work);
 };
 const scene=new T.Scene();scene.background=realistic?null:new T.Color('#edece5');
 const camera=realistic?new T.PerspectiveCamera(36,1,.1,3000):new T.OrthographicCamera(-35,35,25,-25,.1,450);
 camera.position.set(34,32,47);
 const touches=endStaleTouches(canvas),controls=new OrbitControls(camera,canvas);
 Object.assign(controls,{enableDamping:true,dampingFactor:.085,minDistance:4,maxDistance:320,minZoom:.45,maxZoom:5,maxPolarAngle:Math.PI/2-.05,minPolarAngle:.025,panSpeed:.8,rotateSpeed:.6,zoomToCursor:true,screenSpacePanning:true,zoomSpeed:.85});
 controls.touches.ONE=T.TOUCH.ROTATE;controls.touches.TWO=T.TOUCH.DOLLY_PAN;controls.target.set(-8,1,9);
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const rig=createCameraRig(camera,controls,reduced),orbit=paceOrbit(controls);
 // Background preparation is resumable between batches. Never hold scene changes
 // across this wait, as the next animation frame may need the original scene.
 const budget=backgroundBudget();
 const queue=()=>gpu?(renderer as unknown as {backend:{device?:{queue:Parameters<typeof budget.submitted>[0]}}}).backend.device?.queue:undefined;
 const waitForOrbit=async()=>{
  while(!disposed&&(orbit.busy(performance.now())||budget.busy))await new Promise(resolve=>setTimeout(resolve,60));
 };

 // Scene: house, setting and ground.
 const foliage=realistic?foliageMaterials(tier.trees):undefined;let season=initialSunStudy.day,study=initialSunStudy;
 const setting=realistic?landscapeContext({foliage,density:tier.farWoodland}):undefined;
 const model=buildHouseModel(realistic,setting?.group,foliage,false);scene.add(model.root);
 if(realistic){model.meadow.season(season);if(tier.quality==='balanced')model.meadow.thin(.6);}
 const meadow=meadowView(model.root,!!gpu,!new URLSearchParams(location.search).has('fullScene'));
 // While the snow lies whole or falls, a Christmas tree stands in the family room (christmas-tree.ts).
 const festive=realistic?christmasTree():undefined;if(festive)model.root.getObjectByName('ground-floor')?.add(festive.group);
 const stageGeometry=terrainWithPoolOpening(groundOpenings()),terrain=(x:number)=>realistic?-5*T.MathUtils.smoothstep(x,55,140):0;
 if(realistic){const p=stageGeometry.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,terrain(p.getX(i)));stageGeometry.computeVertexNormals();}
 const stageMaterial=realistic?new T.MeshPhysicalMaterial({color:'#a0b18d',roughness:1,specularIntensity:GRASS_SHEEN}):new T.MeshStandardMaterial({color:'#edece5',roughness:1});if(realistic)stageMaterial.userData.photo='lawn';
 const stage=new T.Mesh(stageGeometry,stageMaterial);stage.position.y=realistic?-.035:-.53;stage.receiveShadow=true;stage.name='surrounding-ground';scene.add(stage);
 // Beyond the garden's setting lies the country itself (open-country.ts), and the level ground ends there.
 // Bernrieder Park between the house and the lake (park.ts); `?park=shore` starts at one of its places.
 const farTrees=setting&&foliage&&tier.park?farTreeSheet(tier.park==='light'):undefined,park=farTrees&&foliage?createPark(scene,foliage,x=>terrain(x)-.035,()=>textures,farTrees,tier.park==='light'?PARK_LIGHT:PARK,tier.grass):undefined;
 const country=setting&&foliage?openCountry(x=>terrain(x)-.035,foliage,tier.farWoodland,park&&parkLand,farTrees):undefined,wholeStage=stage.geometry,nearStage=country?terrainWithPoolOpening(groundOpenings(),COUNTRY.from):undefined;
 if(nearStage){const p=nearStage.attributes.position;for(let i=0;i<p.count;i++)p.setY(i,terrain(p.getX(i)));nearStage.computeVertexNormals();}
 if(country&&setting){scene.add(country.group);setting.vegetation.add(country.woods);}
 const banks=country&&farBanks();if(banks)scene.add(banks.group);if(park)scene.add(park.group);
 // The churches, villages and woods round the lake (far-shore.ts).
 const lakeside=country&&farShore(farTrees,park&&parkLand.holds);if(lakeside)scene.add(lakeside.group);let placed=false;
 // Out in the park nothing traced is near enough to show (carry.ts, TRACED).
 const inPark=()=>!!park?.group.visible&&rig.eyeLevel&&Math.hypot(rig.camera.position.x,rig.camera.position.z)>TRACED.to;
 const showCountry=()=>{if(!country||!nearStage)return;country.show(!!place||level==='exterior');lakeside!.group.visible=placed&&country.visible;banks!.show(country.visible);if(park){park.group.visible=park.ready&&country.visible;TRACED.shown.value=park.group.visible?1:0;}stage.geometry=country.visible?nearStage:wholeStage;};

 // Light.
 let invalidate=()=>{};
 // Detailed and Extreme: ray-marched cumulus and their shadows (clouds.ts).
 const nodes=gpu?.tsl&&gpu.NodeMaterial&&gpu.QuadMesh&&gpu.CubeRenderTarget?{tsl:gpu.tsl,NodeMaterial:gpu.NodeMaterial,QuadMesh:gpu.QuadMesh,CubeRenderTarget:gpu.CubeRenderTarget}:undefined;
 const clouds=realistic&&tier.clouds?createClouds(renderer,nodes):undefined;
 const lighting=realistic?createLighting(renderer,scene,model.root,{shadowSize:tier.shadowSize,clouds,soft:softened,gpu:gpu?.SkyMesh?gpu as LightingGPU:undefined}):undefined;
 let sun:T.DirectionalLight,environment:{texture:T.Texture;dispose():void}|undefined;
 if(lighting){sun=lighting.sun;if(festive)lighting.lamps.add(festive.glow);lighting.apply(initialSunStudy);lighting.fitShadow(SITE_CENTER,SITE_RADIUS);}
 else{
  // The WebGPU renderer filters its environment once its device is ready (below).
  if(!gpu){const pmrem=new T.PMREMGenerator(renderer),room=new RoomEnvironment();environment=pmrem.fromScene(room,.05);room.dispose();pmrem.dispose();scene.environment=environment.texture;}
  scene.environmentIntensity=.3;scene.add(new T.HemisphereLight('#fffdf1','#b7bba7',1.5));
  sun=new T.DirectionalLight('#fff4de',2.4);sun.position.set(-25,55,25);sun.castShadow=true;sun.shadow.mapSize.set(tier.shadowSize,tier.shadowSize);
  Object.assign(sun.shadow.camera,{left:-60,right:65,top:65,bottom:-60,near:1,far:180});sun.shadow.bias=-.00015;sun.shadow.normalBias=.06;sun.shadow.radius=3;scene.add(sun);
 }

 // Directional shadows read only depth. Three recreates the map on filter
 // changes. Select R8 for unused color before it is allocated.
 {
  let map=sun.shadow.map;
  Object.defineProperty(sun.shadow,'map',{configurable:true,enumerable:true,get:()=>map,set:(next:typeof map)=>{
   if(next&&next.texture.format===T.RGBAFormat)next.texture.format=T.RedFormat;
   map=next;
  }});
 }

 // Materials: generated texture sets load after the first frame; the model is usable before.
 const waterTime={value:0};
 // Only the alpha-tested leaf atlas changes the coverage of the shadow casters.
 const textures=realistic?loadSurfaceTextures(tier.textureSize,renderer,coverage=>{if(disposed)return;if(coverage)renderer.shadowMap.needsUpdate=true;invalidate();},tier.scanned):undefined;
 if(textures){
  options.onMaterials?.('loading');
  finishSurfaces(model.root,textures,waterTime,tier.weathered,tier.relief);finishSurfaces(stage,textures,waterTime);
  finishFoliage(model.root,textures.get('leaves'),textures.get('bark'));
  if(tier.leafDetail&&foliage)detailLeaves(foliage);
  void textures.ready.then(()=>{if(disposed)return;options.onMaterials?.('ready');probes?.request();invalidate();});
 }

 // One draw per material and visibility pattern.
 // Keep only the two loose desks and stacks in the service aisle, and the furniture the Pilates studio clears, movable.
 const loose:T.Object3D[]=[];
 model.root.traverse(o=>{if(o.userData.coolingDesk||o.userData.coolingBooks||o.userData.studioLoose||o.userData.studioWall||o.userData.studioPost)loose.push(o);});
 const batches=batchStatic({root:model.root,states:model.stateCount,apply:model.applyState,rendered:model.rendered,externalRoots:[model.trees,...model.toggled,...loose,...(setting?[setting.vegetation]:[])]},plans[tier.quality==='extreme'?'detailed':tier.quality]);
 // The studio's post stands only while the studio has the middle wall out (studioWall below).
 for(const o of loose)if(o.userData.studioPost)o.visible=false;
 if(retained&&options.session){
  const reused=options.session.reuse(batches.meshes);
  if(perf)canvas.dataset.reusedBatches=String(reused);
 }
 if(perf)canvas.dataset.compiled=String(batches.compiled);
 // `?without=steady` writes every object on every frame, as before, to compare.
 const steady=gpu&&!new URLSearchParams(location.search).get('without')?.split(',').includes('steady')?createSteadyObjects(renderer,batches.meshes):undefined;
 // The roofs' packed snow (snow-slab.ts): made before the sky light takes the scene's materials, cut when snow first lies.
 const slabs=realistic?snowSlabs(model.root,()=>bake?.cover):undefined;
 // Snow blown against the gable walls (snow-drift.ts), cut again when a renovation changes what stands by them.
 const drifts=realistic?snowDrifts(model.root,model.footprints.outlines):undefined;
 // three draws only the far sides of walls into the sun's shadow map. A floor's edge or a corner of the room touches that
 // side of the wall, too close to count as shaded, and drew a sunlit line along every joint. Solid things now cast from
 // both sides.
 for(const b of batches.meshes)for(const m of materialsOf(b))if(!m.transparent&&!m.alphaTest)m.shadowSide=T.DoubleSide;
 // While snow lies, or falls, the pool is drained and under its winter cover (pool-cover.ts): the water's batch is hidden,
 // and with it the pool's mirror. By the date whatever the view, as the Christmas tree.
 const poolCover=realistic?buildPoolCover():undefined;if(poolCover)model.root.getObjectByName('flush-in-ground-pool')?.add(poolCover);
 const poolWater=batches.meshes.filter(b=>materialsOf(b).some(m=>m.userData.water));let poolShut=false;
 let world=defaultWorld;
 const groundSnow=()=>world.weather?.snow??(snowing?1:snowOn(study.day));
 const winterPool=()=>{
  const shut=!!poolCover&&study.enabled&&groundSnow()>0;if(poolCover)poolCover.visible=shut;
  if(!shut&&!poolShut)return;
  if(shut)poolWater.forEach(b=>{b.visible=false;});else batches.sync(model.stateOf(level,renovations));
  if(shut!==poolShut){poolShut=shut;renderer.shadowMap.needsUpdate=true;}
 };
 const pickables:T.Object3D[]=[...batches.meshes.filter(b=>b.userData.region)];
 model.root.traverse(o=>{if(o instanceof T.InstancedMesh&&o.userData.region)pickables.push(o);});
 const parts=movingParts(model.root);
 let level:Level='exterior',renovations=renovationState(),place:Place|'inspection'|'spot'|undefined;
 let services:{group:T.Group;clearFurniture?:boolean;clearStudio?:boolean;animate?:(now:number)=>void}|undefined;
 let onProjection:((camera:T.Camera,canvas:HTMLCanvasElement)=>void)|undefined;
 const bake=realistic&&tier.skyBake?bakeSkyVisibility(renderer,batches.meshes.filter(b=>[b.material].flat().every(m=>!m.transparent&&m.userData.photo!=='lawn')),[model.root,stage],tier.sunBounce?.55:.7,batches.meshes.filter(b=>materialsOf(b).every(m=>m.transparent&&!m.userData.water)),gpu?.tsl&&gpu.NodeMaterial?{tsl:gpu.tsl,NodeMaterial:gpu.NodeMaterial}:undefined):undefined;
 // Sunlight bounced indoors: the house itself, without trees and planting.
 // Renovations' batches, and those of the originals they replace, sit under their own groups (model.toggled): the guest
 // wing's west roof slope among them.
 const bounce=realistic&&tier.sunBounce?bakeSunBounce(batches.meshes.filter(b=>(b.parent===model.root||model.toggled.includes(b.parent!))&&[b.material].flat().every(m=>!m.transparent&&!m.alphaTest&&m.userData.photo!=='lawn')),[model.root,stage],sun,tier.sunBounce,tier.bounces):undefined;
 // Extreme: each main room reflects itself (room-probes.ts), baked in the whole-house view, trees drawn for each face.
 // `treesAway`: the trees stand as a room's face needed them, and must be set for the view before it is drawn again.
 let treesAway=false;
 const probes=realistic&&tier.roomProbes&&nodes?createRoomProbes(renderer,scene,[model.root],()=>batches.meshes.filter(b=>{for(let a:T.Object3D|null=b;a;a=a.parent)if(!a.visible)return false;return true;}),
  lens=>{treesAway=true;drawTrees(scene,[lens],2/ROOM_PROBES.size,lens);},nodes):undefined;
 let live:ReturnType<typeof createLiveTrace>|undefined=undefined;
 // The neighbors' buildings (neighbors.ts), outside only. No. 27's garden is part of the setting; its houses stand to
 // match it (neighbor-lot.ts).
 const neighbors=setting?neighborLotHouses():new T.Group();if(textures)finishSurfaces(neighbors,textures,waterTime,tier.weathered,tier.relief);
 {const floor=(x:number)=>stage.position.y+terrain(x);neighbors.add(setting?neighborVillage(floor,[21,23]):neighborHouses(floor));}scene.add(neighbors);
 // Sims Mode (sims.ts): the two figures, loaded the first time it is turned on and set off on their routines from the
 // start each time. The basement view leaves them out; the ground-floor cutaway, whichever of them is upstairs.
 let sims:{group:T.Group;routines:ReturnType<typeof createRoutines>;figures:Awaited<ReturnType<typeof loadSims>>['figures']}|undefined,simsOn=false,simsLoading=false;
 const showSims=()=>{if(sims)sims.group.visible=simsOn&&level!=='basement';};
 // Snow lies by the sun study's date (snow.ts), and with it the light changes. Not in the upper floor's section.
 // Snow mode (snowfall.ts): while it falls the snow lies whatever the date, under a closed sky. Turned on over bare
 // ground, or off, the ground eases to its new state (`settling`); the light changes at once.
 let snowing=false,settling=false,settledAt=0,snowfall:Snowfall|undefined,flakesReady=false,snowSeconds=0;
 // Rain mode (rainfall.ts): the sky closes as for snow, drops fall over the view, and what stands outdoors wets.
 let raining=false,rainfall:Rainfall|undefined,dropsReady=false,wetAt=0;
 // The chimney smokes while snow lies (smoke.ts, Extreme): made, and its shader compiled, the first winter.
 // The boiler's flue at the north gable steams as well, and in rain too (FLUE_VAPOUR).
 let smoke:Smoke|undefined,vapour:Smoke|undefined,smokeReady=false,smokeSeconds=0,steam=0;
 const lightFire=()=>{
  if(smoke||!tier.weathered||!falls)return;
  const chimney=scene.getObjectByName('chimney');if(!chimney)return;
  const top=new T.Box3().setFromObject(chimney),made=smoke=createSmoke(new T.Vector3((top.min.x+top.max.x)/2,top.max.y+.1,(top.min.z+top.max.z)/2),SMOKE,falls);
  const cap=scene.getObjectByName('flue-cap');
  if(cap){const at=new T.Box3().setFromObject(cap);vapour=createSmoke(new T.Vector3((at.min.x+at.max.x)/2,at.max.y+.05,(at.min.z+at.max.z)/2),FLUE_VAPOUR,falls);}
  void Promise.all([made.mesh,vapour?.mesh].map(m=>m?renderer.compileAsync(m,camera).catch(()=>{}):undefined)).then(()=>{smokeReady=true;changed();});
 };
 // Where lamplight reaches the outdoor air, for the flakes that fall through it (snowfall.ts): a little out from each
 // glazed opening with a lit room behind it, and at each garden light.
 const lampsOutdoors=()=>{
  const at:T.Vector3[]=[];scene.updateMatrixWorld(true);
  scene.traverse(o=>{if(o.name==='lamp-spill')at.push(o.localToWorld(new T.Vector3(0,1.3,0)));});
  for(const [x,z] of gardenLightPoints())at.push(new T.Vector3(x,GARDEN_LIGHTS.height,z));
  return at;
 };
 // Mist lies at daybreak under an open sky (mist.ts), once there is a post chain to draw it; the horizon's colour is the air's.
 let mistFor:((r:LightReading)=>void)|undefined;
 // The date, the hour and the weather show round the cut-away ground floor as round the whole house, so a change seen up
 // close is seen in the same conditions (James, 2026-12-23). The sky light's grid keeps the snow off the floors under
 // the house's roof. The roof's own packed snow stays with the roof.
 const outdoorLevel=()=>level==='exterior'||level==='ground';
 const snowNow=()=>study.enabled&&outdoorLevel()?groundSnow():0;
 const showSlabs=()=>slabs?.show(snow.amount>0&&level==='exterior');
 // The moments' own things: the stars, the seasons' and Christmas dressing and the fire. Built out of sight a while after
 // loading (precompile), so that their shaders are ready before the first is asked for; at once where one is asked for sooner.
 let stars:ReturnType<typeof import('./night-sky').nightSky>|undefined,decor:ReturnType<typeof import('./season-details').seasonDetails>|undefined,fire:ReturnType<typeof hearth>|undefined;
 const arrive=(group:T.Group)=>{group.visible=false;scene.add(group);};
 const kindle=()=>{if(!fire){fire=hearth();arrive(fire.group);}return fire;};
 let loadingStars:Promise<void>|undefined,loadingDecor:Promise<void>|undefined;
 const loadStars=()=>loadingStars??=import('./night-sky').then(m=>{if(disposed)return;stars=m.nightSky();arrive(stars.group);displayWorld();changed();}).catch(error=>{loadingStars=undefined;console.warn('Night sky',error);});
 // The dressing stands in the same light as the rooms it is in: their share of the sky, the sun's bounce, the lamps and the fire.
 const loadDecor=()=>loadingDecor??=import('./season-details').then(m=>{if(disposed)return;decor=m.seasonDetails();arrive(decor.group);lighting?.receive(decor.group);bake?.receive(decor.group);bounce?.receive(decor.group);displayWorld();changed();}).catch(error=>{loadingDecor=undefined;console.warn('Seasonal details',error);});
 const met=new Set<T.Object3D>();
 const displayWorld=()=>{
  const reading=lighting?.reading;if(!reading)return;
  const outside=outdoorLevel(),night=outside&&reading.elevation< -5;
  lighting?.deepen(world.mode==='stars'?STARLIT_SKY:1);
  if(night&&!stars)void loadStars();
  if(stars){
   stars.group.visible=night;
   const {moon,apparentElevation,date}=reading;
   const cover=snowing||raining?1:world.weather?.cover??0;
   const bodies=night?stars.set(date,study.day,apparentElevation,new T.Vector3(...sunDirection(moon.azimuth,moon.elevation)),moon.lit,cover,world.lines):[];
   options.onPlanets?.(bodies);
  }
  const dressed=['spring','autumn','winter','christmas'].includes(world.mode);
  if(dressed&&!decor)void loadDecor();
  if(decor){
   decor.group.visible=dressed&&outside;
   decor.show(world.mode,renovations.garage,renovations.nook,reading.exposure,renovations.east,level==='exterior');
  }
  if(world.fire)kindle();
  if(fire){fire.group.visible=!!world.fire&&outside;fire.reset();if(!fire.group.visible)lighting?.setFire(0);}
  // What shows for the first time is new to the rooms' reflections too: made ready for their faces before one is drawn.
  for(const o of [stars,decor,fire])if(o?.group.visible&&!met.has(o.group)){met.add(o.group);probes?.request(true);}
  if(parts.shown({summer:world.mode==='summer'&&outside}))parts.rest(renovations);
 };
 const wetTarget=()=>raining?1:world.mode==='autumn'?.58:world.mode==='spring'?.24:0;
 const relight=()=>{
  const lies=lighting?snowNow():0;if(!settling){snow.amount=lies;showSlabs();drifts?.show(snow.amount);}
  const r=lighting?.apply(study,lies,snowing||raining?1:world.weather?.cover??0);if(r)mistFor?.(r);if(r)festive?.show(study.enabled&&(world.mode==='christmas'||(world.mode==='manual'&&(snowing||snowOn(study.day)===1))),r.exposure,r.dusk);
  winterPool();displayWorld();
  return r;
 };
 // The Pilates studio's middle-wall switch, while it is open, wins over the Changes (which also take the wall out).
 let studioOpen:boolean|undefined;
 const studioWallShown=()=>{if(studioOpen===undefined)return false;const open=studioOpen;let moved=false;
  for(const o of loose){if(o.userData.studioWall&&o.visible===open){o.visible=!open;moved=true;}if(o.userData.studioPost&&o.visible!==open){o.visible=open;moved=true;}}
  return moved;};
 // The wall shaded the floor in the sky and room bakes too, so they are baked again.
 const renovationsMoved=()=>{renderer.shadowMap.needsUpdate=true;bake?.request();bounce?.request();probes?.request();live?.invalidate();};
 // Counts what changes what stands in the house, so that the dots look afresh for what hides them.
 let dotTurn=0;
 const applyState=()=>{
  dotTurn++;
  parts.shown({cut:level==='ground'});parts.rest(renovations);
  model.setLevel(level,renovations);studioWallShown();batches.sync(model.stateOf(level,renovations));winterPool();
  snow.cover(snowCovers(renovations));
  {const covers=snowCovers(renovations);drifts?.build((x,z)=>!model.footprints.indoors(x,z)&&!(renovations.kitchen&&insideEntrancePolygon(x,z,winterGardenOutline))&&!underCover(covers,x,.5,z));}
  if(lighting&&!settling&&snowNow()!==snow.amount)relight();showSlabs();drifts?.show(snow.amount);
  displayWorld();if(lighting?.reading)mistFor?.(lighting.reading);stage.visible=level!=='basement';showCountry();neighbors.visible=level==='exterior';showSims();renderer.shadowMap.needsUpdate=true;
  if(bake)bake.outdoors=level==='exterior';
  bake?.request();bounce?.request();probes?.request();live?.invalidate();invalidate();
 };
 applyState();
 const grass=realistic&&tier.grass?eyeLevelGrass(scene,[...batches.meshes,stage]):undefined;
 // The distant land (alpine-terrain.ts) stays centred under the camera; at rest it is rebuilt for the camera's height,
 // which the path tracer and photographs read.
 const panorama=scene.getObjectByName('alpine-panorama') as T.Mesh|undefined,panoramaAt=new T.Vector3();
 if(panorama)panorama.onBeforeRender=(_r,_s,view)=>{if(view!==rig.camera)return;panorama.position.set(view.position.x,0,view.position.z);panorama.updateMatrixWorld();};
 // Only the main exterior draw may narrow geometry. The canonical scene
 // remains complete for shadows, the pool, the room probes and the tracer.
 const accelerated=!new URLSearchParams(location.search).has('fullScene');
 const coverage=accelerated?overview(batches.meshes,true):undefined;
 const prepareOverview=async()=>{
  if(!coverage)return;
  do{
   await new Promise(resolve=>setTimeout(resolve,0));
   await waitForOrbit();
   if(disposed)return;
  }while(!coverage.prepare(4));
 };
 if(panorama){panorama.userData.changed=()=>{if(!disposed)invalidate();};void (panorama.userData.load as ()=>Promise<void>)().catch(()=>{});}
 void country?.load().then(async land=>{
  if(disposed)return;
  if(park){
   await Promise.all([park.load(land),farTrees!.load()]);if(disposed)return;clouds?.shade([park.group]);snowSurfaces([park.group]);
   const start=new URLSearchParams(location.search).get('park')??wantPark;if(start&&start in parkPlaces)visitPark(start as ParkPlace);
  }
  clouds?.shade([country.group]);snowSurfaces([country.group]);showCountry();live?.invalidate();invalidate();
  // Bernried stands on the ground as it is drawn: the park's, else the country's, eased out of the garden's.
  const ground=(x:number,z:number)=>park&&parkLand.covers(x,z)?park.groundAt(x,z):villageLand(x,z,T.MathUtils.lerp(terrain(x)-.035,land(x,z),T.MathUtils.smoothstep(Math.max(Math.abs(x),Math.abs(z)),COUNTRY.from,COUNTRY.from+COUNTRY.ease)));
  await Promise.all([lakeside!.load(ground),banks!.load(panorama)]);if(disposed)return;
  lakeside!.group.add(countryRoads((x,z)=>park&&parkLand.covers(x,z)?park.groundAt(x,z):country.drawnAt(x,z),banks!.drawnAt));
  placed=true;clouds?.shade([lakeside!.group]);snowSurfaces([lakeside!.group,banks!.group]);showCountry();live?.invalidate();invalidate();},()=>{});
 const horizon=accelerated&&panorama?horizonRange(panorama):undefined;
 let leaves:Awaited<ReturnType<typeof leafDraws>>;
 clouds?.shade([scene]);
 // Snow lies on every lit material, the sky light's among them (snow.ts).
 if(realistic)snowSurfaces([scene]);
 // Walking at eye level: W A S D (Shift to run) on computers, the joysticks on phones.
 const walker=createWalker(rig.lens,()=>[...batches.meshes,stage,...park?.walkable??[]]),walkInput:WalkInput={forward:0,strafe:0,run:false},lookRate={x:0,y:0};
 // A clicked spot to walk from (walk-spot.ts), and whoever draws its marker over the view.
 const spots=createSpotFinder(()=>[...batches.meshes,stage,...park?.walkable??[]],()=>[stage,...park?.walkable??[]]);
 let spot:WalkSpot|undefined,onSpotMoved:((x:number,y:number,tilt:number)=>void)|undefined;
 const showSpot=(next:WalkSpot|undefined)=>{if(next===spot)return;spot=next;options.onSpot?.(next);};
 const moveSpot=()=>{
  if(!spot||!onSpotMoved)return;
  const rect=canvas.getBoundingClientRect(),p=new T.Vector3(...spot.feet).project(camera),down=-camera.getWorldDirection(new T.Vector3()).y;
  onSpotMoved(rect.left+(p.x+1)/2*rect.width,rect.top+(1-p.y)/2*rect.height,down);
 };
 const walkAnchor=new T.Vector3(),skyAnchor=new T.Vector3(),placeStart=new T.Vector3();let joystick=false,room=1,roomTarget=1,wandered=false;

 // Rain and snow fall as nodes there too (falling.ts).
 let shows:ReturnType<typeof createPostGPU>|undefined;
 const falls=gpu?.tsl&&gpu.NodeMaterial?{tsl:gpu.tsl,NodeMaterial:gpu.NodeMaterial,over:(o:T.Object3D,c:T.Camera)=>shows?.over(o,c)}:undefined;
 const image={lamps:()=>lighting?.reading?.dusk??0,samples:tier.samples,ao:tier.ao,bloom:tier.bloom,mist:tier.mist};
 if(realistic&&gpu?.tsl&&nodes)shows=createPostGPU(renderer,scene,camera,{...image,crisp:tier.crisp||built.steerMotion,sharpen:()=>tier.crisp,lens:tier.lens&&lighting?{sun:lighting.sun}:undefined,contact:tier.weathered,wetMirror:tier.wetMirror,glowLamps:tier.lampGlow?lampsOutdoors():undefined,temporal:tier.temporal&&new URLSearchParams(location.search).get('taa')!=='off',hdr:()=>bright&&!plain?HDR.peak:0},{tsl:gpu.tsl,ao:gpu.ao,bloom:gpu.bloom,NodeMaterial:nodes.NodeMaterial,QuadMesh:nodes.QuadMesh});
 const post:Post|undefined=shows??(realistic?createPost(renderer,scene,camera,image):undefined);
 if(post){mistFor=r=>{if(scene.fog){
  const outdoors=study.enabled&&outdoorLevel(),lies=outdoors&&!snowing&&!raining?Math.max(world.mode==='autumn'?.38:0,mistAmount(r.apparentElevation,study.minutes,study.day)):0;
  // The lamps' glow hangs in mist, rain and falling snow, and faintly in any night's air (mist.ts).
  post.setMist(lies,scene.fog.color,outdoors?r.dusk*Math.max(lies,snowing||raining?1:0,AIR_GLOW.clear):0);}};if(lighting?.reading)mistFor(lighting.reading);}
 // Extreme: the pool mirrors the scene (pool-reflection.ts).
 const poolTrees=tier.poolMirror?treeReflection(scene):undefined;
 const poolGrass=tier.poolMirror?meadowView(model.root,!!gpu):undefined;
 const reflect=(lens:T.Camera)=>{
  const draw=()=>renderer.render(scene,lens);
  if(!poolTrees||!poolGrass||renderer.shadowMap.needsUpdate){draw();return;}
  poolTrees.draw(lens,()=>poolGrass.draw(lens,draw));
 };
 const mirror=tier.poolMirror&&camera instanceof T.PerspectiveCamera?createPoolReflection(renderer,scene,camera,batches.meshes.filter(b=>materialsOf(b).some(m=>hasShaderFeature(m,'pool-water'))),model.solidWalls,reflect):undefined;
 if(post)perf?.watch(post.passes);
 // Extreme: path tracing takes over the view while the camera rests.
 live=tier.liveTrace&&lighting&&shows&&camera instanceof T.PerspectiveCamera?createLiveTrace({renderer,scene,camera,lighting,waitForOrbit}):undefined;
 // Its surface colours sharpen the traced image (albedo-pass.ts); added before the shaders are compiled ahead.
 if(live)addAlbedoOutput(scene);
 const breeze=lighting?createBreeze(scene,{invalidate:()=>invalidate(),onState:s=>options.onAir?.(s)}):undefined;

 // Frame scheduling: moving frames are fast; still frames refine, then rendering stops.
 let stir=0,lastChange=performance.now(),needsFrame=true,visible=true,disposed=false,frame=0,ready=false,previous=performance.now(),heading=NaN,resting=false;
 // A panel or dialog over the view: path tracing waits until it closes, so the interface keeps the graphics card.
 let interfaceOpen=false,presented=0;
 // When this rest's first cleaned traced image was shown (0: not yet), and whether a carried one stood in before it.
 let fadeFrom=0,carried=false;
 // `plain`: a still image is being drawn for a file, which holds no light above white.
 let plain=false;
 // Moving frames drawn in a row, for their jitter.
 let moved=0,gathered=0;
 // Another app in front: tracing and the background bakes wait, so the rest of the computer keeps the processor and
 // graphics card. Returning carries on where they left off.
 let elsewhere=false;const away=()=>{elsewhere=true;},back=()=>{elsewhere=false;};
 window.addEventListener('blur',away);window.addEventListener('focus',back);
 // Moving frames draw at the tier's motion scale, or Extreme's steered one; the first still frame is back at full
 // resolution.
 let drawnLow=false,drawnScale=1,sunSettle:ReturnType<typeof setTimeout>|undefined,cloudSettle:ReturnType<typeof setTimeout>|undefined;const scaleFor=(moving:boolean)=>moving?(steer?.scale??tier.motionScale):1;
 const sizePost=(moving:boolean)=>{const {width,height}=host.getBoundingClientRect();if(!width||!height)return;drawnLow=moving;drawnScale=scaleFor(moving);canvas.dataset.scale=String(drawnScale);post?.setSize(width,height,renderer.getPixelRatio()*drawnScale);};
 // Whether anything but the view has changed since the last frame drawn (steady-objects.ts).
 let stale=true;
 const changed=()=>{lastChange=performance.now();post?.reset();live?.reset();fadeFrom=0;carried=false;needsFrame=stale=true;resting=false;};
 const redraw=()=>{post?.reset();needsFrame=stale=true;},onlyView=(change:()=>void)=>{const was=stale;change();stale=was;},turned=()=>onlyView(changed);
 invalidate=changed;
 // A finished bake changes the light, not the view: a resting view stays at rest, so it redraws at full resolution with
 // its shading in place and refines from there, instead of dropping to a moving frame first. Extreme's tracer restarts
 // as for any change, once the fully lit view has refined.
 const relit=()=>{const since=lastChange;probes?.request();changed();if(performance.now()-since>REST)lastChange=since;};
 const size=()=>{
  const {width,height}=host.getBoundingClientRect();if(!width||!height)return;
  // A running path trace keeps its own resolution; only the canvas's CSS size follows.
  renderer.setSize(width,height);post?.setSize(width,height,renderer.getPixelRatio()*scaleFor(drawnLow));mirror?.setSize(width*renderer.getPixelRatio(),height*renderer.getPixelRatio());rig.resize(width,height);changed();
 };
 const observer=new ResizeObserver(size);observer.observe(host);
 const visibility=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)changed();});visibility.observe(host);
 controls.addEventListener('start',()=>{orbit.moved(performance.now());rig.cancel();turned();});
 controls.addEventListener('change',()=>{orbit.moved(performance.now());rig.project();turned();});

 const fitShadowToView=()=>{
  if(!lighting)return;
  if(rig.eyeLevel){const f=new T.Vector3();rig.lens.getWorldDirection(f);f.y=0;f.normalize();lighting.fitShadow(rig.lens.position.clone().addScaledVector(f,18).setY(park?.group.visible?Math.min(0,park.groundAt(rig.lens.position.x,rig.lens.position.z)):0),34);}
  else lighting.fitShadow(SITE_CENTER,SITE_RADIUS);
 };
 const fadeIn=()=>{if(!reduced)canvas.animate([{opacity:0},{opacity:1}],{duration:420,easing:'ease-out'});};
 const framing=(key:Viewpoint):Framing=>{
  const v=viewpoints[key],narrow=host.getBoundingClientRect().width<768;
  const position=new T.Vector3(...(key==='courtyard'&&narrow&&!realistic?[9,43,61] as const:v.position)),target=new T.Vector3(...(key==='courtyard'&&narrow&&!realistic?[-10,1,8] as const:v.target));
  if(level==='basement')target.y=-2;
  return {target,direction:position.sub(target),span:v.span,exterior:level==='exterior',reach:'reach' in v?v.reach:undefined,fov:'fov' in v?v.fov:undefined};
 };
 const leaveEyeLevel=()=>{if(!place)return;place=undefined;showCountry();pressed.clear();Object.assign(walkInput,{forward:0,strafe:0,run:false});lookRate.x=lookRate.y=0;room=roomTarget=1;lighting?.setRoom(1);if(grass){grass.hide();live?.invalidate();}fitShadowToView();};
 const standAt=(id:Place|'inspection'|'spot',p:{position:number[];target:number[]})=>{
   showSpot(undefined);
   place=id;showCountry();
   rig.enterEyeLevel(new T.Vector3(...p.position),new T.Vector3(...p.target));walker.reset();walkAnchor.copy(rig.lens.position);placeStart.copy(rig.lens.position);wandered=false;options.onWander?.(false);
   room=roomTarget=roomExposure(walker.openness());skyAnchor.copy(rig.lens.position);lighting?.setRoom(room);fitShadowToView();if(grass){grass.showAround(rig.lens.position);live?.invalidate();}fadeIn();
   canvas.setAttribute('aria-label','Eye-level view. W, A, S and D walk; Shift runs. Drag or use arrow keys to look around. Pinch or scroll to zoom. Escape returns to the overview.');
 };
 const view=(key:Viewpoint|Place,instant=false)=>{
  steer?.forget();showSpot(undefined);
  if(world.mode==='christmas'&&key==='dining'){
   standAt(key,renovations.nook?{position:[1.19,1.62,5.13],target:[3.32,1.02,6.61]}:{position:[1.25,1.62,3.17],target:[3.32,1.02,1.34]});
  }else if(world.mode==='christmas'&&key==='living'){
   standAt(key,{position:renovations.nook?[1.35,1.6,7.85]:[3.45,1.62,5.92],target:[4.1,1.09,8.6]});
  }else if(key in places)standAt(key as Place,places[key as Place]);
  else{
   const wasEye=!!place;leaveEyeLevel();
   rig.frame(framing(key as Viewpoint),instant||wasEye);if(wasEye)fadeIn();
   canvas.setAttribute('aria-label',OVERVIEW_LABEL);
  }
  changed();
 };
 let wantPark:ParkPlace|undefined;
 /** Stands at a place in the park, once it is there. */
 const visitPark=(id:ParkPlace)=>{
  if(!park)return;if(!park.ready){wantPark=id;return;}
  const {at:[x,z],to:[a,b],up}=parkPlaces[id];standAt('court',{position:[x,park.groundAt(x,z)+1.65,z],target:[a,park.groundAt(a,b)+up,b]});
 };
 /** Remembers where the view stands, on foot too; the function returned goes back there. */
 const keepView=()=>{
  showSpot(undefined);const pose=rig.snapshot(),label=canvas.getAttribute('aria-label'),start=place;
  const eye=rig.lens.position.clone(),aim=rig.lens.getWorldDirection(new T.Vector3()).add(eye),zoom=rig.lens.zoom;
  return ()=>{
   if(disposed)return;
   showSpot(undefined);leaveEyeLevel();
   if(start){standAt(start,{position:eye.toArray(),target:aim.toArray()});rig.lens.zoom=zoom;rig.project();}
   else rig.restore(pose);
   if(label)canvas.setAttribute('aria-label',label);
   fitShadowToView();changed();
  };
 };
 const focus=(x:number,z:number,y:number,span:number)=>{showSpot(undefined);leaveEyeLevel();rig.frame({target:new T.Vector3(x,y,z),direction:new T.Vector3(-8,12,10),span,exterior:false});changed();};

 // The parts that move when tapped (moving-parts.ts). While one does, its resting copies stay out of sight.
 const meshShown=(o:T.Object3D|null)=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};
 let shadowAt=0;
 const setParts=(moved:MovingPart[],next:RenovationState)=>{
  const before=new Set(batches.meshes.filter(meshShown));renovations={...next};
  model.setRenovations(renovations);studioWallShown();batches.sync(model.stateOf(level,renovations));winterPool();
  for(const b of batches.meshes)if(b.visible&&!before.has(b)&&meshShown(b))b.visible=false;
  const eye=rig.lens.position;
  for(const p of moved){
   p.group.updateWorldMatrix(true,false);
   const open=parts.open(p,renovations);parts.start(p,open);p.step=undefined;
   if(!open||!rig.eyeLevel||!p.moving.aside)continue;
   // Whoever stands where it opens steps aside.
   const at=p.group.worldToLocal(eye.clone()),to=at.y>0&&at.y<2.4?p.moving.aside(at.x,at.z):undefined;
   if(!to)continue;
   // The eye turns with the step, so that the part stays in view.
   const end=p.group.localToWorld(new T.Vector3(to[0],at.y,to[1])),aim=p.group.localToWorld(new T.Vector3(...p.moving.dot[1])).sub(end).normalize(),now=rig.lens.getWorldDirection(new T.Vector3());
   const around=Math.atan2(aim.x,aim.z)-Math.atan2(now.x,now.z);
   p.step={by:end.sub(eye),turn:[-Math.atan2(Math.sin(around),Math.cos(around)),Math.asin(now.y)-Math.asin(aim.y)],done:0};
  }
  dotTurn++;live?.invalidate();changed();
 };
 const movePartsOn=(dt:number,time:number)=>{
  const arrived=parts.step(dt,renovations);
  for(const {step:s} of parts.parts)if(s&&s.done<1){
   const was=smooth(s.done,0,1);s.done=Math.min(1,s.done+dt/STEP_ASIDE);const now=smooth(s.done,0,1);
   rig.lens.position.addScaledVector(s.by,now-was);rig.lookBy(s.turn[0]*(now-was),s.turn[1]*(now-was));rig.lens.updateMatrixWorld();
  }
  if(time-shadowAt>60||arrived){shadowAt=time;renderer.shadowMap.needsUpdate=true;}
  if(arrived){dotTurn++;parts.rest(renovations);batches.sync(model.stateOf(level,renovations));winterPool();renovationsMoved();changed();}else redraw();
 };
 const sightAt=(x:number,y:number)=>{const rect=canvas.getBoundingClientRect(),ray=new T.Raycaster();ray.setFromCamera(new T.Vector2((x-rect.left)/rect.width*2-1,-(y-rect.top)/rect.height*2+1),rig.camera);return ray.ray;};
 /** The moving part under a point of the page, if nothing solid stands before it. */
 const partAt=(x:number,y:number)=>{
  if(onProjection||!options.onTouch||!parts.parts.length)return undefined;
  const line=sightAt(x,y),hit=parts.hit(line);return hit&&spots.clear(line,hit.distance-.03,hit.part.targets)?hit.part:undefined;
 };
 /** Whether there is a fire to light: the family room shows and has light to be lit by. */
 const fireThere=()=>!!lighting?.reading&&outdoorLevel();
 /** What a tap at a point of the page works. */
 const touchAt=(x:number,y:number):TouchKey|undefined=>{
  const part=partAt(x,y);if(part)return part.moving.key;
  if(onProjection||!options.onTouch||!fireThere())return undefined;
  const line=sightAt(x,y),at=line.intersectBox(FIREBOX,new T.Vector3());
  return at&&spots.clear(line,at.distanceTo(line.origin)-.03)?'fire':undefined;
 };
 /** Where the hints' dots stand on the page. One shows where its part is in plain sight and large enough to tap. */
 let onDots:((dots:PartDot[])=>void)|undefined;const dotSeen=new Set<TouchKey>(),dotSight=new Map<TouchKey,{at:number;view:string;clear:boolean}>(),dotPoint=new T.Vector3(),dotEye=new T.Vector3();
 const moveDots=(now=performance.now())=>{
  if(!onDots)return;
  const camera=rig.camera,rect=canvas.getBoundingClientRect(),view=[...camera.matrixWorld.elements,...camera.projectionMatrix.elements,level,dotTurn].join();
  const dotAt=(key:TouchKey,label:string,world:T.Vector3,there:boolean,own:T.Object3D[]=[])=>{
   const depth=dotEye.copy(world).applyMatrix4(camera.matrixWorldInverse).z,{x,y}=dotPoint.copy(world).project(camera);
   const metre=(camera instanceof T.PerspectiveCamera?camera.projectionMatrix.elements[5]/Math.max(.1,-depth):camera.projectionMatrix.elements[5])*rect.height/2;
   // The fire's dot comes first, then what is near by and toward the middle of the view; one that shows keeps its place
   // while others come close.
   return {key,label,world,own,x:(x+1)/2*rect.width,y:(1-y)/2*rect.height,near:key==='fire'?0:(1+Math.hypot(x,y))/metre*(dotSeen.has(key)?.8:1),
    fits:there&&!onProjection&&depth<-.3&&metre>DOT_SCALE&&Math.abs(x)<.97&&Math.abs(y)<.97};
  };
  // Two versions of a gate can share a key: only the one that is there has a dot.
  const dots=[...parts.parts.filter(parts.present).map(p=>{
   const at=p.active?p.t:parts.open(p,renovations)?1:0,[a,b]=p.moving.dot;
   p.group.updateWorldMatrix(true,false);const world=p.group.localToWorld(new T.Vector3(a[0]+(b[0]-a[0])*at,a[1]+(b[1]-a[1])*at,a[2]+(b[2]-a[2])*at));
   return dotAt(p.moving.key,p.moving.labels[parts.open(p,renovations)?1:0],world,!p.active,p.targets);
  }),dotAt('fire',world.fire?'Put out the fire':'Light the fire',FIRE_DOT,fireThere())];
  // Whether something stands before a dot takes a sight line through the whole house: a millisecond's worth of them a
  // frame, the longest ago first, and none for a view that holds still. Frames follow until every one is up to date.
  const order=dots.filter(d=>d.fits).sort((a,b)=>a.near-b.near),stale=order.filter(d=>dotSight.get(d.key)?.view!==view).sort((a,b)=>(dotSight.get(a.key)?.at??0)-(dotSight.get(b.key)?.at??0)),until=performance.now()+1;
  while(stale.length&&performance.now()<until){
   const {key,x,y,world,own}=stale.shift()!,line=sightAt(rect.left+x,rect.top+y);
   dotSight.set(key,{at:now,view,clear:spots.clear(line,world.distanceTo(line.origin)-.05,own)});
  }
  if(stale.length)needsFrame=true;
  const taken:[number,number][]=[];dotSeen.clear();
  for(const {key,x,y} of order)if(taken.length<DOTS&&dotSight.get(key)?.clear&&!taken.some(([a,b])=>Math.hypot(a-x,b-y)<DOT_GAP)){dotSeen.add(key);taken.push([x,y]);}
  onDots(dots.map(({key,label,x,y,fits})=>({key,label,x:rect.left+x,y:rect.top+y,seen:fits&&dotSeen.has(key)})));
 };

 // Eye-level look-around and pinch; overview input is OrbitControls'.
 const pointers=new Map<number,[number,number]>();let pinch=0,press:[number,number]=[0,0],several=false,hoverAt=0;
 const down=(e:PointerEvent)=>{several=!e.isPrimary;press=[e.clientX,e.clientY];if(!rig.eyeLevel)return;pointers.set(e.pointerId,[e.clientX,e.clientY]);canvas.setPointerCapture(e.pointerId);if(pointers.size===2){const [a,b]=[...pointers.values()];pinch=Math.hypot(a[0]-b[0],a[1]-b[1]);}};
 const move=(e:PointerEvent)=>{
  // A mouse over what a tap works shows a hand.
  if(e.pointerType==='mouse'&&!e.buttons&&performance.now()-hoverAt>80){hoverAt=performance.now();canvas.style.cursor=touchAt(e.clientX,e.clientY)?'pointer':'';}
  if(!rig.eyeLevel||!pointers.has(e.pointerId))return;
  const last=pointers.get(e.pointerId)!;pointers.set(e.pointerId,[e.clientX,e.clientY]);
  if(pointers.size===2){const [a,b]=[...pointers.values()],d=Math.hypot(a[0]-b[0],a[1]-b[1]);if(pinch>0)rig.zoomBy(d/pinch);pinch=d;turned();return;}
  const k=.0042/rig.lens.zoom;rig.lookBy((e.clientX-last[0])*k,(e.clientY-last[1])*k);turned();
 };
 const up=(e:PointerEvent)=>{
  pointers.delete(e.pointerId);pinch=0;
  if(onProjection||e.type==='pointercancel'||several||e.button!==0||Math.hypot(e.clientX-press[0],e.clientY-press[1])>(e.pointerType==='touch'?10:5))return;
  const touched=touchAt(e.clientX,e.clientY);if(touched){options.onTouch?.(touched);return;}
  if(rig.eyeLevel)return;
  const ray=new T.Raycaster();ray.ray.copy(sightAt(e.clientX,e.clientY));ray.camera=rig.camera;
  const hit=ray.intersectObjects(pickables,false).find(h=>{for(let o:T.Object3D|null=h.object;o;o=o.parent)if(!o.visible)return false;return true;});
  const found=spots.pick(ray.ray,neighbors.visible?neighbors.children:[]),region=hit?.object.userData.region as Region|undefined;
  showSpot(found);
  // A click on open ground asks for a walk; the house's parts name themselves as well.
  if(region&&!(found&&region==='grounds'))options.onSelect(region);
 };
 const wheel=(e:WheelEvent)=>{if(!rig.eyeLevel)return;e.preventDefault();rig.zoomBy(e.deltaY<0?1.08:1/1.08);turned();};
 const key=(e:KeyboardEvent)=>{
  if(onProjection&&(e.key==='Home'||e.key==='Escape'))return;
  if(e.key==='Escape'&&rig.eyeLevel){options.onRequest?.('exit');return;}
  if(e.key==='Home'){e.preventDefault();options.onRequest?.('reset');return;}
  const arrows:Record<string,[number,number]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
  if(arrows[e.key]){e.preventDefault();const [x,y]=arrows[e.key];if(rig.eyeLevel)rig.lookBy(x*.1,y*.08);else{rig.orbitBy(x*.14,y*.1);orbit.moved(performance.now());}turned();return;}
  if(['+','=','-'].includes(e.key)){e.preventDefault();rig.zoomBy(e.key==='-'?.85:1.18);if(!rig.eyeLevel)orbit.moved(performance.now());turned();}
 };
 const pressed=new Set<string>(),walkKeys:Record<string,[number,number]>={w:[1,0],s:[-1,0],a:[0,-1],d:[0,1]};
 const syncWalk=()=>{if(joystick)return;let f=0,r=0;for(const k of pressed){f+=walkKeys[k][0];r+=walkKeys[k][1];}walkInput.forward=Math.sign(f);walkInput.strafe=Math.sign(r);};
 const typing=(e:KeyboardEvent)=>{const t=e.target as HTMLElement|null;return !!t&&(t.tagName==='INPUT'||t.tagName==='TEXTAREA'||t.tagName==='SELECT'||t.isContentEditable);};
 const walkDown=(e:KeyboardEvent)=>{if(!rig.eyeLevel||e.metaKey||e.ctrlKey||e.altKey||typing(e))return;const k=e.key.toLowerCase();walkInput.run=e.shiftKey;if(!(k in walkKeys))return;e.preventDefault();pressed.add(k);syncWalk();turned();};
 const walkUp=(e:KeyboardEvent)=>{walkInput.run=e.shiftKey;if(pressed.delete(e.key.toLowerCase()))syncWalk();};
 const walkBlur=()=>{pressed.clear();syncWalk();};
 window.addEventListener('keydown',walkDown);window.addEventListener('keyup',walkUp);window.addEventListener('blur',walkBlur);
 const lost=(e:Event)=>{e.preventDefault();options.onError();};
 canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);
 canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);canvas.addEventListener('wheel',wheel,{passive:false});canvas.addEventListener('keydown',key);

 const north=new T.Vector3(...sunDirection(0,0)).normalize(),a=new T.Vector3(),b=new T.Vector3(),buffer=new T.Vector2();
 const reportHeading=()=>{
  if(!options.onHeading)return;
  const view=rig.camera,origin=rig.eyeLevel?view.position.clone().add(view.getWorldDirection(a).multiplyScalar(5)):controls.target;
  a.copy(origin).project(view);b.copy(origin).add(north).project(view);
  const deg=Math.atan2(b.x-a.x,b.y-a.y)*180/Math.PI;
  if(!(Math.abs(deg-heading)<.5)){heading=deg;options.onHeading(deg);}
 };
 // Looking straight down, the way ahead is the top of the picture.
 const reportWhere=()=>{
  if(!options.onWhere)return;
  const view=rig.camera,at=view.position;view.getWorldDirection(a);if(Math.hypot(a.x,a.z)<.05)a.set(0,1,0).applyQuaternion(view.quaternion);
  options.onWhere({x:at.x,y:at.y,z:at.z,heading:Math.atan2(a.z,a.x),target:rig.eyeLevel?undefined:[controls.target.x,controls.target.z]});
 };
 let moving=false;
 const render=(now:number)=>{
  if(disposed)return;frame=requestAnimationFrame(render);
  if(!perf)draw(now);else{moving=false;perf.begin();try{draw(now);}finally{
   canvas.dataset.baking=[bake?.baking?'sky':'',bounce?.baking?'bounce':'',probes?.baking?'rooms':''].filter(Boolean).join(',')||'none';
   perf.end(moving);
  }}
  if(options.edge&&!gpu&&renderer.info.render.frame!==edgeFrame&&now-edgeAt>300){edgeFrame=renderer.info.render.frame;edgeAt=now;sampleEdge(options.edge);}
 };
 // Read right after drawing, while the drawn frame is still in the default framebuffer.
 let edgeFrame=-1,edgeAt=-Infinity,edgeRow:Uint8Array|undefined;
 const sampleEdge=(edge:NonNullable<ViewerOptions['edge']>)=>{
  const gl=renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,scale=h/Math.max(1,canvas.clientHeight);
  const y=h-1-Math.min(h-1,Math.max(0,Math.round(edge.row()*scale)));
  if(!edgeRow||edgeRow.length!==w*4)edgeRow=new Uint8Array(w*4);
  renderer.setRenderTarget(null);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,y,w,1,gl.RGBA,gl.UNSIGNED_BYTE,edgeRow);
  let r=0,g=0,b=0;for(let i=0;i<edgeRow.length;i+=4){r+=edgeRow[i];g+=edgeRow[i+1];b+=edgeRow[i+2];}
  if(r+g+b===0)return;// a frame not drawn yet, while the scene is still being built
  edge.colour(`rgb(${Math.round(r/w)} ${Math.round(g/w)} ${Math.round(b/w)})`);
 };
 // Both the plain model and the photographic scene share this scope.
 // Never replace the canonical scene during a shadow update.
 const canCull=()=>level==='exterior'&&!renderer.shadowMap.needsUpdate;
 const canTrim=()=>!rig.eyeLevel&&canCull();
 const drawOverview=(renderView:()=>void)=>{
  if(perf){canvas.dataset.skippedDraws='0';canvas.dataset.partialTrees='0';}
  if(!coverage||!canCull())return meadow.draw(camera,renderView);
  // From a room use only fully covered cells behind solid wall faces.
  // Windows, doorways, near-plane crossings and the horizon stay intact.
  if(rig.eyeLevel)return coverage.draw(camera,()=>meadow.draw(camera,renderView,coverage.blocked));
  const drawView=()=>meadow.draw(camera,renderView,coverage.blocked);
  const plants=()=>{if(leaves)leaves.draw(camera,drawView,coverage);else drawView();};
  coverage.draw(camera,()=>{if(horizon&&camera instanceof T.PerspectiveCamera)horizon(camera,plants);else plants();});
  if(perf){canvas.dataset.skippedDraws=String(coverage.skipped);canvas.dataset.partialTrees=String(leaves?.partial??0);}
 };
 let cloudClock=0,sweeping=false,swept=false;
 // A cloud that came over the house, or left it, dims or frees the sun for the room reflections and the traced picture.
 const settleClouds=()=>{clearTimeout(cloudSettle);cloudSettle=setTimeout(()=>{probes?.request();live?.relight();changed();},SUN_SETTLE);};

 const draw=(now:number)=>{
  if(!visible||document.hidden){previous=now;return;}
  const delta=Math.min((now-previous)/1000,.05);previous=now;
  breeze?.tick(now);
  if(breeze?.breezing){waterTime.value=breeze.seconds;if(world.weather)lighting?.drift(breeze.seconds,world.weather.wind);}
  // The clouds the Light panel sends up drift in the breeze, and sweep on while the view moves (clouds.ts, SWEEP); at rest
  // they stand, so that the picture can settle.
  if(clouds?.enabled&&!world.weather){const pace=breeze?.breezeOn?1:sweeping&&!reduced?SWEEP:0;
   if(pace){cloudClock+=delta*pace;if(pace===SWEEP)lighting?.sweep(cloudClock);else lighting?.drift(cloudClock);swept=true;}
   else if(swept){swept=false;lighting?.restClouds();settleClouds();}}
  moving=rig.update(now);
  if(rig.eyeLevel){
   if(lookRate.x||lookRate.y){rig.lookBy(lookRate.x*delta*1.9,lookRate.y*delta*1.3);moving=true;}
   if(walker.step(delta,walkInput)){moving=true;
    if(!wandered&&rig.lens.position.distanceTo(placeStart)>WANDER){wandered=true;options.onWander?.(true);}
    // Keep shadows and near grass centred on the walker, refreshed every few metres.
    if(rig.lens.position.distanceTo(walkAnchor)>4){walkAnchor.copy(rig.lens.position);fitShadowToView();grass?.moveTo(rig.lens.position);}
    if(rig.lens.position.distanceTo(skyAnchor)>.5){skyAnchor.copy(rig.lens.position);roomTarget=roomExposure(walker.openness());}}
   // The grass moves with the walker a few milliseconds a frame; the traced scene is rebuilt with it.
   if(grass?.step()){live?.invalidate();changed();}
   // Exposure eases to the new surroundings over about a second, as eyes adjust walking in or out.
   if(Math.abs(roomTarget-room)>.005){room+=(roomTarget-room)*Math.min(1,delta*3);lighting?.setRoom(room);moving=true;}
  }
  if(controls.enabled&&controls.update(delta))moving=true;
  if(moving){orbit.moved(now);turned();}sweeping=moving;
  // No sky blocker renders or room cube faces in the middle of an orbit.
  // Keep an already lit view until the next complete bake swaps in.
  const orbiting=orbit.busy(now);
  if(tier.living&&!reduced&&breeze){const to=moving?1:0;if(stir!==to){stir=to>stir?Math.min(1,stir+delta/STIR.rise):Math.max(0,stir-delta/STIR.fall);breeze.stir(stir);if(stir>0)needsFrame=true;else turned();}}
  // The figures walk on every frame; the view redraws whole each time, at full resolution, without path tracing.
  if(services?.animate&&!reduced){services.animate(now);redraw();}
  if(sims?.group.visible){
   sims.routines.step(delta);
   // Tests can read how far into their routines the figures are, in whole seconds.
   const simsTime=String(Math.floor(sims.routines.figures[0]?.time??0));if(canvas.dataset.simsTime!==simsTime)canvas.dataset.simsTime=simsTime;
   sims.routines.figures.forEach((w,i)=>{w.root.visible=level!=='ground'||w.y<2;for(const m of sims!.figures[i].materials)m.envMapIntensity=(m.userData.envBase??1)*(.25+.75*w.open);});
   redraw();
  }
  if(parts.active)movePartsOn(delta,now);
  if(settling){
   const to=snowNow(),step=Math.min(now-settledAt,500)/1000/SNOWFALL.ease;settledAt=now;snow.amount=Math.abs(to-snow.amount)<=step?to:snow.amount+Math.sign(to-snow.amount)*step;showSlabs();drifts?.show(snow.amount);
   if(snow.amount===to){settling=false;renderer.shadowMap.needsUpdate=true;}
   redraw();
  }
  const seconds=world.fire?(Date.now()-world.fire)/1000:0;
  const burning=fire?.group.visible&&world.fire?fireLevel(seconds):0;
  if(fire?.group.visible&&fire.tick(seconds,rig.camera,lighting?.exposure??1,reduced,renovations.east)){lighting?.setFire(fire.light);post?.ease(FIRE_AVERAGE);needsFrame=stale=true;}
  if(stars?.group.visible&&stars.tick(rig.camera,now/1000,!reduced,canvas.height))redraw();
  breeze?.listen(rig.camera,burning,world.mode==='winter'||world.mode==='christmas'?0:lighting?.reading?.daylight??1);
  if(wet.value!==wetTarget()){
   const to=wetTarget(),step=Math.min(now-wetAt,500)/1000/RAINFALL.ease;wetAt=now;wet.value=Math.abs(to-wet.value)<=step?to:wet.value+Math.sign(to-wet.value)*step;
   redraw();
  }
  let lit:ReturnType<ReturnType<typeof createLighting>['update']>=false;if(lighting)baked('sky',()=>!!(lit=lighting.update(camera,now)));if(lit)lit==='air'?onlyView(redraw):redraw();
  const motion=!!breeze?.breezing,calm=!motion&&!moving&&now-lastChange>REST;
  const background=!elsewhere&&!orbiting&&!budget.busy;
  const skyWork=background&&!!bake?.baking;
  if(background){
   if(bake&&baked('sky bake',()=>bake.update(calm?SKY_BAKE.resting:SKY_BAKE.moving)))relit();
   if(bounce&&baked('bounce bake',()=>bounce.update()))relit();
   if(skyWork)budget.submitted(queue());
  }
  // While the sky light is baking, a resting view draws once and waits: frames refined before it lands would be thrown
  // away, and the bake finishes sooner without them.
  const still=calm&&!orbiting&&now-lastChange>REST,waiting=!!bake?.baking&&!elsewhere,refine=!!post&&still&&post.accumulated<(waiting?1:tier.refineFrames);
  // A room's reflection bakes a face a frame in the whole-house view, until all are in. They show only while the camera
  // is in one of the rooms: there the view is drawn again as they land; seen from outside, a new sun's bake changes
  // nothing on screen, and the view rests, refines and hands over to tracing while it runs.
  // After sunset the sun lights nothing, and nothing else casts a shadow: its shadow map is left as it is until the
  // sun's next move (lighting.ts, apply) asks for it again.
  if(lighting&&!(lighting.sun.intensity>0))renderer.shadowMap.needsUpdate=false;
  if(probes&&post&&level==='exterior'&&probes.baking&&background&&!skyWork&&(calm||probes.near(rig.camera))){const landed=perf?perf.background('room probe',()=>probes.step(rig.camera)):probes.step(rig.camera);budget.submitted(queue());if(probes.active||(landed&&rig.eyeLevel)){if(landed)post.reset();needsFrame=true;}}
  if(panorama&&still){
   const p=rig.camera.position;
   if(Math.abs(p.y-panorama.userData.anchorHeight())>.5||Math.hypot(p.x-panoramaAt.x,p.z-panoramaAt.z)>4){panorama.userData.anchor(p.y);panoramaAt.copy(p);live?.invalidate();}
  }
  // A settled view hands over to path tracing; the floor-plan section of the upper floor cuts roofs with clipping
  // planes, which the tracer cannot, so it stays live.
  // Nor does the tracer know snow (photographic-scene.ts): while it lies, the view stays live.
  // The static path tracer cannot represent the moving fire or the camera-relative sky.
  const special=!!(services||stars?.group.visible||fire?.group.visible||decor?.group.visible);
  if(!special&&live&&!inPark()&&shows&&!budget.busy&&still&&!refine&&!needsFrame&&level!=='upper'&&!snow.amount&&!raining&&!wet.value&&!interfaceOpen&&!elsewhere&&now-lastChange>LIVE_TRACE.rest&&live.wanted){
   if(!resting){resting=true;perf?.rest(now);}
   const traced=live.step();
   perf?.trace(now,traced,{ready:live.ready,finished:!live.wanted});
   // Only a cleaned image with its surface colours divided out is shown: the live image holds while samples gather, the
   // first such image fades in over it, and later ones replace it a few times a second, once more when tracing
   // finishes. Until this view has one, the last view's is carried in after a small move (carry.ts).
   const cleaned=!!traced?.denoised&&traced.demodulated,fading=fadeFrom>0&&now-fadeFrom<LIVE_TRACE.fade;
   if(now-presented>=LIVE_TRACE.present||!live.wanted||fading||(cleaned&&!fadeFrom)){
    // The traced light is multiplied by the live view's surface colours (post.ts), drawn now: a rest asks for no other
    // frame, so trees left as a room's reflection needed them would give their colours to the wrong places.
    if(treesAway)viewTrees(false);
    if(cleaned&&traced){if(!fadeFrom)fadeFrom=carried||shows.lightCarried>.5?now-LIVE_TRACE.fade:now;presented=now;const chain=shows;timed('trace blend',()=>chain.present(traced.texture,traceFade(now-fadeFrom),traced.demodulated));chain.keep(traced.texture,traced.demodulated,live.generation);}
    else if(shows.carries(rig.camera,live.generation)){presented=now;carried=true;timed('trace blend',shows.carry);}
   }
   // What the view shows, for tests: 'preparing', the traced sample count, or 'live'; and the samples behind the denoised
   // image on show.
   const shown=traced?String(Math.floor(traced.samples)):'preparing';if(canvas.dataset.trace!==shown)canvas.dataset.trace=shown;
   const clean=String(traced?.denoised??0);if(canvas.dataset.denoised!==clean)canvas.dataset.denoised=clean;
   return;
  }
  // Flakes fall over a resting view without the scene being drawn again: the settled image is shown once more and
  // they are drawn on it.
  // Until the sky bake has mapped the roofs, nothing stops the flakes at them: from a room, none are drawn yet.
  const roofed=indoorOf(room)<.5||(bake?.cover.uSkyLinked.value??0)>.5;
  const falling=!!post?.depth&&outdoorLevel()&&roofed,flakes=falling&&snowing&&flakesReady?snowfall:undefined,drops=falling&&raining&&dropsReady?rainfall:undefined;
  const chimney=world.mode==='manual'?Math.max(snow.amount,burning):burning;
  if((chimney>0||snow.amount>0||raining)&&!smoke)lightFire();
  // The flue's vapour comes and goes over a couple of seconds with the rain; with snow it follows the snow.
  steam=Math.max(snow.amount,raining?Math.min(1,steam+delta/2):Math.max(0,steam-delta/2));
  const plume=falling&&level==='exterior'&&smokeReady&&(chimney>0||steam>0)?smoke:undefined;
  const fall=()=>{
   if(!post?.depth||!(flakes||drops||plume))return;
   snowSeconds+=delta;smokeSeconds+=delta;
   if(plume&&chimney>0)plume.draw(renderer,rig.camera,post.depth,smokeSeconds,lighting?.reading?.daylight??1,chimney);
   if(plume&&steam>0)vapour?.draw(renderer,rig.camera,post.depth,smokeSeconds,lighting?.reading?.daylight??1,steam);
   flakes?.draw(renderer,rig.camera,post.depth,snowSeconds,lighting?.reading?.daylight??1,lighting?.reading?.dusk??0);
   drops?.draw(renderer,rig.camera,post.depth,snowSeconds,lighting?.reading?.daylight??1);
  };
  if(!needsFrame&&!refine&&!motion){
   if(!(flakes||drops||plume)||!post)return;
   if(post.accumulated>0){post.replay();fall();return;}
  }
  if(live&&canvas.dataset.trace!=='live')canvas.dataset.trace='live';
  renderer.toneMappingExposure=lighting?lighting.exposure:.9;
  if(post){
    const low=(tier.motionScale<1||!!steer)&&!still;
   if(low)steer?.start(now);else steer?.rest();
   if(low!==drawnLow||scaleFor(low)!==drawnScale){sizePost(low);stale=true;}
   // Still frames are jittered by a part of a pixel and averaged; so are moving ones where they are blended into the
   // kept image (temporal.ts), which is how frames drawn smaller add up to full resolution.
   const jitter=still?post.accumulated>0:post.temporal;if(!still)moved=moved%16+1;
   // Counted here, as the fire holds the average's own count down (ease) and would use the same few shifts over and over.
   gathered=still&&jitter?gathered%32+1:0;const turn=still?gathered:moved;
   // The shadows' sampling pattern turns with the frames that are gathered (soft-shadows.ts).
   lighting?.turnShadow(jitter?turn:0);
   if(jitter){const size=renderer.getDrawingBufferSize(buffer);const k=still?1:1/drawnScale;camera.setViewOffset(size.x,size.y,(halton(turn,2)-.5)*k,(halton(turn,3)-.5)*k,size.x,size.y);}
   if(motion&&breeze?.breezeOn&&tier.photographic)renderer.shadowMap.needsUpdate=true;
   probes?.setCamera(rig.camera,lighting?.reading?.exposure??1);glassRoom.value=indoorOf(room);
   viewTrees(low);
   const renderPost=()=>post.render(still,renderer.toneMappingExposure,indoorOf(room),{eyeLevel:rig.eyeLevel,carry:!special&&carrying&&live&&!inPark()&&level!=='upper'&&!snow.amount&&!raining&&!wet.value?live.generation:undefined});
   const renderView=()=>{
    if(mirror)timed('mirror',()=>mirror.render(low&&!!gpu));
    drawOverview(()=>{if(perf&&gpu)timed('render',renderPost);else renderPost();});
   };
   if(steady){steady.draw(!stale&&!still&&!renderer.shadowMap.needsUpdate,renderView);if(perf)canvas.dataset.steady=steady.counts;}else renderView();
   if(low)steer?.finish(performance.now());
   if(jitter)camera.clearViewOffset();
   if(perf&&(flakes||drops||plume))timed('weather',fall);else fall();
  }else drawOverview(()=>timed('scene',()=>renderer.render(scene,rig.camera)));
  needsFrame=stale=false;
  reportHeading();reportWhere();
  onProjection?.(rig.camera,canvas);moveSpot();moveDots(now);
  const programs=String(renderer.info.programs?.length??0);if(canvas.dataset.programs!==programs)canvas.dataset.programs=programs;
  if(!ready){
   ready=true;canvas.dataset.modelReady='true';options.onReady();drawn();
   setTimeout(()=>void precompile(),1500);
  }
 };
 // Only trees the view or the pool's mirror can see are drawn;
 // trees too far for single leaves to show are drawn as their leaf-card crowns (drawTrees).
 const clustered=accelerated&&new URLSearchParams(location.search).get('canopy')!=='original';
 const cullTrees=(low:boolean,trimWebGL=false)=>{
  if(!(rig.camera instanceof T.PerspectiveCamera))return;
  treesAway=false;park?.update(rig.camera.position);
  const height=renderer.getDrawingBufferSize(buffer).y*scaleFor(low),pixel=2*Math.tan(T.MathUtils.degToRad(rig.camera.fov/2))/Math.max(1,height)/rig.camera.zoom;
  const reflected=mirror?.prepare(low&&!!gpu);const counts=drawTrees(scene,reflected?[rig.camera,reflected]:[rig.camera],pixel,rig.camera,trimWebGL,clustered&&canTrim()&&!reflected);perf?.trees(counts);
 };
 const viewTrees=(low:boolean)=>cullTrees(low,accelerated&&!gpu&&!mirror&&canTrim());
 // Shaders for the upper floor's section cut, every renovation, eye-level grass and the lamps compile in the
 // background after the first frame, so the first visit to each has no stall. Everything is shown for the moment the
 // materials are gathered, then put back exactly as it was. With a post stack they compile as its scene pass draws them,
 // into its own target (post.ts).
 const precompile=async()=>{
  if(!lighting)return;
  await waitForOrbit();if(disposed)return;kindle();
  // The rest of the scene does not wait long for the moments' files: on a slow connection the star catalogue took 81 s.
  const moments=Promise.all([loadStars(),loadDecor()]);
  await Promise.race([moments,new Promise(resolve=>setTimeout(resolve,MOMENTS_WAIT))]);if(disposed)return;
  const here=[stars,decor];
  for(const floor of ['upper','exterior'] as const){
   await waitForOrbit();if(disposed)return;
   const shown=new Map<T.Object3D,boolean>();scene.traverse(o=>shown.set(o,o.visible));
   // Not the lamps kept for the path tracer alone (room-lamps.ts, `tracedOnly`): shown here, their twelve spot lights
   // went into a second copy of every lit shader, built in the background and never drawn.
   model.setLevel(floor);scene.traverse(o=>{o.visible=true;});scene.traverse(o=>{if(o.userData.tracedOnly)o.visible=false;});
   const done=post?post.compileAsync(scene):renderer.compileAsync(scene,camera);
   model.setLevel(level);for(const [o,v] of shown)o.visible=v;
   await done.catch(()=>{});
  }
  // One that comes later is made ready by itself.
  void moments.then(async()=>{for(const late of [stars,decor])if(late&&!here.includes(late)){
   await waitForOrbit();if(disposed)return;
   const shown=new Map<T.Object3D,boolean>();late.group.traverse(o=>{shown.set(o,o.visible);o.visible=true;});
   const done=post?post.compileAsync(late.group):renderer.compileAsync(late.group,camera,scene);
   for(const [o,v] of shown)o.visible=v;
   await done.catch(()=>{});
  }});
  await winter();
 };
 // What only winter shows (the roofs' packed snow, the Christmas tree) is made ready once the view is up: the snow
 // layers are cut a roof at a time, then each mesh's shaders compile in the background and are drawn once out of sight
 // (post.warm), a mesh at a time. Left to the day the snow first lies, all of it held the page for half a second.
 const winter=async()=>{
  if(!post||!slabs)return;
  const breath=async()=>{await new Promise(resolve=>setTimeout(resolve,30));await waitForOrbit();};
  await waitForOrbit();if(disposed)return;
  await slabs.prepare(breath);if(disposed)return;
  const meshes:T.Mesh[]=[...slabs.meshes];if(drifts)meshes.push(drifts.mesh);festive?.group.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o);});
  const lights:T.Object3D[]=[];scene.traverse(o=>{if((o as T.Light).isLight)lights.push(o);});
  for(const mesh of meshes){
   if(disposed)return;
   // Shown for the moment its shaders are gathered and for its one draw, with whatever hides it, then put back.
   const hidden:T.Object3D[]=[];for(let a:T.Object3D|null=mesh;a;a=a.parent)if(!a.visible)hidden.push(a);
   const show=(on:boolean)=>{for(const o of hidden)o.visible=on;};
   show(true);const compiled=post.compileAsync(mesh);show(false);
   await compiled.catch(()=>{});await waitForOrbit();if(disposed)return;
   const lens=rig.camera.clone(),layers=mesh.layers.mask,culled=mesh.frustumCulled;lens.layers.set(WARM);
   for(const o of lights)o.layers.enable(WARM);
   show(true);mesh.frustumCulled=false;mesh.layers.set(WARM);
   post.warm(lens);
   show(false);mesh.frustumCulled=culled;mesh.layers.mask=layers;
   for(const o of lights)o.layers.disable(WARM);
   await breath();
  }
 };
 size();view('alps',true);void prepareOverview();
 // The first view's shaders compile before its first frame, in the background and side by side where the browser allows:
 // drawn cold, each would compile in turn inside that frame and hold the page for all of them. The sky light is set
 // first and the trees in view picked, so that what compiles is what the frame draws.
 // The garage's modelled cars come in after the first frame: their files are 5 MB and their materials two dozen shaders,
 // which the first frame would otherwise wait for. They are finished, batched and lit exactly as if built in with the
 // house. Their shaders compile in the background; the graphics card then prepares
 // each at its first draw, so every batch is drawn once out of sight, a batch at a time (post.warm). Only then are
 // the cars shown, and the light baked again with them in.
 let drawn=()=>{};const firstFrame=new Promise<void>(resolve=>{drawn=resolve;}),WARM=7;
 const addCars=async(loading:Promise<CarModels|undefined>)=>{
  const models=await loading;await waitForOrbit();if(disposed)return;
  // A car at a time, with a breath between, while the first frame's shaders compile or the view is already in use.
  const group=model.addCars(models),cars=[...group.children],late:T.Mesh[]=[];group.clear();
  for(const car of cars){
   group.add(car);if(textures)finishSurfaces(group,textures,waterTime);
   late.push(...batchStatic({root:group,states:model.stateCount,apply:model.applyState,rendered:model.rendered}).meshes);
   // Only the batches are drawn; the car they were merged from is let go.
   group.clear();model.setLevel(level,renovations);
   await new Promise(resolve=>setTimeout(resolve));await waitForOrbit();if(disposed)return;
  }
  group.add(...late);group.visible=false;batches.meshes.push(...late);coverage?.focus(late);void prepareOverview();batches.sync(model.stateOf(level,renovations));winterPool();
  const opaque=late.filter(b=>materialsOf(b).every(m=>!m.transparent));
  bake?.add(opaque);bounce?.add(opaque.filter(b=>materialsOf(b).every(m=>!m.alphaTest)),[group]);probes?.add(group);clouds?.shade([group]);snowSurfaces([group]);if(live)addAlbedoOutput(group);
  await firstFrame;await waitForOrbit();if(disposed)return;
  // Shown for the moment the list is drawn up: three's WebGPU renderer makes nothing ready that is hidden.
  group.visible=true;const made=post?post.compileAsync(group):renderer.compileAsync(group,camera,scene);group.visible=false;await made.catch(()=>{});
  if(post){
   const lights:T.Object3D[]=[];scene.traverse(o=>{if((o as T.Light).isLight)lights.push(o);});
   for(const batch of late){
    await waitForOrbit();if(disposed)return;
    const lens=rig.camera.clone(),shown=batch.visible,layers=batch.layers.mask;lens.layers.set(WARM);
    for(const o of lights)o.layers.enable(WARM);
    group.visible=batch.visible=true;batch.frustumCulled=false;batch.layers.set(WARM);
    post.warm(lens);
    group.visible=false;batch.visible=shown;batch.frustumCulled=true;batch.layers.mask=layers;
    for(const o of lights)o.layers.disable(WARM);
    await new Promise(resolve=>setTimeout(resolve,30));
   }
  }
  await waitForOrbit();if(disposed)return;
  group.visible=true;applyState();probes?.request(true);
  // Tests can read that the cars are in.
  canvas.dataset.cars='shown';
 };
 if(options.cars&&tier.cars!=='none'){canvas.dataset.cars='loading';void addCars(options.cars).catch(error=>console.warn('Garage cars',error));}

 const begin=()=>{if(!disposed)frame=requestAnimationFrame(render);};
 // The WebGPU renderer has no device until `init` resolves; sky light and the first frame wait for it.
 const device=gpu?(renderer as unknown as {init():Promise<unknown>}).init().then(()=>{canvas.dataset.renderer=(renderer as unknown as {backend:{isWebGPUBackend?:boolean}}).backend.isWebGPUBackend?'webgpu':'webgpu-on-webgl2';}):undefined;
 if(gpu){sunShadow=sun.shadow;sunShadow.autoUpdate=false;}
 if(device&&shows)void device.then(async()=>{
  if(disposed)return;
  void shows?.compilePasses().catch(error=>console.warn('Image pass warmup',error));
  // Hybrid foliage consists of cards and solid cores. It has no folded
  // blades to pack and needs none of the compute pipeline or index storage.
  if(!accelerated||tier.trees!=='leaves')return;
  const prepared=await leafDraws(scene,renderer,waitForOrbit,()=>disposed);
  if(disposed)prepared?.dispose();else leaves=prepared;
 }).catch(error=>console.warn('Using whole crowns',error));
 if(lighting&&device)void device.then(()=>{if(disposed)return;bake?.prepare();lighting.update(camera,performance.now());cullTrees(false);renderer.shadowMap.needsUpdate=true;begin();if(live)void shows?.compileColours().catch(()=>{});},error=>{console.warn('WebGPU renderer',error);options.onError();});
 else if(lighting){
  // The image chain's own shaders and the sky bake's go first: they need nothing from the scene, and compile while the
  // sky is being set up.
  const passes=[post?.compilePasses(),bake?.compileAsync()];
  lighting.update(camera,performance.now());cullTrees(false);
  Promise.all([post?post.compileAsync(scene):renderer.compileAsync(scene,camera),...passes]).then(begin,begin);
 }
 else if(gpu&&device){
  void device.then(()=>{
   if(disposed)return;
   const pmrem=new gpu.PMREMGenerator(renderer as never),room=new RoomEnvironment();environment=pmrem.fromScene(room,.05);room.dispose();pmrem.dispose();
   scene.environment=environment.texture;renderer.shadowMap.needsUpdate=true;begin();
  },error=>{console.warn('WebGPU renderer',error);options.onError();});
 }
 else begin();

 /** A still at four thousand pixels as a PNG; with `limit` (bytes), as the largest PNG within it (photo-size.ts, fitPng),
  * its size in the file name. */
 const saveImage=async(limit?:number)=>{
  const cssSize=renderer.getSize(new T.Vector2()),ratio=renderer.getPixelRatio();
  // Four thousand pixels on computers; about twice the screen on phones, within their memory.
  const longest=Math.max(cssSize.x,cssSize.y),scale=Math.min(3840,tier.photographic?3840:2560)/longest;
  const w=Math.round(cssSize.x*scale),h=Math.round(cssSize.y*scale);
  const name='reitweg-25-'+(realistic?'detailed':'model');let saving:Promise<{blob:Blob|null;file:string}>|undefined;
  try{
   plain=true;renderer.outputColorSpace=T.SRGBColorSpace;renderer.setPixelRatio(1);renderer.setSize(w,h,false);post?.setSize(w,h,1);
   cullTrees(false);
   if(post){for(let i=0;i<Math.max(8,tier.refineFrames);i++){if(i)camera.setViewOffset(w,h,halton(i,2)-.5,halton(i,3)-.5,w,h);mirror?.render();post.render(true,lighting?lighting.exposure:.9,indoorOf(room),{eyeLevel:rig.eyeLevel});camera.clearViewOffset();}}
   else renderer.render(scene,rig.camera);
   // Both encoders copy the canvas at once, so the view returns to its own size while they work.
   saving=limit?fitPng(canvas,limit).then(f=>({blob:f.blob,file:`${name}-${f.width}x${f.height}.png`})):new Promise(resolve=>canvas.toBlob(blob=>resolve({blob,file:name+'.png'}),'image/png'));
  }finally{plain=false;renderer.setPixelRatio(ratio);renderer.setSize(cssSize.x,cssSize.y,false);post?.setSize(cssSize.x,cssSize.y,ratio);changed();}
  const saved=await saving;
  if(saved?.blob){const url=URL.createObjectURL(saved.blob),link=document.createElement('a');link.href=url;link.download=saved.file;link.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
 };

 return {
  /** Reports where on the page the clicked spot is, now and as the view moves, and how steeply it is seen (0 level, 1 from
   * straight above). Returns a stop. */
  /** Follows the hints on parts that move when tapped, frame by frame. */
  trackDots:(moved:NonNullable<typeof onDots>)=>{onDots=moved;moveDots();return ()=>{if(onDots===moved)onDots=undefined;};},
  trackSpot:(moved:NonNullable<typeof onSpotMoved>)=>{onSpotMoved=moved;moveSpot();return ()=>{if(onSpotMoved===moved)onSpotMoved=undefined;};},
  clearSpot:()=>showSpot(undefined),
  /** The compass bearing of the view over the ground, in radians, 0 along +z. */
  get yaw(){const d=rig.camera.getWorldDirection(new T.Vector3());return Math.atan2(d.x,d.z);},
  /** The floor stood on at eye level. */
  get floor():Level{const y=rig.lens.position.y-1.65;return y>2?'upper':y<-1.5?'basement':'ground';},
  /** Stands at a clicked spot, in the whole house. */
  walkFrom:(from:WalkSpot,yaw:number)=>{steer?.forget();standAt('spot',spots.stand(from,yaw));canvas.focus({preventScroll:true});changed();},
  /** From eye level back to an overview of `to`, over where the walker stands and facing the same way: a cut to just above,
   * so the camera never passes through a roof, then a pull back. */
  flyOut:(to:Level)=>{
   if(!rig.eyeLevel)return;
   const look=rig.lens.getWorldDirection(new T.Vector3()).setY(0).normalize(),target=rig.lens.position.clone();target.y-=1.65;
   steer?.forget();leaveEyeLevel();if(to!==level){level=to;applyState();}
   const above=(span:number):Framing=>({target,direction:look.clone().negate().setY(1.1).setLength(90),span,exterior:false}),whole=to==='exterior';
   rig.frame(above(whole?15:9),true);rig.frame(above(whole?46:22),false,1400);
   fitShadowToView();fadeIn();canvas.setAttribute('aria-label',OVERVIEW_LABEL);changed();
  },
  view,focus,keepView,saveImage,/** Undefined where the park is not drawn. */visitPark:park?visitPark:undefined,
  // Temporary service geometry is independent of the compiled house and static tracer.
  services:(layer:NonNullable<typeof services>)=>{
   // The studio's middle wall stays up until the studio opens it (studioWall below); it comes back with the rest.
   // When it closes, the wall and post go back to what the Changes say (Open Yoga & Wellness Rooms).
   const restore=loose.filter(o=>o.userData.studioLoose?layer.clearStudio:!o.userData.studioWall&&!o.userData.studioPost&&layer.clearFurniture).map(o=>{
    const visible=o.visible;o.visible=false;
    return ()=>{o.visible=visible;};
   });
   if(layer.clearStudio)restore.push(()=>{if(studioOpen===undefined)return;studioOpen=undefined;model.setRenovations(renovations);renovationsMoved();});
   if(textures)finishSurfaces(layer.group,textures,waterTime);
   services=layer;scene.add(layer.group);changed();
   return ()=>{restore.forEach(reset=>reset());scene.remove(layer.group);services=undefined;if(!disposed)changed();};
  },
  serviceDetail:(target:number[],position:number[],width:number)=>{
   steer?.forget();leaveEyeLevel();
   standAt('inspection',{target,position});
   // Leave both the high slot and the plinth clear of the controls.
   const v=Math.tan(T.MathUtils.degToRad(rig.lens.fov)/2);
   const clear=Math.hypot(target[0]-position[0],target[2]-position[2])-.26;
   rig.fitEye(Math.min(1,.54*v/.55,1.72*v*rig.lens.aspect*clear/width));changed();
  },
  // A service layer that changes in place (the studio's equipment) asks for a fresh frame and shadows.
  servicesChanged:()=>{renderer.shadowMap.needsUpdate=true;changed();},
  /** Opens or closes the guest wing's middle wall while the studio is showing (restored when the studio closes). */
  studioWall:(open:boolean)=>{studioOpen=open;if(studioWallShown())renovationsMoved();changed();},
  /** Frames a service layer from above; `fly` > 0 travels there over that many ms instead of cutting. */
  serviceFrame:(x:number,y:number,z:number,span:number,angle:number,detail=false,label='Cooling study',fly=0)=>{
   leaveEyeLevel();
   rig.frame({target:new T.Vector3(x,y,z),direction:new T.Vector3(14*Math.sin(angle),detail?6.2:27,14*Math.cos(angle)),span,exterior:false},!fly,fly||undefined);
   canvas.setAttribute('aria-label',label+'. Drag to orbit, pinch or scroll to zoom.');
   fitShadowToView();changed();
  },
  // Inspection borrows the active rig and restores even a walk away from a saved viewpoint.
  trackInspection:(draw:NonNullable<typeof onProjection>)=>{
   const back=keepView();onProjection=draw;changed();
   return ()=>{onProjection=undefined;back();};
  },
  projectInspection:()=>{needsFrame=true;},
  inspect:(target:number[],position:number[],overview:boolean)=>{
   steer?.forget();leaveEyeLevel();
   if(overview){
    rig.frame({target:new T.Vector3(...target),direction:new T.Vector3(0,28,6),span:level==='exterior'?21:11,exterior:false},true);
    fitShadowToView();
    canvas.setAttribute('aria-label','Inspection overview. Drag to orbit, pinch or scroll to zoom.');
   }else standAt('inspection',{position,target});
   changed();
  },
  zoom:(factor:number)=>{rig.zoomBy(factor);changed();},
  setLevel:(l:Level)=>{steer?.forget();showSpot(undefined);leaveEyeLevel();const floorChanged=l!==level;level=l;if(floorChanged)applyState();if(floorChanged)controls.target.y=l==='basement'?-2:l==='upper'?3.1:1;rig.project();changed();},
  setRenovations:(state:RenovationState)=>{if(!changedKeys(renovations,state).length)return;
   showSpot(undefined);const moved=reduced?undefined:parts.between(renovations,state)?.filter(parts.present);
   if(moved?.length){setParts(moved,state);return;}
   renovations={...state};applyState();},
  // The trees and the snow follow the date (seasonTrees, relight); with the sun study off the trees stand in midsummer leaf.
  setWorld:(next:World)=>{
   if(!lighting||world===next)return;
   world=next;wetAt=performance.now();
   post?.keepDepth(snowing||raining||!!world.fire);
   breeze?.wind(reduced?undefined:next.weather?.wind??(next.mode==='summer'?[2.6,1.4]:undefined));
   relight();renderer.shadowMap.needsUpdate=true;
   probes?.request();live?.invalidate();changed();
  },
  setSun:(next:SunStudy):LightReading|undefined=>{if(!lighting)return;if(next.enabled===study.enabled&&next.day===study.day&&next.minutes===study.minutes&&next.instant===study.instant)return lighting.reading;study=next;const r=relight(),day=study.enabled?study.day:initialSunStudy.day;if(foliage&&day!==season){season=day;seasonTrees(scene,foliage,day);country?.season(day);lakeside?.season(day);park?.season(day);model.meadow.season(day);renderer.shadowMap.needsUpdate=true;live?.invalidate();}fitShadowToView();clearTimeout(sunSettle);sunSettle=setTimeout(()=>{bounce?.request();probes?.request();live?.relight();changed();},SUN_SETTLE);changed();return r;},
  /** Snow mode on or off: snow falls, lies whatever the date, and the sky closes (snowfall.ts). The flakes are built and
   * their shader compiled, in the background, the first time. */
  setSnowing:(on:boolean)=>{
   if(!lighting||on===snowing)return;
   snowing=on;settling=true;settledAt=performance.now();post?.keepDepth(on||raining||!!world.fire);relight();
   if(on&&!snowfall){const made=snowfall=createSnowfall(bake?.cover,lampsOutdoors(),falls);void renderer.compileAsync(made.points,camera).catch(()=>{}).then(()=>{flakesReady=true;changed();});}
   clearTimeout(sunSettle);sunSettle=setTimeout(()=>{bounce?.request();probes?.request();live?.relight();changed();},SUN_SETTLE);changed();
  },
  /** Rain mode on or off: rain falls, the sky closes and the ground wets (rainfall.ts). */
  setRaining:(on:boolean)=>{
   if(!lighting||on===raining)return;
   raining=on;wetAt=performance.now();post?.keepDepth(on||snowing||!!world.fire);relight();
   if(on&&!rainfall){const made=rainfall=createRainfall(bake?.cover,falls);void renderer.compileAsync(made.points,camera).catch(()=>{}).then(()=>{dropsReady=true;changed();});}
   clearTimeout(sunSettle);sunSettle=setTimeout(()=>{bounce?.request();probes?.request();live?.relight();changed();},SUN_SETTLE);changed();
  },
  /** Clouds and their shadows on or off (Extreme); room reflections and the traced image follow the re-baked sky. */
  setClouds:(on:boolean)=>{if(!lighting?.setClouds(on))return;settleClouds();changed();},
  /** Sims Mode on or off: the two figures go about their routines in the house and garden, from the start (sims.ts). */
  setSims:(on:boolean)=>{
   simsOn=on;if(on)sims?.routines.restart();showSims();changed();
   if(!on||sims||simsLoading)return;
   simsLoading=true;
   void import('./sims').then(async m=>{
    const {group,figures}=await m.loadSims();if(disposed)return;
    // Their shaders compile in the background before they appear: compiled on the
    // first draw instead, they stall the page.
    await (post?post.compileAsync(group):renderer.compileAsync(group,camera,scene)).catch(()=>{});if(disposed)return;
    sims={group,figures,routines:m.createRoutines(figures,()=>[...batches.meshes,stage])};
    scene.add(group);showSims();changed();
   }).catch(error=>console.warn('Sims Mode',error)).finally(()=>{simsLoading=false;});
  },
  get lightReading(){return lighting?.reading;},
  /** A panel or dialog is open over the view (path tracing waits for it to close). */
  setInterface:(open:boolean)=>{interfaceOpen=open;},
  breeze,
  get eyeLevel(){return rig.eyeLevel;},
  /** Joystick input: move (forward, strafe) and look rates, each −1…1; zero releases. */
  joystick:(move:{x:number;y:number},look:{x:number;y:number})=>{if(!rig.eyeLevel)return;joystick=!!(move.x||move.y);if(joystick){walkInput.forward=-move.y;walkInput.strafe=move.x;walkInput.run=Math.hypot(move.x,move.y)>.92;}else syncWalk();lookRate.x=look.x;lookRate.y=look.y;changed();},
  setSmooth:(on:boolean)=>{
   if(!built.steerMotion||tier.steerMotion===!on)return;
   Object.assign(tier,on?smoothMotion(built):built);configureMotion();changed();
   canvas.dataset.motion=on?'smooth':'steered';
  },
  snapshot:rig.snapshot,
  restore:(s:Parameters<typeof rig.restore>[0])=>{rig.restore(s);changed();},
  dispose:()=>{
   showSpot(undefined);
   for(const effect of [stars,decor,fire])if(effect){scene.remove(effect.group);effect.dispose();}
   disposed=true;snowfall?.dispose();rainfall?.dispose();smoke?.dispose();vapour?.dispose();wet.value=0;slabs?.dispose();drifts?.dispose();festive?.dispose();cancelAnimationFrame(frame);touches();perf?.dispose();probes?.dispose();window.removeEventListener('keydown',walkDown);window.removeEventListener('keyup',walkUp);window.removeEventListener('blur',walkBlur);window.removeEventListener('blur',away);window.removeEventListener('focus',back);clearTimeout(sunSettle);clearTimeout(cloudSettle);breeze?.dispose();live?.dispose();mirror?.dispose();observer.disconnect();visibility.disconnect();controls.dispose();
   canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('pointerdown',down);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerup',up);canvas.removeEventListener('pointercancel',up);canvas.removeEventListener('wheel',wheel);canvas.removeEventListener('keydown',key);
   steady?.dispose();leaves?.dispose();meadow.dispose();poolTrees?.dispose();poolGrass?.dispose();bake?.dispose();bounce?.dispose();clouds?.dispose();grass?.dispose();post?.dispose();lighting?.dispose();textures?.dispose();environment?.dispose();
   const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
   scene.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Line){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}if(o instanceof T.Mesh&&o.customDepthMaterial)materials.add(o.customDepthMaterial);});
   const keep=compatible&&ready&&options.session&&!renderer.getContext().isContextLost();
   if(keep)options.session!.release(renderer,batches.meshes,geometries);
   geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
   canvas.remove();
   if(keep){
    renderer.setRenderTarget(null);renderer.renderLists.dispose();renderer.resetState();
    renderer.autoClear=true;renderer.setClearColor(0,1);
   }else{renderer.dispose();renderer.forceContextLoss();}
  },
 };
}
export type HouseViewer=ReturnType<typeof createHouseViewer>;
