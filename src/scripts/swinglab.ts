import { SwingRenderer, Sequence, Player, poseAt, telemetry, enableOrbit, tweenCamera, P_LABELS, type ClubKind } from './engine';
import { STAGES } from '../data/stages';
import { $, $$, pressed, mastered, setMastered, addFeel, toast } from './store';

const VIEWS: Record<string, { yaw: number; pitch: number; label: string }> = {
  face: { yaw: 0, pitch: 8, label: 'FACE-ON' }, dtl: { yaw: 90, pitch: 6, label: 'DOWN-THE-LINE' }, '34': { yaw: 42, pitch: 14, label: '3/4 VIEW' },
};

export function initSwingLab() {
  const canvas = $<HTMLCanvasElement>('#lab-canvas'); if (!canvas) return;
  const r = new SwingRenderer(canvas, 236);
  let si = 0, club: ClubKind = 'iron', mode: 'target' | 'compare' = 'target', activePin: number | null = 1;
  let plane = true, lines = false, trailOn = true, frame = 0;
  const stage = () => STAGES[si];
  let seq = new Sequence(stage().seq);
  const scrub = $<HTMLInputElement>('#scrub')!, pct = $('#pct')!;
  const player = new Player(seq, (pos, t, progress) => {
    const s = stage(); frame++;
    const mods = { amplitude: s.amplitude };
    const pose = poseAt(pos, club, mods);
    const ghost = mode === 'compare' ? poseAt(pos, club, { ...mods, mistake: s.mistake.id }) : null;
    const cps = s.checkpoints;
    const j = r.render({
      pose, club, mods, ghost, plane, lines, time: performance.now() / 1000,
      trail: trailOn ? seq.path(t, club, mods, 60, 1.4) : undefined,
      ghostTrail: trailOn && ghost ? seq.path(t, club, { ...mods, mistake: s.mistake.id }, 60, 1.4) : undefined,
      pins: cps.map((c) => ({ n: c.n, anchor: c.anchor, offset: c.offset })), activePin,
      highlight: activePin ? cps.find((c) => c.n === activePin)?.anchor ?? null : null,
      label: mode === 'compare' ? '● TARGET MOTION' : undefined, ghostLabel: '● ' + s.mistake.name.toUpperCase(),
    });
    if (player && player.playing) scrub.value = String(Math.round(progress * 1000));
    pct.textContent = Math.round(progress * 100) + '%';
    if (frame % 3 === 0) {
      const tm = telemetry(pose, j);
      const pi = Math.round(pos);
      $('#hud-p')!.textContent = P_LABELS[pi] ?? '';
      $('#tm-p')!.textContent = pi === 0 ? 'P0' : 'P' + pi;
      $('#tm-hip')!.textContent = Math.abs(tm.hip) + '°';
      $('#tm-sh')!.textContent = Math.abs(tm.shoulder) + '°';
      $('#tm-x')!.textContent = Math.abs(tm.xFactor) + '°';
      $('#tm-hinge')!.textContent = tm.hinge + '°';
      $('#tm-w')!.textContent = tm.lead + '/' + tm.trail;
    }
  }, canvas);
  player.speed = 0.5;

  const onResize = () => { r.resize(); player.draw(); };
  window.addEventListener('resize', onResize);
  const moved = enableOrbit(r, () => { $('#hud-view')!.textContent = 'ORBIT ' + Math.round(((r.cam.yaw % 360) + 360) % 360) + '°'; });

  // Pins: tap to freeze-frame at the checkpoint
  canvas.addEventListener('pointerup', (e) => {
    if (moved()) return;
    const b = canvas.getBoundingClientRect();
    const n = r.hitPin(e.clientX - b.left, e.clientY - b.top);
    if (n) selectPin(n, true);
  });
  function findTime(target: number) {
    let best = 0, bd = 1e9;
    for (let i = 0; i <= 400; i++) { const t = (seq.total * i) / 400; const d = Math.abs(seq.at(t) - target); if (d < bd - 1e-4) { bd = d; best = t; } }
    return best;
  }
  function setPlaying(on: boolean) {
    player.playing = on;
    $('#ic-pause')!.classList.toggle('hide', !on); $('#ic-play')!.classList.toggle('hide', on);
    $('#play')!.setAttribute('aria-label', on ? 'Pause' : 'Play');
  }
  function selectPin(n: number, freeze: boolean) {
    activePin = n;
    const c = stage().checkpoints.find((x) => x.n === n); if (!c) return;
    pressed($$('#cp-list .cp'), $$('#cp-list .cp')[n - 1]);
    $('#fvr-num')!.textContent = 'Pin ' + n; $('#fvr-title')!.textContent = c.title;
    $('#fvr-feel')!.textContent = c.feel; $('#fvr-real')!.textContent = c.real;
    if (freeze) { setPlaying(false); player.time = findTime(c.at); player.draw(); scrub.value = String(Math.round((player.time / seq.total) * 1000)); }
  }

  function renderStage() {
    const s = stage();
    seq = new Sequence(s.seq); player.setSequence(seq);
    $('#st-eyebrow')!.textContent = 'Stage ' + s.num + ' of 8 · ' + s.pRange;
    $('#st-title')!.textContent = s.title; $('#st-goal')!.textContent = s.goal;
    const list = $('#cp-list')!; list.innerHTML = '';
    for (const c of s.checkpoints) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'cp'; b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<span class="pin">' + c.n + '</span><span>' + c.title + '</span>';
      b.addEventListener('click', () => selectPin(c.n, true)); list.appendChild(b);
    }
    $('#mk-name')!.textContent = s.mistake.name; $('#mk-looks')!.textContent = s.mistake.looksLike; $('#mk-causes')!.textContent = s.mistake.causes;
    $('#ov-grip')!.classList.toggle('hide', s.overlay !== 'grip');
    $('#ov-ball')!.classList.toggle('hide', s.overlay !== 'ballpos');
    if (s.overlay !== 'ballpos' && club !== 'iron' && s.id !== 'finish') setClub('iron');
    for (const b of $$('[data-stage]')) b.setAttribute('aria-pressed', String(Number(b.dataset.stage) === si));
    $$('.lab-pills [data-stage]')[si]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    setView(s.yaw === 90 ? 'dtl' : 'face');
    selectPin(1, false); setPlaying(true);
    refreshMastered();
    if (location.hash !== '#stage-' + s.num) history.replaceState(null, '', '#stage-' + s.num);
  }
  function refreshMastered() {
    const m = mastered();
    for (const s of STAGES) { const el = $('[data-ok="' + s.id + '"]'); if (el) el.textContent = m.includes(s.id) ? '✓' : ''; }
    for (const b of $$('.lab-pills [data-id]')) b.classList.toggle('done', m.includes(b.dataset.id || ''));
    const on = m.includes(stage().id);
    $('#master')!.textContent = on ? '✓ Mastered · tap to undo' : '✓ Mark stage mastered';
    $('#st-done-badge')!.hidden = !on;
  }
  function setView(v: string) {
    const V = VIEWS[v]; tweenCamera(r, V.yaw, V.pitch, 650);
    pressed($$('#views button'), $('#views [data-view="' + v + '"]')!);
    $('#hud-view')!.textContent = V.label + ' · drag to orbit';
  }
  function setClub(c: ClubKind) {
    club = c; pressed($$('#club-pick button'), $('#club-pick [data-club="' + c + '"]')!);
    const pos = { wedge: { x: 152, w: 30, t: 'WEDGE · CENTER, NARROW' }, iron: { x: 162, w: 42, t: '7-IRON · 1 BALL FORWARD' }, driver: { x: 196, w: 56, t: 'DRIVER · OFF LEAD HEEL' } }[c];
    $('#bp-ball')!.setAttribute('cx', String(pos.x)); $('#bp-txt')!.textContent = pos.t;
    $('#foot-t')!.setAttribute('x', String(160 - pos.w - 11)); $('#foot-l')!.setAttribute('x', String(160 + pos.w - 11));
    $('#foot-l')!.setAttribute('transform', 'rotate(14 ' + (160 + pos.w) + ' 65)');
  }

  for (const b of $$('[data-stage]')) b.addEventListener('click', () => { si = Number(b.dataset.stage); renderStage(); });
  $('#play')!.addEventListener('click', () => setPlaying(!player.playing));
  scrub.addEventListener('input', () => { setPlaying(false); player.scrub(Number(scrub.value) / 1000); });
  for (const b of $$('#speed button')) b.addEventListener('click', () => { player.speed = Number(b.dataset.speed); pressed($$('#speed button'), b); });
  for (const b of $$('#views button')) b.addEventListener('click', () => setView(b.dataset.view || 'face'));
  const setMode = (m: 'target' | 'compare') => { mode = m; pressed($$('#mode button'), $('#mode [data-mode="' + m + '"]')!); $('#mk-show')!.textContent = m === 'compare' ? 'Hide the mistake ghost' : 'Show me the mistake ghost'; };
  for (const b of $$('#mode button')) b.addEventListener('click', () => setMode(b.dataset.mode === 'compare' ? 'compare' : 'target'));
  $('#mk-show')!.addEventListener('click', () => { setMode(mode === 'compare' ? 'target' : 'compare'); $('#studio')!.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  const tog = (id: string, fn: (v: boolean) => void) => { const el = $(id)!; el.addEventListener('click', () => { const v = el.getAttribute('aria-pressed') !== 'true'; el.setAttribute('aria-pressed', String(v)); fn(v); }); };
  tog('#t-plane', (v) => (plane = v)); tog('#t-lines', (v) => (lines = v)); tog('#t-trail', (v) => (trailOn = v));
  $('#prev')!.addEventListener('click', () => { si = (si + STAGES.length - 1) % STAGES.length; renderStage(); });
  $('#next')!.addEventListener('click', () => { si = (si + 1) % STAGES.length; renderStage(); });
  $('#master')!.addEventListener('click', () => {
    const on = !mastered().includes(stage().id); setMastered(stage().id, on); refreshMastered();
    toast(on ? 'Stage ' + stage().num + ' mastered · ' + mastered().length + '/8' : 'Stage marked not mastered');
  });
  $('#save-feel')!.addEventListener('click', () => {
    const c = stage().checkpoints.find((x) => x.n === activePin) ?? stage().checkpoints[0];
    toast(addFeel({ id: 'lab-' + stage().id + '-' + c.n, text: c.feel, src: stage().title + ' · ' + c.title }).msg);
  });
  for (const b of $$('#club-pick button')) b.addEventListener('click', () => setClub((b.dataset.club as ClubKind) || 'iron'));
  // Grip visuals
  const G = { weak: { rot: -16, face: 14, txt: 'OPEN · SLICE', col: '#E5534B', path: 'M40 80 Q44 40 70 6', k: 1 }, neutral: { rot: 0, face: 0, txt: 'SQUARE · STRAIGHT', col: '#22A06B', path: 'M40 80 Q40 40 40 4', k: 2.5 }, strong: { rot: 16, face: -14, txt: 'CLOSED · HOOK', col: '#E3A83B', path: 'M40 80 Q36 40 10 8', k: 4 } };
  for (const b of $$('#grip-type button')) b.addEventListener('click', () => {
    const g = G[(b.dataset.g as keyof typeof G) || 'neutral']; pressed($$('#grip-type button'), b);
    $('#grip-hands')!.setAttribute('transform', 'rotate(' + g.rot + ' 110 100)');
    $('#face-line')!.setAttribute('transform', 'rotate(' + g.face + ' 40 92)');
    $('#face-line rect')!.setAttribute('fill', g.col); $('#face-flight')!.setAttribute('d', g.path); $('#face-flight')!.setAttribute('stroke', g.col);
    $('#face-txt')!.textContent = g.txt;
    $$('#knuckles circle').forEach((c, i) => c.setAttribute('opacity', i < Math.round(g.k) ? '1' : '0.15'));
  });
  $$('#knuckles circle').forEach((c, i) => c.setAttribute('opacity', i < 3 ? '1' : '0.15'));
  const press = $<HTMLInputElement>('#press')!;
  const paintGauge = () => {
    const v = Number(press.value);
    $$('#gauge i').forEach((g, i) => { g.className = i < v ? (v <= 3 ? 'lo' : v <= 5 ? 'ok' : 'hi') : ''; });
    $('#press-val')!.textContent = v + '/10 · ' + (v <= 3 ? 'Too loose: club twists' : v <= 5 ? 'Ideal: soft forearms' : 'Death grip: no release');
  };
  press.addEventListener('input', paintGauge); paintGauge();
  window.addEventListener('bt:store', refreshMastered);
  const m = /stage-(\d)/.exec(location.hash);
  if (m) si = Math.min(STAGES.length - 1, Math.max(0, Number(m[1]) - 1));
  renderStage();
  setClub('iron');
}
