/**
 * Rigged golfer: loads the CC0 MakeHuman-derived skinned GLB (tools/golfer/build_golfer.py) and poses it
 * entirely from code: analytic two-bone IK for legs and arms, explicit pelvis/spine/neck angles and
 * grip frames for the hands (every angle is a testable number from src/content/setups.ts).
 *
 * The GLB's bones all have identity rest rotations (world-aligned rest frames), so a bone's
 * rig-space rotation is simply "rotation away from rest". We keep our own FK bookkeeping in rig
 * space (the Golfer node), which keeps the solver valid under the LH mirror (scale.x = -1 upstream).
 */
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Q = () => new THREE.Quaternion();
const DEG = Math.PI / 180;

/** Rotation taking the orthonormal frame (aDir, aUp) onto (bDir, bUp). */
export function frameQuat(aDir: THREE.Vector3, aUp: THREE.Vector3, bDir: THREE.Vector3, bUp: THREE.Vector3): THREE.Quaternion {
  const basis = (d: THREE.Vector3, u: THREE.Vector3) => {
    const y = d.clone().normalize();
    const x = u.clone().sub(y.clone().multiplyScalar(u.dot(y))).normalize();
    const z = new THREE.Vector3().crossVectors(x, y);
    return new THREE.Matrix4().makeBasis(x, y, z);
  };
  const A = basis(aDir, aUp); const B = basis(bDir, bUp);
  const m = B.multiply(A.transpose());
  return Q().setFromRotationMatrix(m);
}

function twistAbout(q: THREE.Quaternion, axis: THREE.Vector3): THREE.Quaternion {
  const r = V(q.x, q.y, q.z);
  const p = axis.clone().multiplyScalar(r.dot(axis));
  const t = new THREE.Quaternion(p.x, p.y, p.z, q.w);
  if (t.lengthSq() < 1e-12) return Q();
  return t.normalize();
}

export interface HandGrip {
  /** Point on the shaft axis where the grip line's midpoint sits. */
  at: THREE.Vector3;
  /** Unit vector up the shaft (toward the butt). */
  up: THREE.Vector3;
  /** Desired palm normal (roughly perpendicular to the shaft). */
  palm: THREE.Vector3;
  /** Finger curl scale (1 = wrapped on a full-swing grip). */
  curl: number;
  /** Thumb direction (rig space). */
  thumb: THREE.Vector3;
}

export interface PoseInput {
  hip: THREE.Vector3;           // desired hip-joint midpoint
  hingeDeg: number;             // forward hip hinge (spine angle from vertical)
  tiltDeg: number;              // spine tilt away from the target (+ = toward -X, RH trail)
  pelvisShift: number;          // lateral shift of the hip midpoint toward the target, m (weight)
  heelLead: { pos: THREE.Vector3; yawDeg: number; lift: number };  // lead heel centre on the ground
  heelTrail: { pos: THREE.Vector3; yawDeg: number; lift: number };
  leadGrip: HandGrip;
  trailGrip: HandGrip;
  look: THREE.Vector3;          // gaze target (ball)
  // ---- optional swing / setup refinements (address defaults keep M1 behaviour plus the critic fixes)
  /** Desired shoulder-line tilt, degrees, trail side lower (per club). Built from spine tilt + trail clavicle depression. */
  shoulderTiltDeg?: number;
  /** Pelvis turn about the bent spine axis, degrees (+ = open toward the target). */
  hipTurnDeg?: number;
  /** Shoulder (thorax) turn about the bent spine axis, degrees (+ = open toward the target). */
  shoulderTurnDeg?: number;
  /** Lateral bend of the thorax toward the trail side, degrees (finish / top). */
  sideBendDeg?: number;
  /** Head yaw toward the target relative to the thorax, degrees. */
  headYawDeg?: number;
  /** Trail heel rolls up onto the toe (finish), degrees. */
  trailHeelRollDeg?: number;
  /** Lead heel lifts (finish), 0..1 of ~35°. */
  leadHeelLiftDeg?: number;
  /** Lead knee folds inward toward the trail side at the finish, metres. */
  leadKneeIn?: number;
  /** Per-side elbow pole override (rig-space direction from the shoulder toward where the elbow points). */
  elbowPole?: Partial<Record<'L' | 'R', THREE.Vector3>>;
  /** Putter grip: elbows on the shaft line (forearms = shaft, DTL). */
  putterArms?: boolean;
}

type BoneName = string;

export class Golfer {
  readonly object: THREE.Object3D;
  readonly mesh: THREE.SkinnedMesh;
  readonly meshes: THREE.SkinnedMesh[] = [];
  readonly bones: Record<BoneName, THREE.Bone> = {};
  /** Rest heads in rig space. */
  readonly rest: Record<BoneName, THREE.Vector3> = {};
  readonly tailRest: Record<BoneName, THREE.Vector3> = {};
  private parent: Record<BoneName, BoneName | null> = {};
  private order: BoneName[] = [];
  /** Posed rig-space rotation and head position for every bone. */
  readonly wq: Record<BoneName, THREE.Quaternion> = {};
  readonly wp: Record<BoneName, THREE.Vector3> = {};
  private setQ: Record<BoneName, THREE.Quaternion> = {};
  readonly heelRest: Record<'L' | 'R', THREE.Vector3>;
  readonly eyeRest: THREE.Vector3;
  private palmRest: Record<'L' | 'R', THREE.Vector3> = { L: V(), R: V() };
  /** Neck/head flexion relative to the upper thorax at the last pose, degrees. */
  lastNeckFlex = 0;

  constructor(gltf: GLTF, material: THREE.Material) {
    this.object = gltf.scene.getObjectByName('Golfer')!;
    gltf.scene.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) this.meshes.push(o as THREE.SkinnedMesh); });
    if (!this.meshes.length) throw new Error('golfer.glb: no skinned mesh');
    const mesh = this.meshes[0];
    this.mesh = mesh;
    this.mesh.frustumCulled = false;
    const meshMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    void meshMats; void material;
    // rest heads from the inverse bind matrices (IBM = translate(-head), identity rest rotations)
    // GLTFLoader sanitizes node names ("foot.L" -> "footL"); recover the rig's original names.
    const json = gltf.parser.json as { nodes: { name?: string }[] };
    const origName = (o: THREE.Object3D) => {
      const a = gltf.parser.associations.get(o) as { nodes?: number } | undefined;
      const n = a && a.nodes !== undefined ? json.nodes[a.nodes]?.name : undefined;
      return n ?? o.name;
    };
    mesh.skeleton.bones.forEach((b) => { b.name = origName(b); });
    mesh.skeleton.bones.forEach((b, i) => {
      this.bones[b.name] = b;
      this.rest[b.name] = V().setFromMatrixPosition(mesh.skeleton.boneInverses[i].clone().invert());
      this.parent[b.name] = (b.parent && (b.parent as THREE.Bone).isBone) ? b.parent.name : null;
      this.order.push(b.name);
    });
    // tails: first child's head; leaves extend their parent's direction
    for (const n of this.order) {
      const kids = this.order.filter((k) => this.parent[k] === n);
      const pick = kids.find((k) => /^(finger\d-\d|lowerarm01|wrist|lowerleg01|foot|upperarm02|lowerarm02|upperleg02|lowerleg02|neck0\d|head|spine0\d)/.test(k)) ?? kids[0];
      if (pick) this.tailRest[n] = this.rest[pick].clone();
    }
    for (const n of this.order) {
      if (this.tailRest[n]) continue;
      if (n === 'head') { this.tailRest[n] = this.rest[n].clone().add(V(0, 0.2, 0.01)); continue; }
      const p = this.parent[n]!; const d = this.rest[n].clone().sub(this.rest[p]);
      this.tailRest[n] = this.rest[n].clone().add(d.multiplyScalar(0.8));
    }
    // order parents before children
    const depth = (n: string): number => (this.parent[n] ? 1 + depth(this.parent[n]!) : 0);
    this.order.sort((a, b) => depth(a) - depth(b));
    const eyeMesh = this.meshes.find((m) => (m.material as THREE.Material).name === 'clay_eye');
    const ep = eyeMesh?.geometry.getAttribute('position');
    const e = V(); if (ep) { for (let i = 0; i < ep.count; i++) e.add(V(ep.getX(i), ep.getY(i), ep.getZ(i))); e.multiplyScalar(1 / ep.count); }
    this.eyeRest = ep ? e : this.rest['head'].clone().add(V(0, 0.08, 0.09));
    // shoe heel (centre of the heel at ground level): the shoe is lofted from 12 mm behind the rearmost foot vertex
    this.heelRest = { L: this.footHeel('L'), R: this.footHeel('R') };
    for (const s of ['L', 'R'] as const) {
      const w = this.rest['wrist.' + s]; const k2 = this.rest['finger2-1.' + s]; const k5 = this.rest['finger5-1.' + s];
      const n = V().crossVectors(k2.clone().sub(w), k5.clone().sub(w)).normalize();
      const want = s === 'L' ? V(-1, -1, 0) : V(1, -1, 0);
      if (n.dot(want) < 0) n.negate();
      this.palmRest[s] = n;
    }
  }

  private footHeel(s: 'L' | 'R'): THREE.Vector3 {
    // Find the rearmost shoe vertex skinned 100% to the foot bone: read from geometry once.
    const sole = this.meshes.find((m) => (m.material as THREE.Material).name === 'shoe_sole') ?? this.mesh;
    const g = sole.geometry; const pos = g.getAttribute('position'); const ji = g.getAttribute('skinIndex'); const wi = g.getAttribute('skinWeight');
    const bi = sole.skeleton.bones.findIndex((b) => b.name === 'foot.' + s);
    let zmin = Infinity; let x = 0; let n = 0; const ankle = this.rest['foot.' + s];
    for (let i = 0; i < pos.count; i++) {
      if (ji.getX(i) !== bi || wi.getX(i) < 0.999) continue;
      if (pos.getY(i) > 0.03) continue;
      const z = pos.getZ(i);
      if (z < zmin) zmin = z;
      x += pos.getX(i); n++;
    }
    return V(n ? x / n : ankle.x, 0, zmin);
  }

  /** Rig-space positions of a bone's head and tail after posing. */
  head(b: BoneName) { return this.wp[b]; }
  tail(b: BoneName) { return this.wp[b].clone().add(this.tailRest[b].clone().sub(this.rest[b]).applyQuaternion(this.wq[b])); }

  private fk() {
    for (const n of this.order) {
      const p = this.parent[n];
      const pq = p ? this.wq[p] : Q();
      const local = this.setQ[n] ? pq.clone().invert().multiply(this.setQ[n]) : Q();
      this.wq[n] = pq.clone().multiply(local);
      if (p) {
        const off = this.rest[n].clone().sub(this.rest[p]).applyQuaternion(this.wq[p]);
        this.wp[n] = this.wp[p].clone().add(off);
      } else {
        this.wp[n] = this.wp[n] ?? this.rest[n].clone();
      }
    }
  }

  private setWorld(n: BoneName, q: THREE.Quaternion) { this.setQ[n] = q.clone(); }
  private setLocal(n: BoneName, q: THREE.Quaternion) {
    // local rotation relative to the parent's current rig-space rotation (call after fk of the parent)
    const p = this.parent[n]!; this.setQ[n] = this.wq[p].clone().multiply(q);
  }

  private twoBone(a: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3) {
    const d0 = t.clone().sub(a); let d = d0.length();
    d = Math.min(Math.max(d, Math.abs(l1 - l2) + 1e-4), (l1 + l2) * 0.9995);
    const dir = d0.normalize();
    const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
    const sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
    const n = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir))).normalize();
    const mid = a.clone().add(dir.clone().multiplyScalar(l1 * cosA)).add(n.clone().multiplyScalar(l1 * sinA));
    const end = a.clone().add(dir.clone().multiplyScalar(d));
    return { mid, end, n };
  }

  /** Grip-line endpoints in rest space for a hand (pinky end, index end) and the midpoint. */
  gripLineRest(s: 'L' | 'R', style: 'full' | 'putter') {
    const n = this.palmRest[s]; const R = this.rest; const T = this.tailRest;
    const w = R['wrist.' + s];
    const palmOff = 0.0125;
    if (style === 'putter') {
      // lifeline: from the heel of the palm toward the index base, through the palm centre
      const k3 = R['finger3-1.' + s];
      const a = w.clone().lerp(k3, 0.25).add(n.clone().multiplyScalar(palmOff + 0.004));
      const b = R['finger2-1.' + s].clone().lerp(k3, 0.3).add(n.clone().multiplyScalar(palmOff));
      return { pinky: a, index: b, mid: a.clone().lerp(b, 0.5) };
    }
    const pinkyBase = R['finger5-1.' + s].clone().lerp(w, 0.12).add(n.clone().multiplyScalar(palmOff));
    const idxMid = R['finger2-1.' + s].clone().lerp(T['finger2-1.' + s], 0.55).add(n.clone().multiplyScalar(palmOff));
    return { pinky: pinkyBase, index: idxMid, mid: pinkyBase.clone().lerp(idxMid, 0.5) };
  }

  pose(p: PoseInput, gripStyle: 'full' | 'putter' = 'full') {
    const R = this.rest;
    this.setQ = {};
    // ---- pelvis & spine (hip hinge, lateral tilt, and swing turns about the bent spine axis)
    const hinge = p.hingeDeg * DEG; const tilt = p.tiltDeg * DEG;
    const qx = (a: number) => Q().setFromAxisAngle(V(1, 0, 0), a);
    const qz = (a: number) => Q().setFromAxisAngle(V(0, 0, 1), a);
    const pelvisPitch = hinge * 0.82;
    const hipTurn = (p.hipTurnDeg ?? 0) * DEG; const shTurn = (p.shoulderTurnDeg ?? 0) * DEG;
    const sideBend = (p.sideBendDeg ?? 0) * DEG;
    // turn about the body's own long axis (after the hinge), + = open (chest turns toward the target)
    const turn = (a: number) => Q().setFromAxisAngle(V(0, 1, 0), a);
    const qRoot = qz(tilt * 0.15).multiply(qx(pelvisPitch)).multiply(turn(hipTurn));
    this.setWorld('root', qRoot);
    const hipRest = R['upperleg01.L'].clone().add(R['upperleg01.R']).multiplyScalar(0.5);
    const hipTarget = p.hip.clone().add(V(p.pelvisShift, 0, 0));
    this.wp['root'] = hipTarget.clone().sub(hipRest.clone().sub(R['root']).applyQuaternion(qRoot));
    const spine = ['spine05', 'spine04', 'spine03', 'spine02', 'spine01'];
    spine.forEach((b, i) => {
      const k = (i + 1) / spine.length;
      const t = hipTurn + (shTurn - hipTurn) * Math.min(1, k * 1.15);
      this.setWorld(b, qz(tilt * (0.25 + 0.75 * k) - sideBend * k).multiply(qx(pelvisPitch + (hinge - pelvisPitch) * Math.min(1, k * 1.6))).multiply(turn(t)));
    });
    this.fk();
    // ---- neck & head: look down at the ball, but cap neck/head flexion relative to the upper thorax at 15°
    // (Coach Marcus P0-1: brow/eyes/nose visible face-on, fist-sized chin-to-chest gap DTL)
    const qThorax = this.wq['spine01'].clone();
    const thoraxFwd = V(0, 0, 1).applyQuaternion(qThorax);
    const eyeNow = this.wp['head'].clone().add(this.eyeRest.clone().sub(R['head']).applyQuaternion(qThorax));
    const toBall = p.look.clone().sub(eyeNow);
    const below = Math.atan2(-toBall.y, Math.hypot(toBall.x, toBall.z));
    const thoraxPitch = Math.atan2(thoraxFwd.y, Math.hypot(thoraxFwd.x, thoraxFwd.z)) * -1; // how far the thorax leans forward
    void thoraxPitch;
    const extra = Math.min(15 * DEG, Math.max(0, (below - hinge) * 0.35));
    this.lastNeckFlex = extra / DEG;
    const yaw = (p.headYawDeg ?? 0) * DEG;
    const neck = ['neck01', 'neck02', 'neck03', 'head'];
    neck.forEach((b, i) => {
      const k = (i + 1) / neck.length;
      this.setWorld(b, qz(tilt * (1 - 0.35 * k) - sideBend).multiply(qx(hinge + extra * k)).multiply(turn(shTurn + yaw * k)));
    });
    // ---- shoulders: arms hang; trail shoulder lower (per-club shoulder tilt) via trail clavicle depression + protraction
    const wantTilt = p.shoulderTiltDeg;
    const extraDep = wantTilt === undefined ? 0 : Math.max(0, Math.min(30, wantTilt - p.tiltDeg + 2.5)) * DEG * 1.35;
    for (const s of ['L', 'R'] as const) {
      const sg = s === 'L' ? 1 : -1;
      const trail = s === 'R';
      // depression lowers the outer clavicle: rotate about the thorax forward axis (z), sign mirrored per side
      const dep = trail ? extraDep : 0;
      const prot = trail ? extraDep * 0.6 : 0;
      const q = Q().setFromEuler(new THREE.Euler(0.10 - (trail ? 0 : 0), 0, -sg * 0.06));
      const qDep = Q().setFromAxisAngle(V(0, 0, 1), -sg * dep);
      const qProt = Q().setFromAxisAngle(V(0, 1, 0), -sg * prot);
      this.setWorld('clavicle.' + s, this.wq['spine01'].clone().multiply(qProt).multiply(qDep).multiply(q));
    }
    this.fk();
    // ---- hands on the grip, arms by IK
    const grips: Record<'L' | 'R', HandGrip> = { L: p.leadGrip, R: p.trailGrip };
    for (const s of ['L', 'R'] as const) {
      const g = grips[s];
      const line = this.gripLineRest(s, gripStyle);
      const aRest = line.index.clone().sub(line.pinky).normalize();
      const qHand = frameQuat(aRest, this.palmRest[s], g.up.clone().negate(), g.palm);
      const wristT = g.at.clone().add(R['wrist.' + s].clone().sub(line.mid).applyQuaternion(qHand));
      const S = this.wp['upperarm01.' + s];
      const l1 = R['lowerarm01.' + s].distanceTo(R['upperarm01.' + s]);
      const l2 = R['wrist.' + s].distanceTo(R['lowerarm01.' + s]);
      const sg = s === 'L' ? 1 : -1;
      let pole: THREE.Vector3;
      const override = p.elbowPole?.[s];
      if (override) {
        pole = override.clone().normalize();
      } else if (p.putterArms || gripStyle === 'putter') {
        // P0-4: pick the IK pole angle around S->wristT that aligns the forearm with the shaft in DTL (y-z)
        const upAngle = Math.atan2(g.up.z, g.up.y);
        const dirSW = wristT.clone().sub(S).normalize();
        const ref = Math.abs(dirSW.x) < 0.9 ? V(1, 0, 0) : V(0, 1, 0);
        const u1 = V().crossVectors(dirSW, ref).normalize();
        const u2 = V().crossVectors(dirSW, u1).normalize();
        let bestPole = g.at.clone().add(g.up.clone().normalize().multiplyScalar(l2)).sub(S).normalize();
        let bestScore = Infinity;
        for (let k = 0; k < 72; k++) {
          const ang = (k / 72) * Math.PI * 2;
          const cand = u1.clone().multiplyScalar(Math.cos(ang)).add(u2.clone().multiplyScalar(Math.sin(ang)));
          const test = this.twoBone(S, wristT, l1, l2, cand);
          const f = test.mid.clone().sub(test.end);
          let diff = Math.abs(Math.atan2(f.z, f.y) - upAngle);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          // prefer elbows slightly outward (lead +x, trail -x) and behind/above wrist
          const outPen = sg * (test.mid.x - wristT.x) < 0.005 ? 0.03 : 0;
          const score = diff + outPen;
          if (score < bestScore) { bestScore = score; bestPole = cand; }
        }
        pole = bestPole;
      } else if (s === 'R') {
        // P0-3: trail elbow points at the trail front hip pocket -> nearly straight diagonal arm
        const hip = this.wp['upperleg01.R'];
        const pocket = hip.clone().add(V(-0.02, 0.10, 0.10));
        pole = pocket.sub(S).normalize();
      } else {
        const hipSide = this.wp['upperleg01.' + s];
        pole = hipSide.clone().sub(S).normalize().multiplyScalar(0.6).add(V(sg * 0.25, 0, -0.75)).normalize();
      }
      const ik = this.twoBone(S, wristT, l1, l2, pole);
      const restPole = V(0, 0, -1);
      const qU = frameQuat(R['lowerarm01.' + s].clone().sub(R['upperarm01.' + s]), restPole, ik.mid.clone().sub(S), ik.n);
      this.setWorld('upperarm01.' + s, qU);
      const qF = frameQuat(R['wrist.' + s].clone().sub(R['lowerarm01.' + s]), restPole, ik.end.clone().sub(ik.mid), ik.n);
      // split forearm twist between the forearm twist bone and the wrist (no candy-wrapping)
      const foreAxis = ik.end.clone().sub(ik.mid).normalize();
      const rel = qHand.clone().multiply(qF.clone().invert());
      const tw = twistAbout(rel, foreAxis);
      const half = Q().slerp(tw, 0.55);
      this.setWorld('lowerarm01.' + s, qF);
      this.setWorld('lowerarm02.' + s, half.clone().multiply(qF));
      this.setWorld('wrist.' + s, qHand);
    }
    this.fk();
    // ---- fingers wrap the handle
    for (const s of ['L', 'R'] as const) {
      const g = grips[s]; const n = this.palmRest[s];
      // trail index finger curls onto the grip (J2: no stiffly extended index DTL)
      const curls = gripStyle === 'putter' ? [[40, 70, 40], [45, 75, 40], [50, 78, 40], [55, 80, 40]]
        : s === 'R' ? [[70, 90, 60], [66, 90, 52], [72, 92, 54], [78, 92, 54]] : [[52, 82, 46], [62, 88, 50], [70, 90, 52], [78, 92, 54]];
      [2, 3, 4, 5].forEach((f, fi) => {
        const b1 = 'finger' + f + '-1.' + s;
        const dir = this.tailRest[b1].clone().sub(R[b1]).normalize();
        const axis = V().crossVectors(dir, n).normalize();
        const c = curls[fi];
        for (let k = 0; k < 3; k++) {
          const bn = 'finger' + f + '-' + (k + 1) + '.' + s;
          this.setLocal(bn, Q().setFromAxisAngle(axis, c[k] * DEG * g.curl));
          this.fk();
        }
      });
      // thumb: CMC aims the thumb down the shaft, small IP flex
      const t1 = 'finger1-1.' + s;
      const tRest = this.tailRest['finger1-3.' + s].clone().sub(R[t1]).normalize();
      const now = tRest.clone().applyQuaternion(this.wq[t1]);
      const qAim = Q().setFromUnitVectors(now, g.thumb.clone().normalize());
      this.setWorld(t1, qAim.multiply(this.wq[t1]));
      this.fk();
      const taxis = V().crossVectors(tRest, n).normalize();
      this.setLocal('finger1-2.' + s, Q().setFromAxisAngle(taxis, 8 * DEG)); this.fk();
      this.setLocal('finger1-3.' + s, Q().setFromAxisAngle(taxis, 14 * DEG)); this.fk();
    }
    // ---- legs & feet
    const feet: Record<'L' | 'R', PoseInput['heelLead']> = { L: p.heelLead, R: p.heelTrail };
    for (const s of ['L', 'R'] as const) {
      const f = feet[s];
      const roll = (s === 'R' ? (p.trailHeelRollDeg ?? 0) : (p.leadHeelLiftDeg ?? 0)) * DEG;
      const qYaw = Q().setFromAxisAngle(V(0, 1, 0), f.yawDeg * DEG);
      const qFoot = qYaw.clone().multiply(qx(-f.lift - roll));
      let ankleT = f.pos.clone().add(R['foot.' + s].clone().sub(this.heelRest[s]).applyQuaternion(qFoot));
      if (roll) {
        // roll onto the ball of the foot: keep the toe planted where it was, swing the heel up and in
        const flat = f.pos.clone().add(R['foot.' + s].clone().sub(this.heelRest[s]).applyQuaternion(qYaw.clone().multiply(qx(-f.lift))));
        const toeRest = this.heelRest[s].clone().add(V(0, 0.01, 0.25));
        const toeFlat = flat.clone().add(toeRest.clone().sub(R['foot.' + s]).applyQuaternion(qYaw.clone().multiply(qx(-f.lift))));
        const toeNow = ankleT.clone().add(toeRest.clone().sub(R['foot.' + s]).applyQuaternion(qFoot));
        ankleT = ankleT.clone().add(toeFlat.sub(toeNow));
        ankleT.y = Math.max(ankleT.y, flat.y);
      }
      const H = this.wp['upperleg01.' + s];
      const l1 = R['lowerleg01.' + s].distanceTo(R['upperleg01.' + s]);
      const l2 = R['foot.' + s].distanceTo(R['lowerleg01.' + s]);
      const sg = s === 'L' ? 1 : -1;
      const pole = V(-sg * 0.12, 0, 1).applyAxisAngle(V(0, 1, 0), f.yawDeg * DEG * 0.5);
      if (s === 'L' && p.leadKneeIn) pole.x -= p.leadKneeIn * 6;
      const ik = this.twoBone(H, ankleT, l1, l2, pole);
      const restPole = V(0, 0, 1);
      this.setWorld('upperleg01.' + s, frameQuat(R['lowerleg01.' + s].clone().sub(R['upperleg01.' + s]), restPole, ik.mid.clone().sub(H), ik.n));
      this.setWorld('lowerleg01.' + s, frameQuat(R['foot.' + s].clone().sub(R['lowerleg01.' + s]), restPole, ik.end.clone().sub(ik.mid), ik.n));
      this.setWorld('foot.' + s, qFoot);
    }
    this.fk();
    this.apply();
  }

  /** Push rig-space FK into the three.js bones. */
  private apply() {
    for (const n of this.order) {
      const b = this.bones[n]; const p = this.parent[n];
      const pq = p ? this.wq[p] : Q();
      b.quaternion.copy(pq.clone().invert().multiply(this.wq[n]));
      if (!p) b.position.copy(this.wp[n]);
    }
    this.object.updateMatrixWorld(true);
  }

  /** Rig-space eye midpoint after posing. */
  eyes(): THREE.Vector3 {
    return this.wp['head'].clone().add(this.eyeRest.clone().sub(this.rest['head']).applyQuaternion(this.wq['head']));
  }
  /** Rig-space rest skeleton measurements used by the stance solver. */
  legLengths(s: 'L' | 'R') {
    const R = this.rest;
    return { thigh: R['lowerleg01.' + s].distanceTo(R['upperleg01.' + s]), shin: R['foot.' + s].distanceTo(R['lowerleg01.' + s]) };
  }
}
