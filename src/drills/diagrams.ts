/**
 * Drills tab — hand-built SVG setup diagrams generated from data (Drills engineer).
 * One visual language for all 24 drills: warm mat, dashed target line with arrow to the right (RH),
 * white ball, ink feet outlines, gold props, emerald contact/path marks, vermilion "don't touch" marks.
 * Overhead by default; a few body-posture drills use a down-the-line or face-on side schematic.
 * LH mirrors the geometry (scale -1 about the viewBox centre); labels are drawn after mirroring so text stays upright.
 */
import type { Hand } from '../lib/dplane.ts';
import type { PropKind } from '../content/drills.ts';

export const VB_W = 320;
export const VB_H = 200;

type El =
  | { t: 'ball'; x: number; y: number; k?: string; tee?: boolean }
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; k?: string; tone?: Tone; dash?: boolean; arrow?: boolean; w?: number }
  | { t: 'towel'; x: number; y: number; w: number; h: number; k?: string }
  | { t: 'stick'; x1: number; y1: number; x2: number; y2: number; k?: string }
  | { t: 'tee'; x: number; y: number; k?: string }
  | { t: 'marker'; x: number; y: number; k?: string }
  | { t: 'coin'; x: number; y: number; k?: string }
  | { t: 'headcover'; x: number; y: number; r?: number; k?: string }
  | { t: 'foot'; x: number; y: number; a?: number; k?: string }
  | { t: 'club'; x: number; y: number; a?: number; len?: number; head?: 'iron' | 'putter' | 'driver' | 'wedge'; k?: string }
  | { t: 'chair'; x: number; y: number; k?: string; flip?: boolean }
  | { t: 'mirror'; x: number; y: number; w?: number; h?: number; k?: string }
  | { t: 'path'; d: string; k?: string; tone?: Tone; arrow?: boolean; dash?: boolean }
  | { t: 'ring'; x: number; y: number; r?: number; k?: string; tone?: Tone }
  | { t: 'arc'; cx: number; cy: number; r: number; a0: number; a1: number; k?: string; tone?: Tone }
  | { t: 'dot'; x: number; y: number; k?: string; tone?: Tone }
  | { t: 'hole'; x: number; y: number; k?: string }
  | { t: 'dim'; x1: number; x2: number; y: number; text: string; k?: string }
  | { t: 'hand'; x: number; y: number; k?: string; off?: boolean }
  | { t: 'grip'; x: number; y: number; a?: number; len?: number; k?: string; split?: boolean }
  | { t: 'body'; view: 'dtl' | 'face'; x: number; y: number; k?: string; tilt?: number }
  | { t: 'label'; x: number; y: number; text: string; k?: string; anchor?: 'start' | 'middle' | 'end' };

type Tone = 'ink' | 'ideal' | 'fault' | 'gold' | 'muted';

interface Scene { els: El[]; /** element keys highlighted by setup step 1, 2, 3 */ steps: [string[], string[], string[]]; }

const n = (v: number) => (Math.round(v * 10) / 10).toString();
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const toneCls = (t?: Tone) => ' dr-t-' + (t ?? 'ink');

function el(e: El): string {
  const k = 'k' in e && e.k ? ' data-k="' + e.k + '"' : '';
  switch (e.t) {
    case 'ball': {
      const tee = e.tee ? '<path class="dr-tee-peg" d="M' + n(e.x - 3) + ' ' + n(e.y + 6) + 'h6l-3 7z"/>' : '';
      return '<g class="dr-e dr-ball"' + k + '>' + tee + '<circle cx="' + n(e.x) + '" cy="' + n(e.y) + '" r="6.5" class="dr-ball-c"/>' +
        '<circle cx="' + n(e.x - 2) + '" cy="' + n(e.y - 2) + '" r="0.9" class="dr-dimple"/><circle cx="' + n(e.x + 1.6) + '" cy="' + n(e.y + 1.4) + '" r="0.9" class="dr-dimple"/></g>';
    }
    case 'line': {
      const arrow = e.arrow ? arrowHead(e.x2, e.y2, Math.atan2(e.y2 - e.y1, e.x2 - e.x1)) : '';
      return '<g class="dr-e dr-line' + toneCls(e.tone) + (e.dash ? ' dr-dash' : '') + '"' + k + '><line x1="' + n(e.x1) + '" y1="' + n(e.y1) + '" x2="' + n(e.x2) + '" y2="' + n(e.y2) + '"/>' + arrow + '</g>';
    }
    case 'towel':
      return '<g class="dr-e dr-towel"' + k + '><rect x="' + n(e.x) + '" y="' + n(e.y) + '" width="' + n(e.w) + '" height="' + n(e.h) + '" rx="4" class="dr-towel-r"/>' +
        '<path class="dr-towel-fold" d="M' + n(e.x + 4) + ' ' + n(e.y + e.h * 0.36) + 'H' + n(e.x + e.w - 4) + 'M' + n(e.x + 4) + ' ' + n(e.y + e.h * 0.68) + 'H' + n(e.x + e.w - 4) + '"/></g>';
    case 'stick':
      return '<g class="dr-e dr-stick"' + k + '><line x1="' + n(e.x1) + '" y1="' + n(e.y1) + '" x2="' + n(e.x2) + '" y2="' + n(e.y2) + '" class="dr-stick-edge"/><line x1="' + n(e.x1) + '" y1="' + n(e.y1) + '" x2="' + n(e.x2) + '" y2="' + n(e.y2) + '" class="dr-stick-core"/></g>';
    case 'tee':
      return '<g class="dr-e dr-tee"' + k + '><circle cx="' + n(e.x) + '" cy="' + n(e.y) + '" r="4.2" class="dr-tee-c"/><circle cx="' + n(e.x) + '" cy="' + n(e.y) + '" r="1.4" class="dr-tee-dot"/></g>';
    case 'marker':
      return '<g class="dr-e dr-marker"' + k + '><circle cx="' + n(e.x) + '" cy="' + n(e.y) + '" r="5" class="dr-marker-c"/></g>';
    case 'coin':
      return '<g class="dr-e dr-coin"' + k + '><circle cx="' + n(e.x) + '" cy="' + n(e.y) + '" r="5.2" class="dr-coin-c"/><circle cx="' + n(e.x) + '" cy="' + n(e.y) + '" r="3" class="dr-coin-in"/></g>';
    case 'headcover': {
      const r = e.r ?? 11;
      return '<g class="dr-e dr-hc"' + k + '><rect x="' + n(e.x - r) + '" y="' + n(e.y - r * 0.8) + '" width="' + n(r * 2) + '" height="' + n(r * 1.6) + '" rx="' + n(r * 0.7) + '" class="dr-hc-r"/>' +
        '<path class="dr-hc-knit" d="M' + n(e.x - r * 0.55) + ' ' + n(e.y) + 'h' + n(r * 1.1) + '"/></g>';
    }
    case 'foot': {
      const a = e.a ?? 0;
      return '<g class="dr-e dr-foot"' + k + ' transform="translate(' + n(e.x) + ' ' + n(e.y) + ') rotate(' + n(a) + ')"><path class="dr-foot-p" d="M-5.5 -14c0-4 11-4 11 0 0 6-1 9-1.5 14-.3 4 1 8 1 11 0 4-9 4-9 0 0-3 1-7 1-11C-4.5-5-5.5-8-5.5-14z"/></g>';
    }
    case 'club': {
      const a = e.a ?? 0, len = e.len ?? 44, head = e.head ?? 'iron';
      let h = '';
      if (head === 'putter') h = '<rect x="-4" y="-12" width="8" height="24" rx="2.5" class="dr-club-h"/>';
      else if (head === 'driver') h = '<ellipse cx="1" cy="0" rx="11" ry="9" class="dr-club-h"/>';
      else if (head === 'wedge') h = '<path d="M-3 -10h7c3 0 4 3 4 8v6c0 4-2 6-5 6h-6z" class="dr-club-h"/>';
      else h = '<path d="M-3 -11h6c3 0 5 3 5 9v5c0 5-2 8-5 8h-6z" class="dr-club-h"/>';
      // club drawn with head at origin, shaft going down toward the golfer (+y rotated by a)
      return '<g class="dr-e dr-club"' + k + ' transform="translate(' + n(e.x) + ' ' + n(e.y) + ') rotate(' + n(a) + ')"><line x1="0" y1="6" x2="0" y2="' + n(len) + '" class="dr-club-shaft"/>' + h + '</g>';
    }
    case 'chair': {
      const f = e.flip ? -1 : 1;
      return '<g class="dr-e dr-chair"' + k + ' transform="translate(' + n(e.x) + ' ' + n(e.y) + ') scale(' + f + ' 1)"><path class="dr-chair-p" d="M0 0V-58M0 -28H36M36 -28V0M0 -50H5"/></g>';
    }
    case 'mirror': {
      const w = e.w ?? 34, h = e.h ?? 22;
      return '<g class="dr-e dr-mirror"' + k + '><rect x="' + n(e.x - w / 2) + '" y="' + n(e.y - h / 2) + '" width="' + n(w) + '" height="' + n(h) + '" rx="4" class="dr-mirror-r"/><path class="dr-mirror-shine" d="M' + n(e.x - w / 2 + 6) + ' ' + n(e.y + h / 2 - 5) + 'l' + n(w * 0.3) + ' ' + n(-h + 10) + '"/></g>';
    }
    case 'path': {
      let arrow = '';
      if (e.arrow) {
        const nums = (e.d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        const hEnd = /H\s*(-?\d+(?:\.\d+)?)\s*$/.exec(e.d);
        if (hEnd && nums.length >= 3) {
          const ex = Number(hEnd[1]), sx = nums[0];
          arrow = arrowHead(ex, nums[1], ex >= sx ? 0 : Math.PI);
        } else if (nums.length >= 4) {
          const ex = nums[nums.length - 2], ey = nums[nums.length - 1];
          const px = nums[nums.length - 4], py = nums[nums.length - 3];
          arrow = arrowHead(ex, ey, Math.atan2(ey - py, ex - px));
        }
      }
      return '<g class="dr-e dr-path' + toneCls(e.tone) + (e.dash ? ' dr-dash' : '') + '"' + k + '><path d="' + e.d + '"/>' + arrow + '</g>';
    }
    case 'ring':
      return '<g class="dr-e dr-ring' + toneCls(e.tone) + '"' + k + '><circle cx="' + n(e.x) + '" cy="' + n(e.y) + '" r="' + n(e.r ?? 13) + '"/></g>';
    case 'arc': {
      const p = (a: number) => [e.cx + e.r * Math.cos((a * Math.PI) / 180), e.cy + e.r * Math.sin((a * Math.PI) / 180)];
      const [x0, y0] = p(e.a0), [x1, y1] = p(e.a1);
      const large = Math.abs(e.a1 - e.a0) > 180 ? 1 : 0, sweep = e.a1 > e.a0 ? 1 : 0;
      return '<g class="dr-e dr-arc' + toneCls(e.tone) + '"' + k + '><path d="M' + n(x0) + ' ' + n(y0) + 'A' + n(e.r) + ' ' + n(e.r) + ' 0 ' + large + ' ' + sweep + ' ' + n(x1) + ' ' + n(y1) + '"/></g>';
    }
    case 'dot':
      return '<g class="dr-e dr-dot' + toneCls(e.tone) + '"' + k + '><circle cx="' + n(e.x) + '" cy="' + n(e.y) + '" r="3.2"/></g>';
    case 'hole':
      return '<g class="dr-e dr-hole"' + k + '><ellipse cx="' + n(e.x) + '" cy="' + n(e.y) + '" rx="7" ry="5.5" class="dr-hole-c"/><line x1="' + n(e.x) + '" y1="' + n(e.y) + '" x2="' + n(e.x) + '" y2="' + n(e.y - 26) + '" class="dr-flag-pole"/><path class="dr-flag" d="M' + n(e.x) + ' ' + n(e.y - 26) + 'l12 4-12 4z"/></g>';
    case 'dim':
      return '<g class="dr-e dr-dim"' + k + '><line x1="' + n(e.x1) + '" y1="' + n(e.y) + '" x2="' + n(e.x2) + '" y2="' + n(e.y) + '"/><line x1="' + n(e.x1) + '" y1="' + n(e.y - 4) + '" x2="' + n(e.x1) + '" y2="' + n(e.y + 4) + '"/><line x1="' + n(e.x2) + '" y1="' + n(e.y - 4) + '" x2="' + n(e.x2) + '" y2="' + n(e.y + 4) + '"/></g>';
    case 'hand':
      return '<g class="dr-e dr-hand' + (e.off ? ' dr-hand-off' : '') + '"' + k + '><circle cx="' + n(e.x) + '" cy="' + n(e.y) + '" r="7" class="dr-hand-c"/>' + (e.off ? '<path class="dr-hand-x" d="M' + n(e.x - 9) + ' ' + n(e.y + 9) + 'l18-18"/>' : '') + '</g>';
    case 'grip': {
      const a = e.a ?? 0, len = e.len ?? 70;
      const split = e.split ? '<line x1="-5" y1="' + n(len * 0.5) + '" x2="5" y2="' + n(len * 0.5) + '" class="dr-grip-gap"/>' : '';
      return '<g class="dr-e dr-grip"' + k + ' transform="translate(' + n(e.x) + ' ' + n(e.y) + ') rotate(' + n(a) + ')"><rect x="-5" y="0" width="10" height="' + n(len) + '" rx="5" class="dr-grip-r"/>' + split + '</g>';
    }
    case 'body': return body(e);
    case 'label': return ''; // drawn upright after mirroring (see diagramSvg)
  }
}

function arrowHead(x: number, y: number, ang: number): string {
  const a = ang, s = 7;
  const p = (da: number) => [x - s * Math.cos(a + da), y - s * Math.sin(a + da)];
  const [x1, y1] = p(0.45), [x2, y2] = p(-0.45);
  return '<path class="dr-arrow" d="M' + n(x1) + ' ' + n(y1) + 'L' + n(x) + ' ' + n(y) + 'L' + n(x2) + ' ' + n(y2) + '"/>';
}

/** Simple posture schematic (not a figure render): head, spine, hips, legs — used for posture drills. */
function body(e: Extract<El, { t: 'body' }>): string {
  const k = e.k ? ' data-k="' + e.k + '"' : '';
  if (e.view === 'dtl') {
    // down the line: golfer seen from behind, bent forward toward the ball on the left
    const tilt = e.tilt ?? 0;
    return '<g class="dr-e dr-body"' + k + ' transform="translate(' + n(e.x) + ' ' + n(e.y) + ')">' +
      '<path class="dr-body-leg" d="M0 0c-2-18-4-30-8-44"/>' +
      '<path class="dr-body-spine" d="M-8 -44C-20 -58 -36 -70 -50 -80" transform="rotate(' + n(tilt) + ' -8 -44)"/>' +
      '<circle class="dr-body-head" cx="-58" cy="-86" r="9" transform="rotate(' + n(tilt) + ' -8 -44)"/>' +
      '<path class="dr-body-arm" d="M-44 -76C-52 -60 -58 -44 -60 -24"/>' +
      '<circle class="dr-body-hip" cx="-8" cy="-44" r="7"/></g>';
  }
  // face-on: golfer facing viewer, feet on ground
  return '<g class="dr-e dr-body"' + k + ' transform="translate(' + n(e.x) + ' ' + n(e.y) + ')">' +
    '<path class="dr-body-leg" d="M-14 0l4-34M14 0l-4-34"/><path class="dr-body-spine" d="M-12 -34h24l-3-34h-18z"/>' +
    '<circle class="dr-body-head" cx="0" cy="-80" r="9"/><path class="dr-body-arm" d="M-10 -64C-22 -52 -16 -40 0 -34M10 -64C22 -52 16 -40 0 -34"/></g>';
}

// ------------------------------------------------------------------ scene helpers
const feetOH = (cx = 160, y = 150, gap = 46, k = 'feet'): El[] => [
  { t: 'foot', x: cx + gap / 2, y, k }, { t: 'foot', x: cx - gap / 2, y, k },
];
const targetOH = (y = 84): El[] => [{ t: 'line', x1: 26, y1: y, x2: 296, y2: y, tone: 'muted', dash: true, arrow: true, k: 'target' }];

const SCENES: Record<string, Scene> = {
  'towel-behind-ball': {
    els: [...targetOH(), { t: 'towel', x: 62, y: 70, w: 66, h: 28, k: 'towel' }, { t: 'ball', x: 160, y: 84 },
      { t: 'path', d: 'M96 84C120 96 142 90 160 84C190 74 220 58 262 44', tone: 'ideal', arrow: true, k: 'swing' },
      { t: 'dim', x1: 128, x2: 154, y: 108, text: '4–6 in', k: 'towel' }, ...feetOH(), { t: 'club', x: 160, y: 84, a: 0, len: 62, k: 'club' }],
    steps: [['towel'], ['towel', 'ball'], ['swing']],
  },
  'headcover-under-arm': {
    els: [{ t: 'body', view: 'face', x: 160, y: 176, k: 'body' }, { t: 'headcover', x: 136, y: 118, r: 10, k: 'hc' },
      { t: 'arc', cx: 160, cy: 140, r: 74, a0: 200, a1: 340, tone: 'ideal', k: 'arc' }, { t: 'ball', x: 160, y: 150 - 0, k: 'ball' }].filter((e) => !(e.t === 'ball')) as El[],
    steps: [['hc'], ['arc'], ['hc', 'arc']],
  },
  'alignment-gate': {
    els: [...targetOH(), { t: 'stick', x1: 96, y1: 60, x2: 236, y2: 60, k: 'out' }, { t: 'stick', x1: 96, y1: 112, x2: 236, y2: 112, k: 'in' },
      { t: 'ball', x: 160, y: 84 }, { t: 'path', d: 'M70 118C100 104 128 92 160 84C196 76 222 75 252 75', tone: 'ideal', arrow: true, k: 'path' },
      { t: 'club', x: 160, y: 84, a: 0, len: 60, k: 'club' }, ...feetOH(160, 160)],
    steps: [['out'], ['in'], ['path', 'out', 'in']],
  },
  'step-through': {
    els: [...targetOH(), { t: 'ball', x: 160, y: 84 }, ...feetOH(),
      { t: 'foot', x: 196, y: 150, a: -18, k: 'step' }, { t: 'path', d: 'M136 160C150 176 176 176 194 162', tone: 'ideal', arrow: true, k: 'step' },
      { t: 'dot', x: 182, y: 86, tone: 'ideal', k: 'divot' }, { t: 'club', x: 160, y: 84, a: 0, len: 60, k: 'club' }],
    steps: [['feet', 'ball'], ['step'], ['step', 'divot']],
  },
  'nine-to-three': {
    els: [{ t: 'body', view: 'face', x: 160, y: 178, k: 'body' }, { t: 'arc', cx: 160, cy: 142, r: 62, a0: 180, a1: 270, tone: 'ideal', k: 'back' },
      { t: 'arc', cx: 160, cy: 142, r: 62, a0: 270, a1: 360, tone: 'ideal', k: 'through' },
      { t: 'line', x1: 160, y1: 142, x2: 98, y2: 142, tone: 'muted', k: 'back' }, { t: 'line', x1: 160, y1: 142, x2: 160, y2: 80, tone: 'muted', k: 'top' },
      { t: 'line', x1: 160, y1: 142, x2: 222, y2: 142, tone: 'muted', k: 'through' }, { t: 'ball', x: 160, y: 172, k: 'ball' }],
    steps: [['ball', 'body'], ['back', 'through'], ['back', 'through']],
  },
  'pump-and-go': {
    els: [{ t: 'line', x1: 20, y1: 170, x2: 300, y2: 170, tone: 'muted', k: 'ground' }, { t: 'ball', x: 196, y: 163, k: 'ball' },
      { t: 'path', d: 'M196 160C176 120 150 70 128 30', tone: 'muted', dash: true, k: 'top' },
      { t: 'path', d: 'M128 30C140 70 150 110 150 128', tone: 'gold', arrow: true, k: 'pump' },
      { t: 'path', d: 'M150 128C136 104 132 86 134 70', tone: 'gold', arrow: true, k: 'pump' },
      { t: 'path', d: 'M134 70C150 110 172 150 196 162C226 170 256 160 286 140', tone: 'ideal', arrow: true, k: 'go' }],
    steps: [['top'], ['pump'], ['go']],
  },
  'split-hand': {
    els: [{ t: 'grip', x: 160, y: 26, len: 140, k: 'grip', split: true },
      { t: 'hand', x: 160, y: 52, k: 'lead' }, { t: 'hand', x: 160, y: 118, k: 'trail' },
      { t: 'path', d: 'M214 52V118', tone: 'gold', k: 'gap' }, { t: 'arc', cx: 160, cy: 86, r: 46, a0: -60, a1: 60, tone: 'ideal', k: 'roll' }],
    steps: [['trail', 'gap'], ['grip'], ['roll']],
  },
  'tee-line': {
    els: [...targetOH(), { t: 'line', x1: 160, y1: 30, x2: 160, y2: 140, tone: 'ink', k: 'line' }, { t: 'ball', x: 160, y: 84 },
      { t: 'tee', x: 182, y: 72, k: 'tees' }, { t: 'tee', x: 184, y: 84, k: 'tees' }, { t: 'tee', x: 182, y: 96, k: 'tees' },
      { t: 'path', d: 'M178 84C196 84 214 82 236 78', tone: 'ideal', arrow: true, k: 'brush' }, ...feetOH(), { t: 'club', x: 160, y: 84, a: 0, len: 60, k: 'club' }],
    steps: [['line'], ['ball', 'tees'], ['tees', 'brush']],
  },
  'feet-together': {
    els: [...targetOH(), { t: 'ball', x: 160, y: 84 }, { t: 'foot', x: 166, y: 150, k: 'feet' }, { t: 'foot', x: 154, y: 150, k: 'feet' },
      { t: 'arc', cx: 160, cy: 118, r: 40, a0: 20, a1: 160, tone: 'ideal', k: 'turn' }, { t: 'club', x: 160, y: 84, a: 0, len: 50, k: 'club' }],
    steps: [['feet', 'ball'], ['turn'], ['feet']],
  },
  'pause-top': {
    els: [{ t: 'line', x1: 20, y1: 172, x2: 300, y2: 172, tone: 'muted', k: 'ground' }, { t: 'ball', x: 160, y: 165, k: 'ball' },
      { t: 'path', d: 'M160 162C120 140 90 90 104 40', tone: 'muted', k: 'back' }, { t: 'ring', x: 104, y: 40, r: 12, tone: 'gold', k: 'pause' },
      { t: 'path', d: 'M104 40C110 90 134 140 160 164C190 176 226 166 262 140', tone: 'ideal', arrow: true, k: 'down' },
      { t: 'dot', x: 128, y: 120, tone: 'ideal', k: 'hip' }],
    steps: [['ball'], ['pause', 'back'], ['down', 'hip']],
  },
  'chair-hips': {
    els: [{ t: 'line', x1: 16, y1: 176, x2: 304, y2: 176, tone: 'muted', k: 'ground' }, { t: 'chair', x: 236, y: 176, flip: true, k: 'chair' },
      { t: 'body', view: 'dtl', x: 214, y: 176, k: 'body' }, { t: 'ball', x: 118, y: 170, k: 'ball' },
      { t: 'dot', x: 206, y: 132, tone: 'ideal', k: 'seat' }],
    steps: [['chair'], ['seat', 'chair'], ['seat', 'body']],
  },
  'lead-arm': {
    els: [...targetOH(), { t: 'ball', x: 160, y: 84 }, ...feetOH(160, 150, 36), { t: 'club', x: 160, y: 84, a: 0, len: 60, head: 'wedge', k: 'club' },
      { t: 'hand', x: 166, y: 134, k: 'lead' }, { t: 'hand', x: 112, y: 160, k: 'trail', off: true },
      { t: 'arc', cx: 160, cy: 84, r: 56, a0: 150, a1: 30, tone: 'ideal', k: 'arc' }],
    steps: [['club'], ['trail', 'lead'], ['arc']],
  },
  'driver-tilt': {
    els: [{ t: 'line', x1: 16, y1: 176, x2: 304, y2: 176, tone: 'muted', k: 'ground' }, { t: 'ball', x: 108, y: 160, tee: true, k: 'ball' },
      { t: 'club', x: 121, y: 164, a: 206, len: 74, head: 'driver', k: 'club' },
      { t: 'body', view: 'face', x: 214, y: 176, k: 'body' }, { t: 'line', x1: 190, y1: 104, x2: 240, y2: 114, tone: 'gold', k: 'tilt' },
      { t: 'path', d: 'M70 172C90 170 106 162 122 156C150 146 180 138 214 132', tone: 'ideal', arrow: true, k: 'up' }],
    steps: [['ball'], ['ball', 'body'], ['tilt', 'up']],
  },
  'toe-up-chip': {
    els: [...targetOH(), { t: 'ball', x: 146, y: 84 }, ...feetOH(160, 146, 30), { t: 'club', x: 146, y: 84, a: 0, len: 56, head: 'wedge', k: 'club' },
      { t: 'arc', cx: 146, cy: 84, r: 50, a0: 160, a1: 20, tone: 'ideal', k: 'arc' }, { t: 'dot', x: 176, y: 150, tone: 'ideal', k: 'weight' }],
    steps: [['club', 'feet'], ['ball', 'weight'], ['arc']],
  },
  'shank-gate': {
    els: [...targetOH(), { t: 'ball', x: 160, y: 84 }, { t: 'club', x: 160, y: 70, a: 0, len: 64, head: 'wedge', k: 'club' },
      { t: 'tee', x: 160, y: 48, k: 'gate' }, { t: 'ring', x: 160, y: 48, r: 10, tone: 'fault', k: 'gate' },
      { t: 'path', d: 'M80 84C110 84 140 84 160 84C196 84 230 82 270 78', tone: 'ideal', arrow: true, k: 'path' }, ...feetOH(160, 160)],
    steps: [['ball', 'gate'], ['club'], ['gate', 'path']],
  },
  'putting-gate': {
    els: [...targetOH(100), { t: 'ball', x: 110, y: 100 }, { t: 'club', x: 92, y: 100, a: -90, len: 40, head: 'putter', k: 'putter' },
      { t: 'tee', x: 128, y: 82, k: 'gate' }, { t: 'tee', x: 128, y: 118, k: 'gate' }, { t: 'coin', x: 186, y: 100, k: 'coin' },
      { t: 'hole', x: 280, y: 100, k: 'hole' }, { t: 'path', d: 'M118 100H270', tone: 'ideal', arrow: true, k: 'roll' }],
    steps: [['gate', 'putter'], ['coin'], ['gate', 'coin', 'roll']],
  },
  'lead-hand-putts': {
    els: [...targetOH(100), { t: 'ball', x: 96, y: 100 }, { t: 'club', x: 80, y: 100, a: -90, len: 56, head: 'putter', k: 'putter' },
      { t: 'hand', x: 34, y: 100, k: 'lead' }, { t: 'hole', x: 214, y: 100, k: 'hole' },
      { t: 'path', d: 'M60 124H34', tone: 'muted', k: 'stroke' }, { t: 'path', d: 'M60 124H92', tone: 'muted', k: 'stroke' },
      { t: 'path', d: 'M104 100H206', tone: 'ideal', arrow: true, k: 'roll' }],
    steps: [['lead', 'hole'], ['lead', 'putter'], ['stroke']],
  },
  'ladder-lag': {
    els: [...targetOH(104), { t: 'ball', x: 48, y: 104 }, { t: 'club', x: 32, y: 104, a: -90, len: 26, head: 'putter', k: 'putter' },
      { t: 'marker', x: 112, y: 104, k: 'm1' }, { t: 'marker', x: 180, y: 104, k: 'm2' }, { t: 'marker', x: 248, y: 104, k: 'm3' },
      { t: 'label', x: 112, y: 126, text: '3 ft', k: 'm1' }, { t: 'label', x: 180, y: 126, text: '6 ft', k: 'm2' }, { t: 'label', x: 248, y: 126, text: '9 ft', k: 'm3' },
      { t: 'path', d: 'M54 92C70 80 96 82 110 96', tone: 'ideal', arrow: true, k: 'm1' },
      { t: 'path', d: 'M54 80C90 50 150 52 178 94', tone: 'ideal', arrow: true, k: 'm2' },
      { t: 'path', d: 'M54 128C110 172 210 170 246 114', tone: 'ideal', arrow: true, k: 'm3' }],
    steps: [['m1', 'm2', 'm3'], ['m1', 'm2', 'm3'], ['m3']],
  },
  'towel-chip': {
    els: [{ t: 'line', x1: 16, y1: 160, x2: 304, y2: 160, tone: 'muted', k: 'ground' }, { t: 'ball', x: 52, y: 153, k: 'ball' },
      { t: 'club', x: 40, y: 150, a: 150, len: 60, head: 'wedge', k: 'club' }, { t: 'towel', x: 148, y: 160, w: 58, h: 10, k: 'towel' },
      { t: 'path', d: 'M56 150C90 90 140 96 176 152', tone: 'ideal', arrow: true, k: 'flight' }, { t: 'path', d: 'M180 156C210 156 240 156 276 156', tone: 'ideal', dash: true, arrow: true, k: 'roll' },
      { t: 'hole', x: 290, y: 158, k: 'hole' }],
    steps: [['towel'], ['club', 'ball'], ['towel', 'flight', 'roll']],
  },
  'neutral-grip-check': {
    els: [{ t: 'mirror', x: 160, y: 100, w: 150, h: 150, k: 'mirror' }, { t: 'grip', x: 160, y: 40, len: 120, a: 0, k: 'grip' },
      { t: 'hand', x: 160, y: 66, k: 'hand' }, { t: 'dot', x: 150, y: 60, tone: 'gold', k: 'kn' }, { t: 'dot', x: 151, y: 72, tone: 'gold', k: 'kn' },
      { t: 'path', d: 'M170 66L196 40', tone: 'ideal', arrow: true, k: 'v' }],
    steps: [['mirror'], ['hand', 'kn'], ['kn', 'v']],
  },
  'alignment-feet': {
    els: [...targetOH(60), { t: 'ball', x: 160, y: 60 }, { t: 'stick', x1: 80, y1: 132, x2: 240, y2: 132, k: 'stick' }, ...feetOH(160, 158),
      { t: 'club', x: 160, y: 60, a: 0, len: 70, k: 'club' }, { t: 'dot', x: 60, y: 112, tone: 'ink', k: 'behind' }],
    steps: [['stick', 'feet'], ['behind', 'stick'], ['stick']],
  },
  'shoulder-stick': {
    els: [{ t: 'body', view: 'face', x: 160, y: 180, k: 'body' }, { t: 'stick', x1: 70, y1: 116, x2: 250, y2: 116, k: 'stick' },
      { t: 'line', x1: 40, y1: 40, x2: 284, y2: 40, tone: 'muted', dash: true, arrow: true, k: 'target' }],
    steps: [['stick', 'body'], ['stick', 'target'], ['stick', 'target']],
  },
  'aim-line-ball': {
    els: [...targetOH(100), { t: 'ball', x: 110, y: 100 }, { t: 'line', x1: 102, y1: 100, x2: 118, y2: 100, tone: 'ink', w: 2, k: 'ballline' },
      { t: 'club', x: 94, y: 100, a: -90, len: 40, head: 'putter', k: 'putter' }, { t: 'mirror', x: 110, y: 160, w: 60, h: 20, k: 'mirror' },
      { t: 'hole', x: 280, y: 100, k: 'hole' }],
    steps: [['ballline', 'ball'], ['putter', 'ballline'], ['mirror']],
  },
  'coin-gate': {
    els: [...targetOH(100), { t: 'ball', x: 90, y: 100 }, { t: 'club', x: 72, y: 100, a: -90, len: 40, head: 'putter', k: 'putter' },
      { t: 'coin', x: 150, y: 100, k: 'coin' }, { t: 'hole', x: 250, y: 100, k: 'hole' }, { t: 'path', d: 'M98 100H242', tone: 'ideal', arrow: true, k: 'roll' }],
    steps: [['coin'], ['ball', 'hole'], ['coin', 'roll']],
  },
};

export const hasScene = (id: string) => !!SCENES[id];
export const stepKeys = (id: string, step: number): string[] => SCENES[id]?.steps[Math.max(0, Math.min(2, step))] ?? [];

let uid = 0;
/** Render a drill diagram. step = -1 (card, nothing highlighted) or 0..2. */
export function diagramSvg(id: string, hand: Hand, step = -1, label = ''): string {
  const sc = SCENES[id] ?? SCENES['alignment-feet'];
  const m = ++uid;
  const hi = step >= 0 ? new Set(sc.steps[Math.max(0, Math.min(2, step))]) : null;
  const body = sc.els.map((e) => {
    let s = el(e);
    if (hi && 'k' in e && e.k) s = s.replace('class="dr-e', 'class="dr-e ' + (hi.has(e.k) ? 'dr-hi' : 'dr-dim-e'));
    return s;
  }).join('');
  const labels = sc.els.filter((e): e is Extract<El, { t: 'label' }> => e.t === 'label').map((e) => {
    const k = e.k ? ' data-k="' + e.k + '"' : '';
    const cls = 'dr-dg-lbl dr-lbl' + (hi && e.k ? (hi.has(e.k) ? ' dr-hi' : ' dr-dim-e') : '');
    const x = hand === 'lh' ? VB_W - e.x : e.x;
    return '<text class="' + cls + '"' + k + ' x="' + n(x) + '" y="' + n(e.y) + '" text-anchor="' + (e.anchor ?? 'middle') + '">' + esc(e.text) + '</text>';
  }).join('');
  // dimension captions, upright, after mirroring
  const dims = sc.els.filter((e): e is Extract<El, { t: 'dim' }> => e.t === 'dim' && !!e.text).map((e) => {
    const mid = (e.x1 + e.x2) / 2;
    const x = hand === 'lh' ? VB_W - mid : mid;
    const cls = 'dr-dg-lbl dr-dim-t' + (hi && e.k ? (hi.has(e.k) ? ' dr-hi' : ' dr-dim-e') : '');
    return '<text class="' + cls + '" x="' + n(x) + '" y="' + n(e.y + 15) + '" text-anchor="middle">' + esc(e.text) + '</text>';
  }).join('');
  const mirror = hand === 'lh' ? ' transform="translate(' + VB_W + ' 0) scale(-1 1)"' : '';
  // target arrow marker at the arrow tip end, drawn unmirrored-aware: simple triangle label "Target" kept upright
  const tgt = targetLabel(sc, hand);
  return '<svg class="dr-dg" viewBox="0 0 ' + VB_W + ' ' + VB_H + '" role="img" aria-label="' + esc(label) + '" data-hand="' + hand + '" data-m="' + m + '">' +
    '<rect class="dr-mat" x="1" y="1" width="' + (VB_W - 2) + '" height="' + (VB_H - 2) + '" rx="14"/>' +
    '<g' + mirror + '>' + body + '</g>' + labels + dims + tgt + '</svg>';
}

function targetLabel(sc: Scene, hand: Hand): string {
  const tl = sc.els.find((e) => e.t === 'line' && e.k === 'target') as Extract<El, { t: 'line' }> | undefined;
  if (!tl) return '';
  const right = tl.x2 >= tl.x1;
  const tipX = right ? tl.x2 : tl.x1;
  const onRight = hand === 'rh' ? tipX > VB_W / 2 : tipX < VB_W / 2;
  const x = onRight ? VB_W - 12 : 12;
  // putting scenes: the hole + flag sit on the line near the tip, so the label goes under the line
  const putting = sc.els.some((e) => e.t === 'hole');
  const y = putting ? tl.y2 + 24 : tl.y2 - 10;
  return '<text class="dr-dg-lbl" x="' + x + '" y="' + n(y) + '" text-anchor="' + (onRight ? 'end' : 'start') + '">Target</text>';
}

// ------------------------------------------------------------------ prop line icons (1.5px stroke)
const ICONS: Record<PropKind, string> = {
  towel: '<path d="M5 6h14v12H5z"/><path d="M5 10h14M5 14h14"/>',
  tee: '<path d="M7 5h10l-3 3v9l-2 3-2-3V8z"/>',
  'alignment-stick': '<path d="M4 20 20 4"/><path d="M15.5 4H20v4.5"/>',
  headcover: '<path d="M7 9c0-3 10-3 10 0v8a2 2 0 0 1-2 2H9a2 2 0 0 1-2-2z"/><path d="M9 12h6"/>',
  chair: '<path d="M7 4v16M7 12h10M17 12v8M7 7h2"/>',
  coin: '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3.5"/>',
  mirror: '<rect x="4" y="6" width="16" height="12" rx="2"/><path d="M8 15l4-6"/>',
  marker: '<circle cx="12" cy="12" r="6"/>',
};
export function propIcon(kind: PropKind): string {
  return '<svg class="dr-ico" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[kind] + '</svg>';
}
export const noPropIcon = () => '<svg class="dr-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5"/><path d="M7 17 17 7"/></svg>';
