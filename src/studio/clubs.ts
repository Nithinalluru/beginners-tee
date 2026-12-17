/**
 * Procedural, distinct 3D club models for the 6 club classes (+ 5W/4H): 460cc driver, fairway wood,
 * hybrid, cavity-back 7-iron, 56° wedge, pitching wedge (chip) and mallet putter.
 *
 * Address frame (before lean): ground = y 0, the face looks down +X (target), the toe points +Z
 * (away from the golfer), the heel/hosel is toward -Z. The origin is the ground point under the
 * centre of the face. The shaft rises from the hosel toward the golfer at the club's lie angle.
 */
import * as THREE from 'three';
import type { ClubModel } from '../content/setups';
import { IN, BALL_R } from './units';

export interface ClubBuild {
  group: THREE.Group;
  /** Shaft axis point on the ground (address frame) and the unit direction up the shaft. */
  shaftBase: THREE.Vector3;
  shaftDir: THREE.Vector3;
  buttDistance: number;
  /** Top of the crown above the ground (m) for tee height. */
  crownHeight: number;
  /** Toe contact point used as the pivot for heel-up. */
  toe: THREE.Vector3;
  dispose(): void;
}

export interface ClubMaterials {
  steel: THREE.MeshStandardMaterial;
  satin: THREE.MeshStandardMaterial;
  carbon: THREE.MeshStandardMaterial;
  black: THREE.MeshStandardMaterial;
  groove: THREE.MeshStandardMaterial;
  paint: THREE.MeshStandardMaterial;
  grip: THREE.MeshStandardMaterial;
  graphite: THREE.MeshStandardMaterial;
  chrome: THREE.MeshStandardMaterial;
  ferrule: THREE.MeshStandardMaterial;
}

function gripTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080'; g.fillRect(0, 0, 64, 256);
  // fine diamond knurl + a few circumferential bands
  for (let y = 0; y < 256; y += 4) for (let x = 0; x < 64; x += 4) {
    const v = 110 + (((x + y) / 4) % 2) * 40; g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')'; g.fillRect(x, y, 2, 2);
  }
  g.fillStyle = '#505050'; for (const y of [30, 120, 210]) g.fillRect(0, y, 64, 3);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 4);
  return t;
}

export function makeClubMaterials(): ClubMaterials {
  const bump = gripTexture();
  return {
    steel: new THREE.MeshStandardMaterial({ color: 0xd6d8da, metalness: 1, roughness: 0.32 }),
    satin: new THREE.MeshStandardMaterial({ color: 0xb9bcbf, metalness: 1, roughness: 0.45 }),
    carbon: new THREE.MeshStandardMaterial({ color: 0x1d2024, metalness: 0.35, roughness: 0.32 }),
    black: new THREE.MeshStandardMaterial({ color: 0x1a1c1e, metalness: 0.4, roughness: 0.5 }),
    groove: new THREE.MeshStandardMaterial({ color: 0x4a4d50, metalness: 0.9, roughness: 0.6 }),
    paint: new THREE.MeshStandardMaterial({ color: 0xf2efe8, metalness: 0, roughness: 0.4 }),
    grip: new THREE.MeshStandardMaterial({ color: 0x2b2e30, metalness: 0, roughness: 0.85, bumpMap: bump, bumpScale: 1.2 }),
    graphite: new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.5, roughness: 0.3 }),
    chrome: new THREE.MeshStandardMaterial({ color: 0xe8eaec, metalness: 1, roughness: 0.16 }),
    ferrule: new THREE.MeshStandardMaterial({ color: 0x151617, metalness: 0.2, roughness: 0.4 }),
  };
}

/** Deformed-sphere wood head (driver / fairway / hybrid). */
function woodHead(dims: { toe: number; heel: number; back: number; crown: number; sole: number; faceFlat: number; loft: number }, M: ClubMaterials) {
  const geo = new THREE.SphereGeometry(1, 96, 64);
  const p = geo.attributes.position as THREE.BufferAttribute;
  const sp = (v: number, e: number) => Math.sign(v) * Math.pow(Math.abs(v), e);
  const cy = dims.sole;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i); const y = p.getY(i); const z = p.getZ(i);
    // face is +X, flattened; back is round
    let X = x > 0 ? sp(x, dims.faceFlat) * 0.004 : sp(x, 0.95) * dims.back;
    let Y = y > 0 ? sp(y, 0.75) * dims.crown : sp(y, 0.42) * dims.sole;
    let Z = z > 0 ? sp(z, 0.62) * dims.toe : sp(z, 0.62) * dims.heel;
    // pear shape: the back narrows toward the heel
    if (x < 0) Z *= 1 - 0.18 * (-x) * (z < 0 ? 1 : 0.4);
    // crown slopes down toward the back, face loft (shear the face back with height)
    Y *= 1 - 0.22 * Math.max(0, -x);
    const up = Y + cy;
    X -= Math.max(0, up - 0.004) * Math.tan(dims.loft) * (x > 0 ? 1 : 0.35 + 0.65 * (1 + x));
    p.setXYZ(i, X, up, Z);
  }
  geo.computeVertexNormals();
  // material groups: face (front), crown (top), sole (bottom)
  const idx = geo.index!; const groups: number[][] = [[], [], []];
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  for (let t = 0; t < idx.count; t += 3) {
    const a = idx.getX(t), b = idx.getX(t + 1), c = idx.getX(t + 2);
    const nx = (nrm.getX(a) + nrm.getX(b) + nrm.getX(c)) / 3; const ny = (nrm.getY(a) + nrm.getY(b) + nrm.getY(c)) / 3;
    const g = nx > 0.72 ? 0 : ny > 0.18 ? 1 : 2;
    groups[g].push(a, b, c);
  }
  const all = [...groups[0], ...groups[1], ...groups[2]];
  geo.setIndex(all);
  geo.clearGroups();
  geo.addGroup(0, groups[0].length, 0); geo.addGroup(groups[0].length, groups[1].length, 1); geo.addGroup(groups[0].length + groups[1].length, groups[2].length, 2);
  const mesh = new THREE.Mesh(geo, [M.satin, M.carbon, M.steel]);
  mesh.castShadow = true;
  return mesh;
}

/** Iron-family head from a face outline (cavity back), extruded behind the face then lofted back. */
function ironHead(o: { heel: number; toe: number; heelH: number; toeH: number; sole: number; depth: number; loft: number; cavity: boolean; round: number; finish: 'steel' | 'satin' }, M: ClubMaterials) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const h0 = o.heel, t0 = o.toe;
  s.moveTo(h0, 0.002);
  s.bezierCurveTo(h0 * 0.3, -0.0015, t0 * 0.6, -0.0015, t0 - o.round * 0.4, 0.001);
  s.bezierCurveTo(t0 + o.round * 0.15, 0.004, t0 + o.round * 0.1, o.toeH * 0.8, t0 - o.round * 0.25, o.toeH);
  s.bezierCurveTo(t0 * 0.4, o.toeH + 0.003, h0 * 0.4, o.heelH + 0.006, h0 + 0.004, o.heelH);
  s.lineTo(h0, 0.002);
  const ext = (shape: THREE.Shape, depth: number, bevel = 0.0012) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 24 });
    geo.rotateY(-Math.PI / 2); // shape u -> +Z (toe), depth -> -X (behind the face)
    return geo;
  };
  const fin = o.finish === 'steel' ? M.steel : M.satin;
  const face = new THREE.Mesh(ext(s, 0.0045), fin);
  g.add(face);
  if (o.cavity) {
    // perimeter rim + sole bar (cavity back)
    const rim = new THREE.Shape(s.getPoints(48));
    const inner = new THREE.Path();
    const pts = s.getPoints(48).map((pt) => new THREE.Vector2(pt.x * 0.78 + (h0 + t0) * 0.11, pt.y * 0.62 + o.sole * 0.95));
    inner.setFromPoints(pts.reverse());
    rim.holes.push(inner);
    const r = new THREE.Mesh(ext(rim, 0.009, 0.0015), fin); r.position.x = -0.0045; g.add(r);
  }
  const soleShape = new THREE.Shape();
  soleShape.moveTo(h0 + 0.004, 0); soleShape.lineTo(t0 - o.round * 0.3, 0); soleShape.lineTo(t0 - o.round * 0.5, o.sole); soleShape.lineTo(h0 + 0.006, o.sole * 0.9); soleShape.lineTo(h0 + 0.004, 0);
  const sole = new THREE.Mesh(ext(soleShape, o.depth, 0.002), fin); g.add(sole);
  // grooves on the face (+X side): thin dark inlays
  const gw = (t0 - h0) * 0.62;
  for (let k = 0; k < 9; k++) {
    const y = 0.006 + k * ((o.toeH * 0.7) / 9);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.0006, 0.0008, gw), M.groove);
    bar.position.set(0.0003, y, (h0 + t0) / 2 + 0.002);
    g.add(bar);
  }
  // hosel
  const hosel = new THREE.Mesh(new THREE.CylinderGeometry(0.0065, 0.0075, 0.062, 24), fin);
  g.add(hosel);
  g.traverse((m) => { if ((m as THREE.Mesh).isMesh) { m.castShadow = true; } });
  g.rotation.z = o.loft; // tilt the face back about the heel-toe axis (pivot = leading edge)
  const wrap = new THREE.Group(); wrap.add(g);
  return { wrap, hosel, inner: g };
}

function putterHead(M: ClubMaterials) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const w = 0.054, d = 0.092;
  s.moveTo(-w, 0); s.lineTo(w, 0);
  s.bezierCurveTo(w + 0.006, -d * 0.45, w * 0.7, -d * 1.02, 0.018, -d);
  s.lineTo(-0.018, -d);
  s.bezierCurveTo(-w * 0.7, -d * 1.02, -w - 0.006, -d * 0.45, -w, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.024, bevelEnabled: true, bevelSize: 0.003, bevelThickness: 0.003, bevelSegments: 4, curveSegments: 32 });
  // shape (x=toe-heel, y=face->back) to address frame: x->Z, y->X, extrude->+Y
  geo.rotateX(-Math.PI / 2); // extrude now +Y, shape y -> -Z
  geo.rotateY(-Math.PI / 2);  // shape width -> Z (toe), back -> -X
  const body = new THREE.Mesh(geo, M.black); body.position.y = 0.003; g.add(body);
  const insert = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.018, 0.098), M.satin); insert.position.set(0.0028, 0.016, 0); g.add(insert);
  const line = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.0006, 0.0035), M.paint); line.position.set(-0.045, 0.0306, 0); g.add(line);
  const dot1 = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.0006, 0.0035), M.paint); dot1.position.set(-0.012, 0.0306, 0); g.add(dot1);
  // plumber's neck: up, then across
  const neck1 = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.028, 16), M.chrome); neck1.position.set(-0.004, 0.044, -0.004); g.add(neck1);
  const neck2 = new THREE.Mesh(new THREE.CylinderGeometry(0.0045, 0.0045, 0.022, 16), M.chrome); neck2.rotation.x = Math.PI / 2; neck2.position.set(-0.004, 0.058, -0.015); g.add(neck2);
  g.traverse((m) => { if ((m as THREE.Mesh).isMesh) m.castShadow = true; });
  return g;
}

export function buildClub(model: ClubModel, M: ClubMaterials, chokeIn = 0): ClubBuild {
  const group = new THREE.Group(); group.name = 'club';
  const lie = THREE.MathUtils.degToRad(model.lieDeg);
  const loft = THREE.MathUtils.degToRad(model.loftDeg);
  const dir = new THREE.Vector3(0, Math.sin(lie), -Math.cos(lie));
  let hoselTop = new THREE.Vector3(); let crown = 0.02; let toe = new THREE.Vector3(0, 0, 0.04);
  const disposables: THREE.BufferGeometry[] = [];
  if (model.head === 'driver' || model.head === 'fairway' || model.head === 'hybrid') {
    const dims = model.head === 'driver'
      ? { toe: 0.064, heel: 0.058, back: 0.112, crown: 0.035, sole: 0.027, faceFlat: 0.32, loft }
      : model.head === 'fairway'
        ? { toe: 0.052, heel: 0.046, back: 0.088, crown: 0.022, sole: 0.018, faceFlat: 0.34, loft }
        : { toe: 0.047, heel: 0.042, back: 0.064, crown: 0.025, sole: 0.019, faceFlat: 0.38, loft };
    const head = woodHead(dims, M);
    head.position.z = 0.004;
    group.add(head);
    crown = dims.sole + dims.crown;
    toe = new THREE.Vector3(-dims.back * 0.3, 0, dims.toe);
    // hosel at the heel, slightly behind the face
    const hb = new THREE.Vector3(-0.016, dims.sole + dims.crown * 0.55, -dims.heel * 0.86);
    const hl = 0.045;
    const hosel = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0085, hl, 24), M.carbon);
    hosel.position.copy(hb.clone().add(dir.clone().multiplyScalar(hl / 2 - 0.012)));
    hosel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    group.add(hosel);
    hoselTop = hb.clone().add(dir.clone().multiplyScalar(hl - 0.012));
    if (model.head === 'driver') {
      // crown alignment mark
      const mark = new THREE.Mesh(new THREE.CircleGeometry(0.0035, 24), M.paint);
      mark.rotation.x = -Math.PI / 2; mark.position.set(-0.012, crown + 0.0004, 0.006); group.add(mark);
    }
  } else if (model.head === 'putter') {
    const h = putterHead(M); group.add(h);
    crown = 0.03; toe = new THREE.Vector3(-0.02, 0, 0.054);
    hoselTop = new THREE.Vector3(-0.004, 0.058, -0.028);
  } else {
    const cfg = model.head === 'iron'
      ? { heel: -0.036, toe: 0.040, heelH: 0.030, toeH: 0.050, sole: 0.016, depth: 0.020, loft, cavity: true, round: 0.02, finish: 'steel' as const }
      : model.head === 'pw'
        ? { heel: -0.035, toe: 0.041, heelH: 0.034, toeH: 0.056, sole: 0.014, depth: 0.019, loft, cavity: true, round: 0.022, finish: 'steel' as const }
        : { heel: -0.034, toe: 0.042, heelH: 0.040, toeH: 0.064, sole: 0.016, depth: 0.026, loft, cavity: false, round: 0.028, finish: 'satin' as const };
    const ih = ironHead(cfg, M);
    group.add(ih.wrap);
    crown = cfg.toeH; toe = new THREE.Vector3(0, 0, cfg.toe);
    // hosel: positioned at the heel, aligned to the shaft (in the un-lofted head frame; we place it in the club frame)
    ih.inner.remove(ih.hosel);
    const hb = new THREE.Vector3(-0.006, cfg.heelH * 0.7, cfg.heel - 0.004);
    const hl = 0.066;
    ih.hosel.position.copy(hb.clone().add(dir.clone().multiplyScalar(hl / 2 - 0.006)));
    ih.hosel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    group.add(ih.hosel);
    hoselTop = hb.clone().add(dir.clone().multiplyScalar(hl - 0.006));
  }
  // shaft from the ground point of its axis
  const base = hoselTop.clone().sub(dir.clone().multiplyScalar(hoselTop.y / dir.y));
  const L = model.lengthIn * IN;
  const butt = base.clone().add(dir.clone().multiplyScalar(L));
  const shaftLen = butt.distanceTo(hoselTop);
  const gripLen = (model.head === 'putter' ? 10.5 : 10.5) * IN;
  const shaftGeo = new THREE.CylinderGeometry(model.shaft === 'graphite' ? 0.0068 : 0.0072, model.shaft === 'graphite' ? 0.0042 : 0.0046, shaftLen - gripLen + 0.01, 24, 1);
  const shaft = new THREE.Mesh(shaftGeo, model.shaft === 'graphite' ? M.graphite : M.chrome);
  shaft.position.copy(hoselTop.clone().add(dir.clone().multiplyScalar((shaftLen - gripLen) / 2)));
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  shaft.castShadow = true; group.add(shaft);
  if (model.shaft === 'steel') {
    // step-pattern rings on steel shafts
    for (let k = 1; k < 6; k++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.0052 + k * 0.00028, 0.0004, 6, 24), M.chrome);
      r.position.copy(hoselTop.clone().add(dir.clone().multiplyScalar(0.12 + k * 0.06)));
      r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      group.add(r);
    }
  }
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.0062, 0.0068, 0.012, 20), M.ferrule);
  ferrule.position.copy(hoselTop.clone().add(dir.clone().multiplyScalar(0.004)));
  ferrule.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); group.add(ferrule);
  // grip (tapered; the putter grip is larger)
  const gr = model.head === 'putter' ? [0.0105, 0.0155] : [0.0098, 0.0122];
  const gripGeo = new THREE.CylinderGeometry(gr[1], gr[0], gripLen, 32, 8);
  if (model.head === 'putter') {
    // flat front: squash the side facing the target (+X in club frame -> local x)
    const gp = gripGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < gp.count; i++) { const x = gp.getX(i); if (x > 0) gp.setX(i, x * 0.72); }
    gripGeo.computeVertexNormals();
  }
  const grip = new THREE.Mesh(gripGeo, M.grip);
  grip.position.copy(butt.clone().sub(dir.clone().multiplyScalar(gripLen / 2)));
  grip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  grip.castShadow = true; group.add(grip);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(gr[1], 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), M.grip);
  cap.scale.y = 0.35; cap.position.copy(butt); cap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); group.add(cap);
  void chokeIn; void disposables; void BALL_R;
  return {
    group, shaftBase: base, shaftDir: dir, buttDistance: L, crownHeight: crown, toe,
    dispose() { group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry.dispose(); }); },
  };
}
