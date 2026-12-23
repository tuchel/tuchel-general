hidden=~shown; rim=wc(old['hat-cord-0'])[:,2].min()
def decimate(o,r):
    md=o.modifiers.new('d','DECIMATE'); md.ratio=r; m=bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()),preserve_all_data_layers=True,depsgraph=bpy.context.evaluated_depsgraph_get()); o.modifiers.clear(); o.data=m
for n,o in old.items():
    if 'trilby' in n: decimate(o,.34)
    elif 'hat-cord' in n: decimate(o,.3)
    elif 'button' in n: decimate(o,.3)
gone('eyelashes')
hat=next(o for n,o in old.items() if 'trilby' in n); hv_=wc(hat); htree=tree(hv_,[p.vertices for p in hat.data.polygons]); hcx=np.array([0,hv_[:,1].mean()])
for n in ('hat-cord-0','hat-cord-1'):                        # the cord lies on the crown all the way round
    c=wc(old[n]); r=np.hypot(c[:,0]-hcx[0],c[:,1]-hcx[1]); a=np.arctan2(c[:,1]-hcx[1],c[:,0]-hcx[0]); ref=np.zeros(72)
    for k in range(72): t=2*np.pi*k/72-np.pi; d=np.array([math.cos(t),math.sin(t),0]); h_=htree.ray_cast((hcx[0]+d[0]*.2,hcx[1]+d[1]*.2,c[:,2].max()+.006),tuple(-d),.2); ref[k]=.2-h_[3] if h_[0] is not None else np.nan
    print('CORD',np.nanmin(ref).round(3),np.nanmax(ref).round(3),r.min().round(3),r.max().round(3)); ref=np.where(np.isnan(ref),np.nanmean(ref),ref); lim=np.interp(a,2*np.pi*np.arange(73)/72-np.pi,np.r_[ref,ref[:1]])+.0075; k=np.minimum(1,lim/r); c[:,0]=hcx[0]+(c[:,0]-hcx[0])*k; c[:,1]=hcx[1]+(c[:,1]-hcx[1])*k; setco(old[n],c)
# ---- shirt: a finer check, and folds from a cloth simulation held at the collar, cuffs, waist and under the braces
shirt=old['elvs_male_shirt_tie_tucked1']; bm=bmesh.new(); bm.from_mesh(shirt.data); bmesh.ops.subdivide_edges(bm,edges=bm.edges[:],cuts=1,use_grid_fill=True,smooth=.6); bm.to_mesh(shirt.data); bm.free(); sc=wc(shirt); print('SHIRT',len(sc),sc.min(0).round(3),sc.max(0).round(3))
uvs_=shirt.data.uv_layers.active.data; q=np.empty(len(uvs_)*2,np.float32); uvs_.foreach_get('uv',q); uvs_.foreach_set('uv',q*2.5)
bp=np.vstack([wc(old[n]) for n in old if n.startswith('brace')]); kb=KDTree(len(bp)); [kb.insert(p,i) for i,p in enumerate(bp)]; kb.balance(); wr=bone('hand_l'); wv=bone('lowerarm_l'); ax=(wr-wv)/np.linalg.norm(wr-wv); al=(np.abs(sc[:,0])-wr[0])*ax[0]+(sc[:,1]-wr[1])*ax[1]+(sc[:,2]-wr[2])*ax[2]
nk=np.hypot(sc[:,0],sc[:,1]+.02); pin=np.maximum.reduce([sst(1.13,1.08,sc[:,2]),sst(1.475,1.50,sc[:,2])*(nk<.13),np.where(np.abs(sc[:,0])>.35,sst(-.075,-.045,al),0),np.array([1-min(1,max(0,(kb.find(p)[2]-.012)/.03)) for p in sc])*(np.abs(sc[:,0])<.2)])
g=shirt.vertex_groups.new(name='pin'); [g.add([i],float(v),'REPLACE') for i,v in enumerate(pin) if v>.01]
def collider(verts,faces,off):
    m=bpy.data.meshes.new('col'); m.from_pydata([tuple(v) for v in verts],[],[tuple(f) for f in faces]); m.update(); o=bpy.data.objects.new('col',m); bpy.context.scene.collection.objects.link(o); o.modifiers.new('c','COLLISION'); o.collision.thickness_outer=off; o.collision.cloth_friction=8; return o
col=collider(full,FP,.003)
md=shirt.modifiers.new('cloth','CLOTH'); c=md.settings; c.vertex_group_mass='pin'; c.quality=6; c.mass=.25; c.tension_stiffness=c.compression_stiffness=18; c.shear_stiffness=6; c.bending_stiffness=.06; c.shrink_min=-.075; c.pin_stiffness=1; md.collision_settings.collision_quality=3; md.collision_settings.distance_min=.003; md.collision_settings.use_self_collision=False
md.point_cache.frame_start=1; md.point_cache.frame_end=34; s_=bpy.context.scene; s_.frame_start=1; s_.frame_end=34
for f in range(1,35): s_.frame_set(f)
ev=shirt.evaluated_get(bpy.context.evaluated_depsgraph_get()); q=np.array([v.co[:] for v in ev.to_mesh().vertices]); mv=np.linalg.norm(q-sc,axis=1); print('CLOTH moved mean/max mm',(mv.mean()*1000).round(1),(mv.max()*1000).round(1),np.isfinite(q).all()); shirt.modifiers.clear(); bpy.data.objects.remove(col); s_.frame_set(1)
if np.isfinite(q).all() and mv.max()<.12: 
    for i,p in enumerate(q):                                 # flat under the braces
        d=kb.find(sc[i])[2]; k=sst(.045,.02,d)*(abs(sc[i][0])<.2)
        if k>0: l,n=snap(sc[i]); q[i]=p*(1-k)+sc[i]*k-n*.0025*k
    setco(shirt,q)
for n,o in old.items():
    if n.startswith(('brace','flap-button')):
        c=wc(o); setco(o,np.array([p+snap(p)[1]*.0025 for p in c]))
so=old['joepal_crude_high_socks']; bm=bmesh.new(); bm.from_mesh(so.data); bm.normal_update()
for v,d in [(v,v.normal*(-.0045*float(sst(.112,.09,v.co.z)))) for v in bm.verts]: v.co+=d       # drawn in where it enters the shoe
print('SOCK low',sorted({round(v.co.z,3) for v in bm.verts})[:12]); bm.to_mesh(so.data); bm.free()
shirt.vertex_groups.remove(shirt.vertex_groups['pin'])
# ---- beard and hair in strands over the fitted pieces
bo=old['grinsegold_beard_sigmund_wip']; bv=wc(bo); bimg=pixels(tex_of(bo)); bu=np.empty(len(bo.data.uv_layers.active.data)*2,np.float32); bo.data.uv_layers.active.data.foreach_get('uv',bu); bu=bu.reshape(-1,2); BEARD=hairmat('beard-strands','#2c1a10','#9a6a45',.6); fs=[];ar=[]
for p in bo.data.polygons: fs.append((list(p.vertices),bu[list(p.loop_indices)])); a,b_,c_=bv[fs[-1][0][0]],bv[fs[-1][0][1]],bv[fs[-1][0][2]]; ar.append(np.linalg.norm(np.cross(b_-a,c_-a)))
ar=np.array(ar)/sum(ar); btr=tree(bv,[p.vertices for p in bo.data.polygons]); paths=[]; lipz=full[lips>.5].mean(0)
for f in rng.choice(len(fs),4200,p=ar):
    v,u=fs[f]; w=rng.dirichlet(np.ones(len(v))); p=(bv[v]*w[:,None]).sum(0); t=(u*w[:,None]).sum(0)%1
    if bimg.shape[2]==4 and bimg[int(t[1]*(bimg.shape[0]-1)),int(t[0]*(bimg.shape[1]-1)),3]<.35: continue
    l,n=snap(p); n=np.array(n); must=p[2]>lipz[2]+.004 and abs(p[0])<.04; d=np.array([np.sign(p[0])*(.9 if must else .15)+rng.normal(0,.22),-.1,(-.55 if must else -1)]); d-=n*d.dot(n)*.85; d/=np.linalg.norm(d); L=(.009 if must else .008+.010*sst(lipz[2]+.03,lipz[2]-.05,p[2]))*(.7+.6*rng.random()); P=[p+d*L*k/2+n*(.0002+(.0028+.0015*rng.random())*math.sin(k/2*1.7)) for k in range(3)]
    paths.append((P,[n]*3,.0013,rng.random(),{'head':1.}))
print('BEARD',len(paths)); strands('beard-strands',paths,BEARD)
paths=[]; sf=[p for p in FP if scalp[list(p)].max()>.5 and full[list(p)][:,2].max()<rim+.003]; HB=hairmat('hair-short','#22160e','#6b4b34',.55)
for f in rng.integers(0,len(sf),1700):
    p=sf[f]; w=rng.dirichlet(np.ones(len(p))); p0=(full[list(p)]*w[:,None]).sum(0)
    if (scalp[list(p)]*w).sum()<.45: continue
    P=[];N=[]; L=.020+.012*rng.random(); q=p0.copy()
    for k in range(4): l,n=snap(q); P.append(l+n*(.0015+.0045*math.sin(k/3*2.2))); N.append(n); q=l+np.array([0,.25,-1.])*L/3+rng.normal(0,.0008,3)
    paths.append((P,N,.0024,rng.random(),{'head':1.}))
strands('hair-strands',paths,HB)

t_=old.pop('chamois-tuft'); at_=t_.data.color_attributes[0]; q=np.empty(len(at_.data)*4,np.float32); at_.data.foreach_get('color',q); vi_=np.empty(len(t_.data.loops),int); t_.data.loops.foreach_get('vertex_index',vi_); cc=np.ones((len(t_.data.vertices),3)); cc[vi_]=q.reshape(-1,4)[:,:3]
tv,tf=wc(t_),[tuple(p.vertices) for p in t_.data.polygons]; bpy.data.objects.remove(t_); PRE={'tuft':cc}; mk('tuft',tv,tf,mat('tuft',colour='#ffffff',rough=.6),ws=[{'head':1.}]*len(tv))

hidden=hidden|((scalp>.5)&(full[:,2]>rim+.006)&(full[:,2]<1.785))
