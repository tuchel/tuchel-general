import * as T from 'three';

/** What a figure's captured movement cannot know, added on top of it each frame: feet on the floor that is there (a
 * stair's treads), a head and eyes that look about and blink, and a skirt that swings, hangs and falls over the knees. */
export type BodyContext={
 /** The floor under the figure (world m) and the floor at any point near it. */
 floor:number;ground:(x:number,z:number)=>number|undefined;
 walking:boolean;
 /** 0 standing to 1 seated, and how far the figure is raised to its seat (m): the feet stay down. */
 seated:number;raised:number;
 /** Where to look, left (+) or right of straight ahead (radians). */
 look:number;
};
export type Body=ReturnType<typeof createBody>;
/** The skirt at rest as the file gives it: the pelvis bone's turn, and each chain's joints from the pelvis (m). */
type SkirtRest={pelvis:[number,number,number,number];points:[number,number,number][][]};
const UP=new T.Vector3(0,1,0),SUBSTEP=1/60;

export function createBody(root:T.Object3D,scene:T.Object3D){
 const bone=(name:string)=>scene.getObjectByName(name);
 // The movement mixer writes a bone only when its value changes, so what is added here is taken off again before it runs.
 const kept=new Map<T.Object3D,T.Quaternion>();
 const undo=()=>{for(const [b,q] of kept)b.quaternion.copy(q);kept.clear();};
 const keep=(b:T.Object3D)=>{if(!kept.has(b))kept.set(b,b.quaternion.clone());};
 const pq=new T.Quaternion(),wq=new T.Quaternion(),turn=new T.Quaternion();
 /** Turns a bone by a rotation given in world space. */
 const rotate=(b:T.Object3D,by:T.Quaternion)=>{keep(b);b.parent!.getWorldQuaternion(pq);b.quaternion.premultiply(pq).premultiply(by).premultiply(pq.invert());b.updateWorldMatrix(false,true);};
 const position=(b:T.Object3D,v:T.Vector3)=>v.setFromMatrixPosition(b.matrixWorld);

 // ---- head and eyes
 const neck=bone('neck_01'),head=bone('head'),eyes=['eye_l','eye_r'].map(bone),lids=['lid_l','lid_r'].map(bone),side=new T.Vector3();
 let look=0,blink=2,glance=0,glanceTo=0,nextGlance=1;
 const face=(dt:number,c:BodyContext)=>{
  if(!neck||!head)return;
  look+=(T.MathUtils.clamp(c.look,-.9,.9)-look)*(1-Math.exp(-dt*3.5));
  if(Math.abs(look)>.002){rotate(neck,turn.setFromAxisAngle(UP,look*.4));rotate(head,turn.setFromAxisAngle(UP,look*.5));}
  // The eyes jump from point to point; the lids close for a sixth of a second every few.
  if((nextGlance-=dt)<0){nextGlance=.6+Math.random()*2.4;glanceTo=(Math.random()-.5)*.3;}
  glance+=(glanceTo-glance)*(1-Math.exp(-dt*30));for(const e of eyes)if(e)rotate(e,turn.setFromAxisAngle(UP,glance+look*.1));
  if((blink-=dt)<-.17)blink=2+Math.random()*3.5;
  const shut=blink<0?Math.sin(Math.min(1,-blink/.17)*Math.PI):0;
  if(shut>0){root.getWorldQuaternion(wq);side.set(1,0,0).applyQuaternion(wq);for(const l of lids)if(l)rotate(l,turn.setFromAxisAngle(side,shut*.82));}
 };

 // ---- feet
 const legs=['l','r'].map(s=>({thigh:bone(`thigh_${s}`),calf:bone(`calf_${s}`),foot:bone(`foot_${s}`),rise:0,read:new T.Vector3(1e9,0,0),floor:0}));
 const a=new T.Vector3(),b=new T.Vector3(),c3=new T.Vector3(),goal=new T.Vector3(),knee=new T.Vector3(),pole=new T.Vector3(),line=new T.Vector3(),from=new T.Vector3(),to=new T.Vector3(),footQ=new T.Quaternion(),ahead=new T.Vector3();
 let base:number|undefined;
 const reach=(leg:{thigh?:T.Object3D;calf?:T.Object3D;foot?:T.Object3D},lift:number)=>{
  const {thigh,calf,foot}=leg;if(!thigh||!calf||!foot)return;
  position(thigh,a);position(calf,b);position(foot,c3);foot.getWorldQuaternion(footQ);
  const l1=a.distanceTo(b),l2=b.distanceTo(c3);goal.copy(c3);goal.y+=lift;line.subVectors(goal,a);const d=Math.min(line.length(),(l1+l2)*.999);line.normalize();
  pole.subVectors(b,a);pole.addScaledVector(line,-pole.dot(line));if(pole.lengthSq()<1e-6)pole.set(0,0,1).applyQuaternion(root.quaternion);pole.normalize();
  const x=(l1*l1+d*d-l2*l2)/(2*l1*d),k=T.MathUtils.clamp(x,-1,1);knee.copy(a).addScaledVector(line,l1*k).addScaledVector(pole,l1*Math.sqrt(1-k*k));
  rotate(thigh,turn.setFromUnitVectors(from.subVectors(b,a).normalize(),to.subVectors(knee,a).normalize()));
  position(calf,b);position(foot,c3);goal.copy(a).addScaledVector(line,d);
  rotate(calf,turn.setFromUnitVectors(from.subVectors(c3,b).normalize(),to.subVectors(goal,b).normalize()));
  // The sole keeps the slope it was captured with.
  foot.getWorldQuaternion(wq);rotate(foot,turn.copy(footQ).multiply(wq.invert()));
 };
 const feet=(dt:number,c:BodyContext)=>{
  if(!legs[0].foot||!legs[1].foot)return;
  const ease=1-Math.exp(-dt*13);
  if(base===undefined||Math.abs(base-c.floor)>.6)base=c.floor;
  // The floor under each foot and just ahead of it, so a foot swings clear of the next tread.
  const floors=legs.map(leg=>{
   if(!c.walking)return c.floor;position(leg.foot!,a);
   // Read again only once the foot has moved a little: a planted foot costs nothing.
   if(Math.hypot(a.x-leg.read.x,a.z-leg.read.z)>.05||Math.abs(leg.floor-c.floor)>.45){
    leg.read.copy(a);ahead.set(0,0,.13).applyQuaternion(root.quaternion).add(a);
    const here=c.ground(a.x,a.z)??c.floor,next=c.ground(ahead.x,ahead.z)??here;leg.floor=Math.max(here,next);
   }
   return Math.abs(leg.floor-c.floor)>.45?c.floor:leg.floor;
  });
  const level=(floors[0]+floors[1])/2,gap=Math.abs(floors[0]-floors[1]);
  base+=(level-gap*.12-base)*(1-Math.exp(-dt*7));scene.position.y=base-c.floor;
  root.updateWorldMatrix(true,true);
  legs.forEach((leg,i)=>{leg.rise=Math.abs(leg.rise-floors[i])>.6?floors[i]:leg.rise+(floors[i]-leg.rise)*ease;const lift=leg.rise-base!-c.raised;if(Math.abs(lift)>.004)reach(leg,lift);});
 };

 // ---- hands: seated, they rest on the lap over the skirt rather than under it.
 const arms=['l','r'].map(s=>({thigh:bone(`upperarm_${s}`),calf:bone(`lowerarm_${s}`),foot:bone(`hand_${s}`),rise:0}));
 const hands=(c:BodyContext)=>{
  if(!chains.length||c.seated<.05)return;
  const top=(position(legs[0].thigh!,a).y+position(legs[0].calf!,b).y)/2+.15;
  for(const arm of arms){if(!arm.foot)continue;const need=top-position(arm.foot,c3).y;if(need>0)reach(arm,need*c.seated);}
 };

 // ---- the skirt: chains of joints from the waist to the hem, each pulled toward the hang of the cloth, held to its
 // length and to its neighbors, and kept outside the legs, the seat and the floor.
 const rest=scene.userData.skirt as SkirtRest|undefined,pelvis=bone('pelvis');
 const chains=rest&&pelvis?rest.points.map((points,k)=>({points:points.map(p=>new T.Vector3(...p)),bones:[0,1,2].map(r=>bone(`skirt_${String(k).padStart(2,'0')}_${r}`)!),at:points.map(()=>new T.Vector3()),was:points.map(()=>new T.Vector3())})):[];
 const pelvisRest=rest?new T.Quaternion(...rest.pelvis).invert():undefined,hang=new T.Quaternion(),lean=new T.Quaternion(),anchor=new T.Vector3(),want=new T.Vector3(),move=new T.Vector3(),mid=new T.Vector3(),out=new T.Vector3(),near=new T.Vector3(),hip=new T.Vector3(),fwd=new T.Vector3(),lie=new T.Vector3();
 const limbs=Array.from({length:4},()=>({a:new T.Vector3(),b:new T.Vector3(),ra:0,rb:0}));let settled=false;
 const segment=new T.Line3();
 /** Where a joint of the skirt lies when seated: over the thigh to the knee and down from it in front, down to the seat
  * and out along it at the sides and behind. `along` is its distance from the waist down the cloth. */
 const seatedAt=(k:number,j:number,along:number,seat:number,v:T.Vector3)=>{
  const rest_=chains[k].points[j],front=T.MathUtils.smoothstep(radial[k].dot(fwd),-.1,.55),knee_=limbs[0].b,other=limbs[2].b;
  const lap=Math.max(.15,((knee_.x+other.x)/2-anchor.x)*fwd.x+((knee_.z+other.z)/2-anchor.z)*fwd.z+.1),top=Math.max(knee_.y,other.y)+.1;
  const over=Math.min(along,lap),fall=Math.max(0,along-lap);
  v.copy(anchor).addScaledVector(fwd,over+fall*.12);v.y=T.MathUtils.lerp(anchor.y,top,Math.min(1,over/lap*1.6))-fall;
  // Across, the cloth keeps its width.
  side.set(fwd.z,0,-fwd.x);v.addScaledVector(side,(rest_.x-chains[k].points[0].x)*.75);
  const drop=Math.max(0,anchor.y-seat),down=Math.min(along,drop);
  near.copy(anchor).addScaledVector(radial[k],down*.25+Math.max(0,along-drop)*.85);near.y=anchor.y-down;
  return v.lerp(near,1-front);
 };
 /** Moves `p` out of the legs; `radial` says which way is out when it has passed through. */
 const clear=(p:T.Vector3,radial:T.Vector3)=>{
  let moved=false;
  for(const l of limbs){
   segment.set(l.a,l.b);const t=segment.closestPointToPointParameter(p,true);segment.at(t,near);const r=l.ra+(l.rb-l.ra)*t;move.subVectors(p,near);const d=move.length();
   const through=Math.abs(l.a.y-l.b.y)>l.a.distanceTo(l.b)*.75&&move.dot(radial)<0;if(d>=r&&!(through&&d<r*1.6))continue;
   if(through)move.addScaledVector(radial,-move.dot(radial)*2);if(move.lengthSq()<1e-8)move.copy(radial);
   p.copy(near).addScaledVector(move.normalize(),r);moved=true;
  }
  return moved;
 };
 const radial=chains.map(()=>new T.Vector3());
 const skirt=(dt:number,c:BodyContext)=>{
  if(!chains.length||!pelvis||!pelvisRest)return;
  position(pelvis,hip);pelvis.getWorldQuaternion(lean);lean.multiply(pelvisRest);
  fwd.set(0,0,1).applyQuaternion(lean);fwd.y=0;fwd.normalize();hang.setFromAxisAngle(UP,Math.atan2(fwd.x,fwd.z)).slerp(lean,.25);
  legs.forEach((leg,i)=>{const t=limbs[i*2],s=limbs[i*2+1];position(leg.thigh!,t.a);position(leg.calf!,t.b);s.a.copy(t.b);position(leg.foot!,s.b);t.ra=.105+.015*c.seated;t.rb=.085+.03*c.seated;s.ra=.085+.02*c.seated;s.rb=.07;});
  const steps=settled?Math.min(4,Math.max(1,Math.round(dt/SUBSTEP))):40,h=settled?Math.min(dt,.07)/steps:SUBSTEP,seat=hip.y-.105;
  for(let n=0;n<steps;n++){
   chains.forEach((chain,k)=>{
    anchor.copy(chain.points[0]).applyQuaternion(lean).add(hip);chain.at[0].copy(anchor);radial[k].copy(chain.points[2]).setY(0).normalize().applyQuaternion(hang).setY(0).normalize();let along=0;
    for(let j=1;j<4;j++){
     const p=chain.at[j],w=chain.was[j];want.subVectors(chain.points[j],chain.points[0]).applyQuaternion(hang).add(anchor);
     if(c.seated>0){along+=chain.points[j].distanceTo(chain.points[j-1]);want.lerp(seatedAt(k,j,along,seat,lie),c.seated);}
     if(!settled&&n===0){p.copy(want);w.copy(want);}
     move.subVectors(p,w).multiplyScalar(Math.exp(-h*(4.2+c.seated*8)));w.copy(p);p.add(move).addScaledVector(want.sub(p),1-Math.exp(-h*h*[0,190,95,60][j]));
    }
   });
   // Seated, the pleats open out over the lap and the seat.
   const spread=1.08+.4*c.seated;
   for(let pass=0;pass<2;pass++){
    // Neighbors keep their spacing: the cloth neither tears apart nor folds flat.
    chains.forEach((chain,k)=>{const next=chains[(k+1)%chains.length];for(let j=1;j<4;j++){const p=chain.at[j],q=next.at[j],l=chain.points[j].distanceTo(next.points[j]);move.subVectors(q,p);const d=move.length()||1e-6,to=T.MathUtils.clamp(d,l*.7,l*spread);if(to!==d){move.multiplyScalar((d-to)/d*.5);p.add(move);q.sub(move);}}});
    chains.forEach((chain,k)=>{
     for(let j=1;j<4;j++){
      const p=chain.at[j],q=chain.at[j-1];clear(p,radial[k]);
      mid.addVectors(p,q).multiplyScalar(.5);out.copy(mid);if(clear(mid,radial[k])){out.subVectors(mid,out);p.add(out);if(j>1)q.add(out);}
      if(c.seated>.3){const ahead_=(p.x-hip.x)*fwd.x+(p.z-hip.z)*fwd.z;if(ahead_<.34)p.y=Math.max(p.y,seat+(1-c.seated)*(p.y-seat));}
      p.y=Math.max(p.y,c.floor+.05);
      const l=chain.points[j].distanceTo(chain.points[j-1]);move.subVectors(p,q);p.copy(q).addScaledVector(move.normalize(),l);
     }
    });
   }
  }
  settled=true;
  for(const chain of chains)for(let r=0;r<3;r++){
   const bone_=chain.bones[r];position(bone_,a);
   // Each bone starts from its place in the cloth at rest and swings to its joint.
   const child=r<2?chain.bones[r+1]:undefined;from.copy(child?child.position:end(chain)).applyQuaternion(bone_.getWorldQuaternion(wq)).normalize();to.subVectors(chain.at[r+1],a).normalize();
   rotate(bone_,turn.setFromUnitVectors(from,to));
  }
 };
 const tip=new T.Vector3();const end=(chain:typeof chains[number])=>tip.set(0,chain.points[3].distanceTo(chain.points[2]),0);

 return {
  /** Takes off what the last step added; call before the movement mixer runs. */
  undo,
  reset:()=>{undo();base=undefined;settled=false;look=0;scene.position.y=0;for(const l of legs){l.rise=1e3;l.read.x=1e9;}},
  step:(dt:number,c:BodyContext)=>{root.updateWorldMatrix(true,true);feet(dt,c);face(dt,c);skirt(dt,c);hands(c);},
 };
}
