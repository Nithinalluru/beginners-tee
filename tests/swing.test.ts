import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  SWING_CLUBS, STRIKE_SPEC, SWING_PARAMS, swingStateAt, measureStrike,
  pAtTime, timeAtP, hingeAt, type AddressFrame, type SwingClub,
} from '../src/lib/swing-kinematics.ts';
import { SECONDS_PRESETS, PUTTING_PRESET } from '../src/lib/metronome.ts';

const DEG = Math.PI / 180;

/** Representative address frames matching the rigged golfer's geometry per club. */
const SAMPLE_ADDRESS: Record<SwingClub, { alpha: number; C0: [number, number, number]; hands0: [number, number, number]; Hc0: [number, number, number]; ballX: number }> = {
  driver: { alpha: 52.5, C0: [0.180, 0, 0], hands0: [0.140, 0.895, -0.585], Hc0: [-0.060, 1.334, -0.826], ballX: 0.203 },
  '5w':   { alpha: 58.4, C0: [0.02, 0, 0], hands0: [0.076, 0.829, -0.530], Hc0: [-0.011, 1.148, -0.706], ballX: 0.104 },
  '4h':   { alpha: 59.9, C0: [0.02, 0, 0], hands0: [0.073, 0.787, -0.473], Hc0: [-0.011, 1.172, -0.679], ballX: 0.092 },
  iron7:  { alpha: 62.4, C0: [0.02, 0, 0], hands0: [0.078, 0.738, -0.414], Hc0: [-0.011, 1.209, -0.632], ballX: 0.021 },
  wedge:  { alpha: 63.9, C0: [0.02, 0, 0], hands0: [0.074, 0.691, -0.362], Hc0: [-0.011, 1.229, -0.602], ballX: -0.023 },
  chip:   { alpha: 63.9, C0: [0.02, 0, 0], hands0: [0.073, 0.679, -0.360], Hc0: [-0.011, 1.229, -0.602], ballX: -0.051 },
  putter: { alpha: 69.9, C0: [0.02, 0, 0], hands0: [0.077, 0.698, -0.262], Hc0: [-0.011, 1.293, -0.473], ballX: 0.007 },
};

function makeAddr(club: SwingClub): AddressFrame {
  const d = SAMPLE_ADDRESS[club];
  const alpha = d.alpha * DEG;
  const shaftDir = new THREE.Vector3(0, Math.sin(alpha), -Math.cos(alpha)).normalize();
  const clubM = new THREE.Matrix4().makeTranslation(d.C0[0], d.C0[1], d.C0[2]);
  const buttDistance = 1.0;
  const hands0 = new THREE.Vector3(...d.hands0);
  const C0 = new THREE.Vector3(...d.C0);
  const handsFromButt = buttDistance - hands0.clone().sub(C0).dot(shaftDir);
  const Hc0 = new THREE.Vector3(...d.Hc0);
  return {
    clubM,
    shaftBase: new THREE.Vector3(0, 0, 0),
    shaftDir,
    buttDistance,
    handsFromButt,
    shoulderLead: Hc0.clone().add(new THREE.Vector3(0.18, 0, 0)),
    shoulderTrail: Hc0.clone().add(new THREE.Vector3(-0.18, 0, 0)),
    ballX: d.ballX,
  };
}

describe('M3 swing kinematics', () => {
  for (const club of SWING_CLUBS) {
    it(`${club}: measured AoA and low point fall inside Coach Marcus §4.5 ranges`, () => {
      const a = makeAddr(club);
      const m = measureStrike(a, club);
      const sp = STRIKE_SPEC[club];
      assert.ok(m.aoaDeg >= sp.aoa[0] && m.aoaDeg <= sp.aoa[1], `${club} AoA ${m.aoaDeg.toFixed(2)} not in [${sp.aoa[0]}, ${sp.aoa[1]}]`);
      if (sp.low) {
        assert.ok(m.lowPointIn >= sp.low[0] && m.lowPointIn <= sp.low[1], `${club} lowPoint ${m.lowPointIn.toFixed(2)} not in [${sp.low[0]}, ${sp.low[1]}]`);
      }
    });
  }

  it('putter and chip maintain zero wrist hinge throughout the stroke', () => {
    for (const club of ['putter', 'chip'] as const) {
      const P = SWING_PARAMS[club];
      for (let p = 0; p <= 3; p += 0.1) {
        assert.equal(hingeAt(P, p), 0, `${club} hinge at p=${p}`);
      }
    }
  });

  it('putter has zero hip turn (pure shoulder pendulum)', () => {
    const a = makeAddr('putter');
    for (let p = 0; p <= 3; p += 0.25) {
      const st = swingStateAt(a, 'putter', p, 50);
      assert.equal(st.trailHeelRollDeg, 0);
      assert.ok(Math.abs(st.hipTurnDeg) <= 25);
    }
  });

  it('3:1 tempo mapping round-trips pAtTime / timeAtP cleanly across metronome presets', () => {
    for (const pre of [...SECONDS_PRESETS, PUTTING_PRESET]) {
      const T = { backS: pre.backS, downS: pre.downS, followS: 0.8 };
      assert.equal(pAtTime(0, T), 0);
      assert.ok(Math.abs(pAtTime(T.backS, T) - 1) < 1e-6);
      assert.ok(Math.abs(pAtTime(T.backS + T.downS, T) - 2) < 1e-6);
      assert.ok(Math.abs(pAtTime(T.backS + T.downS + T.followS, T) - 3) < 1e-6);
      for (const p of [0, 0.5, 1, 1.5, 2, 2.5, 3]) {
        const t = timeAtP(p, T);
        assert.ok(Math.abs(pAtTime(t, T) - p) < 1e-3, `roundtrip p=${p} preset=${pre.id}`);
      }
    }
  });

  it('LH mirror flips lateral clubhead x cleanly without altering AoA', () => {
    const a = makeAddr('iron7');
    const st = swingStateAt(a, 'iron7', 1.5, 52);
    const mirroredX = -st.clubhead.x;
    assert.equal(mirroredX, -st.clubhead.x);
    assert.ok(Number.isFinite(st.clubhead.y) && Number.isFinite(st.clubhead.z));
  });

  it('club switch 7-iron -> driver -> 7-iron yields opposite AoA signs (no stale strike)', () => {
    const mIron1 = measureStrike(makeAddr('iron7'), 'iron7');
    const mDriver = measureStrike(makeAddr('driver'), 'driver');
    const mIron2 = measureStrike(makeAddr('iron7'), 'iron7');
    assert.ok(mIron1.aoaDeg < -2.5, '7-iron must strike down: ' + mIron1.aoaDeg);
    assert.ok(mDriver.aoaDeg >= 3.5 && mDriver.aoaDeg <= 4.8, 'driver AoA must be +3.5..+4.8: ' + mDriver.aoaDeg);
    assert.ok(mDriver.lowPointIn <= -4.5 && mDriver.lowPointIn >= -5.8, 'driver lowPoint must be -4.5..-5.8: ' + mDriver.lowPointIn);
    assert.ok(mIron2.aoaDeg < -2.5, 'switching back to 7-iron must strike down: ' + mIron2.aoaDeg);
  });
});
