import assert from 'node:assert/strict';
import fs from 'node:fs';
import {build} from 'esbuild';
await build({entryPoints:['lib/house-model/hearth.ts','lib/house-model/scenes.ts','lib/house-model/night-sky.ts','lib/house-model/season-details.ts','lib/house-model/room-lamps.ts'],outdir:'tmp/scene-check',bundle:true,platform:'node',format:'esm',packages:'external',outExtension:{'.js':'.mjs'}});
const {conditions,localClock,scenes,fireLevel,showerOn}=await import('../tmp/scene-check/scenes.mjs');
const {nightSky,planetPositions,skyRotation}=await import('../tmp/scene-check/night-sky.mjs');
const {seasonDetails}=await import('../tmp/scene-check/season-details.mjs');
const now=Date.parse('2026-12-31T23:45:00Z');
assert.equal(localClock(Date.parse('2026-08-12T21:00:00Z')).minutes,1380);
assert.deepEqual(localClock(now),{day:1,minutes:45,instant:now});
const current={time:now/1000,temperature_2m:0,cloud_cover:95,wind_direction_10m:270,wind_speed_10m:4,rain:0,showers:0,snowfall:1,snow_depth:.06};
const storm=conditions({current},now);
assert(storm.snowing&&!storm.raining&&storm.wind[0]>3.8&&storm.cover===.95);
assert.equal(conditions({current:{...current,snow_depth:0,snowfall:0}},now).snow,0);
assert(conditions({current:{...current,snowfall:0,rain:2}},now).raining);
assert.throws(()=>conditions({current:{...current,cloud_cover:null}},now));
assert.throws(()=>conditions({current},now+7200000));
assert(fireLevel(0)>fireLevel(1200)&&fireLevel(1800)===0);
assert.equal(showerOn(scenes.stars.day)?.name,'Perseids');
assert.equal(showerOn(348)?.name,'Geminids');
const date=new Date('2026-08-12T21:00:00Z'),planets=planetPositions(date);
assert.equal(planets.length,5);
assert(planets.every(p=>Math.abs(p.direction.length()-1)<1e-5));
const {Vector3,PerspectiveCamera}=await import('three');
const pole=new Vector3(0,0,1).applyMatrix4(skyRotation(date));
assert(Math.abs(pole.y-Math.sin(47.86*Math.PI/180))<.004&&pole.z<0&&pole.x<0);
const sky=nightSky(),camera=new PerspectiveCamera();
const shown=sky.set(date,224,-18,new Vector3(0,-1,0),0,0,true);
assert.deepEqual(shown,planets.filter(p=>p.direction.y>0).map(p=>p.body));
const dots=sky.group.getObjectByName('Catalog stars and planets');
assert(dots.count>1500&&dots.count<3000&&dots.material.opacity===1);
assert([...dots.instanceMatrix.array].every(Number.isFinite));
sky.set(date,224,-18,new Vector3(0,1,0),1,1,false);
assert.equal(dots.material.opacity,0);
sky.tick(camera,1,false,245);
assert(dots.geometry.attributes.position.getX(1)>1,'stars remain legible on a narrow screen');
sky.tick(camera,1,false,2200);
assert(Math.abs(dots.geometry.attributes.position.getX(1)-.5)<.001,'stars sharpen on a large screen');
sky.dispose();
// The moment darkens the sky that is seen, never the light it gives.
{const l=fs.readFileSync('lib/house-model/lighting.ts','utf8'),v=fs.readFileSync('lib/house-model/viewer.ts','utf8');
 assert(/env\?'':'\\ntexColor\*=uDeep;/.test(l)&&/if\(!env\)\{\n\s*colour=colour\.mul\(uniform\(1\)\.onRenderUpdate\(\(\)=>deep\.value\)\)/.test(l)&&v.includes("lighting?.deepen(world.mode==='stars'?STARLIT_SKY:1)"));}
const {hearth,FIREBOX,FIRE_DOT}=await import('../tmp/scene-check/hearth.mjs');
const fire=hearth();camera.position.copy(fire.group.position);
assert(fire.tick(20,camera,1,false));assert(!fire.tick(20.001,camera,1,false));
assert(fire.tick(20.1,camera,1,false));
assert(fire.light>0);
// The fire is lit and put out by tapping it: the firebox holds the flames, and its dot stays below and before them.
assert(FIREBOX.containsPoint(fire.group.position)&&FIRE_DOT.z<FIREBOX.min.z&&FIRE_DOT.y<fire.group.position.y);
fire.tick(1800,camera,1,false);
assert.equal(fire.light,0);
// The flames change the picture 24 times a second. They keep its average going instead of starting it over, or its edges and
// shadows would never settle; each frame is still shifted by its own part of a pixel.
{const v=fs.readFileSync('lib/house-model/viewer.ts','utf8'),line=v.split('\n').find(l=>l.includes('fire.tick('));
 assert(line.includes('post?.ease(FIRE_AVERAGE)')&&!line.includes('redraw()'),'the fire eases the average');
 assert(/gathered=still&&jitter\?gathered%32\+1:0/.test(v));
 const held=+v.match(/const FIRE_AVERAGE=(\d+);/)[1],sampled=+fs.readFileSync('lib/house-model/post.ts','utf8').match(/SAMPLED_FRAMES=(\d+);/)[1];
 assert(held>=sampled&&held<=4,'the average is long enough to keep its samples and short enough for flames');
 for(const f of ['post','post-gpu'])assert(/ease:[^\n]*Math\.min\([a-z.]*frames,most\)/.test(fs.readFileSync(`lib/house-model/${f}.ts`,'utf8')),f);}
// No moment brings a light of its own into the scene: three builds every lit shader again when the number of lights
// changes, which held the page 8 to 10 s each time the fire was lit or put out (M3 Max).
const lightless=group=>group.traverse(o=>assert(!o.isLight,`${o.name||o.type}: a moment adds no light to the scene`));
lightless(fire.group);
const reflection=fire.group.getObjectByName('Firelight in the garden windows');
camera.position.set(1.05,1.44,6.27);fire.tick(5,camera,1,true);assert(reflection.visible);
camera.position.x=7;fire.tick(5,camera,1,true);assert(!reflection.visible);
fire.dispose();
const details=seasonDetails();lightless(details.group);
for(const mode of ['spring','summer','autumn','winter','christmas','manual']){
 details.show(mode,false,false,1);
 details.group.traverseVisible(o=>{if(o.isMesh){o.geometry.computeBoundingSphere();assert(Number.isFinite(o.geometry.boundingSphere.radius));}});
}
details.dispose();
// Each is built out of sight before the first is asked for, so that its shaders are made ready with the rest of the scene.
const viewer=fs.readFileSync('lib/house-model/viewer.ts','utf8'),early=viewer.slice(viewer.indexOf('const precompile=async'));
assert(early.indexOf('kindle();')>0&&early.indexOf('kindle();')<early.indexOf('Promise.all([loadStars(),loadDecor()])')&&early.indexOf('Promise.race([moments,')>0&&early.indexOf('Promise.race([moments,')<early.indexOf('post.compileAsync(scene)'),'the moments are built before the scene is made ready, which waits only so long for their files');
assert(/!here\.includes\(late\)[\s\S]*?compileAsync\(late\.group\)/.test(early),'a late one is made ready by itself');
assert(['lighting','bake','bounce'].every(l=>viewer.includes(l+'?.receive(decor.group)')),'the dressing indoors is lit as the rooms are, not by the open sky');
// The fire lights the family room through its opening, not the walls beside it, the terrace or the floor above.
const {roomLamps}=await import('../tmp/scene-check/room-lamps.mjs'),{MeshStandardMaterial,Mesh,Group,BufferGeometry}=await import('three');
const wall=new MeshStandardMaterial(),room=new Group();room.add(new Mesh(new BufferGeometry(),wall));roomLamps(room,[{at:[0,2,0],reach:5,gain:1}]);
const shader={uniforms:{},vertexShader:'#include <project_vertex>',fragmentShader:'#include <lights_fragment_end>'};wall.onBeforeCompile(shader);
const source=shader.fragmentShader.match(/float firelight\([^]*?\n}/)[0];
const js=source.replace(/float firelight\(vec3 p,vec3 n\)/,'(p,n)=>').replace(/vec3\(([^)]*)\)-p/g,'sub([$1],p)').replace('vec3 q=p+l*t;','const q={x:p.x+l.x*t,y:p.y+l.y*t};').replace(/\bvec3 /g,'const ').replace(/float t=/,'const t=').replace(/float l?d=/,'const d=').replace(/float e=/,'const e=').replace('float direct','const direct').replace(',open;',';let open;').replace(/\b(max|pow|abs)\(/g,'Math.$1(');
const [smoothstep,step,dot,length,sub]=[(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t);},(e,x)=>x>=e?1:0,(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z,v=>Math.hypot(v.x,v.y,v.z),(a,p)=>({x:a[0]-p.x,y:a[1]-p.y,z:a[2]-p.z})];
const firelight=new Function('smoothstep','step','dot','length','sub','return '+js)(smoothstep,step,dot,length,sub),at=(x,y,z,n)=>firelight({x,y,z},{x:n[0],y:n[1],z:n[2]});
const floor=at(0,.16,7.2,[0,1,0]),beside=at(1.4,1,8.9,[0,0,-1]);
assert(floor>.02,'the floor before the hearth is lit');
assert(beside<at(1.4,1,6.5,[0,0,1]),'the wall beside the opening gets less than what faces it');
assert.equal(at(0,.1,9.7,[0,0,1]),0,'none on the terrace behind the chimney');assert.equal(at(0,3.3,8,[0,1,0]),0,'none upstairs');
console.log('Live conditions, local time, seasons, burn-down, showers, planets and true north passed.');
