// Soft edges (ground-wear.ts): soil in the beds and round the trunks frays into the lawn, the grass along paving is
// trodden thin, and longer grass stands where no mower reaches, never on paving or floors.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {build} from 'esbuild';
await build({entryPoints:['build-model','ground-wear','foliage','garden','site-data'].map(n=>`lib/house-model/${n}.ts`),outdir:'tmp/ground-wear-check',splitting:true,outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const load=n=>import(`../tmp/ground-wear-check/${n}.mjs`);
const {buildHouseModel}=await load('build-model'),{groundWear,bareGround,outlineDistance}=await load('ground-wear'),{foliageMaterials}=await load('foliage'),{buildGarden}=await load('garden'),{sitePoint}=await load('site-data');
const model=buildHouseModel(true,undefined,foliageMaterials('leaves'));model.setLevel('exterior');model.root.updateMatrixWorld(true);
const fringe=model.root.getObjectByName('fringe-grass'),{data,width,height}=groundWear.texture.image,[x0,z0,w,d]=groundWear.area;
const at=(x,z)=>{const o=(Math.floor((z-z0)/d*height)*width+Math.floor((x-x0)/w*width))*4;return [data[o]/255,data[o+1]/255,data[o+2]/255];};
// The picture ends clear, so that nothing is drawn out over the fields beyond it.
for(let i=0;i<width;i++)for(const j of [0,height-1])assert.equal(data[(j*width+i)*4],0);for(let j=0;j<height;j++)for(const i of [0,width-1])assert.equal(data[(j*width+i)*4],0);
// Beds: soil in the middle, gone within half a metre of the outline, half-way values between, so no drawn line.
const {beds}=buildGarden(true);let between=0;
for(const {points} of beds){const x=points.reduce((s,p)=>s+p[0],0)/points.length,z=points.reduce((s,p)=>s+p[1],0)/points.length;assert(at(x,z)[0]>.9,`soil in the bed at ${x.toFixed(1)},${z.toFixed(1)}`);for(const [a,b] of points){const v=at(a,b)[0];if(v>.1&&v<.9)between++;}}
assert(between>100,'the soil fades at the beds’ outlines');
const [tx,tz]=sitePoint(969,723);assert(at(tx,tz)[0]>.9&&at(tx+.95,tz)[0]<.2&&at(tx+1.3,tz)[1]>.15,'soil at the trunk, thin grass in its shade');
assert(at(20,12)[0]===0&&at(20,12)[1]===0&&bareGround(20,12)===0&&bareGround(tx,tz)>.9,'open lawn is untouched');
// The fringe stands on open ground: no tuft on paving, floors or in the pool.
assert(fringe.count>3000&&fringe.count<12000,`${fringe.count} tufts`);assert(fringe.geometry.attributes.position.count===54);
const solid=[];model.root.traverseVisible(o=>{if(o.isMesh&&!o.isInstancedMesh&&!/lamp-spill|light-pools|hedge|leaf|leaves|crown|meadow-floor/.test(o.name))solid.push(o);});
const ray=new T.Raycaster(),m=new T.Matrix4(),p=new T.Vector3();let on=0,tried=0;
for(let i=0;i<fringe.count;i+=11){fringe.getMatrixAt(i,m);if(!m.determinant())continue;p.setFromMatrixPosition(m);ray.set(new T.Vector3(p.x,.4,p.z),new T.Vector3(0,-1,0));ray.far=.6;const hit=ray.intersectObjects(solid,false)[0];tried++;if(hit&&([hit.object.material].flat()[0].userData.photo==='lawn'||/mulch|planting-bed/.test(hit.object.name)))on++;}
assert(on/tried>.96,`${on} of ${tried} tufts stand on grass or soil`);
// Renovations: a bed that goes takes its soil and its tufts with it, and brings them back.
const standing=()=>{let n=0;for(let i=0;i<fringe.count;i++){fringe.getMatrixAt(i,m);if(m.determinant())n++;}return n;};
const bed=beds.find(b=>b.gone==='kitchen').points,cx=bed.reduce((s,q)=>s+q[0],0)/bed.length,cz=bed.reduce((s,q)=>s+q[1],0)/bed.length,off={kitchen:false,terrace:false,garage:false},before=standing();
model.setRenovations({...off,kitchen:true});assert(at(cx,cz)[0]<.5&&standing()<before,'the kitchen’s bed is gone');model.setRenovations(off);assert(at(cx,cz)[0]>.9&&standing()===before,'and back');
assert(outlineDistance(0,0,[[-1,-1],[1,-1],[1,1],[-1,1]])===-1);
// Both renderers read the same picture with the same code.
const surfaces=readFileSync('lib/house-model/surface-materials.ts','utf8');assert(surfaces.includes('texture(uGroundWear,')&&surfaces.includes('wgslFn(WORN_WGSL)')&&surfaces.includes('texture(groundWear.texture,'));
console.log(`Passed: ${before} tufts of longer grass on open ground; soil and worn grass fade at ${beds.length} beds, the trunks, hedges and paving, and follow the renovations.`);
