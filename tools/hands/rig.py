"""Rig utilities: skin weights, mirroring, forward kinematics and linear blend skinning (numpy)."""
import numpy as np
from hand_model import BONE_ORDER, Bone, rot_axis, nrm

PARENT = {'wrist': None, 'palm': 'wrist', 'ring_00': 'palm', 'pinky_00': 'palm',
          'thumb_01': 'palm', 'thumb_02': 'thumb_01', 'thumb_03': 'thumb_02'}
for f in ('index', 'middle', 'ring', 'pinky'):
    PARENT[f + '_01'] = {'index': 'palm', 'middle': 'palm', 'ring': 'ring_00', 'pinky': 'pinky_00'}[f]
    PARENT[f + '_02'] = f + '_01'; PARENT[f + '_03'] = f + '_02'
CHILDREN = {b: [c for c, p in PARENT.items() if p == b] for b in BONE_ORDER}
BI = {b: i for i, b in enumerate(BONE_ORDER)}

def mirror_skeleton(B):
    """X-mirror a right-hand skeleton into a left hand keeping right-handed bone frames.
    Mirrored local coords are (-x, y, z)."""
    S = np.diag([-1.0, 1.0, 1.0]); M = {}
    for n, b in B.items():
        m = Bone.__new__(Bone); m.name, m.parent = b.name, b.parent
        m.head = S @ b.head; m.tail = S @ b.tail; m.length = b.length
        R = S @ b.R; R[:, 0] *= -1.0; m.R = R; M[n] = m
    return M

def seg_dist(P, a, b):
    ab = b - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1)
    return np.linalg.norm(P - (a + t[:, None] * ab), axis=1)

def skin_weights(B, V, owner, power=7.0):
    """Top-4 weights. Candidates: the owner bone, its parent, children and (palm family) siblings."""
    n = len(V); nb = len(BONE_ORDER)
    dist = np.stack([seg_dist(V, B[b].head, B[b].tail) for b in BONE_ORDER], 1)  # (n, nb)
    allow = np.zeros((n, nb), dtype=bool)
    fam = {}
    for b in BONE_ORDER:
        s = {b}; p = PARENT[b]
        if p: s.add(p)
        s.update(CHILDREN[b])
        if b in ('palm', 'ring_00', 'pinky_00', 'thumb_01'):
            s.update(['palm', 'ring_00', 'pinky_00', 'thumb_01', 'index_01', 'middle_01'])
        if b == 'wrist': s.update(['palm'])
        fam[b] = [BI[x] for x in s]
    for b in BONE_ORDER:
        rows = owner == BI[b]
        allow[np.ix_(rows, fam[b])] = True
    allow[owner < 0, :] = True
    w = np.where(allow, 1.0 / np.maximum(dist, 2e-4) ** power, 0.0)
    # the forearm never takes finger weights; palm vertices stay rigid-ish against fingers
    w /= w.sum(1, keepdims=True)
    idx = np.argsort(-w, axis=1)[:, :4]
    ww = np.take_along_axis(w, idx, 1); ww /= ww.sum(1, keepdims=True)
    ww[ww < 0.004] = 0; ww /= ww.sum(1, keepdims=True)
    return idx.astype(np.uint16), ww.astype(np.float32)

def smooth_weights(F, idx, ww, nb, iters=2, lam=0.5):
    """Laplacian smoothing of dense weights over the mesh graph, keeping each finger's phalanges
    strictly isolated from neighbouring fingers so flexed joints never tear or spike."""
    n = len(idx); W = np.zeros((n, nb)); np.put_along_axis(W, idx.astype(np.int64), ww, 1)
    dom = idx[:, 0].astype(np.int64)
    allow = np.ones((n, nb), dtype=bool)
    for f in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        ph = [BI[f'{f}_01'], BI[f'{f}_02'], BI[f'{f}_03']]
        own = set(ph)
        if f in ('ring', 'pinky'): own.add(BI[f'{f}_00'])
        own.add(BI['palm'])
        mask = np.isin(dom, ph)
        if mask.any():
            bad = [i for i in range(nb) if i not in own]
            allow[np.ix_(mask, bad)] = False
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.concatenate([e, e[:, ::-1]])
    deg = np.bincount(e[:, 0], minlength=n).astype(np.float64)
    for _ in range(iters):
        acc = np.zeros_like(W); np.add.at(acc, e[:, 0], W[e[:, 1]])
        W = (1 - lam) * W + lam * acc / np.maximum(deg, 1)[:, None]
        W *= allow
        W /= np.maximum(W.sum(1, keepdims=True), 1e-12)
    i2 = np.argsort(-W, axis=1)[:, :4]; w2 = np.take_along_axis(W, i2, 1)
    w2[w2 < 0.004] = 0; w2 /= w2.sum(1, keepdims=True)
    return i2.astype(np.uint16), w2.astype(np.float32)

# ------------------------------------------------------------------ FK / LBS
def rest_local(B):
    """Rest local rotation (3x3) and translation of each bone relative to its parent."""
    out = {}
    for b in BONE_ORDER:
        p = PARENT[b]
        if p is None:
            out[b] = (B[b].R.copy(), B[b].head.copy())
        else:
            Rp = B[p].R; out[b] = (Rp.T @ B[b].R, Rp.T @ (B[b].head - B[p].head))
    return out

def fk(B, RL, local_rot, root_R=None, root_t=None):
    """World transforms. local_rot[b] = pose rotation in the bone's own rest frame.
    root_R / root_t = world rotation and position of the wrist bone frame (defaults: rest)."""
    W = {}; I = np.eye(3)
    for b in BONE_ORDER:
        R0, t0 = RL[b]; d = local_rot.get(b, I); p = PARENT[b]
        if p is None:
            W[b] = ((root_R if root_R is not None else R0) @ d, root_t if root_t is not None else t0)
        else:
            Rp, tp = W[p]; W[b] = (Rp @ R0 @ d, tp + Rp @ t0)
    return W

def skin_matrices(B, W):
    """3x4 skinning transforms: world_posed * inverse(rest_world)."""
    M = np.zeros((len(BONE_ORDER), 3, 4))
    for i, b in enumerate(BONE_ORDER):
        Rw, tw = W[b]; R0 = B[b].R; h = B[b].head
        A = Rw @ R0.T; M[i, :, :3] = A; M[i, :, 3] = tw - A @ h
    return M

def lbs(V, idx, ww, M):
    out = np.zeros_like(V)
    for k in range(idx.shape[1]):
        Mi = M[idx[:, k].astype(np.int64)]
        out += ww[:, k:k+1] * (np.einsum('nij,nj->ni', Mi[:, :, :3], V) + Mi[:, :, 3])
    return out
