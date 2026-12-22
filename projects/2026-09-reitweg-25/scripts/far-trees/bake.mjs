// Pictures of the model's trees for those far off (lib/house-model/far-trees.ts): node scripts/far-trees/bake.mjs
// Needs playwright's Chromium. Run it again when the woodland or spruce trees of foliage.ts change.
import {createRequire} from 'node:module';import http from 'node:http';import fs from 'node:fs';import {buildSync} from 'esbuild';import sharp from 'sharp';
const {chromium}=createRequire(import.meta.url)('playwright');
const page=buildSync({entryPoints:['scripts/far-trees/bake.ts'],bundle:true,write:false,format:'iife',loader:{'.json':'json'},logLevel:'warning'}).outputFiles[0].text;
const server=http.createServer((q,s)=>{if(q.url.startsWith('/materials/')&&!q.url.includes('..')){s.setHeader('content-type','image/webp');s.end(fs.readFileSync('public/assets'+q.url));}else if(q.url==='/bake.js')s.end(page);else{s.setHeader('content-type','text/html');s.end('<!doctype html><script src="/bake.js"></script>');}}).listen(0);
const browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
try{
 const tab=await browser.newPage();tab.on('pageerror',e=>console.error(e));tab.setDefaultTimeout(0);
 await tab.goto(`http://127.0.0.1:${server.address().port}/`);
 // A column at a time, each on a blank sheet, laid together.
 let data,width,height;
 for(let column=0;!data||column<width/256;column++){
  const part=Buffer.from(await tab.evaluate(`window.bake(${column})`),'base64');if(data)for(let i=0;i<part.length;i++)data[i]||=part[i];else({width,height}=await tab.evaluate('window.sheet'),data=part);
  console.log('tree',column+1);
 }
 // Color runs on past each outline, so that no edge takes in the empty ground between two trees.
 const near=Buffer.from(data);for(let pass=0;pass<12;pass++){const was=Buffer.from(near);for(let y=1;y<height-1;y++)for(let x=1;x<width-1;x++){const i=(y*width+x)*4;if(was[i])continue;let n=0,s=[0,0,0];for(const d of [-4,4,-width*4,width*4])if(was[i+d]){n++;for(let c=0;c<3;c++)s[c]+=was[i+d+c];}if(n)for(let c=0;c<3;c++)near[i+c]=s[c]/n;}}
 await sharp(near,{raw:{width,height,channels:4}}).webp({quality:82,alphaQuality:80,exact:true,effort:6}).toFile('public/assets/alps/far-trees.webp');
 console.log('public/assets/alps/far-trees.webp',width+'×'+height,fs.statSync('public/assets/alps/far-trees.webp').size);
}finally{await browser.close();server.close();}
