import {BAY,PITCH,type Unit,type Pipe,type XYZ} from './services';

// Shop study of a draw-through cassette. Local origin under the valve bay.
// Millimetres in the cut list. The viewer and the CAD export share this geometry.
export type Part={key:string;center:XYZ;size:XYZ;finish:string;axis?:'X'|'Y'|'Z';turn?:number};
export function cassette(u:Unit,lines:Pipe[]){
 const pieces:Part[]=[];
 function add(key:string,finish:string,x:number,y:number,z:number,w:number,h:number,d:number,axis?:Part['axis'],turn?:number){
  pieces.push({key,finish,center:[x*u.hand,y,z],size:[w,h,d],axis,turn});
 }
 const L=Math.round(u.face*1000),pitch=PITCH*1000,A=BAY*500;
 const oak='#bd9165',edge='#d7b58e',dark='#40332a',metal='#698883',copper='#ce743c',pan='#966eaf';
 const x=A+60+L/2,left=A+60,right=left+L,last=right+60;
 // 18 mm oak shell. Lift-off slatted panels, separate valve access.
 for(const y of [9,681]){
  add('Oak rail',oak,(last+A)/2,y,0,L+120,18,380);
  // A removable split gland plate at the incoming pipes is supplier work.
  for(const z of [-175,175])add('Oak rail',oak,0,y,z,340,18,30);
 }
 for(const dx of [-A+9,last-9])add('Oak end',oak,dx,345,0,18,654,380);
 add('Oak access',oak,-3,345,181,292,648,18);
 add('Oak pull',dark,95,623,190,44,6,1);
 for(const dx of [left-42,right+21])add('Oak stile',edge,dx,345,181,42,654,18);
 add('Oak stile',edge,160.5,345,181,35,654,18);
 for(const [y,h] of [[44,52],[435,130],[661,22]])add('Oak rail',oak,x,y,181,L,h,18);
 for(let j=0;j<u.fans*10;j++)add('Oak return',j%3===0?edge:oak,left+8.5+17*j,220,181,7.65,300,18);
 for(let j=0;j<10;j++)add('Oak supply',oak,x,507.5+15*j,181,L,6,18);
 add('Liner',dark,x,345,-173,L+80,650,12);
 add('Liner',metal,right+34,345,-5,2,650,324);
 for(const [y,h] of [[28,16],[513,314]])add('Liner',metal,left-34,y,-5,2,h,324);
 for(const [z,d] of [[-134,66],[119,76]])add('Liner',metal,left-34,196,z,2,320,d);
 for(let j=0;j<u.fans;j+=3){
  const length=Math.min(3,u.fans-j)*pitch;
  add('Filter',metal,left+j*pitch+length/2,220,97,length,300,22);
 }
 // Vertical 4-row wet coil. 10 straight tubes in each row, 25.4 mm pitch.
 for(let row=0;row<4;row++)for(let j=0;j<10;j++)
  add('Tube',copper,x,108+j*25.4,47-22*row,L+20,u.tubeOD,u.tubeOD,'X');
 for(let j=0;j<2;j++)for(let i=0;i<4;i++)for(let r=0;r<5;r++){
  const rightEnd=j===0;
  const y=108+(r*2+j)*25.4;
  if(j&&r===4)continue;
  add('Bend',copper,rightEnd?right+10:left-10,y+12.7,47-22*i,u.tubeOD,25.4+u.tubeOD,u.tubeOD,undefined,rightEnd?1:-1);
 }
 for(let row=1;row<4;row++)if(row%(4/u.circuits)!==0)
  add('Cross bend',copper,left-10,row%2?336.6:108,58-row*22,u.tubeOD,u.tubeOD,22+u.tubeOD,undefined,-1);
 // Nominal union axes. Show the whole copper center path up to the coil.
 // Straight cuts end at each bend axis. Fitting take-outs require submittals.
 function run(key:string,color:string,d:number,...points:XYZ[]){
  for(let j=1;j<points.length;j++){
   const a=points[j-1],b=points[j];
   const lengths=b.map((v,i)=>Math.abs(v-a[i]));
   const k=lengths.findIndex(v=>v>.01);
   if(k<0)continue;
   if(lengths.filter(v=>v>.01).length!==1)throw Error('Off-axis fitting');
   const size:XYZ=[d,d,d];size[k]=lengths[k];
   add(key,color,(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2,...size,(['X','Y','Z'] as const)[k]);
  }
 }
 for(const side of ['S','R','D']){
  const line=lines.find(p=>p.id===side+'-'+u.id)!;
  const [a,b,c]=side==='D'?line.path[0]:line.path.at(-1)!;
  const dx=(a-u.x)*1000,dz=(c-u.z)*1000;
  const X=u.hand*(dx*Math.cos(u.angle)-dz*Math.sin(u.angle)),Z=dx*Math.sin(u.angle)+dz*Math.cos(u.angle),Y=(b-u.y)*1000;
  if(side==='D'){
   run('Pan outlet',pan,32,[211,74,48],[211,50,48],[211,50,120],[X,50,120],[X,50,Z],[X,Y,Z]);
   continue;
  }
  const supply=side==='S',color=supply?'#068dc1':copper;
  const level=supply?220:395,back=supply?-118:126;
  const z=supply?-19:47,header=supply?108:u.circuits===4?336.6:u.circuits===2?164:108;
  const ox=Math.abs(Z)>50?-82:X;
  run(side+' union',color,line.outside,[X,Y,Z],[X,level,Z],[ox,level,Z],[ox,level,back],[136,level,back],[136,level,z],[136,header,z]);
  if(u.circuits>1)run('Header',color,22,[136,header,z],[136,header,z+(supply?1:-1)*(u.circuits===4?66:44)]);
  for(let i=0;i<u.circuits;i++){
   const lead=z+(supply?1:-1)*i*(u.circuits===4?22:44);
   run('Lead',color,u.tubeOD,[136,header,lead],[168,header,lead],[168,u.circuits===4?header:108,lead],[left-10,u.circuits===4?header:108,lead]);
  }
 }
 add('Drip pan',pan,x,74,7,L+60,2,134);
 for(const z of [-59,73])add('Drip rim',pan,x,82,z,L+60,16,2);
 for(const end of [left-29,right+29])add('Drip rim',pan,end,82,7,2,16,130);
 for(let j=0;j<u.fans;j++){
  const cx=left+pitch*(j+.5);
  // Fan deck with a square throat 130 x 130 and four support rails.
  for(const side of [-1,1]){
   add('Fan rail',metal,cx+side*75,436,0,20,35,170);
   add('Fan rail',metal,cx,436,side*75,130,35,20);
  }
  add('Hub',dark,cx,436,0,44,36,44,'Y');
  for(let i=0;i<7;i++){
   const a=i*Math.PI*2/7;
   add('Rotor',metal,cx+40*Math.cos(a),436,40*Math.sin(a),42,7,20,undefined,a);
  }
 }
 for(const side of [-1,1])add('Fan deck',metal,x,436,side*125,L,2,80);
 return pieces;
}
