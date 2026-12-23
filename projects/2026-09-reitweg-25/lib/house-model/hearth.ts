import * as T from 'three';
import {seeded} from './garden-sound';
import {planPoint} from './site-data';
import {fireLevel} from './scenes';

export const hearthAt=[planPoint(1010,877)[0],.36,9.61-.345-.35+.15] as const;
/** The opening of the firebox (build-model.ts), which a tap lands on, and the dot at its brick sill, below the flames. */
export const FIREBOX=new T.Box3(new T.Vector3(hearthAt[0]-.575,.16,8.915),new T.Vector3(hearthAt[0]+.575,1.18,9.24));
export const FIRE_DOT=new T.Vector3(hearthAt[0],.22,8.9);

const GLOW=.16;
// Nested, tapering tubes bend independently. Reuse the same position buffer and one draw for all the flames.
export function hearth(){
 const group=new T.Group(),r=seeded(2512);
 group.name='Family room fire';group.position.set(...hearthAt);
 const count=26,rings=10,sides=6;
 const positions=new T.BufferAttribute(new Float32Array(count*rings*sides*3),3);
 const indices:number[]=[],colours:number[]=[];
 const tongues=Array.from({length:count},(_,i)=>{
  const x=.58*(r()-.5),z=.17*(r()-.5),size=(.4+r()*.59)*(1-.85*Math.abs(x)),phase=i*8.39;
  for(let j=0;j<rings;j++)for(let k=0;k<sides;k++){
   const a=(i*rings+j)*sides+k,b=a-k+(k+1)%sides,t=j/(rings-1);
   if(j<rings-1)indices.push(a,a+sides,b,b,a+sides,b+sides);
   const gain=(1-t**1.65)*(.7+.25*Math.sin(k*3+phase));
   colours.push(1.4*gain,(.62-.54*t)*gain,(.13-.12*t)*gain);
  }
  return {x,z,size,phase};
 });
 const geo=new T.BufferGeometry();geo.setAttribute('position',positions);geo.setAttribute('color',new T.Float32BufferAttribute(colours,3));geo.setIndex(indices);
 geo.boundingSphere=new T.Sphere(new T.Vector3(0,.3,0),.8);
 const mat=new T.MeshBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false});
 const flames=new T.Mesh(geo,mat);group.add(flames);
 // Virtual image in the east glass. Project it onto the inner face of the glass so the
 // window frames and anything between the eye and the pane still occlude it.
 const reflection=new T.Mesh(geo,mat.clone());
 reflection.name='Firelight in the garden windows';reflection.renderOrder=1;
 group.add(reflection);
 const reflect=(camera:T.Camera,east:boolean)=>{
  const eye=camera.position,pane=east?5.97:5.83;
  reflection.visible=false;
  if(eye.x>=pane||eye.x< -5.8||eye.y>2.95||eye.y<.16||eye.z<3.9||eye.z>9.45)return;
  const k=(pane-eye.x)/(2*pane-group.position.x-eye.x);
  const z=eye.z+k*(group.position.z-eye.z);
  const edge=east?Math.min(z-3.92,9.54-z):Math.min(z-5.48,7.74-z);
  if(edge<=0)return;
  reflection.visible=true;
  reflection.position.set(pane-group.position.x,(eye.y-group.position.y)*(1-k),z-group.position.z);
  reflection.scale.set(-.001,k,k);
  reflection.material.opacity=(.07+.16*(1-k)**4)*T.MathUtils.smoothstep(edge,0,.12);
  reflection.material.color.copy(mat.color);
 };
 const embers=new T.InstancedMesh(new T.IcosahedronGeometry(.5),new T.MeshBasicMaterial(),96);
 const at=new T.Object3D(),tint=new T.Color();
 for(let i=0;i<embers.count;i++){
  at.position.set(.65*(r()-.5),-.064+.035*r(),.235*(r()-.5));at.scale.set(.012+r()*.046,.023,.027);
  at.rotation.y=r()*6;at.updateMatrix();embers.setMatrixAt(i,at.matrix);
  embers.setColorAt(i,tint.setRGB(.45+r(),.025+.17*r(),.008));
 }
 group.add(embers);
 group.traverse(o=>{o.userData.dynamic=o.userData.passable=o.userData.skipPhotographic=true;});
 let last=-Infinity,light=0;
 return {group,
  /** Its light on the room now, in candela (room-lamps.ts, FIRELIGHT): no light of the scene's own. */
  get light(){return light;},
  tick(seconds:number,camera:T.Camera,exposure:number,reduced:boolean,east=false){
  // Static far away or outside the room. A long burn fades to embers, then goes out.
  const near=camera.position.distanceToSquared(group.position)<100;
  const t=reduced||!near?0:Math.floor(seconds*24)/24;
  const stamp=t||Math.floor(seconds/15)*-1;
  if(stamp===last){reflect(camera,east);return false;}
  last=stamp;
  const fuel=fireLevel(seconds),flicker=.85+.09*Math.sin(t*12)+.06*Math.sin(t*27.2)+.04*Math.cos(t*6.5);
  const intensity=Math.min(1,2*fuel)*flicker;
  light=GLOW*intensity;
  mat.color.setScalar(2.45*intensity/Math.max(.15,exposure));
  embers.material.color.setScalar(2*Math.sqrt(fuel)/Math.max(.15,exposure));
  let n=0;
  for(const {x,z,size,phase} of tongues){
   const h=(.48+.15*Math.sin(phase+t*8)+.09*Math.sin(phase*4+t*16))*size*fuel;
   for(let j=0;j<rings;j++){
    const f=j/(rings-1),shift=f*(.05*Math.sin(phase+6*t-5*f)+.028*Math.cos(t*12-9*f));
    const radius=size*.081*(1-f)**.72*(.87+.17*Math.sin(phase+11*t-14*f));
    for(let k=0;k<sides;k++){
     const a=k/sides*2*Math.PI;
     positions.setXYZ(n++,x+shift+radius*Math.cos(a),h*f-.021,z+radius*Math.sin(a)+.017*f*Math.cos(a+phase+t));
    }
   }
  }
  positions.needsUpdate=true;reflect(camera,east);
  return true;
 },reset(){last=-Infinity;},dispose(){geo.dispose();mat.dispose();reflection.material.dispose();embers.material.dispose();embers.geometry.dispose();embers.dispose();}};
}

// Listener-relative stereo and distance attenuation. All audio stays behind the existing Sound switch.
export function crackle(ctx:AudioContext){
 const source=ctx.createBufferSource(),gain=ctx.createGain(),pan=ctx.createStereoPanner(),r=seeded(741);
 const data=ctx.createBuffer(1,ctx.sampleRate*11,ctx.sampleRate),out=data.getChannelData(0);
 let rumble=0;
 for(let i=0;i<out.length;i++){
  rumble=.986*rumble+(r()-.5)*.03;out[i]=rumble+(r()-.5)*.019;
  if(r()<.00018){
   const volume=r()*.65;
   for(let j=0;j<Math.min(1900,i);j++)out[i-j]+=volume*(r()-.5)*Math.exp(-(1900-j)/240);
  }
 }
 gain.gain.value=0;source.loop=true;source.buffer=data;source.connect(gain).connect(pan).connect(ctx.destination);source.start();
 const direction=new T.Vector3(),right=new T.Vector3();
 return (camera:T.Camera,strength:number)=>{
  direction.set(...hearthAt).sub(camera.position);
  gain.gain.setTargetAtTime(strength/(1+.17*direction.lengthSq()),ctx.currentTime,.12);
  pan.pan.setTargetAtTime(T.MathUtils.clamp(direction.normalize().dot(right.setFromMatrixColumn(camera.matrixWorld,0)),-1,1),ctx.currentTime,.09);
 };
}
