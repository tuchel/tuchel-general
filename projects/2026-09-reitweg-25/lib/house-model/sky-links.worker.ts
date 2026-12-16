import {createLinker,reachTable,coverSize,type LinkGrid} from './sky-links';
import {loadSky,skyHash,storeSky} from './sky-cache';

// Cache the completed lighting volume with its connectivity and cover.
// The depth pass includes cutouts while link rays pass through them.
type Message=
 |{kind:'init';positions:Float32Array;indices:Uint32Array;batch:Uint16Array;grid:LinkGrid;panes:number;end:number;recipe:string}
 |{kind:'visible';visible:Uint8Array;cover?:Uint8Array;job:number}
 |{kind:'volume';volume:Uint16Array;job:number};
const scope=self as unknown as {onmessage:(e:MessageEvent<Message>)=>void;postMessage:(message:unknown,transfer?:Transferable[])=>void};
let state:Extract<Message,{kind:'init'}>|undefined;
let fingerprint:Promise<string|undefined>|undefined;
let latest=0,key:string|undefined,links:Uint8Array|undefined,volume:Uint16Array|undefined;
function save(){
 if(!key||!links||!volume)return;
 const all=new Uint8Array(links.length+volume.byteLength);
 all.set(links);all.set(new Uint8Array(volume.buffer,volume.byteOffset,volume.byteLength),links.length);
 void storeSky(key,all);key=undefined;links=undefined;volume=undefined;
}
scope.onmessage=async({data})=>{
 if(data.kind==='init'){
  state=data;
  const {positions,batch,indices,grid,panes,end,recipe}=data;
  if(typeof caches!=='undefined'&&recipe)fingerprint=skyHash(JSON.stringify([grid,panes,end,recipe]),[positions,batch,indices]).catch(()=>undefined);
  return;
 }
 if(!state)return;
 if(data.kind==='volume'){if(data.job===latest){volume=data.volume;save();}return;}
 const {job,visible,cover:over}=data;
 latest=job;links=undefined;volume=undefined;key=undefined;
 const {positions,batch,indices,grid,panes,end}=state,{nx,ny,nz}=grid;
 const id=await fingerprint;
 if(job!==latest)return;
 if(id){
  const token=await skyHash(id,over?[visible,over]:[visible]).catch(()=>undefined);
  const bytes=(nx+1)*(nz+1)*(ny+2)*8;
  const hit=token&&await loadSky(token,bytes+nx*ny*nz*8);
  if(job!==latest)return;
  if(hit){
   scope.postMessage({kind:'reach',job,reach:hit.subarray(0,bytes),volume:new Uint16Array(hit.buffer,bytes)},[hit.buffer]);
   return;
  }
  key=token;
 }
 const link=createLinker(positions,batch,grid,panes,indices);
 const cover=new Uint8Array(coverSize(grid)),table=reachTable(link(visible.subarray(0,end),cover,over?.subarray(0,end)),grid);
 const reach=new Uint8Array(table.length+cover.length);
 reach.set(table);reach.set(cover,table.length);
 if(key){links=reach.slice();save();}
 scope.postMessage({kind:'reach',job,reach,cacheable:!!key},[reach.buffer]);
};
