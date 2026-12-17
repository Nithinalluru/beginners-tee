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

export type ViewId = 'setup' | 'face' | 'dtl';
export interface LabelSpec { id: string; text: string; tone?: 'gold' | 'ideal' | 'plain' | 'weight'; anchor: THREE.Vector3; views: ViewId[]; }
export interface Derived { teeIn: number; handsAheadIn: number; eyeOverBallIn: number; headBehindBallIn: number; ballFromToesIn: number; stanceIn: number; ballFromLeadHeelIn: number }

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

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
        'vec3 cSkin = vec3(0.0648, 0.0723, 0.0823);',  // #4A4D51 (linear)
        'vec3 cPolo = vec3(0.815, 0.776, 0.701);',     // #E9E4DA
        'vec3 cTrou = vec3(0.680, 0.637, 0.552);',     // #D8D1C3
        'vec3 cBelt = vec3(0.025, 0.027, 0.028);',
        'vec3 cGlove = vec3(0.896, 0.871, 0.807);',
        'vec3 cc = cSkin; cc = mix(cc, cTrou, gm.y); cc = mix(cc, cPolo, gm.x); cc = mix(cc, cBelt, gm.z); cc = mix(cc, cGlove, gm.w);',
        'diffuseColor.rgb = cc;',
      ].join('\n'))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(0.84, 0.93, max(gm.x, gm.y)); roughnessFactor = mix(roughnessFactor, 0.5, gm.z); roughnessFactor = mix(roughnessFactor, 0.62, gm.w);');
  };
  m.customProgramCacheKey = () => 'bt-garment-v1';
  return m;
}

export interface StudioOptions { canvas: HTMLCanvasElement; labelLayer: HTMLElement; leaderSvg: SVGSVGElement; modelUrl: string; reducedMotion: boolean; mobile: boolean; insetHost?: HTMLElement; }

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
  private lights: ReturnType<typeof makeLights>;
  private setup?: Setup; private hand: Hand = 'rh'; view: ViewId = 'face';
  private pFrom?: Params; private pTo?: Params; private pNow?: Params; private morphT = 1;
  private camPos = new SpringV3(); private camTgt = new SpringV3();
  private animating = false; private needsRender = true; private needsShadow = true;
  private offPreset = false; private applyingPreset = false;
  private labels: LabelSpec[] = []; private labelEls = new Map<string, HTMLElement>();
  private lastFrame = performance.now();
  private raf = 0; private ro?: ResizeObserver;
  derived: Derived = { teeIn: 0, handsAheadIn: 0, eyeOverBallIn: 0, headBehindBallIn: 0, ballFromToesIn: 0, stanceIn: 0, ballFromLeadHeelIn: 0 };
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
      clay_eye: new THREE.MeshStandardMaterial({ color: 0x5a5d61, roughness: 0.5 }),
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

  setSetup(s: Setup, animate = true) {
    const prev = this.setup; this.setup = s;
    const to = paramsOf(s);
    if (!prev || !animate || this.opt.reducedMotion || !this.pNow) { this.pFrom = to; this.pTo = to; this.pNow = to; this.morphT = 1; }
    else { this.pFrom = this.pNow; this.pTo = to; this.morphT = 0; }
    // swap the club model and surface immediately; the body/ball/feet morph
    this.club?.dispose(); if (this.club) this.clubPivot.remove(this.club.group);
    this.club = buildClub(s.model, this.clubMats, s.chokeDownIn);
    this.clubPivot.add(this.club.group);
    this.mat.setSurface(s.surface);
    this.tee.group.visible = s.surface === 'tee';
    this.applyPose(this.pNow!);
    this.frame(!animate || this.opt.reducedMotion);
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
    this.frame(instant || this.opt.reducedMotion);
    this.kick();
  }

  resetView() { this.frame(this.opt.reducedMotion); this.kick(); }

  // -------------------------------------------------------------- layout & pose (all numbers from the setup data)
  private applyPose(P: Params) {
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
    const sLead = ((putter ? 1.2 : 0.6) + 1.9 + P.choke) * IN;
    const sTrail = sLead + (putter ? 3.1 : 3.3) * IN;
    const perp = (v: THREE.Vector3) => v.clone().sub(up.clone().multiplyScalar(v.dot(up))).normalize();
    const leadPalm = putter ? perp(V(-1, 0, 0)) : perp(V(-1, -0.55, -0.15));
    const trailPalm = putter ? perp(V(1, 0, 0)) : perp(V(1, 0.15, 0.1));
    const grip = (sdist: number, palm: THREE.Vector3, thumbSide: number): HandGrip => ({
      at: butt.clone().sub(up.clone().multiplyScalar(sdist)), up, palm, curl: putter ? 0.85 : 1,
      thumb: up.clone().negate().add(perp(V(0, 1, 0.4)).multiplyScalar(0.12)).add(palm.clone().multiplyScalar(thumbSide * 0.15)).normalize(),
    });
    // hips: knee flex sets the height; hips sit a little behind the ankles
    const legs = g.legLengths('L');
    const flex = P.knee * DEG;
    const dHip = Math.sqrt(legs.thigh ** 2 + legs.shin ** 2 + 2 * legs.thigh * legs.shin * Math.cos(flex));
    const ankleY = g.rest['foot.L'].y; const ankleZ = heelZ + (g.rest['foot.L'].z - g.heelRest.L.z);
    const hipZ = ankleZ - 0.035;
    const hipHalf = Math.abs(g.rest['upperleg01.L'].x);
    const dx = (stance / 2 + heelHalf) - hipHalf; const dz = hipZ - ankleZ;
    const hipY = ankleY + Math.sqrt(Math.max(0.1, dHip * dHip - dx * dx - dz * dz));
    const pose: PoseInput = {
      hip: V(0, hipY, hipZ), hingeDeg: P.hinge, tiltDeg: P.tilt, pelvisShift: ((P.weight - 50) / 100) * 0.22,
      heelLead: { pos: heelL, yawDeg: P.flareL, lift: 0 }, heelTrail: { pos: heelR, yawDeg: -P.flareR, lift: 0 },
      leadGrip: grip(sLead, leadPalm, 1), trailGrip: grip(sTrail, trailPalm, -1), look: this.ball.position.clone(),
    };
    g.pose(pose, putter ? 'putter' : 'full');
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
    };
    this.buildOverlays(P, heelL, heelR, D, ballX);
    this.buildInsetMarks(toRig(club.shaftBase), butt);
    this.needsShadow = true; this.needsRender = true;
    this.onLayout?.();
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
    this.labelAnchors = {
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
    return { W, H, x: 12, y: top + 10, w: W - 24, h: Math.max(80, bottom - top - 20) };
  }
  private presetDir(v: ViewId): { dir: THREE.Vector3; up: THREE.Vector3; fov: number } {
    const sx = this.hand === 'lh' ? -1 : 1;
    if (v === 'setup') return { dir: V(0, 1, -0.0001).normalize(), up: V(0, 0, -1), fov: 16 };
    if (v === 'dtl') return { dir: V(-1 * sx, 0.24, -0.12 * sx * 0 - 0.02).normalize(), up: V(0, 1, 0), fov: 28 };
    return { dir: V(0.02 * sx, 0.16, 1).normalize(), up: V(0, 1, 0), fov: 28 };
  }
  /** Compute the preset camera so the posed model fits the free (HUD-clear) region. */
  private presetCamera(v: ViewId) {
    const pts = this.modelPoints();
    const box = new THREE.Box3().setFromPoints(pts.length ? pts : [V(-0.5, 0, -0.8), V(0.5, 1.9, 0.2)]);
    if (v === 'setup') { box.expandByPoint(V(-0.62, 0, 0.12)); box.expandByPoint(V(0.62, 0, -1.12)); box.min.y = 0; box.max.y = 0.01; }
    box.expandByScalar(0.05);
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
    for (let it = 0; it < 6; it++) {
      cam.position.copy(center.clone().add(dir.clone().multiplyScalar(dist))); cam.lookAt(center); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      let sx = 0; let sy = 0;
      for (const c of corners) { const p = c.clone().project(cam); sx = Math.max(sx, Math.abs(p.x)); sy = Math.max(sy, Math.abs(p.y)); }
      const needX = fr.w / fr.W; const needY = fr.h / fr.H;
      const k = Math.max(sx / needX, sy / needY);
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
    if (this.morphT < 1 && this.pFrom && this.pTo) {
      this.morphT = Math.min(1, this.morphT + dt / 0.42);
      const e = 1 - Math.pow(1 - this.morphT, 3);
      this.pNow = lerpParams(this.pFrom, this.pTo, e);
      this.applyPose(this.pNow);
      if (this.morphT >= 1) this.frame(false);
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
    if (this.needsShadow) { this.shadows.update(r, this.scene, [this.mat.group, this.floor, this.overlays, this.insetMarks]); this.needsShadow = false; }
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
  private layoutLabels() {
    const host = this.opt.canvas.parentElement!; const W = host.clientWidth; const H = host.clientHeight;
    const svg = this.opt.leaderSvg; svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const placed: DOMRect[] = []; const hard = [...this.hudRects, ...this.protectedRects()];
    const fr = this.freeRect();
    const report: { id: string; r: DOMRect; hidden: boolean }[] = [];
    this.lastModelRect = this.modelRect();
    for (const spec of this.labels) {
      const el = this.labelEls.get(spec.id)!; if (!el) continue;
      if (!spec.views.includes(this.view)) { el.dataset.hidden = 'true'; continue; }
      const a = this.project(spec.anchor);
      const w = el.offsetWidth; const h = el.offsetHeight;
      const cands: [number, number][] = [];
      for (const d of [0, 22, 38, 56, 76]) for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]]) cands.push([dx * d, dy * d]);
      let best: DOMRect | null = null;
      for (const [dx, dy] of cands) {
        const cx = a.x + dx; const cy = a.y + dy;
        const r = new DOMRect(cx - w / 2, cy - h / 2, w, h);
        if (r.left < fr.x || r.right > fr.x + fr.w || r.top < fr.y - 6 || r.bottom > fr.y + fr.h + 6) continue;
        const hit = (o: DOMRect) => !(r.right + 4 < o.left || r.left - 4 > o.right || r.bottom + 4 < o.top || r.top - 4 > o.bottom);
        if (placed.some(hit) || hard.some(hit)) continue;
        best = r; break;
      }
      if (!best) { el.dataset.hidden = 'true'; report.push({ id: spec.id, r: new DOMRect(), hidden: true }); continue; }
      el.dataset.hidden = 'false';
      el.style.setProperty('--x', best.left.toFixed(1) + 'px'); el.style.setProperty('--y', best.top.toFixed(1) + 'px');
      placed.push(best); report.push({ id: spec.id, r: best, hidden: false });
      const cx = best.left + best.width / 2; const cy = best.top + best.height / 2;
      if (Math.hypot(cx - a.x, cy - a.y) > 18) {
        const ln = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        const ex = Math.max(best.left, Math.min(a.x, best.right)); const ey = Math.max(best.top, Math.min(a.y, best.bottom));
        ln.setAttribute('x1', a.x.toFixed(1)); ln.setAttribute('y1', a.y.toFixed(1)); ln.setAttribute('x2', ex.toFixed(1)); ln.setAttribute('y2', ey.toFixed(1));
        ln.setAttribute('class', 'leader'); svg.appendChild(ln);
        const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        dot.setAttribute('cx', a.x.toFixed(1)); dot.setAttribute('cy', a.y.toFixed(1)); dot.setAttribute('r', '2.5'); dot.setAttribute('class', 'leader-dot'); svg.appendChild(dot);
      }
    }
    this.lastLabelRects = report;
  }

  /** QA hook: HUD, label and model rectangles for the collision checker. */
  qaReport() {
    const fr = this.freeRect();
    return { model: this.lastModelRect, labels: this.lastLabelRects, hud: this.hudRects, protected: this.protectedRects(), free: fr, derived: this.derived, view: this.view, hand: this.hand };
  }

  dispose() { cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.controls.dispose(); this.renderer.dispose(); }
}
