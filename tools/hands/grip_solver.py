"""Grip contact solver.

For every grip style it poses the lead (gloved) and trail (bare) hands on the fixed grip:
  * initial placement from the open-palm grip line (full swing: lead diagonal from the base of the
    pinky to the middle pad of the index; putter: up the lifeline),
  * coordinate-descent over 31 parameters per hand (palm pose, wrist, 4x[MCP flex/abduction, PIP, DIP],
    metacarpal cup, thumb CMC flex/abduction/roll, thumb MCP/IP),
  * objective = zero penetration of the grip and of the other hand (sampled skinned mesh, BVH), tight
    pad contact on the listed segments, anatomical landmark targets (Coach Marcus audit §2.2–2.4),
    forearm direction toward the elbow, and a natural-joint prior.
Writes cache/poses.json (bone-local quaternions + wrist transform per hand per grip).
"""
import os, json, time
import numpy as np
from mathutils.bvhtree import BVHTree
import hand_model as hm, rig, grip_geom as gg

DEG = np.pi / 180

def rx(a):
    c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def ry(a):
    c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
def rz(a):
    c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def rotvec(v):
    th = np.linalg.norm(v)
    return np.eye(3) if th < 1e-12 else hm.rot_axis(v / th, th)
def to_rotvec(R):
    th = np.arccos(np.clip((np.trace(R) - 1) / 2, -1, 1))
    if th < 1e-9: return np.zeros(3)
    w = np.array([R[2, 1] - R[1, 2], R[0, 2] - R[2, 0], R[1, 0] - R[0, 1]]) / (2 * np.sin(th))
    return w * th
def quat(R):
    t = np.trace(R)
    if t > 0:
        s = np.sqrt(t + 1) * 2; w = s / 4; x = (R[2, 1] - R[1, 2]) / s; y = (R[0, 2] - R[2, 0]) / s; z = (R[1, 0] - R[0, 1]) / s
    elif R[0, 0] > R[1, 1] and R[0, 0] > R[2, 2]:
        s = np.sqrt(1 + R[0, 0] - R[1, 1] - R[2, 2]) * 2; w = (R[2, 1] - R[1, 2]) / s; x = s / 4; y = (R[0, 1] + R[1, 0]) / s; z = (R[0, 2] + R[2, 0]) / s
    elif R[1, 1] > R[2, 2]:
        s = np.sqrt(1 + R[1, 1] - R[0, 0] - R[2, 2]) * 2; w = (R[0, 2] - R[2, 0]) / s; x = (R[0, 1] + R[1, 0]) / s; y = s / 4; z = (R[1, 2] + R[2, 1]) / s
    else:
        s = np.sqrt(1 + R[2, 2] - R[0, 0] - R[1, 1]) * 2; w = (R[1, 0] - R[0, 1]) / s; x = (R[0, 2] + R[2, 0]) / s; y = (R[1, 2] + R[2, 1]) / s; z = s / 4
    q = np.array([x, y, z, w]); return q / np.linalg.norm(q)

FING = ['index', 'middle', 'ring', 'pinky']
PNAMES = (['rv0', 'rv1', 'rv2', 'tx', 'ty', 'tz', 'wflex', 'wdev'] +
          [f'{f}_{k}' for f in FING for k in ('mcp', 'abd', 'pip', 'dip')] + ['ring_cup', 'pinky_cup'] +
          ['t1_flex', 't1_abd', 't1_roll', 't2_flex', 't3_flex'])
PI = {n: i for i, n in enumerate(PNAMES)}
ANG = slice(6, None)
# natural prior (deg) and limits
PRIOR = {'wflex': 0, 'wdev': 0, 'ring_cup': 6, 'pinky_cup': 10, 't1_flex': 10, 't1_abd': 0, 't1_roll': 0, 't2_flex': 10, 't3_flex': 10}
for f in FING: PRIOR.update({f'{f}_mcp': 50, f'{f}_abd': 0, f'{f}_pip': 60, f'{f}_dip': 30})
LIM = {'wflex': (-50, 45), 'wdev': (-30, 38), 'ring_cup': (-5, 18), 'pinky_cup': (-5, 25),
       't1_flex': (-25, 45), 't1_abd': (-35, 35), 't1_roll': (-35, 35), 't2_flex': (-15, 70), 't3_flex': (-20, 85)}
for f in FING: LIM.update({f'{f}_mcp': (-15, 95), f'{f}_abd': (-18, 18), f'{f}_pip': (0, 110), f'{f}_dip': (0, 85)})

class Hand:
    def __init__(self, side, data, B):
        self.side = side; self.B = B; self.RL = rig.rest_local(B)
        self.V = data['V']; self.F = data['F']; self.idx = data['idx']; self.ww = data['ww']
        self.hs = -1.0 if side == 'R' else 1.0        # abduction sign: + = toward the ulnar side
        dom = self.idx[:, 0].astype(int); self.dom = dom
        self.dom_w = self.ww[:, 0]
        n = len(self.V); rng = np.random.default_rng(3)
        self.sample = np.sort(rng.choice(n, size=min(n, 6500), replace=False))
        self.local = {b: B[b].to_local(self.V) for b in hm.BONE_ORDER}
    def xu(self, b):  # local x expressed as "toward ulnar"
        return self.local[b][:, 0] * (1.0 if self.side == 'R' else -1.0)
    def pick(self, bone, t, side=-1, xu=0.0, band=0.14):
        """Surface vertex on 'bone' at fraction t along it; side -1 palmar, +1 dorsal; xu lateral (m, + ulnar)."""
        L = self.B[bone].length; loc = self.local[bone]
        m = (self.dom == rig.BI[bone]) & (np.abs(loc[:, 1] / L - t) < band)
        if bone == 'palm':
            m = (np.abs(loc[:, 1] - t) < 0.006) & (self.dom == rig.BI[bone])
        cand = np.nonzero(m)[0]
        score = side * loc[cand, 2] - 1.5 * np.abs(self.xu(bone)[cand] - xu)
        return int(cand[np.argmax(score)])
    def bone_verts(self, bone, palmar=True, wmin=0.55):
        m = (self.dom == rig.BI[bone]) & (self.dom_w > wmin)
        if palmar: m &= self.local[bone][:, 2] < 0.0
        return np.nonzero(m)[0]

    def decode(self, p):
        loc = {}
        d_palm = rx(-p[PI['wflex']] * DEG) @ rz(p[PI['wdev']] * DEG * self.hs)
        loc['palm'] = d_palm
        for f in FING:
            loc[f + '_01'] = rx(-p[PI[f + '_mcp']] * DEG) @ rz(p[PI[f + '_abd']] * DEG * self.hs)  # + = toward the ulnar side (verified by exact overlap test)
            loc[f + '_02'] = rx(-p[PI[f + '_pip']] * DEG); loc[f + '_03'] = rx(-p[PI[f + '_dip']] * DEG)
        loc['ring_00'] = rx(-p[PI['ring_cup']] * DEG) @ ry(-p[PI['ring_cup']] * 0.6 * DEG * self.hs)
        loc['pinky_00'] = rx(-p[PI['pinky_cup']] * DEG) @ ry(-p[PI['pinky_cup']] * 0.6 * DEG * self.hs)
        loc['thumb_01'] = rz(-p[PI['t1_abd']] * DEG * self.hs) @ rx(-p[PI['t1_flex']] * DEG) @ ry(p[PI['t1_roll']] * DEG * self.hs)
        loc['thumb_02'] = rx(-p[PI['t2_flex']] * DEG); loc['thumb_03'] = rx(-p[PI['t3_flex']] * DEG)
        Rp = rotvec(p[0:3]); tp = p[3:6]
        R0, t0 = self.RL['palm']
        Rw = Rp @ (R0 @ d_palm).T; tw = tp - Rw @ t0
        return loc, Rw, tw
    def world(self, p):
        loc, Rw, tw = self.decode(p)
        return rig.fk(self.B, self.RL, loc, Rw, tw), loc, Rw, tw
    def posed(self, p, which=None):
        W, *_ = self.world(p); M = rig.skin_matrices(self.B, W)
        if which is None: return rig.lbs(self.V, self.idx, self.ww, M), W
        return rig.lbs(self.V[which], self.idx[which], self.ww[which], M), W

def line_place(h, A, B, phi, uA, kind, gap=0.0006, nflip=1.0):
    """Palm pose that lays the open hand's A->B line along the grip (A nearer the butt) at angle phi."""
    A0 = h.V[A]; B0 = h.V[B]; d0 = hm.nrm(B0 - A0)
    n0 = -h.B['palm'].R[:, 2]; n0 = hm.nrm(n0 - d0 * (n0 @ d0))
    er = np.array([np.sin(phi * DEG), 0.0, np.cos(phi * DEG)])
    src = np.stack([d0, n0, np.cross(d0, n0)], 1); dst = np.stack([[0, -1.0, 0], -er, np.cross([0, -1.0, 0], -er)], 1)
    R = dst @ src.T
    target = surf_point(phi, uA, kind, gap)
    t = target - R @ A0
    Rp = R @ h.B['palm'].R; tp = R @ h.B['palm'].head + t
    p = np.zeros(len(PNAMES)); p[0:3] = to_rotvec(Rp); p[3:6] = tp
    for f in FING: p[PI[f + '_mcp']] = 0; p[PI[f + '_pip']] = 0; p[PI[f + '_dip']] = 0
    return p

def surf_point(phi, u, kind, off=0.0):
    d = np.array([np.sin(phi * DEG), 0.0, np.cos(phi * DEG)])
    lo, hi = 0.0, 0.05
    for _ in range(40):
        m = (lo + hi) / 2; s = gg.grip_sd(np.array([d * m + [0, -u, 0]]), kind)[0]
        lo, hi = (m, hi) if s < 0 else (lo, m)
    return d * (lo + off) + np.array([0, -u, 0])

class Other:
    """Signed distance to an already-posed hand: exact BVH distances sampled on a 1.2 mm grid
    (trilinear lookup), clamped to ±8 mm. Final verification uses exact triangle overlap tests."""
    def __init__(self, V, F, h=0.0012, clamp=0.008):
        self.bvh = BVHTree.FromPolygons(V.tolist(), F.tolist())
        self.lo = V.min(0) - 0.012; hi = V.max(0) + 0.012; self.h = h
        n = np.ceil((hi - self.lo) / h).astype(int) + 1; self.n = n
        G = np.full(tuple(n), clamp, dtype=np.float32)
        gi = np.stack(np.meshgrid(*[np.arange(k) for k in n], indexing='ij'), -1).reshape(-1, 3)
        P = self.lo + gi * h
        # coarse prefilter: only points near any vertex
        cell = np.floor((V - self.lo) / 0.006).astype(int); occ = set(map(tuple, cell))
        near = []
        cp = np.floor((P - self.lo) / 0.006).astype(int)
        occ_arr = np.zeros(tuple(np.ceil((hi - self.lo) / 0.006).astype(int) + 3), dtype=bool)
        for c in occ: occ_arr[c] = True
        dil = occ_arr.copy()
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for dz in (-1, 0, 1):
                    dil |= np.roll(np.roll(np.roll(occ_arr, dx, 0), dy, 1), dz, 2)
        cpc = np.clip(cp, 0, np.array(dil.shape) - 1)
        mask = dil[cpc[:, 0], cpc[:, 1], cpc[:, 2]]
        vals = G.reshape(-1)
        fn = self.bvh.find_nearest
        for i in np.nonzero(mask)[0]:
            q = P[i]; r = fn(q, clamp)
            if r[0] is not None:
                loc, nn, _, d = r
                sgn = 1.0 if (q[0] - loc[0]) * nn[0] + (q[1] - loc[1]) * nn[1] + (q[2] - loc[2]) * nn[2] >= 0 else -1.0
                vals[i] = sgn * d
        # points deep inside (beyond the clamp) far from the surface: mark by ray parity on the mask boundary
        self.G = vals.reshape(tuple(n))
        inside = self._inside_coarse(V, F)
        self.G[inside & (self.G >= clamp)] = -clamp
    def _inside_coarse(self, V, F):
        # flood-fill the 'far' cells from the grid boundary; unreached far cells are interior
        far = self.G >= 0.0079
        out = np.zeros_like(far); out[0, :, :] = out[-1, :, :] = True; out[:, 0, :] = out[:, -1, :] = True; out[:, :, 0] = out[:, :, -1] = True
        out &= far
        while True:
            d = out.copy()
            d[1:] |= out[:-1]; d[:-1] |= out[1:]; d[:, 1:] |= out[:, :-1]; d[:, :-1] |= out[:, 1:]; d[:, :, 1:] |= out[:, :, :-1]; d[:, :, :-1] |= out[:, :, 1:]
            d &= far
            if d.sum() == out.sum(): break
            out = d
        return far & ~out
    def sd(self, P):
        g = (P - self.lo) / self.h
        i0 = np.floor(g).astype(int); f = g - i0
        ok = np.all((i0 >= 0) & (i0 < self.n - 1), axis=1)
        out = np.full(len(P), 0.008)
        if not ok.any(): return out
        i0o = i0[ok]; fo = f[ok]; G = self.G; acc = np.zeros(len(i0o))
        for dx in (0, 1):
            for dy in (0, 1):
                for dz in (0, 1):
                    w = (fo[:, 0] if dx else 1 - fo[:, 0]) * (fo[:, 1] if dy else 1 - fo[:, 1]) * (fo[:, 2] if dz else 1 - fo[:, 2])
                    acc += w * G[i0o[:, 0] + dx, i0o[:, 1] + dy, i0o[:, 2] + dz]
        out[ok] = acc
        return out

def solve(h, p0, spec, kind, other=None, iters=70, free=None, log='', wpen=4e8, verbose=False):
    """Coordinate descent on the objective defined by spec."""
    p = p0.copy()
    S = h.sample
    if spec.get('penbones'):
        okb = np.isin(h.dom[S], [rig.BI[b] for b in spec['penbones']]); S = S[okb]
    contact = [(h.bone_verts(b), w) for b, w in spec.get('contact', [])]
    contact_other = [(h.bone_verts(b, palmar=False, wmin=0.5), w) for b, w in spec.get('contact_other', [])]
    lms = spec.get('targets', [])
    surf = spec.get('surface', [])
    fore = spec.get('forearm'); prior = dict(PRIOR); prior.update(spec.get('prior', {}))
    wprior = spec.get('wprior', 0.002)
    extra = [np.array([l[0] for l in lms], dtype=int), np.array([l[0] for l in surf], dtype=int)]
    allidx = np.unique(np.concatenate([S] + [c[0] for c in contact] + [c[0] for c in contact_other] + extra))
    pos = {v: i for i, v in enumerate(allidx)}
    cmap = [(np.array([pos[v] for v in c]), w) for c, w in contact]
    comap = [(np.array([pos[v] for v in c]), w) for c, w in contact_other]
    lmap = [(pos[l[0]], np.asarray(l[1]), l[2]) for l in lms]
    smap = [(pos[l[0]], l[1]) for l in surf]
    gapmin = spec.get('gapmin', 0.00035); gapc = spec.get('gapc', 0.00055)
    def E(q):
        X, W = h.posed(q, allidx)
        sd = gg.grip_sd(X, kind)
        e = wpen * np.sum(np.maximum(gapmin - sd, 0) ** 2)
        if other is not None:
            so = other.sd(X)
            e += wpen * np.sum(np.maximum(gapmin - so, 0) ** 2)
            sdu = np.minimum(sd, so)
        else:
            sdu = sd
        for ci, w in cmap:
            e += w * 2e6 * (np.min(sdu[ci]) - gapc) ** 2
        for ci, w in comap:
            e += w * 2e6 * (np.min(so[ci]) - gapc) ** 2
        for li, tgt, w in lmap:
            e += w * 1e5 * np.sum((X[li] - tgt) ** 2)
        for li, w in smap:
            e += w * 2e6 * (sdu[li] - gapc) ** 2
        if fore is not None:
            fdir = -W['wrist'][0][:, 1]
            e += 25.0 * (1 - fdir @ fore)
        for n, v in prior.items():
            e += wprior * (q[PI[n]] - v) ** 2
        for n, (a, b) in LIM.items():
            x = q[PI[n]]; e += 0.5 * (max(0, a - x) ** 2 + max(0, x - b) ** 2)
        return e
    free = free if free is not None else list(range(len(PNAMES)))
    step = np.array([0.03, 0.03, 0.03, 0.003, 0.003, 0.003] + [6.0] * (len(PNAMES) - 6))
    e0 = E(p); t0 = time.time()
    for it in range(iters):
        improved = False
        for i in free:
            for sgn in (1, -1):
                q = p.copy(); q[i] += sgn * step[i]; e = E(q)
                if e < e0: p, e0, improved = q, e, True; break
            else:
                step[i] *= 0.6
        if not improved and np.all(step[free] < np.where(np.arange(len(PNAMES))[free] < 6, 2e-5, 0.05)): break
        if it % 10 == 9:
            step = np.maximum(step, np.array([0.004, 0.004, 0.004, 0.0004, 0.0004, 0.0004] + [1.0] * (len(PNAMES) - 6)) * 0.5)
    if verbose:
        X, W = h.posed(p, allidx); sd = gg.grip_sd(X, kind)
        so_ = other.sd(X) if other is not None else np.full(len(X), 1.0); sdu_ = np.minimum(sd, so_)
        parts = []
        for (b, w), (ci, _) in zip(spec.get('contact', []), cmap): parts.append(f'{b}:{np.min(sdu_[ci])*1000:.1f}')
        print('    contact mm', ' '.join(parts))
        print('    surface mm', ' '.join(f'{sdu_[li]*1000:.1f}' for li, w in smap))
        print('    target mm', ' '.join(f'{np.linalg.norm(X[li]-tgt)*1000:.1f}' for li, tgt, w in lmap))
        if fore is not None: print('    forearm deg', np.degrees(np.arccos(np.clip(-W['wrist'][0][:, 1] @ fore, -1, 1))))
        print('    angles', {n: round(float(p[PI[n]]), 1) for n in PNAMES[6:]})
        pen = np.sum(sd < 0); so = other.sd(X) if other is not None else np.full(len(X), 1.0)
        print(f'  [{log}] E={e0:.3f} it={it + 1} {time.time() - t0:.1f}s pen_grip={pen} min={sd.min()*1000:.2f}mm pen_other={np.sum(so < 0)} min={so.min()*1000:.2f}mm')
    return p


# ---------------------------------------------------------------- two-stage solve
FINGER_BONES = [f'{f}_0{i}' for f in FING for i in (1, 2, 3)]
NONFINGER = [b for b in hm.BONE_ORDER if b not in FINGER_BONES]
PLACE_FREE = [PI[n] for n in PNAMES[:8]] + [PI['ring_cup'], PI['pinky_cup']] + [PI[n] for n in ('t1_flex', 't1_abd', 't1_roll', 't2_flex', 't3_flex')]

def construct(h, phi, u, alpha, s, tau, anchor, kind, off=0.0):
    """Palm pose from explicit grip parameters: palm faces the shaft axis at angle phi, fingers point
    alpha degrees away from 'down the shaft' toward the wrap direction s (+1 = increasing phi), palm tilted
    tau degrees about the finger axis, anchor vertex on the grip surface at distance u from the butt."""
    er = np.array([np.sin(phi * DEG), 0.0, np.cos(phi * DEG)]); dt = np.array([np.cos(phi * DEG), 0.0, -np.sin(phi * DEG)])
    y = hm.nrm(np.cos(alpha * DEG) * np.array([0, -1.0, 0]) + np.sin(alpha * DEG) * s * dt)
    z = hm.nrm(er - y * (er @ y)); z = hm.rot_axis(y, tau * DEG) @ z
    x = np.cross(y, z); Rp = np.stack([x, y, z], 1)
    # anchor position relative to the palm frame in the rest pose (fingers' pose doesn't move the palm)
    a_local = h.B['palm'].to_local(h.V[anchor][None])[0]
    tgt = surf_point(phi, u, kind, 0.0006 + off)
    tp = tgt - Rp @ a_local
    p = np.zeros(len(PNAMES)); p[0:3] = to_rotvec(Rp); p[3:6] = tp
    return p

def nonfinger_min(h, p, kind, other=None):
    m = np.isin(h.dom, [rig.BI[b] for b in NONFINGER if b not in ('thumb_02', 'thumb_03')]); vid = np.nonzero(m)[0][::2]
    X, W = h.posed(p, vid); sd = gg.grip_sd(X, kind)
    if other is not None: sd = np.minimum(sd, other.sd(X))
    return sd.min()

def place(h, p0, spec, kind, other=None, log=''):
    """Open-palm line placement (A->B laid along the grip at phi), then palm/cup/wrist refinement with
    rising penetration weight (fingers excluded), then the thumb."""
    k = kind; A, Bv = spec['A'], spec['B']
    p = line_place(h, A, Bv, spec['phi'], spec['u'], k, gap=0.0006)
    p[PI['ring_cup']], p[PI['pinky_cup']] = spec.get('cups', (6, 10))
    for k_, v_ in spec.get('thumb0', {}).items(): p[PI[k_]] = v_
    sp = dict(spec); sp['penbones'] = [b for b in NONFINGER if not b.startswith('thumb')]
    sp['contact'] = [c for c in spec.get('contact', []) if c[0] not in FINGER_BONES and not c[0].startswith('thumb')]
    sp['targets'] = [(A, surf_point(spec['phi'], spec['u'], k, 0.0006), 3.0)] + spec.get('place_targets', [])
    sp['surface'] = [(Bv, 1.0)] + spec.get('surface', [])
    free = [PI[n] for n in PNAMES[:8]] + [PI['ring_cup'], PI['pinky_cup']]
    for w, it in ((1e4, 40), (1e6, 40), (4e7, 40), (4e8, 50)):
        p = solve(h, p, sp, k, other, iters=it, free=free, wpen=w, log=f'{log} place w{w:.0e}', verbose=(w == 4e8))
    # thumb
    st = dict(spec); st['penbones'] = NONFINGER
    st['contact'] = [c for c in spec.get('contact', []) if c[0].startswith('thumb')]
    st['forearm'] = None
    freet = [PI[n] for n in ('t1_flex', 't1_abd', 't1_roll', 't2_flex', 't3_flex')]
    for w, it in ((1e5, 50), (4e6, 40), (4e8, 50)):
        p = solve(h, p, st, k, other, iters=it, free=freet, wpen=w, log=f'{log} thumb w{w:.0e}', verbose=(w == 4e8))
    return p

def finger_solve(h, p, f, spec, kind, other=None, log=''):
    """Global grid search over (MCP, PIP, DIP) for one finger, then a 1-degree refinement."""
    fs = spec['fingers'][f]
    bones = [f'{f}_01', f'{f}_02', f'{f}_03']
    vid = np.nonzero(np.isin(h.dom, [rig.BI[b] for b in bones]))[0]
    rng = np.random.default_rng(1); vid = np.sort(rng.choice(vid, size=min(len(vid), 900), replace=False))
    segs = []
    for b, w in fs.get('contact', []):
        m = (h.dom[vid] == rig.BI[b]) & (h.local[b][vid, 2] < 0)
        if m.any(): segs.append((np.nonzero(m)[0], w))
    tgt = fs.get('target')  # (vertex, point, weight)
    if tgt is not None:
        vid = np.concatenate([vid, [tgt[0]]]); ti = len(vid) - 1
    gapmin = spec.get('gapmin', 0.00035); gapc = spec.get('gapc', 0.00055)
    abd = fs.get('abd', PRIOR[f + '_abd'])
    pri = fs.get('prior', (PRIOR[f + '_mcp'], PRIOR[f + '_pip'], PRIOR[f + '_dip']))
    lim = fs.get('lim', {})
    q = p.copy(); q[PI[f + '_abd']] = abd
    W0, loc, Rw, tw = h.world(q)
    def score(m, a, d, ab=abd):
        q[PI[f + '_mcp']], q[PI[f + '_pip']], q[PI[f + '_dip']], q[PI[f + '_abd']] = m, a, d, ab
        X, W = h.posed(q, vid)
        sd = gg.grip_sd(X, kind)
        if other is not None: sd = np.minimum(sd, other.sd(X))
        if fs.get('ignore_grip_for'):  # e.g. claw ring/pinky curl freely
            pass
        pen = np.sum(np.maximum(gapmin - sd, 0) ** 2) * 4e8
        e = pen
        for si, w in segs: e += w * 2e6 * (np.min(sd[si]) - gapc) ** 2
        if tgt is not None: e += tgt[2] * 1e5 * np.sum((X[ti] - tgt[1]) ** 2)
        e += 0.002 * ((m - pri[0]) ** 2 + (a - pri[1]) ** 2 + (d - pri[2]) ** 2) * fs.get('wprior', 1.0)
        return e
    best = (1e18, None)
    ml = lim.get('mcp', (-5, 95)); pl = lim.get('pip', (4, 110)); dl = lim.get('dip', (4, 80))
    cpl = fs.get('couple', 0.67)
    def dip_of(a, dd): return float(np.clip(cpl * a + dd, dl[0], dl[1]))
    for m in np.arange(ml[0], ml[1] + 0.1, 4):
        for a in np.arange(pl[0], pl[1] + 0.1, 5):
            for dd in (-12, -6, 0, 6, 12):
                e = score(m, a, dip_of(a, dd))
                if e < best[0]: best = (e, (m, a, dd))
    m, a, dd = best[1]; ab = abd; e0 = best[0]
    stp = np.array([2.0, 2.5, 3.0, 2.0]); lo_ = [ml[0], pl[0], -14, abd - 6]; hi_ = [ml[1], pl[1], 14, abd + 6]
    for _ in range(60):
        imp = False
        for i in range(4):
            for sg in (1, -1):
                c = [m, a, dd, ab]; c[i] = float(np.clip(c[i] + sg * stp[i], lo_[i], hi_[i]))
                e = score(c[0], c[1], dip_of(c[1], c[2]), c[3])
                if e < e0: m, a, dd, ab = c; e0 = e; imp = True; break
            else: stp[i] *= 0.6
        if not imp and stp.max() < 0.2: break
    d = dip_of(a, dd)
    p = p.copy(); p[PI[f + '_mcp']], p[PI[f + '_pip']], p[PI[f + '_dip']], p[PI[f + '_abd']] = m, a, d, ab
    X, _ = h.posed(p, vid); sd = gg.grip_sd(X, kind)
    if other is not None: sd = np.minimum(sd, other.sd(X))
    cm = ' '.join(f'{bones.index(b) + 1}:{np.min(sd[si]) * 1000:.1f}' for (b, w), (si, _) in zip([c for c in fs.get('contact', []) if ((h.dom[vid] == rig.BI[c[0]]) & (h.local[c[0]][vid, 2] < 0)).any()], segs))
    tt = f' tgt={np.linalg.norm(X[ti] - tgt[1]) * 1000:.1f}mm' if tgt is not None else ''
    print(f'    [{log} {f}] mcp={m:.0f} pip={a:.0f} dip={d:.0f} abd={ab:.0f} minsd={sd.min() * 1000:.2f}mm contact[{cm}]{tt}')
    return p

def precurl(p, curl):
    for f, v in curl.items():
        p[PI[f + '_mcp']], p[PI[f + '_pip']], p[PI[f + '_dip']] = v[0], v[1], v[2]
        if len(v) > 3: p[PI[f + '_abd']] = v[3]
    return p

# ---------------------------------------------------------------- closed-hand cylinder fitting
def nelder_mead(f, x0, step, iters=600, tol=1e-10):
    n = len(x0); X = [np.array(x0, float)] + [np.array(x0, float) + np.eye(n)[i] * step[i] for i in range(n)]
    F = [f(x) for x in X]
    for _ in range(iters):
        o = np.argsort(F); X = [X[i] for i in o]; F = [F[i] for i in o]
        if abs(F[-1] - F[0]) < tol: break
        c = np.mean(X[:-1], 0); xr = c + (c - X[-1]); fr = f(xr)
        if fr < F[0]:
            xe = c + 2 * (c - X[-1]); fe = f(xe)
            X[-1], F[-1] = (xe, fe) if fe < fr else (xr, fr)
        elif fr < F[-2]: X[-1], F[-1] = xr, fr
        else:
            xc = c + 0.5 * (X[-1] - c); fc = f(xc)
            if fc < F[-1]: X[-1], F[-1] = xc, fc
            else:
                X = [X[0]] + [X[0] + 0.5 * (x - X[0]) for x in X[1:]]; F = [F[0]] + [f(x) for x in X[1:]]
    o = int(np.argmin(F)); return X[o], F[o]

def fit_cylinder(P, r, d0, c0, w=None, avoid=None):
    """Axis (point c, unit dir d) so that every P is at distance r from the axis (weighted LSQ)."""
    w = np.ones(len(P)) if w is None else np.asarray(w)
    d0 = hm.nrm(d0); u = hm.nrm(np.cross(d0, [0.3, 0.5, 0.8])); v = np.cross(d0, u)
    def unpack(x):
        d = hm.nrm(d0 + u * x[0] + v * x[1]); c = c0 + u * x[2] + v * x[3]; return d, c
    def f(x):
        d, c = unpack(x); q = P - c; dist = np.linalg.norm(q - np.outer(q @ d, d), axis=1)
        e = np.sum(w * (dist - r) ** 2)
        if avoid is not None:
            qa = avoid - c; da = np.linalg.norm(qa - np.outer(qa @ d, d), axis=1)
            e += 30.0 * np.sum(np.maximum(r - da, 0) ** 2)
        return e
    x, e = nelder_mead(f, np.zeros(4), [0.1, 0.1, 0.004, 0.004])
    x, e = nelder_mead(f, x, [0.02, 0.02, 0.001, 0.001])
    d, c = unpack(x); return d, c, np.sqrt(e / np.sum(w))

def closed_pose(h, curl, cups=(8, 12), thumb=None):
    p = np.zeros(len(PNAMES)); p[0:3] = to_rotvec(h.B['palm'].R); p[3:6] = h.B['palm'].head
    precurl(p, curl); p[PI['ring_cup']], p[PI['pinky_cup']] = cups
    for k_, v_ in (thumb or {}).items(): p[PI[k_]] = v_
    return p

def place_on_axis(h, p_rest_frame, d, c, phi_d, u_ref, ref_vertex, kind, rad_off=0.0):
    """Rigidly move the closed hand so its fitted axis (d from pinky side to index side) becomes the grip
    axis (-Y), the back of the hand points at angle phi_d around the shaft and ref_vertex sits at u_ref."""
    X, W = h.posed(p_rest_frame, np.array([ref_vertex]))
    zb = W['palm'][0][:, 2]                                   # back-of-hand direction (posed)
    zb = hm.nrm(zb - d * (zb @ d))
    er = np.array([np.sin(phi_d * DEG), 0.0, np.cos(phi_d * DEG)])
    src = np.stack([d, zb, np.cross(d, zb)], 1); dst = np.stack([[0, -1.0, 0], er, np.cross([0, -1.0, 0], er)], 1)
    Rg = dst @ src.T
    t = -Rg @ c                                               # axis point -> origin line
    ref = Rg @ X[0] + t
    t = t + np.array([0, -u_ref - ref[1], 0])                 # slide along the axis
    t = t + er * rad_off
    Rp = Rg @ rotvec(p_rest_frame[0:3]); tp = Rg @ p_rest_frame[3:6] + t
    q = p_rest_frame.copy(); q[0:3] = to_rotvec(Rp); q[3:6] = tp
    return q

def aim_wrist(h, p, fore):
    best = (1e9, 0, 0)
    for wf in np.arange(-45, 41, 3):
        for wd in np.arange(-28, 37, 3):
            q = p.copy(); q[PI['wflex']], q[PI['wdev']] = wf, wd
            W, *_ = h.world(q); fd = -W['wrist'][0][:, 1]
            e = (1 - fd @ fore) * 100 + 0.0004 * (wf ** 2 + wd ** 2)
            if e < best[0]: best = (e, wf, wd)
    p = p.copy(); p[PI['wflex']], p[PI['wdev']] = best[1], best[2]
    return p, np.degrees(np.arccos(np.clip(1 - (best[0] - 0.0004 * (best[1] ** 2 + best[2] ** 2)) / 100, -1, 1)))

def fit_hand(h, spec, kind, other=None, log=''):
    """Closed hand from the spec's joint angles -> cylinder fit of its contact pads -> rigid placement
    -> radial clearance -> wrist aim -> thumb -> per-finger contact/clearance refinement."""
    p0 = closed_pose(h, spec['curl'], spec.get('cups', (8, 12)), spec.get('thumb0'))
    pts = [h.pick(*c[:3], **({'xu': c[3]} if len(c) > 3 else {})) for c in spec['pads']]
    X, W = h.posed(p0, np.array(pts))
    r = spec.get('r_fit', 0.0118) + 0.0007
    first, last = X[0], X[-1]
    d0 = hm.nrm(last - first)
    c0 = X.mean(0) - W['palm'][0][:, 2] * 0.004
    nf = np.nonzero(np.isin(h.dom, [rig.BI[b] for b in NONFINGER if not b.startswith('thumb')]))[0][::3]
    Xa, _ = h.posed(p0, nf)
    d, c, rms = fit_cylinder(X, r, d0, c0, spec.get('pad_w'), avoid=Xa)
    # report residual inside-ness
    qa = Xa - c; da = np.linalg.norm(qa - np.outer(qa @ d, d), axis=1)
    print(f'    [{log}] palm verts inside fit cylinder: {np.sum(da < r)} (max {(r - da.min()) * 1000:.1f}mm)')
    p = place_on_axis(h, p0, d, c, spec['phi_d'], spec['u_ref'], h.pick(*spec['ref']), kind)
    # radial clearance of the palm (fingers will be re-fitted)
    er = np.array([np.sin(spec['phi_d'] * DEG), 0, np.cos(spec['phi_d'] * DEG)])
    gapmin = spec.get('gapmin', 0.00035)
    moved = 0.0
    for _ in range(8):
        m = nonfinger_min(h, p, kind, other)
        if m >= gapmin - 1e-5: break
        step = (gapmin - m + 0.0002); p[3:6] += er * step; moved += step
    p, fdeg = aim_wrist(h, p, spec['forearm'])
    print(f'    [{log}] fit rms={rms * 1000:.2f}mm palm clearance push={moved * 1000:.1f}mm forearm err={fdeg:.0f}deg wrist=({p[PI["wflex"]]:.0f},{p[PI["wdev"]]:.0f})')
    # thumb
    st = dict(spec); st['penbones'] = NONFINGER; st['forearm'] = None; st['surface'] = []
    st['contact'] = [c for c in spec.get('contact', []) if c[0].startswith('thumb')]
    freet = [PI[n] for n in ('t1_flex', 't1_abd', 't1_roll', 't2_flex', 't3_flex')]
    for w, it in ((1e5, 50), (4e6, 40), (4e8, 50)):
        p = solve(h, p, st, kind, other, iters=it, free=freet, wpen=w, log=f'{log} thumb w{w:.0e}', verbose=(w == 4e8))
    # fingers: refine around the authored angles
    for f in ('index', 'middle', 'ring', 'pinky'):
        fs = spec['fingers'][f]
        if fs.get('skip'): continue
        cm = spec['curl'][f]
        fs.setdefault('prior', (cm[0], cm[1], cm[2])); fs.setdefault('abd', cm[3] if len(cm) > 3 else 0)
        span = fs.get('span', 40)
        fs.setdefault('lim', {'mcp': (max(-5, cm[0] - span), min(95, cm[0] + span)), 'pip': (max(4, cm[1] - span), min(110, cm[1] + span))})
        p = finger_solve(h, p, f, spec, kind, other, log=log)
    return p

# ---------------------------------------------------------------- grip library
PHI_D_LEAD = 62.0     # back-of-lead-hand angle around the shaft (deg from the top toward the target), neutral
PHI_D_TRAIL = -98.0

def wrap(f, w=(0.5, 1.0, 0.8)):
    return [(f + '_01', w[0]), (f + '_02', w[1]), (f + '_03', w[2])]

def lead_spec(L, style, u0=0.0, weak=0.0, kind='full'):
    return dict(
        curl={'index': (42, 68, 30, -8 if style == 'interlock' else -3), 'middle': (55, 82, 42, 2 if style == 'interlock' else 0),
              'ring': (60, 84, 44, 0), 'pinky': (64, 84, 44, 3)},
        cups=(9, 14),
        thumb0={'t1_flex': 15, 't1_abd': -5, 't1_roll': 0, 't2_flex': 10, 't3_flex': 12},
        pads=[('pinky_01', 0.18, -1), ('pinky_02', 0.5, -1), ('ring_01', 0.35, -1), ('ring_02', 0.5, -1), ('middle_01', 0.5, -1),
              ('middle_02', 0.5, -1), ('index_02', 0.5, -1), ('index_03', 0.4, -1)],
        phi_d=PHI_D_LEAD - weak, u_ref=u0 + 0.020, ref=('pinky_00', 0.25, -1, 0.006),
        contact=[('thumb_03', 1.0)],
        targets=[(L.pick('thumb_03', 0.55, -1), surf_point(-28 - weak, u0 + 0.088, kind, 0.0006), 1.0)],
        forearm=hm.nrm(gg.to_grip(gg.BODY['full']['lead_elbow'], kind)),
        fingers={'index': dict(contact=wrap('index', (0.3, 1.0, 0.6))), 'middle': dict(contact=wrap('middle')),
                 'ring': dict(contact=wrap('ring')), 'pinky': dict(contact=wrap('pinky'))},
    )

def trail_spec(R, L, pL, style, u0=0.0, weak=0.0, kind='full'):
    XL, _ = L.posed(pL)
    uref = {'interlock': 0.118, 'overlap': 0.116, 'tenfinger': 0.132}[style] + u0
    sp = dict(
        curl={'index': (48, 88, 36, -12), 'middle': (52, 84, 42, -2), 'ring': (56, 84, 42, 0), 'pinky': (55, 70, 35, 4)},
        cups=(6, 10),
        thumb0={'t1_flex': 15, 't1_abd': -8, 't1_roll': 0, 't2_flex': 10, 't3_flex': 10},
        pads=[('ring_01', 0.25, -1), ('ring_02', 0.5, -1), ('middle_01', 0.25, -1), ('middle_02', 0.5, -1), ('index_02', 0.5, -1)],
        phi_d=PHI_D_TRAIL - weak, u_ref=uref, ref=('middle_01', 0.2, -1),
        contact=[('thumb_03', 1.0)],
        targets=[(R.pick('thumb_03', 0.55, -1), surf_point(32 - weak, u0 + 0.150, kind, 0.0006), 1.0)],
        forearm=hm.nrm(gg.to_grip(gg.BODY['full']['trail_elbow'], kind)),
        fingers={'index': dict(contact=[('index_02', 1.0), ('index_03', 0.7)]), 'middle': dict(contact=wrap('middle')),
                 'ring': dict(contact=wrap('ring')), 'pinky': dict(contact=wrap('pinky'))},
    )
    li = L.pick('index_01', 0.55, side=+1, xu=0.005); lm_ = L.pick('middle_01', 0.45, side=+1, xu=-0.005)
    if style == 'overlap':
        groove = (XL[li] + XL[lm_]) / 2; e2 = hm.nrm(groove * [1, 0, 1])
        sp['fingers']['pinky'] = dict(contact=[], target=(R.pick('pinky_02', 0.5, -1), groove + e2 * 0.0042, 2.0), span=45)
        sp['curl']['pinky'] = (35, 35, 20, 6)
    elif style == 'interlock':
        lis = L.pick('index_01', 0.45, side=0, xu=0.011); lms_ = L.pick('middle_01', 0.45, side=0, xu=-0.011)
        sp['fingers']['pinky'] = dict(contact=[], target=(R.pick('pinky_03', 0.55, -1), (XL[lis] + XL[lms_]) / 2, 2.0), span=45)
        sp['curl']['pinky'] = (40, 40, 22, 6)
    return sp

def run_full(style, L, R, choke=0.0, weak=0.0):
    k = 'full'
    sL = lead_spec(L, style, choke, weak)
    pL = fit_hand(L, sL, k, log=f'{style} lead')
    oL = Other(L.posed(pL)[0], L.F)
    sR = trail_spec(R, L, pL, style, choke, weak)
    pR = fit_hand(R, sR, k, oL, log=f'{style} trail')
    oR = Other(R.posed(pR)[0], R.F)
    for f in ('index', 'middle'):
        pL = finger_solve(L, pL, f, sL, k, oR, log=f'{style} lead-vs-trail')
    return k, pL, pR

def load_hands(cache):
    B = hm.build_skeleton(); BL = rig.mirror_skeleton(B)
    bare = dict(np.load(os.path.join(cache, 'hand_bare.npz'))); glove = dict(np.load(os.path.join(cache, 'hand_glove.npz')))
    gl = dict(glove); gl['V'] = glove['V'] * [-1, 1, 1]; gl['F'] = glove['F'][:, ::-1].copy()
    return Hand('L', gl, BL), Hand('R', bare, B), gl, bare

def main(cache, only=None):
    L, R, _, _ = load_hands(cache)
    out = {}
    path = os.path.join(cache, 'params.json')
    if os.path.exists(path): out = json.load(open(path))
    jobs = only or os.environ.get('GRIPS', 'interlock').split(',')
    for g in jobs:
        t0 = time.time()
        if g in ('interlock', 'overlap', 'tenfinger'):
            k, pL, pR = run_full(g, L, R)
        elif g.startswith('choke_'):
            k, pL, pR = run_full(g[6:], L, R, choke=0.044, weak=8.0)
        else:
            import putter_specs; k, pL, pR = putter_specs.run(g, L, R)
        out[g] = {'kind': k, 'L': pL.tolist(), 'R': pR.tolist()}
        json.dump(out, open(path, 'w'), indent=1)
        print(f'[solve] {g} done in {time.time() - t0:.0f}s')
