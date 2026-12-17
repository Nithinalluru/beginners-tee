import { SwingRenderer, Sequence, Player, poseAt, tweenCamera, FULL_SWING, P_LABELS, enableOrbit } from './engine';
import { STAGES } from '../data/stages';
import { $, $$, pressed, mastered, feels, queue, url } from './store';

export function initHome() {
  const c = $<HTMLCanvasElement>('#mini'); if (!c) return;
  const r = new SwingRenderer(c, 236); r.cam.yaw = 0; r.cam.pitch = 8;
  enableOrbit(r);
  let amp: number | undefined; let seq = new Sequence(FULL_SWING); let n = 0;
  const player = new Player(seq, (pos, t) => {
    const mods = { amplitude: amp };
    r.render({ pose: poseAt(pos, 'iron', mods), mods, plane: true, trail: seq.path(t, 'iron', mods, 50, 1.3) });
    if (++n % 4 === 0) $('#mini-p')!.textContent = P_LABELS[Math.round(pos)] ?? '';
  }, c);
  player.speed = 0.7;
  window.addEventListener('resize', () => r.resize());
  for (const b of $$('#mini-pills button')) b.addEventListener('click', () => {
    pressed($$('#mini-pills button'), b); const i = Number(b.dataset.s);
    if (i < 0) { seq = new Sequence(FULL_SWING); amp = undefined; $('#mini-tag')!.textContent = 'FULL SWING · P1 → P10'; $<HTMLAnchorElement>('#mini-open')!.href = url('/swing-lab/'); tweenCamera(r, 0, 8); }
    else { const s = STAGES[i]; seq = new Sequence(s.seq); amp = s.amplitude; $('#mini-tag')!.textContent = 'STAGE ' + s.num + ' · ' + s.title.toUpperCase(); $<HTMLAnchorElement>('#mini-open')!.href = url('/swing-lab/#stage-' + s.num); tweenCamera(r, s.yaw, 8); pressed($$('#mini-view button'), $$('#mini-view button')[s.yaw === 90 ? 1 : 0]); }
    player.setSequence(seq);
  });
  for (const b of $$('#mini-view button')) b.addEventListener('click', () => { pressed($$('#mini-view button'), b); tweenCamera(r, Number(b.dataset.y), 8); });
  // Progress
  const m = mastered(); const f = feels(); const q = queue();
  $('#st-mastered')!.textContent = m.length + '/8'; $('#st-feels')!.textContent = f.length + '/2'; $('#st-queue')!.textContent = String(q.length);
  $('#pg-bar')!.style.width = (m.length / 8) * 100 + '%';
  for (const d of $$('#pg-dots a')) d.style.background = m.includes(d.dataset.id || '') ? 'var(--emerald)' : '#E4E0D4';
  const next = STAGES.find((s) => !m.includes(s.id));
  $('#pg-title')!.textContent = next ? m.length + '/8 mastered · next: ' + next.title : 'All 8 stages mastered!';
  $('#pg-next')!.textContent = next ? 'Stage ' + next.num + ': ' + next.goal : 'Diagnose your miss and lock in two drills for the range.';
  const nb = $<HTMLAnchorElement>('#pg-next-btn')!; nb.href = next ? url('/swing-lab/#stage-' + next.num) : url('/diagnose/'); nb.textContent = next ? 'Continue Stage ' + next.num + ' →' : 'Diagnose →';
  $('#pg-feels')!.innerHTML = f.length ? f.map((x) => '<span class="feel-chip">◆ “' + x.text.replace(/</g, '&lt;') + '”</span>').join('') : '<span style="font-size:13px;color:var(--ink-3)">No feels locked yet. Save one from any checkpoint (max 2).</span>';
}
