WAIST,HEM=1.045,.30; S=bone('upperarm_l'); E_=bone('lowerarm_l')
def shell(name,f,offset,relax,m,uvscale=6.,cuts=1,stay=None):
    """A garment cut from the skin where f<0: the edge follows f=0, the inside is relaxed and held `offset` off the skin."""
    val=f(full); fs=[p for p in FP if (val[list(p)]<.0).any()]; ids=sorted({i for p in fs for i in p}); mp={i:j for j,i in enumerate(ids)}
    bm=bmesh.new(); vs=[bm.verts.new(full[i]) for i in ids]; [bm.faces.new([vs[mp[i]] for i in p]) for p in fs]
    bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=cuts,use_grid_fill=True,smooth=.4); bm.verts.index_update(); fv=dict(zip(bm.verts,f(np.array([v.co[:] for v in bm.verts])))); new=set()
    for e in list(bm.edges):                                 # split every edge the outline crosses, then every face between two splits
        a_,b_=e.verts; x,y=fv[a_],fv[b_]
        if x*y<0:
            t=x/(x-y)
            if t<.12: fv[a_]=0; new.add(a_); continue
            if t>.88: fv[b_]=0; new.add(b_); continue
            _,v=bmesh.utils.edge_split(e,a_,t); fv[v]=0; new.add(v)
    for g in list(bm.faces):
        z_=[v for v in g.verts if fv[v]==0]
        if len(z_)==2 and not any(z_[1] in e.verts for e in z_[0].link_edges) and any(fv[v]<0 for v in g.verts) and any(fv[v]>0 for v in g.verts): bmesh.utils.face_split(g,z_[0],z_[1])
    bmesh.ops.delete(bm,geom=[g for g in bm.faces if any(fv[v]>0 for v in g.verts)],context='FACES'); bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bm.verts.ensure_lookup_table(); bm.verts.index_update()
    seen=set(); comps=[]
    for v0 in bm.verts:                                      # the one connected piece
        if v0 in seen: continue
        st=[v0]; seen.add(v0); c=[]
        while st:
            v=st.pop(); c.append(v)
            for e in v.link_edges:
                w=e.other_vert(v)
                if w not in seen: seen.add(w); st.append(w)
        comps.append(c)
    big=max(comps,key=len); bmesh.ops.delete(bm,geom=[v for c in comps if c is not big for v in c],context='VERTS'); bm.verts.ensure_lookup_table(); bm.verts.index_update()
    co=np.array([v.co[:] for v in bm.verts]); edge=np.array([v.is_boundary for v in bm.verts]); nb=[[e.other_vert(v).index for e in v.link_edges] for v in bm.verts]; enb=[[e.other_vert(v).index for e in v.link_edges if e.is_boundary] for v in bm.verts]; ei=np.flatnonzero(edge); ii=np.flatnonzero(~edge)
    inflate=np.array([ftree.find_nearest(tuple(p))[1][:] for p in co])*(offset*.45); co=co+inflate; hold=offset*.55
    for it in range(max(relax,6)):
        new=co.copy()
        for i in ei:
            if len(enb[i])==2: new[i]=co[i]*.5+co[enb[i]].mean(0)*.5
        if it<relax:
            for i in ii: new[i]=co[i]*.35+co[nb[i]].mean(0)*.65
        co=new
    for i in range(len(co)):                                   # off the skin, never through it
        l,n,_,d=ftree.find_nearest(tuple(co[i])); sd=(Vector(co[i])-l).dot(n)
        dp=float(sst(-.012,-.035,f(co[i:i+1])[0])) if relax>10 else 0
        if sd<hold*(1-dp)-.003*dp: co[i]=co[i]+np.array(n)*(hold*(1-dp)-.003*dp-sd)
    for v,p in zip(bm.verts,co): v.co=p
    bm.normal_update(); loops=[]; seen=set()
    for e0 in [e for e in bm.edges if e.is_boundary]:
        if e0 in seen: continue
        seen.add(e0); L=[e0.verts[0],e0.verts[1]]
        while True:
            nx=[e for e in L[-1].link_edges if e.is_boundary and e not in seen]
            if not nx: break
            seen.add(nx[0]); L.append(nx[0].other_vert(L[-1]))
        loops.append(np.array([v.co[:] for v in L])); 
    faces=[[v.index for v in g.verts] for g in bm.faces]; bm.free()
    phi=np.arctan2(co[:,0],-(co[:,1]+.03)); uvs=np.stack([phi*.16*uvscale,co[:,2]*uvscale],1)
    o=mk(name,co,faces,m,uvs); 
    print('SHELL',name,len(co),'edges',[len(l) for l in loops]); return o,co,faces,loops
def closed(L,step):
    L=np.vstack([L,L[:1]]) if np.linalg.norm(L[0]-L[-1])>1e-6 else L; s=np.r_[0,np.cumsum(np.linalg.norm(np.diff(L,axis=0),axis=1))]; n=max(8,int(s[-1]/step)); t=np.linspace(0,s[-1],n,endpoint=False); P=np.stack([np.interp(t,s,L[:,a]) for a in range(3)],1)
    for _ in range(3): P=(np.roll(P,1,0)+2*P+np.roll(P,-1,0))/4
    return P,s[-1]
def ring_tube(name,P,r,m,sides=6,wave=None,n_tree=None,lift=0.,close=True):
    n=len(P); V_=[];F_=[];UV=[]; T=(np.roll(P,-1,0)-np.roll(P,1,0)) if close else np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1)[:,None]
    for i in range(n):
        nn=np.array(ftree.find_nearest(tuple(P[i]))[1]); nn-=T[i]*nn.dot(T[i]); nn/=np.linalg.norm(nn); b_=np.cross(T[i],nn)
        for k in range(sides): a=2*math.pi*k/sides; V_.append(P[i]+nn*lift+nn*math.cos(a)*r+b_*math.sin(a)*r); UV.append((i*.05,k/sides))
    for i in range(n if close else n-1):
        for k in range(sides): a,b_=i*sides+k,i*sides+(k+1)%sides; j=((i+1)%n)*sides; F_.append((a,b_,j+(k+1)%sides,j+k))
    return mk(name,V_,F_,m,UV)
def ruffle(name,P,width,m,down,waves,amp,lift,fade=None):
    """A gathered trim along a closed line, standing off it by `width` in the direction down(p,n,t)."""
    n=len(P); T=np.roll(P,-1,0)-np.roll(P,1,0); T/=np.linalg.norm(T,axis=1)[:,None]; V_=[];F_=[];UV=[];R=5
    for i in range(n):
        nn=np.array(ftree.find_nearest(tuple(P[i]))[1]); d=down(P[i],nn,T[i])*(fade(P[i]) if fade else 1); w=math.sin(2*math.pi*waves*i/n)+.35*math.sin(2*math.pi*waves*1.7*i/n+1)
        for k in range(R): t=k/(R-1); V_.append(P[i]+d*width*(t-.25)+nn*(lift+amp*w*t+.002*math.sin(t*3))*(fade(P[i]) if fade else 1)); UV.append((i/n*10,t))
    for i in range(n):
        j=(i+1)%n
        for k in range(R-1): F_.append((i*R+k,i*R+k+1,j*R+k+1,j*R+k))
    return mk(name,V_,F_,m,UV)
soft=lambda x,k=.02: k*np.log1p(np.exp(np.clip(x/k,-40,40)))
def neck(p,zf,zb,A,w): 
    z0=zb+(zf-zb)*sst(.0,-.05,p[:,1]); return (p[:,2]-z0-A*np.minimum(np.abs(p[:,0])/w,3)**5)*.6
f_bod=lambda p: np.maximum(np.maximum(neck(p,1.222,1.265,.06,.080),np.abs(p[:,0])-.120-1.6*soft(1.235-p[:,2])),1.03-p[:,2])
AX=(E_-S)/np.linalg.norm(E_-S)
along=lambda p: (np.abs(p[:,0])-S[0])*AX[0]+(p[:,1]-S[1])*AX[1]+(p[:,2]-S[2])*AX[2]
f_blo=lambda p: np.maximum(np.maximum(neck(p,1.268,1.318,.045,.100),np.minimum(along(p)-.05,np.abs(p[:,0])-.15)),1.10-p[:,2])
silver=mat('silver',colour='#c9c6be',rough=.28,metal=1.)
white=mat('blouse',image('blouse',cloth('#ece7dc',256,.05,.05,4)),rough=.85); velvet=mat('bodice',image('bodice',cloth('#17402d',256,.22,.03,3)),rough=.72); trim=mat('trim',colour='#c58c96',rough=.55)
blouse,bc_,bf_,bl_=shell('blouse',f_blo,.004,3,white)
bodice,dc_,df_,dl_=shell('bodice',f_bod,.0085,26,velvet)
btree=tree(dc_,df_)
bm=bmesh.new(); bm.from_mesh(blouse.data); fb=f_bod(np.array([v.co[:] for v in bm.verts])); bm.verts.ensure_lookup_table(); bm.normal_update()
for v,d in [(v,v.normal*(-.007*min(1,max(0,-fb[v.index]-.002)/.008))) for v in bm.verts]: v.co+=d       # tucked under the bodice
bmesh.ops.delete(bm,geom=[v for v in bm.verts if fb[v.index]<-.020],context='VERTS'); bm.to_mesh(blouse.data); bm.free()   # only what the bodice leaves showing
# Blouse: gathered neckline
top=lambda L: L[:,2].mean()
nl=max([l for l in bl_ if np.abs(l[:,0].mean())<.03],key=top); P,Ln=closed(nl,.0035); ruffle('blouse-frill',P,.016,white,lambda p,n,t:(lambda d:d/np.linalg.norm(d))(np.array([0,0,1.])-n*n[2]) if True else 0,62,.0022,.0045,lambda p: float(sst(.080,.062,abs(p[0]))))
# Puff sleeves: gathered into the shoulder, full, closed by a band and a frill above the elbow
for s,sg in (('l',1),('r',-1)):
    A=S*[sg,1,1]; B=E_*[sg,1,1]; ax=B-A; L=np.linalg.norm(ax); ax/=L; u=np.cross(ax,[0,1,0]); u/=np.linalg.norm(u); v=np.cross(ax,u); NT,NA=30,112; V_=[];F_=[];UV=[]; ts=np.r_[np.linspace(-.12,.50,NT-6),np.linspace(.515,.60,6)]; ph=rng.random(3)*6
    rad=np.zeros((NT,NA))
    for i,t in enumerate(ts):
        o=A+ax*L*t
        for k in range(NA):
            a=2*math.pi*k/NA; d=u*math.cos(a)+v*math.sin(a); h=ftree.ray_cast(tuple(o+d*.13),tuple(-d),.13); rad[i,k]=.13-h[3] if h[0] is not None else .05
        rad[i]=np.minimum(rad[i],.060)
    for k in range(NA):                                      # toward the shoulder the sleeve tucks in under the blouse
        r3=rad[ts>.2][:4,k].mean(); rad[ts<.2,k]=np.minimum(rad[ts<.2,k],r3)*.5+r3*.5
    for _ in range(4): rad=(rad+np.roll(rad,1,1)+np.roll(rad,-1,1))/3
    for i,t in enumerate(ts):
        q=np.clip((t+.12)/.62,0,1); puff=.034*math.sin(math.pi*min(1,q*1.02))**.6*(1 if t<.5 else 0)*(.75+.35*q); 
        if .47<=t<=.53: puff=.0035
        if t>.53: puff=.004+.010*((t-.53)/.07)
        o=A+ax*L*t
        for k in range(NA):
            a=2*math.pi*k/NA; g=math.sin(17*a+ph[0]+.8*math.sin(2*a))*.55+math.sin(29*a+ph[1])*.3+math.sin(41*a+ph[2])*.15; edge_=math.exp(-((q-.03)/.2)**2)+math.exp(-((q-.97)/.16)**2); amp=.0045*min(1,edge_+.25) if t<.5 else (.001 if t<.53 else .0045*(t-.53)/.07); up_=.010*max(0,-(u[2]*math.cos(a)+v[2]*math.sin(a))*-1)*math.sin(math.pi*q)
            r=rad[i,k]+.004+puff+amp*g+up_; sag=np.array([0,0,-.012])*math.sin(math.pi*q)*(t<.5); V_.append(o+(u*math.cos(a)+v*math.sin(a))*r+sag*.6); UV.append((k/NA*3,t*3))
    for i in range(NT-1):
        for k in range(NA): F_.append((i*NA+k,i*NA+(k+1)%NA,(i+1)*NA+(k+1)%NA,(i+1)*NA+k))
    ok=lambda n,s=s: n in (f'upperarm_{s}',f'clavicle_{s}',f'lowerarm_{s}','spine_03'); ws=[]
    for i,t in enumerate(ts):
        for k in range(NA):
            base_w=skin_from(V_[i*NA+k],ok); m_=sst(.0,.3,t); w={n:x*(1-m_) for n,x in base_w.items()}; w[f'upperarm_{s}']=w.get(f'upperarm_{s}',0)+m_; ws.append(w)
    mk(f'sleeve-{s}',V_,F_,white,UV,ws)
# Bodice: piped edges, silver hooks and a laced chain
for l in dl_: P,Ln=closed(l,.007); ring_tube(f'piping-{len(P)}-{int(l[:,0].mean()*1000)}',P,.0021,trim,6)
nl=max([l for l in dl_ if np.abs(l[:,0].mean())<.03],key=top); P,Ln=closed(nl,.004); ruffle('bodice-ruche',P-[0,0,.006],.011,trim,lambda p,n,t:(lambda d:d/np.linalg.norm(d))(np.cross(t,n)),70,.0014,.0055)
def onfront(x,z,off=.002):
    h=btree.ray_cast((x,-.4,z),(0,1,0)); n=np.array(h[1]); n=n if n[1]<0 else -n; return np.array(h[0])+n*off,n
zs=np.linspace(1.066,1.196,6); hooks=[]
for z in zs:
    for q in (1,-1):
        p,n=onfront(q*(.017+.012*(z-1.066)/.13),z); hooks.append((p,n)); V_=[];F_=[]; t1=np.cross(n,[0,0,1.]); t1/=np.linalg.norm(t1); t2=np.cross(t1,n)
        for r,h in ((.0052,0),(.0050,.0014),(.0032,.0026),(.0,.0030)):
            for k in range(10): a=2*math.pi*k/10; V_.append(p+(t1*math.cos(a)+t2*math.sin(a))*r+n*h)
        for i in range(3):
            for k in range(10): F_.append((i*10+k,i*10+(k+1)%10,(i+1)*10+(k+1)%10,(i+1)*10+k))
        mk(f'hook-{round(z*1000)}-{q}',V_,F_,silver)
def chain(pts,name):
    P=[]
    for a,b_ in zip(pts,pts[1:]):
        for t in np.linspace(0,1,14,endpoint=False): q=a*(1-t)+b_*t; r,n=onfront(q[0],q[2],.0035); P.append(r+[0,0,-.003*math.sin(math.pi*t)])
    P=np.array(P); return ring_tube(name,P,.0011,silver,5,close=False)
H_l=[hooks[i*2][0] for i in range(6)]; H_r=[hooks[i*2+1][0] for i in range(6)]
chain([H_l[0] if i%2==0 else H_r[0] for i in range(1)]+[(H_r if i%2 else H_l)[i] for i in range(1,6)],'chain-a'); chain([H_r[0]]+[(H_l if i%2 else H_r)[i] for i in range(1,6)],'chain-b')
# ---- skirt: gathered at the waist, bell-shaped, hanging from bones of its own
cy=lambda z: np.interp(z,[.3,.85,.95,1.05],[-.018,-.018,-.03,-.048])
NP,NZ=216,34; ph_=np.linspace(0,2*np.pi,NP+1)[:-1]; tz=np.linspace(0,1,NZ)**1.15; Z=WAIST-(WAIST-HEM)*tz
armless=[p for p in FP if max(sum(v for n,v in bw[i].items() if n.startswith(('upperarm','lowerarm','hand','index','middle','ring','pinky','thumb'))) for i in p)<.2]; torso_t=tree(full,armless)
def bodyr(z,a,t_=None):
    d=np.array([math.sin(a),-math.cos(a),0]); h=(t_ or torso_t).ray_cast(tuple(np.array([0,cy(z),z])+d*.4),tuple(-d),.4); return .4-h[3] if h[0] is not None else 0
env=np.zeros((NZ,72))
for i,z in enumerate(Z):
    row=np.array([bodyr(z,2*np.pi*k/72) if z>.80 else 0 for k in range(72)]); env[i]=row
w0=env[0].copy()
for i,z in enumerate(Z): t=(WAIST-z)/(WAIST-HEM); env[i]=np.maximum(env[i]+.012,w0*(1-t**.82)+.330*t**.82+.012)
for i in range(1,NZ): env[i]=np.maximum(env[i],env[i-1]+.0005)
for _ in range(3): env=(np.roll(env,1,1)+env+np.roll(env,-1,1))/3
E_at=lambda z,a: float(np.interp(z,Z[::-1],[np.interp(a%(2*np.pi),np.linspace(0,2*np.pi,73),np.r_[e,e[:1]]) for e in env[::-1]]))
envf=np.stack([np.interp(ph_,np.linspace(0,2*np.pi,73),np.r_[e,e[:1]]) for e in env])
def skirtw(p):
    a=math.atan2(p[0],-(p[1]-cy(p[2])))%(2*math.pi); k=a/(2*math.pi)*SK_N; k0=int(k)%SK_N; f=k-int(k); f=f*f*(3-2*f); z=p[2]; w={}
    lv=[1.]+[float(sst(j+.075,j-.075,z)) for j in SK_Z[:3]]; seg=[lv[0]-lv[1],lv[1]-lv[2],lv[2]-lv[3],lv[3]]
    if seg[0]>.01: w['pelvis']=seg[0]
    for r in range(3):
        for kk,g in ((k0,1-f),((k0+1)%SK_N,f)):
            if seg[r+1]*g>.01: w[f'skirt_{kk:02d}_{r}']=seg[r+1]*g
    return w
bpy.context.view_layer.objects.active=rig; bpy.ops.object.mode_set(mode='EDIT'); eb=rig.data.edit_bones
for k in range(SK_N):
    a=2*math.pi*k/SK_N; pts=[Vector((math.sin(a)*E_at(z,a),cy(z)-math.cos(a)*E_at(z,a),z)) for z in SK_Z]; prev=eb['pelvis']
    for r in range(3): b_=eb.new(f'skirt_{k:02d}_{r}'); b_.head=pts[r]; b_.tail=pts[r+1]; b_.parent=prev; b_.use_deform=True; prev=b_
bpy.ops.object.mode_set(mode='OBJECT')
warp=ph_+.05*np.sin(3*ph_+1)+.03*np.sin(7*ph_+2); r2=np.random.default_rng(3)
def pleat(a,t): 
    c=np.sin(a*27)+.45*np.sin(a*15+1.3+t*1.2)+.3*np.sin(a*54+.6)*(1-t); return np.tanh(c*.9)
V_=[];UV=[]
for i,z in enumerate(Z):
    t=tz[i]; amp=.0028+.0145*t**.85
    for k in range(NP): r=envf[i,k]+amp*pleat(warp[k],t); V_.append((math.sin(ph_[k])*r,cy(z)-math.cos(ph_[k])*r,z+.006*t*math.sin(ph_[k]*5+1))); UV.append((k/NP*4,1-t))
    
V_=np.array(V_); F_=[]
UV2=np.array(UV); n0=len(V_)
seam=[len(V_)+i for i in range(NZ)]; V_=np.vstack([V_,V_[[i*NP for i in range(NZ)]]]); UV2=np.vstack([UV2,[(4,1-tz[i]) for i in range(NZ)]])
at=lambda i,k: seam[i] if k==NP else i*NP+k
for i in range(NZ-1):
    for k in range(NP): F_.append((at(i,k),at(i+1,k),at(i+1,k+1),at(i,k+1)))
n=1024; y,x=np.mgrid[0:n,0:256]; base_=np.broadcast_to(srgb('#64172a'),(n,256,3))*(1+.10*smoothnoise(n,256,10,8))[...,None]*(1+.05*np.sin(x*2*np.pi/3.2)*np.sin(y*2*np.pi/3.2))[...,None]; img=base_.copy(); v=y/n
u_=(x%64)/64-.5; vv=((y+32*((x//64)%2))%64)/64-.5; u_=(x%64)/64-.5; dot=np.hypot(u_,vv)<.055; img[dot]=srgb('#a4586a')                      # a small woven sprig
for a,b_,c in ((.075,.115,'#1c4a35'),(.066,.071,'#c9a1a6'),(.119,.124,'#c9a1a6')): img[(v>a)&(v<b_)]=srgb(c)*(1+.08*np.sin(x*.8)[(v>a)&(v<b_)][...,None])
skm=mat('skirt',image('skirt',img),rough=.86); skirt=mk('skirt',V_,F_,skm,UV2,[skirtw(p) for p in V_])
me_=skirt.data; stree=tree(V_,F_)
# ---- apron
AP,AZ=121,34; pa=np.radians(np.linspace(-54,54,AP)); az=np.linspace(0,1,AZ); V2=[];U2=[]
R_=np.array([[max(E_at(z,a+o) for o in (-.05,0,.05)) for a in pa] for z in WAIST-(WAIST-.355)*az])
for i,t in enumerate(az):
    z=WAIST-(WAIST-.355)*t; sw=.0028+.0145*max(0,(WAIST-z)/(WAIST-HEM))**.85
    for k,a in enumerate(pa): g=math.sin(a*33+.4)*.6+math.sin(a*21+2)*.4; r=R_[i,k]+sw*1.02+.0085+(.0022+.0035*t)*g; V2.append((math.sin(a)*r,cy(z)-math.cos(a)*r,z)); U2.append((k/(AP-1),1-t))
F2=[(i*AP+k,(i+1)*AP+k,(i+1)*AP+k+1,i*AP+k+1) for i in range(AZ-1) for k in range(AP-1)]
y,x=np.mgrid[0:512,0:512]; st_=(np.sin(x*2*np.pi/14)>.55)[...,None]; aimg=np.where(st_,srgb('#cf9ea2'),srgb('#b77d86'))*(1+.06*smoothnoise(512,512,14,9))[...,None]; hemb=(y<26)&(y>20); aimg[hemb]=srgb('#e2c6c4')
silk=mat('apron',image('apron',aimg),rough=.5); mk('apron',V2,F2,silk,U2,[skirtw(p) for p in V2])
# waistband all the way round, and the bow on her right
WB=145; V3=[];U3=[]; wz=[WAIST+.020,WAIST+.0185,WAIST-.0165,WAIST-.018]; wtree=tree(np.vstack([dc_,V_]),[tuple(f) for f in df_]+[tuple(i+len(dc_) for i in f) for f in F_])
wr=np.array([[max(bodyr(z,a+o,wtree) for z in np.linspace(WAIST-.02,WAIST+.02,5) for o in (-.04,0,.04)) for a in np.linspace(0,2*np.pi,WB)]])[0]; wr=np.convolve(np.r_[wr[-5:-1],wr,wr[1:5]],np.ones(9)/9,'valid')
for j,z in enumerate(wz):
    for k,a in enumerate(np.linspace(0,2*np.pi,WB)): r=wr[k]+(.006 if j in(1,2) else .002); V3.append((math.sin(a)*r,cy(WAIST)-math.cos(a)*r,z)); U3.append((k/WB*5,.3+j*.05))
F3=[(j*WB+k,(j+1)*WB+k,(j+1)*WB+k+1,j*WB+k+1) for j in range(3) for k in range(WB-1)]; wst=lambda p: {'pelvis':.55,'spine_01':.45}
mk('waistband',V3,F3,silk,U3,[wst(p) for p in V3])
a=math.radians(-50); out=np.array([math.sin(a),-math.cos(a),0]); al=np.array([math.cos(a),math.sin(a),0]); up=np.array([0,0,1.]); kn=np.array([0,cy(WAIST),WAIST])+out*(np.interp(a%(2*np.pi),np.linspace(0,2*np.pi,WB),wr)+.012)
def band(name,C2,wd,nr=7,fold=.004,w=None):
    """A soft ribbon: centre points, width vectors, cupped across its width."""
    V_=[];F_=[];UV=[]
    for i,(c,wv,o) in enumerate(C2):
        for k in range(nr): q=k/(nr-1)*2-1; V_.append(c+wv*q*wd/2+o*fold*(math.cos(q*3.1)*.6)); UV.append((k/(nr-1)*.25,i/len(C2)))
    for i in range(len(C2)-1):
        for k in range(nr-1): F_.append((i*nr+k,(i+1)*nr+k,(i+1)*nr+k+1,i*nr+k+1))
    return mk(name,V_,F_,silk,UV,w(V_) if w else [wst(p) for p in V_])
for sg in (1,-1):
    C2=[]
    for th in np.linspace(0,2*np.pi,34):
        q=.5-.5*math.cos(th); c=kn+al*sg*.074*q+up*(.018*math.sin(th)*q**.7-.012*q*q)+out*(.006+.012*math.sin(q*math.pi)); C2.append((c,out*.35+up*.94*(1-.25*q) if False else (up*.35+out*.94),up*math.cos(th)))
    band(f'bow-loop-{sg}',C2,.034,7,.003)
    C2=[]; a2=a+sg*.05
    for q in np.linspace(0,1,18):
        z=WAIST-.012-.30*q*(1. if sg>0 else .86); aa=a+sg*(.03+.16*q); r=max(E_at(z,aa+o) for o in (-.06,0,.06))+.0028+.0145*max(0,(WAIST-z)/(WAIST-HEM))**.85+.016; c=np.array([math.sin(aa)*r,cy(z)-math.cos(aa)*r,z]); t1=np.array([math.cos(aa),math.sin(aa),0]); C2.append((c,t1*(.5+.5*min(1,q*4)),np.array([math.sin(aa),-math.cos(aa),0])))
    band(f'bow-tail-{sg}',C2,.040,7,.005,lambda V_: [skirtw(p) if p[2]<.99 else wst(p) for p in V_])
V_=[];F_=[]
for i in range(9):
    for k in range(14): th=math.pi*i/8; b_=2*math.pi*k/14; V_.append(kn+out*.010+al*.013*math.sin(th)*math.cos(b_)+out*.010*math.sin(th)*math.sin(b_)+up*.019*math.cos(th))
for i in range(8):
    for k in range(14): F_.append((i*14+k,i*14+(k+1)%14,(i+1)*14+(k+1)%14,(i+1)*14+k))
mk('bow-knot',V_,F_,silk,[(.1,.5)]*len(V_),[wst(p) for p in V_])
# ---- hair: combed back from the brow into a braid worn round the crown
gone('hair_bun','bodice_dress','blouse','full_skirt','dirndl-apron','apron-waistband','bow-knot','bow-loop','bow-tail')
sv=np.flatnonzero(scalp>.5); top_=full[sv][:,2].max(); hc=np.array([0,full[sv][:,1].mean(),top_-.085])
# The braid's line: a tilted ring over the crown, just off the skin.
def halo(a):
    d=np.array([math.sin(a),-math.cos(a)*.93,0]); fr=math.cos(a); el=.74-.36*(.5-.5*fr)-.10*math.sin(a)**2; dd=np.array([d[0]*math.cos(el),d[1]*math.cos(el),math.sin(el)]); h=ftree.ray_cast(tuple(hc+dd*.3),tuple(-dd),.3); return np.array(h[0]),np.array(h[1])
NB=190; ring=[halo(2*np.pi*k/NB) for k in range(NB)]; RP=np.array([p for p,n in ring]); RN=np.array([n for p,n in ring])
for _ in range(8): RP=(np.roll(RP,1,0)+2*RP+np.roll(RP,-1,0))/4; RN=(np.roll(RN,1,0)+2*RN+np.roll(RN,-1,0))/4
RN/=np.linalg.norm(RN,axis=1)[:,None]; RP+=RN*.013; RT=np.roll(RP,-1,0)-np.roll(RP,1,0); RT/=np.linalg.norm(RT,axis=1)[:,None]; RB=np.cross(RT,RN); arc=np.linalg.norm(np.roll(RP,-1,0)-RP,axis=1).sum(); turns=round(arc/.040)
y,x=np.mgrid[0:64,0:128]; st_=.35+.35*np.sin((x+y*.6)*2*np.pi/9)+.2*np.sin((x+y*.6)*2*np.pi/23+1)+.2*smoothnoise(64,128,20,3); st_=np.clip(st_,0,1)[...,None]; BR=mat('hair-braid',image('hair-braid',srgb(browc[0])*(1-st_)*.8+srgb(browc[1])*st_),rough=.5,metal=SLEEK)
for q in range(3):
    V_=[];F_=[];UV=[];NS=9; MM=NB+60
    for i in range(MM):
        s=i/MM; j=int(s*NB)%NB; f=s*NB-int(s*NB); g=(j+1)%NB; lp=lambda M_: M_[j]*(1-f)+M_[g]*f; w=2*np.pi*(turns*s+q/3); c=lp(RP)+lp(RB)*.0135*math.sin(w)+lp(RN)*.0052*math.sin(2*w)
        dw=np.array([math.cos(w),2*math.cos(2*w)]); tg=lp(RT)+lp(RB)*.0135*2*np.pi*turns/arc*math.cos(w); tg/=np.linalg.norm(tg); bn=np.cross(tg,lp(RN)); bn/=np.linalg.norm(bn); nn=np.cross(bn,tg)
        for k in range(NS): a=2*math.pi*k/NS; r=1+.05*math.sin(5*a+w*2); V_.append(c+(bn*math.cos(a)*.0095+nn*math.sin(a)*.0072)*r); UV.append((k/NS*2,s*turns*1.5))
    for i in range(MM):
        for k in range(NS): F_.append((i*NS+k,i*NS+(k+1)%NS,((i+1)%MM)*NS+(k+1)%NS,((i+1)%MM)*NS+k))
    mk(f'braid-{q}',V_,F_,BR,UV,[{'head':1.}]*len(V_))
rkd=KDTree(NB); [rkd.insert(p,i) for i,p in enumerate(RP)]; rkd.balance()
# A dark cap under the strands, held back from the hairline.
capf=[p for p in FP if min(scalp[list(p)])>.5]; ids=sorted({i for p in capf for i in p}); mp={i:j for j,i in enumerate(ids)}; CAPM=mat('hair-cap',colour=browc[0],rough=.7,metal=SLEEK); nrm=np.array([body.data.vertices[i].normal[:] for i in ids]); mk('hair-cap',full[ids]+nrm*.0022,[[mp[i] for i in p] for p in capf],CAPM,ws=[{'head':1.}]*len(ids))
sf=[p for p in FP if max(scalp[list(p)])>.5]; ar=[]; 
for p in sf: a,b_,c=full[p[0]],full[p[1]],full[p[2]]; ar.append(np.linalg.norm(np.cross(b_-a,c-a)))
ar=np.array(ar); cnt=np.array([sum(scalp[list(p)]>.5) for p in sf]); pick=ar*(np.where(cnt<4,4.,1.)); pick/=pick.sum(); paths=[]
for f in rng.choice(len(sf),2300,p=pick):
    p=sf[f]; w=rng.dirichlet(np.ones(len(p))*1.2); p0=(full[list(p)]*w[:,None]).sum(0); sw=(scalp[list(p)]*w).sum()
    if sw<.42+.1*rng.random(): continue
    c,i,d=rkd.find(p0)
    if d<.010: continue
    if (p0-RP.mean(0)).dot(RN.mean(0))>.004 and p0[1]>RP[:,1].min()+.012: c,i,_=rkd.find(p0+np.array([.030*np.sign(p0[0])+rng.normal(0,.004),.075,0]))    # inside the braid: combed back from a middle parting
    g=RP[i]-RN[i]*.006; q=p0.copy(); P=[];N=[]; n=8; side=rng.normal(0,.004,3)
    for s in range(n):
        t=s/(n-1); c_=p0*(1-t)+(g+side)*t; l,nn=snap(c_); h=.0012+.0062*math.sin(min(1,t*1.15)*math.pi/2)+.0012*rng.random()*(s>0); P.append(l+nn*h); N.append(nn)
    paths.append((P,N,.0030+.0018*rng.random(),rng.random(),{'head':1.}))
for _ in range(420):                                         # short fine hairs that soften the hairline
    f=rng.choice(np.flatnonzero((cnt<4)&(cnt>0))); p=sf[f]; w=rng.dirichlet(np.ones(len(p))); p0=(full[list(p)]*w[:,None]).sum(0); c,i,d=rkd.find(p0); P=[];N=[]
    for t in (0,.35,.7,1.): l,nn=snap(p0+(RP[i]-p0)*t*.35+rng.normal(0,.0012,3)); P.append(l+nn*(.0004+.0022*t)); N.append(nn)
    paths.append((P,N,.0011,rng.random()*.6,{'head':1.}))
strands('hair-strands',paths,HAIR,.12); print('HAIR paths',len(paths),'braid turns',turns)
feet=(full[:,2]<.1)&~shown
hidden=feet|((f_bod(full)<np.where(full[:,2]<1.255,-.013,-.024))&np.array([sum(v for n,v in w.items() if n.startswith(('lowerarm','hand','upperarm')))<.4 for w in bw]))|((full[:,2]<1.02)&(full[:,2]>.84)&(np.abs(full[:,0])<.2)&np.array([sum(v for n,v in w.items() if n.startswith(('thigh','pelvis','spine')))>.9 for w in bw]))
