// Rebuild after packing the material sets. Each .mips is a sequence of length-prefixed WebP levels,
// smaller than the base level. The original full-resolution file remains usable on its own.
import sharp from 'sharp';
import {readFile,writeFile} from 'node:fs/promises';
const root='public/assets/materials/',side=1024;
const linear=Float32Array.from({length:256},(_,i)=>i<=10?i/3294.6:((i/255+.055)/1.055)**2.4);
const encode=x=>Math.round(255*(x<.0031308?12.92*x:1.055*x**(1/2.4)-.055));
const threshold=Math.ceil(.42*255);
for(const [name,bump] of Object.entries({leaves:0,oak:.7,stone:.6,roof:.9})){
 for(const [dir,width] of [['',512],['',side],...(!bump?[]:[['scanned/',side]])]){
  const base=root+dir+name+'-'+width;
  const raw=async kind=>sharp(await readFile(base+'-'+kind+'.webp')).ensureAlpha().raw().toBuffer();
  const colour=await raw('color'),normal=bump?await raw('normal'):null,parts=[];
  let covered=0;
  if(!bump)for(let i=3;i<colour.length;i+=4)covered+=Number(colour[i]>=threshold);
  for(let w=width/2;w>=1;w/=2){
   const block=width/w,n=block*block,rgba=Buffer.alloc(w*w*4);
   for(let y=0;y<w;y++)for(let x=0;x<w;x++){
    let r=0,g=0,b=0,a=0,weight=0,u=0,v=0,squares=0;
    for(let j=0;j<block;j++)for(let i=0;i<block;i++){
     const p=4*((y*block+j)*width+x*block+i),alpha=colour[p+3]/255;
     // Alpha is roughness on opaque surfaces. Only cutouts need alpha-weighted colour.
     const t=bump?1:alpha;
     r+=linear[colour[p]]*t;g+=linear[colour[p+1]]*t;b+=linear[colour[p+2]]*t;weight+=t;a+=alpha;
     if(normal){
      const dx=(normal[p]/127.5-1)*bump,dy=(normal[p+1]/127.5-1)*bump;
      u+=dx;v+=dy;squares+=dx*dx+dy*dy;
     }
    }
    const p=4*(y*w+x),div=weight||1;
    rgba[p]=encode(r/div);rgba[p+1]=encode(g/div);rgba[p+2]=encode(b/div);
    // Broaden the specular lobe only by the unresolved variance in the live XY slopes.
    const variance=Math.max(0,squares/n-(u*u+v*v)/(n*n));
    rgba[p+3]=Math.round(255*Math.min(1,((a/n)**4+.5*variance)**.25));
   }
   if(!normal&&w>=4){
    const histogram=new Uint32Array(256);for(let i=3;i<rgba.length;i+=4)histogram[rgba[i]]++;
    let k=255,c=0;while(k>1&&c+histogram[k]<covered/n)c+=histogram[k--];
    const gain=threshold/(k+(Math.abs(c-covered/n)<Math.abs(c+histogram[k]-covered/n)?1:0));
    for(let i=3;i<rgba.length;i+=4)rgba[i]=Math.min(255,Math.round(rgba[i]*gain));
   }
   const webp=await sharp(rgba,{raw:{width:w,height:w,channels:4}}).webp({quality:90,alphaQuality:100,effort:4}).toBuffer();
   const header=Buffer.alloc(4);header.writeUInt32LE(webp.length);parts.push(header,webp);
  }
  const out=Buffer.concat(parts);await writeFile(base+'-color.mips',out);console.log(base,out.length);
 }
}
