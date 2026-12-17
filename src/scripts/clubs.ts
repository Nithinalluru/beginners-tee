/**
 * Clubs tab (Milestone 6): Fit finder, visual starter bag, 3 builders, Fair-Price Checker,
 * brand/model sheets, Skip-for-now, Verified deals. All numbers come from the read-only
 * modules: src/lib/fitting.ts, src/content/{prices,deals,clubs}.ts, src/lib/marketplaces.ts.
 */
import {
  buildAll, customOptions, BUDGET_MIN, BUDGET_MAX, BUDGET_STEP, FLEX_LABEL,
  type FitInput, type SetType, type Tempo, type GloveSize, type AllBuilds, type BuildPick, 
} from '../lib/fitting';
import { BAG, SLOTS, SLOT_LABELS, gearById, boxSetById, BRAND_SHEETS, chipDetail, nameFor, DRIVER_TIMING, type Slot } from '../content/clubs';
import {
  MODEL_PRICES, priceBand, categoryBand, verdict, verdictForBand, VERDICT_COPY, ageBucket,
  type Grade, type AgeBucket, type Band,
} from '../content/prices';
import { DEALS, type Deal } from '../content/deals';
import { freshness } from '../content/prices';
import { MARKETPLACES, sanitizeOutboundUrl, type GearCategory } from '../lib/marketplaces';
import type { Hand } from '../content/setups';

/* ------------------------------------------------------------ helpers */
const $ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector<T>(sel)!;
const $$ = <T extends Element = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll<T>(sel)];
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const money = (n: number) => '$' + n.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(n) ? 0 : 2, maximumFractionDigits: 2 });
const ft = (n: number) => Math.floor(n / 12) + '\u2032' + (n % 12) + '\u2033';
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const CAT_LABEL: Record<GearCategory, string> = { driver: 'Driver', hybrid: 'Hybrid', irons: 'Iron set', wedge: 'Wedge', putter: 'Putter', set: 'Boxed set' };
const FLEX_SHORT: Record<string, string> = { L: 'Ladies (L)', A: 'Senior (A)', R: 'Regular (R)', S: 'Stiff (S)', X: 'X-Stiff (X)', various: 'Flex varies' };
const HAND_LABEL: Record<string, string> = { rh: 'Right-handed', lh: 'Left-handed', both: 'Right or left' };

function outLink(url: string, label: string, cls = 'cl-out'): string {
  let href = url;
  try { href = sanitizeOutboundUrl(url); } catch { /* keep the plain data URL if the host is unknown */ }
  return '<a class="' + cls + '" href="' + esc(href) + '" target="_blank" rel="noopener noreferrer">' + esc(label) +
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg><span class="cl-sr"> (opens in a new tab)</span></a>';
}
function freshBadge(verifiedAt: string): string {
  const f = freshness(verifiedAt);
  return '<span class="cl-fresh num' + (f.stale ? ' is-stale' : '') + '">' + esc(f.label) + '</span>';
}

/* ------------------------------------------------------------ silhouettes (simple line drawings) */
const SIL: Record<string, string> = {
  driver: '<path d="M40 4 33 50"/><path d="M33 50c-9-3-20 0-25 8-3 5-1 12 6 14 9 3 20 0 24-7 3-5 1-12-5-15z"/><path d="M12 60c6 4 16 5 24 1"/>',
  wood: '<path d="M40 4 33 52"/><path d="M33 52c-7-2-15 0-19 6-3 4-1 10 5 12 8 2 16 0 19-6 2-4 0-9-5-12z"/>',
  hybrid: '<path d="M40 4 33 54"/><path d="M33 54c-6-2-13 1-16 6-2 4 0 9 5 10 7 2 14 0 17-5 2-4 0-8-6-11z"/><path d="M20 64c5 2 11 2 16 0"/>',
  irons: '<path d="M38 4 33 58"/><path d="M33 58 14 62l2 22 24-3-2-21z"/><path d="M19 68l17-2M20 74l17-2M21 80l17-2"/>',
  wedge: '<path d="M38 4 34 56"/><path d="M34 56 17 66l6 20 20-6-3-22z"/><path d="M22 72l15-4M24 78l15-4"/>',
  putter: '<path d="M32 4v58"/><path d="M14 62h36v8H14z"/><path d="M20 70v12h24V70"/><path d="M32 70v12"/>',
  blade: '<path d="M38 4 34 58"/><path d="M34 58 16 62l1 20 22-2-1-20z"/><path d="M20 68l15-2"/>',
  threewood: '<path d="M40 4 33 52"/><path d="M33 52c-6-2-13 0-16 5-2 4-1 9 4 11 7 2 14 0 17-5 2-4 0-8-5-11z"/>',
  lob: '<path d="M38 4 35 54"/><path d="M35 54 20 70l9 17 17-9-5-22z"/>',
};
const SKIP_SIL: Record<string, string> = { 'three-wood': 'threewood', 'long-irons': 'irons', 'lob-wedge': 'lob', 'low-loft-driver': 'driver', blades: 'blade', 'stiff-x': 'irons' };
const slotSil = (slot: string) => (slot === 'hybrid' ? 'hybrid' : slot === 'set' ? 'driver' : slot);
function drawSilhouettes() {
  for (const el of $$<SVGElement>('[data-sil]')) el.innerHTML = SIL[slotSil(el.dataset.sil!)] ?? '';
  for (const el of $$<SVGElement>('[data-skip]')) el.innerHTML = (SIL[SKIP_SIL[el.dataset.skip!]] ?? SIL.irons) + '<path class="cl-cross" d="M8 88 56 10"/>';
}

/* ------------------------------------------------------------ state */
type SpeedId = 'never' | 'u120' | '120' | '150' | 'o170';
type Mode = 'used' | 'new' | 'custom';
const SPEED_CARRY: Record<SpeedId, number | undefined> = { never: undefined, u120: 110, '120': 135, '150': 160, o170: 175 };
const MODE_KEY: Record<Mode, keyof Pick<AllBuilds, 'smartUsed' | 'newBoxed' | 'custom'>> = { used: 'smartUsed', new: 'newBoxed', custom: 'custom' };

interface State {
  heightIn: number; hand: Hand; setType: SetType; speed: SpeedId; tempo: Tempo; glove: GloveSize; joints: boolean;
  budget: number; mode: Mode; custom: Partial<Record<Slot, string | null>>; customOpen: Slot | null; bagSlot: Slot;
  pc: { model: string; age: AgeBucket; grade: Grade; ask: string };
  dealCat: GearCategory | 'all'; dealHand: Hand; dealShown: number;
}
const state: State = {
  heightIn: 70, hand: 'rh', setType: 'mens', speed: 'never', tempo: 'average', glove: 'M', joints: false,
  budget: 500, mode: 'used', custom: {}, customOpen: null, bagSlot: 'hybrid',
  pc: { model: 'drv-cw-rogue-st-max', age: 'mid', grade: 'vg', ask: '' },
  dealCat: 'all', dealHand: 'rh', dealShown: 12,
};

function readHand(): Hand { try { return localStorage.getItem('bt.v3.hand') === 'lh' ? 'lh' : 'rh'; } catch { return 'rh'; } }
function writeHand(h: Hand) { try { localStorage.setItem('bt.v3.hand', h); } catch { /* storage blocked */ } }

function readUrl() {
  const q = new URLSearchParams(location.search);
  const b = Number(q.get('budget'));
  if (q.has('budget') && Number.isFinite(b)) state.budget = Math.min(BUDGET_MAX, Math.max(BUDGET_MIN, Math.round((b - BUDGET_MIN) / BUDGET_STEP) * BUDGET_STEP + BUDGET_MIN));
  const m = (q.get('mode') ?? '').toLowerCase();
  if (['used', 'smart-used', 'smart'].includes(m)) state.mode = 'used';
  else if (['new', 'boxed', 'new-boxed', 'set'].includes(m)) state.mode = 'new';
  else if (m === 'custom') state.mode = 'custom';
  const h = q.get('hand');
  state.hand = h === 'lh' || h === 'rh' ? h : readHand();
}
function writeUrl() {
  const q = new URLSearchParams(location.search);
  q.set('budget', String(state.budget));
  q.set('mode', state.mode);
  history.replaceState(history.state, '', location.pathname + '?' + q.toString() + location.hash);
}

const fitInput = (): FitInput => ({
  heightIn: state.heightIn, hand: state.hand, setType: state.setType, sevenIronCarryYd: SPEED_CARRY[state.speed],
  tempo: state.tempo, gloveSize: state.glove, jointPain: state.joints,
});

/* ------------------------------------------------------------ radio groups (roving tabindex + arrows) */
function setRadio(group: Element, btn: Element) {
  for (const b of $$('[role=radio]', group)) { const on = b === btn; b.setAttribute('aria-checked', String(on)); b.setAttribute('tabindex', on ? '0' : '-1'); }
}
function bindRadio(group: Element, attr: string, cb: (v: string) => void) {
  group.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[role=radio]');
    if (!b || !group.contains(b)) return;
    setRadio(group, b); cb(b.dataset[attr]!);
  });
  group.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    if (!['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(k)) return;
    const radios = $$<HTMLButtonElement>('[role=radio]', group).filter((r) => !r.disabled && !r.hidden);
    const i = radios.indexOf(document.activeElement as HTMLButtonElement);
    if (i < 0) return;
    e.preventDefault();
    const n = k === 'Home' ? 0 : k === 'End' ? radios.length - 1 : (i + (k === 'ArrowRight' || k === 'ArrowDown' ? 1 : -1) + radios.length) % radios.length;
    radios[n].focus(); radios[n].click();
  });
}
function syncRadio(groupSel: string, attr: string, value: string) {
  const g = $(groupSel);
  const b = $$('[role=radio]', g).find((x) => x.dataset[attr] === value);
  if (b) setRadio(g, b);
}

/* ------------------------------------------------------------ wizard render */
function renderWizardControls() {
  syncRadio('#cl-height', 'h', String(state.heightIn));
  syncRadio('#cl-set', 'set', state.setType);
  syncRadio('#cl-speed', 'speed', state.speed);
  syncRadio('#cl-tempo', 'tempo', state.tempo);
  syncRadio('#cl-glove', 'glove', state.glove);
  for (const b of $$<HTMLElement>('#cl-hand button')) b.setAttribute('aria-pressed', String(b.dataset.hand === state.hand));
  $<HTMLInputElement>('#cl-joints').checked = state.joints;
  const bud = $<HTMLInputElement>('#cl-budget');
  bud.value = String(state.budget);
  const pct = ((state.budget - BUDGET_MIN) / (BUDGET_MAX - BUDGET_MIN)) * 100;
  bud.style.setProperty('--p', pct + '%');
  bud.setAttribute('aria-valuetext', money(state.budget));
  $('#cl-budget-val').textContent = money(state.budget);
  $('#cl-height-val').textContent = ft(state.heightIn);
}

function flexRow(f: AllBuilds['fit']): number {
  const c = f.input.sevenIronCarryYd;
  if (f.flexSource === '7-iron-carry' && c) return c < 120 ? 0 : c < 150 ? 1 : 3;
  return { L: 0, A: f.setType === 'mens' ? 1 : 0, R: 2, S: 3, X: 4 }[f.flex];
}

let builds!: AllBuilds;

function renderResult() {
  const f = builds.fit;
  $('#cl-res-hand').textContent = f.hand === 'lh' ? 'Left-handed' : 'Right-handed';
  $('#cl-flex-letter').textContent = f.flex;
  $('#cl-flex-label').textContent = FLEX_LABEL[f.flex];
  $('#cl-shaft').textContent = cap(f.shaft.irons);
  $('.cl-result').setAttribute('data-shaft', f.shaft.irons);
  const gripName = { undersize: 'Undersize', standard: 'Standard', midsize: 'Midsize' }[f.grip.size];
  $('#cl-grip').textContent = gripName;
  $('#cl-grip-style').textContent = cap(f.grip.style.replace('-', '-')) + ' grip suits you';
  $('#cl-grip-val').textContent = '\u2192 ' + gripName + ' grips';
  const L = f.length;
  $('#cl-length').textContent = L.offTheRack ? 'Standard' : (L.adjustIn > 0 ? '+' : '\u2212') + Math.abs(L.adjustIn) + '\u2033';
  $('#cl-loft').textContent = 'Driver loft ' + f.driverLoft;
  $('#cl-copy').textContent = f.copy;
  $('#cl-shaft-reason').textContent = f.shaft.reason;
  $('#cl-len-note').textContent = L.note;
  $('#cl-len-note').classList.toggle('is-flag', !L.offTheRack);
  const hn = $('#cl-height-note');
  hn.textContent = L.offTheRack
    ? 'Standard length fits you (off-the-rack range).'
    : 'Outside the off-the-rack range: ask for ' + (L.adjustIn > 0 ? '+' : '\u2212') + Math.abs(L.adjustIn) + '\u2033 length and a lie-angle check.';
  hn.classList.toggle('is-flag', !L.offTheRack);
  // mark off-the-rack tiles (window shifts for women's / junior sets)
  const shift = state.setType === 'womens' ? -3 : state.setType === 'junior' ? -8 : 0;
  for (const t of $$<HTMLElement>('#cl-height .cl-tile')) {
    const h = Number(t.dataset.h);
    t.classList.toggle('in-rack', h >= 67 + shift && h <= 73 + shift);
  }
  const row = flexRow(f);
  for (const r of $$<HTMLElement>('.cl-ft-row[data-ft]')) r.classList.toggle('is-you', Number(r.dataset.ft) === row);
}

/* ------------------------------------------------------------ bag */
function renderBag() {
  const f = builds.fit;
  const slow = state.setType !== 'mens' || f.flex === 'L' || f.flex === 'A';
  const smart = builds.smartUsed;
  const driverLater = smart.missing.includes('driver');
  for (const b of $$<HTMLElement>('#cl-bag-row .cl-bag-club')) {
    const on = b.dataset.slot === state.bagSlot;
    b.setAttribute('aria-checked', String(on)); b.setAttribute('tabindex', on ? '0' : '-1');
    const later = $<HTMLElement>('[data-later]', b);
    later.hidden = !(b.dataset.slot === 'driver' && driverLater);
  }
  const c = BAG.find((b) => b.slot === state.bagSlot)!;
  const carry = slow ? c.carryWomenSeniors : c.carryMen;
  const pick = (state.mode === 'new' ? null : builds[MODE_KEY[state.mode]].picks.find((p) => p.slot === c.slot)) ?? null;
  const loft = c.slot === 'driver' ? f.driverLoft + ' for you' : c.loft;
  $('#cl-bag-detail').innerHTML =
    '<div class="cl-bag-info">' +
      '<div class="cl-bag-title"><b>' + esc(c.name) + '</b><span class="num">' + esc(loft) + '</span></div>' +
      (c.slot === 'putter'
        ? '<div class="cl-carry"><span class="cl-k">Length</span><b class="num">33\u201335\u2033</b></div>'
        : '<div class="cl-carry"><span class="cl-k">Typical carry' + (slow ? ', slower swings' : '') + '</span><b class="num">' + carry[0] + '\u2013' + carry[1] + ' yd</b></div>') +
      '<p class="cl-why">' + esc(c.why) + '</p>' +
      '<p class="cl-buy"><span class="cl-k">Look for</span> ' + esc(c.buyRule) + '</p>' +
      (pick ? '<p class="cl-bag-pick"><span class="cl-k">In your build</span> ' + esc(pick.name) + ' <b class="num">' + money(pick.priceUSD) + '</b></p>' : '') +
    '</div>';
}

/* ------------------------------------------------------------ builders */
function meter(total: number, budget: number): string {
  const max = Math.max(total, budget) * 1.0 || 1;
  const fill = Math.min(100, (total / max) * 100);
  const mark = Math.min(100, (budget / max) * 100);
  const over = total > budget;
  return '<div class="cl-meter' + (over ? ' is-over' : '') + '" role="img" aria-label="Total ' + money(total) + ' of ' + money(budget) + ' budget">' +
    '<div class="cl-meter-track"><i class="cl-meter-fill" data-w="' + fill.toFixed(1) + '"></i><i class="cl-meter-mark" data-x="' + mark.toFixed(1) + '"></i></div>' +
    '<div class="cl-meter-legend num"><span><b>' + money(total) + '</b> total</span><span>Budget <b>' + money(budget) + '</b></span></div></div>';
}
function applyVars(root: ParentNode) {
  for (const el of $$<HTMLElement>('[data-w]', root)) el.style.setProperty('--w', el.dataset.w + '%');
  for (const el of $$<HTMLElement>('[data-x]', root)) el.style.setProperty('--x', el.dataset.x + '%');
  for (const el of $$<HTMLElement>('[data-l]', root)) el.style.setProperty('--l', el.dataset.l + '%');
  for (const el of $$<HTMLElement>('[data-r]', root)) el.style.setProperty('--r', el.dataset.r + '%');
}

const slotShort = (s: Slot | 'set') => (s === 'set' ? 'Complete set' : SLOT_LABELS[s]);
function specLine(p: BuildPick): string {
  const parts: string[] = [p.condition === 'new' ? 'New' : 'Used'];
  if (p.slot !== 'putter') parts.push(FLEX_SHORT[p.flex]);
  if (p.slot === 'irons' || p.slot === 'set') parts.push(cap(p.shaft) + ' irons');
  else if (p.slot === 'wedge') parts.push(cap(p.shaft) + ' shaft');
  else if (p.slot === 'putter') parts.push('Steel shaft');
  else parts.push('Graphite shaft');
  if (p.slot !== 'putter' && p.slot !== 'set') parts.push(cap(p.grip) + ' grip');
  parts.push(p.hand === 'lh' ? 'Left-handed' : 'Right-handed');
  return parts.join(' · ');
}
function pickCard(p: BuildPick, opts: { swap?: boolean } = {}): string {
  const src = MARKETPLACES[p.deal.source]?.name ?? p.deal.source;
  const g = gearById(p.modelId);
  const dots = g ? '<span class="cl-dots" role="img" aria-label="Forgiveness ' + g.forgiveness + ' of 3">' + [1, 2, 3].map((i) => '<i' + (i <= g.forgiveness ? ' class="on"' : '') + '></i>').join('') + '</span>' : '';
  const set = boxSetById(p.modelId);
  return '<article class="cl-pick" data-slot="' + p.slot + '">' +
    '<div class="cl-pick-sil"><svg class="cl-sil" viewBox="0 0 64 96" aria-hidden="true">' + (SIL[slotSil(p.slot)] ?? '') + '</svg></div>' +
    '<div class="cl-pick-main">' +
      '<div class="cl-pick-top"><span class="cl-k">' + esc(slotShort(p.slot)) + '</span>' + dots + '</div>' +
      '<b class="cl-pick-name">' + esc(p.name) + '</b>' +
      '<span class="cl-pick-spec num">' + esc(specLine(p)) + '</span>' +
      (set ? '<span class="cl-inbox">In the box: ' + esc(set.inBox.join(', ')) + '</span>' : '<span class="cl-pick-why">' + esc(p.why) + '</span>') +
      '<div class="cl-pick-meta">' + freshBadge(p.deal.verifiedAt) + outLink(p.deal.url, src) + '</div>' +
      (p.shop.length ? '<div class="cl-shop"><span class="cl-k">Also shop</span>' + p.shop.filter((l) => l.marketplace !== p.deal.source).slice(0, 3).map((l) => outLink(l.url, l.name, 'cl-out cl-out-sm')).join('') + '</div>' : '') +
    '</div>' +
    '<div class="cl-pick-price"><b class="num">' + money(p.priceUSD) + '</b><span class="num cl-band-mini">Fair ' + money(Math.round(p.band.low)) + '\u2013' + money(Math.round(p.band.high)) + '</span>' +
      (opts.swap ? '<button type="button" class="cl-swap" data-swap="' + p.slot + '">Swap</button>' : '') + '</div>' +
  '</article>';
}
function emptyCard(text: string): string {
  return '<div class="cl-empty"><p>' + esc(text) + '</p></div>';
}

function customSlotRow(slot: Slot): string {
  const f = builds.fit;
  const p = builds.custom.picks.find((x) => x.slot === slot);
  const open = state.customOpen === slot;
  const opts = customOptions(f, slot);
  const head = '<button type="button" class="cl-slot" data-slot-toggle="' + slot + '" aria-expanded="' + open + '" aria-controls="cl-opts-' + slot + '">' +
    '<svg class="cl-sil" viewBox="0 0 64 96" aria-hidden="true">' + (SIL[slotSil(slot)] ?? '') + '</svg>' +
    '<span class="cl-slot-txt"><span class="cl-k">' + esc(SLOT_LABELS[slot]) + '</span><b>' + (p ? esc(p.name) : 'Empty slot') + '</b>' +
    (p ? '<span class="cl-pick-spec num">' + esc(specLine(p)) + '</span>' : '<span class="cl-pick-spec">' + (opts.length ? 'Tap to choose' : 'No verified option for this fit') + '</span>') + '</span>' +
    '<span class="cl-slot-price num">' + (p ? money(p.priceUSD) : '\u2014') + '</span>' +
    '<svg class="cl-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg></button>';
  if (!open) return '<div class="cl-slot-wrap">' + head + '</div>';
  const tiles = opts.map((o) => {
    const on = p?.modelId === o.modelId;
    const src = MARKETPLACES[o.deal.source]?.name ?? o.deal.source;
    return '<button type="button" class="cl-opt-tile" role="radio" aria-checked="' + on + '" data-pick-slot="' + slot + '" data-pick-id="' + esc(o.modelId) + '">' +
      '<span class="cl-cond" data-cond="' + o.condition + '">' + (o.condition === 'new' ? 'New' : 'Used') + '</span>' +
      '<b>' + esc(o.name) + '</b><span class="num cl-opt-price">' + money(o.priceUSD) + '</span><span class="cl-opt-src">' + esc(src) + '</span></button>';
  }).join('');
  const none = '<button type="button" class="cl-opt-tile cl-opt-none" role="radio" aria-checked="' + !p + '" data-pick-slot="' + slot + '" data-pick-id=""><b>Leave empty</b><span class="cl-opt-src">Skip this club for now</span></button>';
  return '<div class="cl-slot-wrap is-open">' + head + '<div class="cl-opts" id="cl-opts-' + slot + '" role="radiogroup" aria-label="Options for ' + esc(SLOT_LABELS[slot]) + '">' + tiles + none + '</div>' +
    (p ? '<div class="cl-slot-links"><span class="cl-k">Verified at</span>' + freshBadge(p.deal.verifiedAt) + outLink(p.deal.url, MARKETPLACES[p.deal.source]?.name ?? p.deal.source) + '</div>' : '') + '</div>';
}

function renderBuilds() {
  const f = builds.fit;
  for (const m of ['used', 'new', 'custom'] as Mode[]) {
    const b = builds[MODE_KEY[m]];
    const tab = $<HTMLElement>('#cl-tab-' + m);
    const on = state.mode === m;
    tab.setAttribute('aria-selected', String(on)); tab.setAttribute('tabindex', on ? '0' : '-1');
    $('#cl-mode-' + m).textContent = b.picks.length ? money(b.total) : '\u2014';
  }
  $('#cl-build-panel').setAttribute('aria-labelledby', 'cl-tab-' + state.mode);
  const handWord = f.hand === 'lh' ? 'left-handed' : 'right-handed';
  $('#cl-builds-sub').textContent = 'Filtered for ' + FLEX_LABEL[f.flex] + ', ' + f.shaft.irons + ' irons, ' + handWord + ', ' + money(state.budget) + '.';
  const panel = $('#cl-build-panel');
  const junior = state.setType === 'junior';
  const juniorMsg = 'No junior clubs have a verified price yet. Look for a junior set sized to height, with graphite shafts.';
  let html = '';
  if (state.mode === 'custom') {
    const b = builds.custom;
    html += '<div class="cl-build-sum"><div><span class="cl-k">Piece by piece</span><p class="cl-build-msg num">' + esc(junior ? juniorMsg : b.message) + '</p></div>' + meter(b.total, b.budget) + '</div>';
    html += '<div class="cl-slots">' + SLOTS.map((s) => customSlotRow(s)).join('') + '</div>';
    html += '<p class="cl-fine num">Every option is pre-set to your fit: ' + esc(FLEX_LABEL[f.flex]) + ', ' + esc(f.shaft.irons) + ' irons, ' + esc(f.grip.size) + ' grips.</p>';
  } else {
    const b = builds[MODE_KEY[state.mode]];
    const title = state.mode === 'used' ? 'Smart Used Build' : 'New Boxed Set';
    html += '<div class="cl-build-sum"><div><span class="cl-k">' + title + '</span><p class="cl-build-msg num">' + esc(junior ? juniorMsg : b.message) + '</p></div>' + meter(b.total, b.budget) + '</div>';
    if (!b.picks.length) html += emptyCard(junior ? juniorMsg : 'Nothing verified matches this fit and budget.');
    else html += '<div class="cl-picks">' + b.picks.map((p) => pickCard(p)).join('') + '</div>';
    if (b.missing.length && b.picks.length && !junior) {
      html += '<div class="cl-missing">' + b.missing.map((s) => '<span class="cl-missing-item">' + esc(SLOT_LABELS[s]) + (s === 'driver' ? ' · buy later' : ' · not in budget yet') + '</span>').join('') + '</div>';
    }
    if (state.mode === 'new' && b.alternatives?.length) {
      html += '<h3 class="cl-h3">Also within budget</h3><div class="cl-picks cl-alts">' + b.alternatives.map((p) => pickCard(p)).join('') + '</div>';
    }
    if (state.mode === 'new' && b.overBudget && b.picks.length) {
      html += '<a class="cl-next" href="?budget=' + state.budget + '&mode=used" data-goto-used>Try the Smart Used build</a>';
    }
    if (state.mode === 'used' && b.missing.includes('driver')) {
      html += '<p class="cl-fine"><b>Driver timing.</b> ' + esc(DRIVER_TIMING) + '</p>';
    }
  }
  panel.innerHTML = html;
  applyVars(panel);
}

/* ------------------------------------------------------------ fair-price checker */
function modelLabel(id: string): string {
  const m = MODEL_PRICES[id];
  return nameFor(id) + (m ? ' · ' + (m.condition === 'new' ? 'new' : 'used') : '');
}
function bandVisual(band: Band, asking: number | null): string {
  const lo = Math.min(band.low * 0.6, asking ?? Infinity) * 0.85;
  const hi = Math.max(band.high * 1.1, asking ?? 0) * 1.12;
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - lo) / (hi - lo)) * 100));
  return '<div class="cl-bandv" role="img" aria-label="Fair range ' + money(band.low) + ' to ' + money(band.high) + (asking ? ', asking ' + money(asking) : '') + '">' +
    '<div class="cl-bandv-track">' +
      '<i class="cl-bandv-steal" data-l="' + pos(band.low * 0.6).toFixed(1) + '" data-r="' + (100 - pos(band.low)).toFixed(1) + '"></i>' +
      '<i class="cl-bandv-fair" data-l="' + pos(band.low).toFixed(1) + '" data-r="' + (100 - pos(band.high)).toFixed(1) + '"></i>' +
      (asking ? '<i class="cl-bandv-mark" data-x="' + pos(asking).toFixed(1) + '"><span class="num">' + money(asking) + '</span></i>' : '') +
    '</div>' +
    '<div class="cl-bandv-lbl num"><span data-x="' + pos(band.low).toFixed(1) + '">' + money(Math.round(band.low)) + '</span><span data-x="' + pos(band.high).toFixed(1) + '">' + money(Math.round(band.high)) + '</span></div>' +
    '<div class="cl-bandv-key"><span><i class="k-steal"></i>Steal</span><span><i class="k-fair"></i>Fair range</span><span><i class="k-high"></i>High / walk away</span></div>' +
  '</div>';
}
function renderChecker() {
  const { model, age, grade } = state.pc;
  const isCat = model.startsWith('cat:');
  const sel = $<HTMLSelectElement>('#cl-pc-model');
  for (const o of $$<HTMLOptionElement>('option', sel)) if (!o.value.startsWith('cat:')) o.textContent = modelLabel(o.value);
  sel.value = model;
  const m = isCat ? null : MODEL_PRICES[model];
  const isNew = !!m && m.condition === 'new';
  // age: only meaningful for "any used X"; a known model has a fixed year
  const ageWrap = $('#cl-pc-age-wrap');
  ageWrap.hidden = !isCat;
  $('#cl-pc-grade-wrap').hidden = isNew;
  let band: Band;
  let basis: string;
  if (isCat) {
    band = categoryBand(model.slice(4) as Exclude<GearCategory, 'set'>, age, grade);
    basis = CAT_LABEL[model.slice(4) as GearCategory] + ', ' + ({ recent: '0\u20133', mid: '4\u20136', old: '7+' }[age]) + ' years old';
  } else {
    band = priceBand(model, grade);
    const yr = m!.year;
    basis = nameFor(model) + ' (' + yr + ', ' + (m!.condition === 'new' ? 'new' : (2026 - yr) + ' yrs old') + ')';
    void ageBucket;
  }
  const ask = Number(state.pc.ask.replace(/[^0-9.]/g, ''));
  const hasAsk = state.pc.ask.trim() !== '' && Number.isFinite(ask) && ask > 0;
  let html = '<div class="cl-bandline num"><span class="cl-k">Fair range</span><b>' + money(band.low) + ' \u2013 ' + money(band.high) + '</b><span>typical ' + money(band.typical) + '</span></div>' +
    '<p class="cl-basis num">' + esc(basis) + (band.estimated ? ' · rough estimate' : '') + '</p>';
  if (!hasAsk) {
    html += '<div class="cl-verdict is-idle"><b>Enter the asking price</b><span>We’ll say Steal, Fair, High or Walk away.</span></div>' + bandVisual(band, null);
  } else {
    const v = isCat ? verdictForBand(ask, band) : verdict(model, ask, grade);
    const c = VERDICT_COPY[v];
    html += '<div class="cl-verdict" data-v="' + v + '"><span class="cl-k">Verdict</span><b>' + esc(c.label) + '</b><span>' + esc(c.tip) + '</span></div>' + bandVisual(band, ask);
  }
  const out = $('#cl-pc-out');
  out.innerHTML = html;
  applyVars(out);
}

/* ------------------------------------------------------------ brand sheet */
const sheet = $<HTMLDialogElement>('#cl-sheet');
let sheetOpener: HTMLElement | null = null;
function dealRow(d: Deal): string {
  const src = MARKETPLACES[d.source]?.name ?? d.source;
  return '<li class="cl-deal-mini"><div><b class="num">' + money(d.priceUSD) + '</b><span>' + esc(src) + ' · ' + (d.condition === 'new' ? 'New' : 'Used') + ' · ' + esc(HAND_LABEL[d.hand]) + '</span></div>' +
    '<div class="cl-deal-mini-r">' + freshBadge(d.verifiedAt) + outLink(d.url, 'View') + '</div></li>';
}
function openSheet(bi: number, ci: number, opener: HTMLElement) {
  const brand = BRAND_SHEETS[bi];
  const chip = brand.chips[ci];
  const det = chipDetail(chip);
  const g = gearById(chip.modelId);
  const mp = MODEL_PRICES[chip.modelId];
  const cond = mp?.condition === 'new' ? 'new' : 'used';
  $('#cl-sheet-brand').textContent = brand.brand;
  $('#cl-sheet-title').textContent = chip.label;
  const fg = det.forgiveness;
  const deals = det.deals.filter((d) => state.hand === 'rh' || d.hand !== 'rh');
  const body =
    '<div class="cl-sheet-hero"><svg class="cl-sil" viewBox="0 0 64 96" aria-hidden="true">' + (SIL[slotSil(g?.slot ?? 'set')] ?? SIL.driver) + '</svg>' +
      '<div><span class="cl-k">' + esc(nameFor(chip.modelId)) + '</span>' +
      (fg ? '<span class="cl-fg">Forgiveness <span class="cl-dots" role="img" aria-label="Forgiveness ' + fg + ' of 3">' + [1, 2, 3].map((i) => '<i' + (i <= fg ? ' class="on"' : '') + '></i>').join('') + '</span></span>' : '') +
      '<span class="cl-sheet-why">' + esc(brand.why) + '</span></div></div>' +
    '<div class="cl-ba">' +
      '<div class="cl-ba-buy"><span class="cl-k">Buy this version</span><b>' + esc(chip.buy) + '</b><span class="num">Years to target: ' + esc(chip.yearsToTarget) + '</span></div>' +
      '<div class="cl-ba-avoid"><span class="cl-k">Avoid</span><b>' + esc(chip.avoid === '\u2014' ? 'Nothing specific' : chip.avoid) + '</b></div>' +
    '</div>' +
    '<div class="cl-sheet-band num"><span class="cl-k">Fair ' + cond + ' price</span><b>' + money(det.band.low) + ' \u2013 ' + money(det.band.high) + '</b><span>typical ' + money(det.band.typical) + '</span>' +
      '<button type="button" class="cl-linkbtn" data-check="' + esc(chip.modelId) + '">Check a price</button></div>' +
    '<h3 class="cl-h3">Verified deals' + (state.hand === 'lh' ? ' (left-handed or either hand)' : '') + '</h3>' +
    (deals.length ? '<ul class="cl-deal-minis">' + deals.map(dealRow).join('') + '</ul>' : '<p class="cl-note">No verified left-handed listing for this model yet. Search the stores for “left handed”.</p>') +
    '<h3 class="cl-h3">Tour / blade traps to avoid</h3><ul class="cl-avoid-list">' + brand.avoidVersions.map((a) => '<li><s>' + esc(a) + '</s></li>').join('') + '</ul>' +
    '<h3 class="cl-h3">Red flags</h3><ul class="cl-avoid-list cl-rf">' + brand.redFlags.map((a) => '<li>' + esc(a) + '</li>').join('') + '</ul>';
  $('#cl-sheet-body').innerHTML = body;
  sheetOpener = opener;
  if (!sheet.open) sheet.showModal();
  $('#cl-sheet-close').focus();
}

/* ------------------------------------------------------------ deals */
function renderDeals() {
  for (const b of $$<HTMLElement>('#cl-deal-cat button')) b.setAttribute('aria-pressed', String(b.dataset.cat === state.dealCat));
  for (const b of $$<HTMLElement>('#cl-deal-hand button')) b.setAttribute('aria-pressed', String(b.dataset.hand === state.dealHand));
  const list = DEALS.filter((d) => (state.dealCat === 'all' || d.category === state.dealCat) && (state.dealHand === 'rh' ? d.hand !== 'lh' : d.hand !== 'rh'))
    .sort((a, b) => a.category.localeCompare(b.category) || a.priceUSD - b.priceUSD);
  const note = $('#cl-deal-note');
  note.hidden = state.dealHand !== 'lh';
  note.textContent = 'Left-handed: showing stores whose verified listing covers both hands. Confirm “left hand” on the store page.';
  const shown = list.slice(0, state.dealShown);
  $('#cl-deal-grid').innerHTML = shown.length ? shown.map((d) => {
    const src = MARKETPLACES[d.source]?.name ?? d.source;
    const stale = freshness(d.verifiedAt).stale;
    const g = gearById(d.model);
    return '<article class="cl-deal' + (stale ? ' is-stale' : '') + '">' +
      '<div class="cl-deal-sil"><svg class="cl-sil" viewBox="0 0 64 96" aria-hidden="true">' + (SIL[slotSil(g?.slot ?? (d.category === 'set' ? 'set' : d.category))] ?? '') + '</svg></div>' +
      '<div class="cl-deal-main"><span class="cl-k">' + esc(CAT_LABEL[d.category]) + '</span><b class="cl-deal-name">' + esc(nameFor(d.model)) + '</b>' +
      '<span class="cl-deal-spec num">' + (d.condition === 'new' ? 'New' : 'Used') + ' · ' + esc(FLEX_SHORT[d.flex]) + ' · ' + esc(HAND_LABEL[d.hand]) + '</span>' +
      '<div class="cl-deal-foot">' + freshBadge(d.verifiedAt) + outLink(d.url, src) + '</div></div>' +
      '<b class="cl-deal-price num">' + money(d.priceUSD) + '</b></article>';
  }).join('') : emptyCard('No verified deals match these filters.');
  const more = $<HTMLButtonElement>('#cl-deal-more');
  more.hidden = list.length <= state.dealShown;
  more.textContent = 'Show more deals (' + (list.length - state.dealShown) + ' left)';
}

/* ------------------------------------------------------------ main render */
function renderAll() {
  builds = buildAll(fitInput(), state.budget, state.custom);
  renderWizardControls();
  renderResult();
  renderBuilds();
  renderBag();
  renderDeals();
  (window as unknown as { __cl: unknown }).__cl = { ready: true, state, fit: builds.fit, builds: { smartUsed: builds.smartUsed.picks.map((p) => p.itemId), newBoxed: builds.newBoxed.picks.map((p) => p.itemId), custom: builds.custom.picks.map((p) => p.itemId) } };
}

/* ------------------------------------------------------------ wiring */
function init() {
  drawSilhouettes();
  readUrl();
  state.dealHand = state.hand;

  bindRadio($('#cl-height'), 'h', (v) => { state.heightIn = Number(v); renderAll(); });
  bindRadio($('#cl-set'), 'set', (v) => { state.setType = v as SetType; renderAll(); });
  bindRadio($('#cl-speed'), 'speed', (v) => { state.speed = v as SpeedId; renderAll(); });
  bindRadio($('#cl-tempo'), 'tempo', (v) => { state.tempo = v as Tempo; renderAll(); });
  bindRadio($('#cl-glove'), 'glove', (v) => { state.glove = v as GloveSize; renderAll(); });
  bindRadio($('#cl-bag-row'), 'slot', (v) => { state.bagSlot = v as Slot; renderBag(); });
  bindRadio($('#cl-pc-age'), 'age', (v) => { state.pc.age = v as AgeBucket; renderChecker(); });
  bindRadio($('#cl-pc-grade'), 'grade', (v) => { state.pc.grade = v as Grade; renderChecker(); });

  const setHand = (h: Hand) => { state.hand = h; state.dealHand = h; writeHand(h); renderAll(); };
  $('#cl-hand').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-hand]'); if (b) setHand(b.dataset.hand as Hand); });
  $('#cl-deal-hand').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-hand]'); if (b) setHand(b.dataset.hand as Hand); });
  $('#cl-joints').addEventListener('change', (e) => { state.joints = (e.target as HTMLInputElement).checked; renderAll(); });
  $('#cl-budget').addEventListener('input', (e) => { state.budget = Number((e.target as HTMLInputElement).value); writeUrl(); renderAll(); });

  // builder tabs
  const modes = $('#cl-modes');
  const setMode = (m: Mode) => { state.mode = m; writeUrl(); renderBuilds(); renderBag(); };
  modes.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[role=tab]'); if (b) setMode(b.dataset.mode as Mode); });
  modes.addEventListener('keydown', (e) => {
    const k = (e as KeyboardEvent).key;
    if (k !== 'ArrowRight' && k !== 'ArrowLeft') return;
    const tabs = $$<HTMLElement>('[role=tab]', modes);
    const i = tabs.indexOf(document.activeElement as HTMLElement);
    if (i < 0) return;
    e.preventDefault();
    const n = (i + (k === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
    setMode(tabs[n].dataset.mode as Mode); tabs[n].focus();
  });

  // custom slot picking + boxed-set fallback link
  $('#cl-build-panel').addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    const goUsed = t.closest<HTMLElement>('[data-goto-used]');
    if (goUsed) { e.preventDefault(); setMode('used'); return; }
    const tog = t.closest<HTMLElement>('[data-slot-toggle]');
    if (tog) { const s = tog.dataset.slotToggle as Slot; state.customOpen = state.customOpen === s ? null : s; renderBuilds(); $<HTMLElement>('[data-slot-toggle="' + s + '"]')?.focus(); return; }
    const pick = t.closest<HTMLElement>('[data-pick-slot]');
    if (pick) {
      const s = pick.dataset.pickSlot as Slot;
      state.custom[s] = pick.dataset.pickId ? pick.dataset.pickId! : null;
      renderAll(); // recompute buildAll() so the running total + every slot reflect the pick
      $<HTMLElement>('[data-pick-slot="' + s + '"][data-pick-id="' + pick.dataset.pickId + '"]')?.focus();
    }
  });

  // checker
  $('#cl-pc-model').addEventListener('change', (e) => { state.pc.model = (e.target as HTMLSelectElement).value; renderChecker(); });
  $('#cl-pc-ask').addEventListener('input', (e) => { state.pc.ask = (e.target as HTMLInputElement).value; renderChecker(); });

  // brand chips + sheet
  $('#cl-brands').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.cl-chip[data-brand]');
    if (b) openSheet(Number(b.dataset.brand), Number(b.dataset.chip), b);
  });
  $('#cl-sheet-close').addEventListener('click', () => sheet.close());
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
  sheet.addEventListener('close', () => { sheetOpener?.focus(); });
  $('#cl-sheet-body').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-check]');
    if (!b) return;
    state.pc.model = b.dataset.check!; state.pc.ask = '';
    sheet.close(); renderChecker();
    $('#cl-price').scrollIntoView({ block: 'start' });
    $<HTMLInputElement>('#cl-pc-ask').focus({ preventScroll: true });
  });

  // deals filters
  $('#cl-deal-cat').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('button[data-cat]'); if (b) { state.dealCat = b.dataset.cat as GearCategory | 'all'; state.dealShown = 12; renderDeals(); } });
  $('#cl-deal-more').addEventListener('click', () => { state.dealShown += 12; renderDeals(); });

  window.addEventListener('storage', (e) => { if (e.key === 'bt.v3.hand') { state.hand = readHand(); state.dealHand = state.hand; renderAll(); } });

  renderAll();
  renderChecker();
  writeUrl();
  document.documentElement.dataset.clubs = 'ready';
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
