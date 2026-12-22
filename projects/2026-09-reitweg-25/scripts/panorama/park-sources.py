"""Fetches Bernrieder Park's sources into tmp/park/ for 7-park.py: Overture Maps layers around Bernried (read a few row
groups at a time from their public bucket), Meta and WRI's canopy height map, the Copernicus tile and one Sentinel-2 scene. Needs duckdb,
fsspec, shapely, rasterio and numpy; about two minutes."""
import math,os,urllib.request
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',AWS_NO_SIGN_REQUEST='YES')
import numpy as np,rasterio
from overture import layer
from rasterio.windows import from_bounds
os.makedirs('tmp/park',exist_ok=True)
for theme,kind in (('base','land'),('base','land_use'),('base','water'),('base','infrastructure'),('transportation','segment'),('buildings','building')):layer(theme,kind,(11.275,47.840,11.325,47.880),'tmp/park')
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
