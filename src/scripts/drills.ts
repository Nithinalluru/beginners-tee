import { DRILLS, DRILL_CATS, type Drill } from '../data/drills';
import { SwingRenderer, Sequence, Player, poseAt, enableOrbit, tweenCamera, type Waypoint } from './engine';
import { drawDrillStill, playDrill } from './drillscene';
import { $, $$, pressed, addToQueue, addFeel, toast, reps, setReps } from './store';

export function initDrills() {
  // Lazy thumbnails
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { const c = e.target as HTMLCanvasElement; const d = DRILLS.find((x) => x.id === c.dataset.thumb); if (d) drawDrillStill(c, d); io.unobserve(c); }
  }, { rootMargin: '200px' });
  for (const c of $$<HTMLCanvasElement>('[data-thumb]')) io.observe(c);
  // Filters
  for (const b of $$('#filters .chip')) b.addEventListener('click', () => {
    pressed($$('#filters .chip'), b); const cat = b.dataset.cat || 'all';
    for (const card of $$('#drill-grid .dcard')) card.classList.toggle('hide', cat !== 'all' && !(card.dataset.cats || '').split(' ').includes(cat));
    for (const c of $$<HTMLCanvasElement>('#drill-grid .dcard:not(.hide) [data-thumb]')) { const d = DRILLS.find((x) => x.id === c.dataset.thumb); if (d) drawDrillStill(c, d); }
  });
  initMetronome();
  // Modal
  const dlg = $<HTMLDialogElement>('#drill-sheet')!;
  let cur: ReturnType<typeof playDrill> | null = null; let drill: Drill | null = null;
  const sheetCanvas = $<HTMLCanvasElement>('#sheet-canvas')!;
  let orbitBound = false;
  function open(d: Drill) {
    drill = d;
    if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
    $('#sheet-title')!.textContent = d.name; $('#sheet-fixes')!.textContent = 'Fixes: ' + d.fixes;
    $('#sheet-cat')!.textContent = d.cats.map((c) => DRILL_CATS.find((x) => x.id === c)?.label).join(' · ');
    $('#sheet-feel')!.textContent = '“' + d.feel + '”'; $('#sheet-tag')!.textContent = d.name.toUpperCase();
    $('#sheet-steps')!.innerHTML = d.setup.map((s) => '<li>' + s + '</li>').join('');
    const checks = $('#sheet-checks')!; checks.innerHTML = '';
    d.checkpoints.forEach((c) => {
      const row = document.createElement('div'); row.className = 'check-row';
      row.innerHTML = '<span>' + c + '</span><span class="pf"><button type="button" class="pass" aria-pressed="false">Pass</button><button type="button" class="fail" aria-pressed="false">Fail</button></span>';
      const bs = $$('button', row); bs.forEach((b) => b.addEventListener('click', () => pressed(bs, b)));
      checks.appendChild(row);
    });
    $('#sheet-ghost')!.setAttribute('aria-pressed', 'false');
    $('#sheet-ghost')!.classList.toggle('hide', !d.ghost);
    pressed($$('#sheet-view button'), $$('#sheet-view button')[d.yaw === 90 ? 1 : 0]);
    pressed($$('#sheet-speed button'), $$('#sheet-speed button')[1]);
    $('#sheet-play')!.textContent = '❚❚';
    paintReps();
    requestAnimationFrame(() => {
      cur?.player.destroy();
      cur = playDrill(sheetCanvas, d, { ghost: false, slow: 0.5, yaw: d.yaw, pitch: d.pitch ?? 8 });
      if (!orbitBound) { orbitBound = true; }
      enableOrbit(cur.r);
      drawDrillStill($<HTMLCanvasElement>('#sheet-setup')!, d, 1, 25, 62);
    });
    if (location.hash !== '#' + d.id) history.replaceState(null, '', '#' + d.id);
  }
  function close() { cur?.player.destroy(); cur = null; if (dlg.open) dlg.close(); history.replaceState(null, '', location.pathname + location.search); }
  dlg.addEventListener('close', () => { cur?.player.destroy(); cur = null; });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) close(); });
  $('#sheet-close')!.addEventListener('click', close);
  for (const b of $$('#drill-grid .dcard')) b.addEventListener('click', () => { const d = DRILLS.find((x) => x.id === b.dataset.drill); if (d) open(d); });
  $('#sheet-play')!.addEventListener('click', () => { if (!cur) return; cur.player.playing = !cur.player.playing; $('#sheet-play')!.textContent = cur.player.playing ? '❚❚' : '▶'; });
  for (const b of $$('#sheet-speed button')) b.addEventListener('click', () => { pressed($$('#sheet-speed button'), b); if (cur) cur.player.speed = Number(b.dataset.s); });
  $('#sheet-ghost')!.addEventListener('click', () => { if (!cur) return; cur.state.ghost = !cur.state.ghost; $('#sheet-ghost')!.setAttribute('aria-pressed', String(cur.state.ghost)); });
  for (const b of $$('#sheet-view button')) b.addEventListener('click', () => { pressed($$('#sheet-view button'), b); if (cur) tweenCamera(cur.r, Number(b.dataset.v), drill?.pitch ?? 8); });
  const paintReps = () => {
    if (!drill) return; const n = reps()[drill.id] || 0;
    $('#rep-count')!.textContent = String(n); $('#rep-bar')!.style.width = Math.min(100, (n / drill.reps) * 100) + '%';
    $('#rep-goal')!.textContent = n >= drill.reps ? 'Goal hit! ' + drill.reps + ' reps ✓' : 'Goal ' + drill.reps + ' reps · ' + (drill.reps - n) + ' to go';
  };
  $('#rep-plus')!.addEventListener('click', () => { if (!drill) return; setReps(drill.id, (reps()[drill.id] || 0) + 1); paintReps(); if (navigator.vibrate) navigator.vibrate(12); });
  $('#rep-minus')!.addEventListener('click', () => { if (!drill) return; setReps(drill.id, (reps()[drill.id] || 0) - 1); paintReps(); });
  $('#sheet-save')!.addEventListener('click', () => { if (drill) toast(addToQueue(drill.id)); });
  $('#sheet-feel-save')!.addEventListener('click', () => { if (drill) toast(addFeel({ id: 'drill-' + drill.id, text: drill.feel, src: 'Drill · ' + drill.name }).msg); });
  const h = location.hash.slice(1); const hd = DRILLS.find((x) => x.id === h); if (hd) setTimeout(() => open(hd), 150);
  window.addEventListener('hashchange', () => { const d = DRILLS.find((x) => x.id === location.hash.slice(1)); if (d) open(d); });
}

function initMetronome() {
  const canvas = $<HTMLCanvasElement>('#metro-canvas'); if (!canvas) return;
  canvas.style.height = '300px';
  const r = new SwingRenderer(canvas, 236); r.cam.yaw = 0; r.cam.pitch = 8;
  let N = 27; let running = false; let sound = true; let actx: AudioContext | null = null;
  const makeSeq = () => {
    const b = N / 30, d = N / 3 / 30;
    const w: Waypoint[] = [{ pos: 1, dur: 0 }, { pos: 2, dur: b * 0.4, ease: 'in' }, { pos: 3, dur: b * 0.3, ease: 'linear' }, { pos: 4, dur: b * 0.3, ease: 'out' }, { pos: 5, dur: d * 0.45, ease: 'in' }, { pos: 7, dur: d * 0.55, ease: 'linear' }, { pos: 9, dur: 0.22 }, { pos: 10, dur: 0.3, ease: 'out' }, { pos: 10, dur: 0.6 }, { pos: 1, dur: 0.8 }, { pos: 1, dur: 0.5 }];
    return { seq: new Sequence(w), beats: [0.0001, b, b + d] };
  };
  let { seq, beats } = makeSeq();
  let prevT = 0;
  const beep = (i: number) => {
    const el = $('#beat-' + i)!; el.classList.add('hit'); if (i === 2) el.classList.add('gold'); setTimeout(() => el.classList.remove('hit', 'gold'), 160);
    if (!sound || !actx) return;
    const o = actx.createOscillator(), g = actx.createGain(); const now = actx.currentTime;
    o.type = i === 2 ? 'triangle' : 'sine'; o.frequency.value = [660, 880, 1320][i];
    g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(0.35, now + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    o.connect(g).connect(actx.destination); o.start(now); o.stop(now + 0.14);
  };
  const player = new Player(seq, (pos, t) => {
    if (running) { for (let i = 0; i < 3; i++) if ((prevT < beats[i] && t >= beats[i]) || (t < prevT && beats[i] <= t)) beep(i); }
    prevT = t;
    r.render({ pose: poseAt(pos), trail: t > 0.05 && t < beats[2] + 0.5 ? seq.path(t, 'iron', {}, 60, Math.min(t, beats[2] + 0.5)) : undefined, weightBar: true });
    // pendulum: -70 at top, +70 at finish
    const ang = pos <= 4 ? -((pos - 1) / 3) * 70 : -70 + Math.min(1, (pos - 4) / 6) * 140;
    $('#pendulum')!.setAttribute('transform', 'rotate(' + ang.toFixed(1) + ' 60 16)');
    $('#metro-tag')!.textContent = running ? (t < beats[1] ? 'BACK…' : t < beats[2] + 0.05 ? 'DOWN!' : 'HOLD FINISH') : 'PREVIEW';
  }, canvas);
  player.speed = 1;
  const setN = (n: number) => {
    N = n; ({ seq, beats } = makeSeq()); player.setSequence(seq); prevT = 0;
    $('#ratio')!.innerHTML = n + '/' + n / 3 + '<small>frames</small>';
    $('#ratio-s')!.textContent = (n / 30).toFixed(2) + 's back · ' + (n / 90).toFixed(2) + 's down';
  };
  for (const b of $$('#tempos button')) b.addEventListener('click', () => { pressed($$('#tempos button'), b); setN(Number(b.dataset.n)); });
  $('#metro-go')!.addEventListener('click', () => {
    running = !running;
    if (running) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!actx && AC) actx = new AC();
      void actx?.resume();
      player.time = 0; prevT = -1;
    }
    $('#metro-go')!.textContent = running ? '■ Stop metronome' : '▶ Start metronome';
  });
  $('#metro-sound')!.addEventListener('click', () => { sound = !sound; $('#metro-sound')!.setAttribute('aria-pressed', String(sound)); $('#metro-sound')!.textContent = sound ? '🔊 Sound' : '🔇 Muted'; });
  window.addEventListener('resize', () => r.resize());
}
