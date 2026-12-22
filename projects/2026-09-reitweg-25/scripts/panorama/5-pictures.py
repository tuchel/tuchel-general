"""5. Writes the panorama: public/assets/alps/{color,slope,distance,shade}.webp and lib/house-model/panorama.json."""
import numpy as np,json,base64
from PIL import Image
from scipy import ndimage as nd
p=np.load('tmp/dem/pano.npz');o=p['out'].copy();d=p['dist'].copy();sky=p['sky'];hor=p['hor'].copy();C,Rw=8192,256
# The picture's own geometry, from step 4.
exec(open('scripts/panorama/4-view.py').read().split("Z=np.load")[0])
ok=~np.isnan(d)
idx=nd.distance_transform_edt(~ok,return_distances=False,return_indices=True,sampling=(3,1))
o=o[idx[0],idx[1]];d=d[idx[0],idx[1]]
h2=(slice(1,None,2),slice(1,None,2));k=ok[h2];ix=nd.distance_transform_edt(~k,return_distances=False,return_indices=True,sampling=(3,1));hor=hor[ix[0],ix[1]]
rgb=np.clip(o[...,:3],.004,1);ne,nn=o[...,3],o[...,4]
water=o[...,5]
# bluish cast left on faces the satellite saw in shade
l=rgb.mean(-1,keepdims=True);ex=np.clip(rgb[...,2:]/rgb[...,:1]-.95,0,2)*(1-water[...,None]);w=ex/(ex+.35);bright=np.clip((l-.06)/.1,0,1)*w;rgb=rgb*(1-bright)+l*np.array([1.05,1,.93])*bright
ga=lambda a:(np.clip(a,0,1)*255+.5).astype('u1')
img=lambda a:Image.fromarray(np.ascontiguousarray(a.transpose(1,0,2)))
enc=lambda n:n/(1+np.abs(n))*.5+.5
A='public/assets/alps/';import os;os.makedirs(A,exist_ok=True)
img(ga(np.sqrt(rgb/.8))).save(A+'color.webp',quality=86,method=6)
ld=np.log(d/400)/np.log(125000/400)
f=ga(np.stack([enc(ne),enc(nn),ld],-1))
Image.fromarray(np.concatenate([f[...,0].T,f[...,1].T,ga(water).T],0)).save(A+'slope.webp',quality=90,method=6)
Image.fromarray(f[...,2].T.copy()).save(A+'distance.webp',lossless=True,method=6,quality=100)
ch=np.clip(hor/60,0,1)
sh=np.concatenate([ch[...,i] for i in range(8)],1);Image.fromarray(ga(sh).T.copy()).save(A+'shade.webp',quality=80,method=6)
# mesh: 3072 columns over the south's 6144, 512 over the rest
pos_=np.concatenate([np.arange(0,6144,2),np.arange(6144,8192,4)]);MR=36
s=np.linspace(0,1,MR)**.8 # 0 skyline .. 1 bottom
row=ang(np.arange(Rw)+.5);bot=float(ang(np.array(256.)));sk=[];ds=np.zeros((len(pos_),MR),'u1')
lr=np.log(p['dist']/400)/np.log(125000/400)
for i,c in enumerate(pos_):
 top=sky[c-1:c+1].mean() if c else (sky[0]+sky[-1])/2;sk.append(round(top*1000))
 a=top+(bot-top)*s;v=lr[c];m=~np.isnan(v);x=np.interp(a[::-1],row[m][::-1],v[m][::-1])[::-1];ds[i]=ga(np.minimum.accumulate(x))
b=lambda a:base64.b64encode(a.tobytes()).decode()
json.dump({'columns':len(pos_),'rows':MR,'south':3072,'near':400,'far':125000,'height':30,'ground':626.3,'refraction':.13,'top':2.62,'bottom':round(bot,4),'skyline':b(np.array(sk,'<i2')),'distances':b(ds)},open('lib/house-model/panorama.json','w'))
