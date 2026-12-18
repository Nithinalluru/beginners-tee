/** Drills tab (Milestone 5): drill library, detail sheet, 3:1 tempo metronome. */
import { DRILLS, drillById, fillHand, type Drill, type DrillCat } from '../content/drills.ts';
import { FAULTS, type FaultId } from '../content/faults.ts';
import {
  TempoMetronome, SECONDS_PRESETS, PUTTING_PRESET, DEFAULT_PRESET_ID, presetById, TEMPO_COPY, type TempoPreset,
} from '../lib/metronome.ts';
import { addDrill, readToday, swapDrill } from '../lib/today.ts';
import { withBase } from '../lib/url.ts';
import { glossChip } from './glossary.ts';
import { diagramSvg } from '../drills/diagrams.ts';
import type { Hand } from '../lib/dplane.ts';

type Cat = 'all' | DrillCat;
interface State { cat: Cat; miss: FaultId | null; open: string | null; step: number; hand: Hand; preset: string; running: boolean; reps: Record<string, number>; beat: number }

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const HAND_KEY = 'bt.v3.hand';

function readHand(): Hand {
  try { return localStorage.getItem(HAND_KEY) === 'lh' ? 'lh' : 'rh'; } catch { return 'rh'; }
}
function writeHand(h: Hand) { try { localStorage.setItem(HAND_KEY, h); } catch { /* private mode */ } }

const state: State = { cat: 'all', miss: null, open: null, step: 0, hand: readHand(), preset: DEFAULT_PRESET_ID, running: false, reps: {}, beat: 1 };

// ------------------------------------------------------------------ misses
const MISS_LABEL: Record<string, string> = {
  slice: 'Slice', 'push-slice': 'Push-slice', hook: 'Hook', 'push-draw': 'Push-draw', push: 'Push', pull: 'Pull',
  fat: 'Fat', thin: 'Thin', topped: 'Topped', shank: 'Shank', 'sky-ball': 'Sky ball', 'putt-push': 'Putt miss', 'putt-pull': 'Putt miss',
};
const MISS_ORDER: FaultId[] = ['slice', 'hook', 'push', 'pull', 'fat', 'thin', 'topped', 'shank', 'sky-ball', 'putt-push', 'putt-pull'];
const missMatches = (d: Drill, m: FaultId) =>
  m === 'putt-push' || m === 'putt-pull' ? d.fixes.includes('putt-push') || d.fixes.includes('putt-pull') : d.fixes.includes(m);
const missLabel = (m: FaultId, hand: Hand) => {
  if (m === 'putt-push') return 'Putt misses ' + (hand === 'rh' ? 'right' : 'left');
  if (m === 'putt-pull') return 'Putt misses ' + (hand === 'rh' ? 'left' : 'right');
  return MISS_LABEL[m] ?? m;
};

// ------------------------------------------------------------------ glossary curation
const GLOSS_BY_CAT: Record<Cat, string[]> = {
  all: ['tempo', 'low-point', 'divot', 'start-line', 'path', 'clubface'],
  contact: ['low-point', 'divot', 'fat', 'thin', 'topped', 'shank'],
  curves: ['path', 'clubface', 'slice', 'draw', 'over-the-top', 'curve'],
  weight: ['low-point', 'reverse-pivot', 'early-extension', 'lead', 'trail'],
  tempo: ['tempo', 'takeaway', 'top', 'transition'],
  driver: ['attack-angle', 'spine-tilt', 'sky-ball', 'tee-line-x', 'tempo'].filter((x) => x !== 'tee-line-x'),
  'short-game': ['choke', 'bounce', 'low-point', 'flip', 'lead'],
  putting: ['start-line', 'reverse-overlap', 'left-hand-low', 'clubface', 'tempo'],
};
const GLOSS_BY_DRILL: Record<string, string[]> = {
  'towel-behind-ball': ['low-point', 'divot', 'fat'],
  'alignment-gate': ['path', 'clubface', 'draw', 'over-the-top'],
  'shank-gate': ['shank', 'hosel', 'toe-line'],
  'putting-gate': ['start-line', 'clubface'],
  'lead-hand-putts': ['left-hand-low', 'lead', 'start-line'],
  'ladder-lag': ['tempo', 'start-line'],
  'towel-chip': ['landing-x', 'choke', 'flip'].filter((x) => x !== 'landing-x'),
  'neutral-grip-check': ['knuckles', 'grip-vs', 'hook'],
  'driver-tilt': ['attack-angle', 'spine-tilt', 'sky-ball'],
  'nine-to-three': ['nine-to-three', 'shaft-lean'],
};

function renderChips(host: HTMLElement, ids: string[]) {
  host.replaceChildren();
  for (const id of ids.slice(0, 8)) { const c = glossChip(id); if (c) host.appendChild(c); }
}

// ------------------------------------------------------------------ hand + diagrams
function applyHand(h: Hand) {
  state.hand = h;
  document.querySelectorAll<HTMLButtonElement>('.dr-hand-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hand === h)));
  document.querySelectorAll<HTMLElement>('[data-dg]').forEach((el) => {
    const d = drillById(el.dataset.dg!);
    el.innerHTML = diagramSvg(el.dataset.dg!, h, -1, (d?.name ?? '') + ' setup, ' + (h === 'rh' ? 'right' : 'left') + '-handed');
  });
  $('dr-sheet-hand').textContent = h === 'lh' ? 'Left' : 'Right';
  renderMisses();
  if (state.open) renderDetail();
}

// ------------------------------------------------------------------ filtering
function visible(): Drill[] {
  return DRILLS.filter((d) => (state.cat === 'all' || d.cats.includes(state.cat)) && (!state.miss || missMatches(d, state.miss)));
}

function renderGrid() {
  const vis = new Set(visible().map((d) => d.id));
  document.querySelectorAll<HTMLElement>('.dr-card').forEach((li) => { li.hidden = !vis.has(li.dataset.id!); });
  document.querySelectorAll<HTMLButtonElement>('.dr-filter').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === state.cat)));
  document.querySelectorAll<HTMLButtonElement>('.dr-miss').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.miss === state.miss)));
  $('dr-count').textContent = vis.size + (vis.size === 1 ? ' drill' : ' drills');
  $('dr-empty').hidden = vis.size > 0;
  renderChips($('dr-gloss'), state.miss ? [state.miss === 'putt-push' || state.miss === 'putt-pull' ? 'start-line' : state.miss, ...GLOSS_BY_CAT[state.cat]].filter((v, i, a) => a.indexOf(v) === i) : GLOSS_BY_CAT[state.cat]);
  syncUrl();
}

function renderMisses() {
  const host = $('dr-misses');
  host.replaceChildren();
  const mk = (id: FaultId | null, label: string) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dr-miss';
    if (id) b.dataset.miss = id; else b.dataset.miss = '';
    b.textContent = label;
    b.setAttribute('aria-pressed', String(state.miss === id));
    b.addEventListener('click', () => { state.miss = id; renderGrid(); });
    host.appendChild(b);
  };
  mk(null, 'Any');
  for (const m of MISS_ORDER) {
    if (!DRILLS.some((d) => missMatches(d, m))) continue;
    if (!FAULTS.some((f) => f.id === m)) continue;
    mk(m, missLabel(m, state.hand));
  }
}

// ------------------------------------------------------------------ URL
function syncUrl() {
  const u = new URL(location.href);
  if (state.open) u.searchParams.set('d', state.open); else u.searchParams.delete('d');
  if (state.miss) u.searchParams.set('miss', state.miss); else u.searchParams.delete('miss');
  if (state.cat !== 'all') u.searchParams.set('cat', state.cat); else u.searchParams.delete('cat');
  if (u.hash && drillById(u.hash.slice(1))) u.hash = '';
  history.replaceState(history.state, '', u.pathname + u.search + u.hash);
}

function readUrl(): string | null {
  const u = new URL(location.href);
  const miss = u.searchParams.get('miss');
  if (miss && (MISS_ORDER as string[]).includes(miss)) state.miss = miss as FaultId;
  else if (miss === 'push-slice' || miss === 'push-draw') state.miss = miss;
  const cat = u.searchParams.get('cat');
  if (cat && ['contact', 'curves', 'weight', 'tempo', 'driver', 'short-game', 'putting'].includes(cat)) state.cat = cat as Cat;
  const d = u.searchParams.get('d') ?? (u.hash ? decodeURIComponent(u.hash.slice(1)) : null);
  return d && drillById(d) ? d : null;
}

// ------------------------------------------------------------------ detail sheet
const sheet = () => $<HTMLDialogElement>('dr-sheet');
let opener: HTMLElement | null = null;

function swingHref(d: Drill): string {
  if (d.club === 'putter') return withBase('/?club=putter&view=dtl');
  if (d.club === 'driver') return withBase('/?club=driver&view=face');
  if (d.club === 'chip' || d.club === 'wedge') return withBase('/?club=chip&view=face');
  return withBase('/?club=iron7&view=face');
}

function renderDetail() {
  const d = drillById(state.open!); if (!d) return;
  const h = state.hand;
  $('dr-sheet-dg').innerHTML = diagramSvg(d.id, h, state.step, d.name + ' setup, step ' + (state.step + 1));
  const steps = $('dr-steps');
  steps.replaceChildren();
  d.setup.forEach((_, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'dr-step';
    b.innerHTML = '<span class="num">' + (i + 1) + '</span>';
    b.setAttribute('aria-label', 'Setup step ' + (i + 1));
    b.setAttribute('aria-pressed', String(i === state.step));
    b.addEventListener('click', () => { state.step = i; renderDetail(); steps.querySelectorAll<HTMLButtonElement>('.dr-step')[i]?.focus(); });
    steps.appendChild(b);
  });
  $('dr-step-cap').textContent = fillHand(d.setup[state.step] ?? d.setup[0], h);
  $('dr-sheet-title').textContent = d.name;
  $('dr-sheet-tag').textContent = d.tagline;
  const plainEl = $('dr-sheet-plain');
  plainEl.textContent = d.plain ?? '';
  plainEl.hidden = !d.plain;
  const meta = $('dr-sheet-meta');
  meta.replaceChildren();
  const card = document.querySelector<HTMLElement>('.dr-card[data-id="' + d.id + '"] .dr-props');
  if (card) meta.appendChild(card.cloneNode(true));
  const fx = document.createElement('span'); fx.className = 'dr-fixes'; fx.textContent = fillHand(d.fixesLabel, h); meta.appendChild(fx);
  const mn = document.createElement('span'); mn.className = 'dr-mins num'; mn.textContent = d.minutes + ' min'; meta.appendChild(mn);
  const checks = $('dr-checks');
  checks.replaceChildren();
  d.checkpoints.forEach((c) => { const li = document.createElement('li'); li.textContent = fillHand(c, h); checks.appendChild(li); });
  $('dr-feel').textContent = fillHand(d.feel, h);
  $('dr-real').textContent = fillHand(d.real, h);
  const vars = $('dr-variants');
  vars.replaceChildren();
  vars.hidden = !d.variants?.length;
  d.variants?.forEach((v) => { const s = document.createElement('span'); s.className = 'dr-variant'; s.textContent = 'Try: ' + fillHand(v.label, h); vars.appendChild(s); });
  const reps = state.reps[d.id] ?? 0;
  $('dr-rep-n').textContent = String(reps);
  $('dr-rep-goal').textContent = '/ ' + d.reps;
  $('dr-rep-u').textContent = d.repUnit;
  ($('dr-rep-minus') as HTMLButtonElement).disabled = reps <= 0;
  $<HTMLAnchorElement>('dr-3d').href = swingHref(d);
  const today = readToday();
  const inToday = today.drills.some((x) => x.id === d.id);
  $('dr-today').textContent = inToday ? 'On Today’s card' : 'Add to Today';
  $('dr-today').classList.toggle('dr-today-on', inToday);
  renderChips($('dr-sheet-gloss'), GLOSS_BY_DRILL[d.id] ?? [...(Array.from(new Set<string>(d.fixes.map((f) => (f.startsWith('putt') ? 'start-line' : f)))))].concat(GLOSS_BY_CAT[d.cats[0]]).slice(0, 5));
}

function openDetail(id: string, from?: HTMLElement | null, scroll = true) {
  const d = drillById(id); if (!d) return;
  state.open = id; state.step = 0;
  opener = from ?? document.querySelector<HTMLElement>('[data-open="' + id + '"]');
  $('dr-status').textContent = '';
  $('dr-swap').hidden = true;
  renderDetail();
  const s = sheet();
  if (!s.open) s.showModal();
  if (scroll) document.getElementById(id)?.scrollIntoView({ block: 'center', behavior: 'auto' });
  $('dr-sheet-title').focus({ preventScroll: true });
  syncUrl();
}

function closeDetail() {
  const s = sheet();
  if (s.open) s.close();
}

function afterClose() {
  state.open = null;
  syncUrl();
  opener?.focus({ preventScroll: true });
}

function todayEntry(d: Drill) { return { id: d.id, name: d.name, href: withBase('/drills/?d=' + d.id) }; }

function onAddToday() {
  const d = drillById(state.open!); if (!d) return;
  const r = addDrill(todayEntry(d));
  const swap = $('dr-swap');
  if (r === 'full') {
    swap.hidden = false;
    const opts = $('dr-swap-opts');
    opts.replaceChildren();
    readToday().drills.forEach((old) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'dr-swap-btn'; b.textContent = 'Replace ' + old.name;
      b.addEventListener('click', () => { swapDrill(old.id, todayEntry(d)); swap.hidden = true; $('dr-status').textContent = 'Swapped into Today’s card.'; renderDetail(); });
      opts.appendChild(b);
    });
    $('dr-status').textContent = '';
  } else {
    swap.hidden = true;
    $('dr-status').textContent = r === 'added' ? 'Added to Today’s card.' : 'Already on Today’s card.';
    renderDetail();
  }
}

// ------------------------------------------------------------------ metronome
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let metro: TempoMetronome | null = null;
let raf = 0;
const metroEl = () => $('dr-metro');

function preset(): TempoPreset { return presetById(state.preset) ?? presetById(DEFAULT_PRESET_ID)!; }

function renderPreset() {
  const p = preset();
  document.querySelectorAll<HTMLButtonElement>('.dr-preset').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.preset === p.id)));
  $('dr-ratio').textContent = p.kind === 'putt' ? '1:1' : '3:1';
  $('dr-legend').textContent = p.kind === 'putt' ? 'Beat 1 = start back · Beat 2 = start through · Even rhythm' : TEMPO_COPY.beatsLegend;
  $('dr-metro-sub').textContent = p.kind === 'putt' ? 'Back and through take the same time.' : TEMPO_COPY.explain;
  const smalls = document.querySelectorAll<HTMLElement>('.dr-beat small');
  if (smalls[1]) smalls[1].textContent = p.kind === 'putt' ? 'Turn' : 'Top';
  if (smalls[2]) smalls[2].textContent = p.kind === 'putt' ? 'Through' : 'Strike';
  metroEl().dataset.kind = p.kind;
  if (state.running && metro) metro.update({ mode: 'seconds', presetId: p.id });
}

function setBeat(b: number, pulse: number) {
  document.querySelectorAll<HTMLElement>('.dr-beat').forEach((el) => el.classList.toggle('dr-beat-on', Number(el.dataset.beat) === b));
  state.beat = b;
  metroEl().style.setProperty('--pulse', pulse.toFixed(3));
}

function tick() {
  if (!metro || !metro.running) return;
  const st = metro.state();
  if (st) {
    const sch = metro.current!;
    const swingS = sch.backS + sch.downS;
    // angle: -90° (back, left) → 0° (top) → +90° (strike/through)
    let ang: number;
    if (st.phase === 'takeaway') ang = -90 + 90 * st.phaseProgress;
    else if (st.phase === 'downswing') ang = 90 * st.phaseProgress;
    else if (st.phase === 'finish') ang = 90 + 25 * Math.min(1, st.phaseProgress * 2);
    else ang = 115 * (1 - st.phaseProgress) - 90 * st.phaseProgress;
    const el = metroEl();
    el.style.setProperty('--ang', (reduced.matches ? 0 : ang).toFixed(2) + 'deg');
    const backFrac = sch.backS / swingS; // 0.75 for 3:1, 0.5 for putting
    el.style.setProperty('--back', (backFrac * 100).toFixed(1));
    let prog = 0;
    if (st.phase === 'takeaway' || st.phase === 'downswing') prog = st.swingProgress;
    else prog = 1;
    el.style.setProperty('--prog', (prog * 100).toFixed(2));
    el.dataset.phase = st.phase;
    setBeat(st.beat, st.pulse);
  }
  raf = requestAnimationFrame(tick);
}

function startMetro() {
  if (!metro) metro = new TempoMetronome();
  metro.start({ mode: 'seconds', presetId: preset().id });
  state.running = true;
  metroEl().dataset.running = 'true';
  metroEl().dataset.output = metro.output;
  $('dr-ios').textContent = metro.output === 'silent' ? 'Sound is not available here, so follow the beat dots.' : TEMPO_COPY.iosNote;
  $('dr-start').setAttribute('aria-pressed', 'true');
  $('dr-start-label').textContent = TEMPO_COPY.stop;
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(tick);
}

function stopMetro() {
  metro?.stop();
  state.running = false;
  cancelAnimationFrame(raf);
  const el = metroEl();
  el.dataset.running = 'false';
  el.style.setProperty('--ang', '-90deg');
  el.style.setProperty('--prog', '0');
  $('dr-start').setAttribute('aria-pressed', 'false');
  $('dr-start-label').textContent = TEMPO_COPY.start;
  setBeat(1, 0);
}

// ------------------------------------------------------------------ init
function init() {
  const deep = readUrl();

  document.querySelectorAll<HTMLButtonElement>('.dr-hand-btn').forEach((b) => b.addEventListener('click', () => {
    const h: Hand = b.dataset.hand === 'lh' ? 'lh' : 'rh';
    writeHand(h); applyHand(h);
  }));
  document.querySelectorAll<HTMLButtonElement>('.dr-filter').forEach((b) => b.addEventListener('click', () => {
    state.cat = (b.dataset.cat as Cat) ?? 'all'; renderGrid();
  }));
  $('dr-reset').addEventListener('click', () => { state.cat = 'all'; state.miss = null; renderGrid(); });
  document.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((b) => b.addEventListener('click', () => openDetail(b.dataset.open!, b)));

  $('dr-close').addEventListener('click', closeDetail);
  sheet().addEventListener('close', afterClose);
  sheet().addEventListener('click', (e) => { if (e.target === sheet()) closeDetail(); });
  $('dr-rep-plus').addEventListener('click', () => { if (!state.open) return; state.reps[state.open] = (state.reps[state.open] ?? 0) + 1; renderDetail(); ($('dr-rep-plus') as HTMLButtonElement).focus(); });
  $('dr-rep-minus').addEventListener('click', () => { if (!state.open) return; state.reps[state.open] = Math.max(0, (state.reps[state.open] ?? 0) - 1); renderDetail(); });
  $('dr-today').addEventListener('click', onAddToday);

  document.querySelectorAll<HTMLButtonElement>('.dr-preset').forEach((b) => b.addEventListener('click', () => { state.preset = b.dataset.preset ?? DEFAULT_PRESET_ID; renderPreset(); }));
  $('dr-start').addEventListener('click', () => { if (state.running) stopMetro(); else startMetro(); });
  const applyReduced = () => { metroEl().dataset.reduced = String(reduced.matches); };
  reduced.addEventListener?.('change', applyReduced);
  applyReduced();

  applyHand(state.hand);
  renderPreset();
  stopMetro();
  renderGrid();

  if (deep) openDetail(deep, null, true);
  window.addEventListener('hashchange', () => { const id = decodeURIComponent(location.hash.slice(1)); if (drillById(id)) openDetail(id); });
  window.addEventListener('pagehide', () => { metro?.dispose(); metro = null; });

  (window as unknown as { __dr: unknown }).__dr = {
    ready: true, state, drills: DRILLS.map((d) => d.id), presets: [...SECONDS_PRESETS, PUTTING_PRESET].map((p) => p.id),
    get metronome() { return metro; },
  };
  document.documentElement.dataset.drills = 'ready';
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
