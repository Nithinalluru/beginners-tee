"""Grip geometry shared by the solver, the exporter and the verifier (grip space).

Grip space: +Y up the shaft toward the butt cap (cap at y = 0), +X = target, +Z = the top of the
grip as the golfer sees it. u = -y = distance down from the butt end. Metres.
"""
import numpy as np

IN = 0.0254
GRIP_LEN = 10.5 * IN
# full-swing round grip: (u, radius)
FULL_PROFILE = np.array([[0.0, 0.0113], [0.003, 0.01205], [0.0127, 0.0119], [0.0762, 0.01145],
                         [0.1524, 0.0108], [0.2286, 0.0100], [GRIP_LEN, 0.0094]])
SHAFT_R = (0.0076, 0.0055)       # steel shaft radius under the grip end / at the tip
# pistol putter grip (flat top): (u, half-width a, top half-depth bt, bottom half-depth bb)
PUTT_PROFILE = np.array([[0.0, 0.0158, 0.0108, 0.0140], [0.0127, 0.0160, 0.0110, 0.0142], [0.10, 0.0148, 0.0102, 0.0132],
                         [0.20, 0.0132, 0.0094, 0.0118], [GRIP_LEN, 0.0122, 0.0088, 0.0110]])
PUTT_TOP_CORNER = 0.0035

def full_r(u):
    return np.interp(u, FULL_PROFILE[:, 0], FULL_PROFILE[:, 1])

def putt_dims(u):
    return (np.interp(u, PUTT_PROFILE[:, 0], PUTT_PROFILE[:, 1]), np.interp(u, PUTT_PROFILE[:, 0], PUTT_PROFILE[:, 2]),
            np.interp(u, PUTT_PROFILE[:, 0], PUTT_PROFILE[:, 3]))

def sd_rrect(x, z, a, b, c):
    qx = np.abs(x) - (a - c); qz = np.abs(z) - (b - c)
    return np.hypot(np.maximum(qx, 0), np.maximum(qz, 0)) + np.minimum(np.maximum(qx, qz), 0) - c

def grip_sd(P, kind='full'):
    """Signed distance (m) from grip-space points to the grip surface (negative = inside)."""
    x, y, z = P[:, 0], P[:, 1], P[:, 2]; u = np.clip(-y, 0, GRIP_LEN)
    if kind == 'full':
        side = np.hypot(x, z) - full_r(u)
    else:
        a, bt, bb = putt_dims(u)
        top = sd_rrect(x, z, a, bt * 2, PUTT_TOP_CORNER)          # flat top edge at z = +bt
        top = sd_rrect(x, z - bt * 0.0, a, bt, PUTT_TOP_CORNER)
        bot = sd_rrect(x, z, a, bb, np.minimum(a, bb) * 0.92)
        side = np.where(z >= 0, top, bot)
    cap = y                                   # above the butt cap
    return np.maximum(side, cap)

def grip_mesh(kind='full', nu=96, nr=96):
    """Closed grip surface (vertices, triangles) with a domed butt cap, grip space."""
    us = np.concatenate([np.linspace(0, 0.006, 8)[:-1], np.linspace(0.006, GRIP_LEN, nu)])
    th = np.linspace(0, 2 * np.pi, nr, endpoint=False)
    V = []; 
    for u in us:
        if kind == 'full':
            r = full_r(u); ring = np.stack([r * np.sin(th), np.full(nr, -u), r * np.cos(th)], 1)
        else:
            a, bt, bb = putt_dims(u)
            ring = []
            for t in th:
                d = np.array([np.sin(t), np.cos(t)])
                # march the rounded-rect / rounded-bottom profile along direction d
                lo_, hi_ = 0.0, 0.05
                for _ in range(40):
                    m = (lo_ + hi_) / 2; px, pz = d * m
                    s = sd_rrect(np.array([px]), np.array([pz]), a, bt, PUTT_TOP_CORNER)[0] if pz >= 0 else \
                        sd_rrect(np.array([px]), np.array([pz]), a, bb, min(a, bb) * 0.92)[0]
                    lo_, hi_ = (m, hi_) if s < 0 else (lo_, m)
                ring.append([d[0] * lo_, -u, d[1] * lo_])
            ring = np.array(ring)
        if u < 0.006:  # domed cap: shrink rings toward the axis near the top
            k = np.sqrt(max(0.0, 1 - ((0.006 - u) / 0.006) ** 2)) * 0.25 + 0.75 if u > 0 else 0.0
            ring[:, [0, 2]] *= k
        V.append(ring)
    V = np.concatenate(V); F = []
    n = len(us)
    for i in range(n - 1):
        for j in range(nr):
            a = i * nr + j; b = i * nr + (j + 1) % nr; c = a + nr; d = b + nr
            F += [[a, c, b], [b, c, d]]
    # bottom cap (hidden in the shaft collar)
    ctr = len(V); V = np.vstack([V, [[0, -GRIP_LEN, 0]]])
    for j in range(nr):
        a = (n - 1) * nr + j; b = (n - 1) * nr + (j + 1) % nr; F.append([a, ctr, b])
    return V, np.array(F)

# ---------------------------------------------------------------- address frame (golfer space)
def address_basis(kind='full'):
    """Columns = grip X, Y, Z axes expressed in golfer space (Y up, +X target, golfer looks toward +Z)."""
    if kind == 'full':
        Y = np.array([0.08, 0.883, -0.469])
    else:
        Y = np.array([0.03, 0.945, -0.326])
    Y /= np.linalg.norm(Y); X = np.array([1.0, 0, 0]); X = X - Y * (X @ Y); X /= np.linalg.norm(X)
    Z = np.cross(X, Y)
    return np.stack([X, Y, Z], 1)

# body landmarks relative to the butt end of the grip, golfer space (metres) – 7-iron address
BODY = {
    'full': {'eye': (-0.03, 0.80, 0.06), 'lead_eye': (0.035, 0.80, 0.07), 'chin': (0.0, 0.70, 0.05), 'trail_ear': (-0.085, 0.77, 0.0),
             'trail_shoulder': (-0.19, 0.59, -0.03), 'lead_shoulder': (0.19, 0.62, -0.05),
             'lead_elbow': (0.10, 0.31, -0.03), 'trail_elbow': (-0.10, 0.27, -0.09)},
    'putt': {'eye': (-0.01, 0.62, 0.10), 'lead_eye': (0.03, 0.62, 0.11), 'chin': (0.0, 0.53, 0.08), 'trail_ear': (-0.08, 0.60, 0.04),
             'trail_shoulder': (-0.19, 0.45, 0.0), 'lead_shoulder': (0.19, 0.46, 0.0),
             'lead_elbow': (0.12, 0.25, -0.02), 'trail_elbow': (-0.12, 0.25, -0.02)},
}

def to_grip(v, kind='full'):
    return np.asarray(v) @ address_basis(kind)
