import gzip
from mathutils.bvhtree import BVHTree
from mathutils import noise as mn
DATA=os.path.expanduser('~/.config/blender/4.5/extensions/user_default/mpfb/data/targets'); rng=np.random.default_rng(11 if HIM else 5)
bone=lambda n,tail=False: np.array((rig.data.bones[n].tail_local if tail else rig.data.bones[n].head_local)[:])
srgb=lambda h: np.array([(lambda v: v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4)(int(h[i:i+2],16)/255) for i in (1,3,5)])
enc=lambda l: np.where(l<=.0031308,l*12.92,1.055*np.clip(l,1e-9,1)**(1/2.4)-.055)
dec=lambda e: np.where(e<=.04045,e/12.92,((e+.055)/1.055)**2.4)
sst=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
def image(name,lin):
    h,w,_=lin.shape; im=bpy.data.images.new(name,w,h); px=np.ones((h,w,4),np.float32); px[...,:3]=enc(np.clip(lin,0,1)); im.pixels.foreach_set(px.ravel()); im.pack(); return im
def pixels(im): w,h=im.size; a=np.empty(w*h*im.channels,np.float32); im.pixels.foreach_get(a); return a.reshape(h,w,-1)
def tex_of(o): return next(n.image for m in o.data.materials for n in m.node_tree.nodes if n.type=='TEX_IMAGE')
def mat(name,img=None,colour=None,rough=.8,metal=0.):
    m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; p=nt.nodes['Principled BSDF']; p.inputs['Roughness'].default_value=rough; p.inputs['Metallic'].default_value=metal
    if img is not None: t=nt.nodes.new('ShaderNodeTexImage'); t.image=img; nt.links.new(t.outputs['Color'],p.inputs['Base Color'])
    else: p.inputs['Base Color'].default_value=(*srgb(colour),1)
    return m
def dress(o,m): o.data.materials.clear(); o.data.materials.append(m)
def smoothnoise(h,w,s,seed=0,octaves=3):
    r=np.random.default_rng(seed); out=np.zeros((h,w))
    for o in range(octaves):
        n=max(2,int(s*2**o)); g=r.random((n,n)); g=np.pad(g,((0,1),(0,1)),mode='wrap'); y=np.linspace(0,n,h,endpoint=False); x=np.linspace(0,n,w,endpoint=False); a,b=y.astype(int),x.astype(int); fy=(y-a)[:,None]; fx=(x-b)[None]; fy=fy*fy*(3-2*fy); fx=fx*fx*(3-2*fx)
        out+=((g[a][:,b]*(1-fx)+g[a][:,b+1]*fx)*(1-fy)+(g[a+1][:,b]*(1-fx)+g[a+1][:,b+1]*fx)*fy)/2**o
    return out/1.75-.5
def cloth(colour,n=512,grain=.12,weave=.07,period=4,seed=1):
    y,x=np.mgrid[0:n,0:n]; return srgb(colour)*(1+grain*smoothnoise(n,n,12,seed))[...,None]*(1+weave*np.sin(x*2*np.pi/period)*np.sin(y*2*np.pi/period))[...,None]
# ---- weights from the skin
gname={g.index:g.name for g in body.vertex_groups}; BONES=set(rig.data.bones.keys())
bw=[{gname[g.group]:g.weight for g in v.groups if gname[g.group] in BONES and g.weight>1e-4} for v in body.data.vertices]
bkd=KDTree(len(full)); [bkd.insert(p,i) for i,p in enumerate(full)]; bkd.balance()
def skin_from(p,only=None,k=5):
    acc={}
    for co,i,d in bkd.find_n(p,k):
        w=1/max(d,1e-4)
        for n,v in bw[i].items():
            if only is None or only(n): acc[n]=acc.get(n,0)+v*w
    t=sum(acc.values()) or 1; r={n:v/t for n,v in acc.items() if v/t>.01}; return r or {'spine_02':1.}
def weigh(o,ws):
    o.vertex_groups.clear(); G={}
    for i,w in enumerate(ws):
        for n,v in w.items(): G.setdefault(n,[]).append((i,v))
    for n,l in G.items():
        g=o.vertex_groups.new(name=n)
        for i,v in l: g.add([i],float(v),'REPLACE')
def mk(name,verts,faces,m,uvs=None,ws=None,smooth=True):
    me_=bpy.data.meshes.new(name); me_.from_pydata([tuple(map(float,v)) for v in verts],[],[tuple(map(int,f)) for f in faces]); me_.update()
    if uvs is not None:
        uv=me_.uv_layers.new(name='UVMap'); vi=np.empty(len(me_.loops),int); me_.loops.foreach_get('vertex_index',vi); uv.data.foreach_set('uv',np.asarray(uvs,np.float32)[vi].ravel())
    me_.materials.append(m); o=bpy.data.objects.new(name,me_); bpy.context.scene.collection.objects.link(o)
    me_.polygons.foreach_set('use_smooth',[smooth]*len(me_.polygons)); weigh(o,ws if ws is not None else [skin_from(v) for v in verts]); return o
def tree(verts,polys): return BVHTree.FromPolygons([tuple(v) for v in verts],[tuple(p) for p in polys])
FP=[tuple(p.vertices) for p in body.data.polygons]
# ---- expression: a faint smile, eyes open; everything on the face follows the skin
def target(path):
    d=np.zeros((len(full),3))
    for l in gzip.open(f'{DATA}/{path}.target.gz','rt'):
        q=l.split()
        if len(q)==4 and not l.startswith('#') and int(q[0])<len(full): x,y,z=map(float,q[1:]); d[int(q[0])]=(x*.1*K0,-z*.1*K0,y*.1*K0)
    return d
U='expression/units/caucasian/'
FACE={'him':{U+'mouth-corner-puller':.42,U+'mouth-elevation':.05,'eyes/l-eye-height2-incr':.45,'eyes/r-eye-height2-incr':.45,'eyes/l-eye-height1-incr':.2,'eyes/r-eye-height1-incr':.2,'cheek/l-cheek-volume-incr':.15,'cheek/r-cheek-volume-incr':.15},
      'her':{U+'mouth-corner-puller':.42,'eyes/l-eye-height2-incr':.12,'eyes/r-eye-height2-incr':.12,'head/head-oval':.2,'cheek/l-cheek-volume-incr':.15,'cheek/r-cheek-volume-incr':.15,'neck/neck-scale-horiz-decr':.35}}[who]
delta=sum(target(k)*v for k,v in FACE.items()); base=full.copy(); full=full+delta
def follow(c):
    out=c.copy()
    for i,p in enumerate(c):
        s=0; a=np.zeros(3)
        for co,j,d in bkd.find_n(p,6): w=1/max(d,1e-4)**2; s+=w; a+=delta[j]*w
        out[i]=p+a/s
    return out
for n in list(old):
    if re_face:=any(k in n for k in ('high-poly','eyelashes','eyebrow','beard')): setco(old[n],follow(wc(old[n])))
setco(body,full); ftree=tree(full,FP)
# Smooth out what cloth would hide.
GI0={g.name:g.index for g in body.vertex_groups}; nip=[v.index for v in body.data.vertices if any(g.group in (GI0['nipple'],GI0['nippleTip']) for g in v.groups)]; ad=[[] for _ in full]
for e in body.data.edges: a,b_=e.vertices; ad[a].append(b_); ad[b_].append(a)
nip=set(nip)
for _ in range(2): nip|={j for i in nip for j in ad[i]}
for _ in range(150):
    for i in nip: full[i]=full[ad[i]].mean(0)
setco(body,full); ftree=tree(full,FP)
for o in old.values():                                       # the exporter splits vertices along seams: join them again
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts[:],dist=2e-5); bm.to_mesh(o.data); bm.free()
    if 'custom_normal' in o.data.attributes: o.data.attributes.remove(o.data.attributes['custom_normal'])
gone=lambda *ks:[bpy.data.objects.remove(old.pop(n)) for n in list(old) if any(k in n for k in ks)]
okd=KDTree(len(old['body'].data.vertices)); [okd.insert(p,i) for i,p in enumerate(wc(old['body']))]; okd.balance(); shown=np.array([okd.find(p)[2]<.0005 for p in base]); skin_img=tex_of(old['body']); gone('body','teeth','tongue')if False else None
bpy.data.objects.remove(old.pop('body')); gone('teeth_base','tongue01')
GI={g.name:g.index for g in body.vertex_groups}
group=lambda n: np.array([max([g.weight for g in v.groups if g.group==GI[n]] or [0]) for v in body.data.vertices])
scalp=group('scalp'); lips=group('lips')
# ---- eyes: eyeballs and upper lids get bones of their own, so they can look about and blink
eye=old['high-poly']; ec=wc(eye); C={s:ec[(ec[:,0]>0)==(s=='l')].mean(0) for s in 'lr'}
for s in 'lr': e=ec[(ec[:,0]>0)==(s=='l')]; C[s]=(e.min(0)+e.max(0))/2
clos={s:target(U+f'eye-{n}-closure') for s,n in (('l','left'),('r','right'))}
bpy.context.view_layer.objects.active=rig; bpy.ops.object.mode_set(mode='EDIT'); eb=rig.data.edit_bones
for s in 'lr':
    for n in (f'eye_{s}',f'lid_{s}'): b_=eb.new(n); b_.head=Vector(C[s]); b_.tail=Vector(C[s]+[0,-.03,0]); b_.parent=eb['head']; b_.use_deform=True
if not HIM:
    SK_Z=[1.0,.79,.56,.31]; SK_N=12
bpy.ops.object.mode_set(mode='OBJECT')
weigh(eye,[{f"eye_{'l' if p[0]>0 else 'r'}":1.} for p in ec])
lid={}
for s in 'lr':
    d=clos[s][:,2]; lo=d.min(); lid[s]=np.clip(d/lo,0,1)*(d<0); rad=np.linalg.norm(full[lid[s]>.95]-C[s],axis=1).mean(); print('LID',s,'drop',round(-lo*1000,1),'mm radius',round(rad*1000,1),'verts',int((lid[s]>.1).sum()))
for i in range(len(full)):
    for s in 'lr':
        w=lid[s][i]
        if w>.02: bw[i]={**{n:v*(1-w) for n,v in bw[i].items()},f'lid_{s}':w}
weigh(body,bw)
# ---- hair in strands: tapered ribbons, no cut-out texture
def strands(name,paths,m,root=.35):
    """paths: (points Nx3, normals Nx3, width, shade 0..1, weights or None)"""
    V_,F_,UV,W_=[],[],[],[]
    for P,N,wd,sh,w in paths:
        P=np.asarray(P); N=np.asarray(N); n=len(P); T=np.gradient(P,axis=0); S=np.cross(T,N); S/=np.linalg.norm(S,axis=1)[:,None]+1e-12; b0_=len(V_)
        for i in range(n):
            t=i/(n-1); h=wd/2*min(1,root+t*3.2)*(1-.88*max(0,(t-.45)/.55)**1.5); V_+=[P[i]-S[i]*h,P[i]+S[i]*h]; UV+=[(sh,t),(min(sh+.04,1),t)]; W_+=[w[i] if isinstance(w,list) else w]*2
            if i: F_.append((b0_+2*i-2,b0_+2*i-1,b0_+2*i+1,b0_+2*i))
    return mk(name,V_,F_,m,UV,[x or skin_from(v) for x,v in zip(W_,V_)])
SLEEK=0. if HIM else .7       # near-black hair reflects its own color, not a gray film of sky
def hairmat(name,dark,light,rough):
    y,x=np.mgrid[0:64,0:128]; t=np.clip(.12+.75*(x/127)**1.6+.18*(y/63)-.1*(1-y/63)+.1*np.sin(x*1.7),0,1)[...,None]; return mat(name,image(name,srgb(dark)*(1-t)+srgb(light)*t),rough=rough,metal=SLEEK)
def snap(p): l,n,i,d=ftree.find_nearest(tuple(p)); n=np.array(n); return np.array(l),n
browc={'him':('#2a1c13','#6d4c34'),'her':('#120d0a','#3a2b21')}[who]; HAIR=hairmat('hair',*browc,.62)
brow=next(n for n in old if 'eyebrow' in n); bc=wc(old[brow]); gone('eyebrow'); paths=[]
for s in (1,-1):
    e=bc[np.sign(bc[:,0])==s]; ax=np.abs(e[:,0]); x0,x1=ax.min(),ax.max(); bins=np.linspace(x0,x1,9); mid=[]; 
    for a,b_ in zip(bins,bins[1:]): q=e[(ax>=a-1e-3)&(ax<=b_+1e-3)]; mid.append((q[:,2].min()+q[:,2].max())/2)
    xs=(bins[1:]+bins[:-1])/2; L=x1-x0
    for _ in range(210 if HIM else 240):
        t=rng.random()**.9; x=x0+L*(.1+.82*t); hw=(.0036 if HIM else .003)*(1-.6*max(0,(t-.35)/.65))*min(1,.55+t*2); z=np.interp(x,xs,mid)+rng.normal(0,.45)*hw
        p,n=snap((s*x,e[:,1].min()-.005,z)); up=.5*(1-t)**1.5-.12-(z-np.interp(x,xs,mid))/hw*.35; d=np.array([s*1.,0,up+rng.normal(0,.1)]); d-=n*d.dot(n); d/=np.linalg.norm(d); ln=(.0085 if HIM else .0072)*(.7+.5*rng.random())
        P=[];N=[]
        for k in range(4): q,nn=snap(p+d*ln*k/3); P.append(q+nn*(.0004+.0009*math.sin(k/3*2.2))); N.append(nn)
        paths.append((P,N,.00055,rng.random()*.8,{'head':1.}))
strands('brows',paths,HAIR)
# ---- skin texture: warmer, with lips, blush and a soft shade round the eyes; the head gets the atlas at full size
exec(open('skin.py').read())
exec(open('him.py' if HIM else 'her.py').read())
exec(open('finish.py').read())
