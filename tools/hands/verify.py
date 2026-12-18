"""Zero-clipping verifier: blender -b --factory-startup --python tools/hands/verify.py
For every grip style x strength sample (exactly the transforms the studio applies):
  * grip clearance: min signed distance of every skinned vertex to the analytic grip surface (the rendered
    grip is an inscribed polygon, so >= 0 here means no visible clipping),
  * hand-vs-hand: exact triangle/triangle overlap (BVHTree.overlap),
  * finger-vs-rest-of-hand within each hand: exact triangle overlap of every finger's middle+distal
    phalanges against the palm and the other fingers (adjacent-joint skin is excluded).
Writes tools/hands/cache/verify.json and prints a table."""
import os, sys, json
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
from mathutils.bvhtree import BVHTree
import hand_model as hm, rig, grip_geom as gg, grip_solver as gs
import export_glb as ex
from grip_solver import DEG
CACHE = os.path.join(HERE, 'cache')
L, R, _, _ = gs.load_hands(CACHE)
P = json.load(open(os.path.join(CACHE, 'poses.json')))
D = None

def bvh(X, F): return BVHTree.FromPolygons(X.tolist(), F.tolist())

def self_hits(h, X):
    hits = 0
    for f in ('thumb', 'index', 'middle', 'ring', 'pinky'):
        own = [rig.BI[b] for b in hm.BONE_ORDER if b.startswith(f)]
        dist = [rig.BI[f + '_02'], rig.BI[f + '_03']]
        fd = h.dom[h.F]
        A = np.all(np.isin(fd, dist), 1)
        # rest of the hand, excluding this finger and the palm skin right at its own root
        Bm = ~np.any(np.isin(fd, own), 1)
        if f in ('ring', 'pinky'): Bm &= ~np.any(np.isin(fd, [rig.BI[f + '_00']]), 1)
        if f == 'thumb': Bm &= ~np.any(np.isin(fd, [rig.BI['palm']]), 1) | True
        FA, FB = h.F[A], h.F[Bm]
        if len(FA) == 0 or len(FB) == 0: continue
        ov = bvh(X, FA).overlap(bvh(X, FB))
        hits += len(ov)
    return hits

rows = []
for g, e in P.items():
    kind = e['kind']; XL, _ = L.posed(np.array(e['L'])); XR, _ = R.posed(np.array(e['R']))
    sL = self_hits(L, XL); sR = self_hits(R, XR)
    if kind == 'full': samples = [(a, 0.0, 0.0) for a in (-1.0, -0.5, 0.0, 0.5, 1.0)]
    else:
        samples = [(0.0, 0.0, 0.0)]   # putter grips are locked neutral in the studio (palms parallel to the face, SW-GRIP-08)
    for s, dL, dR in samples:
        a = s * (ex.STRENGTH_DEG if kind == 'full' else ex.PUTT_MAX)
        M = ex.ry(-a * DEG)
        YL = XL @ M.T; YR = XR @ M.T
        for Y, d, X0 in ((YL, dL, XL), (YR, dR, XR)):
            if d:
                c = X0.mean(0); n = M @ np.array([c[0], 0, c[2]]); n /= np.linalg.norm(n); Y += n * d
        gmin = min(gg.grip_sd(YL, kind).min(), gg.grip_sd(YR, kind).min())
        hh = len(bvh(YL, L.F).overlap(bvh(YR, R.F)))
        rows.append({'grip': g, 'strength': round(s, 3), 'rot_deg': round(float(a), 2), 'grip_clear_mm': round(float(gmin) * 1000, 3),
                     'hand_hand_tri_overlaps': hh, 'self_overlaps_L': sL, 'self_overlaps_R': sR})
        print(f'{g:16s} s={s:+.2f} rot={a:+6.1f}  grip_clear={gmin*1000:+.2f}mm  hand-hand={hh}  self L/R={sL}/{sR}')
json.dump(rows, open(os.path.join(CACHE, 'verify.json'), 'w'), indent=1)
bad = [r for r in rows if r['grip_clear_mm'] < 0 or r['hand_hand_tri_overlaps'] or r['self_overlaps_L'] or r['self_overlaps_R']]
print(f'[verify] {len(rows)} states, {len(bad)} with clipping')
