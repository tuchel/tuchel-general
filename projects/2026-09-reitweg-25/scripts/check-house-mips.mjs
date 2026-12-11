import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import sharp from 'sharp';

// Covers every colour chain the viewer requests. Full resolution still comes from the original file.
const stats=async source=>{
 const {data,info}=await sharp(source).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 let covered=0,alpha=0;
 for(let i=3;i<data.length;i+=4){covered+=Number(data[i]>=.42*255);alpha+=data[i];}
 return {width:info.width,height:info.height,coverage:covered*4/data.length,mean:alpha*4/data.length/255};
};
for(const [tier,size,dir] of [['Balanced',512,''],['Detailed',1024,''],['Extreme',1024,'scanned/']]){
 let total=0,count=0;
 for(const name of ['leaves','oak','stone','roof']){
  const leaf=name==='leaves',base='public/assets/materials/'+(leaf?'':dir)+name+'-'+size+'-color';
  const src=await stats(base+'.webp'),bytes=await readFile(base+'.mips');
  let width=size;
  for(let p=0;p<bytes.length;){
   const length=bytes.readUInt32LE(p);p+=4;assert(length&&length+p<=bytes.length);
   const level=await stats(bytes.subarray(p,p+length));p+=length;count++;
   width/=2;assert.equal(level.width,width);assert.equal(level.height,width);
   if(leaf&&width>=16)assert(Math.abs(src.coverage-level.coverage)<.035,tier+' leaf coverage at '+width);
   if(!leaf)assert(level.mean>=src.mean-.006&&level.mean<=src.mean+.12,tier+' '+name+' roughness at '+width);
  }
  assert.equal(width,1);total+=bytes.length;
 }
 console.log(tier,count,'authored mip levels,',total,'bytes');
}
