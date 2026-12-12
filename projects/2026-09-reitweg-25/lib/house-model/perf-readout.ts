import * as T from 'three';

/** A performance readout for `?debug=perf`: graphics-card time per render pass (where the browser offers WebGL's timer
 * queries or WebGPU timestamps), processor time per drawn frame, what is drawn, and how a resting path trace progresses. Nothing here runs
 * unless the readout is asked for. */

/** Mean of the last `size` values. */
export function rolling(size=60){
 const values:number[]=[];
 return {
  add(v:number){values.push(v);if(values.length>size)values.shift();},
  get mean(){return values.length?values.reduce((a,b)=>a+b,0)/values.length:NaN;},
 };
}

/** A resting path trace, timed from the moment the view rests: its scene ready, first image, first denoised image and
 * finish, and samples per second between the first image and the latest. */
export function traceClock(){
 let start=NaN,ready=NaN,first=NaN,denoised=NaN,done=NaN,stage=0;
 let from:{t:number;samples:number}|undefined,latest:{t:number;samples:number}|undefined;
 return {
  rest(t:number){start=t;ready=first=denoised=done=NaN;stage=0;from=latest=undefined;},
  ready(t:number){if(Number.isFinite(start)&&Number.isNaN(ready))ready=t-start;},
  step(t:number,result:{samples:number;denoised:number}|undefined,finished:boolean){
   if(!Number.isFinite(start))return;
   if(result){
    if(Number.isNaN(first)){first=t-start;from={t,samples:result.samples};}
    latest={t,samples:result.samples};
    if(result.denoised){stage=result.denoised;if(Number.isNaN(denoised))denoised=t-start;}
   }
   if(finished&&Number.isNaN(done))done=t-start;
  },
  get sceneReady(){return ready;},get firstImage(){return first;},get firstDenoised(){return denoised;},get finished(){return done;},
  get stage(){return stage;},
  get samplesPerSecond(){return from&&latest&&latest.t>from.t?(latest.samples-from.samples)/(latest.t-from.t)*1000:NaN;},
 };
}
export type TraceClock=ReturnType<typeof traceClock>;

export type ReadoutState={
 quality:string;pixelRatio:number;motionScale:number;moving:boolean;fps:number;cpu:number;
 gpu:Map<string,number>;gpuAvailable:boolean;draws:number;triangles:number;programs:number;
 /** Trees drawn in the frame, and those left out as hidden by the house (tree-occlusion.ts). */
 trees?:{drawn:number;hidden:number};
 trace?:{phase:string;clock:TraceClock};
};
const n=(v:number,digits=1)=>Number.isFinite(v)?v.toFixed(digits):'–';
const s=(ms:number)=>Number.isFinite(ms)?`${(ms/1000).toFixed(1)} s`:'–';
export function readoutText(r:ReadoutState){
 const lines=[`${r.quality} · ${r.pixelRatio}× pixels${r.motionScale<1?`, ${r.motionScale}× while moving`:''} · ${Math.round(r.fps)} fps · ${n(r.cpu)} ms processor a frame${r.moving?' · moving':''}`];
 if(!r.gpuAvailable)lines.push('graphics-card timers unavailable in this browser');
 else{
  // Four passes a line, in the order they run, under the total.
  let total=0;const parts:string[]=[];for(const [label,ms] of r.gpu){parts.push(`${label} ${n(ms)}`);total+=ms;}
  lines.push(`graphics card ms${parts.length?` · total ${n(total)}`:' · awaiting timestamps'}`);
  for(let i=0;i<parts.length;i+=4)lines.push('  '+parts.slice(i,i+4).join(' · '));
 }
 lines.push(`${r.draws} draws · ${(r.triangles/1e6).toFixed(2)} M triangles · ${r.programs} programs${r.trees?` · ${r.trees.drawn} trees, ${r.trees.hidden} hidden by the house`:''}`);
 if(r.trace){
  const c=r.trace.clock;
  lines.push(`trace ${r.trace.phase} · scene ${s(c.sceneReady)} · first image ${s(c.firstImage)} · denoised ${c.stage?`${c.stage} at ${s(c.firstDenoised)}`:'–'} · finished ${s(c.finished)} · ${n(c.samplesPerSecond,0)} samples/s`);
 }
 return lines.join('\n');
}

/** Count intervals between consecutive submitted movement frames, never idle time. */
export function motionStats(){
 const samples:number[]=[];let previous=NaN;
 return {
  add(now:number,moving:boolean){
   if(moving&&Number.isFinite(previous)){samples.push(now-previous);if(samples.length>240)samples.shift();}
   previous=moving?now:NaN;
  },
  read(){
   const sorted=samples.slice().sort((a,b)=>a-b),at=(f:number)=>sorted[Math.ceil(f*sorted.length)-1];
   return {count:sorted.length,p50:at(.5),p95:at(.95),p99:at(.99),over33:sorted.filter(v=>v>33).length,over50:sorted.filter(v=>v>50).length};
  }
 };
}
// This bounded record is available on the debug canvas for repeatable
// orbit tests. Count allocations between submissions, including background
// work. The memory estimate covers only resources tracked by Three.
type Frame={input?:number;latestInput?:number;afterTrace:boolean;submitted:number;moving:boolean;textureCreates:number;bufferCreates:number;bytes?:number};
function frameLog(renderer:T.WebGLRenderer){
 const canvas=renderer.domElement as HTMLCanvasElement&{perfFrames?:Frame[]},log:Frame[]=[];
 canvas.perfFrames=log;
 const info=renderer.info as unknown as Record<string,(resource:unknown)=>void>;
 const memory=renderer.info.memory as {total?:number;programs?:number}|undefined;
 const restore:(()=>void)[]=[];
 let input:number|undefined,latestInput:number|undefined,afterTrace=false,textureCreates=0,bufferCreates=0;
 for(const key of ['createTexture','createAttribute','createIndexAttribute','createStorageAttribute','createIndirectStorageAttribute','createReadbackBuffer','createUniformBuffer']){
  const record=info[key];if(!record)continue;
  info[key]=function(resource){
   if(key==='createTexture')textureCreates++;else bufferCreates++;
   record.call(this,resource);
  };
  restore.push(()=>{info[key]=record;});
 }
 const mark=(e:Event)=>{
  if(e.type==='pointermove'&&!(e as PointerEvent).buttons)return;
  input??=e.timeStamp;latestInput=e.timeStamp;
  if(canvas.dataset.trace&&canvas.dataset.trace!=='live')afterTrace=true;
 };
 for(const name of ['keydown','wheel','pointermove']){
  canvas.addEventListener?.(name,mark,{capture:true,passive:true});
  restore.push(()=>canvas.removeEventListener?.(name,mark,true));
 }
 return {
  submit(submitted:number,moving:boolean){
   log.push({input,latestInput,afterTrace,submitted,moving,textureCreates,bufferCreates,bytes:memory?.total});
   if(log.length>240)log.shift();
   // Keep the first drag after tracing separate from steady movement.
   if(input!==undefined&&afterTrace)canvas.dataset.afterTraceMs=String(submitted-input);
   input=latestInput=undefined;afterTrace=false;textureCreates=bufferCreates=0;
  },
  memory,
  dispose(){for(const undo of restore)undo();delete canvas.perfFrames;}
 };
}

type BeginRender=(id:string,scene:unknown,camera:unknown,target?:{texture?:{name?:string}}|null)=>void;
type Timed={render:(...args:never[])=>void};
/** The readout over the viewer (`host`). `time` measures a stretch of drawing on the graphics card and `baked` a bake
 * that did some work; `watch` times each pass of a chain; `begin` and `end` bracket a frame; `rest` and `trace` follow
 * the path trace. */
export function createPerfReadout(renderer:T.WebGLRenderer,host:HTMLElement,view:{quality:string;motionScale:number;steered?:boolean}){
 const device=renderer as unknown as {isWebGPURenderer?:boolean;inspector?:{beginRender:BeginRender};backend?:{trackTimestamp?:boolean;hasTimestampQuery?:(id:string)=>boolean;getTimestamp?:(id:string)=>number};resolveTimestampsAsync():Promise<number|undefined>};
 // The steered resolution controller owns TIME_ELAPSED_EXT during motion.
 // Never nest its queries or ask a GPUCanvasContext for a WebGL extension.
 const gl=device.isWebGPURenderer||view.steered?undefined:renderer.getContext() as WebGL2RenderingContext;
 const ext=gl?.getExtension('EXT_disjoint_timer_query_webgl2') as {TIME_ELAPSED_EXT:number;GPU_DISJOINT_EXT:number}|undefined;
 renderer.info.autoReset=false;
 type Sample={label:string;query:WebGLQuery};
 const pending:Sample[][]=[],cpu=rolling(60),frames:number[]=[],clock=traceClock();
 let current:Sample[]=[],gpu=new Map<string,number>(),resolving=false,dead=false;
 let active=false,drew=false,started=0,draws=0,triangles=0,moving=false,phase='',tracing=false,trees:{drawn:number;hidden:number}|undefined;
 // Three's inspector exposes the identifiers of the very passes the GPU
 // timestamps. Resolve only complete frames, never stall the render loop.
 const log=frameLog(renderer),cadence=motionStats(),inspector=device.inspector,previous=inspector?.beginRender;
 let labels=new Map<string,string>();
 if(device.isWebGPURenderer&&inspector&&previous)inspector.beginRender=function(id,scene,camera,target){
  previous.call(this,id,scene,camera,target);
  if(device.backend?.trackTimestamp)labels.set(id,target?.texture?.name||(!target?'screen':'other'));
 };
 const discard=(frame:Sample[])=>{for(const {query} of frame)gl?.deleteQuery(query);};
 const poll=()=>{
  if(!ext||!gl)return;
  if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
   for(const frame of pending)discard(frame);
   pending.length=0;gpu.clear();return;
  }
  // Publish complete frames only. A previous bake must never be added to a later orbit.
  while(pending.length){
   const frame=pending[0];
   if(!frame.every(({query})=>gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)))break;
   const times=new Map<string,number>();
   for(const {label,query} of frame)times.set(label,(times.get(label)??0)+gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6);
   gpu=times;discard(frame);pending.shift();
  }
  while(pending.length>12)discard(pending.shift()!);
 };
 const measure=<R>(label:string,work:()=>R,kept:(result:R)=>boolean):R=>{
  if(!ext||!gl||active)return work();
  const query=gl.createQuery();if(!query)return work();
  gl.beginQuery(ext.TIME_ELAPSED_EXT,query);active=true;let result:R|undefined,ok=false;
  try{result=work();ok=true;return result;}
  finally{gl.endQuery(ext.TIME_ELAPSED_EXT);active=false;if(ok&&kept(result as R))current.push({label,query});else gl.deleteQuery(query);}
 };
 /** A stretch of drawing for the frame on screen. */
 const time=<R>(label:string,work:()=>R):R=>{drew=true;return measure(label,work,()=>true);};
 /** Background work polled every frame (bakes, the sky): kept only when it did something, and not a drawn frame. */
 const baked=(label:string,work:()=>boolean|undefined)=>measure(label,work,done=>!!done);
 const panel=document.createElement('pre');
 panel.className='perf-readout';panel.setAttribute('aria-hidden','true');
 // Below the top bar's buttons, never wider than the view.
 Object.assign(panel.style,{position:'absolute',left:'8px',top:'64px',maxWidth:'calc(100% - 16px)',overflow:'hidden',zIndex:'5',margin:'0',padding:'6px 8px',pointerEvents:'none',font:'11px/1.45 ui-monospace,SFMono-Regular,Menlo,monospace',color:'#f4f2ea',background:'rgba(20,20,18,.72)',borderRadius:'4px',whiteSpace:'pre'});
 host.appendChild(panel);
 const show=()=>{
  poll();
  const now=performance.now();while(frames.length&&now-frames[0]>1000)frames.shift();
  const {width,height,dataset}=renderer.domElement;
  const name=dataset.renderer??(device.isWebGPURenderer?'webgpu':'webgl');
  const m=cadence.read();
  const line=m.count?'\nmovement ms · median '+n(m.p50)+' · p95 '+n(m.p95)+' · p99 '+n(m.p99)+' · '+m.over50+' over 50 ms in '+m.count:'';
  dataset.motionStats=JSON.stringify(m);
  const bytes=log.memory?.total,usage=bytes?'\nThree resources · '+n(bytes/1048576)+' MiB':'';
  panel.textContent=`${name} · ${width}×${height} · submitted frames\n`+readoutText({quality:view.quality,pixelRatio:renderer.getPixelRatio(),motionScale:view.motionScale,moving,fps:frames.length,cpu:cpu.mean,gpu,gpuAvailable:!!ext||!!device.backend?.trackTimestamp,draws,triangles,trees,programs:log.memory?.programs??renderer.info.programs?.length??0,trace:tracing?{phase,clock}:undefined})+line+usage;
 };
 const interval=setInterval(show,250);
 return {
  time,baked,background:<R>(label:string,work:()=>R)=>measure(label,work,()=>true),
  watch(passes:[string,Timed][]){for(const [label,pass] of passes){const render=pass.render.bind(pass) as (...args:never[])=>void;pass.render=(...args:never[])=>time(label,()=>render(...args));}},
  begin(){labels.clear();drew=false;started=performance.now();renderer.info.reset();},
  end(isMoving:boolean){
   if(current.length){pending.push(current);current=[];}poll();
   if(device.backend?.trackTimestamp&&!resolving){
    resolving=true;const passes=labels;labels=new Map();
    void device.resolveTimestampsAsync().then(ms=>{
     if(dead||ms===undefined||!Number.isFinite(ms))return;
     const backend=device.backend,times=new Map<string,number>();
     if(backend?.getTimestamp&&passes.size&&Array.from(passes.keys()).every(key=>backend.hasTimestampQuery?.(key))){
      for(const [id,name] of passes)times.set(name,(times.get(name)??0)+backend.getTimestamp(id));
     }
     gpu=times.size?times:new Map([['render batch',ms]]);
     renderer.domElement.dataset.gpuPasses=JSON.stringify(Object.fromEntries(gpu));
    }).catch(()=>gpu.clear()).finally(()=>{resolving=false;});
   }
   if(!drew)return;
   const now=performance.now(),r=renderer.info.render as typeof renderer.info.render&{drawCalls?:number};
   log.submit(now,isMoving);cadence.add(now,isMoving);cpu.add(now-started);frames.push(now);moving=isMoving;draws=r.drawCalls??r.calls;triangles=r.triangles;
   Object.assign(renderer.domElement.dataset,{draws:String(draws),triangles:String(triangles),submitted:String(now),moving:String(moving)});
  },
  rest(now:number){tracing=true;clock.rest(now);},
  /** The frame's trees (drawTrees). */
  trees(counts:{drawn:number;hidden:number}){trees=counts;},
  trace(now:number,result:{samples:number;denoised:number}|undefined,state:{ready:boolean;finished:boolean}){
   if(state.ready)clock.ready(now);
   clock.step(now,result,state.finished);
   phase=!state.ready?'preparing':state.finished?'finished':'sampling';
  },
  dispose(){log.dispose();if(inspector&&previous)inspector.beginRender=previous;clearInterval(interval);panel.remove();dead=true;discard(current);for(const frame of pending)discard(frame);pending.length=0;renderer.info.autoReset=true;},
 };
}
export type PerfReadout=ReturnType<typeof createPerfReadout>;
