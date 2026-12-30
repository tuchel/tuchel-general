// Runs every model check (scripts/check-house-*.mjs), several at a time, and lists those that fail. Names pick some of
// them: node scripts/check-house.mjs sun pool. A few hold time limits that a busy machine can miss, so each check that
// fails is run once more by itself; the second result counts.
import {spawn} from 'node:child_process';
import {mkdirSync,readdirSync} from 'node:fs';
import {availableParallelism} from 'node:os';

mkdirSync('tmp',{recursive:true});
const asked=process.argv.slice(2),all=readdirSync('scripts').map(f=>/^check-house-(.+)\.mjs$/.exec(f)?.[1]).filter(Boolean);
const unknown=asked.filter(name=>!all.includes(name));if(unknown.length)throw new Error(`No such check: ${unknown.join(', ')}`);
const run=name=>new Promise(resolve=>{
 const child=spawn(process.execPath,[`scripts/check-house-${name}.mjs`]),from=Date.now();let out='';
 for(const stream of [child.stdout,child.stderr])stream.on('data',d=>{out+=d;});
 child.on('close',code=>resolve({name,code,out,seconds:(Date.now()-from)/1000}));
});
// The longest checks start first; begun late, one would run on alone after the rest are done.
const longest=['renovations','compiler','batching','grass','garage','sims','snow','published','sky-links'],rank=name=>(longest.indexOf(name)+longest.length+1)%(longest.length+1);
const queue=[...(asked.length?asked:all)].sort((a,b)=>rank(a)-rank(b)),count=queue.length,failed=[],from=Date.now();
await Promise.all(Array.from({length:Math.max(1,availableParallelism()-1)},async()=>{
 for(let name;(name=queue.shift());){const r=await run(name);console.log(`${r.code?'FAILED':'passed'}  ${name}  ${r.seconds.toFixed(1)} s`);if(r.code)failed.push(name);}
}));
const still=[];
for(const name of failed){const r=await run(name);console.log(`${r.code?'FAILED':'passed'} by itself  ${name}  ${r.seconds.toFixed(1)} s`);if(r.code){still.push(name);console.log(r.out.trim());}}
console.log(`${count-still.length} of ${count} checks passed in ${((Date.now()-from)/1000).toFixed(0)} s.${still.length?` Failed: ${still.join(', ')}.`:''}`);
process.exit(still.length?1:0);
