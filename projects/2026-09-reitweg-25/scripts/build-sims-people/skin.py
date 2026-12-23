src=pixels(skin_img)[...,:3]; H_,W__=src.shape[:2]; lin=dec(src); uvl=body.data.uv_layers.active.data; uv=np.empty(len(uvl)*2,np.float32); uvl.foreach_get('uv',uv); uv=uv.reshape(-1,2); vi=np.empty(len(body.data.loops),int); body.data.loops.foreach_get('vertex_index',vi)
vuv=np.zeros((len(full),2)); vuv[vi]=uv
headf=[p.index for p in body.data.polygons if all(bw[v].get('head',0)+bw[v].get('neck_01',0)+bw[v].get('lid_l',0)+bw[v].get('lid_r',0)>.5 for v in p.vertices)]
key=lambda q: (round(float(q[0]),4),round(float(q[1]),4))
byuv={}; hs=set(headf); fuv={f:[key(uv[l]) for l in body.data.polygons[f].loop_indices] for f in headf}
for f,ks in fuv.items():
    for k in ks: byuv.setdefault(k,[]).append(f)
nv=int(np.argmin(np.where(full[:,2]>bone('head')[2]-.02,full[:,1],9))); st=[f for f in headf if nv in body.data.polygons[f].vertices]; isl=set(st)      # the face's own island in the atlas
while st:
    for k in fuv[st.pop()]:
        for g in byuv[k]:
            if g not in isl: isl.add(g); st.append(g)
headf=sorted(isl)
hv=np.unique([v for f in headf for v in body.data.polygons[f].vertices]); fl=np.concatenate([list(body.data.polygons[f].loop_indices) for f in headf]); huv=uv[fl]; print('HEAD uv',huv.min(0),huv.max(0),len(headf))
def raster(weight,res,lo,hi,faces):
    """Per-vertex values through the UVs into an image of `res`, spanning uv lo..hi."""
    k=weight.shape[1]; acc=np.zeros((res,res,k)); hit=np.zeros((res,res),bool)
    for f in faces:
        p=body.data.polygons[f]; li=list(p.loop_indices); q=(uv[li]-lo)/(hi-lo)*res; w=weight[list(p.vertices)]
        for t in ((0,1,2),(0,2,3)):
            if t[2]>=len(li): continue
            (ax,ay),(bx,by),(cx,cy)=q[list(t)]; x0,x1=int(max(0,min(ax,bx,cx)-1)),int(min(res-1,max(ax,bx,cx)+1)); y0,y1=int(max(0,min(ay,by,cy)-1)),int(min(res-1,max(ay,by,cy)+1)); den=(by-cy)*(ax-cx)+(cx-bx)*(ay-cy)
            if abs(den)<1e-9 or x1<x0 or y1<y0: continue
            Y,X=np.mgrid[y0:y1+1,x0:x1+1]; X=X+.5;Y=Y+.5; a=((by-cy)*(X-cx)+(cx-bx)*(Y-cy))/den; b_=((cy-ay)*(X-cx)+(ax-cx)*(Y-cy))/den; c=1-a-b_; m=(a>-.03)&(b_>-.03)&(c>-.03)
            if m.any(): W_=w[list(t)]; acc[Y[m].astype(int),X[m].astype(int)]=a[m][:,None]*W_[0]+b_[m][:,None]*W_[1]+c[m][:,None]*W_[2]; hit[Y[m].astype(int),X[m].astype(int)]=True
    return acc,hit
nose=full[hv][np.argmin(full[hv][:,1])]; lipc=full[lips>.5].mean(0)
near=lambda c,s: np.exp(-((full-c)**2).sum(1)/(2*s*s))
cheek=sum(near(np.array([nose[0]+q*.043,nose[1]+.028,nose[2]+.004]),.017) for q in (1,-1)); eyes_=sum(near(C[s]+[0,-.012,.004],.0125) for s in 'lr'); lidline=sum(np.exp(-((np.linalg.norm(full-C[s],axis=1)-.0125)/.0022)**2)*(full[:,1]<C[s][1]) for s in 'lr')
ears=group('ears'); front=np.clip((-full[:,1]-.0)/.12,0,1)
if HIM: bt=tree(wc(old['grinsegold_beard_sigmund_wip']),[p.vertices for p in old['grinsegold_beard_sigmund_wip'].data.polygons]); bd=np.array([bt.find_nearest(tuple(p))[3] or 1 if i in set(()) or full[i,2]>1.5 else 1. for i,p in enumerate(full)]); beardw=np.clip(1-(bd-.004)/.009,0,1)
else: beardw=np.zeros(len(full))
tone={'him':'#d2a085','her':'#9a724e'}[who]; flush={'him':(1.0,.80,.77),'her':(1.0,.90,.86)}[who]; lipcol=srgb({'him':'#b9776a','her':'#8f4c40'}[who])
fm=raster(np.stack([lips,cheek+.6*near(nose+[0,.004,0],.009)+.5*ears,eyes_,beardw,scalp],1),1024,*(lambda l,h:(l,h))(np.array([huv.min()*0,0]),np.array([1.,1.])),headf) if False else None
def finish_skin(lin,lo,hi,res,faces,amount):
    wts=np.stack([lips,np.clip(cheek+.7*near(nose+np.array([0,.004,0]),.008)+.45*ears,0,1.2),np.clip(eyes_,0,1),beardw,scalp,np.clip(lidline,0,1)],1); M_,hit=raster(wts,res,lo,hi,faces)
    out=lin.copy(); g=smoothnoise(res,res,220,3,2)[...,None]; blot=smoothnoise(res,res,18,4,3)[...,None]; out*=1+.05*g*amount+blot*np.array([.03,.07,.08])
    out*=1-M_[...,1:2]*(1-np.array(flush)); out*=1-np.clip(M_[...,2:3],0,1)*(1-np.array([.94,.87,.86]))
    l=np.clip(M_[...,0:1],0,1)*(.55 if HIM is False else .4); lum=(out@np.array([.3,.59,.11]))[...,None]; ref=max(float(np.median(lum[M_[...,0]>.6])) if (M_[...,0]>.6).any() else .3,1e-3); out=out*(1-l)+lipcol*np.clip(lum/ref,.6,1.35)*l
    out*=1-M_[...,3:4]*(1-np.array([.6,.52,.47])); out*=1-M_[...,5:6]*(.4 if not HIM else .5); return out
med=np.median(lin[int(.33*H_):int(.67*H_),int(.80*W__):int(.93*W__)].reshape(-1,3),0); gain=srgb(tone)/med; print('SKIN gain',gain.round(2)); lin=lin*gain; kk=.78; lin=np.where(lin<kk,lin,kk+(1-kk)*(1-np.exp(-(lin-kk)/(1-kk))))
lo=huv.min(0)-.004; hi=huv.max(0)+.004; res=1024
Y,X=np.mgrid[0:res,0:res]; sx=(lo[0]+(X+.5)/res*(hi[0]-lo[0]))*W__-.5; sy=(lo[1]+(Y+.5)/res*(hi[1]-lo[1]))*H_-.5; x0=np.clip(sx.astype(int),0,W__-2); y0=np.clip(sy.astype(int),0,H_-2); fx=np.clip(sx-x0,0,1)[...,None]; fy=np.clip(sy-y0,0,1)[...,None]
head_lin=(lin[y0,x0]*(1-fx)+lin[y0,x0+1]*fx)*(1-fy)+(lin[y0+1,x0]*(1-fx)+lin[y0+1,x0+1]*fx)*fy
MHEAD=mat('skin-head',image('skin-head',finish_skin(head_lin,lo,hi,res,headf,1.)),rough=.48 if HIM else .58); MBODY=mat('skin',image('skin',lin*(1+.04*smoothnoise(H_,W__,300,5,1)[...,None])),rough=.55 if HIM else .62)
body.data.materials.clear(); body.data.materials.append(MBODY); body.data.materials.append(MHEAD)
for f in headf: body.data.polygons[f].material_index=1
uv[fl]=(uv[fl]-lo)/(hi-lo); uvl.foreach_set('uv',uv.ravel().astype(np.float32))
# Eyes: a wet, opaque ball.
et=pixels(tex_of(eye)); ea=et[...,3] if et.shape[2]==4 else None
me_=eye.data; eu=np.empty(len(me_.uv_layers.active.data)*2,np.float32); me_.uv_layers.active.data.foreach_get('uv',eu); eu=eu.reshape(-1,2); clear=[]
for p in me_.polygons:
    c=eu[list(p.loop_indices)].mean(0); 
    if ea is not None and ea[min(int(c[1]*et.shape[0]),et.shape[0]-1),min(int(c[0]*et.shape[1]),et.shape[1]-1)]<.5: clear.append(p.index)
print('EYE clear faces',len(clear),'of',len(me_.polygons))
bm=bmesh.new(); bm.from_mesh(me_); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[bm.faces[i] for i in clear],context='FACES'); bm.to_mesh(me_); bm.free(); dress(eye,mat('eyes',image('eyes',np.clip(dec(et[...,:3])*np.array([.86,.84,.84])+(0 if HIM else np.array([.035,.016,.006])*(dec(et[...,:3]).max(-1)<.2)[...,None]),0,1)),rough=.08))
