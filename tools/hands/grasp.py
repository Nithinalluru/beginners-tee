"""Auto-grasp grip poser (v2): explicit, art-directable palm placement + GraspIt-style finger closing.

For each grip style and hand:
  1. palm frame from explicit grip parameters (contact angle phi around the shaft, finger direction alpha,
     palm roll tau, anchor vertex on the grip surface at u metres below the butt) -- grip_solver.construct
  2. radial clearance: the palm/wrist/thumb-base are pushed off the grip and the other hand until every
     sampled vertex clears by >= GAP
  3. forearm aim (wrist flex/deviation) toward the elbow without new penetration
  4. thumb: penalty solve toward the authored pad target (grip_solver.solve, zero-penetration weighted)
  5. fingers: auto-grasp -- MCP, PIP, DIP close together (velocity ratio), each joint stops the moment
     the links distal to it would come closer than GAP to the grip or the other hand.
By construction nothing penetrates; verify.py re-checks every pose with exact BVH triangle overlap.
Output: cache/poses.json  {grip: {kind, L: [31 params], R: [31 params]}}
"""
import os, sys, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import numpy as np
import hand_model as hm, rig, grip_geom as gg
import grip_solver as gs
from grip_solver import PI, PNAMES, DEG, FING

GAP = 0.00055
JL = {'mcp': (-15, 76), 'pip': (0, 86), 'dip': (0, 62)}

def link_verts(h, f, k, thr=0.05):
    bones = [rig.BI[f'{f}_0{i}'] for i in range(k + 1, 4)]
    W = np.zeros(len(h.V))
    for c in range(4):
        W += np.where(np.isin(h.idx[:, c].astype(int), bones), h.ww[:, c], 0)
    return np.nonzero(W > thr)[0]

def clear_sd(h, p, vid, kind, other):
    X, _ = h.posed(p, vid); sd = gg.grip_sd(X, kind)
    if other is not None: sd = np.minimum(sd, other.sd(X))
    return sd

def autograsp(h, p, f, kind, other, start=(0, 8, 6), vel=(1.0, 1.15, 0.75), lim=None, abd=None, log='', selfobs=None):
    p = p.copy(); names = [f'{f}_mcp', f'{f}_pip', f'{f}_dip']
    tipv = np.nonzero(np.isin(h.dom, [rig.BI[f + '_02'], rig.BI[f + '_03']]))[0][::2]
    def ok(q, vid):
        if clear_sd(h, q, vid, kind, other).min() < GAP: return False
        if selfobs is not None:
            X, _ = h.posed(q, tipv)
            if selfobs.sd(X).min() < GAP: return False
        return True
    for n, a in zip(names, start): p[PI[n]] = a
    if abd is not None: p[PI[f + '_abd']] = abd
    lim = lim or {}
    lims = [lim.get('mcp', JL['mcp']), lim.get('pip', JL['pip']), lim.get('dip', JL['dip'])]
    sets = [link_verts(h, f, k) for k in range(3)]
    # never start inside: open the finger until clear
    for _ in range(40):
        if ok(p, sets[0]): break
        for n in names: p[PI[n]] = max(p[PI[n]] - 3, -10)
    active = [True, True, True]
    for step in (2.0, 0.6, 0.2):
        active = [True, True, True]
        for _ in range(200):
            moved = False
            for k in range(3):
                if not active[k]: continue
                q = p.copy(); q[PI[names[k]]] = min(p[PI[names[k]]] + step * vel[k], lims[k][1])
                if q[PI[names[k]]] == p[PI[names[k]]]: active[k] = False; continue
                if ok(q, sets[k]): p = q; moved = True
                else: active[k] = False
            if not moved: break
    sd_seg = [clear_sd(h, p, np.intersect1d(sets[k], np.nonzero(h.dom == rig.BI[f'{f}_0{k + 1}'])[0]), kind, other).min() for k in range(3)]
    print(f'    [{log} {f}] mcp={p[PI[names[0]]]:.0f} pip={p[PI[names[1]]]:.0f} dip={p[PI[names[2]]]:.0f} gaps(mm)=' + ' '.join(f'{s * 1000:.1f}' for s in sd_seg))
    return p

NONF = [rig.BI[b] for b in hm.BONE_ORDER if not any(b.startswith(f) and not b.endswith('_00') for f in FING) and b not in ('thumb_02', 'thumb_03')]

def palm_place(h, S, kind, other, log=''):
    """Small search over palm roll / finger direction / metacarpal cup that minimises the radial push
    (i.e. keeps the palm skin on the handle), then the push itself."""
    if S.get('search', True):
        best = None
        for dt in S.get('tau_grid', (-12, -6, 0, 6, 12)):
            for da in S.get('alpha_grid', (-8, 0, 8)):
                for cups in S.get('cup_grid', ((0, 0), (4, 6), (8, 12))):
                    T = dict(S); T['tau'] = S.get('tau', 0) + dt; T['alpha'] = S['alpha'] + da; T['cups'] = cups; T['search'] = False
                    q, push = palm_place(h, T, kind, other)
                    e = push + 0.00004 * (dt ** 2 + da ** 2) ** 0.5
                    if best is None or e < best[0]: best = (e, q, push, T)
        print(f'  [{log}] palm search: tau={best[3]["tau"]} alpha={best[3]["alpha"]} cups={best[3]["cups"]} push={best[2] * 1000:.1f}mm')
        return best[1], best[2]
    p = gs.construct(h, S['phi'], S['u'], S['alpha'], S['s'], S.get('tau', 0.0), h.pick(*S['anchor']), kind, S.get('off', 0.0))
    p[PI['ring_cup']], p[PI['pinky_cup']] = S.get('cups', (6, 10))
    for k_, v_ in S.get('thumb0', {}).items(): p[PI[k_]] = v_
    # all fingers open while placing
    for f in FING:
        p[PI[f + '_mcp']], p[PI[f + '_pip']], p[PI[f + '_dip']] = 0, 5, 5
        p[PI[f + '_abd']] = S.get('abd', {}).get(f, 0)
    er = np.array([np.sin(S['phi'] * DEG), 0, np.cos(S['phi'] * DEG)])
    vid = np.nonzero(np.isin(h.dom, NONF))[0][::2]
    push = 0.0
    for _ in range(60):
        m = clear_sd(h, p, vid, kind, other).min()
        if m >= GAP + 0.0001: break
        st = max(GAP + 0.0002 - m, 0.0003); p[3:6] += er * st; push += st
    return p, push

def aim(h, p, fore, kind, other):
    best = None
    wv = np.nonzero(h.dom == rig.BI['wrist'])[0][::3]
    for wf in np.arange(-40, 41, 4):
        for wd in np.arange(-26, 35, 4):
            q = p.copy(); q[PI['wflex']], q[PI['wdev']] = wf, wd
            W, *_ = h.world(q); fd = -W['wrist'][0][:, 1]
            e = (1 - fd @ fore) * 100 + 0.0006 * (wf ** 2 + wd ** 2)
            if best is None or e < best[0]: best = (e, wf, wd)
    cands = []
    for wf in np.arange(-40, 41, 4):
        for wd in np.arange(-26, 35, 4):
            q = p.copy(); q[PI['wflex']], q[PI['wdev']] = wf, wd
            W, *_ = h.world(q); fd = -W['wrist'][0][:, 1]
            cands.append(((1 - fd @ fore) * 100 + 0.0006 * (wf ** 2 + wd ** 2), wf, wd))
    for e, wf, wd in sorted(cands):
        q = p.copy(); q[PI['wflex']], q[PI['wdev']] = wf, wd
        if clear_sd(h, q, wv, kind, other).min() >= GAP:
            W, *_ = h.world(q)
            return q, np.degrees(np.arccos(np.clip(-W['wrist'][0][:, 1] @ fore, -1, 1)))
    return p, -1

def thumb(h, p, S, kind, other, log):
    T = S.get('thumb')
    if not T: return p
    tgts = [(h.pick('thumb_03', 0.55, -1), gs.surf_point(T['phi'], T['u'], kind, T.get('off', 0.0006)), 1.0)]
    if 'u2' in T:
        tgts.append((h.pick('thumb_02', 0.45, -1), gs.surf_point(T['phi'], T['u2'], kind, T.get('off2', T.get('off', 0.0008))), 0.7))
    st = {'penbones': gs.NONFINGER, 'forearm': None, 'surface': [], 'contact': [('thumb_03', 1.0)] if T.get('contact', True) else [],
          'targets': tgts,
          'prior': T.get('prior', {})}
    freet = [PI[n] for n in ('t1_flex', 't1_abd', 't1_roll', 't2_flex', 't3_flex')]
    for w, it in ((1e5, 50), (4e6, 40), (4e8, 60)):
        p = gs.solve(h, p, st, kind, other, iters=it, free=freet, wpen=w, log=f'{log} thumb', verbose=(w == 4e8))
    return p

class Multi:
    """min() of several signed-distance providers (other hand, own palm)."""
    def __init__(self, *objs): self.objs = [o for o in objs if o is not None]
    def sd(self, P):
        out = np.full(len(P), 1.0)
        for o in self.objs: out = np.minimum(out, o.sd(P))
        return out

PALM_GROUP = [rig.BI['palm']]

class SelfObs:
    """Own palm surface (posed) as an obstacle: exact BVH nearest point + face-normal sign."""
    def __init__(self, X, F):
        from mathutils.bvhtree import BVHTree
        self.bvh = BVHTree.FromPolygons(X.tolist(), F.tolist())
    def sd(self, P):
        out = np.full(len(P), 0.01); fn = self.bvh.find_nearest
        for i, q in enumerate(P):
            r = fn(q, 0.01)
            if r[0] is not None:
                loc, nn, _, d = r
                out[i] = d if (q[0] - loc[0]) * nn[0] + (q[1] - loc[1]) * nn[1] + (q[2] - loc[2]) * nn[2] >= 0 else -d
        return out

def self_palm(h, p):
    """Own palm (posed) as an obstacle so curled fingers never sink into it."""
    X, _ = h.posed(p)
    keep = np.all(np.isin(h.dom[h.F], PALM_GROUP), axis=1)
    return SelfObs(X, h.F[keep])

def _tri(h, f, segs=('01', '02', '03')):
    return np.all(np.isin(h.dom[h.F], [rig.BI[f'{f}_{s}'] for s in segs]), 1)

def finger_overlaps(h, p, pairs):
    from mathutils.bvhtree import BVHTree
    X, _ = h.posed(p); out = {}
    for a, b in pairs:
        n = 0
        for x, y in ((a, b), (b, a)):   # distal two phalanges of one finger vs the whole neighbour finger
            A = h.F[_tri(h, x, ('02', '03'))]; B = h.F[_tri(h, y)]
            n += len(BVHTree.FromPolygons(X.tolist(), A.tolist()).overlap(BVHTree.FromPolygons(X.tolist(), B.tolist())))
        if n: out[(a, b)] = n
    return out

ADJ = [('index', 'middle'), ('middle', 'ring'), ('ring', 'pinky')]

def spread_fix(h, p, S, kind, other, log, fingers=FING, rounds=10):
    """Exact-overlap resolver for side-by-side fingers: spread the abduction of a colliding pair by 1.5 deg each
    and re-close both fingers, until adjacent fingers no longer intersect."""
    abd = dict(S.get('abd', {}))
    for f in FING: abd[f] = S.get('fingers', {}).get(f, {}).get('abd', abd.get(f, 0))
    for _ in range(rounds):
        ov = finger_overlaps(h, p, [(a, b) for a, b in ADJ if a in fingers and b in fingers])
        if not ov: break
        for (a, b), n in ov.items():
            abd[a] = max(abd[a] - 1.5, -18); abd[b] = min(abd[b] + 1.5, 18)
            for f in (a, b):
                F = S.get('fingers', {}).get(f, {})
                p = autograsp(h, p, f, kind, other, selfobs=self_palm(h, p), start=F.get('start', (0, 8, 6)), vel=F.get('vel', (1.0, 1.15, 0.75)),
                              lim=F.get('lim'), abd=abd[f], log=log + ' spread')
    print(f'  [{log}] spread fix -> abd {abd} residual {finger_overlaps(h, p, ADJ)}')
    S['abd'] = abd
    for f in FING:
        if 'abd' in S.get('fingers', {}).get(f, {}): S['fingers'][f]['abd'] = abd[f]
    return p

def pose_hand(h, S, kind, other, log, fingers=FING):
    t0 = time.time()
    p, push = palm_place(h, S, kind, other, log)
    p, ferr = aim(h, p, hm.nrm(gg.to_grip(gg.BODY['full' if kind == 'full' else 'putt'][S['elbow']], kind)), kind, other)
    print(f'  [{log}] palm push={push * 1000:.1f}mm forearm err={ferr:.0f}deg wrist=({p[PI["wflex"]]:.0f},{p[PI["wdev"]]:.0f})')
    p = thumb(h, p, S, kind, other, log)
    sp = self_palm(h, p)
    for f in fingers:
        F = S.get('fingers', {}).get(f, {})
        p = autograsp(h, p, f, kind, other, selfobs=sp, start=F.get('start', (0, 8, 6)), vel=F.get('vel', (1.0, 1.15, 0.75)),
                      lim=F.get('lim'), abd=F.get('abd', S.get('abd', {}).get(f, 0)), log=log)
    p = spread_fix(h, p, S, kind, other, log, fingers=fingers)
    print(f'  [{log}] {time.time() - t0:.1f}s')
    return p

# ---------------------------------------------------------------- grip library (grip space, see grip_geom)
def specs(style):
    """Returns (kind, lead spec, trail spec, order). phi = direction the BACK of the hand faces (deg from the
    top of the grip toward the target). Neutral full-swing values follow Coach Marcus audit §2.2."""
    full = style in ('interlock', 'overlap', 'tenfinger', 'choke_down')
    if full:
        choke = 0.038 if style == 'choke_down' else 0.0
        st = 'overlap' if style == 'choke_down' else style
        lead = dict(phi=62, u=0.016 + choke, alpha=58, s=+1, tau=0, anchor=('palm', 0.070, -1, 0.020), cups=(9, 14),
                    elbow='lead_elbow', abd={'index': -6 if st == 'interlock' else (-5 if style == 'choke_down' else -2), 'middle': 4 if st == 'interlock' else 0, 'ring': 1, 'pinky': 3},
                    thumb=dict(phi=-24, u=0.088 + choke, off=0.0024 if style == 'choke_down' else 0.0008), fingers={})
        trail = dict(phi=-98, u={'interlock': 0.106, 'overlap': 0.108, 'tenfinger': 0.128}[st] + choke, alpha=70, s=-1, tau=0,
                     anchor=('palm', 0.080, -1, 0.0), cups=(3, 5), elbow='trail_elbow', search=False,
                     abd={'index': -10, 'middle': -2, 'ring': 0, 'pinky': 4},
                     thumb=dict(phi=30, u={'interlock': 0.106, 'overlap': 0.108, 'tenfinger': 0.128}[st] + 0.046 + choke), fingers={})
        if st == 'overlap': trail['fingers']['pinky'] = dict(start=(10, 14, 10), lim={'mcp': (-10, 52), 'pip': (0, 66), 'dip': (0, 48)})
        if st == 'interlock': trail['fingers']['pinky'] = dict(start=(6, 10, 8), abd=12, lim={'mcp': (-10, 62), 'pip': (0, 74), 'dip': (0, 54)})
        return 'full', lead, trail, st
    return 'putt', None, None, style

def run_full(style, L, R):
    kind, SL, SR, st = specs(style)
    pL = pose_hand(L, SL, kind, None, f'{style} lead', fingers=FING)
    oL = gs.Other(L.posed(pL)[0], L.F)
    pR = pose_hand(R, SR, kind, oL, f'{style} trail')
    return kind, pL, pR

def resolve_hands(L, pL, R, pR, kind, log='', rounds=40):
    """Final exact check between the two hands (BVH triangle overlap). Any finger involved in an overlap is
    opened a little (MCP/PIP/DIP -3 deg; it moves away from the grip, so no new grip contact can appear);
    palm-on-palm overlap pushes the later-placed trail hand 0.3 mm off the grip axis."""
    from mathutils.bvhtree import BVHTree
    from collections import Counter
    for it in range(rounds):
        XL, _ = L.posed(pL); XR, _ = R.posed(pR)
        ov = BVHTree.FromPolygons(XL.tolist(), L.F.tolist()).overlap(BVHTree.FromPolygons(XR.tolist(), R.F.tolist()))
        if not ov: print(f'  [{log}] hands clear after {it} fixes'); return pL, pR
        cl = Counter(hm.BONE_ORDER[L.dom[L.F[i][0]]] for i, _ in ov); cr = Counter(hm.BONE_ORDER[R.dom[R.F[j][0]]] for _, j in ov)
        moved = False
        for h, p, c in ((L, pL, cl), (R, pR, cr)):
            for f in FING:
                if any(b.startswith(f) and not b.endswith('_00') for b in c):
                    for k in ('mcp', 'pip', 'dip'): p[PI[f'{f}_{k}']] = max(p[PI[f'{f}_{k}']] - 3, -10)
                    moved = True
            if any(b.startswith('thumb') for b in c):
                p[PI['t3_flex']] -= 3; p[PI['t2_flex']] -= 2; moved = True
        if not moved:
            c = pR[3:6]; d = np.array([c[0], 0, c[2]]); d /= max(np.linalg.norm(d), 1e-9); pR[3:6] += d * 0.0003
    print(f'  [{log}] WARNING residual hand-hand overlaps'); return pL, pR

def main(cache, jobs):
    L, R, _, _ = gs.load_hands(cache)
    path = os.path.join(cache, 'poses.json')
    out = json.load(open(path)) if os.path.exists(path) else {}
    for g in jobs:
        t0 = time.time()
        if g in ('interlock', 'overlap', 'tenfinger', 'choke_down'): k, pL, pR = run_full(g, L, R)
        else:
            import putter_specs; k, pL, pR = putter_specs.run(g, L, R)
        pL, pR = resolve_hands(L, pL, R, pR, k, log=g)
        out[g] = {'kind': k, 'L': [float(x) for x in pL], 'R': [float(x) for x in pR]}
        json.dump(out, open(path, 'w'), indent=1)
        print(f'[grasp] {g} done in {time.time() - t0:.0f}s')

if __name__ == '__main__':
    HERE = os.path.dirname(os.path.abspath(__file__))
    main(os.path.join(HERE, 'cache'), os.environ.get('GRIPS', 'interlock').split(','))
