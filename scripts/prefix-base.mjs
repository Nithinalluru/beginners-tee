#!/usr/bin/env node
// Post-build: prefix any remaining root-relative href/src in dist HTML (e.g. Markdown links)
// with the deployed base path, so nothing 404s under /beginners-tee/ on GitHub Pages.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const DIST = new URL('../dist/', import.meta.url).pathname;
const BASE = (process.env.BASE_PATH || '/beginners-tee').replace(/\/+$/, '');
if (!BASE) process.exit(0);
const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
let changed = 0;
for (const file of walk(DIST).filter((f) => f.endsWith('.html'))) {
  const html = readFileSync(file, 'utf8');
  const out = html.replace(/(\s(?:href|src)=")(\/(?!\/)[^"]*)"/g, (m, pre, url) => {
    if (url === BASE || url.startsWith(BASE + '/')) return m;
    changed++;
    return pre + BASE + url + '"';
  });
  if (out !== html) writeFileSync(file, out);
}
console.log('Base prefix: rewrote ' + changed + ' root-relative links to ' + BASE + '/...');
