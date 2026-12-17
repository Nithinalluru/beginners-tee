#!/usr/bin/env node
/**
 * VIS-3D-10: pre-render stills of the real 3D studio (the only allowed no-WebGL fallback).
 * Serves dist/ under the base path, opens the Swing studio in headless Chrome (SwiftShader WebGL2),
 * and saves public/posters/<club>-<face|setup>-<rh|lh>.jpg. Run after a build, then rebuild.
 *   node scripts/render-posters.mjs   (CHROME=/path/to/chrome to override)
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve('dist'); const BASE = '/beginners-tee'; const PORT = 4377;
const OUT = path.resolve('public/posters'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.xml': 'application/xml' };
const server = http.createServer((q, s) => {
  let u = decodeURIComponent(q.url.split('?')[0]);
  if (!u.startsWith(BASE)) { s.writeHead(404); return s.end(); }
  let f = path.join(ROOT, u.slice(BASE.length) || '/');
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!fs.existsSync(f)) { s.writeHead(404); return s.end(); }
  s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(s);
}).listen(PORT, '127.0.0.1');

const CLUBS = ['driver', 'wood', 'iron7', 'wedge', 'chip', 'putter'];
const browser = await puppeteer.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', headless: 'new', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
await page.setViewport({ width: 1100, height: 900, deviceScaleFactor: 1 });
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('bt.v3.coach', '1'); } catch {} });
let n = 0;
for (const hand of ['rh', 'lh']) for (const view of ['face', 'setup']) for (const club of CLUBS) {
  await page.goto('http://127.0.0.1:' + PORT + BASE + '/?club=' + club + '&view=' + view + '&hand=' + hand, { waitUntil: 'networkidle0' });
  await page.waitForFunction(() => document.getElementById('stage')?.dataset.state === 'ready', { timeout: 60000 });
  await page.addStyleTag({ content: '.hud-top,.hud-bottom,.labels,.leaders,.coach,.inset{visibility:hidden!important}' });
  await page.evaluate(() => { const i = document.getElementById('inset'); if (i) i.hidden = true; (window).__bt?.studio?.render(); });
  await new Promise((r) => setTimeout(r, 1200));
  const el = await page.$('#stage');
  await el.screenshot({ path: path.join(OUT, club + '-' + view + '-' + hand + '.jpg'), type: 'jpeg', quality: 72 });
  n++;
}
await browser.close(); server.close();
console.log('Rendered ' + n + ' posters to public/posters/');
