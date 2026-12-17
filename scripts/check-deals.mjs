#!/usr/bin/env node
/**
 * check-deals.mjs (spec CL-LINK-03, QA gate Q8): opens EVERY outbound URL in src/content/deals.ts and the
 * marketplace data (src/lib/marketplaces.ts) in headless Chrome and FAILS on:
 *   - HTTP error / 404 / "Page not found" pages
 *   - empty or "no results" pages (no prices on the page)
 *   - search pages whose search box / results heading lost the query (empty search box)
 *   - DOMContentLoaded slower than 10 s
 * plus static rules: zero affiliate/tracking params while MONETIZATION_ENABLED=false, Costco never on
 * wedges/putters/single clubs, every deal price inside its shared price band, verifiedAt in ET ISO format.
 * Bot-checkpointed pages (403/429/captcha) count as "manual verify required": they pass ONLY when the deal is
 * flagged manualVerify and its screenshot evidence exists.
 *
 * Usage: node scripts/check-deals.mjs [--out path/report.json] [--shots dir] [--static-only] [--concurrency 4]
 * Uses the puppeteer-core + system Chrome already on the box (CHROME_PATH overrides). No package.json changes.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const OUT = resolve(opt('--out', '/workspace/beginners-tee-qa/deals/qa-report.json'));
const SHOTS = opt('--shots', null);
const STATIC_ONLY = args.includes('--static-only');
const CONCURRENCY = Number(opt('--concurrency', 4));
const LOAD_LIMIT_MS = 10_000;

// Node >= 22.18 / 23.6 strips TypeScript types natively, so the TS data modules are imported directly.
const { DEALS } = await import(resolve(ROOT, 'src/content/deals.ts'));
const { MODEL_PRICES, isEtIso, isStale, priceBand } = await import(resolve(ROOT, 'src/content/prices.ts'));
const M = await import(resolve(ROOT, 'src/lib/marketplaces.ts'));
const { MONETIZATION_ENABLED } = await import(resolve(ROOT, 'src/config.ts'));

const failures = [];
const warnings = [];
const fail = (msg) => failures.push(msg);

/* ------------------------------------------ static checks ------------------------------------------ */
if (MONETIZATION_ENABLED !== false) fail('MONETIZATION_ENABLED must be false (Capital One outside-work constraint)');
for (const d of DEALS) {
  const where = d.id + ' (' + d.url + ')';
  if (!M.isAffiliateFree(d.url)) fail('affiliate/tracking param: ' + where);
  if (M.marketplaceForUrl(d.url) !== d.source) fail('url host does not match source ' + d.source + ': ' + where);
  if (d.source === 'costco' && d.category !== 'set') fail('Costco linked for a ' + d.category + ': ' + where);
  if (!M.canLink(d.source, d.category)) fail(d.source + ' not allowed for ' + d.category + ': ' + where);
  if (!MODEL_PRICES[d.model]) fail('deal without a price model: ' + where);
  else {
    const b = priceBand(d.model);
    if (d.priceUSD < b.low - 0.005 || d.priceUSD > b.high + 0.005) fail('deal price $' + d.priceUSD + ' outside band ' + b.low + '–' + b.high + ': ' + d.id);
  }
  if (!isEtIso(d.verifiedAt)) fail('verifiedAt not ISO with ET offset: ' + d.id + ' ' + d.verifiedAt);
  else if (isStale(d.verifiedAt)) warnings.push('STALE (>14 days, UI greys it out): ' + d.id + ' verified ' + d.verifiedAt);
  if (d.manualVerify && !existsSync(resolve('/workspace', d.evidence))) fail('manualVerify deal is missing its screenshot: ' + d.evidence);
}
for (const cat of M.GEAR_CATEGORIES) {
  if (cat !== 'set' && M.canLink('costco', cat)) fail('Costco must not be linkable for ' + cat);
}

/* --------------------------------------- URL list to visit ----------------------------------------- */
/** @type {Map<string, {url:string, kind:'deal'|'category'|'search', query?:string, deals:any[], category:string}>} */
const targets = new Map();
const add = (url, kind, extra) => {
  const t = targets.get(url) ?? { url, kind, deals: [], ...extra };
  if (extra.deal) t.deals.push(extra.deal);
  targets.set(url, t);
};
const queryOf = (url) => { try { const u = new URL(url); return u.searchParams.get('q') ?? u.searchParams.get('term') ?? null; } catch { return null; } };
for (const d of DEALS) add(d.url, queryOf(d.url) ? 'search' : 'deal', { deal: d, category: d.category, query: queryOf(d.url) ?? undefined });
for (const id of M.MARKETPLACE_IDS) {
  for (const cat of M.GEAR_CATEGORIES) {
    const c = M.buildCategoryUrl(id, cat);
    if (c) add(c, 'category', { category: cat });
  }
}
// one live probe of every search builder, so a broken pattern (GlobalGolf ?q=) can never come back silently
for (const id of M.MARKETPLACE_IDS) {
  const url = M.MARKETPLACES[id].search ? M.buildSearchUrl(id, 'cleveland smart sole wedge', 'wedge') : null;
  if (url) add(url, 'search', { category: 'wedge', query: 'cleveland smart sole wedge' });
}
for (const t of targets.values()) if (!M.isAffiliateFree(t.url)) fail('affiliate/tracking param: ' + t.url);

/* ------------------------------------------- browser pass ------------------------------------------ */
const results = [];
if (!STATIC_ONLY) {
  const { default: puppeteer } = await import('puppeteer-core');
  const candidates = [process.env.CHROME_PATH, '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
  const executablePath = candidates.find((p) => existsSync(p));
  if (!executablePath) { console.error('No Chrome found. Set CHROME_PATH.'); process.exit(2); }
  if (SHOTS) mkdirSync(SHOTS, { recursive: true });
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', '--window-size=1366,1000'] });
  const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const NO_RESULTS = /(no results|0 results|returned no results|did not match any|couldn['’]t find|no products (were )?found|nothing matched|we found 0|page not found|404 error)/i;
  const CHECKPOINT = /(access denied|verify you are (a )?human|are you a robot|captcha|pardon our interruption|request blocked|unusual traffic)/i;

  async function visit(t) {
    const page = await browser.newPage();
    await page.setUserAgent(UA);
    await page.setViewport({ width: 1366, height: 1000 });
    const r = { url: t.url, kind: t.kind, category: t.category, deals: t.deals.map((d) => d.id), status: 0, loadMs: 0, prices: 0, verdict: 'pass', reasons: [] };
    const t0 = Date.now();
    try {
      const resp = await page.goto(t.url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
      r.loadMs = Date.now() - t0;
      r.status = resp ? resp.status() : 0;
    } catch (e) {
      r.loadMs = Date.now() - t0;
      r.reasons.push('navigation failed: ' + String(e.message).slice(0, 80));
    }
    await sleep(5000); // let client-rendered results paint
    const info = await page.evaluate((q) => {
      const text = document.body ? document.body.innerText : '';
      const inputs = [...document.querySelectorAll('input[type="search"], input[name="q"], input[name="term"], input[name*="search" i], input[placeholder*="search" i]')]
        .filter((i) => { const b = i.getBoundingClientRect(); return b.width > 0 && b.height > 0; })
        .map((i) => i.value);
      const heading = q ? text.toLowerCase().includes(q.toLowerCase()) : true;
      return { title: document.title, text: text.slice(0, 20000), inputs, heading };
    }, t.query ?? null).catch(() => ({ title: '', text: '', inputs: [], heading: false }));
    r.title = info.title.slice(0, 100);
    r.prices = (info.text.match(/\$\s?\d[\d,]*(\.\d{2})?/g) || []).length;
    // Costco answers automation with 429 or a blank 200 body; a blank body on a manualVerify deal is the same checkpoint.
    const blankGate = info.text.trim().length === 0 && t.deals.some((d) => d.manualVerify);
    const checkpoint = r.status === 403 || r.status === 429 || blankGate || CHECKPOINT.test(info.title + ' ' + info.text.slice(0, 3000));
    if (checkpoint) {
      const manual = t.deals.length > 0 && t.deals.every((d) => d.manualVerify && existsSync(resolve('/workspace', d.evidence)));
      r.verdict = manual ? 'manual-verified' : 'fail';
      r.reasons.push('bot checkpoint (HTTP ' + r.status + '): manual verify required' + (manual ? '; screenshot on file: ' + t.deals.map((d) => d.evidence).join(', ') : ''));
    } else {
      if (r.status >= 400 || r.status === 0) r.reasons.push('HTTP ' + r.status);
      if (/not found|404/i.test(info.title)) r.reasons.push('404 page title: ' + info.title);
      if (NO_RESULTS.test(info.text.slice(0, 6000)) && r.prices < 3) r.reasons.push('no-results page');
      if (r.prices === 0) r.reasons.push('empty page: no prices rendered');
      if (t.kind === 'search') {
        const boxHasQuery = info.inputs.some((v) => v && v.trim().length > 0);
        if (!boxHasQuery && !info.heading) r.reasons.push('empty search box / query dropped');
      }
      if (r.loadMs > LOAD_LIMIT_MS) r.reasons.push('slow: ' + r.loadMs + ' ms > 10 s');
      if (r.reasons.length) r.verdict = 'fail';
    }
    if (SHOTS) {
      const name = t.url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '_').slice(0, 120) + '.png';
      await page.screenshot({ path: resolve(SHOTS, name) }).catch(() => {});
      r.screenshot = resolve(SHOTS, name);
    }
    await page.close();
    if (r.verdict === 'fail') fail('URL check failed: ' + t.url + ' -> ' + r.reasons.join('; '));
    return r;
  }

  const queue = [...targets.values()];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) {
      const t = queue.shift();
      const r = await visit(t);
      results.push(r);
      console.log((r.verdict === 'pass' ? 'PASS ' : r.verdict === 'manual-verified' ? 'MANUAL' : 'FAIL ') + ' ' + String(r.status).padEnd(4) + String(r.loadMs).padStart(6) + 'ms  ' + r.prices.toString().padStart(3) + '$  ' + t.url + (r.reasons.length ? '  <- ' + r.reasons.join('; ') : ''));
    }
  }));
  await browser.close();
}

const summary = {
  ranAt: new Date().toISOString(),
  monetizationEnabled: MONETIZATION_ENABLED,
  deals: DEALS.length,
  marketplacesWithDeals: [...new Set(DEALS.map((d) => d.source))],
  urlsChecked: results.length,
  passed: results.filter((r) => r.verdict === 'pass').length,
  manualVerified: results.filter((r) => r.verdict === 'manual-verified').length,
  failed: results.filter((r) => r.verdict === 'fail').length,
  staticFailures: failures.filter((f) => !f.startsWith('URL check failed')).length,
  warnings,
  failures,
  results: results.sort((a, b) => a.url.localeCompare(b.url)),
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(summary, null, 2));
console.log('\n' + (failures.length ? 'FAILED' : 'OK') + ': ' + summary.deals + ' deals across ' + summary.marketplacesWithDeals.length + ' marketplaces; ' + summary.urlsChecked + ' URLs checked (' + summary.passed + ' pass, ' + summary.manualVerified + ' manual-verified, ' + summary.failed + ' fail); ' + summary.staticFailures + ' static failures; ' + warnings.length + ' warnings. Report: ' + OUT);
for (const f of failures) console.log('  x ' + f);
process.exit(failures.length ? 1 : 0);
