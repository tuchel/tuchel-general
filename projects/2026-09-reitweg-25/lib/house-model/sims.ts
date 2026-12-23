import * as T from 'three';
import {createMover} from './walk';
import type {Point} from './site-data';
import {ROUTINES,type Step} from './sims-routines';
import {createBody,type Body} from './sims-body';

/** Sims Mode: the two of them, in Bavarian dress, go about a five-minute day of their own in the house and garden
 * (sims-routines.ts), from the start each time it is turned on. Each figure is a skinned glTF (public/assets/models/
 * CREDITS.md) with captured movement: walking, standing, looking about, working with the hands, sitting down, sitting,
 * standing up and turning on the spot. sims-body.ts adds what depends on where they are: feet on the treads, eyes and
 * head, and the swing of her skirt. Heights are standing heights without shoes; `speed` (m/s) is that of the captured
 * walk at the figure's size. */
export const SIMS={
 him:{url:'/assets/models/sims-him.glb',height:1.80,speed:1.1,routine:ROUTINES.him},
 her:{url:'/assets/models/sims-her.glb',height:1.65,speed:.87,routine:ROUTINES.her},
} as const;
/** The captured movements each figure carries. */
export const CLIPS=['walk','idle','look','work','sit','sit_down','stand_up','turn_left','turn_right','turn_left_180','turn_right_180'] as const;
export type Clip=typeof CLIPS[number];
/** What a movement does to the figure as a whole, sampled evenly from its start to its end: the turn (radians) and the
 * travel of the hips (m, ahead and to the left). The clips themselves stay on the spot. */
export type Motion=Partial<Record<Clip,{seconds:number;stride?:number;yaw?:number[];ahead?:number[];side?:number[]}>>;
/** The largest step up or down a figure takes between floors (m), as the eye-level walker does (walk.ts). */
const STEP=.45,TURN=3.2,FADE=.35;
/** Setting off and coming to rest (s), the radius that rounds a path's corners (m), the least turn made on the spot
 * (radians) and how much faster than captured it is made; the share of a full stride taken on a stair. */
const START=.7,STOP=.8,ROUND=.4,SPOT=.6,BRISK=1.25,CLIMB=.55;
const SECONDS:Record<Clip,number>={walk:1.2,idle:12,look:4,work:12,sit:15,sit_down:3.5,stand_up:3,turn_left:2.4,turn_right:2.4,turn_left_180:2.4,turn_right_180:2.4};

export type Figure={root:T.Object3D;speed:number;routine:readonly Step[];motion?:Motion;mixer?:T.AnimationMixer;actions?:Partial<Record<Clip,T.AnimationAction>>;body?:Body};
type Walk={walk:true;points:Point[];at:number[];length:number;pace:number;v:number;up:number;down:number;start:number;end:number};
type Turn={clip:Clip;by:number;seconds:number};
type Stay={walk:false;clip:'idle'|'work'|'sit';from:Point;spot:Point;face:Point;start:number;end:number;arrive:number;heading:number;leave:number;turn?:Turn;turnBack?:Turn;sitDown:number;standUp:number};
type Leg=Walk|Stay;
const wrap=(a:number)=>Math.atan2(Math.sin(a),Math.cos(a)),toward=(a:Point,b:Point)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
const curve=(c:number[]|undefined,t:number)=>{if(!c)return 0;const x=T.MathUtils.clamp(t,0,1)*(c.length-1),i=Math.min(c.length-2,Math.floor(x));return c[i]+(c[i+1]-c[i])*(x-i);};

/** A path with its corners rounded. */
export function rounded(path:readonly Point[],radius=ROUND):Point[]{
 const out:Point[]=[path[0]];
 for(let i=1;i<path.length-1;i++){
  const a=path[i-1],b=path[i],c=path[i+1],ab=Math.hypot(b[0]-a[0],b[1]-a[1]),bc=Math.hypot(c[0]-b[0],c[1]-b[1]);
  const cut=Math.min(radius,ab*.45,bc*.45);if(cut<.02||Math.abs(wrap(toward(b,c)-toward(a,b)))<.05){out.push(b);continue;}
  const p:Point=[b[0]+(a[0]-b[0])*cut/ab,b[1]+(a[1]-b[1])*cut/ab],q:Point=[b[0]+(c[0]-b[0])*cut/bc,b[1]+(c[1]-b[1])*cut/bc];
  for(let k=0;k<=8;k++){const t=k/8,u=1-t;out.push([p[0]*u*u+2*b[0]*u*t+q[0]*t*t,p[1]*u*u+2*b[1]*u*t+q[1]*t*t]);}
 }
 out.push(path.at(-1)!);return out;
}

/** A routine as a timetable. A walk takes its length at the figure's speed (times its pace), easing into and out of it
 * beside a stay; a stay takes its seconds, the turns at either end and sitting down and standing up included. */
export function timetable(routine:readonly Step[],speed:number,motion:Motion={}){
 const legs:Leg[]=[];let time=0,last:Point|undefined;const seconds=(c:Clip)=>motion[c]?.seconds??SECONDS[c];
 const turnOf=(by:number):Turn|undefined=>{
  if(Math.abs(by)<SPOT)return;const clip=`turn_${by>0?'left':'right'}${Math.abs(by)>2.3?'_180':''}` as Clip;return {clip,by,seconds:seconds(clip)/BRISK};
 };
 routine.forEach((step,i)=>{
  if('path' in step){
   const points=rounded(step.path),at=[0];for(let k=1;k<points.length;k++)at.push(at[k-1]+Math.hypot(points[k][0]-points[k-1][0],points[k][1]-points[k-1][1]));
   const pace=step.pace??1,length=at.at(-1)!,v=speed*pace,before=routine[i-1],after=routine[i+1];
   const share=Math.min(1,length/(v*(START+STOP)*.5+.01)),up=!before||'stay' in before?START*share:0,down=!after||'stay' in after?STOP*share:0;
   legs.push({walk:true,points,at,length,pace,v,up,down,start:time,end:time+=length/v+up/2+down/2});last=points.at(-1);
  }else{
   const from=last??(routine.find((s):s is Extract<Step,{path:Point[]}>=>'path' in s)!.path[0]);
   legs.push({walk:false,clip:step.stay,from,spot:step.at??from,face:step.face,start:time,end:time+=step.seconds,arrive:0,heading:toward(from,step.face),leave:0,sitDown:step.stay==='sit'?seconds('sit_down'):0,standUp:step.stay==='sit'?seconds('stand_up'):0});
  }
 });
 // The turns between a stay and the walks on either side of it, the day beginning again where it ended.
 legs.forEach((leg,i)=>{
  if(leg.walk)return;const n=legs.length;
  const before=legs[(i+n-1)%n],after=legs[(i+1)%n];
  leg.arrive=before.walk?toward(before.points.at(-2)!,before.points.at(-1)!):before.heading;leg.leave=after.walk?toward(after.points[0],after.points[1]):leg.heading;
  // A day that begins with a stay begins already facing its way.
  if(i>0)leg.turn=turnOf(wrap(leg.heading-leg.arrive));else leg.arrive=leg.heading;leg.turnBack=turnOf(wrap(leg.leave-leg.heading));
 });
 return {legs,length:time};
}
const along=(leg:Walk,d:number):[number,number,number]=>{
 let i=1;while(i<leg.at.length-1&&leg.at[i]<d)i++;
 const [ax,az]=leg.points[i-1],[bx,bz]=leg.points[i],span=leg.at[i]-leg.at[i-1],t=span?T.MathUtils.clamp((d-leg.at[i-1])/span,0,1):1;
 return [ax+(bx-ax)*t,az+(bz-az)*t,Math.atan2(bx-ax,bz-az)];
};
/** How far along a walk the figure is `t` seconds into it. */
const covered=(leg:Walk,t:number)=>{
 const {v,up,down,length}=leg,total=leg.end-leg.start;
 if(t<up)return v*t*t/(2*up);const left=total-t;
 return left<down?length-v*left*left/(2*down):v*(t-up/2);
};

/** The figures following their routines over the scene's surfaces: walks follow their paths, the feet on the floor below
 * (a stair one tread at a time); a stay turns the figure to face its point and, to sit, settles it onto the seat. A floor
 * that is hidden (the upper floor in the ground-floor cutaway) holds the figure at its height rather than dropping it. */
export function createRoutines(figures:Figure[],surfaces:()=>T.Mesh[]){
 const mover=createMover(surfaces);let meshes:T.Mesh[]=[],gathered=-1,clock=0;
 const ground=(x:number,z:number,top:number)=>mover.groundAt(x,z,top,meshes);
 const ws=figures.map(f=>({...f,table:timetable(f.routine,f.speed,f.motion),time:0,y:0,heading:0,open:1,sky:0,x:0,z:0,steps:0,went:0,raised:0,weights:new Map<Clip,number>()}));
 type Who=typeof ws[number];
 /** Where a figure is at `time`, which way it faces, and the movement it makes: the clip and the second of it. */
 const at=(w:Who,time:number)=>{
  const t=((time%w.table.length)+w.table.length)%w.table.length,leg=w.table.legs.find(l=>t<l.end)??w.table.legs.at(-1)!,m=w.motion??{};
  if(leg.walk){
   const d=covered(leg,t-leg.start),[x,z,heading]=along(leg,d);
   return {x,z,heading,exact:false,leg,clip:'walk' as Clip,second:0,went:d,lift:0,ahead:along(leg,Math.min(leg.length,d+leg.v*.8))[2]};
  }
  const s=t-leg.start,left=leg.end-t,face:Point=[Math.sin(leg.heading),Math.cos(leg.heading)];
  const pose=(clip:Clip,second:number,x:number,z:number,heading:number,lift=0)=>({x,z,heading,exact:true,leg,clip,second,went:0,lift,ahead:heading});
  const turning=(turn:Turn,second:number,start:number,p:Point)=>{
   const c=m[turn.clip],k=second/turn.seconds,total=c?.yaw?.at(-1)??1,yaw=c?.yaw?curve(c.yaw,k)/total:T.MathUtils.smootherstep(k,0,1);
   return pose(turn.clip,second*BRISK,p[0],p[1],start+turn.by*yaw);
  };
  const a=leg.turn?.seconds??0,b=leg.turnBack?.seconds??0;
  if(leg.turn&&s<a)return turning(leg.turn,s,leg.arrive,leg.from);
  if(leg.turnBack&&left<b)return turning(leg.turnBack,b-left,leg.heading,leg.from);
  // A small turn is made while standing.
  const heading=leg.heading-(leg.turn?0:wrap(leg.heading-leg.arrive)*(1-T.MathUtils.smoothstep(s,0,.8)))+(leg.turnBack?0:wrap(leg.leave-leg.heading)*T.MathUtils.smoothstep(.6-left,0,.6));
  if(leg.clip!=='sit')return pose(leg.clip,s-a,leg.from[0],leg.from[1],heading);
  // The captured hips travel back onto the seat; whatever is left of the way is shared out along it.
  const reach=(leg.from[0]-leg.spot[0])*face[0]+(leg.from[1]-leg.spot[1])*face[1],down=s-a,up=leg.standUp-(left-b);
  const seated=(k:number,clip:Clip)=>{
   const c=m[clip],rise=clip==='stand_up',own=c?.ahead?.at(-1)??0,side=curve(c?.side,k),travel=rise?-reach+curve(c?.ahead,k):curve(c?.ahead,k),e=T.MathUtils.smoothstep(k,0,1);
   const back=travel+(rise?(reach-own):(-reach-own))*e;
   return {x:leg.from[0]+face[0]*back+face[1]*side,z:leg.from[1]+face[1]*back-face[0]*side,lift:rise?1-T.MathUtils.smoothstep(k,.15,.55):T.MathUtils.smoothstep(k,.25,.6)};
  };
  if(down<leg.sitDown){const p=seated(down/leg.sitDown,'sit_down');return pose('sit_down',down,p.x,p.z,heading,p.lift);}
  if(up>0){const p=seated(up/leg.standUp,'stand_up');return pose('stand_up',up,p.x,p.z,heading,p.lift);}
  return pose('sit',down-leg.sitDown,leg.spot[0],leg.spot[1],heading,1);
 };
 // Feet onto the floor below, a little at a time along the way so a stair is climbed tread by tread.
 const settle=(w:Who,x:number,z:number)=>{
  const n=Math.max(1,Math.ceil(Math.hypot(x-w.x,z-w.z)/.15));
  for(let i=1;i<=n;i++){const px=w.x+(x-w.x)*i/n,pz=w.z+(z-w.z)*i/n,y=ground(px,pz,w.y+STEP);if(y!==undefined&&y>w.y-STEP)w.y=y;}
  w.x=x;w.z=z;
 };
 /** Sets each movement's moment and eases its share of the pose toward `want` (0 to 1, summing to 1). */
 const blend=(w:Who,want:Map<Clip,number>,moments:Partial<Record<Clip,number>>,dt:number)=>{
  if(!w.actions||!w.mixer)return;let sum=0;
  for(const clip of CLIPS){const to=want.get(clip)??0,on=w.weights.get(clip)??0,now=dt<0?to:on+T.MathUtils.clamp(to-on,-dt/FADE,dt/FADE);w.weights.set(clip,now);sum+=now;}
  for(const clip of CLIPS){
   const a=w.actions[clip],share=(w.weights.get(clip)??0)/(sum||1);if(!a)continue;a.enabled=share>0;a.setEffectiveWeight(share);
   const m=moments[clip],length=a.getClip().duration;if(m!==undefined)a.time=/_/.test(clip)?T.MathUtils.clamp(m,0,length-1e-3):((m%length)+length)%length;
  }
  w.body?.undo();w.mixer.update(0);
 };
 const show=(w:Who,dt:number)=>{
  const p=at(w,w.time),leg=p.leg,want=new Map<Clip,number>(),moments:Partial<Record<Clip,number>>={};
  if(leg.walk)settle(w,p.x,p.z);else{w.x=p.x;w.z=p.z;}
  // The walk moves on with the ground covered, so the planted foot stays where it is.
  if(leg.walk){
   const climbing=leg.pace<1,stride=(w.motion?.walk?.stride??1.2)*(climbing?CLIMB:1),step=p.went-w.went;w.went=p.went;if(step>0&&step<1)w.steps+=step/stride;
   const t=w.time%w.table.length,ease=Math.min(leg.up?T.MathUtils.smoothstep(t-leg.start,0,leg.up*.7):1,leg.down?T.MathUtils.smoothstep(leg.end-t,0,leg.down*.6):1),full=(climbing?CLIMB+.12:1)*ease;
   want.set('walk',full);want.set('idle',1-full);
  }else{
   w.went=0;
   // Standing a while, the figure looks about now and then.
   const look=w.motion?.look?.seconds??SECONDS.look,cycle=look+6,s=p.second-3,looking=p.clip==='idle'&&s>0&&s%cycle<look&&leg.end-(w.time%w.table.length)>1.5;
   want.set(looking?'look':p.clip,1);moments[looking?'look':p.clip]=looking?s%cycle:p.second;
  }
  moments.walk=w.steps*(w.motion?.walk?.seconds??SECONDS.walk);moments.idle??=w.time;
  // Working hands start and finish at the figure's side.
  if(dt<0)w.heading=p.heading;
  const diff=wrap(p.heading-w.heading);w.heading+=p.exact&&Math.abs(diff)<.3?diff*Math.min(1,dt<0?1:dt*14):Math.sign(diff)*Math.min(Math.abs(diff),TURN*Math.max(0,dt),Math.abs(diff)*Math.max(0,dt)*9);
  // Sit on the actual mattress, including the higher four-poster. Leave
  // the walking floor unchanged while easing the hips back up and down.
  let lift=0;
  if(!leg.walk&&p.lift){const seat=ground(leg.spot[0],leg.spot[1],w.y+.8);if(seat!==undefined)lift=Math.max(0,seat-w.y-.43)*p.lift;}w.raised=lift;
  w.root.position.set(w.x,w.y+lift,w.z);w.root.rotation.y=w.heading;
  blend(w,want,moments,dt);
  return p;
 };
 const restart=()=>{
  meshes=mover.solids();gathered=clock;
  for(const w of ws){
   w.time=w.steps=w.went=0;const p=at(w,0);w.x=p.x;w.z=p.z;w.y=ground(p.x,p.z,1.5)??0;w.sky=0;
   if(w.actions)for(const a of Object.values(w.actions)){a?.reset().play();if(a){a.paused=false;a.timeScale=0;}}
   show(w,-1);w.body?.reset();
  }
 };
 return {
  figures:ws as readonly Who[],
  /** Starts both from the beginning of their routines. */
  restart,
  /** Advances every figure by `dt` seconds. */
  step:(dt:number)=>{
   clock+=dt;if(gathered<0)restart();
   // What is solid is gathered twice a second: floors and renovations change only on a click.
   if(clock-gathered>.5){meshes=mover.solids();gathered=clock;}
   for(const w of ws){
    w.time+=dt;const p=show(w,dt);
    // Light indoors: how much sky the figure sees, eased, so it dims inside as the rooms do (read every half second).
    if(clock>w.sky){w.sky=clock+.5;w.open=mover.openness(new T.Vector3(w.x,w.y+1.3,w.z));}
    if(w.body&&dt>0){
     // Someone near and in front draws the eye; walking, the head leads into the turn.
     const other=ws.find(o=>o!==w&&Math.abs(o.y-w.y)<1&&Math.hypot(o.x-w.x,o.z-w.z)<5);
     const glance=other&&Math.abs(wrap(Math.atan2(other.x-w.x,other.z-w.z)-w.heading))<1.2?wrap(Math.atan2(other.x-w.x,other.z-w.z)-w.heading)*.7:0;
     w.body.step(dt,{floor:w.y,ground:(x,z)=>ground(x,z,w.y+STEP),walking:p.leg.walk,seated:p.lift,raised:w.raised,look:p.clip==='idle'||p.leg.walk?glance||wrap(p.ahead-w.heading)*.6:0});
    }
   }
  },
 };
}

/** A soft contact shadow under a figure: the static shadow map does not follow moving things. */
function contactShadow(){
 const size=64,data=new Uint8Array(size*size*4);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const r=Math.hypot(x-size/2+.5,y-size/2+.5)/(size/2),a=Math.max(0,1-r)**1.6;data.set([0,0,0,Math.round(a*255)],(y*size+x)*4);}
 const map=new T.DataTexture(data,size,size);map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;
 const mesh=new T.Mesh(new T.PlaneGeometry(.95,.95).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map,transparent:true,opacity:.42,depthWrite:false}));
 mesh.renderOrder=1;mesh.name='contact-shadow';return mesh;
}

/** A figure's materials finished for the viewer. Each set of material features is a shader program of its own, and
 * every program compiles the first time it is drawn, which stalls the page; so the figure keeps to two: everything is
 * a plain standard material, two-sided, with a colour map (white where it has none) and no normal map; fitted hair, beard and
 * lashes are cut out by alpha; the rest, skin included, is opaque (the exporter marks MakeHuman's materials as blended).
 * Every part carries its baked shade as vertex colours. Fabric sheen is left out: as exported
 * it is full white, which washes the cloth out. The figure takes the scene's shadows and light but casts none (its
 * contact shadow stands in), and stays out of the path tracer and its photographs, which read static meshes only
 * (photographic-scene.ts). */
export function finishFigure(scene:T.Object3D){
 const finished=new Map<T.Material,T.MeshStandardMaterial>(),white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
 white.colorSpace=T.SRGBColorSpace;white.magFilter=white.minFilter=T.LinearFilter;white.needsUpdate=true;
 const finish=(source:T.Material)=>{
  let m=finished.get(source);if(m)return m;
  m=new T.MeshStandardMaterial().copy(source as T.MeshStandardMaterial);
  m.map??=white;m.normalMap=null;m.side=T.DoubleSide;m.transparent=false;m.opacity=1;m.depthWrite=true;
  m.alphaTest=/^(beard|his-hair)$|eyelash/.test(m.name)?.4:0;
  m.userData.envBase=m.envMapIntensity;finished.set(source,m);return m;
 };
 scene.traverse(o=>{
  if(!(o instanceof T.Mesh))return;
  o.castShadow=false;o.receiveShadow=true;o.frustumCulled=false;o.userData.skipPhotographic=true;
  o.material=Array.isArray(o.material)?o.material.map(finish):finish(o.material);
 });
 return [...finished.values()];
}

/** Both figures, loaded and finished (finishFigure). A file that fails to load leaves its figure out. */
export async function loadSims(){
 const [{GLTFLoader},{MeshoptDecoder}]=await Promise.all([import('three/addons/loaders/GLTFLoader.js'),import('three/addons/libs/meshopt_decoder.module.js')]);
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 const group=new T.Group();group.name='sims';
 const loaded=await Promise.allSettled(Object.entries(SIMS).map(async([name,spec])=>{
  const gltf=await loader.loadAsync(spec.url),root=new T.Group();root.name=`sims-${name}`;root.add(gltf.scene);
  const materials=finishFigure(gltf.scene);
  const shadow=contactShadow();shadow.userData.skipPhotographic=true;root.add(shadow);
  const mixer=new T.AnimationMixer(gltf.scene),actions:Partial<Record<Clip,T.AnimationAction>>={};
  for(const name of CLIPS){const clip=gltf.animations.find(a=>a.name===name);if(clip)actions[name]=mixer.clipAction(clip);}
  group.add(root);const motion=gltf.scene.userData.motion as Motion|undefined;
  return {root,speed:spec.speed,routine:spec.routine,motion,mixer,actions,body:createBody(root,gltf.scene),materials:[...materials]} satisfies Figure&{materials:T.MeshStandardMaterial[]};
 }));
 for(const r of loaded)if(r.status==='rejected')console.warn('Sims figure unavailable',r.reason);
 return {group,figures:loaded.flatMap(r=>r.status==='fulfilled'?[r.value]:[])};
}
