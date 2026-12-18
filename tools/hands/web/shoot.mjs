// Headless-Chrome QA renders of the Grip Studio:  node tools/hands/web/shoot.mjs [filter]
// Needs: npx vite build --config tools/hands/web/vite.qa.config.mjs ; serves the repo root on 127.0.0.1:18923.
import puppeteer from 'puppeteer-core';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
const ROOT = new URL('../../../', import.meta.url).pathname;
const OUT = '/workspace/beginners-tee-qa/v3/m2-hands/';
mkdirSync(OUT, { recursive: true });
const filter = process.argv[2] || '';
const srv = spawn('python3', ['-m', 'http.server', '18923', '--bind', '127.0.0.1'], { cwd: ROOT, stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const browser = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true,
  args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const log = [];
try {
  const page = await browser.newPage();
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', (e) => log.push('pageerror: ' + e.message));
  const base = 'http://127.0.0.1:18923/tools/hands/web/qa-bundle/index.html?model=/public/models/hands.glb';
  const shots = [];
  const S = { weak: -1, neutral: 0, strong: 1 };
  for (const g of ['interlock', 'overlap', 'tenfinger', 'choke_down'])
    for (const [sn, s] of Object.entries(S)) {
      shots.push([`${g}_${sn}_golfer`, { grip: g, strength: s, view: 'golfer', zoom: 1.6 }]);
      shots.push([`${g}_${sn}_golfer-3x`, { grip: g, strength: s, view: 'golfer', zoom: 3 }]);
      shots.push([`${g}_${sn}_faceon-3x`, { grip: g, strength: s, view: 'faceOn', zoom: 3 }]);
    }
  for (const g of ['reverse_overlap', 'prayer', 'claw', 'left_hand_low']) {
    shots.push([`${g}_neutral_faceon`, { grip: g, view: 'faceOn', zoom: 1.6 }]);
    shots.push([`${g}_neutral_faceon-3x`, { grip: g, view: 'faceOn', zoom: 3 }]);
    shots.push([`${g}_neutral_dtl`, { grip: g, view: 'dtl' }]);
    shots.push([`${g}_neutral_under-3x`, { grip: g, view: 'underGrip', zoom: 3 }]);
    shots.push([`${g}_neutral_golfer`, { grip: g, view: 'golfer' }]);
  }
  for (const [sn, s] of Object.entries(S)) shots.push([`vclose_interlock_${sn}`, { grip: 'interlock', strength: s, view: 'vClose' }]);
  // SW-GRIP-10 palm-open & butt-end presets
  shots.push(['palm_open_interlock', { grip: 'interlock', view: 'palmOpen' }]);
  shots.push(['palm_open_reverse_overlap', { grip: 'reverse_overlap', view: 'palmOpen' }]);
  shots.push(['butt_end_interlock', { grip: 'interlock', view: 'buttEnd' }]);
  shots.push(['butt_end_reverse_overlap', { grip: 'reverse_overlap', view: 'buttEnd' }]);
  // SW-GRIP-09 choke-down 1-2 in measurement bracket
  shots.push(['choke_down_bracket_faceon', { grip: 'choke_down', view: 'faceOn', zoom: 1.6 }]);
  // SW-GRIP-03 build-sequence frames
  for (let step = 0; step < 4; step++)
    shots.push([`build_step${step + 1}_interlock`, { grip: 'interlock', build: step, view: 'faceOn', zoom: 1.5 }]);
  shots.push(['cutaway_interlock_faceon-3x', { grip: 'interlock', cutaway: true, view: 'faceOn', zoom: 3, heatmap: false }]);
  shots.push(['cutaway_interlock_under-3x', { grip: 'interlock', cutaway: true, view: 'underGrip', zoom: 3, heatmap: false }]);
  shots.push(['cutaway_reverse_overlap_faceon-3x', { grip: 'reverse_overlap', cutaway: true, view: 'faceOn', zoom: 3, heatmap: false }]);
  shots.push(['cutaway_choke_down_faceon', { grip: 'choke_down', cutaway: true, view: 'faceOn', heatmap: false }]);
  shots.push(['heatmap_interlock_under-3x_p4', { grip: 'interlock', view: 'underGrip', zoom: 3, pressure: 4 }]);
  shots.push(['heatmap_interlock_under-3x_p8', { grip: 'interlock', view: 'underGrip', zoom: 3, pressure: 8 }]);
  shots.push(['heatmap_reverse_overlap_under-3x', { grip: 'reverse_overlap', view: 'underGrip', zoom: 3 }]);
  shots.push(['heatmap_off_interlock_under-3x', { grip: 'interlock', view: 'underGrip', zoom: 3, heatmap: false, knuckles: false }]);
  shots.push(['lh_interlock_golfer', { grip: 'interlock', view: 'golfer', lh: true }]);
  shots.push(['lh_interlock_faceon-3x', { grip: 'interlock', view: 'faceOn', zoom: 3, lh: true }]);
  shots.push(['lh_reverse_overlap_faceon', { grip: 'reverse_overlap', view: 'faceOn', lh: true }]);
  for (let a = 0; a < 360; a += 45) shots.push([`orbit360_interlock_3x_${String(a).padStart(3, '0')}`, { grip: 'interlock', view: 'faceOn', zoom: 3, orbit: a, heatmap: false }]);
  await page.setViewport({ width: 900, height: 900 });
  await page.goto(base, { waitUntil: 'load' });
  await page.waitForFunction('window.qaReady || window.qaError', { timeout: 120000 });
  const err = await page.evaluate('window.qaError'); if (err) throw new Error(err);
  const readouts = {};
  for (const [name, st] of shots) {
    if (filter && !name.includes(filter)) continue;
    readouts[name] = await page.evaluate((o) => window.qa.set(o), st);
    await new Promise((r) => setTimeout(r, 60));
    const el = await page.$('#c');
    await el.screenshot({ path: OUT + name + '.png' });
  }
  if (!filter || filter === 'ui') {
    const p2 = await browser.newPage(); await p2.setViewport({ width: 1280, height: 900 });
    p2.on('pageerror', (e) => log.push('ui pageerror: ' + e.message));
    await p2.goto(base + '&mode=ui', { waitUntil: 'load' });
    await p2.waitForFunction('window.qaReady || window.qaError', { timeout: 120000 });
    await p2.evaluate(() => window.qa.set({ grip: 'interlock', strength: 0.75, view: 'golfer' }));
    await new Promise((r) => setTimeout(r, 300));
    await p2.screenshot({ path: OUT + 'ui_panel_full-swing.png' });
    await p2.evaluate(() => window.qa.set({ grip: 'interlock', strength: -0.75, view: 'golfer' }));
    await new Promise((r) => setTimeout(r, 300));
    await p2.screenshot({ path: OUT + 'ui_panel_full-swing_weak.png' });
    await p2.evaluate(() => window.qa.set({ grip: 'claw', view: 'faceOn' }));
    await new Promise((r) => setTimeout(r, 300));
    await p2.screenshot({ path: OUT + 'ui_panel_putter-claw.png' });
  }
  writeFileSync(OUT + 'readouts.json', JSON.stringify(readouts, null, 1));
} finally { await browser.close(); srv.kill(); console.log('console:', log.slice(0, 20).join('\n') || 'clean'); }
