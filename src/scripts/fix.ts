/**
 * Fix tab controller (Milestone 4): miss picker → optional clues → Fault vs Fix result.
 * Physics + diagnosis come from the read-only modules src/lib/dplane*.ts and src/content/faults.ts.
 */
import { dplaneDiagram, simulateShot, CLUBS, type DClub, type Hand, type ShotInput, type ShotResult } from '../lib/dplane';
import { diagnose, detectContradictions, type Diagnosis } from '../lib/dplane-diagnose';
import { DIVOT_CLUES, FAULTS, STRIKE_CLUES, faultById, type Clues, type DivotClue, type FaultCard, type FaultId, type StrikeClue } from '../content/faults';
import { fillHand } from '../content/drills';
import { addDrill, addFeel, readToday, swapFeel, type TodayFeel } from '../lib/today';
import { withBase } from '../lib/url';
import { glossChip } from './glossary';
import { FlightScene, hasWebGL2, type CamMode, type FlightSpec } from '../fix/flight-scene';

type Step = 'pick' | 'clues' | 'result';
interface State {
  hand: Hand;
  fault: FaultId | null;
  step: Step;
  clues: Clues;
  skipped: boolean;
  continued: boolean;
  cam: CamMode;
  face: number | null;
  path: number | null;
}

const HAND_KEY = 'bt.v3.hand';
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const root = $('fx');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const state: State = { hand: 'rh', fault: null, step: 'pick', clues: {}, skipped: false, continued: false, cam: 'behind', face: null, path: null };

// ------------------------------------------------------------------ helpers
const side = (v: number, eps = 0.5) => (v > eps ? 'right' : v < -eps ? 'left' : '');
const deg = (v: number) => (Math.abs(v) < 0.05 ? '0°' : (v > 0 ? '+' : '−') + Math.abs(Math.round(v * 10) / 10) + '°');
const store = {
  get(k: string) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

function readURL() {
  const q = new URLSearchParams(location.search);
  const f = q.get('fault');
  state.fault = f && faultById(f) ? (f as FaultId) : null;
  const d = q.get('divot') as DivotClue | null;
  const s = q.get('strike') as StrikeClue | null;
  state.clues = {};
  if (d && DIVOT_CLUES.some((x) => x.id === d)) state.clues.divot = d;
  if (s && STRIKE_CLUES.some((x) => x.id === s)) state.clues.strike = s;
  const club = q.get('club') as DClub | null;
  if (club && club in CLUBS) state.clues.club = club;
  state.skipped = q.get('skip') === '1';
  state.continued = q.get('go') === '1';
  const st = q.get('step');
  const hasClues = !!(state.clues.divot || state.clues.strike);
  if (!state.fault) state.step = 'pick';
  else if (st === 'clues') state.step = 'clues';
  else if (st === 'result' || state.skipped || state.continued || hasClues) state.step = 'result';
  else state.step = 'clues';
  const h = q.get('hand');
  state.hand = h === 'lh' || h === 'rh' ? h : store.get(HAND_KEY) === 'lh' ? 'lh' : 'rh';
}

function writeURL() {
  const q = new URLSearchParams();
  if (state.fault) {
    q.set('fault', state.fault);
    if (state.clues.divot) q.set('divot', state.clues.divot);
    if (state.clues.strike) q.set('strike', state.clues.strike);
    if (state.clues.club) q.set('club', state.clues.club);
    if (state.step === 'result' && state.skipped) q.set('skip', '1');
    q.set('step', state.step);
  }
  const s = q.toString();
  history.replaceState(history.state, '', location.pathname + (s ? '?' + s : '') + location.hash);
}

const fault = (): FaultCard | null => (state.fault ? faultById(state.fault) ?? null : null);
const sliderActive = () => state.face !== null || state.path !== null;

function missInput(f: FaultCard): ShotInput {
  const c = state.clues.club;
  return c && c !== f.miss.club && f.group !== 'putting' && c !== 'putter' ? { ...f.miss, club: c, aoa: undefined } : f.miss;
}

// ------------------------------------------------------------------ scene
let scene: FlightScene | null = null;
const canvas = $<HTMLCanvasElement>('fx-canvas');
const stage = $('fx-stage');

function safeRect() {
  const w = stage.clientWidth, h = stage.clientHeight;
  const dp = $('fx-dp');
  const cap = $('fx-caption');
  const desktop = matchMedia('(min-width: 1024px)').matches;
  const s = { top: 64, bottom: 16, left: 8, right: 8 };
  if (!dp.hidden) {
    if (desktop) s.left = dp.offsetWidth + 28;
    else s.bottom = dp.offsetHeight + 22;
  }
  if (!desktop && !cap.hidden) s.top = cap.offsetTop + cap.offsetHeight + 6;
  if (desktop) s.top = 70;
  void w; void h;
  return s;
}

// ------------------------------------------------------------------ D-plane inset (FIX-PHYS-03)
const NS = 'http://www.w3.org/2000/svg';
function svgEl<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}
function drawDPlane(missIn: ShotInput, fixIn: ShotInput | null) {
  const svg = $('fx-dp-svg');
  svg.replaceChildren();
  const d = dplaneDiagram(missIn, state.hand);
  const ox = 90, oy = 132;
  const dir = (a: number, len: number) => { const r = (a * Math.PI) / 180; return [ox + Math.sin(r) * len, oy - Math.cos(r) * len]; };
  // target line (white)
  svg.append(svgEl('line', { x1: ox, y1: oy + 12, x2: ox, y2: 12, class: 'fx-dp-target' }));
  svg.append(svgEl('path', { d: 'M86 17 90 10 94 17', class: 'fx-dp-target-head' }));
  // arrow head marker defs
  const defs = svgEl('defs', {});
  for (const [id, col] of [['fx-ah-miss', '#D9483B'], ['fx-ah-fix', '#1B8A5A']] as const) {
    const m = svgEl('marker', { id, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 5, markerHeight: 5, orient: 'auto-start-reverse' });
    m.append(svgEl('path', { d: 'M0 0 10 5 0 10z', fill: col }));
    defs.append(m);
  }
  svg.append(defs);
  const arrow = (a: number, len: number, cls: string, marker: string) => {
    const [x, y] = dir(a, len);
    svg.append(svgEl('line', { x1: ox, y1: oy, x2: x.toFixed(1), y2: y.toFixed(1), class: cls, 'marker-end': 'url(#' + marker + ')' }));
  };
  if (fixIn) {
    const fd = dplaneDiagram(fixIn, state.hand);
    arrow(fd.pathDeg, 92, 'fx-dp-path fx-dp-fix', 'fx-ah-fix');
  }
  arrow(d.pathDeg, 104, 'fx-dp-path fx-dp-miss', 'fx-ah-miss');
  // face line (gold), perpendicular to the face direction, ≥ 2× earlier length
  const fr = (d.faceDeg * Math.PI) / 180;
  const hx = Math.cos(fr) * 44, hy = Math.sin(fr) * 44;
  svg.append(svgEl('line', { x1: (ox - hx).toFixed(1), y1: (oy - hy).toFixed(1), x2: (ox + hx).toFixed(1), y2: (oy + hy).toFixed(1), class: 'fx-dp-face' }));
  // ball
  svg.append(svgEl('circle', { cx: ox, cy: oy, r: 5.5, class: 'fx-dp-ball' }));
  $('fx-dp-ftt').textContent = d.faceToTargetLabel.replace('Face to target ', '');
  $('fx-dp-ftp').textContent = d.faceToPathLabel.replace('Face to path ', '');
  $('fx-dp-badge').textContent = d.hand === 'lh' ? 'Left-handed' : 'Right-handed';
}

// ------------------------------------------------------------------ plain-English flight readout
function describe(r: ShotResult): string {
  const putt = r.input.club === 'putter';
  const startW = r.startLineDeg;
  const st = side(startW, putt ? 0.3 : 0.8);
  if (putt) return st ? 'Rolls ' + st + ' of the hole' : 'Rolls straight at the hole';
  const ftp = r.rel.faceToPath;
  // world curve sign: RH curve sign == sign(ftp); LH mirrored
  const cw = state.hand === 'lh' ? -ftp : ftp;
  const cs = Math.abs(ftp) < 0.5 ? '' : cw > 0 ? 'right' : 'left';
  let out = st ? 'Starts ' + st : 'Starts on line';
  out += cs ? ', curves ' + cs : ', flies straight';
  const c = r.input.contact;
  if (c === 'fat') out += ' · short and weak';
  if (c === 'thin') out += ' · low and running';
  if (c === 'topped') out += ' · along the ground';
  if (r.input.strike === 'hosel') out = 'Shoots sharply ' + (st || 'off line') + ' · low and weak';
  if (r.input.strike === 'crown') out += ' · high and short';
  return out;
}

// ------------------------------------------------------------------ clue tiles (SVG visuals)
function divotSVG(id: DivotClue) {
  const svg = svgEl('svg', { viewBox: '0 0 72 48', 'aria-hidden': 'true', class: 'fx-clue-svg' });
  const rot: Record<DivotClue, number> = { behind: 0, 'out-to-in': -28, none: 0, after: 0, 'in-to-out': 28 };
  const m = state.hand === 'lh' ? -1 : 1;
  svg.append(svgEl('path', { d: 'M36 46V3', class: 'fx-clue-target' }));
  svg.append(svgEl('path', { d: 'M33 7 36 2.5 39 7', class: 'fx-clue-target' }));
  if (id !== 'none') {
    const cx = 36, cy = id === 'behind' ? 35 : id === 'after' ? 19 : 27;
    const g = svgEl('g', { class: 'fx-clue-rot' });
    g.style.setProperty('--rot', rot[id] * m + 'deg');
    g.style.setProperty('--cx', cx + 'px');
    g.style.setProperty('--cy', cy + 'px');
    g.append(svgEl('path', { d: 'M31 ' + (cy + 9) + ' Q27 ' + cy + ' 31 ' + (cy - 10) + ' L41 ' + (cy - 10) + ' Q45 ' + cy + ' 41 ' + (cy + 9) + ' Z', class: 'fx-clue-divot' }));
    for (let k = 0; k < 3; k++) g.append(svgEl('path', { d: 'M' + (33 + k * 3) + ' ' + (cy + 6) + ' V' + (cy - 7), class: 'fx-clue-groove' }));
    svg.append(g);
  } else {
    svg.append(svgEl('path', { d: 'M24 30c6-2 18-2 24 0', class: 'fx-clue-brush' }));
  }
  const by = id === 'behind' ? 22 : id === 'after' ? 33 : 27;
  svg.append(svgEl('circle', { cx: 36, cy: by, r: 4.2, class: 'fx-clue-ball' }));
  return svg;
}

function strikeSVG(id: StrikeClue) {
  const svg = svgEl('svg', { viewBox: '0 0 72 48', 'aria-hidden': 'true', class: 'fx-clue-svg' });
  const m = state.hand === 'lh' ? -1 : 1;
  if (id === 'crown') {
    svg.append(svgEl('path', { d: 'M12 36c2-12 12-18 26-18s22 4 24 10l-2 8z', class: 'fx-clue-head' }));
    svg.append(svgEl('path', { d: 'M12 36h48', class: 'fx-clue-sole' }));
    svg.append(svgEl('ellipse', { cx: 37, cy: 18.5, rx: 5, ry: 2.4, class: 'fx-clue-mark' }));
    return svg;
  }
  // face view: heel toward the shaft (trail side → screen right for RH)
  const heelX = 22, toeX = 56;
  svg.append(svgEl('path', { d: 'M' + (m > 0 ? 14 : 58) + ' 4 L' + (m > 0 ? 20 : 52) + ' 6 L' + (m > 0 ? heelX + 2 : 72 - heelX - 2) + ' 40 L' + (m > 0 ? 12 : 60) + ' 38 Z', class: 'fx-clue-hosel' }));
  const g = svgEl('g', { class: 'fx-clue-mirror' });
  g.style.setProperty('--mx', m < 0 ? '-1' : '1');
  g.append(svgEl('path', { d: 'M' + heelX + ' 8 L' + (toeX - 4) + ' 6 Q' + (toeX + 4) + ' 20 ' + (toeX - 2) + ' 38 Q40 43 ' + (heelX + 2) + ' 40 Q' + (heelX - 3) + ' 24 ' + heelX + ' 8 Z', class: 'fx-clue-face' }));
  for (let k = 0; k < 5; k++) g.append(svgEl('path', { d: 'M' + (28 + k * 5) + ' ' + (12 + k * 0.2) + ' L' + (27 + k * 5) + ' 36', class: 'fx-clue-groove' }));
  const pos: Record<StrikeClue, [number, number]> = { heel: [27, 24], toe: [52, 23], low: [39, 36], center: [39, 23], crown: [0, 0] };
  const [mx, my] = pos[id];
  g.append(svgEl('ellipse', { cx: mx, cy: my, rx: 4.6, ry: 3.6, class: 'fx-clue-mark' }));
  svg.append(g);
  return svg;
}

function buildClueTiles() {
  const f = fault();
  if (!f) return;
  const dv = $('fx-divots'); dv.replaceChildren();
  for (const c of DIVOT_CLUES) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fx-clue'; b.dataset.divot = c.id;
    b.setAttribute('aria-pressed', String(state.clues.divot === c.id));
    b.append(divotSVG(c.id));
    const t = document.createElement('span'); t.textContent = fillHand(c.label, state.hand);
    b.append(t);
    b.addEventListener('click', () => { state.clues.divot = state.clues.divot === c.id ? undefined : c.id; state.continued = false; render(); });
    dv.append(b);
  }
  $('fx-divot-block').hidden = !f.clues.includes('divot');
  const st = $('fx-strikes'); st.replaceChildren();
  for (const c of STRIKE_CLUES) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'fx-clue'; b.dataset.strike = c.id;
    b.setAttribute('aria-pressed', String(state.clues.strike === c.id));
    b.append(strikeSVG(c.id));
    const t = document.createElement('span'); t.textContent = c.label;
    b.append(t);
    b.addEventListener('click', () => { state.clues.strike = state.clues.strike === c.id ? undefined : c.id; state.continued = false; render(); });
    st.append(b);
  }
}

// ------------------------------------------------------------------ result card
const SWING_LINKS: Record<FaultId, { href: string; text: string }> = {
  slice: { href: '/?club=iron7&view=dtl', text: 'See the swing path from behind' },
  'push-slice': { href: '/?club=iron7&view=face', text: 'See impact from the front' },
  hook: { href: '/?club=iron7&mode=grip', text: 'Check your grip in 3D' },
  'push-draw': { href: '/?club=iron7&view=dtl', text: 'See the swing path from behind' },
  push: { href: '/?club=iron7&view=setup', text: 'Check your aim from above' },
  pull: { href: '/?club=iron7&view=setup', text: 'Check your shoulders from above' },
  fat: { href: '/?club=iron7&view=dtl', text: 'See where the low point sits' },
  thin: { href: '/?club=iron7&view=dtl', text: 'See the iron strike from behind' },
  topped: { href: '/?club=iron7&view=face', text: 'See posture from the front' },
  shank: { href: '/?club=iron7&view=setup', text: 'Check your distance from the ball' },
  'sky-ball': { href: '/?club=driver&view=dtl', text: 'See the driver sweep up' },
  'putt-push': { href: '/?club=putter&view=setup', text: 'See the putter setup' },
  'putt-pull': { href: '/?club=putter&view=dtl', text: 'See the putting stroke' },
};

let current: Diagnosis | null = null;

function feelId(d: Diagnosis) { return 'fix:' + d.fault.id + ':' + d.cause.id; }

function renderResult(d: Diagnosis) {
  $('fx-cause-title').textContent = d.copy.cause;
  const cc = $('fx-cause-chip'); cc.replaceChildren();
  if (d.cause.chip) { const c = glossChip(d.cause.chip); if (c) cc.append(c); }
  cc.hidden = !cc.childElementCount;
  $('fx-noise').textContent = d.copy.ignoreNoise;
  $('fx-feel').textContent = d.copy.feel;
  $('fx-real').textContent = d.copy.real;
  const dl = $('fx-drills'); dl.replaceChildren();
  d.drills.slice(0, 2).forEach((dr, i) => {
    const a = document.createElement('a');
    a.className = 'fx-drill'; a.href = withBase('/drills/?d=' + encodeURIComponent(dr.id));
    const n = document.createElement('span'); n.className = 'fx-drill-n num'; n.textContent = String(i + 1);
    const t = document.createElement('span'); t.className = 'fx-drill-t';
    const b = document.createElement('b'); b.textContent = dr.name;
    const s = document.createElement('span'); s.textContent = fillHand(dr.tagline, state.hand);
    t.append(b, s);
    const ch = svgEl('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'fx-chev' });
    ch.append(svgEl('path', { d: 'M9 5l7 7-7 7' }));
    a.append(n, t, ch);
    dl.append(a);
  });
  const sw = SWING_LINKS[d.fault.id];
  ($('fx-swing-link') as HTMLAnchorElement).href = withBase(sw.href);
  $('fx-swing-text').textContent = sw.text;

  // flight numbers
  const fn = $('fx-flightnums'); fn.replaceChildren();
  const putt = d.missFlight.input.club === 'putter';
  const row = (label: string, miss: string, fix: string) => {
    const r = document.createElement('div'); r.className = 'fx-fn-row';
    const l = document.createElement('span'); l.className = 'fx-fn-l'; l.textContent = label;
    const m = document.createElement('span'); m.className = 'fx-fn-m num'; m.textContent = miss;
    const x = document.createElement('span'); x.className = 'fx-fn-f num'; x.textContent = fix;
    r.append(l, m, x); fn.append(r);
  };
  const head = document.createElement('div'); head.className = 'fx-fn-row fx-fn-head';
  head.append(Object.assign(document.createElement('span'), { textContent: putt ? 'Putt' : 'Flight' }));
  const hm = document.createElement('span'); hm.className = 'fx-fn-m'; hm.textContent = 'Your miss';
  const hf = document.createElement('span'); hf.className = 'fx-fn-f'; hf.textContent = 'Fixed';
  head.append(hm, hf); fn.append(head);
  const off = (r: ShotResult) => { const s = side(r.offlineM, putt ? 0.05 : 1); const v = Math.abs(putt ? r.offlineM / 0.3048 : r.offlineYd); return s ? Math.round(v) + (putt ? ' ft ' : ' yd ') + s : 'On line'; };
  if (!putt) row('Carry', Math.round(d.missFlight.carryYd) + ' yd', Math.round(d.fixFlight.carryYd) + ' yd');
  row(putt ? 'Finish' : 'Finish offline', off(d.missFlight), off(d.fixFlight));
  row('Clubface to target', deg(d.missDiagram.faceToTarget), deg(d.fixDiagram.faceToTarget));
  row('Face to path', deg(d.missDiagram.faceToPath), deg(d.fixDiagram.faceToPath));

  // glossary: curated 3–8
  const gl = $('fx-result-gloss'); gl.replaceChildren();
  const ids = ['d-plane', 'clubface', 'path', 'start-line', d.fault.glossaryId, d.cause.chip ?? '', d.fault.group === 'contact' ? 'low-point' : 'curve'];
  const uniq = [...new Set(ids.filter(Boolean))].slice(0, 7);
  for (const id of uniq) { const c = glossChip(id); if (c) gl.append(c); }

  const added = readToday().feels.some((x) => x.id === feelId(d));
  const btn = $('fx-add') as HTMLButtonElement;
  btn.textContent = added ? 'On Today’s Range Card' : 'Add to Today’s Range Card';
  btn.dataset.added = String(added);
  $('fx-today').hidden = !added;
  $('fx-today-text').textContent = added ? 'Saved for today.' : '';
}

// ------------------------------------------------------------------ toast
let toastTimer = 0;
function toast(msg: string) {
  const t = $('fx-toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { t.hidden = true; }, 2600);
}

// ------------------------------------------------------------------ swap sheet
let swapReturn: HTMLElement | null = null;
function openSwap(feel: TodayFeel) {
  const t = readToday();
  $('fx-swap-new').textContent = feel.feel;
  const list = $('fx-swap-list'); list.replaceChildren();
  for (const cur of t.feels) {
    const row = document.createElement('div'); row.className = 'fx-swap-row';
    const tx = document.createElement('span'); tx.textContent = cur.feel;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'fx-btn'; b.textContent = 'Swap';
    b.setAttribute('aria-label', 'Swap out: ' + cur.feel);
    b.addEventListener('click', () => {
      swapFeel(cur.id, feel);
      closeSwap();
      if (current) renderResult(current);
      toast('Swapped into Today’s Range Card');
    });
    row.append(tx, b); list.append(row);
  }
  swapReturn = document.activeElement as HTMLElement;
  $('fx-scrim').hidden = false; $('fx-swap').hidden = false;
  ($('fx-swap-close') as HTMLButtonElement).focus();
}
function closeSwap() {
  $('fx-scrim').hidden = true; $('fx-swap').hidden = true;
  swapReturn?.focus();
}

// ------------------------------------------------------------------ sliders
function syncSliders(f: FaultCard) {
  const base = missInput(f);
  const faceEl = $<HTMLInputElement>('fx-face'), pathEl = $<HTMLInputElement>('fx-path');
  const fv = state.face ?? base.face, pv = state.path ?? base.path;
  const lh = state.hand === 'lh';
  // LH: mirror the slider so screen-left = world-left (trail side for LH)
  faceEl.value = String(lh ? -fv : fv);
  pathEl.value = String(lh ? -pv : pv);
  for (const el of [faceEl, pathEl]) {
    const min = Number(el.min), max = Number(el.max);
    el.style.setProperty('--fill', ((Number(el.value) - min) / (max - min)) * 100 + '%');
  }
  // handedness-relative number shown as the golfer feels it
  $('fx-face-val').textContent = deg(fv);
  $('fx-path-val').textContent = deg(pv);
  $('fx-face-lo').textContent = lh ? 'Open · left' : 'Closed · left';
  $('fx-face-hi').textContent = lh ? 'Closed · right' : 'Open · right';
  $('fx-path-lo').textContent = lh ? 'In-to-out · left' : 'Out-to-in · left';
  $('fx-path-hi').textContent = lh ? 'Out-to-in · right' : 'In-to-out · right';
  faceEl.setAttribute('aria-valuetext', deg(fv));
  pathEl.setAttribute('aria-valuetext', deg(pv));
}

function sliderContradiction(f: FaultCard, r: ShotResult): string | null {
  if (!sliderActive()) return null;
  const m = simulateShot(missInput(f), state.hand);
  const putt = f.group === 'putting';
  const cs = (x: ShotResult) => (Math.abs(x.rel.faceToPath) < 0.5 ? 0 : Math.sign(x.curveM) || Math.sign(x.rel.faceToPath) * (state.hand === 'lh' ? -1 : 1));
  const ss = (x: ShotResult) => (Math.abs(x.startLineDeg) < (putt ? 0.3 : 0.8) ? 0 : Math.sign(x.startLineDeg));
  if (putt || f.group === 'straight' || f.id === 'shank') {
    if (ss(r) !== ss(m)) return 'This no longer matches your miss: it now ' + (putt ? 'rolls ' : 'starts ') + (ss(r) === 0 ? 'on line' : side(ss(r))) + '.';
    if (!putt && f.group === 'straight' && cs(r) !== 0) return 'This no longer matches your miss: it now curves ' + side(cs(r)) + '.';
    return null;
  }
  if (f.group === 'curves') {
    if (cs(r) !== cs(m)) return 'This no longer matches your miss: it now ' + (cs(r) === 0 ? 'flies straight' : 'curves ' + side(cs(r))) + '.';
    if (f.id !== 'slice' && ss(r) !== ss(m) && ss(m) !== 0) return 'This no longer matches your miss: it now starts ' + (ss(r) === 0 ? 'on line' : side(ss(r))) + '.';
  }
  return null;
}

// ------------------------------------------------------------------ main render
function render(opts: { replay?: boolean } = {}) {
  const f = fault();
  root.dataset.step = state.step;
  root.dataset.hand = state.hand;
  root.dataset.fault = state.fault ?? '';
  // hand controls
  document.querySelectorAll<HTMLButtonElement>('.fx-seg [data-hand]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hand === state.hand)));
  document.querySelectorAll<HTMLButtonElement>('.fx-seg [data-cam]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cam === state.cam)));
  $('fx-badge').textContent = state.hand === 'rh' ? 'Right' : 'Left';
  document.querySelectorAll<HTMLElement>('.fx-tile-head').forEach((el) => { el.textContent = fillHand(el.dataset.fill ?? '', state.hand); });
  document.querySelectorAll<HTMLButtonElement>('.fx-tile').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.fault === state.fault)));

  const pick = root.querySelector<HTMLElement>('[data-view="pick"]')!;
  const miss = root.querySelector<HTMLElement>('[data-view="miss"]')!;
  pick.hidden = !!f;
  miss.hidden = !f;

  const flights: FlightSpec[] = [];
  let putting = false;
  const cap = $('fx-caption');
  const dp = $('fx-dp');
  const legend = $('fx-legend');

  if (!f) {
    current = null;
    cap.hidden = false;
    $('fx-cap-title').textContent = 'Pick the shot you hit';
    $('fx-cap-sub').textContent = 'Your flight appears here in 3D';
    dp.hidden = true; legend.hidden = true;
    $('fx-replay').hidden = true;
  } else {
    const d = diagnose(f.id, state.clues, state.hand);
    current = d;
    putting = f.group === 'putting';
    const base = missInput(f);
    const exploring = sliderActive();
    const sliderInput: ShotInput = { ...base, face: state.face ?? base.face, path: state.path ?? base.path };
    const shown = exploring ? simulateShot(sliderInput, state.hand) : d.missFlight;
    const result = state.step === 'result';

    if (result && !exploring) {
      for (const b of d.band) if (d.band.length > 1) flights.push({ shot: b, kind: 'band' });
      flights.push({ shot: d.fixFlight, kind: 'fix' });
    }
    flights.push({ shot: shown, kind: 'miss' });

    cap.hidden = false;
    $('fx-cap-title').textContent = exploring ? 'Your face & path' : d.copy.headline;
    $('fx-cap-sub').textContent = describe(shown);
    dp.hidden = false;
    drawDPlane(exploring ? sliderInput : base, result && !exploring ? d.fixFlight.input : null);
    legend.hidden = !(result && !exploring);
    $('fx-lg-band-wrap').hidden = d.band.length <= 1;
    $('fx-lg-miss').textContent = 'Your miss';
    $('fx-replay').hidden = false;

    // miss bar
    $('fx-miss-head').textContent = d.copy.headline;
    $('fx-kicker').textContent = result ? 'Fault vs fix' : 'Your miss';
    const mc = $('fx-miss-chip'); mc.replaceChildren();
    const chip = glossChip(f.glossaryId); if (chip) mc.append(chip);

    const cluesEl = $('fx-clues'), resEl = $('fx-result');
    cluesEl.hidden = state.step !== 'clues';
    resEl.hidden = !result;
    if (state.step === 'clues') {
      buildClueTiles();
      const rules = detectContradictions(f.id, state.clues);
      const warn = $('fx-clue-warn');
      const list = $('fx-clue-warn-list'); list.replaceChildren();
      for (const r of rules) { const li = document.createElement('li'); li.textContent = fillHand(r.why, state.hand); list.append(li); }
      warn.hidden = rules.length === 0;
      ($('fx-see') as HTMLButtonElement).hidden = rules.length > 0;
      ($('fx-skip') as HTMLButtonElement).hidden = rules.length > 0;
    } else {
      renderResult(d);
    }
    syncSliders(f);
    $('fx-readout').textContent = describe(shown);
    const sc = sliderContradiction(f, shown);
    $('fx-slider-warn').hidden = !sc;
    $('fx-slider-warn-text').textContent = sc ?? '';
    ($('fx-reset-sliders') as HTMLButtonElement).hidden = !exploring;
    ($('fx-explore') as HTMLDetailsElement).hidden = putting;
  }

  if (scene) {
    scene.setSafe(safeRect());
    scene.setModel({ flights, putting, cam: state.cam, animate: !reduced.matches });
    drawStill(flights, putting);
  } else {
    drawStill(flights, putting);
  }
  void opts;
  writeURL();
}

// ------------------------------------------------------------------ no-WebGL still (top-view SVG of the same flights)
function drawStill(flights: FlightSpec[], putting: boolean) {
  const svg = $('fx-still');
  if (!svg || svg.hidden) return;
  svg.replaceChildren();
  const all = flights.flatMap((f) => f.shot.points);
  const maxZ = Math.max(...all.map((p) => p.z), putting ? 5 : 60);
  const maxX = Math.max(...all.map((p) => Math.abs(p.x)), putting ? 1 : 20);
  const X = (x: number) => 150 + (x / maxX) * 110;
  const Y = (z: number) => 280 - (z / maxZ) * 255;
  svg.append(svgEl('line', { x1: 150, y1: 285, x2: 150, y2: 10, stroke: '#F4F3EF', 'stroke-opacity': 0.5, 'stroke-width': 1 }));
  for (const f of flights) {
    const pts = f.shot.points.map((p) => X(p.x).toFixed(1) + ',' + Y(p.z).toFixed(1)).join(' ');
    const col = f.kind === 'fix' ? '#1B8A5A' : f.kind === 'miss' ? '#D9483B' : '#F4F3EF';
    svg.append(svgEl('polyline', { points: pts, fill: 'none', stroke: col, 'stroke-opacity': f.kind === 'band' ? 0.25 : 1, 'stroke-width': f.kind === 'band' ? 1.2 : 2.4, 'stroke-linecap': 'round' }));
  }
}

// ------------------------------------------------------------------ events
function setHand(h: Hand) {
  state.hand = h;
  store.set(HAND_KEY, h);
  render();
}
function pickFault(id: FaultId) {
  state.fault = id; state.clues = {}; state.skipped = false; state.continued = false; state.step = 'clues';
  state.face = null; state.path = null;
  render();
  $('fx-sheet').scrollTo?.({ top: 0 });
  if (!matchMedia('(min-width: 1024px)').matches) window.scrollTo({ top: 0 });
}
function toPick() {
  state.fault = null; state.step = 'pick'; state.clues = {}; state.skipped = false; state.continued = false;
  state.face = null; state.path = null;
  render();
}

function bind() {
  document.querySelectorAll<HTMLButtonElement>('.fx-tile').forEach((b) => b.addEventListener('click', () => pickFault(b.dataset.fault as FaultId)));
  document.querySelectorAll<HTMLButtonElement>('.fx-seg [data-hand]').forEach((b) => b.addEventListener('click', () => setHand(b.dataset.hand as Hand)));
  document.querySelectorAll<HTMLButtonElement>('.fx-seg [data-cam]').forEach((b) => b.addEventListener('click', () => { state.cam = b.dataset.cam as CamMode; render(); }));
  $('fx-back').addEventListener('click', () => { if (state.step === 'result') { state.step = 'clues'; state.face = null; state.path = null; render(); } else toPick(); });
  $('fx-skip').addEventListener('click', () => { state.clues = state.clues.club ? { club: state.clues.club } : {}; state.skipped = true; state.step = 'result'; render(); });
  const proceed = () => {
    const f = fault(); if (!f) return;
    const rules = detectContradictions(f.id, state.clues);
    if (rules.length && !state.continued) { $('fx-clue-warn').hidden = false; return; }
    state.skipped = !(state.clues.divot || state.clues.strike);
    state.step = 'result'; render();
  };
  $('fx-see').addEventListener('click', proceed);
  $('fx-continue').addEventListener('click', () => { state.continued = true; state.skipped = false; state.step = 'result'; render(); });
  $('fx-change-clues').addEventListener('click', () => {
    state.clues = state.clues.club ? { club: state.clues.club } : {};
    render();
    root.querySelector<HTMLButtonElement>('.fx-clue')?.focus();
  });
  $('fx-edit-clues').addEventListener('click', () => { state.step = 'clues'; state.continued = false; state.face = null; state.path = null; render(); });
  $('fx-other').addEventListener('click', toPick);
  $('fx-replay').addEventListener('click', () => scene?.replay());

  const onSlide = () => {
    const lh = state.hand === 'lh';
    state.face = Number($<HTMLInputElement>('fx-face').value) * (lh ? -1 : 1);
    state.path = Number($<HTMLInputElement>('fx-path').value) * (lh ? -1 : 1);
    render();
  };
  $('fx-face').addEventListener('input', onSlide);
  $('fx-path').addEventListener('input', onSlide);
  $('fx-reset-sliders').addEventListener('click', () => { state.face = null; state.path = null; render(); });

  $('fx-add').addEventListener('click', () => {
    const d = current; if (!d) return;
    const feel: TodayFeel = { id: feelId(d), feel: d.copy.feel, real: d.copy.real, source: 'Fix · ' + d.copy.headline, href: withBase('/fix/?fault=' + d.fault.id) };
    const r = addFeel(feel);
    if (r === 'full') { openSwap(feel); return; }
    for (const dr of d.drills.slice(0, 2)) addDrill({ id: dr.id, name: dr.name, href: withBase('/drills/?d=' + dr.id) });
    renderResult(d);
    toast(r === 'exists' ? 'Already on Today’s Range Card' : 'Added to Today’s Range Card');
  });
  $('fx-swap-close').addEventListener('click', closeSwap);
  $('fx-scrim').addEventListener('click', closeSwap);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('fx-swap').hidden) closeSwap(); });
  window.addEventListener('popstate', () => { readURL(); render(); });
  window.addEventListener('storage', (e) => { if (e.key === HAND_KEY) { state.hand = e.newValue === 'lh' ? 'lh' : 'rh'; render(); } });
  reduced.addEventListener?.('change', () => render());
}

function boot() {
  readURL();
  bind();
  if (hasWebGL2()) {
    try {
      scene = new FlightScene(canvas);
      let exposed = false;
      scene.onRendered = () => {
        if (exposed) return;
        exposed = true;
        (window as unknown as { __fx: unknown }).__fx = { ready: true, scene: scene!.scene, state, renderer: scene!.renderer, camera: scene!.camera, fs: scene };
        document.documentElement.dataset.fix = 'ready';
      };
      stage.dataset.gl = 'on';
    } catch {
      scene = null;
    }
  }
  if (!scene) {
    stage.dataset.gl = 'off';
    $('fx-still').dataset.hidden = 'false';
    canvas.hidden = true;
    document.documentElement.dataset.fix = 'fallback';
  }
  render();
  window.addEventListener('pagehide', () => { scene?.dispose(); }, { once: true });
}

boot();
export { FAULTS };
