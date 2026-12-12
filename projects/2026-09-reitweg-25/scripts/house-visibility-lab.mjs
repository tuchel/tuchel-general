// Offline WebGPU experiment. Bundle as a browser module with esbuild.
// Deliberately outside the viewer graph. The readbacks are test assertions.
import * as T from 'three';
import {buildHouseModel} from '../lib/house-model/build-model';
import {batchStatic} from '../lib/house-model/static-batch';
import {renovationState} from '../lib/house-model/renovation-data';
import {viewpoints} from '../lib/house-model/site-data';
import {compareVisibility} from './house-visibility-buffer.mjs';

const adapter=await navigator.gpu.requestAdapter();
const device=await adapter.requestDevice();
device.addEventListener('uncapturederror',e=>console.error(e.error.message));
const house=buildHouseModel(true,undefined,undefined,false);
const parts=batchStatic({root:house.root,states:house.stateCount,apply:house.applyState,rendered:house.rendered,externalRoots:[house.trees,...house.toggled]});
const changes=renovationState();
house.setLevel('exterior',changes);parts.sync(house.stateOf('exterior',changes));house.root.updateMatrixWorld();
const meshes=[];
house.root.traverseVisible(m=>{
 const mat=m.material;
 if(m.userData.batch&&mat.visible&&mat.isMeshStandardMaterial&&!mat.transparent&&!mat.alphaTest&&!mat.alphaHash&&!mat.transmission&&!mat.displacementMap&&mat.depthWrite&&mat.side===T.FrontSide)meshes.push(m);
});
const {target,position}=viewpoints.courtyard,at=new T.Vector3(...target),home=new T.Vector3(...position).sub(at);
const camera=new T.PerspectiveCamera(36,1.6,.1,3000);
camera.coordinateSystem=T.WebGPUCoordinateSystem;camera.updateProjectionMatrix();
const trial=await compareVisibility(device,meshes,512,320);
for(let k=0;k<8;k++){
 camera.position.copy(home).applyAxisAngle(new T.Vector3(0,1,0),k*Math.PI/4).add(at);
 camera.lookAt(at);camera.updateMatrixWorld();
 const {different,covered,triangles}=await trial.run(camera);
 console.log('visibility',k,triangles,covered,different);
 if(different||covered<100)throw Error('Invalid visibility resolve');
}
trial.dispose();house.dispose();device.destroy();window.finished=true;
