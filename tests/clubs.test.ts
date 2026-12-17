/**
 * M6 Clubs engine tests (spec CL-BUILD-01, CL-PRICE-01, CL-FIT-01, CL-DEAL-01, CL-LINK-01, CL-BAG-03, CL-BUILD-02; QA Q6/Q8/Q10).
 * Run: node --test tests/clubs.test.ts   (Node 24 strips the TypeScript types natively; no extra deps)
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { MONETIZATION_ENABLED } from '../src/config.ts';
import {
  AFFILIATE_PARAMS, GEAR_CATEGORIES, MARKETPLACES, MARKETPLACE_IDS, assertLinkAllowed, buildCategoryUrl, buildSearchUrl, canLink,
  isAffiliateFree, marketplaceForUrl, sanitizeOutboundUrl, shopLinks, type GearCategory,
} from '../src/lib/marketplaces.ts';
import {
  MODEL_PRICES, STALE_AFTER_DAYS, categoryBand, daysSince, freshness, inBand, isEtIso, isStale, priceBand, verdict, verdictForBand, verifiedLabel,
} from '../src/content/prices.ts';
import { DEALS, bestDeal, dealStatus, dealsForModel, hasVerifiedPrice, verifiedMarketplaces } from '../src/content/deals.ts';
import { BAG, BOX_SETS, BRAND_SHEETS, DRIVER_TIMING, GEAR, SKIP_FOR_NOW, USED_RULE, chipDetail, gearById } from '../src/content/clubs.ts';
import {
  BUDGET_STEPS, FLEX_TABLE, SHAFT_GUIDE, buildAll, buildCustom, buildNewBoxed, buildSmartUsed, customOptions, fit, flexFor, gripFor, itemIds, lengthFor,
  shaftFor, weightFits, type FitInput,
} from '../src/lib/fitting.ts';

const PROFILES: Record<string, FitInput> = {
  menDefault: { heightIn: 70, hand: 'rh', setType: 'mens', gloveSize: 'L' },
  menFastLH: { heightIn: 75, hand: 'lh', setType: 'mens', gloveSize: 'XL', driverSpeedMph: 104, tempo: 'quick' },
  menSlowPain: { heightIn: 68, hand: 'rh', setType: 'mens', gloveSize: 'M', sevenIronCarryYd: 110, jointPain: true },
  women: { heightIn: 64, hand: 'rh', setType: 'womens', gloveSize: 'M' },
  womenLH: { heightIn: 66, hand: 'lh', setType: 'womens', gloveSize: 'S', driverSpeedMph: 70 },
  seniorLH: { heightIn: 69, hand: 'lh', setType: 'senior', gloveSize: 'L', driverSpeedMph: 78, tempo: 'smooth' },
};
const NOW = new Date('2026-12-17T20:00:00-05:00');

describe('CL-BUILD-01: three genuinely distinct builders at every budget step', () => {
  test('budget slider covers $200–$1,200', () => {
    assert.equal(BUDGET_STEPS[0], 200);
    assert.equal(BUDGET_STEPS[BUDGET_STEPS.length - 1], 1200);
  });
  for (const [name, input] of Object.entries(PROFILES)) {
    test('distinct, non-empty item sets for every budget: ' + name, () => {
      for (const budget of BUDGET_STEPS) {
        const a = buildAll(input, budget);
        const su = itemIds(a.smartUsed).join('|');
        const nb = itemIds(a.newBoxed).join('|');
        const cu = itemIds(a.custom).join('|');
        assert.ok(a.smartUsed.picks.length > 0, name + ' $' + budget + ' smart used empty');
        assert.ok(a.newBoxed.picks.length > 0, name + ' $' + budget + ' new boxed empty');
        assert.ok(a.custom.picks.length > 0, name + ' $' + budget + ' custom empty');
        assert.notEqual(su, nb, name + ' $' + budget + ' smart==boxed');
        assert.notEqual(su, cu, name + ' $' + budget + ' smart==custom');
        assert.notEqual(nb, cu, name + ' $' + budget + ' boxed==custom');
        // modes really do different things
        assert.ok(a.smartUsed.picks.every((p) => p.condition === 'used' && p.slot !== 'set'));
        assert.equal(a.newBoxed.picks.length, 1);
        assert.equal(a.newBoxed.picks[0].slot, 'set');
        assert.ok(a.custom.picks.every((p) => p.slot !== 'set'));
        // auto-built bags stay inside budget (New Boxed may show its cheapest set flagged overBudget)
        assert.ok(a.smartUsed.total <= budget + 0.001, 'smart used over budget');
        assert.ok(a.custom.total <= budget + 0.001, 'custom auto-fill over budget');
        if (a.newBoxed.overBudget) assert.ok(a.newBoxed.alternatives!.length === 0);
      }
    });
  }
  test('Custom honours explicit user picks and reports overBudget', () => {
    const f = fit(PROFILES.menDefault);
    const b = buildCustom(f, 300, { driver: 'drv-ping-g425-max', irons: 'irn-ping-g410', hybrid: null, wedge: null, putter: null });
    assert.deepEqual(b.picks.map((p) => p.modelId), ['drv-ping-g425-max', 'irn-ping-g410']);
    assert.ok(b.overBudget);
    assert.throws(() => buildCustom(f, 600, { wedge: 'put-tm-spider-x' }));
    assert.ok(customOptions(f, 'wedge').some((p) => p.condition === 'new'), 'custom offers new wedges');
  });
  test('Smart Used fills the core bag before a driver and follows the driver-timing rule', () => {
    const f = fit(PROFILES.menDefault);
    const low = buildSmartUsed(f, 450);
    assert.ok(!low.picks.some((p) => p.slot === 'driver'));
    const full = buildSmartUsed(f, 900);
    assert.deepEqual(full.missing, []);
    assert.match(buildSmartUsed(f, 470).message + DRIVER_TIMING, /month 1–2/);
  });
  test('New Boxed ranks sets within budget and leads with the best affordable one', () => {
    const f = fit(PROFILES.menDefault);
    const b = buildNewBoxed(f, 1200);
    for (const alt of b.alternatives!) assert.ok(alt.priceUSD <= b.picks[0].priceUSD);
    assert.ok(b.picks[0].priceUSD <= 1200);
  });
});

describe('CL-PRICE-01: one shared price model feeds builders AND the Fair-Price Checker', () => {
  test('every builder pick at every budget sits inside the checker band (same model, same condition)', () => {
    let checked = 0;
    for (const input of Object.values(PROFILES)) {
      for (const budget of BUDGET_STEPS) {
        const a = buildAll(input, budget);
        for (const p of [...a.smartUsed.picks, ...a.newBoxed.picks, ...a.newBoxed.alternatives!, ...a.custom.picks]) {
          const band = priceBand(p.modelId);
          assert.deepEqual(p.band, band, 'pick band must be the checker band');
          assert.ok(inBand(p.priceUSD, band), p.modelId + ' $' + p.priceUSD + ' outside ' + band.low + '–' + band.high);
          assert.notEqual(verdict(p.modelId, p.priceUSD), 'walk-away');
          assert.equal(p.priceUSD, p.deal.priceUSD, 'builder price must be the verified deal price');
          checked++;
        }
        const total = a.smartUsed.picks.reduce((s, p) => s + p.priceUSD, 0);
        assert.ok(Math.abs(total - a.smartUsed.total) < 0.01);
      }
    }
    assert.ok(checked > 500);
  });
  test('every verified deal price sits inside its model band', () => {
    for (const d of DEALS) assert.ok(inBand(d.priceUSD, priceBand(d.model)), d.id);
  });
  test('bands are ordered and every catalog item has a verified price (no unverified price ships)', () => {
    for (const m of Object.values(MODEL_PRICES)) {
      assert.ok(m.low > 0 && m.low <= m.typical && m.typical <= m.high, m.id);
      assert.ok(m.sources.length >= 1 && m.listings >= 1, m.id);
    }
    for (const g of GEAR) assert.ok(hasVerifiedPrice(g.id), g.id);
    for (const s of BOX_SETS) assert.ok(hasVerifiedPrice(s.id), s.id);
  });
  test('verdict tiles: Steal / Fair / High / Walk away', () => {
    const band = { low: 100, typical: 150, high: 200 };
    assert.equal(verdictForBand(50, band), 'walk-away');
    assert.equal(verdictForBand(90, band), 'steal');
    assert.equal(verdictForBand(150, band), 'fair');
    assert.equal(verdictForBand(195, band), 'high');
    assert.equal(verdictForBand(260, band), 'walk-away');
    assert.throws(() => verdictForBand(0, band));
  });
  test('condition grades scale the band; new gear ignores grade', () => {
    const vg = priceBand('irn-ping-g410', 'vg');
    const fair = priceBand('irn-ping-g410', 'fair');
    const mint = priceBand('irn-ping-g410', 'mint');
    assert.ok(fair.typical < vg.typical && vg.typical < mint.typical);
    assert.deepEqual(priceBand('set-strata-12', 'fair'), priceBand('set-strata-12', 'vg'));
  });
  test('category × age bands are derived from model bands (and flagged when extrapolated)', () => {
    const mid = categoryBand('driver', 'mid');
    const old = categoryBand('driver', 'old');
    assert.ok(mid.low > 0 && mid.low <= mid.typical && mid.typical <= mid.high);
    assert.ok(old.typical > 0);
    const recent = categoryBand('driver', 'recent');
    assert.equal(recent.estimated, true);
    assert.ok(recent.typical > mid.typical);
  });
  test("Sam's contradiction is gone: G400/G410 and M4-era numbers come only from verified listings", () => {
    const f = fit(PROFILES.menDefault);
    for (const b of BUDGET_STEPS) for (const p of buildSmartUsed(f, b).picks) assert.equal(p.priceUSD, bestDeal(p.modelId)!.priceUSD);
  });
});

describe('CL-FIT-01: fitting wizard', () => {
  test('height -> length & lie (off-the-rack 5\'7"–6\'1")', () => {
    assert.deepEqual([lengthFor(67).adjustIn, lengthFor(70).adjustIn, lengthFor(73).adjustIn], [0, 0, 0]);
    const short = lengthFor(65);
    assert.equal(short.adjustIn, -0.5); assert.equal(short.lie, 'flat'); assert.ok(short.lieCheck);
    const tall = lengthFor(75);
    assert.equal(tall.adjustIn, 0.5); assert.equal(tall.lie, 'upright');
    assert.equal(lengthFor(78).adjustIn, 1);
    assert.equal(lengthFor(62).adjustIn, -1);
    assert.equal(lengthFor(64, 'womens').adjustIn, 0, 'women’s sets are already shorter');
    assert.match(tall.note, /½|0\.5|lie/);
  });
  test('speed -> flex follows the Marcus table, tempo nudges one step', () => {
    const f = (mph: number, setType: FitInput['setType'] = 'mens', tempo: FitInput['tempo'] = 'average') => flexFor({ driverSpeedMph: mph, setType, tempo }).flex;
    assert.equal(f(70), 'A'); assert.equal(f(70, 'womens'), 'L');
    assert.equal(f(85), 'R'); assert.equal(f(85, 'mens', 'smooth'), 'A'); assert.equal(f(85, 'senior'), 'A');
    assert.equal(f(95), 'R'); assert.equal(f(95, 'mens', 'quick'), 'S');
    assert.equal(f(105), 'S'); assert.equal(f(115), 'X'); assert.equal(f(105, 'mens', 'quick'), 'S', 'tempo never pushes into X');
    const c = (yd: number, setType: FitInput['setType'] = 'mens') => flexFor({ sevenIronCarryYd: yd, setType }).flex;
    assert.equal(c(110), 'A'); assert.equal(c(135), 'R'); assert.equal(c(135, 'womens'), 'A'); assert.equal(c(160), 'S'); assert.equal(c(185), 'S', 'X never from a carry guess');
    assert.equal(flexFor({ setType: 'mens' }).flex, 'R');
    assert.equal(flexFor({ setType: 'womens' }).flex, 'L');
    assert.equal(flexFor({ setType: 'senior' }).flex, 'A');
    assert.equal(flexFor({ setType: 'junior', driverSpeedMph: 100 }).flex, 'A');
    assert.equal(FLEX_TABLE.length, 5);
  });
  test('explicit graphite vs steel guidance', () => {
    assert.equal(shaftFor('mens', 'R').irons, 'steel');
    assert.equal(shaftFor('mens', 'S').irons, 'steel');
    assert.equal(shaftFor('mens', 'R', true).irons, 'graphite');
    assert.equal(shaftFor('mens', 'A').irons, 'graphite');
    assert.equal(shaftFor('mens', 'R', false, 80).irons, 'graphite');
    for (const t of ['womens', 'senior', 'junior'] as const) assert.equal(shaftFor(t, 'R').irons, 'graphite');
    assert.equal(shaftFor('mens', 'X').woods, 'graphite');
    assert.ok(SHAFT_GUIDE.some((s) => /graphite/i.test(s)) && SHAFT_GUIDE.some((s) => /steel/i.test(s)));
    assert.match(shaftFor('mens', 'S').reason, /steel/i);
    assert.match(shaftFor('senior', 'A').reason, /graphite/i);
  });
  test('glove size -> grip size (Undersize / Standard / Midsize) and grip-style nudge', () => {
    assert.equal(gripFor('S', 'mens').size, 'undersize');
    assert.equal(gripFor('M', 'mens').size, 'standard');
    assert.equal(gripFor('L', 'mens').size, 'standard');
    assert.equal(gripFor('XL', 'mens').size, 'midsize');
    assert.equal(gripFor('XXL', 'mens').size, 'midsize');
    assert.equal(gripFor('M', 'womens').size, 'undersize');
    assert.equal(gripFor('L', 'womens').size, 'standard');
    assert.equal(gripFor('S', 'mens').style, 'interlock');
    assert.equal(gripFor('XL', 'mens').style, 'overlap');
    assert.equal(gripFor('L', 'mens', true).style, 'ten-finger');
  });
  test('wizard result drives the copy, carry bands and driver loft (no stale "Regular flex" copy)', () => {
    const w = fit(PROFILES.women);
    assert.equal(w.flex, 'L');
    assert.doesNotMatch(w.copy, /Regular flex fits most/);
    assert.match(w.copy, /Ladies/);
    assert.deepEqual(w.carry.driver, [110, 160]);
    assert.equal(w.driverLoft, '12°');
    const m = fit(PROFILES.menDefault);
    assert.match(m.copy, /Regular flex fits most/);
    assert.deepEqual(m.carry.driver, [150, 200]);
    const lh = fit(PROFILES.menFastLH);
    assert.equal(lh.flex, 'S');
    assert.match(lh.copy, /left-handed/);
    assert.equal(lh.length.adjustIn, 0.5);
  });
  test('handedness auto-filters every builder (LH never sees RH-only sets) and links search LH', () => {
    const lhOnly = new Set(BOX_SETS.filter((s) => !s.lh).map((s) => s.id));
    for (const name of ['menFastLH', 'womenLH', 'seniorLH']) {
      for (const budget of BUDGET_STEPS) {
        const a = buildAll(PROFILES[name], budget);
        for (const p of [...a.newBoxed.picks, ...a.newBoxed.alternatives!]) assert.ok(!lhOnly.has(p.modelId), name + ' got RH-only ' + p.modelId);
        for (const p of [...a.smartUsed.picks, ...a.custom.picks]) {
          assert.equal(p.hand, 'lh');
          if (p.slot !== 'set') assert.ok(p.shop.filter((l) => l.kind === 'search').every((l) => /left/i.test(decodeURIComponent(l.url))), p.modelId);
        }
      }
    }
  });
  test("women's / senior options filter sets and pre-apply flex + graphite to every pick", () => {
    for (const budget of BUDGET_STEPS) {
      const w = buildAll(PROFILES.women, budget);
      for (const p of [...w.newBoxed.picks, ...w.newBoxed.alternatives!]) assert.ok(BOX_SETS.find((s) => s.id === p.modelId)!.womens);
      for (const p of [...w.smartUsed.picks, ...w.custom.picks]) {
        assert.equal(p.flex, 'L');
        if (p.slot === 'irons') assert.equal(p.shaft, 'graphite');
        const g = gearById(p.modelId)!;
        assert.ok(g.womens);
        if (p.slot === 'driver' || p.slot === 'hybrid' || p.slot === 'irons') assert.ok(g.lightweight, 'slow swing gets a lightweight ' + p.slot);
      }
      const s = buildAll(PROFILES.seniorLH, budget);
      for (const p of [...s.smartUsed.picks, ...s.custom.picks]) { assert.equal(p.flex, 'A'); if (p.slot === 'irons') assert.equal(p.shaft, 'graphite'); }
    }
  });
  test('changing the wizard visibly re-filters picks (fast LH man vs woman)', () => {
    let differs = 0;
    for (const budget of BUDGET_STEPS) {
      const a = buildAll(PROFILES.menFastLH, budget);
      const b = buildAll(PROFILES.women, budget);
      if (itemIds(a.smartUsed).join() !== itemIds(b.smartUsed).join()) differs++;
      for (const p of a.smartUsed.picks) if (p.slot === 'irons' || p.slot === 'hybrid') assert.ok(weightFits(gearById(p.modelId)!, a.fit));
    }
    assert.ok(differs > BUDGET_STEPS.length / 2, 'fit should change most budgets');
  });
});

describe('CL-DEAL-01: verifiedAt (ET offset) and the >14-day auto-stale flag', () => {
  test('every deal and price model is stamped ISO-8601 with an ET offset', () => {
    for (const d of DEALS) assert.ok(isEtIso(d.verifiedAt), d.id + ' ' + d.verifiedAt);
    for (const m of Object.values(MODEL_PRICES)) assert.ok(isEtIso(m.verifiedAt), m.id);
    assert.ok(isEtIso('2026-12-17T14:30:00-05:00'));
    assert.ok(isEtIso('2026-07-04T09:00:00-04:00'));
    assert.ok(!isEtIso('2026-12-17T19:30:00Z'));
    assert.ok(!isEtIso('2026-12-17'));
    assert.ok(!isEtIso('2026-12-17T14:30:00+01:00'));
  });
  test('stale after 14 days, fresh before; invalid stamps count as stale', () => {
    const v = '2026-12-17T14:39:00-05:00';
    assert.equal(STALE_AFTER_DAYS, 14);
    assert.equal(isStale(v, new Date('2026-12-20T12:00:00-05:00')), false);
    assert.equal(isStale(v, new Date('2026-12-31T14:39:00-05:00')), false, 'exactly 14 days is still fresh');
    assert.equal(isStale(v, new Date('2026-12-31T14:40:00-05:00')), true);
    assert.equal(isStale(v, new Date('2027-01-15T00:00:00-05:00')), true);
    assert.equal(isStale('yesterday'), true);
    assert.ok(Math.abs(daysSince(v, new Date('2026-12-18T14:39:00-05:00')) - 1) < 1e-9);
  });
  test('UI labels: "Verified Dec 17, 2026" vs "Price may have changed"', () => {
    assert.equal(verifiedLabel('2026-12-17T14:39:00-05:00'), 'Verified Dec 17, 2026');
    assert.equal(verifiedLabel('2026-12-17T23:30:00-05:00'), 'Verified Dec 17, 2026', 'labels use ET, not UTC');
    assert.deepEqual(freshness('2026-12-17T14:39:00-05:00', NOW), { stale: false, label: 'Verified Dec 17, 2026' });
    assert.deepEqual(freshness('2026-11-01T10:00:00-04:00', NOW), { stale: true, label: 'Price may have changed' });
    const d = DEALS[0];
    assert.equal(dealStatus(d, NOW).stale, false);
    assert.equal(dealStatus(d, new Date('2027-02-01T00:00:00-05:00')).stale, true);
  });
  test('deal schema is complete', () => {
    for (const d of DEALS) {
      for (const k of ['id', 'model', 'category', 'condition', 'flex', 'hand', 'priceUSD', 'source', 'url', 'verifiedAt', 'verifiedBy', 'note', 'evidence'] as const) assert.ok(d[k] !== undefined && d[k] !== '', d.id + ' missing ' + k);
      assert.ok(d.priceUSD > 0);
      assert.match(d.evidence, /^beginners-tee-qa\/deals\/.+\.png$/);
    }
    assert.equal(new Set(DEALS.map((d) => d.id)).size, DEALS.length, 'deal ids unique');
  });
});

describe('CL-DEAL-02 coverage: real verified prices from 4+ marketplaces', () => {
  test('at least 4 distinct marketplaces carry verified deals', () => {
    assert.ok(verifiedMarketplaces().length >= 4, verifiedMarketplaces().join());
    const usedMarkets = new Set(DEALS.filter((d) => d.condition === 'used').map((d) => d.source));
    assert.ok(usedMarkets.size >= 4);
  });
  test('every Smart Used model, every boxed set, 3+ putters and 3+ wedges have a verified price', () => {
    for (const g of GEAR.filter((x) => x.condition === 'used')) assert.ok(dealsForModel(g.id).length >= 1, g.id);
    for (const s of BOX_SETS) assert.ok(dealsForModel(s.id).length >= 1, s.id);
    const putters = new Set(DEALS.filter((d) => d.category === 'putter').map((d) => d.model));
    const wedges = new Set(DEALS.filter((d) => d.category === 'wedge').map((d) => d.model));
    assert.ok(putters.size >= 3, 'putters ' + putters.size);
    assert.ok(wedges.size >= 3, 'wedges ' + wedges.size);
  });
});

describe('CL-LINK-01 / CL-DEAL-03: marketplace URL builders', () => {
  test('MONETIZATION_ENABLED is false', () => assert.equal(MONETIZATION_ENABLED, false));
  test('search builders return valid, encoded, affiliate-free https URLs', () => {
    const q = 'Ping G425 Max driver & "senior"';
    for (const id of MARKETPLACE_IDS) {
      for (const cat of GEAR_CATEGORIES) {
        if (!canLink(id, cat)) { assert.throws(() => buildSearchUrl(id, q, cat)); continue; }
        const url = buildSearchUrl(id, q, cat);
        if (url === null) continue;
        const u = new URL(url);
        assert.equal(u.protocol, 'https:');
        assert.equal(u.hostname, MARKETPLACES[id].host);
        assert.ok(isAffiliateFree(url), url);
        assert.ok([...u.searchParams.values()].some((v) => v.toLowerCase().includes('g425')), 'query kept: ' + url);
      }
    }
  });
  test('known-broken patterns are fixed: GlobalGolf uses ?term=, Callaway Pre-Owned uses category pages, Costco has no search', () => {
    const gg = buildSearchUrl('globalgolf', 'ping g410 driver', 'driver')!;
    assert.equal(new URL(gg).searchParams.get('term'), 'ping g410 driver');
    assert.ok(!new URL(gg).searchParams.has('q'));
    assert.equal(buildSearchUrl('callawaypreowned', 'rogue st max', 'driver'), null);
    assert.equal(buildCategoryUrl('callawaypreowned', 'driver'), 'https://www.callawaygolfpreowned.com/drivers');
    assert.equal(buildCategoryUrl('callawaypreowned', 'putter'), 'https://www.callawaygolfpreowned.com/putters');
    assert.equal(buildSearchUrl('costco', 'callaway edge', 'set'), null);
    assert.equal(buildSearchUrl('2ndswing', 'ping g410 driver', 'driver'), 'https://www.2ndswing.com/catalogsearch/result/?q=ping+g410+driver');
    assert.equal(buildSearchUrl('sidelineswap', 'ping g410 driver', 'driver'), 'https://sidelineswap.com/search?q=ping%20g410%20driver');
    assert.throws(() => buildSearchUrl('2ndswing', '   ', 'driver'));
  });
  test('Costco is never linked for wedges, putters or single clubs', () => {
    for (const cat of ['wedge', 'putter', 'driver', 'hybrid', 'irons'] as GearCategory[]) {
      assert.equal(canLink('costco', cat), false);
      assert.throws(() => buildSearchUrl('costco', 'x', cat));
      assert.equal(buildCategoryUrl('costco', cat), null);
      assert.ok(!shopLinks('callaway mack daddy', cat).some((l) => l.marketplace === 'costco'));
    }
    assert.equal(canLink('costco', 'set'), true);
    for (const d of DEALS) if (d.source === 'costco') assert.equal(d.category, 'set');
    assert.ok(!DEALS.some((d) => (d.category === 'wedge' || d.category === 'putter') && /costco/i.test(d.url)));
    assert.throws(() => assertLinkAllowed('https://www.costco.com/p/-/some-wedge/123', 'wedge'));
  });
  test('affiliate / tracking params are detected and stripped', () => {
    assert.ok(AFFILIATE_PARAMS.includes('tag'));
    assert.equal(isAffiliateFree('https://www.2ndswing.com/x?q=ping'), true);
    for (const p of ['tag=abc-20', 'utm_source=x', 'mkcid=1', 'srsltid=zz', 'irclickid=1', 'ref=me', 'gclid=1']) assert.equal(isAffiliateFree('https://www.2ndswing.com/x?q=a&' + p), false, p);
    const clean = sanitizeOutboundUrl('https://www.ebay.com.invalid/x'.replace('www.ebay.com.invalid', 'sidelineswap.com') + '?q=odyssey&utm_source=g&srsltid=1&tag=x');
    assert.equal(clean, 'https://sidelineswap.com/x?q=odyssey');
    assert.throws(() => sanitizeOutboundUrl('http://sidelineswap.com/search?q=a'));
    assert.throws(() => sanitizeOutboundUrl('https://evil.example.com/?q=a'));
  });
  test('every deal URL is plain, https, on its own marketplace host, and allowed for its category', () => {
    for (const d of DEALS) {
      assert.ok(isAffiliateFree(d.url), d.url);
      assert.equal(marketplaceForUrl(d.url), d.source, d.url);
      assert.doesNotThrow(() => assertLinkAllowed(d.url, d.category));
    }
  });
  test('builder pick links are valid and plain', () => {
    const a = buildAll(PROFILES.menDefault, 900);
    for (const p of [...a.smartUsed.picks, ...a.newBoxed.picks, ...a.custom.picks]) {
      assert.ok(p.shop.length >= 1, p.modelId);
      for (const l of p.shop) { assert.ok(isAffiliateFree(l.url)); assert.doesNotThrow(() => new URL(l.url)); }
    }
  });
});

describe("CL-BAG-03 / CL-BUILD-02: Coach Marcus's Skip-for-now card and brand/model sheets", () => {
  test('Skip for now lists exactly Marcus §6.2(1)', () => {
    const text = SKIP_FOR_NOW.map((s) => s.item + ' ' + s.instead).join(' | ');
    for (const re of [/3-wood/i, /3, 4 and 5 irons/i, /60° lob wedge/i, /under 10\.5°/i, /blades|muscle/i, /stiff or x flex/i, /5-wood or 4-hybrid/i, /56°/]) assert.match(text, re);
    assert.equal(SKIP_FOR_NOW.length, 6);
  });
  test('nothing on the Skip list is sold by the builders', () => {
    for (const g of GEAR) {
      assert.doesNotMatch(g.model, /3-wood|3 wood|lob|60°|\b[345]-iron|blade|muscle|\bMB\b/i, g.id);
    }
    for (const w of GEAR.filter((g) => g.slot === 'wedge')) assert.doesNotMatch(w.model, /58|60/);
  });
  test('bag: realistic carry bands, 56° with 10–14° bounce, single driver-timing copy', () => {
    const drv = BAG.find((b) => b.slot === 'driver')!;
    assert.deepEqual(drv.carryMen, [150, 200]);
    assert.deepEqual(drv.carryWomenSeniors, [110, 160]);
    assert.match(BAG.find((b) => b.slot === 'wedge')!.loft, /10–14° bounce/);
    assert.match(DRIVER_TIMING, /after consistent 7-iron and hybrid contact \(typically month 1–2\)/);
    assert.match(USED_RULE, /Max \/ SGI \/ HD \/ D/);
  });
  test('brand sheets: forgiving versions to buy vs Tour/blade versions to avoid, and no dead chips', () => {
    assert.ok(BRAND_SHEETS.length >= 6);
    for (const s of BRAND_SHEETS) {
      assert.ok(s.avoidVersions.length >= 1, s.brand);
      assert.ok(s.chips.length >= 2, s.brand);
      for (const c of s.chips) {
        assert.ok(MODEL_PRICES[c.modelId], 'dead chip ' + c.label);
        const d = chipDetail(c);
        assert.ok(d.deals.length >= 1, 'chip without live deal ' + c.label);
        assert.ok(d.band.low > 0);
        assert.ok(c.buy.length > 0 && c.avoid.length > 0);
      }
    }
    const avoid = BRAND_SHEETS.flatMap((s) => s.avoidVersions).join(' ');
    for (const re of [/LST|LS\b/, /blade/i, /Triple Diamond|◆◆◆/, /MB/]) assert.match(avoid, re);
    for (const g of GEAR.filter((x) => x.slot === 'driver' || x.slot === 'irons')) assert.match(g.version + ' ' + g.model, /Max|Plus|SGI|HD|G410|F-Max|Superlite/, g.id);
    for (const g of GEAR) assert.ok(g.forgiveness >= 2, g.id + ' not forgiving enough');
  });
});
