"""Beginner's Tee — anatomical hand sculpt (100% original, CC0-dedicated).

A right hand is described as a bone hierarchy (rest frames) plus signed-distance sculpt
primitives bound to each bone, and fine displacement detail (palm and digital creases,
dorsal knuckle wrinkles, nail plates, nail folds). The lead-hand golf glove is an extra
displacement layer (thickness, cuff lip, fourchette seams, knuckle perforations, Velcro tab
with stitching and an embossed mark, ribbed elastic cuff band).

Hand frame (right hand, metres): wrist crease centre at the origin, fingers +Y,
dorsal (back of hand) +Z, palm -Z, thumb toward -X. The left hand is the X-mirror.
Bone local frames: y along the bone, z toward the nail / dorsal side, x = y × z.

Runs under plain numpy (Blender's bundled numpy is fine). No third-party art is used.
"""
import numpy as np

# ------------------------------------------------------------------ math helpers
def nrm(v):
    v = np.asarray(v, dtype=np.float64); return v / np.linalg.norm(v)

def frame(y, zhint):
    y = nrm(y); z = np.asarray(zhint, dtype=np.float64); z = nrm(z - y * (z @ y)); x = np.cross(y, z)
    return np.stack([x, y, z], axis=1)  # columns = local axes in hand space

def rot_axis(axis, ang):
    a = nrm(axis); c, s = np.cos(ang), np.sin(ang); x, y, z = a
    return np.array([[c + x*x*(1-c), x*y*(1-c) - z*s, x*z*(1-c) + y*s],
                     [y*x*(1-c) + z*s, c + y*y*(1-c), y*z*(1-c) - x*s],
                     [z*x*(1-c) - y*s, z*y*(1-c) + x*s, c + z*z*(1-c)]])

def smin(a, b, k):
    if k <= 0: return np.minimum(a, b)
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0.0, 1.0)
    return b + (a - b) * h - k * h * (1.0 - h)

def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0); return t * t * (3 - 2 * t)

# ------------------------------------------------------------------ SDF primitives (local coords)
def sd_ellipsoid(p, r):
    r = np.asarray(r, dtype=np.float64)
    k0 = np.linalg.norm(p / r, axis=-1); k1 = np.linalg.norm(p / (r * r), axis=-1)
    return k0 * (k0 - 1.0) / np.maximum(k1, 1e-12)

def sd_limb(p, y0, y1, r0, r1, cap0=None, cap1=None):
    """Tapered limb along local y with an elliptical (x,z) section r=(rx,rz) and ellipsoidal ends."""
    x, y, z = p[..., 0], p[..., 1], p[..., 2]
    t = np.clip((y - y0) / (y1 - y0), 0.0, 1.0)
    t2 = t * t * (3 - 2 * t) * 0.35 + t * 0.65   # slight bulge-free S taper
    rx = r0[0] + (r1[0] - r0[0]) * t2; rz = r0[1] + (r1[1] - r0[1]) * t2
    c0 = cap0 if cap0 is not None else min(r0); c1 = cap1 if cap1 is not None else min(r1)
    dy = np.where(y < y0, (y - y0) / c0, np.where(y > y1, (y - y1) / c1, 0.0))
    e = np.sqrt((x / rx) ** 2 + (z / rz) ** 2 + dy ** 2)
    return (e - 1.0) * np.minimum(rx, rz) * 0.92

def sd_round_box(p, c, h, r):
    q = np.abs(p - np.asarray(c)) - (np.asarray(h) - r)
    return np.linalg.norm(np.maximum(q, 0.0), axis=-1) + np.minimum(np.max(q, axis=-1), 0.0) - r

def seg_dist2d(px, py, a, b):
    ax, ay = a; bx, by = b; vx, vy = bx - ax, by - ay
    t = np.clip(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy), 0, 1)
    return np.hypot(px - ax - t * vx, py - ay - t * vy), t

def polyline_dist2d(px, py, pts):
    best = np.full(px.shape, 1e9); along = np.zeros(px.shape); acc = 0.0; total = 0.0
    lens = [np.hypot(pts[i+1][0]-pts[i][0], pts[i+1][1]-pts[i][1]) for i in range(len(pts)-1)]
    total = sum(lens)
    for i in range(len(pts) - 1):
        d, t = seg_dist2d(px, py, pts[i], pts[i+1])
        m = d < best; best = np.where(m, d, best); along = np.where(m, (acc + t * lens[i]) / total, along); acc += lens[i]
    return best, along

# ------------------------------------------------------------------ skeleton
FINGERS = ['index', 'middle', 'ring', 'pinky']
# MCP joint centres, spread angle (rad, about +Z), phalanx lengths, section scale
FINGER_DEF = {
    'index':  dict(mcp=(-0.0268, 0.0890, 0.0010), ang=-0.115, L=(0.0405, 0.0235, 0.0190), s=1.00),
    'middle': dict(mcp=(-0.0058, 0.0935, 0.0010), ang=-0.015, L=(0.0450, 0.0275, 0.0200), s=1.03),
    'ring':   dict(mcp=(0.0150, 0.0890, 0.0000), ang=0.095, L=(0.0420, 0.0265, 0.0200), s=0.96),
    'pinky':  dict(mcp=(0.0326, 0.0775, -0.0012), ang=0.215, L=(0.0325, 0.0195, 0.0180), s=0.84),
}
# (rx, rz) section at the head of proximal, middle, distal phalanx and at the distal tip
SECTION = [(0.0098, 0.0089), (0.0087, 0.0079), (0.0080, 0.0070), (0.0071, 0.0057)]

class Bone:
    def __init__(self, name, parent, head, tail, zhint):
        self.name, self.parent = name, parent
        self.head = np.asarray(head, dtype=np.float64); self.tail = np.asarray(tail, dtype=np.float64)
        self.R = frame(self.tail - self.head, zhint); self.length = float(np.linalg.norm(self.tail - self.head))
    def to_local(self, P):
        return (P - self.head) @ self.R
    def to_world(self, p):
        return p @ self.R.T + self.head

def build_skeleton():
    B = {}
    def add(name, parent, head, tail, zhint=(0, 0, 1)):
        B[name] = Bone(name, parent, head, tail, zhint); return B[name]
    add('wrist', None, (0.0, -0.100, 0.0015), (0.0, 0.006, 0.0005))
    add('palm', 'wrist', (0.0, 0.006, 0.0005), (-0.0050, 0.0935, 0.0010))
    add('ring_00', 'palm', (0.0070, 0.012, 0.0), FINGER_DEF['ring']['mcp'])
    add('pinky_00', 'palm', (0.0130, 0.010, -0.0005), FINGER_DEF['pinky']['mcp'])
    for f in FINGERS:
        d = FINGER_DEF[f]; m = np.array(d['mcp']); dirv = np.array([np.sin(d['ang']), np.cos(d['ang']), 0.0])
        # gentle natural rest arc (a few degrees of flexion) so the sculpt reads relaxed
        par = {'index': 'palm', 'middle': 'palm', 'ring': 'ring_00', 'pinky': 'pinky_00'}[f]
        p = m.copy(); flex = [0.05, 0.07, 0.05]
        for i, L in enumerate(d['L']):
            dirv = rot_axis(np.cross(dirv, [0, 0, 1]), -flex[i]) @ dirv  # bend toward palm (-Z)
            q = p + dirv * L
            add(f'{f}_0{i+1}', par if i == 0 else f'{f}_0{i}', p, q)
            p = q
    # thumb: CMC on the radial wrist, metacarpal angled out and toward the palm, pronated nail
    t0 = np.array([-0.0175, 0.0135, -0.0045])
    d1 = nrm([-0.60, 0.74, -0.30]); d2 = nrm([-0.44, 0.86, -0.25]); d3 = nrm([-0.33, 0.93, -0.16])
    nail = nrm([-0.78, 0.0, 0.62])
    t1 = t0 + d1 * 0.0445; t2 = t1 + d2 * 0.0315; t3 = t2 + d3 * 0.0245
    add('thumb_01', 'palm', t0, t1, nail); add('thumb_02', 'thumb_01', t1, t2, nail); add('thumb_03', 'thumb_02', t2, t3, nail)
    return B

BONE_ORDER = ['wrist', 'palm', 'thumb_01', 'thumb_02', 'thumb_03',
              'index_01', 'index_02', 'index_03', 'middle_01', 'middle_02', 'middle_03',
              'ring_00', 'ring_01', 'ring_02', 'ring_03', 'pinky_00', 'pinky_01', 'pinky_02', 'pinky_03']

# ------------------------------------------------------------------ sculpt primitives
class Prim:
    def __init__(self, bone, fn, aabb, k=0.0, op='add'):
        self.bone, self.fn, self.aabb, self.k, self.op = bone, fn, aabb, k, op

def build_prims(B):
    P = []
    def limb(bone, y0, y1, r0, r1, k, cap0=None, cap1=None):
        m = max(r0 + r1) * 1.25
        P.append(Prim(bone, lambda p, a=(y0, y1, r0, r1, cap0, cap1): sd_limb(p, *a),
                      ((-m, y0 - m, -m), (m, y1 + m, m)), k))
    def ell(bone, c, r, k, op='add'):
        c = np.asarray(c); r = np.asarray(r); m = r.max() * 1.1
        P.append(Prim(bone, lambda p, c=c, r=r: sd_ellipsoid(p - c, r), (tuple(c - m), tuple(c + m)), k, op))

    # forearm stub and wrist (wrist bone frame: y from -0.0715 .. 0.0755)
    limb('wrist', 0.022, 0.104, (0.0305, 0.0205), (0.0270, 0.0160), 0.0, cap0=0.009)
    ell('wrist', (0.0225, 0.088, 0.0035), (0.0065, 0.0090, 0.0050), 0.0075)      # ulnar styloid
    ell('wrist', (-0.0200, 0.094, 0.0010), (0.0080, 0.0090, 0.0090), 0.006)     # radial styloid fullness
    ell('wrist', (0.0, 0.080, -0.0085), (0.0120, 0.030, 0.0060), 0.006)         # flexor tendons bundle

    # palm (palm frame: origin palm head, y toward middle MCP; length ~0.0875)
    P.append(Prim('palm', lambda p: sd_round_box(p, (0.0035, 0.0405, -0.0005), (0.0335, 0.0395, 0.0098), 0.0085),
                  ((-0.04, -0.01, -0.02), (0.045, 0.09, 0.02)), 0.0))
    ell('palm', (0.0010, 0.0060, -0.0010), (0.0270, 0.0170, 0.0145), 0.008)      # carpal base
    # metacarpal head row (knuckle line) in palm frame
    pb = B['palm']
    for f in FINGERS:
        m = pb.to_local(np.array(FINGER_DEF[f]['mcp'])); s = FINGER_DEF[f]['s']
        ell('palm', m + [0, -0.001, 0.0020], (0.0102 * s, 0.0105, 0.0098 * s), 0.0055)   # MCP head mass
        ell('palm', m + [0, -0.0010, 0.0060 * s], (0.0068 * s, 0.0072, 0.0042), 0.0040)   # dorsal knuckle ridge
        ell('palm', m + [0, 0.0010, -0.0085], (0.0090 * s, 0.0105, 0.0055), 0.0045)      # distal palmar pad
        # dorsal extensor tendon ridge
        a = np.array([m[0] * 0.55, 0.012, 0.0080]); b = m + [0, -0.008, 0.0072]
        c = (a + b) / 2; L = np.linalg.norm(b - a)
        ang = np.arctan2(b[0] - a[0], b[1] - a[1])
        Rz = rot_axis([0, 0, 1], -ang)
        P.append(Prim('palm', lambda p, c=c, Rz=Rz, L=L: sd_ellipsoid((p - c) @ Rz, (0.0024, L / 2, 0.0026)),
                      (tuple(c - L / 2 - 0.004), tuple(c + L / 2 + 0.004)), 0.0040))
    # web spaces between finger bases (anatomical palmar web height ~10-12mm past MCP, never bridging mid-phalanx)
    for f0, f1 in (('index', 'middle'), ('middle', 'ring'), ('ring', 'pinky')):
        a = pb.to_local(np.array(FINGER_DEF[f0]['mcp'])); b = pb.to_local(np.array(FINGER_DEF[f1]['mcp']))
        c = (a + b) / 2 + [0, 0.0065, -0.0028]
        ell('palm', c, (0.0072, 0.0072, 0.0046), 0.0035)
        ell('palm', (a + b) / 2 + [0, 0.0030, 0.0035], (0.0068, 0.0065, 0.0040), 0.0035)
    # palm hollow
    ell('palm', (0.0040, 0.0480, -0.0250), (0.0190, 0.0240, 0.0115), 0.0065, op='sub')

    # thenar eminence + first web (thumb_01 frame)
    ell('thumb_01', (0.0075, 0.0165, -0.0040), (0.0160, 0.0270, 0.0125), 0.0065)
    limb('thumb_01', 0.004, 0.0445, (0.0110, 0.0095), (0.0100, 0.0088), 0.0060)
    tb = B['thumb_01']
    idx = tb.to_local(np.array(FINGER_DEF['index']['mcp']))
    for t in (0.35, 0.6, 0.85):
        c = tb.to_local(B['thumb_01'].tail) * (1 - t) + idx * t
        c = c + [0.0, -0.0040, 0.0]
        cw = B['palm'].to_local(tb.to_world(c[None]))[0]     # first web space belongs to the palm
        ell('palm', cw, (0.0062, 0.0068, 0.0080), 0.0055)
    # hypothenar (pinky_00 frame), ring metacarpal mass (ring_00)
    ell('pinky_00', (0.0070, 0.0280, -0.0035), (0.0125, 0.0340, 0.0112), 0.0070)
    ell('ring_00', (0.0020, 0.0380, -0.0020), (0.0080, 0.0300, 0.0085), 0.0060)

    # fingers
    for f in FINGERS:
        s = FINGER_DEF[f]['s']; sec = [(a * s, b * s) for a, b in SECTION]
        for i in range(3):
            bn = f'{f}_0{i+1}'; L = B[bn].length
            r0, r1 = sec[i], sec[i + 1]
            if i < 2:
                limb(bn, 0.0, L, r0, r1, 0.0 if i else 0.0060)
            else:
                limb(bn, 0.0, L - 0.0030, r0, (r1[0], r1[1]), 0.0, cap1=r1[0] * 1.05)
            # palmar pad (fat pad) mid-phalanx
            pad = (r0[0] * 0.78, L * (0.36 if i < 2 else 0.30), r0[1] * 0.50)
            yc = L * (0.52 if i < 2 else 0.60)
            ell(bn, (0.0, yc, -r0[1] * (0.36 if i < 2 else 0.26)), pad, 0.0040)
            # dorsal knuckle over the joint at the head of this phalanx (PIP for _02, DIP for _03)
            if i > 0:
                ell(bn, (0.0, 0.0002, r0[1] * 0.50), (r0[0] * 0.66, 0.0062, r0[1] * 0.50), 0.0030)
        # fingertip pulp (distal)
        bn = f'{f}_03'; L = B[bn].length; r = sec[3]
        ell(bn, (0.0, L - 0.0030, -r[1] * 0.30), (r[0] * 0.98, 0.0075, r[1] * 0.85), 0.0030)
    # thumb phalanges
    T = [(0.0106, 0.0094), (0.0100, 0.0086), (0.0098, 0.0080), (0.0086, 0.0064)]
    L2 = B['thumb_02'].length; L3 = B['thumb_03'].length
    limb('thumb_02', 0.0, L2, T[1], T[2], 0.0050)
    ell('thumb_02', (0.0, 0.0005, T[1][1] * 0.55), (T[1][0] * 0.72, 0.0068, T[1][1] * 0.45), 0.0030)   # thumb MCP knuckle
    ell('thumb_02', (0.0, L2 * 0.55, -T[1][1] * 0.40), (T[1][0] * 0.82, L2 * 0.34, T[1][1] * 0.55), 0.0030)  # pad
    limb('thumb_03', 0.0, L3 - 0.0030, T[2], T[3], 0.0030, cap1=T[3][0] * 1.05)
    ell('thumb_03', (0.0, 0.0005, T[2][1] * 0.58), (T[2][0] * 0.70, 0.0058, T[2][1] * 0.40), 0.0028)   # IP knuckle
    ell('thumb_03', (0.0, L3 * 0.62, -T[2][1] * 0.32), (T[2][0] * 0.95, 0.0100, T[2][1] * 0.80), 0.0030)  # thumb pad
    return P

# ------------------------------------------------------------------ fine detail (displacements, + = inward)
def crease(y, yc, w, depth):
    return depth * np.exp(-((y - yc) / w) ** 2)

def finger_detail(B, f, Pw, glove):
    """Creases, knuckle wrinkles and nail displacement for points Pw (hand space)."""
    out = np.zeros(len(Pw)); nailf = np.zeros(len(Pw))
    s = FINGER_DEF[f]['s'] if f != 'thumb' else 1.05
    names = [f'{f}_01', f'{f}_02', f'{f}_03']
    gdamp = 0.65 if glove else 1.0
    for i, bn in enumerate(names):
        b = B[bn]; p = b.to_local(Pw); x, y, z = p[:, 0], p[:, 1], p[:, 2]
        rx = SECTION[min(i, 3)][0] * s
        lat = np.exp(-(x / (rx * 0.80)) ** 4)           # fade at the finger sides
        palmar = smoothstep(-0.001, -0.005, z); dorsal = smoothstep(0.002, 0.006, z)
        near = (y > -0.012) & (y < b.length + 0.012)
        if f == 'thumb' and i == 0:
            continue
        if i == 0 and f != 'thumb':
            # palmar digital crease (finger base) – double line
            out += near * palmar * lat * gdamp * (crease(y, 0.0150, 0.00060, 0.00055) + crease(y, 0.0126, 0.00050, 0.00030))
        else:
            # PIP / DIP / thumb IP palmar creases at the joint (head of this bone)
            out += near * palmar * lat * gdamp * (crease(y, 0.0012, 0.00055, 0.00058) + crease(y, -0.0014, 0.00050, 0.00036))
            # dorsal knuckle wrinkles: curved arcs
            if not glove:
                arc = y - 0.0018 * (x / rx) ** 2
                wr = sum(crease(arc, c, 0.00032, a) for c, a in ((-0.0030, 0.00018), (-0.0010, 0.00026), (0.0011, 0.00024), (0.0032, 0.00015)))
                out += near * dorsal * lat * wr
    # nail on the distal phalanx
    b = B[names[2]]; p = b.to_local(Pw); x, y, z = p[:, 0], p[:, 1], p[:, 2]
    L = b.length; rx = SECTION[3][0] * s * (1.12 if f == 'thumb' else 1.0)
    cy = L * 0.66; hy = L * 0.42; hx = rx * 0.86
    e = np.sqrt((x / hx) ** 2 + (np.minimum(y - cy, 0) / hy) ** 2 + (np.maximum(y - cy, 0) / (hy * 1.25)) ** 2)
    dors = smoothstep(0.0, 0.004, z) * (y > 0.0)
    plate = smoothstep(1.0, 0.90, e) * dors
    nailf = plate
    if glove:
        out -= 0.00015 * plate              # faint nail bump under the leather
    else:
        out -= 0.00032 * plate               # proud nail plate
        fold = np.exp(-((e - 1.02) / 0.05) ** 2) * dors * (y < cy + hy * 0.6)
        out += 0.00045 * fold                # nail fold / eponychium groove
        out += 0.00010 * np.exp(-((y - (cy - hy * 0.55)) / 0.0008) ** 2) * plate   # lunula edge, very faint
    return out, nailf

PALM_CREASES = {
    # palm-frame (x, y) polylines on the palmar surface
    'life':  [(-0.0245, 0.0740), (-0.0205, 0.0605), (-0.0155, 0.0455), (-0.0110, 0.0300), (-0.0075, 0.0160), (-0.0060, 0.0080)],
    'head':  [(-0.0255, 0.0735), (-0.0120, 0.0675), (0.0030, 0.0610), (0.0190, 0.0545), (0.0290, 0.0500)],
    'heart': [(0.0385, 0.0625), (0.0250, 0.0685), (0.0100, 0.0740), (-0.0040, 0.0790), (-0.0130, 0.0830)],
}

def palm_detail(B, Pw, glove):
    pb = B['palm']; p = pb.to_local(Pw); x, y, z = p[:, 0], p[:, 1], p[:, 2]
    palmar = smoothstep(-0.003, -0.008, z)
    out = np.zeros(len(Pw)); g = 0.65 if glove else 1.0
    for name, pts in PALM_CREASES.items():
        d, t = polyline_dist2d(x, y, pts)
        taper = smoothstep(0.0, 0.15, t) * smoothstep(1.0, 0.82, t)
        depth = {'life': 0.00085, 'head': 0.00075, 'heart': 0.00070}[name]
        out += g * palmar * taper * depth * np.exp(-(d / 0.00065) ** 2)
    # wrist creases (wrist frame)
    w = B['wrist']; q = w.to_local(Pw)
    pal = smoothstep(-0.006, -0.012, q[:, 2]); latw = np.exp(-(q[:, 0] / 0.022) ** 4)
    out += g * pal * latw * (crease(q[:, 1], 0.1000, 0.0005, 0.00055) + crease(q[:, 1], 0.0940, 0.0005, 0.00040))
    return out

# ------------------------------------------------------------------ forearm sleeve cuff (both hands)
SLEEVE_Y = 0.052    # wrist-frame y of the tailored performance sleeve cuff hem (~5.2 cm proximal of wrist crease)

def sleeve_mask(B, Pw):
    q = B['wrist'].to_local(Pw)
    hem = SLEEVE_Y - 0.002 * (q[:, 2] / 0.02)
    return smoothstep(hem + 0.0006, hem - 0.0006, q[:, 1]), hem - q[:, 1]

def sleeve_detail(B, Pw):
    """Clean, intentional dark-charcoal performance shirt sleeve cuff terminating both forearms."""
    sm, ds = sleeve_mask(B, Pw)
    out = np.zeros(len(Pw))
    out -= 0.0014 * sm                                                # proud tailored cuff fabric over skin
    out -= 0.00045 * np.exp(-((ds - 0.0015) / 0.0012) ** 2)           # crisp rolled cuff edge
    out += 0.00032 * np.exp(-((ds - 0.0075) / 0.0006) ** 2) * sm      # subtle double-stitched hem line
    return out, sm

# ------------------------------------------------------------------ golf glove fields (lead hand)
CUFF_Y = 0.082      # wrist-frame y of the cuff edge (≈ 2 cm proximal of the wrist crease)

def glove_mask(B, Pw):
    q = B['wrist'].to_local(Pw)
    cuff = CUFF_Y - 0.004 * (q[:, 0] / 0.03) - 0.003 * (q[:, 2] / 0.02)   # slightly slanted cuff line
    return smoothstep(cuff - 0.0004, cuff + 0.0004, q[:, 1]), q[:, 1] - cuff

def tab_field(B, Pw):
    """Velcro closure tab on the back of the hand (palm frame): signed 2D distance and local coords."""
    p = B['palm'].to_local(Pw)
    ang = np.radians(-12.0); c, s = np.cos(ang), np.sin(ang)
    x = (p[:, 0] - 0.0040) * c - (p[:, 1] - 0.0220) * s
    y = (p[:, 0] - 0.0040) * s + (p[:, 1] - 0.0220) * c
    hx, hy, r = 0.0215, 0.0135, 0.0055
    qx = np.abs(x) - (hx - r); qy = np.abs(y) - (hy - r)
    sd = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r
    dorsal = smoothstep(0.004, 0.0085, p[:, 2])
    return sd, x, y, dorsal

def glove_detail(B, Pw):
    out = np.zeros(len(Pw)); trim = np.zeros(len(Pw)); seam = np.zeros(len(Pw))
    gusset = np.zeros(len(Pw)); logo = np.zeros(len(Pw))
    gm, dc = glove_mask(B, Pw)
    out -= 0.00065 * gm                                  # leather thickness over the skin
    out -= 0.00055 * np.exp(-((dc - 0.0009) / 0.0008) ** 2)   # rolled cuff lip
    band = smoothstep(0.0, 0.001, dc) * smoothstep(0.0125, 0.0115, dc)    # elastic cuff band
    q = B['wrist'].to_local(Pw)
    ang = np.arctan2(q[:, 0], q[:, 2])
    out += band * 0.00014 * (0.5 + 0.5 * np.sin(ang * 70.0))          # ribbing
    trim = np.maximum(trim, band)
    out += 0.00038 * np.exp(-((dc - 0.0125) / 0.00045) ** 2) * gm     # band seam
    seam = np.maximum(seam, np.exp(-((dc - 0.0135) / 0.00065) ** 2) * gm)

    # Dorsal dark-graphite lycra knuckle gusset & back-of-hand stitched seam
    pp = B['palm'].to_local(Pw)
    dors_p = smoothstep(0.0045, 0.0095, pp[:, 2])
    # Arched lycra gusset across the MCP knuckle line
    k_arch = 0.0725 - 0.0065 * ((pp[:, 0] - 0.004) / 0.032) ** 2
    g_band = smoothstep(0.0075, 0.0045, np.abs(pp[:, 1] - k_arch)) * smoothstep(0.034, 0.027, np.abs(pp[:, 0] - 0.003)) * dors_p
    gusset = np.maximum(gusset, g_band)
    out += 0.00032 * g_band                                           # slightly recessed breathable lycra
    # Crisp stitched seam bordering the knuckle gusset and running up the back of the hand
    g_edge = np.exp(-((np.abs(pp[:, 1] - k_arch) - 0.0065) / 0.00095) ** 2) * smoothstep(0.034, 0.026, np.abs(pp[:, 0] - 0.003)) * dors_p
    seam = np.maximum(seam, g_edge)
    out += 0.00034 * g_edge
    # Vertical dorsal craft seam between index/middle and ring/pinky tendons
    v_seam = np.exp(-((pp[:, 0] - 0.008) / 0.0010) ** 2) * smoothstep(0.034, 0.038, pp[:, 1]) * smoothstep(0.068, 0.064, pp[:, 1]) * dors_p
    seam = np.maximum(seam, v_seam * 0.9)
    out += 0.00028 * v_seam

    # Velcro closure tab on back of wrist/hand
    sd, tx, ty, dorsal = tab_field(B, Pw)
    inside = smoothstep(0.0005, -0.0005, sd) * dorsal
    out -= 0.00110 * inside
    trim = np.maximum(trim, inside)
    st = np.exp(-((sd + 0.0022) / 0.00060) ** 2) * dorsal
    dash = smoothstep(-0.3, 0.35, np.sin((tx + ty) * 1800.0))
    out += 0.00024 * st * dash; seam = np.maximum(seam, st * dash)
    # Embossed Beginner's Tee mark on the Velcro tab: crisp ring + golf tee
    rr = np.hypot(tx - 0.0065, ty - 0.0002)
    ring = np.exp(-((rr - 0.0046) / 0.00095) ** 2)
    tee = (np.exp(-((tx - 0.0065) / 0.00095) ** 2) * (np.abs(ty - 0.0000) < 0.0028)) + \
          (np.exp(-((ty - 0.0026) / 0.00095) ** 2) * (np.abs(tx - 0.0065) < 0.0026))
    mark = np.clip(ring + tee, 0, 1) * inside
    out -= 0.00042 * mark
    logo = np.maximum(logo, mark)

    # Fourchette seams along the finger sides and around the thumb, dorsal knuckle perforations
    for f in FINGERS + ['thumb']:
        names = [f'{f}_01', f'{f}_02', f'{f}_03']
        s = FINGER_DEF[f]['s'] if f != 'thumb' else 1.08
        for i, bn in enumerate(names):
            if f == 'thumb' and i == 0: continue
            b = B[bn]; p = b.to_local(Pw); x, y, z = p[:, 0], p[:, 1], p[:, 2]
            rx = SECTION[min(i, 3)][0] * s; rz = SECTION[min(i, 3)][1] * s
            yl = b.length + (0.006 if i == 2 else 0.0)
            along = (y > -0.004) & (y < yl)
            ang = np.arctan2(z, x)              # 0 = ulnar side, pi = radial side
            sidelines = np.exp(-((np.abs(np.sin(ang)) - 0.05) / 0.14) ** 2) * (np.cos(ang) ** 2 > 0.45)
            prox = smoothstep(-0.004, 0.0, y)
            sl = sidelines * along * prox * smoothstep(rx * 1.6, rx * 1.0, np.hypot(x, z))
            out += 0.00038 * sl; seam = np.maximum(seam, sl * 0.95)
            if f != 'thumb' and i < 2:
                # perforation dots on the dorsal proximal/middle phalanges
                dors = smoothstep(rz * 0.50, rz * 0.85, z)
                gx = np.round(x / 0.0028) * 0.0028; gy = np.round(y / 0.0028) * 0.0028
                hole = np.exp(-(((x - gx) ** 2 + (y - gy) ** 2) / (0.00062 ** 2)))
                win = (y > 0.004) & (y < b.length - 0.004) & (np.abs(x) < rx * 0.58)
                out += 0.00042 * hole * dors * win
                seam = np.maximum(seam, hole * dors * win * 0.75)
            # thumb stays clean Cabretta leather with fourchette seams
    return out * gm, trim * gm, seam * gm, gusset * gm, logo * gm

# ------------------------------------------------------------------ evaluation
def evaluate(B, prims, h=0.00045, glove=False, pad=0.006):
    # world AABB of all primitives
    lo = np.full(3, 1e9); hi = np.full(3, -1e9)
    for pr in prims:
        if pr.op != 'add': continue
        b = B[pr.bone]; a0, a1 = np.array(pr.aabb[0]), np.array(pr.aabb[1])
        corners = np.array([[a0[0] if i & 1 == 0 else a1[0], a0[1] if i & 2 == 0 else a1[1], a0[2] if i & 4 == 0 else a1[2]] for i in range(8)])
        w = b.to_world(corners); lo = np.minimum(lo, w.min(0)); hi = np.maximum(hi, w.max(0))
    lo -= pad; hi += pad
    n = np.ceil((hi - lo) / h).astype(int) + 1
    D = np.full(tuple(n), 0.02, dtype=np.float32)
    OWN = np.full(tuple(n), -1, dtype=np.int16)
    bidx = {nm: i for i, nm in enumerate(BONE_ORDER)}
    for pr in prims:
        b = B[pr.bone]; a0, a1 = np.array(pr.aabb[0]) - pr.k * 2, np.array(pr.aabb[1]) + pr.k * 2
        corners = np.array([[a0[0] if i & 1 == 0 else a1[0], a0[1] if i & 2 == 0 else a1[1], a0[2] if i & 4 == 0 else a1[2]] for i in range(8)])
        w = b.to_world(corners)
        i0 = np.clip(np.floor((w.min(0) - lo) / h).astype(int), 0, n - 1); i1 = np.clip(np.ceil((w.max(0) - lo) / h).astype(int) + 1, 1, n)
        sl = tuple(slice(i0[k], i1[k]) for k in range(3))
        gi = np.stack(np.meshgrid(*[np.arange(i0[k], i1[k]) for k in range(3)], indexing='ij'), -1)
        Pw = lo + gi * h
        d = pr.fn(b.to_local(Pw.reshape(-1, 3))).reshape(gi.shape[:3]).astype(np.float32)
        cur = D[sl]
        if pr.op == 'add':
            own = OWN[sl]
            OWN[sl] = np.where(d < cur, bidx[pr.bone], own)
            D[sl] = smin(cur, d, pr.k)
        else:
            D[sl] = -smin(-cur, d, pr.k)
    # detail in a narrow band
    band = np.nonzero(np.abs(D) < 0.0024)
    Pw = lo + np.stack(band, -1) * h
    disp = palm_detail(B, Pw, glove)
    sdisp, _ = sleeve_detail(B, Pw); disp += sdisp
    for f in FINGERS + ['thumb']:
        o, _ = finger_detail(B, f, Pw, glove); disp += o
    if glove:
        o, _, _, _, _ = glove_detail(B, Pw); disp += o
    D[band] += disp.astype(np.float32)
    return D, OWN, lo, h

def regions(B, V, glove):
    """Per-vertex material regions + tint for rest-space vertices V (hand space).
    Returns region (0 skin, 1 nail, 2 glove leather, 3 glove trim/tab, 4 lycra knuckle gusset,
    5 embossed logo mark, 6 forearm performance sleeve cuff) and a 0..1 seam/crease tint."""
    reg = np.zeros(len(V), dtype=np.int8); tint = np.zeros(len(V))
    nail = np.zeros(len(V))
    for f in FINGERS + ['thumb']:
        _, nf = finger_detail(B, f, V, False); nail = np.maximum(nail, nf)
    crease_amt = palm_detail(B, V, False)
    for f in FINGERS + ['thumb']:
        o, _ = finger_detail(B, f, V, False); crease_amt += np.maximum(o, 0)
    sm, _ = sleeve_mask(B, V)
    if glove:
        gm, _ = glove_mask(B, V)
        _, trim, seam, gusset, logo = glove_detail(B, V)
        reg[gm > 0.5] = 2
        reg[(gm > 0.5) & (gusset > 0.45)] = 4
        reg[(gm > 0.5) & (trim > 0.5)] = 3
        reg[(gm > 0.5) & (logo > 0.42)] = 5
        reg[(gm <= 0.5) & (nail > 0.5)] = 1
        tint = np.clip(seam + crease_amt / 0.0014 * 0.45, 0, 1)
    else:
        reg[nail > 0.5] = 1
        tint = np.clip(crease_amt / 0.0008, 0, 1)
    reg[sm > 0.5] = 6
    tint[sm > 0.5] = 0.0
    return reg, tint
