/** 3:1 metronome tests (spec DR-05). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BEATS_PRESETS, BPM_RANGE, CUE_SOUND, PUTTING_PRESET, SECONDS_PRESETS, TempoMetronome, backswingForBpm, buildSchedule, cuesInWindow, phaseAt, type AudioContextLike } from '../src/lib/metronome.ts';

test('seconds presets match the spec and are exactly 3:1', () => {
  const want: Record<string, [number, string]> = { quick: [0.7, '0.70 s back · 0.23 s down'], smooth: [0.8, '0.80 s back · 0.27 s down'], easy: [0.9, '0.90 s back · 0.30 s down'], relaxed: [1.0, '1.00 s back · 0.33 s down'] };
  assert.deepEqual(SECONDS_PRESETS.map((p) => p.label), ['Quick', 'Smooth', 'Easy', 'Relaxed']);
  for (const p of SECONDS_PRESETS) {
    assert.equal(p.backS, want[p.id][0]);
    assert.equal(p.hint, want[p.id][1]);
    assert.ok(Math.abs(p.backS / p.downS - 3) < 1e-12);
    const s = buildSchedule({ mode: 'seconds', presetId: p.id });
    assert.ok(Math.abs(s.ratio - 3) < 1e-12);
    assert.ok(Math.abs(s.cues[1].t - p.backS) < 1e-12 && Math.abs(s.cues[2].t - s.cues[1].t - p.downS) < 1e-12);
  }
  assert.equal(PUTTING_PRESET.backS, PUTTING_PRESET.downS, 'putting is 1:1');
});

test('beats mode: 3 counts back, 1 down, at any tempo', () => {
  for (let bpm = BPM_RANGE[0]; bpm <= BPM_RANGE[1]; bpm += 5) {
    const s = buildSchedule({ mode: 'beats', bpm });
    assert.ok(Math.abs(s.ratio - 3) < 1e-9);
    assert.ok(Math.abs(s.backS - 180 / bpm) < 1e-9 && Math.abs(s.downS - 60 / bpm) < 1e-9);
    assert.deepEqual(s.cues.map((c) => c.beat), [1, 2, 3]);
  }
  for (const b of BEATS_PRESETS) {
    const p = SECONDS_PRESETS.find((x) => x.id === b.id)!;
    assert.ok(Math.abs(backswingForBpm(b.bpm) - p.backS) / p.backS < 0.01, 'beats preset ≈ seconds preset');
  }
  assert.equal(BEATS_PRESETS.find((b) => b.id === 'easy')!.bpm, 200);
  const ticks = buildSchedule({ mode: 'beats', bpm: 200, countTicks: true });
  assert.equal(ticks.cues.filter((c) => c.kind === 'tick').length, 2);
  assert.equal(buildSchedule({ mode: 'beats', bpm: 999 }).bpm, BPM_RANGE[1], 'clamped');
});

test('visual phase progression: takeaway → downswing → finish → rest, top at 75%', () => {
  for (const p of SECONDS_PRESETS) {
    const s = buildSchedule({ mode: 'seconds', presetId: p.id });
    const order = ['takeaway', 'downswing', 'finish', 'rest'];
    let last = 0, lastSwing = 0;
    for (let t = 0; t < s.cycleS; t += 0.01) {
      const st = phaseAt(s, t);
      const i = order.indexOf(st.phase);
      assert.ok(i >= last, 'phases never go backwards');
      last = i;
      assert.ok(st.swingProgress >= lastSwing - 1e-12 && st.swingProgress >= 0 && st.swingProgress <= 1);
      lastSwing = st.swingProgress;
      assert.ok(st.phaseProgress >= 0 && st.phaseProgress <= 1 && st.pulse >= 0 && st.pulse <= 1);
    }
    assert.ok(Math.abs(phaseAt(s, s.backS).swingProgress - 0.75) < 1e-9, 'top at 0.75');
    assert.equal(phaseAt(s, s.backS + 0.001).checkpoint, 'top');
    assert.equal(phaseAt(s, s.backS + s.downS + 0.001).checkpoint, 'impact');
    assert.equal(phaseAt(s, 0).checkpoint, 'start');
    assert.ok(phaseAt(s, s.backS).pulse > 0.99);
    assert.equal(phaseAt(s, s.backS + s.downS).swingProgress, 1);
    assert.equal(phaseAt(s, s.cycleS + 0.01).rep, 1);
    assert.deepEqual([phaseAt(s, 0.01).beat, phaseAt(s, s.backS + 0.01).beat, phaseAt(s, s.backS + s.downS + 0.01).beat], [1, 2, 3]);
  }
});

test('cue window: three distinct pitches per rep, strike highest', () => {
  const s = buildSchedule({ mode: 'seconds', presetId: 'easy' });
  const cues = cuesInWindow(s, 10, 10, 10 + 3 * s.cycleS);
  assert.equal(cues.length, 9);
  assert.deepEqual(cues.slice(0, 3).map((c) => c.kind), ['start', 'top', 'strike']);
  const hz = [CUE_SOUND.start.hz, CUE_SOUND.top.hz, CUE_SOUND.strike.hz];
  assert.equal(new Set(hz).size, 3);
  assert.ok(CUE_SOUND.strike.hz > CUE_SOUND.top.hz && CUE_SOUND.top.hz > CUE_SOUND.start.hz);
});

function fakeAudio() {
  const made: { hz: number; at: number }[] = [];
  let closed = false;
  const param = (rec?: (v: number, t: number) => void) => ({ setValueAtTime: (v: number, t: number) => { rec?.(v, t); }, exponentialRampToValueAtTime: () => undefined });
  const ctx: AudioContextLike & { currentTime: number } = {
    currentTime: 0,
    destination: {},
    state: 'running',
    createOscillator: () => ({ type: 'sine', frequency: param((v, t) => made.push({ hz: v, at: t })), connect: () => undefined, start: () => undefined, stop: () => undefined }),
    createGain: () => ({ gain: param(), connect: () => undefined }),
    close: async () => { closed = true; },
  };
  return { ctx, made, isClosed: () => closed };
}

test('Web Audio scheduler: sample-accurate 3:1 cues, clean stop and dispose', () => {
  const a = fakeAudio();
  const m = new TempoMetronome({ audioContextFactory: () => a.ctx, vibrate: () => undefined, lookaheadMs: 100000 });
  const s = m.start({ mode: 'seconds', presetId: 'easy' });
  assert.equal(m.output, 'audio');
  for (let t = 0; t <= 2 * s.cycleS; t += 0.05) { a.ctx.currentTime = t; m.pump(); }
  const first = m.log.slice(0, 3);
  assert.deepEqual(first.map((c) => c.kind), ['start', 'top', 'strike']);
  assert.ok(Math.abs(first[1].at - first[0].at - 0.9) < 1e-9 && Math.abs(first[2].at - first[1].at - 0.3) < 1e-9);
  assert.equal(new Set(m.log.map((c) => c.at)).size, m.log.length, 'no cue scheduled twice');
  assert.deepEqual(a.made.slice(0, 3).map((x) => x.hz), [660, 880, 1320]);
  const st = m.state();
  assert.ok(st && st.rep >= 1);
  m.stop();
  assert.equal(m.running, false);
  assert.equal(m.state(), null);
  m.dispose();
  assert.equal(a.isClosed(), true);
  assert.throws(() => m.start({ mode: 'seconds' }));
});

test('silent fallback when AudioContext is absent (SSR / Node)', () => {
  assert.equal((globalThis as { AudioContext?: unknown }).AudioContext, undefined);
  let now = 0;
  const m = new TempoMetronome({ clock: () => now, lookaheadMs: 100000 });
  m.start({ mode: 'beats', bpm: 200 });
  assert.equal(m.output, 'silent');
  for (; now < 3; now += 0.05) m.pump();
  assert.deepEqual(m.log.slice(0, 3).map((c) => c.kind), ['start', 'top', 'strike']);
  assert.ok(Math.abs(m.log[1].at - m.log[0].at - 0.9) < 1e-9);
  m.dispose();
});
