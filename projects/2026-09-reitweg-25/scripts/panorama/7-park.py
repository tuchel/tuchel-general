"""7. Writes Bernrieder Park (park.ts): public/assets/alps/park.webp (ground picture), park-ground.webp (bare-ground heights
and what grows where) and lib/house-model/park.json (trees, paths, benches, jetty, buildings).

Sources, fetched by park-sources.py: Overture Maps 2026-12-16 (OpenStreetMap, ODbL) for the
park's outline, paths, benches, single trees and shore; Meta and WRI's canopy height map (CC BY 4.0) for where each crown stands and how
tall; Copernicus DEM GLO-30 for the land; Sentinel-2 for its colors."""
import json,math,base64,numpy as np
from PIL import Image
from scipy import ndimage as nd
from rasterio.warp import transform
import rasterio
from shapely.geometry import shape,box,Point
from shapely import transform as tf,contains_xy
E,N,GROUND=671421.47,5303357.49,626.3;g=math.radians(7);DX,DN=json.load(open('lib/house-model/neighbors.json'))['fit']['shift'];S='tmp/park/'
def model(c):
 e,n=transform('EPSG:4326','EPSG:32632',c[:,0].tolist(),c[:,1].tolist());e=np.array(e)-E;n=np.array(n)-N
 return np.stack([e*math.cos(g)-n*math.sin(g)+DX,-(e*math.sin(g)+n*math.cos(g))-DN],-1)
utm=lambda x,z:((x-DX)*np.cos(g)-(z+DN)*np.sin(g),-((z+DN)*np.cos(g)+(x-DX)*np.sin(g)))
load=lambda t:[(r['properties'],tf(shape(r['geometry']),lambda c:model(c[:,:2]))) for r in json.load(open(f'{S}{t}.json'))['features']]
# The box, on the country's own grid lines (open-country.ts: 181 posts over 2720 m), three fine posts to each.
P=2720/180;I0,I1,J0,J1=80,142,48,166;X0,X1,Z0,Z1=[-1360+P*k for k in(I0,I1,J0,J1)];SUB=3
park=[a for p,a in load('land_use') if p['class']=='park' and 'Bernrieder' in str(p['names'])][0]
assert X0<park.bounds[0] and X1>park.bounds[2] and Z0<park.bounds[1] and Z1>park.bounds[3],(X0,X1,Z0,Z1,park.bounds)
lake=[a for p,a in load('water') if p['class']=='lake'][0]
def grid(step):
 x,z=np.meshgrid(np.arange(X0+step/2,X1,step),np.arange(Z0+step/2,Z1,step));return x,z
def canopy(x,z):
 e,n=utm(x,z);t=np.load(S+'chm_t.npy');a=np.load(S+'chm.npy').astype('f4');c=np.linspace(-1500,1500,13);ce,cn=np.meshgrid(c,c)
 mx,my=transform('EPSG:32632','EPSG:3857',(ce.ravel()+E).tolist(),(cn.ravel()+N).tolist());B=lambda u,v:np.stack([np.ones_like(u),u,v,u*v,u*u,v*v],-1)
 kx,ky=(np.linalg.lstsq(B(ce.ravel()/1e3,cn.ravel()/1e3),np.array(m),rcond=None)[0] for m in(mx,my));px=B(e/1e3,n/1e3)
 return nd.map_coordinates(a,[(px@ky-t[5])/t[4]-.5,(px@kx-t[2])/t[0]-.5],order=1,mode='nearest')
# --- 1 m rasters
x,z=grid(1.);H=canopy(x,z);inside=contains_xy(park,x,z);wet=contains_xy(lake,x,z)
off=lambda m:nd.distance_transform_edt(m)
shore=off(~wet)-off(wet)  # m from the water's edge, + on land
# --- bare ground: the elevation model less the canopy it holds, blurred as it sees it
def dem(x,z):
 e,n=utm(x,z);lo,la=transform('EPSG:32632','EPSG:4326',(e.ravel()+E).tolist(),(n.ravel()+N).tolist())
 with rasterio.open(S+'dem.tif') as d:a=d.read(1);t=d.transform
 return nd.map_coordinates(a,[((np.array(la)-t.f)/t.e-.5).reshape(x.shape),((np.array(lo)-t.c)/t.a-.5).reshape(x.shape)],order=1)-GROUND
xs,zs=np.linspace(X0,X1,(I1-I0)*SUB+1),np.linspace(Z0,Z1,(J1-J0)*SUB+1);gx,gz=np.meshgrid(xs,zs)
at=lambda a,x,z:nd.map_coordinates(a,[z-Z0-.5,x-X0-.5],order=1,mode='nearest')
blur=nd.gaussian_filter(H,13);raw=dem(gx,gz);d_=at(shore,gx,gz)
# how much of the canopy the radar model holds, fitted at woodland edges inside the park
hp=lambda a:a-nd.gaussian_filter(a,9);m=contains_xy(park,gx,gz)&(d_>25);k=.85*float((hp(raw)*hp(at(blur,gx,gz)))[m].sum()/(hp(at(blur,gx,gz))**2)[m].sum());print('canopy held by the elevation model',round(k,2))
bare=nd.gaussian_filter(raw-k*at(blur,gx,gz),3.6)
LAKE=-42.2;land=np.maximum(bare,LAKE+.25+np.clip(d_,0,60)*.03)
land=np.where(d_>0,np.minimum(land,LAKE+.25+d_*.22),LAKE+.25+np.maximum(d_*.12,-3)) # a beach, and the lake's floor falling away
print('ground',land.min(),land.max())
# --- trees
soft=nd.gaussian_filter(H,1.5);peak=(soft==nd.maximum_filter(soft,9))&(soft>3.5)&(inside)&(shore>1)
trees=[(x[j,i],z[j,i],float(H[max(0,j-2):j+3,max(0,i-2):i+3].max())) for j,i in np.argwhere(peak)]
placed=np.zeros(H.shape,bool)
for a,b,_ in trees:placed[int(b-Z0),int(a-X0)]=True
rng=np.random.default_rng(25)
# In closed canopy the map runs crowns together: fill it at the spacing trees that tall keep.
free=off(~placed)
cand=np.argwhere((H>6)&inside&(shore>2));rng.shuffle(cand);cell={}
for a,b,_ in trees:cell.setdefault((int(a//8),int(b//8)),[]).append((a,b))
for j,i in cand:
 h=H[j,i]
 if free[j,i]<5.5:continue
 a,b=x[j,i],z[j,i];gap=5+.13*h;c=(int(a//8),int(b//8))
 if any((a-p)**2+(b-q)**2<gap*gap for u in(-1,0,1) for v in(-1,0,1) for p,q in cell.get((c[0]+u,c[1]+v),())):continue
 trees.append((a,b,float(h)));cell.setdefault(c,[]).append((a,b))
# paths keep clear
ways=[a for p,a in load('segment') if p['subtype']=='road' and a.intersects(box(X0,Z0,X1,Z1).intersection(park.buffer(25)))]
W=np.zeros(H.shape,bool)
from rasterio.features import rasterize
from rasterio.transform import Affine
T_=Affine(1,0,X0,0,1,Z0);way=rasterize([(w.buffer(1.3),1) for w in ways],H.shape,transform=T_).astype(bool);wayoff=off(~way)
trees=[t for t in trees if wayoff[int(t[1]-Z0),int(t[0]-X0)]>1.2]
single=[(a.x,a.y) for p,a in load('land') if p['class']=='tree' and park.contains(a)]
new=0
for a,b in single:
 if all((a-p)**2+(b-q)**2>64 for p,q,_ in trees):trees.append((a,b,6.5));new+=1
cover=nd.uniform_filter((H>4).astype('f4'),41);out=[]
for a,b,h in trees:
 j,i=int(b-Z0),int(a-X0);j=min(max(j,0),H.shape[0]-1);i=min(max(i,0),H.shape[1]-1);open_=cover[j,i]<.45
 # a crown's reach: how far the canopy runs around it, at most what an old oak spreads
 run=float(nd.distance_transform_edt(H[max(0,j-14):j+15,max(0,i-14):i+15]>.45*max(h,4))[min(j,14),min(i,14)])
 r=.8*min(run,12) if run and open_ else 2.4+.13*h
 # The map evens tall crowns down; the park's old oaks and beeches stand 20 to 30 m.
 tall=min(33,h*1.12+1);spruce=(not open_) and (math.sin(a*.047+1.3)+math.sin(b*.061+a*.02)+rng.random()*2.4>2.55)
 out.append((round(a*10),round(b*10),round(tall*10),round(max(r,.24*tall if open_ else 2.2)*10)|(4096 if spruce else 0)))
o=np.array(out,'<i2');print('trees',len(o),'open-standing',sum(1 for t in trees if cover[min(int(t[1]-Z0),H.shape[0]-1),min(int(t[0]-X0),H.shape[1]-1)]<.45),'young, from the map',new)
# --- ground picture: the satellite's broad tones, woodland floor under the crowns, worn margins by the paths
n=np.load(S+'near.npy').astype('f4')/1e4;px=.85;x2,z2=grid(px);e,no=utm(x2,z2)
sat=np.stack([nd.map_coordinates(nd.gaussian_filter(n[...,c],.7),[150-no/10-.5,150+e/10-.5],order=3,mode='nearest') for c in range(3)],-1).clip(.01,.4)
H2=at(H,x2,z2);tree=nd.gaussian_filter(np.clip(H2/7,0,1),1.6);lum=sat@[.3,.5,.2]
field=nd.gaussian_filter(np.where(H2<2,lum,0),9)/np.maximum(nd.gaussian_filter((H2<2).astype('f4'),9),.02)
vary=np.clip(field/.075,.7,1.45)[...,None]
noise=lambda s:(lambda a:a/a.std())(nd.gaussian_filter(rng.standard_normal(H2.shape).astype('f4'),s))
grass=np.array([.115,.158,.045])*vary*(1+.05*noise(1)+.07*noise(6)+.05*noise(22))[...,None]
grass*=1+np.clip(noise(16),-1,1)[...,None]*np.array([.10,.02,-.06])
floor=np.array([.062,.066,.026])*(1+.16*noise(1.2)+.12*noise(5))[...,None]
c=grass+(floor-grass)*(tree**1.3)[...,None]
w2=at(wayoff.astype('f4'),x2,z2);edge=np.clip(1-w2/2.2,0,1)[...,None];c+=(np.array([.17,.15,.10])-c)*edge*.75
s2=at(shore,x2,z2);bed=np.clip(-s2/6,0,1)[...,None];c+=(np.array([.05,.085,.075])-c)*bed
# Kept as a share of the lawn's own average color, which the ground's texture carries (park.ts, GAIN); the lawn's own where the garden's ground ends.
ease=np.clip((np.maximum(np.abs(x2),np.abs(z2))-165)/95,0,1)[...,None];ease=ease*ease*(3-2*ease)
c=c/np.array([.133,.281,.034])*np.array([1,1.25,.85]);c=(1+(c-1)*np.maximum(ease,(tree>.4)[...,None]*1.))/2.2
srgb=lambda v:np.where(v<=.0031308,v*12.92,1.055*v**(1/2.4)-.055)
Image.fromarray((srgb(c.clip(0,1))*255+.5).astype('u1')).save('public/assets/alps/park.webp',quality=80,method=6)
# --- heights (16 bits, cm above -60 m) and cover for the grass (1 m: 0 none, 255 open meadow)
q=((land+60)*100).round().astype('u2');Image.fromarray(np.stack([q>>8,q&255,q*0],-1).astype('u1')).save('public/assets/alps/park-ground.webp',lossless=True,method=6)
grow=(np.clip(1-nd.gaussian_filter(np.clip(H/5,0,1),1.2),.12,1)*(wayoff>.6)*(shore>4))[::2,::2];Image.fromarray((grow*255).astype('u1')).convert('RGB').save('public/assets/alps/park-cover.webp',lossless=True,method=6)
# --- lines and furniture
r1=lambda v:round(float(v),1);line=lambda a:[r1(v) for p in a.simplify(.25).coords for v in p[:2]]
def lines(a):return [line(b) for b in(a.geoms if hasattr(a,'geoms') else [a]) if b.geom_type=='LineString' and b.length>2]
paths=[]
for p,a in load('segment'):
 if p['subtype']!='road':continue
 # Reitweg whole, as it joins the lane past the house; of the rest, what the park holds
 c_=a if p['class']=='residential' and 'Reitweg' in str(p.get('names')) else a.intersection(park.buffer(12))
 if c_.is_empty:continue
 wide={'footway':2.4,'path':1.6,'track':2.8}.get(p['class'],3.6);paths+=[[wide,*l] for l in lines(c_)]
ring=[r1(v) for p in park.simplify(1).exterior.coords for v in p[:2]]
edge_=lake.boundary.intersection(park.buffer(14));from shapely.ops import linemerge
shoreline=[l for l in lines(linemerge(edge_) if hasattr(edge_,'geoms') else edge_)]
json.dump({'cover':[grow.shape[1],grow.shape[0]],'shore':shoreline,'grid':[I0,I1,J0,J1,SUB],'outline':ring,'trees':base64.b64encode(o.tobytes()).decode(),'paths':paths,
 'benches':[[r1(a.x),r1(a.y)] for p,a in load('infrastructure') if p['class']=='bench' and park.contains(a)],
 'piers':[l for p,a in load('infrastructure') if p['class']=='pier' and a.intersects(park.buffer(30)) for l in lines(a)],
 'buildings':[[r1(v) for q in a.simplify(.3).exterior.coords for v in q[:2]] for p,a in load('building') if a.geom_type=='Polygon' and park.contains(a.centroid)]},open('lib/house-model/park.json','w'),separators=(',',':'))
print('paths m',round(sum(a.intersection(park).length for a in ways)),'size',x2.shape,q.shape)
