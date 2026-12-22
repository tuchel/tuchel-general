"""1. Downloads the sources once into tmp/dem/: the Copernicus DEM GLO-30 tiles, cloud-free Sentinel-2 scenes (20 m, and
10 m around the house) and the Terrain Tiles (zoom 11) that hold the Austrian survey's summits. Both are AWS Open Data."""
import io,json,os,urllib.request
import concurrent.futures as cf
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',AWS_NO_SIGN_REQUEST='YES')
import numpy as np,rasterio
from PIL import Image
from rasterio.windows import from_bounds
B="https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/"
S=[
 "32/T/PT/2025/8/S2B_32TPT_20250808_0_L2A",
 "32/T/PT/2023/8/S2B_32TPT_20230819_0_L2A",
 "32/T/PT/2022/8/S2B_32TPT_20220824_0_L2A",
 "32/T/QT/2023/9/S2A_32TQT_20230910_0_L2A",
 "32/T/QT/2023/8/S2A_32TQT_20230821_0_L2A",
 "32/T/NT/2025/8/S2B_32TNT_20250808_1_L2A",
 "32/U/PU/2025/8/S2C_32UPU_20250813_0_L2A",
 "32/U/PU/2022/8/S2B_32UPU_20220804_0_L2A"
]
os.makedirs('tmp/dem',exist_ok=True);json.dump(S,open('tmp/dem/s2.json','w'))
def band(a):
 p,b=a;f=f"tmp/dem/{p.split('/')[-1]}_{b}.npy"
 if os.path.exists(f):return
 with rasterio.open(f"{B}{p}/{b}.tif") as d:
  np.save(f,d.read(1,out_shape=(5490,5490)));json.dump(list(d.transform)[:6],open(f[:-4]+".json","w"))
def dem(a):
 n,e=a;k=f"Copernicus_DSM_COG_10_N{n}_00_E{e:03d}_00_DEM";f=f"tmp/dem/{k}.tif"
 if not os.path.exists(f): urllib.request.urlretrieve(f"https://copernicus-dem-30m.s3.amazonaws.com/{k}/{k}.tif",f)
with cf.ThreadPoolExecutor(12) as ex:
 list(ex.map(dem,[(n,e) for n in (46,47,48) for e in (9,10,11,12,13)]));list(ex.map(band,[(p,b) for p in S for b in ("B02","B03","B04","SCL")]))
# 10 m around the house, 3 km square
E,N,HALF=671421.47,5303357.49,1500;near=[]
for b in ('B04','B03','B02'):
 with rasterio.open(f'{B}{S[6]}/{b}.tif') as d:near.append(d.read(1,window=from_bounds(E-HALF,N-HALF,E+HALF,N+HALF,d.transform)))
np.save('tmp/dem/near.npy',np.stack(near,-1))
