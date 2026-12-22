"""Reads Overture Maps layers (OpenStreetMap's among them) inside a box, a few row groups at a time from their public
bucket. Used by park-sources.py and 9-far-shore.py; needs duckdb, fsspec and shapely."""
import concurrent.futures as cf,datetime,json,re,urllib.request
import duckdb,shapely
from fsspec.spec import AbstractBufferedFile,AbstractFileSystem
BUCKET='https://overturemaps-us-west-2.s3.us-west-2.amazonaws.com/';RELEASE='2026-12-16.0'
def layer(theme,kind,box,folder):
 """Writes the features of one layer inside `box` (west, south, east, north) to `folder`/`kind`.json."""
 W,S_,E_,N_=box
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
 json.dump({'type':'FeatureCollection','features':out},open(f'{folder}/{kind}.json','w'),default=str);print(kind,len(out))
