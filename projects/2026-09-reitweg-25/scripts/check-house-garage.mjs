import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
// The front garage (renovation option): a two-car garage on the lane in the south corner, doors to the north, under a
// slate roof at the guest wing's pitch; a bin room for four bins opening to the lane, reached from the drive by a cobbled
// path; a 1.2 m fence and gates on the road line across the notch, 1.8 m hedges either side; the well garden cleared to open lawn with cherries in
// bloom.
await build({entryPoints:['lib/house-model/landscape-context.ts','lib/house-model/build-model.ts','lib/house-model/renovation-data.ts','lib/house-model/front-garage.ts','lib/house-model/site-data.ts','lib/house-model/entrance-garden.ts','lib/house-model/front-garden.ts'],outdir:'tmp/garage-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external'});
const {buildHouseModel}=await import('../tmp/garage-check/build-model.mjs');
const {landscapeContext}=await import('../tmp/garage-check/landscape-context.mjs');
const {renovations,offered,renovationState}=await import('../tmp/garage-check/renovation-data.mjs');
const {garagePoint,roadPoint,GARAGE,BIN_ROOM,BIN_PATH,DRIVE_GATE,PEDESTRIAN_GATE,ROAD_LENGTH,FORECOURT_LAWN,ROSE_GARDEN,ROSE_BEDS,ROSE_EDGING,ROSE_OPENINGS,GARAGE_BEDS,ISLAND_LAWN,ISLAND_STRIP}=await import('../tmp/garage-check/front-garage.mjs');
const {sitePoint,viewpoints,treePositions}=await import('../tmp/garage-check/site-data.mjs');
// The lane's asphalt runs 0.3 m outside the road line at the plot's road corners (owner's photos, Dec 2026), not over it.
{const {ROAD_WIDTH,ROAD_AXIS,ROAD_NORMAL,ROAD_CENTER,roadOffset}=await import('../tmp/garage-check/site-data.mjs');
 for(const p of [[441,220],[336,399],[246,626],[199,849]]){const [x,z]=sitePoint(...p),dx=x-ROAD_CENTER[0],dz=z-ROAD_CENTER[1],along=dx*ROAD_AXIS[0]+dz*ROAD_AXIS[1];
  const gap=dx*ROAD_NORMAL[0]+dz*ROAD_NORMAL[1]-roadOffset(along)-ROAD_WIDTH/2;assert(gap>.2&&gap<.4,`asphalt ${gap.toFixed(2)} m clear of the road line at ${p}`);}}
const {FRUIT_TREES,SHRUBS,CHERRIES}=await import('../tmp/garage-check/front-garden.mjs');
const {drivewayFootprint,roadsideInset,insideEntrancePolygon}=await import('../tmp/garage-check/entrance-garden.mjs');

const option=renovations.find(r=>r.id==='garage');
assert(option&&offered.includes(option),'the front garage is offered in the Changes panel');
assert(option.view in viewpoints,'the front garage has its own overview');
// Bavarian building code (BayBO Art. 6(7)): at most 9 m of garage and side rooms on one boundary, mean wall height 3 m.
assert(BIN_ROOM.v1-GARAGE.v0<=9,`${(BIN_ROOM.v1-GARAGE.v0).toFixed(1)} m of building on the road line`);
assert(GARAGE.eave<=3,'eaves under 3 m');

const visible=o=>{for(;o;o=o.parent)if(!o.visible)return false;return true;};
const v3=([x,z],y)=>new T.Vector3(x,y,z);
const ray=new T.Raycaster();
const first=(from,to,root,accept=()=>true)=>{const d=to.clone().sub(from);ray.set(from,d.clone().normalize());ray.far=d.length();
 return ray.intersectObject(root,true).find(h=>h.object.isMesh&&!h.object.isInstancedMesh&&visible(h.object)&&h.object.name!=='lamp-spill'&&accept(h.object));};
const named=(o,name)=>{for(;o;o=o.parent)if(o.name===name)return true;return false;};
// Garage frame: m into the plot from the lane's road line, v along it southward.
const local=(x,z)=>{const o=garagePoint(0,0),i=garagePoint(1,0),a=garagePoint(0,1),dx=x-o[0],dz=z-o[1];return [dx*(i[0]-o[0])+dz*(i[1]-o[1]),dx*(a[0]-o[0])+dz*(a[1]-o[1])];};
const toSegment=([x,z],[ax,az],[bx,bz])=>{const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz)));return Math.hypot(x-ax-t*dx,z-az-t*dz);};
const edge=(p,poly)=>Math.min(...poly.map((a,i)=>toSegment(p,a,poly[(i+1)%poly.length])));
// The drive's south end that the garage turns to lawn: points on it at least 0.3 m in from its edges and the drive's.
const forecourt=[];for(let x=-35.5;x<=-28;x+=.4)for(let z=5.3;z<=12.5;z+=.4){const p=[x,z];if(insideEntrancePolygon(x,z,FORECOURT_LAWN)&&insideEntrancePolygon(x,z,drivewayFootprint)&&edge(p,FORECOURT_LAWN)>.3&&edge(p,drivewayFootprint)>.3)forecourt.push(p);}
// The strip kept along the guest wing: 1.2 m in from the drive's east edge, the length of the wing.
const wingStrip=[];{const [a,b]=[drivewayFootprint[10],drivewayFootprint[11]];for(let t=.05;t<=.95;t+=.05)wingStrip.push([a[0]+(b[0]-a[0])*t-1.2,a[1]+(b[1]-a[1])*t]);}
// Points 0.15 m and more inside each of the beds the garage plants where the drive was, on a 0.25 m grid.
const inBeds=GARAGE_BEDS.map(bed=>{const out=[],xs=bed.map(q=>q[0]),zs=bed.map(q=>q[1]);for(let x=Math.min(...xs);x<=Math.max(...xs);x+=.25)for(let z=Math.min(...zs);z<=Math.max(...zs);z+=.25)if(insideEntrancePolygon(x,z,bed)&&edge([x,z],bed)>=.15)out.push([x,z]);return out;});
const planted=p=>[...GARAGE_BEDS,ISLAND_LAWN].some(b=>insideEntrancePolygon(...p,b));
// And on the lawn between the island's strip and the lane.
const onLawn=[],[lx,lz]=[ISLAND_LAWN.map(q=>q[0]),ISLAND_LAWN.map(q=>q[1])];for(let x=Math.min(...lx);x<=Math.max(...lx);x+=.25)for(let z=Math.min(...lz);z<=Math.max(...lz);z+=.25)if(insideEntrancePolygon(x,z,ISLAND_LAWN)&&edge([x,z],ISLAND_LAWN)>=.15)onLawn.push([x,z]);
const removedTrees=[[246,690],[256,833],[308,839],[357,846],...FRUIT_TREES,...SHRUBS].map(([x,z])=>sitePoint(x,z));

let roseCount=0;
for(const realistic of [false,true]){
 const model=buildHouseModel(realistic,realistic?landscapeContext().group:undefined),root=model.root;model.setLevel('exterior');
 const on=state=>{model.setRenovations({...renovationState(),...state});root.updateMatrixWorld(true);};
 const garden=['granite-well-and-raised-beds','parking-yew-hedge','well-garden-back-hedge','well-garden-timber-trough','well-garden-gravel-path'];
 // Trees shown: [x, z, kind] for every visible tree.
 const trees=()=>{const out=[];root.traverse(o=>{if(!visible(o))return;
   for(const set of o.userData.treeSets??[])for(const m of set.matrices){const p=new T.Vector3().setFromMatrixPosition(m).applyMatrix4(o.matrixWorld);out.push([p.x,p.z,set.kind]);}
   if(o.userData.gardenTree)out.push([o.userData.gardenTree[0],o.userData.gardenTree[1],o.userData.gardenTree[2]]);});return out;};
 const near=(list,[x,z],d=1)=>list.some(t=>Math.hypot(t[0]-x,t[1]-z)<d);
 const laid=()=>{const out=[];root.traverse(o=>{if(o.isInstancedMesh&&/cobbles/.test(o.name)&&visible(o)){const m=new T.Matrix4();for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);out.push(new T.Vector3().setFromMatrixPosition(m).applyMatrix4(o.matrixWorld));}}});return out;};
 const on_=(stones,[x,z])=>stones.some(q=>Math.abs(q.x-x)<.13&&Math.abs(q.z-z)<.1);

 // Off: today's front garden, its hedges and trees; no garage.
 on({});
 for(const name of garden)assert(visible(root.getObjectByName(name)),`${name} stands without the garage`);
 assert(!visible(root.getObjectByName('front-garage')),'no garage when the option is off');
 {const shown=trees();for(const p of removedTrees)assert(near(shown,p),`today's tree at ${p.map(n=>n.toFixed(1))}`);
  if(realistic)assert(visible(root.getObjectByName('avenue-by-the-garage')),'the avenue tree by the lane stands without the garage');
  assert(!shown.some(t=>t[2]==='cherry'),'no cherries without the garage');}
 // Without it, today's drive: cobbled across its south end, and no roses.
 {const stones=laid();for(const p of forecourt)assert(on_(stones,p),`today's cobbles at ${p.map(n=>n.toFixed(1))}`);
  {const g=root.getObjectByName('forecourt-rose-garden');assert(g&&!visible(g),'the rose garden is built and shown only with the garage');}
  // and the drive and the notch cobbled where the garage plants its beds.
  {const g=root.getObjectByName('garage-beds');assert(g&&!visible(g),'the beds are built and shown only with the garage');}
  for(const p of [...inBeds.flat(),...onLawn])if([drivewayFootprint,roadsideInset].some(a=>insideEntrancePolygon(...p,a)&&edge(p,a)>.3))assert(on_(stones,p),`today's cobbles at ${p.map(n=>n.toFixed(1))}`);}

 on({garage:true});
 const garage=root.getObjectByName('front-garage');assert(visible(garage),'the garage stands');
 // On the road line: from the lane, the first thing met at 1.2 m along the garage and bin room is their lane wall, within
 // 0.25 m of the line.
 for(let v=GARAGE.v0+.2;v<BIN_ROOM.v1-.1;v+=.4){const hit=first(v3(garagePoint(-2,v),1.2),v3(garagePoint(3,v),1.2),root);
  assert(hit&&(named(hit.object,'front-garage')),`a lane wall at ${v.toFixed(1)} m along the lane`);
  const m=hit.point.clone().sub(v3(garagePoint(0,v),1.2)).length();assert(m<=.25,`the lane wall stands on the road line (${m.toFixed(2)} m in)`);}
 // The roof stays within the plot, its eave about 2.6 m above the lane; it pitches as steeply as the guest wing's roof.
 const roof=root.getObjectByName('front-garage-roof');assert(visible(roof),'the garage roof');
 const roofAt=m=>{const [x,z]=garagePoint(m,(GARAGE.v0+GARAGE.v1)/2),hit=first(new T.Vector3(x,9,z),new T.Vector3(x,0,z),root);return hit&&(named(hit.object,'front-garage-roof')||named(hit.object,'front-garage'))?hit:undefined;};
 assert(!roofAt(-.05),'nothing of the garage overhangs the lane');
 {const eave=roofAt(.05);assert(eave&&eave.point.y>2.4&&eave.point.y<2.85,`eave ${eave?.point.y.toFixed(2)} m over the lane wall`);}
 const garagePitch=Math.atan(roofAt(2).point.y-roofAt(1).point.y);
 const guestRoof=root.getObjectByName('guest-roof');guestRoof.updateMatrixWorld(true);
 // The guest roof's slope away from its roof windows: heights 1 m apart across it, where both rays meet the slope.
 const guestAt=(x,z)=>{const p=new T.Vector3(x,0,z).applyMatrix4(guestRoof.matrixWorld),hit=first(new T.Vector3(p.x,12,p.z),new T.Vector3(p.x,0,p.z),guestRoof);return hit&&/roof-slope/.test(hit.object.name)?hit.point.y:undefined;};
 const guestPitch=[-4,-2,0,2,4].map(z=>[guestAt(1,z),guestAt(2,z)]).filter(([a,b])=>a!==undefined&&b!==undefined).map(([a,b])=>Math.atan(a-b))[0];
 assert(guestPitch>.5,'the guest roof measured');
 assert(Math.abs(garagePitch-guestPitch)<.5*Math.PI/180,`garage roof ${(garagePitch*180/Math.PI).toFixed(1)}° vs guest wing ${(guestPitch*180/Math.PI).toFixed(1)}°`);
 {const ridge=roofAt((GARAGE.m0+GARAGE.m1)/2).point.y;assert(ridge>4.8&&ridge<5.3,`ridge ${ridge.toFixed(2)} m`);}
 // Two doors in the north gable, facing the drive; none on the lane.
 for(const m of [GARAGE.m0+1.6,GARAGE.m1-1.6]){const hit=first(v3(garagePoint(m,GARAGE.v0-3),1),v3(garagePoint(m,GARAGE.v0+1),1),root);
  assert(hit&&named(hit.object,'front-garage-door'),`a garage door faces north at ${m.toFixed(1)} m in (${hit?.object.name})`);}
 // The bin room: four bins, a pair of doors to the lane, a door to the garden.
 const bins=[];garage.traverse(o=>{if(o.name==='wheelie-bin'&&visible(o))bins.push(new T.Vector3().setFromMatrixPosition(o.matrixWorld));});
 assert.equal(bins.length,4,'four bins');
 for(const b of bins){const [m,v]=local(b.x,b.z);assert(v>BIN_ROOM.v0&&v<BIN_ROOM.v1&&m>BIN_ROOM.m0&&m<BIN_ROOM.m1,'each bin stands in the bin room');}
 const binDoor=(from,to,name)=>{const hit=first(v3(garagePoint(...from),1),v3(garagePoint(...to),1),root);assert(hit&&named(hit.object,name),`${name} (${hit?.object.name})`);return hit;};
 binDoor([-2,(BIN_ROOM.v0+BIN_ROOM.v1)/2],[1,(BIN_ROOM.v0+BIN_ROOM.v1)/2],'bin-room-lane-door');
 binDoor([BIN_ROOM.m1+2,BIN_PATH.at(-1)[1]],[BIN_ROOM.m1-.5,BIN_PATH.at(-1)[1]],'bin-room-garden-door');
 // A cobbled path, in the driveway's own stones, leaves the drive and runs to the bin room's garden door.
 const driveway=root.getObjectByName('individual-driveway-cobbles');
 const stones=[];root.traverse(o=>{if(o.isInstancedMesh&&/cobbles/.test(o.name)&&visible(o)){assert.equal(o.material,driveway.material,`${o.name} are the driveway's cobbles`);assert.equal(o.geometry.parameters.width,driveway.geometry.parameters.width);
  const m=new T.Matrix4();for(let i=0;i<o.count;i++){o.getMatrixAt(i,m);stones.push(new T.Vector3().setFromMatrixPosition(m).applyMatrix4(o.matrixWorld));}}});
 const cobbled=([x,z])=>stones.some(s=>Math.abs(s.x-x)<.13&&Math.abs(s.z-z)<.1);
 const path=BIN_PATH.map(p=>garagePoint(...p));
 for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(len/.15),end=i===path.length-1?(len-.2)/len:1;
  for(let k=0;k<=n;k++){const t=k/n*end,p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];assert(cobbled(p),`cobbles at ${p.map(q=>q.toFixed(2))}`);}}
 {const door=path.at(-1);assert(stones.some(s=>Math.hypot(s.x-door[0],s.z-door[1])<.3),'the cobbles reach the bin room door');}
 // The apron joins the existing drive: cobbles all the way from the parking to the garage doors.
 {const from=[-34.5,3],to=garagePoint(GARAGE.m1-1,GARAGE.v0-.3),n=30;assert(insideEntrancePolygon(...from,drivewayFootprint),'starts on the drive');
  for(let k=0;k<=n;k++)assert(cobbled([from[0]+(to[0]-from[0])*k/n,from[1]+(to[1]-from[1])*k/n]),'cobbled from the drive to the garage doors');}
 // Where the old recessed wall stood, and along the drive's old edge, the cobbles run on without a gap.
 for(const [a,b] of [[sitePoint(365,422),sitePoint(346,610)],[sitePoint(346,610),sitePoint(337,707)]])for(let t=.02;t<=.98;t+=.01){const p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];assert(cobbled(p)||planted(p),`cobbles or planting where the old wall stood and along the drive's edge, at ${p.map(q=>q.toFixed(2))}`);}
 // The drive keeps what a car needs and the walk its ways; the rest is planted. Paved: the walk across the notch to the
 // pedestrian gate, and along the guest wing to the bay; the lane, 1.2 m either side of a car's path as it turns in at
 // the drive gate on a 5 m radius (a Model Y turns in a 12.1 m circle kerb to kerb) until it straightens for the doors;
 // 5 m straight in at each door.
 {const along=(a,b,step=.15)=>{const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/step);return Array.from({length:n+1},(_,k)=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);};
  const paved=(p,what)=>assert(cobbled(p)&&!planted(p),`${what}, at ${p.map(q=>q.toFixed(2))}`);
  for(const p of along([-33.93,-5.47],roadPoint((PEDESTRIAN_GATE[0]+PEDESTRIAN_GATE[1])/2,.3)))paved(p,'the walk crosses the notch to the pedestrian gate');
  for(const p of along([-25.5,-1.3],[-25.5,2.5]))paved(p,'the walk reaches the bay along the guest wing');
  const unit=([x,z])=>{const l=Math.hypot(x,z);return [x/l,z/l];},o=roadPoint(0),inward=unit([roadPoint(0,1)[0]-o[0],roadPoint(0,1)[1]-o[1]]),south=unit([garagePoint(0,1)[0]-garagePoint(0,0)[0],garagePoint(0,1)[1]-garagePoint(0,0)[1]]);
  const gate=roadPoint((DRIVE_GATE[0]+DRIVE_GATE[1])/2,.4),dot=south[0]*inward[0]+south[1]*inward[1],n=unit([south[0]-dot*inward[0],south[1]-dot*inward[1]]),c=[gate[0]+5*n[0],gate[1]+5*n[1]];
  const turn=Math.atan2(inward[0]*south[1]-inward[1]*south[0],dot);
  for(let k=0;k<=20;k++){const a=turn*.8*k/20,r0=[-n[0],-n[1]],d=[r0[0]*Math.cos(a)-r0[1]*Math.sin(a),r0[0]*Math.sin(a)+r0[1]*Math.cos(a)];
   for(const r of [3.8,5,6.2])paved([c[0]+d[0]*r,c[1]+d[1]*r],`the lane sweeps round from the drive gate, ${r} m from the turn's centre`);}
  for(const [a,b] of [[GARAGE.m0+.4,GARAGE.m0+2.9],[GARAGE.m0+3.5,GARAGE.m0+6]])for(let m=a+.3;m<=b-.3;m+=.3)for(let v=GARAGE.v0-5;v<=GARAGE.v0-.1;v+=.3)paved(garagePoint(m,v),'straight in at the door');}
 // Each bed: soil, no cobbles, and the island's own grasses all over it.
 {const beds=root.getObjectByName('garage-beds');assert(beds&&visible(beds),'the beds are planted with the garage');
  const grasses=beds.getObjectByName('garage-bed-grasses'),island=root.getObjectByName('entrance-arching-ornamental-grasses');
  assert(grasses?.isInstancedMesh&&grasses.geometry===island.geometry&&grasses.material===island.material,"the beds take the island's grasses");
  const tufts=[],m=new T.Matrix4(),at=new T.Vector3();for(const g of [grasses,island])for(let i=0;i<g.count;i++){g.getMatrixAt(i,m);at.setFromMatrixPosition(m);tufts.push([at.x,at.z]);}
  inBeds.forEach((points,i)=>{assert(points.length>=3,`bed ${i} is tested at ${points.length} points`);for(const p of points){
   assert(!cobbled(p),`no cobbles in bed ${i}, at ${p.map(q=>q.toFixed(2))}`);
   const hit=first(v3(p,1),v3(p,-.1),root,o=>!named(o,'entrance-rhododendron')&&o.name!=='shrub-leaf-cards');assert(hit&&named(hit.object,'garage-beds'),`soil in bed ${i} at ${p.map(q=>q.toFixed(2))} (${hit?.object.name})`);
   assert(tufts.some(t=>Math.hypot(t[0]-p[0],t[1]-p[1])<.6),`grasses all over bed ${i}, at ${p.map(q=>q.toFixed(2))}`);}});
  // Between the walk's strip and the lane, lawn: no cobbles and no grasses. The strip is 1.3 m deep across the walk.
  assert(onLawn.length>=20,`the lawn is tested at ${onLawn.length} points`);
  for(const p of onLawn){assert(!cobbled(p),`no cobbles on the lawn, at ${p.map(q=>q.toFixed(2))}`);
   const hit=first(v3(p,1),v3(p,-.1),root,o=>!named(o,'entrance-rhododendron')&&o.name!=='shrub-leaf-cards');assert(hit&&hit.object.material.userData.photo==='lawn'&&named(hit.object,'garage-beds'),`lawn at ${p.map(q=>q.toFixed(2))} (${hit?.object.name})`);
   {const t=tufts.find(t=>Math.hypot(t[0]-p[0],t[1]-p[1])<.1);assert(!t,`no grasses on the lawn, at ${p.map(q=>q.toFixed(2))} (${t})`);}}
  {const [a,b]=[GARAGE_BEDS[0][1],GARAGE_BEDS[0][2]];for(let t=.1;t<=.9;t+=.1){const p=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=[-(b[1]-a[1])/len,(b[0]-a[0])/len];
   const at=d=>[p[0]+n[0]*d,p[1]+n[1]*d];assert(insideEntrancePolygon(...at(ISLAND_STRIP-.1),GARAGE_BEDS[0])&&insideEntrancePolygon(...at(ISLAND_STRIP+.1),ISLAND_LAWN),`the strip is ${ISLAND_STRIP} m deep along the walk`);}}}
// The drive's south end, where cars no longer stand, is lawn; the strip along the guest wing stays cobbled to its garden
 // door. With the well garden's lawn it makes one rose garden: a border of roses all round, edged in box on the lawn
 // side, open to the drive and opposite the garden door, and the cherries down its middle.
 {const stones=laid();for(const p of forecourt)assert(!on_(stones,p),`lawn, not cobbles, at ${p.map(n=>n.toFixed(1))}`);
  for(const p of wingStrip)assert(on_(stones,p),`the strip along the guest wing stays cobbled, at ${p.map(n=>n.toFixed(1))}`);
  const inBed=p=>ROSE_BEDS.some(b=>insideEntrancePolygon(...p,b)),toBed=p=>Math.min(...ROSE_BEDS.map(b=>edge(p,b)));
  const trunks=CHERRIES.map(([x,z])=>sitePoint(x,z));
  for(const p of forecourt.filter(p=>!inBed(p)&&toBed(p)>.4&&trunks.every(t=>Math.hypot(t[0]-p[0],t[1]-p[1])>.6))){const hit=first(v3(p,3),v3(p,-.1),root);
   assert(hit&&hit.point.y<.03&&hit.object.material.userData.photo==='lawn',`lawn at ${p.map(n=>n.toFixed(1))} (${hit?.object.name} at ${hit?.point.y.toFixed(3)})`);}
  const garden=root.getObjectByName('forecourt-rose-garden');assert(garden&&visible(garden),'the rose garden');
  const roses=garden.getObjectByName('forecourt-roses'),blooms=garden.getObjectByName('forecourt-rose-blooms');
  assert(roses?.isInstancedMesh&&roses.count>=60,`a border of roses (${roses?.count})`);roseCount=roses.count;
  const m=new T.Matrix4(),at=new T.Vector3(),planted=[];
  for(let i=0;i<roses.count;i++){roses.getMatrixAt(i,m);at.setFromMatrixPosition(m);const p=[at.x,at.z];planted.push(p);
   assert(inBed(p)&&edge(p,ROSE_GARDEN)>.25&&Math.min(...ROSE_EDGING.map(([a,b])=>toSegment(p,a,b)))>.2,`rose ${i} stands in the border, clear of the paving and the box`);}
  // All the way round: along every side, 0.6 m in, a rose within 0.6 m every metre, but at the two openings.
  ROSE_GARDEN.forEach((a,i)=>{const b=ROSE_GARDEN[(i+1)%ROSE_GARDEN.length],len=Math.hypot(b[0]-a[0],b[1]-a[1]),[cx,cz]=ROSE_GARDEN.reduce((c,q)=>[c[0]+q[0]/ROSE_GARDEN.length,c[1]+q[1]/ROSE_GARDEN.length],[0,0]);
   const n=[-(b[1]-a[1])/len,(b[0]-a[0])/len],k=(n[0]*(cx-a[0])+n[1]*(cz-a[1]))>0?.6:-.6;
   for(let d=.6;d<len-.6;d+=1){const p=[a[0]+(b[0]-a[0])*d/len+n[0]*k,a[1]+(b[1]-a[1])*d/len+n[1]*k];if(ROSE_OPENINGS.some(([o,w])=>Math.hypot(o[0]-p[0],o[1]-p[1])<w/2+.6))continue;
    assert(planted.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<.6),`roses along side ${i}, at ${p.map(v=>v.toFixed(1))}`);}});
  for(const [[x,z],w] of ROSE_OPENINGS){assert(!planted.some(q=>Math.hypot(q[0]-x,q[1]-z)<w/2),`the opening at ${[x,z].map(v=>v.toFixed(1))} is clear`);
   const hit=first(v3([x,z],2),v3([x,z],0),root);assert(!hit||!named(hit.object,'forecourt-rose-edging'),'no box across an opening');}
  // In bloom, in several colours, at shrub-rose height.
  assert(blooms?.isInstancedMesh&&blooms.count>=roses.count*8,'roses in bloom');
  const colours=new Set();for(let i=0;i<blooms.count;i++){const c=new T.Color();blooms.getColorAt(i,c);colours.add(c.getHexString());blooms.getMatrixAt(i,m);at.setFromMatrixPosition(m);assert(at.y>.25&&at.y<1.1,`a bloom at ${at.y.toFixed(2)} m`);}
  assert(colours.size>=3,`blooms in ${colours.size} colours`);
  // Clipped box along the lawn side, knee-low (the roses' leaves spill over it).
  const box=garden.getObjectByName('forecourt-rose-edging');
  for(const [a,b] of ROSE_EDGING){const p=[(a[0]+b[0])/2,(a[1]+b[1])/2],hit=first(v3(p,2),v3(p,0),box);assert(hit&&hit.point.y>.18&&hit.point.y<.45,`box edging at ${p.map(n=>n.toFixed(1))} (${hit?.point.y.toFixed(2)})`);}
  // The cherries stand down the middle, inside the border.
  const [ne,nw,,sw,se]=ROSE_GARDEN,top=[(ne[0]+nw[0])/2,(ne[1]+nw[1])/2],bottom=[(sw[0]+se[0])/2,(sw[1]+se[1])/2];
  for(const t of trunks){assert(toSegment(t,top,bottom)<.3,`a cherry on the garden's middle line (${t.map(v=>v.toFixed(1))})`);assert(insideEntrancePolygon(...t,ROSE_GARDEN)&&!inBed(t)&&toBed(t)>1.4,'a cherry in the lawn, clear of the roses');}}
 // The well garden, its hedges and its trees give way to open lawn; three cherries stand in it, in bloom.
 for(const name of garden)assert(!visible(root.getObjectByName(name)),`${name} gives way to lawn`);
 {const hedges=[];root.traverse(o=>{if(o.isMesh&&visible(o)&&(()=>{for(let a=o;a;a=a.parent)if(/hedge/.test(a.name))return true;return false;})())hedges.push(o);});
  // Only the rose garden's clipped box stands on it.
  for(let x=-35.5;x<=-28.5;x+=.5)for(let z=12.8;z<=20.2;z+=.5){ray.set(new T.Vector3(x,6,z),new T.Vector3(0,-1,0));ray.far=7;assert(ray.intersectObjects(hedges,false).every(h=>named(h.object,'forecourt-rose-garden')),`no hedge in the lawn at ${x}, ${z}`);}}
 const shown=trees();
 for(const p of removedTrees)assert(!near(shown,p,.5),`the tree at ${p.map(n=>n.toFixed(1))} gives way`);
 const cherries=shown.filter(t=>t[2]==='cherry');assert.equal(cherries.length,CHERRIES.length,'the cherries stand');assert(cherries.length>=3);
 for(const c of cherries){for(let i=1;i<path.length;i++)assert(toSegment(c,path[i-1],path[i])>1.5,'cherries stand clear of the bin path');
  const [m,v]=local(c[0],c[1]);assert(m>GARAGE.m1+2||v>GARAGE.v1+2||v<GARAGE.v0-2,'cherries stand clear of the garage');}
 // No tree of the lane's avenue stands in the bin room or the garage.
 if(realistic){const byGarage=root.getObjectByName('avenue-by-the-garage');assert(byGarage&&!visible(byGarage),'the avenue tree at the bin room gives way');
  for(const t of shown){const [m,v]=local(t[0],t[1]);assert(!(m>-1&&m<GARAGE.m1&&v>GARAGE.v0-1&&v<BIN_ROOM.v1+1),`no tree in the garage or bin room (${t.map(n=>typeof n==='number'?n.toFixed(1):n)})`);}}
 // In bloom: the cherry crowns are pale pink, not green.
 const bloom=[];
 if(realistic)root.traverse(o=>{if(!visible(o))return;for(const set of o.userData.treeSets??[])if(set.kind==='cherry')for(const c of set.crowns){const col=c.geometry.attributes.color;if(!col)continue;let r=0,g=0,b=0;for(let i=0;i<col.count;i++){r+=col.getX(i);g+=col.getY(i);b+=col.getZ(i);}bloom.push([r/col.count,g/col.count,b/col.count]);}});
 else root.traverse(o=>{if(o.isMesh&&visible(o)&&o.userData.gardenTree?.[2]==='cherry'&&o.name==='tree-crown')bloom.push(o.material.color.toArray());});
 assert(bloom.length,'cherry crowns drawn');
 for(const [r,g,b] of bloom)assert(r>g*1.05&&b>g&&r>.3,`a blossom pink crown (${[r,g,b].map(n=>n.toFixed(2))})`);
 // The road line: a fence no taller than 1.2 m (the local ordinance's limit for a front fence) across the notch, with a sliding drive
 // gate and a pedestrian gate the walker passes; the old recessed wall and its returns are gone.
 for(let u=.3;u<ROAD_LENGTH-.2;u+=.25){const [x,z]=roadPoint(u,.08),hit=first(new T.Vector3(x,4,z),new T.Vector3(x,0,z),root);
  assert(hit&&hit.point.y<=1.201&&hit.point.y>1.1,`fence ${hit?.point.y.toFixed(2)} m tall at ${u.toFixed(2)} m along the notch`);}
 // North and south of the notch the road line is a clipped hedge 1.8 m tall, not fence: from the plot's north-west corner
 // to the notch, and along the lane either side of the garage and bin room.
 {const hedgeAt=(x,z)=>{const hit=first(new T.Vector3(x,4,z),new T.Vector3(x,0,z),root);return hit&&hit.point.y>1.5&&hit.point.y<2.05&&named(hit.object,'roadside-hedge');};
  const [nx,nz]=sitePoint(441,220),[mx,mz]=sitePoint(336,399),len=Math.hypot(mx-nx,mz-nz),inward=[(mz-nz)/len,-(mx-nx)/len];
  for(let t=.15;t<=.95;t+=.05){const p=[nx+(mx-nx)*t+.5*inward[0],nz+(mz-nz)*t+.5*inward[1]];assert(hedgeAt(...p),`the hedge runs north to the corner, at ${p.map(q=>q.toFixed(2))}`);}
  for(const v of [.4,2.5,4.8,14.5]){const [x,z]=garagePoint(.5,v);assert(hedgeAt(x,z),`the hedge runs along the lane at ${v} m`);}
  for(const v of [6,9,12.5]){const [x,z]=garagePoint(.5,v),hit=first(new T.Vector3(x,4,z),new T.Vector3(x,0,z),root);assert(hit&&!named(hit.object,'roadside-hedge'),`no hedge in the garage or bin room at ${v} m`);}}
 for(const [name,[a,b]] of [['garage-drive-gate',DRIVE_GATE],['garage-pedestrian-gate',PEDESTRIAN_GATE]]){const leaf=root.getObjectByName(name);assert(leaf&&visible(leaf),name);
  leaf.traverse(o=>{if(o.isMesh)assert(o.userData.passable,`${name} lets the walker through`);});
  const [x,z]=roadPoint((a+b)/2,.08),hit=first(new T.Vector3(x,3,z),new T.Vector3(x,0,z),root);assert(hit&&named(hit.object,name),`${name} spans its opening`);}
 for(const front of [false,true]){on({garage:true,front});
  for(const [x,z] of [sitePoint(355,516),sitePoint(296,618),sitePoint(352,410)]){const hit=first(new T.Vector3(x,4,z),new T.Vector3(x,0,z),root);
   assert(!hit||hit.point.y<.3,`with the arrival wall ${front?'on':'off'}, the old recessed wall is gone at ${[x,z].map(n=>n.toFixed(1))}`);}}
 on({front:true});{const [x,z]=sitePoint(355,516),hit=first(new T.Vector3(x,4,z),new T.Vector3(x,0,z),root);assert(hit&&hit.point.y>1.8,'the arrival wall alone keeps the recessed line');}
 on({});model.dispose();
 console.log(`Passed (${realistic?'realism':'natural'}): garage ${(BIN_ROOM.v1-GARAGE.v0).toFixed(1)} m on the road line at ${(garagePitch*180/Math.PI).toFixed(1)}°; ${bins.length} bins; ${cherries.length} cherries in bloom; ${roseCount} roses round the rose garden.`);
}
