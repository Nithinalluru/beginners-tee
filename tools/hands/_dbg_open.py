import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import grip_solver as gs, grip_geom as gg
L, R, _, _ = gs.load_hands(os.path.join(HERE, 'cache'))
A = L.pick('pinky_01', 0.10, -1); Bi = L.pick('index_02', 0.50, -1)
pL = gs.construct(L, 55, 0.048, 61, +1, 0, A, 'full')
XL, W = L.posed(pL)
print('A', np.round(XL[A], 4), 'sd', gg.grip_sd(XL[[A]], 'full'), 'B', np.round(XL[Bi], 4), 'sd', gg.grip_sd(XL[[Bi]], 'full'))
sd = gg.grip_sd(XL, 'full'); print('min sd', sd.min(), 'pen count', (sd < 0).sum())
Ar = R.pick('palm', 0.086, -1, xu=0.002)
pR = gs.construct(R, -90, 0.13, 52, -1, 0, Ar, 'full')
P = json.load(open(os.path.join(HERE, 'cache', 'params.json')))
P['debug'] = {'kind': 'full', 'L': pL.tolist(), 'R': pR.tolist()}
json.dump(P, open(os.path.join(HERE, 'cache', 'params.json'), 'w'))
