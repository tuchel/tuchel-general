import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {passable} from './walk';

/** The pool closed for the winter while snow lies (viewer.ts): drained, and under a dark green safety cover stretched over
 * the water `overlap` metres onto the pale coping on every side. It sags `sag` metres at the middle under the snow. Webbing
 * `straps` cross it every `spacing` metres and run on over the deck to brass anchors set `anchor` metres beyond the
 * cover's edge, at both ends too. In the pool group's frame (pool.ts): the water is 16 × 4 m, centred. */
export const POOL_COVER={water:[16,4],overlap:.3,top:.022,sag:.07,spacing:1.25,strap:.045,anchor:.32,colour:'#2d3b33',webbing:'#43534a',brass:'#a88f55'};

export function buildPoolCover(){
 const {water:[w,d],overlap,top,sag,spacing,strap,anchor}=POOL_COVER,W=w/2+overlap,D=d/2+overlap;
 // Height at (x, z): flat over the coping, dipping toward the middle of the water.
 const height=(x:number,z:number)=>{
  const u=Math.max(0,1-Math.abs(x)/(w/2)),v=Math.max(0,1-Math.abs(z)/(d/2));
  return top-sag*Math.sin(Math.min(1,u*3.2)*Math.PI/2)*Math.sin(v*Math.PI/2);
 };
 const sheet=new T.PlaneGeometry(W*2,D*2,96,28).rotateX(-Math.PI/2),p=sheet.attributes.position;
 for(let i=0;i<p.count;i++)p.setY(i,height(p.getX(i),p.getZ(i)));
 sheet.computeVertexNormals();
 // A strap: a strip `strap` wide lifted a few millimetres off the sheet, from a to b, sloping down to the deck past its edge.
 const strips:T.BufferGeometry[]=[];
 const strip=(a:[number,number],b:[number,number],steps:number)=>{
  const g=new T.PlaneGeometry(1,1,steps,1).rotateX(-Math.PI/2),q=g.attributes.position,dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),nx=-dz/len,nz=dx/len;
  for(let i=0;i<q.count;i++){
   const t=q.getX(i)+.5,s=q.getZ(i)*strap,x=a[0]+dx*t+nx*s,z=a[1]+dz*t+nz*s;
   const out=Math.max(Math.abs(x)-W,Math.abs(z)-D,0);
   q.setXYZ(i,x,out>0?Math.max(.034,top-out*.04)+.004:height(x,z)+.004,z);
  }
  g.computeVertexNormals();strips.push(g);
 };
 const across=Math.floor((W*2-.4)/spacing);
 for(let k=0;k<=across;k++){const x=-across*spacing/2+k*spacing;strip([x,-D-anchor],[x,D+anchor],40);}
 for(const side of [-1,1])for(const z of [-1.2,0,1.2])strip([side*(W-.25),z],[side*(W+anchor),z],6);
 const anchors:T.BufferGeometry[]=[];
 for(let k=0;k<=across;k++)for(const side of [-1,1])anchors.push(new T.CylinderGeometry(.022,.022,.012,10).translate(-across*spacing/2+k*spacing,.036,side*(D+anchor)));
 for(const side of [-1,1])for(const z of [-1.2,0,1.2])anchors.push(new T.CylinderGeometry(.022,.022,.012,10).translate(side*(W+anchor),.036,z));
 const cover=new T.Mesh(sheet,new T.MeshStandardMaterial({color:POOL_COVER.colour,roughness:.72}));cover.name='pool-winter-cover';
 const straps=new T.Mesh(mergeGeometries(strips),new T.MeshStandardMaterial({color:POOL_COVER.webbing,roughness:.85}));straps.name='pool-winter-cover-straps';
 const brass=new T.Mesh(mergeGeometries(anchors),new T.MeshStandardMaterial({color:POOL_COVER.brass,metalness:.8,roughness:.4}));brass.name='pool-winter-cover-anchors';
 for(const g of [...strips,...anchors])g.dispose();
 const group=new T.Group();group.name='pool-closed-for-winter';group.visible=false;
 // It comes and goes with the snow: outside the static batches; it receives shadows but, lying flat, casts none worth drawing.
 for(const o of [cover,straps,brass]){o.userData.dynamic=true;o.userData.region='pool';o.receiveShadow=true;group.add(o);}
 passable(group);
 return group;
}
