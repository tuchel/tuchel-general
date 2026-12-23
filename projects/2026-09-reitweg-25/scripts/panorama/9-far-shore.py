"""9. Writes what stands on the land round the house and across the lake (far-shore.ts) into public/assets/alps/:
far-houses.bin, the villages' houses out to 6.2 km, and far-woods.bin, the trees among Bernried's houses and the woods from 860 m to 5.2 km, as far as they
are seen from over the garden or from the park's shore. Outlines from Overture Maps (OpenStreetMap), treetops from Meta
and WRI's canopy height map, ground from tmp/park/dem.tif (park-sources.py). Needs duckdb, fsspec, shapely, rasterio,
scipy and numpy; about two minutes the first time."""
import concurrent.futures as cf,json,math,os,threading
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',AWS_NO_SIGN_REQUEST='YES')
import numpy as np,rasterio
from rasterio.warp import transform
from rasterio.windows import Window
from scipy import ndimage as nd
from shapely.geometry import shape
from overture import layer
E,N,GROUND,REACH=671421.47,5303357.49,626.3,6200;g=np.radians(8.7-1.70);os.makedirs('tmp/shore',exist_ok=True)
DX,DN=json.load(open('lib/house-model/neighbors.json'))['fit']['shift']
utm=lambda x,z:(E+(x-DX)*np.cos(g)-(z+DN)*np.sin(g),N-((z+DN)*np.cos(g)+(x-DX)*np.sin(g)))
def model(lon,lat):
 e,n=(np.array(v) for v in transform('EPSG:4326','EPSG:32632',list(lon),list(lat)));a,b=e-E,N-n
 return a*np.cos(g)+b*np.sin(g)+DX,-a*np.sin(g)+b*np.cos(g)-DN
def degrees(x,z):
 e,n=utm(x,z);lon,lat=transform('EPSG:32632','EPSG:4326',np.ravel(e),np.ravel(n));return np.array(lon).reshape(np.shape(x)),np.array(lat).reshape(np.shape(x))

# The land's heights on a 20 m grid, over the house's ground.
H,EACH=6400,20;t=np.arange(-H,H+1,EACH);lon,lat=degrees(*np.meshgrid(t,t))
with rasterio.open('tmp/park/dem.tif') as d:c,r=~d.transform*(lon,lat);land=nd.map_coordinates(d.read(1),[r-.5,c-.5],order=1,mode='nearest')-GROUND
at=lambda f,x,z:nd.map_coordinates(f,[(np.asarray(z)+H)/EACH,(np.asarray(x)+H)/EACH],order=1,mode='nearest')
bare=nd.uniform_filter(nd.minimum_filter(land,5),5) # without the roofs and treetops the elevation model holds

foot=lambda x,z,sunk:np.maximum(at(bare,x,z),at(land,x,z)-sunk) # at most `sunk` metres below the ground as it is drawn

# Where one looks from: over the garden, at the opening view, and along the park's shore.
shore=[(x,at(land,[x],[z])[0]+1.8,z) for l in json.load(open('lib/house-model/park.json'))['shore'] for x,z in list(zip(l[::2],l[1::2]))[::4]]
eyes=[(-35,34,-52),(0,60,0),*shore];print(len(eyes),'places to look from')
def seen(x,y,z):
 """Whether a point stands clear of the land between it and any of those places."""
 out=np.zeros(len(x),bool)
 for ex,ey,ez in eyes:
  left=np.flatnonzero(~out);far=np.hypot(x[left]-ex,z[left]-ez);clear=np.ones(len(left),bool)
  for s in np.linspace(0,1,120)[1:-1]:
   px,pz=ex+(x[left]-ex)*s,ez+(z[left]-ez)*s;gone=(far*s>90)&(far*(1-s)>45)&(at(land,px,pz)>ey+(y[left]-ey)*s);clear&=~gone
  out[left[clear]]=True
 return out
def write(name,a):open(p:=f'public/assets/alps/{name}.bin','wb').write(np.round(a).astype('<i2').tobytes());print(p,len(a),os.path.getsize(p)//1024,'KB')

# Houses: each outline's rectangle, narrowed to the outline's own area.
if not os.path.exists('tmp/shore/building.json'):layer('buildings','building',(11.19,47.79,11.40,47.93),'tmp/shore')
# The churches and the monastery far-shore.ts builds itself: middle and radius (m).
OWN=[(167,-710,24),(169,-681,24),(195,-665,34),(197,-704,30),(187,-634,3),(115,-626,14),(1319,3780,26),(3570,-2411,14)]
houses=[]
for f in json.load(open('tmp/shore/building.json'))['features']:
 s=shape(f['geometry']);s=max(s.geoms,key=lambda p:p.area) if s.geom_type=='MultiPolygon' else s
 x,z=model(*zip(*[c[:2] for c in s.exterior.coords]));p=shape({'type':'Polygon','coordinates':[list(zip(x,z))]})
 if p.area<45:continue
 cx,cz=p.centroid.x,p.centroid.y;d=math.hypot(cx,cz)
 if d<330 or d>REACH or any(math.hypot(cx-a,cz-b)<c for a,b,c in OWN):continue
 q=list(p.minimum_rotated_rectangle.exterior.coords);u,v=[(q[i+1][0]-q[i][0],q[i+1][1]-q[i][1]) for i in(0,1)];long,short=math.hypot(*u),math.hypot(*v)
 if long<short:u,long,short=v,short,long
 stated=f['properties'].get('height') or 0
 houses.append((cx,cz,long,max(4,p.area/long),math.atan2(u[1],u[0])%math.pi,min(14,max(2.8 if p.area<90 else 4.6,stated*.95))))
houses=np.array(houses);print(len(houses),'houses within reach')
y=foot(houses[:,0],houses[:,1],2.5);houses=houses[(k:=seen(houses[:,0],y+houses[:,5]+2,houses[:,1])&(y>-43))];y=y[k];print(len(houses),'of them seen')

# Trees: the highest treetop in each 4 m of the canopy height map.
TILE='https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/120230020.tif';R=6378137
with rasterio.open(TILE) as d:
 lon,lat=degrees(np.array([-REACH,REACH,-REACH,REACH]),np.array([-REACH,-REACH,REACH,REACH]));mx,my=np.radians(lon)*R,R*np.arcsinh(np.tan(np.radians(lat)))
 inv=~d.transform;c0,r0=(int(v)//512*512 for v in inv*(mx.min(),my.max()));c1,r1=inv*(mx.max(),my.min());nc,nr=int(c1-c0)//512+1,int(r1-r0)//512+1
if not os.path.exists('tmp/shore/canopy.npy'):
 top=np.zeros((nr*128,nc*128),'u1');local=threading.local()
 def block(k):
  i,j=k;d=local.__dict__.setdefault('d',None) or rasterio.open(TILE);local.d=d
  a=d.read(1,window=Window(c0+j*512,r0+i*512,512,512),boundless=True,fill_value=0);top[i*128:i*128+128,j*128:j*128+128]=np.where(a>60,0,a).reshape(128,4,128,4).max((1,3))
 with cf.ThreadPoolExecutor(24) as ex:list(ex.map(block,[(i,j) for i in range(nr) for j in range(nc)]))
 np.save('tmp/shore/canopy.npy',top)
top=np.load('tmp/shore/canopy.npy')
def canopy(x,z):
 lon,lat=degrees(x,z);c,r=inv*(np.radians(lon)*R,R*np.arcsinh(np.tan(np.radians(lat))));i,j=((r-r0)/4).astype(int),((c-c0)/4).astype(int);ok=(i>=0)&(j>=0)&(i<top.shape[0])&(j<top.shape[1])
 return np.where(ok,top[i.clip(0,top.shape[0]-1),j.clip(0,top.shape[1]-1)],0)
rng=np.random.default_rng(4177);trees=[]
village=houses[np.hypot(houses[:,0],houses[:,1])<1000]
# Gardens' and lanes' trees among Bernried's houses, clear of the walls, nearer than the woods below; then
# rings about the house, wider apart the farther off, on a jittered grid each.
for near,far,apart in((330,860,11),(860,1500,16),(1500,2400,21),(2400,3600,27),(3600,5200,34)):
 s=np.arange(-far,far,apart);x,z=(v.ravel()+rng.uniform(-.45,.45,v.size)*apart for v in np.meshgrid(s,s));d=np.hypot(x,z);k=(d>=near)&(d<far);x,z=x[k],z[k]
 h=canopy(x,z);k=h>=7
 if far==860:off=np.hypot(x[:,None]-village[:,0],z[:,None]-village[:,1]);k&=((off<45)&(off>0)).any(1)&(off>village[:,2]*.5+3).all(1)&~np.any([np.hypot(x-a,z-b)<c+2 for a,b,c in OWN],0)
 x,z,h=x[k],z[k],h[k]*1.12;b=foot(x,z,h*.65);k=seen(x,b+h,z)&(b>-43);x,z,h,b=x[k],z[k],h[k],b[k]
 trees.append(np.stack([x,z,h,b],-1));print(f'{near}-{far} m: {len(x)} trees, {np.median(h) if len(h) else 0:.0f} m tall')
trees=np.concatenate(trees)
far=np.hypot(houses[:,0],houses[:,1])>=900;y,houses=y[far],houses[far] # nearer ones are 10-bernried.py's
write('far-houses',np.stack([houses[:,0]*2,houses[:,1]*2,y*50,houses[:,2]*10,houses[:,3]*10,houses[:,4]*1000,houses[:,5]*10],-1))
write('far-woods',np.stack([trees[:,0]*2,trees[:,1]*2,trees[:,3]*50,trees[:,2]*10],-1))
for name,x,z in(('St. Martin',152,-710),('Hofmarkskirche',108,-620),('Seeshaupt',1334,3780),('Holzhausen',3576,-2419)):print(name,'ground',at(bare,[x],[z])[0].round(1),'to',at(land,[x],[z])[0].round(1))
