/** Range tab (Milestone 7): Today's Range Card, Strike Logger, stats/history, data export/import, First-Round Cheat Card. */
import { readToday, removeFeel, removeDrill, type Today } from '../lib/today';
import { withBase } from '../lib/url';
import { drillById } from '../content/drills';
import {
  CLUBS, CONTACTS, TARGET, addShot, clearAll, deleteSession, dispersionEllipse, endSession, exportJSON, formatET, importJSON,
  isClub, loadStore, saveStore, sessionClubs, sessionSummary, startSession, summarize, trend, undoShot, updateLastShot, clubLabel,
  type ClubId, type Contact, type Dir, type KV, type Shot, type Store,
} from '../lib/sessions';

declare global { interface Window { __rg?: { ready: boolean; state: unknown } } }

const $ = <T extends Element = HTMLElement>(s: string, root: ParentNode = document) => root.querySelector(s) as T | null;
const SVGNS = 'http://www.w3.org/2000/svg';
const kv: KV | null = (() => { try { return localStorage; } catch { return null; } })();
const lsGet = (k: string) => { try { return kv?.getItem(k) ?? null; } catch { return null; } };
const lsSet = (k: string, v: string) => { try { kv?.setItem(k, v); } catch { /* private mode */ } };

let store: Store;
let migrated: number;
{ const r = loadStore(kv); store = r.store; migrated = r.migrated; }
let club: ClubId = (() => { const c = lsGet('bt.v3.club'); return isClub(c) ? c : 'iron7'; })();
let filter: ClubId | 'all' = 'all';
/** Contact/dir chosen before the next tap (applies to the next ball). */
let armedContact: Contact | undefined;
let lastSavedId: string | null = null;

const persist = () => saveStore(kv, store);
const hand = () => (lsGet('bt.v3.hand') === 'lh' ? 'lh' : 'rh');

/* ------------------------------------------------------------------ SVG target geometry */
// viewBox 320 x 366: target centre at (160, 180); 3.4 px per yard.
const CX = 160, CY = 180, K = 3.4;
const px = (x: number) => CX + x * K;
const py = (y: number) => CY - y * K;

function el<K2 extends keyof SVGElementTagNameMap>(tag: K2, attrs: Record<string, string | number> = {}, parent?: Element): SVGElementTagNameMap[K2] {
  const e = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent?.appendChild(e);
  return e;
}

function drawField(g: SVGGElement, opts: { labels?: boolean } = {}) {
  g.replaceChildren();
  // fairway mowing bands
  for (let i = -6; i <= 6; i++) {
    if (i % 2 === 0) el('rect', { x: 8, y: CY + i * 10 * K - 5 * K, width: 304, height: 10 * K, class: 'rg-band' }, g);
  }
  // 10-yd rings
  for (const r of [10, 20, 30, 40]) el('circle', { cx: CX, cy: CY, r: r * K, class: 'rg-ring' }, g);
  // rough edges (left/right)
  el('path', { d: 'M8 8h26v350H8zM286 8h26v350h-26z', class: 'rg-rough' }, g);
  el('line', { x1: CX, y1: 8, x2: CX, y2: 358, class: 'rg-center' }, g);
  el('ellipse', { cx: CX, cy: CY, rx: TARGET.rx * K, ry: TARGET.ry * K, class: 'rg-zone' }, g);
  // flag
  el('line', { x1: CX, y1: CY, x2: CX, y2: CY - 26, class: 'rg-flagpole' }, g);
  el('path', { d: 'M' + CX + ' ' + (CY - 26) + 'l13 5-13 5z', class: 'rg-flag' }, g);
  el('circle', { cx: CX, cy: CY, r: 2.4, class: 'rg-hole' }, g);
  if (opts.labels !== false) {
    const t = (x: number, y: number, s: string, cls = 'rg-lbl', anchor = 'middle') => { const e = el('text', { x, y, class: cls, 'text-anchor': anchor }, g); e.textContent = s; return e; };
    t(28, 26, 'Left', 'rg-lbl rg-lbl-side');
    t(292, 26, 'Right', 'rg-lbl rg-lbl-side');
    t(CX + 10 * K + 3, CY + 30 * K - 4, '10 yd', 'rg-lbl rg-lbl-ring', 'start');
    t(CX - 3, 22, 'Long', 'rg-lbl');
    t(CX - 3, 352, 'Short', 'rg-lbl', 'end');
  }
}

function drawDots(g: SVGGElement, shots: Shot[], highlightLast = false) {
  g.replaceChildren();
  shots.forEach((s, i) => {
    if (s.x === undefined || s.y === undefined) return;
    const last = highlightLast && i === shots.length - 1;
    const c = el('circle', { cx: px(s.x), cy: py(s.y), r: last ? 7 : 5.5, class: 'rg-dot ' + (s.inTarget ? 'in' : 'out') + (last ? ' last' : '') }, g);
    const n = el('title', {}, c); n.textContent = 'Ball ' + (i + 1) + ': ' + describe(s);
  });
}

function describe(s: Shot): string {
  const bits: string[] = [];
  if (s.x !== undefined && s.y !== undefined) {
    bits.push(s.inTarget ? 'inside target' : 'outside target');
    const side = Math.abs(s.x) < 0.5 ? '' : Math.abs(Math.round(s.x)) + ' yd ' + (s.x < 0 ? 'left' : 'right');
    const depth = Math.abs(s.y) < 0.5 ? '' : Math.abs(Math.round(s.y)) + ' yd ' + (s.y > 0 ? 'long' : 'short');
    if (side) bits.push(side); if (depth) bits.push(depth);
  } else if (s.dir) bits.push(s.dir);
  if (s.contact) bits.push(CONTACTS.find((c) => c.id === s.contact)!.label.toLowerCase());
  return bits.join(', ') || 'logged';
}

/* ------------------------------------------------------------------ Today card */
function safeHref(h: string | undefined, fallback: string): string {
  if (!h) return withBase(fallback);
  if (/^https?:\/\//i.test(h)) return fallback ? withBase(fallback) : '#';
  if (h.startsWith('/')) return withBase(h);
  return withBase('/' + h);
}

function miniTarget(clubId: ClubId | null): string {
  const poster = clubId ? withBase('/posters/thumbs/' + clubId + '-setup-' + hand() + '.jpg') : '';
  return poster;
}

function renderToday() {
  const t: Today = readToday();
  const body = $('#rg-today-body')!;
  const count = $('#rg-today-count')!;
  const total = t.feels.length + t.drills.length;
  if (!total) {
    count.hidden = true;
    body.innerHTML = '';
    const wrap = document.createElement('div'); wrap.className = 'rg-today-empty';
    const ico = document.createElementNS(SVGNS, 'svg'); ico.setAttribute('viewBox', '0 0 48 48'); ico.setAttribute('class', 'rg-empty-ico'); ico.setAttribute('aria-hidden', 'true');
    const r = document.createElementNS(SVGNS, 'rect'); r.setAttribute('x', '7'); r.setAttribute('y', '9'); r.setAttribute('width', '34'); r.setAttribute('height', '30'); r.setAttribute('rx', '6');
    const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', 'M14 18h14M14 24h20M14 30h10');
    ico.append(r, p);
    const txt = document.createElement('p'); txt.textContent = "Pick 1 miss in Fix to build today's card";
    const a = document.createElement('a'); a.className = 'rg-btn rg-btn-primary'; a.href = withBase('/fix/'); a.textContent = 'Go to Fix';
    wrap.append(ico, txt, a); body.appendChild(wrap);
    return;
  }
  count.hidden = true;
  body.innerHTML = '';
  const grid = document.createElement('div'); grid.className = 'rg-today-grid';
  const mkRemove = (label: string, fn: () => void) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'rg-rm'; b.setAttribute('aria-label', 'Remove ' + label);
    const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', 'M7 7l10 10M17 7 7 17'); s.appendChild(p); b.appendChild(s);
    b.addEventListener('click', (e) => { e.preventDefault(); fn(); renderToday(); });
    return b;
  };
  t.feels.forEach((f, i) => {
    const card = document.createElement('div'); card.className = 'rg-tcard rg-tcard-feel';
    const a = document.createElement('a'); a.className = 'rg-tcard-link'; a.href = safeHref(f.href, '/fix/');
    const k = document.createElement('span'); k.className = 'rg-tcard-kind'; k.textContent = 'Feel ' + (i + 1);
    const q = document.createElement('b'); q.className = 'rg-tcard-title'; q.textContent = '“' + f.feel + '”';
    a.append(k, q);
    if (f.real) { const rr = document.createElement('span'); rr.className = 'rg-tcard-real'; rr.textContent = 'Real: ' + f.real; a.appendChild(rr); }
    if (f.source) { const so = document.createElement('span'); so.className = 'rg-tcard-src'; so.textContent = f.source; a.appendChild(so); }
    card.append(a, mkRemove('feel: ' + f.feel, () => removeFeel(f.id)));
    grid.appendChild(card);
  });
  t.drills.forEach((d, i) => {
    const known = drillById(d.id);
    const card = document.createElement('div'); card.className = 'rg-tcard rg-tcard-drill';
    const a = document.createElement('a'); a.className = 'rg-tcard-link';
    a.href = d.href && d.href.startsWith('/') && !d.href.includes('#') ? withBase(d.href) : withBase('/drills/?d=' + encodeURIComponent(d.id));
    const img = document.createElement('img'); img.className = 'rg-tcard-img'; img.alt = ''; img.loading = 'lazy'; img.decoding = 'async';
    const kc: string | undefined = known?.club;
    const dc = kc === 'fairway' || kc === 'hybrid' ? 'wood' : isClub(kc) ? kc : club;
    img.src = miniTarget(dc);
    const txt = document.createElement('span'); txt.className = 'rg-tcard-txt';
    const k = document.createElement('span'); k.className = 'rg-tcard-kind'; k.textContent = 'Drill ' + (i + 1) + (known ? ' · ' + known.minutes + ' min' : '');
    const q = document.createElement('b'); q.className = 'rg-tcard-title'; q.textContent = known?.name ?? d.name;
    txt.append(k, q);
    if (known) { const tg = document.createElement('span'); tg.className = 'rg-tcard-real'; tg.textContent = known.tagline; txt.appendChild(tg); }
    a.append(img, txt);
    card.append(a, mkRemove('drill: ' + (known?.name ?? d.name), () => removeDrill(d.id)));
    grid.appendChild(card);
  });
  body.appendChild(grid);
}

/* ------------------------------------------------------------------ Logger */
const idle = $('#rg-idle')!, active = $('#rg-active')!;
const target = $<SVGSVGElement>('#rg-target')!;
const cursor = $<SVGGElement>('#rg-cursor')!;
let cur = { x: 0, y: 0 };

function buildSegs() {
  const clubs = $('#rg-clubs')!;
  for (const c of CLUBS) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.club = c.id; b.textContent = c.label; b.setAttribute('aria-pressed', String(c.id === club));
    b.addEventListener('click', () => { club = c.id; lsSet('bt.v3.club', club); syncSegs(); });
    clubs.appendChild(b);
  }
  const contacts = $('#rg-contacts')!;
  for (const c of CONTACTS) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.contact = c.id; b.textContent = c.label; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      const shots = store.active?.shots ?? [];
      if (shots.length && !armedMode()) {
        store = updateLastShot(store, { contact: c.id }); persist();
      } else {
        armedContact = armedContact === c.id ? undefined : c.id;
      }
      renderLogger();
    });
    contacts.appendChild(b);
  }
  for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('#rg-dirs button'))) {
    b.addEventListener('click', () => {
      const d = b.dataset.dir as Dir;
      if (!store.active?.shots.length) return;
      const last = store.active.shots[store.active.shots.length - 1];
      store = updateLastShot(store, { dir: last.dir === d ? undefined : d }); persist(); renderLogger();
    });
  }
}
/** Tags apply to the next ball only when there is no ball yet. */
const armedMode = () => !(store.active?.shots.length);

function syncSegs() {
  for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('#rg-clubs button'))) b.setAttribute('aria-pressed', String(b.dataset.club === club));
}

function renderLogger() {
  const a = store.active;
  idle.hidden = !!a; active.hidden = !a;
  const live = $('#rg-live-count')!;
  if (!a) { live.hidden = true; return; }
  const n = a.shots.length;
  live.hidden = false; live.textContent = n + (n === 1 ? ' ball' : ' balls');
  drawDots($<SVGGElement>('#rg-dots')!, a.shots, true);
  syncSegs();
  const last = a.shots[n - 1];
  const shownContact = last ? last.contact : armedContact;
  for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('#rg-contacts button'))) b.setAttribute('aria-pressed', String(b.dataset.contact === shownContact));
  for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('#rg-dirs button'))) { b.setAttribute('aria-pressed', String(!!last && b.dataset.dir === last.dir)); b.disabled = !last; }
  ($('#rg-undo') as HTMLButtonElement).disabled = !n;
  const lastEl = $('#rg-last')!;
  if (!last) lastEl.textContent = 'Tap where your ball finished';
  else {
    lastEl.replaceChildren();
    const b = document.createElement('b'); b.className = 'num'; b.textContent = 'Ball ' + n;
    const s = document.createElement('span'); s.textContent = ' · ' + clubLabel(last.club) + ' · ' + describe(last);
    const dot = document.createElement('i'); dot.className = 'rg-key ' + (last.x === undefined ? 'rg-key-none' : last.inTarget ? 'rg-key-in' : 'rg-key-out');
    lastEl.append(dot, b, s);
  }
  const note = $<HTMLInputElement>('#rg-note')!;
  note.disabled = !n;
  if (document.activeElement !== note) note.value = last?.note ?? '';
  ($('#rg-end') as HTMLButtonElement).textContent = n ? 'End session' : 'Cancel session';
}

function logAt(x: number, y: number) {
  if (!store.active) return;
  x = Math.max(-TARGET.halfW, Math.min(TARGET.halfW, x));
  y = Math.max(TARGET.yMin, Math.min(TARGET.yMax, y));
  store = addShot(store, { club, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, contact: armedContact });
  armedContact = undefined;
  persist(); renderLogger(); expose();
  const wrap = $('#rg-note-wrap')!; if (!wrap.hidden && store.active!.shots.length > 1) { /* keep open for quick notes */ }
  try { navigator.vibrate?.(8); } catch { /* unsupported */ }
}

function svgPoint(e: PointerEvent | MouseEvent): { x: number; y: number } {
  const pt = target.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY;
  const m = target.getScreenCTM(); if (!m) return { x: 0, y: 0 };
  const p = pt.matrixTransform(m.inverse());
  return { x: (p.x - CX) / K, y: (CY - p.y) / K };
}

function bindLogger() {
  drawField($<SVGGElement>('#rg-field-art')!);
  target.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = svgPoint(e); logAt(p.x, p.y);
    cur = { x: Math.round(p.x), y: Math.round(p.y) };
  });
  const placeCursor = () => { cursor.setAttribute('visibility', 'visible'); cursor.setAttribute('transform', 'translate(' + px(cur.x) + ' ' + py(cur.y) + ')'); };
  target.addEventListener('focus', placeCursor);
  target.addEventListener('blur', () => { cursor.setAttribute('visibility', 'hidden'); });
  target.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 5 : 1;
    const mv: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (mv[e.key]) { e.preventDefault(); cur.x = Math.max(-TARGET.halfW, Math.min(TARGET.halfW, cur.x + mv[e.key][0])); cur.y = Math.max(TARGET.yMin, Math.min(TARGET.yMax, cur.y + mv[e.key][1])); placeCursor(); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); logAt(cur.x, cur.y); }
  });

  $('#rg-start')!.addEventListener('click', () => {
    const c = lsGet('bt.v3.club'); if (isClub(c)) club = c;
    store = startSession(store); persist(); renderLogger(); renderAll();
    if (matchMedia('(max-width: 1023px)').matches) $('#rg-logger')!.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  $('#rg-undo')!.addEventListener('click', () => { store = undoShot(store); persist(); renderLogger(); expose(); });
  $('#rg-end')!.addEventListener('click', () => {
    const r = endSession(store); store = r.store; persist();
    lastSavedId = r.saved?.id ?? null;
    armedContact = undefined;
    renderLogger(); renderAll();
    setStatus(r.saved ? 'Session saved · ' + r.saved.shots.length + (r.saved.shots.length === 1 ? ' ball' : ' balls') : '');
    if (r.saved && matchMedia('(max-width: 1023px)').matches) $('#rg-stats')!.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });
  const noteBtn = $('#rg-note-toggle')!, noteWrap = $('#rg-note-wrap')!, note = $<HTMLInputElement>('#rg-note')!;
  noteBtn.addEventListener('click', () => {
    const open = noteWrap.hidden; noteWrap.hidden = !open; noteBtn.setAttribute('aria-expanded', String(open));
    if (open) note.focus();
  });
  note.addEventListener('input', () => { store = updateLastShot(store, { note: note.value }); persist(); });
}

/* ------------------------------------------------------------------ Stats */
function buildFilter() {
  const f = $('#rg-filter')!;
  const opts: { id: ClubId | 'all'; label: string }[] = [{ id: 'all', label: 'All clubs' }, ...CLUBS];
  for (const o of opts) {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.filter = o.id; b.textContent = o.label;
    b.addEventListener('click', () => { filter = o.id; renderStats(); });
    f.appendChild(b);
  }
}

function kpi(value: string, label: string) {
  const d = document.createElement('div'); d.className = 'rg-kpi';
  const b = document.createElement('b'); b.className = 'num'; b.textContent = value;
  const s = document.createElement('span'); s.textContent = label;
  d.append(b, s); return d;
}

function renderStats() {
  const sec = $('#rg-stats')!, hist = $('#rg-history')!;
  const has = store.sessions.length > 0;
  sec.hidden = !has; hist.hidden = !has;
  ($('#rg-clear') as HTMLButtonElement).hidden = !has && !store.active;
  ($('#rg-export') as HTMLButtonElement).disabled = !has;
  if (!has) return;
  for (const b of Array.from(document.querySelectorAll<HTMLButtonElement>('#rg-filter button'))) b.setAttribute('aria-pressed', String(b.dataset.filter === filter));
  const m = summarize(store.sessions, filter);
  const k = $('#rg-kpis')!; k.replaceChildren();
  k.append(kpi(String(m.shots), m.shots === 1 ? 'ball' : 'balls'),
    kpi(m.insidePct === null ? '—' : m.insidePct + '%', 'inside target'),
    kpi(m.purePct === null ? '—' : m.purePct + '%', 'clean hits'),
    kpi(String(m.sessions), m.sessions === 1 ? 'session' : 'sessions'));

  // contact mix
  const mix = $('#rg-mix')!, leg = $('#rg-mix-legend')!;
  mix.replaceChildren(); leg.replaceChildren();
  const tone: Record<Contact, string> = { pure: 'pure', thin: 'a', fat: 'b', heel: 'c', toe: 'd', topped: 'e', shank: 'f' };
  if (!m.tagged) {
    const p = document.createElement('span'); p.className = 'rg-muted'; p.textContent = 'No strikes tagged yet.'; mix.appendChild(p);
  } else {
    for (const c of CONTACTS) {
      const n = m.mix[c.id]; if (!n) continue;
      const seg = document.createElement('i'); seg.className = 'rg-mix-seg rg-mix-' + tone[c.id];
      seg.style.setProperty('--w', (n / m.tagged) * 100 + '%');
      seg.title = c.label + ' ' + n;
      mix.appendChild(seg);
      const li = document.createElement('li');
      const key = document.createElement('i'); key.className = 'rg-mix-seg rg-mix-' + tone[c.id];
      const lab = document.createElement('span'); lab.textContent = c.label;
      const v = document.createElement('b'); v.className = 'num'; v.textContent = Math.round((n / m.tagged) * 100) + '%';
      li.append(key, lab, v); leg.appendChild(li);
    }
  }
  mix.setAttribute('aria-label', 'Contact mix: ' + CONTACTS.filter((c) => m.mix[c.id]).map((c) => c.label + ' ' + Math.round((m.mix[c.id] / m.tagged) * 100) + '%').join(', '));

  // dispersion of last session (with the filter applied)
  const disp = $<SVGSVGElement>('#rg-disp')!;
  const sorted = [...store.sessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt));
  const lastS = sorted.find((s) => filter === 'all' || s.shots.some((b) => b.club === filter));
  disp.replaceChildren();
  el('defs', {}, disp);
  const cp = el('clipPath', { id: 'rg-disp-clip' }, disp.firstElementChild!);
  el('rect', { x: 8, y: 8, width: 304, height: 350, rx: 18 }, cp);
  el('rect', { x: 8, y: 8, width: 304, height: 350, rx: 18, class: 'rg-field' }, disp);
  const art = el('g', { 'clip-path': 'url(#rg-disp-clip)' }, disp);
  drawField(art);
  if (lastS) {
    const shots = filter === 'all' ? lastS.shots : lastS.shots.filter((b) => b.club === filter);
    const de = dispersionEllipse(shots);
    if (de) {
      // angle: our y axis is flipped on screen
      const deg = (-de.angle * 180) / Math.PI;
      el('ellipse', { cx: px(de.cx), cy: py(de.cy), rx: Math.max(3, de.rx * K), ry: Math.max(3, de.ry * K), transform: 'rotate(' + deg.toFixed(1) + ' ' + px(de.cx).toFixed(1) + ' ' + py(de.cy).toFixed(1) + ')', class: 'rg-disp-ellipse' }, disp);
    }
    const dots = el('g', {}, disp); drawDots(dots, shots);
    const sm = sessionSummary(lastS, filter);
    $('#rg-disp-h')!.textContent = 'Last session · ' + formatET(lastS.endedAt, false);
    const located = shots.filter((b) => b.x !== undefined).length;
    disp.setAttribute('aria-label', located ? 'Dispersion of the last session: ' + sm.inside + ' of ' + located + ' inside the target' : 'Last session has no landing spots (imported older data)');
    $('#rg-disp-block')!.hidden = false;
  }

  // trend
  const spark = $<SVGSVGElement>('#rg-spark')!; spark.replaceChildren();
  const pts = trend(store.sessions, filter, 10);
  const metric = pts.length && pts.every((p) => p.metric === 'pure') ? 'clean hits' : 'inside target';
  $('#rg-trend-h')!.textContent = 'Trend · ' + metric + ' · last ' + Math.max(pts.length, 1) + (pts.length === 1 ? ' session' : ' sessions');
  const L = 42, R = 310, T = 10, B = 76;
  for (const v of [0, 50, 100]) {
    const y = B - (v / 100) * (B - T);
    el('line', { x1: L, y1: y, x2: R, y2: y, class: 'rg-spark-grid' }, spark);
    const tx = el('text', { x: L - 6, y: y + 4, class: 'rg-lbl', 'text-anchor': 'end' }, spark); tx.textContent = v + '%';
  }
  if (pts.length) {
    const X = (i: number) => (pts.length === 1 ? (L + R) / 2 : L + 6 + (i * (R - L - 12)) / (pts.length - 1));
    const Y = (v: number) => B - (v / 100) * (B - T);
    if (pts.length > 1) {
      el('polyline', { points: pts.map((p, i) => X(i).toFixed(1) + ',' + Y(p.value).toFixed(1)).join(' '), class: 'rg-spark-line' }, spark);
    }
    pts.forEach((p, i) => { el('circle', { cx: X(i), cy: Y(p.value), r: i === pts.length - 1 ? 5 : 3.5, class: 'rg-spark-dot' + (i === pts.length - 1 ? ' last' : '') }, spark); });
    const a = el('text', { x: L, y: 92, class: 'rg-lbl', 'text-anchor': 'start' }, spark); a.textContent = formatET(pts[0].endedAt, false);
    if (pts.length > 1) { const b = el('text', { x: R, y: 92, class: 'rg-lbl', 'text-anchor': 'end' }, spark); b.textContent = formatET(pts[pts.length - 1].endedAt, false); }
    spark.setAttribute('aria-label', 'Trend of ' + metric + ': ' + pts.map((p) => p.value + '%').join(', '));
  }
  renderHistory();
}

function renderHistory() {
  const list = $('#rg-hist-list')!; list.replaceChildren();
  const sorted = [...store.sessions].sort((a, b) => b.endedAt.localeCompare(a.endedAt));
  for (const s of sorted) {
    const m = sessionSummary(s);
    const clubs = sessionClubs(s);
    const li = document.createElement('li'); li.className = 'rg-hist' + (s.id === lastSavedId ? ' new' : '');
    const main = document.createElement('div'); main.className = 'rg-hist-main';
    const d = document.createElement('b'); d.className = 'num'; d.textContent = formatET(s.endedAt);
    if (s.id === lastSavedId) { const tag = document.createElement('span'); tag.className = 'rg-hist-new'; tag.textContent = 'Just saved'; d.appendChild(tag); }
    const meta = document.createElement('span');
    meta.textContent = clubs.map(clubLabel).join(', ') + ' · ' + m.shots + (m.shots === 1 ? ' ball' : ' balls') + (s.legacy ? ' · imported from older version' : '');
    main.append(d, meta);
    const nums = document.createElement('div'); nums.className = 'rg-hist-nums';
    const mk = (v: string, l: string) => { const w = document.createElement('span'); const b = document.createElement('b'); b.className = 'num'; b.textContent = v; const sm = document.createElement('small'); sm.textContent = l; w.append(b, sm); return w; };
    nums.append(mk(m.purePct === null ? '—' : m.purePct + '%', 'clean hits'), mk(m.insidePct === null ? '—' : m.insidePct + '%', 'on target'));
    const del = document.createElement('button'); del.type = 'button'; del.className = 'rg-rm rg-hist-del'; del.setAttribute('aria-label', 'Delete session from ' + formatET(s.endedAt));
    const sv = document.createElementNS(SVGNS, 'svg'); sv.setAttribute('viewBox', '0 0 24 24'); sv.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(SVGNS, 'path'); p.setAttribute('d', 'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13M10 11v6M14 11v6'); sv.appendChild(p); del.appendChild(sv);
    let armed = false;
    del.addEventListener('click', () => {
      if (!armed) { armed = true; del.classList.add('armed'); del.textContent = 'Delete?'; del.setAttribute('aria-label', 'Confirm delete session from ' + formatET(s.endedAt));
        setTimeout(() => { if (armed && del.isConnected) { armed = false; del.classList.remove('armed'); del.replaceChildren(sv); del.setAttribute('aria-label', 'Delete session from ' + formatET(s.endedAt)); } }, 3500);
        return; }
      store = deleteSession(store, s.id); persist(); renderAll(); setStatus('Session deleted');
    });
    li.append(main, nums, del);
    list.appendChild(li);
  }
}

/* ------------------------------------------------------------------ data */
function setStatus(s: string) { $('#rg-status')!.textContent = s; }

function bindData() {
  $('#rg-export')!.addEventListener('click', () => {
    const blob = new Blob([exportJSON(store)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'beginners-tee-range-' + new Date().toISOString().slice(0, 10) + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus('Exported ' + store.sessions.length + (store.sessions.length === 1 ? ' session' : ' sessions'));
  });
  const file = $<HTMLInputElement>('#rg-import')!;
  file.addEventListener('change', async () => {
    const f = file.files?.[0]; if (!f) return;
    try {
      const text = await f.text();
      const r = importJSON(store, text);
      if (!r.ok) setStatus(r.error);
      else { store = r.store; persist(); renderAll(); setStatus('Imported ' + r.added + (r.added === 1 ? ' session' : ' sessions') + (r.skipped ? ' · ' + r.skipped + ' already saved' : '')); }
    } catch { setStatus('Could not read that file.'); }
    file.value = '';
  });
  const confirm = $('#rg-confirm')!;
  $('#rg-clear')!.addEventListener('click', () => { confirm.hidden = false; ($('#rg-clear-cancel') as HTMLButtonElement).focus(); });
  $('#rg-clear-cancel')!.addEventListener('click', () => { confirm.hidden = true; ($('#rg-clear') as HTMLButtonElement).focus(); });
  $('#rg-clear-yes')!.addEventListener('click', () => {
    store = clearAll(); persist(); lastSavedId = null; confirm.hidden = true; renderLogger(); renderAll(); setStatus('All range data deleted');
  });
}

/* ------------------------------------------------------------------ cheat card full-screen */
function bindCheat() {
  const fs = $('#rg-fs')!;
  const rules = Array.from(fs.querySelectorAll<HTMLElement>('.rg-fs-rule'));
  const dots = Array.from(fs.querySelectorAll<HTMLElement>('#rg-fs-dots i'));
  let i = 0; let opener: HTMLElement | null = null;
  const show = (n: number) => {
    i = (n + rules.length) % rules.length;
    rules.forEach((r, k) => { r.hidden = k !== i; });
    dots.forEach((d, k) => d.classList.toggle('on', k === i));
    $('#rg-fs-count')!.textContent = (i + 1) + ' of ' + rules.length;
  };
  const open = () => { opener = document.activeElement as HTMLElement; fs.hidden = false; document.documentElement.classList.add('rg-fs-open'); show(0); ($('#rg-fs-close') as HTMLButtonElement).focus(); };
  const close = () => { fs.hidden = true; document.documentElement.classList.remove('rg-fs-open'); opener?.focus(); };
  $('#rg-full')!.addEventListener('click', open);
  $('#rg-fs-close')!.addEventListener('click', close);
  $('#rg-fs-prev')!.addEventListener('click', () => show(i - 1));
  $('#rg-fs-next')!.addEventListener('click', () => show(i + 1));
  const stage = $('#rg-fs-stage')!;
  let sx = 0, sy = 0, st = 0;
  stage.addEventListener('pointerdown', (e) => { sx = e.clientX; sy = e.clientY; st = Date.now(); });
  stage.addEventListener('pointerup', (e) => {
    if ((e.target as HTMLElement).closest('[data-gloss]')) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) show(i + (dx < 0 ? 1 : -1));
    else if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Date.now() - st < 500) show(i + 1);
  });
  document.addEventListener('keydown', (e) => {
    if (fs.hidden) return;
    if (e.key === 'Escape') { const pop = document.getElementById('bt-gloss-pop'); if (pop && !pop.hidden) return; close(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); show(i + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); show(i - 1); }
    else if (e.key === 'Tab') {
      const f = Array.from(fs.querySelectorAll<HTMLElement>('button'));
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  }, true);
}

/* ------------------------------------------------------------------ boot */
function renderAll() {
  renderToday(); renderStats(); expose();
  ($('#rg-clear') as HTMLButtonElement).hidden = !store.sessions.length && !store.active;
}
function expose() {
  window.__rg = { ready: true, state: { sessions: store.sessions.length, active: store.active ? store.active.shots.length : null, club, filter, migrated } };
}

/* ------------------------------------------------------------------ Global Right / Left handedness (bt.v3.hand) */
function syncHandToggle() {
  const h = hand();
  document.querySelectorAll<HTMLButtonElement>('.rg-hand-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hand === h)));
}
function bindHandToggle() {
  document.querySelectorAll<HTMLButtonElement>('.rg-hand-btn').forEach((b) => b.addEventListener('click', () => {
    const h = b.dataset.hand === 'lh' ? 'lh' : 'rh';
    if (h === hand()) return;
    lsSet('bt.v3.hand', h);
    syncHandToggle();
    renderToday();
  }));
  syncHandToggle();
}

function init() {
  buildSegs(); buildFilter(); bindLogger(); bindData(); bindCheat(); bindHandToggle();
  renderLogger(); renderAll();
  if (migrated) setStatus('Imported ' + migrated + ' older ' + (migrated === 1 ? 'session' : 'sessions'));
  window.addEventListener('bt-today', renderToday);
  window.addEventListener('storage', (e) => {
    if (e.key === 'bt.v3.today') renderToday();
    if (e.key === 'bt.v3.sessions') { store = loadStore(kv).store; renderLogger(); renderAll(); }
    if (e.key === 'bt.v3.hand') { syncHandToggle(); renderToday(); }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) renderToday(); });
  document.documentElement.dataset.range = 'ready';
  if (location.hash === '#cheat-card') $('#cheat-card')!.scrollIntoView();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
