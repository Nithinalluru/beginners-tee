import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { CLUBS, type CameraView, type ClubId } from './data';

interface ModelsManifest {
  ready: boolean;
  character?: string | null;
  clubs?: Partial<Record<ClubId, string>>;
  clips?: Partial<Record<ClubId, string>>;
}

export interface SwingStageCallbacks {
  onProgress?: (t: number) => void;
  onPlayStateChange?: (playing: boolean) => void;
}

const CAMERA_PRESETS: Record<CameraView, { pos: THREE.Vector3; target: THREE.Vector3 }> = {
  face: {
    pos: new THREE.Vector3(0.08, 1.04, 2.82),
    target: new THREE.Vector3(0.06, 0.56, -0.15),
  },
  dtl: {
    pos: new THREE.Vector3(-2.55, 1.06, 0.36),
    target: new THREE.Vector3(0.24, 0.44, 0.02),
  },
  orbit: {
    pos: new THREE.Vector3(1.52, 1.44, 2.08),
    target: new THREE.Vector3(0.06, 0.42, 0.0),
  },
};

function createStripedTurfTextures(): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;

  const stripes = 14;
  const stripeW = size / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2b5b37' : '#346b42';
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

  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, size * 0.24, size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(6,14,10,0.38)');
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
  const geo = new THREE.SphereGeometry(28, 32, 24);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color('#090d0b') },
      uMid: { value: new THREE.Color('#17231e') },
      uBottom: { value: new THREE.Color('#0a0e0c') },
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
      '    ? mix(uMid, uTop, pow(clamp(h, 0.0, 1.0), 0.65))',
      '    : mix(uMid, uBottom, pow(clamp(-h, 0.0, 1.0), 0.5));',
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

export class SwingStage {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private callbacks: SwingStageCallbacks;
  private base: string;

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
  private desiredCamPos = CAMERA_PRESETS.face.pos.clone();
  private desiredTarget = CAMERA_PRESETS.face.target.clone();

  private ballMesh!: THREE.Mesh;
  private teeMesh!: THREE.Mesh;
  private markerGroup!: THREE.Group;
  private putterGateGroup!: THREE.Group;
  private ironDivotRing!: THREE.Mesh;
  private driverArcLine!: THREE.Line;
  private markerX = CLUBS.driver.ballX;

  private fallbackClubRig = new THREE.Group();
  private proceduralClubs: Record<ClubId, THREE.Group>;
  private arcRibbon!: THREE.Line;

  private gltfLoader: GLTFLoader;
  private dracoLoader: DRACOLoader;
  private characterRoot: THREE.Object3D | null = null;
  private mixer: THREE.AnimationMixer | null = null;
  private clipActions: Partial<Record<ClubId, THREE.AnimationAction>> = {};
  private loadedClubs: Partial<Record<ClubId, THREE.Object3D>> = {};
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
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0c120f');
    this.scene.fog = new THREE.Fog('#0a0f0d', 5.2, 12.5);
    this.scene.add(createStudioBackdropMesh());

    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width || window.innerWidth);
    const h = Math.max(1, rect.height || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(w / h < 0.7 ? 45 : 37, w / h, 0.05, 60);
    this.camera.position.copy(CAMERA_PRESETS.face.pos);
    this.renderer.setSize(w, h, false);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.copy(CAMERA_PRESETS.face.target);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.enablePan = false;
    this.controls.minDistance = 1.35;
    this.controls.maxDistance = 5.8;
    this.controls.minPolarAngle = 0.25;
    this.controls.maxPolarAngle = 1.46;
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
    const key = new THREE.DirectionalLight(0xfff7e8, 2.35);
    key.position.set(3.2, 5.4, 3.6);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 16;
    const d = 2.8;
    key.shadow.camera.left = -d;
    key.shadow.camera.right = d;
    key.shadow.camera.top = d;
    key.shadow.camera.bottom = -d;
    key.shadow.bias = -0.0004;
    key.shadow.radius = 3.2;
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0x9be7c4, 0.72);
    rim.position.set(-3.4, 2.8, -2.6);
    this.scene.add(rim);

    const hemi = new THREE.HemisphereLight(0xd9efe2, 0x16221b, 0.55);
    this.scene.add(hemi);
  }

  private setupStageEnvironment(): void {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(18, 64),
      new THREE.MeshStandardMaterial({ color: 0x080c0a, roughness: 0.98, metalness: 0.0 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.095;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const { map, bumpMap } = createStripedTurfTextures();
    const turfRadius = 2.15;
    const turfTop = new THREE.Mesh(
      new THREE.CylinderGeometry(turfRadius, turfRadius, 0.04, 72),
      new THREE.MeshStandardMaterial({
        map,
        bumpMap,
        bumpScale: 0.006,
        roughness: 0.88,
        metalness: 0.02,
      }),
    );
    turfTop.position.y = -0.02;
    turfTop.receiveShadow = true;
    this.scene.add(turfTop);

    const bezel = new THREE.Mesh(
      new THREE.CylinderGeometry(turfRadius + 0.035, turfRadius + 0.06, 0.095, 72),
      new THREE.MeshStandardMaterial({ color: 0x1d2521, roughness: 0.34, metalness: 0.76 }),
    );
    bezel.position.y = -0.052;
    bezel.receiveShadow = true;
    this.scene.add(bezel);

    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(turfRadius + 0.036, 0.0035, 12, 96),
      new THREE.MeshBasicMaterial({ color: 0x3dc47e, transparent: true, opacity: 0.42 }),
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = -0.004;
    this.scene.add(rimRing);

    const rodGroup = new THREE.Group();
    const rodMat = new THREE.MeshStandardMaterial({ color: 0xd0d7db, roughness: 0.24, metalness: 0.86 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 1.32, 16), rodMat);
    rod.rotation.z = Math.PI / 2;
    rod.position.set(0.06, 0.006, 0.46);
    rod.castShadow = true;
    rodGroup.add(rod);

    const endCapMat = new THREE.MeshStandardMaterial({ color: 0x3bc27d, roughness: 0.35, metalness: 0.3 });
    for (const sx of [-0.6, 0.72]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0062, 0.028, 16), endCapMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(sx, 0.006, 0.46);
      rodGroup.add(cap);
    }

    const tickMat = new THREE.MeshBasicMaterial({ color: 0xe6efe9, transparent: true, opacity: 0.38 });
    const centerTick = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 0.22), tickMat);
    centerTick.rotation.x = -Math.PI / 2;
    centerTick.position.set(0.0, 0.002, 0.24);
    rodGroup.add(centerTick);
    this.scene.add(rodGroup);

    this.markerGroup = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.RingGeometry(0.056, 0.066, 48),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
    );
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.0025;
    this.markerGroup.add(outerRing);

    const innerGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.054, 48),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.14 }),
    );
    innerGlow.rotation.x = -Math.PI / 2;
    innerGlow.position.y = 0.002;
    this.markerGroup.add(innerGlow);

    const guideTick = new THREE.Mesh(
      new THREE.PlaneGeometry(0.004, 0.38),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.48 }),
    );
    guideTick.rotation.x = -Math.PI / 2;
    guideTick.position.set(0, 0.0022, 0.25);
    this.markerGroup.add(guideTick);

    const teeMat = new THREE.MeshStandardMaterial({ color: 0xefe5ce, roughness: 0.52, metalness: 0.04 });
    this.teeMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.0022, 0.056, 16), teeMat);
    this.teeMesh.position.y = 0.028;
    this.teeMesh.castShadow = true;
    this.markerGroup.add(this.teeMesh);

    this.ironDivotRing = new THREE.Mesh(
      new THREE.RingGeometry(0.024, 0.032, 32),
      new THREE.MeshBasicMaterial({ color: 0xf4f6f3, transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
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
      new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.5 }),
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
      new THREE.LineBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.48 }),
    );
    this.markerGroup.add(this.driverArcLine);
    this.scene.add(this.markerGroup);

    const dimpleBump = createBallDimpleTexture();
    this.ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.02135, 36, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0xf8f9f6,
        roughness: 0.2,
        metalness: 0.02,
        clearcoat: 0.88,
        clearcoatRoughness: 0.14,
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
      new THREE.LineBasicMaterial({ color: 0x5eeaa0, transparent: true, opacity: 0.34 }),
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
        const envRT = pmrem.fromEquirectangular(texture);
        this.scene.environment = envRT.texture;
        this.scene.environmentIntensity = 0.92;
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
      const manifest = (await res.json()) as ModelsManifest;
      if (!manifest.ready || !manifest.character) return;

      const charGltf = await this.gltfLoader.loadAsync(this.base + 'assets/models/' + manifest.character);
      if (this.destroyed) return;

      this.characterRoot = charGltf.scene;
      this.characterRoot.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
        }
      });
      this.scene.add(this.characterRoot);

      if (charGltf.animations.length > 0) {
        this.mixer = new THREE.AnimationMixer(this.characterRoot);
        const clipMap = manifest.clips || {};
        for (const id of ['driver', 'iron', 'putter'] as ClubId[]) {
          const wanted = clipMap[id];
          const found =
            charGltf.animations.find((c) => wanted && c.name.toLowerCase().includes(wanted.toLowerCase())) ||
            charGltf.animations[0];
          if (found) {
            this.clipActions[id] = this.mixer.clipAction(found);
          }
        }
      }

      const handBone =
        this.characterRoot.getObjectByName('ClubSocket') ||
        this.characterRoot.getObjectByName('mixamorigRightHand') ||
        this.characterRoot;

      for (const id of ['driver', 'iron', 'putter'] as ClubId[]) {
        const file = manifest.clubs?.[id];
        if (!file) continue;
        try {
          const clubGltf = await this.gltfLoader.loadAsync(this.base + 'assets/models/' + file);
          if (this.destroyed) return;
          clubGltf.scene.visible = id === this.club;
          clubGltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          handBone.add(clubGltf.scene);
          this.loadedClubs[id] = clubGltf.scene;
        } catch {
          // Individual club GLB optional until dropped
        }
      }

      this.usingBakedGlb = true;
      this.fallbackClubRig.visible = false;
      this.arcRibbon.visible = false;
      this.activateBakedClub(this.club);
      this.updateSwingPose(this.progress);
    } catch {
      // Studio fallback remains active until baked GLBs land
    }
  }

  private activateBakedClub(clubId: ClubId): void {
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
  }

  public setClub(club: ClubId): void {
    if (this.club === club) return;
    this.club = club;
    this.applyClubVisuals(false);
    if (this.usingBakedGlb) {
      this.activateBakedClub(club);
    }
    this.updateSwingPose(this.progress);
  }

  private applyClubVisuals(snapMarker: boolean): void {
    const spec = CLUBS[this.club];
    if (snapMarker) {
      this.markerX = spec.ballX;
      this.markerGroup.position.x = this.markerX;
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
      if (action) {
        const dur = action.getClip().duration || 1;
        this.mixer.setTime(t * dur);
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

    const ballBaseY = spec.teeHeight + 0.02135;
    if (t <= 0.68) {
      this.ballMesh.position.set(this.markerX, ballBaseY, spec.ballZ);
    } else {
      const u = Math.min(1, (t - 0.68) / 0.32);
      if (this.club === 'putter') {
        this.ballMesh.position.set(this.markerX + u * 0.78, ballBaseY, spec.ballZ);
      } else {
        const dist = this.club === 'driver' ? 1.45 : 1.15;
        const height = this.club === 'driver' ? 0.52 : 0.44;
        this.ballMesh.position.set(
          this.markerX + u * dist,
          ballBaseY + Math.sin(u * Math.PI * 0.68) * height,
          spec.ballZ,
        );
      }
    }
  }

  public setCameraView(view: CameraView): void {
    this.view = view;
    const preset = CAMERA_PRESETS[view];
    this.desiredCamPos.copy(preset.pos);
    this.desiredTarget.copy(preset.target);
    this.cameraLerpActive = true;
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
    this.camera.fov = w / h < 0.7 ? 45 : 37;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  };

  private tick = (now: number): void => {
    if (this.destroyed) return;
    this.rafId = requestAnimationFrame(this.tick);
    if (!this.active) return;

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    const targetX = CLUBS[this.club].ballX;
    if (Math.abs(this.markerX - targetX) > 0.0005) {
      this.markerX += (targetX - this.markerX) * Math.min(1, 1 - Math.exp(-12 * dt));
      this.markerGroup.position.x = this.markerX;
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
