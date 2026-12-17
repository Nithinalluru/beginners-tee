import { feels, addFeel, removeFeel, MAX_FEELS, queue, removeFromQueue, shots, setShots, sessions, saveSession, SHOT_TYPES, reps, toast, url, $, type ShotType } from './store';
import { DRILLS } from '../data/drills';
import { STAGES } from '../data/stages';

const SUGGEST = [
  'Hands over the lead thigh at impact', 'Trail elbow drops to the pocket', 'Hold the finish for 3 seconds', 'Chest turns the club away', 'Hit the logo on my glove at the ball', 'Pressure into the lead foot first',
];
export function initSession() {
  const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] || c);
  const paintFeels = () => {
    const f = feels(); $('#lock-count')!.textContent = f.length + '/' + MAX_FEELS;
    let html = '';
    for (let i = 0; i < MAX_FEELS; i++) {
      const x = f[i];
      html += x ? '<div class="slot full"><small>Feel ' + (i + 1) + ' · ' + esc(x.src) + '</small><b>“' + esc(x.text) + '”</b><button type="button" class="btn btn-ghost btn-xs x" data-rm="' + esc(x.id) + '">Swap out</button></div>'
        : '<div class="slot"><small>Empty slot ' + (i + 1) + '</small><b style="color:rgba(247,245,239,.4)">Add one feel</b></div>';
    }
    $('#locker')!.innerHTML = html;
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-rm]'))) b.addEventListener('click', () => { removeFeel(b.dataset.rm || ''); paintFeels(); });
    const pool = [...SUGGEST, ...STAGES.flatMap((s) => s.checkpoints.slice(0, 1).map((c) => c.feel))].filter((t) => !f.some((x) => x.text === t)).slice(0, 8);
    $('#feel-suggest')!.innerHTML = pool.map((t) => '<button type="button" class="chip" style="height:auto;min-height:34px;padding:6px 12px;white-space:normal;text-align:left">' + esc(t) + '</button>').join('');
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('#feel-suggest .chip'))) b.addEventListener('click', () => { const r = addFeel({ id: 'custom-' + b.textContent, text: b.textContent || '', src: 'Suggested' }); toast(r.msg); paintFeels(); });
  };
  $('#feel-form')!.addEventListener('submit', (e) => { e.preventDefault(); const i = $<HTMLInputElement>('#feel-input')!; const t = i.value.trim(); if (!t) return; const r = addFeel({ id: 'custom-' + Date.now(), text: t, src: 'My feel' }); toast(r.msg); if (r.ok) i.value = ''; paintFeels(); });

  // Shots
  $('#shot-btns')!.innerHTML = SHOT_TYPES.map((s) => '<button type="button" class="shot" data-shot="' + s.id + '" style="background:' + s.color + '"><span>' + s.label + '</span><span class="c" data-c="' + s.id + '">0</span></button>').join('');
  const pos: Record<ShotType, (i: number) => [number, number]> = {
    pure: (i) => [70 + jit(i, 1) * 10, 40 + jit(i, 2) * 10], thin: (i) => [70 + jit(i, 3) * 14, 18 + jit(i, 4) * 8], fat: (i) => [70 + jit(i, 5) * 12, 104 + jit(i, 6) * 10],
    slice: (i) => [112 + jit(i, 7) * 10, 54 + jit(i, 8) * 14], hook: (i) => [26 + jit(i, 9) * 10, 58 + jit(i, 10) * 14], push: (i) => [100 + jit(i, 11) * 8, 38 + jit(i, 12) * 12],
  };
  function jit(i: number, k: number) { const x = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; }
  const paintShots = () => {
    const s = shots(); const n = s.length; const counts = Object.fromEntries(SHOT_TYPES.map((t) => [t.id, 0])) as Record<ShotType, number>;
    for (const x of s) counts[x]++;
    $('#tot')!.textContent = String(n); $('#pure-pct')!.textContent = (n ? Math.round((counts.pure / n) * 100) : 0) + '%';
    for (const t of SHOT_TYPES) { const el = document.querySelector('[data-c="' + t.id + '"]'); if (el) el.textContent = String(counts[t.id]); }
    $('#bars')!.innerHTML = SHOT_TYPES.map((t) => '<div class="b"><span>' + t.label + '</span><div class="t"><span style="width:' + (n ? (counts[t.id] / n) * 100 : 0) + '%;background:' + t.color + '"></span></div><span class="v">' + (n ? Math.round((counts[t.id] / n) * 100) : 0) + '%</span></div>').join('');
    let svg = '<rect width="140" height="150" fill="#0B1F17"/><line x1="70" y1="146" x2="70" y2="6" stroke="rgba(247,245,239,.2)" stroke-dasharray="3 3"/><circle cx="70" cy="40" r="16" fill="none" stroke="rgba(34,160,107,.5)"/><text x="6" y="12" font-size="7" fill="rgba(247,245,239,.5)" font-family="monospace">DISPERSION</text><circle cx="70" cy="140" r="3" fill="#fff"/>';
    s.forEach((x, i) => { const [cx, cy] = pos[x](i); const c = SHOT_TYPES.find((t) => t.id === x)!.color; svg += '<circle cx="' + cx.toFixed(1) + '" cy="' + cy.toFixed(1) + '" r="3.2" fill="' + c + '" opacity="' + (i === n - 1 ? 1 : 0.8) + '"/>'; });
    $('#disp')!.innerHTML = svg;
    const hist = sessions(); const pts = [...hist.map((h) => (h.total ? h.counts.pure / h.total : 0)), n ? counts.pure / n : NaN].filter((v) => !Number.isNaN(v));
    let tr = '<line x1="0" y1="66" x2="300" y2="66" stroke="#E4E0D4"/>';
    if (pts.length) {
      const step = pts.length > 1 ? 280 / (pts.length - 1) : 0;
      const P = pts.map((v, i) => [10 + i * step, 62 - v * 54]);
      tr += '<polyline points="' + P.map((p) => p.join(',')).join(' ') + '" fill="none" stroke="#22A06B" stroke-width="2.5" stroke-linejoin="round"/>' + P.map((p, i) => '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="3.5" fill="' + (i === P.length - 1 && n ? '#E3A83B' : '#22A06B') + '"/>').join('');
      tr += '<text x="0" y="10" font-size="9" font-family="monospace" fill="#6B7771">' + pts.length + ' session(s) · latest ' + Math.round(pts[pts.length - 1] * 100) + '% pure</text>';
    } else tr += '<text x="0" y="36" font-size="10" font-family="monospace" fill="#6B7771">Log balls and save sessions to see your trend</text>';
    $('#trend')!.innerHTML = tr;
  };
  for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-shot]'))) b.addEventListener('click', () => { setShots([...shots(), b.dataset.shot as ShotType]); if (navigator.vibrate) navigator.vibrate(10); paintShots(); });
  $('#undo')!.addEventListener('click', () => { setShots(shots().slice(0, -1)); paintShots(); });
  $('#end')!.addEventListener('click', () => {
    const s = shots(); if (!s.length) { toast('Log a few balls first'); return; }
    const counts = Object.fromEntries(SHOT_TYPES.map((t) => [t.id, s.filter((x) => x === t.id).length])) as Record<ShotType, number>;
    saveSession({ date: new Date().toISOString(), counts, total: s.length }); setShots([]); paintShots();
    toast('Session saved · ' + Math.round((counts.pure / s.length) * 100) + '% pure');
  });

  const paintQueue = () => {
    const q = queue(); const r = reps();
    $('#queue')!.innerHTML = q.length ? q.map((id) => { const d = DRILLS.find((x) => x.id === id); if (!d) return ''; const n = r[id] || 0;
      return '<li><div><a href="' + url('/drills/#' + d.id) + '" style="font-weight:700">' + d.name + '</a><div class="meter" style="margin-top:6px;max-width:220px"><span style="width:' + Math.min(100, (n / d.reps) * 100) + '%"></span></div><span class="mono" style="font-size:11px;color:var(--ink-3)">' + n + '/' + d.reps + ' reps · ' + d.minutes + ' min</span></div><button type="button" class="btn btn-ghost btn-xs" data-q="' + d.id + '">Done ✓</button></li>'; }).join('')
      : '<li style="display:block"><div class="empty">No drills queued. Add them from Diagnose or the Drill Studio.</div></li>';
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('[data-q]'))) b.addEventListener('click', () => { removeFromQueue(b.dataset.q || ''); paintQueue(); toast('Drill cleared from queue'); });
  };
  paintFeels(); paintShots(); paintQueue();
}
