// node opt.mjs him|her outdir : compress for the viewer
import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import {MeshoptDecoder,MeshoptEncoder} from 'meshoptimizer';import {dedup,prune,resample,weld,textureCompress,meshopt} from '@gltf-transform/functions';import sharp from 'sharp';import fs from 'node:fs';
const [,,who,out]=process.argv;await MeshoptDecoder.ready;await MeshoptEncoder.ready;const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const d=await io.read(`../out/${who}-raw.glb`),root=d.getRoot();
for(const a of root.listAnimations())for(const c of a.listChannels()){const n=c.getTargetNode()?.getName()??'',p=c.getTargetPath();if(p==='scale'||(p==='translation'&&n!=='pelvis')||/^(skirt|eye|lid)_|^Root$/.test(n)){const s=c.getSampler();c.dispose();if(s&&!s.listParents().some(x=>x.propertyType==='AnimationChannel'))s.dispose();}}
for(const m of root.listMaterials()){m.setNormalTexture(null);for(const e of m.listExtensions())m.setExtension(e.extensionName,null);}
root.listScenes()[0].setExtras({motion:JSON.parse(fs.readFileSync(`../out/motion-${who}.json`,'utf8')),...(who==='her'?{skirt:JSON.parse(fs.readFileSync('../out/skirt.json','utf8'))}:{})});
await d.transform(resample({tolerance:2e-4}),weld(),dedup(),prune(),textureCompress({encoder:sharp,targetFormat:'webp',resize:[1024,1024],quality:86}),meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:15,quantizeNormal:10,quantizeTexcoord:13,quantizeColor:8}));
await io.write(`${out}/sims-${who}.glb`,d);
let tri=0,dr=0;for(const m of root.listMeshes())for(const p of m.listPrimitives()){tri+=p.getIndices().getCount()/3;dr++;}console.log(who,(fs.statSync(`${out}/sims-${who}.glb`).size/1e6).toFixed(2),'MB',tri,'tris',dr,'draws');
