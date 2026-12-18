import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import grip_solver as gs, grip_geom as gg, rig
L, R, _, _ = gs.load_hands(os.path.join(HERE, 'cache'))
P = json.load(open(os.path.join(HERE, 'cache', 'params.json')))['interlock']
for nm, h, key in (('lead', L, 'L'), ('trail', R, 'R')):
    p = np.array(P[key]); X, W = h.posed(p)
    Bm = gg.address_basis('full')
    pr = lambda v: np.round(v, 3).tolist()
    print(nm, 'centroid grip', pr(X.mean(0)), 'golfer', pr(Bm @ X.mean(0)))
    for b in ('palm', 'thumb_03', 'index_01', 'pinky_01', 'wrist'):
        print('   ', b, 'pos', pr(W[b][1]), 'y', pr(W[b][0][:, 1]), 'z(dorsal)', pr(W[b][0][:, 2]))
