"""Quick posed-preview renders (Cycles) for solver iteration: blender -b -P _preview.py -- grip out.png"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np, bpy
from mathutils import Vector
import grip_solver as gs, grip_geom as gg
args = sys.argv[sys.argv.index('--') + 1:]
grip, out = args[0], args[1]
L, R, _, _ = gs.load_hands(os.path.join(HERE, 'cache'))
P = json.load(open(os.path.join(HERE, 'cache', 'params.json')))[grip]
XL, _ = L.posed(np.array(P['L'])); XR, _ = R.posed(np.array(P['R']))
GV, GF = gg.grip_mesh(P['kind'])
Bm = gg.address_basis(P['kind']); T = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0.0]]) @ Bm  # grip -> golfer -> Blender Z-up
XL = XL @ T.T; XR = XR @ T.T; GV = GV @ T.T
bl = lambda v: Vector((v[0], -v[2], v[1]))
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
PAL = {'thumb': (0.85, 0.15, 0.1), 'index': (0.95, 0.6, 0.1), 'middle': (0.2, 0.7, 0.2), 'ring': (0.15, 0.4, 0.9), 'pinky': (0.6, 0.2, 0.8)}
def vcols(h):
    import hand_model as hm2
    names = hm2.BONE_ORDER; C = np.full((len(h.V), 3), 0.75)
    for i, b in enumerate(names):
        for k, c in PAL.items():
            if b.startswith(k) and not b.endswith('_00'): C[h.dom == i] = c
    return C
def mk(name, V, F, col, rough, alpha=1.0, vc=None):
    me = bpy.data.meshes.new(name); me.from_pydata(V.tolist(), [], F.tolist()); me.update()
    for p in me.polygons: p.use_smooth = True
    ob = bpy.data.objects.new(name, me); sc.collection.objects.link(ob)
    m = bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough
    if alpha < 1: b.inputs['Alpha'].default_value = alpha
    if vc is not None:
        a = me.color_attributes.new('vc', 'FLOAT_COLOR', 'POINT')
        for i, c in enumerate(vc): a.data[i].color = (*c, 1)
        at = m.node_tree.nodes.new('ShaderNodeAttribute'); at.attribute_name = 'vc'
        m.node_tree.links.new(at.outputs['Color'], b.inputs['Base Color'])
    me.materials.append(m); return ob
only = args[2] if len(args) > 2 else 'both'
if only in ('both', 'lead'): mk('L', XL, L.F, (0.80, 0.78, 0.74), 0.6, vc=vcols(L) if 'col' in args else None)
if only in ('both', 'trail'): mk('R', XR, R.F, (0.075, 0.078, 0.085), 0.75, vc=vcols(R) * 0.6 if 'col' in args else None)
mk('G', GV, GF, (0.02, 0.02, 0.022), 0.8)
sc.render.engine = 'CYCLES'; sc.cycles.samples = 20; sc.cycles.use_denoising = True
sc.render.resolution_x = 640; sc.render.resolution_y = 640
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.25, 0.27, 0.26, 1)
ctr = Vector((T @ np.array([0, -0.09, 0])).tolist())
def light(loc, e):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = 0.3; o = bpy.data.objects.new('l', l); o.location = loc
    sc.collection.objects.link(o); o.rotation_euler = (ctr - Vector(loc)).to_track_quat('-Z', 'Y').to_euler()
light((0.3, 0.2, 0.5), 12); light((-0.4, 0.0, 0.3), 5); light((0.0, -0.3, -0.5), 4)
cam = bpy.data.cameras.new('c'); cam.lens = 75; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
body = gg.BODY['full' if P['kind'] == 'full' else 'putt']
views = {'pov': bl(np.array(body['eye']) * 0.75), 'faceon': ctr + bl((0.0, 0.10, 0.55)), 'dtl': ctr + bl((-0.55, 0.12, 0.02)),
         'under': ctr + bl((0.15, -0.35, 0.35))}
files = []
for nm, loc in views.items():
    co.location = loc; co.rotation_euler = (ctr - loc).to_track_quat('-Z', 'Y').to_euler()
    f = out + '_' + nm + '.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True); files.append(f)
