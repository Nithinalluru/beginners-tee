/**
 * Beginner's Tee — 3:1 tempo metronome (spec DR-05). Seconds and beats only, in plain English.
 * Pure schedule/phase math (testable in Node) + a Web Audio look-ahead scheduler with a silent
 * fallback when AudioContext is missing (SSR, Node, old browsers). No DOM access at import time.
 */

export type TempoMode = 'seconds' | 'beats';
export interface TempoPreset {
  id: string;
  label: string;
  /** Backswing seconds. */
  backS: number;
  /** Downswing (or putting through-stroke) seconds. */
  downS: number;
  /** Short plain-English description for the chip. */
  hint: string;
  kind: 'full' | 'putt';
}

const r2 = (v: number) => v.toFixed(2);
const full = (id: string, label: string, backS: number): TempoPreset => ({
  id, label, backS, downS: backS / 3, kind: 'full',
  hint: r2(backS) + ' s back · ' + r2(backS / 3) + ' s down',
});
/** Full-swing presets, all exactly 3:1 (spec DR-05). */
export const SECONDS_PRESETS: TempoPreset[] = [
  full('quick', 'Quick', 0.7),
  full('smooth', 'Smooth', 0.8),
  full('easy', 'Easy', 0.9),
  full('relaxed', 'Relaxed', 1.0),
];
/** Putting rhythm: back and through take the same time (1:1), about 0.6 s each. */
export const PUTTING_PRESET: TempoPreset = { id: 'putting', label: 'Putting', backS: 0.6, downS: 0.6, kind: 'putt', hint: '0.60 s back · 0.60 s through' };
export const DEFAULT_PRESET_ID = 'easy';
export const presetById = (id: string): TempoPreset | undefined => [...SECONDS_PRESETS, PUTTING_PRESET].find((p) => p.id === id);

/** Beats mode: 3 counts back, 1 count down. Beats per minute ↔ seconds. */
export const BEATS_PER_BACKSWING = 3;
export const BEATS_PER_DOWNSWING = 1;
export const bpmForBackswing = (backS: number) => (60 * BEATS_PER_BACKSWING) / backS;
export const backswingForBpm = (bpm: number) => (60 * BEATS_PER_BACKSWING) / bpm;
/** Beats presets mirror the seconds presets exactly (Easy 0.90 s back = 200 beats per minute). */
export const BEATS_PRESETS = SECONDS_PRESETS.map((p) => ({ id: p.id, label: p.label, bpm: Math.round(bpmForBackswing(p.backS)) }));
export const BPM_RANGE: [number, number] = [150, 280];

export const TEMPO_COPY = {
  title: '3:1 tempo',
  explain: 'Backswing takes three times as long as the downswing.',
  beatsLegend: 'Beat 1 = start back · Beat 2 = top · Beat 3 = strike',
  beatsCount: 'Count 1-2-3 back, 4 down.',
  modeSeconds: 'Seconds',
  modeBeats: 'Beats',
  iosNote: 'On iPhone, turn off silent mode to hear the beeps.',
  start: 'Start',
  stop: 'Stop',
} as const;

export interface TempoConfig {
  mode: TempoMode;
  /** Seconds mode: a preset id. */
  presetId?: string;
  /** Beats mode: beats per minute (3 back, 1 down). */
  bpm?: number;
  /** Hold the finish before resting, seconds. */
  finishS?: number;
  /** Quiet gap between reps, seconds. */
  restS?: number;
  /** Beats mode: soft ticks on the in-between counts (2 and 3 of the backswing). */
  countTicks?: boolean;
}

export type CueKind = 'start' | 'top' | 'strike' | 'tick';
export interface Cue { kind: CueKind; /** Beat number shown in the UI (1, 2, 3; 0 for soft ticks). */ beat: 0 | 1 | 2 | 3; t: number; }
export interface Schedule {
  mode: TempoMode;
  backS: number;
  downS: number;
  finishS: number;
  restS: number;
  cycleS: number;
  ratio: number;
  bpm?: number;
  label: string;
  cues: Cue[];
}

/** Build one repeatable rep: start → top → strike → finish hold → rest. */
export function buildSchedule(cfg: TempoConfig): Schedule {
  let backS: number, downS: number, label: string, bpm: number | undefined;
  if (cfg.mode === 'beats') {
    bpm = Math.min(BPM_RANGE[1], Math.max(BPM_RANGE[0], cfg.bpm ?? 200));
    const beat = 60 / bpm;
    backS = beat * BEATS_PER_BACKSWING;
    downS = beat * BEATS_PER_DOWNSWING;
    label = Math.round(bpm) + ' beats per minute';
  } else {
    const p = presetById(cfg.presetId ?? DEFAULT_PRESET_ID) ?? presetById(DEFAULT_PRESET_ID)!;
    backS = p.backS; downS = p.downS; label = p.label + ' · ' + p.hint;
  }
  const finishS = cfg.finishS ?? 0.8;
  const restS = cfg.restS ?? 1.6;
  const cues: Cue[] = [
    { kind: 'start', beat: 1, t: 0 },
    { kind: 'top', beat: 2, t: backS },
    { kind: 'strike', beat: 3, t: backS + downS },
  ];
  if (cfg.mode === 'beats' && cfg.countTicks) {
    const beat = backS / BEATS_PER_BACKSWING;
    cues.push({ kind: 'tick', beat: 0, t: beat }, { kind: 'tick', beat: 0, t: 2 * beat });
    cues.sort((a, b) => a.t - b.t);
  }
  return { mode: cfg.mode, backS, downS, finishS, restS, cycleS: backS + downS + finishS + restS, ratio: backS / downS, bpm, label, cues };
}

export type TempoPhase = 'takeaway' | 'downswing' | 'finish' | 'rest';
export interface PhaseState {
  rep: number;
  phase: TempoPhase;
  /** Progress through the current phase, 0..1. */
  phaseProgress: number;
  /** Progress through the swing (start → strike), 0..1. The top lands at 0.75 for 3:1. */
  swingProgress: number;
  /** Progress through the whole rep, 0..1. */
  cycleProgress: number;
  /** Checkpoint just hit (within 0.08 s after its cue), for the pulse ring and label. */
  checkpoint: 'start' | 'top' | 'impact' | null;
  /** Visual pulse ring intensity 0..1, peaks on each cue and decays. */
  pulse: number;
  /** Beat shown big in the UI (1, 2, 3). */
  beat: 1 | 2 | 3;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Pure phase lookup for visual sync (mini 3D golfer + pulse ring). */
export function phaseAt(s: Schedule, elapsedS: number): PhaseState {
  const t0 = Math.max(0, elapsedS);
  const rep = Math.floor(t0 / s.cycleS);
  let t = t0 - rep * s.cycleS;
  if (t >= s.cycleS) t = 0; // float guard
  const swingS = s.backS + s.downS;
  let phase: TempoPhase, phaseProgress: number;
  if (t < s.backS) { phase = 'takeaway'; phaseProgress = t / s.backS; }
  else if (t < swingS) { phase = 'downswing'; phaseProgress = (t - s.backS) / s.downS; }
  else if (t < swingS + s.finishS) { phase = 'finish'; phaseProgress = (t - swingS) / s.finishS; }
  else { phase = 'rest'; phaseProgress = (t - swingS - s.finishS) / s.restS; }
  const W = 0.08;
  const checkpoint = t < W ? 'start' : t >= s.backS && t < s.backS + W ? 'top' : t >= swingS && t < swingS + W ? 'impact' : null;
  let last = 0;
  for (const c of s.cues) if (c.kind !== 'tick' && c.t <= t) last = c.t;
  const pulse = Math.exp(-(t - last) / 0.12);
  const beat: 1 | 2 | 3 = t < s.backS ? 1 : t < swingS ? 2 : 3;
  return { rep, phase, phaseProgress: clamp01(phaseProgress), swingProgress: clamp01(t / swingS), cycleProgress: clamp01(t / s.cycleS), checkpoint, pulse: clamp01(pulse), beat };
}

/** All cues with absolute times in [fromS, toS) for a schedule that started at startS. */
export function cuesInWindow(s: Schedule, startS: number, fromS: number, toS: number): (Cue & { at: number; rep: number })[] {
  const out: (Cue & { at: number; rep: number })[] = [];
  const firstRep = Math.max(0, Math.floor((fromS - startS) / s.cycleS) - 1);
  for (let rep = firstRep; startS + rep * s.cycleS < toS; rep++) {
    for (const c of s.cues) {
      const at = startS + rep * s.cycleS + c.t;
      if (at >= fromS && at < toS) out.push({ ...c, at, rep });
    }
  }
  return out;
}

/** Distinct pitches: start (low), top (middle), strike (high, loudest), soft count tick. */
export const CUE_SOUND: Record<CueKind, { hz: number; gain: number; durS: number }> = {
  start: { hz: 660, gain: 0.35, durS: 0.09 },
  top: { hz: 880, gain: 0.35, durS: 0.09 },
  strike: { hz: 1320, gain: 0.5, durS: 0.12 },
  tick: { hz: 440, gain: 0.12, durS: 0.05 },
};
/** Haptic pattern (ms) per cue, Android only via navigator.vibrate. */
export const CUE_VIBRATE: Record<CueKind, number> = { start: 20, top: 20, strike: 45, tick: 0 };

// ------------------------------------------------------------------ Web Audio scheduler
interface AudioParamLike { setValueAtTime(v: number, t: number): unknown; exponentialRampToValueAtTime(v: number, t: number): unknown; }
interface OscLike { type: string; frequency: AudioParamLike; connect(n: unknown): unknown; start(t: number): void; stop(t: number): void; }
interface GainLike { gain: AudioParamLike; connect(n: unknown): unknown; }
export interface AudioContextLike {
  currentTime: number;
  destination: unknown;
  state?: string;
  createOscillator(): OscLike;
  createGain(): GainLike;
  resume?(): Promise<unknown>;
  close?(): Promise<unknown>;
}

export interface MetronomeOptions {
  /** Inject an AudioContext (tests); default: window.AudioContext / webkitAudioContext when present. */
  audioContextFactory?: () => AudioContextLike | null;
  /** Inject haptics; default navigator.vibrate when present. */
  vibrate?: (ms: number) => unknown;
  /** Clock in seconds when there is no audio (silent mode). */
  clock?: () => number;
  lookaheadMs?: number;
  scheduleAheadS?: number;
}

function defaultAudioFactory(): AudioContextLike | null {
  const g = globalThis as unknown as { AudioContext?: new () => AudioContextLike; webkitAudioContext?: new () => AudioContextLike };
  const Ctor = g.AudioContext ?? g.webkitAudioContext;
  if (!Ctor) return null;
  try { return new Ctor(); } catch { return null; }
}
function defaultVibrate(): ((ms: number) => unknown) | undefined {
  const n = (globalThis as unknown as { navigator?: { vibrate?: (p: number) => boolean } }).navigator;
  return n && typeof n.vibrate === 'function' ? (ms: number) => n.vibrate!(ms) : undefined;
}

export type CueListener = (cue: Cue & { at: number; rep: number }) => void;

/** Sample-accurate look-ahead metronome. start() must be called from a user tap (iOS audio unlock). */
export class TempoMetronome {
  private opts: MetronomeOptions;
  private ctx: AudioContextLike | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private timeouts: ReturnType<typeof setTimeout>[] = [];
  private schedule: Schedule | null = null;
  private startAt = 0;
  private scheduledUntil = 0;
  private listeners = new Set<CueListener>();
  private disposed = false;
  /** Every cue handed to the audio graph (or silent timer), for QA and tests. */
  readonly log: (Cue & { at: number; rep: number })[] = [];

  constructor(opts: MetronomeOptions = {}) {
    this.opts = opts;
  }

  get running(): boolean { return this.timer !== null; }
  /** 'audio' when Web Audio is available, otherwise 'silent' (visual pulse + haptics only). */
  get output(): 'audio' | 'silent' { return this.ctx ? 'audio' : 'silent'; }
  get current(): Schedule | null { return this.schedule; }

  now(): number {
    if (this.ctx) return this.ctx.currentTime;
    const c = this.opts.clock ?? (() => (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000);
    return c();
  }

  onCue(fn: CueListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  start(cfg: TempoConfig): Schedule {
    if (this.disposed) throw new Error('Metronome disposed');
    this.stop();
    if (!this.ctx) this.ctx = (this.opts.audioContextFactory ?? defaultAudioFactory)();
    if (this.ctx?.state === 'suspended' && this.ctx.resume) void this.ctx.resume();
    this.schedule = buildSchedule(cfg);
    this.startAt = this.now() + 0.05;
    this.scheduledUntil = this.startAt;
    this.pump();
    this.timer = setInterval(() => this.pump(), this.opts.lookaheadMs ?? 25);
    return this.schedule;
  }

  /** Change tempo: restarts the rep immediately with the new timing. */
  update(cfg: TempoConfig): Schedule {
    return this.start(cfg);
  }

  /** Visual state for the pulse ring / mini golfer at the current clock. */
  state(): PhaseState | null {
    if (!this.schedule) return null;
    return phaseAt(this.schedule, this.now() - this.startAt);
  }

  /** Schedule every cue that falls inside the look-ahead window. */
  pump(): void {
    if (!this.schedule) return;
    const horizon = this.now() + (this.opts.scheduleAheadS ?? 0.12);
    if (horizon <= this.scheduledUntil) return;
    const cues = cuesInWindow(this.schedule, this.startAt, this.scheduledUntil, horizon);
    this.scheduledUntil = horizon;
    for (const c of cues) this.fire(c);
  }

  private fire(c: Cue & { at: number; rep: number }): void {
    this.log.push(c);
    const snd = CUE_SOUND[c.kind];
    if (this.ctx) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = c.kind === 'strike' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(snd.hz, c.at);
      g.gain.setValueAtTime(0.0001, c.at);
      g.gain.exponentialRampToValueAtTime(snd.gain, c.at + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, c.at + snd.durS);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(c.at);
      osc.stop(c.at + snd.durS + 0.02);
    }
    const delayMs = Math.max(0, (c.at - this.now()) * 1000);
    const vib = this.opts.vibrate ?? defaultVibrate();
    const id = setTimeout(() => {
      if (vib && CUE_VIBRATE[c.kind] > 0) vib(CUE_VIBRATE[c.kind]);
      for (const fn of this.listeners) fn(c);
    }, delayMs);
    this.timeouts.push(id);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
    for (const id of this.timeouts) clearTimeout(id);
    this.timeouts = [];
    this.schedule = null;
  }

  dispose(): void {
    this.stop();
    this.listeners.clear();
    this.disposed = true;
    if (this.ctx?.close) void this.ctx.close().catch(() => undefined);
    this.ctx = null;
  }
}
