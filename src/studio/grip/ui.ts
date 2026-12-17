/**
 * Minimal, framework-free Grip Studio UI (style picker, strength scrubber with detents, pressure gauge,
 * toggles, camera presets and live readouts). All styling lives in grip-studio.css (no inline styles).
 */
import { GripStudio, CAMERA_PRESETS, BUILD_STEPS, type GripReadout, type Handedness } from './grip-studio';
import { GRIPS, FULL_STYLES, PUTTER_STYLES, type GripId } from './grips';

export interface MountOptions {
  modelUrl: string;
  /** Which picker to show first: full swing, putter or chip (SW-GRIP-08/09 auto-selection from the club). */
  family?: 'full' | 'putter' | 'chip';
  grip?: GripId;
  handedness?: Handedness;
}
export interface MountedGripStudio { studio: GripStudio; root: HTMLElement; destroy(): void }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e;
};


const SVG_NS = 'http://www.w3.org/2000/svg';
const svg = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number> = {}, text?: string): SVGElementTagNameMap[K] => {
  const e = document.createElementNS(SVG_NS, tag) as SVGElementTagNameMap[K];
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text != null) e.textContent = text;
  return e;
};

/**
 * SW-GRIP-06 top-view ball-flight & face-tendency inset. The ball starts where the face points and curves by
 * face-to-path: Weak → face open → starts right, curves right (fade/slice); Strong → face closed → starts left,
 * curves left (draw/hook); RH. LH mirrors left/right. The address face stays square.
 */
function buildFlightInset() {
  const wrap = el('figure', 'gs-flight');
  const cap = el('figcaption', 'gs-flight__cap', 'Top view · impact tendency');
  const s = svg('svg', { viewBox: '0 0 220 150', role: 'img', class: 'gs-flight__svg' });
  const title = svg('title', {}, 'Top view of ball flight and clubface tendency');
  // ground + target line
  s.append(title, svg('rect', { x: 0, y: 0, width: 220, height: 150, rx: 10, class: 'gs-flight__bg' }));
  s.append(svg('line', { x1: 110, y1: 134, x2: 110, y2: 12, class: 'gs-flight__target' }));
  s.append(svg('text', { x: 110, y: 10, 'text-anchor': 'middle', class: 'gs-flight__lbl' }, 'target'));
  const flight = svg('path', { class: 'gs-flight__path', d: '' });
  const head = svg('polygon', { class: 'gs-flight__head', points: '' });
  const face = svg('g', { class: 'gs-flight__face' });
  face.append(svg('rect', { x: -17, y: -3, width: 34, height: 6, rx: 2, class: 'gs-flight__club' }));
  face.append(svg('line', { x1: 0, y1: 0, x2: 0, y2: -16, class: 'gs-flight__facenormal' }));
  const ball = svg('circle', { cx: 110, cy: 124, r: 5, class: 'gs-flight__ball' });
  s.append(flight, head, face, ball);
  s.append(svg('text', { x: 14, y: 144, class: 'gs-flight__side', 'data-side': 'left' }, 'left'));
  s.append(svg('text', { x: 206, y: 144, 'text-anchor': 'end', class: 'gs-flight__side', 'data-side': 'right' }, 'right'));
  const note = el('p', 'gs-flight__note');
  wrap.append(cap, s, note);
  const update = (r: GripReadout) => {
    const lh = r.handedness === 'LH';
    const putt = r.strengthLocked;
    const f = putt ? 0 : r.strength;                  // -1 weak … +1 strong
    const dir = (f > 0 ? -1 : 1) * (lh ? -1 : 1);     // screen direction of the miss (+1 = screen right)
    const mag = Math.abs(f);
    const faceDeg = -f * 22 * (lh ? -1 : 1);          // drawn face angle (exaggerated for legibility)
    face.setAttribute('transform', `translate(110 124) rotate(${faceDeg.toFixed(1)})`);
    // start line follows the face; curve continues the same way (face-to-path)
    const x0 = 110, y0 = 120;
    const sx = dir * mag * 26, cx = dir * mag * 62;
    const y1 = 66;
    const x2 = x0 + cx, y2 = 20;
    flight.setAttribute('d', mag < 0.04 ? `M${x0} ${y0} L${x0} ${y2}` : `M${x0} ${y0} Q${(x0 + sx).toFixed(1)} ${y1} ${x2.toFixed(1)} ${y2}`);
    const hx = mag < 0.04 ? x0 : x2;
    head.setAttribute('points', `${hx - 5},${y2 + 8} ${hx + 5},${y2 + 8} ${hx},${y2 - 1}`);
    const side = (screenRight: boolean) => (screenRight ? 'right' : 'left');
    let txt: string;
    if (putt) txt = 'Putter: palms face each other, face stays square through impact.';
    else if (mag < 0.08) txt = 'Neutral: face tends to be square at impact · starts on line.';
    else {
      const open = f < 0;
      const shape = mag > 0.66 ? (open ? 'fade / slice' : 'draw / hook') : (open ? 'fade' : 'draw');
      const sd = side(dir > 0);
      txt = `${open ? 'Weak' : 'Strong'} grip tends to leave the face ${open ? 'open' : 'closed'} · starts ${sd}, curves ${sd} (${shape}).`;
    }
    note.textContent = txt;
    s.setAttribute('aria-label', txt);
  };
  return { wrap, update };
}

export async function mountGripStudio(container: HTMLElement, opts: MountOptions): Promise<MountedGripStudio> {
  const root = el('section', 'gs'); root.setAttribute('aria-label', '3D grip studio');
  const stage = el('div', 'gs-stage'); const canvas = el('canvas', 'gs-canvas');
  canvas.setAttribute('aria-label', 'Orbitable 3D hands on the golf grip. Drag to orbit, pinch or scroll to zoom up to 3x.');
  stage.append(canvas);
  const panel = el('div', 'gs-panel');
  root.append(stage, panel); container.append(root);

  const family = opts.family ?? (opts.grip ? GRIPS[opts.grip].family : 'full');
  const first: GripId = opts.grip ?? (family === 'putter' ? 'reverse_overlap' : family === 'chip' ? 'choke_down' : 'interlock');

  // --- pickers
  const famRow = el('div', 'gs-seg'); famRow.setAttribute('role', 'tablist');
  const styleRow = el('div', 'gs-seg gs-seg--wrap');
  const fams: [string, 'full' | 'putter' | 'chip'][] = [['Full swing', 'full'], ['Putter', 'putter'], ['Chip', 'chip']];
  const famBtns = fams.map(([label, f]) => { const b = el('button', 'gs-btn', label); b.type = 'button'; b.dataset.family = f; famRow.append(b); return b; });

  // --- strength
  const strWrap = el('div', 'gs-field');
  const strLabel = el('label', 'gs-label', 'Grip strength'); strLabel.htmlFor = 'gs-strength';
  const str = el('input', 'gs-range'); str.type = 'range'; str.id = 'gs-strength'; str.min = '-1'; str.max = '1'; str.step = '0.01';
  str.setAttribute('list', 'gs-detents');
  const dl = el('datalist'); dl.id = 'gs-detents'; for (const v of ['-1', '0', '1']) { const o = el('option'); o.value = v; dl.append(o); }
  const ticks = el('div', 'gs-ticks'); for (const t of ['Weak', 'Neutral', 'Strong']) ticks.append(el('span', '', t));
  const strNote = el('p', 'gs-note');
  strWrap.append(strLabel, str, dl, ticks, strNote);

  // --- pressure
  const prWrap = el('div', 'gs-field');
  const prLabel = el('label', 'gs-label'); prLabel.htmlFor = 'gs-pressure';
  const pr = el('input', 'gs-range gs-range--pressure'); pr.type = 'range'; pr.id = 'gs-pressure'; pr.min = '1'; pr.max = '10'; pr.step = '0.5';
  const prCue = el('p', 'gs-cue'); const prWarn = el('p', 'gs-warn', 'Soft forearms.');
  prWrap.append(prLabel, pr, prCue, prWarn);

  // --- toggles
  const tog = el('div', 'gs-toggles');
  const mk = (label: string, on: boolean, fn: (v: boolean) => void) => {
    const l = el('label', 'gs-toggle'); const i = el('input'); i.type = 'checkbox'; i.checked = on;
    i.addEventListener('change', () => fn(i.checked)); l.append(i, el('span', '', label)); tog.append(l); return i;
  };

  // --- views
  const views = el('div', 'gs-seg gs-seg--wrap');
  // --- readouts
  const out = el('dl', 'gs-readout');
  const rows: Record<string, HTMLElement> = {};
  for (const [k, t] of [['knuckles', 'Lead knuckles'], ['vLead', 'Lead V points to'], ['vTrail', 'Trail V points to'], ['palm', 'Trail palm faces'],
    ['face', 'Clubface'], ['zoom', 'Zoom']] as const) {
    out.append(el('dt', '', t)); const dd = el('dd'); rows[k] = dd; out.append(dd);
  }
  const chip = el('p', 'gs-chip'); const callout = el('p', 'gs-callout', "Style is comfort. Where the V's point controls the face.");
  const feel = el('p', 'gs-feel');

  // --- SW-GRIP-06 flight inset
  const flight = buildFlightInset();

  // --- SW-GRIP-03 build sequence controls
  const buildBox = el('div', 'gs-build');
  const buildRow = el('div', 'gs-seg gs-seg--wrap');
  const bStart = el('button', 'gs-btn', 'Build grip'); bStart.type = 'button';
  const bPrev = el('button', 'gs-btn', '‹ Prev'); bPrev.type = 'button'; bPrev.setAttribute('aria-label', 'Previous build step');
  const bPlay = el('button', 'gs-btn', 'Play'); bPlay.type = 'button';
  const bNext = el('button', 'gs-btn', 'Next ›'); bNext.type = 'button'; bNext.setAttribute('aria-label', 'Next build step');
  const bExit = el('button', 'gs-btn', 'Done'); bExit.type = 'button';
  buildRow.append(bStart, bPrev, bPlay, bNext, bExit);
  const buildText = el('p', 'gs-build__text', 'Watch the grip built step by step.');
  const buildDots = el('div', 'gs-build__dots');
  const dots = BUILD_STEPS.map((_, i) => { const d = el('button', 'gs-build__dot', String(i + 1)); d.type = 'button'; d.setAttribute('aria-label', `Build step ${i + 1}`); d.addEventListener('click', () => studio.setBuildStep(i + 1)); buildDots.append(d); return d; });
  buildBox.append(buildRow, buildDots, buildText);
  const syncBuild = (r: GripReadout) => {
    const active = r.build !== null;
    buildBox.classList.toggle('gs-build--active', active);
    for (const b of [bPrev, bPlay, bNext, bExit]) b.hidden = !active;
    bStart.hidden = active;
    bPlay.textContent = r.buildPlaying ? 'Pause' : 'Play';
    const step = active ? Math.min(4, Math.floor((r.build ?? 0) + 1e-6) + 1) : 0;
    dots.forEach((d, i) => d.setAttribute('aria-current', String(active && i + 1 === step)));
    buildText.textContent = active ? `Step ${step} of 4: ${BUILD_STEPS[step - 1]}` : 'Watch the grip built step by step.';
  };

  panel.append(famRow, styleRow, chip, strWrap, flight.wrap, prWrap, tog, views, buildBox, out, feel, callout);

  let studio!: GripStudio;
  const render = (r: GripReadout) => {
    const g = GRIPS[r.grip];
    str.disabled = r.strengthLocked; str.value = String(r.strength);
    strNote.textContent = r.strengthLocked ? 'Putter grips stay neutral: palms face each other, parallel to the putter face.'
      : `Both hands turn ${Math.abs(r.rotationDeg).toFixed(0)}° around the handle${r.rotationDeg ? (r.rotationDeg > 0 ? ' (stronger)' : ' (weaker)') : ''}. The shaft and clubface never move.`;
    prLabel.textContent = `Grip pressure ${r.pressure}/10`; pr.value = String(r.pressure);
    prCue.textContent = r.cue; root.classList.toggle('gs--tense', r.pressure >= 7);
    rows.knuckles.textContent = r.strengthLocked ? 'n/a (putter)' : r.knuckleLabel;
    rows.vLead.textContent = r.strengthLocked ? 'Thumbs straight down the flat top' : r.vLead;
    rows.vTrail.textContent = r.strengthLocked ? 'Thumbs straight down the flat top' : r.vTrail;
    rows.palm.textContent = r.strengthLocked ? 'Lead palm (parallel to the face)' : r.trailPalm;
    rows.face.textContent = `Address 0° (fixed) · ${r.faceLabel}`;
    rows.zoom.textContent = `${r.zoom.toFixed(1)}×`;
    flight.update(r); syncBuild(r);
    chip.textContent = g.chip; feel.textContent = `Feel: “${g.feel}” Real: “${g.real}”`;
    famBtns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.family === g.family)));
    styleRow.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.grip === r.grip)));
  };
  const styles = (f: 'full' | 'putter' | 'chip') => {
    styleRow.replaceChildren();
    const ids: GripId[] = f === 'putter' ? PUTTER_STYLES : f === 'chip' ? ['choke_down'] : FULL_STYLES;
    for (const id of ids) {
      const b = el('button', 'gs-btn', GRIPS[id].short); b.type = 'button'; b.dataset.grip = id;
      b.addEventListener('click', () => { studio.setGrip(id); render(studio.readout()); }); styleRow.append(b);
    }
  };
  famBtns.forEach((b) => b.addEventListener('click', () => {
    const f = b.dataset.family as 'full' | 'putter' | 'chip'; styles(f);
    studio.setGrip(f === 'putter' ? 'reverse_overlap' : f === 'chip' ? 'choke_down' : 'interlock'); render(studio.readout());
  }));
  styles(family);

  studio = new GripStudio({ canvas, modelUrl: opts.modelUrl, grip: first, handedness: opts.handedness, onChange: (r) => render(r) });
  str.addEventListener('input', () => studio.setStrength(Number(str.value)));
  str.addEventListener('change', () => {           // snap to the nearest detent when close
    const v = Number(str.value); const d = [-1, 0, 1].find((x) => Math.abs(x - v) < 0.08);
    if (d !== undefined) studio.setStrength(d);
  });
  pr.addEventListener('input', () => studio.setPressure(Number(pr.value)));
  mk('Cutaway shaft', false, (v) => studio.setCutaway(v));
  mk('Pressure heatmap', true, (v) => studio.setHeatmap(v));
  mk('V sightlines', true, (v) => studio.setSightlines(v));
  mk('Knuckle highlight', true, (v) => studio.setKnuckles(v));
  mk('Left-handed', opts.handedness === 'LH', (v) => studio.setHandedness(v ? 'LH' : 'RH'));
  for (const p of CAMERA_PRESETS) {
    const b = el('button', 'gs-btn gs-btn--view', p.label); b.type = 'button';
    b.addEventListener('click', () => studio.setView(p.id)); views.append(b);
  }
  bStart.addEventListener('click', () => { studio.setBuildStep(1); });
  bPrev.addEventListener('click', () => studio.stepBuild(-1));
  bNext.addEventListener('click', () => studio.stepBuild(1));
  bPlay.addEventListener('click', () => { if (studio.buildPlaying) studio.pauseBuildSequence(); else studio.playBuildSequence(); });
  bExit.addEventListener('click', () => studio.exitBuildSequence());
  await studio.load();
  render(studio.readout());
  return { studio, root, destroy: () => { studio.dispose(); root.remove(); } };
}
