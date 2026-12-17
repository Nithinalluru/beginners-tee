#!/usr/bin/env node
// Verifies every internal href/src in dist/ resolves to a built file (and #anchors exist on the target page).
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
if (!existsSync(DIST)) { console.error('dist/ not found. Run astro build first.'); process.exit(1); }

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk(DIST);
const htmlFiles = files.filter((f) => f.endsWith('.html'));
const idsCache = new Map();
const idsOf = (file) => {
  if (!idsCache.has(file)) {
    const html = readFileSync(file, 'utf8');
    idsCache.set(file, new Set([...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1])));
  }
  return idsCache.get(file);
};
const BASE = (process.env.BASE_PATH || '/beginners-tee').replace(/\/+$/, '');
const resolve = (path) => {
  let clean = decodeURIComponent(path.split('?')[0]);
  // Strip the deployed base path (e.g. /beginners-tee) before mapping to dist/.
  if (BASE && (clean === BASE || clean.startsWith(BASE + '/'))) clean = clean.slice(BASE.length) || '/';
  const cands = [join(DIST, clean), join(DIST, clean, 'index.html'), join(DIST, clean + '.html')];
  return cands.find((c) => existsSync(c) && statSync(c).isFile());
};

let broken = 0;
let checked = 0;
for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  const pagePath = '/' + file.slice(DIST.length).replace(/index\.html$/, '');
  for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) {
    const url = m[1];
    if (/^(https?:|mailto:|tel:|data:|javascript:)/.test(url) || url.startsWith('//')) continue;
    checked++;
    const [pathPart, hash] = url.split('#');
    let target;
    if (pathPart === '') target = file;
    else if (pathPart.startsWith('/')) target = resolve(pathPart);
    else target = resolve(join(dirname(pagePath), pathPart));
    if (!target) { broken++; console.error('BROKEN  ' + pagePath + ' -> ' + url); continue; }
    if (hash && target.endsWith('.html') && !idsOf(target).has(hash)) { broken++; console.error('ANCHOR  ' + pagePath + ' -> ' + url); }
  }
}
console.log('Link check: ' + htmlFiles.length + ' pages, ' + checked + ' internal links, ' + broken + ' broken.');
process.exit(broken ? 1 : 0);
