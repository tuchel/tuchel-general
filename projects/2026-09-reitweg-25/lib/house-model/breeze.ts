import * as T from 'three';
import {atmosphere} from './atmosphere';
import {initialAir,type AirState} from './experience-data';

/** The optional breeze and sound: their switches, and the clock that moves leaves, water and clouds. */
export function createBreeze(root:T.Object3D,options:{invalidate:()=>void;onState:(s:AirState)=>void}){
 const air=atmosphere(root);let state={...initialAir},disposed=false,seconds=0,last=0;
 const send=(s:Partial<AirState>)=>{state={...state,...s};if(!disposed)options.onState(state);options.invalidate();};
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
 const preferenceChanged=()=>{if(reduced.matches&&state.breeze){air.breeze(false);send({breeze:false});}};
 reduced.addEventListener('change',preferenceChanged);
 return {
  breeze:(on:boolean)=>{air.breeze(on);send({breeze:on});},
  sound:async(on:boolean)=>{try{await air.sound(on);send({sound:on,message:''});}catch{send({sound:false,message:'Audio could not start in this browser.'});}},
  /** Puts away what was last said. */
  quiet:()=>{if(state.message)send({message:''});},
  get breezing(){return air.breezing;},
  /** The Breeze switch, as distinct from air a camera move stirs (atmosphere.ts, STIR). */
  get breezeOn(){return state.breeze;},
  stir:(level:number)=>air.stir(level),wind:air.wind,listen:air.listen,
  tick:(now:number)=>{if(air.breezing){seconds+=Math.min(.1,(now-(last||now))/1000);air.tick(seconds);}last=now;},
  get seconds(){return seconds;},
  dispose:()=>{disposed=true;reduced.removeEventListener('change',preferenceChanged);air.dispose();},
 };
}
