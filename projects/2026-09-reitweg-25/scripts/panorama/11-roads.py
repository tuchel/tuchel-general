"""11. Writes lib/house-model/country-roads.json: the roads and the railway round Bernried (roads.ts), from Overture Maps
(OpenStreetMap's). Out to 1355 m every road and track with its own height, beyond that to 5 km the through roads and the
railways only. What the garden's setting (lanes.ts) and the park (7-park.py) lay already is left out. Needs what
park-sources.py fetches, duckdb, fsspec, shapely, rasterio, scipy and numpy; about a minute the first time."""
import json,math,os
import numpy as np,rasterio
from PIL import Image
from rasterio.warp import transform
from scipy import ndimage as nd
from shapely import contains_xy,force_2d,set_coordinates,get_coordinates
from shapely.geometry import LineString,MultiLineString,Point,box,shape
from shapely.ops import linemerge,substring,unary_union
from overture import layer
E,N,GROUND,NEAR,FAR,EDGE=671421.47,5303357.49,626.3,1355,5000,165;g=math.radians(7);os.makedirs('tmp/roads',exist_ok=True)
DX,DN=json.load(open('lib/house-model/neighbors.json'))['fit']['shift']
utm=lambda x,z:((x-DX)*np.cos(g)-(z+DN)*np.sin(g),-((z+DN)*np.cos(g)+(x-DX)*np.sin(g)))
for theme,kind in(('transportation','segment'),('base','infrastructure')):
 if not os.path.exists(f'tmp/roads/{kind}.json'):layer(theme,kind,(11.19,47.79,11.40,47.93),'tmp/roads')
def load(kind,keep):
 """The kept features in the model's frame."""
 found=[(f['properties'],force_2d(shape(f['geometry']))) for f in json.load(open(f'tmp/roads/{kind}.json'))['features'] if keep(f['properties'])]
 c=np.concatenate([get_coordinates(s) for _,s in found]);e,n=(np.array(v) for v in transform('EPSG:4326','EPSG:32632',c[:,0].tolist(),c[:,1].tolist()));e-=E;n-=N
 c=np.stack([e*math.cos(g)-n*math.sin(g)+DX,-(e*math.sin(g)+n*math.cos(g))-DN],-1);k=0;out=[]
 for p,s in found:m=len(get_coordinates(s));out.append((p,set_coordinates(s,c[k:k+m])));k+=m
 return out
# Widths in metres: the map gives none, so each is what its class usually has. The class decides the surface too.
WIDTH={'secondary':6.5,'tertiary':6,'unclassified':4.8,'residential':5,'living_street':4.6,'service':3.8,'track':2.8};THROUGH=('secondary','tertiary','unclassified')
ways=load('segment',lambda p:p['subtype']=='rail' and p['class']=='standard_gauge' or p['subtype']=='road' and p['class'] in WIDTH)

# --- the bare ground on a 10 m grid: the elevation model less the canopy it holds, and the survey's ground round buildings
H,EACH=1500,10;t=np.arange(-H,H+1,EACH);x,z=np.meshgrid(t,t);e,n=utm(x,z)
lo,la=(np.array(v).reshape(x.shape) for v in transform('EPSG:32632','EPSG:4326',(e.ravel()+E).tolist(),(n.ravel()+N).tolist()))
with rasterio.open('tmp/park/dem.tif') as d:c,r=~d.transform*(lo,la);raw=nd.map_coordinates(d.read(1),[r-.5,c-.5],order=1)-GROUND
R=6378137;a=np.load('tmp/park/chm.npy').astype('f4');T_=np.load('tmp/park/chm_t.npy');px,py=np.radians(lo)*R,R*np.arcsinh(np.tan(np.radians(la)))
tall=nd.map_coordinates(nd.gaussian_filter(np.where(a>60,0,a),11),[(py-T_[5])/T_[4]-.5,(px-T_[2])/T_[0]-.5],order=1,mode='nearest')
sharp=lambda v:v-nd.gaussian_filter(v,5);on_land=raw>-40;k=float((sharp(raw)*sharp(tall))[on_land].sum()/(sharp(tall)**2)[on_land].sum());print('canopy held by the elevation model',round(k,2))
ground=nd.gaussian_filter(raw-k*tall,1.2)
s=np.asarray(Image.open('public/assets/alps/bernried-ground.webp').convert('RGB')).astype('f4');q=[(z+920)/20,(x+920)/20]
known,w=(nd.map_coordinates(s[...,i],q,order=1,mode='constant') for i in(0,1));ground+=(known*.25-45-ground)*w/255
at=lambda p:nd.map_coordinates(ground,[(p[:,1]+H)/EACH,(p[:,0]+H)/EACH],order=1,mode='nearest')

def profile(line,steepest,soft):
 """Heights every 5 m along a line: the ground's, no steeper than the line can be, so that what is left of the woods' and roofs' humps goes, then smoothed."""
 n=max(2,round(line.length/5)+1);d=np.linspace(0,line.length,n);p=np.array([line.interpolate(v).coords[0] for v in d]);y=at(p)
 y=np.array([(y+steepest*abs(d-v)).min() for v in d]) if n<4000 else y
 return d,nd.gaussian_filter1d(y,soft/(line.length/(n-1)),mode='nearest')

parts=lambda s:[p for p in(s.geoms if hasattr(s,'geoms') else [s]) if p.geom_type=='LineString' and not p.is_empty]
parts_at=lambda s:[p for p in(s.geoms if hasattr(s,'geoms') else [s]) if p.geom_type=='Point' and not p.is_empty]
# Where the map has a road on a bridge; anywhere else one meets the railway it crosses it on the level.
decks=[substring(s,*(s.length*v for v in f['between'])) for p,s in ways if p['class'] in THROUGH for f in p['road_flags'] or [] if 'is_bridge' in f['values'] and f['between']]
disc=Point(0,0).buffer(NEAR,64);setting=box(-EDGE,-EDGE,EDGE,EDGE)
laid=unary_union([LineString(np.reshape(l[1:],(-1,2))) for l in json.load(open('lib/house-model/park.json'))['paths']]).buffer(5)
near={};far=[]
for p,s in ways:
 kind='rail' if p['subtype']=='rail' else p['class'];name=(p['names'] or {}).get('primary') or ''
 c_=s.intersection(disc)
 if kind!='rail':c_=c_.difference(setting).difference(laid)
 near.setdefault(kind,[]).extend(parts(c_))
 if kind=='rail' or kind in THROUGH:far+=[(WIDTH.get(kind,4.4),kind,l) for l in parts(s.intersection(Point(0,0).buffer(FAR,64)).difference(disc))]
near={k:[l for l in parts(linemerge(MultiLineString(v))) if l.length>9] for k,v in near.items() if v}

rail=near['rail'][0] if len(near['rail'])==1 else max(near['rail'],key=lambda l:l.length);rd,ry=profile(rail,.012,60)
print('railway',round(rail.length),'m, heights',ry[::40].round(1),'rise at most',round(float(abs(np.gradient(ry,rd)).max()*1000)),'per mille')
CLEAR=6.6 # from the rails to the road over them: 5.7 m for the wire, and the deck
out={'rail':[],'paved':[],'gravel':[],'bridges':[]};r1=lambda v:round(float(v),1)
def store(line,d,y):
 """x, z and y of the line's own corners and of enough points between them to keep its heights to 0.15 m."""
 keep={0.,line.length};l=line.simplify(.25);keep|={line.project(Point(c)) for c in l.coords}
 while True:
  s_=np.array(sorted(keep));off=abs(np.interp(d,s_,np.interp(s_,d,y))-y);i=int(off.argmax())
  if off[i]<.15 or d[i] in keep:break
  keep.add(float(d[i]))
 return [r1(v) for u in s_ for v in(*line.interpolate(u).coords[0],np.interp(u,d,y))]
for kind,lines in near.items():
 for l in lines:
  if kind=='rail':out['rail'].append([4.4,*store(l,*((rd,ry) if l is rail else profile(l,.012,60)))]);continue
  d,y=profile(l,{'secondary':.06,'tertiary':.07}.get(kind,.12),12);wide=WIDTH[kind]
  over=l.intersection(rail)
  for c in parts_at(over):
   u=l.project(c);top=np.interp(rail.project(c),rd,ry);on=[b for b in decks if b.distance(c)<3];print('bridge' if on else 'level crossing',kind,np.round(c.coords[0]),'road',np.interp(u,d,y).round(1),'rail',top.round(1))
   if on:
    u0,u1=sorted(l.project(Point(on[0].coords[i])) for i in(0,-1));u0-=4;u1+=4
    y=nd.gaussian_filter1d(np.maximum(y,top+CLEAR-.045*np.maximum(0,np.maximum(u0-d,d-u1))),2);on_=np.r_[u0,d[(d>u0)&(d<u1)],u1];out['bridges'].append([wide,*store(substring(l,u0,u1),on_-u0,np.interp(on_,d,y))])
   else:y+=(top-y)*np.clip((70-abs(d-u))/55,0,1)
  out['gravel' if kind=='track' else 'paved'].append([wide,*store(l,d,y)])
out['farRail']=[[w,*[r1(v) for c in l.simplify(2).coords for v in c]] for w,k,l in far if k=='rail' and l.length>30]
out['farPaved']=[[w,*[r1(v) for c in l.simplify(2).coords for v in c]] for w,k,l in far if k!='rail' and l.length>30]
# Bernried's platform, as mapped, level with the train's floor.
halt=[s for p,s in load('infrastructure',lambda p:p['class']=='platform' and (p['names'] or {}).get('primary')=='Bernried')]
out['platform']=[r1(v) for c in get_coordinates(halt[0]) for v in c];print('platform',halt[0].geom_type,halt[0].length)
json.dump({'source':'Overture Maps 2026-12-16.0 (OpenStreetMap)',**out},open('lib/house-model/country-roads.json','w'),separators=(',',':'))
print({k:(len(v),sum(len(l) for l in v) if k!='platform' else '') for k,v in out.items()},os.path.getsize('lib/house-model/country-roads.json')//1024,'KB')
