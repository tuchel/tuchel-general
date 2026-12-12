// Only the lighting worker uses Cache Storage. No network requests, and
// no geometry or camera coordinates are written to disk.
const name='reitweg-sky-v1',limit=5;
const url=(key:string)=>(globalThis.location?.origin??'https://localhost')+'/.reitweg-sky/'+key;
export async function skyHash(tag:string,parts:ArrayBufferView[]){
 const hash=async(a:ArrayBufferView)=>new Uint8Array(await crypto.subtle.digest('SHA-256',a as Uint8Array<ArrayBuffer>));
 // Hash one large buffer at a time to bound the transient copies.
 const input=new Uint8Array(32*(parts.length+1));
 input.set(await hash(new TextEncoder().encode(tag)));
 for(let i=0;i<parts.length;i++)input.set(await hash(parts[i]),32*(i+1));
 return Array.from(await hash(input),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function loadSky(key:string,size:number){
 try{
  const hit=await (await caches.open(name)).match(url(key));
  if(hit){
   const data=await hit.arrayBuffer();
   if(data.byteLength===size)return new Uint8Array(data);
  }
 }catch{/* A private tab can deny storage. */}
}
export async function storeSky(key:string,data:Uint8Array<ArrayBuffer>){
 try{
  const cache=await caches.open(name);
  await cache.put(url(key),new Response(data));
  const entries=await cache.keys();
  for(let i=0;i<entries.length-limit;i++)await cache.delete(entries[i]);
 }catch{/* No quota is required for rendering. */}
}

// WebGPU aligns each row to 256 bytes and may omit the final padding.
export function packedRows(raw:Uint16Array,w:number,h:number){
 const row=w*4,pitch=Math.ceil(row/128)*128;
 if(raw.length===row*h)return raw;
 if(raw.length!==(h-1)*pitch+row&&raw.length!==h*pitch)return;
 const out=new Uint16Array(row*h);
 for(let j=0;j<h;j++)out.set(raw.subarray(j*pitch,j*pitch+row),j*row);
 return out;
}
