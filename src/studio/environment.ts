/**
 * Studio environment: three-point lighting, matte practice mat with to-scale alignment markings,
 * cyclorama floor, true-scale dimpled ball, rubber tee and a soft contact-shadow pass.
 */
import * as THREE from 'three';
import { HorizontalBlurShader } from 'three/examples/jsm/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/examples/jsm/shaders/VerticalBlurShader.js';
import { IN, BALL_R } from './units';

export function makeLights(scene: THREE.Scene, mobile: boolean) {
  const hemi = new THREE.HemisphereLight(0xeef2ee, 0x1a2a22, 0.55);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff6ea, 2.6);
  key.castShadow = true;
  key.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  key.shadow.camera.left = -1.3; key.shadow.camera.right = 1.3; key.shadow.camera.top = 2.1; key.shadow.camera.bottom = -0.5;
  key.shadow.camera.near = 0.5; key.shadow.camera.far = 9;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
  const fill = new THREE.DirectionalLight(0xe8eef5, 2.6 * 0.35);
  const rim = new THREE.DirectionalLight(0xffffff, 2.2);
  scene.add(key, key.target, fill, rim);
  return { hemi, key, fill, rim };
}

function matTexture(kind: 'mat' | 'green'): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const S = 1024;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  const base = kind === 'mat' ? [38, 58, 47] : [44, 84, 58];
  const img = g.createImageData(S, S);
  // deterministic value noise for the turf fibres
  let seed = 1234567;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < S * S; i++) {
    const n = (rnd() - 0.5) * 18;
    img.data[i * 4] = base[0] + n; img.data[i * 4 + 1] = base[1] + n; img.data[i * 4 + 2] = base[2] + n * 0.8; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(6, 6); map.anisotropy = 8;
  const b = document.createElement('canvas'); b.width = b.height = 256;
  const bg = b.getContext('2d')!; const bi = bg.createImageData(256, 256);
  for (let i = 0; i < 256 * 256; i++) { const v = 128 + (rnd() - 0.5) * 120; bi.data[i * 4] = bi.data[i * 4 + 1] = bi.data[i * 4 + 2] = v; bi.data[i * 4 + 3] = 255; }
  bg.putImageData(bi, 0, 0);
  const bump = new THREE.CanvasTexture(b); bump.wrapS = bump.wrapT = THREE.RepeatWrapping; bump.repeat.set(24, 24);
  return { map, bump };
}

/** Subtle to-scale markings: inch ticks along the ball line, 6" majors, a mat border stitch. Drawn in a 1.6 m decal. */
function markingsTexture(): THREE.CanvasTexture {
  const S = 2048; const M = 1.6; const px = S / M;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, S, S);
  g.strokeStyle = 'rgba(240,238,230,0.16)'; g.lineWidth = 2;
  g.strokeRect(10, 10, S - 20, S - 20);
  g.setLineDash([10, 8]); g.strokeStyle = 'rgba(240,238,230,0.10)'; g.strokeRect(26, 26, S - 52, S - 52); g.setLineDash([]);
  // ball line ticks (z = 0 maps to canvas y = S/2 + offset)
  const y0 = S * 0.5 - 0.22 * px;
  for (let i = -28; i <= 28; i++) {
    const x = S / 2 + i * IN * px;
    const major = i % 6 === 0;
    g.strokeStyle = major ? 'rgba(240,238,230,0.30)' : 'rgba(240,238,230,0.14)';
    g.lineWidth = major ? 3 : 2;
    g.beginPath(); g.moveTo(x, y0 - (major ? 18 : 9)); g.lineTo(x, y0 + (major ? 18 : 9)); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

export function makeMat() {
  const group = new THREE.Group(); group.name = 'mat';
  const turf = matTexture('mat'); const green = matTexture('green');
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: turf.map, bumpMap: turf.bump, bumpScale: 0.6, roughness: 0.96, metalness: 0, transparent: true, depthWrite: true });
  // J2: soften the hard-edged floating mat: radial alpha fade so the mat dissolves into the studio floor.
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec2 vMatXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvMatXZ = position.xz;');
    sh.fragmentShader = 'varying vec2 vMatXZ;\n' + sh.fragmentShader.replace('#include <dithering_fragment>',
      'float md = length(vMatXZ / vec2(0.80, 0.80));\n diffuseColor.a *= 1.0 - smoothstep(0.80, 1.0, md);\n #include <dithering_fragment>');
  };
  mat.customProgramCacheKey = () => 'bt-mat-fade-v1';
  const W = 1.6, D = 1.6;
  // flat disc-like plane (no visible slab sides) centred on the stance
  const slab = new THREE.Mesh(new THREE.PlaneGeometry(W, D, 1, 1).rotateX(-Math.PI / 2), mat);
  slab.position.set(0, -0.0005, -0.22);
  slab.receiveShadow = true; group.add(slab);
  const deco = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshBasicMaterial({ map: markingsTexture(), transparent: true, depthWrite: false, toneMapped: false }));
  deco.rotation.x = -Math.PI / 2; deco.position.set(0, 0.0004, -0.22 + 0.22); deco.renderOrder = 1; group.add(deco);
  (deco.material as THREE.MeshBasicMaterial).onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying vec2 vDecoXZ;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDecoXZ = position.xy;');
    sh.fragmentShader = 'varying vec2 vDecoXZ;\n' + sh.fragmentShader.replace('#include <dithering_fragment>', 'float dd = length(vDecoXZ / vec2(0.80, 0.80));\n diffuseColor.a *= 1.0 - smoothstep(0.78, 1.0, dd);\n #include <dithering_fragment>');
  };
  // putting cup (only on the green)
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(4.25 * IN / 2, 4.25 * IN / 2, 0.004, 48, 1, true), new THREE.MeshStandardMaterial({ color: 0x0b0f0d, roughness: 1, side: THREE.DoubleSide }));
  cup.position.set(1.4, 0.0005, 0); cup.visible = false; group.add(cup);
  const cupFloor = new THREE.Mesh(new THREE.CircleGeometry(4.25 * IN / 2, 48), new THREE.MeshBasicMaterial({ color: 0x050706 }));
  cupFloor.rotation.x = -Math.PI / 2; cupFloor.position.set(1.4, 0.0006, 0); cupFloor.visible = false; group.add(cupFloor);
  const setSurface = (s: 'tee' | 'turf' | 'green') => {
    mat.map = s === 'green' ? green.map : turf.map; mat.bumpMap = s === 'green' ? green.bump : turf.bump; mat.bumpScale = s === 'green' ? 0.25 : 0.6;
    mat.needsUpdate = true;
    slab.scale.set(s === 'green' ? 2.4 : 1, 1, s === 'green' ? 1.2 : 1);
    slab.position.x = s === 'green' ? 0.5 : 0;
    cup.visible = cupFloor.visible = s === 'green';
    deco.visible = s !== 'green';
  };
  return { group, setSurface, slab };
}

export function makeFloor() {
  const geo = new THREE.CircleGeometry(9, 64);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { cIn: { value: new THREE.Color('#1B2A23') }, cOut: { value: new THREE.Color('#0F2A1F') } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 cIn; uniform vec3 cOut; varying vec2 vUv; void main(){ float d = length(vUv-0.5)*2.0; vec3 c = mix(cIn, cOut, smoothstep(0.0, 0.7, d)); gl_FragColor = vec4(c, 1.0 - smoothstep(0.55, 1.0, d));\n#include <colorspace_fragment>\n}',
  });
  const mesh = new THREE.Mesh(geo, m); mesh.rotation.x = -Math.PI / 2; mesh.position.y = -0.013; mesh.renderOrder = -1;
  return mesh;
}

/** Golf ball at true 1.68" with ~352 real dimples displaced into the geometry. */
export function makeBall() {
  const geo = new THREE.SphereGeometry(BALL_R, 160, 120);
  const N = 352; const centers: THREE.Vector3[] = [];
  const ga = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < N; i++) { const y = 1 - (i / (N - 1)) * 2; const r = Math.sqrt(1 - y * y); const th = ga * i; centers.push(new THREE.Vector3(Math.cos(th) * r, y, Math.sin(th) * r)); }
  const p = geo.attributes.position as THREE.BufferAttribute; const v = new THREE.Vector3();
  const dimR = 0.115; // angular radius (rad)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).normalize();
    let best = 0;
    for (const c of centers) { const d = v.dot(c); if (d > best) best = d; }
    const ang = Math.acos(Math.min(1, best));
    const depth = ang < dimR ? 0.00028 * (1 - (ang / dimR) ** 2) : 0;
    v.multiplyScalar(BALL_R - depth); p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const ball = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: 0xf7f7f4, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.25 }));
  ball.castShadow = true; ball.name = 'ball';
  return ball;
}

export function makeTee() {
  const g = new THREE.Group(); g.name = 'tee';
  const rubber = new THREE.MeshStandardMaterial({ color: 0xede3cf, roughness: 0.52, metalness: 0.04 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0085, 1, 28, 1, true), rubber);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.0068, 0.0016, 10, 28), rubber); lip.rotation.x = Math.PI / 2;
  const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.004, 32), rubber);
  g.add(body, lip, baseRing);
  body.castShadow = lip.castShadow = true;
  const setHeight = (h: number) => {
    body.scale.y = h; body.position.y = h / 2; lip.position.y = h; baseRing.position.y = 0.002;
  };
  setHeight(0.03);
  return { group: g, setHeight };
}

/** Soft contact shadows (render depth from below, blur twice, project onto the mat). */
export class ContactShadows {
  readonly plane: THREE.Mesh;
  private rt: THREE.WebGLRenderTarget; private rtBlur: THREE.WebGLRenderTarget;
  private cam: THREE.OrthographicCamera; private depthMat: THREE.MeshDepthMaterial;
  private blurPlane: THREE.Mesh; private hBlur: THREE.ShaderMaterial; private vBlur: THREE.ShaderMaterial;
  constructor(size = 1.9, res = 512, private opacity = 0.75, private blur = 2.2, height = 0.6) {
    this.rt = new THREE.WebGLRenderTarget(res, res); this.rt.texture.generateMipmaps = false;
    this.rtBlur = new THREE.WebGLRenderTarget(res, res); this.rtBlur.texture.generateMipmaps = false;
    const pm = new THREE.MeshBasicMaterial({ map: this.rt.texture, opacity, transparent: true, depthWrite: false });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(Math.PI / 2), pm);
    this.plane.scale.y = -1; this.plane.position.y = 0.0009; this.plane.renderOrder = 2;
    this.cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0, height);
    this.cam.rotation.x = Math.PI / 2; this.cam.position.y = 0;
    this.depthMat = new THREE.MeshDepthMaterial();
    this.depthMat.onBeforeCompile = (s) => {
      s.uniforms.darkness = { value: 1.6 };
      s.fragmentShader = 'uniform float darkness;\n' + s.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );');
    };
    this.depthMat.depthTest = false; this.depthMat.depthWrite = false;
    this.hBlur = new THREE.ShaderMaterial(HorizontalBlurShader); this.hBlur.depthTest = false;
    this.vBlur = new THREE.ShaderMaterial(VerticalBlurShader); this.vBlur.depthTest = false;
    this.blurPlane = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(Math.PI / 2));
    this.blurPlane.visible = false;
  }
  attachTo(parent: THREE.Object3D, center: THREE.Vector3) { parent.add(this.plane); parent.add(this.cam); parent.add(this.blurPlane); this.plane.position.x = center.x; this.plane.position.z = center.z; this.cam.position.set(center.x, 0, center.z); this.blurPlane.position.copy(this.cam.position); }
  private blurPass(r: THREE.WebGLRenderer, scene: THREE.Scene, amount: number) {
    this.blurPlane.visible = true;
    this.blurPlane.material = this.hBlur; (this.hBlur.uniforms.tDiffuse as { value: THREE.Texture }).value = this.rt.texture; (this.hBlur.uniforms.h as { value: number }).value = amount / 256;
    r.setRenderTarget(this.rtBlur); r.render(this.blurPlane, this.cam);
    this.blurPlane.material = this.vBlur; (this.vBlur.uniforms.tDiffuse as { value: THREE.Texture }).value = this.rtBlur.texture; (this.vBlur.uniforms.v as { value: number }).value = amount / 256;
    r.setRenderTarget(this.rt); r.render(this.blurPlane, this.cam);
    this.blurPlane.visible = false;
    void scene;
  }
  update(r: THREE.WebGLRenderer, scene: THREE.Scene, hide: THREE.Object3D[]) {
    const bg = scene.background; scene.background = null;
    const vis = hide.map((o) => o.visible); hide.forEach((o) => (o.visible = false));
    this.plane.visible = false;
    scene.overrideMaterial = this.depthMat;
    const prevClear = r.getClearAlpha(); r.setClearAlpha(0);
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, this.cam);
    scene.overrideMaterial = null;
    this.blurPass(r, scene, this.blur); this.blurPass(r, scene, this.blur * 0.4);
    r.setRenderTarget(null); r.setClearAlpha(prevClear);
    hide.forEach((o, i) => (o.visible = vis[i]));
    this.plane.visible = true; scene.background = bg;
    void this.opacity;
  }
}
