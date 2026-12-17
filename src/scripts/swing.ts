/** Swing tab controller: Setup (M1 + critic fixes), Per-Club Strikes & 3:1 Tempo (M3), and Split Comparator (M3). */
import * as THREE from 'three';
import { Studio, type LabelSpec, type ViewId } from '../studio/studio';
import {
  CLUB_ORDER, resolveSetup, setupFacts, fill, sideWords, inches, ballFromCenterIn, ballFromLeadHeelIn,
  type ClubId, type Hand, type WoodVariant, type Setup,
} from '../content/setups';
import { setupTermById as termById } from '../content/setup-terms';
import { SECONDS_PRESETS, PUTTING_PRESET, TEMPO_COPY } from '../lib/metronome';
import { pAtTime, timeAtP, SWING_PARAMS, type SwingClub } from '../lib/swing-kinematics';
import { addFeel } from '../lib/today';
import '../studio/grip/grip-studio.css';
import { mountGripStudio, type MountedGripStudio } from '../studio/grip';

type Mode = 'setup' | 'grip' | 'swing' | 'compare';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const LS = { hand: 'bt.v3.hand', club: 'bt.v3.club', wood: 'bt.v3.wood', coach: 'bt.v3.coach', tempo: 'bt.v3.tempo' };
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const url = new URL(location.href);
const qp = url.searchParams;
const isClub = (v: string | null): v is ClubId => !!v && (CLUB_ORDER as string[]).includes(v);
const isMode = (v: string | null): v is Mode => v === 'setup' || v === 'grip' || v === 'swing' || v === 'compare';
const state = {
  club: (isClub(qp.get('club')) ? qp.get('club') : isClub(store.get(LS.club)) ? store.get(LS.club) : 'iron7') as ClubId,
  hand: ((qp.get('hand') ?? store.get(LS.hand)) === 'lh' ? 'lh' : 'rh') as Hand,
  wood: ((qp.get('wood') ?? store.get(LS.wood)) === '4h' ? '4h' : '5w') as WoodVariant,
  view: (['setup', 'face', 'dtl'].includes(qp.get('view') ?? '') ? qp.get('view') : 'face') as ViewId,
  mode: (isMode(qp.get('mode')) ? qp.get('mode') : 'setup') as Mode,
  p: 0,
  playing: false,
  speed: 0.5,
  aids: true,
  tempoId: store.get(LS.tempo) || 'smooth',
  cmpA: 'driver' as ClubId,
  cmpB: 'iron7' as ClubId,
  cmpP: 2,
  cmpPlaying: false,
  cmpCam: 'zone' as 'zone' | 'full',
  cmpFreeze: 0,
};

const CHECKPOINTS: { p: number; name: string; feel: string; real: string }[] = [
  { p: 0, name: 'Address', feel: 'Athletic, balanced, arms hanging free.', real: 'Posture and ball position set the low point.' },
  { p: 1, name: 'Top', feel: 'Back faces the target; lead arm relaxed.', real: 'Shoulders turn ~85°; hips turn ~42°.' },
  { p: 2, name: 'Impact', feel: 'Hands lead; chest turns through the ball.', real: 'Driver sweeps up (+4°); irons strike down (−4°).' },
  { p: 3, name: 'Finish', feel: 'Belt buckle faces target; balanced on lead foot.', real: '85–90% weight on lead foot; trail heel up.' },
];

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = $('stage');
const root = $('studio');
let studio: Studio | null = null;
let cmpStudioA: Studio | null = null;
let cmpStudioB: Studio | null = null;
let gripMounted: MountedGripStudio | null = null;
let playRaf = 0;
let lastPlayT = 0;
let toastTimer = 0;

function syncUrl() {
  const u = new URL(location.href);
  u.searchParams.set('club', state.club);
  if (state.club === 'wood') u.searchParams.set('wood', state.wood); else u.searchParams.delete('wood');
  u.searchParams.set('view', state.view);
  u.searchParams.set('hand', state.hand);
  if (state.mode !== 'setup') u.searchParams.set('mode', state.mode); else u.searchParams.delete('mode');
  history.replaceState(null, '', u);
}

function pressed(sel: string, attr: string, val: string) {
  document.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === val)));
}

function current(): Setup { return resolveSetup(state.club, state.wood); }

function currentTempo() {
  if (state.club === 'putter') {
    return { backS: PUTTING_PRESET.backS, downS: PUTTING_PRESET.downS, followS: SWING_PARAMS.putter.followS, label: PUTTING_PRESET.hint };
  }
  const pre = SECONDS_PRESETS.find((p) => p.id === state.tempoId) ?? SECONDS_PRESETS[1];
  const sc: SwingClub = state.club === 'wood' ? state.wood : state.club;
  return { backS: pre.backS, downS: pre.downS, followS: SWING_PARAMS[sc].followS, label: pre.hint + ' · 3 to 1' };
}

function showToast(msg: string) {
  const el = $('sw-toast');
  el.textContent = msg; el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { el.hidden = true; }, 2800);
}

const SUB_TERMS: [RegExp, string][] = [
  [/cavity back/i, 'cavity-back'], [/460cc/i, '460cc'], [/mallet/i, 'mallet'], [/loft/i, 'loft'], [/choked down/i, 'choke'], [/sand wedge/i, 'sand-wedge'],
];
function renderSub(text: string) {
  const el = $('club-sub'); el.replaceChildren();
  const parts = text.split(' · ');
  parts.forEach((part, idx) => {
    if (idx) el.append(' · ');
    let rest = part;
    while (rest) {
      let best: { i: number; m: string; id: string } | null = null;
      for (const [re, id] of SUB_TERMS) {
        const m = re.exec(rest);
        if (m && (!best || m.index < best.i)) best = { i: m.index, m: m[0], id };
      }
      if (!best) { el.append(rest); break; }
      if (best.i > 0) el.append(rest.slice(0, best.i));
      const b = document.createElement('button'); b.type = 'button'; b.className = 'term-chip'; b.dataset.term = best.id; b.textContent = best.m;
      el.append(b);
      rest = rest.slice(best.i + best.m.length);
    }
  });
}

function nearestCp(p: number) {
  let bi = 0; let bd = 99;
  CHECKPOINTS.forEach((c, i) => { const d = Math.abs(c.p - p); if (d < bd) { bd = d; bi = i; } });
  return bi;
}

function renderSwingTelemetry() {
  const sm = studio?.strikeMetrics();
  const s = current();
  if (sm) {
    const aoaSign = sm.aoaDeg >= 0 ? '+' : '−';
    const aoaDir = sm.aoaDeg >= 0 ? ' up' : ' down';
    $('t-aoa').textContent = aoaSign + Math.abs(sm.aoaDeg).toFixed(1) + '°' + aoaDir;
    const lp = sm.lowPointIn;
    $('t-low').textContent = (lp >= 0 ? '+' : '−') + Math.abs(lp).toFixed(1) + ' in ' + (lp >= 0 ? 'past' : 'behind');
  }
  $('t-lean').textContent = s.shaftLeanDeg.demo + '°';
  const qa = studio?.qaReport();
  const wt = qa?.swing?.weightLead ?? s.weightLead.demo;
  $('t-wt').textContent = Math.round(wt) + '%';
  const T = currentTempo();
  $('sw-tempo-read').textContent = T.label;
  $('sw-tempo-legend').textContent = state.club === 'putter' ? 'Beat 1 = back · Beat 2 = through (smooth pendulum)' : TEMPO_COPY.beatsLegend;
  $('sw-tempo-presets').hidden = state.club === 'putter';
  pressed('[data-tempo]', 'tempo', state.tempoId);
}

function renderSheet() {
  const s = current(); const h = state.hand;
  $('club-title').textContent = s.id === 'wood' ? (state.wood === '5w' ? 'Fairway wood' : 'Hybrid') : s.title;
  renderSub(s.model.name + ' · ' + s.model.lengthIn + ' in · ' + s.model.loftDeg + '° loft');
  if (state.mode === 'swing') {
    const cp = CHECKPOINTS[nearestCp(state.p)];
    if (state.club === 'putter' && cp.p === 2) {
      $('feel').textContent = 'Rock the shoulders; wrists stay quiet.';
      $('real').textContent = 'Pure pendulum, zero wrist break, smooth roll.';
    } else if (state.club === 'driver' && cp.p === 2) {
      $('feel').textContent = fill(s.feel, h);
      $('real').textContent = 'Club rising +4°; low point 4–6 in behind ball.';
    } else if ((state.club === 'iron7' || state.club === 'wedge') && cp.p === 2) {
      $('feel').textContent = fill(s.feel, h);
      $('real').textContent = 'Descending strike; divot starts after the ball.';
    } else {
      $('feel').textContent = cp.p === 0 ? fill(s.feel, h) : cp.feel;
      $('real').textContent = cp.p === 0 ? fill(s.real, h) : cp.real;
    }
  } else {
    $('feel').textContent = fill(s.feel, h);
    $('real').textContent = fill(s.real, h);
  }
  const isWood = s.id === 'wood';
  $('wood-toggle').hidden = !isWood;
  $('wood-stage').hidden = !isWood || state.mode !== 'setup';
  pressed('[data-wood]', 'wood', state.wood);
  $('sw-panel').hidden = state.mode !== 'swing';
  $('facts').hidden = state.mode === 'swing';
  if (state.mode === 'swing') {
    renderSwingTelemetry();
  } else {
    const d = studio?.derived;
    const facts = setupFacts(s, h, { teeIn: d?.teeIn, handsAheadIn: d?.handsAheadOfShaftIn ?? d?.handsAheadIn });
    const ul = $('facts'); ul.replaceChildren();
    for (const f of facts) {
      const li = document.createElement('li'); li.className = 'fact'; li.dataset.key = f.key;
      const a = document.createElement('span'); a.className = 'fact-label'; a.textContent = f.label;
      const b = document.createElement('span'); b.className = 'fact-value'; b.textContent = f.value;
      li.append(a, b);
      if (f.detail) { const c = document.createElement('span'); c.className = 'fact-detail'; c.textContent = f.detail; li.append(c); }
      if (f.key === 'weight') {
        const bar = document.createElement('div'); bar.className = 'weight-bar'; bar.dataset.hand = h;
        bar.style.setProperty('--lead', s.weightLead.demo + 'fr'); bar.style.setProperty('--trail', (100 - s.weightLead.demo) + 'fr');
        const t = document.createElement('i'); t.className = 'trail'; const l = document.createElement('i'); l.className = 'lead';
        bar.append(t, l); bar.setAttribute('role', 'img'); bar.setAttribute('aria-label', s.weightLead.demo + ' percent on the lead foot');
        li.append(bar);
      }
      ul.append(li);
    }
  }
  $('inset-cap').textContent = 'Front view · spine tilt ' + s.spineTiltDeg.demo + '° · shaft lean ' + s.shaftLeanDeg.demo + '°';
}

function syncInset() { $('inset').hidden = state.mode !== 'setup' || state.view !== 'setup' || !studio; }

/** Short on-stage labels, generated from the same numbers as the geometry. */
function stageLabels(): LabelSpec[] {
  const s = current(); const h = state.hand; const w = sideWords(h); const st = studio!; const g = st.golfer!;
  const A = st.labelAnchors; const L: LabelSpec[] = [];
  if (state.mode === 'swing') {
    const sm = st.strikeMetrics();
    if (sm && state.aids) {
      const sign = sm.aoaDeg >= 0 ? '+' : '−';
      const dir = sm.aoaDeg >= 0 ? 'up' : 'down';
      L.push({ id: 'aoa', text: 'Attack ' + sign + Math.abs(sm.aoaDeg).toFixed(1) + '° ' + dir, tone: sm.aoaDeg >= 0 ? 'ideal' : 'gold', anchor: sm.impact.clone(), views: ['face', 'dtl', 'setup'] });
      L.push({ id: 'lowpt', text: 'Low point', tone: 'gold', anchor: sm.low.clone(), views: ['face', 'dtl', 'setup'] });
    }
    return L;
  }
  const fh = ballFromLeadHeelIn(s); const fc = ballFromCenterIn(s);
  const ballShort = Math.abs(fh) < 0.3 ? 'Ball: inside ' + w.lead + ' heel'
    : s.ball.from === 'leadHeel' ? 'Ball: ' + inches(-fh) + ' inside ' + w.lead + ' heel'
      : Math.abs(fc) < 0.3 ? 'Ball: middle of stance'
        : Math.abs(Math.abs(fc) - 1.68) < 0.2 ? 'Ball: 1 ball ' + (fc > 0 ? 'forward' : 'back') + ' of center'
          : 'Ball: ' + inches(fc) + (fc > 0 ? ' forward' : ' back') + ' of center';
  L.push({ id: 'ball', text: ballShort, tone: 'gold', anchor: A.ball, views: ['setup'] });
  L.push({ id: 'heel', text: cap(w.lead) + ' heel line', tone: 'gold', anchor: A.heel, views: ['setup'] });
  if (A.middle) L.push({ id: 'middle', text: 'Middle', anchor: A.middle, views: ['setup'] });
  L.push({ id: 'stance', text: 'Heels ' + inches(s.stanceIn) + ' apart', anchor: A.stance, views: ['setup'] });
  L.push({ id: 'dist', text: 'Ball ' + inches(s.ballFromToesIn) + ' from your toes', anchor: A.dist, views: ['setup'] });
  L.push({ id: 'wLead', text: cap(w.lead) + ' foot ' + s.weightLead.demo + '%', tone: 'weight', anchor: A.wLead, views: ['setup'] });
  L.push({ id: 'wTrail', text: cap(w.trail) + ' foot ' + (100 - s.weightLead.demo) + '%', tone: 'weight', anchor: A.wTrail, views: ['setup'] });
  L.push({ id: 'target', text: 'Target', tone: 'ideal', anchor: A.target, views: ['setup'] });
  const chest = g.head('spine02').clone();
  L.push({ id: 'tilt', text: s.spineTiltDeg.demo >= 3 ? 'Spine tilts away ' + s.spineTiltDeg.demo + '°' : 'Shoulders level', anchor: chest, views: ['face'] });
  if (s.surface === 'tee') L.push({ id: 'tee', text: 'Half the ball above the club', tone: 'gold', anchor: A.tee, views: ['face', 'dtl'] });
  else L.push({ id: 'ballF', text: ballShort, tone: 'gold', anchor: A.tee, views: ['face'] });
  const d = st.derived;
  const ahead = d.handsAheadOfShaftIn;
  let leanTxt: string;
  if (s.id === 'putter') leanTxt = Math.abs(ahead) < 0.6 && s.shaftLeanDeg.demo < 1.5 ? 'Shaft straight up, hands over the ball' : ahead >= 0.6 ? 'Hands ' + inches(ahead) + ' ahead' : 'Shaft straight up';
  else if (s.id === 'driver' || s.id === 'wood') leanTxt = 'Hands level with the clubhead, inside ' + w.lead + ' thigh';
  else leanTxt = ahead > 0.25 ? 'Hands ' + inches(ahead) + ' ahead' : 'Hands level with the clubhead';
  L.push({ id: 'lean', text: leanTxt, anchor: g.head('wrist.L').clone().lerp(A.tee, 0.45), views: ['face'] });
  L.push({ id: 'distB', text: 'Ball ' + inches(s.ballFromToesIn) + ' from your toes', anchor: A.dist, views: ['dtl'] });
  if (s.surface === 'green') L.push({ id: 'eyes', text: 'Eyes over the ball line', tone: 'ideal', anchor: g.eyes(), views: ['dtl'] });
  return L;
}
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function measureHud() {
  if (!studio) return;
  const sr = stage.getBoundingClientRect();
  const rects: DOMRect[] = [];
  const add = (el: Element) => { const r = el.getBoundingClientRect(); if (r.width && r.height) rects.push(new DOMRect(r.left - sr.left, r.top - sr.top, r.width, r.height)); };
  document.querySelectorAll('#hud-top > *, #hud-top .hud-left > *').forEach((el) => { if (!(el as HTMLElement).hidden) add(el); });
  document.querySelectorAll('#hud-bottom > *').forEach((el) => { if (!(el as HTMLElement).hidden) add(el); });
  const hb = $('hud-bottom').getBoundingClientRect();
  $('inset').style.setProperty('--inset-b', Math.round(sr.bottom - hb.top + 8) + 'px');
  if (!$('inset').hidden) add($('inset'));
  studio.hudRects = rects;
}

function setPlayIcon(btn: HTMLElement, playing: boolean) {
  btn.setAttribute('aria-pressed', String(playing));
  btn.setAttribute('aria-label', playing ? 'Pause swing' : 'Play swing');
  btn.innerHTML = playing
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3v14H7zM14 5h3v14h-3z" /></svg>'
    : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5l12 7-12 7z" /></svg>';
}

function setSwingP(p: number) {
  // magnetic detent within ±0.06 of a checkpoint when scrubbing
  state.p = Math.max(0, Math.min(3, p));
  ($('sw-scrub') as HTMLInputElement).value = String(Math.round(state.p * 100));
  pressed('[data-cp]', 'cp', String(nearestCp(state.p)));
  studio?.setSwingProgress(state.p);
  renderSheet();
  if (studio) studio.setLabels(stageLabels());
}

function updateCmpTelemetry(which: 'a' | 'b', st: Studio | null, clubId: ClubId) {
  const s = resolveSetup(clubId, state.wood);
  const sm = st?.strikeMetrics();
  const aoa = sm ? (sm.aoaDeg >= 0 ? '+' : '−') + Math.abs(sm.aoaDeg).toFixed(1) + '°' : '—';
  const low = sm ? (sm.lowPointIn >= 0 ? '+' : '−') + Math.abs(sm.lowPointIn).toFixed(1) + ' in' : '—';
  const ball = clubId === 'driver' ? 'Lead heel' : clubId === 'iron7' ? 'Forward of center' : clubId === 'wedge' ? 'Center' : clubId === 'chip' ? 'Back of center' : clubId === 'putter' ? 'Under lead eye' : 'Inside heel';
  $('cmp-telem-' + which).textContent = 'Ball: ' + ball + ' · Spine: ' + s.spineTiltDeg.demo + '° · Low pt: ' + low + ' · AoA: ' + aoa;
  $('cmp-feel-' + which).textContent = fill(s.feel, state.hand);
}

function setCompareP(p: number) {
  state.cmpP = Math.max(0, Math.min(3, p));
  ($('cmp-scrub') as HTMLInputElement).value = String(Math.round(state.cmpP * 100));
  pressed('[data-cmp-cp]', 'cmpCp', String(nearestCp(state.cmpP)));
  cmpStudioA?.setSwingProgress(state.cmpP);
  cmpStudioB?.setSwingProgress(state.cmpP);
}


function gripFamilyFor(club: ClubId): 'full' | 'putter' | 'chip' {
  if (club === 'putter') return 'putter';
  if (club === 'chip') return 'chip';
  return 'full';
}

function destroyGrip() {
  if (gripMounted) { gripMounted.destroy(); gripMounted = null; }
  $('grip-host').replaceChildren();
}

async function ensureGripMounted() {
  destroyGrip();
  gripMounted = await mountGripStudio($('grip-host'), {
    modelUrl: root.dataset.hands!,
    family: gripFamilyFor(state.club),
    handedness: state.hand === 'lh' ? 'LH' : 'RH',
  });
}

async function ensureCompareStudios() {
  if (cmpStudioA && cmpStudioB) return;
  const urlModel = root.dataset.model!;
  const mob = innerWidth < 1024;
  cmpStudioA = new Studio({
    canvas: $('cmp-canvas-a') as HTMLCanvasElement, labelLayer: $('cmp-labels-a'),
    leaderSvg: document.getElementById('cmp-leaders-a') as unknown as SVGSVGElement,
    modelUrl: urlModel, reducedMotion: reduced, mobile: mob,
  });
  cmpStudioB = new Studio({
    canvas: $('cmp-canvas-b') as HTMLCanvasElement, labelLayer: $('cmp-labels-b'),
    leaderSvg: document.getElementById('cmp-leaders-b') as unknown as SVGSVGElement,
    modelUrl: urlModel, reducedMotion: reduced, mobile: mob,
  });
  await Promise.all([cmpStudioA.load(), cmpStudioB.load()]);
  for (const [st, clubId, which] of [[cmpStudioA, state.cmpA, 'a'], [cmpStudioB, state.cmpB, 'b']] as const) {
    st.setHand(state.hand);
    st.view = 'face';
    st.setSetup(resolveSetup(clubId, state.wood), false);
    st.setSwingAids(true);
    st.setStrikeZone(state.cmpCam === 'zone', true);
    st.setSwingProgress(state.cmpP);
    updateCmpTelemetry(which, st, clubId);
  }
}

function stopPlayback() {
  state.playing = false;
  state.cmpPlaying = false;
  setPlayIcon($('sw-play'), false);
  setPlayIcon($('cmp-play'), false);
  if (playRaf) { cancelAnimationFrame(playRaf); playRaf = 0; }
}

function stepPlayback(now: number) {
  playRaf = 0;
  const dt = Math.min(0.05, (now - lastPlayT) / 1000);
  lastPlayT = now;
  if (state.mode === 'swing' && state.playing) {
    const T = currentTempo();
    const total = T.backS + T.downS + T.followS;
    let t = timeAtP(state.p, T) + dt * state.speed;
    if (t >= total) t = 0;
    setSwingP(pAtTime(t, T));
    playRaf = requestAnimationFrame(stepPlayback);
  } else if (state.mode === 'compare' && state.cmpPlaying) {
    const T = { backS: 0.8, downS: 0.27, followS: 0.85 };
    const total = T.backS + T.downS + T.followS;
    // auto slow-mo 0.25x through impact with brief freeze at impact
    if (state.cmpFreeze > 0) {
      state.cmpFreeze = Math.max(0, state.cmpFreeze - dt);
    } else {
      const nearImpact = Math.abs(state.cmpP - 2) < 0.22;
      const spd = nearImpact ? 0.22 : 0.65;
      const prevP = state.cmpP;
      let t = timeAtP(state.cmpP, T) + dt * spd;
      if (t >= total) t = 0;
      const nextP = pAtTime(t, T);
      if (prevP < 2 && nextP >= 2) { state.cmpFreeze = 0.45; setCompareP(2); }
      else setCompareP(nextP);
    }
    playRaf = requestAnimationFrame(stepPlayback);
  }
}

async function setMode(m: Mode) {
  stopPlayback();
  state.mode = m;
  root.dataset.mode = m;
  pressed('[data-mode]', 'mode', m);
  const isCmp = m === 'compare';
  const isGrip = m === 'grip';
  if (!isGrip) destroyGrip();
  stage.hidden = isCmp || isGrip;
  $('sheet').hidden = isCmp || isGrip;
  $('grip-view').hidden = !isGrip;
  $('cmp-view').hidden = !isCmp;
  $('swing-bar').hidden = m !== 'swing';
  $('view-seg').hidden = isCmp || isGrip;
  syncInset();
  if (m === 'grip') {
    await ensureGripMounted();
  } else if (m === 'setup') {
    studio?.setSwingProgress(null);
    measureHud();
    studio?.setView(state.view, false);
    renderSheet();
    if (studio) studio.setLabels(stageLabels());
  } else if (m === 'swing') {
    if (state.view === 'setup') { state.view = 'face'; pressed('[data-view]', 'view', 'face'); }
    studio?.setView(state.view, false);
    studio?.setSwingAids(state.aids);
    measureHud();
    studio?.frame(true);
    setSwingP(state.p || 2);
  } else if (m === 'compare') {
    await ensureCompareStudios();
    cmpStudioA?.resize();
    cmpStudioB?.resize();
    setCompareP(state.cmpP);
    updateCmpTelemetry('a', cmpStudioA, state.cmpA);
    updateCmpTelemetry('b', cmpStudioB, state.cmpB);
  }
  syncUrl();
}

function apply(animate: boolean) {
  if (!studio) return;
  studio.woodVariant = state.wood;
  studio.setSetup(current(), animate);
  if (state.mode === 'swing') studio.setSwingProgress(state.p);
  if (state.mode === 'grip') void ensureGripMounted();
  renderSheet();
  studio.setLabels(stageLabels());
  syncUrl();
}

async function boot() {
  pressed('[data-club]', 'club', state.club);
  pressed('[data-hand]', 'hand', state.hand);
  pressed('[data-view]', 'view', state.view);
  pressed('[data-mode]', 'mode', state.mode);
  renderSheet();
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) { stage.dataset.state = 'fallback'; $('stage-status').textContent = '3D needs WebGL2. Showing a rendered still.'; showPoster(); return; }
  showPoster();
  try {
    studio = new Studio({ insetHost: $('inset'), canvas: $('stage-canvas') as HTMLCanvasElement, labelLayer: $('labels'), leaderSvg: document.getElementById('leaders') as unknown as SVGSVGElement, modelUrl: root.dataset.model!, reducedMotion: reduced, mobile: innerWidth < 1024 });
    await studio.load();
  } catch (e) {
    console.info('Studio unavailable', e);
    stage.dataset.state = 'fallback'; $('stage-status').textContent = 'Showing a rendered still of the 3D studio.'; studio = null; return;
  }
  syncInset();
  measureHud();
  studio.setHand(state.hand);
  studio.view = state.view;
  studio.woodVariant = state.wood;
  studio.setSetup(current(), false);
  studio.setView(state.view, true);
  renderSheet();
  studio.setLabels(stageLabels());
  studio.onLayout = () => { if (studio) studio.setLabels(stageLabels()); };
  studio.onOffPreset = (off) => { $('reset').hidden = !off; };
  stage.dataset.state = 'ready';
  if (state.mode !== 'setup') await setMode(state.mode);
  syncUrl();
  (window as unknown as { __bt: unknown }).__bt = { studio, state, ready: true, THREE, setMode, setSwingP, getCompare: () => ({ a: cmpStudioA, b: cmpStudioB }), getGrip: () => gripMounted };
  document.documentElement.dataset.studio = 'ready';
  new ResizeObserver(() => { measureHud(); studio?.frame(true); }).observe(stage);
  if (store.get(LS.coach) !== '1') { $('coach').hidden = false; }
}

function showPoster() {
  const img = $('poster') as HTMLImageElement;
  const base = root.dataset.posters!;
  img.src = base + state.club + '-' + (state.view === 'setup' ? 'setup' : 'face') + '-' + state.hand + '.jpg';
}

// ------------------------------------------------------------------ events
document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach((b) => b.addEventListener('click', () => {
  const m = b.dataset.mode as Mode; if (m) void setMode(m);
}));
document.querySelectorAll<HTMLButtonElement>('[data-club]').forEach((b) => b.addEventListener('click', () => {
  state.club = b.dataset.club as ClubId; store.set(LS.club, state.club); pressed('[data-club]', 'club', state.club); apply(true);
}));
document.querySelectorAll<HTMLButtonElement>('[data-wood]').forEach((b) => b.addEventListener('click', () => {
  state.wood = b.dataset.wood as WoodVariant; store.set(LS.wood, state.wood); apply(true);
}));
document.querySelectorAll<HTMLButtonElement>('[data-hand]').forEach((b) => b.addEventListener('click', () => {
  state.hand = b.dataset.hand as Hand; store.set(LS.hand, state.hand); pressed('[data-hand]', 'hand', state.hand);
  studio?.setHand(state.hand);
  cmpStudioA?.setHand(state.hand); cmpStudioB?.setHand(state.hand);
  renderSheet(); if (studio) studio.setLabels(stageLabels());
  if (state.mode === 'compare') { updateCmpTelemetry('a', cmpStudioA, state.cmpA); updateCmpTelemetry('b', cmpStudioB, state.cmpB); }
  if (state.mode === 'grip') void ensureGripMounted();
  syncUrl();
}));
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.addEventListener('click', () => {
  state.view = b.dataset.view as ViewId; pressed('[data-view]', 'view', state.view); syncInset(); measureHud(); studio?.setView(state.view); syncUrl();
}));
$('sw-play').addEventListener('click', () => {
  if (reduced) { showToast('Reduced motion is on — use the scrubber.'); return; }
  state.playing = !state.playing;
  setPlayIcon($('sw-play'), state.playing);
  if (state.playing) { lastPlayT = performance.now(); playRaf = requestAnimationFrame(stepPlayback); }
  else if (playRaf) { cancelAnimationFrame(playRaf); playRaf = 0; }
});
$('sw-scrub').addEventListener('input', (e) => {
  stopPlayback();
  let p = Number((e.target as HTMLInputElement).value) / 100;
  for (const cp of CHECKPOINTS) if (Math.abs(p - cp.p) < 0.06) { p = cp.p; break; }
  setSwingP(p);
});
document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach((b) => b.addEventListener('click', () => {
  state.speed = Number(b.dataset.speed) || 0.5;
  pressed('[data-speed]', 'speed', String(state.speed));
}));
document.querySelectorAll<HTMLButtonElement>('[data-cp]').forEach((b) => b.addEventListener('click', () => {
  stopPlayback();
  setSwingP(Number(b.dataset.cp) || 0);
}));
$('sw-aids').addEventListener('click', () => {
  state.aids = !state.aids;
  $('sw-aids').setAttribute('aria-pressed', String(state.aids));
  studio?.setSwingAids(state.aids);
  if (studio) studio.setLabels(stageLabels());
});
document.querySelectorAll<HTMLButtonElement>('[data-tempo]').forEach((b) => b.addEventListener('click', () => {
  state.tempoId = b.dataset.tempo!; store.set(LS.tempo, state.tempoId);
  renderSwingTelemetry();
}));
$('sw-save-feel').addEventListener('click', () => {
  const cp = CHECKPOINTS[nearestCp(state.p)];
  const res = addFeel({ id: 'swing-' + state.club + '-' + cp.p, feel: $('feel').textContent || cp.feel, real: $('real').textContent || cp.real, source: current().title + ' · ' + cp.name, href: '/?club=' + state.club + '&mode=swing' });
  showToast(res === 'added' ? 'Saved to Today on Range.' : res === 'exists' ? 'Already on Today’s Range Card.' : 'Today’s card has 2 feels — swap on Range.');
});

// Compare events
$('cmp-play').addEventListener('click', () => {
  if (reduced) { showToast('Reduced motion is on — use the scrubber.'); return; }
  state.cmpPlaying = !state.cmpPlaying;
  setPlayIcon($('cmp-play'), state.cmpPlaying);
  if (state.cmpPlaying) { lastPlayT = performance.now(); playRaf = requestAnimationFrame(stepPlayback); }
  else if (playRaf) { cancelAnimationFrame(playRaf); playRaf = 0; }
});
$('cmp-scrub').addEventListener('input', (e) => {
  stopPlayback();
  let p = Number((e.target as HTMLInputElement).value) / 100;
  for (const cp of CHECKPOINTS) if (Math.abs(p - cp.p) < 0.06) { p = cp.p; break; }
  setCompareP(p);
});
document.querySelectorAll<HTMLButtonElement>('[data-cmp-cp]').forEach((b) => b.addEventListener('click', () => {
  stopPlayback();
  setCompareP(Number(b.dataset.cmpCp) || 0);
}));
document.querySelectorAll<HTMLButtonElement>('[data-cmp-cam]').forEach((b) => b.addEventListener('click', () => {
  state.cmpCam = (b.dataset.cmpCam === 'full' ? 'full' : 'zone');
  pressed('[data-cmp-cam]', 'cmpCam', state.cmpCam);
  cmpStudioA?.setStrikeZone(state.cmpCam === 'zone', false);
  cmpStudioB?.setStrikeZone(state.cmpCam === 'zone', false);
}));
$('cmp-club-a').addEventListener('change', (e) => {
  state.cmpA = (e.target as HTMLSelectElement).value as ClubId;
  cmpStudioA?.setSetup(resolveSetup(state.cmpA, state.wood), false);
  cmpStudioA?.setSwingProgress(state.cmpP);
  updateCmpTelemetry('a', cmpStudioA, state.cmpA);
});
$('cmp-club-b').addEventListener('change', (e) => {
  state.cmpB = (e.target as HTMLSelectElement).value as ClubId;
  cmpStudioB?.setSetup(resolveSetup(state.cmpB, state.wood), false);
  cmpStudioB?.setSwingProgress(state.cmpP);
  updateCmpTelemetry('b', cmpStudioB, state.cmpB);
});

$('reset').addEventListener('click', () => { studio?.resetView(); });
$('coach-ok').addEventListener('click', () => { $('coach').hidden = true; store.set(LS.coach, '1'); });
const pop = $('gloss-pop');
document.addEventListener('click', (ev) => {
  const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-term]'); if (!b) return;
  const t = termById(b.dataset.term!); if (!t) return;
  $('gloss-term').textContent = t.term; $('gloss-def').textContent = t.def; pop.hidden = false; ($('gloss-close') as HTMLButtonElement).focus();
});
$('gloss-close').addEventListener('click', () => { pop.hidden = true; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') pop.hidden = true; });

boot();
