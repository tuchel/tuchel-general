import * as T from 'three';

/** The rustic swing set in the east meadow's tall grass: peeled round logs weathered silver, an A-frame at each end whose
 * legs cross just under their tips, a log crossbar resting in the two crossings and running past them, and two board
 * seats on chains. Placed and turned from the owner's two photographs (one from its east side towards the main house's
 * east roof, one from its south side towards the north hedge), cameras fitted to the house and the neighbours. World m. */
export const SWING_SET={x:44.4,z:-3.3,turn:0,length:3.6,height:2.45,spread:1.7};

export function buildSwingSet(){
 const {x,z,turn,length,height,spread}=SWING_SET;
 const group=new T.Group();group.name='swing-set';group.position.set(x,0,z);group.rotation.y=turn;
 const wood=new T.MeshStandardMaterial({color:'#877e71',roughness:.92});wood.userData.photo='deck';
 const chain=new T.MeshStandardMaterial({color:'#5d5a55',roughness:.55,metalness:.6});
 const seatWood=new T.MeshStandardMaterial({color:'#8a7f70',roughness:.9});seatWood.userData.photo='deck';
 const add=(mesh:T.Mesh,name:string)=>{mesh.name=name;mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);return mesh;};
 // A log from a to b, slightly tapered, its ends cut square.
 const log=(a:T.Vector3,b:T.Vector3,r0:number,r1:number,name:string)=>{
  const d=new T.Vector3().subVectors(b,a),m=add(new T.Mesh(new T.CylinderGeometry(r1,r0,d.length(),10,1),wood),name);
  m.position.copy(a).addScaledVector(d,.5);m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());return m;};
 // The crossbar runs along x; each A-frame stands across it. The legs cross at the bar's underside and reach 0.3 m past.
 const half=length/2-.35,cross=height-.09,above=.32;
 for(const side of [-1,1]){
  const ex=side*half;
  for(const s of [-1,1]){
   const foot=new T.Vector3(ex+side*.08,-.15,s*spread/2),hit=new T.Vector3(ex,cross,0),dir=new T.Vector3().subVectors(hit,foot).normalize();
   log(foot,hit.clone().addScaledVector(dir,above),.095,.075,'swing-set-leg');
  }
 }
 log(new T.Vector3(-length/2,height,0),new T.Vector3(length/2,height,0),.085,.075,'swing-set-crossbar');
 // Two seats, each on two chains from eye bolts under the bar; the seat boards hang about 0.45 m above the ground.
 const seatY=.45,link=new T.CylinderGeometry(.006,.006,1,4);
 for(const c of [-.62,.62]){
  for(const s of [-.2,.2]){const top=height-.08,len=top-seatY;const m=add(new T.Mesh(link,chain),'swing-set-chain');m.scale.y=len;m.position.set(c+s,seatY+len/2,0);m.castShadow=false;}
  const seat=add(new T.Mesh(new T.BoxGeometry(.48,.035,.17),seatWood),'swing-set-seat');seat.position.set(c,seatY,0);
 }
 return group;
}
