#!/usr/bin/env node
/**
 * Render high-res 3D studio clubhead portraits into public/clubs/*.png
 * using Three.js + RoomEnvironment + three-point studio lighting in headless Chrome.
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const OUT = path.resolve('public/clubs');
fs.mkdirSync(OUT, { recursive: true });

const THREE_ROOT = path.resolve('node_modules/three');
const MIME = { '.js': 'text/javascript; charset=utf-8', '.html': 'text/html; charset=utf-8' };

const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;background:transparent;overflow:hidden}
canvas{display:block;width:360px;height:360px}
</style>
<script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script>
</head><body><canvas id="c" width="360" height="360"></canvas>
<script type="module">
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setSize(360, 360, false);
renderer.setPixelRatio(1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.9;

const key = new THREE.DirectionalLight(0xfffaf0, 2.3); key.position.set(2.4, 3.2, 3.0); scene.add(key);
const fill = new THREE.DirectionalLight(0xdce8f8, 1.1); fill.position.set(-2.5, 1.6, 2.2); scene.add(fill);
const rim = new THREE.DirectionalLight(0xf6ecd6, 1.5); rim.position.set(-0.6, 2.2, -2.8); scene.add(rim);
scene.add(new THREE.HemisphereLight(0xf4f1e8, 0x26322b, 0.6));

const M = {
  titanium: new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.24, metalness: 0.88 }),
  carbon: new THREE.MeshStandardMaterial({ color: 0x191d21, roughness: 0.30, metalness: 0.50 }),
  face: new THREE.MeshStandardMaterial({ color: 0xd4d8dc, roughness: 0.24, metalness: 0.92 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xdce0e4, roughness: 0.20, metalness: 0.95 }),
  satin: new THREE.MeshStandardMaterial({ color: 0xc6cbd0, roughness: 0.32, metalness: 0.88 }),
  cavity: new THREE.MeshStandardMaterial({ color: 0x18231e, roughness: 0.45, metalness: 0.45 }),
  gold: new THREE.MeshStandardMaterial({ color: 0xc9a227, roughness: 0.26, metalness: 0.84 }),
  emerald: new THREE.MeshStandardMaterial({ color: 0x1b8a5a, roughness: 0.30, metalness: 0.45 }),
  black: new THREE.MeshStandardMaterial({ color: 0x181b1e, roughness: 0.35, metalness: 0.6 }),
  groove: new THREE.MeshStandardMaterial({ color: 0x2a2e32, roughness: 0.6, metalness: 0.4 }),
  paint: new THREE.MeshStandardMaterial({ color: 0xf7f5ef, roughness: 0.24, metalness: 0.05 }),
  graphite: new THREE.MeshStandardMaterial({ color: 0x26292d, roughness: 0.30, metalness: 0.45 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xe6e9ec, roughness: 0.14, metalness: 0.98 }),
  ferrule: new THREE.MeshStandardMaterial({ color: 0x111315, roughness: 0.3, metalness: 0.2 }),
};

function addShaft(g, hoselTop, dir, len, isSteel) {
  const mat = isSteel ? M.chrome : M.graphite;
  const f = new THREE.Mesh(new THREE.CylinderGeometry(0.0052, 0.0062, 0.022, 20), M.ferrule);
  f.position.copy(hoselTop).addScaledVector(dir, 0.011);
  f.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  g.add(f);
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 20), M.gold);
  ring.position.copy(hoselTop).addScaledVector(dir, 0.017);
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  g.add(ring);
  const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0046, len, 20), mat);
  sh.position.copy(hoselTop).addScaledVector(dir, 0.022 + len / 2);
  sh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  g.add(sh);
}

function buildHead(kind) {
  const g = new THREE.Group();
  const dir = new THREE.Vector3(-0.34, 0.94, 0).normalize();
  if (kind === 'driver' || kind === 'wood' || kind === 'hybrid') {
    const sc = kind === 'driver' ? [0.118, 0.056, 0.116] : kind === 'wood' ? [0.092, 0.038, 0.086] : [0.072, 0.036, 0.082];
    // Sculpted pear-shaped driver/wood/hybrid shell using deformed sphere (flatter sole, sculpted front face)
    const geo = new THREE.SphereGeometry(0.5, 56, 36);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      // Flatten the sole slightly
      if (y < -0.25) y = -0.25 + (y + 0.25) * 0.35;
      // Flatten the front face smoothly into an aerodynamic hitting surface
      if (z > 0.34) z = 0.34 + (z - 0.34) * 0.22;
      // Pear taper toward rear-heel
      if (z < 0) x *= 1 + z * 0.22;
      pos.setXYZ(i, x * sc[0], (y + 0.34) * sc[1], z * sc[2]);
    }
    geo.computeVertexNormals();
    const body = new THREE.Mesh(geo, kind === 'driver' ? M.carbon : M.titanium);
    body.position.set(0.01, 0, 0);
    g.add(body);

    // Contoured oval milled titanium face insert (flush with front face!)
    const fShape = new THREE.Shape();
    const fw = sc[0] * 0.39, fh = sc[1] * 0.33;
    fShape.absellipse(0, 0, fw, fh, 0, Math.PI * 2, false, 0);
    const fGeo = new THREE.ExtrudeGeometry(fShape, { depth: 0.004, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 4 });
    const face = new THREE.Mesh(fGeo, M.face);
    face.position.set(0.01, sc[1] * 0.38, sc[2] * 0.355);
    face.rotation.x = kind === 'driver' ? -0.14 : kind === 'wood' ? -0.22 : -0.28;
    g.add(face);
    // Subtle scorelines (outer wings, clean center sweet spot like modern titanium drivers)
    for (let i = -3; i <= 3; i++) {
      for (const sx of [-1, 1]) {
        const gr = new THREE.Mesh(new THREE.BoxGeometry(fw * 0.52, 0.0011, 0.0012), M.groove);
        gr.position.set(0.01 + sx * fw * 0.44, sc[1] * 0.38 + i * (fh * 0.21), sc[2] * 0.405);
        gr.rotation.x = face.rotation.x;
        g.add(gr);
      }
    }
    // Gold rear perimeter weight & crown alignment dot
    const wt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.007, 24), M.gold);
    wt.rotation.x = Math.PI / 2;
    wt.position.set(0.01, sc[1] * 0.28, -sc[2] * 0.47);
    g.add(wt);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0038, 20), M.paint);
    dot.rotation.x = -Math.PI / 2;
    dot.position.set(0.01, sc[1] * 0.84, sc[2] * 0.14);
    g.add(dot);
    // Hosel
    const hTop = new THREE.Vector3(-sc[0] * 0.42, sc[1] * 0.82, sc[2] * 0.10);
    const hosel = new THREE.Mesh(new THREE.CylinderGeometry(0.0066, 0.0078, 0.036, 20), M.black);
    hosel.position.copy(hTop).addScaledVector(dir, -0.014);
    hosel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(hosel);
    addShaft(g, hTop, dir, 0.14, false);
  } else if (kind === 'irons' || kind === 'blade' || kind === 'wedge') {
    const isBlade = kind === 'blade';
    const isWedge = kind === 'wedge';
    const sh = new THREE.Shape();
    sh.moveTo(-0.036, 0.003);
    sh.quadraticCurveTo(0.004, 0, 0.042, 0.006);
    sh.quadraticCurveTo(0.048, 0.024, 0.040, isWedge ? 0.056 : 0.052);
    sh.quadraticCurveTo(0.005, isWedge ? 0.046 : 0.042, -0.034, 0.026);
    sh.closePath();
    const depth = isBlade ? 0.0075 : isWedge ? 0.014 : 0.017;
    const geo = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: true, bevelThickness: 0.0022, bevelSize: 0.0022, bevelSegments: 4 });
    geo.translate(0, 0, -depth / 2);
    const head = new THREE.Mesh(geo, isWedge ? M.satin : M.steel);
    head.rotation.x = isWedge ? -0.32 : -0.18;
    g.add(head);

    if (!isBlade && !isWedge) {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.024, 0.006), M.cavity);
      rim.position.set(0.005, 0.023, -depth / 2 - 0.0035);
      head.add(rim);
      const em = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.009, 0.003), M.emerald);
      em.position.set(0.005, 0.021, -depth / 2 - 0.006);
      head.add(em);
      const gd = new THREE.Mesh(new THREE.BoxGeometry(0.040, 0.0035, 0.003), M.gold);
      gd.position.set(0.005, 0.029, -depth / 2 - 0.006);
      head.add(gd);
    } else if (isBlade) {
      const mb = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.013, 0.005), M.chrome);
      mb.position.set(0.004, 0.013, -depth / 2 - 0.003);
      head.add(mb);
    }
    // Face grooves (front +z)
    for (let i = 0; i < 9; i++) {
      const gr = new THREE.Mesh(new THREE.BoxGeometry(0.050, 0.0012, 0.0015), M.groove);
      gr.position.set(0.005, 0.010 + i * 0.0038, depth / 2 + 0.0026);
      gr.rotation.x = head.rotation.x;
      g.add(gr);
    }
    const hTop = new THREE.Vector3(-0.036, 0.056, 0);
    const hosel = new THREE.Mesh(new THREE.CylinderGeometry(0.0058, 0.0072, 0.042, 20), isWedge ? M.satin : M.steel);
    hosel.position.copy(hTop).addScaledVector(dir, -0.018);
    hosel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    g.add(hosel);
    addShaft(g, hTop, dir, 0.13, true);
  } else if (kind === 'putter') {
    const faceBar = new THREE.Mesh(new THREE.BoxGeometry(0.106, 0.025, 0.026), M.titanium);
    faceBar.position.set(0, 0.013, 0.028);
    g.add(faceBar);
    const insert = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.018, 0.004), M.paint);
    insert.position.set(0, 0.013, 0.0405);
    g.add(insert);
    for (const sx of [-1, 1]) {
      const fang = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.021, 0.072), M.titanium);
      fang.position.set(sx * 0.042, 0.011, -0.016);
      g.add(fang);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.002, 0.068), M.paint);
      rail.position.set(sx * 0.042, 0.022, -0.016);
      g.add(rail);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.012, 0.036), M.cavity);
    bridge.position.set(0, 0.007, -0.002);
    g.add(bridge);
    const sight = new THREE.Mesh(new THREE.BoxGeometry(0.004, 0.002, 0.048), M.paint);
    sight.position.set(0, 0.014, 0.006);
    g.add(sight);
    const pDir = new THREE.Vector3(-0.18, 0.98, 0).normalize();
    const hTop = new THREE.Vector3(-0.042, 0.034, 0.024);
    const hosel = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.0055, 0.026, 20), M.chrome);
    hosel.position.copy(hTop).addScaledVector(pDir, -0.01);
    hosel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pDir);
    g.add(hosel);
    addShaft(g, hTop, pDir, 0.13, true);
  }
  return g;
}

window.renderClub = (kind) => {
  scene.children.filter(c => c.userData.club).forEach(c => scene.remove(c));
  const root = new THREE.Group(); root.userData.club = true;
  if (kind === 'set') {
    const items = [
      { k: 'driver', x: -0.085, z: -0.03, ry: 0.48 },
      { k: 'hybrid', x: -0.02, z: -0.01, ry: 0.35 },
      { k: 'irons', x: 0.04, z: 0.01, ry: Math.PI + 0.35 },
      { k: 'putter', x: 0.105, z: 0.02, ry: -0.35 },
    ];
    for (const it of items) {
      const h = buildHead(it.k);
      h.position.set(it.x, 0, it.z);
      h.rotation.y = it.ry;
      root.add(h);
    }
  } else {
    const h = buildHead(kind);
    if (kind === 'irons' || kind === 'blade') {
      // Back-3/4 view so the cavity-back pocket vs thin muscleback blade is crystal clear!
      h.rotation.y = Math.PI + 0.38;
      h.rotation.x = 0.08;
    } else if (kind === 'wedge') {
      // Front-3/4 view showing wide high-lofted satin grooved face
      h.rotation.y = 0.38;
      h.rotation.x = 0.12;
    } else if (kind === 'putter') {
      h.rotation.y = -0.45;
      h.rotation.x = 0.28;
    } else {
      h.rotation.y = 0.48;
      h.rotation.x = 0.18;
    }
    root.add(h);
  }
  scene.add(root);
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  const size = box.getSize(new THREE.Vector3());
  const maxDim = Math.max(size.x, size.y, size.z);
  const cam = new THREE.PerspectiveCamera(28, 1, 0.01, 20);
  const dist = (maxDim / (2 * Math.tan(THREE.MathUtils.degToRad(14)))) * 1.15;
  cam.position.set(center.x + dist * 0.10, center.y + dist * 0.18, center.z + dist);
  cam.lookAt(center);
  renderer.render(scene, cam);
  return canvas.toDataURL('image/png');
};
window.__ready = true;
</script></body></html>`;

const srv = http.createServer((q, s) => {
  const u = (q.url || '/').split('?')[0];
  if (u === '/') { s.writeHead(200, { 'content-type': MIME['.html'] }); return s.end(HTML); }
  if (u.startsWith('/three/')) {
    const f = path.join(THREE_ROOT, u.slice('/three/'.length));
    if (fs.existsSync(f)) { s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); return fs.createReadStream(f).pipe(s); }
  }
  s.writeHead(404); s.end('nf');
});

await new Promise((r) => srv.listen(4389, '127.0.0.1', r));
const br = await puppeteer.launch({
  executablePath: process.env.CHROME || '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const pg = await br.newPage();
await pg.setViewport({ width: 360, height: 360, deviceScaleFactor: 1 });
await pg.goto('http://127.0.0.1:4389/', { waitUntil: 'networkidle0' });
await pg.waitForFunction(() => window.__ready === true, { timeout: 15000 });

const KINDS = ['driver', 'wood', 'hybrid', 'irons', 'blade', 'wedge', 'putter', 'set'];
for (const k of KINDS) {
  const dataUrl = await pg.evaluate((kind) => window.renderClub(kind), k);
  const buf = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
  fs.writeFileSync(path.join(OUT, k + '.png'), buf);
  console.log('Rendered public/clubs/' + k + '.png (' + buf.length + ' bytes)');
}
await br.close();
srv.close();
