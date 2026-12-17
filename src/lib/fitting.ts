/**
 * Fitting wizard + the 3 genuinely distinct builders (spec §7.1, §7.3; Coach Marcus audit §6.2).
 *
 *   fit(input)                -> flex, graphite vs steel, grip size, length/lie, carry bands, copy
 *   buildSmartUsed(fit, $)    -> itemized used picks, each with its own verified price + source
 *   buildNewBoxed(fit, $)     -> one complete boxed set per card, ranked within budget
 *   buildCustom(fit, $, picks)-> user-driven slot picking (new or used), running total; never auto-equal to Smart Used
 *   buildAll(fit, $)          -> all three (what the UI re-renders on every wizard change: CL-FIT-01)
 *
 * Every price comes from src/content/deals.ts (verified) and sits inside the src/content/prices.ts band.
 */
import type { Hand } from '../content/setups.ts';
import { BAG, BOX_SETS, DRIVER_TIMING, GEAR, SLOTS, gearById, type BoxSet, type GearItem, type Slot } from '../content/clubs.ts';
import { bestDeal, dealStatus, type Deal } from '../content/deals.ts';
import { priceBand, type Band } from '../content/prices.ts';
import { shopLinks, type GearCategory, type OutboundLink } from './marketplaces.ts';

/* ------------------------------------------------ inputs ------------------------------------------------ */
export type SetType = 'mens' | 'womens' | 'senior' | 'junior';
export type Tempo = 'quick' | 'average' | 'smooth';
export type GloveSize = 'S' | 'M' | 'ML' | 'L' | 'XL' | 'XXL';
export type FlexCode = 'L' | 'A' | 'R' | 'S' | 'X';
export type GripSize = 'undersize' | 'standard' | 'midsize';
export type ShaftMaterial = 'graphite' | 'steel';

export interface FitInput {
  /** Height in inches (5'10" = 70). */
  heightIn: number;
  hand: Hand;
  setType: SetType;
  /** Driver swing speed (mph) if known. */
  driverSpeedMph?: number;
  /** 7-iron carry (yards) if known; used when no speed is given. */
  sevenIronCarryYd?: number;
  tempo?: Tempo;
  /** Golf glove size (women: S/M/L map to the women's chart). */
  gloveSize: GloveSize;
  /** Joint/elbow/wrist pain: graphite irons. */
  jointPain?: boolean;
}

export const BUDGET_MIN = 200;
export const BUDGET_MAX = 1200;
export const BUDGET_STEP = 50;
export const BUDGET_STEPS: readonly number[] = Array.from({ length: (BUDGET_MAX - BUDGET_MIN) / BUDGET_STEP + 1 }, (_, i) => BUDGET_MIN + i * BUDGET_STEP);

/* ------------------------------------------------ flex ------------------------------------------------- */
export const FLEX_ORDER: readonly FlexCode[] = ['L', 'A', 'R', 'S', 'X'];
export const FLEX_LABEL: Record<FlexCode, string> = { L: 'Ladies (L)', A: 'Senior (A)', R: 'Regular (R)', S: 'Stiff (S)', X: 'Extra Stiff (X)' };
/** Coach Marcus §6.2(3) / spec CL-FIT-01 table (shown verbatim in the UI). */
export const FLEX_TABLE: readonly { speed: string; carry: string; flex: string }[] = [
  { speed: '< 75 mph', carry: '< 120 yd', flex: 'Ladies / Senior (L/A)' },
  { speed: '75–90', carry: '120–150', flex: 'Senior / Regular (A/R)' },
  { speed: '90–100', carry: '—', flex: 'Regular' },
  { speed: '100–110', carry: '150–170', flex: 'Stiff' },
  { speed: '> 110', carry: '—', flex: 'X' },
];
const step = (f: FlexCode, by: number): FlexCode => FLEX_ORDER[Math.max(0, Math.min(FLEX_ORDER.length - 1, FLEX_ORDER.indexOf(f) + by))];
const softFor = (t: SetType): FlexCode => (t === 'womens' ? 'L' : 'A');

export type SpeedSource = 'driver-speed' | '7-iron-carry' | 'assumed';
export interface FlexResult { flex: FlexCode; source: SpeedSource; estMph: number | null; note: string }

/**
 * Speed -> flex. Dual bands (L/A, A/R) resolve by set type and tempo: quick tempo goes one step firmer,
 * smooth tempo stays on the softer side. "Never hit one" assumes Regular for men, Ladies/Senior otherwise.
 */
export function flexFor(input: Pick<FitInput, 'driverSpeedMph' | 'sevenIronCarryYd' | 'tempo' | 'setType'>): FlexResult {
  const tempo = input.tempo ?? 'average';
  const t = input.setType;
  let base: FlexCode;
  let source: SpeedSource;
  let mph: number | null = null;
  if (input.driverSpeedMph && input.driverSpeedMph > 0) {
    source = 'driver-speed';
    const v = input.driverSpeedMph;
    mph = v;
    if (v < 75) base = softFor(t);
    else if (v < 90) base = t === 'mens' ? (tempo === 'smooth' ? 'A' : 'R') : 'A';
    else if (v < 100) base = 'R';
    else if (v <= 110) base = 'S';
    else base = 'X';
  } else if (input.sevenIronCarryYd && input.sevenIronCarryYd > 0) {
    source = '7-iron-carry';
    const c = input.sevenIronCarryYd;
    mph = Math.round(c * 0.6 + 1); // rule of thumb: 130 yd ≈ 79 mph (keeps the old flex-finder calibration)
    if (c < 120) base = softFor(t);
    else if (c < 150) base = t === 'mens' ? 'R' : 'A';
    else base = 'S'; // 150–170 = Stiff; X is never assigned from a carry guess (speed must be proven)
  } else {
    source = 'assumed';
    base = t === 'mens' ? 'R' : softFor(t);
  }
  let flex = base;
  // quick tempo = one step firmer, but X is only ever assigned from a measured > 110 mph (Marcus: "unless speed is proven")
  if (tempo === 'quick' && source !== 'assumed') flex = base === 'X' ? 'X' : step(flex, 1) === 'X' ? 'S' : step(flex, 1);
  if (t === 'junior' && FLEX_ORDER.indexOf(flex) > FLEX_ORDER.indexOf('A')) flex = 'A';
  if (flex === 'X' && source !== 'driver-speed') flex = 'S';
  const note =
    source === 'assumed'
      ? (t === 'mens' ? 'Regular flex fits most beginner men who have never been measured.' : FLEX_LABEL[flex] + ' fits most beginners in this set type.')
      : FLEX_LABEL[flex] + ' matches your ' + (source === 'driver-speed' ? mph + ' mph driver speed' : input.sevenIronCarryYd + '-yard 7-iron') + (tempo === 'quick' ? ' (one step firmer for a quick tempo).' : '.');
  return { flex, source, estMph: mph, note };
}

/* ------------------------------------------- graphite vs steel ----------------------------------------- */
export interface ShaftResult { woods: ShaftMaterial; irons: ShaftMaterial; reason: string; steelVsGraphite: readonly string[] }
export const SHAFT_GUIDE: readonly string[] = [
  'Graphite: lighter, easier to swing fast, softer on joints. Best for seniors, women, juniors and slower swings.',
  'Steel: heavier and more stable, cheaper, lasts forever. Best for faster, stronger swings (Regular-to-Stiff men).',
  'Woods and hybrids are graphite for almost everyone; the real choice is your irons.',
];
export function shaftFor(setType: SetType, flex: FlexCode, jointPain = false, estMph: number | null = null): ShaftResult {
  const slow = flex === 'L' || flex === 'A' || (estMph !== null && estMph < 85);
  let irons: ShaftMaterial = 'steel';
  let reason = 'Steel irons: your speed can handle the weight, and steel gives tighter dispersion for less money.';
  if (setType !== 'mens') { irons = 'graphite'; reason = 'Graphite irons: lighter shafts launch higher and are easier on the body for ' + (setType === 'womens' ? 'women' : setType === 'senior' ? 'seniors' : 'juniors') + '.'; }
  else if (jointPain) { irons = 'graphite'; reason = 'Graphite irons: they damp vibration, which protects sore elbows and wrists.'; }
  else if (slow) { irons = 'graphite'; reason = 'Graphite irons: at your speed the lighter shaft adds height and distance.'; }
  return { woods: 'graphite', irons, reason, steelVsGraphite: SHAFT_GUIDE };
}

/* --------------------------------------------- grip size ----------------------------------------------- */
export interface GripResult { size: GripSize; style: 'interlock' | 'overlap' | 'ten-finger'; note: string }
/** Glove size -> grip size (Undersize / Standard / Midsize), and a nudge on the grip style. */
export function gripFor(glove: GloveSize, setType: SetType, jointPain = false): GripResult {
  let size: GripSize;
  if (setType === 'womens' || setType === 'junior') size = glove === 'S' || glove === 'M' ? 'undersize' : glove === 'XL' || glove === 'XXL' ? 'midsize' : 'standard';
  else size = glove === 'S' ? 'undersize' : glove === 'XL' || glove === 'XXL' ? 'midsize' : 'standard';
  const style: GripResult['style'] = jointPain || setType === 'junior' ? 'ten-finger' : size === 'undersize' || glove === 'M' ? 'interlock' : 'overlap';
  const label = { undersize: 'Undersize (ladies standard)', standard: 'Standard', midsize: 'Midsize' }[size];
  const styleWhy = { interlock: 'Smaller hands: the interlock keeps both hands working as one.', overlap: 'Average-to-large hands: the overlap (Vardon) grip is the easy default.', 'ten-finger': 'Ten-finger (baseball) grip: more control with less squeeze, kind to sore joints.' }[style];
  return { size, style, note: label + ' grips for a ' + glove + ' glove. ' + styleWhy };
}

/* ------------------------------------------- length & lie ---------------------------------------------- */
export const OFF_THE_RACK_IN: readonly [number, number] = [67, 73]; // 5'7"–6'1"
export interface LengthResult { adjustIn: number; lieCheck: boolean; lie: 'standard' | 'upright' | 'flat'; offTheRack: boolean; note: string }
export function lengthFor(heightIn: number, setType: SetType = 'mens'): LengthResult {
  // Women's/junior sets are built ~1" shorter, so shift the off-the-rack window for them.
  const shift = setType === 'womens' ? -3 : setType === 'junior' ? -8 : 0;
  const lo = OFF_THE_RACK_IN[0] + shift;
  const hi = OFF_THE_RACK_IN[1] + shift;
  const ft = (n: number) => Math.floor(n / 12) + "'" + (n % 12) + '"';
  if (heightIn >= lo && heightIn <= hi) return { adjustIn: 0, lieCheck: false, lie: 'standard', offTheRack: true, note: 'Standard length fits you (off-the-rack covers about ' + ft(lo) + '–' + ft(hi) + ').' };
  const tall = heightIn > hi;
  const over = tall ? heightIn - hi : lo - heightIn;
  const adjustIn = (tall ? 1 : -1) * (over > 3 ? 1 : 0.5);
  return {
    adjustIn, lieCheck: true, lie: tall ? 'upright' : 'flat', offTheRack: false,
    note: 'Ask for ' + (adjustIn > 0 ? '+' : '−') + Math.abs(adjustIn) + '" length and a lie-angle check (' + (tall ? 'more upright' : 'flatter') + '). Cheap at 2nd Swing, Golf Galaxy or any fitter.',
  };
}

/* ---------------------------------------------- the wizard --------------------------------------------- */
export interface FitResult {
  input: FitInput;
  hand: Hand;
  setType: SetType;
  flex: FlexCode;
  flexLabel: string;
  flexSource: SpeedSource;
  shaft: ShaftResult;
  grip: GripResult;
  length: LengthResult;
  driverLoft: '10.5°' | '12°';
  carry: Record<Slot, [number, number]>;
  driverTiming: string;
  /** The result-driven summary line (fixes Sam's stale "Regular flex fits most…" copy). */
  copy: string;
  /** Words appended to marketplace searches, e.g. "senior flex graphite left handed". */
  searchSuffix: string;
}
export function fit(input: FitInput): FitResult {
  const fx = flexFor(input);
  const shaft = shaftFor(input.setType, fx.flex, input.jointPain, fx.estMph);
  const grip = gripFor(input.gloveSize, input.setType, input.jointPain);
  const length = lengthFor(input.heightIn, input.setType);
  const slowCarry = input.setType !== 'mens' || fx.flex === 'L' || fx.flex === 'A';
  const carry = Object.fromEntries(BAG.map((b) => [b.slot, slowCarry ? b.carryWomenSeniors : b.carryMen])) as Record<Slot, [number, number]>;
  const driverLoft = slowCarry || (fx.flex === 'R' && (fx.estMph ?? 90) < 90) ? '12°' : '10.5°';
  const flexWord = { L: 'ladies flex', A: 'senior flex', R: 'regular flex', S: 'stiff flex', X: 'x-stiff flex' }[fx.flex];
  const searchSuffix = [input.hand === 'lh' ? 'left handed' : '', flexWord].filter(Boolean).join(' ');
  const copy = fx.note + ' ' + (shaft.irons === 'graphite' ? 'Graphite irons' : 'Steel irons') + ', ' + grip.size + ' grips, ' + (length.offTheRack ? 'standard length' : (length.adjustIn > 0 ? '+' : '−') + Math.abs(length.adjustIn) + '" length') + (input.hand === 'lh' ? ', left-handed.' : '.');
  return { input, hand: input.hand, setType: input.setType, flex: fx.flex, flexLabel: FLEX_LABEL[fx.flex], flexSource: fx.source, shaft, grip, length, driverLoft, carry, driverTiming: DRIVER_TIMING, copy, searchSuffix };
}

/* -------------------------------------------- auto-filtering ------------------------------------------- */
/** A gear item survives the wizard when it exists for the golfer's hand and set type. */
export function gearFits(g: GearItem, f: FitResult): boolean {
  if (f.hand === 'lh' && !g.lh) return false;
  if ((f.setType === 'womens' || f.flex === 'L') && !g.womens) return false;
  if (f.setType === 'junior') return false; // no verified junior single clubs yet: the UI points juniors to junior sets
  return !!bestDeal(g.id);
}
export function setFits(s: BoxSet, f: FitResult): boolean {
  if (f.hand === 'lh' && !s.lh) return false;
  if (f.setType === 'womens' && !s.womens) return false;
  if (f.setType === 'senior' && !s.senior && f.shaft.irons === 'graphite' && s.ironShaft === 'steel') return false;
  if (f.setType === 'junior') return false;
  return !!bestDeal(s.id);
}
/** Slow swings get lighter builds first; ties go to forgiveness then recency. */
function score(g: GearItem, f: FitResult): number {
  const light = (f.flex === 'L' || f.flex === 'A') && g.lightweight ? 2 : 0;
  return g.forgiveness * 10 + light * 5 + (g.condition === 'new' ? 3 : 0) + (g.year - 2015) * 0.5;
}

/* ------------------------------------------------ picks ------------------------------------------------ */
export interface BuildPick {
  slot: Slot | 'set';
  /** Unique item id used by the distinct-builder test: "<modelId>:<used|new>". */
  itemId: string;
  modelId: string;
  name: string;
  condition: 'used' | 'new';
  priceUSD: number;
  band: Band;
  deal: Deal;
  freshness: { stale: boolean; label: string };
  /** Wizard output pre-applied to the pick (CL-FIT-01). */
  flex: FlexCode;
  shaft: ShaftMaterial;
  grip: GripSize;
  hand: Hand;
  shop: OutboundLink[];
  why: string;
}
function pickFromGear(g: GearItem, f: FitResult): BuildPick {
  const deal = bestDeal(g.id)!;
  const shaft = g.slot === 'irons' || g.slot === 'wedge' ? f.shaft.irons : g.slot === 'putter' ? 'steel' : 'graphite';
  const suffix = g.slot === 'putter' ? (f.hand === 'lh' ? 'left handed' : '') : f.searchSuffix + (g.slot === 'irons' ? ' ' + shaft : '');
  return {
    slot: g.slot, itemId: g.id + ':' + g.condition, modelId: g.id, name: g.brand + ' ' + g.model, condition: g.condition,
    priceUSD: deal.priceUSD, band: priceBand(g.id), deal, freshness: dealStatus(deal),
    flex: f.flex, shaft, grip: f.grip.size, hand: f.hand,
    shop: shopLinks((g.query + ' ' + suffix).trim(), g.category, ['2ndswing', 'sidelineswap', 'globalgolf', 'callawaypreowned']).filter((l) => l.marketplace !== 'callawaypreowned' || /callaway|odyssey/i.test(g.brand)),
    why: g.why,
  };
}
function pickFromSet(s: BoxSet, f: FitResult): BuildPick {
  const deal = bestDeal(s.id)!;
  const cat: GearCategory = 'set';
  return {
    slot: 'set', itemId: s.id + ':' + (deal.condition), modelId: s.id, name: s.brand + ' ' + s.name, condition: deal.condition,
    priceUSD: deal.priceUSD, band: priceBand(s.id), deal, freshness: dealStatus(deal),
    flex: f.flex, shaft: s.ironShaft === 'both' ? f.shaft.irons : s.ironShaft, grip: f.grip.size, hand: f.hand,
    shop: shopLinks(s.brand + ' ' + s.name.replace(/\(.*?\)/g, ''), cat, ['2ndswing', 'globalgolf']),
    why: s.note,
  };
}

export type BuilderMode = 'smart-used' | 'new-boxed' | 'custom';
export interface Build {
  mode: BuilderMode;
  budget: number;
  picks: BuildPick[];
  total: number;
  overBudget: boolean;
  /** Slots still empty (e.g. driver later, or irons when the budget is too low). */
  missing: Slot[];
  /** New Boxed only: other sets ranked within budget. */
  alternatives?: BuildPick[];
  message: string;
}
const sum = (p: BuildPick[]) => Math.round(p.reduce((a, b) => a + b.priceUSD, 0) * 100) / 100;
const CORE: readonly Slot[] = ['irons', 'hybrid', 'wedge', 'putter'];
/**
 * Swing-weight match: slow swings (L/A flex) get lightweight builds for clubs they swing hard (driver, hybrid, irons);
 * Stiff/X swings skip the ultralight "Superlite" irons/hybrids. Falls back to every fitting option if none match.
 */
export function weightFits(g: GearItem, f: FitResult): boolean {
  if (g.slot === 'putter' || g.slot === 'wedge') return true;
  if (f.flex === 'L' || f.flex === 'A') return g.lightweight;
  if (f.flex === 'S' || f.flex === 'X') return g.slot === 'driver' || !g.lightweight;
  return true;
}
function candidates(slot: Slot, f: FitResult, used = true): GearItem[] {
  const base = GEAR.filter((g) => g.slot === slot && gearFits(g, f) && (!used || g.condition === 'used'));
  const strict = base.filter((g) => weightFits(g, f));
  return strict.length ? strict : base;
}

/**
 * SMART USED BUILD: cheapest verified used pick per core slot (irons, hybrid, wedge, putter), adds a driver
 * only once the core is covered, then upgrades slot by slot to more forgiving / lighter models while budget allows.
 */
export function buildSmartUsed(f: FitResult, budget: number): Build {
  const chosen = new Map<Slot, GearItem>();
  let left = budget;
  for (const slot of CORE) {
    const c = candidates(slot, f).sort((a, b) => bestDeal(a.id)!.priceUSD - bestDeal(b.id)!.priceUSD)[0];
    if (c && bestDeal(c.id)!.priceUSD <= left) { chosen.set(slot, c); left -= bestDeal(c.id)!.priceUSD; }
  }
  if (CORE.every((s) => chosen.has(s))) {
    const d = candidates('driver', f).sort((a, b) => bestDeal(a.id)!.priceUSD - bestDeal(b.id)!.priceUSD)[0];
    if (d && bestDeal(d.id)!.priceUSD <= left) { chosen.set('driver', d); left -= bestDeal(d.id)!.priceUSD; }
  }
  // upgrade pass: best score gain per dollar, repeat until nothing fits
  for (let guard = 0; guard < 20; guard++) {
    let best: { slot: Slot; g: GearItem; gain: number; cost: number } | null = null;
    for (const [slot, cur] of chosen) {
      for (const g of candidates(slot, f)) {
        const cost = bestDeal(g.id)!.priceUSD - bestDeal(cur.id)!.priceUSD;
        const gain = score(g, f) - score(cur, f);
        if (gain > 0 && cost <= left && (!best || gain / Math.max(cost, 1) > best.gain / Math.max(best.cost, 1))) best = { slot, g, gain, cost };
      }
    }
    if (!best) break;
    chosen.set(best.slot, best.g);
    left -= best.cost;
  }
  const picks = SLOTS.filter((s) => chosen.has(s)).map((s) => pickFromGear(chosen.get(s)!, f));
  const missing = SLOTS.filter((s) => !chosen.has(s));
  const total = sum(picks);
  const coreMissing = missing.filter((s) => s !== 'driver');
  return {
    mode: 'smart-used', budget, picks, total, overBudget: total > budget, missing,
    message: coreMissing.length
      ? 'Not enough for a full used bag yet: start with these, and add ' + coreMissing.join(', ') + ' as budget allows.'
      : missing.includes('driver') ? 'Full playable bag. ' + DRIVER_TIMING : 'Full used bag, every price verified.',
  };
}

/** NEW BOXED SET: one complete set per card. Best (highest tier, then priciest) set that fits the budget leads. */
export function buildNewBoxed(f: FitResult, budget: number): Build {
  const sets = BOX_SETS.filter((s) => setFits(s, f)).map((s) => pickFromSet(s, f));
  const within = sets.filter((p) => p.priceUSD <= budget).sort((a, b) => b.priceUSD - a.priceUSD);
  const lead = within[0] ?? [...sets].sort((a, b) => a.priceUSD - b.priceUSD)[0];
  const picks = lead ? [lead] : [];
  const total = sum(picks);
  return {
    mode: 'new-boxed', budget, picks, total, overBudget: total > budget, missing: [],
    alternatives: within.filter((p) => p !== lead),
    message: !lead ? 'No verified boxed set matches this fit yet.' : within.length ? 'Complete set in one box. Ranked by what your budget gets you.' : 'The cheapest verified set is $' + lead.priceUSD + ': above this budget. A Smart Used build stretches further.',
  };
}

/** Budget share per slot used to pre-fill Custom (the user then changes any slot). */
export const CUSTOM_SHARE: Record<Slot, number> = { irons: 0.42, driver: 0.2, putter: 0.15, hybrid: 0.12, wedge: 0.11 };

/**
 * CUSTOM PIECE-BY-PIECE: the user fills each slot with any new or used option. Without explicit picks it is
 * pre-filled "fit-first" (best-scored option inside each slot's budget share, new options allowed), and it is
 * guaranteed never to equal the Smart Used set.
 * picks: slot -> modelId, or null to leave a slot empty.
 */
export function buildCustom(f: FitResult, budget: number, picks: Partial<Record<Slot, string | null>> = {}): Build {
  const chosen = new Map<Slot, GearItem>();
  for (const slot of SLOTS) {
    if (slot in picks) {
      const id = picks[slot];
      const g = id ? gearById(id) : undefined;
      if (id && (!g || g.slot !== slot)) throw new Error('Not a ' + slot + ': ' + id);
      if (g && gearFits(g, f)) chosen.set(slot, g);
      continue;
    }
    const share = budget * CUSTOM_SHARE[slot];
    const opts = candidates(slot, f, false).sort((a, b) => score(b, f) - score(a, f));
    const g = opts.find((o) => bestDeal(o.id)!.priceUSD <= share) ?? (slot === 'driver' ? undefined : [...opts].sort((a, b) => bestDeal(a.id)!.priceUSD - bestDeal(b.id)!.priceUSD)[0]);
    if (g) chosen.set(slot, g);
  }
  const autoSlots = SLOTS.filter((s) => !(s in picks));
  // keep the auto-filled part inside budget: downgrade the priciest auto slot to its cheapest option, then drop it
  const price = (g: GearItem) => bestDeal(g.id)!.priceUSD;
  const total = () => [...chosen.values()].reduce((a, g) => a + price(g), 0);
  for (let guard = 0; total() > budget && guard < 12; guard++) {
    const auto = autoSlots.filter((s) => chosen.has(s)).sort((a, b) => price(chosen.get(b)!) - price(chosen.get(a)!));
    const s = auto.find((x) => candidates(x, f, false).some((o) => price(o) < price(chosen.get(x)!)));
    if (s) chosen.set(s, candidates(s, f, false).sort((a, b) => price(a) - price(b))[0]);
    else if (auto.length) chosen.delete(auto[auto.length - 1] === 'putter' && chosen.has('driver') ? 'driver' : auto[0]);
    else break;
  }
  // never auto-equal to Smart Used (CL-BUILD-01): swap one auto slot to another fitting option
  const smart = new Set(buildSmartUsed(f, budget).picks.map((p) => p.itemId));
  const ids = () => new Set([...chosen.values()].map((g) => g.id + ':' + g.condition));
  const same = () => { const a = ids(); return a.size === smart.size && [...a].every((x) => smart.has(x)); };
  if (same()) {
    for (const s of (['wedge', 'putter', 'hybrid', 'irons', 'driver'] as Slot[]).filter((x) => autoSlots.includes(x) && chosen.has(x))) {
      const cur = chosen.get(s)!;
      const room = budget - total() + price(cur);
      const alt = candidates(s, f, false).filter((o) => o.id !== cur.id && price(o) <= room).sort((a, b) => score(b, f) - score(a, f))[0];
      if (alt) { chosen.set(s, alt); break; }
    }
    if (same()) {
      const s = autoSlots.find((x) => chosen.has(x));
      if (s) chosen.delete(s);
    }
  }
  const out = SLOTS.filter((s) => chosen.has(s)).map((s) => pickFromGear(chosen.get(s)!, f));
  const t = sum(out);
  return {
    mode: 'custom', budget, picks: out, total: t, overBudget: t > budget, missing: SLOTS.filter((s) => !chosen.has(s)),
    message: t > budget ? 'Over budget by $' + Math.round(t - budget) + '. Swap a slot to a used option.' : '$' + Math.round(budget - t) + ' left. Tap any slot to swap new / used.',
  };
}

/** Options a Custom slot can be switched to under the current fit (new and used). */
export function customOptions(f: FitResult, slot: Slot): BuildPick[] {
  return candidates(slot, f, false).map((g) => pickFromGear(g, f)).sort((a, b) => a.priceUSD - b.priceUSD);
}

export interface AllBuilds { fit: FitResult; smartUsed: Build; newBoxed: Build; custom: Build }
/** Re-run on every wizard change: all three builders re-filter instantly (CL-FIT-01). */
export function buildAll(input: FitInput, budget: number, customPicks: Partial<Record<Slot, string | null>> = {}): AllBuilds {
  const f = fit(input);
  return { fit: f, smartUsed: buildSmartUsed(f, budget), newBoxed: buildNewBoxed(f, budget), custom: buildCustom(f, budget, customPicks) };
}
export const itemIds = (b: Build) => b.picks.map((p) => p.itemId).sort();
