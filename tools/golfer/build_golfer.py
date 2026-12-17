#!/usr/bin/env python3
"""Beginner's Tee V3 golfer asset builder.

Deterministic pipeline (no Blender required):
  MakeHuman CC0 base mesh + CC0 macro targets (male / young / athletic)
  -> CC0 default skeleton (163 bones, reduced to a 74-bone golf rig keeping the
     full hand: thumb CMC + 4 metacarpals + 15 phalanges per hand)
  -> CC0 default skin weights (merged onto the kept bones, top-4, normalized)
  -> sculpted linen polo / trousers / belt regions, off-white lead-hand glove,
     procedural lofted golf shoes with welt, sole and laces, sculpted eyes
  -> one Catmull-Clark subdivision pass (smooth sculpted silhouette)
  -> skinned glTF 2.0 binary (public/models/golfer.glb)

Every source asset is CC0 (makehumancommunity/makehuman, data released CC0 Sept 2020).
"""
import json, struct, math, os, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'mh-src')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', '..', 'public', 'models', 'golfer.glb')
TARGET_HEIGHT = 1.78  # m, barefoot (≈ 5'10")
SUBDIV = int(os.environ.get('SUBDIV', '1'))

# ------------------------------------------------------------------ load
def load_obj(path):
    V = []; F = []; G = []; g = None
    for line in open(path):
        if line.startswith('v '):
            V.append([float(x) for x in line.split()[1:4]])
        elif line.startswith('g '):
            g = line.split()[1]
        elif line.startswith('f '):
            F.append([int(t.split('/')[0]) - 1 for t in line.split()[1:]]); G.append(g)
    return np.array(V, dtype=np.float64), F, G

V, F_all, G_all = load_obj(os.path.join(SRC, 'base.obj'))
groups_verts = {}
for f, g in zip(F_all, G_all):
    groups_verts.setdefault(g, set()).update(f)

def apply_target(name, w):
    p = os.path.join(SRC, name + '.target')
    for line in open(p):
        if not line.strip() or line.startswith('#'): continue
        t = line.split(); i = int(t[0])
        V[i] += w * np.array([float(t[1]), float(t[2]), float(t[3])])

for race in ('african', 'asian', 'caucasian'):
    apply_target(race + '-male-young', 1/3)
apply_target('universal-male-young-maxmuscle-averageweight', 0.55)
apply_target('male-young-averagemuscle-averageweight-idealproportions', 0.45)
apply_target('male-young-maxmuscle-averageweight-idealproportions', 0.55)
apply_target('male-young-averagemuscle-averageweight-maxheight', 0.12)

skel = json.load(open(os.path.join(SRC, 'default.mhskel')))
wts = json.load(open(os.path.join(SRC, 'default_weights.mhw')))['weights']

def joint_pos(name):
    idx = skel['joints'][name]
    return V[idx].mean(axis=0)

# ------------------------------------------------------------------ rig reduction
KEEP = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head']
for s in ('L', 'R'):
    KEEP += [f'pelvis.{s}', f'upperleg01.{s}', f'upperleg02.{s}', f'lowerleg01.{s}', f'lowerleg02.{s}', f'foot.{s}']
    KEEP += [f'clavicle.{s}', f'shoulder01.{s}', f'upperarm01.{s}', f'upperarm02.{s}', f'lowerarm01.{s}', f'lowerarm02.{s}', f'wrist.{s}']
    KEEP += [f'metacarpal{i}.{s}' for i in range(1, 5)]
    for fi in range(1, 6):
        KEEP += [f'finger{fi}-{k}.{s}' for k in range(1, 4)]
B = skel['bones']
def kept_ancestor(b):
    while b not in KEEP:
        b = B[b]['parent']
    return b
keep_index = {b: i for i, b in enumerate(KEEP)}

# ------------------------------------------------------------------ body mesh
body_faces = [f for f, g in zip(F_all, G_all) if g == 'body']
eyeL = V[sorted(groups_verts['joint-l-eye'])].mean(axis=0)
eyeR = V[sorted(groups_verts['joint-r-eye'])].mean(axis=0)
eye_rad = np.linalg.norm(V[sorted(groups_verts['joint-l-eye'])] - eyeL, axis=1).mean()

heads = {b: joint_pos(B[b]['head']) for b in KEEP}
tails = {b: joint_pos(B[b]['tail']) for b in KEEP}

used = sorted(set(i for f in body_faces for i in f))
remap = -np.ones(len(V), dtype=np.int64); remap[used] = np.arange(len(used))
P = V[used].copy()
faces = [[int(remap[i]) for i in f] for f in body_faces]
nB = len(KEEP)
W = np.zeros((len(P), nB))
for bone, lst in wts.items():
    if bone not in B: continue
    k = keep_index[kept_ancestor(bone)]
    for vi, w in lst:
        if remap[vi] >= 0: W[remap[vi], k] += w
s = W.sum(1); s[s == 0] = 1; W /= s[:, None]

# ---- scale to meters, feet on the ground
ymin = P[:, 1].min(); h = P[:, 1].max() - ymin
SC = TARGET_HEIGHT / h
def tf(x): return (x - np.array([0, ymin, 0])) * SC
P = tf(P); heads = {k: tf(v) for k, v in heads.items()}; tails = {k: tf(v) for k, v in tails.items()}
eyeL, eyeR = tf(eyeL), tf(eyeR); eye_rad *= SC
SOLE = 0.022
P[:, 1] += SOLE
for d in (heads, tails):
    for k in d: d[k] = d[k] + np.array([0, SOLE, 0])
eyeL[1] += SOLE; eyeR[1] += SOLE

# ------------------------------------------------------------------ region classification (smooth fields; evaluated again on the subdivided mesh)
waist_y = heads['spine04'][1] - 0.012   # belt line
neck_base = heads['neck01']
KEEP_ARR = np.array(KEEP)
def classify(P, W):
    """Return per-point region: 0 skin 1 polo 2 trouser 3 glove 4 belt."""
    bn = KEEP_ARR[W.argmax(1)]
    def isin(prefixes):
        return np.array([any(x.startswith(p) for p in prefixes) for x in bn])
    lowarm_hand = isin(['lowerarm', 'wrist', 'metacarpal', 'finger'])
    headneck = isin(['neck02', 'neck03', 'head'])
    reg = np.zeros(len(P), dtype=np.int64)
    # sleeves: anything near the humerus axis up to 52% of its length
    sleeve = np.zeros(len(P), bool); upperarm_far = np.zeros(len(P), bool)
    for s, sg in (('L', 1), ('R', -1)):
        a = heads[f'upperarm01.{s}']; e = heads[f'lowerarm01.{s}']; d = e - a; L = np.linalg.norm(d); d = d / L
        rel = P - a; t = rel @ d / L
        dist = np.linalg.norm(rel - np.outer(rel @ d, d), axis=1)
        onarm = (dist < 0.11) & (t > -0.25) & (sg * P[:, 0] > abs(a[0]) * 0.80)
        sleeve |= onarm & (t < 0.52)
        upperarm_far |= onarm & (t >= 0.52)
    torso = (P[:, 1] > waist_y) & (P[:, 1] < neck_base[1] + 0.06) & ~lowarm_hand & ~upperarm_far
    rel = P - neck_base
    front = np.clip(rel[:, 2] / 0.06, 0, 1)
    collar_y = neck_base[1] + 0.018 - 0.055 * front * np.exp(-(rel[:, 0] / 0.03) ** 2)
    polo = (torso | (sleeve & ~lowarm_hand)) & (P[:, 1] < collar_y)
    trouser = (P[:, 1] <= waist_y) & ~lowarm_hand & ~upperarm_far & ~sleeve
    belt = (np.abs(P[:, 1] - waist_y) < 0.018) & (torso | trouser)
    reg[polo] = 1; reg[trouser] = 2; reg[belt] = 4
    lead = np.array([x.endswith('.L') for x in bn])
    a = heads['lowerarm02.L']; e = heads['wrist.L']; d = e - a; L = np.linalg.norm(d); d = d / L
    glove = lead & lowarm_hand & (((P - a) @ d / L > 0.82) | isin(['wrist', 'metacarpal', 'finger']))
    reg[glove] = 3
    return reg

region = classify(P, W)

def fields(P, W):
    """Continuous signed fields (m, + inside) for polo, trouser, belt, glove; the shader thresholds them per pixel."""
    bn = KEEP_ARR[W.argmax(1)]
    def isin(prefixes):
        return np.array([any(x.startswith(p) for p in prefixes) for x in bn])
    lowarm_hand = isin(['lowerarm', 'wrist', 'metacarpal', 'finger'])
    upper = isin(['upperarm'])
    F = -np.ones((len(P), 4))
    rel = P - neck_base
    front = np.clip(rel[:, 2] / 0.06, 0, 1)
    collar_y = neck_base[1] + 0.018 - 0.055 * front * np.exp(-(rel[:, 0] / 0.03) ** 2)
    body = ~lowarm_hand & ~upper
    F[body, 0] = np.minimum(P[body, 1] - waist_y, collar_y[body] - P[body, 1])
    for s, sg in (('L', 1), ('R', -1)):
        a = heads[f'upperarm01.{s}']; e = heads[f'lowerarm01.{s}']; d = e - a; L = np.linalg.norm(d); d = d / L
        m = upper & np.array([x.endswith('.' + s) for x in bn])
        t = (P[m] - a) @ d / L
        F[m, 0] = (0.52 - t) * L
    F[body, 1] = waist_y - P[body, 1]
    F[body, 2] = 0.018 - np.abs(P[body, 1] - waist_y)
    lead = np.array([x.endswith('.L') for x in bn])
    a = heads['lowerarm02.L']; e = heads['wrist.L']; d = e - a; L = np.linalg.norm(d); d = d / L
    fa = lead & isin(['lowerarm'])
    F[fa, 3] = ((P[fa] - a) @ d / L - 0.84) * L
    F[lead & isin(['wrist', 'metacarpal', 'finger']), 3] = 0.05
    return F

# delete feet faces hidden inside the shoes
cut_y = SOLE + 0.072
faces = [f for f in faces if not all(P[i, 1] < cut_y for i in f)]

# ------------------------------------------------------------------ cloth sculpt: inflate + relax (hides anatomy, fabric silhouette)
def edges_of(faces):
    E = set()
    for f in faces:
        n = len(f)
        for k in range(n):
            a, b = f[k], f[(k + 1) % n]; E.add((min(a, b), max(a, b)))
    return np.array(sorted(E))
def vnormals(P, faces):
    T = np.array([[f[0], f[k], f[k + 1]] for f in faces for k in range(1, len(f) - 1)])
    N = np.zeros_like(P)
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for c in range(3): np.add.at(N, T[:, c], n)
    l = np.linalg.norm(N, axis=1); l[l == 0] = 1
    return N / l[:, None]
def laplace(P, E, mask, lam, iters):
    for _ in range(iters):
        S = np.zeros_like(P); C = np.zeros(len(P))
        np.add.at(S, E[:, 0], P[E[:, 1]]); np.add.at(S, E[:, 1], P[E[:, 0]])
        np.add.at(C, E[:, 0], 1); np.add.at(C, E[:, 1], 1)
        C[C == 0] = 1
        avg = S / C[:, None]
        P = P.copy(); P[mask] = (1 - lam) * P[mask] + lam * avg[mask]
    return P
E0 = edges_of(faces)
N = vnormals(P, faces)
infl = np.zeros(len(P))
infl[region == 1] = 0.0095
infl[region == 2] = 0.0110
infl[region == 4] = 0.0120
infl[region == 3] = 0.0010
lowleg = (region == 2) & (P[:, 1] < 0.60)
infl[lowleg] += 0.012 * np.clip((0.60 - P[lowleg, 1]) / 0.48, 0, 1)
# soften the inflation field so hems taper instead of stepping
f_ = np.zeros((len(P), 3)); f_[:, 0] = infl
f_ = laplace(f_, E0, np.ones(len(P), bool), 0.5, 2)
infl = np.where(region == 0, 0, f_[:, 0])
P = P + N * infl[:, None]
cloth = (region == 1) | (region == 2) | (region == 4)
P = laplace(P, E0, cloth, 0.5, 8)
chest = (region == 1) & (P[:, 2] > 0.03)
P = laplace(P, E0, chest, 0.5, 10)
for sg in (1, -1):
    cand = np.where((region == 1) & (sg * P[:, 0] > 0.05) & (sg * P[:, 0] < 0.16) & (P[:, 1] > 1.18) & (P[:, 1] < 1.42))[0]
    nip = P[cand[P[cand, 2].argmax()]]
    near = np.linalg.norm(P - nip, axis=1) < 0.045
    P = laplace(P, E0, near & (region == 1), 0.6, 40)
crotch = (region == 2) & (P[:, 1] > waist_y - 0.30) & (np.abs(P[:, 0]) < 0.11)
P = laplace(P, E0, crotch, 0.6, 18)
rng = np.random.default_rng(7)
N = vnormals(P, faces)
k1 = rng.normal(size=(6, 3)); ph = rng.uniform(0, 6.28, 6)
wr = np.zeros(len(P))
for j in range(6):
    wr += np.sin(P @ (k1[j] * 34.0) + ph[j]) / 6
blouse = (region == 1) & (P[:, 1] < waist_y + 0.10)
P[blouse] += N[blouse] * (0.005 * np.clip((waist_y + 0.10 - P[blouse, 1]) / 0.10, 0, 1))[:, None]
P[cloth] += N[cloth] * (0.0014 * wr[cloth])[:, None]
bn = KEEP_ARR[W.argmax(1)]

# ------------------------------------------------------------------ shoes (lofted, skinned to the foot)
shoe_P = []; shoe_F = []; shoe_R = []; shoe_bone = []
def add_part(Pp, Fp, reg, bone):
    base = len(shoe_P)
    shoe_P.extend(Pp.tolist()); shoe_F.extend([[base + i for i in f] for f in Fp]); shoe_R.extend([reg] * len(Fp)); shoe_bone.extend([bone] * len(Pp))

def loft(sections):  # sections: list of rings (M x 3) -> quads, caps
    S = len(sections); M = len(sections[0])
    Pp = np.concatenate(sections)
    Fp = []
    for i in range(S - 1):
        for j in range(M):
            a = i * M + j; b = i * M + (j + 1) % M; c = (i + 1) * M + (j + 1) % M; d = (i + 1) * M + j
            Fp.append([a, d, c, b])
    # caps (fans)
    c0 = len(Pp); c1 = c0 + 1
    Pp = np.vstack([Pp, sections[0].mean(0), sections[-1].mean(0)])
    for j in range(M):
        Fp.append([c0, j, (j + 1) % M])
        Fp.append([c1, (S - 1) * M + (j + 1) % M, (S - 1) * M + j])
    return Pp, Fp

def superellipse(cx, cz_, w, hgt, y0, M=28, n=3.2, flat=0.35):
    pts = []
    for j in range(M):
        t = 2 * math.pi * j / M
        c, s = math.cos(t), math.sin(t)
        x = (abs(c) ** (2 / n)) * math.copysign(1, c) * w / 2
        yy = (abs(s) ** (2 / n)) * math.copysign(1, s)
        if yy < 0: yy *= flat
        y = y0 + (yy + flat) / (1 + flat) * hgt
        pts.append([cx + x, y, cz_])
    return np.array(pts)

def shoe_profile(u):
    # width (m) and upper height (m) along the shoe, heel (u=0) to toe (u=1)
    w = np.interp(u, [0, .06, .2, .45, .66, .82, .93, 1], [0.044, 0.064, 0.072, 0.080, 0.098, 0.095, 0.078, 0.040])
    h = np.interp(u, [0, .05, .22, .42, .6, .78, .92, 1], [0.030, 0.074, 0.080, 0.088, 0.060, 0.046, 0.036, 0.016])
    bend = np.interp(u, [0, .5, .8, 1], [0, 0, 0.006, 0.012])  # toe curves slightly to the big-toe side
    return w, h, bend
def shoe_mesh(cx, zheel, L, side, part):
    NT, NP = 40, 36
    pts = []
    for i in range(NT + 1):
        th = math.pi * i / NT
        zz = -math.cos(th); u = (zz + 1) / 2
        r = math.sin(th) ** (0.42 if u < 0.5 else 0.30)
        w, h, bend = shoe_profile(u)
        for j in range(NP):
            ph_ = 2 * math.pi * j / NP
            c, s_ = math.cos(ph_), math.sin(ph_)
            xx = math.copysign(abs(c) ** 0.7, c) * r
            yy = math.copysign(abs(s_) ** 0.8, s_) * r
            X = cx + xx * w / 2 - side * bend
            if part == 'upper':
                Y = (SOLE - 0.003) + (yy * h if yy > 0 else yy * 0.006 + 0.006)
                Y += 0.004 * max(0, 1 - u / 0.15) * (yy > 0)  # heel counter
            else:
                X = cx + xx * (w / 2 + 0.0055) - side * bend
                Y = SOLE * 0.5 + yy * SOLE * 0.5 * (1.0 if abs(yy) < 0.97 else 1.0)
                Y = min(max(Y, 0.0), SOLE)
            pts.append([X, Y, zheel + u * L])
    fs = []
    for i in range(NT):
        for j in range(NP):
            a = i * NP + j; b = i * NP + (j + 1) % NP; c_ = (i + 1) * NP + (j + 1) % NP; d = (i + 1) * NP + j
            fs.append([a, b, c_, d])
    return np.array(pts), fs

for s, side in (('L', 1), ('R', -1)):
    fb = f'foot.{s}'
    ank = heads[fb]
    fmask = (W[:, keep_index[fb]] > 0.5) & (np.abs(P[:, 0] - ank[0]) < 0.075) & (P[:, 1] < ank[1] + 0.05)
    FP = P[fmask]
    L = 0.279  # 11 in shoe (US M10 reference, spec SW-SETUP)
    zheel = FP[:, 2].min() - 0.012
    cx = float(np.median(FP[:, 0]))
    Pp, Fp = shoe_mesh(cx, zheel, L, side, 'upper'); add_part(Pp, Fp, 5, fb)
    Pp, Fp = shoe_mesh(cx, zheel, L, side, 'sole'); add_part(Pp, Fp, 6, fb)
    # laces: 5 bars across the instep, following the upper surface
    for k in range(5):
        u = 0.30 + k * 0.06
        w, hh, bend = shoe_profile(u)
        y = (SOLE - 0.003) + hh + 0.0012
        z = zheel + u * L
        bar = np.array([[0, math.cos(2 * math.pi * a_ / 8) * 0.0017, math.sin(2 * math.pi * a_ / 8) * 0.0026] for a_ in range(8)])
        secs = []
        for xx in np.linspace(-0.016, 0.016, 7):
            sag = -0.010 * (xx / 0.03) ** 2
            secs.append(bar + np.array([cx + xx - side * bend, y + sag, z]))
        Pp, Fp = loft(secs); add_part(Pp, Fp, 7, fb)
    print('shoe', s, 'cx', cx, 'heel z', zheel)

shoe_P = np.array(shoe_P); 

# ------------------------------------------------------------------ eyes (sculpted, implied by form)
def uv_sphere(c, r, n=14):
    pts = []; fs = []
    for i in range(n + 1):
        th = math.pi * i / n
        for j in range(2 * n):
            ph_ = 2 * math.pi * j / (2 * n)
            pts.append([c[0] + r * math.sin(th) * math.cos(ph_), c[1] + r * math.cos(th), c[2] + r * math.sin(th) * math.sin(ph_)])
    for i in range(n):
        for j in range(2 * n):
            a = i * 2 * n + j; b = i * 2 * n + (j + 1) % (2 * n); c_ = (i + 1) * 2 * n + (j + 1) % (2 * n); d = (i + 1) * 2 * n + j
            fs.append([a, b, c_, d])
    return np.array(pts), fs

# ------------------------------------------------------------------ Catmull-Clark (linear operator applied to positions AND skin weights)
def catmull_clark(P, W, faces, freg):
    nv = len(P)
    edges = {}
    for fi, f in enumerate(faces):
        n = len(f)
        for k in range(n):
            a, b = f[k], f[(k + 1) % n]
            key = (min(a, b), max(a, b))
            edges.setdefault(key, []).append(fi)
    ekeys = list(edges.keys()); eidx = {k: i for i, k in enumerate(ekeys)}
    X = np.hstack([P, W])
    FP_ = np.array([X[f].mean(0) for f in faces])
    E = np.zeros((len(ekeys), X.shape[1])); boundary_e = np.zeros(len(ekeys), bool)
    for i, (a, b) in enumerate(ekeys):
        fl = edges[(a, b)]
        if len(fl) == 2:
            E[i] = (X[a] + X[b] + FP_[fl[0]] + FP_[fl[1]]) / 4
        else:
            E[i] = (X[a] + X[b]) / 2; boundary_e[i] = True
    # vertex points
    vf = [[] for _ in range(nv)]
    for fi, f in enumerate(faces):
        for v in f: vf[v].append(fi)
    ve = [[] for _ in range(nv)]
    for i, (a, b) in enumerate(ekeys):
        ve[a].append(i); ve[b].append(i)
    NV = X.copy()
    for v in range(nv):
        if not ve[v]: continue
        be = [e for e in ve[v] if boundary_e[e]]
        if be:
            if len(be) == 2:
                o = [ekeys[e][0] if ekeys[e][1] == v else ekeys[e][1] for e in be]
                NV[v] = (X[o[0]] + 6 * X[v] + X[o[1]]) / 8
            continue
        n = len(vf[v])
        Fm = FP_[vf[v]].mean(0)
        Rm = np.array([(X[ekeys[e][0]] + X[ekeys[e][1]]) / 2 for e in ve[v]]).mean(0)
        NV[v] = (Fm + 2 * Rm + (n - 3) * X[v]) / n
    out = np.vstack([NV, E, FP_])
    eo = nv; fo = nv + len(ekeys)
    nf = []; nreg = []
    for fi, f in enumerate(faces):
        n = len(f)
        for k in range(n):
            a = f[k]; b = f[(k + 1) % n]; pz = f[(k - 1) % n]
            e1 = eo + eidx[(min(a, b), max(a, b))]; e0 = eo + eidx[(min(pz, a), max(pz, a))]
            nf.append([a, e1, fo + fi, e0]); nreg.append(freg[fi])
    return out[:, :3], out[:, 3:], nf, nreg

freg = [0] * len(faces)
# drop unreferenced verts after face deletion
used2 = sorted(set(i for f in faces for i in f))
rm = -np.ones(len(P), dtype=np.int64); rm[used2] = np.arange(len(used2))
P = P[used2]; W = W[used2]; faces = [[int(rm[i]) for i in f] for f in faces]
for _ in range(SUBDIV):
    P, W, faces, freg = catmull_clark(P, W, faces, freg)
# materials from the smooth region fields, evaluated at fine face centroids (smooth hems)
Fa = np.array([f for f in faces if len(f) == 4]); assert len(Fa) == len(faces) or SUBDIV == 0
freg = [0] * len(faces)
RF = fields(P, W).astype(np.float32)
# hem ridges: a 2 mm rolled hem right inside every garment edge
Nh = vnormals(P, faces)
for c in (0, 1, 3):
    f = RF[:, c]
    ridge = np.exp(-((f - 0.006) / 0.004) ** 2) * (f > 0)
    P = P + Nh * (0.0016 * ridge)[:, None]

# append shoes & eyes (rigid, already smooth)
allP = [P]; allW = [W]; allF = [faces]; allR = [freg]; off = len(P)
Ws = np.zeros((len(shoe_P), nB)); Ws[np.arange(len(shoe_P)), [keep_index[b] for b in shoe_bone]] = 1
allP.append(shoe_P); allW.append(Ws); allF.append([[i + off for i in f] for f in shoe_F]); allR.append(shoe_R); off += len(shoe_P)
for c in (eyeL, eyeR):
    ep, ef = uv_sphere(c + np.array([0, 0, -eye_rad * 0.15]), eye_rad * 0.98)
    We = np.zeros((len(ep), nB)); We[:, keep_index['head']] = 1
    allP.append(ep); allW.append(We); allF.append([[i + off for i in f] for f in ef]); allR.append([8] * len(ef)); off += len(ep)
P = np.vstack(allP); W = np.vstack(allW)
RF = np.vstack([RF, -np.ones((len(P) - len(RF), 4), np.float32)])
faces = [f for l in allF for f in l]; freg = [r for l in allR for r in l]

# top-4 weights
order = np.argsort(-W, axis=1)[:, :4]
J = order.astype(np.uint8)
Wt = np.take_along_axis(W, order, 1)
Wt[Wt < 0.01] = 0
s = Wt.sum(1); s[s == 0] = 1; Wt = (Wt / s[:, None]).astype(np.float32)

# triangulate per region (smooth normals over the whole mesh, then split normals at the shoe)
tris = {}
for f, r in zip(faces, freg):
    for k in range(1, len(f) - 1):
        tris.setdefault(r, []).append([f[0], f[k], f[k + 1]])
def tri_normals(P, T):
    N = np.zeros_like(P)
    T = np.array(T)
    n = np.cross(P[T[:, 1]] - P[T[:, 0]], P[T[:, 2]] - P[T[:, 0]])
    for c in range(3): np.add.at(N, T[:, c], n)
    l = np.linalg.norm(N, axis=1); l[l == 0] = 1
    return (N / l[:, None]).astype(np.float32)
Nrm = tri_normals(P, [t for r in tris for t in tris[r]])

# ------------------------------------------------------------------ glTF writer
MATS = [
    ('clay_skin',   [0x4A/255, 0x4D/255, 0x51/255], 0.0, 0.84),
    ('linen_polo',  [0xE9/255, 0xE4/255, 0xDA/255], 0.0, 0.92),
    ('linen_trouser', [0xD9/255, 0xD3/255, 0xC6/255], 0.0, 0.93),
    ('leather_glove', [0xF3/255, 0xF0/255, 0xE8/255], 0.0, 0.62),
    ('belt',        [0x2C/255, 0x2E/255, 0x2F/255], 0.0, 0.55),
    ('shoe_upper',  [0xF1/255, 0xEF/255, 0xEA/255], 0.0, 0.48),
    ('shoe_sole',   [0x3B/255, 0x3E/255, 0x40/255], 0.0, 0.80),
    ('shoe_lace',   [0xE6/255, 0xE2/255, 0xD8/255], 0.0, 0.90),
    ('clay_eye',    [0x55/255, 0x58/255, 0x5C/255], 0.0, 0.55),
]
# srgb->linear for baseColorFactor
def lin(c): return [((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c]

bin_ = bytearray()
bviews = []; accs = []
def add_view(data, target=None):
    global bin_
    while len(bin_) % 4: bin_ += b'\0'
    off = len(bin_); bin_ += data
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
    if target: v['target'] = target
    bviews.append(v); return len(bviews) - 1
def add_acc(arr, ctype, typ, target=None, minmax=False, normalized=False):
    arr = np.ascontiguousarray(arr)
    bv = add_view(arr.tobytes(), target)
    a = {'bufferView': bv, 'componentType': ctype, 'count': int(arr.shape[0]), 'type': typ}
    if normalized: a['normalized'] = True
    if minmax:
        a['min'] = [float(x) for x in arr.min(0)]; a['max'] = [float(x) for x in arr.max(0)]
    accs.append(a); return len(accs) - 1

aPos = add_acc(P.astype(np.float32), 5126, 'VEC3', 34962, True)
aNor = add_acc(Nrm, 5126, 'VEC3', 34962)
aJ = add_acc(J, 5121, 'VEC4', 34962)
aW = add_acc(Wt, 5126, 'VEC4', 34962)
aR = add_acc((np.clip(RF * 20, -1, 1) * 0.5 + 0.5).astype(np.float32), 5126, 'VEC4', 34962)
prims = []
for r in sorted(tris):
    T = np.array(tris[r], dtype=np.uint32).reshape(-1)
    ai = add_acc(T, 5125, 'SCALAR', 34963)
    attrs = {'POSITION': aPos, 'NORMAL': aNor, 'JOINTS_0': aJ, 'WEIGHTS_0': aW}
    if r == 0: attrs['COLOR_0'] = aR
    prims.append({'attributes': attrs, 'indices': ai, 'material': r})

# skeleton nodes: identity rest rotations, translation = head - parent head (world-aligned rest frames)
nodes = [{'name': 'Golfer', 'children': [1, 2], 'extras': {}}, {'name': 'GolferMesh', 'mesh': 0, 'skin': 0}]
bone_node = {}
for i, b in enumerate(KEEP): bone_node[b] = 2 + i
for b in KEEP:
    par = B[b]['parent']
    par = kept_ancestor(par) if par else None
    t = heads[b] - (heads[par] if par else np.zeros(3))
    n = {'name': b, 'translation': [float(x) for x in t], 'extras': {'tail': [float(x) for x in tails[b]], 'head': [float(x) for x in heads[b]]}}
    ch = [bone_node[c] for c in KEEP if B[c]['parent'] and kept_ancestor(B[c]['parent']) == b and c != b]
    if ch: n['children'] = ch
    nodes.append(n)
ibm = np.zeros((nB, 16), np.float32)
for i, b in enumerate(KEEP):
    m = np.eye(4); m[:3, 3] = -heads[b]
    ibm[i] = m.T.reshape(-1)  # column-major
aIBM = add_acc(ibm, 5126, 'MAT4')
meta = {
    'source': 'MakeHuman 1.x base mesh, macro targets, default skeleton and weights (CC0, makehumancommunity/makehuman)',
    'license': 'CC0-1.0', 'height_m': TARGET_HEIGHT, 'sole_m': SOLE, 'bones': nB,
    'eyes': [[float(x) for x in eyeL], [float(x) for x in eyeR]],
}
nodes[0]['extras'] = meta
gltf = {
    'asset': {'version': '2.0', 'generator': 'beginners-tee tools/golfer/build_golfer.py', 'copyright': 'CC0 1.0: derived from MakeHuman CC0 assets'},
    'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': nodes,
    'meshes': [{'name': 'golfer', 'primitives': prims}],
    'skins': [{'joints': [bone_node[b] for b in KEEP], 'skeleton': bone_node['root'], 'inverseBindMatrices': aIBM}],
    'materials': [{'name': n, 'pbrMetallicRoughness': {'baseColorFactor': lin(c) + [1], 'metallicFactor': m, 'roughnessFactor': ro}} for n, c, m, ro in MATS],
    'accessors': accs, 'bufferViews': bviews, 'buffers': [{'byteLength': 0}],
}
while len(bin_) % 4: bin_ += b'\0'
gltf['buffers'][0]['byteLength'] = len(bin_)
js = json.dumps(gltf, separators=(',', ':')).encode()
while len(js) % 4: js += b' '
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'wb') as fo:
    fo.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(bin_)))
    fo.write(struct.pack('<II', len(js), 0x4E4F534A)); fo.write(js)
    fo.write(struct.pack('<II', len(bin_), 0x004E4942)); fo.write(bin_)
print('wrote', OUT, 'verts', len(P), 'tris', sum(len(t) for t in tris.values()), 'bones', nB, 'bytes', os.path.getsize(OUT))
print('height', P[:, 1].max(), 'shoulder L', heads['upperarm01.L'], 'wrist L', heads['wrist.L'], 'foot L', heads['foot.L'])
