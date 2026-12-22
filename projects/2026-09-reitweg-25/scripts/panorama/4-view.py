"""4. Looks out from 30 m above the house along 8192 bearings: what is seen at each picture point, how far off, its color and
slope, the skyline, and how high the land stands toward eight bearings (for the mountains' shadows)."""
import numpy as np,json
from scipy import ndimage as nd
from rasterio.warp import transform
import concurrent.futures as cf
E0,N1,W,H,G=550000,5345000,9800,6480,25
R=6371000;K=.13;rad=np.pi/180;LAT,LON=47.8606705,11.2919095;GROUND=626.3;REF=30.
COLS,ROWS=8192,256
uB=lambda c:np.where(c<6144,95+c*150/6144,245+(c-6144)*210/2048)   # bearing at column position (edges)
TOP=2.62
def ang(r): # angle in degrees at row position r from the top
 return np.where(r<=196,TOP-r*3.12/196,-.5-(r-196)*.025-((r-196)/60)**2*2.0)
Z=np.load('tmp/dem/g_dem2.npy',mmap_mode=None)
def bil(A,x,y):
 x=np.clip(x,0,W-1.01);y=np.clip(y,0,H-1.01);i=x.astype('i4');j=y.astype('i4');a=(x-i).astype('f4');b=(y-j).astype('f4')
 return (A[j,i]*(1-a)+A[j,i+1]*a)*(1-b)+(A[j+1,i]*(1-a)+A[j+1,i+1]*a)*b
D=[400.]
while D[-1]<125000:D.append(D[-1]+max(12,D[-1]*.0007))
D=np.array(D);drop=D*D*(1-K)/(2*R)
kn=np.concatenate([[0],np.geomspace(400,126000,40)])
def pos(b): # grid px coordinates along sight lines, b (n,) true bearings
 B=b[:,None]*rad;s=kn[None]/R;la=np.arcsin(np.sin(LAT*rad)*np.cos(s)+np.cos(LAT*rad)*np.sin(s)*np.cos(B));lo=LON*rad+np.arctan2(np.sin(B)*np.sin(s)*np.cos(LAT*rad),np.cos(s)-np.sin(LAT*rad)*np.sin(la))
 e,n=transform('EPSG:4326','EPSG:32632',(lo/rad).ravel().tolist(),(la/rad).ravel().tolist())
 return (np.array(e).reshape(B.shape[0],-1)-E0)/G-.5,(N1-np.array(n).reshape(B.shape[0],-1))/G-.5
row=ang(np.arange(ROWS)+.5)
def trace(cols,dr=0.):
 row=ang(np.arange(ROWS)+.5+dr)
 X,Y=pos(uB(cols));n=len(cols);x=np.empty((n,ROWS),'f4');y=x.copy();dd=np.full((n,ROWS),np.nan,'f4');sky=np.empty(n)
 for i in range(n):
  px=np.interp(D,kn,X[i]);py=np.interp(D,kn,Y[i]);inn=(px>1)&(px<W-2)&(py>1)&(py<H-2)
  a=(bil(Z,px,py)-GROUND-REF-drop)/D;a[~inn]=-9
  m=np.maximum.accumulate(a);t=np.tan(row*rad);k=np.searchsorted(m,t,'left');ok=k<len(D);k1=np.minimum(k,len(D)-1);k0=np.maximum(k1-1,0)
  f=np.clip((t-m[k0])/np.maximum(m[k1]-m[k0],1e-9),0,1);d=D[k0]+(D[k1]-D[k0])*f
  dd[i]=np.where(ok,d,np.nan);x[i]=np.interp(d,D,px);y[i]=np.interp(d,D,py);sky[i]=np.degrees(np.arctan(m[-1]))
 return x,y,dd,sky
if __name__=='__main__':
 # grid layers
 z=nd.gaussian_filter(Z,.7);gy,gx=np.gradient(z,G);del z            # gy: +south
 ne,nn=-gx,gy                                                    # normal ∝ (east,north,up=1)
 l=np.sqrt(1+ne*ne+nn*nn)
 az,el=157*rad,55*rad
 ndl=(ne*np.sin(az)*np.cos(el)+nn*np.cos(az)*np.cos(el)+np.sin(el))/l
 rgb=[np.load(f'tmp/dem/g_{b}.npy')/1e4 for b in ('B04','B03','B02')]
 fix=np.clip((np.sin(el)+.45)/(np.clip(ndl,0,1)+.45),.6,2.2)
 # seam: match rows above the 32UPU edge by band medians in the strip either side
 v=rgb[0]>0;print('valid',v.mean())
 step=[]
 for k in range(3):
  c=rgb[k];a=c[(5345000-5305000)//25:(5345000-5301000)//25,2200:6000];b=c[(5345000-5299000)//25:(5345000-5293000)//25,2200:6000]
  g=np.median(b[b>0])/np.median(a[a>0]);step.append(g)
 print('seam gain',step)
 edge=int((5345000-5300040)/25)
 for k in range(3): rgb[k][:edge]*=1+(step[k]-1);rgb[k]*=np.where(v,fix,1)
 fills=(.035,.055,.03)
 for k in range(3): rgb[k][~v]=fills[k]
 water=nd.binary_opening((np.hypot(ne,nn)<.004)&(rgb[0]<.05),np.ones((5,5))).astype('f4')
 G2=[*rgb,ne,nn,water]
 hor=np.zeros((COLS//2,ROWS//2,8),'f4')
 AZ=np.arange(75,286,30);DS=np.geomspace(90,16000,34)
 out=np.zeros((COLS,ROWS,6),'f4');dist=np.full((COLS,ROWS),np.nan,'f4');sky=np.zeros(COLS)
 def job(c):
  acc=0;w=0;S=0
  subs=((.1,-.2),(.3,.2),(.5,0),(.7,-.4),(.9,.4))
  for s,dr in subs:
   x,y,d,sk=trace(c+s,dr);S=S+sk/len(subs);v=np.stack([bil(g,x,y) for g in G2],-1);m=~np.isnan(d);acc=acc+np.where(m[...,None],v,0);w=w+m
   if s==.5: dist[c]=d
  h=c[::2];x,y,d,_=trace(h+1.);x,y=x[:,1::2],y[:,1::2];z0=bil(Z,x,y)
  for a,A in enumerate(AZ):
   g=(A-1.7)*rad;best=np.zeros_like(z0)
   for D1 in DS:
    X=np.clip((x+np.sin(g)*D1/G).astype('i4'),0,W-1);Y=np.clip((y-np.cos(g)*D1/G).astype('i4'),0,H-1);best=np.maximum(best,(Z[Y,X]-z0-D1*D1/(2*R))/D1)
   hor[h//2,:,a]=np.degrees(np.arctan(best))
  sky[c]=S;out[c]=acc/np.maximum(w,1)[...,None]
 with cf.ThreadPoolExecutor(4) as ex:list(ex.map(job,np.array_split(np.arange(COLS),256)))
 np.savez('tmp/dem/pano.npz',out=out,dist=dist,sky=sky,hor=hor);print(sky.max(),uB(sky.argmax()))
