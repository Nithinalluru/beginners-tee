/**
 * D-Plane physics tests (spec FIX-PHYS-02, SW-HAND-04, FIX-FLOW-01/02, Q6).
 * Run: node --test tests/*.test.ts   (Node ≥ 22.6 strips types natively)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CLUBS, dplaneDiagram, faceToPath, sampleBand, simulateShot, startLine, type Hand } from '../src/lib/dplane.ts';
import { cluesSkipped, defaultTuples, detectContradictions, diagnose, resolveCause } from '../src/lib/dplane-diagnose.ts';
import { DIVOT_CLUES, FAULTS, STRIKE_CLUES, faultById, type Clues, type FaultId } from '../src/content/faults.ts';
import type { DClub } from '../src/lib/dplane.ts';

const HANDS: Hand[] = ['rh', 'lh'];
const hs = (h: Hand) => (h === 'rh' ? 1 : -1);
const sgn = (v: number, eps = 1e-9) => (v > eps ? 1 : v < -eps ? -1 : 0);

/** Expected handedness-relative final offline side for each miss (+ = trail side). 0 = on line (|offline| < 0.5 yd). */
const OFFLINE: Record<FaultId, -1 | 0 | 1> = {
  slice: 1, 'push-slice': 1, hook: -1, 'push-draw': -1, push: 1, pull: -1,
  fat: 0, thin: 0, topped: 0, shank: 1, 'sky-ball': 1, 'putt-push': 1, 'putt-pull': -1,
};
/** Expected start side (+ = trail side). */
const START: Record<FaultId, -1 | 0 | 1> = {
  slice: -1, 'push-slice': 1, hook: -1, 'push-draw': 1, push: 1, pull: -1,
  fat: 0, thin: 0, topped: 0, shank: 1, 'sky-ball': -1, 'putt-push': 1, 'putt-pull': -1,
};

test('exactly the 13 canonical faults', () => {
  assert.deepEqual(FAULTS.map((f) => f.id).sort(), ['fat', 'hook', 'pull', 'push', 'push-draw', 'push-slice', 'putt-pull', 'putt-push', 'shank', 'sky-ball', 'slice', 'thin', 'topped'].sort());
});

test('D-Plane laws: start line weights and face-to-path', () => {
  assert.equal(startLine(4, -8, 'iron7'), 0.75 * 4 + 0.25 * -8);
  assert.equal(startLine(4, -8, 'wedge'), 0.75 * 4 + 0.25 * -8);
  assert.ok(Math.abs(startLine(4, -8, 'driver') - (0.85 * 4 + 0.15 * -8)) < 1e-12);
  assert.equal(CLUBS.iron7.w, 0.75);
  assert.equal(CLUBS.driver.w, 0.85);
  assert.equal(faceToPath(-2, -8), 6);
});

for (const f of FAULTS) {
  for (const hand of HANDS) {
    test('sign invariants: ' + f.id + ' · ' + hand.toUpperCase(), () => {
      const r = simulateShot(f.miss, hand);
      const s = hs(hand);
      const face = r.rel.effectiveFace;
      const ftp = r.rel.faceToPath;
      // FIX-PHYS-02 (1): start line follows the face
      if (Math.abs(face) >= 1) {
        assert.equal(sgn(r.rel.startLine), sgn(face), 'rel start sign == face sign');
        assert.equal(sgn(r.startLineDeg), sgn(face) * s, 'world start sign mirrors with hand');
      }
      // FIX-PHYS-02 (2)/(3): curve follows face-to-path; |ftp| < 0.5 → straight
      if (Math.abs(ftp) >= 0.5) assert.equal(sgn(r.curveM), sgn(ftp) * s, 'curve sign == sign(face − path)');
      else assert.ok(Math.abs(r.curveM) < 0.5, 'straight flight when face ≈ path, curve ' + r.curveM);
      // spin axis agrees with face-to-path
      if (Math.abs(ftp) >= 0.5) assert.equal(sgn(r.spinAxisDeg), sgn(ftp) * s);
      // expected start and finishing side
      if (START[f.id] !== 0) assert.equal(sgn(r.startLineDeg, 0.2), START[f.id] * s, 'start side');
      if (OFFLINE[f.id] === 0) assert.ok(Math.abs(r.offlineYd) < 0.5, 'contact miss stays on line');
      else assert.equal(sgn(r.offlineYd, 0.05), OFFLINE[f.id] * s, 'offline side ' + r.offlineYd);
    });
  }
  test('RH ↔ LH exact mirror: ' + f.id, () => {
    for (const inp of [f.miss, f.fix]) {
      const a = simulateShot(inp, 'rh');
      const b = simulateShot(inp, 'lh');
      assert.equal(a.points.length, b.points.length);
      a.points.forEach((p, i) => {
        const q = b.points[i];
        assert.ok(Math.abs(q.x + p.x) < 1e-9 && q.y === p.y && q.z === p.z && q.t === p.t);
      });
      for (const k of ['startLineDeg', 'spinAxisDeg', 'offlineM', 'curveM', 'landingX'] as const) assert.ok(Math.abs(a[k] + b[k]) < 1e-9, k);
      for (const k of ['carryM', 'apexM', 'rollM', 'totalM', 'launchDeg', 'backspinRpm'] as const) assert.equal(a[k], b[k], k);
      const da = dplaneDiagram(inp, 'rh'), db = dplaneDiagram(inp, 'lh');
      assert.ok(Math.abs(da.faceDeg + db.faceDeg) < 1e-9 && Math.abs(da.pathDeg + db.pathDeg) < 1e-9);
      assert.equal(da.faceToPathLabel, db.faceToPathLabel, 'golfer-frame label numbers identical');
      assert.equal(da.badge, 'RH'); assert.equal(db.badge, 'LH');
    }
  });
}

test('trajectory points are finite, start at the tee and stay above ground', () => {
  for (const f of FAULTS) for (const inp of [f.miss, f.fix]) {
    const r = simulateShot(inp);
    assert.ok(r.points.length >= 10, f.id + ' has a usable 3D path');
    assert.deepEqual([r.points[0].x, r.points[0].z], [0, 0]);
    for (const p of r.points) assert.ok(Number.isFinite(p.x + p.y + p.z + p.t) && p.y >= -1e-9);
    for (let i = 1; i < r.points.length; i++) assert.ok(r.points[i].t >= r.points[i - 1].t);
  }
});

test('contact physics invariants (fat, thin, topped, shank, sky ball, putts)', () => {
  const get = (id: FaultId) => { const f = faultById(id)!; return { m: simulateShot(f.miss), x: simulateShot(f.fix) }; };
  const fat = get('fat');
  assert.ok(fat.m.carryM < 0.6 * fat.x.carryM, 'fat loses carry');
  const thin = get('thin');
  assert.ok(thin.m.launchDeg < 0.5 * thin.x.launchDeg && thin.m.apexM < 0.4 * thin.x.apexM, 'thin stays low');
  assert.ok(thin.m.rollM > thin.x.rollM * 2, 'thin runs out');
  const top = get('topped');
  assert.ok(top.m.apexM < 0.5 && top.m.carryYd < 10 && top.m.rollYd > top.m.carryYd, 'topped rolls along the ground');
  const sh = get('shank');
  assert.ok(sh.m.startLineDeg > 35 && sh.m.carryM < 0.4 * sh.x.carryM, 'shank darts sharply trail-side, weak');
  const shL = simulateShot(faultById('shank')!.miss, 'lh');
  assert.ok(shL.startLineDeg < -35, 'LH shank exits to the left');
  const sky = get('sky-ball');
  assert.ok(sky.m.launchDeg > sky.x.launchDeg + 8 && sky.m.apexM > sky.x.apexM && sky.m.carryM < 0.8 * sky.x.carryM, 'sky ball: high launch, short');
  for (const id of ['putt-push', 'putt-pull'] as FaultId[]) {
    const p = get(id);
    assert.equal(p.m.carryM, 0); assert.equal(p.m.apexM, 0);
    assert.ok(p.m.points.every((q) => q.y === 0), 'putts roll on the green');
  }
});

test('plausible beginner carries per club (centred, square)', () => {
  const carry = (club: DClub) => simulateShot({ club, face: 0, path: 0 }).carryYd;
  assert.ok(carry('driver') > 160 && carry('driver') < 230);
  assert.ok(carry('iron7') > 110 && carry('iron7') < 155);
  assert.ok(carry('wedge') > 70 && carry('wedge') < 110);
  assert.ok(carry('driver') > carry('fairway') && carry('fairway') > carry('hybrid') && carry('hybrid') > carry('iron7') && carry('iron7') > carry('wedge') && carry('wedge') > carry('chip'));
});

test('property grid: laws hold for every face/path combo, every club, both hands', () => {
  for (const club of ['driver', 'fairway', 'hybrid', 'iron7', 'wedge'] as DClub[]) {
    for (let face = -8; face <= 8; face += 2) for (let path = -10; path <= 10; path += 2.5) for (const hand of HANDS) {
      const r = simulateShot({ club, face, path }, hand);
      const s = hs(hand);
      // start-line sign is guaranteed while the face dominates: |path| < w/(1−w)·|face|
      const k = CLUBS[club].w / (1 - CLUBS[club].w);
      if (Math.abs(face) >= 1 && Math.abs(path) < k * Math.abs(face)) assert.equal(sgn(r.rel.startLine), sgn(face), club + ' ' + face + '/' + path);
      const ftp = face - path;
      if (Math.abs(ftp) >= 0.5) assert.equal(sgn(r.curveM), sgn(ftp) * s, club + ' ' + face + '/' + path + ' ' + hand);
      else assert.ok(Math.abs(r.curveM) < 0.5);
    }
  }
});

test('gear effect: toe strike on driver adds draw spin, heel adds fade spin', () => {
  const toe = simulateShot({ club: 'driver', face: 0, path: 0, strike: 'toe' });
  const heel = simulateShot({ club: 'driver', face: 0, path: 0, strike: 'heel' });
  assert.ok(toe.spinAxisDeg < 0 && heel.spinAxisDeg > 0);
  assert.ok(toe.carryM < simulateShot({ club: 'driver', face: 0, path: 0 }).carryM);
});

test('fix flights finish closer to the target than the miss', () => {
  for (const f of FAULTS) {
    const m = simulateShot(f.miss), x = simulateShot(f.fix);
    if (f.group === 'curves') assert.ok(Math.abs(x.curveYd) < Math.abs(m.curveYd), f.id + ' fix curves less');
    else if (OFFLINE[f.id] !== 0) assert.ok(Math.abs(x.offlineYd) < Math.abs(m.offlineYd), f.id);
    if (f.group === 'contact') assert.ok(x.carryM > m.carryM || f.id === 'thin', f.id + ' fix carries further');
    assert.ok(Math.abs(x.offlineYd) < 8, f.id + ' fix lands near the target');
  }
});

test('miss bands: 5 flights that all keep the fault’s curve direction', () => {
  for (const f of FAULTS.filter((x) => x.band)) for (const hand of HANDS) {
    const band = sampleBand(f.miss, f.band, hand, 5);
    assert.equal(band.length, 5);
    const ref = sgn(f.miss.face - f.miss.path, 0.49);
    for (const r of band) {
      const ftp = r.rel.faceToPath;
      if (ref !== 0 && Math.abs(ftp) >= 0.5) assert.equal(sgn(ftp), ref, f.id);
      if (Math.abs(ftp) >= 0.5) assert.equal(sgn(r.curveM), sgn(ftp) * hs(hand));
    }
  }
});

test('FIX-FLOW-01: skipped clues → 13 distinct (fault, cause, feel, drills) tuples', () => {
  const t = defaultTuples();
  assert.equal(t.length, 13);
  assert.equal(new Set(t.map((x) => x.cause)).size, 13, 'distinct default causes');
  assert.equal(new Set(t.map((x) => x.feel)).size, 13, 'distinct default feels');
  assert.equal(new Set(t.map((x) => x.cause + '|' + x.feel + '|' + x.drills)).size, 13);
  const c = (id: FaultId) => resolveCause(faultById(id)!, undefined).id;
  assert.ok(new Set([c('thin'), c('shank'), c('push'), c('topped')]).size === 4, 'Thin ≠ Shank ≠ Push ≠ Topped');
  for (const f of FAULTS) {
    assert.equal(resolveCause(f, {}).id, f.causes[0].id);
    assert.equal(resolveCause(f, { club: 'iron7' }).id, f.causes[0].id, 'club alone is not a clue');
    assert.ok(cluesSkipped({}));
  }
});

test('clue-driven alternates follow Marcus’s likely order', () => {
  const slice = faultById('slice')!;
  assert.equal(resolveCause(slice, { divot: 'out-to-in' }).id, 'over-the-top');
  assert.equal(resolveCause(slice, { strike: 'heel' }).id, 'setup-ball-forward', 'slice + heel, no divot clue → setup');
  assert.equal(resolveCause(faultById('fat')!, { divot: 'out-to-in' }).id, 'cast-flip');
  assert.equal(resolveCause(faultById('thin')!, { divot: 'behind' }).id, 'flip-rising');
  assert.equal(resolveCause(faultById('topped')!, { divot: 'behind' }).id, 'hanging-back');
  for (const f of FAULTS) for (const r of f.rules) assert.ok(f.causes.some((c) => c.id === r.cause), f.id + ' rule → ' + r.cause);
});

test('FIX-FLOW-02: contradiction warnings (spec examples)', () => {
  assert.ok(detectContradictions('shank', { strike: 'toe' }).length > 0, 'shank + toe');
  assert.ok(detectContradictions('thin', { divot: 'behind', strike: 'center' }).length > 0, 'thin + fat divot + center');
  assert.ok(detectContradictions('sky-ball', { club: 'iron7' }).length > 0, 'sky ball + iron');
  assert.ok(detectContradictions('putt-push', { divot: 'after' }).length > 0, 'putt + divot');
  assert.equal(detectContradictions('slice', { divot: 'out-to-in', strike: 'center', club: 'iron7' }).length, 0, 'consistent clues are quiet');
  assert.equal(detectContradictions('sky-ball', { strike: 'crown', club: 'driver' }).length, 0);
  for (const f of FAULTS) assert.equal(detectContradictions(f.id, undefined).length, 0, 'skipped clues never warn');
});

test('every fault has at least one triggerable contradiction', () => {
  const clubs: (DClub | undefined)[] = [undefined, 'driver', 'fairway', 'hybrid', 'iron7', 'wedge', 'chip', 'putter'];
  for (const f of FAULTS) {
    let hit = 0;
    for (const d of [undefined, ...DIVOT_CLUES.map((x) => x.id)]) for (const s of [undefined, ...STRIKE_CLUES.map((x) => x.id)]) for (const club of clubs) {
      const c: Clues = { divot: d, strike: s, club };
      if (detectContradictions(f.id, c).length) hit++;
    }
    assert.ok(hit > 0, f.id);
  }
});

test('diagnose(): full Fault-vs-Fix result for every fault, both hands', () => {
  for (const f of FAULTS) for (const hand of HANDS) {
    const d = diagnose(f.id, undefined, hand);
    assert.equal(d.skipped, true);
    assert.equal(d.cause.id, f.causes[0].id);
    assert.equal(d.drills.length, 2, f.id + ' links two real drills');
    assert.ok(d.band.length >= 1 && d.missFlight.points.length > 0 && d.fixFlight.points.length > 0);
    for (const v of Object.values(d.copy)) assert.ok(!/[{}]/.test(v), 'no unfilled placeholders');
  }
  const d = diagnose('slice', { divot: 'in-to-out' }, 'lh');
  assert.ok(d.contradictions.length > 0 && !d.contradictions[0].why.includes('{'));
  const rh = diagnose('slice', undefined, 'rh'), lh = diagnose('slice', undefined, 'lh');
  assert.equal(rh.copy.headline, 'Curves hard right');
  assert.equal(lh.copy.headline, 'Curves hard left');
});
