import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { CLUBS, type CameraView, type CheckpointId, type ClubId } from './data';

interface ManifestCheckpoint {
  frame: number;
  normalized: number;
  time_sec: number;
  rhand_z_m?: number;
}

interface ManifestClubLocalThreejs {
  position_m: [number, number, number];
  quaternion_xyzw: [number, number, number, number];
  euler_xyz_rad?: [number, number, number];
  bone_child_scale_compensation: number;
  bone_child_position_raw: [number, number, number];
}

interface ManifestAnimationEntry {
  club: ClubId;
  fps: number;
  frames: number;
  duration_sec: number;
  checkpoints: Record<CheckpointId, ManifestCheckpoint>;
  address_head_z_m?: number;
  club_local_threejs_rigid: ManifestClubLocalThreejs;
}

interface ModelsManifestV4 {
  ready?: boolean;
  version?: string;
  character?: {
    file: string;
    armatureName?: string;
    armatureScale?: number;
    normalizedHeightMeters?: number;
    rightHandBone?: string;
    leftHandBone?: string;
  };
  clubs?: {
    assets?: Partial<
      Record<ClubId, { file: string; lengthMeters: number; gripSocketFromButtMeters: number }>
    >;
  };
  animations?: Record<string, ManifestAnimationEntry>;
}

interface SwingWindow {
  startNorm: number;
  endNorm: number;
  durationSec: number;
  checkpoints: Record<CheckpointId, number>;
}

interface ClubRootPose {
  posX: number;
  posY: number;
  posZ: number;
  rotY: number;
}

interface ImpactTarget {
  x: number;
  y: number;
  z: number;
  dirX: number;
  dirZ: number;
}

export interface SwingStageCallbacks {
  onProgress?: (t: number) => void;
  onPlayStateChange?: (playing: boolean) => void;
  onCheckpointsChange?: (checkpoints: Record<CheckpointId, number>) => void;
}

const DEFAULT_CHECKPOINTS: Record<CheckpointId, number> = {
  setup: 0.0,
  top: 0.36,
  impact: 0.68,
  finish: 1.0,
};

const CLUB_ANIM_KEYS: Record<ClubId, string> = {
  driver: 'Drive',
  iron: 'Chip',
  putter: 'Putt',
};

function getCameraPreset(
  view: CameraView,
  isPortrait: boolean,
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  // Remy is centered at (0, 0..1.78, 0) facing +Z, hitting toward +X (right-handed).
  // Lower target Y slightly so shoes + ball clear the bottom scrubber dock & tab bar with generous margin.
  const ty = isPortrait ? 0.78 : 0.66;

  if (view === 'face') {
    const dist = isPortrait ? 4.55 : 4.45;
    return {
      pos: new THREE.Vector3(0.02, isPortrait ? 1.04 : 1.08, dist),
      target: new THREE.Vector3(0.02, ty, 0.04),
    };
  }
  if (view === 'dtl') {
    const dist = isPortrait ? 4.75 : 4.35;
    return {
      pos: new THREE.Vector3(-dist, isPortrait ? 1.14 : 1.12, 0.28),
      target: new THREE.Vector3(-0.08, ty, 0.24),
    };
  }
  const distScale = isPortrait ? 1.24 : 1.18;
  return {
    pos: new THREE.Vector3(2.35 * distScale, isPortrait ? 1.48 : 1.42, 2.95 * distScale),
    target: new THREE.Vector3(0.02, ty, 0.06),
  };
}

function createStripedTurfTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const stripes = 14;
  const stripeW = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2e6b3d' : '#397c49';
    ctx.fillRect(i * stripeW, 0, stripeW + 1, size);
  }

  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  let seed = 1337;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };
  for (let i = 0; i < d.length; i += 4) {
    const n = (rand() - 0.5) * 14;
    d[i] = Math.max(0, Math.min(255, d[i] + n * 0.7));
    d[i + 1] = Math.max(0, Math.min(255, d[i + 1] + n));
    d[i + 2] = Math.max(0, Math.min(255, d[i + 2] + n * 0.7));
  }
  ctx.putImageData(img, 0, 0);

  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.30, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(12,30,18,0.28)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bc = document.createElement('canvas');
  bc.width = 512;
  bc.height = 512;
  const bctx = bc.getContext('2d')!;
  const bimg = bctx.createImageData(512, 512);
  for (let i = 0; i < bimg.data.length; i += 4) {
    const v = 110 + Math.floor(rand() * 36);
    bimg.data[i] = v;
    bimg.data[i + 1] = v;
    bimg.data[i + 2] = v;
    bimg.data[i + 3] = 255;
  }
  bctx.putImageData(bimg, 0, 0);
  const bumpMap = new THREE.CanvasTexture(bc);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(6, 6);

  return { map, bumpMap };
}

function createBallDimpleTexture(): THREE.CanvasTexture {
  const w = 512;
  const h = 256;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#e8e8e8';
  ctx.fillRect(0, 0, w, h);

  const rows = 14;
  const cols = 28;
  for (let r = 0; r < rows; r++) {
    const y = ((r + 0.5) / rows) * h;
    const offset = r % 2 === 0 ? 0 : 0.5;
    for (let col = 0; col < cols; col++) {
      const x = ((col + offset) / cols) * w;
      const g = ctx.createRadialGradient(x, y, 0.5, x, y, 5.2);
      g.addColorStop(0, '#727272');
      g.addColorStop(0.7, '#c8c8c8');
      g.addColorStop(1, '#e8e8e8');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 5.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function createStudioBackdropMesh(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(32, 32, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#b6d0e8') },
      uMid: { value: new THREE.Color('#e6efec') },
      uBottom: { value: new THREE.Color('#8da38e') },
    },
    vertexShader: [
      'varying vec3 vWorldPos;',
      'void main() {',
      '  vec4 wp = modelMatrix * vec4(position, 1.0);',
      '  vWorldPos = wp.xyz;',
      '  gl_Position = projectionMatrix * viewMatrix * wp;',
      '}',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 uTop;',
      'uniform vec3 uMid;',
      'uniform vec3 uBottom;',
      'varying vec3 vWorldPos;',
      'void main() {',
      '  float h = normalize(vWorldPos).y;',
      '  vec3 col = h >= 0.0',
      '    ? mix(uMid, uTop, pow(clamp(h, 0.0, 1.0), 0.72))',
      '    : mix(uMid, uBottom, pow(clamp(-h, 0.0, 1.0), 0.55));',
      '  gl_FragColor = vec4(col, 1.0);',
      '}',
    ].join('\n'),
  });
  return new THREE.Mesh(geo, mat);
}

function buildProceduralClub(clubId: ClubId): THREE.Group {
  const root = new THREE.Group();
  const spec = CLUBS[clubId];
  const shaftLen = spec.shaftLength;

  const gripMat = new THREE.MeshStandardMaterial({ color: 0x161918, roughness: 0.82, metalness: 0.05 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x34a86e, roughness: 0.4, metalness: 0.25 });
  const shaftMat =
    clubId === 'driver'
      ? new THREE.MeshStandardMaterial({ color: 0x1e2422, roughness: 0.26, metalness: 0.55 })
      : new THREE.MeshStandardMaterial({ color: 0xd8dde0, roughness: 0.16, metalness: 0.94 });

  const gripLen = 0.26;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0135, 0.011, gripLen, 20), gripMat);
  grip.position.y = -gripLen * 0.5;
  grip.castShadow = true;
  root.add(grip);

  const buttCap = new THREE.Mesh(new THREE.CylinderGeometry(0.0138, 0.0136, 0.012, 20), capMat);
  buttCap.position.y = -0.006;
  root.add(buttCap);

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0056, 0.0045, shaftLen - gripLen, 16),
    shaftMat,
  );
  shaft.position.y = -gripLen - (shaftLen - gripLen) * 0.5;
  shaft.castShadow = true;
  root.add(shaft);

  const ferrule = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0065, 0.0072, 0.024, 16),
    new THREE.MeshStandardMaterial({ color: 0x101312, roughness: 0.25, metalness: 0.2 }),
  );
  ferrule.position.y = -shaftLen + 0.012;
  root.add(ferrule);

  const headPivot = new THREE.Group();
  headPivot.position.y = -shaftLen;
  root.add(headPivot);

  if (clubId === 'driver') {
    const crownMat = new THREE.MeshPhysicalMaterial({
      color: 0x161b19,
      roughness: 0.18,
      metalness: 0.35,
      clearcoat: 0.9,
      clearcoatRoughness: 0.12,
    });
    const faceMat = new THREE.MeshStandardMaterial({ color: 0xbcc4c9, roughness: 0.22, metalness: 0.88 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.056, 28, 20), crownMat);
    body.scale.set(0.95, 0.56, 1.18);
    body.position.set(-0.03, -0.02, -0.048);
    body.castShadow = true;
    headPivot.add(body);

    const face = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.046, 0.088), faceMat);
    face.position.set(0.016, -0.02, -0.048);
    face.rotation.z = -0.17;
    face.castShadow = true;
    headPivot.add(face);
  } else if (clubId === 'iron') {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xc9d1d6, roughness: 0.22, metalness: 0.92 });
    const darkCavityMat = new THREE.MeshStandardMaterial({ color: 0x26302c, roughness: 0.4, metalness: 0.65 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.048, 0.082), steelMat);
    blade.position.set(-0.006, -0.026, -0.042);
    blade.rotation.z = -0.52;
    blade.castShadow = true;
    headPivot.add(blade);

    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.005, 0.028, 0.054), darkCavityMat);
    badge.position.set(-0.013, -0.026, -0.042);
    badge.rotation.z = -0.52;
    headPivot.add(badge);
  } else {
    const milledMat = new THREE.MeshStandardMaterial({ color: 0x222826, roughness: 0.24, metalness: 0.86 });
    const lineMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f3, roughness: 0.35, metalness: 0.05 });
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.024, 0.106), milledMat);
    blade.position.set(0.0, -0.016, -0.048);
    blade.castShadow = true;
    headPivot.add(blade);

    const sightline = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.003, 0.0035), lineMat);
    sightline.position.set(-0.003, -0.003, -0.048);
    headPivot.add(sightline);
  }

  return root;
}

function findBoneByName(root: THREE.Object3D, rawName: string): THREE.Object3D | null {
  const stripped = rawName.replace(/:/g, '');
  const direct = root.getObjectByName(rawName) || root.getObjectByName(stripped);
  if (direct) return direct;
  let found: THREE.Object3D | null = null;
  root.traverse((obj) => {
    if (!found && (obj.name === rawName || obj.name === stripped)) {
      found = obj;
    }
  });
  return found;
}

function normalizeMaterialForStudio(mat: THREE.Material): void {
  const std = mat as THREE.MeshStandardMaterial;
  if (std.map) {
    std.map.colorSpace = THREE.SRGBColorSpace;
  }
  if (std.emissiveMap) {
    std.emissiveMap.colorSpace = THREE.SRGBColorSpace;
  }
  if ('envMapIntensity' in std && typeof std.envMapIntensity === 'number') {
    std.envMapIntensity = Math.min(std.envMapIntensity || 1.0, 0.85);
  }
  if (std.emissive && !std.emissiveMap) {
    std.emissive.setRGB(0, 0, 0);
    std.emissiveIntensity = 0;
  }
}

function computeClubHeadLocalCenter(clubScene: THREE.Object3D, lengthMeters: number, gripFromButt: number): THREE.Vector3 {
  clubScene.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(clubScene.matrixWorld).invert();
  const thresholdY = -(lengthMeters - gripFromButt) + 0.14;
  const headBox = new THREE.Box3();
  const v = new THREE.Vector3();
  const m = new THREE.Matrix4();

  clubScene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute('position');
    if (!pos) return;
    m.multiplyMatrices(invRoot, mesh.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (v.y <= thresholdY) {
        headBox.expandByPoint(v);
      }
    }
  });

  if (!headBox.isEmpty()) {
    const c = new THREE.Vector3();
    headBox.getCenter(c);
    // Offset slightly toward +Z (clubface) by ball radius
    c.z += 0.022;
    return c;
  }
  return new THREE.Vector3(-0.03, -(lengthMeters - gripFromButt) + 0.025, 0.022);
}

export class SwingStage {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private callbacks: SwingStageCallbacks;
  private base: string;
  private backdropMesh: THREE.Mesh;

  private club: ClubId = 'driver';
  private view: CameraView = 'face';
  private playing = true;
  private speed = 1.0;
  private progress = 0.0;
  private cycleDuration = 2.6;

  private rafId = 0;
  private lastTime = 0;
  private destroyed = false;
  private active = true;

  private cameraLerpActive = false;
  private desiredCamPos = new THREE.Vector3();
  private desiredTarget = new THREE.Vector3();

  private ballMesh!: THREE.Mesh;
  private teeMesh!: THREE.Mesh;
  private markerGroup!: THREE.Group;
  private putterGateGroup!: THREE.Group;
  private ironDivotRing!: THREE.Mesh;
  private driverArcLine!: THREE.Line;
  private markerPos = new THREE.Vector3(CLUBS.driver.ballX, 0, CLUBS.driver.ballZ);

  private fallbackClubRig = new THREE.Group();
  private proceduralClubs: Record<ClubId, THREE.Group>;
  private arcRibbon!: THREE.Line;

  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;
  private characterRoot: THREE.Object3D | null = null;
  private handBone: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private clipActions: Partial<Record<ClubId, THREE.AnimationAction>> = {};
  private swingWindows: Partial<Record<ClubId, SwingWindow>> = {};
  private clubRootPoses: Partial<Record<ClubId, ClubRootPose>> = {};
  private impactTargets: Partial<Record<ClubId, ImpactTarget>> = {};
  /** DLE-8 grip-pivot club corrections (world-space delta rotation + length scale). */
  private clubCorrections: Partial<
    Record<
      ClubId,
      {
        setupQ: THREE.Quaternion;
        setupS: number;
        impactQ: THREE.Quaternion;
        impactS: number;
        setupClip: number;
        topClip: number;
        impactClip: number;
        finishClip: number;
      }
    >
  > = {};
  private clubSceneBase = new Map<THREE.Object3D, { q: THREE.Quaternion; s: THREE.Vector3 }>();
  private loadedClubs: Partial<Record<ClubId, THREE.Object3D>> = {};
  private loadedClubScenes: Partial<Record<ClubId, THREE.Object3D>> = {};
  private clubHeadLocalCenters: Partial<Record<ClubId, THREE.Vector3>> = {};
  private usingBakedGlb = false;

  private resizeObserver: ResizeObserver;

  constructor(canvas: HTMLCanvasElement, base: string, callbacks: SwingStageCallbacks = {}) {
    this.base = base.endsWith('/') ? base : base + '/';
    this.callbacks = callbacks;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#dce8e4');
    this.backdropMesh = createStudioBackdropMesh();
    this.scene.add(this.backdropMesh);

    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    const isPortrait = w / h < 0.78;
    this.camera = new THREE.PerspectiveCamera(isPortrait ? 43 : 35, w / h, 0.05, 60);
    const initialPreset = getCameraPreset('face', isPortrait);
    this.camera.position.copy(initialPreset.pos);
    this.desiredCamPos.copy(initialPreset.pos);
    this.desiredTarget.copy(initialPreset.target);
    this.renderer.setSize(w, h, false);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(initialPreset.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.65;
    this.controls.maxDistance = 6.8;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = 1.48;
    this.controls.addEventListener('start', () => {
      this.cameraLerpActive = false;
    });
    this.controls.update();

    this.setupLights();
    this.setupStageEnvironment();

    this.proceduralClubs = {
      driver: buildProceduralClub('driver'),
      iron: buildProceduralClub('iron'),
      putter: buildProceduralClub('putter'),
    };
    for (const id of ['driver', 'iron', 'putter'] as ClubId[]) {
      this.proceduralClubs[id].visible = id === this.club;
      this.fallbackClubRig.add(this.proceduralClubs[id]);
    }
    this.scene.add(this.fallbackClubRig);

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath(this.base + 'assets/draco/');
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    this.loadHDRI();
    this.tryLoadBakedModels();
    this.applyClubVisuals(true);
    this.updateSwingPose(this.progress);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(canvas.parentElement || canvas);
    window.addEventListener('resize', this.handleResize);

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private setupLights(): void {
    const key = new THREE.DirectionalLight(0xfff8eb, 2.25);
    key.position.set(3.0, 5.8, 3.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 16;
    const d = 2.4;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.014;
    key.shadow.radius = 2.6;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xe4f3ff, 0.78);
    rim.position.set(-3.2, 3.2, -3.0);
    this.scene.add(rim);

    const fill = new THREE.DirectionalLight(0xf6faf8, 0.42);
    fill.position.set(-2.4, 2.0, 3.4);
    this.scene.add(fill);

    const hemi = new THREE.HemisphereLight(0xf0f7ff, 0x385740, 0.76);
    this.scene.add(hemi);
  }

  private setupStageEnvironment(): void {
    const { map, bumpMap } = createStripedTurfTextures();
    const turfRadius = 2.35;
    const turfTop = new THREE.Mesh(
      new THREE.CylinderGeometry(turfRadius, turfRadius, 0.04, 72),
      new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.006,
        roughness: 0.86,
        metalness: 0.02,
      }),
    );
    turfTop.position.y = -0.02;
    turfTop.receiveShadow = true;
    this.scene.add(turfTop);

    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(turfRadius + 0.035, turfRadius + 0.068, 0.096, 72),
      new THREE.MeshStandardMaterial({ color: 0x222c27, roughness: 0.36, metalness: 0.65 }),
    );
    bezel.position.y = -0.052;
    bezel.receiveShadow = true;
    this.scene.add(bezel);

    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(turfRadius + 0.036, 0.0035, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0x3dc47e, transparent: true, opacity: 0.52 }),
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = -0.004;
    this.scene.add(rimRing);

    this.markerGroup = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.052, 0.062, 48),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.0028;
    this.markerGroup.add(outerRing);

    const innerGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.050, 48),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.16 }),
    );
    innerGlow.rotation.x = -Math.PI / 2;
    innerGlow.position.y = 0.0022;
    this.markerGroup.add(innerGlow);

    const teeMat = new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.48, metalness: 0.04 });
    this.teeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0022, 1.0, 16), teeMat);
    this.teeMesh.scale.y = 0.056;
    this.teeMesh.position.y = 0.028;
    this.teeMesh.castShadow = true;
    this.markerGroup.add(this.teeMesh);

    this.ironDivotRing = new THREE.Mesh(
      new THREE.RingGeometry(0.024, 0.032, 32),
      new THREE.MeshBasicMaterial({ color: 0xf4f6f3, transparent: true, opacity: 0.65, side: THREE.DoubleSide }),
    );
    this.ironDivotRing.rotation.x = -Math.PI / 2;
    this.ironDivotRing.position.set(0.11, 0.0026, 0);
    this.markerGroup.add(this.ironDivotRing);

    this.putterGateGroup = new THREE.Group();
    const gateMat = new THREE.MeshStandardMaterial({ color: 0xe6ecef, roughness: 0.25, metalness: 0.85 });
    for (const gz of [-0.038, 0.038]) {
      const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.003, 0.055, 14), gateMat);
      peg.position.set(0.32, 0.027, gz);
      peg.castShadow = true;
      this.putterGateGroup.add(peg);
    }
    const puttLine = new THREE.Mesh(
      new THREE.PlaneGeometry(0.75, 0.005),
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.55 }),
    );
    puttLine.rotation.x = -Math.PI / 2;
    puttLine.position.set(0.37, 0.0024, 0);
    this.putterGateGroup.add(puttLine);
    this.markerGroup.add(this.putterGateGroup);

    const arcPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const s = i / 24;
      const x = -0.18 + s * 0.54;
      const y = 0.042 + Math.pow(Math.max(0, x + 0.08), 1.45) * 0.24;
      arcPts.push(new THREE.Vector3(x, y, 0));
    }
    this.driverArcLine = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(arcPts),
      new THREE.LineBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.48 }),
    );
    this.markerGroup.add(this.driverArcLine);
    this.scene.add(this.markerGroup);

    const dimpleBump = createBallDimpleTexture();
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.02135, 36, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.18,
        metalness: 0.02,
        clearcoat: 0.9,
        clearcoatRoughness: 0.12,
        bumpMap: dimpleBump,
        bumpScale: 0.0016,
      }),
    );
    this.ballMesh.castShadow = true;
    this.scene.add(this.ballMesh);

    const ribbonGeo = new THREE.BufferGeometry();
    ribbonGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
    this.arcRibbon = new THREE.Line(
      ribbonGeo,
      new THREE.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.34 }),
    );
    this.scene.add(this.arcRibbon);
  }

  private loadHDRI(): void {
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    const rgbe = new RGBELoader();
    rgbe.load(
      this.base + 'assets/env/meadow_2_2k.hdr',
      (texture) => {
        if (this.destroyed) {
          texture.dispose();
          pmrem.dispose();
          return;
        }
        texture.mapping = THREE.EquirectangularReflectionMapping;
        const envRT = pmrem.fromEquirectangular(texture);
        this.scene.environment = envRT.texture;
        this.scene.environmentIntensity = 0.88;
        this.scene.background = envRT.texture;
        this.scene.backgroundBlurriness = 0.22;
        this.scene.backgroundIntensity = 0.96;
        this.backdropMesh.visible = false;
        texture.dispose();
        pmrem.dispose();
      },
      undefined,
      () => {
        pmrem.dispose();
      },
    );
  }

  private async tryLoadBakedModels(): Promise<void> {
    try {
      const res = await fetch(this.base + 'assets/models/manifest.json', { cache: 'no-store' });
      if (!res.ok) return;
      const manifest = (await res.json()) as ModelsManifestV4;
      const charFile = manifest.character?.file;
      if (manifest.ready === false || !charFile) return;

      const charGltf = await this.gltfLoader.loadAsync(this.base + 'assets/models/' + charFile);
      if (this.destroyed) return;

      this.characterRoot = charGltf.scene;
      this.characterRoot.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.frustumCulled = false;
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach(normalizeMaterialForStudio);
          } else if (mesh.material) {
            normalizeMaterialForStudio(mesh.material);
          }
        }
      });
      this.scene.add(this.characterRoot);

      const animationsMap = manifest.animations || {};
      if (charGltf.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(this.characterRoot);
        for (const id of ['driver', 'iron', 'putter'] as ClubId[]) {
          const animKey = CLUB_ANIM_KEYS[id];
          const animSpec = animationsMap[animKey];
          const found =
            charGltf.animations.find((c) => c.name === animKey) ||
            charGltf.animations.find((c) => c.name.toLowerCase().includes(animKey.toLowerCase())) ||
            charGltf.animations[0];
          if (found) {
            const action = this.mixer.clipAction(found);
            action.setLoop(THREE.LoopRepeat, Infinity);
            this.clipActions[id] = action;

            const cps = animSpec?.checkpoints;
            if (cps) {
              const startNorm = cps.setup.normalized;
              const endNorm = cps.finish.normalized;
              const span = Math.max(0.001, endNorm - startNorm);
              const dur = found.duration || animSpec.duration_sec || 1;
              this.swingWindows[id] = {
                startNorm,
                endNorm,
                durationSec: Math.max(1.65, span * dur * 1.15),
                checkpoints: {
                  setup: 0.0,
                  top: Math.max(0, Math.min(1, (cps.top.normalized - startNorm) / span)),
                  impact: Math.max(0, Math.min(1, (cps.impact.normalized - startNorm) / span)),
                  finish: 1.0,
                },
              };
            }
          }
        }
      }

      const rawBoneName = manifest.character?.rightHandBone || 'mixamorig:RightHand';
      this.handBone = findBoneByName(this.characterRoot, rawBoneName) || this.characterRoot;

      const clubAssets = manifest.clubs?.assets || {};
      for (const id of ['driver', 'iron', 'putter'] as ClubId[]) {
        const assetSpec = clubAssets[id];
        const animSpec = animationsMap[CLUB_ANIM_KEYS[id]];
        if (!assetSpec?.file) continue;
        try {
          const clubGltf = await this.gltfLoader.loadAsync(this.base + 'assets/models/' + assetSpec.file);
          if (this.destroyed) return;
          clubGltf.scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (mesh.isMesh) {
              mesh.castShadow = true;
              mesh.receiveShadow = true;
              mesh.frustumCulled = false;
              if (Array.isArray(mesh.material)) {
                mesh.material.forEach(normalizeMaterialForStudio);
              } else if (mesh.material) {
                normalizeMaterialForStudio(mesh.material);
              }
            }
          });

          this.clubHeadLocalCenters[id] = computeClubHeadLocalCenter(
            clubGltf.scene,
            assetSpec.lengthMeters,
            assetSpec.gripSocketFromButtMeters,
          );

          const socket = new THREE.Group();
          socket.name = 'ClubSocket_' + id;
          const rigid = animSpec?.club_local_threejs_rigid;
          if (rigid) {
            socket.position.set(
              rigid.bone_child_position_raw[0],
              rigid.bone_child_position_raw[1],
              rigid.bone_child_position_raw[2],
            );
            socket.quaternion.set(
              rigid.quaternion_xyzw[0],
              rigid.quaternion_xyzw[1],
              rigid.quaternion_xyzw[2],
              rigid.quaternion_xyzw[3],
            );
            socket.scale.setScalar(rigid.bone_child_scale_compensation);
          }
          socket.visible = id === this.club;
          socket.add(clubGltf.scene);
          this.handBone.add(socket);
          this.loadedClubs[id] = socket;
          this.loadedClubScenes[id] = clubGltf.scene;
        } catch {
          // Individual club GLB optional
        }
      }

      this.calibratePerClubPosesAndImpact(manifest);

      this.usingBakedGlb = true;
      this.fallbackClubRig.visible = false;
      this.arcRibbon.visible = false;
      this.activateBakedClub(this.club);
      this.applyCameraForCurrentView(false);
      this.updateSwingPose(this.progress);
      this.callbacks.onCheckpointsChange?.(this.getCheckpoints());

      (window as unknown as Record<string, unknown>).__V4_STAGE_DEBUG__ = {
        usingBakedGlb: true,
        handBoneName: this.handBone?.name || null,
        loadedClubs: Object.keys(this.loadedClubs),
        clubRootPoses: this.clubRootPoses,
        impactTargets: this.impactTargets,
        checkpoints: Object.fromEntries(
          (['driver', 'iron', 'putter'] as ClubId[]).map((id) => [
            id,
            this.swingWindows[id]?.checkpoints || DEFAULT_CHECKPOINTS,
          ]),
        ),
        setCameraViewImmediate: (view: CameraView) => {
          this.view = view;
          this.applyCameraForCurrentView(false);
          this.controls.update();
          this.renderer.render(this.scene, this.camera);
        },
        forceRender: () => {
          this.controls.update();
          this.renderer.render(this.scene, this.camera);
        },
      };
    } catch (err) {
      console.error('[SwingStage] Failed to load baked models:', err);
    }
  }

  private calibratePerClubPosesAndImpact(manifest: ModelsManifestV4): void {
    if (!this.characterRoot || !this.mixer) return;
    const animationsMap = manifest.animations || {};

    const lShoulder = findBoneByName(this.characterRoot, 'mixamorig:LeftShoulder') ||
      findBoneByName(this.characterRoot, 'mixamorig:LeftUpLeg');
    const rShoulder = findBoneByName(this.characterRoot, 'mixamorig:RightShoulder') ||
      findBoneByName(this.characterRoot, 'mixamorig:RightUpLeg');
    const hips = findBoneByName(this.characterRoot, 'mixamorig:Hips');

    const up = new THREE.Vector3(0, 1, 0);
    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();
    const pH = new THREE.Vector3();
    const shoulderAxis = new THREE.Vector3();
    const facing = new THREE.Vector3();
    const toClub = new THREE.Vector3();
    const headWorld = new THREE.Vector3();
    const tmpQuat = new THREE.Quaternion();
    const tmpFace = new THREE.Vector3();

    for (const id of ['driver', 'iron', 'putter'] as ClubId[]) {
      const action = this.clipActions[id];
      const animSpec = animationsMap[CLUB_ANIM_KEYS[id]];
      const clubScene = this.loadedClubScenes[id];
      const headLocal = this.clubHeadLocalCenters[id];
      if (!action || !animSpec || !clubScene || !headLocal) continue;

      // Reset root transform before measuring
      this.characterRoot.position.set(0, 0, 0);
      this.characterRoot.rotation.set(0, 0, 0);

      for (const a of Object.values(this.clipActions)) a?.stop();
      for (const [cid, sock] of Object.entries(this.loadedClubs)) {
        if (sock) sock.visible = cid === id;
      }

      action.reset();
      action.play();
      const clipDur = action.getClip().duration || animSpec.duration_sec || 1;
      action.time = animSpec.checkpoints.setup.normalized * clipDur;
      this.mixer.update(0);
      this.characterRoot.updateMatrixWorld(true);

      // Compute facing direction from shoulder axis + clubhead direction
      let rotY = 0;
      if (lShoulder && rShoulder && hips) {
        lShoulder.getWorldPosition(pL);
        rShoulder.getWorldPosition(pR);
        hips.getWorldPosition(pH);
        headWorld.copy(headLocal).applyMatrix4(clubScene.matrixWorld);

        shoulderAxis.subVectors(pL, pR);
        shoulderAxis.y = 0;
        if (shoulderAxis.lengthSq() > 1e-6) {
          shoulderAxis.normalize();
          facing.crossVectors(up, shoulderAxis).normalize();
          toClub.subVectors(headWorld, pH);
          toClub.y = 0;
          if (facing.dot(toClub) < 0) {
            facing.negate();
          }
          // Rotate so Remy faces +Z
          rotY = -Math.atan2(facing.x, facing.z);
        }
      }

      this.characterRoot.rotation.set(0, rotY, 0);
      this.characterRoot.updateMatrixWorld(true);

      // Hide clubs temporarily to measure Remy's exact stance center & sole min.y
      for (const sock of Object.values(this.loadedClubs)) {
        if (sock) sock.visible = false;
      }
      // Measure Remy's body only: club sockets hang off the hand bone, and Box3.setFromObject
      // includes hidden objects, so an inactive/active club would skew the stance center
      // (the Iron/Chip club pulled the box left and pushed Remy toward the right edge).
      const remyBox = new THREE.Box3();
      const clubSockets = new Set<THREE.Object3D>(
        Object.values(this.loadedClubs).filter((s): s is THREE.Object3D => Boolean(s)),
      );
      const expandBody = (obj: THREE.Object3D) => {
        if (clubSockets.has(obj)) return;
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          const skinned = obj as THREE.SkinnedMesh;
          if (skinned.isSkinnedMesh) skinned.computeBoundingBox();
          else mesh.geometry.computeBoundingBox();
          const bb = skinned.isSkinnedMesh ? skinned.boundingBox : mesh.geometry.boundingBox;
          if (bb) remyBox.union(bb.clone().applyMatrix4(mesh.matrixWorld));
        }
        for (const child of obj.children) expandBody(child);
      };
      expandBody(this.characterRoot);
      if (remyBox.isEmpty()) remyBox.setFromObject(this.characterRoot);
      const center = new THREE.Vector3();
      remyBox.getCenter(center);
      const posX = -center.x;
      const posY = isFinite(remyBox.min.y) ? -remyBox.min.y : 0;
      const posZ = -center.z;

      this.clubRootPoses[id] = { posX, posY, posZ, rotY };
      this.characterRoot.position.set(posX, posY, posZ);

      // --- DLE-8: lock ball placement + impact frame to the real clubhead path ---
      for (const [cid, sock] of Object.entries(this.loadedClubs)) {
        if (sock) sock.visible = cid === id;
      }
      const win = this.swingWindows[id];
      this.characterRoot.updateMatrixWorld(true);
      const pts = this.collectClubLocalPoints(clubScene);

      // Setup: clubface normal (horizontal) defines the target direction.
      action.time = animSpec.checkpoints.setup.normalized * clipDur;
      this.mixer.update(0);
      this.characterRoot.updateMatrixWorld(true);
      clubScene.getWorldQuaternion(tmpQuat);
      const setupFace = new THREE.Vector3(0, 0, 1).applyQuaternion(tmpQuat);
      setupFace.y = 0;
      if (setupFace.lengthSq() < 1e-4) setupFace.set(1, 0, 0);
      setupFace.normalize();
      // One shared target direction for all three clubs: +X (viewer's right, lead side).
      if (setupFace.x < 0) setupFace.negate();
      const setupSample = this.sampleClubContact(clubScene, pts, setupFace);

      // Impact frame: lowest sole point of the clubhead on the downswing (top -> finish).
      const topNorm = animSpec.checkpoints.top.normalized;
      const finNorm = animSpec.checkpoints.finish.normalized;
      const setupNorm = animSpec.checkpoints.setup.normalized;
      let bestNorm = animSpec.checkpoints.impact.normalized;
      let bestY = Infinity;
      const steps = 240;
      for (let sIdx = 0; sIdx <= steps; sIdx++) {
        const candNorm = topNorm + (sIdx / steps) * (finNorm - topNorm);
        action.time = candNorm * clipDur;
        this.mixer.update(0);
        this.characterRoot.updateMatrixWorld(true);
        const smp = this.sampleClubContact(clubScene, pts, setupFace);
        if (smp.soleY < bestY) {
          bestY = smp.soleY;
          bestNorm = candNorm;
        }
      }
      if (id === 'putter') {
        // Putter impact = the frame where the putter head returns to its address spot behind the ball.
        let bestD = Infinity;
        for (let sIdx = 0; sIdx <= steps; sIdx++) {
          const candNorm = topNorm + (sIdx / steps) * (finNorm - topNorm);
          action.time = candNorm * clipDur;
          this.mixer.update(0);
          this.characterRoot.updateMatrixWorld(true);
          const smp = this.sampleClubContact(clubScene, pts, setupFace);
          const dd = Math.hypot(smp.sole.x - setupSample.sole.x, smp.sole.z - setupSample.sole.z);
          if (dd < bestD && smp.soleY < 0.03) {
            bestD = dd;
            bestNorm = candNorm;
          }
        }
      }

      // --- DLE-8: grip-pivot correction so the head meets one shared ball spot ---
      // The baked Chip clip never returns the iron to the turf inside the swing window,
      // and the Drive head sits on the trail side of centre at address, so each club is
      // rotated (and, only where the arc cannot reach, re-lengthed slightly) about its
      // grip socket. The grip stays in the hands.
      const ballR = 0.02135;
      const soleTarget: Record<ClubId, THREE.Vector3> = {
        driver: new THREE.Vector3(0.18, 0.05, 0.81),
        iron: new THREE.Vector3(0.07, 0.012, 0.24),
        putter: new THREE.Vector3(0.005, 0.0, 0.35),
      };
      const solve = (clipNorm: number) => {
        action.time = clipNorm * clipDur;
        this.mixer!.update(0);
        this.characterRoot!.updateMatrixWorld(true);
        const smp = this.sampleClubContact(clubScene, pts, setupFace);
        const pivot = clubScene.getWorldPosition(new THREE.Vector3());
        const v0 = smp.sole.clone().sub(pivot);
        const v1 = soleTarget[id].clone().sub(pivot);
        const q = new THREE.Quaternion().setFromUnitVectors(v0.clone().normalize(), v1.clone().normalize());
        return { q, s: v1.length() / Math.max(1e-4, v0.length()), pivot, sole: smp.sole.clone() };
      };
      const cSetup = solve(setupNorm);
      const cImpact = solve(bestNorm);
      this.clubCorrections[id] = {
        setupQ: cSetup.q,
        setupS: cSetup.s,
        impactQ: cImpact.q,
        impactS: cImpact.s,
        setupClip: setupNorm,
        topClip: topNorm,
        impactClip: bestNorm,
        finishClip: finNorm,
      };
      if (!this.clubSceneBase.has(clubScene)) {
        this.clubSceneBase.set(clubScene, { q: clubScene.quaternion.clone(), s: clubScene.scale.clone() });
      }

      if (win) {
        const span = Math.max(0.001, win.endNorm - win.startNorm);
        win.checkpoints.impact = Math.max(0, Math.min(1, (bestNorm - win.startNorm) / span));
      }

      // Ball sits just ahead of the corrected sole, along the shared +X target line.
      const fwd = id === 'driver' ? 0.045 : id === 'iron' ? 0.035 : 0.03;
      this.impactTargets[id] = {
        x: soleTarget[id].x + setupFace.x * fwd,
        y: id === 'driver' ? 0.085 : ballR,
        z: soleTarget[id].z + setupFace.z * fwd,
        dirX: setupFace.x,
        dirZ: setupFace.z,
      };
      void tmpFace;
    }
  }

  /** Rotate/scale the club about its grip socket toward the calibrated contact correction. */
  private applyClubCorrection(clubId: ClubId, clipNorm: number): void {
    const clubScene = this.loadedClubScenes[clubId];
    const corr = this.clubCorrections[clubId];
    if (!clubScene || !corr) return;
    const base = this.clubSceneBase.get(clubScene);
    if (!base) return;
    clubScene.quaternion.copy(base.q);
    clubScene.scale.copy(base.s);
    const smooth = (u: number) => {
      const k = Math.max(0, Math.min(1, u));
      return k * k * (3 - 2 * k);
    };
    let q = new THREE.Quaternion();
    let sc = 1;
    if (clipNorm <= corr.setupClip) {
      q = corr.setupQ.clone();
      sc = corr.setupS;
    } else if (clipNorm < corr.topClip) {
      const u = smooth((clipNorm - corr.setupClip) / Math.max(1e-4, corr.topClip - corr.setupClip));
      q = corr.setupQ.clone().slerp(new THREE.Quaternion(), u);
      sc = corr.setupS + (1 - corr.setupS) * u;
    } else if (clipNorm <= corr.impactClip) {
      const u = smooth((clipNorm - corr.topClip) / Math.max(1e-4, corr.impactClip - corr.topClip));
      q = new THREE.Quaternion().slerp(corr.impactQ, u);
      sc = 1 + (corr.impactS - 1) * u;
    } else {
      const u = smooth((clipNorm - corr.impactClip) / Math.max(1e-4, corr.finishClip - corr.impactClip));
      q = corr.impactQ.clone().slerp(new THREE.Quaternion(), u);
      sc = corr.impactS + (1 - corr.impactS) * u;
    }
    if (q.w > 0.999999 && Math.abs(sc - 1) < 1e-5) {
      clubScene.updateMatrixWorld(true);
      return;
    }
    // Express the world-space delta in the club scene's parent space.
    const parent = clubScene.parent;
    clubScene.updateMatrixWorld(true);
    const parentQ = new THREE.Quaternion();
    if (parent) parent.getWorldQuaternion(parentQ);
    const localDelta = parentQ.clone().invert().multiply(q).multiply(parentQ);
    clubScene.quaternion.copy(localDelta.multiply(base.q));
    clubScene.scale.set(base.s.x * sc, base.s.y * sc, base.s.z * sc);
    clubScene.updateMatrixWorld(true);
  }

  private collectClubLocalPoints(clubScene: THREE.Object3D): THREE.Vector3[] {
    clubScene.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(clubScene.matrixWorld).invert();
    const pts: THREE.Vector3[] = [];
    const m = new THREE.Matrix4();
    clubScene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      const pos = mesh.geometry.getAttribute('position');
      if (!pos) return;
      m.multiplyMatrices(inv, mesh.matrixWorld);
      for (let i = 0; i < pos.count; i++) {
        pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(m));
      }
    });
    return pts;
  }

  /** Lowest club vertex (sole) and the forward-most head vertex along the target direction. */
  private sampleClubContact(
    clubScene: THREE.Object3D,
    pts: THREE.Vector3[],
    dir: THREE.Vector3,
  ): { soleY: number; face: THREE.Vector3; sole: THREE.Vector3 } {
    const w: THREE.Vector3[] = [];
    let soleY = Infinity;
    const c = new THREE.Vector3();
    for (const lp of pts) {
      c.copy(lp).applyMatrix4(clubScene.matrixWorld);
      w.push(c.clone());
      if (c.y < soleY) soleY = c.y;
    }
    // Head vertices = those within 12 cm of the sole (excludes shaft & grip).
    let best = -Infinity;
    const face = new THREE.Vector3();
    let sx = 0;
    let sz = 0;
    let n = 0;
    for (const p of w) {
      if (p.y > soleY + 0.12) continue;
      const proj = p.x * dir.x + p.z * dir.z;
      if (proj > best) {
        best = proj;
        face.copy(p);
      }
      if (p.y < soleY + 0.012) {
        sx += p.x;
        sz += p.z;
        n++;
      }
    }
    const sole = new THREE.Vector3(n ? sx / n : face.x, soleY, n ? sz / n : face.z);
    // Use sole centre for lateral (z) alignment, face-front for target-axis position.
    const lateral = new THREE.Vector3(-dir.z, 0, dir.x);
    const lat = sole.x * lateral.x + sole.z * lateral.z;
    const along = face.x * dir.x + face.z * dir.z;
    face.set(dir.x * along + lateral.x * lat, face.y, dir.z * along + lateral.z * lat);
    return { soleY, face, sole };
  }

  private activateBakedClub(clubId: ClubId): void {
    const pose = this.clubRootPoses[clubId];
    if (this.characterRoot && pose) {
      this.characterRoot.position.set(pose.posX, pose.posY, pose.posZ);
      this.characterRoot.rotation.set(0, pose.rotY, 0);
    }

    for (const id of ['driver', 'iron', 'putter'] as ClubId[]) {
      const m = this.loadedClubs[id];
      if (m) m.visible = id === clubId;
      const a = this.clipActions[id];
      if (a) {
        if (id === clubId) {
          a.reset();
          a.play();
        } else {
          a.stop();
        }
      }
    }
    const win = this.swingWindows[clubId];
    if (win) {
      this.cycleDuration = win.durationSec;
    }
    this.snapMarkerToClub(clubId);
  }

  private snapMarkerToClub(clubId: ClubId): void {
    const target = this.impactTargets[clubId];
    if (target) {
      this.markerPos.set(target.x, 0, target.z);
      this.markerGroup.position.copy(this.markerPos);
      this.markerGroup.rotation.y = Math.atan2(-target.dirZ, target.dirX);
      if (clubId === 'driver') {
        const teeH = Math.max(0.032, Math.min(0.16, target.y - 0.02135));
        this.teeMesh.scale.y = teeH;
        this.teeMesh.position.y = teeH * 0.5;
      }
    } else {
      const spec = CLUBS[clubId];
      this.markerPos.set(spec.ballX, 0, spec.ballZ);
      this.markerGroup.position.copy(this.markerPos);
      this.markerGroup.rotation.y = 0;
    }
  }

  public getCheckpoints(): Record<CheckpointId, number> {
    return this.swingWindows[this.club]?.checkpoints || DEFAULT_CHECKPOINTS;
  }

  public setClub(club: ClubId): void {
    if (this.club === club) return;
    this.club = club;
    this.applyClubVisuals(false);
    if (this.usingBakedGlb) {
      this.activateBakedClub(club);
      this.callbacks.onCheckpointsChange?.(this.getCheckpoints());
    }
    this.updateSwingPose(this.progress);
  }

  private applyClubVisuals(snapMarker: boolean): void {
    if (snapMarker) {
      this.snapMarkerToClub(this.club);
    }
    this.teeMesh.visible = this.club === 'driver';
    this.driverArcLine.visible = this.club === 'driver';
    this.ironDivotRing.visible = this.club === 'iron';
    this.putterGateGroup.visible = this.club === 'putter';

    for (const id of ['driver', 'iron', 'putter'] as ClubId[]) {
      this.proceduralClubs[id].visible = id === this.club;
    }
    this.rebuildSwingArcRibbon();
  }

  private rebuildSwingArcRibbon(): void {
    const pos = this.arcRibbon.geometry.getAttribute('position') as THREE.BufferAttribute;
    const steps = pos.count;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      const head = this.sampleProceduralHeadPosition(t);
      pos.setXYZ(i, head.x, head.y, head.z);
    }
    pos.needsUpdate = true;
  }

  private sampleSwingAngle(t: number): number {
    const isPutter = this.club === 'putter';
    const maxBack = isPutter ? -0.34 : this.club === 'driver' ? -2.28 : -1.96;
    const maxFwd = isPutter ? 0.38 : this.club === 'driver' ? 2.18 : 1.92;

    if (t <= 0.36) {
      const u = t / 0.36;
      const ease = u * u * (3 - 2 * u);
      return maxBack * ease;
    }
    if (t <= 0.68) {
      const u = (t - 0.36) / 0.32;
      const ease = u * u * (2.6 - 1.6 * u);
      return maxBack * (1 - ease);
    }
    const u = (t - 0.68) / 0.32;
    const ease = 1 - Math.pow(1 - u, 2.2);
    return maxFwd * ease;
  }

  private sampleProceduralHeadPosition(t: number): THREE.Vector3 {
    const spec = CLUBS[this.club];
    const theta = this.sampleSwingAngle(t);
    const r = spec.shaftLength;
    const planeTilt = this.club === 'putter' ? 0.24 : this.club === 'driver' ? 0.64 : 0.52;
    const hubX = spec.ballX;
    const hubY = spec.teeHeight + 0.032 + Math.cos(planeTilt) * r;
    const hubZ = -Math.sin(planeTilt) * r;

    const localX = Math.sin(theta) * r;
    const localY = -Math.cos(theta) * r * Math.cos(planeTilt);
    const localZ = Math.cos(theta) * r * Math.sin(planeTilt);
    return new THREE.Vector3(hubX + localX, Math.max(0.025, hubY + localY), hubZ + localZ);
  }

  private updateSwingPose(t: number): void {
    const spec = CLUBS[this.club];

    if (this.usingBakedGlb && this.mixer) {
      const action = this.clipActions[this.club];
      const win = this.swingWindows[this.club];
      if (action) {
        const dur = action.getClip().duration || 1;
        const clipNorm = win ? win.startNorm + t * (win.endNorm - win.startNorm) : t;
        action.time = Math.max(0, Math.min(dur - 1e-4, clipNorm * dur));
        this.mixer.update(0);
        this.applyClubCorrection(this.club, clipNorm);
      }
    } else {
      const theta = this.sampleSwingAngle(t);
      const r = spec.shaftLength;
      const planeTilt = this.club === 'putter' ? 0.24 : this.club === 'driver' ? 0.64 : 0.52;
      const hubX = spec.ballX;
      const hubY = spec.teeHeight + 0.032 + Math.cos(planeTilt) * r;
      const hubZ = -Math.sin(planeTilt) * r;

      this.fallbackClubRig.position.set(hubX, hubY, hubZ);
      this.fallbackClubRig.rotation.set(-planeTilt, 0, theta);
    }

    const impactT = this.getCheckpoints().impact;
    const impactTarget = this.impactTargets[this.club];
    const baseX = impactTarget ? impactTarget.x : this.markerPos.x;
    const baseZ = impactTarget ? impactTarget.z : spec.ballZ;
    const dirX = impactTarget ? impactTarget.dirX : 1;
    const dirZ = impactTarget ? impactTarget.dirZ : 0;
    const ballBaseY =
      this.club === 'driver'
        ? impactTarget
          ? Math.max(0.053, Math.min(0.18, impactTarget.y))
          : spec.teeHeight + 0.02135
        : 0.02135;

    if (t <= impactT + 0.005) {
      this.ballMesh.position.set(baseX, ballBaseY, baseZ);
    } else {
      const postSpan = Math.max(0.05, 1.0 - impactT);
      const u = Math.min(1, (t - impactT) / postSpan);
      if (this.club === 'putter') {
        this.ballMesh.position.set(baseX + dirX * u * 0.78, ballBaseY, baseZ + dirZ * u * 0.78);
      } else {
        const dist = this.club === 'driver' ? 1.55 : 1.15;
        const height = this.club === 'driver' ? 0.56 : 0.42;
        this.ballMesh.position.set(
          baseX + dirX * u * dist,
          ballBaseY + Math.sin(u * Math.PI * 0.68) * height,
          baseZ + dirZ * u * dist,
        );
      }
    }
  }

  private applyCameraForCurrentView(smooth: boolean): void {
    const isPortrait = this.camera.aspect < 0.78;
    const preset = getCameraPreset(this.view, isPortrait);
    this.desiredCamPos.copy(preset.pos);
    this.desiredTarget.copy(preset.target);
    if (smooth) {
      this.cameraLerpActive = true;
    } else {
      this.cameraLerpActive = false;
      this.camera.position.copy(preset.pos);
      this.controls.target.copy(preset.target);
    }
  }

  public setCameraView(view: CameraView): void {
    this.view = view;
    this.applyCameraForCurrentView(true);
  }

  public getCameraView(): CameraView {
    return this.view;
  }

  public setPlaying(playing: boolean): void {
    if (this.playing === playing) return;
    this.playing = playing;
    this.callbacks.onPlayStateChange?.(this.playing);
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public setSpeed(speed: number): void {
    this.speed = speed;
  }

  public setProgress(t: number): void {
    this.progress = Math.max(0, Math.min(1, t));
    this.updateSwingPose(this.progress);
    this.callbacks.onProgress?.(this.progress);
  }

  public setActive(active: boolean): void {
    this.active = active;
    if (active) {
      this.lastTime = performance.now();
      this.handleResize();
    }
  }

  private handleResize = (): void => {
    const parent = this.renderer.domElement.parentElement;
    const w = Math.max(1, parent?.clientWidth || window.innerWidth);
    const h = Math.max(1, parent?.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.78 ? 43 : 35;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.applyCameraForCurrentView(false);
  };

  private tick = (now: number): void => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.tick);
    if (!this.active) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.usingBakedGlb) {
      const targetX = CLUBS[this.club].ballX;
      if (Math.abs(this.markerPos.x - targetX) > 0.0005) {
        this.markerPos.x += (targetX - this.markerPos.x) * Math.min(1, 1 - Math.exp(-12 * dt));
        this.markerGroup.position.x = this.markerPos.x;
      }
    }

    if (this.playing) {
      this.progress = (this.progress + (dt * this.speed) / this.cycleDuration) % 1.0;
      this.updateSwingPose(this.progress);
      this.callbacks.onProgress?.(this.progress);
    }

    if (this.cameraLerpActive) {
      const k = 1 - Math.exp(-7.5 * dt);
      this.camera.position.lerp(this.desiredCamPos, k);
      this.controls.target.lerp(this.desiredTarget, k);
      if (
        this.camera.position.distanceTo(this.desiredCamPos) < 0.008 &&
        this.controls.target.distanceTo(this.desiredTarget) < 0.008
      ) {
        this.cameraLerpActive = false;
      }
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.resizeObserver.disconnect();
    window.removeEventListener('resize', this.handleResize);
    this.controls.dispose();
    this.dracoLoader.dispose();
    this.renderer.dispose();
  }
}
