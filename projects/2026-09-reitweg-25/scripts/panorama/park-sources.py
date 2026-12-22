"""Fetches Bernrieder Park's sources into tmp/park/ for 7-park.py: Overture Maps layers around Bernried (read a few row
groups at a time from their public bucket), Meta and WRI's canopy height map, the Copernicus tile and one Sentinel-2 scene. Needs duckdb,
fsspec, shapely, rasterio and numpy; about two minutes."""
import concurrent.futures as cf,datetime,json,math,os,re,urllib.request
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',AWS_NO_SIGN_REQUEST='YES')
import duckdb,numpy as np,rasterio,shapely
from fsspec.spec import AbstractBufferedFile,AbstractFileSystem
from rasterio.windows import from_bounds
os.makedirs('tmp/park',exist_ok=True)
W,S_,E_,N_=11.275,47.840,11.325,47.880;BUCKET='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/';RELEASE='2026-12-16.0'
def layer(theme,kind):
 x=urllib.request.urlopen(f'{BUCKET}?list-type=2&prefix=release/{RELEASE}/theme={theme}/type={kind}/').read().decode()
 keys=dict(zip(re.findall('<Key>(.*?)</Key>',x),map(int,re.findall('<Size>(.*?)</Size>',x))))
 class File(AbstractBufferedFile):
  def _fetch_range(s,a,b):
   for k in range(4):
    try:return urllib.request.urlopen(urllib.request.Request(BUCKET+s.path,headers={'Range':f'bytes={a}-{b-1}'}),timeout=30).read()
    except Exception as e:failed=e
   raise failed
 class Files(AbstractFileSystem):
  protocol='ov';cachable=False
  def info(s,p,**k):p=s._strip_protocol(p);return {'name':p,'size':keys[p],'type':'file'}
  def ls(s,p,detail=True,**k):return [s.info(k) for k in keys]
  def modified(s,p):return datetime.datetime(2026,12,16,tzinfo=datetime.timezone.utc)
  def _open(s,p,mode='rb',**k):p=s._strip_protocol(p);return File(s,p,mode,block_size=1<<20,cache_type='readahead',size=keys[p])
 def rows(k):
  c=duckdb.connect();c.execute('set threads=1');c.register_filesystem(Files());u='ov://'+k;groups={}
  for i,p,a,b in c.execute(f"select row_group_id,path_in_schema,stats_min_value,stats_max_value from parquet_metadata('{u}') where path_in_schema like 'bbox%'").fetchall():groups.setdefault(i,{})[re.sub(r'\W','',p.split('bbox')[1])]=(float(a),float(b))
  if not any(v['xmin'][0]<E_ and v['xmax'][1]>W and v['ymin'][0]<N_ and v['ymax'][1]>S_ for v in groups.values()):return []
  r=c.execute(f"select * from read_parquet('{u}',hive_partitioning=false) where bbox.xmin<{E_} and bbox.xmax>{W} and bbox.ymin<{N_} and bbox.ymax>{S_}")
  names=[d[0] for d in r.description];return [dict(zip(names,v)) for v in r.fetchall()]
 out=[]
 with cf.ThreadPoolExecutor(12) as ex:
  for found in ex.map(rows,keys):
   for r in found:
    g=r.pop('geometry');r.pop('bbox');g=shapely.from_wkt(g) if isinstance(g,str) else shapely.from_wkb(bytes(g));out.append({'type':'Feature','properties':r,'geometry':json.loads(shapely.to_geojson(g))})
 json.dump({'type':'FeatureCollection','features':out},open(f'tmp/park/{kind}.json','w'),default=str);print(kind,len(out))
for theme,kind in (('base','land'),('base','land_use'),('base','water'),('base','infrastructure'),('transportation','segment'),('buildings','building')):layer(theme,kind)
# canopy height, 1.19 m in Web Mercator (0.8 m on the ground), 2.8 km square
LON,LAT,HALF=11.2919095,47.8606705,1400;R=6378137;mx=math.radians(LON)*R;my=R*math.asinh(math.tan(math.radians(LAT)));k=1/math.cos(math.radians(LAT))
with rasterio.open('https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/120230020.tif') as d:
 w=from_bounds(mx-HALF*k,my-HALF*k,mx+HALF*k,my+HALF*k,d.transform).round_offsets().round_lengths();np.save('tmp/park/chm.npy',d.read(1,window=w));np.save('tmp/park/chm_t.npy',np.array(d.window_transform(w))[:6])
# colors, 10 m, and the land's heights
E,N,H=671421.47,5303357.49,1500;SCENE='https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/U/PU/2025/8/S2C_32UPU_20250813_0_L2A'
def band(b):
 with rasterio.open(f'{SCENE}/{b}.tif') as d:return d.read(1,window=from_bounds(E-H,N-H,E+H,N+H,d.transform))
np.save('tmp/park/near.npy',np.stack([band(b) for b in ('B04','B03','B02')],-1))
TILE='Copernicus_DSM_COG_10_N47_00_E011_00_DEM';urllib.request.urlretrieve(f'https://copernicus-dem-30m.s3.amazonaws.com/{TILE}/{TILE}.tif','tmp/park/dem.tif')
