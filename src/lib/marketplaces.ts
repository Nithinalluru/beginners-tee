/**
 * Link engine (spec §7.6, CL-LINK-01/02, CL-DEAL-03 / NN-8).
 *
 * Every outbound marketplace URL in Beginner's Tee is built here, so the rules live in one place:
 *  - MONETIZATION_ENABLED = false (Capital One outside-work constraint): zero affiliate tags, referral ids,
 *    click ids or utm_* params. {@link sanitizeOutboundUrl} strips them and {@link isAffiliateFree} proves it.
 *  - Costco is ONLY for complete boxed sets. It is never linked for wedges, putters or single clubs.
 *  - Search patterns were re-verified in headless Chrome on Dec 17, 2026 (ET):
 *      2nd Swing   /catalogsearch/result/?q=   works (200, real results)
 *      SidelineSwap /search?q=                 works (200, real results)
 *      GlobalGolf  /search/?q=   BROKEN: renders a generic "top clubs" page (query dropped)
 *                  /search/?term=  FIXED: the site's own search form submits ?term=
 *      Callaway Pre-Owned /search?q= and /search?searchQuery= BROKEN (404). Category URLs (/drivers,
 *                  /iron-sets, ...) and product URLs (/drivers/drivers-2022-rogue-st-max.html) work.
 *      Costco      /s?keyword=   hangs / renders no products in automation; product pages answer 429 to bots.
 *                  We link only the verified Callaway Edge product page (manual browser verification).
 *      eBay        search answers 403 to headless Chrome, so it is not linked until it can be verified.
 */
import { MONETIZATION_ENABLED } from '../config.ts';

export type GearCategory = 'driver' | 'hybrid' | 'irons' | 'wedge' | 'putter' | 'set';
export const GEAR_CATEGORIES: readonly GearCategory[] = ['driver', 'hybrid', 'irons', 'wedge', 'putter', 'set'];

export type MarketplaceId =
  | '2ndswing'
  | 'sidelineswap'
  | 'globalgolf'
  | 'callawaypreowned'
  | 'costco'
  | 'callawaygolf'
  | 'touredge'
  | 'tgw'
  | 'pgatoursuperstore'
  | 'wilson';

export interface Marketplace {
  id: MarketplaceId;
  name: string;
  /** One-line plain-English reason to shop here. */
  note: string;
  host: string;
  kind: 'used' | 'new' | 'both';
  /** Categories this marketplace may be linked for. Costco = ['set'] only. */
  categories: readonly GearCategory[];
  /** Keyword search URL pattern, or null when the site's search is broken/unverifiable. */
  search: ((query: string) => string) | null;
  /** Verified category landing pages (used when search is broken, e.g. Callaway Pre-Owned). */
  categoryUrls?: Partial<Record<GearCategory, string>>;
}

const plus = (q: string) => encodeURIComponent(q.trim().replace(/\s+/g, ' ')).replace(/%20/g, '+');
const pct = (q: string) => encodeURIComponent(q.trim().replace(/\s+/g, ' '));

export const MARKETPLACES: Record<MarketplaceId, Marketplace> = {
  '2ndswing': {
    id: '2ndswing', name: '2nd Swing', note: 'Graded used condition, huge inventory, real fitters', host: 'www.2ndswing.com', kind: 'both',
    categories: ['driver', 'hybrid', 'irons', 'wedge', 'putter', 'set'],
    search: (q) => 'https://www.2ndswing.com/catalogsearch/result/?q=' + plus(q),
  },
  sidelineswap: {
    id: 'sidelineswap', name: 'SidelineSwap', note: 'Player-to-player prices, often the lowest', host: 'sidelineswap.com', kind: 'both',
    categories: ['driver', 'hybrid', 'irons', 'wedge', 'putter', 'set'],
    search: (q) => 'https://sidelineswap.com/search?q=' + pct(q),
  },
  globalgolf: {
    id: 'globalgolf', name: 'GlobalGolf', note: 'U-Play-It trial; new and used side by side', host: 'www.globalgolf.com', kind: 'both',
    categories: ['driver', 'hybrid', 'irons', 'wedge', 'putter', 'set'],
    // FIX (CL-LINK-02): '?q=' is silently dropped; the site's own search form submits '?term='.
    search: (q) => 'https://www.globalgolf.com/search/?term=' + plus(q),
  },
  callawaypreowned: {
    id: 'callawaypreowned', name: 'Callaway Pre-Owned', note: 'Certified Callaway/Odyssey, 90-day buy-back', host: 'www.callawaygolfpreowned.com', kind: 'used',
    categories: ['driver', 'hybrid', 'irons', 'wedge', 'putter', 'set'],
    // FIX (CL-LINK-02): keyword search 404s. Link category pages or verified product pages instead.
    search: null,
    categoryUrls: {
      driver: 'https://www.callawaygolfpreowned.com/drivers',
      hybrid: 'https://www.callawaygolfpreowned.com/hybrids',
      irons: 'https://www.callawaygolfpreowned.com/iron-sets',
      wedge: 'https://www.callawaygolfpreowned.com/wedges',
      putter: 'https://www.callawaygolfpreowned.com/putters',
      set: 'https://www.callawaygolfpreowned.com/complete-sets',
    },
  },
  costco: {
    id: 'costco', name: 'Costco', note: 'Callaway Edge benchmark set (members)', host: 'www.costco.com', kind: 'new',
    // CL-LINK-01: complete boxed sets ONLY. Never wedges, putters or single clubs.
    categories: ['set'],
    // FIX (CL-LINK-02): keyword search hangs. Only verified product pages are linked (see deals.ts).
    search: null,
  },
  callawaygolf: {
    id: 'callawaygolf', name: 'Callaway Golf', note: 'Official Strata / Edge sets', host: 'www.callawaygolf.com', kind: 'new',
    categories: ['set'], search: null,
  },
  touredge: {
    id: 'touredge', name: 'Tour Edge', note: 'Lifetime-warranty complete sets', host: 'www.touredge.com', kind: 'new',
    categories: ['set'], search: null,
    categoryUrls: { set: 'https://www.touredge.com/collections/complete-sets' },
  },
  tgw: {
    id: 'tgw', name: 'TGW (The Golf Warehouse)', note: 'New complete sets, frequent sales', host: 'www.tgw.com', kind: 'new',
    categories: ['set'], search: null,
  },
  pgatoursuperstore: {
    id: 'pgatoursuperstore', name: 'PGA TOUR Superstore', note: 'Try sets in store, price match', host: 'www.pgatoursuperstore.com', kind: 'new',
    categories: ['set'], search: null,
  },
  wilson: {
    id: 'wilson', name: 'Wilson', note: 'Official Profile sets', host: 'www.wilson.com', kind: 'new',
    categories: ['set'], search: null,
  },
};

export const MARKETPLACE_IDS = Object.keys(MARKETPLACES) as MarketplaceId[];

/** Query params that would make a link "monetized" or tracked. Forbidden while MONETIZATION_ENABLED is false. */
export const AFFILIATE_PARAMS: readonly string[] = [
  'tag', 'aff', 'affid', 'aff_id', 'affiliate', 'affiliate_id', 'ref', 'referrer', 'referral', 'rfsn', 'irclickid', 'clickid',
  'campid', 'customid', 'mkcid', 'mkevt', 'mkrid', 'siteid', 'toolid', 'cjevent', 'cjdata', 'ranmid', 'raneaid', 'ransiteid',
  'subid', 'sscid', 'gclid', 'fbclid', 'msclkid', 'srsltid', 'avad', 'irgwc', 'clickref', 'partner', 'pid', '_gsid',
];
const isTrackingParam = (k: string) => {
  const key = k.toLowerCase();
  return AFFILIATE_PARAMS.includes(key) || key.startsWith('utm_');
};

/** True when the URL is https and carries no affiliate / referral / tracking parameter. */
export function isAffiliateFree(url: string): boolean {
  let u: URL;
  try { u = new URL(url); } catch { return false; }
  for (const k of u.searchParams.keys()) if (isTrackingParam(k)) return false;
  return !/[?&](tag|ref|aff(id)?)=/i.test(u.hash);
}

/**
 * Returns a plain outbound URL. While MONETIZATION_ENABLED is false every tracking/affiliate param is stripped.
 * Throws on non-https or unknown hosts so a typo can never ship.
 */
export function sanitizeOutboundUrl(url: string): string {
  const u = new URL(url);
  if (u.protocol !== 'https:') throw new Error('Outbound links must be https: ' + url);
  const known = MARKETPLACE_IDS.some((id) => MARKETPLACES[id].host === u.hostname);
  if (!known) throw new Error('Unknown marketplace host: ' + u.hostname);
  if (!MONETIZATION_ENABLED) {
    for (const k of [...u.searchParams.keys()]) if (isTrackingParam(k)) u.searchParams.delete(k);
  }
  return u.toString();
}

/** Category applicability (CL-LINK-01). Costco is allowed for complete sets only. */
export function canLink(marketplace: MarketplaceId, category: GearCategory): boolean {
  if (marketplace === 'costco' && category !== 'set') return false;
  return MARKETPLACES[marketplace].categories.includes(category);
}

export function marketplaceForUrl(url: string): MarketplaceId | null {
  try {
    const host = new URL(url).hostname;
    return MARKETPLACE_IDS.find((id) => MARKETPLACES[id].host === host) ?? null;
  } catch {
    return null;
  }
}

/** Throws if a URL would break a link rule (Costco on a wedge/putter, tracking params, unknown host). */
export function assertLinkAllowed(url: string, category: GearCategory): void {
  const id = marketplaceForUrl(url);
  if (!id) throw new Error('Unknown marketplace for ' + url);
  if (!canLink(id, category)) throw new Error(MARKETPLACES[id].name + ' may not be linked for ' + category);
  if (!MONETIZATION_ENABLED && !isAffiliateFree(url)) throw new Error('Affiliate/tracking param in ' + url);
}

/**
 * Tested keyword-search URL builder. Returns null when the marketplace has no working search
 * (Callaway Pre-Owned, Costco, brand stores) and throws when the category is not allowed (Costco + wedge).
 */
export function buildSearchUrl(marketplace: MarketplaceId, query: string, category: GearCategory): string | null {
  if (!canLink(marketplace, category)) throw new Error(MARKETPLACES[marketplace].name + ' may not be linked for ' + category);
  const q = query.trim();
  if (!q) throw new Error('Empty search query');
  const s = MARKETPLACES[marketplace].search;
  return s ? sanitizeOutboundUrl(s(q)) : null;
}

/** Verified category landing page for marketplaces whose search is broken (null when none). */
export function buildCategoryUrl(marketplace: MarketplaceId, category: GearCategory): string | null {
  if (!canLink(marketplace, category)) return null;
  const url = MARKETPLACES[marketplace].categoryUrls?.[category];
  return url ? sanitizeOutboundUrl(url) : null;
}

export interface OutboundLink { marketplace: MarketplaceId; name: string; note: string; url: string; kind: 'search' | 'category'; }

/**
 * "Shop this model" links for a model sheet / pick card. Uses search where it works and the verified
 * category page otherwise. Costco never appears for wedges, putters or single clubs.
 */
export function shopLinks(query: string, category: GearCategory, only?: readonly MarketplaceId[]): OutboundLink[] {
  const ids = (only ?? MARKETPLACE_IDS).filter((id) => canLink(id, category));
  const out: OutboundLink[] = [];
  for (const id of ids) {
    const m = MARKETPLACES[id];
    const s = buildSearchUrl(id, query, category);
    if (s) { out.push({ marketplace: id, name: m.name, note: m.note, url: s, kind: 'search' }); continue; }
    const c = buildCategoryUrl(id, category);
    if (c) out.push({ marketplace: id, name: m.name, note: m.note, url: c, kind: 'category' });
  }
  return out;
}
