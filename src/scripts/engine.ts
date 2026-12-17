// Beginner's Tee swing engine: a 3D articulated golfer, posed from P1-P10 keyframes,
// projected through an orbiting camera (Face-On <-> Down-the-Line <-> Overhead) onto a 2D canvas.
export type V3 = [number, number, number];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3): number => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const D2R = Math.PI / 180;
/** Rodrigues rotation of v around unit axis k by deg. */
export const rot = (v: V3, k: V3, deg: number): V3 => {
  const a = deg * D2R, c = Math.cos(a), s = Math.sin(a);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
};
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const smooth = (t: number) => t * t * (3 - 2 * t);
/** Trapezoid envelope: 0 before a, ramps to 1 by b, holds to c, back to 0 at d. */
export const env = (p: number, a: number, b: number, c: number, d: number) =>
  p <= a || p >= d ? 0 : p < b ? smooth((p - a) / (b - a)) : p <= c ? 1 : smooth(1 - (p - c) / (d - c));

export interface Pose {
  pelvis: V3; hipTurn: number; shTurn: number; bend: number; tilt: number;
  hands: V3; shaft: V3; toe: V3; weight: number; trailHeel: number; leadHeel: number; headTurn: number;
}
type K = Pose;
const k = (o: Partial<Pose> & Pick<Pose, 'pelvis' | 'hands' | 'shaft'>): K => ({
  hipTurn: 0, shTurn: 0, bend: 38, tilt: 8, toe: [0, 0.25, 1], weight: 50, trailHeel: 0, leadHeel: 0, headTurn: 0, ...o,
});

export type ClubKind = 'iron' | 'driver' | 'wedge';
export interface Setup { club: ClubKind; stance: number; ball: V3; clubLen: number; }
export const SETUPS: Record<ClubKind, Setup> = {
  iron: { club: 'iron', stance: 21, ball: [1, 2.2, 66], clubLen: 84 },
  wedge: { club: 'wedge', stance: 15, ball: [-1, 2.2, 60], clubLen: 79 },
  driver: { club: 'driver', stance: 27, ball: [15, 6.5, 74], clubLen: 104 },
};

// Keyframes. Index 0 = standing tall, 1..10 = P1 (address) .. P10 (finish). Units: cm. +x = target, +y = up, +z = toward ball.
const BASE: K[] = [
  k({ pelvis: [0, 97, -2], bend: 6, tilt: 1, hands: [1, 86, 26], shaft: [0, -0.93, 0.37] }),
  k({ pelvis: [0, 89, -9], bend: 38, tilt: 8, hands: [4, 72, 27], shaft: [-0.04, -0.86, 0.51] }),
  k({ pelvis: [-1, 89, -9], hipTurn: 10, shTurn: 30, bend: 38, tilt: 9, hands: [-27, 80, 27], shaft: [-0.97, 0.1, 0.2], toe: [0, 1, 0.1], weight: 40 }),
  k({ pelvis: [-2, 89, -9], hipTurn: 27, shTurn: 64, bend: 38, tilt: 10, hands: [-46, 108, 14], shaft: [0.1, 0.86, -0.5], toe: [-0.4, 0.3, -0.85], weight: 32 }),
  k({ pelvis: [-3, 89, -9], hipTurn: 44, shTurn: 92, bend: 37, tilt: 12, hands: [-33, 145, 5], shaft: [0.88, 0.36, 0.3], toe: [0.2, -0.9, -0.3], weight: 25 }),
  k({ pelvis: [4, 88, -9], hipTurn: 24, shTurn: 70, bend: 38, tilt: 14, hands: [-42, 110, 12], shaft: [0.35, 0.8, -0.45], toe: [-0.5, 0.2, -0.8], weight: 56 }),
  k({ pelvis: [8, 88, -8], hipTurn: 4, shTurn: 38, bend: 37, tilt: 18, hands: [-20, 87, 22], shaft: [-0.96, 0.14, -0.08], toe: [0, 1, 0], weight: 70 }),
  k({ pelvis: [11, 89, -7], hipTurn: -35, shTurn: -12, bend: 36, tilt: 20, hands: [10, 73, 26], shaft: [-0.1, -0.86, 0.5], toe: [0, 0.25, 1], weight: 82 }),
  k({ pelvis: [14, 91, -6], hipTurn: -55, shTurn: -50, bend: 31, tilt: 18, hands: [36, 81, 30], shaft: [0.97, 0.1, 0.15], toe: [0, 1, 0], weight: 88, trailHeel: 0.6, headTurn: -15 }),
  k({ pelvis: [15, 93, -5], hipTurn: -70, shTurn: -85, bend: 24, tilt: 15, hands: [47, 110, 16], shaft: [0.05, 0.88, -0.47], toe: [0.3, 0.2, -0.9], weight: 92, trailHeel: 0.9, headTurn: -45 }),
  k({ pelvis: [16, 96, -2], hipTurn: -88, shTurn: -108, bend: 6, tilt: 12, hands: [16, 150, -14], shaft: [-0.4, -0.72, -0.56], toe: [0, 0, 1], weight: 95, trailHeel: 1, headTurn: -80 }),
];
export const P_LABELS = ['Stand', 'P1 Address', 'P2 Takeaway', 'P3 Lead arm parallel', 'P4 Top', 'P5 Transition', 'P6 Delivery', 'P7 Impact', 'P8 Release', 'P9 Follow-through', 'P10 Finish'];

const keyframeCache = new Map<ClubKind, K[]>();
function keyframes(club: ClubKind): K[] {
  const hit = keyframeCache.get(club); if (hit) return hit;
  const s = SETUPS[club];
  const kf = BASE.map((b) => ({ ...b, pelvis: [...b.pelvis] as V3, hands: [...b.hands] as V3, shaft: [...b.shaft] as V3 }));
  if (club === 'driver') {
    for (const f of kf.slice(1)) { f.tilt += 5; f.hands = add(f.hands, [0, 2, 3]); }
    kf[1].hands = [1, 76, 30]; kf[7].hands = [8, 77, 30];
  }
  if (club === 'wedge') { kf[1].hands = [2, 71, 25]; kf[7].hands = [7, 71, 24]; }
  // Address and impact shafts point exactly at the ball.
  for (const i of [1, 7]) kf[i].shaft = norm(sub(add(s.ball, [0, club === 'driver' ? 0 : 0, 0]), kf[i].hands));
  keyframeCache.set(club, kf);
  return kf;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const cr = (p0: number, p1: number, p2: number, p3: number, t: number) => {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
};
const crV = (a: V3, b: V3, c: V3, d: V3, t: number): V3 => [cr(a[0], b[0], c[0], d[0], t), cr(a[1], b[1], c[1], d[1], t), cr(a[2], b[2], c[2], d[2], t)];

export type MistakeId = 'none' | 'reach' | 'posture' | 'rollInside' | 'flip' | 'reversePivot' | 'overTheTop' | 'earlyExtension' | 'hangBack' | 'sway' | 'cast';
export interface Mods { mistake?: MistakeId; amplitude?: number; split?: number; leadOnly?: boolean; feetTogether?: boolean; stepThrough?: boolean; chair?: boolean; }

/** Interpolated pose at continuous position pos (0 = stand, 1 = P1 ... 10 = P10). */
export function poseAt(pos: number, club: ClubKind = 'iron', mods: Mods = {}): Pose {
  const kf = keyframes(club);
  const p = clamp(pos, 0, kf.length - 1);
  const i = Math.min(Math.floor(p), kf.length - 2), t = p - i;
  const a = kf[Math.max(0, i - 1)], b = kf[i], c = kf[i + 1], d = kf[Math.min(kf.length - 1, i + 2)];
  const s = (f: 'hipTurn' | 'shTurn' | 'bend' | 'tilt' | 'weight' | 'trailHeel' | 'leadHeel' | 'headTurn') => cr(a[f], b[f], c[f], d[f], t);
  let pose: Pose = {
    pelvis: crV(a.pelvis, b.pelvis, c.pelvis, d.pelvis, t),
    hands: crV(a.hands, b.hands, c.hands, d.hands, t),
    shaft: norm(crV(a.shaft, b.shaft, c.shaft, d.shaft, t)),
    toe: norm(crV(a.toe, b.toe, c.toe, d.toe, t)),
    hipTurn: s('hipTurn'), shTurn: s('shTurn'), bend: s('bend'), tilt: s('tilt'), weight: clamp(s('weight'), 3, 97),
    trailHeel: clamp(s('trailHeel'), 0, 1), leadHeel: clamp(s('leadHeel'), 0, 1), headTurn: s('headTurn'),
  };
  const amp = mods.amplitude ?? 1;
  if (amp !== 1 && p >= 1) {
    const ad = kf[1];
    const back = p <= 7;
    // Shrink the swing toward address (half swings, chips) by re-sampling a smaller arc.
    const sp = back ? 1 + (Math.min(p, 7) - 1) * 1 : p; // identity mapping; amplitude applied to displacement
    void sp;
    pose.hands = add(ad.hands, mul(sub(pose.hands, ad.hands), amp));
    pose.hipTurn *= amp; pose.shTurn *= amp; pose.headTurn *= amp;
    pose.pelvis = add(ad.pelvis, mul(sub(pose.pelvis, ad.pelvis), amp));
    pose.bend = lerp(ad.bend, pose.bend, amp); pose.tilt = lerp(ad.tilt, pose.tilt, amp);
    pose.weight = lerp(50, pose.weight, Math.min(1, amp * 1.15));
    pose.trailHeel *= amp * amp; 
    const ref = norm(sub(SETUPS[club].ball, ad.hands));
    pose.shaft = norm(add(mul(ref, 1 - amp), mul(pose.shaft, amp)));
  }
  if (mods.mistake && mods.mistake !== 'none') pose = applyMistake(pose, p, mods.mistake, club);
  return pose;
}

function applyMistake(q: Pose, p: number, m: MistakeId, club: ClubKind): Pose {
  const o: Pose = { ...q, pelvis: [...q.pelvis] as V3, hands: [...q.hands] as V3, shaft: [...q.shaft] as V3 };
  const ball = SETUPS[club].ball;
  switch (m) {
    case 'reach': { const e = env(p, 0.2, 0.9, 10, 11); o.hands = add(o.hands, [0, 6 * e, 11 * e]); o.bend += 4 * e; break; }
    case 'posture': { const e = env(p, 0.2, 0.9, 10, 11); o.bend -= 22 * e; o.pelvis = add(o.pelvis, [0, -9 * e, 7 * e]); o.hands = add(o.hands, [0, 8 * e, -4 * e]); break; }
    case 'rollInside': {
      const e = env(p, 1, 2, 2.4, 4);
      o.hands = add(o.hands, [6 * e, -2 * e, -17 * e]); o.shTurn -= 14 * e; o.shaft = norm(add(o.shaft, [0.1 * e, -0.15 * e, -0.9 * e])); break;
    }
    case 'flip': {
      const e = env(p, 5.6, 6.7, 7.3, 8.4);
      o.hands = add(o.hands, [-14 * e, 3 * e, 0]); o.weight -= 30 * e; o.tilt += 10 * e; o.pelvis = add(o.pelvis, [-6 * e, 0, 0]);
      if (p > 6.4 && p < 7.6) o.shaft = norm(add(mul(norm(sub(add(ball, [6, 0, 0]), o.hands)), 0.8 * e), mul(o.shaft, 1 - 0.8 * e)));
      break;
    }
    case 'reversePivot': {
      const e1 = env(p, 1, 3.5, 4.3, 5.5), e2 = env(p, 4.5, 6.2, 8, 10);
      o.weight += 40 * e1 - 32 * e2; o.tilt -= 16 * e1; o.tilt += 12 * e2; o.pelvis = add(o.pelvis, [7 * e1 - 10 * e2, 0, 0]);
      o.hands = add(o.hands, [6 * e1 - 6 * e2, -6 * e1, 0]); break;
    }
    case 'overTheTop': {
      const e = env(p, 4, 5.2, 6.2, 7);
      o.hands = add(o.hands, [6 * e, 8 * e, 22 * e]); o.shTurn -= 28 * e; o.hipTurn += 8 * e;
      o.shaft = norm(add(o.shaft, [0.6 * e, 0.3 * e, 0.55 * e])); o.weight -= 18 * env(p, 4, 5.5, 7, 9);
      break;
    }
    case 'earlyExtension': {
      const e = env(p, 4.8, 6.4, 8.2, 9.6);
      o.pelvis = add(o.pelvis, [-2 * e, 6 * e, 15 * e]); o.bend -= 16 * e; o.hands = add(o.hands, [0, 7 * e, 5 * e]); o.trailHeel = Math.max(o.trailHeel, 0.6 * e); break;
    }
    case 'hangBack': {
      const e = env(p, 6.2, 8, 10, 11);
      o.weight -= 52 * e; o.hipTurn += 38 * e; o.shTurn += 30 * e; o.tilt += 22 * e; o.trailHeel *= 1 - e; o.pelvis = add(o.pelvis, [-14 * e, -4 * e, 0]);
      o.hands = add(o.hands, [-8 * e, -20 * e, 10 * e]); o.bend += 12 * e; break;
    }
    case 'sway': { const e = env(p, 1, 3.4, 4.6, 6.4); o.pelvis = add(o.pelvis, [-16 * e, 0, 0]); o.hipTurn -= 22 * e; o.weight -= 18 * e; o.tilt -= 6 * e; o.hands = add(o.hands, [-10 * e, 0, 0]); break; }
    case 'cast': {
      const e = env(p, 4, 5, 6, 7);
      o.shaft = norm(add(o.shaft, [-0.9 * e, -0.7 * e, 0.3 * e])); o.hands = add(o.hands, [-4 * e, 6 * e, 6 * e]); break;
    }
    default: break;
  }
  o.weight = clamp(o.weight, 3, 97);
  return o;
}

export interface Joints {
  pelvis: V3; hipL: V3; hipT: V3; kneeL: V3; kneeT: V3; ankleL: V3; ankleT: V3; toeL: V3; toeT: V3;
  chest: V3; neck: V3; head: V3; face: V3; shL: V3; shT: V3; elL: V3; elT: V3; handL: V3; handT: V3;
  grip: V3; hosel: V3; clubhead: V3; toeTip: V3; ball: V3; spine: V3; hipDir: V3; shDir: V3;
}

function ik(a: V3, c: V3, l1: number, l2: number, pole: V3): V3 {
  const dv = sub(c, a); const d0 = len(dv) || 0.001; const dir = mul(dv, 1 / d0);
  const d = clamp(d0, Math.abs(l1 - l2) + 0.1, l1 + l2 - 0.05);
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d); const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const perp = norm(sub(pole, mul(dir, dot(pole, dir))));
  return add(add(a, mul(dir, x * (d0 / d))), mul(perp, h));
}

export function solve(q: Pose, club: ClubKind = 'iron', mods: Mods = {}): Joints {
  const S = SETUPS[club];
  const Y: V3 = [0, 1, 0];
  const stance = mods.feetTogether ? 7 : S.stance;
  const hipDir = rot([1, 0, 0], Y, -q.hipTurn);
  const pelvis = q.pelvis;
  const hipL = add(add(pelvis, mul(hipDir, 10)), [0, -2, 0]);
  const hipT = add(add(pelvis, mul(hipDir, -10)), [0, -2, 0]);
  const b = q.bend * D2R, tl = q.tilt * D2R;
  const spine = norm([-Math.sin(tl), Math.cos(tl) * Math.cos(b), Math.cos(tl) * Math.sin(b)]);
  const neck = add(pelvis, mul(spine, 50));
  const chest = add(pelvis, mul(spine, 30));
  const xPerp = norm(sub([1, 0, 0], mul(spine, dot([1, 0, 0], spine))));
  const shDir = rot(xPerp, spine, -q.shTurn);
  const shMid = sub(neck, mul(spine, 4));
  const shL = add(shMid, mul(shDir, 18));
  const shT = add(shMid, mul(shDir, -18));
  const head = add(add(neck, mul(spine, 13)), [0, 3, 0]);
  const faceBase = norm(add([0, -Math.sin(b * 0.9), Math.cos(b * 0.9)], [0, 0, 0]));
  const face = rot(faceBase, Y, q.headTurn);
  // Feet
  let ankleL: V3 = [stance, 8, 2];
  let ankleT: V3 = [-stance, 8, 2];
  if (mods.stepThrough) { const e = env(q.weight, 80, 92, 100, 101); ankleT = add(ankleT, [e * (stance * 2 + 16), e * 2, e * 6]); }
  ankleT = add(ankleT, [q.trailHeel * 7, q.trailHeel * 9, 0]);
  ankleL = add(ankleL, [0, q.leadHeel * 6, 0]);
  const footDirL = norm(rot([0.35, 0, 1], Y, 0));
  const footDirT = norm(add(rot([-0.15, 0, 1], Y, -q.trailHeel * 55), [0, -q.trailHeel * 0.8, 0]));
  const toeL = add(add(ankleL, mul(footDirL, 17)), [0, -6, 0]);
  const toeT = add(add(ankleT, mul(footDirT, 17)), [0, -6 - q.trailHeel * 3, 0]);
  const kneePoleL = rot([0.15, 0, 1], Y, -Math.min(0, q.hipTurn) * 0.7);
  const kneePoleT = rot([-0.1, 0, 1], Y, -q.hipTurn * 0.8);
  const kneeL = ik(hipL, ankleL, 46, 46, kneePoleL);
  const kneeT = ik(hipT, ankleT, 46, 46, kneePoleT);
  // Arms
  const handL = q.hands;
  const split = mods.split ?? 0;
  const handT = add(q.hands, mul(q.shaft, 7 + split));
  const elPoleL: V3 = norm(add([0.25, -1, 0.1], mul(spine, -0.2)));
  const elPoleT: V3 = norm([-0.3, -1, -0.15]);
  const elL = ik(shL, handL, 31, 30, elPoleL);
  const elT = ik(shT, handT, 31, 30, elPoleT);
  const grip = add(q.hands, mul(q.shaft, -9));
  const hosel = add(q.hands, mul(q.shaft, S.clubLen));
  const toeV = norm(sub(q.toe, mul(q.shaft, dot(q.toe, q.shaft))));
  const headLen = club === 'driver' ? 11 : 8;
  const clubhead = add(hosel, mul(toeV, headLen * 0.5));
  const toeTip = add(hosel, mul(toeV, headLen));
  return { pelvis, hipL, hipT, kneeL, kneeT, ankleL, ankleT, toeL, toeT, chest, neck, head, face, shL, shT, elL, elT, handL, handT, grip, hosel, clubhead, toeTip, ball: S.ball, spine, hipDir, shDir };
}

// ---------- Telemetry ----------
export interface Telemetry { hip: number; shoulder: number; xFactor: number; hinge: number; lean: number; lead: number; trail: number; clubSpeedPct: number; }
export function telemetry(q: Pose, j: Joints): Telemetry {
  const arm = norm(sub(j.handL, j.shL));
  const hinge = Math.acos(clamp(dot(arm, q.shaft), -1, 1)) / D2R;
  const lean = Math.atan2(-q.shaft[0], -q.shaft[1]) / D2R; // + = handle toward target
  return { hip: Math.round(q.hipTurn), shoulder: Math.round(q.shTurn), xFactor: Math.round(q.shTurn - q.hipTurn), hinge: Math.round(hinge), lean: Math.round(lean), lead: Math.round(q.weight), trail: 100 - Math.round(q.weight), clubSpeedPct: 0 };
}

// ---------- Camera ----------
export class Camera {
  yaw = 0; pitch = 8; dist = 520; target: V3 = [6, 92, 26]; zoom = 1;
  w = 300; h = 300; cx = 150; cy = 150; f = 300;
  private right: V3 = [1, 0, 0]; private up: V3 = [0, 1, 0]; private fwd: V3 = [0, 0, -1]; private pos: V3 = [0, 0, 0];
  resize(w: number, h: number, frameH = 230) { this.w = w; this.h = h; this.cx = w / 2; this.cy = h * 0.47; this.f = Math.min((h - 40) / frameH, w / 215) * this.dist; }
  update() {
    const yr = this.yaw * D2R, pr = this.pitch * D2R;
    const off: V3 = [-Math.sin(yr) * Math.cos(pr), Math.sin(pr), Math.cos(yr) * Math.cos(pr)];
    this.pos = add(this.target, mul(off, this.dist));
    this.fwd = norm(sub(this.target, this.pos));
    const upRef: V3 = Math.abs(this.pitch) > 80 ? [Math.sin(yr), 0, -Math.cos(yr)] : [0, 1, 0];
    this.right = norm(cross(this.fwd, upRef));
    this.up = cross(this.right, this.fwd);
  }
  project(p: V3): [number, number, number, number] {
    const d = sub(p, this.pos); const z = dot(d, this.fwd);
    const s = (this.f * this.zoom) / Math.max(1, z);
    return [this.cx + dot(d, this.right) * s, this.cy - dot(d, this.up) * s, z, s];
  }
}

// ---------- Rendering ----------
export const COLORS = {
  bg: '#0B1F17', bg2: '#102A20', emerald: '#22A06B', gold: '#E3A83B', coral: '#E5534B', ivory: '#F7F5EF',
  shirt: '#F4F1E8', shirtShade: '#D9D4C6', pants: '#CDBB92', pantsShade: '#A8976F', skin: '#C68B66', skinShade: '#A9714F',
  cap: '#22A06B', shoe: '#FFFFFF', glove: '#FFFFFF', shaft: '#C9D1CC', grip: '#1E2723', club: '#AEB8B2',
};
interface Drawable { z: number; draw: (ctx: CanvasRenderingContext2D) => void; }
export interface Prop { kind: 'stick' | 'towel' | 'tee' | 'headcover' | 'chair' | 'ball' | 'mark' | 'mirror' | 'line'; a?: V3; b?: V3; c?: V3; d?: V3; r?: number; color?: string; label?: string; }
export interface PinDef { n: number; anchor: keyof Joints; offset?: [number, number]; }
export interface RenderOpts {
  pose: Pose; club?: ClubKind; mods?: Mods;
  ghost?: Pose | null; ghostMods?: Mods;
  trail?: V3[]; ghostTrail?: V3[];
  pins?: PinDef[]; activePin?: number | null;
  plane?: boolean; lines?: boolean; weightBar?: boolean; props?: Prop[]; label?: string; ghostLabel?: string;
  ghostOnly?: boolean; mono?: boolean; time?: number; impactFlash?: number; highlight?: keyof Joints | null;
}

function mix(c1: string, c2: string, t: number): string {
  const p = (c: string) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const a = p(c1), b = p(c2);
  return 'rgb(' + a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',') + ')';
}

export class SwingRenderer {
  canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; cam = new Camera(); dpr = 1;
  layer: HTMLCanvasElement; lctx: CanvasRenderingContext2D; edge: HTMLCanvasElement; ectx: CanvasRenderingContext2D;
  pinHits: { n: number; x: number; y: number }[] = [];
  frameH: number;
  constructor(canvas: HTMLCanvasElement, frameH = 230) {
    this.canvas = canvas; this.frameH = frameH;
    const ctx = canvas.getContext('2d'); if (!ctx) throw new Error('2d context');
    this.ctx = ctx;
    this.layer = document.createElement('canvas');
    const l = this.layer.getContext('2d'); if (!l) throw new Error('2d context');
    this.lctx = l;
    this.edge = document.createElement('canvas');
    const ec = this.edge.getContext('2d'); if (!ec) throw new Error('2d context');
    this.ectx = ec;
    this.resize();
  }
  resize() {
    const r = this.canvas.getBoundingClientRect();
    this.dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = Math.max(10, r.width), h = Math.max(10, r.height);
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    this.layer.width = this.canvas.width; this.layer.height = this.canvas.height; this.edge.width = this.canvas.width; this.edge.height = this.canvas.height;
    this.cam.resize(w, h, this.frameH);
  }
  get width() { return this.canvas.width / this.dpr; }
  get height() { return this.canvas.height / this.dpr; }

  private capsule(ctx: CanvasRenderingContext2D, a: V3, b: V3, r1: number, r2: number, fill: string) {
    const A = this.cam.project(a), B = this.cam.project(b);
    const ra = Math.max(0.6, r1 * A[3]), rb = Math.max(0.6, r2 * B[3]);
    const dx = B[0] - A[0], dy = B[1] - A[1]; const L = Math.hypot(dx, dy) || 0.001; const nx = -dy / L, ny = dx / L;
    ctx.fillStyle = fill; ctx.beginPath();
    ctx.moveTo(A[0] + nx * ra, A[1] + ny * ra); ctx.lineTo(B[0] + nx * rb, B[1] + ny * rb);
    ctx.lineTo(B[0] - nx * rb, B[1] - ny * rb); ctx.lineTo(A[0] - nx * ra, A[1] - ny * ra); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.arc(A[0], A[1], ra, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(B[0], B[1], rb, 0, Math.PI * 2); ctx.fill();
  }
  private depth(p: V3) { return this.cam.project(p)[2]; }

  private ground(ctx: CanvasRenderingContext2D, club: ClubKind) {
    const S = SETUPS[club]; const cam = this.cam;
    // Mat
    const mat: V3[] = [[-110, 0, -50], [130, 0, -50], [130, 0, 120], [-110, 0, 120]];
    const pts = mat.map((p) => cam.project(p));
    const g = ctx.createLinearGradient(0, Math.min(...pts.map((p) => p[1])), 0, Math.max(...pts.map((p) => p[1])));
    g.addColorStop(0, 'rgba(34,160,107,0.10)'); g.addColorStop(1, 'rgba(34,160,107,0.22)');
    ctx.fillStyle = g; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(247,245,239,0.06)'; ctx.lineWidth = 1;
    for (let x = -100; x <= 120; x += 20) { const a = cam.project([x, 0, -50]), b = cam.project([x, 0, 120]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    for (let z = -40; z <= 120; z += 20) { const a = cam.project([-110, 0, z]), b = cam.project([130, 0, z]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
    // Target line through the ball and foot line
    ctx.setLineDash([6, 6]); ctx.lineWidth = 1.4; ctx.strokeStyle = 'rgba(247,245,239,0.35)';
    let a = cam.project([-150, 0.2, S.ball[2]]), b = cam.project([260, 0.2, S.ball[2]]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(227,168,59,0.35)';
    a = cam.project([-90, 0.2, 16]); b = cam.project([90, 0.2, 16]);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
    // Target arrow
    const t1 = cam.project([150, 0.2, S.ball[2]]), t2 = cam.project([200, 0.2, S.ball[2]]);
    const dx = t2[0] - t1[0], dy = t2[1] - t1[1], L = Math.hypot(dx, dy);
    if (L > 12) {
      ctx.strokeStyle = 'rgba(34,160,107,0.9)'; ctx.fillStyle = 'rgba(34,160,107,0.9)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(t1[0], t1[1]); ctx.lineTo(t2[0], t2[1]); ctx.stroke();
      const ux = dx / L, uy = dy / L; ctx.beginPath(); ctx.moveTo(t2[0] + ux * 7, t2[1] + uy * 7); ctx.lineTo(t2[0] - uy * 5, t2[1] + ux * 5); ctx.lineTo(t2[0] + uy * 5, t2[1] - ux * 5); ctx.fill();
      ctx.font = '600 9px ui-monospace, monospace'; ctx.fillText('TARGET', t2[0] - 18 + ux * 6, t2[1] - 9);
    }
    // Shadow
    const sh = cam.project([0, 0, 0]);
    ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(sh[0], sh[1], 46 * sh[3], 14 * sh[3] * Math.max(0.35, Math.abs(Math.sin(this.cam.pitch * D2R)) * 2 + 0.3), 0, 0, Math.PI * 2); ctx.fill();
  }

  private figure(list: Drawable[], j: Joints, q: Pose, mods: Mods, club: ClubKind, ghostColor: string | null) {
    const C = COLORS;
    const shade = (base: string, dark: string, p: V3) => ghostColor ?? mix(base, dark, clamp((this.depth(p) - this.cam.dist + 30) / 70, 0, 1));
    const cap = (a: V3, b: V3, r1: number, r2: number, col: string, dz = 0) => list.push({ z: (this.depth(a) + this.depth(b)) / 2 + dz, draw: (ctx) => this.capsule(ctx, a, b, r1, r2, col) });
    // Legs + shoes
    for (const side of ['L', 'T'] as const) {
      const hip = side === 'L' ? j.hipL : j.hipT, knee = side === 'L' ? j.kneeL : j.kneeT, ank = side === 'L' ? j.ankleL : j.ankleT, toe = side === 'L' ? j.toeL : j.toeT;
      cap(hip, knee, 8.5, 6.6, shade(C.pants, C.pantsShade, knee));
      cap(knee, ank, 6.4, 4.4, shade(C.pants, C.pantsShade, ank));
      const heel = add(ank, [0, -5, -3]);
      cap(heel, toe, 4.6, 4.2, ghostColor ?? C.shoe, -1);
    }
    // Pelvis / torso
    cap(j.hipT, j.hipL, 11, 11, shade(C.pants, C.pantsShade, j.pelvis));
    const belt = add(j.pelvis, mul(j.spine, 7));
    cap(add(belt, mul(j.hipDir, -10)), add(belt, mul(j.hipDir, 10)), 6, 6, ghostColor ?? '#1E2723', -0.5);
    cap(add(j.pelvis, mul(j.spine, 8)), j.chest, 14.5, 15.5, shade(C.shirt, C.shirtShade, j.chest));
    cap(j.chest, sub(j.neck, mul(j.spine, 4)), 15.5, 12, shade(C.shirt, C.shirtShade, j.neck));
    cap(j.shT, j.shL, 8, 8, shade(C.shirt, C.shirtShade, j.neck), -0.2);
    cap(j.neck, j.head, 5, 5, shade(C.skin, C.skinShade, j.neck));
    // Head + cap
    const head = j.head; const face = j.face;
    list.push({ z: this.depth(head) - 2, draw: (ctx) => {
      const H = this.cam.project(head); const r = 11 * H[3];
      ctx.fillStyle = ghostColor ?? C.skin; ctx.beginPath(); ctx.arc(H[0], H[1], r, 0, Math.PI * 2); ctx.fill();
      // cap dome
      const capTop = this.cam.project(add(head, mul(norm(add(j.spine, [0, 0.4, 0])), 4)));
      ctx.fillStyle = ghostColor ?? C.cap; ctx.beginPath(); ctx.arc(capTop[0], capTop[1], r * 0.98, Math.PI * 0.98, Math.PI * 2.02); ctx.fill();
      const br0 = this.cam.project(add(head, add(mul(face, 9), [0, 3, 0]))), br1 = this.cam.project(add(head, add(mul(face, 17), [0, 2, 0])));
      ctx.strokeStyle = ghostColor ?? '#17845A'; ctx.lineWidth = Math.max(1.5, 3.2 * H[3]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(br0[0], br0[1]); ctx.lineTo(br1[0], br1[1]); ctx.stroke();
    } });
    // Arms
    const hideTrail = !!mods.leadOnly;
    cap(j.shL, j.elL, 6, 5, shade(C.shirt, C.shirtShade, j.elL));
    cap(j.elL, j.handL, 4.6, 3.6, shade(C.skin, C.skinShade, j.handL));
    if (!hideTrail) {
      cap(j.shT, j.elT, 6, 5, shade(C.shirt, C.shirtShade, j.elT));
      cap(j.elT, j.handT, 4.6, 3.6, shade(C.skin, C.skinShade, j.handT));
    } else {
      // trail arm tucked behind the back
      const behind = add(j.pelvis, add(mul(j.hipDir, -6), [0, 6, -14]));
      const el = add(j.shT, add(mul(j.spine, -22), [0, 0, -12]));
      cap(j.shT, el, 6, 5, shade(C.shirt, C.shirtShade, el)); cap(el, behind, 4.6, 3.6, shade(C.skin, C.skinShade, behind));
    }
    list.push({ z: this.depth(j.handL) - 3, draw: (ctx) => { const H = this.cam.project(j.handL); ctx.fillStyle = ghostColor ?? C.glove; ctx.beginPath(); ctx.arc(H[0], H[1], 4.6 * H[3], 0, Math.PI * 2); ctx.fill(); } });
    if (!hideTrail) list.push({ z: this.depth(j.handT) - 3, draw: (ctx) => { const H = this.cam.project(j.handT); ctx.fillStyle = ghostColor ?? C.skin; ctx.beginPath(); ctx.arc(H[0], H[1], 4.3 * H[3], 0, Math.PI * 2); ctx.fill(); } });
    // Club
    list.push({ z: (this.depth(j.grip) + this.depth(j.hosel)) / 2 - 4, draw: (ctx) => {
      const G = this.cam.project(j.grip), Hd = this.cam.project(add(q.hands, mul(q.shaft, 18))), Ho = this.cam.project(j.hosel);
      ctx.lineCap = 'round';
      ctx.strokeStyle = ghostColor ?? C.shaft; ctx.lineWidth = Math.max(1.4, 1.5 * Ho[3]);
      ctx.beginPath(); ctx.moveTo(Hd[0], Hd[1]); ctx.lineTo(Ho[0], Ho[1]); ctx.stroke();
      ctx.strokeStyle = ghostColor ?? C.grip; ctx.lineWidth = Math.max(2.4, 2.8 * G[3]);
      ctx.beginPath(); ctx.moveTo(G[0], G[1]); ctx.lineTo(Hd[0], Hd[1]); ctx.stroke();
      const T = this.cam.project(j.toeTip), CH = this.cam.project(j.clubhead);
      const big = club === 'driver';
      ctx.strokeStyle = ghostColor ?? (big ? '#2A332F' : C.club); ctx.lineWidth = Math.max(big ? 5 : 3.5, (big ? 7.5 : 4.5) * CH[3]);
      ctx.beginPath(); ctx.moveTo(Ho[0], Ho[1]); ctx.lineTo(T[0], T[1]); ctx.stroke();
      if (!ghostColor) { ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(Ho[0], Ho[1]); ctx.lineTo(T[0], T[1]); ctx.stroke(); }
    } });
  }

  private props(list: Drawable[], props: Prop[], j: Joints) {
    for (const pr of props) {
      const col = pr.color ?? COLORS.gold;
      if (pr.kind === 'stick' && pr.a && pr.b) { const a = pr.a, b = pr.b; list.push({ z: (this.depth(a) + this.depth(b)) / 2 + 2, draw: (ctx) => this.capsule(ctx, a, b, pr.r ?? 0.9, pr.r ?? 0.9, col) }); }
      if (pr.kind === 'line' && pr.a && pr.b) { const a = pr.a, b = pr.b; list.push({ z: 1e6, draw: (ctx) => { const A = this.cam.project(a), B = this.cam.project(b); ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.setLineDash([]); } }); }
      if ((pr.kind === 'towel' || pr.kind === 'mark' || pr.kind === 'mirror') && pr.a && pr.b && pr.c && pr.d) {
        const q = [pr.a, pr.b, pr.c, pr.d];
        list.push({ z: pr.kind === 'mirror' ? q.reduce((s, p) => s + this.depth(p), 0) / 4 : 1e6, draw: (ctx) => {
          const P = q.map((p) => this.cam.project(p)); ctx.fillStyle = col; ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill();
          if (pr.kind === 'towel') { ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1; ctx.stroke(); }
        } });
      }
      if (pr.kind === 'tee' && pr.a) { const a = pr.a; const top = add(a, [0, 5, 0]); list.push({ z: this.depth(a), draw: (ctx) => this.capsule(ctx, a, top, 0.8, 1.4, col) }); }
      if (pr.kind === 'ball' && pr.a) { const a = pr.a; list.push({ z: this.depth(a), draw: (ctx) => { const P = this.cam.project(a); ctx.fillStyle = col; ctx.beginPath(); ctx.arc(P[0], P[1], Math.max(2, 2.2 * P[3]), 0, Math.PI * 2); ctx.fill(); } }); }
      if (pr.kind === 'headcover') {
        const p = add(add(j.shT, mul(sub(j.elT, j.shT), 0.45)), mul(sub(j.chest, j.shT), 0.35));
        list.push({ z: this.depth(p) - 1, draw: (ctx) => { const P = this.cam.project(p); ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(P[0], P[1], 7 * P[3], 5 * P[3], 0.4, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1; ctx.stroke(); } });
      }
      if (pr.kind === 'chair' && pr.a) {
        const o = pr.a; const pts: [V3, V3][] = [];
        const w = 22, d = 22, sh = 46, bh = 92;
        const c = (x: number, y: number, z: number): V3 => [o[0] + x, o[1] + y, o[2] + z];
        for (const x of [-w, w]) { pts.push([c(x, 0, 0), c(x, bh, 0)]); pts.push([c(x, 0, -d), c(x, sh, -d)]); pts.push([c(x, sh, 0), c(x, sh, -d)]); }
        pts.push([c(-w, sh, 0), c(w, sh, 0)]); pts.push([c(-w, sh, -d), c(w, sh, -d)]); pts.push([c(-w, bh, 0), c(w, bh, 0)]); pts.push([c(-w, bh - 18, 0), c(w, bh - 18, 0)]);
        for (const [a, b] of pts) list.push({ z: (this.depth(a) + this.depth(b)) / 2 + 3, draw: (ctx) => this.capsule(ctx, a, b, 1.4, 1.4, col) });
      }
    }
  }

  render(o: RenderOpts) {
    const ctx = this.ctx; const club = o.club ?? 'iron'; const mods = o.mods ?? {};
    this.cam.update();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const W = this.width, H = this.height;
    const bg = ctx.createRadialGradient(W * 0.5, H * 0.35, 10, W * 0.5, H * 0.5, Math.max(W, H) * 0.8);
    bg.addColorStop(0, '#143528'); bg.addColorStop(1, COLORS.bg);
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    this.ground(ctx, club);
    const j = solve(o.pose, club, mods);
    // Swing plane
    const planeA = Math.abs(Math.sin(this.cam.yaw * D2R)) * 0.85 + 0.15;
    if (o.plane) {
      ctx.globalAlpha = planeA;
      const S = SETUPS[club]; const ad = poseAt(1, club); const dir = norm(mul(ad.shaft, -1));
      const p0 = add(S.ball, [-120, 0, 0]), p1 = add(S.ball, [150, 0, 0]), p2 = add(add(S.ball, mul(dir, 190)), [150, 0, 0]), p3 = add(add(S.ball, mul(dir, 190)), [-120, 0, 0]);
      const P = [p0, p1, p2, p3].map((p) => this.cam.project(p));
      ctx.fillStyle = 'rgba(34,160,107,0.10)'; ctx.strokeStyle = 'rgba(34,160,107,0.45)'; ctx.lineWidth = 1;
      ctx.beginPath(); P.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); ctx.stroke();
      const a = this.cam.project(S.ball), b = this.cam.project(add(S.ball, mul(dir, 190)));
      ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(34,160,107,0.9)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    // Trails
    const trail = (pts: V3[] | undefined, col: string) => {
      if (!pts || pts.length < 2) return;
      const P = pts.map((p) => this.cam.project(p));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (let i = 1; i < P.length; i++) {
        const t = i / P.length;
        ctx.strokeStyle = col.replace('A', (0.08 + t * 0.75).toFixed(2)); ctx.lineWidth = 1 + t * 3.2;
        ctx.beginPath(); ctx.moveTo(P[i - 1][0], P[i - 1][1]); ctx.lineTo(P[i][0], P[i][1]); ctx.stroke();
      }
    };
    trail(o.ghostTrail, 'rgba(229,83,75,A)');
    trail(o.trail, 'rgba(52,211,141,A)');
    // Ball
    const list: Drawable[] = [];
    const ballP = j.ball;
    list.push({ z: this.depth(ballP), draw: (c) => {
      const B = this.cam.project(ballP); const r = Math.max(2.6, 2.4 * B[3]);
      if (club === 'driver') { const tb = this.cam.project([ballP[0], 0, ballP[2]]); c.strokeStyle = '#E8E2D0'; c.lineWidth = Math.max(1.2, 0.9 * B[3]); c.beginPath(); c.moveTo(tb[0], tb[1]); c.lineTo(B[0], B[1] + r); c.stroke(); }
      c.fillStyle = '#FFFFFF'; c.shadowColor = 'rgba(255,255,255,0.7)'; c.shadowBlur = 6; c.beginPath(); c.arc(B[0], B[1], r, 0, Math.PI * 2); c.fill(); c.shadowBlur = 0;
    } });
    if (o.props) this.props(list, o.props, j);
    // Ghost layer
    if (o.ghost) {
      const gl: Drawable[] = [];
      const gj = solve(o.ghost, club, o.ghostMods ?? mods);
      this.figure(gl, gj, o.ghost, o.ghostMods ?? mods, club, '#E5534B');
      gl.sort((a, b) => b.z - a.z);
      const l = this.lctx; l.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); l.clearRect(0, 0, W, H);
      for (const d of gl) d.draw(l);
      // Outline ring of the ghost silhouette (drawn on top of the target figure later)
      const e = this.ectx; e.setTransform(1, 0, 0, 1, 0, 0); e.clearRect(0, 0, this.edge.width, this.edge.height);
      const k = Math.max(1, Math.round(1.6 * this.dpr));
      for (const [dx, dy] of [[k, 0], [-k, 0], [0, k], [0, -k], [k, k], [-k, -k], [k, -k], [-k, k]]) e.drawImage(this.layer, dx, dy);
      e.globalCompositeOperation = 'destination-out'; e.drawImage(this.layer, 0, 0); e.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = o.ghostOnly ? 0.9 : 0.4;
      ctx.drawImage(this.layer, 0, 0, W, H); ctx.globalAlpha = 1;
    }
    if (!o.ghostOnly) {
      this.figure(list, j, o.pose, mods, club, o.mono ? COLORS.emerald : null);
    }
    list.sort((a, b) => b.z - a.z);
    for (const d of list) d.draw(ctx);
    if (o.ghost && !o.ghostOnly) {
      // Outline of the ghost on top so it stays readable
      ctx.globalAlpha = 0.14; ctx.drawImage(this.layer, 0, 0, W, H); ctx.globalAlpha = 1;
      ctx.drawImage(this.edge, 0, 0, W, H);
    }
    // Impact flash
    if (o.impactFlash && o.impactFlash > 0) {
      const B = this.cam.project(ballP); const r = 10 + (1 - o.impactFlash) * 30;
      ctx.strokeStyle = 'rgba(227,168,59,' + (o.impactFlash * 0.9).toFixed(2) + ')'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(B[0], B[1], r, 0, Math.PI * 2); ctx.stroke();
    }
    // Body lines
    if (o.lines) {
      const ln = (a: V3, b: V3, col: string, ext = 0.35) => {
        const A = this.cam.project(add(a, mul(sub(a, b), ext))), B = this.cam.project(add(b, mul(sub(b, a), ext)));
        ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); ctx.setLineDash([]);
      };
      ln(j.pelvis, j.head, 'rgba(227,168,59,0.95)', 0.25);
      ln(j.shT, j.shL, 'rgba(247,245,239,0.75)');
      ln(j.hipT, j.hipL, 'rgba(34,160,107,0.95)');
    }
    // Highlight joint
    if (o.highlight) {
      const P = this.cam.project(j[o.highlight] as V3);
      const pulse = 0.5 + 0.5 * Math.sin((o.time ?? 0) * 6);
      ctx.strokeStyle = 'rgba(227,168,59,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(P[0], P[1], 13 + pulse * 5, 0, Math.PI * 2); ctx.stroke();
    }
    // Pins
    this.pinHits = [];
    if (o.pins) {
      for (const pin of o.pins) {
        const P = this.cam.project(j[pin.anchor] as V3);
        const x = P[0] + (pin.offset?.[0] ?? 0), y = P[1] + (pin.offset?.[1] ?? 0);
        const active = o.activePin === pin.n;
        ctx.strokeStyle = 'rgba(227,168,59,0.7)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(P[0], P[1]); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = 'rgba(227,168,59,0.9)'; ctx.beginPath(); ctx.arc(P[0], P[1], 2.5, 0, Math.PI * 2); ctx.fill();
        if (active) { const pulse = 0.5 + 0.5 * Math.sin((o.time ?? 0) * 5); ctx.fillStyle = 'rgba(227,168,59,' + (0.18 + pulse * 0.2).toFixed(2) + ')'; ctx.beginPath(); ctx.arc(x, y, 17 + pulse * 3, 0, Math.PI * 2); ctx.fill(); }
        ctx.fillStyle = active ? '#E3A83B' : '#0B1F17'; ctx.strokeStyle = '#E3A83B'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = active ? '#0B1F17' : '#E3A83B'; ctx.font = '700 12px ui-monospace, SFMono-Regular, monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(String(pin.n), x, y + 0.5); ctx.textAlign = 'start'; ctx.textBaseline = 'alphabetic';
        this.pinHits.push({ n: pin.n, x, y });
      }
    }
    // Weight bar
    if (o.weightBar !== false) {
      const lead = Math.round(o.pose.weight), trailW = 100 - lead;
      const bw = Math.min(220, W - 32), bx = (W - bw) / 2, by = H - 26;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; roundRect(ctx, bx - 6, by - 16, bw + 12, 34, 10); ctx.fill();
      // Face-on: trail on the left, lead on the right.
      ctx.fillStyle = 'rgba(247,245,239,0.12)'; roundRect(ctx, bx, by, bw, 8, 4); ctx.fill();
      const tw = (bw * trailW) / 100;
      ctx.fillStyle = '#E3A83B'; roundRect(ctx, bx, by, Math.max(4, tw - 1), 8, 4); ctx.fill();
      ctx.fillStyle = '#22A06B'; roundRect(ctx, bx + tw + 1, by, Math.max(4, bw - tw - 1), 8, 4); ctx.fill();
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace'; ctx.fillStyle = 'rgba(247,245,239,0.85)';
      ctx.textAlign = 'left'; ctx.fillText('TRAIL ' + trailW + '%', bx, by - 4);
      ctx.textAlign = 'right'; ctx.fillText('LEAD ' + lead + '%', bx + bw, by - 4); ctx.textAlign = 'start';
    }
    if (o.label) { ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace'; ctx.fillStyle = 'rgba(52,211,141,0.95)'; ctx.fillText(o.label, 12, H - 52); }
    if (o.ghostLabel && o.ghost) { ctx.font = '700 10px ui-monospace, SFMono-Regular, monospace'; ctx.fillStyle = 'rgba(229,83,75,0.95)'; ctx.fillText(o.ghostLabel, 12, H - 64); }
    return j;
  }
  hitPin(x: number, y: number): number | null {
    let best: number | null = null, bd = 24 * 24;
    for (const p of this.pinHits) { const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p.n; } }
    return best;
  }
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + rr, y); ctx.arcTo(x + w, y, x + w, y + h, rr); ctx.arcTo(x + w, y + h, x, y + h, rr); ctx.arcTo(x, y + h, x, y, rr); ctx.arcTo(x, y, x + w, y, rr); ctx.closePath();
}

// ---------- Sequencing ----------
export interface Waypoint { pos: number; dur: number; ease?: 'inOut' | 'in' | 'out' | 'linear'; }
const easeFn = (e: Waypoint['ease'], t: number) => e === 'in' ? t * t * t : e === 'out' ? 1 - (1 - t) ** 3 : e === 'linear' ? t : smooth(t);
/** Sequence of waypoints. Each waypoint says: move to pos over dur seconds. */
export class Sequence {
  wps: Waypoint[]; total: number;
  constructor(wps: Waypoint[]) { this.wps = wps; this.total = wps.slice(1).reduce((s, w) => s + w.dur, 0) || 1; }
  at(time: number): number {
    let t = ((time % this.total) + this.total) % this.total;
    for (let i = 1; i < this.wps.length; i++) {
      const w = this.wps[i];
      if (t <= w.dur) return lerp(this.wps[i - 1].pos, w.pos, w.dur ? easeFn(w.ease, t / w.dur) : 1);
      t -= w.dur;
    }
    return this.wps[this.wps.length - 1].pos;
  }
  /** Clubhead positions from the start of the sequence to time (for the glowing path trail). */
  path(time: number, club: ClubKind, mods: Mods, steps = 70, window = 1.6): V3[] {
    const t1 = ((time % this.total) + this.total) % this.total; const t0 = Math.max(0, t1 - window);
    const out: V3[] = [];
    for (let i = 0; i <= steps; i++) { const tt = t0 + ((t1 - t0) * i) / steps; const q = poseAt(this.at(tt), club, mods); out.push(solve(q, club, mods).clubhead); }
    return out;
  }
}
export const FULL_SWING: Waypoint[] = [
  { pos: 1, dur: 0 }, { pos: 1, dur: 0.6 }, { pos: 2, dur: 0.38, ease: 'in' }, { pos: 3, dur: 0.3, ease: 'linear' }, { pos: 4, dur: 0.32, ease: 'out' },
  { pos: 4, dur: 0.06 }, { pos: 5, dur: 0.14, ease: 'in' }, { pos: 7, dur: 0.12, ease: 'linear' }, { pos: 9, dur: 0.2, ease: 'linear' }, { pos: 10, dur: 0.35, ease: 'out' }, { pos: 10, dur: 0.9 }, { pos: 1, dur: 0.9 },
];

/** requestAnimationFrame loop with play/pause/speed/scrub and offscreen pausing. */
export class Player {
  seq: Sequence; time = 0; speed = 1; playing = true; last = 0; raf = 0; visible = true; dead = false;
  onFrame: (pos: number, time: number, progress: number) => void;
  constructor(seq: Sequence, onFrame: (pos: number, time: number, progress: number) => void, el?: Element) {
    this.seq = seq; this.onFrame = onFrame;
    if (el && 'IntersectionObserver' in window) {
      new IntersectionObserver((es) => { this.visible = es.some((e) => e.isIntersecting); if (this.visible) this.kick(); }).observe(el);
    }
    this.kick();
  }
  setSequence(seq: Sequence) { this.seq = seq; this.time = 0; this.draw(); }
  destroy() { this.dead = true; if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  kick() { if (!this.raf && !this.dead) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); } }
  tick = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    if (this.playing) this.time += dt * this.speed;
    this.draw();
    if (this.visible && !this.dead) this.raf = requestAnimationFrame(this.tick);
  };
  draw() { const t = ((this.time % this.seq.total) + this.seq.total) % this.seq.total; this.onFrame(this.seq.at(t), t, t / this.seq.total); }
  scrub(progress: number) { this.time = progress * this.seq.total; this.draw(); }
}

/** Smoothly animate a camera yaw/pitch change. */
export function tweenCamera(r: SwingRenderer, yaw: number, pitch: number, ms = 600, onUpdate?: () => void) {
  const y0 = r.cam.yaw, p0 = r.cam.pitch; const t0 = performance.now();
  const step = (now: number) => {
    const t = Math.min(1, (now - t0) / ms); const e = smooth(t);
    r.cam.yaw = y0 + (yaw - y0) * e; r.cam.pitch = p0 + (pitch - p0) * e; onUpdate?.();
    if (t < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Attach drag-to-orbit to a canvas. */
export function enableOrbit(r: SwingRenderer, onChange?: () => void) {
  let down = false, sx = 0, sy = 0, y0 = 0, p0 = 0, moved = false;
  r.canvas.addEventListener('pointerdown', (e) => { down = true; moved = false; sx = e.clientX; sy = e.clientY; y0 = r.cam.yaw; p0 = r.cam.pitch; });
  window.addEventListener('pointerup', () => { down = false; });
  r.canvas.addEventListener('pointermove', (e) => {
    if (!down) return; const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) + Math.abs(dy) > 6) moved = true;
    if (!moved) return;
    r.cam.yaw = y0 + dx * 0.5; r.cam.pitch = clamp(p0 + dy * 0.3, -5, 85); onChange?.();
  });
  return () => moved;
}
