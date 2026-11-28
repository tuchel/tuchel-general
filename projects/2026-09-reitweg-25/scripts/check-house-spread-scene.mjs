import assert from 'node:assert/strict';
import fs from 'node:fs';
// The moving ray trace takes its scene on the page's thread, in the library's `setScene`: one call that held the page
// about 0.9 s some 25 s after loading (M3 Max). spread-scene.ts does the same steps in the same order with the page let
// through between them. It repeats two short bodies of the library, so this fails when the library changes either.
const read=f=>fs.readFileSync(f,'utf8'),flat=s=>s.replace(/\s+/g,' ');
const tracer=flat(read('node_modules/three-gpu-pathtracer/src/webgpu/WebGPUPathTracer.js')),data=flat(read('node_modules/three-gpu-pathtracer/src/webgpu/nodes/PathtracerBVHComputeData.js'));
assert(tracer.includes(flat(`const bvhData = new PathtracerBVHComputeData( scene );
		bvhData.update();
		bvhData.textureAtlas.setTextures( this._renderer, bvhData.textures );
		if ( this._bvhData ) {
			this._bvhData.dispose();
			this._bvhData.textureAtlas.dispose();
		}
		this.scene = scene;
		this._bvhData = bvhData;
		this._pathTracer.setBVHData( bvhData );
		this.setCamera( camera );
		this.updateEnvironment();
		this.updateLights();
		// the denoiser rasterizes its own guide buffers, so it needs the scene too
		this._denoiser?.setScene( scene, camera );
	}`)),"the library's setScene is as repeated");
assert(tracer.includes(flat(`setCommonAttributes( child.geometry, this.commonAttributes );`))&&tracer.includes(flat(`child.geometry.boundsTree = new MeshBVH( child.geometry, { strategy: SAH, targetLeafSize: 5 } );`)),'and its preparation of geometry');
assert(data.includes(flat(`update() {
		const { structs } = this;
		const attr = new StorageBufferAttribute( new Uint8Array(), structs.material.getLength() );
		this.storage.materials = storage( attr, structs.material ).toReadOnly().setName( 'bvh_materials' );
		this.updateUvAttributesFromScene();
		super.update();
		// build the channel -> uv lookup now that the geometry struct (and its uv members) exist
		this.updateUvSampleFunction();
		this.updateColorSampleFn();
		// build material storage
		this.updateMaterials();
		this.bvhMap.clear();
		this.useTransparencyRaycastFn();
	}`)),"the library's scene data update is as repeated");
const spread=read('lib/house-model/spread-scene.ts'),order=['setCommonAttributes(','new PathtracerBVHComputeData(','d.updateUvAttributesFromScene()','(BVHComputeData.prototype.update as ()=>void).call(d)','d.updateUvSampleFunction()','d.updateColorSampleFn()','d.updateMaterials()','d.bvhMap.clear()','d.useTransparencyRaycastFn()','d.textureAtlas.setTextures(','t._pathTracer.setBVHData(d)','t.setCamera(camera)','t.updateEnvironment()','t.updateLights()','t._denoiser?.setScene(scene,camera)'].map(s=>spread.indexOf(s));
assert(order.every((at,i)=>at>=0&&(i===0||at>order[i-1])),'the same steps in the same order');
assert((spread.match(/await pause\(\)/g)??[]).length>=4&&/isSkinnedMesh[^\n]*t\.setScene\(scene,camera\)/.test(spread),'with the page let through between them; skinned meshes go the library way');
assert(/await setSceneSpread\(t,made\.scene,view,/.test(read('lib/house-model/move-trace.ts')),'the moving trace takes its scene this way');
console.log("Passed: the moving trace's scene is taken in the library's steps and order, with the page let through between them.");
