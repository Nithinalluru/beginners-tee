/**
 * Copy rules (spec NN-1..NN-4, §1.5, DR-03..05, Q7) + drill/fault referential integrity.
 * Limits: feel ≤ 12 words (NN-3), cue/real/popover ≤ 15 (NN-2) — fault-card Real is held to ≤ 12
 * so it satisfies both the spec and the stricter M4 brief. Glossary ≤ 20 words, no jargon inside.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FAULTS, CONTRADICTIONS, CONTRADICTION_PROMPT, DIVOT_CLUES, STRIKE_CLUES, FAULT_GROUPS } from '../src/content/faults.ts';
import { DRILLS, DRILL_FILTERS, NEW_DRILL_IDS, drillById, fillHand, propRow } from '../src/content/drills.ts';
import { GLOSSARY, termById } from '../src/content/glossary.ts';
import * as Metro from '../src/lib/metronome.ts';
import { simulateShot, type Hand } from '../src/lib/dplane.ts';

const HANDS: Hand[] = ['rh', 'lh'];
const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
const each = (t: string, fn: (s: string, h: Hand) => void) => HANDS.forEach((h) => fn(fillHand(t, h), h));
const max = (t: string, n: number, what: string) => each(t, (s) => assert.ok(words(s) <= n, what + ' has ' + words(s) + ' words (max ' + n + '): "' + s + '"'));

test('fault cards: Feel ≤ 12, Real ≤ 12, Ignore-the-noise ≤ 15, headline ≤ 8', () => {
  for (const f of FAULTS) {
    max(f.headline, 8, f.id + ' headline');
    max(f.shape, 15, f.id + ' shape');
    assert.ok(f.headline.trim() && f.jargon.trim());
    for (const c of f.causes) {
      max(c.feel, 12, f.id + '/' + c.id + ' feel');
      max(c.real, 12, f.id + '/' + c.id + ' real');
      max(c.ignoreNoise, 15, f.id + '/' + c.id + ' ignoreNoise');
      max(c.label, 10, f.id + '/' + c.id + ' cause label');
      assert.ok(c.feel.trim() && c.real.trim() && c.label.trim());
    }
  }
});

test('plain English first: headlines never lead with jargon, P-codes or glossary terms', () => {
  const termPhrases = GLOSSARY.flatMap((t) => t.term.toLowerCase().split(/\s*\/\s*|\s*\(.*\)/).map((s) => s.trim()).filter((s) => s.length > 1));
  for (const f of FAULTS) each(f.headline, (s) => {
    assert.ok(!/\bP\d+\b/.test(s), 'no P-codes');
    for (const j of f.jargon.toLowerCase().split(/\s*\/\s*/)) if (j !== 'putt push' && j !== 'putt pull') assert.ok(!s.toLowerCase().includes(j), f.id + ' headline contains its jargon "' + j + '"');
    for (const p of termPhrases) assert.ok(!new RegExp('\\b' + p.replace(/[.*+?^$()|[\]\\]/g, '\\$&') + '\\b', 'i').test(s), f.id + ' headline uses glossary term "' + p + '": ' + s);
  });
  const thin = FAULTS.find((f) => f.id === 'thin')!;
  assert.equal(thin.headline, 'Low screaming line drive');
});

test('handedness: lateral copy mirrors, nothing left unfilled', () => {
  for (const f of FAULTS) {
    const texts = [f.headline, f.shape, ...f.causes.flatMap((c) => [c.label, c.feel, c.real, c.ignoreNoise])];
    for (const t of texts) each(t, (s) => assert.ok(!/[{}]/.test(s), s));
    if (['slice', 'push-slice', 'hook', 'push-draw', 'push', 'pull', 'shank', 'putt-push', 'putt-pull'].includes(f.id))
      assert.notEqual(fillHand(f.headline, 'rh'), fillHand(f.headline, 'lh'), f.id + ' headline mirrors');
  }
  assert.equal(fillHand('{lead} wrist flat', 'rh'), 'Left wrist flat');
  assert.equal(fillHand('Swing out to {trail} field', 'lh'), 'Swing out to left field');
});

test('fault content: every glossary chip and drill id resolves', () => {
  for (const f of FAULTS) {
    assert.ok(termById(f.glossaryId), f.id + ' glossary ' + f.glossaryId);
    assert.ok(f.causes.length >= 1);
    for (const c of f.causes) {
      if (c.chip) assert.ok(termById(c.chip), f.id + '/' + c.id + ' chip ' + c.chip);
      assert.equal(c.drills.length, 2);
      assert.notEqual(c.drills[0], c.drills[1]);
      for (const d of c.drills) assert.ok(drillById(d), f.id + '/' + c.id + ' → missing drill ' + d);
    }
  }
  assert.equal(new Set(FAULT_GROUPS.map((g) => g.id)).size, 4);
  for (const g of FAULT_GROUPS) assert.ok(FAULTS.some((f) => f.group === g.id));
});

test('contradiction copy: plain, short, filled for both hands', () => {
  assert.equal(CONTRADICTION_PROMPT, 'These clues don’t usually go together — re-check?');
  assert.equal(new Set(CONTRADICTIONS.map((c) => c.id)).size, CONTRADICTIONS.length);
  for (const c of CONTRADICTIONS) max(c.why, 20, 'contradiction ' + c.id);
  for (const c of [...DIVOT_CLUES, ...STRIKE_CLUES]) { max(c.label, 6, 'clue ' + c.id); max(c.note, 6, 'clue note ' + c.id); }
});

test('drills: limits, fields, referential integrity', () => {
  const ids = DRILLS.map((d) => d.id);
  assert.equal(new Set(ids).size, ids.length, 'unique drill ids');
  const faultIds = new Set(FAULTS.map((f) => f.id));
  const legacy = ['towel-behind-ball', 'headcover-under-arm', 'alignment-gate', 'step-through', 'nine-to-three', 'pump-and-go', 'split-hand', 'tee-line', 'feet-together', 'pause-top', 'chair-hips', 'lead-arm', 'driver-tilt', 'toe-up-chip'];
  for (const id of legacy) assert.ok(drillById(id), 'legacy drill kept: ' + id);
  for (const d of DRILLS) {
    max(d.tagline, 15, d.id + ' tagline');
    max(d.feel, 12, d.id + ' feel');
    max(d.real, 12, d.id + ' real');
    assert.ok(d.setup.length >= 1 && d.setup.length <= 3, d.id + ' setup ≤ 3 steps');
    for (const s of d.setup) max(s, 15, d.id + ' setup step');
    assert.equal(d.checkpoints.length, 3);
    for (const s of d.checkpoints) max(s, 15, d.id + ' checkpoint');
    assert.ok(d.fixes.length >= 1 && d.fixes.every((f) => faultIds.has(f)), d.id + ' fixes valid faults');
    assert.ok(d.reps > 0 && d.minutes > 0 && d.cats.length > 0);
    assert.ok(propRow(d).length >= 1 && propRow(d).every((p) => p.trim().length > 0));
    for (const c of d.cats) assert.ok(DRILL_FILTERS.some((f) => f.id === c));
    if (d.demo) assert.ok(simulateShot(d.demo).points.length > 0);
    if (d.preview.showFault) assert.ok(faultIds.has(d.preview.showFault));
    for (const t of [d.name, d.tagline, d.feel, d.real, d.fixesLabel, ...d.setup, ...d.checkpoints]) each(t, (s) => assert.ok(!/[{}]/.test(s)));
  }
  // Marcus's drill-audit fixes
  assert.ok(drillById('alignment-gate')!.checkpoints.some((c) => /face square/i.test(c) && /in-to-out/i.test(c)));
  assert.ok(/choke down 1–2/i.test(drillById('toe-up-chip')!.setup.join(' ')));
});

test('DR-04: the 5 new putting / short-game drills exist and are complete', () => {
  assert.deepEqual([...NEW_DRILL_IDS], ['shank-gate', 'putting-gate', 'lead-hand-putts', 'ladder-lag', 'towel-chip']);
  const names: Record<string, RegExp> = { 'shank-gate': /Shank Gate/, 'putting-gate': /Putting Gate/, 'lead-hand-putts': /Lead-Hand-Only Putts/, 'ladder-lag': /Ladder Lag/, 'towel-chip': /Landing-Spot Towel Chip/ };
  for (const id of NEW_DRILL_IDS) {
    const d = drillById(id)!;
    assert.ok(d, id);
    assert.match(d.name, names[id]);
    assert.equal(d.isNew, true);
    assert.ok(d.cats.includes('putting') || d.cats.includes('short-game'), id + ' is putting/short game');
    assert.ok(d.setup.length === 3 && d.checkpoints.length === 3 && d.feel && d.real && d.tagline && d.reps > 0);
  }
  assert.ok(drillById('shank-gate')!.setup[0].includes('1 inch outside the toe'));
  assert.ok(drillById('putting-gate')!.props.some((p) => p.kind === 'tee' && p.count === 2) && drillById('putting-gate')!.props.some((p) => p.kind === 'coin'));
  assert.ok(drillById('lead-hand-putts')!.variants?.some((v) => v.id === 'lead-hand-low'));
  assert.ok(/3, 6 and 9 feet/.test(drillById('ladder-lag')!.setup[0]));
  assert.ok(DRILLS.filter((d) => d.cats.includes('putting')).length >= 2, 'at least 2 putting drills (Sam criterion 3)');
});

test('glossary: ≤ 20 words, unique, no recursive jargon, covers Sam’s list and every chip', () => {
  const ids = GLOSSARY.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  const phrases = GLOSSARY.map((t) => ({ id: t.id, ps: t.term.toLowerCase().replace(/\(.*?\)/g, '').split(/\s*\/\s*/).map((s) => s.trim()).filter((s) => s.length > 1) }));
  for (const t of GLOSSARY) {
    assert.ok(words(t.def) <= 20, t.id + ' def has ' + words(t.def) + ' words');
    for (const o of phrases) if (o.id !== t.id) for (const p of o.ps) {
      const re = new RegExp('(^|[^a-z0-9-])' + p.replace(/[.*+?^$()|[\]\\]/g, '\\$&') + '($|[^a-z0-9-])', 'i');
      assert.ok(!re.test(t.def), t.id + ' definition uses jargon "' + p + '": ' + t.def);
    }
  }
  const required = ['p-positions', 'face-on', 'dtl', 'lead', 'trail', 'takeaway', 'nine-to-three', 'top', 'transition', 'slot', 'shallowing', 'casting', 'over-the-top', 'chicken-wing', 'reverse-pivot', 'early-extension', 'flip', 'low-point', 'shaft-lean', 'attack-angle', 'clubface', 'path', 'd-plane', 'start-line', 'curve', 'hook', 'slice', 'draw', 'fade', 'push', 'pull', 'fat', 'thin', 'topped', 'shank', 'sky-ball', 'divot', 'impact-tape', 'knuckles', 'grip-vs', 'grip-pressure', 'interlock', 'overlap', 'ten-finger', 'reverse-overlap', 'claw', 'left-hand-low', 'choke', 'loft', 'bounce', 'lie-angle', 'cavity-back', 'blade', 'forged', 'sgi', 'offset', 'cc-460', 'hosel', 'ferrule', 'crown', 'sky-marks', 'draw-bias', 'shaft-flex', 'graphite-steel', 'swing-speed', 'carry', 'tempo', 'honors', 'double-par'];
  for (const id of required) assert.ok(termById(id), 'glossary missing ' + id);
});

test('tempo: seconds and beats only — zero "frames" jargon anywhere', () => {
  const files = ['src/lib/metronome.ts', 'src/content/drills.ts', 'src/content/faults.ts', 'src/content/glossary.ts'];
  for (const f of files) {
    const src = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.ok(!/\bframes?\b/i.test(src), f + ' mentions frames');
    assert.ok(!/\bfps\b/i.test(src), f + ' mentions fps');
  }
  const strings: string[] = [
    ...Object.values(Metro.TEMPO_COPY),
    ...Metro.SECONDS_PRESETS.flatMap((p) => [p.label, p.hint]),
    Metro.PUTTING_PRESET.label, Metro.PUTTING_PRESET.hint,
    ...Metro.BEATS_PRESETS.map((p) => p.label),
    Metro.buildSchedule({ mode: 'beats', bpm: 200 }).label,
    Metro.buildSchedule({ mode: 'seconds', presetId: 'quick' }).label,
  ];
  for (const s of strings) {
    assert.ok(!/frame|fps|\b\d+\s*\/\s*\d+\b/i.test(s), 'tempo copy: "' + s + '"');
    assert.ok(words(s) <= 15, s);
  }
  assert.equal(Metro.TEMPO_COPY.beatsLegend, 'Beat 1 = start back · Beat 2 = top · Beat 3 = strike');
});
