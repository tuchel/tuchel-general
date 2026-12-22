import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
// A click in an overview finds a floor or ground with room to stand, and the walk begins there.
await build({entryPoints:['lib/house-model/build-model.ts','lib/house-model/walk.ts','lib/house-model/walk-spot.ts','lib/house-model/experience-data.ts','lib/house-model/pool.ts','lib/house-model/site-openings.ts'],outdir:'tmp/walk-spot-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const load=name=>import(`../tmp/walk-spot-check/${name}.mjs`);
const {buildHouseModel}=await load('build-model'),{createWalker}=await load('walk'),{createSpotFinder}=await load('walk-spot'),{places}=await load('experience-data');
const {terrainWithPoolOpening}=await load('pool'),{groundOpenings}=await load('site-openings');
const model=buildHouseModel(true),stage=new T.Mesh(terrainWithPoolOpening(groundOpenings()),new T.MeshStandardMaterial());stage.position.y=-.035;stage.updateMatrixWorld(true);
let meshes=[];
// What each view's merged scene draws.
const show=level=>{
 model.setLevel(level);model.root.updateMatrixWorld(true);meshes=[stage];model.root.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&model.rendered(o))meshes.push(o);});
 if(level==='exterior'){model.upper.visible=true;model.upper.traverse(o=>{if(o.isMesh&&!o.userData.alsoExterior)o.visible=false;});model.basement.visible=true;}
};
const spots=createSpotFinder(()=>meshes,()=>[stage]),down=new T.Vector3(0,-1,0);
const click=(x,y,z,direction=down)=>spots.pick(new T.Ray(new T.Vector3(x,y,z),direction.clone().normalize()));
const free=spot=>{
 const {position,target}=spots.stand(spot,0),camera=new T.PerspectiveCamera();camera.position.set(...position);camera.lookAt(...target);camera.updateMatrixWorld();
 const walker=createWalker(camera,()=>meshes);walker.reset();for(let t=0;t<1;t+=1/30)walker.step(1/30,{forward:1,strafe:0,run:false});
 return Math.hypot(camera.position.x-position[0],camera.position.z-position[2]);
};
// From above the roofs, every upstairs place is found on its own floor; places outdoors on the ground.
show('exterior');
for(const [key,floor,where] of [['bedroom',3.07,'Upper floor'],['kid1',3.07,'Upper floor'],['guest',3.1,'Upper floor'],['guestStudy',3.1,'Upper floor'],['court',0,'Outside'],['lane',0,'Outside']]){
 const [x,,z]=places[key].position,spot=click(x,40,z);assert(spot,`${key}: a click from above finds a spot`);
 assert(Math.abs(spot.feet[1]-floor)<.2&&spot.where===where,`${key}: ${spot.where} at ${spot.feet[1].toFixed(2)} m`);
 assert(Math.hypot(spot.feet[0]-x,spot.feet[2]-z)<1.1,`${key}: near the click`);
 const moved=free(spot);assert(moved>.8,`${key}: a second's walk covers ${moved.toFixed(2)} m`);
}
// In a floor's section, each place of that floor is found where it was clicked, or beside the furniture there.
for(const [level,keys,floor] of [['ground',['kitchen','dining','living','gardenBedroom','yoga','wellness'],0],['upper',['bedroom','kid2','gallery','kitchenette'],3.07]]){
 show(level);
 for(const key of keys)for(const at of [places[key].position,places[key].target]){
  const spot=click(at[0],40,at[2]);assert(spot,`${key} (${level} section): a click finds a spot`);
  if(at===places[key].position)assert(Math.abs(spot.feet[1]-floor)<.25&&Math.hypot(spot.feet[0]-at[0],spot.feet[2]-at[2])<.8,`${key} (${level} section): feet at ${spot.feet.map(v=>v.toFixed(2))}`);
 }
}
// A whole grid of slanted clicks: whatever they hit, the feet are on a floor or the ground, never on a roof or in the pool.
show('exterior');let found=0,asked=0;
for(let x=-40;x<=20;x+=4)for(let z=-16;z<=28;z+=4){
 asked++;const slant=new T.Vector3(-.5,-.8,-.6),spot=click(x+25,40,z+30,slant);if(!spot)continue;found++;const y=spot.feet[1];
 assert(y>-2.7&&y<.31||y>2.89&&y<3.31,`feet at ${y.toFixed(2)} m`);
}
assert(found>asked*.8,`${found} of ${asked} clicks find a spot`);
// Nothing is offered for the sky.
assert.equal(click(0,40,0,new T.Vector3(1,.2,0)),undefined);
console.log(`Passed: clicks on roofs, lawn, floors and furniture lead to a floor with room to stand and walk (${found} of ${asked} across the plot).`);
