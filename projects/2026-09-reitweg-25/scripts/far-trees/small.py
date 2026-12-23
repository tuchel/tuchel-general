"""Half-size copies of far-trees.webp and park.webp for the park on phones (park.ts, PARK_LIGHT). Run after either is made again
(bake.mjs, scripts/panorama/7-park.py), from the project's folder."""
import numpy as np
from PIL import Image
A='public/assets/alps/'
# A tree's light and facing count only where the tree is, so that nothing from outside its outline mixes in.
s=np.asarray(Image.open(A+'far-trees.webp').convert('RGBA')).astype('f4');h,w,_=s.shape;a=s[...,3:]/255+1e-3
half=lambda v:v.reshape(h//2,2,w//2,2,-1).mean((1,3))
Image.fromarray((np.concatenate([half(s[...,:3]*a)/half(a),half(s[...,3:])],-1)+.5).clip(0,255).astype('u1')).save(A+'far-trees-small.webp',quality=82,alpha_quality=90,exact=True,method=6)
p=Image.open(A+'park.webp').convert('RGB');p.resize((p.width//2,p.height//2),Image.LANCZOS).save(A+'park-small.webp',quality=82,method=6)
