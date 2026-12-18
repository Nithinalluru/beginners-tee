"""Putter grip poses (Coach Marcus audit §2.3 / spec SW-GRIP-08): palm/lifeline grip, both thumbs straight
down the flat top, palms facing each other parallel to the putter face, forearms in line with the shaft.
Grip space: phi = direction the BACK of the hand faces (deg, 0 = flat top, +90 = target)."""
import numpy as np
import grasp, grip_solver as gs
from grip_solver import PI, FING

LIFE = ('palm', 0.040, -1, -0.004)          # lifeline / thenar crease anchor
PUTT_LIM = {'mcp': (-15, 70), 'pip': (0, 78), 'dip': (0, 54)}

def lead_std(u, thumb_u, **kw):
    d = dict(phi=90, u=u, alpha=24, s=+1, tau=0, anchor=LIFE, cups=(2, 3), elbow='lead_elbow',
             abd={'index': 0, 'middle': 0, 'ring': 1, 'pinky': 2},
             thumb=dict(phi=0, u=thumb_u, u2=thumb_u - 0.026, off=0.0014, off2=0.0016),
             fingers={f: dict(lim=PUTT_LIM) for f in FING},
             alpha_grid=(-8, 0, 8), tau_grid=(-8, 0, 8))
    d.update(kw); return d

def trail_std(u, thumb_u, **kw):
    d = dict(phi=-90, u=u, alpha=24, s=-1, tau=0, anchor=LIFE, cups=(2, 3), elbow='trail_elbow',
             abd={'index': 0, 'middle': 0, 'ring': 0, 'pinky': 2},
             thumb=dict(phi=0, u=thumb_u, u2=thumb_u - 0.026, off=0.0014, off2=0.0016),
             fingers={f: dict(lim=PUTT_LIM) for f in FING},
             alpha_grid=(-8, 0, 8), tau_grid=(-8, 0, 8))
    d.update(kw); return d

def run(style, L, R):
    k = 'putt'
    if style == 'reverse_overlap':
        SL = lead_std(0.018, 0.082, off=0.0022, thumb=dict(phi=0, u=0.082, u2=0.056, off=0.0030, off2=0.0032)); SR = trail_std(0.106, 0.166, off=0.0022, thumb=dict(phi=0, u=0.166, u2=0.140, off=0.0030, off2=0.0032))
        pL = grasp.pose_hand(L, SL, k, None, 'revov lead', fingers=['middle', 'ring', 'pinky'])
        # Lift lead index cleanly out of the way while seating the trail hand so trail sits flush below lead
        pL_open = pL.copy()
        pL_open[PI['index_mcp']], pL_open[PI['index_pip']], pL_open[PI['index_dip']], pL_open[PI['index_abd']] = -14, 2, 2, -12
        oL = gs.Other(L.posed(pL_open)[0], L.F)
        pR = grasp.pose_hand(R, SR, k, oL, 'revov trail')
        oR = gs.Other(R.posed(pR)[0], R.F)
        # Now seat lead index lying cleanly down across the back/side of the trail fingers
        pL = grasp.autograsp(L, pL, 'index', k, oR, selfobs=grasp.self_palm(L, pL),
                             start=(10, 12, 8), vel=(1.0, 0.85, 0.55),
                             lim={'mcp': (-10, 68), 'pip': (0, 62), 'dip': (0, 42)}, abd=7, log='revov lead-index')
        return k, pL, pR
    if style == 'prayer':
        SL = lead_std(0.022, 0.085, off=0.0020, thumb=dict(phi=0, u=0.085, u2=0.059, off=0.0028, off2=0.0030)); SR = trail_std(0.042, 0.112, off=0.0020, thumb=dict(phi=0, u=0.112, u2=0.086, off=0.0065, off2=0.0065))
        pL = grasp.pose_hand(L, SL, k, None, 'prayer lead')
        oL = gs.Other(L.posed(pL)[0], L.F)
        pR = grasp.pose_hand(R, SR, k, oL, 'prayer trail')
        oR = gs.Other(R.posed(pR)[0], R.F)
        for f in FING:   # lead fingertips re-close against the trail palm (palm-to-palm contact, no overlap)
            pL = grasp.autograsp(L, pL, f, k, oR, selfobs=grasp.self_palm(L, pL), lim=PUTT_LIM, abd=SL['abd'].get(f, 0), log='prayer lead-vs-trail')
        return k, pL, pR
    if style == 'left_hand_low':
        SR = trail_std(0.018, 0.082); SL = lead_std(0.110, 0.170)
        pR = grasp.pose_hand(R, SR, k, None, 'lhl trail')
        oR = gs.Other(R.posed(pR)[0], R.F)
        pL = grasp.pose_hand(L, SL, k, oR, 'lhl lead')
        return k, pL, pR
    if style == 'claw':
        SL = lead_std(0.020, 0.082)
        pL = grasp.pose_hand(L, SL, k, None, 'claw lead')
        oL = gs.Other(L.posed(pL)[0], L.F)
        # Authentic Claw/Pencil trail hand: web between trail thumb and index cradles the lower putter handle;
        # trail index & middle rest along the front/side of the grip, thumb cradles the underside, ring & pinky tuck snugly.
        SR = dict(phi=-76, u=0.128, alpha=34, s=-1, tau=0, anchor=('palm', 0.054, -1, -0.004), off=0.0012, cups=(3, 5), elbow='trail_elbow',
                  tau_grid=(-8, 0, 8), alpha_grid=(-10, 0, 10), cup_grid=((2, 4), (4, 6)),
                  abd={'index': -2, 'middle': 1, 'ring': 3, 'pinky': 5},
                  thumb=dict(phi=-18, u=0.168, off=0.0016, contact=True, prior={'t1_flex': 6, 't1_abd': 4, 't1_roll': 8, 't2_flex': 6, 't3_flex': 6}),
                  fingers={'index': dict(start=(4, 8, 6), lim={'mcp': (-10, 62), 'pip': (0, 72), 'dip': (0, 50)}),
                           'middle': dict(start=(6, 10, 6), lim={'mcp': (-10, 64), 'pip': (0, 74), 'dip': (0, 50)}),
                           'ring': dict(start=(10, 16, 10), lim={'mcp': (-10, 68), 'pip': (0, 76), 'dip': (0, 52)}),
                           'pinky': dict(start=(12, 18, 12), lim={'mcp': (-10, 68), 'pip': (0, 76), 'dip': (0, 52)})})
        pR = grasp.pose_hand(R, SR, k, oL, 'claw trail')
        return k, pL, pR
    raise ValueError(style)
