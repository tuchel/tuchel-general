'use client';
/** The studio's Christmas welcome for Bianca: what the studio is for, how to use it, and that James is buying it. Shown
 * the first time the studio opens; the title in the top bar brings it back. */
import {useEffect,useRef,useState,type CSSProperties} from 'react';

const SEEN='reitweg-studio-welcome';
export const welcomeSeen=()=>{try{return !!localStorage.getItem(SEEN);}catch{return false;}};
const remember=()=>{try{localStorage.setItem(SEEN,'1');}catch{/* private mode: show it again next time */}};

/** Falling snow: fixed positions so every visit looks the same. */
const FLAKES=Array.from({length:26},(_,i)=>({x:(i*37+11)%100,size:5+(i*7)%9,delay:-((i*1.7)%12),dur:9+(i*3)%8,drift:(i%2?1:-1)*(8+(i*5)%14)}));

function Flake({size}:{size:number}){
 return <svg width={size} height={size} viewBox="-10 -10 20 20" aria-hidden>
  <g stroke="white" strokeWidth="1.6" strokeLinecap="round">
   {[0,60,120].map(a=><g key={a} transform={`rotate(${a})`}><line y1="-9" y2="9"/><path d="M-3 -7 0 -4 3 -7M-3 7 0 4 3 7" fill="none"/></g>)}
  </g>
 </svg>;
}

/** A fir garland swagged across the top of the card, with baubles and a star. */
function Garland(){
 const sprigs=Array.from({length:23},(_,i)=>{const t=i/22,x=8+t*344,y=14+Math.sin(t*Math.PI*2)**2*26;return {x,y,r:(i*47)%360};});
 const baubles=[[52,30,'#c8323a'],[118,40,'#d9a441'],[180,15,'#c8323a'],[242,40,'#d9a441'],[308,30,'#c8323a']] as const;
 return <svg className="studio-welcome-garland" viewBox="0 0 360 74" aria-hidden preserveAspectRatio="xMidYMin meet">
  {sprigs.map((s,i)=><g key={i} transform={`translate(${s.x} ${s.y}) rotate(${s.r})`}>
   <ellipse rx="13" ry="6" fill="#1f5b3f"/><ellipse rx="10" ry="4" transform="rotate(60)" fill="#2a7350"/><ellipse rx="9" ry="3.5" transform="rotate(-55)" fill="#348a5f"/>
  </g>)}
  {baubles.map(([x,y,c],i)=><g key={i} className="studio-welcome-bauble" style={{animationDelay:-i*.7+'s',transformOrigin:`${x}px ${y-8}px`}}>
   <line x1={x} x2={x} y1={y-8} y2={y+4} stroke="#8a6d2f" strokeWidth="1"/>
   <rect x={x-3} y={y+3} width="6" height="4" rx="1" fill="#d9c27a"/>
   <circle cx={x} cy={y+15} r="9" fill={c}/><circle cx={x-3} cy={y+12} r="2.6" fill="white" opacity=".55"/>
  </g>)}
 </svg>;
}

/** A wrapped present with a reformer drawn on the tag. */
function Gift(){
 return <svg className="studio-welcome-gift" viewBox="0 0 120 112" aria-hidden>
  <ellipse cx="60" cy="106" rx="46" ry="5" fill="#18271e" opacity=".12"/>
  <rect x="18" y="46" width="84" height="58" rx="5" fill="#c8323a"/>
  <rect x="12" y="34" width="96" height="18" rx="4" fill="#d9434b"/>
  <rect x="53" y="34" width="14" height="70" fill="#f3d27a"/><rect x="53" y="34" width="14" height="70" fill="url(#studio-shine)" opacity=".4"/>
  <path d="M60 34c-6-16-30-22-30-8 0 9 18 9 30 8zM60 34c6-16 30-22 30-8 0 9-18 9-30 8z" fill="#f3d27a" stroke="#c9a24a" strokeWidth="1.5"/>
  <circle cx="60" cy="33" r="5" fill="#e8b94e"/>
  <g transform="translate(70 62) rotate(8)">
   <rect width="40" height="26" rx="3" fill="#fcfcf7" stroke="#d9c27a"/>
   <rect x="6" y="11" width="28" height="5" rx="1.5" fill="#2e7f72"/><rect x="9" y="9" width="10" height="4" rx="1" fill="#24352b"/>
   <line x1="31" y1="9" x2="34" y2="5" stroke="#24352b" strokeWidth="1.5" strokeLinecap="round"/>
   <rect x="7" y="16" width="2" height="4" fill="#8a6d2f"/><rect x="31" y="16" width="2" height="4" fill="#8a6d2f"/>
  </g>
  <defs><linearGradient id="studio-shine" x1="0" x2="1"><stop offset="0" stopColor="white" stopOpacity="0"/><stop offset=".5" stopColor="white"/><stop offset="1" stopColor="white" stopOpacity="0"/></linearGradient></defs>
 </svg>;
}

const STEPS:[string,string][]=[
 ['Choose your equipment','Reformers, towers, Cadillacs, chairs and barrels from the best makers. Tap Compare to see them side by side, then tap + Add.'],
 ['Make the space yours','Press a piece and slide it where it feels right; turn it with the handle. Step Inside to walk around and feel the room.'],
 ['Dream up a few versions','Save layouts and flip between them. You can even open the middle wall into one big studio.'],
 ['Send it to me','When it’s just how you want it, open the shopping list and tap Send to James. I’ll take care of the rest.'],
];

/** `onStart` fires on the tap, so the camera can fly while the wrapping opens; `onGone` once it has. */
export function StudioWelcome({onStart,onGone}:{onStart:()=>void;onGone:()=>void}){
 const go=useRef<HTMLButtonElement>(null);
 const [leaving,setLeaving]=useState(false);
 const close=()=>{if(leaving)return;remember();setLeaving(true);onStart();
  setTimeout(onGone,window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:1100);};
 useEffect(()=>{
  const key=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};
  window.addEventListener('keydown',key);return ()=>window.removeEventListener('keydown',key);
 });
 return <div className="studio-welcome" data-leaving={leaving||undefined} role="dialog" aria-modal="true" aria-labelledby="studio-welcome-title">
  <div className="studio-welcome-paper" data-side="left" aria-hidden/><div className="studio-welcome-paper" data-side="right" aria-hidden/>
  <div className="studio-welcome-snow" aria-hidden>
   {FLAKES.map((f,i)=><span key={i} style={{left:f.x+'%',animationDelay:f.delay+'s',animationDuration:f.dur+'s','--drift':f.drift+'px'} as CSSProperties}><Flake size={f.size}/></span>)}
  </div>
  <article className="studio-welcome-card">
   <Garland/>
   <div className="studio-welcome-body">
    <p className="studio-welcome-kicker">Merry Christmas, Bianca</p>
    <h2 id="studio-welcome-title">Your very own Pilates studio</h2>
    <p className="studio-welcome-lede">The whole ground floor of the guest wing is yours: the yoga room, the wellness room and the hall. This is where you get to design it, piece by piece, exactly the way you dream it. Then I’ll buy all of it for you.</p>
    <Gift/>
    <ol className="studio-welcome-steps">
     {STEPS.map(([h,t],i)=><li key={h}><span className="studio-welcome-num">{i+1}</span><div><b>{h}</b><p>{t}</p></div></li>)}
    </ol>
    <p className="studio-welcome-sign">Take your time and have fun with it.<br/>All my love, <span>James</span></p>
    <button ref={go} className="studio-welcome-go" onClick={close}>Start designing</button>
   </div>
  </article>
 </div>;
}

/** Gold stars bursting over the studio as the roof comes off, with a greeting. */
const STARS=Array.from({length:22},(_,i)=>{const a=i/22*Math.PI*2+(i%3)*.2,r=110+(i*53)%140;return {x:Math.cos(a)*r,y:Math.sin(a)*r*.8,s:14+(i*5)%16,d:(i%5)*.06};});
export function StudioSparkle(){
 return <div className="studio-sparkle" aria-hidden>
  {STARS.map((t,i)=><svg key={i} viewBox="-10 -10 20 20" width={t.s} height={t.s} style={{'--x':t.x+'px','--y':t.y+'px',animationDelay:t.d+'s'} as CSSProperties}>
   <path d="M0-10 2.4-2.4 10 0 2.4 2.4 0 10-2.4 2.4-10 0-2.4-2.4z" fill={i%4?'#f3d27a':'white'}/>
  </svg>)}
  <p>Welcome to your studio</p>
 </div>;
}
