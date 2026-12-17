/**
 * Beginner's Tee — shared D-Plane ball-flight physics engine (spec FIX-PHYS-01..03, Coach Marcus §5.1).
 * Pure TypeScript, no DOM, no Three.js import. Used by Fix, Grip and Drills.
 *
 * COORDINATE SYSTEM (world, Three.js friendly, metres):
 *   +z = down-range toward the target, +y = up, +x = to the RIGHT of the target line
 *   as seen from behind the golfer looking at the target.
 *
 * ANGLE INPUTS are HANDEDNESS-RELATIVE (the golfer's own frame), degrees:
 *   face / path > 0  = "open / in-to-out" = toward the golfer's TRAIL side
 *   (right for a right-hander, left for a left-hander). face / path < 0 = toward the LEAD side.
 *   A RH slice therefore has positive face-to-path and curves +x; the identical LH swing curves -x.
 *   LH output is the exact lateral mirror of RH: x_LH === -x_RH, every lateral sign flips.
 *
 * LAWS (Coach Marcus §5.1):
 *   startLine = w·face + (1−w)·path   (w = 0.75 irons/wedges/chip, 0.80 fairway/hybrid, 0.85 driver, 0.90 putter)
 *     → sign(startLine) == sign(face) is guaranteed whenever |path| < (w/(1−w))·|face| (3× for irons).
 *   faceToPath = face − path          (curve direction = sign(faceToPath); |faceToPath| < 0.5° → straight)
 *   spinAxisTilt = axisK(club) · faceToPath + gear effect (documented per club below), clamped ±60°
 *   Flight = 3D RK4 integration of gravity + quadratic drag + Magnus lift on the tilted spin axis.
 */

export type Hand = 'rh' | 'lh';
/** Club ids line up with src/content/setups.ts ('wood' there = 'fairway' | 'hybrid' here). */
export type DClub = 'driver' | 'fairway' | 'hybrid' | 'iron7' | 'wedge' | 'chip' | 'putter';
export type Contact = 'pure' | 'fat' | 'thin' | 'topped' | 'shank' | 'sky';
export type Strike = 'center' | 'heel' | 'toe' | 'low' | 'high' | 'crown' | 'hosel';

export interface ClubPhysics {
  id: DClub;
  label: string;
  /** Beginner speed preset: ball speed off a centred strike, m/s. */
  ballSpeed: number;
  /** Dynamic loft at impact for the demo swing, degrees. */
  dynamicLoft: number;
  /** Demo attack angle, degrees (+ = rising). From spec §4.5 / Marcus §4.2. */
  demoAoA: number;
  /** Face weight in the start-line formula. */
  w: number;
  /** Vertical launch = launchFrac·dynamicLoft + (1−launchFrac)·AoA. */
  launchFrac: number;
  /** Backspin rpm per degree of spin loft (dynamicLoft − AoA). */
  rpmPerSpinLoft: number;
  /** Spin-axis tilt degrees per degree of face-to-path. Lower loft → more tilt. */
  axisK: number;
  /** Gear-effect strength for heel/toe strikes (1 = driver). */
  gear: number;
  /** Lateral face twist (deg) for a heel/toe miss-hit. */
  twist: number;
}

/**
 * Documented per-club coefficients (beginner speed presets; carries are tested to stay in plausible bands).
 * axisK: driver 3.4 · fairway 3.1 · hybrid 2.9 · 7-iron 2.6 · wedge 1.8 · chip 1.4 · putter 1 (skid phase only; putts never fly).
 */
export const CLUBS: Record<DClub, ClubPhysics> = {
  driver: { id: 'driver', label: 'Driver', ballSpeed: 56, dynamicLoft: 14, demoAoA: 4, w: 0.85, launchFrac: 0.85, rpmPerSpinLoft: 300, axisK: 3.4, gear: 1, twist: 1.5 },
  fairway: { id: 'fairway', label: '5-Wood', ballSpeed: 49, dynamicLoft: 19, demoAoA: -1, w: 0.8, launchFrac: 0.82, rpmPerSpinLoft: 225, axisK: 3.1, gear: 0.7, twist: 1.3 },
  hybrid: { id: 'hybrid', label: '4-Hybrid', ballSpeed: 47, dynamicLoft: 22, demoAoA: -2, w: 0.8, launchFrac: 0.8, rpmPerSpinLoft: 200, axisK: 2.9, gear: 0.5, twist: 1.2 },
  iron7: { id: 'iron7', label: '7-Iron', ballSpeed: 42.5, dynamicLoft: 24, demoAoA: -4, w: 0.75, launchFrac: 0.78, rpmPerSpinLoft: 232, axisK: 2.6, gear: 0.25, twist: 1.0 },
  wedge: { id: 'wedge', label: 'Wedge', ballSpeed: 34, dynamicLoft: 48, demoAoA: -5, w: 0.75, launchFrac: 0.68, rpmPerSpinLoft: 170, axisK: 1.8, gear: 0.2, twist: 0.8 },
  chip: { id: 'chip', label: 'Chip', ballSpeed: 13, dynamicLoft: 40, demoAoA: -3, w: 0.75, launchFrac: 0.72, rpmPerSpinLoft: 70, axisK: 1.4, gear: 0.1, twist: 0.6 },
  putter: { id: 'putter', label: 'Putter', ballSpeed: 2.24, dynamicLoft: 3, demoAoA: 2, w: 0.9, launchFrac: 1, rpmPerSpinLoft: 0, axisK: 1, gear: 0, twist: 0.5 },
};

export interface ShotInput {
  club: DClub;
  /** Face angle to the target at impact, handedness-relative degrees (+ = open / trail side). */
  face: number;
  /** Club path, handedness-relative degrees (+ = in-to-out / toward trail side). */
  path: number;
  /** Attack angle, degrees (+ = rising). Defaults to the club demo AoA. */
  aoa?: number;
  contact?: Contact;
  strike?: Strike;
  /** Multiplies the club's ball-speed preset (e.g. 0.8 for a softer swing). */
  speedScale?: number;
}

export interface TrajectoryPoint { x: number; y: number; z: number; t: number; phase: 'air' | 'roll'; }

export interface ShotResult {
  hand: Hand;
  input: Required<ShotInput>;
  /** Handedness-relative D-Plane numbers (golfer's own frame, as used in copy). */
  rel: { face: number; path: number; effectiveFace: number; faceToPath: number; startLine: number; spinAxis: number };
  /** World-frame lateral numbers (+ = right of target on screen). LH = −RH. */
  startLineDeg: number;
  spinAxisDeg: number;
  launchDeg: number;
  ballSpeedMps: number;
  backspinRpm: number;
  apexM: number;
  carryM: number;
  rollM: number;
  totalM: number;
  carryYd: number;
  rollYd: number;
  totalYd: number;
  apexYd: number;
  /** Lateral position where the ball lands, metres (world x). */
  landingX: number;
  /** Final resting lateral position, metres (world x). */
  offlineM: number;
  offlineYd: number;
  /** Lateral curve at landing relative to the start line, metres (world x). sign == sign(faceToPath) for RH. */
  curveM: number;
  curveYd: number;
  airtimeS: number;
  points: TrajectoryPoint[];
}

// ---------------------------------------------------------------- constants
export const M_TO_YD = 1.0936133;
const G = 9.81;
const RHO = 1.204; // air density kg/m^3
const MASS = 0.04593; // kg
const RADIUS = 0.021335; // m
const AREA = Math.PI * RADIUS * RADIUS;
const DEG = Math.PI / 180;
const RPM_TO_RAD = (2 * Math.PI) / 60;
const SPIN_DECAY_TAU = 22; // s
const GREEN_DECEL = 0.55; // m/s^2, ~10 on the Stimpmeter

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const sign0 = (v: number, eps = 1e-9) => (v > eps ? 1 : v < -eps ? -1 : 0);
/** Normalises -0 to 0 so mirrored values compare cleanly. */
const z0 = (v: number) => (Object.is(v, -0) ? 0 : v);
const mirror = (v: number, hand: Hand) => z0(hand === 'lh' ? -v : v);

// ---------------------------------------------------------------- D-Plane laws (pure, testable)
/** startLine = w·face + (1−w)·path. */
export function startLine(face: number, path: number, club: DClub): number {
  const w = CLUBS[club].w;
  return w * face + (1 - w) * path;
}
/** Curve driver: face − path. */
export function faceToPath(face: number, path: number): number {
  return face - path;
}
/** Spin-axis tilt in degrees (+ = tilted to curve toward trail side). */
export function spinAxisTilt(face: number, path: number, club: DClub, gearAdd = 0): number {
  return clamp(CLUBS[club].axisK * faceToPath(face, path) + gearAdd, -60, 60);
}
/** Plain classification used by labels and tests. */
export function curveKind(ftp: number): 'straight' | 'fade' | 'draw' {
  return Math.abs(ftp) < 0.5 ? 'straight' : ftp > 0 ? 'fade' : 'draw';
}

interface Mods { speedMul: number; launchAdd: number; launchMul: number; spinMul: number; faceAdd: number; axisAdd: number; deflect: number; launchSet?: number; }
const NO_MODS: Mods = { speedMul: 1, launchAdd: 0, launchMul: 1, spinMul: 1, faceAdd: 0, axisAdd: 0, deflect: 0 };

/** Default strike location implied by a contact type. */
export function defaultStrike(contact: Contact): Strike {
  return contact === 'thin' || contact === 'topped' ? 'low' : contact === 'shank' ? 'hosel' : contact === 'sky' ? 'crown' : 'center';
}

/**
 * Strike-location effects. Gear effect (woods strongest): a toe strike twists the face open (+) but
 * imparts draw spin (axis −); a heel strike twists it closed (−) and imparts fade spin (axis +).
 * Hosel strike (shank): the ball ricochets off the rounded hosel ~42° toward the trail side.
 */
function strikeMods(strike: Strike, c: ClubPhysics): Mods {
  switch (strike) {
    case 'toe': return { ...NO_MODS, speedMul: 0.93, faceAdd: c.twist, axisAdd: -8 * c.gear };
    case 'heel': return { ...NO_MODS, speedMul: 0.93, faceAdd: -c.twist, axisAdd: 8 * c.gear };
    case 'low': return { ...NO_MODS, speedMul: 0.95, launchAdd: -2, spinMul: 1.12 };
    case 'high': return { ...NO_MODS, speedMul: 0.96, launchAdd: 2, spinMul: 0.85 };
    case 'crown': return { ...NO_MODS, speedMul: 0.74, launchAdd: 16, spinMul: 1.6 };
    case 'hosel': return { ...NO_MODS, speedMul: 0.5, spinMul: 0.75, deflect: 42 };
    default: return NO_MODS;
  }
}
/** Low-point / contact effects. */
function contactMods(contact: Contact): Mods {
  switch (contact) {
    case 'fat': return { ...NO_MODS, speedMul: 0.62, launchAdd: 3, spinMul: 0.75 };
    case 'thin': return { ...NO_MODS, speedMul: 0.95, launchMul: 0.5, spinMul: 0.55 };
    case 'topped': return { ...NO_MODS, speedMul: 0.55, spinMul: 0.05, launchSet: 1.5 };
    default: return NO_MODS; // pure, shank and sky are carried by the strike location
  }
}

function withDefaults(i: ShotInput): Required<ShotInput> {
  const contact = i.contact ?? 'pure';
  return {
    club: i.club, face: i.face, path: i.path,
    aoa: i.aoa ?? CLUBS[i.club].demoAoA,
    contact,
    strike: i.strike ?? defaultStrike(contact),
    speedScale: i.speedScale ?? 1,
  };
}

/** Aerodynamic coefficients vs spin ratio S = rω/v (smooth fit, golf-ball range). */
export function aeroCoefficients(S: number): { cd: number; cl: number } {
  const s = clamp(S, 0, 0.6);
  return { cd: 0.2 + 0.28 * s, cl: Math.min(0.32, 0.04 + 0.95 * s) };
}

type V3 = [number, number, number];

/**
 * Simulate one shot. Everything is solved in the RH frame, then mirrored (x → −x) for LH,
 * so LH is the exact lateral mirror of RH by construction.
 */
export function simulateShot(input: ShotInput, hand: Hand = 'rh'): ShotResult {
  const inp = withDefaults(input);
  const c = CLUBS[inp.club];
  const sm = strikeMods(inp.strike, c);
  const cm = contactMods(inp.contact);

  const effFace = inp.face + sm.faceAdd + cm.faceAdd;
  const ftp = faceToPath(effFace, inp.path);
  const start = startLine(effFace, inp.path, inp.club) + sm.deflect + cm.deflect;
  const axis = spinAxisTilt(effFace, inp.path, inp.club, sm.axisAdd + cm.axisAdd);

  const speed = c.ballSpeed * inp.speedScale * sm.speedMul * cm.speedMul;
  let launch = (c.launchFrac * c.dynamicLoft + (1 - c.launchFrac) * inp.aoa) * sm.launchMul * cm.launchMul + sm.launchAdd + cm.launchAdd;
  if (cm.launchSet !== undefined) launch = cm.launchSet;
  const spinRpm = Math.max(0, c.rpmPerSpinLoft * (c.dynamicLoft - inp.aoa) * sm.spinMul * cm.spinMul);

  const points: TrajectoryPoint[] = [];
  let carry = 0, apex = 0, airtime = 0, landX = 0, landZ = 0, roll = 0, finalX = 0, finalZ = 0;

  if (inp.club === 'putter') {
    // Putts never fly: start line from the face (90%), a tiny skid-phase drift from face-to-path, then pure roll.
    const dir = start * DEG;
    const v0 = speed;
    const T = v0 / GREEN_DECEL;
    const dist = (v0 * v0) / (2 * GREEN_DECEL);
    const skidLat = 0.002 * ftp; // metres of skid drift per degree of face-to-path (≈ 3 mm for 1.5°)
    const n = 40;
    for (let k = 0; k <= n; k++) {
      const t = (T * k) / n;
      const s = v0 * t - 0.5 * GREEN_DECEL * t * t;
      const u = s / dist;
      const drift = skidLat * Math.min(1, u / 0.2) ** 2;
      points.push({ x: s * Math.sin(dir) + drift, y: 0, z: s * Math.cos(dir), t, phase: 'roll' });
    }
    const last = points[points.length - 1];
    roll = Math.hypot(last.x, last.z);
    finalX = last.x; finalZ = last.z;
    landX = 0; landZ = 0;
    airtime = 0;
    carry = 0;
  } else {
    const st = start * DEG, la = launch * DEG;
    let p: V3 = [0, 0, 0];
    let v: V3 = [speed * Math.cos(la) * Math.sin(st), speed * Math.sin(la), speed * Math.cos(la) * Math.cos(st)];
    // Spin axis: perpendicular to the launch heading, tilted by 'axis' so lift leans toward +x for axis > 0.
    const right: V3 = [Math.cos(st), 0, -Math.sin(st)];
    const ax = axis * DEG;
    const wHat: V3 = [-Math.cos(ax) * right[0], Math.sin(ax), -Math.cos(ax) * right[2]];
    let omega = spinRpm * RPM_TO_RAD;
    const dt = 0.005;
    let t = 0;
    points.push({ x: 0, y: 0, z: 0, t: 0, phase: 'air' });
    const accel = (vel: V3, om: number): V3 => {
      const sp = Math.hypot(vel[0], vel[1], vel[2]) || 1e-9;
      const { cd, cl } = aeroCoefficients((RADIUS * om) / sp);
      const q = (0.5 * RHO * AREA * sp * sp) / MASS;
      const vh: V3 = [vel[0] / sp, vel[1] / sp, vel[2] / sp];
      // Magnus direction = ŵ × v̂ (normalised)
      let mx = wHat[1] * vh[2] - wHat[2] * vh[1];
      let my = wHat[2] * vh[0] - wHat[0] * vh[2];
      let mz = wHat[0] * vh[1] - wHat[1] * vh[0];
      const mn = Math.hypot(mx, my, mz) || 1;
      mx /= mn; my /= mn; mz /= mn;
      return [-cd * q * vh[0] + cl * q * mx, -cd * q * vh[1] + cl * q * my - G, -cd * q * vh[2] + cl * q * mz];
    };
    let step = 0;
    while (t < 20) {
      // RK4
      const a1 = accel(v, omega);
      const v2: V3 = [v[0] + a1[0] * dt / 2, v[1] + a1[1] * dt / 2, v[2] + a1[2] * dt / 2];
      const a2 = accel(v2, omega);
      const v3: V3 = [v[0] + a2[0] * dt / 2, v[1] + a2[1] * dt / 2, v[2] + a2[2] * dt / 2];
      const a3 = accel(v3, omega);
      const v4: V3 = [v[0] + a3[0] * dt, v[1] + a3[1] * dt, v[2] + a3[2] * dt];
      const a4 = accel(v4, omega);
      const np: V3 = [
        p[0] + (dt / 6) * (v[0] + 2 * v2[0] + 2 * v3[0] + v4[0]),
        p[1] + (dt / 6) * (v[1] + 2 * v2[1] + 2 * v3[1] + v4[1]),
        p[2] + (dt / 6) * (v[2] + 2 * v2[2] + 2 * v3[2] + v4[2]),
      ];
      const nv: V3 = [
        v[0] + (dt / 6) * (a1[0] + 2 * a2[0] + 2 * a3[0] + a4[0]),
        v[1] + (dt / 6) * (a1[1] + 2 * a2[1] + 2 * a3[1] + a4[1]),
        v[2] + (dt / 6) * (a1[2] + 2 * a2[2] + 2 * a3[2] + a4[2]),
      ];
      omega *= Math.exp(-dt / SPIN_DECAY_TAU);
      t += dt; step++;
      if (np[1] < 0 && t > dt) {
        // interpolate the landing point
        const f = p[1] / (p[1] - np[1]);
        p = [p[0] + (np[0] - p[0]) * f, 0, p[2] + (np[2] - p[2]) * f];
        v = nv; t = t - dt + dt * f;
        break;
      }
      p = np; v = nv;
      apex = Math.max(apex, p[1]);
      if (step % 8 === 0) points.push({ x: p[0], y: p[1], z: p[2], t, phase: 'air' });
    }
    points.push({ x: p[0], y: 0, z: p[2], t, phase: 'air' });
    airtime = t;
    landX = p[0]; landZ = p[2];
    carry = Math.hypot(landX, landZ);

    // Bounce + roll: horizontal landing speed, landing angle and remaining backspin set the run-out.
    const vh = Math.hypot(v[0], v[2]);
    const landAngle = Math.atan2(Math.abs(v[1]), vh) / DEG;
    const spinNow = omega / RPM_TO_RAD;
    const spinFactor = clamp(1.2 - spinNow / 8000, 0.05, 1.2);
    roll = Math.min(55, 3.2 * vh * (1 - landAngle / 90) ** 2 * spinFactor);
    const hx = vh > 1e-6 ? v[0] / vh : 0, hz = vh > 1e-6 ? v[2] / vh : 1;
    const rollT = roll > 0 ? (2 * roll) / Math.max(vh * 0.5, 0.5) : 0;
    const n = 12;
    for (let k = 1; k <= n; k++) {
      const u = k / n;
      const s = roll * (1 - (1 - u) ** 2);
      points.push({ x: landX + hx * s, y: 0, z: landZ + hz * s, t: airtime + rollT * u, phase: 'roll' });
    }
    finalX = landX + hx * roll; finalZ = landZ + hz * roll;
  }

  // curve = lateral miss at landing (or rest, for putts) relative to the initial start line
  const refZ = inp.club === 'putter' ? finalZ : landZ;
  const refX = inp.club === 'putter' ? finalX : landX;
  const curve = refX - refZ * Math.tan(start * DEG);
  const total = Math.hypot(finalX, finalZ);

  const out: ShotResult = {
    hand,
    input: inp,
    rel: { face: inp.face, path: inp.path, effectiveFace: effFace, faceToPath: ftp, startLine: start, spinAxis: axis },
    startLineDeg: mirror(start, hand),
    spinAxisDeg: mirror(axis, hand),
    launchDeg: inp.club === 'putter' ? 0 : launch,
    ballSpeedMps: speed,
    backspinRpm: spinRpm,
    apexM: apex,
    carryM: carry,
    rollM: roll,
    totalM: total,
    carryYd: carry * M_TO_YD,
    rollYd: roll * M_TO_YD,
    totalYd: total * M_TO_YD,
    apexYd: apex * M_TO_YD,
    landingX: mirror(landX, hand),
    offlineM: mirror(finalX, hand),
    offlineYd: mirror(finalX * M_TO_YD, hand),
    curveM: mirror(curve, hand),
    curveYd: mirror(curve * M_TO_YD, hand),
    airtimeS: airtime,
    points: hand === 'lh' ? points.map((q) => ({ ...q, x: z0(-q.x) })) : points,
  };
  return out;
}

// ---------------------------------------------------------------- diagram + bands
export interface DPlaneDiagram {
  hand: Hand;
  badge: 'RH' | 'LH';
  /** World-frame degrees for drawing (0 = target line, + = right on screen). */
  targetDeg: 0;
  pathDeg: number;
  faceDeg: number;
  startDeg: number;
  /** Labels shown on the diagram (handedness-relative numbers, as the golfer feels them). */
  faceToTarget: number;
  faceToPath: number;
  faceToTargetLabel: string;
  faceToPathLabel: string;
  curve: 'straight' | 'fade' | 'draw';
}
const fmtDeg = (v: number) => (Math.abs(v) < 0.05 ? '0°' : (v > 0 ? '+' : '−') + Math.abs(Math.round(v * 10) / 10) + '°');
/** Top-view D-Plane diagram geometry (FIX-PHYS-03). */
export function dplaneDiagram(input: ShotInput, hand: Hand = 'rh'): DPlaneDiagram {
  const r = simulateShot(input, hand);
  return {
    hand,
    badge: hand === 'rh' ? 'RH' : 'LH',
    targetDeg: 0,
    pathDeg: mirror(r.rel.path, hand),
    faceDeg: mirror(r.rel.effectiveFace, hand),
    startDeg: r.startLineDeg,
    faceToTarget: r.rel.effectiveFace,
    faceToPath: r.rel.faceToPath,
    faceToTargetLabel: 'Face to target ' + fmtDeg(r.rel.effectiveFace),
    faceToPathLabel: 'Face to path ' + fmtDeg(r.rel.faceToPath),
    curve: curveKind(r.rel.faceToPath),
  };
}

export interface Band { face: [number, number]; path: [number, number]; }
/**
 * FIX-RES-04 "your miss lives in this zone": n flights spread evenly across the fault's face/path range.
 * Face and path are interpolated together so every sample keeps the fault's face-to-path sign.
 */
export function sampleBand(base: ShotInput, band: Band | undefined, hand: Hand = 'rh', n = 5): ShotResult[] {
  if (!band) return [simulateShot(base, hand)];
  const out: ShotResult[] = [];
  for (let k = 0; k < n; k++) {
    const u = n === 1 ? 0.5 : k / (n - 1);
    out.push(simulateShot({ ...base, face: band.face[0] + (band.face[1] - band.face[0]) * u, path: band.path[0] + (band.path[1] - band.path[0]) * u }, hand));
  }
  return out;
}

/** Map src/content/setups.ts club ids onto physics clubs. */
export function physicsClub(id: 'driver' | 'wood' | 'iron7' | 'wedge' | 'chip' | 'putter', woodVariant: '5w' | '4h' = '5w'): DClub {
  return id === 'wood' ? (woodVariant === '4h' ? 'hybrid' : 'fairway') : id;
}
