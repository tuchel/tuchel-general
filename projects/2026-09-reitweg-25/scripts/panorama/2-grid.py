"""2. Puts heights and ground colors on one grid: UTM zone 32N, 25 m, clouds masked and filled from the next scene."""
import json,glob,numpy as np,rasterio
from rasterio.warp import reproject,Resampling
from rasterio.transform import Affine
from scipy import ndimage as nd
import concurrent.futures as cf
E0,N1,W,H,G=550000,5345000,9800,6480,25
T=Affine(G,0,E0,0,-G,N1);CRS='EPSG:32632'
def dem():
 out=np.zeros((H,W),'f4')
 for f in glob.glob('tmp/dem/Copernicus*.tif'):
  t=np.full((H,W),-9999,'f4')
  with rasterio.open(f) as d: reproject(d.read(1),t,src_transform=d.transform,src_crs=d.crs,dst_transform=T,dst_crs=CRS,resampling=Resampling.bilinear,dst_nodata=-9999,src_nodata=None,num_threads=2)
  m=t>-1000;out[m]=t[m]
 np.save('tmp/dem/g_dem.npy',out);print('dem',out.max())
S=json.load(open('tmp/dem/s2.json'))
def rgb(b):
 out=np.zeros((H,W),'f4')
 for p in [S[0],S[5],S[6],S[3],S[1],S[4],S[7]]:
  if (out>0).mean()>.999:break
  n='tmp/dem/'+p.split('/')[-1];a=np.load(f'{n}_{b}.npy').astype('f4');c=np.load(f'{n}_SCL.npy');tr=json.load(open(f'{n}_{b}.json'))
  bad=nd.uniform_filter(np.isin(c,(1,8,9,10)).astype('f4'),9)>.12
  a[bad]=0
  t=np.zeros((H,W),'f4');reproject(a,t,src_transform=Affine(20,0,tr[2],0,-20,tr[5]),src_crs=CRS,dst_transform=T,dst_crs=CRS,resampling=Resampling.bilinear,src_nodata=0,dst_nodata=0,num_threads=2);m=(out==0)&(t>0);out[m]=t[m]
 np.save(f'tmp/dem/g_{b}.npy',out);print(b,(out==0).mean(),np.nanpercentile(out,[5,50,95]))
if __name__=='__main__':
 # The colors first: worker processes started after GDAL's own threads can hang.

 with cf.ProcessPoolExecutor(2) as ex:list(ex.map(rgb,['B02','B03','B04']))
 dem()
