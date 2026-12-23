"""Second stage of the People figures. python run.py build.py him|her"""
from common import *
import bmesh
who=sys.argv[1]; HIM=who=='him'
def wc(o): return np.array([(o.matrix_world@v.co)[:] for v in o.data.vertices])
def setco(o,c): o.data.vertices.foreach_set('co',np.asarray(c,dtype=np.float32).ravel()); o.data.update()
def clean(o):
    """World coordinates in metres, no parent, no modifiers."""
    m=o.matrix_world.copy(); o.modifiers.clear(); o.parent=None; o.data.transform(m); o.matrix_world=Matrix(); return o
b0,rig0,height=human(who); bpy.context.view_layer.update()
ev=b0.evaluated_get(bpy.context.evaluated_depsgraph_get()); me=bpy.data.meshes.new_from_object(ev,preserve_all_data_layers=True,depsgraph=bpy.context.evaluated_depsgraph_get())
full=np.array([(rig0.matrix_world@v.co)[:] for v in me.vertices]); K0=height/np.ptp(full[:,2]); full*=K0
body=bpy.data.objects.new('body',me); bpy.context.scene.collection.objects.link(body)
for g in b0.vertex_groups: 
    if g.name not in body.vertex_groups: body.vertex_groups.new(name=g.name)
setco(body,full)
rig0.data.transform(rig0.matrix_world); rig0.data.transform(Matrix.Scale(K0,4)); rig0.matrix_world=Matrix(); rig=rig0; rig.name=who
bpy.data.objects.remove(b0)
bpy.ops.import_scene.gltf(filepath=f'in/{who}-plain.glb'); old={}
oldrig=next(o for o in bpy.context.selected_objects if o.type=='ARMATURE'); oldrig.data.pose_position='REST'; bpy.context.view_layer.update()
for o in [o for o in bpy.context.selected_objects if o.type=='MESH']:
    old[o.name.replace(who+'.','')]=clean(o)
bpy.data.objects.remove(oldrig)
print(sorted(old))
exec(open(os.environ.get('PARTS','parts.py')).read())
if not HIM:
    import json
    g=lambda v:[round(float(v[0]),4),round(float(v[2]),4),round(float(-v[1]),4)]; B=rig.data.bones; ph=B['pelvis'].head_local; qq=(Matrix.Rotation(-math.pi/2,4,'X')@B['pelvis'].matrix_local).to_quaternion()
    json.dump({'pelvis':[qq.x,qq.y,qq.z,qq.w],'points':[[g(B[f'skirt_{k:02d}_{r}'].head_local-ph) for r in range(3)]+[g(B[f'skirt_{k:02d}_2'].tail_local-ph)] for k in range(SK_N)]},open('out/skirt.json','w'))
# ---- attach, animate, export
parts=[o for o in bpy.data.objects if o.type=='MESH']
for o in parts:
    o.parent=rig; o.matrix_parent_inverse.identity(); o.modifiers.new('Armature','ARMATURE').object=rig
M=np.load(f'out/motion-{who}.npz'); order=[str(x) for x in M['order']]; FPS=30; bpy.context.scene.render.fps=FPS
for pb in rig.pose.bones: pb.rotation_mode='QUATERNION'
rig.animation_data_create()
STEP={'walk':1,'sit_down':1,'stand_up':1}
for clip in sorted(k[:-2] for k in M.files if k.endswith('_q')):
    Q,P=M[clip+'_q'],M[clip+'_p']; n=len(Q); act=bpy.data.actions.new(clip); st=STEP.get(clip,1 if clip.startswith('turn') else 3)
    idx=sorted(set(list(range(0,n,st))+[n-1]))
    def curves(path,data,group):
        for i in range(data.shape[1]):
            fc=act.fcurves.new(path,index=i,action_group=group); fc.keyframe_points.add(len(idx))
            fc.keyframe_points.foreach_set('co',np.column_stack([np.array(idx)+1,data[idx,i]]).ravel()); 
            for kp in fc.keyframe_points: kp.interpolation='LINEAR'
    for j,bn in enumerate(order): curves(f'pose.bones["{bn}"].rotation_quaternion',Q[:,j],bn)
    curves('pose.bones["pelvis"].location',P,'pelvis')
    tr=rig.animation_data.nla_tracks.new(); tr.name=clip; s=tr.strips.new(clip,1,act)
    if hasattr(s,'action_slot') and s.action_slot is None and act.slots: s.action_slot=act.slots[0]
bpy.ops.object.select_all(action='DESELECT'); rig.select_set(True)
for c in rig.children: c.select_set(True)
bpy.context.view_layer.objects.active=rig
bpy.ops.export_scene.gltf(filepath=f'out/{who}-raw.glb',export_format='GLB',use_selection=True,export_apply=True,export_animations=True,export_animation_mode='NLA_TRACKS',export_skins=True,export_morph=False,export_yup=True,export_vertex_color='ACTIVE' if os.environ.get('VC') else 'MATERIAL',export_optimize_animation_size=False,export_force_sampling=False,export_def_bones=False)
print('EXPORTED',os.path.getsize(f'out/{who}-raw.glb'))
