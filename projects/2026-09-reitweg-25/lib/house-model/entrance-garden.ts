import {GRASS_SHEEN} from './meadow';
import {random} from './kit';
import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import type {TreeKind} from './foliage';
import {sitePoint as s,planPoint as p} from './site-data';
import {GARAGE_APRON,BIN_PATH,BIN_PATH_WIDTH,OLD_WALL_LINE,FORECOURT_LAWN,GARAGE_BEDS,ISLAND_LAWN,garagePoint,meet} from './front-garage';

// Photo-led dimensions, not a survey. The route joins the existing pedestrian
// gate to the first entrance-link door, leaving soil and grasses beside the gable.
export const entranceRoute=[s(362.3,449),[-25.1,-2.22],[-14.05,-1.05],[-14.05,p(505,574)[1]]] as [number,number][];
export const entranceWidth=1.35;
// The driveway meets the walk at the guest-wing corner. Toward the street,
// its northern edge skirts a planted island rather than filling the whole gap.
export const drivewayFootprint=[s(359,489),[-31.9,-2.50],[-30.2,-1.82],[-28.5,-1.15],[-27.1,-.95],[-26.3,-1.22],[-26.1,-2.59],[-24.95,-2.88],[-24.65,-1.4],p(116,535),s(498,541),s(477,716),s(337,707)] as [number,number][];
/** The walled notch, cobbled out over the road line to the asphalt 0.3 m beyond it (site-data: streetPoint). */
export const roadsideInset=(()=>{const [n,a,b,south]=[[336,399],[365,422],[346,610],[246,626]].map(([x,z])=>s(x,z)),len=Math.hypot(south[0]-n[0],south[1]-n[1]),out=[-(south[1]-n[1])/len*.35,(south[0]-n[0])/len*.35];
 return [[n[0]+out[0],n[1]+out[1]],n,a,b,south,[south[0]+out[0],south[1]+out[1]]] as [number,number][];})();
export const drivewayIsland=[[-33.3,-4.40],[-31.6,-3.75],[-29.3,-2.90],[-27.2,-2.15],[-26.65,-1.7],[-27.1,-1.12],[-28.5,-1.32],[-30.2,-1.99],[-31.9,-2.67],[-33.3,-2.9]];
/** Trees and a shrub along the walk that the owner's photographs show (the walk from the pedestrian gate in summer,
 * autumn and snow, the drive from both ends and from the guest roof, the frontage from the lane): world metres. Two
 * slender broadleaves in the bed along the guest wing's gable, their crowns up near its ridge and grown away from the wall, out of the study behind it; a Japanese-style pine in
 * the island between walk and drive, its trunk bending toward the walk; and a small multi-stemmed tree in the bed north
 * of the walk, just inside the gate. As garden trees: [x, z, crown radius, height, kind, tint, lean]. */
const site=(x:number,z:number):[number,number]=>[x*181/12+874,z*181/12+531.5];
export const ENTRANCE_TREES:(readonly [number,number,number,number,TreeKind,undefined,readonly [number,number]])[]=([
 [-23.7,-.85,1.35,6.5,'broadleaf',[0,-1.1]],[-22.3,-.8,1.25,6.2,'broadleaf',[.1,-1.1]],
 [-30.4,-2.7,2.4,4.8,'pine',[.4,-.7]],[-31.3,-6.3,1.3,4,'broadleaf',[0,-.3]],
] as [number,number,number,number,TreeKind,[number,number]][]).map(([x,z,r,h,kind,lean])=>[...site(x,z),r,h,kind,undefined,lean] as const);
/** Rounded evergreen shrubs, [x, z, radius, height], world metres: a rhododendron about 1.7 m tall and 1.9 m across in
 * the island just inside the gate, and two lower ones north of the gate, behind the grasses (the walk photographed
 * toward the gate). */
export const ENTRANCE_SHRUBS:[number,number,number,number][]=[[-32.4,-3.27,.95,1.7],[-30.1,-7.05,.9,1.5],[-28.9,-6.45,.75,1.3]];
export function insideEntrancePolygon(x:number,z:number,points:number[][]){let yes=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a[1]>z)!==(b[1]>z)&&x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0])yes=!yes;}return yes;}
function ribbon(points:[number,number][],width:number){
 const sides=[-1,1].map(side=>points.map((q,i)=>{const before=points[Math.max(0,i-1)],after=points[Math.min(points.length-1,i+1)];const normals=[];for(const [a,b] of [[before,q],[q,after]]){const len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(len)normals.push(new T.Vector2(-(b[1]-a[1])/len,(b[0]-a[0])/len));}const n=normals.reduce((v,n)=>v.add(n),new T.Vector2()).normalize();const reach=width/2/Math.max(.5,n.dot(normals[0]));return [q[0]+side*n.x*reach,q[1]+side*n.y*reach] as [number,number];}));return [...sides[0],...sides[1].reverse()];
}
export const entranceFootprint=ribbon(entranceRoute,entranceWidth);
/** The drive in two parts: its south end, which the front garage turns to lawn (FORECOURT_LAWN), and the rest. The lawn's
 * east side, on the strip kept along the guest wing, meets the drive's south edge; its west side runs up the apron's
 * edge to it. */
const southEdge=[drivewayFootprint[11],drivewayFootprint[12]],lawnEast=meet(southEdge[0],southEdge[1],FORECOURT_LAWN[0],FORECOURT_LAWN[1]),lawnWest=meet(southEdge[0],southEdge[1],FORECOURT_LAWN.at(-2)!,FORECOURT_LAWN.at(-1)!);
const keptDriveway=[...drivewayFootprint.slice(0,12),lawnEast,...FORECOURT_LAWN.slice(1,-1),drivewayFootprint[12]];
const reclaimedDriveway=[lawnEast,...FORECOURT_LAWN.slice(1,-1),lawnWest];
/** With the front garage: its apron, and the path from it to the bin room. */
export const binPathFootprint=ribbon(BIN_PATH.map(([m,v])=>garagePoint(m,v)),BIN_PATH_WIDTH);
export function buildEntranceGarden(realistic:boolean){
 const group=new T.Group();group.name='front-door-walkway';
 const stone=new T.MeshStandardMaterial({color:'#8c8879',roughness:.96}),joints=new T.MeshStandardMaterial({color:'#737364',roughness:1}),soil=new T.MeshStandardMaterial({color:'#665a42',roughness:1}),gravel=new T.MeshStandardMaterial({color:'#c2bb9e',roughness:1}),wood=new T.MeshStandardMaterial({color:'#78654a',roughness:.9});
 const poly=(points:number[][],y:number,depth:number,mat:T.Material,name:string)=>{const shape=new T.Shape(points.map(([x,z])=>new T.Vector2(x,-z)));const geo=new T.ExtrudeGeometry(shape,{depth,bevelEnabled:false});geo.rotateX(-Math.PI/2);const m=new T.Mesh(geo,mat);m.position.y=y;m.name=name;m.receiveShadow=true;group.add(m);return m;};
 poly(entranceFootprint,.014,.03,joints,'narrow-entrance-cobble-base');
 poly(keptDriveway,.013,.03,joints,'driveway-cobble-base');
 // The drive's south end, in a group of its own: the front garage turns it to lawn.
 const forecourt=new T.Group();forecourt.name='forecourt-drive';forecourt.userData.replacedBy='garage';group.add(forecourt);
 forecourt.add(poly(reclaimedDriveway,.013,.03,joints,'forecourt-cobble-base'));
 poly(roadsideInset,.013,.03,joints,'roadside-inset-cobble-base');
 // The last short approach rises one shallow step to the entrance threshold.
 const stepX=-16.0,stepZ=-2.22+(stepX+25.1)*1.17/11.05;
 const landing=ribbon([[stepX,stepZ],entranceRoute[2],entranceRoute[3]],entranceWidth);
 poly(landing,.044,.085,joints,'front-door-shallow-step');
 const rand=random(821);
 const dummy=new T.Object3D(),color=new T.Color(),cobbleGeometry=new T.BoxGeometry(.166,.032,.116),dx=.18,dz=.13;
 const paved=(x:number,z:number)=>insideEntrancePolygon(x,z,entranceFootprint)||insideEntrancePolygon(x,z,drivewayFootprint)||insideEntrancePolygon(x,z,roadsideInset);
 const planted=(x:number,z:number)=>[...GARAGE_BEDS,ISLAND_LAWN].some(bed=>insideEntrancePolygon(x,z,bed));
 const corners=[[-.082,-.057],[.082,-.057],[.082,.057],[-.082,.057]];
 const lay=(stones:{x:number;z:number;y:number}[],name:string)=>{const cobbles=new T.InstancedMesh(cobbleGeometry,stone,stones.length);cobbles.name=name;cobbles.receiveShadow=true;cobbles.castShadow=realistic;
  stones.forEach((q,i)=>{dummy.position.set(q.x,q.y+(rand()-.5)*.004,q.z);dummy.rotation.set(0,(rand()-.5)*.025,0);dummy.scale.set(.97+rand()*.05,1,.97+rand()*.05);dummy.updateMatrix();cobbles.setMatrixAt(i,dummy.matrix);const light=.93+rand()*.13;color.setRGB(light,light,.96*light);cobbles.setColorAt(i,color);});return cobbles;};
 // At an edge of the paving a stone is cut to it: what of the stone at `x`, `z` lies in `area`, [x, z] each. Its shade goes
 // by its place, so that two areas that meet on one stone agree.
 const cut=(x:number,z:number,area:number[][])=>{let piece=area;
  for(const [axis,sign,at] of [[0,1,x-.083],[0,-1,x+.083],[1,1,z-.058],[1,-1,z+.058]]){const kept=(q:number[])=>(q[axis]-at)*sign>=0,out:number[][]=[];
   piece.forEach((q,i)=>{const last=piece[(i+piece.length-1)%piece.length];if(kept(q)!==kept(last)){const t=(at-last[axis])/(q[axis]-last[axis]);out.push([last[0]+(q[0]-last[0])*t,last[1]+(q[1]-last[1])*t]);}if(kept(q))out.push(q);});piece=out;}
  return Math.abs(T.ShapeUtils.area(piece.map(([a,b])=>new T.Vector2(a,b))))>.0008?piece:undefined;};
 const cutStone=stone.clone();cutStone.vertexColors=true;
 const layCut=(pieces:{x:number;z:number;y:number;piece:number[][]}[],name:string)=>{
  const parts=pieces.map(({x,z,y,piece})=>{const g=new T.ExtrudeGeometry(new T.Shape(piece.map(([a,b])=>new T.Vector2(a,-b))),{depth:.032,bevelEnabled:false});g.rotateX(-Math.PI/2);g.translate(0,y-.016,0);
   const h=Math.sin(x*127.1+z*311.7)*43758.5453,light=.93+(h-Math.floor(h))*.13,n=g.attributes.position.count,tones=new Float32Array(n*3);for(let i=0;i<n;i++)tones.set([light,light,.96*light],i*3);g.setAttribute('color',new T.BufferAttribute(tones,3));return g;});
  const mesh=new T.Mesh(mergeGeometries(parts)!,cutStone);parts.forEach(g=>g.dispose());mesh.name=name;mesh.receiveShadow=true;mesh.castShadow=realistic;return mesh;};
 const whole=(x:number,z:number,inside:(x:number,z:number)=>boolean)=>inside(x,z)&&corners.every(([a,b])=>inside(x+a,z+b));
 const garageAreas=[GARAGE_APRON,binPathFootprint,OLD_WALL_LINE] as [number,number][][],wider=(x:number,z:number)=>paved(x,z)||garageAreas.some(a=>insideEntrancePolygon(x,z,a));
 // One world-aligned bond and shared material make the join continuous.
 for(const [points,name,drive] of [[entranceFootprint,'individual-entrance-cobbles',false],[drivewayFootprint,'individual-driveway-cobbles',true],[roadsideInset,'individual-roadside-inset-cobbles',true]] as const){
  const minX=Math.min(...points.map(q=>q[0])),maxX=Math.max(...points.map(q=>q[0])),minZ=Math.min(...points.map(q=>q[1])),maxZ=Math.max(...points.map(q=>q[1]));
  const stones:{x:number;z:number;y:number}[]=[],pieces:{x:number;z:number;y:number;piece:number[][]}[]=[];
  for(let row=Math.floor(minZ/dz)-1;row*dz<maxZ+dz;row++)for(let col=Math.floor(minX/dx)-1;col*dx<maxX+dx;col++){
   const x=col*dx+(row%2)*dx/2,z=row*dz;
   if(!whole(x,z,paved)){const piece=cut(x,z,points);if(piece)pieces.push({x,z,y:insideEntrancePolygon(x,z,landing)?.146:.061,piece});}
   if(!insideEntrancePolygon(x,z,points)||(drive&&insideEntrancePolygon(x,z,entranceFootprint)))continue;
   if(corners.every(([a,b])=>paved(x+a,z+b)))stones.push({x,z,y:insideEntrancePolygon(x,z,landing)?.146:.061});
  }
  // The garage takes up the stones where it lays lawn or plants its beds and the lawn beside them.
  const lifted=(q:{x:number;z:number})=>drive&&(insideEntrancePolygon(q.x,q.z,FORECOURT_LAWN)||planted(q.x,q.z));
  group.add(lay(stones.filter(q=>!lifted(q)),name));
  if(stones.some(lifted))forecourt.add(lay(stones.filter(lifted),'forecourt-driveway-cobbles'));
  // The garage's wider paving lays whole stones over some of the cut ones.
  const gone=(q:{x:number;z:number})=>lifted(q)||whole(q.x,q.z,wider);
  for(const [to,some,label] of [[group,pieces.filter(q=>!gone(q)),name],[forecourt,pieces.filter(gone),'forecourt-driveway-cobbles']] as const)if(some.length)to.add(layCut(some,label+'-cut'));
 }
 // The front garage's apron and bin path, and the old recessed wall's line, in the same bond: their own stones, and the
 // ones along the old edges that the wider paving now carries. Shown with the garage.
 {const garage=new T.Group();garage.name='garage-cobbles';garage.visible=false;group.add(garage);const areas=garageAreas;
  for(const [points,name] of [[GARAGE_APRON,'garage-apron-cobble-base'],[binPathFootprint,'bin-path-cobble-base'],[OLD_WALL_LINE,'old-wall-line-cobble-base']] as const)garage.add(poly(points,.013,.03,joints,name));
  const laid=(x:number,z:number)=>(paved(x,z)&&corners.every(([a,b])=>paved(x+a,z+b)));
  const xs=areas.flat().map(q=>q[0]),zs=areas.flat().map(q=>q[1]),stones:{x:number;z:number;y:number}[]=[],pieces:{x:number;z:number;y:number;piece:number[][]}[]=[];
  for(let row=Math.floor((Math.min(...zs)-.2)/dz);row*dz<Math.max(...zs)+.2;row++)for(let col=Math.floor((Math.min(...xs)-.2)/dx)-1;col*dx<Math.max(...xs)+.2;col++){
   const x=col*dx+(row%2)*dx/2,z=row*dz;
   if(planted(x,z)||laid(x,z))continue;
   if(whole(x,z,wider))stones.push({x,z,y:.061});else for(const area of areas){const piece=cut(x,z,area);if(piece)pieces.push({x,z,y:.061,piece});}
  }
  garage.add(lay(stones.filter(q=>!insideEntrancePolygon(q.x,q.z,binPathFootprint)),'garage-apron-cobbles'),lay(stones.filter(q=>insideEntrancePolygon(q.x,q.z,binPathFootprint)),'bin-path-cobbles'),layCut(pieces,'garage-cobbles-cut'));
 }
 // A narrow wall-side bed and a deeper, scalloped lawn-side island.
 const wallBed=[[-24.4,-1.37],[-15.02,-.36],[-15.02,.91],[-24.4,-.08]];
 const lawnBed=[[-26,-3.26],[-25.2,-4.7],[-23,-5.4],[-20.1,-5.15],[-17.6,-4.35],[-15.7,-3.05],[-15.9,-2.04],[-18.9,-2.19],[-22.4,-2.55]];
 const gateBed=[[-33.3,-6.7],[-30.6,-6.85],[-27.5,-5.4],[-26.1,-3.7],[-28.2,-4.02],[-31.3,-5.12]];
 const beds=[wallBed,lawnBed,gateBed,drivewayIsland];beds.forEach((bed,i)=>poly(bed,.01,.015,soil,'entrance-planting-bed-'+i));
 // Pale drainage gravel follows the timber wall and stays separate from the walk.
 poly([[-24.7,-.05],[-14.98,.99],[-14.98,1.12],[-24.7,.09]],.015,.025,gravel,'gable-drainage-gravel');
 const blades:number[]=[];for(let k=0;k<11;k++){const t=k/10,y=Math.sin(t*Math.PI*.85)*.58,r=t*t*.63,w=.023*(1-t)+.002;blades.push(r-w,y,0,r+w,y,0);}
 const index:number[]=[];for(let k=0;k<10;k++)index.push(k*2,k*2+1,k*2+2,k*2+1,k*2+3,k*2+2);
 const bladeGeo=new T.BufferGeometry();bladeGeo.setAttribute('position',new T.Float32BufferAttribute(blades,3));bladeGeo.setIndex(index);bladeGeo.computeVertexNormals();const leaf=new T.MeshStandardMaterial({color:'#658342',roughness:.94,side:T.DoubleSide});
 const clumps:[number,number][]=[];
 for(const bed of beds){const xs=bed.map(q=>q[0]),zs=bed.map(q=>q[1]);for(let x=Math.min(...xs)+.15;x<Math.max(...xs);x+=.5)for(let z=Math.min(...zs)+.15;z<Math.max(...zs);z+=.49){const a=x+(rand()-.5)*.25,b=z+(rand()-.5)*.25;if(insideEntrancePolygon(a,b,bed))clumps.push([a,b]);}}
 const count=realistic?48:24;
 const tufted=(at:[number,number][],y:number,name:string)=>{const grass=new T.InstancedMesh(bladeGeo,leaf,at.length*count);grass.name=name;grass.castShadow=realistic;grass.receiveShadow=true;let i=0;
  for(const [x,z] of at)for(let j=0;j<count;j++){const scale=.66+rand()*.53;dummy.position.set(x+(rand()-.5)*.12,y,z+(rand()-.5)*.12);dummy.scale.set(scale,.7+rand()*.45,scale);dummy.rotation.set(0,rand()*Math.PI*2,0);dummy.updateMatrix();grass.setMatrixAt(i,dummy.matrix);const light=.78+rand()*.4;grass.setColorAt(i++,color.setRGB(light,light,.83*light));}
  return grass;};
 group.add(tufted(clumps,.036,'entrance-arching-ornamental-grasses'));
 const box=(x:number,z:number,w:number,h:number,d:number,mat:T.Material)=>{const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),mat);mesh.position.set(x,h/2+.02,z);mesh.castShadow=true;group.add(mesh);};
 // Unlit timber bollards, as photographed along the wall-side planting.
 for(const x of [-23.6,-20.2,-16.8])box(x,-2.22+(x+25.1)*1.17/11.05+.99,.12,.61,.12,wood);
 // With the garage, its beds where the drive was (front-garage.ts): soil just above the cobbles' bed, and the island's
 // grasses in tufts about 0.5 m apart, filling narrow ends too and keeping clear of the island's own; between the walk's
 // strip and the lane, lawn over the cobbles' bed.
 {const beds=new T.Group();beds.name='garage-beds';beds.visible=false;group.add(beds);
  GARAGE_BEDS.forEach((bed,i)=>beds.add(poly(bed,.03,.022,soil,'garage-bed-'+i)));
  const lawn=new T.MeshPhysicalMaterial({color:realistic?'#a0b18d':'#acb89a',roughness:1,specularIntensity:GRASS_SHEEN});lawn.userData.photo='lawn';beds.add(poly(ISLAND_LAWN,.03,.016,lawn,'garage-island-lawn'));
  const tufts:[number,number][]=[],clear=[[0,0],[.12,0],[-.12,0],[0,.12],[0,-.12]];
  for(const bed of GARAGE_BEDS){const xs=bed.map(q=>q[0]),zs=bed.map(q=>q[1]);
   for(let z=Math.min(...zs)+.12;z<Math.max(...zs);z+=.25)for(let x=Math.min(...xs)+.12;x<Math.max(...xs);x+=.25){const a=x+(rand()-.5)*.12,b=z+(rand()-.5)*.12;
    if(clear.every(([dx,dz])=>insideEntrancePolygon(a+dx,b+dz,bed))&&[...clumps,...tufts].every(([c,d])=>Math.hypot(c-a,d-b)>.46))tufts.push([a,b]);}}
  const grass=tufted(tufts,.052,'garage-bed-grasses');grass.userData.sway='grass';beds.add(grass);}
 return group;
}
