"""10. Writes Bernried as far as 900 m from the house (bernried.ts) from the Bavarian survey's open 3D building models
(LoD2, CC BY 4.0: footprints from the cadastre, roofs from airborne laser scanning): public/assets/alps/bernried.bin,
each building's walls and roof planes, bernried-ground.webp, the ground under them, and lib/house-model/bernried.json, their outlines as rectangles, the Grundweiher
(Overture Maps, OpenStreetMap; run park-sources.py first) and the graveyard (bernried-seen.json). The two tiles belong in
tmp/lod2/: https://download1.bayernwolke.de/a/lod2/citygml/670_5302.gml and 670_5304.gml. Needs shapely, rasterio and
numpy; ten seconds. `python3 10-bernried.py AERIAL.png` first reads the roofs' colors off an aerial photograph (north
up, placed by `aerial` in bernried-seen.json; not kept in the repository) into bernried-seen.json."""
import json,math,os,re,struct,sys
import numpy as np
from rasterio.warp import transform
from shapely import contains_xy
from shapely.geometry import Point,Polygon,shape
from shapely.ops import unary_union
SEEN='scripts/panorama/bernried-seen.json';REACH=900;UNIT=32;fit=json.load(open('lib/house-model/neighbors.json'))
(E,),(N,)=transform('EPSG:4326','EPSG:25832',[11.2919095],[47.8606705]);turn=math.radians(fit['fit']['rotation']);C,S=math.cos(turn),math.sin(turn);DX,DN=fit['fit']['shift']
def model(p):e,n=p[:,0]-E,p[:,1]-N;return np.stack([e*C-n*S+DX,p[:,2] if p.shape[1]>2 else e*0,-(e*S+n*C+DN)],-1)
seen=json.load(open(SEEN));A=seen['aerial']
photo=lambda x,z:(A[0]*x-A[1]*z+A[2],A[1]*x+A[0]*z+A[3])
def ground(u,v):k=A[0]**2+A[1]**2;u,v=u-A[2],v-A[3];return (A[0]*u+A[1]*v)/k,(A[0]*v-A[1]*u)/k
flat=lambda line:[round(float(v),1) for p in line for v in p]

# The house's own and Nos. 21, 23 and 27 (neighbors.json); the two church towers are far-shore.ts's: middle, radius (m).
OWN={fit['fit']['house'],*(b['id'] for b in fit['buildings'])};TOWERS=[(151.6,-712.8,6.4),(107.7,-620.4,2.9)]
HOME=624.36 # the house's own ground above sea level, as the survey has it
buildings=[]
for tile in('670_5302','670_5304'):
 for id,body in re.findall(r'<bldg:Building gml:id="([^"]*)">(.*?)</bldg:Building>',open(f'tmp/lod2/{tile}.gml',encoding='utf8').read(),re.S):
  if id in OWN:continue
  faces=[(kind,model(np.array(l.split(),float).reshape(-1,3)[:-1])) for kind,part in re.findall(r'<bldg:(Wall|Roof|Ground)Surface[^>]*>(.*?)</bldg:\1Surface>',body,re.S) for l in re.findall(r'<gml:posList[^>]*>([^<]+)<',part)]
  floor=[p for k,p in faces if k=='Ground'];foot=unary_union([Polygon(p[:,[0,2]]).buffer(0) for p in floor]);m=foot.centroid
  if foot.area<15 or math.hypot(m.x,m.y)>=REACH:continue
  low=min(p[:,1].min() for p in floor);kept=[(k,p-[0,low,0]) for k,p in faces if k!='Ground' and not any(np.hypot(p[:,0]-x,p[:,2]-z).max()<r for x,z,r in TOWERS)]
  buildings.append(dict(low=low-HOME,id=id.split('_')[-1],use=re.search(r'<bldg:function>([^<]*)',body)[1],form=(re.findall(r'<bldg:roofType>([^<]*)',body) or [''])[0],foot=foot,faces=kept))

# Roof colors seen from above: the median of what is neither green nor lettering, clay tiles (0-3) or gray (4-6), as the
# nearest of PALETTE in brightness.
PALETTE=np.array([[176,108,80],[140,88,68],[112,80,68],[88,70,64],[66,66,72],[104,102,102],[158,154,150]]).mean(1)
if len(sys.argv)>1:
 from PIL import Image
 im=np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(int);H,W=im.shape[:2];colors={}
 for b in buildings:
  # Roofs lean away from the middle of the photograph by their height, a metre or two: their middles are enough.
  p=b['foot'];hull=np.array(p.convex_hull.exterior.coords);u,v=photo(*hull.T);u0,u1,v0,v1=(int(t) for t in(max(0,u.min()),min(W,u.max()+1),max(0,v.min()),min(H,v.max()+1)))
  if u1-u0<4 or v1-v0<4:continue
  vv,uu=np.mgrid[v0:v1,u0:u1];c=im[v0:v1,u0:u1][contains_xy(p.buffer(-1),*ground(uu+.5,vv+.5))];n=len(c)
  if n<16:continue
  c=c[(c[:,1]<=c[:,0]+3)|(c.max(1)-c.min(1)<14)];c=c[(c.min(1)<205)&(c.max(1)>42)]
  if len(c)<.35*n:continue
  m=np.median(c,0);tiled=m[0]-m[2]>12;of=slice(0,4) if tiled else slice(4,7);colors[b['id']]=int(np.abs(PALETTE[of]-m.mean()).argmin())+(0 if tiled else 4)
 seen['roofs']=colors;json.dump(seen,open(SEEN,'w'),indent=1);print(len(colors),'roofs seen, of each color',np.bincount(list(colors.values()),minlength=7).tolist())

# bernried.bin: per building its roof color (255: not seen), use, numbers of corners and faces; the corners (x, height
# over its ground, z in 1/32 m); then each face's kind (0 wall, 1 roof, 2 solar panels), number of corners and corners.
out=bytearray();rects=[];count=faces=0;panels=[Point(ground(*p)) for p in seen['panels']]
for b in buildings:
 corners={};rings=[]
 def ring(kind,p):
  at=[corners.setdefault(tuple(int(round(v*UNIT)) for v in q),len(corners)) for q in p];at=[a for i,a in enumerate(at) if a!=at[i-1]]
  if len(at)>2:rings.append((kind,at))
 for kind,p in b['faces']:
  # 1610: a roof on posts.
  if kind=='Wall' and b['use'].endswith('_1610'):continue
  ring(int(kind=='Roof'),p)
  if kind=='Roof':
   plan=Polygon(p[:,[0,2]])
   if any(plan.buffer(0).contains(q) for q in panels):ring(2,p.mean(0)+(p-p.mean(0))*[.8,.8,.8]+[0,.16,0])
 if not rings:continue
 assert len(corners)<256 and len(rings)<256,b['id']
 # Use: 1 garage or shed, 2 a block with long windows, 3 a villa with dormers, 4 a church.
 area=b['foot'].area;use=4 if b['use'].endswith('_3041') else 3 if b['id'] in seen['villas'] else 1 if b['use'].endswith('_2463') or area<50 else 2 if b['form']=='1000' and area>200 else 0
 out+=bytes([seen['roofs'].get(b['id'],255),use,len(corners),len(rings)])
 for c in corners:out+=struct.pack('<3h',*c)
 for kind,at in rings:out+=bytes([kind,len(at),*at])
 count+=1;faces+=len(rings)
 for part in getattr(b['foot'],'geoms',[b['foot']]):
  r=np.array(part.minimum_rotated_rectangle.exterior.coords);u,v=r[1]-r[0],r[2]-r[1];w,h=np.hypot(*u),np.hypot(*v);k=u if w>=h else v;m=r[:4].mean(0)
  if part.area>=20:rects+=[round(v) for v in(m[0]*10,m[1]*10,max(w,h)*10,min(w,h)*10,math.atan2(k[1],k[0])%math.pi*1000)]
open('public/assets/alps/bernried.bin','wb').write(out)
# bernried-ground.webp: the ground the survey found under the buildings, on a 20 m grid to 920 m: height (quarter metres
# from -45 m) and how far it stands in for the elevation model's, which holds the roofs and treetops: all of it within
# 25 m of a building, none from 70 m.
from PIL import Image
t=np.arange(-920,921,20);gx,gz=np.meshgrid(t,t);at=np.array([(b['foot'].centroid.x,b['foot'].centroid.y,b['low'],math.sqrt(b['foot'].area)/2) for b in buildings]);d=np.hypot(gx[...,None]-at[:,0],gz[...,None]-at[:,1])
near=np.exp(-(d/18)**2/2)+1e-3/(1+(d/20)**4);under=(near*at[:,2]).sum(-1)/near.sum(-1);k=np.clip((70-(d-at[:,3]).min(-1))/45,0,1);k=k*k*(3-2*k)
Image.fromarray(np.stack([np.clip(np.round((under+45)*4),0,255),np.round(k*255),0*k],-1).astype('u1')).save('public/assets/alps/bernried-ground.webp',lossless=True)
water=next(shape(f['geometry']) for f in json.load(open('tmp/park/water.json'))['features'] if (f['properties'].get('names') or {}).get('primary')=='Grundweiher')
pond=model(np.array(transform('EPSG:4326','EPSG:25832',*zip(*[c[:2] for c in water.exterior.coords[:-1]]))).T)[:,[0,2]]
data={'source':'Bayerische Vermessungsverwaltung, 3D-Gebäudemodelle (LoD2), CC BY 4.0','count':count,'faces':faces,'rects':rects,'pond':flat(pond),'graveyard':{k:[flat(ground(*p) for p in l) for l in v] for k,v in seen['graveyard'].items()}}
text=json.dumps(data,ensure_ascii=False,separators=(',',':'));open('lib/house-model/bernried.json','w').write(text+'\n')
print(count,'buildings,',faces,'faces;',len(out)//1024,'KB and',len(text)//1024,'KB')
