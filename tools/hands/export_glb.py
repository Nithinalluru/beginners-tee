"""Export the rigged, skinned anatomical hands to public/models/hands.glb and bake the grip pose table.

  blender -b --factory-startup --python tools/hands/export_glb.py

* glTF 2.0 + KHR_mesh_quantization (core three.js GLTFLoader support, no WASM decoder needed):
  POSITION = SHORT normalized (metres, 0.03 mm steps), JOINTS_0 = UNSIGNED_BYTE, WEIGHTS_0 = UNSIGNED_BYTE
  normalized, COLOR_0 = UNSIGNED_BYTE normalized RGBA (skin / nail / glove leather / trim with the baked
  seam + crease tint), uint16 indices. Normals are rebuilt in the browser (computeVertexNormals).
* Two skins: 'hand_L' (lead, gloved, mirrored skeleton) and 'hand_R' (trail, bare). 19 joints each,
  rest pose = the sculpt's open hand; inverse bind matrices = inverse(rest world).
* src/studio/grip/hand-data.ts: per grip style, per hand, the local quaternion of every joint (+ wrist
  translation) in GRIP space, the grip cross-section rings, putter strength offsets, landmark points
  (V crease, contact lines) and body landmarks. Generated -- do not edit by hand.
"""
import os, sys, json, struct
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
import numpy as np
import hand_model as hm, rig, grip_geom as gg
import grip_solver as gs
from grip_solver import PI, DEG

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT_GLB = os.path.join(ROOT, 'public', 'models', 'hands.glb')
OUT_TS = os.path.join(ROOT, 'src', 'studio', 'grip', 'hand-data.ts')
CACHE = os.path.join(HERE, 'cache')
NB = len(hm.BONE_ORDER)

# albedo (linear-ish sRGB bytes) per region:
# 0 skin, 1 nail, 2 Cabretta glove leather, 3 glove cuff/Velcro tab, 4 dark-graphite lycra knuckle gusset,
# 5 embossed Beginner's Tee logo mark, 6 tailored dark-slate performance sleeve cuff
ALB = {'R': {0: (198, 146, 116), 1: (226, 190, 178), 6: (38, 44, 50)},
       'L': {0: (198, 146, 116), 1: (226, 190, 178), 2: (222, 217, 206), 3: (32, 56, 48),
             4: (58, 64, 70), 5: (234, 212, 152), 6: (38, 44, 50)}}
SEAM = np.array([104, 100, 92.0]); CREASE = np.array([150, 98, 78.0])

def vcolor(side, d):
    reg = d['reg'].astype(int); tint = d['tint']
    C = np.zeros((len(reg), 4)); C[:, 3] = 255
    for r, c in ALB[side].items(): C[reg == r, :3] = c
    tgt = SEAM if side == 'L' else CREASE
    k = (tint * (0.90 if side == 'L' else 0.55))[:, None]
    apply_m = (reg <= 1)[:, None] if side == 'R' else (reg == 2)[:, None]
    C[:, :3] = np.where(apply_m, C[:, :3] * (1 - k) + tgt * k, C[:, :3])
    return np.clip(np.round(C), 0, 255).astype(np.uint8)

def quat(R): return gs.quat(R)

def smooth_colors(C, F, iters=1, lam=0.22):
    """Anti-alias the per-vertex material borders (glove trim / cuff / nails) with a light Laplacian pass."""
    X = C[:, :3].astype(np.float64); n = len(X)
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=n).astype(np.float64)
    for _ in range(iters):
        acc = np.zeros_like(X); np.add.at(acc, e[:, 0], X[e[:, 1]])
        X = (1 - lam) * X + lam * acc / np.maximum(deg, 1)[:, None]
    out = C.copy(); out[:, :3] = np.clip(np.round(X), 0, 255).astype(np.uint8); return out

class GLB:
    def __init__(self): self.bin = bytearray(); self.views = []; self.acc = []
    def view(self, data, target=None, stride=None):
        while len(self.bin) % 4: self.bin += b'\0'
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        self.bin += data; self.views.append(v); return len(self.views) - 1
    def accessor(self, arr, ctype, typ, normalized=False, target=None, minmax=False, pad_to=None):
        n = arr.shape[0]; comps = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[typ]
        a2 = arr.reshape(n, comps)
        if pad_to:  # pad each element to pad_to components (4-byte aligned stride)
            p = np.zeros((n, pad_to), dtype=a2.dtype); p[:, :comps] = a2; raw = p.tobytes(); stride = p.itemsize * pad_to
        else:
            raw = a2.tobytes(); stride = None
        vi = self.view(raw, target, stride)
        a = {'bufferView': vi, 'componentType': ctype, 'count': n, 'type': typ}
        if normalized: a['normalized'] = True
        if minmax:
            a['min'] = a2.min(0).tolist(); a['max'] = a2.max(0).tolist()
        self.acc.append(a); return len(self.acc) - 1

def build():
    L, R, gl, bare = gs.load_hands(CACHE)
    raw = {'L': dict(np.load(os.path.join(CACHE, 'hand_glove.npz'))), 'R': dict(np.load(os.path.join(CACHE, 'hand_bare.npz')))}
    g = GLB(); nodes = []; meshes = []; skins = []; scene_nodes = []
    for side, h in (('L', L), ('R', R)):
        B = h.B; RL = rig.rest_local(B)
        base = len(nodes)
        jn = {}
        for i, b in enumerate(hm.BONE_ORDER):
            R0, t0 = RL[b]
            nodes.append({'name': f'{side}_{b}', 'rotation': [float(x) for x in quat(R0)], 'translation': [float(x) for x in t0]})
            jn[b] = base + i
        for b in hm.BONE_ORDER:
            ch = [jn[c] for c in rig.CHILDREN[b]]
            if ch: nodes[jn[b]]['children'] = ch
        IBM = np.zeros((NB, 4, 4), dtype=np.float32)
        for i, b in enumerate(hm.BONE_ORDER):
            M = np.eye(4); M[:3, :3] = B[b].R.T; M[:3, 3] = -B[b].R.T @ B[b].head
            IBM[i] = M.T  # column-major
        ibm = g.accessor(IBM.reshape(NB, 16), 5126, 'MAT4')
        skins.append({'name': f'skin_{side}', 'joints': [jn[b] for b in hm.BONE_ORDER], 'inverseBindMatrices': ibm, 'skeleton': jn['wrist']})
        V = h.V.astype(np.float64)
        assert np.abs(V).max() < 0.99
        pos = np.round(V * 32767).astype(np.int16)
        a_pos = g.accessor(pos, 5122, 'VEC3', normalized=True, target=34962, pad_to=4)
        g.acc[a_pos]['min'] = (pos.min(0) / 32767).tolist(); g.acc[a_pos]['max'] = (pos.max(0) / 32767).tolist()
        idx = h.idx.astype(np.uint8)
        ww = h.ww.astype(np.float64); wq = np.floor(ww * 255).astype(np.int32)
        rem = 255 - wq.sum(1); wq[np.arange(len(wq)), np.argmax(ww, 1)] += rem   # exact 255 sum
        a_j = g.accessor(idx, 5121, 'VEC4', target=34962)
        a_w = g.accessor(wq.astype(np.uint8), 5121, 'VEC4', normalized=True, target=34962)
        a_c = g.accessor(smooth_colors(vcolor(side, raw[side]), h.F), 5121, 'VEC4', normalized=True, target=34962)
        F = h.F.astype(np.uint16)
        a_i = g.accessor(F.reshape(-1), 5123, 'SCALAR', target=34963)
        mat = len(meshes)
        meshes.append({'name': f'hand_{side}', 'primitives': [{'attributes': {'POSITION': a_pos, 'JOINTS_0': a_j, 'WEIGHTS_0': a_w, 'COLOR_0': a_c},
                                                               'indices': a_i, 'material': mat}]})
        mesh_node = len(nodes); nodes.append({'name': f'hand_{side}_mesh', 'mesh': mat, 'skin': len(skins) - 1})
        root = len(nodes); nodes.append({'name': f'hand_{side}', 'children': [jn['wrist'], mesh_node]})
        scene_nodes.append(root)
    mats = [{'name': 'glove', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 0.62}},
            {'name': 'skin', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1], 'metallicFactor': 0, 'roughnessFactor': 0.55}}]
    J = {'asset': {'version': '2.0', 'generator': "Beginner's Tee tools/hands/export_glb.py (CC0 procedural sculpt)", 'copyright': 'CC0 1.0'},
         'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
         'scene': 0, 'scenes': [{'name': 'hands', 'nodes': scene_nodes}], 'nodes': nodes, 'meshes': meshes, 'skins': skins,
         'materials': mats, 'accessors': g.acc, 'bufferViews': g.views, 'buffers': [{'byteLength': 0}]}
    while len(g.bin) % 4: g.bin += b'\0'
    J['buffers'][0]['byteLength'] = len(g.bin)
    js = json.dumps(J, separators=(',', ':')).encode()
    while len(js) % 4: js += b' '
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(g.bin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(g.bin), 0x004E4942) + bytes(g.bin)
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    open(OUT_GLB, 'wb').write(out)
    print(f'[export] {OUT_GLB}: {len(out)} bytes')
    return L, R

# ---------------------------------------------------------------- pose table
def pose_entry(h, p):
    loc, Rw, tw = h.decode(p)
    RL = rig.rest_local(h.B); q = []
    for b in hm.BONE_ORDER:
        if b == 'wrist': q.append([*quat(Rw), *tw])
        else:
            R0, _ = RL[b]; q.append([*quat(R0 @ loc.get(b, np.eye(3)))])
    return q

def ry(a):
    c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])

STRENGTH_DEG = 18.0     # per detent (audit §2.2: 15-20 deg per step, seen from the butt end)
PUTT_MAX = 0.0          # putter grips are locked neutral: palms parallel to the face (audit §2.3, SW-GRIP-08)

def putter_offsets(XL, XR):
    """For each sampled strength rotation a, the outward push (m) of each hand that keeps >= 0.35 mm clearance
    from the flat-top putter grip. Returned as rows [a_deg, dL, dR]."""
    rows = []
    cL = XL.mean(0); cR = XR.mean(0)
    for a in np.linspace(-PUTT_MAX, PUTT_MAX, 9):
        M = ry(-a * DEG); row = [float(a)]
        for X, c in ((XL, cL), (XR, cR)):
            Y = X @ M.T; n = M @ np.array([c[0], 0, c[2]]); n /= np.linalg.norm(n)
            d = 0.0
            for _ in range(200):
                if gg.grip_sd(Y + n * d, 'putt').min() >= 0.00035: break
                d += 0.0002
            row.append(round(d, 5))
        rows.append(row)
    return rows

def landmarks(h, p, kind):
    X, W = h.posed(p)
    # V crease: web between the thumb and index (thumb_02 head / index_01 head), pushed dorsally
    a = W['thumb_02'][1]; b = W['index_01'][1]; v = 0.5 * (a + b)
    dors = W['palm'][0][:, 2]
    crease = v + dors * 0.008
    return X, crease

def contact_line(h, p, kind):
    """Gold dashed line on the grip surface. Full swing: lead palm diagonal from the base of the pinky to the
    middle pad of the index. Putter: up the lifeline (heel of the thenar pad to the base of the index)."""
    X, _ = h.posed(p)
    if kind == 'full': ids = [h.pick('pinky_01', 0.05, -1), h.pick('index_02', 0.5, -1)]
    else: ids = [h.pick('palm', 0.012, -1, -0.010), h.pick('palm', 0.070, -1, -0.006)]
    P = X[ids]; out = []
    for t in np.linspace(0, 1, 24):
        q = P[0] * (1 - t) + P[1] * t
        th = np.arctan2(q[0], q[2]); u = -q[1]
        out.append([float(th), float(u)])
    # unwrap angle
    th = np.unwrap([o[0] for o in out]); return [[float(a), o[1]] for a, o in zip(th, out)]

def grip_rings(kind, nu=40, nr=72):
    V, F = gg.grip_mesh(kind, nu=nu, nr=nr)
    ring = V[:-1].reshape(-1, nr, 3)
    return [[round(float(r[0, 1]), 5), [[round(float(p[0]), 5), round(float(p[2]), 5)] for p in r]] for r in ring]

def bake(L, R):
    P = json.load(open(os.path.join(CACHE, 'poses.json')))
    order = ['interlock', 'overlap', 'tenfinger', 'reverse_overlap', 'prayer', 'claw', 'left_hand_low', 'choke_down']
    data = {'bones': hm.BONE_ORDER, 'parents': [rig.PARENT[b] for b in hm.BONE_ORDER], 'strengthDeg': STRENGTH_DEG, 'puttMaxDeg': PUTT_MAX,
            'grips': {}, 'rings': {'full': grip_rings('full'), 'putt': grip_rings('putt')},
            'gripLen': gg.GRIP_LEN, 'shaftR': list(gg.SHAFT_R),
            'basis': {k: gg.address_basis(k).T.tolist() for k in ('full', 'putt')},
            'body': {k: {n: [float(x) for x in gg.to_grip(v, k)] for n, v in gg.BODY[k].items()} for k in ('full', 'putt')}}
    for gname in order:
        e = P[gname]; kind = e['kind']; pL = np.array(e['L']); pR = np.array(e['R'])
        XL, cL = landmarks(L, pL, kind); XR, cR = landmarks(R, pR, kind)
        ent = {'kind': kind, 'L': pose_entry(L, pL), 'R': pose_entry(R, pR), 'creaseL': cL.tolist(), 'creaseR': cR.tolist(),
               'line': contact_line(L if gname != 'left_hand_low' else L, pL, kind),
               'lineTrail': contact_line(R, pR, kind) if kind == 'putt' else None,
               'chokeIn': round(0.038 / 0.0254, 2) if gname == 'choke_down' else 0}
        data['grips'][gname] = ent
        print(f'[bake] {gname}')
    def r(x):
        if isinstance(x, float): return round(x, 5)
        if isinstance(x, list): return [r(y) for y in x]
        if isinstance(x, dict): return {k: r(v) for k, v in x.items()}
        return x
    body = json.dumps(r(data), separators=(',', ':'))
    ts = ('/* eslint-disable */\n// GENERATED by tools/hands/export_glb.py -- do not edit by hand.\n'
          '// Grip-space pose table for public/models/hands.glb (+Y up the shaft to the butt cap at y=0, +X target, +Z top of grip; metres).\n'
          "import type { HandData } from './types';\n"
          f'export const HAND_DATA: HandData = {body};\n')
    os.makedirs(os.path.dirname(OUT_TS), exist_ok=True)
    open(OUT_TS, 'w').write(ts); print(f'[bake] {OUT_TS}: {len(ts)} chars')

if __name__ == '__main__':
    L, R = build()
    bake(L, R)
