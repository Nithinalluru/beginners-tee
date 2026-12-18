import sys, os, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np, bpy, openvdb as vdb
import hand_model as hm
t0 = time.time()
B = hm.build_skeleton(); P = hm.build_prims(B)
glove = '--glove' in sys.argv
D, OWN, lo, h = hm.evaluate(B, P, h=float(os.environ.get('H', '0.0005')), glove=glove)
print('SDF', D.shape, time.time() - t0)
G = vdb.FloatGrid(); G.copyFromArray(D)
pts, tris, quads = G.convertToPolygons(isovalue=0.0, adaptivity=float(os.environ.get('AD','0.0')))
pts = lo + pts.astype(np.float64) * h
print('MESH', pts.shape, tris.shape, quads.shape, time.time() - t0)
np.savez('/tmp/handtest.npz', pts=pts, tris=tris, quads=quads)
