import bpy,addon_utils,sys,os,math,numpy as np,contextlib,io
from mathutils import Vector,Matrix,Quaternion
from mathutils.kdtree import KDTree
bpy.ops.wm.read_factory_settings(use_empty=True)
addon_utils.enable('bl_ext.user_default.mpfb',default_set=True)
from bl_ext.user_default.mpfb.services import HumanService,TargetService
PH={'him':({"gender":1.0,"age":.56,"muscle":.64,"weight":.42,"height":.546,"proportions":.78,"race":{"asian":0,"caucasian":1,"african":0}},[],1.80),
'her':({"gender":0.0,"age":.54,"muscle":.46,"weight":.3,"height":.585,"proportions":.92,"cupsize":.5,"firmness":.65,"race":{"asian":.7,"caucasian":.3,"african":0}},
 [{"target":"measure-waist-circ-decr","value":.55},{"target":"measure-hips-circ-incr","value":.2},{"target":"measure-underbust-circ-decr","value":.2}],1.65)}
def human(who):
    ph,tg,h=PH[who]; info=HumanService._create_default_human_info_dict()
    info.update({"name":who+"0","rig":"game_engine","eyes":"","eyebrows":"","eyelashes":"","teeth":"","tongue":"","hair":"","skin_mhmat":"","clothes":[],"targets":tg,"alternative_materials":{}})
    info["phenotype"].update(ph); st=HumanService.get_default_deserialization_settings(); st["subdiv_levels"]=0
    b=HumanService.deserialize_from_dict(info,st); return b,b.parent,h
