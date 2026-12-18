/**
 * Shared Three.js / WebGL2 Studio: renderer, cyclorama, three-point lights, contact shadows,
 * spring-damped camera rig with orbit + reset, the rigged golfer, the 6 club models, the ball/tee,
 * to-scale overhead setup guides and a screen-space label collision solver.
 *
 * Geometry and labels are both computed from src/content/setups.ts via layoutFor().
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Golfer, type HandGrip, type PoseInput } from './golfer';
import { buildClub, makeClubMaterials, type ClubBuild, type ClubMaterials } from './clubs';
import { makeLights, makeMat, makeFloor, makeBall, makeTee, ContactShadows } from './environment';
import { IN, BALL_R, DEG } from './units';
import { type Setup, type Hand, ballFromCenterIn, HEEL_HALF_IN, SHOE_LEN_IN } from '../content/setups';
import { swingGeom, swingStateAt, measureStrike, STRIKE_SPEC, type SwingClub, type SwingState } from '../lib/swing-kinematics';
import { simulateShot, physicsClub, type ShotResult } from '../lib/dplane';

export type ViewId = 'setup' | 'face' | 'dtl';
export interface LabelSpec { id: string; text: string; tone?: 'gold' | 'ideal' | 'plain' | 'weight'; anchor: THREE.Vector3; views: ViewId[]; }
export interface Derived {
  teeIn: number; handsAheadIn: number; eyeOverBallIn: number; headBehindBallIn: number; ballFromToesIn: number; stanceIn: number; ballFromLeadHeelIn: number;
  /** Coach Marcus M1 metrics, measured from the posed bones (address). */
  neckFlexDeg: number; kneeFlexDeg: number; shinInclineDeg: number; shoulderLineTiltDeg: number; trailElbowFlexDeg: number;
  leadElbowFlexDeg: number; putterForearmShaftDeg: number; headBehindCenterIn: number; hipBehindAnkleIn: number;
  /** Hands ahead of the shaft axis' ground point (or the face contact point), inches. */
  handsAheadOfShaftIn: number; shaftGroundX: number;
}

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

/** Coach Marcus P0-2: hip joint ~2.5–3 in behind the ankle (over the heel). */
export const HIP_BEHIND_ANKLE_IN = 0.72;
/** Added to the table's knee flex so the posed knees read 20–25° with shins inclined 10–15°. */
export const KNEE_FLEX_ADD_DEG = 4.6;
/** Coach Marcus P0-3: shoulder-line tilt at address, trail side lower (degrees). */
export const SHOULDER_TILT: Record<string, number> = { driver: 16, wood: 13, '4h': 13, iron7: 11, wedge: 9, chip: 6, putter: 4 };
export function shoulderTiltFor(s: Setup, _wood?: string) { return SHOULDER_TILT[s.id] ?? 10; }
const angleDeg = (a: THREE.Vector3, b: THREE.Vector3) => Math.acos(Math.min(1, Math.max(-1, a.clone().normalize().dot(b.clone().normalize())))) / DEG;


/** Numeric setup parameters that morph between clubs. */
interface Params {
  stance: number; ballC: number; dist: number; weight: number; tilt: number; lean: number; hinge: number; knee: number;
  flareL: number; flareR: number; footBack: number; choke: number; heelUp: number;
}
const paramsOf = (s: Setup): Params => ({
  stance: s.stanceIn, ballC: ballFromCenterIn(s), dist: s.ballFromToesIn, weight: s.weightLead.demo, tilt: s.spineTiltDeg.demo,
  lean: s.shaftLeanDeg.demo, hinge: s.hipHingeDeg, knee: s.kneeFlexDeg, flareL: s.leadFlareDeg, flareR: s.trailFlareDeg,
  footBack: s.leadFootBackIn, choke: s.chokeDownIn, heelUp: s.clubHeelUpDeg,
});
const lerpParams = (a: Params, b: Params, t: number): Params => {
  const o = {} as Params; (Object.keys(a) as (keyof Params)[]).forEach((k) => { o[k] = a[k] + (b[k] - a[k]) * t; }); return o;
};

/** Critically damped spring for a vector (≈450 ms settle). */
class SpringV3 {
  v = V(); x = V(); target = V();
  constructor(public omega = 14) {}
  set(p: THREE.Vector3) { this.x.copy(p); this.target.copy(p); this.v.set(0, 0, 0); }
  step(dt: number) {
    const w = this.omega; const d = this.x.clone().sub(this.target);
    const a = d.multiplyScalar(-w * w).sub(this.v.clone().multiplyScalar(2 * w));
    this.v.add(a.multiplyScalar(dt)); this.x.add(this.v.clone().multiplyScalar(dt));
    return this.x.distanceTo(this.target) > 1e-4 || this.v.length() > 1e-4;
  }
}

function garmentMaterial(): THREE.MeshPhysicalMaterial {
  const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.85, metalness: 0, sheen: 0.35, sheenRoughness: 0.8, sheenColor: new THREE.Color(0x9a9a92) });
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 color;\nvarying vec4 vGarment;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGarment = color * 2.0 - 1.0;');
    s.fragmentShader = 'varying vec4 vGarment;\n' + s.fragmentShader
      .replace('#include <color_fragment>', [
        '#include <color_fragment>',
        'vec4 gf = vGarment; vec4 fw = max(fwidth(gf), vec4(1e-3));',
        'vec4 gm = smoothstep(-fw, fw, gf);',
        'vec3 cSkin = vec3(0.2270, 0.2016, 0.1714);',  // #837C73 sculpted matte clay/stone (linear), J2
        'vec3 cPolo = vec3(0.815, 0.776, 0.701);',     // #E9E4DA
        'vec3 cTrou = vec3(0.680, 0.637, 0.552);',     // #D8D1C3
        'vec3 cBelt = vec3(0.025, 0.027, 0.028);',
        'vec3 cGlove = vec3(0.896, 0.871, 0.807);',
        'vec3 cc = cSkin; cc = mix(cc, cTrou, gm.y); cc = mix(cc, cPolo, gm.x); cc = mix(cc, cBelt, gm.z); cc = mix(cc, cGlove, gm.w);',
        'diffuseColor.rgb = cc;',
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.84, 0.93, max(gm.x, gm.y)); roughnessFactor = mix(roughnessFactor, 0.5, gm.z); roughnessFactor = mix(roughnessFactor, 0.62, gm.w);');
  };
  m.customProgramCacheKey = () => 'bt-garment-v2-clay';
  return m;
}

export interface StudioOptions { canvas: HTMLCanvasElement; labelLayer: HTMLElement; leaderSvg: SVGSVGElement; modelUrl: string; reducedMotion: boolean; mobile: boolean; insetHost?: HTMLElement; }


function convexHull(pts: { x: number; y: number }[]) {
  const p = pts.slice().sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: typeof p = []; for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  const upper: typeof p = []; for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  lower.pop(); upper.pop(); return lower.concat(upper);
}
function hullBounds(h: { x: number; y: number }[]) {
  if (!h.length) return { left: 0, right: 0, top: 0, bottom: 0 };
  return { left: Math.min(...h.map((p) => p.x)), right: Math.max(...h.map((p) => p.x)), top: Math.min(...h.map((p) => p.y)), bottom: Math.max(...h.map((p) => p.y)) };
}
function pointInHull(p: { x: number; y: number }, h: { x: number; y: number }[]) {
  let inside = false;
  for (let i = 0, j = h.length - 1; i < h.length; j = i++) {
    const a = h[i], b = h[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
function segInt(a: { x: number; y: number }, b: { x: number; y: number }, c: { x: number; y: number }, d: { x: number; y: number }) {
  const cr = (p: { x: number; y: number }, q: { x: number; y: number }, r: { x: number; y: number }) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}
function rectIntersectsHull(r: DOMRect, h: { x: number; y: number }[], pad = 0) {
  if (h.length < 3) return false;
  const L = r.left - pad, R = r.right + pad, T = r.top - pad, B = r.bottom + pad;
  const corners = [{ x: L, y: T }, { x: R, y: T }, { x: R, y: B }, { x: L, y: B }];
  if (corners.some((c) => pointInHull(c, h))) return true;
  if (h.some((p) => p.x >= L && p.x <= R && p.y >= T && p.y <= B)) return true;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    for (let k = 0; k < 4; k++) if (segInt(a, b, corners[k], corners[(k + 1) % 4])) return true;
  }
  return false;
}
/** First intersection of segment p->q with the hull boundary, nearest to p. */
function rayHullExit(p: { x: number; y: number }, q: { x: number; y: number }, h: { x: number; y: number }[]) {
  let best: { x: number; y: number } | null = null; let bestT = Infinity;
  const dx = q.x - p.x, dy = q.y - p.y;
  for (let i = 0; i < h.length; i++) {
    const a = h[i], b = h[(i + 1) % h.length];
    const ex = b.x - a.x, ey = b.y - a.y;
    const den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - p.x) * ey - (a.y - p.y) * ex) / den;
    const u = ((a.x - p.x) * dy - (a.y - p.y) * dx) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1 && t < bestT) { bestT = t; best = { x: p.x + dx * t, y: p.y + dy * t }; }
  }
  return best;
}

export class Studio {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly world = new THREE.Group();
  readonly camera: THREE.PerspectiveCamera;
  readonly insetCam: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  golfer?: Golfer;
  private clubMats: ClubMaterials;
  private club?: ClubBuild;
  private clubPivot = new THREE.Group();
  private ball: THREE.Mesh; private tee: ReturnType<typeof makeTee>; private mat: ReturnType<typeof makeMat>;
  private floor: THREE.Mesh; private shadows: ContactShadows;
  private overlays = new THREE.Group(); private insetMarks = new THREE.Group();
  private swingAids = new THREE.Group();
  private turfFX = new THREE.Group();
  private ballTrail?: THREE.Line;
  private swingP: number | null = null;
  private swingAidsOn = true;
  private strikeZoneCam = false;
  private cachedStrike?: ReturnType<typeof measureStrike> & { club: SwingClub; shot: ShotResult };
  private lastSwingState?: SwingState;
  private lights: ReturnType<typeof makeLights>;
  private setup?: Setup; private hand: Hand = 'rh'; view: ViewId = 'face';
  addressPose?: PoseInput; addressClubM?: THREE.Matrix4; addressBall = V();
  private addrShoulders?: [THREE.Vector3, THREE.Vector3]; private addrClubM?: THREE.Matrix4; private addrBallX = 0;
  woodVariant = '5w';
  private pFrom?: Params; private pTo?: Params; private pNow?: Params; private morphT = 1;
  private camPos = new SpringV3(); private camTgt = new SpringV3();
  private animating = false; private needsRender = true; private needsShadow = true;
  private offPreset = false; private applyingPreset = false;
  private labels: LabelSpec[] = []; private labelEls = new Map<string, HTMLElement>();
  private lastFrame = performance.now();
  private raf = 0; private ro?: ResizeObserver;
  derived: Derived = { teeIn: 0, handsAheadIn: 0, eyeOverBallIn: 0, headBehindBallIn: 0, ballFromToesIn: 0, stanceIn: 0, ballFromLeadHeelIn: 0,
    neckFlexDeg: 0, kneeFlexDeg: 0, shinInclineDeg: 0, shoulderLineTiltDeg: 0, trailElbowFlexDeg: 0, leadElbowFlexDeg: 0, putterForearmShaftDeg: 0,
    headBehindCenterIn: 0, hipBehindAnkleIn: 0, handsAheadOfShaftIn: 0, shaftGroundX: 0 };
  /** HUD regions (CSS px, relative to the stage) the model must stay clear of. */
  hudRects: DOMRect[] = [];
  onOffPreset?: (off: boolean) => void;
  onLayout?: () => void;
  private lastModelRect = new DOMRect();
  private lastLabelRects: { id: string; r: DOMRect; hidden: boolean }[] = [];

  constructor(private opt: StudioOptions) {
    const r = new THREE.WebGLRenderer({ canvas: opt.canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    r.setClearColor(0x000000, 0);
    this.renderer = r;
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.32;
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.05, 60);
    this.insetCam = new THREE.PerspectiveCamera(22, 1, 0.05, 30);
    this.insetCam.layers.enable(2);
    this.scene.add(this.world);
    this.lights = makeLights(this.scene, opt.mobile);
    this.floor = makeFloor(); this.scene.add(this.floor);
    this.mat = makeMat(); this.world.add(this.mat.group);
    this.shadows = new ContactShadows(2.2, opt.mobile ? 384 : 512, 0.8, 2.4, 0.9);
    this.shadows.attachTo(this.scene, V(0, 0, -0.2));
    this.ball = makeBall(); this.world.add(this.ball);
    this.tee = makeTee(); this.world.add(this.tee.group);
    this.clubMats = makeClubMaterials();
    this.world.add(this.clubPivot);
    this.world.add(this.overlays);
    this.world.add(this.insetMarks);
    this.swingAids.visible = false;
    this.world.add(this.swingAids);
    this.turfFX.visible = false;
    this.world.add(this.turfFX);
    this.insetMarks.traverse((o) => o.layers.set(2));
    this.controls = new OrbitControls(this.camera, opt.canvas);
    this.controls.enablePan = false; this.controls.enableDamping = !opt.reducedMotion; this.controls.dampingFactor = 0.12;
    this.controls.rotateSpeed = 0.7; this.controls.zoomSpeed = 0.8;
    this.controls.minPolarAngle = 0.02; this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('start', () => { this.applyingPreset = false; this.animating = false; });
    this.controls.addEventListener('change', () => {
      if (!this.applyingPreset && !this.animating) this.setOff(true);
      this.needsRender = true;
    });
    this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(opt.canvas.parentElement!);
    this.resize();
  }

  async load() {
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(this.opt.modelUrl);
    const body = garmentMaterial();
    const mats: Record<string, THREE.Material> = {
      clay_skin: body,
      shoe_upper: new THREE.MeshPhysicalMaterial({ color: 0xf1efea, roughness: 0.45, clearcoat: 0.35, clearcoatRoughness: 0.4 }),
      shoe_sole: new THREE.MeshStandardMaterial({ color: 0x34373a, roughness: 0.8 }),
      shoe_lace: new THREE.MeshStandardMaterial({ color: 0xe3dfd5, roughness: 0.9 }),
      clay_eye: new THREE.MeshStandardMaterial({ color: 0x6f695f, roughness: 0.6 }),
    };
    gltf.scene.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isMesh) {
        const nm = (m.material as THREE.Material).name;
        if (mats[nm]) { mats[nm].name = nm; m.material = mats[nm]; }
        m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false;
      }
    });
    this.golfer = new Golfer(gltf, body);
    const seen = new Set<THREE.Material>();
    for (const m of this.golfer.meshes) { const mm = m.material as THREE.Material; if (!/^shoe_/.test(mm.name) && !seen.has(mm)) { seen.add(mm); this.xrayMats.push(mm); } }
    this.world.add(gltf.scene);
  }

  private setOff(off: boolean) {
    if (off === this.offPreset) return;
    this.offPreset = off; this.onOffPreset?.(off);
  }

  resize() {
    const host = this.opt.canvas.parentElement!;
    const w = host.clientWidth; const h = host.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.frame(true);
    this.needsRender = true; this.kick();
  }

  setHand(h: Hand) {
    this.hand = h;
    this.world.scale.x = h === 'lh' ? -1 : 1;
    this.world.updateMatrixWorld(true);
    this.needsShadow = true;
    this.frame(this.opt.reducedMotion); this.kick();
  }

  /** S2: previous club's ball position (rig x, m) shown as a faint ghost + arrow after a club switch. */
  ghostBallX: number | null = null; private ghostAge = 0; private ghostT = 0; private ghost: THREE.Group | null = null;
  setSetup(s: Setup, animate = true) {
    const prev = this.setup; this.setup = s;
    if (prev && prev !== s) {
      const px = ballFromCenterIn(prev) * IN; const nx = ballFromCenterIn(s) * IN;
      this.ghostBallX = Math.abs(px - nx) > 0.004 ? px : null; this.ghostT = this.ghostBallX === null ? 0 : 1;
    }
    // Immediately clear stale club-switch strike caches so strikeMetrics() never reads the previous club
    this.addrClubM = undefined;
    this.addrShoulders = undefined;
    this.cachedStrike = undefined;
    const to = paramsOf(s);
    const inSwing = this.swingP !== null;
    if (inSwing || !prev || !animate || this.opt.reducedMotion || !this.pNow) {
      this.pFrom = to; this.pTo = to; this.pNow = to; this.morphT = 1;
    } else {
      this.pFrom = this.pNow; this.pTo = to; this.morphT = 0;
    }
    // swap the club model and surface immediately; the body/ball/feet morph in setup mode
    this.club?.dispose(); if (this.club) this.clubPivot.remove(this.club.group);
    this.club = buildClub(s.model, this.clubMats, s.chokeDownIn);
    this.clubPivot.add(this.club.group);
    this.mat.setSurface(s.surface);
    this.tee.group.visible = s.surface === 'tee';
    // Always capture settled address geometry from this.pTo so strikeMetrics() uses the new club immediately
    this.applyPose(to, true);
    if (this.morphT < 1 && this.pFrom) {
      this.applyPose(this.pFrom, false);
    }
    if (inSwing) { this.buildSwingAids(); this.setSwingProgress(this.swingP); }
    this.frame(inSwing || !animate || this.opt.reducedMotion);
    this.kick();
  }

  /** Overhead: the body turns to a soft translucent ghost so the shoes, ball and floor lines read through it. */
  private xrayMats: THREE.Material[] = [];
  private setXray(on: boolean) {
    for (const m of this.xrayMats) { m.transparent = on; m.opacity = on ? 0.3 : 1; m.depthWrite = !on; m.needsUpdate = true; }
  }
  setView(v: ViewId, instant = false) {
    this.view = v;
    this.overlays.visible = v === 'setup';
    this.setXray(v === 'setup');
    // J2: overhead directional shadow must never overpower the translucent golfer
    (this.lights.key.shadow as unknown as { intensity: number }).intensity = v === 'setup' ? 0.28 : 1;
    this.lights.key.castShadow = true;
    this.frame(instant || this.opt.reducedMotion);
    this.kick();
  }

  resetView() { this.frame(this.opt.reducedMotion); this.kick(); }

  // -------------------------------------------------------------- layout & pose (all numbers from the setup data)
  private applyPose(P: Params, captureAddress = true) {
    const g = this.golfer; const s = this.setup; const club = this.club;
    if (!g || !s || !club) return;
    const stance = P.stance * IN; const heelHalf = HEEL_HALF_IN * IN; const shoe = SHOE_LEN_IN * IN;
    const ballX = P.ballC * IN; const D = P.dist * IN;
    const heelZ = -D - shoe;
    const heelL = V(stance / 2 + heelHalf, 0, heelZ - P.footBack * IN);
    const heelR = V(-(stance / 2 + heelHalf), 0, heelZ);
    // tee / ball
    const teeTop = s.surface === 'tee' ? Math.max(0.005, club.crownHeight - BALL_R) : 0;
    const ballY = teeTop + BALL_R;
    this.ball.position.set(ballX, ballY, 0);
    this.tee.group.position.set(ballX, 0, 0); this.tee.setHeight(Math.max(0.004, teeTop - 0.003));
    // club: face centre just behind the ball, then shaft lean about the face, heel-up about the toe
    this.clubPivot.position.set(ballX - BALL_R - 0.0015, 0, 0);
    const qLean = new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), -P.lean * DEG);
    const qHeel = new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), P.heelUp * DEG);
    this.clubPivot.quaternion.copy(qLean);
    const cg = club.group; cg.position.set(0, 0, 0); cg.quaternion.identity();
    if (P.heelUp) { const t = club.toe; cg.position.copy(t.clone().sub(t.clone().applyQuaternion(qHeel))); cg.quaternion.copy(qHeel); }
    this.clubPivot.updateMatrix(); cg.updateMatrix();
    const clubM = this.clubPivot.matrix.clone().multiply(cg.matrix);
    const toRig = (p: THREE.Vector3) => p.clone().applyMatrix4(clubM);
    const up = club.shaftDir.clone().transformDirection(clubM);
    const butt = toRig(club.shaftBase.clone().add(club.shaftDir.clone().multiplyScalar(club.buttDistance)));
    const putter = s.model.head === 'putter';
    const sLead = ((putter ? 0.8 : 0.6) + (putter ? 1.82 : 1.9) + P.choke) * IN;
    const sTrail = sLead + (putter ? 0.90 : 3.3) * IN;
    const perp = (v: THREE.Vector3) => v.clone().sub(up.clone().multiplyScalar(v.dot(up))).normalize();
    const leadPalm = putter ? perp(V(-1, 0, 0)) : perp(V(-1, -0.55, -0.15));
    const trailPalm = putter ? perp(V(1, 0, 0)) : perp(V(1, 0.15, 0.1));
    const grip = (sdist: number, palm: THREE.Vector3, thumbSide: number): HandGrip => ({
      at: butt.clone().sub(up.clone().multiplyScalar(sdist)), up, palm, curl: putter ? 0.85 : 1,
      thumb: up.clone().negate().add(perp(V(0, 1, 0.4)).multiplyScalar(0.12)).add(palm.clone().multiplyScalar(thumbSide * 0.15)).normalize(),
    });
    // hips: knee flex sets the height; hips sit a little behind the ankles
    const legs = g.legLengths('L');
    const flex = (P.knee + KNEE_FLEX_ADD_DEG) * DEG;
    const dHip = Math.sqrt(legs.thigh ** 2 + legs.shin ** 2 + 2 * legs.thigh * legs.shin * Math.cos(flex));
    const ankleY = g.rest['foot.L'].y; const ankleZ = (heelL.z + heelR.z) / 2 + (g.rest['foot.L'].z - g.heelRest.L.z);
    const hipZ = ankleZ - HIP_BEHIND_ANKLE_IN * IN; // tuned below
    const hipHalf = Math.abs(g.rest['upperleg01.L'].x);
    const dx = (stance / 2 + heelHalf) - hipHalf; const dz = hipZ - ankleZ;
    const hipY = ankleY + Math.sqrt(Math.max(0.1, dHip * dHip - dx * dx - dz * dz));
    const pose: PoseInput = {
      hip: V(0, hipY, hipZ), hingeDeg: P.hinge, tiltDeg: P.tilt, pelvisShift: ((P.weight - 50) / 100) * 0.22 + (putter ? 0.012 : 0),
      heelLead: { pos: heelL, yawDeg: P.flareL, lift: 0 }, heelTrail: { pos: heelR, yawDeg: -P.flareR, lift: 0 },
      leadGrip: grip(sLead, leadPalm, 1), trailGrip: grip(sTrail, trailPalm, -1), look: this.ball.position.clone(),
      shoulderTiltDeg: shoulderTiltFor(s, this.woodVariant), putterArms: putter,
    };
    g.pose(pose, putter ? 'putter' : 'full');
    if (captureAddress) {
      this.addressPose = pose;
      this.addressClubM = clubM.clone();
      this.addrShoulders = [g.head('upperarm01.L').clone(), g.head('upperarm01.R').clone()];
      this.addrClubM = clubM.clone();
      this.addrBallX = this.ball.position.x;
      this.addressBall = this.ball.position.clone();
    }
    // derived numbers (shown in the UI, asserted in QA)
    const eyes = g.eyes(); const headTop = g.tail('head');
    this.derived = {
      teeIn: teeTop / IN,
      handsAheadIn: (grip(sLead, leadPalm, 1).at.x - ballX) / IN,
      eyeOverBallIn: eyes.z / IN,
      headBehindBallIn: (ballX - headTop.x) / IN,
      ballFromToesIn: D / IN,
      stanceIn: P.stance,
      ballFromLeadHeelIn: (ballX - stance / 2) / IN,
      ...this.measurePosture(g, clubM, club, pose, ballX),
    };
    this.buildOverlays(P, heelL, heelR, D, ballX);
    this.buildInsetMarks(toRig(club.shaftBase), butt);
    this.needsShadow = true; this.needsRender = true;
    this.onLayout?.();
  }


  /** Posture metrics from the posed skeleton (rig space), for the coach's QA assertions. */
  private measurePosture(g: Golfer, clubM: THREE.Matrix4, club: ClubBuild, pose: PoseInput, _ballX: number) {
    const P = (b: string) => g.head(b).clone();
    // knees
    let knee = 0; let shin = 0; let hipBack = 0;
    for (const s of ['L', 'R'] as const) {
      const hip = P('upperleg01.' + s); const kn = P('lowerleg01.' + s); const an = P('foot.' + s);
      knee += 180 - angleDeg(hip.clone().sub(kn), an.clone().sub(kn));
      const sh = kn.clone().sub(an);
      shin += Math.atan2(sh.z, sh.y) / DEG;
      hipBack += (an.z - P('root').z) / IN;
    }
    knee /= 2; shin /= 2; hipBack /= 2;
    // shoulders: shoulder joints
    const sl = P('upperarm01.L'); const sr = P('upperarm01.R');
    const shoulderTilt = Math.atan2(sl.y - sr.y, Math.abs(sl.x - sr.x)) / DEG;
    const elbowFlex = (s: 'L' | 'R') => 180 - angleDeg(P('upperarm01.' + s).sub(P('lowerarm01.' + s)), P('wrist.' + s).sub(P('lowerarm01.' + s)));
    // putter: forearm vs shaft in the DTL (y-z) plane
    const up = pose.leadGrip.up.clone();
    let pf = 0;
    for (const s of ['L', 'R'] as const) {
      const f = P('lowerarm01.' + s).sub(P('wrist.' + s));
      const a = Math.atan2(f.z, f.y); const b = Math.atan2(up.z, up.y);
      let diff = Math.abs(a - b) / DEG; if (diff > 180) diff = 360 - diff; pf += diff;
    }
    pf /= 2;
    // head: centre of the head vs stance centre (x = 0)
    const headC = P('head').clone().lerp(g.tail('head'), 0.45);
    // hands vs the shaft axis ground point
    const sb = club.shaftBase.clone().applyMatrix4(clubM);
    const handsX = pose.leadGrip.at.clone().lerp(pose.trailGrip.at, 0.5).x;
    return {
      neckFlexDeg: g.lastNeckFlex,
      kneeFlexDeg: knee, shinInclineDeg: shin, shoulderLineTiltDeg: shoulderTilt,
      trailElbowFlexDeg: elbowFlex('R'), leadElbowFlexDeg: elbowFlex('L'),
      putterForearmShaftDeg: pf,
      headBehindCenterIn: -headC.x / IN,
      hipBehindAnkleIn: hipBack,
      handsAheadOfShaftIn: (handsX - sb.x) / IN,
      shaftGroundX: sb.x,
    };
  }

  // -------------------------------------------------------------- overhead setup guides (to scale, same numbers)
  private ribbon(a: THREE.Vector3, b: THREE.Vector3, w: number, mat: THREE.Material, dash = 0) {
    const g = new THREE.Group();
    const d = b.clone().sub(a); const L = d.length(); const dir = d.clone().normalize();
    const segs: [number, number][] = dash ? Array.from({ length: Math.ceil(L / (dash * 2)) }, (_, i) => [i * dash * 2, Math.min(L, i * dash * 2 + dash)] as [number, number]) : [[0, L]];
    for (const [s0, s1] of segs) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s1 - s0, w), mat);
      m.rotation.x = -Math.PI / 2;
      const mid = a.clone().add(dir.clone().multiplyScalar((s0 + s1) / 2));
      m.position.set(mid.x, 0.0022, mid.z);
      m.rotation.z = Math.atan2(-dir.z, dir.x);
      m.renderOrder = 3;
      g.add(m);
    }
    return g;
  }
  private overlayMats = {
    gold: new THREE.MeshBasicMaterial({ color: 0xc9a227, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }),
    white: new THREE.MeshBasicMaterial({ color: 0xf8f7f4, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false }),
    ideal: new THREE.MeshBasicMaterial({ color: 0x2fbf7f, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false }),
  };
  private buildOverlays(P: Params, heelL: THREE.Vector3, heelR: THREE.Vector3, D: number, ballX: number) {
    const o = this.overlays; const s = this.setup!;
    o.children.slice().forEach((c) => { o.remove(c); c.traverse((m) => { const mm = m as THREE.Mesh; if (mm.isMesh) mm.geometry.dispose(); }); });
    const stance = P.stance * IN;
    const xLeadIn = stance / 2; const toeZ = -D;
    const heelZ = heelL.z;
    // inside-lead-heel line (gold dashed)
    o.add(this.ribbon(V(xLeadIn, 0, heelZ - 0.06), V(xLeadIn, 0, 0.12), 0.006, this.overlayMats.gold, 0.02));
    // S2: labelled "middle" tick on the ball line at the middle of the stance
    o.add(this.ribbon(V(0, 0, -0.035), V(0, 0, 0.035), 0.005, this.overlayMats.white));
    // centre line between the heels
    o.add(this.ribbon(V(0, 0, heelZ - 0.06), V(0, 0, 0.12), 0.004, this.overlayMats.white, 0.012));
    // toe line
    o.add(this.ribbon(V(-0.5, 0, toeZ), V(0.5, 0, toeZ), 0.004, this.overlayMats.white, 0.012));
    // target line + arrow (emerald)
    o.add(this.ribbon(V(-0.7, 0, 0), V(0.78, 0, 0), 0.006, this.overlayMats.ideal));
    const tri = new THREE.Shape(); tri.moveTo(0, 0.028); tri.lineTo(0.05, 0); tri.lineTo(0, -0.028); tri.lineTo(0, 0.028);
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(tri), this.overlayMats.ideal); arrow.rotation.x = -Math.PI / 2; arrow.position.set(0.78, 0.0022, 0); o.add(arrow);
    // ball distance from the toe line (dimension)
    const bx = ballX;
    o.add(this.ribbon(V(bx, 0, toeZ), V(bx, 0, -BALL_R - 0.004), 0.003, this.overlayMats.white));
    // ball from lead heel (dimension) on the far side of the ball line
    if (Math.abs(bx - xLeadIn) > 0.006) o.add(this.ribbon(V(Math.min(bx, xLeadIn), 0, 0.07), V(Math.max(bx, xLeadIn), 0, 0.07), 0.004, this.overlayMats.gold));
    void heelR; void s;
    if (this.ghost) { this.world.remove(this.ghost); this.ghost = null; }
    if (this.ghostBallX !== null && this.ghostT > 0) {
      const gx = this.ghostBallX; const gg = new THREE.Group(); gg.name = 'ghost-ball';
      const am = new THREE.MeshBasicMaterial({ color: 0xf8f7f4, transparent: true, opacity: 0.45 * this.ghostT, depthWrite: false, toneMapped: false });
      const ring = new THREE.Mesh(new THREE.RingGeometry(BALL_R * 0.86, BALL_R, 40), am);
      ring.rotation.x = -Math.PI / 2; ring.position.set(gx, 0.0025, 0); gg.add(ring);
      const dir = Math.sign(bx - gx) || 1; const x0 = gx + dir * (BALL_R + 0.004); const tip = bx - dir * (BALL_R + 0.006);
      if (Math.abs(tip - x0) > 0.03) {
        const x1 = tip - dir * 0.016;
        gg.add(this.ribbon(V(x0, 0, 0), V(x1, 0, 0), 0.003, am, 0.01));
        const tri2 = new THREE.Shape(); tri2.moveTo(dir * 0.018, 0); tri2.lineTo(0, 0.009); tri2.lineTo(0, -0.009); tri2.lineTo(dir * 0.018, 0);
        const ah = new THREE.Mesh(new THREE.ShapeGeometry(tri2), am); ah.rotation.x = -Math.PI / 2; ah.position.set(x1, 0.0026, 0); gg.add(ah);
      }
      this.world.add(gg); this.ghost = gg;
    }
    this.labelAnchors = {
      middle: V(0, 0, 0.05),
      ball: V(bx, 0, 0.07),
      heel: V(xLeadIn, 0, heelZ - 0.07),
      stance: V(0, 0, heelZ - 0.07),
      dist: V(bx, 0, toeZ / 2),
      wLead: V(heelL.x, 0, heelZ - 0.03),
      wTrail: V(heelR.x, 0, heelZ - 0.03),
      target: V(0.74, 0, 0),
      tee: this.ball.position.clone(),
    };
  }
  /** Address geometry for the swing solver (captured at the last address pose). */
  addressFrame(_wood?: string): import('../lib/swing-kinematics').AddressFrame | null {
    const g = this.golfer; const club = this.club; const s = this.setup; const P = this.addressPose;
    if (!g || !club || !s || !P || !this.addressClubM) return null;
    const putter = s.model.head === 'putter';
    const sLead = ((putter ? 1.2 : 0.6) + 1.9 + s.chokeDownIn) * IN;
    return {
      clubM: (this.addrClubM ?? this.addressClubM).clone(), shaftBase: club.shaftBase.clone(), shaftDir: club.shaftDir.clone(), buttDistance: club.buttDistance,
      handsFromButt: sLead + (putter ? 1.55 : 1.65) * IN,
      shoulderLead: (this.addrShoulders?.[0] ?? g.head('upperarm01.L')).clone(), shoulderTrail: (this.addrShoulders?.[1] ?? g.head('upperarm01.R')).clone(), ballX: this.addrClubM ? this.addrBallX : this.addressBall.x,
    };
  }
  labelAnchors: Record<string, THREE.Vector3> = {};

  /** Face-on inset guides (layer 2 = inset camera only): spine line vs vertical, shaft line vs vertical. */
  private insetLineMats = {
    gold: new THREE.LineBasicMaterial({ color: 0xc9a227, depthTest: false, transparent: true, toneMapped: false }),
    ref: new THREE.LineBasicMaterial({ color: 0xf8f7f4, depthTest: false, transparent: true, opacity: 0.55, toneMapped: false }),
  };
  private buildInsetMarks(head: THREE.Vector3, butt: THREE.Vector3) {
    const g = this.golfer; if (!g) return;
    const o = this.insetMarks;
    o.children.slice().forEach((c) => { o.remove(c); (c as THREE.Line).geometry.dispose(); });
    const seg = (a: THREE.Vector3, b: THREE.Vector3, m: THREE.Material) => {
      const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), m);
      l.renderOrder = 20; l.frustumCulled = false; l.layers.set(2); o.add(l);
    };
    const hip = g.head('upperleg01.L').clone().lerp(g.head('upperleg01.R'), 0.5);
    const neck = g.head('neck01').clone();
    const spineLen = hip.distanceTo(neck);
    seg(hip, neck, this.insetLineMats.gold);
    seg(hip, hip.clone().add(V(0, spineLen * 1.05, 0)), this.insetLineMats.ref);
    const shaftLen = head.distanceTo(butt);
    seg(head, butt, this.insetLineMats.gold);
    seg(head, head.clone().add(V(0, shaftLen * 0.9, 0)), this.insetLineMats.ref);
  }
  private insetRect(): DOMRect | null {
    const h = this.opt.insetHost;
    if (!h || h.hidden || this.view !== 'setup') return null;
    const c = this.opt.canvas.getBoundingClientRect(); const r = h.getBoundingClientRect();
    const cap = h.querySelector('figcaption'); const capH = cap ? cap.getBoundingClientRect().height : 0;
    if (!r.width || !r.height) return null;
    return new DOMRect(r.left - c.left, r.top - c.top, r.width, r.height - capH);
  }
  private renderInset(ir: DOMRect) {
    const r = this.renderer; const H = this.opt.canvas.parentElement!.clientHeight;
    const pts = this.modelPoints(); if (!pts.length) return;
    const box = new THREE.Box3().setFromPoints(pts);
    const center = box.getCenter(V()); const size = box.getSize(V());
    const cam = this.insetCam; cam.aspect = ir.width / ir.height; cam.fov = 22;
    const t = Math.tan((cam.fov * DEG) / 2);
    const dist = Math.max(size.y / 2 / t, size.x / 2 / (t * cam.aspect)) * 1.1 + size.z / 2;
    const dir = this.presetDir('face').dir;
    cam.position.copy(center.clone().add(dir.multiplyScalar(dist))); cam.up.set(0, 1, 0); cam.lookAt(center); cam.updateProjectionMatrix();
    const x = ir.left; const y = H - ir.bottom;
    const prevC = r.getClearColor(new THREE.Color()); const prevA = r.getClearAlpha();
    const ov = this.overlays.visible; this.overlays.visible = false; this.setXray(false);
    r.setScissorTest(true); r.setScissor(x, y, ir.width, ir.height); r.setViewport(x, y, ir.width, ir.height);
    r.setClearColor(0x16201c, 1);
    r.render(this.scene, cam);
    r.setClearColor(prevC, prevA); r.setScissorTest(false);
    r.setViewport(0, 0, r.domElement.width / r.getPixelRatio(), r.domElement.height / r.getPixelRatio());
    this.overlays.visible = ov; this.setXray(this.view === 'setup');
  }

  setLabels(l: LabelSpec[]) {
    this.labels = l;
    const layer = this.opt.labelLayer;
    const keep = new Set(l.map((x) => x.id));
    for (const [id, el] of this.labelEls) if (!keep.has(id)) { el.remove(); this.labelEls.delete(id); }
    for (const spec of l) {
      let el = this.labelEls.get(spec.id);
      if (!el) { el = document.createElement('div'); el.className = 'stage-label'; el.dataset.id = spec.id; layer.appendChild(el); this.labelEls.set(spec.id, el); }
      el.dataset.tone = spec.tone ?? 'plain';
      if (el.textContent !== spec.text) el.textContent = spec.text;
    }
    this.needsRender = true; this.kick();
  }

  // -------------------------------------------------------------- camera presets & auto-framing (model clear of HUD)
  private modelPoints(): THREE.Vector3[] {
    const g = this.golfer; const pts: THREE.Vector3[] = [];
    if (!g || !g.wp['head']) return pts;
    for (const b of ['head', 'upperarm01.L', 'upperarm01.R', 'wrist.L', 'wrist.R', 'foot.L', 'foot.R', 'root', 'lowerleg01.L', 'lowerleg01.R']) pts.push(g.head(b));
    pts.push(g.tail('head').add(V(0, 0.03, 0)));
    for (const s of ['L', 'R'] as const) { const h = g.heelRest[s]; void h; }
    pts.push(this.ball.position.clone());
    if (this.club) { const m = this.clubPivot.matrix.clone().multiply(this.club.group.matrix); pts.push(this.club.toe.clone().applyMatrix4(m)); pts.push(this.club.shaftBase.clone().add(this.club.shaftDir.clone().multiplyScalar(this.club.buttDistance)).applyMatrix4(m)); }
    // feet extents (heels/toes) and body volume margin
    const out: THREE.Vector3[] = [];
    for (const p of pts) out.push(this.world.localToWorld(p.clone()));
    return out;
  }
  private freeRect() {
    const host = this.opt.canvas.parentElement!; const W = host.clientWidth; const H = host.clientHeight;
    let top = 0; let bottom = H;
    for (const r of this.hudRects) {
      if (r.bottom <= H * 0.45) top = Math.max(top, r.bottom);
      else if (r.top >= H * 0.5) bottom = Math.min(bottom, r.top);
    }
    return { W, H, x: 16, y: top + 24, w: W - 32, h: Math.max(80, bottom - top - 72) };
  }
  private presetDir(v: ViewId): { dir: THREE.Vector3; up: THREE.Vector3; fov: number } {
    const sx = this.hand === 'lh' ? -1 : 1;
    if (v === 'setup') return { dir: V(0, 1, -0.0001).normalize(), up: V(0, 0, -1), fov: 16 };
    if (v === 'dtl') return { dir: V(-1 * sx, 0.24, -0.12 * sx * 0 - 0.02).normalize(), up: V(0, 1, 0), fov: 28 };
    return { dir: V(0.02 * sx, 0.16, 1).normalize(), up: V(0, 1, 0), fov: 28 };
  }
  /** Compute the preset camera so the posed model fits the free (HUD-clear) region. */
  private presetCamera(v: ViewId) {
    if (this.strikeZoneCam && this.setup) {
      const sx = this.hand === 'lh' ? -1 : 1;
      const bx = this.addressBall.x * sx;
      const center = V(bx, 0.24, 0);
      const fr = this.freeRect();
      const dir = V(0.02 * sx, 0.14, 1).normalize();
      const fov = 26;
      const dist = 1.65;
      return { pos: center.clone().add(dir.multiplyScalar(dist)), target: center, fov, up: V(0, 1, 0), fr };
    }
    const pts = this.modelPoints();
    const box = new THREE.Box3().setFromPoints(pts.length ? pts : [V(-0.5, 0, -0.8), V(0.5, 1.9, 0.2)]);
    if (v === 'setup') { box.expandByPoint(V(-0.68, 0, 0.18)); box.expandByPoint(V(0.68, 0, -1.36)); box.min.y = 0; }
    box.expandByScalar(0.16);
    const center = box.getCenter(V());
    if (v === 'dtl') center.z = (this.ball.position.z + box.min.z) / 2 - 0.05;
    const { dir, fov } = this.presetDir(v);
    const fr = this.freeRect();
    const cam = this.camera.clone(); cam.clearViewOffset(); cam.fov = fov; cam.aspect = fr.W / fr.H;
    cam.up.copy(this.presetDir(v).up);
    // shift the optical centre to the middle of the free region
    let dist = 4;
    const corners: THREE.Vector3[] = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(V(x, y, z));
    for (let it = 0; it < 10; it++) {
      cam.position.copy(center.clone().add(dir.clone().multiplyScalar(dist))); cam.lookAt(center); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      let sx = 0; let sy = 0;
      for (const c of corners) { const p = c.clone().project(cam); sx = Math.max(sx, Math.abs(p.x)); sy = Math.max(sy, Math.abs(p.y)); }
      const needX = fr.w / fr.W; const needY = fr.h / fr.H;
      const k = Math.max(sx / needX, sy / needY) * (v === 'setup' ? 1.28 : 1.08);
      dist *= 0.35 + 0.65 * k;
    }
    return { pos: center.clone().add(dir.clone().multiplyScalar(dist)), target: center, fov, up: this.presetDir(v).up, fr };
  }
  private framed?: ReturnType<Studio['presetCamera']>;
  frame(instant: boolean) {
    if (!this.golfer) return;
    const pc = this.presetCamera(this.view); this.framed = pc;
    this.camera.fov = pc.fov; this.camera.up.copy(pc.up);
    const fr = pc.fr;
    // optical centre at the centre of the free region
    const offY = (fr.y + fr.h / 2) - fr.H / 2;
    this.camera.setViewOffset(fr.W, fr.H, 0, -offY, fr.W, fr.H);
    this.camera.updateProjectionMatrix();
    if (instant) { this.camPos.set(pc.pos); this.camTgt.set(pc.target); this.placeCam(); }
    else { this.camPos.target.copy(pc.pos); this.camTgt.target.copy(pc.target); this.camPos.x.copy(this.camera.position); this.camTgt.x.copy(this.controls.target); this.animating = true; }
    this.applyingPreset = true; this.setOff(false);
    this.needsRender = true;
  }
  private placeCam() {
    this.applyingPreset = true;
    this.camera.position.copy(this.camPos.x); this.controls.target.copy(this.camTgt.x);
    this.camera.lookAt(this.camTgt.x); this.controls.update();
    this.applyingPreset = false;
  }

  // -------------------------------------------------------------- frame loop (on demand)
  kick() { if (!this.raf) this.raf = requestAnimationFrame((t) => this.tick(t)); }
  private tick(t: number) {
    this.raf = 0;
    const dt = Math.min(0.05, (t - this.lastFrame) / 1000); this.lastFrame = t;
    let busy = false;
    if (this.ghost && this.ghostT > 0 && this.morphT >= 1) {
      this.ghostAge = (this.ghostAge || 0) + dt;
      if (this.ghostAge > 2.4) { this.ghostT = Math.max(0, this.ghostT - dt / 0.8); this.ghost.traverse((m) => { const mm = (m as THREE.Mesh).material as THREE.Material | undefined; if (mm && 'opacity' in mm) { mm.transparent = true; mm.opacity = Math.min(mm.opacity, 0.45 * this.ghostT); } }); this.needsRender = true; }
      if (this.ghostT > 0) busy = true; else { this.world.remove(this.ghost); this.ghost = null; this.ghostAge = 0; }
    }
    if (this.swingP === null && this.morphT < 1 && this.pFrom && this.pTo) {
      this.ghostAge = 0;
      this.morphT = Math.min(1, this.morphT + dt / 0.42);
      const e = 1 - Math.pow(1 - this.morphT, 3);
      this.pNow = lerpParams(this.pFrom, this.pTo, e);
      this.applyPose(this.pNow, this.morphT >= 1);
      if (this.morphT >= 1) { this.cachedStrike = undefined; this.frame(false); }
      busy = true;
    }
    if (this.animating) {
      const a = this.camPos.step(dt); const b = this.camTgt.step(dt);
      this.placeCam();
      this.animating = a || b; busy = true;
    }
    if (!this.animating && this.controls.enableDamping && this.controls.update()) busy = true;
    if (busy) this.needsRender = true;
    if (this.needsRender) this.render();
    if (busy) this.kick();
  }

  private lightRig() {
    // key 45° camera-left, fill camera-right, rim behind: follow the camera azimuth so the look holds in every preset
    const c = this.controls.target; const cp = this.camera.position.clone().sub(c); cp.y = 0; cp.normalize();
    const left = V().crossVectors(V(0, 1, 0), cp).normalize();
    const L = this.lights;
    L.key.position.copy(c).add(cp.clone().multiplyScalar(2.2)).add(left.clone().multiplyScalar(2.4)).add(V(0, 3.6, 0));
    L.key.target.position.copy(V(0, 0.8, -0.35)); L.key.target.updateMatrixWorld();
    L.fill.position.copy(c).add(cp.clone().multiplyScalar(2.5)).sub(left.clone().multiplyScalar(2.5)).add(V(0, 1.4, 0));
    L.rim.position.copy(c).sub(cp.clone().multiplyScalar(3)).add(left.clone().multiplyScalar(0.8)).add(V(0, 2.6, 0));
  }

  render() {
    this.needsRender = false;
    const r = this.renderer;
    this.lightRig();
    if (this.needsShadow) { this.shadows.update(r, this.scene, [this.mat.group, this.floor, this.overlays, this.insetMarks, this.swingAids, this.turfFX]); this.needsShadow = false; }
    const fr = this.framed?.fr;
    r.setScissorTest(false);
    r.setViewport(0, 0, r.domElement.width / r.getPixelRatio(), r.domElement.height / r.getPixelRatio());
    r.render(this.scene, this.camera);
    const ir = this.insetRect();
    if (ir) this.renderInset(ir);
    this.layoutLabels();
    void fr;
  }

  // -------------------------------------------------------------- labels: greedy collision solver + leaders
  private project(p: THREE.Vector3) {
    const host = this.opt.canvas.parentElement!; const W = host.clientWidth; const H = host.clientHeight;
    const v = this.world.localToWorld(p.clone()).project(this.camera);
    return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H, ok: v.z < 1 };
  }
  /** Screen rect around the hands, club and ball (the "do not cover" hull). */
  private protectedRects(): DOMRect[] {
    const g = this.golfer; if (!g || !this.club) return [];
    const m = this.clubPivot.matrix.clone().multiply(this.club.group.matrix);
    const clubPts = [this.club.toe.clone(), V(0, 0.02, 0), this.club.shaftBase.clone().add(this.club.shaftDir.clone().multiplyScalar(this.club.buttDistance * 0.5))].map((p) => p.applyMatrix4(m));
    const handPts = [g.head('wrist.L'), g.head('wrist.R'), g.head('finger3-3.L'), g.head('finger3-3.R')];
    const rects: DOMRect[] = [];
    const rectOf = (pts: THREE.Vector3[], pad: number) => {
      const sp = pts.map((p) => this.project(p));
      const xs = sp.map((p) => p.x); const ys = sp.map((p) => p.y);
      return new DOMRect(Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) - Math.min(...xs) + 2 * pad, Math.max(...ys) - Math.min(...ys) + 2 * pad);
    };
    rects.push(rectOf(handPts, 10));
    rects.push(rectOf([clubPts[0], clubPts[1], this.ball.position.clone()], 8));
    return rects;
  }
  /** Projected bounding box of the whole model (body + club + ball), CSS px relative to the stage. */
  modelRect(): DOMRect {
    const pts = this.modelPoints();
    const host = this.opt.canvas.parentElement!; const W = host.clientWidth; const H = host.clientHeight;
    const sp = pts.map((p) => { const v = p.clone().project(this.camera); return { x: (v.x + 1) / 2 * W, y: (1 - v.y) / 2 * H }; });
    const xs = sp.map((p) => p.x); const ys = sp.map((p) => p.y);
    return new DOMRect(Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  }
  /** Screen-space convex hull of the projected golfer body + club + ball (J1 body-hull check). */
  bodyHull(): { x: number; y: number }[] {
    const g = this.golfer; if (!g || !g.wp['head']) return [];
    const pts: THREE.Vector3[] = [];
    const bones = Object.keys(g.wp).filter((n) => !/^(metacarpal|pelvis)/.test(n));
    for (const n of bones) {
      const h = g.wp[n]; if (!h) continue;
      pts.push(h.clone());
      // pad around each bone to cover the mesh volume
      const rad = /^head/.test(n) ? 0.11 : /finger/.test(n) ? 0.012 : /foot/.test(n) ? 0.05 : /leg/.test(n) ? 0.075 : /arm|wrist/.test(n) ? 0.05 : 0.13;
      for (const d of [V(rad, 0, 0), V(-rad, 0, 0), V(0, rad, 0), V(0, -rad, 0), V(0, 0, rad), V(0, 0, -rad)]) pts.push(h.clone().add(d));
    }
    pts.push(g.tail('head').add(V(0, 0.04, 0)));
    // shoes: heel and toe
    for (const s of ['L', 'R'] as const) {
      const f = g.wp['foot.' + s]; if (!f) continue;
      const q = g.wq['foot.' + s];
      const heel = f.clone().add(g.heelRest[s].clone().sub(g.rest['foot.' + s]).applyQuaternion(q));
      pts.push(heel.clone().add(V(0, 0, 0)));
      pts.push(heel.clone().add(V(0.05, 0, 0)), heel.clone().add(V(-0.05, 0, 0)), heel.clone().add(V(0, 0, -0.03)));
      pts.push(heel.clone().add(V(0, 0.0, 0.29)), heel.clone().add(V(0.05, 0, 0.27)), heel.clone().add(V(-0.05, 0, 0.27)));
    }
    if (this.club) {
      const m = this.clubPivot.matrix.clone().multiply(this.club.group.matrix);
      const c = this.club;
      const butt = c.shaftBase.clone().add(c.shaftDir.clone().multiplyScalar(c.buttDistance));
      for (let k = 0; k <= 8; k++) pts.push(c.shaftBase.clone().lerp(butt, k / 8).applyMatrix4(m));
      pts.push(c.toe.clone().applyMatrix4(m), V(0, 0, 0).applyMatrix4(m), V(0, c.crownHeight, 0).applyMatrix4(m));
      for (const d of [V(0.06, 0, 0), V(-0.06, 0, 0), V(0, 0, 0.06), V(0, 0, -0.06)]) pts.push(d.applyMatrix4(m));
    }
    const bp = this.ball.position;
    for (const d of [V(), V(0.022, 0, 0), V(-0.022, 0, 0), V(0, 0.022, 0), V(0, -0.022, 0), V(0, 0, 0.022), V(0, 0, -0.022)]) pts.push(bp.clone().add(d));
    const sp = pts.map((p) => this.project(p)).filter((p) => p.ok).map((p) => ({ x: p.x, y: p.y }));
    return convexHull(sp);
  }

  /**
   * J1: perimeter-aligned callouts. Labels sit in the left/right gutters (or top/bottom bands in the overhead view)
   * with hairline leaders to their anchors; nothing is placed over the body/club hull.
   */
  private layoutLabels() {
    const host = this.opt.canvas.parentElement!; const W = host.clientWidth; const H = host.clientHeight;
    const svg = this.opt.leaderSvg; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const fr = this.freeRect();
    const report: { id: string; r: DOMRect; hidden: boolean }[] = [];
    this.lastModelRect = this.modelRect();
    const hull = this.bodyHull(); this.lastHull = hull;
    const hb = hullBounds(hull);
    const items: { spec: LabelSpec; el: HTMLElement; a: { x: number; y: number }; w: number; h: number }[] = [];
    for (const spec of this.labels) {
      const el = this.labelEls.get(spec.id); if (!el) continue;
      if (!spec.views.includes(this.view)) { el.dataset.hidden = 'true'; continue; }
      items.push({ spec, el, a: this.project(spec.anchor), w: el.offsetWidth, h: el.offsetHeight });
    }
    const placed: DOMRect[] = [];
    const hud = this.hudRects;
    const overlaps = (r: DOMRect, o: { left: number; top: number; right: number; bottom: number }, pad = 4) =>
      !(r.right + pad < o.left || r.left - pad > o.right || r.bottom + pad < o.top || r.top - pad > o.bottom);
    const rectHitsHull = (r: DOMRect) => rectIntersectsHull(r, hull, 3);
    // vertical limits: below the top HUD, above the bottom HUD (the inset only blocks its own corner)
    let topLim = 8; let botLim = H - 8;
    for (const h of hud) { if (h.bottom <= H * 0.3 && h.width > W * 0.3) topLim = Math.max(topLim, h.bottom + 6); if (h.top >= H * 0.55 && h.width > W * 0.3) botLim = Math.min(botLim, h.top - 6); }
    const ok = (r: DOMRect) => {
      if (r.left < 3 || r.right > W - 3 || r.top < topLim || r.bottom > botLim) return false;
      if (placed.some((o) => overlaps(r, o, 5))) return false;
      if (hud.some((o) => overlaps(r, o, 4))) return false;
      if (rectHitsHull(r)) return false;
      return true;
    };
    const leaders: { a: { x: number; y: number }; r: DOMRect; id: string }[] = [];
    const overhead = this.view === 'setup';
    // split items into sides
    type Item = typeof items[number] & { side: 'L' | 'R' | 'T' | 'B' };
    const sided: Item[] = items.map((it) => {
      let side: Item['side'];
      if (overhead) {
        // overhead: anchor on the target side of the hull -> right gutter (screen), else left; labels below feet -> bottom band
        side = it.a.x >= (hb.left + hb.right) / 2 ? 'R' : 'L';
      } else {
        side = it.a.x >= (hb.left + hb.right) / 2 ? 'R' : 'L';
      }
      if (it.spec.id === 'target') side = this.hand === 'lh' ? 'L' : 'R';
      return { ...it, side };
    });
    const deferred: Item[] = [];
    for (const side of ['L', 'R'] as const) {
      const all = sided.filter((i) => i.side === side);
      // labels wider than their gutter go to the shelf pass below/above the silhouette
      const gutterW = side === 'L' ? hb.left - 6 - 4 : W - 4 - (hb.right + 6);
      const group = all.filter((i) => i.w <= gutterW + 0.5).sort((p, q) => p.a.y - q.a.y);
      deferred.push(...all.filter((i) => i.w > gutterW + 0.5));
      if (!group.length) continue;
      const maxW = Math.max(...group.map((i) => i.w));
      let x0: number;
      if (side === 'L') x0 = Math.max(4, hb.left - 6 - maxW);
      else x0 = Math.min(W - 4 - maxW, hb.right + 6);
      // if the gutter is too narrow, allow labels to sit nearer the edge but still outside the hull if possible
      const ys = group.map((i) => i.a.y - i.h / 2);
      // resolve vertical overlaps in order
      for (let k = 1; k < ys.length; k++) ys[k] = Math.max(ys[k], ys[k - 1] + group[k - 1].h + 6);
      const placedSide: { it: Item; r: DOMRect }[] = [];
      group.forEach((it, k) => {
        const x = side === 'L' ? x0 + (maxW - it.w) : x0;
        let best: DOMRect | null = null;
        const yPref = ys[k];
        const cands: number[] = [yPref];
        for (let d = 6; d <= 220; d += 6) { cands.push(yPref - d, yPref + d); }
        for (const y of cands) {
          const r = new DOMRect(x, y, it.w, it.h);
          if (ok(r)) { best = r; break; }
        }
        if (!best) {
          // try shifting horizontally outward
          for (const dx of [10, 20, -10, 30, -20]) {
            for (const y of cands) {
              const xx = side === 'L' ? Math.max(6, x - dx) : Math.min(W - 6 - it.w, x + dx);
              const r = new DOMRect(xx, y, it.w, it.h);
              if (ok(r)) { best = r; break; }
            }
            if (best) break;
          }
        }
        if (!best) {
          // gutter too narrow (mobile): park the label in the band below or above the silhouette, scanning outward from the anchor
          outer: for (const band of ['below', 'above'] as const) {
            const y0 = band === 'below' ? hb.bottom + 8 : hb.top - 8 - it.h;
            for (let dy = 0; dy <= 260; dy += 6) {
              const y = band === 'below' ? y0 + dy : y0 - dy;
              const xs: number[] = [];
              for (let dx = 0; dx <= W; dx += 8) { xs.push(it.a.x - it.w / 2 + dx, it.a.x - it.w / 2 - dx); }
              for (const x of xs) {
                const r = new DOMRect(Math.round(x), y, it.w, it.h);
                if (ok(r)) { best = r; break outer; }
              }
            }
          }
        }
        if (!best) { it.el.dataset.hidden = 'true'; report.push({ id: it.spec.id, r: new DOMRect(), hidden: true }); return; }
        it.el.dataset.hidden = 'false';
        it.el.style.setProperty('--x', best.left.toFixed(1) + 'px');
        it.el.style.setProperty('--y', best.top.toFixed(1) + 'px');
        placed.push(best); report.push({ id: it.spec.id, r: best, hidden: false });
        leaders.push({ a: it.a, r: best, id: it.spec.id });
        placedSide.push({ it, r: best });
      });
    }
    // shelf pass: labels that don't fit a gutter go below (preferred) or above the silhouette
    const shelfOrder = ['ball', 'ballF', 'dist', 'distB', 'target', 'tee', 'lean', 'eyes', 'tilt'];
    deferred.sort((a, b) => (shelfOrder.indexOf(a.spec.id) + 99) % 99 - (shelfOrder.indexOf(b.spec.id) + 99) % 99);
    for (const it of deferred) {
      let best: DOMRect | null = null;
      outer2: for (const band of ['below', 'above'] as const) {
        const y0 = band === 'below' ? hb.bottom + 8 : hb.top - 8 - it.h;
        for (let dy = 0; dy <= 300; dy += 6) {
          const y = band === 'below' ? y0 + dy : y0 - dy;
          const xs: number[] = [];
          const cx = Math.max(it.w / 2 + 6, Math.min(W - it.w / 2 - 6, it.a.x));
          for (let dx = 0; dx <= W; dx += 6) { xs.push(cx - it.w / 2 + dx, cx - it.w / 2 - dx); }
          for (const x of xs) {
            const r = new DOMRect(Math.round(x), y, it.w, it.h);
            if (ok(r)) { best = r; break outer2; }
          }
        }
      }
      if (!best) {
        // last resort: any free pocket on the stage, nearest to the anchor
        const cands: { r: DOMRect; d: number }[] = [];
        for (let y = topLim; y + it.h <= botLim; y += 6) for (let x = 3; x + it.w <= W - 3; x += 6) {
          const r = new DOMRect(x, y, it.w, it.h);
          if (!ok(r)) continue;
          const dx = Math.max(r.left - it.a.x, 0, it.a.x - r.right); const dy = Math.max(r.top - it.a.y, 0, it.a.y - r.bottom);
          cands.push({ r, d: Math.hypot(dx, dy) });
        }
        cands.sort((a, b) => a.d - b.d);
        if (cands.length) best = cands[0].r;
      }
      if (!best) { it.el.dataset.hidden = 'true'; report.push({ id: it.spec.id, r: new DOMRect(), hidden: true }); continue; }
      it.el.dataset.hidden = 'false';
      it.el.style.setProperty('--x', best.left.toFixed(1) + 'px');
      it.el.style.setProperty('--y', best.top.toFixed(1) + 'px');
      placed.push(best); report.push({ id: it.spec.id, r: best, hidden: false });
      leaders.push({ a: it.a, r: best, id: it.spec.id });
    }
    // leaders: hairlines from the label edge toward the anchor, stopping at the hull edge when the anchor is inside it
    const segs: { x1: number; y1: number; x2: number; y2: number; id: string }[] = [];
    for (const L of leaders) {
      const r = L.r;
      let sx: number; let sy: number;
      if (L.a.x > r.right + 2) { sx = r.right + 2; sy = Math.max(r.top + 4, Math.min(L.a.y, r.bottom - 4)); }
      else if (L.a.x < r.left - 2) { sx = r.left - 2; sy = Math.max(r.top + 4, Math.min(L.a.y, r.bottom - 4)); }
      else { sx = Math.max(r.left + 6, Math.min(L.a.x, r.right - 6)); sy = L.a.y > r.bottom ? r.bottom + 2 : r.top - 2; }
      let ex = L.a.x, ey = L.a.y;
      // shorten the leader so it ends at the silhouette edge if the anchor lies inside the hull
      if (pointInHull({ x: ex, y: ey }, hull)) {
        const hit = rayHullExit({ x: sx, y: sy }, { x: ex, y: ey }, hull);
        if (hit) { ex = hit.x; ey = hit.y; }
      }
      const len = Math.hypot(ex - sx, ey - sy);
      if (len < 6) continue;
      // pull the end back slightly from the anchor dot
      const ux = (ex - sx) / len, uy = (ey - sy) / len;
      segs.push({ x1: sx, y1: sy, x2: ex - ux * 3, y2: ey - uy * 3, id: L.id });
    }
    this.lastLeaders = segs;
    for (const sgm of segs) {
      const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      ln.setAttribute('x1', sgm.x1.toFixed(1)); ln.setAttribute('y1', sgm.y1.toFixed(1)); ln.setAttribute('x2', sgm.x2.toFixed(1)); ln.setAttribute('y2', sgm.y2.toFixed(1));
      ln.setAttribute('class', 'leader'); ln.dataset.id = sgm.id; svg.appendChild(ln);
    }
    this.lastLabelRects = report;
  }
  lastHull: { x: number; y: number }[] = [];
  lastLeaders: { x1: number; y1: number; x2: number; y2: number; id: string }[] = [];

  /** QA hook: HUD, label and model rectangles for the collision checker. */
  qaReport() {
    const fr = this.freeRect();
    const sm = this.strikeMetrics();
    return {
      model: this.lastModelRect, hull: this.bodyHull(), leaders: this.lastLeaders, labels: this.lastLabelRects,
      hud: this.hudRects, protected: this.protectedRects(), free: fr, derived: this.derived, view: this.view, hand: this.hand,
      swing: { p: this.swingP, aids: this.swingAidsOn, aoaDeg: sm?.aoaDeg ?? null, lowPointIn: sm?.lowPointIn ?? null, club: this.swingClub(), weightLead: this.lastSwingState?.weightLead ?? null },
    };
  }


  /** Map current Setup + woodVariant to SwingClub. */
  swingClub(): SwingClub {
    const id = this.setup?.id ?? 'iron7';
    if (id === 'wood') return this.woodVariant === '4h' ? '4h' : '5w';
    return id;
  }

  /** Current measured strike metrics (AoA, low point, impactP) for the active club. */
  strikeMetrics() {
    const addr = this.addressFrame();
    if (!addr) return null;
    const sc = this.swingClub();
    if (!this.cachedStrike || this.cachedStrike.club !== sc) {
      const m = measureStrike(addr, sc);
      const dclub = physicsClub(this.setup?.id ?? 'iron7', this.woodVariant === '4h' ? '4h' : '5w');
      const shot = simulateShot({ club: dclub, face: 0, path: 0 }, 'rh');
      this.cachedStrike = { ...m, club: sc, shot };
    }
    return this.cachedStrike;
  }

  setSwingAids(on: boolean) {
    this.swingAidsOn = on;
    this.swingAids.visible = on && this.swingP !== null;
    this.needsRender = true; this.kick();
  }

  setStrikeZone(on: boolean, instant = false) {
    if (this.strikeZoneCam === on) return;
    this.strikeZoneCam = on;
    this.frame(instant || this.opt.reducedMotion);
    this.kick();
  }

  /** Build volumetric swing-plane disc, clubhead arc trail, AoA arrow, low-point tick and divot/brush. */
  private buildSwingAids() {
    const disposeGroup = (grp: THREE.Group) => {
      grp.children.slice().forEach((c) => {
        grp.remove(c);
        c.traverse((m) => {
          const mm = m as THREE.Mesh;
          if (mm.geometry) mm.geometry.dispose();
          const mat = mm.material;
          if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else if (mat) mat.dispose();
        });
      });
    };
    disposeGroup(this.swingAids);
    disposeGroup(this.turfFX);
    const addr = this.addressFrame(); const s = this.setup;
    if (!addr || !s) return;
    const sc = this.swingClub();
    const g = swingGeom(addr);
    const sm = this.strikeMetrics()!;
    const spec = STRIKE_SPEC[sc];

    // 1. Volumetric translucent swing-plane disc (emerald, 15% opacity + edge ring)
    if (sc !== 'putter') {
      const discR = sc === 'chip' ? 0.62 : 1.05;
      const discGeo = new THREE.CircleGeometry(discR, 56);
      const discMat = new THREE.MeshBasicMaterial({ color: 0x1b8a5a, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
      const disc = new THREE.Mesh(discGeo, discMat);
      const qDisc = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), g.n);
      disc.quaternion.copy(qDisc);
      disc.position.copy(g.Hc0.clone().lerp(g.C0, 0.35));
      disc.renderOrder = 2;
      this.swingAids.add(disc);

      const ringGeo = new THREE.RingGeometry(discR - 0.012, discR, 56);
      const ringMat = new THREE.MeshBasicMaterial({ color: 0x2fbf7f, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.quaternion.copy(qDisc); ring.position.copy(disc.position); ring.renderOrder = 3;
      this.swingAids.add(ring);
    }

    // 2. Clubhead arc trail through the strike zone
    const arcPts: THREE.Vector3[] = [];
    const pStart = sc === 'putter' ? 0.3 : 1.35;
    const pEnd = sc === 'putter' ? 2.7 : 2.45;
    for (let i = 0; i <= 44; i++) {
      const p = pStart + (pEnd - pStart) * (i / 44);
      const ch = swingStateAt(addr, sc, p, s.weightLead.demo).clubhead;
      ch.y = Math.max(0.004, ch.y);
      arcPts.push(ch);
    }
    const arcCurve = new THREE.CatmullRomCurve3(arcPts);
    const arcTube = new THREE.Mesh(
      new THREE.TubeGeometry(arcCurve, 48, 0.005, 8, false),
      new THREE.MeshBasicMaterial({ color: 0xc9a227, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })
    );
    arcTube.renderOrder = 5;
    this.swingAids.add(arcTube);

    // 3. Attack-angle arrow at impact
    const imp = sm.impact.clone(); imp.y = Math.max(0.025, imp.y);
    const aoaRad = sm.aoaDeg * DEG;
    const aoaDir = V(Math.cos(aoaRad), Math.sin(aoaRad), 0).normalize();
    const arrowLen = 0.22;
    const tip = imp.clone().add(aoaDir.clone().multiplyScalar(arrowLen));
    const arrColor = sm.aoaDeg >= 0 ? 0x2fbf7f : 0xc9a227;
    const shaftTube = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.LineCurve3(imp, tip), 4, 0.005, 8, false),
      new THREE.MeshBasicMaterial({ color: arrColor, depthWrite: false, toneMapped: false })
    );
    shaftTube.renderOrder = 6;
    this.swingAids.add(shaftTube);
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.016, 0.042, 12),
      new THREE.MeshBasicMaterial({ color: arrColor, depthWrite: false, toneMapped: false })
    );
    cone.position.copy(tip);
    cone.quaternion.setFromUnitVectors(V(0, 1, 0), aoaDir);
    cone.renderOrder = 6;
    this.swingAids.add(cone);

    // 4. Low-point ground tick
    const lpX = sm.low.x;
    const lpTick = new THREE.Mesh(
      new THREE.RingGeometry(0.014, 0.024, 24),
      new THREE.MeshBasicMaterial({ color: 0xc9a227, side: THREE.DoubleSide, depthWrite: false, toneMapped: false })
    );
    lpTick.rotation.x = -Math.PI / 2; lpTick.position.set(lpX, 0.0035, 0); lpTick.renderOrder = 6;
    this.swingAids.add(lpTick);
    const lpLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.006, 0.14),
      new THREE.MeshBasicMaterial({ color: 0xc9a227, transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false })
    );
    lpLine.rotation.x = -Math.PI / 2; lpLine.position.set(lpX, 0.0032, 0); lpLine.renderOrder = 5;
    this.swingAids.add(lpLine);

    // 5. Post-ball divot (irons/wedge) or shallow brush mark (5W/4H/chip), revealed after impact
    if (spec.turf === 'divot' || spec.turf === 'brush') {
      const len = spec.turf === 'divot' ? 0.155 : 0.09;
      const wid = spec.turf === 'divot' ? 0.048 : 0.036;
      const startX = this.addressBall.x + BALL_R * 0.6;
      const divMat = new THREE.MeshStandardMaterial({
        color: spec.turf === 'divot' ? 0x2b2218 : 0x243b2c,
        roughness: 0.96,
        transparent: true,
        opacity: spec.turf === 'divot' ? 0.94 : 0.55,
      });
      const divot = new THREE.Mesh(new THREE.BoxGeometry(len, 0.004, wid), divMat);
      divot.position.set(startX + len / 2, 0.002, 0);
      divot.receiveShadow = true;
      divot.renderOrder = 4;
      this.turfFX.add(divot);
      if (spec.turf === 'divot') {
        const chipMat = new THREE.MeshStandardMaterial({ color: 0x3a4a2b, roughness: 0.9 });
        for (let i = 0; i < 6; i++) {
          const fl = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.005, 0.01), chipMat);
          fl.position.set(startX + len * (0.45 + i * 0.14), 0.02 + (i % 3) * 0.022, ((i % 2) * 2 - 1) * 0.018);
          fl.rotation.set(i * 0.6, i * 0.9, i * 0.4);
          this.turfFX.add(fl);
        }
      }
    }

    // 6. Ball flight/roll trail line (shown after impact)
    const pts = sm.shot.points;
    const scale = sc === 'putter' ? 0.55 : sc === 'chip' ? 0.16 : 0.016;
    const maxDist = sc === 'putter' ? 1.55 : 1.75;
    const trailPts: THREE.Vector3[] = [];
    for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 48))) {
      const pt = pts[i];
      const rx = this.addressBall.x + Math.min(maxDist, pt.z * scale);
      const ry = this.addressBall.y + pt.y * (sc === 'putter' ? 0 : scale * 1.4);
      const rz = pt.x * scale;
      trailPts.push(V(rx, Math.max(BALL_R, ry), rz));
    }
    if (trailPts.length >= 2) {
      const lineGeo = new THREE.BufferGeometry().setFromPoints(trailPts);
      const lineMat = new THREE.LineBasicMaterial({ color: 0x2fbf7f, transparent: true, opacity: 0.85, toneMapped: false });
      this.ballTrail = new THREE.Line(lineGeo, lineMat);
      this.ballTrail.renderOrder = 6;
      this.turfFX.add(this.ballTrail);
    }
  }

  /** Set swing animation progress: null = Setup address mode; 0..3 = Address..Top..Impact..Finish. */
  setSwingProgress(p: number | null) {
    const g = this.golfer; const s = this.setup; const club = this.club;
    if (!g || !s || !club) return;
    this.swingP = p;
    if (p === null) {
      this.swingAids.visible = false;
      this.turfFX.visible = false;
      if (this.pNow) this.applyPose(this.pNow, this.morphT >= 1);
      this.overlays.visible = this.view === 'setup';
      this.needsShadow = true; this.needsRender = true; this.kick();
      return;
    }
    if (this.morphT < 1 && this.pTo) {
      this.morphT = 1;
      this.pNow = this.pTo;
      this.cachedStrike = undefined;
      this.applyPose(this.pTo, true);
    }
    const base = this.addressPose;
    if (!base) return;
    const addr = this.addressFrame();
    if (!addr) return;
    const sc = this.swingClub();
    const sm = this.strikeMetrics()!;
    if (!this.swingAids.children.length) this.buildSwingAids();
    this.swingAids.visible = this.swingAidsOn;
    this.overlays.visible = false;
    this.setXray(false);

    const st = swingStateAt(addr, sc, p, s.weightLead.demo);
    this.lastSwingState = st;

    // Place club from st.clubM (decompose into clubPivot; keep club.group identity)
    const cg = club.group; cg.position.set(0, 0, 0); cg.quaternion.identity();
    const pos = V(); const quat = new THREE.Quaternion(); const scl = V();
    st.clubM.decompose(pos, quat, scl);
    this.clubPivot.position.copy(pos);
    this.clubPivot.quaternion.copy(quat);
    this.clubPivot.updateMatrix(); cg.updateMatrix();

    // Transform grip frames with the club matrix so both hands stay locked on the handle
    const putter = s.model.head === 'putter';
    const up = club.shaftDir.clone().transformDirection(st.clubM).normalize();
    const butt = club.shaftBase.clone().add(club.shaftDir.clone().multiplyScalar(club.buttDistance)).applyMatrix4(st.clubM);
    const sLead = ((putter ? 1.2 : 0.6) + 1.9 + s.chokeDownIn) * IN;
    const sTrail = sLead + (putter ? 3.1 : 3.3) * IN;
    const deltaQ = quat.clone().multiply(new THREE.Quaternion().setFromRotationMatrix(addr.clubM).invert());
    const leadPalm = base.leadGrip.palm.clone().applyQuaternion(deltaQ).normalize();
    const trailPalm = base.trailGrip.palm.clone().applyQuaternion(deltaQ).normalize();
    const leadThumb = base.leadGrip.thumb.clone().applyQuaternion(deltaQ).normalize();
    const trailThumb = base.trailGrip.thumb.clone().applyQuaternion(deltaQ).normalize();
    const mkGrip = (sdist: number, palm: THREE.Vector3, thumb: THREE.Vector3): HandGrip => ({
      at: butt.clone().sub(up.clone().multiplyScalar(sdist)), up, palm, curl: putter ? 0.85 : 1, thumb,
    });

    const pose: PoseInput = {
      ...base,
      pelvisShift: ((st.weightLead - 50) / 100) * 0.26,
      hipTurnDeg: st.hipTurnDeg,
      shoulderTurnDeg: st.shoulderTurnDeg,
      sideBendDeg: st.sideBendDeg,
      headYawDeg: st.headYawDeg,
      trailHeelRollDeg: st.trailHeelRollDeg,
      leadHeelLiftDeg: st.leadHeelLiftDeg,
      leadKneeIn: st.leadKneeIn,
      leadGrip: mkGrip(sLead, leadPalm, leadThumb),
      trailGrip: mkGrip(sTrail, trailPalm, trailThumb),
      putterArms: putter,
    };
    g.pose(pose, putter ? 'putter' : 'full');

    // Ball flight / roll after impact (Driver leaves the tee standing!)
    const post = p - sm.impactP;
    if (post <= 0) {
      this.ball.position.copy(this.addressBall);
      this.turfFX.visible = false;
    } else {
      this.turfFX.visible = true;
      const frac = Math.min(1, post / Math.max(0.15, 3 - sm.impactP));
      const pts = sm.shot.points;
      const idx = Math.min(pts.length - 1, Math.floor(frac * (pts.length - 1)));
      const pt = pts[idx];
      const scale = sc === 'putter' ? 0.55 : sc === 'chip' ? 0.16 : 0.016;
      const maxDist = sc === 'putter' ? 1.55 : 1.75;
      const rx = this.addressBall.x + Math.min(maxDist, pt.z * scale);
      const ry = this.addressBall.y + pt.y * (sc === 'putter' ? 0 : scale * 1.4);
      const rz = pt.x * scale;
      this.ball.position.set(rx, Math.max(BALL_R, ry), rz);
    }

    this.needsShadow = true;
    this.needsRender = true;
    this.kick();
  }

  dispose() { cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.controls.dispose(); this.renderer.dispose(); }
}
