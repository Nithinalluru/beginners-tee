/**
 * ONE shared price model (spec CL-PRICE-01). Every price the Clubs tab shows comes from here:
 *  - the 3 builders (src/lib/fitting.ts) list a model at its verified deal price (src/content/deals.ts),
 *  - the Fair-Price Checker uses {@link priceBand} / {@link verdict} on the SAME bands,
 * so a builder can never list a price outside the checker's band for the same model/condition (tests/clubs.test.ts).
 *
 * Bands were built from real listings read in headless Chrome (2nd Swing, SidelineSwap, GlobalGolf,
 * Callaway Pre-Owned, brand stores) and a real-browser check of Costco on Thu Dec 17, 2026 (ET).
 * low = lowest qualifying listing, typical = median, high = highest qualifying listing.
 * Used listings were filtered to RH, non-"head only", non-"poor", non-junior, full iron sets only.
 * Evidence: /workspace/beginners-tee-qa/deals/<modelId>__<marketplace>.png and tools/verified-final.json.
 */
import type { GearCategory, MarketplaceId } from '../lib/marketplaces.ts';

/** Prices older than this grey out with "Price may have changed" (CL-DEAL-01). */
export const STALE_AFTER_DAYS = 14;
/** ISO-8601 with an explicit America/New_York offset, e.g. 2026-12-17T14:39:00-05:00. */
export const ET_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?-0[45]:00$/;
/** When the current price set was verified (latest run). */
export const PRICES_VERIFIED_AT = '2026-12-17T14:47:00-05:00';

export type Condition = 'used' | 'new';
export interface ModelPrice {
  id: string;
  category: GearCategory;
  condition: Condition;
  /** Model year (drives the age bucket in the checker). */
  year: number;
  low: number;
  typical: number;
  high: number;
  /** Number of qualifying listings the band was built from. */
  listings: number;
  sources: MarketplaceId[];
  verifiedAt: string;
}

export const MODEL_PRICES: Record<string, ModelPrice> = {
  "drv-ping-g400-max": { id: "drv-ping-g400-max", category: 'driver', condition: 'used', year: 2018, low: 299, typical: 379.99, high: 417.99, listings: 13, sources: ['sidelineswap', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "drv-ping-g410-plus": { id: "drv-ping-g410-plus", category: 'driver', condition: 'used', year: 2019, low: 193, typical: 280, high: 359.99, listings: 17, sources: ['sidelineswap', 'globalgolf', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "drv-ping-g425-max": { id: "drv-ping-g425-max", category: 'driver', condition: 'used', year: 2021, low: 260, typical: 329.99, high: 356, listings: 22, sources: ['globalgolf', 'sidelineswap', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "drv-tm-sim2-max": { id: "drv-tm-sim2-max", category: 'driver', condition: 'used', year: 2021, low: 263.99, typical: 345, high: 474, listings: 22, sources: ['sidelineswap', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "drv-cw-mavrik-max": { id: "drv-cw-mavrik-max", category: 'driver', condition: 'used', year: 2020, low: 150, typical: 183.99, high: 252.99, listings: 22, sources: ['globalgolf', 'sidelineswap', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "drv-cw-rogue-st-max": { id: "drv-cw-rogue-st-max", category: 'driver', condition: 'used', year: 2022, low: 144.94, typical: 242, high: 332.99, listings: 26, sources: ['sidelineswap', '2ndswing', 'globalgolf', 'callawaypreowned'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "drv-cobra-ltdx-max": { id: "drv-cobra-ltdx-max", category: 'driver', condition: 'used', year: 2022, low: 200, typical: 299.99, high: 479.99, listings: 11, sources: ['sidelineswap', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "hyb-ping-g410": { id: "hyb-ping-g410", category: 'hybrid', condition: 'used', year: 2019, low: 70, typical: 144, high: 213, listings: 24, sources: ['sidelineswap', '2ndswing', 'globalgolf'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "hyb-cw-rogue-st-max": { id: "hyb-cw-rogue-st-max", category: 'hybrid', condition: 'used', year: 2022, low: 57.35, typical: 133.47, high: 160.99, listings: 23, sources: ['sidelineswap', '2ndswing', 'globalgolf', 'callawaypreowned'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "hyb-tm-sim2-max-rescue": { id: "hyb-tm-sim2-max-rescue", category: 'hybrid', condition: 'used', year: 2021, low: 96.99, typical: 150, high: 219.99, listings: 23, sources: ['2ndswing', 'sidelineswap'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "hyb-cobra-f-max": { id: "hyb-cobra-f-max", category: 'hybrid', condition: 'used', year: 2019, low: 41.99, typical: 60, high: 120, listings: 20, sources: ['2ndswing', 'sidelineswap'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "irn-ping-g410": { id: "irn-ping-g410", category: 'irons', condition: 'used', year: 2019, low: 547.99, typical: 662, high: 912.99, listings: 16, sources: ['2ndswing', 'sidelineswap', 'globalgolf'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "irn-cw-mavrik-max": { id: "irn-cw-mavrik-max", category: 'irons', condition: 'used', year: 2020, low: 300, typical: 559.99, high: 649.99, listings: 14, sources: ['sidelineswap', '2ndswing', 'callawaypreowned'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "irn-cw-rogue-st-max": { id: "irn-cw-rogue-st-max", category: 'irons', condition: 'used', year: 2022, low: 375, typical: 620.99, high: 870.99, listings: 15, sources: ['sidelineswap', '2ndswing', 'callawaypreowned'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "irn-tm-sim2-max": { id: "irn-tm-sim2-max", category: 'irons', condition: 'used', year: 2021, low: 425, typical: 625.99, high: 750.99, listings: 17, sources: ['sidelineswap', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "irn-cobra-f-max": { id: "irn-cobra-f-max", category: 'irons', condition: 'used', year: 2019, low: 270, typical: 380, high: 514.99, listings: 9, sources: ['2ndswing', 'sidelineswap', 'globalgolf'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "wdg-cleveland-cbx2": { id: "wdg-cleveland-cbx2", category: 'wedge', condition: 'used', year: 2019, low: 55, typical: 109.99, high: 131.99, listings: 25, sources: ['sidelineswap', '2ndswing', 'globalgolf'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "wdg-cleveland-smart-sole": { id: "wdg-cleveland-smart-sole", category: 'wedge', condition: 'used', year: 2019, low: 30.99, typical: 54.99, high: 72, listings: 20, sources: ['sidelineswap', 'globalgolf', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "wdg-callaway-cb": { id: "wdg-callaway-cb", category: 'wedge', condition: 'used', year: 2023, low: 63, typical: 100, high: 126.99, listings: 23, sources: ['sidelineswap', 'globalgolf', '2ndswing', 'callawaypreowned'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "put-odyssey-white-hot-og-7": { id: "put-odyssey-white-hot-og-7", category: 'putter', condition: 'used', year: 2021, low: 114, typical: 181.5, high: 263.99, listings: 24, sources: ['sidelineswap', '2ndswing', 'globalgolf'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "put-odyssey-stroke-lab-7": { id: "put-odyssey-stroke-lab-7", category: 'putter', condition: 'used', year: 2019, low: 100, typical: 169.99, high: 290, listings: 24, sources: ['sidelineswap', '2ndswing', 'globalgolf'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "put-tm-spider-x": { id: "put-tm-spider-x", category: 'putter', condition: 'used', year: 2020, low: 195, typical: 261, high: 404, listings: 10, sources: ['sidelineswap', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "set-strata-12": { id: "set-strata-12", category: 'set', condition: 'new', year: 2023, low: 399.99, typical: 499.99, high: 499.99, listings: 3, sources: ['2ndswing', 'globalgolf'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "set-strata-ultimate": { id: "set-strata-ultimate", category: 'set', condition: 'new', year: 2019, low: 699.99, typical: 699.99, high: 699.99, listings: 2, sources: ['globalgolf', 'callawaygolf'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "set-wilson-profile": { id: "set-wilson-profile", category: 'set', condition: 'new', year: 2025, low: 549.98, typical: 549.99, high: 549.99, listings: 4, sources: ['globalgolf', 'pgatoursuperstore', 'wilson'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "set-tour-edge-te200": { id: "set-tour-edge-te200", category: 'set', condition: 'new', year: 2024, low: 599.99, typical: 599.99, high: 599.99, listings: 1, sources: ['touredge'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "set-cobra-fly-xl": { id: "set-cobra-fly-xl", category: 'set', condition: 'new', year: 2024, low: 799.99, typical: 999, high: 1249.99, listings: 12, sources: ['globalgolf', '2ndswing'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "set-tm-rbz-speedlite": { id: "set-tm-rbz-speedlite", category: 'set', condition: 'new', year: 2025, low: 1299.99, typical: 1400, high: 1500, listings: 2, sources: ['tgw', 'sidelineswap'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "wdg-cleveland-smart-sole-ff-new": { id: "wdg-cleveland-smart-sole-ff-new", category: 'wedge', condition: 'new', year: 2023, low: 139.99, typical: 144.99, high: 149.99, listings: 2, sources: ['2ndswing', 'globalgolf'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "wdg-callaway-cb12-new": { id: "wdg-callaway-cb12-new", category: 'wedge', condition: 'new', year: 2025, low: 179.99, typical: 179.99, high: 179.99, listings: 4, sources: ['2ndswing'], verifiedAt: '2026-12-17T14:47:00-05:00' },
  "set-callaway-edge-cpo": { id: "set-callaway-edge-cpo", category: 'set', condition: 'used', year: 2024, low: 535.49, typical: 535.49, high: 535.49, listings: 1, sources: ['callawaypreowned'], verifiedAt: '2026-12-17T14:39:00-05:00' },
  "set-callaway-edge": { id: "set-callaway-edge", category: 'set', condition: 'new', year: 2024, low: 549.99, typical: 589.99, high: 629.99, listings: 2, sources: ['costco'], verifiedAt: '2026-12-17T14:32:00-05:00' },
};

export const MODEL_IDS = Object.keys(MODEL_PRICES);

/* ----------------------------------------------------------------------------------------------
 * Fair-Price Checker condition grades (keeps the 4 grades of the old tool). The verified bands describe
 * the typical used listing (2nd Swing "Average/Above average", SidelineSwap "Used"), i.e. "Very good".
 * -------------------------------------------------------------------------------------------- */
export type Grade = 'mint' | 'vg' | 'good' | 'fair';
export const GRADES: readonly { id: Grade; label: string; mult: number }[] = [
  { id: 'mint', label: 'Mint / like new', mult: 1.15 },
  { id: 'vg', label: 'Very good', mult: 1.0 },
  { id: 'good', label: 'Good (light wear)', mult: 0.88 },
  { id: 'fair', label: 'Fair (heavy wear)', mult: 0.7 },
];
const gradeMult = (g: Grade) => GRADES.find((x) => x.id === g)?.mult ?? 1;
const r2 = (n: number) => Math.round(n * 100) / 100;

export interface Band { low: number; typical: number; high: number; estimated?: boolean }

/** Price band for a model × condition grade (age is fixed by the model year). New gear ignores grade. */
export function priceBand(modelId: string, grade: Grade = 'vg'): Band {
  const m = MODEL_PRICES[modelId];
  if (!m) throw new Error('Unknown model ' + modelId);
  const k = m.condition === 'new' ? 1 : gradeMult(grade);
  return { low: r2(m.low * k), typical: r2(m.typical * k), high: r2(m.high * k) };
}

export type AgeBucket = 'recent' | 'mid' | 'old';
export const AGE_BUCKETS: readonly { id: AgeBucket; label: string; maxAge: number }[] = [
  { id: 'recent', label: '0–3 years old', maxAge: 3 },
  { id: 'mid', label: '4–6 years old (the sweet spot)', maxAge: 6 },
  { id: 'old', label: '7+ years old', maxAge: Infinity },
];
export const CURRENT_YEAR = 2026;
export function ageBucket(year: number, now = CURRENT_YEAR): AgeBucket {
  const age = now - year;
  return age <= 3 ? 'recent' : age <= 6 ? 'mid' : 'old';
}
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const i = Math.floor(s.length / 2); return s.length % 2 ? s[i] : (s[i - 1] + s[i]) / 2; };

/**
 * Generic band for "I don't know the exact model": category × age × grade, DERIVED from the verified
 * model bands above (never typed by hand, so it can't drift). Empty buckets are extrapolated from the
 * nearest bucket and flagged estimated=true so the UI can say "rough estimate".
 */
export function categoryBand(category: Exclude<GearCategory, 'set'>, age: AgeBucket, grade: Grade = 'vg'): Band {
  const used = Object.values(MODEL_PRICES).filter((m) => m.category === category && m.condition === 'used');
  const pick = (b: AgeBucket) => used.filter((m) => ageBucket(m.year) === b);
  let rows = pick(age);
  let factor = 1;
  let estimated = false;
  if (!rows.length) {
    estimated = true;
    const order: AgeBucket[] = age === 'recent' ? ['mid', 'old'] : age === 'old' ? ['mid', 'recent'] : ['old', 'recent'];
    const from = order.find((b) => pick(b).length) ?? 'mid';
    rows = pick(from);
    factor = age === 'recent' ? (from === 'mid' ? 1.3 : 1.6) : age === 'old' ? (from === 'mid' ? 0.75 : 0.6) : (from === 'old' ? 1.25 : 0.8);
  }
  const k = factor * gradeMult(grade);
  return {
    low: r2(Math.min(...rows.map((m) => m.low)) * k),
    typical: r2(median(rows.map((m) => m.typical)) * k),
    high: r2(Math.max(...rows.map((m) => m.high)) * k),
    ...(estimated ? { estimated } : {}),
  };
}

export type Verdict = 'steal' | 'fair' | 'high' | 'walk-away';
export const VERDICT_COPY: Record<Verdict, { label: string; tip: string }> = {
  steal: { label: 'Steal', tip: 'Below every verified listing. Run the 6-point inspection before you pay.' },
  fair: { label: 'Fair', tip: 'Right where real listings sit. Good buy if it passes inspection.' },
  high: { label: 'High', tip: 'Top of the market. Offer 10–15% less or keep looking.' },
  'walk-away': { label: 'Walk away', tip: 'Way outside real prices: overpriced, or so cheap it may be fake or damaged.' },
};

/** Fair-Price Checker verdict for an asking price against a band. */
export function verdictForBand(asking: number, band: Band): Verdict {
  if (!(asking > 0)) throw new Error('Asking price must be positive');
  if (asking < band.low * 0.6) return 'walk-away';
  if (asking < band.low) return 'steal';
  if (asking <= (band.typical + band.high) / 2) return 'fair';
  if (asking <= band.high * 1.1) return 'high';
  return 'walk-away';
}
export function verdict(modelId: string, asking: number, grade: Grade = 'vg'): Verdict {
  return verdictForBand(asking, priceBand(modelId, grade));
}
export function inBand(price: number, band: Band): boolean {
  return price >= band.low - 0.005 && price <= band.high + 0.005;
}

/* ---------------------------------------------- freshness ------------------------------------- */
export function isEtIso(s: string): boolean {
  return ET_ISO_RE.test(s) && !Number.isNaN(Date.parse(s));
}
export function daysSince(verifiedAt: string, now: Date = new Date()): number {
  return (now.getTime() - Date.parse(verifiedAt)) / 86_400_000;
}
/** Auto-stale flag: true once a price is more than 14 days old (or the stamp is invalid). */
export function isStale(verifiedAt: string, now: Date = new Date()): boolean {
  if (!isEtIso(verifiedAt)) return true;
  return daysSince(verifiedAt, now) > STALE_AFTER_DAYS;
}
/** "Verified Dec 17, 2026" in America/New_York. */
export function verifiedLabel(verifiedAt: string): string {
  const d = new Date(verifiedAt);
  return 'Verified ' + d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
}
export function freshness(verifiedAt: string, now: Date = new Date()): { stale: boolean; label: string } {
  const stale = isStale(verifiedAt, now);
  return { stale, label: stale ? 'Price may have changed' : verifiedLabel(verifiedAt) };
}
