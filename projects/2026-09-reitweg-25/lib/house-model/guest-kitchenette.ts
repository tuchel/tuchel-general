import * as T from 'three';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';
import {kit,palette,solid,span,type Material} from './kit';

/**
 * A built-in table for four in the guest wing's gallery kitchenette (James, December 2026), in the manner of the main
 * house's dining alcove as photographed (IMG_1460, IMG_1472, 764989E5): solid spruce box benches on recessed plinths,
 * linen pads and back panels, end boards taller at the back, and an oak plank table on two leaning slab legs. All in the
 * guest roof's frame, metres from the upper floor: x across (0 under the ridge, west negative), z along the wing (north
 * negative). The table's short end stands at the stair's rail; the benches face each other across it, two seats each.
 * A boarded spruce panel along the rail joins the benches and closes the rail's bars beside the seats.
 */
export const GUEST_BOOTH={rail:-1.415,end:-.3,panel:1.1,
 bench:{depth:.5,back:.09,seat:.4,pad:.075,top:.9,north:[-1.17,-.67],south:[-.07,.43]},
 table:{x:[-1.375,-.28],z:[-.72,-.02],height:.75}} as const;

export function guestBooth(booth:T.Group,material:Material){
 const {rail,end,panel,bench,table}=GUEST_BOOTH,{unit,cyl}=kit(20),soft=new RoundedBoxGeometry(1,1,1,2,.08),plump=new RoundedBoxGeometry(1,1,1,3,.24);
 const linen={data:{photo:'linen'}};
 const m=palette(material,{spruce:['#d7c8ad','#d0a067',.72],spruce1:['#d9cbb1','#d7a970',.72],spruce2:['#d3c4a8','#c8965c',.72],groove:['#a8987a','#8a683f',.9],oak:['#c4b69f','#a87b4b',.6],oak1:['#c8bba5','#b08453',.6],oak2:['#bfb097','#9f7345',.6],
  linen:['#e2d8c6','#bfae92',.95,linen],rust:['#c3b5a5','#a35f49',.95,linen],pink:['#dacbc3','#c79992',.95,linen],vase:['#d8c8d6','#b98bb5',.35],bloom:['#e6cbcd','#d98a98',.8]});
 const part=(name:string)=>{const g=new T.Group();g.name=name;booth.add(g);return g;};
 /** A box between two corners. */
 const put=(g:T.Object3D,mat:T.Material,[x0,x1]:readonly number[],[y0,y1]:readonly number[],[z0,z1]:readonly number[],geo:T.BufferGeometry=unit)=>
  solid(g,geo,mat,(x0+x1)/2,(y0+y1)/2,(z0+z1)/2,x1-x0,y1-y0,z1-z0);
 const tone=(i:number)=>m[['spruce','spruce1','spruce2','spruce1'][i%4]];

 // The panel along the rail: upright boards under a cap, from the north bench's back to the south one's.
 {const g=part('guest-booth-panel'),[z0]=bench.north,z1=bench.south[1],n=9;
  for(const i of span(n))put(g,tone(i),[rail,rail+.03],[0,panel-.03],[z0+(z1-z0)*i/n+.001,z0+(z1-z0)*(i+1)/n-.001]);
  put(g,m.groove,[rail+.006,rail+.024],[.01,panel-.03],[z0+.005,z1-.005]);put(g,m.spruce,[rail-.005,rail+.045],[panel-.03,panel],[z0,z1]);}

 // The benches: `to` is the way a bench faces along z. d is measured from its back.
 for(const [name,from,to] of [['guest-booth-bench-north',bench.north[0],1],['guest-booth-bench-south',bench.south[1],-1]] as const){
  const g=part(name),{depth,back,seat,pad,top}=bench,a=rail+.03,at=(d0:number,d1:number)=>to>0?[from+d0,from+d1]:[from-d1,from-d0],board=.025,wide=(end-.04-a)/2;
  put(g,m.spruce,[a,end-.04],[.0,seat-.025],at(board,depth-.1));put(g,m.spruce1,[a,end-.04],[seat-.025,seat],at(board,depth));
  // The back's boards show to the room behind it.
  const n=8;for(const i of span(n))put(g,tone(i+1),[a+(end-a)*i/n+.001,a+(end-a)*(i+1)/n-.001],[0,top],at(0,board));put(g,m.groove,[a+.005,end-.005],[.01,top-.01],at(.004,board-.001));
  put(g,m.spruce,[end-.04,end],[0,seat],at(board,depth));put(g,m.spruce,[end-.04,end],[seat,top+.02],at(0,.14));
  for(const i of span(2)){const x=[a+i*wide+.004,a+(i+1)*wide-.004];put(g,m.linen,x,[seat,seat+pad],at(back,depth),soft);put(g,m.linen,x,[seat+pad-.02,top],at(board,back+.01),soft);}
  const o=solid(g,plump,to>0?m.rust:m.pink,a+.2,seat+pad+.17,from+to*(back+.09),.38,.36,.12);o.rotation.x=-.2*to;}

 // The table: five oak planks on two slab legs that lean outward to the floor, a rail between them.
 {const g=part('guest-booth-table'),[x0,x1]=table.x,[z0,z1]=table.z,h=table.height,n=5;
  for(const i of span(n))put(g,m[['oak','oak1','oak2','oak1','oak'][i]],[x0,x1],[h-.045,h],[z0+(z1-z0)*i/n+.0008,z0+(z1-z0)*(i+1)/n-.0008]);put(g,m.groove,[x0+.01,x1-.01],[h-.04,h-.004],[z0+.01,z1-.01]);
  const mid=(z0+z1)/2,lean=.1,length=(h-.045)/Math.cos(lean);
  for(const [x,side] of [[x0+.24,-1],[x1-.24,1]] as const){const o=solid(g,unit,m.oak,x,(h-.045)/2,mid,.045,length-.004,.36);o.rotation.z=side*lean;}
  put(g,m.oak2,[x0+.26,x1-.26],[.52,.58],[mid-.02,mid+.02]);
  // The gallery's vase, kept from the red bistro table.
  const vase=part('guest-booth-vase');solid(vase,cyl,m.vase,-1.2,h+.05,mid,.05,.1,.05);const ball=new T.SphereGeometry(1,18,12);solid(vase,ball,m.vase,-1.2,h+.13,mid,.042,.042,.042);solid(vase,cyl,m.bloom,-1.2,h+.2,mid,.003,.12,.003);solid(vase,ball,m.bloom,-1.2,h+.29,mid,.05,.04,.05);}
}
