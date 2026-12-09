import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {planPoint as p} from './site-data';

/**
 * The basement wine cellar as photographed by the owner (December 2026): one run of pale knotty spruce racks along the
 * room's west wall, from its south wall to just short of the light-well window. Four bays, each an X-bin over open
 * cubbies: bottles lie stacked in the X's lower and side triangles, necks out; below, four sloping display shelves
 * hold bottles label up, bases to the front. Warm LED strips under each top board light the back boards, which glow
 * brightest just under the strip. The floor is dark clinker laid in herringbone. Basement sheet coordinates; the
 * room's inner faces are x 844.3–910.7, z 463.3–665.7 (walls 0.18 m thick on the plan lines).
 */
export const WINE_CELLAR={floor:[844.3,463.3,910.7,665.7] as const,
 /** The run: from the south wall's inner face north along the west wall, metres. */
 run:{south:665.7,length:3.32,bays:4,depth:.42},
 /** Floor top in the basement group (rectFloor's slab top). */
 floorY:-2.33};

/** A small deterministic random sequence, so the bottles stand the same way in every build. */
function random(seed:number){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};}

/** Herringbone clinker, 0.20 × 0.05 m, on a 0.566 m square tile: drawn in the pattern's own frame turned 45°. */
function herringbone(){
 const W=.05,L=.2,tile=8*Math.SQRT2*W;
 // Outside a browser (the node checks) there is no canvas to draw on.
 if(typeof document==='undefined')return {texture:null,tile};
 const px=1024,s=px/tile,c=document.createElement('canvas');c.width=c.height=px;
 const g=c.getContext('2d')!,rnd=random(7);g.fillStyle='#5d554c';g.fillRect(0,0,px,px);
 const tones=['#4c2a22','#57302a','#5f3729','#45261f','#664031','#523029','#3d221c','#5a3a2f'],joint=.006*s;
 // Bricks of the pattern frame (x,y): H_k = [k, k+L]×[k, k+W] and V_k = [k+L, k+L+W]×[k+W−L, k+W], k a multiple of W,
 // repeated by (L, −L). Turned 45°, (W, W) runs along the tile's u and (L, −L) along its v.
 g.translate(px/2,px/2);g.scale(s,s);g.rotate(-Math.PI/4);
 for(let m=-6;m<=6;m++)for(let k=-24;k<=24;k++){
  const ox=k*W+m*L,oy=k*W-m*L;
  for(const [x,y,w,h] of [[ox,oy,L,W],[ox+L,oy+W-L,W,L]]){
   g.fillStyle=tones[Math.floor(rnd()*tones.length)];g.fillRect(x+joint/s,y+joint/s,w-2*joint/s,h-2*joint/s);
   // A little lime bloom and wear on some faces.
   if(rnd()<.25){g.fillStyle='rgba(190,170,150,.10)';g.fillRect(x+joint/s,y+joint/s,(w-2*joint/s)*rnd(),h-2*joint/s);}
  }
 }
 const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;
 return {texture:t,tile};
}

/** An emissive map that is brightest at the top of a face and fades down it: the LED strip's light on a back board. */
function glowFade(){
 if(typeof document==='undefined')return null;
 const c=document.createElement('canvas');c.width=4;c.height=128;const g=c.getContext('2d')!;
 const f=g.createLinearGradient(0,0,0,128);f.addColorStop(0,'#ffffff');f.addColorStop(.12,'#e6e6e6');f.addColorStop(.5,'#6a6a6a');f.addColorStop(1,'#262626');
 g.fillStyle=f;g.fillRect(0,0,4,128);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;return t;
}

/** A Bordeaux bottle along +y, its base at the origin: glass to the shoulder, the capsule over the neck. */
function bottleParts(){
 const glass=new T.LatheGeometry([[0,0],[.033,0],[.0375,.006],[.0375,.2],[.034,.222],[.022,.248],[.0145,.262],[.0145,.268],[0,.268]].map(([x,y])=>new T.Vector2(x,y)),14);
 const capsule=new T.LatheGeometry([[0,.258],[.0152,.258],[.0152,.3],[.0158,.302],[.0145,.306],[0,.306]].map(([x,y])=>new T.Vector2(x,y)),14);
 // The label: a band round the front of the body, label face toward +z.
 const label=new T.CylinderGeometry(.0382,.0382,.095,14,1,true,-1.05,2.1);label.translate(0,.105,0);
 return {glass,capsule,label};
}

export function wineCellar(basement:T.Group,material:(pale:string,natural?:string,roughness?:number)=>T.MeshStandardMaterial){
 const cellar=new T.Group();cellar.name='wine-cellar';basement.add(cellar);
 const unit=new T.BoxGeometry(1,1,1);
 const add=(parent:T.Object3D,geo:T.BufferGeometry,mat:T.Material)=>{const o=new T.Mesh(geo,mat);o.castShadow=o.receiveShadow=true;parent.add(o);return o;};
 const box=(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material)=>{const o=add(parent,unit,mat);o.position.set(x,y+h/2,z);o.scale.set(w,h,d);return o;};

 // Floor: the clinker herringbone over the whole room, a hair above the basement's stone.
 {const [x1,z1,x2,z2]=WINE_CELLAR.floor,a=p(x1,z1),b=p(x2,z2),{texture,tile}=herringbone();
  const geo=new T.PlaneGeometry(b[0]-a[0],b[1]-a[1]);geo.rotateX(-Math.PI/2);geo.translate((a[0]+b[0])/2,0,(a[1]+b[1])/2);
  const pos=geo.attributes.position,uv=geo.attributes.uv;for(let i=0;i<pos.count;i++)uv.setXY(i,pos.getZ(i)/tile,pos.getX(i)/tile);
  const floor=new T.MeshStandardMaterial({map:texture,color:texture?'#ffffff':'#5a332a',roughness:.9});
  const o=add(cellar,geo,floor);o.position.y=WINE_CELLAR.floorY+.004;o.castShadow=false;o.name='wine-cellar-floor';}

 // The rack run in its own frame: x north along the wall from the south wall, z out from the wall, y up from the floor.
 const {south,length,bays,depth:D}=WINE_CELLAR.run,[wx]=p(WINE_CELLAR.floor[0],0),[,wz]=p(0,south);
 const run=new T.Group();run.name='wine-racks';run.position.set(wx+.01,WINE_CELLAR.floorY,wz-.005);run.rotation.y=Math.PI/2;cellar.add(run);
 const spruce=material('#e6d8bc','#e0cba2',.75);spruce.userData.photo='oak';
 const lit=material('#e6d8bc','#e0cba2',.75);lit.userData.photo='oak';lit.emissive.set('#ff9d45');lit.emissiveMap=glowFade();lit.emissiveIntensity=2.2;
 const led=new T.MeshStandardMaterial({color:'#fff1d6',emissive:'#ffd29a',emissiveIntensity:4});
 const plinth=material('#4a463f','#2f2b26',.85);

 const P=length/bays,t=.036,H=2.12,base=.07,midLow=1.15,midHigh=midLow+.032,topLow=H-.032;
 box(run,length/2,0,D/2-.03,length-.02,base,D-.06,plinth);
 for(let i=0;i<=bays;i++){const x=Math.min(Math.max(i*P,t/2),length-t/2);box(run,x,0,D/2,t,H,D,spruce);}
 box(run,length/2,base,D/2,length,.024,D,spruce);box(run,length/2,midLow,D/2,length,midHigh-midLow,D,spruce);box(run,length/2,topLow,D/2,length,H-topLow,D,spruce);
 // A face board along the top, as the photographs show it, standing a little proud of the posts.
 box(run,length/2,H-.09,D+.008,length,.09,.016,spruce);

 const rnd=random(25),parts=bottleParts();
 const bottles:{glass:T.BufferGeometry[];label:T.BufferGeometry[][];capsule:T.BufferGeometry[][]}={glass:[],label:[[],[],[],[]],capsule:[[],[],[]]};
 const put=(matrix:T.Matrix4)=>{
  bottles.glass.push(parts.glass.clone().applyMatrix4(matrix));
  bottles.label[Math.floor(rnd()*rnd()*4)].push(parts.label.clone().applyMatrix4(matrix));
  bottles.capsule[Math.floor(rnd()*3)].push(parts.capsule.clone().applyMatrix4(matrix));
 };
  for(let b=0;b<bays;b++){
  const x0=b*P+t/2,x1=(b+1)*P-t/2,w=x1-x0,cx=(x0+x1)/2;
  // Back boards, lit from the strip under each top board.
  box(run,cx,base+.024,.009,w,midLow-base-.024,.018,lit);box(run,cx,midHigh,.009,w,topLow-midHigh,.018,lit);
  for(const y of [midLow,topLow])box(run,cx,y-.012,.05,w-.02,.012,.014,led);

  // X-bin: two boards corner to corner across the cell.
  const h=topLow-midHigh,cy=midHigh+h/2,diag=Math.hypot(w,h),angle=Math.atan2(h,w);
  for(const s of [1,-1]){const o=box(run,cx,cy-.014,D/2+.004,diag,.028,D-.012,spruce);o.position.y=cy;o.rotation.z=s*angle;}
  // Bottles in the X's triangles, necks out, packed in rows on each triangle's lower edge. The cell's corners in
  // (along, up); the triangle below the crossing and the two beside it, never the one above.
  const ctr=new T.Vector2(cx,cy),bl=new T.Vector2(x0,midHigh),br=new T.Vector2(x1,midHigh),tl=new T.Vector2(x0,topLow),tr=new T.Vector2(x1,topLow);
  const caseHere=b===2||b===3;
  for(const [tri,fill] of [[[bl,br,ctr],caseHere?0:.55+.45*rnd()],[[tl,bl,ctr],rnd()<.3?0:.25+.6*rnd()],[[br,tr,ctr],rnd()<.3?0:.25+.6*rnd()]] as [T.Vector2[],number][]){
   if(!fill)continue;
   const r=.038,lattice=packTriangle(tri,r+.002,r*1.75);
   lattice.sort((a,b)=>a.y-b.y);const n=Math.round(lattice.length*fill);
   for(const q of lattice.slice(0,n)){
    // Turned about its own axis, laid along z with the neck out, its base a few centimetres off the back board.
    put(new T.Matrix4().makeTranslation(q.x,q.y,.03+rnd()*.03).multiply(new T.Matrix4().makeRotationX(Math.PI/2)).multiply(new T.Matrix4().makeRotationY(rnd()*Math.PI*2)));
   }
  }
  // A wooden case of six in the X's lower triangle of the two northern bays, its branded end to the front.
  if(caseHere){const c=box(run,cx,midHigh,D/2,.34,.18,D-.04,material('#d9c4a0','#c9a978',.8));c.userData.photo='oak';box(run,cx,midHigh+.03,D-.018,.2,.12,.004,material('#6a5a48','#3d2f24',.9));}

  // Display shelves: four per bay, falling to the front at 16°, each with a front lip and low slats between bottles.
  const tilt=16*Math.PI/180,shelfD=D-.03,rows=[.13,.4,.66,.92],perShelf=5,pitch=w/perShelf;
  rows.forEach((y,row)=>{
   const shelf=new T.Group();shelf.position.set(cx,y,D-.012);shelf.rotation.x=tilt;run.add(shelf);
   // In the shelf's frame z runs back from its front edge (−z into the rack) and y is up off its face.
   box(shelf,0,-.018,-shelfD/2,w-.004,.018,shelfD,spruce);box(shelf,0,0,-.012,w-.004,.024,.018,spruce);
   for(let k=1;k<perShelf;k++)box(shelf,-w/2+k*pitch,0,-shelfD/2-.01,.012,.012,shelfD-.04,spruce);
   const want=row===3&&b===3?0:rnd()<.15?0:rnd()<.35?Math.ceil(rnd()*4):perShelf;
   const slots=[...Array(perShelf).keys()].sort(()=>rnd()-.5).slice(0,want);
   for(const k of slots){
    // Base at the lip, neck up the slope; label up, turned a little.
    const ax=-w/2+(k+.5)*pitch;
    const matrix=new T.Matrix4().makeRotationX(tilt).premultiply(new T.Matrix4().makeTranslation(cx,y,D-.012))
     .multiply(new T.Matrix4().makeTranslation(ax,.038,-.035)).multiply(new T.Matrix4().makeRotationX(-Math.PI/2)).multiply(new T.Matrix4().makeRotationY((rnd()-.5)*.5));
    put(matrix);
   }
  });
 }

 const glass=new T.MeshStandardMaterial({color:'#0b0f0a',roughness:.3,metalness:0,envMapIntensity:.12});
 const labels=[material('#efe9da','#ece3cf',.85),material('#f6f4ee','#f4f1e8',.85),material('#e7d8c2','#dcc7a6',.85),material('#d9b7b0','#c98f87',.85)];
 const capsules=[new T.MeshStandardMaterial({color:'#6b1420',roughness:.35,metalness:.3}),new T.MeshStandardMaterial({color:'#151515',roughness:.4,metalness:.2}),new T.MeshStandardMaterial({color:'#4a1018',roughness:.35,metalness:.3})];
 const merged=(list:T.BufferGeometry[],mat:T.Material,name:string)=>{if(!list.length)return;const o=add(run.parent!,mergeGeometries(list),mat);o.name=name;o.position.copy(run.position);o.rotation.copy(run.rotation);};
 merged(bottles.glass,glass,'wine-bottles');
 bottles.label.forEach((l,i)=>merged(l,labels[i],'wine-labels'));
 bottles.capsule.forEach((l,i)=>merged(l,capsules[i],'wine-capsules'));
 return cellar;
}

/** Bottle centres packed in rows on a triangle's lowest edge, each at least `clear` from every edge. */
function packTriangle(tri:T.Vector2[],clear:number,rowGap:number){
 // The edge to stack on: the one whose midpoint is lowest.
 const edges=[0,1,2].map(i=>[tri[i],tri[(i+1)%3]] as const).sort((a,b)=>(a[0].y+a[1].y)-(b[0].y+b[1].y));
 const [a,b]=edges[0],u=b.clone().sub(a).normalize();let n=new T.Vector2(-u.y,u.x);
 const third=tri.find(v=>v!==a&&v!==b)!;if(third.clone().sub(a).dot(n)<0)n=n.negate();
 const inside=(q:T.Vector2)=>[0,1,2].every(i=>{const e0=tri[i],e1=tri[(i+1)%3],d=e1.clone().sub(e0).normalize(),nn=new T.Vector2(-d.y,d.x),o=tri[(i+2)%3];const s=Math.sign(o.clone().sub(e0).dot(nn));return q.clone().sub(e0).dot(nn)*s>=clear;});
 const len=a.distanceTo(b),out:T.Vector2[]=[],step=clear*2;
 for(let row=0;row<20;row++)for(let i=-2;i*step<len+step;i++){
  const q=a.clone().addScaledVector(u,i*step+(row%2)*step/2).addScaledVector(n,clear+row*rowGap);
  if(inside(q))out.push(q);
 }
 return out;
}
