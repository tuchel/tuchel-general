import assert from 'node:assert/strict';
import * as T from 'three';
import {build} from 'esbuild';
// The garden east and north-east of the main house, as photographed from the east meadow, the east terrace and the lawn
// by the north hedge, and placed on the aerial photograph: a broad mugo pine in the east lawn; a tall Japanese maple
// over the south-east corner; a Japanese dogwood, a second, smaller mugo pine and a pale boulder in front of the north
// hedge; two small hawthorns by the north-east corner; a low clipped yew hedge along the east terrace, with fountain grass
// between it and the wall; and no trees where the grounds plan drew two in the meadow north-east of the house.
await build({entryPoints:['lib/house-model/build-model.ts'],outdir:'tmp/east-garden-check',outExtension:{'.js':'.mjs'},bundle:true,platform:'node',format:'esm',packages:'external',logLevel:'error'});
const {buildHouseModel}=await import('../tmp/east-garden-check/build-model.mjs');
const model=buildHouseModel(true),root=model.root;root.updateMatrixWorld(true);
const trees=root.getObjectByName('garden-trees');assert(trees,'garden trees');
// The swing set in the east meadow, from the owner's two photographs of it: a log crossbar about 2.45 m up, running
// east-west, on two crossed-log A-frames, with two seats on chains.
{const swing=root.getObjectByName('swing-set');assert(swing,'the swing set');const b=new T.Box3().setFromObject(swing),c=b.getCenter(new T.Vector3()),size=b.getSize(new T.Vector3());
 assert(Math.hypot(c.x-44.4,c.z+3.3)<.6,`the swing set in the east meadow at (44.4, -3.3) (${c.x.toFixed(1)}, ${c.z.toFixed(1)})`);
 assert(b.max.y>2.6&&b.max.y<3,`its crossed legs reach just above the crossbar (${b.max.y.toFixed(2)} m)`);
 assert(size.x>3.4&&size.x<3.9&&size.z>1.5&&size.z<2,`the crossbar runs east-west, the A-frames stand across it (${size.x.toFixed(2)} × ${size.z.toFixed(2)} m)`);
 let legs=0,seats=0;swing.traverse(o=>{if(o.name==='swing-set-leg')legs++;if(o.name==='swing-set-seat')seats++;});
 assert.equal(legs,4,'four legs');assert.equal(seats,2,'two seats');}
// Every garden tree: where its trunk stands, how tall it is and how far and how low its crown reaches.
const found=[],v=new T.Vector3(),m=new T.Matrix4();
for(const set of trees.userData.treeSets)set.matrices.forEach(matrix=>{const at=new T.Vector3().setFromMatrixPosition(matrix),box=new T.Box3();
 for(const mesh of [set.bark,...set.crowns]){const p=mesh.geometry.attributes.position;for(let k=0;k<p.count;k+=3)box.expandByPoint(v.fromBufferAttribute(p,k).applyMatrix4(matrix));}
 // Leaves under the main house's roof (eaves ±6.55 × ±10.1, ridge 8 m), and of those, inside its walls (±6 × ±9.6).
 let under=0,rooms=0;for(const mesh of set.crowns){const p=mesh.geometry.attributes.position;for(let k=0;k<p.count;k++){v.fromBufferAttribute(p,k).applyMatrix4(matrix);if(Math.abs(v.x)<6.55&&Math.abs(v.z)<10.1&&v.y<2.95+(6.55-Math.abs(v.x))*(8-2.95)/6.55){under++;if(Math.abs(v.x)<6&&Math.abs(v.z)<9.6)rooms++;}}}
 found.push({x:at.x,z:at.z,kind:set.kind,top:box.max.y,low:box.min.y,under,rooms,reach:Math.max(box.max.x-at.x,at.x-box.min.x,box.max.z-at.z,at.z-box.min.z)});});
const near=(x,z,d=1)=>found.filter(t=>Math.hypot(t.x-x,t.z-z)<d);
const one=(name,x,z,[lo,hi],[rlo,rhi])=>{const list=near(x,z);assert.equal(list.length,1,`${name}: one tree at (${x}, ${z}), found ${list.length}`);const [t]=list;
 assert(t.top>lo&&t.top<hi,`${name}: ${t.top.toFixed(2)} m tall, photographed ${lo}–${hi} m`);assert(t.reach>rlo&&t.reach<rhi,`${name}: crown reaches ${t.reach.toFixed(2)} m, photographed ${rlo}–${rhi} m`);return t;};
// The broad mugo pine in the east lawn: a dome of needles about 2.5 m tall and 4.5 m across, down to the grass.
const mugo=one('mugo pine',21.1,6.4,[2.3,2.75],[1.9,2.7]);assert(mugo.low<.4,`the mugo pine's needles reach the lawn (${mugo.low.toFixed(2)} m)`);
// The Japanese maple over the south-east corner: about 8 m tall, its crown from z 8.2 to 15.6, reaching over the eaves
// but not into the rooms beneath the roof.
const maple=one('Japanese maple',5.8,11.9,[7.5,8.6],[3.3,4.3]);assert.equal(maple.rooms,0,`the maple's leaves stay out of the rooms under the roof (${maple.rooms} leaf points inside)`);
assert(!found.some(t=>t!==maple&&t.under>0),`no other garden tree reaches into the roof (${found.filter(t=>t!==maple&&t.under>0).map(t=>`${t.under} leaf points of the tree at (${t.x.toFixed(1)}, ${t.z.toFixed(1)})`).join('; ')})`);
// In front of the north hedge: the Japanese dogwood, the second mugo pine beside the boulder; two hawthorns.
one('Japanese dogwood',11.8,-12.6,[4.2,4.9],[2.1,2.9]);
const small=one('second mugo pine',13.6,-12.0,[1.6,2.1],[.9,1.5]);assert(small.low<.4,'the second mugo pine reaches the ground');
one('hawthorn by the north-east corner',7.8,-9.3,[3.6,4.4],[1.5,2.3]);
one('hawthorn in the north-east lawn',11.7,-7.4,[3.6,4.4],[2,2.8]);
// No trees where the grounds plan drew two north-east of the house, nor a tall one where the mugo pine stands.
for(const [x,z] of [[19.4,-8.3],[21.7,-9.6]])assert.equal(near(x,z,2.5).length,0,`no tree at (${x}, ${z})`);
assert(!found.some(t=>Math.hypot(t.x-21.1,t.z-6.4)<5&&t.top>3),'nothing tall where the mugo pine stands');
// The low clipped yew hedge along the terrace's east edge, about 0.7 m tall, from the north-east corner to the fountain
// grass's middle; the grass, about 0.8 m tall, between it and the wall.
const yew=root.getObjectByName('east-terrace-yew-hedge');assert(yew,'the yew hedge along the east terrace');
const bodies=[];yew.traverse(o=>{if(o.name==='hedge-body')bodies.push(o);});
const ray=new T.Raycaster(),top=(x,z,list=bodies)=>{ray.set(new T.Vector3(x,4,z),new T.Vector3(0,-1,0));return ray.intersectObjects(list,false)[0]?.point.y;};
for(let z=-10.5;z<=-2;z+=.5){const y=top(9,z);assert(y>.6&&y<.8,`the yew hedge stands about 0.7 m tall at z ${z} (${y?.toFixed(2)} m)`);}
for(const z of [-12,0])assert.equal(top(9,z),undefined,`the yew hedge ends short of z ${z}`);
for(const x of [7.6,10.4])assert.equal(top(x,-6),undefined,`the yew hedge is about 0.9 m wide (clear at x ${x})`);
const grass=[];root.traverse(o=>{if(o.isInstancedMesh&&o.name==='fountain-grass')grass.push(o);});assert(root.getObjectByName('fountain-grass-plumes')?.count>0,'the fountain grass flowers');
{let n=0,sum=0;for(const g of grass)for(let i=0;i<g.count;i++){g.getMatrixAt(i,m);const p=new T.Vector3().setFromMatrixPosition(m);if(p.x>6.7&&p.x<8.5&&p.z>-3&&p.z<1.7){n++;sum+=new T.Vector3().setFromMatrixScale(m).y;}}
 assert(n>150,`fountain grass between the yew hedge and the wall (${n} clumps)`);assert(sum/n>.7&&sum/n<.95,`the fountain grass stands about 0.8 m tall (${(sum/n).toFixed(2)} m)`);}
// The boulder in front of the north hedge: about 2.5 m long and 1.15 m high.
const boulder=root.getObjectByName('garden-boulder');assert(boulder,'the boulder');
{const b=new T.Box3().setFromObject(boulder),size=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3());
 assert(Math.hypot(c.x-12,c.z+11.2)<.6,`the boulder stands at (12, -11.2) (${c.x.toFixed(1)}, ${c.z.toFixed(1)})`);
 assert(size.y>1&&size.y<1.3,`the boulder is about 1.15 m high (${size.y.toFixed(2)})`);assert(Math.max(size.x,size.z)>2.2&&Math.max(size.x,size.z)<2.8,'about 2.5 m long');}
// By the loggia's south end: a dwarf red Japanese maple, its leaves deep red, beside a smaller boulder.
{const list=[];for(const set of trees.userData.treeSets)set.matrices.forEach((matrix,i)=>{const at=new T.Vector3().setFromMatrixPosition(matrix);if(Math.hypot(at.x+15,at.z-21)<1)list.push(set.colors[i]);});
 assert.equal(list.length,1,'a red Japanese maple by the loggia');assert(list[0].r>list[0].g*2,'its leaves are red');
 const red=one('red Japanese maple',-15,21,[1.1,1.5],[1,1.8]);assert(red.top<1.6,'a dwarf');
 const stone=root.getObjectByName('loggia-boulder');assert(stone,'the boulder beside it');const c=new T.Box3().setFromObject(stone).getCenter(new T.Vector3());assert(Math.hypot(c.x+14.1,c.z-21.3)<.5,'beside the maple');}
// The hawthorns grow as several slim stems from the ground, not one trunk: at 0.6 m their bark falls into four or more
// separate stems.
for(const [x,z] of [[7.8,-9.3],[11.7,-7.4]]){let stems=0;
 for(const set of trees.userData.treeSets)set.matrices.forEach(matrix=>{const at=new T.Vector3().setFromMatrixPosition(matrix);if(Math.hypot(at.x-x,at.z-z)>1)return;
  // Where the bark's surface crosses 0.6 m.
  const p=set.bark.geometry.attributes.position,pts=[],c=[0,1,2].map(()=>new T.Vector3());
  for(let k=0;k+2<p.count;k+=3){c.forEach((q,j)=>q.fromBufferAttribute(p,k+j).applyMatrix4(matrix));for(const [i,j] of [[0,1],[1,2],[2,0]]){const A=c[i],B=c[j];if((A.y-.6)*(B.y-.6)<0){const t=(.6-A.y)/(B.y-A.y);pts.push([A.x+(B.x-A.x)*t,A.z+(B.z-A.z)*t]);}}}
  // Single-linkage clusters of bark points 8 cm apart.
  const group=pts.map((_,i)=>i),root=i=>group[i]===i?i:(group[i]=root(group[i]));
  for(let i=0;i<pts.length;i++)for(let j=i+1;j<pts.length;j++)if(Math.hypot(pts[i][0]-pts[j][0],pts[i][1]-pts[j][1])<.08)group[root(i)]=root(j);
  stems=new Set(pts.map((_,i)=>root(i))).size;});
 assert(stems>=4,`the hawthorn at (${x}, ${z}) grows as several stems (${stems} at 0.6 m)`);}
// The terraces outside the bedroom, the dining room and the living room are stone slabs, not timber decking: the bedroom
// terrace from the wall to the yew hedge as far south as the fountain grass, then a strip along the wall.
{const site=[],shown=o=>{for(let a=o;a;a=a.parent)if(!a.visible)return false;return true;};root.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&shown(o))site.push(o);});
 const under=(x,z)=>{ray.set(new T.Vector3(x,1.5,z),new T.Vector3(0,-1,0));const hit=ray.intersectObjects(site,false).find(h=>h.object.name!=='lamp-spill'&&h.point.y>-.01);return [hit?.object.material].flat()[0];};
 // Dark grey slabs, darker than the courtyard's pale paving: nothing paler lies over them.
 for(const [x,z,what] of [[7.3,-7.5,'the bedroom terrace'],[8.2,-4,'the bedroom terrace by the yew hedge'],[6.4,-1.5,'the strip along the wall'],[7.4,4,'the dining terrace'],[7.4,8,'the living-room terrace']]){
  const mat=under(x,z);assert.equal(mat?.userData.photo,'stone',`${what} is stone at (${x}, ${z})`);
  const l=mat.color.getHSL({h:0,s:0,l:0},T.SRGBColorSpace).l;assert(l<.6,`${what} is dark grey stone at (${x}, ${z}) (lightness ${l.toFixed(2)})`);}}
// The one mown path through the east meadow, as the aerial photograph shows it and the photograph along it: about 2 m
// wide, curving from the lawn by the mugo pine, which stands in mown lawn, past the round tree; meadow either side.
{const tufts=root.getObjectByName('meadow-grass'),at=[];for(let i=0;i<tufts.count;i++){tufts.getMatrixAt(i,m);at.push(new T.Vector3().setFromMatrixPosition(m));}
 const path=[[24.7,5.6],[28.1,5.6],[31.7,6.4],[35,7.8],[38.2,8.4],[41,8.2],[44,6.6]],line=new T.CatmullRomCurve3(path.map(([x,z])=>new T.Vector3(x,0,z))).getPoints(60);
 const onPath=at.filter(q=>line.some(p=>Math.hypot(p.x-q.x,p.z-q.z)<.6));assert.equal(onPath.length,0,`no meadow on the mown path (${onPath.length} tufts)`);
 for(const [side,way] of [['north',-1],['south',1]])assert(path.every(([x,z])=>(way>0&&x===41)/* The branch to the deck opens here. */||at.filter(q=>Math.hypot(q.x-x,q.z-z-way*3.2)<1.2).length>30),`meadow ${side} of the path`);
 const round=new T.Vector2((1450-874)*12/181,(625-531.5)*12/181);assert(line.some(p=>Math.hypot(p.x-round.x,p.z-round.y)<3),'the round tree stands beside the path');
 const byMugo=at.filter(q=>Math.hypot(q.x-21.1,q.z-6.4)<2.5);assert.equal(byMugo.length,0,`the mugo pine stands in mown lawn (${byMugo.length} meadow tufts around it)`);}
// The southern meadow island, as photographed from the meadow's north end and placed on the aerial photograph: a bushy
// pine about 4 m tall, its needles nearly to the grass; a pale boulder about 2.3 m long and 0.95 m high in front of it;
// and a low deck of grey boards beside the boulder, about 3 m long; no meadow grass grows under the deck or the boulder.
{const pine=one('meadow pine',41.3,17.4,[3.7,4.4],[1.1,1.9]);assert(['pine','mugo'].includes(pine.kind),'the tree by the meadow boulder is a pine');assert(pine.low<.8,`the meadow pine's needles reach low (${pine.low.toFixed(2)} m)`);
 const stone=root.getObjectByName('meadow-boulder');assert(stone,'the meadow boulder');const b=new T.Box3().setFromObject(stone),size=b.getSize(new T.Vector3()),c=b.getCenter(new T.Vector3());
 assert(Math.hypot(c.x-43.4,c.z-18.4)<.6&&size.y>.85&&size.y<1.05&&Math.max(size.x,size.z)>2&&Math.max(size.x,size.z)<2.8,`the meadow boulder at (43.4, 18.4), 2.3 × 0.95 m (${c.x.toFixed(1)}, ${c.z.toFixed(1)}; ${size.y.toFixed(2)} m high)`);
 const deck=root.getObjectByName('meadow-deck');assert(deck,'the meadow deck');const d=new T.Box3().setFromObject(deck),dc=d.getCenter(new T.Vector3());
 assert(Math.hypot(dc.x-43.6,dc.z-21)<.6&&d.max.y>.1&&d.max.y<.16,`a low deck beside the boulder (${dc.x.toFixed(1)}, ${dc.z.toFixed(1)}; ${d.max.y.toFixed(2)} m)`);
 const tufts=root.getObjectByName('meadow-grass'),q=new T.Vector3();let under=0;for(let i=0;i<tufts.count;i++){tufts.getMatrixAt(i,m);q.setFromMatrixPosition(m);if((Math.hypot(q.x-43.6,q.z-21)<1&&q.y>-1)||Math.hypot(q.x-43.4,q.z-18.4)<.6)under++;}
 assert.equal(under,0,`no meadow grass through the deck or the boulder (${under} tufts)`);}
console.log('Passed: the photographed mugo pines, Japanese maple, Japanese dogwood and hawthorns stand where and as tall as photographed; the yew hedge, fountain grass and boulder; the red Japanese maple by the loggia; no trees where none grow; many-stemmed hawthorns, stone terraces and the mown path through the meadow; the meadow pine, boulder and deck; the swing set in the meadow.');
