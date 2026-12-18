"""Beginner's Tee hands pipeline (headless Blender 4.5 LTS).

  blender -b --factory-startup -P tools/hands/build_hands.py -- [sculpt] [solve] [export] [render]

sculpt : SDF sculpt (hand_model.py) -> OpenVDB level-set meshing -> Blender decimation -> skin weights
         -> tools/hands/cache/hand_{bare,glove}.npz (right-hand space)
solve  : grip contact solver (grip_solver.py) -> tools/hands/cache/poses.json
export : skinned glTF 2.0 (both hands + full-swing grip + putter grip) -> public/models/hands-raw.glb
         (then node tools/hands/compress.mjs -> public/models/hands.glb, meshopt + quantized)
render : Cycles QA stills -> /workspace/beginners-tee-qa/v3/m2-hands/blender/
"""
import sys, os, time, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import bpy
import hand_model as hm
import rig

CACHE = os.path.join(HERE, 'cache'); os.makedirs(CACHE, exist_ok=True)
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['sculpt', 'solve', 'export']
TARGET_TRIS = int(os.environ.get('HAND_TRIS', '36000'))

def vdb_mesh(D, lo, h):
    import openvdb as vdb
    G = vdb.FloatGrid(); G.copyFromArray(D)
    pts, tris, quads = G.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    return lo + pts.astype(np.float64) * h, quads

def blender_decimate(V, Q, target):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    me = bpy.data.meshes.new('h'); me.from_pydata(V.tolist(), [], Q.tolist()); me.validate(); me.update()
    ob = bpy.data.objects.new('h', me); bpy.context.scene.collection.objects.link(ob)
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m = ob.modifiers.new('tri', 'TRIANGULATE')
    bpy.ops.object.modifier_apply(modifier='tri')
    ntri = len(me.polygons)
    m = ob.modifiers.new('dec', 'DECIMATE'); m.decimate_type = 'COLLAPSE'; m.ratio = min(1.0, target / ntri)
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='dec')
    # light relax to even out triangle shapes without losing creases
    m = ob.modifiers.new('sm', 'SMOOTH'); m.factor = 0.25; m.iterations = 1
    bpy.ops.object.modifier_apply(modifier='sm')
    me = ob.data
    Vn = np.array([v.co[:] for v in me.vertices]); Fn = np.array([p.vertices[:] for p in me.polygons], dtype=np.int64)
    # orient outward: SDF negative inside -> OpenVDB winding; check by signed volume
    vol = np.einsum('ij,ij->i', Vn[Fn[:, 0]], np.cross(Vn[Fn[:, 1]], Vn[Fn[:, 2]])).sum() / 6
    if vol < 0: Fn = Fn[:, ::-1].copy()
    return Vn, Fn

def sample_grid(G, lo, h, V):
    i = np.clip(np.round((V - lo) / h).astype(int), 0, np.array(G.shape) - 1)
    return G[i[:, 0], i[:, 1], i[:, 2]]

def owner_of(OWN, lo, h, V):
    """Nearest bone label: search a small neighbourhood for a labelled voxel."""
    o = sample_grid(OWN, lo, h, V).astype(np.int64)
    for r in (1, 2, 3, 4):
        bad = o < 0
        if not bad.any(): break
        for dv in ((r,0,0),(-r,0,0),(0,r,0),(0,-r,0),(0,0,r),(0,0,-r)):
            oo = sample_grid(OWN, lo, h, V[bad] + np.array(dv) * h)
            fix = (oo >= 0) & (o[bad] < 0); tmp = o[bad]; tmp[fix] = oo[fix]; o[bad] = tmp
    return o

def sculpt():
    B = hm.build_skeleton(); P = hm.build_prims(B)
    for kind in ('bare', 'glove'):
        t0 = time.time(); glove = kind == 'glove'
        D, OWN, lo, h = hm.evaluate(B, P, h=float(os.environ.get('SDF_H', '0.00045')), glove=glove)
        V, Q = vdb_mesh(D, lo, h)
        Vd, F = blender_decimate(V, Q, TARGET_TRIS)
        own = owner_of(OWN, lo, h, Vd)
        idx, ww = rig.skin_weights(B, Vd, own)
        idx, ww = rig.smooth_weights(F, idx, ww, len(hm.BONE_ORDER), iters=3, lam=0.5)
        reg, tint = hm.regions(B, Vd, glove)
        # forearm fade toward the cut end (wrist frame y: 0 at the end, 1 by 4.5 cm)
        yw = B['wrist'].to_local(Vd)[:, 1]
        fade = np.clip((yw - 0.004) / 0.045, 0, 1)
        np.savez_compressed(os.path.join(CACHE, f'hand_{kind}.npz'), V=Vd, F=F, own=own, idx=idx, ww=ww, reg=reg, tint=tint, fade=fade)
        print(f'[sculpt] {kind}: {len(Vd)} verts {len(F)} tris  ({time.time() - t0:.1f}s)')

if __name__ == '__main__':
    if 'sculpt' in ARGS: sculpt()
    if 'solve' in ARGS:
        import grip_solver; grip_solver.main(CACHE)
    if 'export' in ARGS:
        import export_glb; export_glb.main(CACHE, os.path.join(HERE, '..', '..', 'public', 'models', 'hands-raw.glb'))
    if 'render' in ARGS:
        import render_qa; render_qa.main(CACHE)
