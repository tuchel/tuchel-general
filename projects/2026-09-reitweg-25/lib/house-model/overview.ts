import * as T from 'three';

// Build a coarse depth grid from large opaque faces. Use the farthest
// depth of the covering face within each cell and the nearest corner of the box under test.
// A hole even one cell wide keeps the whole object. No previous-frame depth.
export const W=192,H=112;
const margin=.015;
type Face={bounds:T.Box3;points:T.Vector3[];normal:T.Vector3};
const opaque=(m:T.Material)=>m.visible&&!m.transparent&&!m.alphaHash&&m.colorWrite&&m.opacity===1&&!m.alphaTest&&m.depthWrite&&m.depthTest&&!m.clippingPlanes?.length&&
 !m.polygonOffset&&!m.userData.water&&!(m as T.MeshStandardMaterial).alphaMap&&!(m as T.MeshPhysicalMaterial).transmission&&!(m as T.MeshStandardMaterial).displacementMap;
function facesOf(mesh:T.Mesh){
 const faces:Face[]=[],g=mesh.geometry,index=g.index,a=g.attributes.position;
 if(mesh.matrixWorld.determinant()<0||Array.isArray(mesh.material)||!opaque(mesh.material)||!a||mesh instanceof T.InstancedMesh||g.drawRange.start||Number.isFinite(g.drawRange.count))return faces;
 // Skip tiny props and dense meshes. Testing their triangles at setup would outweigh their coverage.
 if(a.count>5000)return faces;
 if(!g.boundingBox)g.computeBoundingBox();
 if(g.boundingBox!.getSize(new T.Vector3()).lengthSq()<2)return faces;
 const v=(i:number,out:T.Vector3)=>out.fromBufferAttribute(a,index?index.getX(i):i).applyMatrix4(mesh.matrixWorld);
 const ab=new T.Vector3(),ac=new T.Vector3(),normal=new T.Vector3(),p=[new T.Vector3(),new T.Vector3(),new T.Vector3()];
 for(let i=0,n=index?.count??a.count;i<n;i+=3){
  for(let j=0;j<3;j++)v(i+j,p[j]);
  normal.crossVectors(ab.subVectors(p[1],p[0]),ac.subVectors(p[2],p[0]));
  const area=normal.length();if(area<1)continue;
  normal.divideScalar(area);
  // Restore the two halves of rectangular faces, avoiding a leak along
  // their common diagonal. Only join coplanar triangles in convex order.
  const last=faces.at(-1);
  if(last&&last.points.length===3&&normal.dot(last.normal)>1-1e-10){
   const q=last.points;
   const j=q.findIndex((x,j)=>p.some((y,k)=>x.equals(y)&&q[(j+1)%3].equals(p[(k+2)%3])));
   if(j>=0){
    const d=p[(p.findIndex(y=>y.equals(q[j]))+1)%3],u=q[j],w=q[(j+1)%3],other=q[(j+2)%3];
    const convex=(a:T.Vector3,b:T.Vector3,c:T.Vector3)=>ab.subVectors(b,a).cross(ac.subVectors(c,b)).dot(normal)>0;
    if(Math.abs(ab.subVectors(d,u).dot(last.normal))<1e-6&&convex(other,u,d)&&convex(d,w,other)){
     q.splice(j+1,0,d.clone());last.bounds.expandByPoint(d);continue;
    }
   }
  }
  faces.push({bounds:new T.Box3().setFromPoints(p),points:p.map(x=>x.clone()),normal:normal.clone()});
 }
 return faces;
}

export function overview(meshes:T.Mesh[],deferred=false){
 const data=new Float32Array(W*H*1.25),cells=data.subarray(0,W*H),vp=new T.Matrix4(),frustum=new T.Frustum(),eye=new T.Vector3(),v=new T.Vector3();
 const x=new Float64Array(4),y=new Float64Array(4),z=new Float64Array(4),lo=new Float64Array(H),hi=new Float64Array(H);
 const entries:{mesh:T.Mesh;box:T.Box3;world:T.Matrix4;faces:Face[];material:T.Material|T.Material[]}[]=[],hidden:T.Mesh[]=[];
 // At startup the viewer calls prepare in short slices. Unprocessed
 // batches stay visible and cannot act as blockers until they are ready.
 const prepare=(budget=Infinity)=>{
  const end=performance.now()+budget;
  for(let i=entries.length;i<meshes.length;i++){
   const mesh=meshes[i];mesh.updateWorldMatrix(true,false);
   const g=mesh.geometry;if(!g.boundingBox)g.computeBoundingBox();
   const box=g.boundingBox!.clone().applyMatrix4(mesh.matrixWorld).expandByScalar(margin);
   entries.push({mesh,box,world:mesh.matrixWorld.clone(),faces:facesOf(mesh),material:mesh.material});
   if(performance.now()>=end)return entries.length===meshes.length;
  }
  return true;
 };
 if(!deferred)prepare();
 // WebGL maps depth to [-1,1], WebGPU to [0,1]. Parallel rays have
 // a single facing direction even at the edge of a panned Model view.
 let parallel=false,nearClip=0;
 const cover=(face:Face,side:T.Side)=>{
  const p=face.points,n=p.length;
  const d=(parallel?eye:v.subVectors(eye,p[0])).dot(face.normal);
  if(Math.abs(d)<.025||side===T.FrontSide&&d<0||side===T.BackSide&&d>0)return;
  let top=H,bottom=0;
  for(let i=0;i<n;i++){
   v.copy(p[i]).applyMatrix4(vp);if(!(v.z>nearClip&&v.z<1))return;
   x[i]=(1+v.x)*W/2;y[i]=(1+v.y)*H/2;z[i]=v.z;
   top=Math.min(top,y[i]);bottom=Math.max(bottom,y[i]);
  }
  // A cropped camera puts most faces completely to the left or right.
  if(x[0]<0&&x[1]<0&&x[2]<0&&(n===3||x[3]<0)||x[0]>W&&x[1]>W&&x[2]>W&&(n===3||x[3]>W))return;
  const first=Math.max(0,Math.ceil(top)),end=Math.min(H,Math.floor(bottom));if(first>=end)return;
  lo.fill(0,first,end);hi.fill(W,first,end);
  // Intersect the inside half-planes at both y boundaries of each row.
  for(let i=0;i<n;i++){
   const j=(i+1)%n,dx=x[j]-x[i],dy=y[j]-y[i];if(dy===0)continue;
   const slope=dx/dy,left=(dy<0)===(d>0),edge=x[i]-slope*y[i]+(left?Math.max(0,slope)+.001:Math.min(0,slope)-.001);
   if(left){for(let r=first;r<end;r++)lo[r]=Math.max(lo[r],edge+r*slope);}
   else for(let r=first;r<end;r++)hi[r]=Math.min(hi[r],edge+r*slope);
  }
  const dx=x[1]-x[0],dy=y[1]-y[0],dz=z[1]-z[0],ex=x[2]-x[0],ey=y[2]-y[0],ez=z[2]-z[0],det=dx*ey-ex*dy;
  if(Math.abs(det)<.01)return;
  const du=(dz*ey-ez*dy)/det,dv=(dx*ez-ex*dz)/det,base=z[0]-du*x[0]-dv*y[0]+Math.max(0,du)+Math.max(0,dv);
  for(let r=first;r<end;r++){
   const start=Math.ceil(lo[r]),stop=r*W+Math.floor(hi[r]);
   let depth=base+r*dv+start*du;
   for(let k=r*W+start;k<stop;k++,depth+=du)cells[k]=Math.min(cells[k],depth);
  }
 };
 const blocked=(b:T.Box3)=>{
  if(!frustum.intersectsBox(b))return true;
  let l=W,r=0,t=H,u=0,near=1;
  for(let i=0;i<8;i++){
   v.set(i&1?b.max.x:b.min.x,i&2?b.max.y:b.min.y,i&4?b.max.z:b.min.z).applyMatrix4(vp);
   if(!(v.z>nearClip&&v.z<1))return false;
   const x=(1+v.x)*W/2,y=(1+v.y)*H/2;
   l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);u=Math.max(u,y);near=Math.min(near,v.z);
  }
  const a=Math.max(0,Math.floor(l)),e=Math.min(W,Math.ceil(r)),end=Math.min(H,Math.ceil(u));
  if(a>=e||t>=end)return false;
  for(let j=Math.max(0,Math.floor(t));j<end;j++)for(let i=a;i<e;i++)if(cells[j*W+i]>=near-.000002)return false;
  return true;
 };
 const shown=(m:T.Object3D)=>{for(let o:T.Object3D|null=m;o;o=o.parent)if(!o.visible)return false;return true;};
 // One extra level supplies a conservative maximum depth over each 2×2
 // tile. Consumers call this only during the draw and only when needed.
 const pyramid=()=>{
  for(let y=0,j=W*H;y<H;y+=2)for(let i=y*W;i<(y+1)*W;i+=2)
   data[j++]=Math.max(data[i],data[i+1],data[i+W],data[i+W+1]);
  return {width:W,height:H,data};
 };
 let skipped=0,triangles=0;
 const focused=new Set<T.Mesh>(),bounds=new T.Box3(),crop=new T.Matrix4(),whole=new T.Matrix4();
 const cropped=new T.Frustum();
 const raster=(camera:T.Camera,zoom=false)=>{
  cells.fill(1);
  for(const {mesh,material,faces,world} of entries){
   if(!faces.length||mesh.material!==material||Array.isArray(material)||!opaque(material)||!mesh.layers.test(camera.layers)||!shown(mesh)||!world.equals(mesh.matrixWorld))continue;
   for(const face of faces)if(!zoom||cropped.intersectsBox(face.bounds))cover(face,material.side);
  }
 };
 const hide=(mesh:T.Mesh)=>{
  if(!mesh.frustumCulled||frustum.intersectsObject(mesh)){skipped++;triangles+=(mesh.geometry.index?.count??mesh.geometry.attributes.position.count)/3;}
  hidden.push(mesh);mesh.visible=false;
 };
 // A large sloping blocker can be behind the nearest corner yet in
 // front of the whole object. A split is safe only if BOTH halves pass.
 const enclosed=(box:T.Box3,depth:number):boolean=>{
  if(blocked(box))return true;
  if(!depth)return false;
  const s=v.subVectors(box.max,box.min),axis=s.x>s.y&&s.x>s.z?'x':s.y>s.z?'y':'z';
  const l=box.min[axis],r=box.max[axis],mid=(l+r)/2;
  box.max[axis]=mid;const left=enclosed(box,depth-1);box.max[axis]=r;
  if(!left)return false;
  box.min[axis]=mid;const right=enclosed(box,depth-1);box.min[axis]=l;
  return right;
 };
 // Re-use the same depth scratch for the garage at local resolution.
 // Its crop encloses every candidate, including the offscreen corners.
 const garage=(camera:T.Camera)=>{
  if(!focused.size)return;
  bounds.makeEmpty();
  for(const {mesh,box,world} of entries)if(focused.has(mesh)&&world.equals(mesh.matrixWorld)&&shown(mesh))bounds.union(box);
  if(bounds.isEmpty()||!frustum.intersectsBox(bounds))return;
  for(let i=0;i<8;i++){
   const {min,max}=bounds;
   v.set(i&1?max.x:min.x,i&2?max.y:min.y,i&4?max.z:min.z).applyMatrix4(vp);
   if(!(v.z>nearClip&&v.z<1))return;
  }
  bounds.applyMatrix4(vp);
  const {min,max}=bounds,w=max.x-min.x,h=max.y-min.y;
  if(w<=0||h<=0||w>1||h>1)return;
  whole.copy(vp);
  crop.set(1.95/w,0,0,-.975*(max.x+min.x)/w,0,1.95/h,0,-.975*(max.y+min.y)/h,0,0,1,0,0,0,0,1);
  vp.premultiply(crop);
  cropped.setFromProjectionMatrix(vp,camera.coordinateSystem);
  raster(camera,true);
  for(const {mesh,box,world} of entries)if(focused.has(mesh)&&mesh.layers.test(camera.layers)&&shown(mesh)&&world.equals(mesh.matrixWorld)&&enclosed(box,5))hide(mesh);
  vp.copy(whole);
 };
 return {
  prepare,blocked,pyramid,
  focus(meshes:T.Mesh[]){focused.clear();for(const m of meshes)focused.add(m);},
  get skipped(){return skipped;},get triangles(){return triangles;},
  draw(camera:T.PerspectiveCamera|T.OrthographicCamera,render:()=>void){
   camera.updateMatrixWorld();vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
   frustum.setFromProjectionMatrix(vp,camera.coordinateSystem);
   nearClip=camera.coordinateSystem===T.WebGLCoordinateSystem?-1:0;
   parallel=camera instanceof T.OrthographicCamera;
   if(parallel)eye.setFromMatrixColumn(camera.matrixWorld,2).normalize();else eye.setFromMatrixPosition(camera.matrixWorld);
   if(!deferred&&entries.length<meshes.length)prepare();
   skipped=triangles=0;
   try{
    garage(camera);raster(camera);
    for(const {mesh,world,box} of entries){
     if(!mesh.visible||!mesh.layers.test(camera.layers)||!world.equals(mesh.matrixWorld)||!shown(mesh)||!blocked(box))continue;
     hide(mesh);
    }
    render();
   }finally{for(const m of hidden)m.visible=true;hidden.length=0;}
  }
 };
}

// Each contiguous section of the distant terrain is an angular slice. Keep
// one index range, including any gaps, so there is still just one draw.
// The live vertex shader shifts heights relative to the camera and the last
// trace anchor. Enclose both extrema of that shift in the visibility test.
export function horizonRange(mesh:T.Mesh){
 const clip=new T.Frustum(),vp=new T.Matrix4(),box=new T.Box3(),point=new T.Vector3();
 const sections:{bounds:T.Box3;low:number;high:number;start:number;end:number}[]=[];
 let previous:T.BufferGeometry|undefined;
 return (camera:T.PerspectiveCamera,render:()=>void)=>{
  const g=mesh.geometry,index=g.index;
  if(!index||!g.attributes.panoramaLift)return render();
  if(g!==previous){
   previous=g;sections.length=0;
   const pos=g.attributes.position,lift=g.attributes.panoramaLift;
   for(let start=0;start<index.count;start+=3780){
    const end=Math.min(start+3780,index.count),bounds=new T.Box3();let low=Infinity,high=-Infinity;
    for(let i=start;i<end;i++){
     const k=index.getX(i),v=lift.getX(k)-1;low=Math.min(low,v);high=Math.max(high,v);
     bounds.expandByPoint(point.fromBufferAttribute(pos,k));
    }
    sections.push({bounds,low,high,start,end});
   }
  }
  clip.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),camera.coordinateSystem);
  const delta=mesh.userData.anchorHeight()-camera.position.y;
  let first=index.count,last=0;
  for(const s of sections){
   box.copy(s.bounds);box.min.y+=Math.min(s.low*delta,s.high*delta)-.1;box.max.y+=Math.max(s.low*delta,s.high*delta)+.1;
   box.min.x+=camera.position.x;box.max.x+=camera.position.x;box.min.z+=camera.position.z;box.max.z+=camera.position.z;
   if(clip.intersectsBox(box)){first=Math.min(s.start,first);last=s.end;}
  }
  const {start,count}=g.drawRange;
  try{g.setDrawRange(first,Math.max(0,last-first));render();}finally{g.setDrawRange(start,count);}
 };
}
