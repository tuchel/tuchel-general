"""8. Writes the land and lake 1.4 to 6 km round the house for views from low on the shore (far-banks.ts):
public/assets/alps/banks.webp, the ground's colors, and banks-heights.webp. Reads tmp/park/dem.tif (park-sources.py)."""
import json,os
os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',AWS_NO_SIGN_REQUEST='YES')
import numpy as np,rasterio
from PIL import Image
from rasterio.warp import transform
from rasterio.windows import from_bounds
from scipy import ndimage as nd
E,N,GROUND,HALF,POSTS,SIZE=671421.47,5303357.49,626.3,6000,201,512;g=np.radians(8.7-1.70)
DX,DN=json.load(open('lib/house-model/neighbors.json'))['fit']['shift'];utm=lambda x,z:(E+(x-DX)*np.cos(g)-(z+DN)*np.sin(g),N-((z+DN)*np.cos(g)+(x-DX)*np.sin(g)))
t=np.linspace(-HALF,HALF,POSTS);e,n=utm(*np.meshgrid(t,t))
with rasterio.open('tmp/park/dem.tif') as d:
 lon,lat=transform('EPSG:32632',d.crs,e.ravel(),n.ravel());a=~d.transform;c,r=a*(np.array(lon),np.array(lat));h=nd.map_coordinates(d.read(1),[r-.5,c-.5],order=1,mode='nearest').reshape(e.shape)-GROUND
h=np.where(h<-41.2,-45,h);print('heights',h.min(),h.max())
Image.fromarray(((h+45)/.7).clip(0,255).round().astype('u1')).save('public/assets/alps/banks-heights.webp',lossless=True,method=6)
SCENE='https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/32/U/PU/2025/8/S2C_32UPU_20250813_0_L2A';R=HALF*1.2
def band(b):
 with rasterio.open(f'{SCENE}/{b}.tif') as d:w=from_bounds(E-R,N-R,E+R,N+R,d.transform);return d.read(1,window=w,out_shape=(720,720),boundless=True).astype('f4')
bands=[band(b) for b in('B04','B03','B02')];t=(np.arange(SIZE)+.5)/SIZE*2*HALF-HALF;e,n=utm(*np.meshgrid(t,t))
c=np.stack([nd.map_coordinates(b,[(N+R-n)/20-.5,(e-E+R)/20-.5],order=1,mode='nearest') for b in bands],-1);c=(c/1e4).clip(.004,.5)*np.array([.86,1.,.95])
print('mean color',c.mean((0,1)))
s=np.where(c<=.0031308,c*12.92,1.055*c**(1/2.4)-.055);Image.fromarray((s*255+.5).astype('u1')).save('public/assets/alps/banks.webp',quality=80,method=6)
