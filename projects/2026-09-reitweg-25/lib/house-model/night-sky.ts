import * as T from 'three';
import {Body,Equator,Horizon,Illumination,Observer,Rotation_EQJ_HOR} from 'astronomy-engine';
import {showerOn} from './scenes';
import catalog from './sky-catalog.json';
import {SUN_SITE,sunDirection} from './sun-position';

// D3-Celestial 0.7.35, stars.6 and constellations.lines. See public/assets/sky-credits.txt.
// J2000 equatorial degrees. Stars south of -45° never rise here.
const site=new Observer(SUN_SITE.latitude,SUN_SITE.longitude,600);
const rad=Math.PI/180;
const equatorial=([a,d]:number[])=>new T.Vector3(Math.cos(a*rad)*Math.cos(d*rad),Math.sin(a*rad)*Math.cos(d*rad),Math.sin(d*rad));
export function skyRotation(date:Date){
 const [x,y,z]=Rotation_EQJ_HOR(date,site).rot;
 // Astronomy Engine's horizontal axes are north, west, up. Rotate into the survey grid.
 const grid=(v:number[])=>new T.Vector3(-v[1],v[2],-v[0]).applyAxisAngle(new T.Vector3(0,1,0),SUN_SITE.planNorthBearing*rad);
 return new T.Matrix4().makeBasis(grid(x),grid(y),grid(z));
}
export function planetPositions(date:Date){
 return [Body.Mercury,Body.Venus,Body.Mars,Body.Jupiter,Body.Saturn].map(body=>{
  const pos=Equator(body,date,site,true,true),h=Horizon(date,site,pos.ra,pos.dec,'normal');
  return {body,direction:new T.Vector3(...sunDirection(h.azimuth,h.altitude)),mag:Illumination(body,date).mag};
 });
}
const R=1700;
/** Smooth noise over the sphere, 0 to 1, in four sizes: uneven star clouds. Sines crossed into a checkerboard. */
const spot=(x:number,y:number,z:number)=>{const h=Math.sin(x*127.1+y*311.7+z*74.7)*43758.5453;return h-Math.floor(h);};
function clouded(p:T.Vector3){
 let sum=0,share=.5;
 for(const f of [5,10,20,40]){
  const at=[p.x*f+9,p.y*f+9,p.z*f+9],[i,j,k]=at.map(Math.floor),[u,v,w]=at.map(c=>{const t=c-Math.floor(c);return t*t*(3-2*t);});
  for(let n=0;n<8;n++){const a=n&1,b=n>>1&1,c=n>>2;sum+=share*(a?u:1-u)*(b?v:1-v)*(c?w:1-w)*spot(i+a,j+b,k+c);}
  share/=2;
 }
 return sum/.9375;
}
const normal=new T.Vector3(0,0,1);
export function nightSky(){
 const group=new T.Group();
 group.name='Bernried night sky';
 // One soft radial sprite shared by the entire star field. Standard materials on both renderers.
 const bytes=new Uint8Array(32*32*4);
 for(let i=0;i<1024;i++){
  const r=((i%32-15.5)**2+(Math.floor(i/32)-15.5)**2)/256;
  bytes.set([255,255,255,Math.round(255*(.87*Math.exp(-10*r)+.13*Math.exp(-4*r)))],i*4);
 }
 const map=new T.DataTexture(bytes,32,32);
 map.magFilter=T.LinearFilter;map.minFilter=T.LinearFilter;map.needsUpdate=true;
 const style={transparent:true,depthWrite:false,fog:false,blending:T.AdditiveBlending};
 const points=new T.InstancedMesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({...style,map,side:T.DoubleSide}),catalog.stars.length+5);
 points.frustumCulled=false;points.renderOrder=-4;points.name='Catalog stars and planets';
 const pairs:number[]=[];
 for(const figure of catalog.lines)for(const chain of figure)for(let i=1;i<chain.length;i++){
  pairs.push(...equatorial(chain[i-1]).multiplyScalar(R).toArray(),...equatorial(chain[i]).multiplyScalar(R).toArray());
 }
 const lines=new T.LineSegments(new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pairs,3)),new T.LineBasicMaterial({...style,color:0x729ec9}));
 lines.renderOrder=-3;
 // Approximate the galactic glow around the actual galactic equator, strongest near Sagittarius.
 const band=new T.SphereGeometry(R+20,176,96),colors=[],pole=equatorial([192.8595,27.1283]),core=equatorial([266.4,-28.94]);
 const p=new T.Vector3();
 for(let i=0;i<band.attributes.position.count;i++){
  p.fromBufferAttribute(band.attributes.position,i).normalize();
  const b=p.dot(pole),dust=T.MathUtils.clamp(.62+1.5*(clouded(p)-.5),.15,1);
  const strength=Math.exp(-b*b*42)*dust*(.5+.5*p.dot(core))**.55*(1-.48*Math.exp(-b*b*3500));
  colors.push(strength*.86,strength*.91,strength);
 }
 band.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 const galaxy=new T.Mesh(band,new T.MeshBasicMaterial({...style,vertexColors:true,side:T.BackSide}));
 galaxy.renderOrder=-5;
 const trail=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({...style,map,side:T.DoubleSide,color:'#cae5ff'}));
 group.add(galaxy,lines,points,trail);
 group.traverse(o=>{o.userData.skipPhotographic=true;o.userData.dynamic=true;});
 const matrix=new T.Matrix4(),rotation=new T.Quaternion(),scale=new T.Vector3(),color=new T.Color();
 const stars=catalog.stars.map(row=>({v:equatorial(row),mag:row[2],bv:row[3]}));
 let radiant:T.Vector3|undefined,last=-1,brightness=0,pointScale=1;
 return {group,
  set(date:Date,day:number,elevation:number,moon:T.Vector3,lit:number,cover:number,guides:boolean){
   const turn=skyRotation(date);
   const dark=1-T.MathUtils.smoothstep(elevation,-14,-5);
   // Illustrative rural skyglow and atmospheric extinction. Bright moonlight washes out the faint band.
   const contrast=dark*(1-cover)**2*(1-.72*Math.max(0,moon.y)*lit);
   brightness=contrast;
   const planets=planetPositions(date);
   let n=0;
   const star=(at:T.Vector3,mag:number,bv:number)=>{
    if(at.y<=0||at.dot(moon)>.99996)return;
    const size=R*(.0027+.00069*Math.max(0,5-mag));
    const light=.032*10**(-.28*(Math.max(-1.7,mag)-3))*T.MathUtils.smoothstep(at.y,.01,.24);
    color.setRGB(1,1-.16*bv,1.1-.38*bv).multiplyScalar(light);
    rotation.setFromUnitVectors(normal,at);
    points.setMatrixAt(n,matrix.compose(at.multiplyScalar(R),rotation,scale.setScalar(size)));
    points.setColorAt(n++,color);
   };
   for(const s of stars)star(p.copy(s.v).applyMatrix4(turn),s.mag,s.bv);
   for(const s of planets)star(s.direction,s.mag,s.body===Body.Mars?1.8:.38);
   points.count=n;points.instanceMatrix.needsUpdate=true;
   if(points.instanceColor)points.instanceColor.needsUpdate=true;
   points.material.opacity=contrast;
   lines.visible=guides;lines.material.opacity=.006*contrast;lines.quaternion.setFromRotationMatrix(turn);
   galaxy.quaternion.copy(lines.quaternion);galaxy.material.opacity=.003*contrast*contrast;
   const shower=showerOn(day);
   radiant=shower?equatorial(shower.radiant).applyMatrix4(turn):undefined;
   trail.visible=false;
   return planets.filter(v=>v.direction.y>0).map(v=>v.body);
  },
  // A short simulated streak away from the shower radiant. No redraw between streaks.
  tick(camera:T.Camera,seconds:number,animate:boolean,height=0){
   // A subpixel Gaussian disappears on a small display. Give even the dimmest
   // star a two-pixel sprite, scaling only the shared quad on resize or zoom.
   const pixelAngle=height>0?2/(height*camera.projectionMatrix.elements[5]):0;
   const factor=T.MathUtils.clamp(2.3*pixelAngle/.0027,1,4);
   if(Math.abs(pointScale-factor)>.01){
    const ratio=factor/pointScale;
    points.geometry.scale(ratio,ratio,1);pointScale=factor;
   }
   group.position.copy(camera.position);
   const t=seconds%8.3,was=trail.visible;
   trail.visible=!!radiant&&animate&&brightness>.12&&radiant.y>0&&t<.85;
   if(!trail.visible||!radiant)return was;
   if(Math.floor(seconds*30)===last)return false;
   last=Math.floor(seconds*30);
   const angle=2.4*Math.floor(seconds/8.3);
   const dir=p.set(.44*Math.cos(angle),.9+.25*Math.sin(angle),1).normalize();
   const away=dir.clone().sub(radiant).normalize();
   const tail=dir.addScaledVector(away,t*.37).normalize();
   trail.position.copy(tail).multiplyScalar(R-1);
   const side=new T.Vector3().crossVectors(tail,away).normalize();
   trail.quaternion.setFromRotationMatrix(matrix.makeBasis(away.crossVectors(side,tail),side,tail));
   trail.scale.set(R*.21,R*.0025,1);trail.material.opacity=.24*brightness*Math.sin(Math.PI*t/.85);
   return true;
  },
  dispose(){for(const mesh of [points,galaxy,lines,trail]){mesh.geometry.dispose();mesh.material.dispose();}points.dispose();map.dispose();},
 };
}
