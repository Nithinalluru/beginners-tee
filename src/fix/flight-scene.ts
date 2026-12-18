/**
 * Fix tab — 3D D-Plane ball-flight stage (Milestone 4).
 * World coords from src/lib/dplane.ts: +z downrange, +x right (seen from behind the golfer), +y up, metres.
 * Flights are the real integrated points from simulateShot(); nothing here is a bezier fake.
 * Render on demand: frames are only scheduled while a flight animates or the camera moves.
 */
import * as THREE from 'three';
import type { ShotResult, TrajectoryPoint } from '../lib/dplane';

export type CamMode = 'behind' | 'top';
const YD = 0.9144;

export interface FlightSpec {
  shot: ShotResult;
  kind: 'miss' | 'fix' | 'band' | 'ghost';
}

export interface SceneModel {
  flights: FlightSpec[];
  putting: boolean;
  cam: CamMode;
  /** Animate the balls along the paths (false = reduced motion → final traced lines). */
  animate: boolean;
}

const COL = { fault: 0xd9483b, ideal: 0x1b8a5a, line: 0xf4f3ef };

function airPoints(s: ShotResult) { return s.points.filter((p) => p.phase === 'air'); }
function rollPoints(s: ShotResult) {
  const i = s.points.findIndex((p) => p.phase === 'roll');
  if (i < 0) return [];
  return i > 0 && s.input.club !== 'putter' ? s.points.slice(i - 1) : s.points.slice(i);
}

/**
 * Text label as a camera-facing plane. (THREE.Sprite quads are not drawn under our mirrored
 * projection, so labels are billboard planes whose orientation is refreshed before each render.)
 */
function textSprite(text: string, opts: { color?: string; size?: number } = {}) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 96;
  const g = c.getContext('2d')!;
  g.font = '600 52px Inter, system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = opts.color ?? 'rgba(244,243,239,0.78)';
  g.fillText(text, 128, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const h = opts.size ?? 3;
  // negative x cancels the mirrored projection so the text reads left-to-right
  const s = new THREE.Mesh(new THREE.PlaneGeometry(h * (256 / 96), h), m);
  s.scale.x = -1;
  s.userData.billboard = true;
  return s;
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,0.95)');
  grd.addColorStop(0.25, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Striped turf texture: subtle mowing bands across the fairway. */
function turfTexture(base: string, stripe: string, bands: number) {
  const c = document.createElement('canvas');
  c.width = 8; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, 8, 512);
  g.fillStyle = stripe;
  for (let k = 0; k < bands; k += 2) g.fillRect(0, (k * 512) / bands, 8, 512 / bands);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

interface Anim { ball: THREE.Object3D; pts: TrajectoryPoint[]; total: number; roll: THREE.Mesh | null; air: THREE.Mesh; kind: FlightSpec['kind']; }

export class FlightScene {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(40, 1, 0.05, 1200);
  private canvas: HTMLCanvasElement;
  private flightsGroup = new THREE.Group();
  private rangeGroup = new THREE.Group();
  private greenGroup = new THREE.Group();
  private tee: THREE.Group;
  private glow = glowTexture();
  private raf = 0;
  private animStart = 0;
  private anims: Anim[] = [];
  private animDur = 0;
  private model: SceneModel | null = null;
  private disposed = false;
  private ro: ResizeObserver;
  private camTarget = new THREE.Vector3();
  private camPos = new THREE.Vector3();
  private camFrom = { p: new THREE.Vector3(), t: new THREE.Vector3() };
  private camTween = 0;
  private lastT = 0;
  /** Screen rect (CSS px) the content must fit inside, e.g. leaving room for HUD + inset. */
  safe = { top: 0, bottom: 0, left: 0, right: 0 };
  onRendered?: () => void;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    const hemi = new THREE.HemisphereLight(0xdfe8e2, 0x0d1a14, 1.1);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff6e6, 2.2);
    sun.position.set(-30, 60, -20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -20; sun.shadow.camera.right = 20; sun.shadow.camera.top = 20; sun.shadow.camera.bottom = -20;
    sun.shadow.camera.near = 1; sun.shadow.camera.far = 160;
    sun.shadow.bias = -0.0005;
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight(0xbcd4ff, 0.35);
    fill.position.set(40, 30, 60);
    this.scene.add(fill);

    this.scene.fog = new THREE.Fog(0x12241c, 520, 1300);
    this.buildRange();
    this.buildGreen();
    this.tee = this.buildTee();
    this.scene.add(this.flightsGroup);

    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement ?? canvas);
    this.resize();
  }

  // ------------------------------------------------------------------ environment
  private buildRange() {
    const g = this.rangeGroup;
    const rough = new THREE.Mesh(
      new THREE.PlaneGeometry(900, 900),
      new THREE.MeshBasicMaterial({ color: 0x11241b, side: THREE.DoubleSide }),
    );
    rough.rotation.x = -Math.PI / 2; rough.position.set(0, -0.03, 250);
    rough.receiveShadow = true;
    g.add(rough);

    const fwTex = turfTexture('#234a34', '#274f38', 24);
    fwTex.repeat.set(1, 1);
    const fw = new THREE.Mesh(new THREE.PlaneGeometry(64, 300), new THREE.MeshBasicMaterial({ map: fwTex, side: THREE.DoubleSide }));
    fw.rotation.x = -Math.PI / 2; fw.position.set(0, -0.01, 130);
    fw.receiveShadow = true;
    g.add(fw);

    // tee box
    const tb = new THREE.Mesh(new THREE.PlaneGeometry(9, 7), new THREE.MeshBasicMaterial({ color: 0x2a5539, side: THREE.DoubleSide }));
    tb.rotation.x = -Math.PI / 2; tb.position.set(0, 0, -1.2);
    tb.receiveShadow = true;
    g.add(tb);

    // target line
    const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 290), new THREE.MeshBasicMaterial({ color: COL.line, transparent: true, opacity: 0.7 }));
    tl.rotation.x = -Math.PI / 2; tl.position.set(0, 0.005, 145);
    g.add(tl);

    // distance arcs every 50 yd + labels at the fairway edges
    for (let yd = 50; yd <= 250; yd += 50) {
      const r = yd * YD;
      const arc = new THREE.Mesh(
        new THREE.RingGeometry(r - 0.22, r + 0.22, 96, 1, Math.PI / 2 - 0.62, 1.24),
        new THREE.MeshBasicMaterial({ color: 0xf4f3ef, transparent: true, opacity: 0.28, side: THREE.DoubleSide }),
      );
      arc.rotation.x = -Math.PI / 2; arc.position.y = 0.004;
      g.add(arc);
      if (yd === 100 || yd === 150 || yd === 200) {
        const lab = textSprite(yd + ' yd', { size: 6.8, color: 'rgba(255,255,255,0.96)' });
        lab.position.set(24, 1.4, r);
        g.add(lab);
      }
    }

    // target flag at 140 yd on the target line
    const fz = 140 * YD;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.5 }));
    pole.position.set(0, 1.2, fz);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.7), new THREE.MeshStandardMaterial({ color: 0xc9a227, side: THREE.DoubleSide, roughness: 0.7 }));
    flag.position.set(0.56, 2.02, fz);
    g.add(flag);
    const cup = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.55, 32), new THREE.MeshBasicMaterial({ color: 0xf4f3ef, transparent: true, opacity: 0.6, side: THREE.DoubleSide }));
    cup.rotation.x = -Math.PI / 2; cup.position.set(0, 0.006, fz);
    g.add(cup);

    this.scene.add(g);
  }

  private buildGreen() {
    const g = this.greenGroup;
    const surround = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x142a1f, side: THREE.DoubleSide }));
    surround.rotation.x = -Math.PI / 2; surround.position.set(0, -0.02, 10);
    surround.receiveShadow = true;
    g.add(surround);
    const green = new THREE.Mesh(new THREE.CircleGeometry(7.5, 72), new THREE.MeshBasicMaterial({ map: turfTexture('#244f37', '#27543b', 12), side: THREE.DoubleSide }));
    green.rotation.x = -Math.PI / 2; green.scale.set(1, 1.4, 1); green.position.set(0, -0.005, 3.2);
    green.receiveShadow = true;
    g.add(green);
    const tl = new THREE.Mesh(new THREE.PlaneGeometry(0.025, 6.2), new THREE.MeshBasicMaterial({ color: COL.line, transparent: true, opacity: 0.6 }));
    tl.rotation.x = -Math.PI / 2; tl.position.set(0, 0.003, 2.3);
    g.add(tl);
    // hole
    const holeZ = 4.572; // 5 yd putt (simulateShot putter speed preset)
    const cup = new THREE.Mesh(new THREE.CircleGeometry(0.054, 32), new THREE.MeshStandardMaterial({ color: 0x070a08, roughness: 1 }));
    cup.rotation.x = -Math.PI / 2; cup.position.set(0, 0.002, holeZ);
    g.add(cup);
    const rim = new THREE.Mesh(new THREE.RingGeometry(0.054, 0.062, 32), new THREE.MeshBasicMaterial({ color: 0xf4f3ef, side: THREE.DoubleSide }));
    rim.rotation.x = -Math.PI / 2; rim.position.set(0, 0.003, holeZ);
    g.add(rim);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0xf4f3ef }));
    pole.position.set(0, 0.55, holeZ);
    g.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.22), new THREE.MeshStandardMaterial({ color: 0xc9a227, side: THREE.DoubleSide }));
    flag.position.set(0.17, 0.98, holeZ);
    g.add(flag);
    for (const ft of [5, 10]) {
      const lab = textSprite(ft + ' ft', { size: 0.22, color: 'rgba(244,243,239,0.7)' });
      lab.position.set(1.25, 0.05, ft * 0.3048);
      g.add(lab);
    }
    g.visible = false;
    this.scene.add(g);
  }

  private buildTee() {
    const t = new THREE.Group();
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.05, 10), new THREE.MeshStandardMaterial({ color: 0xf4f3ef, roughness: 0.6 }));
    peg.position.y = 0.025;
    t.add(peg);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0213, 24, 16), new THREE.MeshStandardMaterial({ color: 0xfbfbf8, roughness: 0.35 }));
    ball.position.y = 0.068;
    ball.castShadow = true;
    t.add(ball);
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.07, 20), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.002;
    t.add(shadow);
    this.scene.add(t);
    return t;
  }

  // ------------------------------------------------------------------ flights
  private clearFlights() {
    this.flightsGroup.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose());
    });
    this.flightsGroup.clear();
    this.anims = [];
  }

  private tube(pts: THREE.Vector3[], radius: number, mat: THREE.Material) {
    const clean: THREE.Vector3[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) if (pts[i].distanceTo(clean[clean.length - 1]) > 1e-4) clean.push(pts[i]);
    if (clean.length < 2) return null;
    const curve = new THREE.CatmullRomCurve3(clean, false, 'centripetal');
    const geo = new THREE.TubeGeometry(curve, Math.max(24, clean.length * 2), radius, 8, false);
    return new THREE.Mesh(geo, mat);
  }

  private addFlight(f: FlightSpec, putting: boolean) {
    const s = f.shot;
    const color = f.kind === 'fix' ? 0x34d38b : f.kind === 'miss' ? COL.fault : 0xf4f3ef;
    const scale = putting ? 0.09 : 1;
    const radius = (f.kind === 'band' ? 0.11 : f.kind === 'ghost' ? 0.13 : 0.3) * scale;
    const opacity = f.kind === 'band' ? 0.32 : f.kind === 'ghost' ? 0.5 : 1;
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: opacity < 1, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide,
    });
    const air = airPoints(s).map((p) => new THREE.Vector3(p.x, Math.max(p.y, 0.02 * scale) + (putting ? 0.01 : 0.0), p.z));
    const grp = new THREE.Group();
    let airMesh: THREE.Mesh | null = null;
    if (!putting) {
      airMesh = this.tube(air, radius, mat);
      if (airMesh) grp.add(airMesh);
    }
    const roll = rollPoints(s);
    let rollMesh: THREE.Mesh | null = null;
    if (roll.length > 1) {
      const rp = roll.map((p) => new THREE.Vector3(p.x, (putting ? 0.012 : 0.05) * (putting ? 1 : scale), p.z));
      const rmat = mat.clone();
      if (f.kind !== 'band' && f.kind !== 'ghost') { rmat.transparent = true; rmat.opacity = 0.8; }
      rollMesh = this.tube(rp, radius * (putting ? 0.55 : 0.7), rmat);
      if (rollMesh) grp.add(rollMesh);
    }
    // landing marker + resting marker
    if (f.kind !== 'band') {
      const land = putting ? s.points[s.points.length - 1] : s.points.find((p, i) => p.phase === 'roll' && i > 0) ?? s.points[s.points.length - 1];
      const landPt = putting ? s.points[s.points.length - 1] : (() => { const i = s.points.findIndex((p) => p.phase === 'roll'); return i > 0 ? s.points[i - 1] : land; })();
      const rr = putting ? 0.05 : f.kind === 'ghost' ? 0.55 : 0.75;
      const ring = new THREE.Mesh(new THREE.RingGeometry(rr * 0.7, rr, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: f.kind === 'ghost' ? 0.6 : 0.95, side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2; ring.position.set(landPt.x, 0.01 * (putting ? 0.4 : 1), landPt.z);
      grp.add(ring);
      const last = s.points[s.points.length - 1];
      if (!putting && s.rollM > 0.5) {
        const dot = new THREE.Mesh(new THREE.CircleGeometry(rr * 0.32, 20), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
        dot.rotation.x = -Math.PI / 2; dot.position.set(last.x, 0.012, last.z);
        grp.add(dot);
      }
    }
    // animated glowing ball
    if (f.kind === 'miss' || f.kind === 'fix') {
      const b = new THREE.Group();
      const core = new THREE.Mesh(new THREE.SphereGeometry(putting ? 0.0213 : 0.42, 20, 14), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: color, emissiveIntensity: 0.9, roughness: 0.3 }));
      b.add(core);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.85 }));
      halo.scale.setScalar(putting ? 0.16 : 2.6);
      b.add(halo);
      grp.add(b);
      this.anims.push({ ball: b, pts: s.points, total: s.points[s.points.length - 1].t, roll: rollMesh, air: airMesh ?? rollMesh!, kind: f.kind });
    }
    this.flightsGroup.add(grp);
  }

  setModel(m: SceneModel) {
    this.model = m;
    this.clearFlights();
    this.rangeGroup.visible = !m.putting;
    this.greenGroup.visible = m.putting;
    // tee: peg only for driver
    const peg = this.tee.children[0];
    const ball = this.tee.children[1];
    const onTee = m.flights.some((f) => f.shot.input.club === 'driver');
    peg.visible = onTee;
    ball.position.y = onTee ? 0.068 : 0.0213;
    if (m.putting) { peg.visible = false; ball.position.y = 0.0213; }
    // draw order: band, ghost, fix, miss
    const order = { band: 0, ghost: 1, fix: 2, miss: 3 } as const;
    [...m.flights].sort((a, b) => order[a.kind] - order[b.kind]).forEach((f) => this.addFlight(f, m.putting));
    this.frameCamera(m, true);
    this.replay();
  }

  // ------------------------------------------------------------------ camera
  private frameCamera(m: SceneModel, animate: boolean) {
    const w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1;
    this.camera.aspect = w / h;

    // points that must stay inside the safe rect
    const pts: THREE.Vector3[] = [new THREE.Vector3(0, 0, 0)];
    for (const f of m.flights) for (const p of f.shot.points) pts.push(new THREE.Vector3(p.x, Math.max(p.y, 0), p.z));
    if (m.putting) {
      pts.push(new THREE.Vector3(-1.1, 0, -0.3), new THREE.Vector3(1.1, 0, -0.3), new THREE.Vector3(-1.1, 0, 5.4), new THREE.Vector3(1.1, 0.9, 4.57));
    } else if (m.flights.length === 0) {
      pts.push(new THREE.Vector3(-18, 0, -2), new THREE.Vector3(18, 0, -2), new THREE.Vector3(-14, 0, 150), new THREE.Vector3(14, 0, 150));
    } else {
      const bb = new THREE.Box3().setFromPoints(pts);
      const pad = Math.max(8, (bb.max.x - bb.min.x) * 0.25);
      pts.push(new THREE.Vector3(bb.min.x - pad, 0, bb.max.z + 6), new THREE.Vector3(bb.max.x + pad, 0, bb.max.z + 6));
      pts.push(new THREE.Vector3(-4, 0, -3), new THREE.Vector3(4, 0, -3));
    }
    const box = new THREE.Box3().setFromPoints(pts);
    const center = box.getCenter(new THREE.Vector3());

    const mx = 4, my = 4;
    const safe = {
      x0: ((this.safe.left + mx) / w) * 2 - 1,
      x1: 1 - ((this.safe.right + mx) / w) * 2,
      y0: ((this.safe.bottom + my) / h) * 2 - 1,
      y1: 1 - ((this.safe.top + my) / h) * 2,
    };

    const top = m.cam === 'top';
    this.camera.up.set(0, top ? 0 : 1, top ? 1 : 0);
    const pitch = THREE.MathUtils.degToRad(m.putting ? 40 : 21);
    const dir = top ? new THREE.Vector3(0, 1, -0.015).normalize() : new THREE.Vector3(0, Math.sin(pitch), -Math.cos(pitch)).normalize();
    const look = new THREE.Vector3(top ? center.x : center.x * 0.4, 0, center.z);
    const pos = new THREE.Vector3(), tgt = new THREE.Vector3();
    const cam = this.camera;
    cam.near = m.putting ? 0.05 : 0.5;

    const place = (d: number, shift: THREE.Vector3) => {
      tgt.copy(look).add(shift);
      pos.copy(tgt).addScaledVector(dir, d);
      cam.position.copy(pos);
      this.orient(cam, tgt);
      cam.updateMatrixWorld();
      this.mirrorProjection(cam);
    };
    const bounds = () => {
      let minX = 9, maxX = -9, minY = 9, maxY = -9, behind = false;
      const v = new THREE.Vector3();
      for (const p of pts) {
        v.copy(p).project(cam);
        if (v.z > 1 || v.z < -1) behind = true;
        minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
        minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
      }
      return { minX, maxX, minY, maxY, behind };
    };
    const fits = (d: number) => {
      place(d, new THREE.Vector3());
      const b = bounds();
      return !b.behind && b.minX >= safe.x0 && b.maxX <= safe.x1 && b.minY >= safe.y0 && b.maxY <= safe.y1;
    };
    let lo = m.putting ? 0.4 : 3, hi = m.putting ? 60 : 1200;
    for (let i = 0; i < 30; i++) { const mid = (lo + hi) / 2; if (fits(mid)) hi = mid; else lo = mid; }
    const d = hi * 1.02;
    // centre the projected content inside the safe rect (numeric Jacobian: robust to the mirrored projection)
    const shift = new THREE.Vector3();
    const measure = (sh: THREE.Vector3) => {
      place(d, sh);
      const b = bounds();
      return [(b.minX + b.maxX) / 2 - (safe.x0 + safe.x1) / 2, (b.minY + b.maxY) / 2 - (safe.y0 + safe.y1) / 2];
    };
    const rightV = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).normalize();
    const upV = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1).normalize();
    const eps = Math.max(0.05, d * 0.01);
    for (let k = 0; k < 5; k++) {
      const [ex, ey] = measure(shift);
      if (Math.abs(ex) < 0.003 && Math.abs(ey) < 0.003) break;
      const [rx, ry] = measure(shift.clone().addScaledVector(rightV, eps));
      const [ux, uy] = measure(shift.clone().addScaledVector(upV, eps));
      // J maps world shift (along right, up) to screen error
      const j00 = (rx - ex) / eps, j10 = (ry - ey) / eps;
      const j01 = (ux - ex) / eps, j11 = (uy - ey) / eps;
      const det = j00 * j11 - j01 * j10;
      if (Math.abs(det) < 1e-12) break;
      const a = (-ex * j11 + j01 * ey) / det;
      const bq = (-j00 * ey + ex * j10) / det;
      shift.addScaledVector(rightV, a).addScaledVector(upV, bq);
    }
    place(d, shift);

    if (animate && this.camPos.lengthSq() > 0 && !this.reduced()) {
      this.camFrom = { p: cam.position.clone(), t: this.camTarget.clone() };
      this.camTween = 0.0001;
      cam.position.copy(this.camFrom.p);
      this.orient(cam, this.camFrom.t);
    } else {
      this.camTween = 0;
    }
    this.camPos.copy(pos); this.camTarget.copy(tgt);
    this.requestRender();
  }

  /**
   * Point the camera at t. Our behind camera looks down +z, and a right-handed camera looking
   * down +z has world +x on screen LEFT. So we use three's lookAt (upright) and mirror the
   * projection's x axis, which puts world +x (the golfer's right) on screen right.
   */
  private orient(c: THREE.PerspectiveCamera, t: THREE.Vector3) {
    if (t.distanceToSquared(c.position) < 1e-9) return;
    c.lookAt(t);
    c.updateMatrixWorld();
    this.mirrorProjection(c);
  }

  private mirrorProjection(c: THREE.PerspectiveCamera) {
    c.updateProjectionMatrix();
    const e = c.projectionMatrix.elements;
    if (e[0] > 0) e[0] = -e[0];
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
  }

  private reduced() { return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches; }

  // ------------------------------------------------------------------ animation
  replay() {
    const m = this.model;
    if (!m) return;
    const animate = m.animate && !this.reduced() && this.anims.length > 0;
    if (!animate) {
      for (const a of this.anims) { this.placeBall(a, 1); this.reveal(a, 1); a.ball.visible = true; }
      this.animDur = 0;
      this.requestRender();
      return;
    }
    const maxT = Math.max(...this.anims.map((a) => a.total), 0.5);
    this.animDur = m.putting ? 1.8 : THREE.MathUtils.clamp(1.6 + maxT * 0.18, 2.0, 3.0);
    this.animStart = performance.now();
    for (const a of this.anims) { this.placeBall(a, 0); this.reveal(a, 0); }
    this.requestRender();
  }

  private placeBall(a: Anim, u: number) {
    // u = 0..1 of the shot's own time
    const t = u * a.total;
    const pts = a.pts;
    let i = 1;
    while (i < pts.length - 1 && pts[i].t < t) i++;
    const p0 = pts[i - 1], p1 = pts[i];
    const f = p1.t > p0.t ? THREE.MathUtils.clamp((t - p0.t) / (p1.t - p0.t), 0, 1) : 1;
    a.ball.position.set(p0.x + (p1.x - p0.x) * f, Math.max(p0.y + (p1.y - p0.y) * f, 0) + 0.02, p0.z + (p1.z - p0.z) * f);
  }

  /** Progressive reveal of the traced line by limiting drawn tube indices. */
  private reveal(a: Anim, u: number) {
    for (const mesh of [a.air, a.roll]) {
      if (!mesh) continue;
      const geo = mesh.geometry as THREE.TubeGeometry;
      const total = geo.index ? geo.index.count : 0;
      if (u >= 1) { geo.setDrawRange(0, Infinity); continue; }
      // map u (time) to arc fraction approximately by point time
      const t = u * a.total;
      const pts = a.pts;
      let idx = pts.findIndex((p) => p.t >= t);
      if (idx < 0) idx = pts.length - 1;
      const frac = idx / Math.max(1, pts.length - 1);
      geo.setDrawRange(0, Math.floor(total * frac));
    }
  }

  requestRender() {
    if (this.raf || this.disposed) return;
    this.raf = requestAnimationFrame((t) => this.tick(t));
  }

  private tick(now: number) {
    this.raf = 0;
    if (this.disposed) return;
    let more = false;
    if (this.camTween > 0) {
      const dt = Math.min(0.05, (now - (this.lastT || now)) / 1000);
      this.camTween = Math.min(1, this.camTween + dt / 0.45);
      const e = 1 - Math.pow(1 - this.camTween, 3);
      this.camera.position.lerpVectors(this.camFrom.p, this.camPos, e);
      const tt = this.camFrom.t.clone().lerp(this.camTarget, e);
      this.orient(this.camera, tt);
      if (this.camTween >= 1) this.camTween = 0; else more = true;
    }
    this.lastT = now;
    if (this.animDur > 0) {
      const u = THREE.MathUtils.clamp((now - this.animStart) / (this.animDur * 1000), 0, 1);
      const e = u; // linear in time: real flight timing, compressed
      for (const a of this.anims) { this.placeBall(a, e); this.reveal(a, e); }
      if (u >= 1) this.animDur = 0; else more = true;
    }
    this.scene.traverse((o) => { if (o.userData.billboard) o.quaternion.copy(this.camera.quaternion); });
    this.renderer.render(this.scene, this.camera);
    this.onRendered?.();
    if (more) this.requestRender();
  }

  resize() {
    const el = this.canvas.parentElement ?? this.canvas;
    const w = el.clientWidth, h = el.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.mirrorProjection(this.camera);
    if (this.model) this.frameCamera(this.model, false);
    this.requestRender();
  }

  setSafe(s: { top: number; bottom: number; left: number; right: number }) {
    this.safe = s;
    if (this.model) this.frameCamera(this.model, false);
  }

  /** Non-blank check helper for QA: renders and reads pixels. */
  dispose() {
    this.disposed = true;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.ro.disconnect();
    this.clearFlights();
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      const mat = m.material as THREE.Material | THREE.Material[] | undefined;
      if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => { (x as THREE.MeshBasicMaterial).map?.dispose?.(); x.dispose(); });
    });
    this.glow.dispose();
    this.renderer.dispose();
  }
}

export function hasWebGL2(): boolean {
  try { const c = document.createElement('canvas'); return !!c.getContext('webgl2'); } catch { return false; }
}
