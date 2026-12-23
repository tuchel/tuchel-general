bm=bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.verts[i] for i in np.flatnonzero(hidden)],context='VERTS'); bm.to_mesh(body.data); bm.free()
# ---- ambient shade, baked into vertex colours: under the hat, chin and apron, between arms and body, in the pleats
objs=[o for o in bpy.data.objects if o.type=='MESH' and o.name not in('Cube',)]; AV=[];AF=[]; n0=0
for o in objs: c=wc(o); AV+=[tuple(p) for p in c]; AF+=[tuple(i+n0 for i in p.vertices) for p in o.data.polygons]; n0+=len(c)
bt_=BVHTree.FromPolygons(AV,AF); gr=np.random.default_rng(1); u=gr.random((18,2)); rr=np.sqrt(u[:,0]); hemi=np.stack([rr*np.cos(u[:,1]*2*np.pi),rr*np.sin(u[:,1]*2*np.pi),np.sqrt(1-u[:,0])],1); tris=0
for o in objs:
    c=wc(o); m=o.data; tris+=sum(len(p.vertices)-2 for p in m.polygons); ao=np.ones(len(c))
    for i,v in enumerate(m.vertices):
        n=np.array(v.normal[:]); a=np.array([1,0,0]) if abs(n[0])<.8 else np.array([0,1.,0]); t=np.cross(n,a); t/=np.linalg.norm(t)+1e-9; b_=np.cross(n,t); d=hemi@np.stack([t,b_,n]); o_=c[i]+n*.0025; h=0
        for q in d:
            r=bt_.ray_cast(tuple(o_),tuple(q),.28)
            if r[0] is not None: h+=1-(r[3]/.28)**.7*.8
        ao[i]=1-h/len(d)
    e=np.array([x.vertices[:] for x in m.edges]); s=ao.copy(); k=np.ones(len(ao)); np.add.at(s,e[:,0],ao[e[:,1]]); np.add.at(s,e[:,1],ao[e[:,0]]); np.add.at(k,e.ravel(),1); ao=s/k
    lo_=.62 if 'high-poly' in o.name else .22; ao=lo_+(1-lo_)*np.clip(ao,0,1); skinny=o.name in('body',); rgb=np.stack([ao**.75,ao,ao**1.06],1) if skinny else np.repeat(ao[:,None],3,1)
    at_=m.color_attributes; prev=None
    if len(at_): print('VC',o.name,[(a.name,a.domain,a.data_type) for a in at_])
    prev=PRE.get(o.name) if HIM else None
    while len(at_): at_.remove(at_[0])
    if prev is not None: rgb=rgb*prev
    A_=at_.new('Color','FLOAT_COLOR','POINT'); A_.data.foreach_set('color',np.column_stack([rgb,np.ones(len(rgb))]).astype(np.float32).ravel()); at_.active_color=A_
print('TRIS',who,tris,'parts',len(objs)); print(sorted((sum(len(p.vertices)-2 for p in o.data.polygons),o.name) for o in objs)[::-1][:16])

by={}
for o in objs:
    if len(o.data.materials)==1 and o.type=='MESH': by.setdefault(o.data.materials[0].name,[]).append(o)
for m_,l in by.items():
    if len(l)>1:
        nu=[o for o in l if o.data.uv_layers]
        for o in l:
            if nu and not o.data.uv_layers: o.data.uv_layers.new(name='UVMap')
            for u_ in o.data.uv_layers: u_.name='UVMap'
        bpy.ops.object.select_all(action='DESELECT'); [o.select_set(True) for o in l]; bpy.context.view_layer.objects.active=l[0]; bpy.ops.object.join()
print('DRAWS',len([o for o in bpy.data.objects if o.type=='MESH']))
