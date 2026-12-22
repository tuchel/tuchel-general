import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {planPoint} from './site-data';

/** What the builders of rooms and garden share. */

/** A repeatable random sequence, 0 to 1. */
export const random=(seed:number)=>{let s=seed>>>0;return ()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};};
/** The older sequence of the book spines and firewood, kept so that they stay as they are. */
export const oldRandom=(seed:number)=>()=>(seed=seed*16807%2147483647)/2147483647;
export const span=(n:number)=>Array.from({length:n},(_,i)=>i);

/** A mesh that casts and takes shadow, sized by its scale. */
export const solid=(parent:T.Object3D,geometry:T.BufferGeometry,mat:T.Material,x=0,y=0,z=0,w=1,h=1,d=1,name='')=>{
 const o=new T.Mesh(geometry,mat);o.name=name;o.position.set(x,y,z);o.scale.set(w,h,d);o.castShadow=o.receiveShadow=true;parent.add(o);return o;};
/** One box and one cylinder that a builder's parts share, so that they batch. A box and a post stand on y. */
export function kit(sides=16){
 const unit=new T.BoxGeometry(1,1,1),cyl=new T.CylinderGeometry(1,1,1,sides);
 return {unit,cyl,
  box:(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material,name?:string)=>solid(parent,unit,mat,x,y+h/2,z,w,h,d,name),
  post:(parent:T.Object3D,x:number,y:number,z:number,r:number,h:number,mat:T.Material,name?:string)=>solid(parent,cyl,mat,x,y+h/2,z,r,h,r,name)};
}

/** Parts as rows of data: [shape, material, x, y, z, w, h, d, name, more]. A box or post stands on y, a cyl or soft box
 * is centered on it. */
export type Row=[shape:'box'|'post'|'cyl'|'soft',mat:string,x:number,y:number,z:number,w:number,h:number,d:number,name?:string,more?:{turn?:[number,number,number];data?:object}];
export type Swatch=[pale:string,natural:string,roughness?:number,more?:{metalness?:number;name?:string;data?:object}];
export type Material=(pale:string,natural?:string,roughness?:number)=>T.MeshStandardMaterial;
export const palette=(material:Material,swatches:Record<string,Swatch>)=>Object.fromEntries(Object.entries(swatches).map(([key,[pale,natural,roughness,more]])=>{
 const m=material(pale,natural,roughness);m.metalness=more?.metalness??m.metalness;m.name=more?.name??m.name;Object.assign(m.userData,more?.data);return [key,m];}));
export function rowBuilder(mats:Record<string,T.Material>){
 const {unit,cyl}=kit(),shapes={box:unit,post:cyl,cyl,soft:new RoundedBoxGeometry(1,1,1,2,.3)};
 return (parent:T.Object3D,rows:Row[])=>{for(const [shape,mat,x,y,z,w,h,d,name,more] of rows){
  const o=solid(parent,shapes[shape],mats[mat],x,shape==='box'||shape==='post'?y+h/2:y,z,w,h,d,name);if(more?.turn)o.rotation.set(...more.turn);Object.assign(o.userData,more?.data);}};
}
/** A group on a wall line of the plan: x along the wall from its start, z into the room from a face `inset` off the line. */
export function wallFrame(parent:T.Object3D,name:string,[from,to]:readonly (readonly [number,number])[],inside:readonly number[],inset:number,y:number){
 const a=planPoint(...from),b=planPoint(...to),length=Math.hypot(b[0]-a[0],b[1]-a[1]),dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length;
 const side=-dz*(inside[0]-a[0])+dx*(inside[1]-a[1])<0?-1:1,group=new T.Group();
 group.name=name;group.position.set(a[0]-dz*side*inset,y,a[1]+dx*side*inset);group.rotation.y=-Math.atan2(dz,dx);group.scale.z=side;parent.add(group);return {group,length};
}
