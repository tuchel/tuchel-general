import {buildHouseModel} from '../lib/house-model/build-model';
import {landscapeContext} from '../lib/house-model/landscape-context';
import {foliageMaterials} from '../lib/house-model/foliage';
import {tiers,type Quality} from '../lib/house-model/device-tier';
import {compilePlan,type StaticModel} from '../lib/house-model/static-batch';
export {batchStatic,compilePlan} from '../lib/house-model/static-batch';

export function sample(quality:Quality):StaticModel{
 const tier=tiers[quality],real=quality!=='model',foliage=real?foliageMaterials(tier.trees):undefined;
 const setting=real?landscapeContext({foliage,density:tier.farWoodland}):undefined;
 const woods=setting?.vegetation.getObjectByName('distant-woods');if(woods)woods.visible=false;
 const house=buildHouseModel(real,setting?.group,foliage,false);
 return {root:house.root,states:house.stateCount,apply:house.applyState,rendered:house.rendered,
  externalRoots:[house.trees,...house.toggled,...(setting?[setting.vegetation]:[])]};
}

// The Pages bundle carries a small dictionary of masks. Leave the framework
// build and arbitrary scenes on the enumerator, which is also the reference.
export function housePlans(){
 return {name:'compile-house',apply:'build' as const,enforce:'pre' as const,
  transform(_code:string,id:string){
   if(!id.endsWith('/lib/house-model/house-plans.ts'))return;
   const plans=Object.fromEntries((['model','balanced','detailed'] as const).map(q=>[q,compilePlan(sample(q))]));
   return {code:'export const plans='+JSON.stringify(plans)+';',map:null};
  }};
}
