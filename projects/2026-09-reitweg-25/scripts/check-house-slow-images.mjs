// Until a surface's images arrive the model wears plain colors, never black: each texture starts as one pixel.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
globalThis.ImageData??=class{constructor(data,width,height){Object.assign(this,{data,width,height});}};
const outfile=new URL('../tmp/slow-images-check.mjs',import.meta.url).pathname;
await build({entryPoints:[new URL('../lib/house-model/surface-materials.ts',import.meta.url).pathname],bundle:true,platform:'node',format:'esm',external:['three','three/*'],outfile,logLevel:'error'});
const {loadSurfaceTextures}=await import(outfile),T=await import('three');
T.TextureLoader.prototype.loadAsync=()=>new Promise(()=>{});globalThis.fetch=()=>new Promise(()=>{});
const textures=loadSurfaceTextures(1024,{capabilities:{getMaxAnisotropy:()=>1}},()=>{});
for(const name of ['cladding','roof','oak','stone','lawn','deck','linen','plaster','bark']){
 const {color,normal}=textures.get(name);
 for(const t of [color,normal])assert(t.image.width===1&&t.userData.standIn&&t.version>0,`${name} starts with a stand-in`);
 const [r,g,b,a]=color.image.data;assert(Math.min(r,g,b)>25&&a>90,`${name} is not black: ${r} ${g} ${b}`);
 assert.deepEqual([...normal.image.data],[128,128,255,255]);
}
assert(!textures.get('leaves').color.image,'leaves wait for their shapes');
const source=file=>fs.readFileSync(new URL(`../lib/house-model/${file}`,import.meta.url),'utf8');
assert(/target\.dispose\(\);target\.userData\.standIn=false/.test(source('surface-materials.ts')),'the one-pixel copy is given back before the image goes up');
assert.equal(source('photographic-scene.ts').match(/color\.userData\.standIn\|\|normal\.userData\.standIn/g)?.length,2,'the ray tracer waits for the images');
// A download that breaks off is asked for again.
{let asked=0;const wait=globalThis.setTimeout;globalThis.setTimeout=done=>wait(done,0);
 T.TextureLoader.prototype.loadAsync=async url=>{if(url.includes('normal'))return new T.Texture();if(++asked<3)throw new Error('connection lost');const t=new T.Texture();t.image={width:4,height:4};return t;};
 const retried=loadSurfaceTextures(1024,{capabilities:{getMaxAnisotropy:()=>1}},()=>{}),deck=retried.get('deck').color;await retried.ready;globalThis.setTimeout=wait;
 assert.equal(asked,3);assert(deck.image.width===4&&!deck.userData.standIn&&source('downloads.ts').match(/RETRIES=\[(\d+,?){4,}\]/),'the third try brings the image');}
// On WebGPU the straight pixels are let go once the graphics card has them; the image they came from stays for the tracer.
{const sheet={width:4,height:4};T.TextureLoader.prototype.loadAsync=async()=>{const t=new T.Texture();t.image=sheet;return t;};
 globalThis.document={createElement:()=>({getContext:()=>({drawImage(){},getImageData:(x,y,w,h)=>new ImageData(new Uint8ClampedArray(w*h*4),w,h)})})};
 const kept=loadSurfaceTextures(1024,{isWebGPURenderer:true,capabilities:{getMaxAnisotropy:()=>1}},()=>{}),{color,normal}=kept.get('deck');await kept.ready;delete globalThis.document;
 assert(color.image.data&&color.onUpdate&&normal.image===sheet&&!normal.onUpdate,'colours go up as straight pixels');const version=color.version;color.onUpdate(color);
 assert(color.image===sheet&&!color.onUpdate&&color.version===version,'then the pixels are let go, without another upload');}
// The page opens toward the Alps: the land's pictures go ahead of the surfaces', and are asked for again too.
for(const file of ['alpine-terrain.ts','open-country.ts'])assert(/persistent\(/.test(source(file))&&/'high'/.test(source(file)),`${file} loads first`);
console.log('Passed: nine surfaces plain and not black while their images load, leaves wait, the ray tracer waits, and a broken download is asked for again.');
