import sys, os, math
import numpy as np, bpy
from mathutils import Vector
d = np.load(sys.argv[sys.argv.index('--')+1]); out = sys.argv[sys.argv.index('--')+2]
pts, quads = d['pts'], d['quads']
bpy.ops.wm.read_factory_settings(use_empty=True)
me = bpy.data.meshes.new('h'); me.from_pydata(pts.tolist(), [], quads.tolist()); me.update()
ob = bpy.data.objects.new('h', me); bpy.context.scene.collection.objects.link(ob)
for p in me.polygons: p.use_smooth = True
mat = bpy.data.materials.new('clay'); mat.use_nodes = True
bs = mat.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (0.30,0.31,0.33,1); bs.inputs['Roughness'].default_value = 0.6
me.materials.append(mat)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 24; sc.cycles.use_denoising = True
sc.render.resolution_x = 700; sc.render.resolution_y = 700
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.05,0.07,0.06,1)
def light(loc, e):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = 0.3; o = bpy.data.objects.new('l', l); o.location = loc
    sc.collection.objects.link(o); o.rotation_euler = (Vector((0,0.06,0)) - Vector(loc)).to_track_quat('-Z','Y').to_euler()
light((0.3,-0.2,0.5), 9); light((-0.4,0.3,0.2), 3); light((0,0.5,-0.4), 4)
cam = bpy.data.cameras.new('c'); cam.lens = 85; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); sc.camera = co
views = {'dorsal': (0.05,0.05,0.55), 'palmar': (0.05,0.05,-0.55), 'thumbside': (-0.5,0.05,0.12), 'tip': (0.1,0.5,0.25)}
for nm, loc in views.items():
    co.location = loc; tgt = Vector((0,0.065,0)); co.rotation_euler = (tgt - Vector(loc)).to_track_quat('-Z','Y').to_euler()
    sc.render.filepath = out + '_' + nm + '.png'; bpy.ops.render.render(write_still=True)
