"""3. Restores summits the 30 m model has cut off (the Birkkarspitze by 100 m), from the Austrian survey's heights."""
import numpy as np,io,urllib.request,concurrent.futures as cf
from PIL import Image
from rasterio.transform import Affine
from rasterio.warp import reproject,Resampling
from scipy import ndimage as nd
z=11;n=2**z;tx=lambda l:int((l+180)/360*n);ty=lambda a:int((1-np.arcsinh(np.tan(np.radians(a)))/np.pi)/2*n)
x0,x1,y0,y1=tx(10.0),tx(12.9),ty(47.75),ty(46.85)
def g(a):
 x,y=a;b=urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',timeout=30).read();v=np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype('f4');return a,v[...,0]*256+v[...,1]+v[...,2]/256-32768
M=np.zeros(((y1-y0+1)*256,(x1-x0+1)*256),'f4')
with cf.ThreadPoolExecutor(24) as ex:
 for (x,y),v in ex.map(g,[(x,y) for x in range(x0,x1+1) for y in range(y0,y1+1)]):M[(y-y0)*256:(y-y0+1)*256,(x-x0)*256:(x-x0+1)*256]=v
W=2*20037508.342789244;p=W/n/256;src=Affine(p,0,x0*256*p-W/2,0,-p,W/2-y0*256*p)
Z=np.load('tmp/dem/g_dem.npy');t=np.full(Z.shape,0,'f4')
reproject(M,t,src_transform=src,src_crs='EPSG:3857',dst_transform=Affine(25,0,550000,0,-25,5345000),dst_crs='EPSG:32632',resampling=Resampling.cubic,num_threads=4)
# Its own faults are needles, one of them 18,658 m high: left out, with what lies around them.
needle=nd.binary_dilation((t-nd.grey_opening(t,9)>450)|(t-Z>200),iterations=8)
d=t-Z;m=(t>0)&(Z>1200)&~needle;print(np.percentile(d[m],[1,5,50,95,99,99.9]))
# only where the 30 m model has cut a summit off: well above it over a whole patch
bad=nd.gaussian_filter(nd.binary_opening(m&(d>30),np.ones((3,3))).astype('f4'),1.5).clip(0,1);print('patched',(bad>.5).mean())
Z+=np.maximum(d,0)*np.where(m,np.minimum(1,bad*1.6),0);np.save('tmp/dem/g_dem2.npy',Z)
