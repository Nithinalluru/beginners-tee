import { MISSES, CAUSES, STRAIGHT, type Miss } from '../data/faults';
import { DRILLS } from '../data/drills';
import { RangeView, flightPoints } from './flight';
import { SwingRenderer, Sequence, Player, poseAt, enableOrbit } from './engine';
import { drawDrillStill } from './drillscene';
import { $, $$, pressed, addFeel, addToQueue, toast, url } from './store';

type P3 = [number, number, number];
export function initDiagnose() {
  const canvas = $<HTMLCanvasElement>('#range'); if (!canvas) return;
  const rv = new RangeView(canvas);
  const paths = new Map<string, { air: P3[]; roll: P3[] }>();
  for (const m of MISSES) paths.set(m.id, flightPoints(m.flight));
  const straight = flightPoints(STRAIGHT);
  let sel: Miss | null = null; let t0 = performance.now(); let demoIdx = 0; let visible = true;
  const clues: Record<string, string> = {};
  new IntersectionObserver((es) => { visible = es.some((e) => e.isIntersecting); if (visible) loop(); }).observe(canvas);
  let raf = 0;
  function loop() {
    if (raf) return;
    raf = requestAnimationFrame((now) => { raf = 0; draw(now); if (visible) loop(); });
  }
  function draw(now: number) {
    rv.scene();
    const dur = 2.6, t = Math.max(0, (now - t0) / 1000) % (dur + 0.8);
    const k = Math.min(1, t / dur);
    const active = sel ?? MISSES[demoIdx];
    if (!sel && t > dur + 0.75) { demoIdx = (demoIdx + 1) % MISSES.length; t0 = now; }
    // ideal reference shot
    rv.path(straight.air, 'rgba(52,211,141,0.35)', 1.5);
    for (const m of MISSES) {
      if (m === active) continue;
      const p = paths.get(m.id)!; rv.path([...p.air, ...p.roll], sel ? 'rgba(247,245,239,0.10)' : 'rgba(247,245,239,0.16)', 1.5);
    }
    const p = paths.get(active.id)!; const all = [...p.air, ...p.roll];
    rv.path(all, active.color, 3, k, true);
    const idx = Math.min(all.length - 1, Math.floor(k * (all.length - 1)));
    rv.ball(all[idx]);
    if (active.flight.turf && k < 0.4) {
      for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI; const r = k * 18; const P = rv.project([Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.25, 1 + Math.sin(i) * r * 0.2]); rv.ctx.fillStyle = 'rgba(122,82,48,' + (1 - k * 2).toFixed(2) + ')'; rv.ctx.fillRect(P[0], P[1], 3, 3); }
    }
    const end = all[all.length - 1];
    rv.label(end, active.name.toUpperCase(), active.color, true);
    const tag = $('#range-tag'); if (tag) tag.textContent = sel ? 'SELECTED · ' + sel.short.toUpperCase() : 'DEMO · ' + active.short.toUpperCase();
  }
  loop();
  window.addEventListener('resize', () => { rv.resize(); pv.resize(); });
  canvas.addEventListener('click', (e) => {
    const b = canvas.getBoundingClientRect(); const x = e.clientX - b.left, y = e.clientY - b.top;
    let best: Miss | null = null, bd = 26 * 26;
    for (const m of MISSES) { const p = paths.get(m.id)!; for (const q of [...p.air, ...p.roll]) { const P = rv.project(q); const d = (P[0] - x) ** 2 + (P[1] - y) ** 2; if (d < bd) { bd = d; best = m; } } }
    if (best) choose(best);
  });
  function choose(m: Miss) {
    sel = m; t0 = performance.now();
    pressed($$('#miss-grid .miss'), $('#miss-grid [data-miss="' + m.id + '"]')!);
    const b = $<HTMLButtonElement>('#to2')!; b.disabled = false; b.style.opacity = '1'; b.textContent = 'That’s my ' + m.short.toLowerCase() + ' → confirm clues';
  }
  for (const b of $$('#miss-grid .miss')) b.addEventListener('click', () => { const m = MISSES.find((x) => x.id === b.dataset.miss); if (m) choose(m); });
  const setStep = (n: number) => {
    for (const s of [1, 2, 3]) $('#step' + s)!.classList.toggle('hide', s !== n && !(s === 1 && n === 1));
    $$('#steps span').forEach((s, i) => { s.classList.toggle('on', i + 1 === n); s.classList.toggle('done', i + 1 < n); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };
  $('#to2')!.addEventListener('click', () => { if (!sel) return; $('#clue-title')!.textContent = 'Confirm your ' + sel.short.toLowerCase() + ' with what you see'; setStep(2); });
  $('#back1')!.addEventListener('click', () => setStep(1));
  for (const b of $$('.clue')) b.addEventListener('click', () => {
    const k = b.dataset.k || ''; clues[k] = b.dataset.v || '';
    pressed($$('.clue[data-k="' + k + '"]'), b);
  });
  $('#to3')!.addEventListener('click', () => { if (sel) { setStep(3); diagnose(sel); } });
  $('#restart')!.addEventListener('click', () => { sel = null; for (const b of $$('.clue, .miss')) b.setAttribute('aria-pressed', 'false'); delete clues.divot; delete clues.strike; const b = $<HTMLButtonElement>('#to2')!; b.disabled = true; b.style.opacity = '.5'; b.textContent = 'Confirm clues →'; setStep(1); });

  // Path & face visual
  const pvc = $<HTMLCanvasElement>('#pathviz')!;
  const pv = { ctx: pvc.getContext('2d')!, dpr: 1, w: 300, h: 250, resize() { const r = pvc.getBoundingClientRect(); this.dpr = Math.min(3, devicePixelRatio || 1); this.w = r.width; this.h = r.height; pvc.width = Math.round(r.width * this.dpr); pvc.height = Math.round(r.height * this.dpr); } };
  let cause = CAUSES.ott; let pvStart = performance.now(); let pvRaf = 0;
  function drawPV(now: number) {
    const c = pv.ctx; const W = pv.w, H = pv.h; c.setTransform(pv.dpr, 0, 0, pv.dpr, 0, 0);
    c.fillStyle = '#0B1F17'; c.fillRect(0, 0, W, H);
    const bx = W / 2, by = H * 0.62; const D = Math.PI / 180;
    c.strokeStyle = 'rgba(247,245,239,.08)'; for (let x = 0; x < W; x += 20) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, H); c.stroke(); }
    c.setLineDash([5, 5]); c.strokeStyle = 'rgba(247,245,239,.35)'; c.beginPath(); c.moveTo(bx, H); c.lineTo(bx, 8); c.stroke(); c.setLineDash([]);
    c.fillStyle = 'rgba(227,168,59,.9)'; c.font = '700 9px ui-monospace, monospace'; c.fillText('TARGET ↑', bx + 6, 16);
    c.fillStyle = 'rgba(247,245,239,.45)'; c.fillText('INSIDE (YOU)', 8, H - 10); c.textAlign = 'right'; c.fillText('OUTSIDE', W - 8, H - 10); c.textAlign = 'start';
    const cyc = 2.8; const t = Math.max(0, (now - pvStart) / 1000) % (cyc * 2); const which = t < cyc ? 'fault' : 'fix'; const k = (t % cyc) / cyc;
    for (const kind of ['fault', 'fix'] as const) {
      const g = cause[kind]; const col = kind === 'fault' ? '#E5534B' : '#22A06B'; const on = which === kind;
      c.globalAlpha = on ? 1 : 0.25;
      const pa = g.path * D * 2.2; const dx = Math.sin(pa), dy = -Math.cos(pa);
      // path arrow
      c.strokeStyle = col; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(bx - dx * 90, by - dy * 90); c.lineTo(bx + dx * 50, by + dy * 50); c.stroke();
      const ax = bx + dx * 50, ay = by + dy * 50; c.fillStyle = col; c.beginPath(); c.moveTo(ax + dx * 10, ay + dy * 10); c.lineTo(ax - dy * 6, ay + dx * 6); c.lineTo(ax + dy * 6, ay - dx * 6); c.fill();
      if (on) {
        const kk = Math.min(1, k / 0.45); const hx = bx - dx * 90 + dx * 140 * kk, hy = by - dy * 90 + dy * 140 * kk;
        const fa = g.face * D * 2.2; c.save(); c.translate(hx, hy); c.rotate(fa); c.fillStyle = col; c.fillRect(-16, -3, 32, 7); c.restore();
        if (k > 0.3) {
          const fk = Math.min(1, (k - 0.3) / 0.6);
          const start = (0.75 * g.face + 0.25 * g.path) * D * 2.2; const curve = (g.face - g.path) * 4.2; const L = by - 24;
          c.strokeStyle = col; c.lineWidth = 2.5; c.setLineDash([2, 5]); c.beginPath(); c.moveTo(bx, by);
          for (let i = 1; i <= 30 * fk; i++) { const u = i / 30; c.lineTo(bx + Math.tan(start) * L * u + curve * u * u, by - L * u); }
          c.stroke(); c.setLineDash([]);
        }
      }
    }
    c.globalAlpha = 1;
    c.fillStyle = '#fff'; c.beginPath(); c.arc(bx, by, 5, 0, Math.PI * 2); c.fill();
    // low point strip
    const sy = H - 34, sx = 14, sw = Math.min(150, W * 0.36);
    c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.roundRect(sx - 6, sy - 22, sw + 12, 34, 8); c.fill();
    c.fillStyle = 'rgba(247,245,239,.6)'; c.font = '700 8.5px ui-monospace, monospace'; c.fillText('LOW POINT', sx, sy - 11);
    c.strokeStyle = 'rgba(247,245,239,.4)'; c.lineWidth = 1; c.beginPath(); c.moveTo(sx, sy); c.lineTo(sx + sw, sy); c.stroke();
    const mid = sx + sw / 2; c.fillStyle = '#fff'; c.beginPath(); c.arc(mid, sy - 3, 3, 0, Math.PI * 2); c.fill();
    for (const kind of ['fault', 'fix'] as const) { const x = mid + cause[kind].low * 7; c.fillStyle = kind === 'fault' ? '#E5534B' : '#22A06B'; c.beginPath(); c.moveTo(x, sy + 2); c.lineTo(x - 4, sy + 9); c.lineTo(x + 4, sy + 9); c.fill(); }
    $('#pv-read')!.textContent = (which === 'fault' ? 'MISS' : 'FIX') + ' · PATH ' + fmt(cause[which].path) + '° · FACE ' + fmt(cause[which].face) + '°';
  }
  const fmt = (n: number) => (n > 0 ? '+' + n : String(n));
  function pvLoop() { if (pvRaf) return; pvRaf = requestAnimationFrame((n) => { pvRaf = 0; drawPV(n); if (!$('#step3')!.classList.contains('hide')) pvLoop(); }); }

  let golferPlayer: Player | null = null; let golferR: SwingRenderer | null = null;
  function diagnose(m: Miss) {
    const id = m.resolve(clues.divot || '', clues.strike || '');
    cause = CAUSES[id] ?? CAUSES.ott;
    $('#dx-miss')!.textContent = 'Diagnosis · ' + m.name;
    $('#dx-name')!.textContent = cause.name; $('#dx-root')!.textContent = cause.rootCause; $('#dx-ignore')!.textContent = cause.ignore; $('#dx-feel')!.textContent = '“' + cause.feel + '”';
    $('#dx-body')!.textContent = cause.body; $('#dx-body-tag')!.textContent = 'BODY CHECKPOINT · ' + cause.name.toUpperCase();
    requestAnimationFrame(() => { pv.resize(); pvStart = performance.now(); pvLoop(); });
    // Golfer comparison
    const gc = $<HTMLCanvasElement>('#dx-golfer')!;
    golferPlayer?.destroy();
    requestAnimationFrame(() => {
      if (!golferR) { golferR = new SwingRenderer(gc, 236); enableOrbit(golferR); } else golferR.resize();
      const R = golferR; R.cam.yaw = cause.yaw; R.cam.pitch = 8;
      const seq = new Sequence(cause.seq); const club = id === 'steep' ? 'driver' : 'iron';
      golferPlayer = new Player(seq, (pos, t) => {
        R.render({ pose: poseAt(pos, club), club, ghost: poseAt(pos, club, { mistake: cause.ghost }), trail: seq.path(t, club, {}, 50, 1.2), ghostTrail: seq.path(t, club, { mistake: cause.ghost }, 50, 1.2), label: '● FIX', ghostLabel: '● YOUR MISS', plane: cause.yaw === 90 });
      }, gc);
      golferPlayer.speed = 0.6;
    });
    // Drill cards
    const wrap = $('#dx-drills')!; wrap.innerHTML = '';
    for (const did of cause.drills) {
      const d = DRILLS.find((x) => x.id === did); if (!d) continue;
      const card = document.createElement('div'); card.className = 'card drill-mini';
      card.innerHTML = '<canvas></canvas><div><span class="badge gold">' + d.minutes + ' min · ' + d.reps + ' reps</span><h4 style="margin-top:6px">' + d.name + '</h4><p>' + d.tagline + '</p><div style="display:flex;gap:6px;flex-wrap:wrap"><a class="btn btn-primary btn-xs" href="' + url('/drills/#' + d.id) + '">▶ Practice drill now</a><button type="button" class="btn btn-ghost btn-xs" data-add="' + d.id + '">＋ Range session</button></div></div>';
      wrap.appendChild(card);
      requestAnimationFrame(() => drawDrillStill(card.querySelector('canvas')!, d));
    }
    for (const b of $$('[data-add]', wrap)) b.addEventListener('click', () => toast(addToQueue(b.dataset.add || '')));
  }
  $('#dx-save-feel')!.addEventListener('click', () => toast(addFeel({ id: 'dx-' + cause.id, text: cause.feel, src: 'Diagnosis · ' + cause.name }).msg));
  const pre = new URLSearchParams(location.search).get('miss');
  const pm = MISSES.find((x) => x.id === pre); if (pm) choose(pm);
}
