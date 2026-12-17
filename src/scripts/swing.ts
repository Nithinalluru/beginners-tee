/** Swing tab controller: binds the HUD + sheet to the shared 3D Studio. All copy comes from src/content/setups.ts. */
import * as THREE from 'three';
import { Studio, type LabelSpec, type ViewId } from '../studio/studio';
import { CLUB_ORDER, resolveSetup, setupFacts, fill, sideWords, inches, ballFromCenterIn, ballFromLeadHeelIn, type ClubId, type Hand, type WoodVariant, type Setup } from '../content/setups';
import { setupTermById as termById } from '../content/setup-terms';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const LS = { hand: 'bt.v3.hand', club: 'bt.v3.club', wood: 'bt.v3.wood', coach: 'bt.v3.coach' };
const store = {
  get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const url = new URL(location.href);
const qp = url.searchParams;
const isClub = (v: string | null): v is ClubId => !!v && (CLUB_ORDER as string[]).includes(v);
const state = {
  club: (isClub(qp.get('club')) ? qp.get('club') : isClub(store.get(LS.club)) ? store.get(LS.club) : 'iron7') as ClubId,
  hand: ((qp.get('hand') ?? store.get(LS.hand)) === 'lh' ? 'lh' : 'rh') as Hand,
  wood: ((qp.get('wood') ?? store.get(LS.wood)) === '4h' ? '4h' : '5w') as WoodVariant,
  view: (['setup', 'face', 'dtl'].includes(qp.get('view') ?? '') ? qp.get('view') : 'face') as ViewId,
};

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const stage = $('stage');
const root = $('studio');
let studio: Studio | null = null;

function syncUrl() {
  const u = new URL(location.href);
  u.searchParams.set('club', state.club);
  if (state.club === 'wood') u.searchParams.set('wood', state.wood); else u.searchParams.delete('wood');
  u.searchParams.set('view', state.view);
  u.searchParams.set('hand', state.hand);
  history.replaceState(null, '', u);
}

function pressed(sel: string, attr: string, val: string) {
  document.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === val)));
}

function current(): Setup { return resolveSetup(state.club, state.wood); }

function renderSheet() {
  const s = current(); const h = state.hand;
  $('club-title').textContent = s.id === 'wood' ? (state.wood === '5w' ? 'Fairway wood' : 'Hybrid') : s.title;
  $('club-sub').textContent = s.model.name + ' · ' + s.model.lengthIn + ' in · ' + s.model.loftDeg + '° loft';
  $('feel').textContent = fill(s.feel, h);
  $('real').textContent = fill(s.real, h);
  $('wood-toggle').hidden = s.id !== 'wood';
  pressed('[data-wood]', 'wood', state.wood);
  const d = studio?.derived;
  const facts = setupFacts(s, h, { teeIn: d?.teeIn, handsAheadIn: d?.handsAheadIn });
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
  $('hand-badge').textContent = h.toUpperCase();
  $('inset-cap').textContent = 'Spine ' + s.spineTiltDeg.demo + '° · shaft ' + s.shaftLeanDeg.demo + '°';
}

function syncInset() { $('inset').hidden = state.view !== 'setup' || !studio; }

/** Short on-stage labels, generated from the same numbers as the geometry. */
function stageLabels(): LabelSpec[] {
  const s = current(); const h = state.hand; const w = sideWords(h); const st = studio!; const g = st.golfer!;
  const A = st.labelAnchors; const L: LabelSpec[] = [];
  const fh = ballFromLeadHeelIn(s); const fc = ballFromCenterIn(s);
  const ballShort = Math.abs(fh) < 0.3 ? 'Ball: inside ' + w.lead + ' heel'
    : s.ball.from === 'leadHeel' ? 'Ball: ' + inches(-fh) + ' inside ' + w.lead + ' heel'
      : Math.abs(fc) < 0.3 ? 'Ball: center' : Math.abs(Math.abs(fc) - 1.68) < 0.2 ? 'Ball: 1 ball ' + (fc > 0 ? 'forward' : 'back')
        : 'Ball: ' + inches(fc) + (fc > 0 ? ' forward' : ' back');
  L.push({ id: 'ball', text: ballShort, tone: 'gold', anchor: A.ball, views: ['setup'] });
  L.push({ id: 'heel', text: cap(w.lead) + ' heel line', tone: 'gold', anchor: A.heel, views: ['setup'] });
  L.push({ id: 'stance', text: 'Heels ' + inches(s.stanceIn) + ' apart', anchor: A.stance, views: ['setup'] });
  L.push({ id: 'dist', text: inches(s.ballFromToesIn) + ' toes to ball', anchor: A.dist, views: ['setup'] });
  L.push({ id: 'wLead', text: cap(w.lead) + ' foot ' + s.weightLead.demo + '%', tone: 'weight', anchor: A.wLead, views: ['setup'] });
  L.push({ id: 'wTrail', text: cap(w.trail) + ' foot ' + (100 - s.weightLead.demo) + '%', tone: 'weight', anchor: A.wTrail, views: ['setup'] });
  L.push({ id: 'target', text: 'Target', tone: 'ideal', anchor: A.target, views: ['setup'] });
  // face-on & down-the-line callouts anchored to the posed rig
  const chest = g.head('spine02').clone();
  L.push({ id: 'tilt', text: s.spineTiltDeg.demo >= 3 ? 'Spine tilts away ' + s.spineTiltDeg.demo + '°' : 'Shoulders level', anchor: chest, views: ['face'] });
  if (s.surface === 'tee') L.push({ id: 'tee', text: 'Half the ball above the club', tone: 'gold', anchor: A.tee, views: ['face', 'dtl'] });
  else L.push({ id: 'ballF', text: ballShort, tone: 'gold', anchor: A.tee, views: ['face'] });
  const d = st.derived;
  L.push({ id: 'lean', text: s.shaftLeanDeg.demo === 0 ? 'Shaft straight up' : d.handsAheadIn < 0.25 ? 'Hands level with the ball' : 'Hands ' + inches(d.handsAheadIn) + ' ahead', anchor: g.head('wrist.L').clone().lerp(A.tee, 0.45), views: ['face'] });
  L.push({ id: 'distB', text: inches(s.ballFromToesIn) + ' toes to ball', anchor: A.dist, views: ['dtl'] });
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
  document.querySelectorAll('#hud-bottom > *').forEach(add);
  const hb = $('hud-bottom').getBoundingClientRect();
  $('inset').style.setProperty('--inset-b', Math.round(sr.bottom - hb.top + 8) + 'px');
  if (!$('inset').hidden) add($('inset'));
  studio.hudRects = rects;
}

function apply(animate: boolean) {
  if (!studio) return;
  studio.setSetup(current(), animate);
  renderSheet();
  studio.setLabels(stageLabels());
  syncUrl();
}

async function boot() {
  pressed('[data-club]', 'club', state.club); pressed('[data-hand]', 'hand', state.hand); pressed('[data-view]', 'view', state.view);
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
  studio.setSetup(current(), false);
  studio.setView(state.view, true);
  renderSheet();
  studio.setLabels(stageLabels());
  studio.onLayout = () => { if (studio) studio.setLabels(stageLabels()); };
  studio.onOffPreset = (off) => { $('reset').hidden = !off; };
  stage.dataset.state = 'ready';
  syncUrl();
  (window as unknown as { __bt: unknown }).__bt = { studio, state, ready: true, THREE };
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
document.querySelectorAll<HTMLButtonElement>('[data-club]').forEach((b) => b.addEventListener('click', () => {
  state.club = b.dataset.club as ClubId; store.set(LS.club, state.club); pressed('[data-club]', 'club', state.club); apply(true);
}));
document.querySelectorAll<HTMLButtonElement>('[data-wood]').forEach((b) => b.addEventListener('click', () => {
  state.wood = b.dataset.wood as WoodVariant; store.set(LS.wood, state.wood); apply(true);
}));
document.querySelectorAll<HTMLButtonElement>('[data-hand]').forEach((b) => b.addEventListener('click', () => {
  state.hand = b.dataset.hand as Hand; store.set(LS.hand, state.hand); pressed('[data-hand]', 'hand', state.hand);
  studio?.setHand(state.hand); renderSheet(); if (studio) studio.setLabels(stageLabels()); syncUrl();
}));
document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach((b) => b.addEventListener('click', () => {
  state.view = b.dataset.view as ViewId; pressed('[data-view]', 'view', state.view); syncInset(); measureHud(); studio?.setView(state.view); syncUrl();
}));
$('reset').addEventListener('click', () => { studio?.resetView(); });
$('coach-ok').addEventListener('click', () => { $('coach').hidden = true; store.set(LS.coach, '1'); });
const pop = $('gloss-pop');
document.querySelectorAll<HTMLButtonElement>('[data-term]').forEach((b) => b.addEventListener('click', () => {
  const t = termById(b.dataset.term!); if (!t) return;
  $('gloss-term').textContent = t.term; $('gloss-def').textContent = t.def; pop.hidden = false; ($('gloss-close') as HTMLButtonElement).focus();
}));
$('gloss-close').addEventListener('click', () => { pop.hidden = true; });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') pop.hidden = true; });

boot();
