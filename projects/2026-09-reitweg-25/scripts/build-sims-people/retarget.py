"""Captured movement onto the two figures. python run.py retarget.py him|her"""
from common import *
import glob
who=sys.argv[1]; G={'him':'m','her':'f'}[who]; RB=os.environ['ROCKETBOX']+'/Assets/Animations'
CL={'walk':{'him':'walk_neutral_01','her':'walk_slow_01'}[who],'idle':'idle_neutral_01','look':'idle_look_around_02','work':'work_table','sit':'sit_chair_breathe_01','sit_down':'sit_down_chair_01','stand_up':'sit_stand_up_chair_01','turn_left':'turn_left_90','turn_right':'turn_right_90','turn_left_180':'turn_left_180','turn_right_180':'turn_right_180'}
def V(*a): return Vector(a)
def frame(x,y=None,z=None):
    x=x.normalized()
    if y is not None: z=x.cross(y).normalized(); y=z.cross(x)
    else: y=z.cross(x).normalized(); z=x.cross(y)
    return Matrix((x,y,z)).transposed()
b,rig,h=human(who); bpy.context.view_layer.update(); k0=h/np.ptp(np.array([(rig.matrix_world@v.co)[:] for v in b.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh().vertices])[:,2])
bones=rig.data.bones; order=[x.name for x in bones]; par={x.name:x.parent.name if x.parent else None for x in bones}
H={n:(rig.matrix_world@bones[n].head_local)*k0 for n in order}; T_={n:(rig.matrix_world@bones[n].tail_local)*k0 for n in order}; R0={n:(rig.matrix_world@bones[n].matrix_local).to_3x3().normalized() for n in order}
UP,FR=V(0,0,1),V(0,-1,0)
FT={}
for n in ('pelvis','spine_01','spine_02','spine_03','head'): FT[n]=frame(UP,FR)
FT['neck_01']=frame(H['head']-H['neck_01'],FR)
for s,S in (('l',1),('r',-1)):
    th,ca,fo,ba=(f'{q}_{s}' for q in ('thigh','calf','foot','ball')); ff=H[ba]-H[fo]; ff.z=0
    FT[th]=frame(H[ca]-H[th],ff); FT[ca]=frame(H[fo]-H[ca],ff); FT[fo]=frame(-UP,ff); FT[ba]=frame(ff,UP)
    u,l,ha=(f'{q}_{s}' for q in ('upperarm','lowerarm','hand')); du,dl=H[l]-H[u],H[ha]-H[l]; hz=-du.cross(dl)
    print('elbow rest angle',math.degrees(du.angle(dl)))
    FT[u]=frame(du,z=hz); FT[l]=frame(dl,z=hz)
    zz=(H[f'pinky_01_{s}']-H[f'index_01_{s}'])*S; FT[ha]=frame(H[f'middle_01_{s}']-H[ha],z=zz)
    for f in ('index','middle','ring','pinky'):
        for i in (1,2,3):
            n=f'{f}_0{i}_{s}'; d=(H[f'{f}_0{i+1}_{s}'] if i<3 else T_[n])-H[n]; FT[n]=frame(d,z=zz)
    for i in (1,2,3):
        n=f'thumb_0{i}_{s}'; FT[n]=frame((H[f'thumb_0{i+1}_{s}'] if i<3 else T_[n])-H[n],z=zz)
    FT[f'clavicle_{s}']=frame(H[u]-H[f'clavicle_{s}'],-FR)
MAP={'pelvis':'Pelvis','spine_01':'Spine','spine_02':'Spine1','spine_03':'Spine2','neck_01':'Neck','head':'Head'}
for s,S in (('l','L'),('r','R')):
    MAP.update({f'clavicle_{s}':f'{S} Clavicle',f'upperarm_{s}':f'{S} UpperArm',f'lowerarm_{s}':f'{S} Forearm',f'hand_{s}':f'{S} Hand',f'thigh_{s}':f'{S} Thigh',f'calf_{s}':f'{S} Calf',f'foot_{s}':f'{S} Foot',f'ball_{s}':f'{S} Toe0'})
    for f,c in (('thumb',0),('index',1),('middle',2),('ring',3),('pinky',4)):
        for i in (1,2,3): MAP[f'{f}_0{i}_{s}']=f'{S} Finger{c}'+('' if i==1 else str(i-1))
# --- source sampling
def sample(name,step):
    f=glob.glob(f'{RB}/*/{G}_{name}.max.fbx')[0]; bpy.ops.import_scene.fbx(filepath=f)
    arm=next(o for o in bpy.context.selected_objects if o.type=='ARMATURE'); s=bpy.context.scene; a,z=map(int,arm.animation_data.action.frame_range); out=[]
    for fr in range(a,z+1):
        s.frame_set(fr); mw=arm.matrix_world.copy(); P={}
        for t,sn in MAP.items():
            m=mw@arm.pose.bones['Bip01 '+sn].matrix; P[t]=(m.to_translation(),m.to_3x3().normalized())
        out.append(P)
    act=arm.animation_data.action
    for o in list(bpy.context.selected_objects): bpy.data.objects.remove(o)
    return out
ref=sample('idle_breathe_01',1)[0]
leg=lambda P:(P['thigh_l'][0]-P['calf_l'][0]).length+(P['calf_l'][0]-P['foot_l'][0]).length
legT=(H['thigh_l']-H['calf_l']).length+(H['calf_l']-H['foot_l']).length; k=legT/leg(ref)
ankS=(ref['foot_l'][0].z+ref['foot_r'][0].z)/2; SOLE=float(os.environ.get('SOLE',{'him':.022,'her':.012}[who])); ankT=H['foot_l'].z+SOLE   # the shoe's sole lifts the ankle
print('leg ratio',k,'src ankle',ankS,'tgt',ankT,'legT',legT)
ARM={'him':1.,'her':.4}[who]; ABD=math.radians({'him':-3,'her':-8}[who]); PITCH=Matrix.Rotation(math.radians(-8.8),3,'Z')
clavref={s:ref['spine_03'][1].inverted()@ref[f'clavicle_{s}'][1] for s in 'lr'}
def solve(P,origin,rot,upright=0.):
    """World rotation and head position of every target bone for one source frame, in the figure's own frame."""
    W={}
    for n in order:
        if n=='Root': W[n]=R0[n]; continue
        Rs=rot@P[n][1]; F=Rs
        if n=='head': F=Rs@PITCH
        if n.startswith('clavicle'):
            s=n[-1]; dq=(rot@P['spine_03'][1])@(P['spine_03'][1].inverted()@P[n][1]@clavref[s].inverted()@Matrix.Identity(3)); # trunk-relative change from the relaxed stance
            dq=Matrix.Rotation((-1 if s=='l' else 1)*math.radians({'him':5,'her':3}[who]),3,(rot@P['spine_03'][1]).col[1])@dq; W[n]=dq@FT['spine_03'].inverted()@R0[n]; continue
        W[n]=F@FT[n].inverted()@R0[n]
    tr=(rot@P['spine_03'][1])
    for s,S in (('l',1),('r',-1)):
        ax=tr.col[1]                           # chest forward
        q=Matrix.Rotation(-S*ABD,3,ax)
        for n in order:
            if n.endswith('_'+s) and n.split('_')[0] in ('upperarm','lowerarm','hand','thumb','index','middle','ring','pinky'): W[n]=q@W[n]
        # Half the wrist's turn is carried by the forearm.
        l,ha=f'lowerarm_{s}',f'hand_{s}'; Fl=W[l]@R0[l].inverted()@FT[l]; x=Fl.col[0]; rel0=FT[l].inverted()@FT[ha]; Fh=W[ha]@R0[ha].inverted()@FT[ha]@rel0.inverted()
        y=Fh.col[1]-x*Fh.col[1].dot(x); y.normalize(); an=math.atan2(x.dot(Fl.col[1].cross(y)),Fl.col[1].dot(y)); W[l]=Matrix.Rotation(an*.5,3,x)@W[l]
    if upright:   # a counter is higher than the captured table: the trunk stands straighter, the head still bent to the hands
        up=(W['spine_03']@R0['spine_03'].inverted()).col[2]; a=max(0,math.atan2(-up.y,up.z)-.06)*upright
        low={'Root','pelvis'}|{f'{q}_{s}' for q in ('thigh','calf','foot','ball') for s in 'lr'}
        for n in order:
            if n not in low: W[n]=Matrix.Rotation(-a*{'spine_01':.5,'head':.35,'neck_01':.7}.get(n,ARM if n.split('_')[0] in ('upperarm','lowerarm','hand','thumb','index','middle','ring','pinky') else 1.),3,'X')@W[n]
    X={}
    def pos(n):
        p=par[n]
        if p is None or p=='Root': return None
        return X[p]+W[p]@R0[p].inverted()@(H[n]-H[p])
    hip=(rot@((P['thigh_l'][0]+P['thigh_r'][0])/2-origin)); hz=(hip.z-ankS)*k+ankT; hipT=V(hip.x*k,hip.y*k,hz)
    mid=(H['thigh_l']+H['thigh_r'])/2; X['Root']=V(0,0,0); X['pelvis']=hipT-W['pelvis']@R0['pelvis'].inverted()@(mid-H['pelvis'])
    for n in order:
        if n in X: continue
        X[n]=pos(n)
    # Legs reach the captured ankle points, scaled to the figure.
    for s in 'lr':
        th,ca,fo,ba=(f'{q}_{s}' for q in ('thigh','calf','foot','ball')); a=rot@(P[fo][0]-origin)
        srcmid=rot@((P['thigh_l'][0]+P['thigh_r'][0])/2-origin); goal=V(a.x*k,a.y*k,(a.z-ankS)*k+ankT)
        A=X[th]; L1=(H[ca]-H[th]).length; L2=(H[fo]-H[ca]).length; d=goal-A; D=min(d.length,(L1+L2)*.9995); u=d.normalized()
        pole=(W[th]@R0[th].inverted()@FT[th]).col[1]; pole=(pole-u*pole.dot(u)).normalized()
        c=(L1*L1+D*D-L2*L2)/(2*L1*D); c=max(-1,min(1,c)); K=A+u*(L1*c)+pole*(L1*math.sqrt(1-c*c)); G_=A+u*D
        for n,v in ((th,K-A),(ca,G_-K)): W[n]=frame(v,pole)@FT[n].inverted()@R0[n]
        X[ca]=K; X[fo]=G_; X[ba]=G_+W[fo]@R0[fo].inverted()@(H[ba]-H[fo])
    return W,X
res={}
for clip,name in CL.items():
    fr=sample(name,1); o=(fr[0]['thigh_l'][0]+fr[0]['thigh_r'][0])/2; o=V(o.x,o.y,0)
    hipxy=np.array([((P['thigh_l'][0]+P['thigh_r'][0])/2)[:2] for P in fr]); n=len(fr); travel=hipxy[-1]-hipxy[0]
    def yaw(P): d=P['thigh_l'][0]-P['thigh_r'][0]; return math.atan2(d.y,d.x)
    ys=np.unwrap([yaw(P) for P in fr]); 
    Q=np.zeros((n,len(order),4)); PP=np.zeros((n,3)); FEET=np.zeros((n,2,3)); prev={}
    y0={'turn':0}.get(clip.split('_')[0],None)
    for i,P in enumerate(fr):
        org=o.copy(); rot=Matrix.Identity(3); t=i/(n-1)
        if clip=='walk': org=V(o.x+travel[0]*t,o.y+travel[1]*t,0)
        if clip.startswith(('turn','sit_down','stand_up')):   # travel and turn go to the figure itself (the viewer reads them as curves)
            org=V(hipxy[i,0],hipxy[i,1],0); rot=Matrix.Rotation(-(ys[i]-ys[0]) if clip.startswith('turn') else 0,3,'Z')
        W,X=solve(P,org,rot,.65 if clip=='work' else 0.)
        for j,b_ in enumerate(order):
            p=par[b_]; rl=(R0[p].inverted()@R0[b_]) if p else R0[b_]
            m=rl.inverted()@((W[p].inverted()@W[b_]) if p else W[b_]); q=m.to_quaternion()
            if b_ in prev and prev[b_].dot(q)<0: q.negate()
            if b_.startswith('thumb'):   # the two skeletons' thumbs do not share an axis: a relaxed thumb, drawn in toward the fingers
                sd=b_[-1]; dt=H[f'thumb_02_{sd}']-H[f'thumb_01_{sd}']; ax=dt.cross(H[f'index_02_{sd}']-H[f'index_01_{sd}']).normalized()
                q=(R0[b_].inverted()@Matrix.Rotation(math.radians({'01':24,'02':7,'03':10}[b_[6:8]]),3,ax)@R0[b_]).to_quaternion()
            prev[b_]=q; Q[i,j]=q[:]
        PP[i]=(R0['pelvis'].inverted()@(X['pelvis']-H['pelvis']))[:]; FEET[i]=[X['foot_l'][:],X['foot_r'][:]]
    res[clip+'_q']=Q; res[clip+'_p']=PP; res[clip+'_f']=FEET; res[clip+'_meta']=np.array([n,travel[0]*k,travel[1]*k,ys[-1]-ys[0]]); res[clip+'_yaw']=ys-ys[0]; res[clip+'_hip']=(hipxy-hipxy[0])*k
    print(clip,name,n,'travel',np.round(travel*k,3),'yaw',round(math.degrees(ys[-1]-ys[0]),1),'ankle min',FEET[:,:,2].min().round(3),'loop err',np.abs(Q[0]-Q[-1]).max().round(3),flush=True)
import json
def cv(a,n=25): a=np.asarray(a); i=np.linspace(0,len(a)-1,n); return [round(float(x),4) for x in np.interp(i,np.arange(len(a)),a)]
json.dump({c:{'seconds':(int(res[c+'_meta'][0])-1)/30,**({'stride':round(float(-res[c+'_meta'][2]),4)} if c=='walk' else {}),**({'yaw':cv(res[c+'_yaw'])} if c.startswith('turn') else {}),**({'side':cv(res[c+'_hip'][:,0]),'ahead':cv(-res[c+'_hip'][:,1])} if c.startswith(('turn','sit_','stand')) else {})} for c in CL},open(f'out/motion-{who}.json','w'))
np.savez(f'out/motion-{who}.npz',order=np.array(order),k0=k0,ankT=ankT,**res)
