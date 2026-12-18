import sys, os
sys.path.insert(0, os.getcwd())
import numpy as np, grasp, grip_solver as gs, rig, hand_model as hm, grip_geom as gg
from grip_solver import PI, FING
L, R, _, _ = gs.load_hands('cache')
style = sys.argv[sys.argv.index('--') + 1]
kind, SL, SR, st = grasp.specs(style)
for h, S, nm in ((L, SL, 'lead'), (R, SR, 'trail')):
    S = dict(S)
    for off in (0.0,):
        p = gs.construct(h, S['phi'], S['u'], S['alpha'], S['s'], S.get('tau', 0.0), h.pick(*S['anchor']), kind, 0.0)
        p[PI['ring_cup']], p[PI['pinky_cup']] = S.get('cups', (6, 10))
        for f in FING: p[PI[f + '_mcp']], p[PI[f + '_pip']], p[PI[f + '_dip']] = 0, 5, 5
        X, _ = h.posed(p); sd = gg.grip_sd(X, kind)
        out = []
        for b in hm.BONE_ORDER:
            m = h.dom == rig.BI[b]
            out.append(f'{b}:{sd[m].min() * 1000:.1f}')
        print(nm, ' '.join(out))
