/**
 * Anatomical Grip Studio (V3 spec §4.3, SW-GRIP-01…10; Coach Marcus audit §2.2–2.4).
 *
 * Orbitable macro view of the sculpted, skinned hands (public/models/hands.glb) on a fixed golf grip.
 * Grip space: +Y up the shaft to the butt cap (y = 0), +X target, +Z top of the grip, metres.
 * Golfer space (root): Y up, +X target, the golfer faces +Z. LH = root.scale.x = -1 (SW-HAND-02).
 *
 * Strength never tilts the shaft: the hands' pivot rotates about the grip's own Y axis only (SW-GRIP-05).
 * Every pose in hand-data.ts was solved and verified for zero interpenetration (tools/hands/verify.py).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { HAND_DATA } from './hand-data';
import type { GripKind, GripPoseData, Vec3 } from './types';
import { GRIPS, type GripId, type Finger } from './grips';
import * as St from './strength';

export type CameraPreset = 'golfer' | 'faceOn' | 'dtl' | 'underGrip' | 'vClose' | 'palmOpen' | 'buttEnd';
export const CAMERA_PRESETS: { id: CameraPreset; label: string }[] = [
  { id: 'golfer', label: "Golfer's eye" },
  { id: 'faceOn', label: 'Face-on' },
  { id: 'dtl', label: 'Down-the-line' },
  { id: 'underGrip', label: 'Under the grip' },
  { id: 'vClose', label: 'V-angle close-up' },
  { id: 'palmOpen', label: 'Palm open' },
  { id: 'buttEnd', label: 'Butt end' },
];
/** SW-GRIP-03 build-grip sequence steps (1-based). */
export const BUILD_STEPS = [
  'Open lead palm: the handle runs on the diagonal across the fingers',
  'Close the lead hand: fingers wrap, short thumb settles at 1 o\'clock',
  'Trail hand joins: handle in the fingers, lifeline over the lead thumb',
  'Full grip locked: check where the two V\'s point',
] as const;
export type Handedness = 'RH' | 'LH';

export interface GripReadout {
  grip: GripId;
  label: string;
  strength: number;
  strengthLocked: boolean;
  rotationDeg: number;
  knuckles: number;
  knuckleLabel: string;
  vLead: string;
  vTrail: string;
  trailPalm: string;
  /** Address clubface angle: always 0 (the shaft and face never move). */
  addressFaceDeg: number;
  /** Impact face tendency (deg, + = open; sign flips for LH). */
  faceDeg: number;
  faceLabel: string;
  pressure: number;
  cue: string;
  zoom: number;
  handedness: Handedness;
  /** SW-GRIP-03: null when not building, otherwise 0..3 (step = floor + 1). */
  build: number | null;
  buildPlaying: boolean;
}

export interface GripStudioOptions {
  canvas: HTMLCanvasElement;
  /** Base-prefixed URL of public/models/hands.glb, e.g. withBase('/models/hands.glb'). */
  modelUrl: string;
  grip?: GripId;
  strength?: number;
  handedness?: Handedness;
  pixelRatio?: number;
  /** Keep the drawing buffer (screenshots / QA). */
  preserveDrawingBuffer?: boolean;
  onChange?: (r: GripReadout) => void;
}

const DEG = Math.PI / 180;
const D = HAND_DATA;
const BI: Record<string, number> = Object.fromEntries(D.bones.map((b, i) => [b, i]));
const FINGER_OF = (bone: string): Finger =>
  bone.startsWith('thumb') ? 'thumb' : bone.startsWith('index') ? 'index' : bone.startsWith('middle') ? 'middle'
    : bone.startsWith('ring') && bone !== 'ring_00' ? 'ring' : bone.startsWith('pinky') && bone !== 'pinky_00' ? 'pinky' : 'palm';
const BASE_DIST = 0.55;
const MIN_POLAR = 0.3; // rad (≈17°)
const GOLD = 0xe8b931;

const srgbToLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const v3 = (p: readonly number[]) => new THREE.Vector3(p[0], p[1], p[2]);

interface HandRig {
  side: 'L' | 'R';
  root: THREE.Object3D;
  mesh: THREE.SkinnedMesh;
  bones: THREE.Bone[];
  base: Float32Array;     // linear base colours
  color: THREE.BufferAttribute;
  pad: Float32Array;      // palmar finger-pad weight 0..1
  finger: Uint8Array;     // index into FINGERS
  knuckle: Float32Array;  // lead MCP knuckle falloff
  knuckleFinger: Int8Array;
  forearm: Float32Array;  // forearm weight (tension shimmer)
  fade: Float32Array;     // forearm stump fade toward the studio background (0 = full colour)
  rest: THREE.Quaternion[]; // bind-pose (open, straight-finger) local rotations
  bindPos: THREE.Vector3;   // bind-pose wrist position
}
const FINGERS: Finger[] = ['thumb', 'index', 'middle', 'ring', 'pinky', 'palm'];

export class GripStudio {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  readonly controls: OrbitControls;
  private root = new THREE.Group();
  private gripSpace = new THREE.Group();
  private pivot = new THREE.Group();
  private grips: Record<GripKind, THREE.Group> = { full: new THREE.Group(), putt: new THREE.Group() };
  private gripMats: THREE.MeshPhysicalMaterial[] = [];
  private cores: THREE.Object3D[] = [];
  private hands: HandRig[] = [];
  private contact = new THREE.Group();
  private sight = new THREE.Group();
  private sightLines: Line2[] = [];
  private lineMats: LineMaterial[] = [];
  private creaseDots: THREE.Mesh[] = [];
  private raf = 0;
  private ro?: ResizeObserver;
  private dirty = true;
  private tween?: { t0: number; dur: number; p0: THREE.Vector3; p1: THREE.Vector3; c0: THREE.Vector3; c1: THREE.Vector3 };
  private st = {
    grip: 'interlock' as GripId, strength: 0, pressure: 4, cutaway: false, heatmap: true, sightlines: true, knuckles: true,
    handedness: 'RH' as Handedness, view: 'golfer' as CameraPreset,
  };
  /** SW-GRIP-03: null = normal grip; otherwise sequence position 0..3 (0 = step 1 … 3 = step 4). */
  private build: number | null = null;
  buildPlay: { t0: number; from: number } | null = null;
  chokeBracket = new THREE.Group();
  palmLine = new THREE.Group();
  // scratch objects for the debug/experimental open-palm placement (overridable from the QA harness)
  dbg: Record<string, number> = {};

  constructor(private opt: GripStudioOptions) {
    const r = new THREE.WebGLRenderer({ canvas: opt.canvas, antialias: true, alpha: false, preserveDrawingBuffer: !!opt.preserveDrawingBuffer });
    r.setPixelRatio(opt.pixelRatio ?? Math.min(2, globalThis.devicePixelRatio || 1));
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer = r;
    this.scene.background = new THREE.Color(0x16201c); // = BG_RGB
    const pm = new THREE.PMREMGenerator(r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose();
    this.scene.environmentIntensity = 0.55;
    const key = new THREE.DirectionalLight(0xfff4e6, 2.2); key.position.set(0.6, 1.2, 0.9);
    const rim = new THREE.DirectionalLight(0xcfe3ff, 1.1); rim.position.set(-0.9, 0.4, -0.8);
    const fill = new THREE.HemisphereLight(0xeef3ef, 0x1d2a24, 0.6);
    this.scene.add(key, rim, fill);

    this.camera = new THREE.PerspectiveCamera(30, 1, 0.004, 20);
    this.controls = new OrbitControls(this.camera, opt.canvas);
    this.controls.enableDamping = true; this.controls.dampingFactor = 0.12;
    this.controls.enablePan = false;
    this.controls.minDistance = BASE_DIST / 3;   // 3x zoom
    this.controls.maxDistance = BASE_DIST * 1.25;
    // 360° azimuth orbit (+ under-grip views). The forearm stumps are faded ~5 cm past the wrist and the polar
    // limit keeps the camera off the shaft axis, so the near plane never cuts a mesh, even at 3× zoom.
    this.controls.minPolarAngle = MIN_POLAR; this.controls.maxPolarAngle = Math.PI - 0.12;
    this.controls.addEventListener('change', () => { this.dirty = true; this.emit(); });

    this.scene.add(this.root); this.root.add(this.gripSpace); this.gripSpace.add(this.pivot);
    this.buildGrip('full'); this.buildGrip('putt');
    this.gripSpace.add(this.grips.full, this.grips.putt);
    this.pivot.add(this.contact); this.gripSpace.add(this.sight);

    if (opt.grip) this.st.grip = opt.grip;
    this.st.strength = opt.strength ?? GRIPS[this.st.grip].strength;
    this.st.pressure = GRIPS[this.st.grip].pressure;
    if (opt.handedness) this.st.handedness = opt.handedness;
    const parent = opt.canvas.parentElement;
    if (parent && typeof ResizeObserver !== 'undefined') { this.ro = new ResizeObserver(() => this.resize()); this.ro.observe(parent); }
    this.resize();
  }

  /** Load hands.glb, then apply the initial state. */
  async load(): Promise<void> {
    const gltf = await new GLTFLoader().loadAsync(this.opt.modelUrl);
    for (const side of ['L', 'R'] as const) {
      const root = gltf.scene.getObjectByName('hand_' + side);
      let mesh: THREE.SkinnedMesh | undefined;
      root?.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) mesh = o as THREE.SkinnedMesh; });
      if (!root || !mesh) throw new Error('hands.glb: missing hand_' + side);
      this.pivot.add(root);
      this.hands.push(this.prepareHand(side, root, mesh));
    }
    this.apply(true);
    this.setView(this.st.view, false);
    this.loop();
  }

  // ------------------------------------------------------------------ public API
  setGrip(id: GripId) { this.buildPlay = null; this.build = null; this.st.grip = id; this.st.strength = GRIPS[id].strength; this.st.pressure = GRIPS[id].pressure; this.apply(true); }
  /** -1 weak … 0 neutral … +1 strong (continuous; detents at -1/0/+1). Putter grips stay neutral. */
  setStrength(s: number) { this.st.strength = St.clamp(s, -1, 1); this.apply(false); }
  setPressure(p: number) { this.st.pressure = St.clamp(p, 1, 10); this.apply(false); }
  setCutaway(on: boolean) { this.st.cutaway = on; this.apply(false); }
  setHeatmap(on: boolean) { this.st.heatmap = on; this.apply(false); }
  setSightlines(on: boolean) { this.st.sightlines = on; this.apply(false); }
  setKnuckles(on: boolean) { this.st.knuckles = on; this.apply(false); }
  setHandedness(h: Handedness) { this.st.handedness = h; this.apply(false); this.setView(this.st.view, false); }
  get state() { return { ...this.st }; }

  setView(view: CameraPreset, animate = true) {
    const prev = this.st.view;
    this.st.view = view;
    // palm-open changes the pose (lead hand opens), so re-pose when entering or leaving it
    if (this.build === null && (prev === 'palmOpen') !== (view === 'palmOpen')) this.apply(false);
    // butt-end looks (almost) straight down the shaft axis, inside the normal 17° polar limit
    this.controls.minPolarAngle = view === 'buttEnd' ? 0.01 : MIN_POLAR;
    const { pos, target } = this.presetPose(view);
    if (!animate) { this.camera.position.copy(pos); this.controls.target.copy(target); this.controls.update(); this.dirty = true; return; }
    this.tween = { t0: performance.now(), dur: 450, p0: this.camera.position.clone(), p1: pos, c0: this.controls.target.clone(), c1: target };
    this.dirty = true;
  }
  /** Zoom factor relative to the default framing (1×–3×). */
  setZoom(z: number) {
    const d = BASE_DIST / St.clamp(z, 1, 3);
    const dir = this.camera.position.clone().sub(this.controls.target).normalize();
    this.camera.position.copy(this.controls.target).addScaledVector(dir, d); this.controls.update(); this.dirty = true;
  }
  /** Orbit by an azimuth angle (degrees) around the current target. */
  orbit(deg: number) {
    const off = this.camera.position.clone().sub(this.controls.target);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), deg * DEG);
    this.camera.position.copy(this.controls.target).add(off); this.controls.update(); this.dirty = true;
  }
  // ------------------------------------------------------------------ SW-GRIP-03 build-grip sequence
  /** Sequence position 0..3 (0 = step 1 … 3 = step 4), or null when not in the build sequence. */
  get buildPosition(): number | null { return this.build; }
  get buildPlaying(): boolean { return this.buildPlay !== null; }
  /** Enter the build sequence at `step` (1..4) and pause there. */
  setBuildStep(step: number) {
    this.buildPlay = null;
    this.build = St.clamp(Math.round(step), 1, 4) - 1;
    this.apply(false);
  }
  /** Step forward (+1) or back (−1); enters at step 1 if not already building. */
  stepBuild(delta: number) {
    const cur = this.build ?? (delta > 0 ? -1 : 1);
    this.setBuildStep(cur + 1 + delta);
  }
  /** Play the sequence smoothly from the current position (restarts from step 1 if finished or not started). */
  playBuildSequence() {
    const from = this.build === null || this.build >= 3 - 1e-3 ? 0 : this.build;
    this.build = from;
    if (this.st.view === 'palmOpen' || this.st.view === 'buttEnd') this.setView('faceOn');
    this.buildPlay = { t0: performance.now(), from };
    this.apply(false);
  }
  pauseBuildSequence() { this.buildPlay = null; this.emit(); }
  /** Leave the build sequence and return to the normal grip. */
  exitBuildSequence() { this.buildPlay = null; this.build = null; this.apply(false); }

  readout(): GripReadout {
    const g = GRIPS[this.st.grip]; const locked = g.kind === 'putt'; const s = locked ? 0 : this.st.strength;
    const lh = this.st.handedness === 'LH'; const v = St.vTargetLabel(s);
    const face = St.faceTendencyDeg(s);
    return {
      grip: g.id, label: g.label, strength: s, strengthLocked: locked, rotationDeg: locked ? 0 : St.rotationDeg(s, D.strengthDeg),
      knuckles: St.knuckles(s), knuckleLabel: St.knuckleLabel(s), vLead: v.lead, vTrail: v.trail, trailPalm: St.trailPalmFaces(s),
      addressFaceDeg: 0, faceDeg: lh ? -face : face, faceLabel: St.faceTendencyLabel(s, lh), pressure: this.st.pressure, cue: g.cue,
      zoom: Math.round((BASE_DIST / this.camera.position.distanceTo(this.controls.target)) * 10) / 10, handedness: this.st.handedness, build: this.build, buildPlaying: this.buildPlay !== null,
    };
  }
  renderNow() { this.controls.update(); this.renderer.render(this.scene, this.camera); }
  dispose() {
    cancelAnimationFrame(this.raf); this.ro?.disconnect(); this.controls.dispose();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose();
    });
    this.renderer.dispose();
  }

  // ------------------------------------------------------------------ build
  private buildGrip(kind: GripKind) {
    const rings = D.rings[kind]; const nr = rings[0][1].length;
    const pos: number[] = []; const idx: number[] = [];
    for (const [y, pts] of rings) for (const [x, z] of pts) pos.push(x, y, z);
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < nr; j++) {
      const a = i * nr + j, b = i * nr + ((j + 1) % nr), c = a + nr, d = b + nr;
      idx.push(a, c, b, b, c, d);
    }
    const ctr = pos.length / 3; const last = rings[rings.length - 1][0]; pos.push(0, last, 0);
    for (let j = 0; j < nr; j++) idx.push((rings.length - 1) * nr + j, ctr, (rings.length - 1) * nr + ((j + 1) % nr));
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    const mat = new THREE.MeshPhysicalMaterial({ color: 0x1b1e21, roughness: 0.78, metalness: 0, sheen: 0.25, sheenColor: new THREE.Color(0x40464c) });
    this.gripMats.push(mat);
    const grip = new THREE.Mesh(geo, mat); grip.renderOrder = 2;
    // steel shaft: core inside the grip (seen in cutaway) + the exposed shaft below it
    const steel = new THREE.MeshStandardMaterial({ color: 0xc9ced3, metalness: 1, roughness: 0.22 });
    const [r0, r1] = D.shaftR;
    const core = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.98, r0 * 0.9, D.gripLen - 0.008, 40, 1, true), steel);
    core.position.y = -(D.gripLen + 0.008) / 2; core.visible = false; this.cores.push(core);
    const len = kind === 'full' ? 0.34 : 0.3;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.88, r1 + (r0 - r1) * 0.6, len, 40, 1, false), steel);
    shaft.position.y = -D.gripLen - len / 2 + 0.002;
    this.grips[kind].add(grip, core, shaft);
  }

  private prepareHand(side: 'L' | 'R', root: THREE.Object3D, mesh: THREE.SkinnedMesh): HandRig {
    const geo = mesh.geometry as THREE.BufferGeometry;
    geo.computeVertexNormals();
    mesh.frustumCulled = false; mesh.castShadow = false;
    const n = geo.attributes.position.count;
    const src = geo.attributes.color as THREE.BufferAttribute | undefined;
    const base = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const c = src ? (k === 0 ? src.getX(i) : k === 1 ? src.getY(i) : src.getZ(i)) : 0.8;
      base[i * 3 + k] = srgbToLinear(c);
    }
    const color = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
    geo.setAttribute('color', color);
    const fade = new Float32Array(n);
    const glove = side === 'L';
    const material = new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: glove ? 0.76 : 0.52, metalness: 0,
      sheen: glove ? 0.18 : 0.12, sheenRoughness: glove ? 0.78 : 0.65,
      sheenColor: new THREE.Color(glove ? 0xebe6dc : 0xffd6c4),
      clearcoat: glove ? 0.0 : 0.08, clearcoatRoughness: 0.65,
    });
    // Procedural Cabretta leather pebble micro-grain + matte-satin roughness variation (zero extra GLB bytes,
    // locked to bind-pose coordinates so grain never swims during bone animation).
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uIsGlove = { value: glove ? 1.0 : 0.0 };
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vBindPos;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBindPos = position;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vBindPos;
uniform float uIsGlove;
float gHash3(vec3 p) {
  p = fract(p * vec3(443.897, 441.423, 437.195));
  p += dot(p, p.yzx + 19.19);
  return fract((p.x + p.y) * p.z);
}
float gNoise3(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(gHash3(i + vec3(0,0,0)), gHash3(i + vec3(1,0,0)), f.x),
        mix(gHash3(i + vec3(0,1,0)), gHash3(i + vec3(1,1,0)), f.x), f.y),
    mix(mix(gHash3(i + vec3(0,0,1)), gHash3(i + vec3(1,0,1)), f.x),
        mix(gHash3(i + vec3(0,1,1)), gHash3(i + vec3(1,1,1)), f.x), f.y),
    f.z
  );
}
float gLeather(vec3 p) {
  return gNoise3(p * 1150.0) * 0.62 + gNoise3(p * 2450.0) * 0.38;
}`)
        .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
{
  vec3 vc = vColor.rgb;
  float lum = dot(vc, vec3(0.299, 0.587, 0.114));
  float sat = max(vc.r, max(vc.g, vc.b)) - min(vc.r, min(vc.g, vc.b));
  float isLeather = uIsGlove * smoothstep(0.32, 0.50, lum) * (1.0 - smoothstep(0.06, 0.16, sat));
  float isDarkFabric = 1.0 - smoothstep(0.08, 0.20, lum);
  float grain = gLeather(vBindPos);
  roughnessFactor = mix(roughnessFactor, 0.68 + 0.20 * grain, isLeather);
  roughnessFactor = mix(roughnessFactor, 0.88 + 0.08 * grain, isDarkFabric);
}`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  vec3 vc = vColor.rgb;
  float lum = dot(vc, vec3(0.299, 0.587, 0.114));
  float sat = max(vc.r, max(vc.g, vc.b)) - min(vc.r, min(vc.g, vc.b));
  float isLeather = uIsGlove * smoothstep(0.32, 0.50, lum) * (1.0 - smoothstep(0.06, 0.16, sat));
  float isDarkFabric = 1.0 - smoothstep(0.08, 0.20, lum);
  float amp = isLeather * 0.22 + isDarkFabric * 0.14;
  if (amp > 0.001) {
    float g0 = gLeather(vBindPos);
    vec3 dpdx = dFdx(vViewPosition);
    vec3 dpdy = dFdy(vViewPosition);
    float dgdx = dFdx(g0);
    float dgdy = dFdy(g0);
    vec3 r1 = cross(dpdy, normal);
    vec3 r2 = cross(normal, dpdx);
    float det = dot(dpdx, r1);
    if (abs(det) > 1e-10) {
      vec3 surfGrad = sign(det) * (dgdx * r1 + dgdy * r2) / max(abs(det), 1e-6);
      normal = normalize(normal - amp * clamp(surfGrad * 0.0012, -0.35, 0.35));
    }
  }
}`);
    };
    material.customProgramCacheKey = () => glove ? 'grip-cabretta-glove' : 'grip-bare-hand';
    mesh.material = material;
    const sk = mesh.skeleton;
    const bones = D.bones.map((b) => {
      const bone = sk.bones.find((x) => x.name === side + '_' + b);
      if (!bone) throw new Error('hands.glb: missing bone ' + side + '_' + b);
      return bone;
    });
    const rest = bones.map((b) => b.quaternion.clone());
    const bindPos = bones[0].position.clone();
    const boneIdx = D.bones.map((b) => sk.bones.findIndex((x) => x.name === side + '_' + b));
    const jointToOurs = new Int16Array(sk.bones.length).fill(-1); boneIdx.forEach((j, i) => { jointToOurs[j] = i; });
    const pad = new Float32Array(n); const finger = new Uint8Array(n); const knuckle = new Float32Array(n);
    const knuckleFinger = new Int8Array(n).fill(-1); const forearm = new Float32Array(n);
    const sj = geo.attributes.skinIndex as THREE.BufferAttribute; const pos = geo.attributes.position as THREE.BufferAttribute;
    const p = new THREE.Vector3(); const l = new THREE.Vector3();
    const heads = ['index_01', 'middle_01', 'ring_01', 'pinky_01'].map((b) => new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[boneIdx[BI[b]]].clone().invert()));
    const palmInv = sk.boneInverses[boneIdx[BI['palm']]];
    for (let i = 0; i < n; i++) {
      const j = jointToOurs[sj.getX(i)]; const bname = D.bones[j] ?? 'palm';
      const f = FINGER_OF(bname); finger[i] = FINGERS.indexOf(f);
      p.fromBufferAttribute(pos, i);
      l.copy(p).applyMatrix4(sk.boneInverses[sj.getX(i)]);
      const palmar = smooth(-0.0005, -0.004, l.z);
      if (bname === 'wrist') {
        const lw = p.clone().applyMatrix4(sk.boneInverses[boneIdx[BI['wrist']]]);
        forearm[i] = smooth(0.052, 0.060, lw.y) * smooth(0.098, 0.075, lw.y);
        continue;
      }
      if (f === 'palm') {
        const lp = p.clone().applyMatrix4(palmInv);
        // heel pad (lead heel sits on top of the handle) + palm body
        pad[i] = palmar * (0.5 + 0.5 * smooth(0.05, 0.015, lp.y));
      } else {
        const seg = bname.endsWith('_03') ? 1 : bname.endsWith('_02') ? 0.8 : 0.55;
        pad[i] = palmar * seg;
      }
      if (side === 'L') {
        for (let k = 0; k < 4; k++) {
          const d = p.distanceTo(heads[k]);
          if (d < 0.012) {
            const lk = p.clone().applyMatrix4(sk.boneInverses[boneIdx[BI[['index_01', 'middle_01', 'ring_01', 'pinky_01'][k]]]]);
            const w = smooth(0.012, 0.004, d) * smooth(0.0, 0.004, lk.z);
            if (w > knuckle[i]) { knuckle[i] = w; knuckleFinger[i] = k; }
          }
        }
      }
    }
    return { side, root, mesh, bones, base, color, pad, finger, knuckle, knuckleFinger, forearm, fade, rest, bindPos };
  }

  // ------------------------------------------------------------------ state -> scene
  /** 0 = closed grip … 1 = fully open lead palm (palm-open view or build step 1). */
  private openAmount(): number {
    if (this.build !== null) return 1 - smooth(0, 1, this.build);
    return this.st.view === 'palmOpen' ? 1 : 0;
  }
  /** Trail-hand arrival: 0 = away (steps 1–2) … 1 = joined (step 3+). */
  private trailAmount(): number {
    if (this.build === null) return this.st.view === 'palmOpen' ? 0 : 1;
    return smooth(1, 2, this.build);
  }

  /**
   * Open-palm placement (SW-GRIP-10 palm-open, SW-GRIP-03 step 1): the lead hand opens its fingers toward the
   * bind pose, turns its palm to face the golfer (+Z) and slides to the target side of the handle so the palm and
   * its diagonal (full swing) or lifeline (putter) line are in clear view; the trail hand slides away.
   */
  private applyOpenPalm(kind: GripKind, P: GripPoseData) { void kind; void P;
    const open = this.openAmount(); const trail = this.trailAmount(); void trail;
    const lead = this.hands.find((h) => h.side === 'L'); const tr = this.hands.find((h) => h.side === 'R');
    if (!lead || !tr) return;
    // LH mirrors via root.scale.x = -1; world-quaternion extraction is unreliable under a reflection, so solve the
    // open-palm placement in the unmirrored frame and restore the mirror afterwards.
    const mirrored = this.root.scale.x < 0;
    if (mirrored) { this.root.scale.x = 1; this.root.updateMatrixWorld(true); }
    if (open > 0) {
      lead.bones.forEach((b, i) => {
        if (i === 0) return;
        b.quaternion.slerp(lead.rest[i], i === 1 ? open * 0.6 : open);
      });
      // rotate the opened lead hand about its palm centre so the palm faces the viewer direction `dir` (grip space)
      this.pivot.updateMatrixWorld(true);
      const palm = lead.bones[BI['palm']];
      const pq = palm.getWorldQuaternion(new THREE.Quaternion());
      const pc = palm.getWorldPosition(new THREE.Vector3());
      const nLocal = new THREE.Vector3(this.dbg.nx ?? 0, this.dbg.ny ?? 0, this.dbg.nz ?? 1);
      const n = nLocal.applyQuaternion(pq).normalize();
      const gsQ = this.gripSpace.getWorldQuaternion(new THREE.Quaternion());
      const dir = new THREE.Vector3(this.dbg.dx ?? 0, this.dbg.dy ?? 0, this.dbg.dz ?? 1).applyQuaternion(gsQ).normalize();
      const qDelta = new THREE.Quaternion().setFromUnitVectors(n, dir);
      const qTurn = new THREE.Quaternion().slerp(qDelta, open);
      {
        // the palm bone's +Z is the back of the hand: roll 180° about the finger direction so the PALM faces the viewer
        const fy = new THREE.Vector3(0, -1, 0).applyQuaternion(pq).applyQuaternion(qTurn).normalize();
        const roll = new THREE.Quaternion().setFromAxisAngle(fy, Math.PI * (this.dbg.flip ?? 1) * open);
        qTurn.premultiply(roll);
      }
      const pw = lead.bones[0].parent!.getWorldQuaternion(new THREE.Quaternion()).invert();
      const qLocal = pw.clone().multiply(qTurn).multiply(pw.clone().invert());
      void qLocal;
      // apply in world: new wrist world rotation = qTurn * old; new position = pc + qTurn*(pos - pc)
      const w = lead.bones[0];
      const wq = w.getWorldQuaternion(new THREE.Quaternion());
      const wp = w.getWorldPosition(new THREE.Vector3());
      const newWp = pc.clone().add(wp.clone().sub(pc).applyQuaternion(qTurn));
      const parent = w.parent!;
      const parentInv = parent.matrixWorld.clone().invert();
      const parentQ = parent.getWorldQuaternion(new THREE.Quaternion()).invert();
      w.quaternion.copy(parentQ.multiply(qTurn.clone().multiply(wq)));
      w.position.copy(newWp.applyMatrix4(parentInv));
      const slide = new THREE.Vector3(this.dbg.sx ?? 0.0, this.dbg.sy ?? -0.06, this.dbg.sz ?? 0.0).applyQuaternion(gsQ);
      lead.root.position.copy(slide.multiplyScalar(open).applyQuaternion(this.pivot.getWorldQuaternion(new THREE.Quaternion()).invert()));
    }
    if (trail < 1) {
      const gsQ = this.gripSpace.getWorldQuaternion(new THREE.Quaternion());
      const away = new THREE.Vector3(this.dbg.tx ?? -0.34, this.dbg.ty ?? -0.05, this.dbg.tz ?? 0.02).applyQuaternion(gsQ);
      tr.root.position.copy(away.multiplyScalar(1 - trail).applyQuaternion(this.pivot.getWorldQuaternion(new THREE.Quaternion()).invert()));
    }
    if (mirrored) { this.root.scale.x = -1; this.root.updateMatrixWorld(true); }
  }

  private apply(poseChanged: boolean) {
    const g = GRIPS[this.st.grip]; const P = D.grips[g.id]; const kind = P.kind;
    const lh = this.st.handedness === 'LH';
    this.root.scale.set(lh ? -1 : 1, 1, 1);
    const B = D.basis[kind];
    const m = new THREE.Matrix4().makeBasis(v3(B[0]), v3(B[1]), v3(B[2]));
    this.gripSpace.quaternion.setFromRotationMatrix(m);
    this.grips.full.visible = kind === 'full'; this.grips.putt.visible = kind === 'putt';
    for (const mat of this.gripMats) {
      mat.transparent = this.st.cutaway; mat.opacity = this.st.cutaway ? 0.24 : 1; mat.depthWrite = !this.st.cutaway; mat.needsUpdate = true;
    }
    for (const c of this.cores) c.visible = this.st.cutaway;
    {
      for (const h of this.hands) {
        const pose = h.side === 'L' ? P.L : P.R;
        pose.forEach((q, i) => {
          const b = h.bones[i]; b.quaternion.set(q[0], q[1], q[2], q[3]);
          if (i === 0) b.position.set(q[4], q[5], q[6]);
        });
      }
      for (const h of this.hands) h.root.position.set(0, 0, 0);
      this.applyOpenPalm(kind, P);
      if (poseChanged || !this.sightLines.length) {
        this.buildContactLines(kind, P.line, P.lineTrail);
        this.buildSightlines();
      }
    }
    const s = kind === 'putt' ? 0 : this.st.strength;
    this.pivot.rotation.set(0, -St.rotationDeg(s, D.strengthDeg) * DEG, 0);
    this.contact.visible = this.st.cutaway;
    this.updateSightlines(kind, s);
    if (!this.chokeBracket.children.length) this.buildChokeBracket();
    this.chokeBracket.visible = g.id === 'choke_down' && this.openAmount() < 0.5;
    this.updatePalmLine(kind, this.openAmount());
    this.paint(0);
    this.dirty = true; this.emit();
  }

  // ------------------------------------------------------------------ overlays (SW-GRIP-09 bracket, SW-GRIP-10 palm line)
  private textSprite(text: string, color = '#f2d27a'): THREE.Sprite {
    const c = document.createElement('canvas'); c.width = 256; c.height = 96;
    const g = c.getContext('2d')!;
    g.font = '700 56px Inter, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 10; g.strokeStyle = 'rgba(16,24,20,0.9)'; g.strokeText(text, 128, 50);
    g.fillStyle = color; g.fillText(text, 128, 50);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    sp.scale.set(0.04, 0.015, 1); sp.renderOrder = 10;
    return sp;
  }

  /** SW-GRIP-09: bracket + "1–2 in" callout along the exposed butt end above the lead hand when choked down. */
  private buildChokeBracket() {
    const G = this.chokeBracket; G.clear();
    const in0 = 0.0381;           // 1.5 in of grip exposed above the lead hand (within the 1–2 in range)
    // bracket sits on the target (+X) side of the exposed butt, offset radially clear of the grip, ticks pointing inward
    const r = 0.02;
    const tick = 0.005;
    const pts: THREE.Vector3[][] = [
      [new THREE.Vector3(r, 0.0, 0), new THREE.Vector3(r, -in0, 0)],
      [new THREE.Vector3(r, 0.0, 0), new THREE.Vector3(r - tick, 0.0, 0)],
      [new THREE.Vector3(r, -in0, 0), new THREE.Vector3(r - tick, -in0, 0)],
    ];
    for (const p of pts) { const l = this.makeLine(p, 0xf2d27a, 2.5, false); (l.material as LineMaterial).depthTest = false; l.renderOrder = 9; G.add(l); }
    const label = this.textSprite('1–2 in'); label.position.set(r + 0.026, -in0 / 2, 0); G.add(label);
    this.gripSpace.add(G);
  }

  /** SW-GRIP-10 palm-open: diagonal finger-crease line (full swing) or lifeline / palm line (putter) on the open lead palm. */
  private updatePalmLine(kind: GripKind, open: number) {
    const lead = this.hands.find((h) => h.side === 'L');
    if (!lead) return;
    const palm = lead.bones[BI['palm']];
    if (this.palmLine.parent !== palm) palm.add(this.palmLine);
    const key = kind;
    if (this.palmLine.userData.key !== key) {
      this.palmLine.clear();
      const z = -0.014;
      // palm-local: +Y runs toward the fingers; finger bases sit near y ≈ 0.08, the heel near y ≈ -0.06
      const pts = kind === 'full'
        ? [new THREE.Vector3(0.03, 0.078, z), new THREE.Vector3(0.004, 0.062, z), new THREE.Vector3(-0.02, 0.04, z), new THREE.Vector3(-0.038, 0.012, z)]
        : [new THREE.Vector3(0.004, 0.072, z), new THREE.Vector3(0.014, 0.04, z), new THREE.Vector3(0.012, 0.005, z), new THREE.Vector3(0.0, -0.03, z), new THREE.Vector3(-0.012, -0.06, z)];
      const l = this.makeLine(pts, 0xffc93c, 3.5, false); (l.material as LineMaterial).depthTest = false; l.renderOrder = 9;
      this.palmLine.add(l); this.palmLine.userData.key = key;
    }
    this.palmLine.visible = open > 0.6;
  }

  private surfR(kind: GripKind, th: number, u: number): number {
    const rings = D.rings[kind]; const nr = rings[0][1].length; const y = -u;
    let i = 0; while (i < rings.length - 2 && rings[i + 1][0] > y) i++;
    const t = St.clamp((rings[i][0] - y) / Math.max(1e-6, rings[i][0] - rings[i + 1][0]), 0, 1);
    let a = (th / (2 * Math.PI)) * nr; a = ((a % nr) + nr) % nr; const j = Math.floor(a), fj = a - j;
    const rr = (ring: [number, number][], k: number) => Math.hypot(ring[k % nr][0], ring[k % nr][1]);
    const r0 = rr(rings[i][1], j) * (1 - fj) + rr(rings[i][1], j + 1) * fj;
    const r1 = rr(rings[i + 1][1], j) * (1 - fj) + rr(rings[i + 1][1], j + 1) * fj;
    return r0 * (1 - t) + r1 * t;
  }

  private makeLine(points: THREE.Vector3[], color: number, width: number, dashed: boolean): Line2 {
    const geo = new LineGeometry(); geo.setPositions(points.flatMap((p) => [p.x, p.y, p.z]));
    const mat = new LineMaterial({ color, linewidth: width, dashed, dashSize: 0.0045, gapSize: 0.003, transparent: true, depthTest: true });
    mat.side = THREE.DoubleSide;   // LH mirrors the scene with root.scale.x = -1, which flips winding
    const size = this.renderer.getSize(new THREE.Vector2()); mat.resolution.set(size.x || 1, size.y || 1);
    this.lineMats.push(mat);
    const line = new Line2(geo, mat); line.computeLineDistances(); line.renderOrder = 3; return line;
  }

  private buildContactLines(kind: GripKind, lead: [number, number][], trail: [number, number][] | null) {
    this.contact.clear();
    for (const pts of [lead, trail]) {
      if (!pts) continue;
      const P = pts.map(([th, u]) => { const r = this.surfR(kind, th, u) + 0.0004; return new THREE.Vector3(r * Math.sin(th), -u, r * Math.cos(th)); });
      this.contact.add(this.makeLine(P, GOLD, 3, true));
    }
  }

  private buildSightlines() {
    this.sight.clear(); this.sightLines = []; this.creaseDots = [];
    for (let k = 0; k < 2; k++) {
      const line = this.makeLine([new THREE.Vector3(), new THREE.Vector3(0, 0.1, 0)], k === 0 ? 0xf6f1e3 : 0xf2c14e, 2.4, false);
      this.sightLines.push(line); this.sight.add(line);
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 16, 12), new THREE.MeshBasicMaterial({ color: k === 0 ? 0xf6f1e3 : 0xf2c14e }));
      this.creaseDots.push(dot); this.sight.add(dot);
    }
  }

  private vTargets(kind: GripKind, s: number): [THREE.Vector3, THREE.Vector3] {
    const b = D.body[kind];
    const mid = (a: Vec3, c: Vec3) => v3(a).add(v3(c)).multiplyScalar(0.5);
    const weakL = mid(b.chin, b.lead_eye), neutral = v3(b.trail_ear), strong = v3(b.trail_shoulder).add(new THREE.Vector3(-0.02, 0, 0));
    const weakR = v3(b.lead_shoulder);
    const lerp = (a: THREE.Vector3, c: THREE.Vector3, t: number) => a.clone().lerp(c, t);
    if (s <= 0) return [lerp(neutral, weakL, -s), lerp(neutral, weakR, -s)];
    return [lerp(neutral, strong, s), lerp(neutral, strong, s)];
  }

  private updateSightlines(kind: GripKind, s: number) {
    // V sightlines only once the grip is locked (build step 4) and never on the open palm
    const show = this.st.sightlines && kind === 'full' && (this.build === null || this.build > 2.6) && this.st.view !== 'palmOpen';
    this.sight.visible = show;
    if (!show || !this.sightLines.length) return;
    const P = D.grips[this.st.grip]; const [tl, tr] = this.vTargets(kind, s);
    const rot = new THREE.Matrix4().makeRotationY(-St.rotationDeg(s, D.strengthDeg) * DEG);
    const creases = [v3(P.creaseL).applyMatrix4(rot), v3(P.creaseR).applyMatrix4(rot)];
    [tl, tr].forEach((t, k) => {
      const a = creases[k];
      const geo = this.sightLines[k].geometry as LineGeometry; geo.setPositions([a.x, a.y, a.z, t.x, t.y, t.z]);
      this.sightLines[k].computeLineDistances();
      this.creaseDots[k].position.copy(a);
    });
  }

  /** Vertex colours: base albedo + pressure heatmap + lead knuckle highlight + forearm tension shimmer. */
  private paint(time: number) {
    const g = GRIPS[this.st.grip]; const s = g.kind === 'putt' ? 0 : this.st.strength;
    const kn = St.knuckles(s); const pr = this.st.pressure / 10;
    const warm = new THREE.Color(0xffb02e).convertSRGBToLinear(); const hot = new THREE.Color(0xe5402a).convertSRGBToLinear();
    const gold = new THREE.Color(0xffd257).convertSRGBToLinear(); const tense = new THREE.Color(0xff6b5a).convertSRGBToLinear();
    const shimmer = this.st.pressure >= 7 ? (0.5 + 0.5 * Math.sin(time * 7)) * smooth(6.5, 10, this.st.pressure) : 0;
    for (const h of this.hands) {
      const map = g.map[h.side]; const a = h.color.array as Float32Array; const n = h.pad.length;
      for (let i = 0; i < n; i++) {
        let r = h.base[i * 3], gg = h.base[i * 3 + 1], b = h.base[i * 3 + 2];
        if (this.st.heatmap && h.pad[i] > 0) {
          const heat = Math.min(1, h.pad[i] * map[FINGERS[h.finger[i]]] * (0.35 + 1.1 * pr));
          if (heat > 0.02) {
            const c = heat < 0.6 ? warm : hot; const k = 0.78 * smooth(0.02, 0.9, heat);
            r += (c.r - r) * k; gg += (c.g - gg) * k; b += (c.b - b) * k;
          }
        }
        if (this.st.knuckles && h.knuckleFinger[i] >= 0) {
          const amt = St.clamp(kn - h.knuckleFinger[i], 0, 1) * h.knuckle[i] * 0.85;
          r += (gold.r - r) * amt; gg += (gold.g - gg) * amt; b += (gold.b - b) * amt;
        }
        if (shimmer > 0 && h.forearm[i] > 0) {
          const k = 0.35 * shimmer * h.forearm[i]; r += (tense.r - r) * k; gg += (tense.g - gg) * k; b += (tense.b - b) * k;
        }
        a[i * 3] = r; a[i * 3 + 1] = gg; a[i * 3 + 2] = b;
      }
      h.color.needsUpdate = true;
    }
  }

  private presetPose(view: CameraPreset): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const kind = D.grips[GRIPS[this.st.grip].id].kind; const P = D.grips[this.st.grip];
    this.scene.updateMatrixWorld(true);
    const centre = new THREE.Vector3(0, -0.085 - (P.chokeIn * 0.0254), 0);
    const tgt = this.gripSpace.localToWorld(centre.clone());
    const inRoot = (golfer: THREE.Vector3) => this.root.localToWorld(golfer.clone());
    const tRoot = this.root.worldToLocal(tgt.clone());
    const eyeDir = this.root.worldToLocal(this.gripSpace.localToWorld(v3(D.body[kind].eye))).sub(tRoot).normalize();
    // spherical helper in golfer (root) space: polar from +Y, azimuth from +Z toward +X
    const sph = (polar: number, az: number, r: number) =>
      tRoot.clone().add(new THREE.Vector3(Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)).multiplyScalar(r));
    const eyePolar = Math.max(Math.acos(St.clamp(eyeDir.y, -1, 1)), MIN_POLAR + 0.05);
    const eyeAz = Math.atan2(eyeDir.x, eyeDir.z);
    const offs: Record<CameraPreset, THREE.Vector3> = {
      golfer: sph(eyePolar, eyeAz, 0.42),
      // Claw: from face-on the back of the trail hand hides the claw; swing round to the target side (az 180°)
      // so the claw fingers, the trail thumb and the grip are all in clear view.
      faceOn: sph(1.39, this.st.grip === 'claw' ? Math.PI : 0, 0.56),
      dtl: sph(1.35, -Math.PI / 2, 0.56),
      underGrip: sph(2.1, 0.4, 0.5),
      vClose: sph(eyePolar + 0.08, eyeAz - 0.35, 0.24),
      palmOpen: sph(1.39, 0, 0.56),
      buttEnd: (() => {
        const a = this.root.worldToLocal(this.gripSpace.localToWorld(new THREE.Vector3(0, 0.1, 0)))
          .sub(this.root.worldToLocal(this.gripSpace.localToWorld(new THREE.Vector3(0, 0, 0)))).normalize();
        return tRoot.clone().addScaledVector(a, 0.5);
      })(),
    };
    return { pos: inRoot(offs[view]), target: tgt };
  }

  private resize() {
    const el = this.opt.canvas.parentElement; const w = Math.max(1, el?.clientWidth || this.opt.canvas.width || 640);
    const h = Math.max(1, el?.clientHeight || this.opt.canvas.height || 480);
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    for (const m of this.lineMats) m.resolution.set(w, h);
    this.dirty = true;
  }

  private emit() { this.opt.onChange?.(this.readout()); }

  private loop = () => {
    this.raf = requestAnimationFrame(this.loop);
    const t = performance.now() / 1000;
    if (this.tween) {
      const k = St.clamp((performance.now() - this.tween.t0) / this.tween.dur, 0, 1); const e = 1 - Math.pow(1 - k, 3);
      this.camera.position.lerpVectors(this.tween.p0, this.tween.p1, e); this.controls.target.lerpVectors(this.tween.c0, this.tween.c1, e);
      if (k >= 1) this.tween = undefined; this.dirty = true;
    }
    if (this.buildPlay) {
      const p = this.buildPlay.from + (performance.now() - this.buildPlay.t0) / 1800;   // 1.8 s per step
      this.build = Math.min(3, p);
      if (p >= 3) this.buildPlay = null;
      this.apply(false);
    }
    if (this.st.pressure >= 7) { this.paint(t); this.dirty = true; }
    if (this.controls.update()) this.dirty = true;
    if (this.dirty) { this.renderer.render(this.scene, this.camera); this.dirty = false; }
  };
}
