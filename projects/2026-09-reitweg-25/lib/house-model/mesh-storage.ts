import * as T from 'three';

/** Index a freshly built triangle list. Use raw float bits for every attribute so
 * seams, hard edges and the original order survive. Never touch shared inputs. */
export function indexExact(g:T.BufferGeometry){
 const attrs=Object.entries(g.attributes),n=g.attributes.position.count;
 if(g.index||n<12||g.morphAttributes.position||attrs.some(([,a])=>!(a instanceof T.BufferAttribute)||!(a.array instanceof Float32Array)||a.count!==n))return g;
 const fields=attrs.map(([,a])=>({data:new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length),size:a.itemSize}));
 const stride=fields.reduce((s,a)=>s+a.size,0),mask=(1<<Math.ceil(Math.log2(n*1.5)))-1;
 const table=new Uint32Array(mask+1),refs=new Uint32Array(n),first=new Uint32Array(n);
 let used=0;
 for(let i=0;i<n;i++){
  let hash=2166136261;
  for(const {data,size} of fields)for(let j=i*size,end=j+size;j<end;j++)hash=Math.imul(hash^data[j],16777619);
  let slot=(hash^(hash>>>16))&mask;
  find:while(table[slot]){
   const index=table[slot]-1,other=first[index];
   for(const {data,size} of fields)for(let j=0;j<size;j++)if(data[i*size+j]!==data[other*size+j]){
    slot=(slot+1)&mask;continue find;
   }
   refs[i]=index;break;
  }
  if(!table[slot]){refs[i]=used;first[used++]=i;table[slot]=used;}
 }
 const small=used<=65535;
 if((n-used)*stride*4<=n*(small?2:4))return g;
 attrs.forEach(([key,a],k)=>{
  const {data,size}=fields[k],copy=new Uint32Array(used*size);
  for(let i=0;i<used;i++)for(let j=0;j<size;j++)copy[i*size+j]=data[first[i]*size+j];
  g.setAttribute(key,new T.BufferAttribute(new Float32Array(copy.buffer),size,a.normalized));
 });
 g.setIndex(new T.BufferAttribute(small?new Uint16Array(refs):refs,1));
 return g;
}

/** Lighting workers read world-space triangles. For bounce, keep shared vertices
 * and send only the index stream. For the sky connectivity rasterizer, flatten once. */
export function lightingGeometry(meshes:T.Mesh[],indexed:boolean,share=false){
 let vertices=0,corners=0;
 for(const {geometry:g} of meshes){
  const n=g.attributes.position.count;
  vertices+=n;corners+=g.index?.count??n;
 }
 const count=indexed?vertices:corners;
 const buffer=(bytes:number)=>share&&globalThis.crossOriginIsolated&&typeof SharedArrayBuffer!=='undefined'?new SharedArrayBuffer(bytes):new ArrayBuffer(bytes);
 const positions=new Float32Array(buffer(count*12)),batch=new Uint16Array(buffer(count*2));
 const indices=indexed?new Uint32Array(buffer(corners*4)):undefined;
 const v=new T.Vector3();
 let at=0,base=0;
 meshes.forEach((o,b)=>{
  const {attributes:{position:p},index}=o.geometry;
  o.updateMatrixWorld();
  const length=index?.count??p.count;
  if(indices)for(let i=0;i<length;i++)indices[at++]=base+(index?index.getX(i):i);
  const n=indexed?p.count:length;
  for(let i=0;i<n;i++){
   v.fromBufferAttribute(p,!indexed&&index?index.getX(i):i).applyMatrix4(o.matrixWorld).toArray(positions,(base+i)*3);
  }
  batch.fill(b,base,base+n);base+=n;
 });
 return {positions,batch,indices};
}

/** Keep a private index for the BVH builder. Each batch occupies a contiguous range of
 * corners, so copying the visible runs never needs a list of individual triangles. */
export function visibleIndices(corners:Uint32Array,batches:Uint16Array,visible:Uint8Array,from=0,to=Infinity){
 const spans:number[]=[];let count=0,start=-1;
 for(let i=0;i<corners.length;i+=3){
  const batch=batches[corners[i]];
  if(visible[batch]&&batch>=from&&batch<to){if(start<0)start=i;count+=3;}
  else if(start>=0){spans.push(start,i);start=-1;}
 }
 if(start>=0)spans.push(start,corners.length);
 const selected=new Uint32Array(count);
 for(let i=0,j=0;i<spans.length;i+=2){
  const range=corners.subarray(spans[i],spans[i+1]);selected.set(range,j);j+=range.length;
 }
 return selected;
}
