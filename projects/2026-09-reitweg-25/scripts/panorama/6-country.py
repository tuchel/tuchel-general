"""6. Writes the country around the garden: public/assets/alps/{country,heights}.webp and lib/house-model/country-woods.json."""
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import json
near=np.load('tmp/dem/near.npy').astype('f4')/1e4 # 10 m, centred on the house, UTM
Z=np.load('tmp/dem/g_dem.npy',mmap_mode='r');E,N=671421.47,5303357.49;GROUND=626.3
HALF=1360;g=np.radians(8.7-1.70)
# model x and z to meters east and north of the house's address point: the turn and shift that seat the surveyed neighbors (neighbors.json)
DX,DN=json.load(open('lib/house-model/neighbors.json'))['fit']['shift'];utm=lambda x,z:((x-DX)*np.cos(g)-(z+DN)*np.sin(g),-((z+DN)*np.cos(g)+(x-DX)*np.sin(g)))
def world(n):
 t=(np.arange(n)+.5)/n*2*HALF-HALF;x,z=np.meshgrid(t,t);return x,z,*utm(x,z)
# picture
n=1536;x,z,e,no=world(n)
c=np.stack([nd.map_coordinates(near[...,k],[150-no/10-.5,150+e/10-.5],order=3,mode='nearest') for k in range(3)],-1).clip(.004,.6)
c*=np.array([.86,1.0,.95]) # as the wider land's
# fields turn to the garden's own meadow green toward it
L0=c@[.3,.5,.2];field=np.clip((c[...,1]/c[...,2]-1.12)/.2,0,1)*np.clip((L0-.034)/.018,0,1)*np.clip((.14-L0)/.04,0,1)*np.clip((c[...,1]/c[...,0]-.8)/.15,0,1)
field*=nd.gaussian_filter((nd.map_coordinates(np.array(Z[1200:2200,4300:5400]),[(5345000-(N+no))/25-.5-1200,(E+e-550000)/25-.5-4300],order=1)-GROUND>-41.2).astype('f4'),3)
near_=np.maximum(abs(x),abs(z));turn=field*(.8-.5*np.clip((near_-200)/700,0,1))
c=c*(1-turn[...,None])+(L0/.07)[...,None]*np.array([.098,.150,.034])*turn[...,None]
rng=np.random.default_rng(4)
lum=c@[.3,.5,.2];green=c[...,1]-c[...,0]
wood=np.clip((.052-lum)/.018,0,1)*(c[...,2]<c[...,1])
hh=nd.map_coordinates(np.array(Z[1200:2200,4300:5400]),[(5345000-(N+no))/25-.5-1200,(E+e-550000)/25-.5-4300],order=1)-GROUND
land=nd.gaussian_filter((hh>-41.2).astype('f4'),3);wood*=land
# crowns: a jittered lattice of 8 m domes lit from their tops; fields: faint mowing and tufts
s=2*HALF/n;cell=8/s;gy,gx=np.mgrid[0:n,0:n]/cell;best=np.full((n,n),9.,'f4');m=int(n/cell)+3;jx,jy,jr=rng.random((3,m,m))
for a in(-1,0,1):
 for b in(-1,0,1):
  I=(gx.astype(int)+a)%m;J=(gy.astype(int)+b)%m;d=np.hypot(gx-(gx.astype(int)+a+jx[J,I]),gy-(gy.astype(int)+b+jy[J,I]))/(.75+.5*jr[J,I]);best=np.minimum(best,d)
crown=1.35-.95*np.clip(best,0,1)**1.5
soft=nd.gaussian_filter(rng.standard_normal((n,n)).astype('f4'),1.2);soft/=soft.std();patch=nd.gaussian_filter(rng.standard_normal((n,n)).astype('f4'),7);patch/=patch.std()
f=wood*crown+(1-wood)*(1+land*(.05*soft+.05*patch));c*=(f*(1+turn*(1-wood)*(.95-.8*np.clip((near_-200)/900,0,1))))[...,None] # and as bright as the meadow beside it
srgb=lambda v:np.where(v<=.0031308,v*12.92,1.055*v**(1/2.4)-.055)
Image.fromarray((srgb(c.clip(0,1))*255+.5).astype('u1')).save('public/assets/alps/country.webp',quality=84,method=6)
# heights: 181 x 181 posts, 0.4 m steps from -45 m
k=181;t=np.linspace(-HALF,HALF,k);x,z=np.meshgrid(t,t);e,no=utm(x,z)
h=nd.map_coordinates(np.array(Z[1200:2200,4300:5400]),[(5345000-(N+no))/25-.5-1200,(E+e-550000)/25-.5-4300],order=1)-GROUND
h=np.where(h<-41.2,-45,h)
W=nd.map_coordinates(nd.uniform_filter(wood,9),[(z+HALF)/s-.5,(x+HALF)/s-.5],order=1,mode='nearest')
H8=((h+45)/.4).clip(0,255).astype('u1');Image.fromarray(np.stack([H8,(W*255).astype('u1'),H8*0],-1)).save('public/assets/alps/heights.webp',lossless=True,method=6)
print((W>.5).mean());print(h.min(),h.max())
# the woods' nearer trees, one about every 9 m: x, z and the elevation model's height there (dm), and 1 within a wood, 0 in a row or at the edge of a field
import base64
deep=nd.uniform_filter(wood,25);rng=np.random.default_rng(11);T_=[];houses=[(min(f[::2])-9,max(f[::2])+9,min(f[1::2])-9,max(f[1::2])+9) for f in(b['footprint'] for b in json.load(open('lib/house-model/neighbors.json'))['buildings'])]
for zz in np.arange(-350,350,9.):
 for xx in np.arange(-350,350,9.):
  a,b=xx+rng.random()*7,zz+rng.random()*7
  if not 120<np.hypot(a,b)<350 or any(l<a<r and t<b<u for l,r,t,u in houses):continue
  if nd.map_coordinates(wood,[[(b+HALF)/s-.5],[(a+HALF)/s-.5]],order=1)[0]<.55:continue
  hh_=nd.map_coordinates(h,[[(b+HALF)/(2*HALF)*(k-1)],[(a+HALF)/(2*HALF)*(k-1)]],order=1)[0];T_+=[round(a*10),round(b*10),round(hh_*10),int(deep[int((b+HALF)/s),int((a+HALF)/s)]>.5)]
json.dump({'trees':base64.b64encode(np.array(T_,'<i2').tobytes()).decode()},open('lib/house-model/country-woods.json','w'));print('trees',len(T_)//4)
