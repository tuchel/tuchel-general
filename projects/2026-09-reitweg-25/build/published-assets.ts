import {cpSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import type {Plugin} from 'vite';
import photos from '../lib/photos.json';
import {photoChecks} from '../lib/house-model/site-data';

/** The public site gets the files the portal asks for, and nothing else in `public/assets`: that folder also holds the
 * owner studio's concept pictures and the 201 photographs of the house. A file at the top of the folder is published if
 * the built code names it; a folder within it, if the built code reads from it. A house photograph the About page does
 * not list stops the build. */
export function publishedAssets():Plugin{
 let from='';
 const allowed=new Set(photoChecks.map(p=>p.file)),house=new Set(photos.map(p=>p.src.split('/').pop()!));
 return {name:'published-assets',apply:'build',config:()=>({build:{copyPublicDir:false}}),configResolved(config){from=config.publicDir;},
  writeBundle(options,bundle){
   const code=Object.values(bundle).map(f=>f.type==='chunk'?f.code:typeof f.source==='string'?f.source:'').join('\n'),to=options.dir!;
   for(const entry of readdirSync(from))if(entry!=='assets')cpSync(join(from,entry),join(to,entry),{recursive:true});
   for(const entry of readdirSync(join(from,'assets'),{withFileTypes:true})){
    const {name}=entry;if(!code.includes(entry.isDirectory()?`assets/${name}/`:name))continue;
    if(house.has(name)&&!allowed.has(name))this.error(`${name} is a photograph of the house that the About page does not list. It would be public.`);
    cpSync(join(from,'assets',name),join(to,'assets',name),{recursive:true});
   }
  }};
}
