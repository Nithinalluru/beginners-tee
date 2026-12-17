/**
 * Milestone 3 swing kinematics — pure, DOM-free (Three.js math only).
 * Rig space: +x toward the target, ball at z = 0, golfer at -z, +y up. Left-handed play is a
 * mirror of the rendered world (world.scale.x = -1), so all swing math stays right-handed here.
 *
 * Model (lead's M3 notes): the swing plane passes through the address clubhead and contains
 * u = (1,0,0) and the address shaft direction projected perpendicular to u.
 *   hands(p)     = Hc(p) + R_n(-theta(p)) * (hands0 - Hc0)
 *   clubMatrix(p)= T(hands) * R_n(-(theta(p)+hinge(p))) * T(-hands0) * M_address
 * Attack angle and low point are MEASURED from the sampled clubhead path, never assumed.
 */
import * as THREE from 'three';

export type SwingClub = 'driver' | '5w' | '4h' | 'iron7' | 'wedge' | 'chip' | 'putter';
export const SWING_CLUBS: SwingClub[] = ['driver', '5w', '4h', 'iron7', 'wedge', 'chip', 'putter'];

/** Coach Marcus ranges (spec §4.5). lowPointIn: + = past the ball (target side), − = behind the ball. */
export const STRIKE_SPEC: Record<SwingClub, { aoa: [number, number]; low?: [number, number]; turf: 'tee' | 'brush' | 'divot' | 'roll' }> = {
  driver: { aoa: [2, 5], low: [-6, -4], turf: 'tee' },
  '5w': { aoa: [-2, 0], turf: 'brush' },
  '4h': { aoa: [-3, -1], turf: 'brush' },
  iron7: { aoa: [-5, -3], low: [3, 4], turf: 'divot' },
  wedge: { aoa: [-6, -4], turf: 'divot' },
  chip: { aoa: [-4, -2], turf: 'brush' },
  putter: { aoa: [1, 3], turf: 'roll' },
};

export interface ClubSwingParams {
  /** Plane-swing angle at the top (deg, from address). */
  topDeg: number;
  /** Plane-swing angle at the finish (deg). */
  finishDeg: number;
  /** Wrist hinge at the top (deg, in plane). */
  hingeTopDeg: number;
  /** Hub shift along the target line at impact, inches (+ toward target). Sets low point / AoA. */
  hubShiftIn: number;
  /** Hub vertical offset at impact (inches) — tightens the arc. */
  hubDropIn: number;
  /** Wrist release: extra hinge unwound after impact (deg) — tightens the follow-through arc. */
  releaseDeg: number;
  /** Hinge is fully released at this fraction of the downswing (1 = at impact progress). */
  releaseAt: number;
  releasePow: number;
  /** Hinge retained at the finish (deg). */
  hingeFinishDeg: number;
  /** Body turns at top / finish. */
  shoulderTop: number; hipTop: number; shoulderFinish: number; hipFinish: number;
  weightFinish: number;
  /** Follow-through seconds after impact (visual hold). */
  followS: number;
}

export const SWING_PARAMS: Record<SwingClub, ClubSwingParams> = {
  driver: { topDeg: 145, finishDeg: 145, hingeTopDeg: 85, hubShiftIn: 1.6, hubDropIn: 0, releaseDeg: 0, releaseAt: 1, releasePow: 2.2, hingeFinishDeg: 75, shoulderTop: -88, hipTop: -44, shoulderFinish: 96, hipFinish: 52, weightFinish: 86, followS: 0.9 },
  '5w': { topDeg: 140, finishDeg: 142, hingeTopDeg: 84, hubShiftIn: 2.4, hubDropIn: 0, releaseDeg: 0, releaseAt: 1, releasePow: 2.2, hingeFinishDeg: 75, shoulderTop: -86, hipTop: -43, shoulderFinish: 94, hipFinish: 50, weightFinish: 88, followS: 0.9 },
  '4h': { topDeg: 136, finishDeg: 140, hingeTopDeg: 84, hubShiftIn: 3.5, hubDropIn: 0, releaseDeg: 0, releaseAt: 1, releasePow: 2.2, hingeFinishDeg: 75, shoulderTop: -84, hipTop: -42, shoulderFinish: 92, hipFinish: 50, weightFinish: 88, followS: 0.9 },
  iron7: { topDeg: 132, finishDeg: 140, hingeTopDeg: 86, hubShiftIn: 4.85, hubDropIn: 0, releaseDeg: 0, releaseAt: 1, releasePow: 2.2, hingeFinishDeg: 74, shoulderTop: -84, hipTop: -40, shoulderFinish: 92, hipFinish: 50, weightFinish: 90, followS: 0.9 },
  wedge: { topDeg: 118, finishDeg: 108, hingeTopDeg: 80, hubShiftIn: 6.7, hubDropIn: 0, releaseDeg: 0, releaseAt: 1, releasePow: 2.2, hingeFinishDeg: 66, shoulderTop: -76, hipTop: -36, shoulderFinish: 68, hipFinish: 42, weightFinish: 86, followS: 0.8 },
  chip: { topDeg: 42, finishDeg: 46, hingeTopDeg: 0, hubShiftIn: 4.7, hubDropIn: 0, releaseDeg: 0, releaseAt: 1, releasePow: 2.2, hingeFinishDeg: 0, shoulderTop: -18, hipTop: -6, shoulderFinish: 20, hipFinish: 8, weightFinish: 68, followS: 0.7 },
  putter: { topDeg: 20, finishDeg: 22, hingeTopDeg: 0, hubShiftIn: -0.78, hubDropIn: 0, releaseDeg: 0, releaseAt: 1, releasePow: 2.2, hingeFinishDeg: 0, shoulderTop: -8, hipTop: 0, shoulderFinish: 9, hipFinish: 0, weightFinish: 50, followS: 0.6 },
};

const DEG = Math.PI / 180;
const IN = 0.0254;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
/** Smooth ease with zero velocity at both ends. */
export const ease = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface AddressFrame {
  /** Address club matrix in rig space (club model frame → rig). */
  clubM: THREE.Matrix4;
  /** Club-model shaft base and unit shaft direction (club frame). */
  shaftBase: THREE.Vector3;
  shaftDir: THREE.Vector3;
  buttDistance: number;
  /** Distance from the butt down to the middle of the hands, metres. */
  handsFromButt: number;
  /** Shoulder joint positions at address (rig). */
  shoulderLead: THREE.Vector3;
  shoulderTrail: THREE.Vector3;
  /** Ball centre x at address (rig). */
  ballX: number;
}

export interface SwingGeom {
  n: THREE.Vector3;
  alpha: number;
  C0: THREE.Vector3;
  hands0: THREE.Vector3;
  Hc0: THREE.Vector3;
  radius: number;
}

export function swingGeom(a: AddressFrame): SwingGeom {
  const C0 = V().applyMatrix4(a.clubM);
  const up = a.shaftDir.clone().transformDirection(a.clubM).normalize();
  const u = V(1, 0, 0);
  let v = up.clone().sub(u.clone().multiplyScalar(up.dot(u)));
  if (v.lengthSq() < 1e-8) v = V(0, 1, 0);
  v.normalize();
  if (v.y < 0) v.negate();
  const n = V().crossVectors(u, v).normalize();
  const alpha = Math.atan2(v.y, -v.z) ; // plane inclination from the ground (shaft leans toward the golfer, -z)
  const butt = a.shaftBase.clone().add(a.shaftDir.clone().multiplyScalar(a.buttDistance)).applyMatrix4(a.clubM);
  const hands0 = butt.clone().sub(up.clone().multiplyScalar(a.handsFromButt));
  const sh = a.shoulderLead.clone().add(a.shoulderTrail).multiplyScalar(0.5);
  // project the shoulder midpoint onto the plane
  const d = sh.clone().sub(C0).dot(n);
  const Hc0 = sh.clone().sub(n.clone().multiplyScalar(d));
  return { n, alpha: Math.abs(alpha), C0, hands0, Hc0, radius: hands0.distanceTo(Hc0) };
}

/** Swing progress coordinate: p = 0 address, 1 top, 2 impact, 3 finish. */
export interface SwingState {
  p: number;
  thetaDeg: number;
  hingeDeg: number;
  clubM: THREE.Matrix4;
  hands: THREE.Vector3;
  clubhead: THREE.Vector3;
  shoulderTurnDeg: number;
  hipTurnDeg: number;
  weightLead: number;
  sideBendDeg: number;
  headYawDeg: number;
  trailHeelRollDeg: number;
  leadHeelLiftDeg: number;
  leadKneeIn: number;
  hingeDropDeg: number;
}

/** theta(p) and hinge(p): smooth, monotone pieces. */
export function thetaAt(P: ClubSwingParams, p: number): number {
  if (p <= 1) return -P.topDeg * ease(p);
  if (p <= 2) { const t = p - 1; return lerp(-P.topDeg, 0, t * t * (3 - 2 * t) * 0.85 + t * 0.15); }
  const t = clamp01(p - 2); return P.finishDeg * (1 - Math.pow(1 - t, 1.6)) * (t < 1 ? 1 : 1);
}
export function hingeAt(P: ClubSwingParams, p: number): number {
  if (p <= 1) return P.hingeTopDeg * ease(Math.max(0, (p - 0.25) / 0.75));
  if (p <= 2) { const t = p - 1; return P.hingeTopDeg * Math.pow(1 - ease(t / P.releaseAt), P.releasePow); }
  const t = clamp01(p - 2);
  return lerp(0, -P.hingeFinishDeg, ease(t)) - P.releaseDeg * 0;
}
function hubAt(g: SwingGeom, P: ClubSwingParams, p: number): THREE.Vector3 {
  // hub shift builds through the downswing and stays; small shift away in the backswing
  let sx = 0;
  if (p <= 1) sx = -0.3 * IN * ease(p) * Math.sign(P.hubShiftIn || 1) * 0;
  else if (p <= 2) sx = P.hubShiftIn * IN * ease(p - 1);
  else sx = P.hubShiftIn * IN + 1.0 * IN * ease(p - 2);
  const drop = p <= 1 ? 0 : P.hubDropIn * IN * (p <= 2 ? ease(p - 1) : 1);
  return g.Hc0.clone().add(V(sx, -drop, 0));
}

export function swingStateAt(a: AddressFrame, club: SwingClub, p: number, weightAddress = 50): SwingState {
  const P = SWING_PARAMS[club]; const g = swingGeom(a);
  const theta = thetaAt(P, p); const hinge = hingeAt(P, p);
  const Hc = hubAt(g, P, p);
  const q = new THREE.Quaternion().setFromAxisAngle(g.n, theta * DEG);
  const hands = Hc.clone().add(g.hands0.clone().sub(g.Hc0).applyQuaternion(q));
  const qc = new THREE.Quaternion().setFromAxisAngle(g.n, (theta + hinge) * DEG);
  const M = new THREE.Matrix4().makeTranslation(hands.x, hands.y, hands.z)
    .multiply(new THREE.Matrix4().makeRotationFromQuaternion(qc))
    .multiply(new THREE.Matrix4().makeTranslation(-g.hands0.x, -g.hands0.y, -g.hands0.z))
    .multiply(a.clubM);
  const clubhead = V().applyMatrix4(M);
  // body (putter = pure shoulder rock, zero hip turn/head turn; chip = quiet lower body)
  const isPutt = club === 'putter';
  const isChip = club === 'chip';
  const impSh = isPutt ? 0 : isChip ? 4 : -8;
  const impHp = isPutt ? 0 : isChip ? 4 : 25;
  let shT: number, hpT: number;
  if (p <= 1) { const t = ease(p); shT = P.shoulderTop * t; hpT = P.hipTop * t; }
  else if (p <= 2) { const t = p - 1; shT = lerp(P.shoulderTop, impSh, Math.pow(t, 1.3)); hpT = lerp(P.hipTop, impHp, Math.pow(t, 0.8)); }
  else { const t = ease(p - 2); shT = lerp(impSh, P.shoulderFinish, t); hpT = lerp(impHp, P.hipFinish, t); }
  let w: number;
  if (isPutt) w = weightAddress;
  else if (isChip) w = lerp(weightAddress, P.weightFinish, ease(clamp01(p / 2)));
  else if (p <= 1) w = lerp(weightAddress, Math.max(35, weightAddress - 12), ease(p));
  else if (p <= 2) w = lerp(Math.max(35, weightAddress - 12), Math.min(80, weightAddress + 15), ease(p - 1));
  else w = lerp(Math.min(80, weightAddress + 15), P.weightFinish, ease(p - 2));
  const fin = p > 2 ? ease(p - 2) : 0;
  const top = p <= 1 ? ease(p) : p <= 2 ? 1 - ease(p - 1) : 0;
  return {
    p, thetaDeg: theta, hingeDeg: hinge, clubM: M, hands, clubhead,
    shoulderTurnDeg: shT,
    hipTurnDeg: hpT,
    weightLead: w,
    sideBendDeg: isPutt ? 0 : isChip ? 4 * fin : 14 * fin - 4 * top,
    headYawDeg: isPutt ? 0 : (isChip ? 14 : 35) * ease(Math.max(0, (p - 2.25) / 0.75)),
    trailHeelRollDeg: (isPutt || isChip ? 0 : 55) * fin,
    leadHeelLiftDeg: 0,
    leadKneeIn: isPutt || isChip ? 0 : fin,
    hingeDropDeg: 0,
  };
}

/** Sampled clubhead path around impact. Impact = where the clubhead passes the ball (address clubhead x), moving toward the target. */
export function measureStrike(a: AddressFrame, club: SwingClub) {
  const step = 0.001;
  const pts: { p: number; c: THREE.Vector3 }[] = [];
  for (let p = 1.2; p <= 2.8 + 1e-9; p += step) pts.push({ p, c: swingStateAt(a, club, p).clubhead });
  const x0 = V().applyMatrix4(a.clubM).x;
  let bi = -1;
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].c.x >= pts[i - 1].c.x && pts[i - 1].c.x <= x0 && pts[i].c.x >= x0) { bi = i; break; }
  }
  if (bi < 0) { bi = 0; for (let i = 1; i < pts.length; i++) if (Math.abs(pts[i].c.x - x0) < Math.abs(pts[bi].c.x - x0)) bi = i; }
  const A = pts[Math.max(0, bi - 4)].c, B = pts[Math.min(pts.length - 1, bi + 4)].c;
  const aoaDeg = Math.atan2(B.y - A.y, Math.abs(B.x - A.x)) / DEG;
  // low point: lowest clubhead height in the strike window (near the ground, moving toward the target)
  let li = bi; for (let i = 1; i < pts.length; i++) if (pts[i].c.x > pts[i - 1].c.x - 1e-6 && pts[i].c.y < pts[li].c.y) li = i;
  return { aoaDeg, lowPointIn: (pts[li].c.x - x0) / IN, impactP: pts[bi].p, lowP: pts[li].p, impact: pts[bi].c, low: pts[li].c, x0 };
}

/** Time mapping. p from seconds since address start. */
export interface Tempo { backS: number; downS: number; followS: number; }
export function pAtTime(t: number, T: Tempo): number {
  if (t <= 0) return 0;
  if (t < T.backS) return ease(t / T.backS);
  if (t < T.backS + T.downS) { const x = (t - T.backS) / T.downS; return 1 + x; }
  const x = clamp01((t - T.backS - T.downS) / T.followS); return 2 + ease(x);
}
export function timeAtP(p: number, T: Tempo): number {
  if (p <= 0) return 0;
  if (p <= 1) { // invert ease approximately by bisection
    let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (ease(m) < p) lo = m; else hi = m; } return lo * T.backS;
  }
  if (p <= 2) return T.backS + (p - 1) * T.downS;
  const q = clamp01(p - 2); let lo = 0, hi = 1; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (ease(m) < q) lo = m; else hi = m; }
  return T.backS + T.downS + lo * T.followS;
}
export const totalS = (T: Tempo) => T.backS + T.downS + T.followS;
