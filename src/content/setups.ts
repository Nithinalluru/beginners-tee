/**
 * Canonical 6-club setup table: the ONE source of truth for both the 3D scene geometry
 * (feet, ball, tee, club length/lie/lean, posture) and every setup label in the UI.
 *
 * Numbers are copied from Coach Marcus's biomechanics audit §3.2 (canonical) and V3 spec SW-SETUP-02.
 * Where his table gives a range, `range` holds it and `demo` is the value the 3D golfer uses.
 * Units: inches and degrees (converted to metres only inside src/studio/).
 * Convention: RH golfer (lead = left). LH mirrors everything (see sideWords()).
 */

export type ClubId = 'driver' | 'wood' | 'iron7' | 'wedge' | 'chip' | 'putter';
export type WoodVariant = '5w' | '4h';
export type Hand = 'rh' | 'lh';
export type HeadKind = 'driver' | 'fairway' | 'hybrid' | 'iron' | 'wedge' | 'pw' | 'putter';

export interface ClubModel {
  /** Plain name shown to the user. */
  name: string;
  head: HeadKind;
  lengthIn: number;
  lieDeg: number;
  loftDeg: number;
  shaft: 'graphite' | 'steel';
}

export interface Range { range: [number, number]; demo: number }

export interface Setup {
  id: ClubId;
  /** Label on the club switcher (≤ 7 chars so 6 fit at 390px). */
  short: string;
  title: string;
  model: ClubModel;
  /** Inside edge of lead heel to inside edge of trail heel. */
  stanceIn: number;
  stanceWords: string;
  /** Ball position along the target line, + = toward the target. */
  ball: { from: 'leadHeel' | 'center'; in: number; landmark?: string };
  /** Toe line to the centre of the ball (Jojo-derived from club length × lie; flagged for Coach review). */
  ballFromToesIn: number;
  /** % of weight on the lead foot at address. */
  weightLead: Range;
  /** Spine tilt away from the target, seen face-on. */
  spineTiltDeg: Range;
  /** Forward shaft lean at address (hands toward the target). */
  shaftLeanDeg: Range;
  hipHingeDeg: number;
  kneeFlexDeg: number;
  leadFlareDeg: number;
  trailFlareDeg: number;
  /** Chip: lead foot pulled back from the toe line (open stance). */
  leadFootBackIn: number;
  chokeDownIn: number;
  /** Chip: club toe-down / heel slightly up. */
  clubHeelUpDeg: number;
  surface: 'tee' | 'turf' | 'green';
  hands: string;
  extra: string;
  feel: string;
  real: string;
}

const POSTURE = { hipHingeDeg: 38, kneeFlexDeg: 20 } as const;

export const WOODS: Record<WoodVariant, ClubModel> = {
  '5w': { name: '5-wood', head: 'fairway', lengthIn: 42.5, lieDeg: 55.5, loftDeg: 18, shaft: 'graphite' },
  '4h': { name: '4-hybrid', head: 'hybrid', lengthIn: 40, lieDeg: 60, loftDeg: 22, shaft: 'graphite' },
};

export const SETUPS: Record<ClubId, Setup> = {
  driver: {
    id: 'driver', short: 'Driver', title: 'Driver',
    model: { name: 'Driver (460cc)', head: 'driver', lengthIn: 45.5, lieDeg: 52.5, loftDeg: 10.5, shaft: 'graphite' },
    stanceIn: 16, stanceWords: 'Widest stance: about shoulder width',
    ball: { from: 'leadHeel', in: 0, landmark: 'in line with your {lead} armpit' },
    ballFromToesIn: 39.2,
    weightLead: { range: [40, 40], demo: 40 },
    spineTiltDeg: { range: [8, 12], demo: 10 },
    shaftLeanDeg: { range: [0, 0], demo: 0 },
    ...POSTURE, hipHingeDeg: 31, leadFlareDeg: 14, trailFlareDeg: 3, leadFootBackIn: 0, chokeDownIn: 0, clubHeelUpDeg: 0,
    surface: 'tee',
    hands: 'Over the inside of your {lead} thigh, level with the clubhead',
    extra: 'Tee it so half the ball sits above the clubhead',
    feel: 'Head way behind the ball.',
    real: 'Head behind stance center; spine tilted 8–12°.',
  },
  wood: {
    id: 'wood', short: 'Wood', title: 'Fairway wood / Hybrid',
    model: WOODS['5w'],
    stanceIn: 15, stanceWords: 'Shoulder width',
    ball: { from: 'leadHeel', in: -2.5 },
    ballFromToesIn: 32.1,
    weightLead: { range: [50, 50], demo: 50 },
    spineTiltDeg: { range: [6, 8], demo: 7 },
    shaftLeanDeg: { range: [0, 0], demo: 0 },
    ...POSTURE, hipHingeDeg: 29, leadFlareDeg: 14, trailFlareDeg: 3, leadFootBackIn: 0, chokeDownIn: 0, clubHeelUpDeg: 0,
    surface: 'turf',
    hands: 'Over the zipper line of your {lead} thigh',
    extra: '5-wood sweeps it; hybrid brushes it like an iron',
    feel: 'Sweep the grass like a broom.',
    real: 'Ball 2–3 in inside {lead} heel; weight even.',
  },
  iron7: {
    id: 'iron7', short: '7-Iron', title: '7-Iron',
    model: { name: '7-iron (cavity back)', head: 'iron', lengthIn: 37, lieDeg: 62.5, loftDeg: 31, shaft: 'steel' },
    stanceIn: 14, stanceWords: 'Just inside shoulder width',
    ball: { from: 'center', in: 1.68 },
    ballFromToesIn: 23,
    weightLead: { range: [50, 55], demo: 52 },
    spineTiltDeg: { range: [5, 6], demo: 5.5 },
    shaftLeanDeg: { range: [4, 6], demo: 5 },
    ...POSTURE, hipHingeDeg: 34, leadFlareDeg: 14, trailFlareDeg: 3, leadFootBackIn: 0, chokeDownIn: 0, clubHeelUpDeg: 0,
    surface: 'turf',
    hands: 'Just inside your {lead} thigh',
    extra: 'Low point 3–4 in past the ball',
    feel: 'Trap the ball against the turf.',
    real: 'One ball forward of center; hands 1–2 in ahead.',
  },
  wedge: {
    id: 'wedge', short: 'Wedge', title: 'Wedge (56°)',
    model: { name: 'Sand wedge (56°)', head: 'wedge', lengthIn: 35.25, lieDeg: 64, loftDeg: 56, shaft: 'steel' },
    stanceIn: 12, stanceWords: 'A little narrower than your shoulders',
    ball: { from: 'center', in: 0 },
    ballFromToesIn: 19,
    weightLead: { range: [55, 60], demo: 57 },
    spineTiltDeg: { range: [3, 5], demo: 4 },
    shaftLeanDeg: { range: [3, 5], demo: 4 },
    ...POSTURE, leadFlareDeg: 14, trailFlareDeg: 3, leadFootBackIn: 0, chokeDownIn: 0.75, clubHeelUpDeg: 0,
    surface: 'turf',
    hands: 'Just inside your {lead} thigh',
    extra: 'Choke down ½–1 in on the grip',
    feel: 'Chest turns, arms quiet.',
    real: 'Ball centered; a bit more weight on your {lead} foot.',
  },
  chip: {
    id: 'chip', short: 'Chip', title: 'Chip (pitching wedge)',
    model: { name: 'Pitching wedge (choked down)', head: 'pw', lengthIn: 35.5, lieDeg: 64, loftDeg: 45, shaft: 'steel' },
    stanceIn: 6, stanceWords: 'Narrow: 1–2 shoe widths, slightly open',
    ball: { from: 'center', in: -1.5 },
    ballFromToesIn: 15,
    weightLead: { range: [60, 70], demo: 65 },
    spineTiltDeg: { range: [0, 2], demo: 1 },
    shaftLeanDeg: { range: [6, 10], demo: 10 },
    hipHingeDeg: 34, kneeFlexDeg: 20, leadFlareDeg: 14, trailFlareDeg: 3, leadFootBackIn: 2.5, chokeDownIn: 1.5, clubHeelUpDeg: 4,
    surface: 'turf',
    hands: 'At your {lead} thigh',
    extra: 'Choke down 1–2 in; stand closer; club heel slightly up',
    feel: 'Ball off my trail toe.',
    real: 'Ball just back of center; hands at {lead} thigh.',
  },
  putter: {
    id: 'putter', short: 'Putter', title: 'Putter',
    model: { name: 'Mallet putter', head: 'putter', lengthIn: 34, lieDeg: 70, loftDeg: 3, shaft: 'steel' },
    stanceIn: 11, stanceWords: 'Comfortable: narrow to shoulder width',
    ball: { from: 'center', in: 2, landmark: 'under your {lead} eye' },
    ballFromToesIn: 17.5,
    weightLead: { range: [50, 55], demo: 50 },
    spineTiltDeg: { range: [0, 0], demo: 0 },
    shaftLeanDeg: { range: [0, 2], demo: 0 },
    hipHingeDeg: 40, kneeFlexDeg: 19, leadFlareDeg: 8, trailFlareDeg: 3, leadFootBackIn: 0, chokeDownIn: 0, clubHeelUpDeg: 0,
    surface: 'green',
    hands: 'Under your shoulders; forearms in line with the shaft',
    extra: 'Eyes over, or just inside, the ball line',
    feel: 'Hands are hooks; shoulders rock it.',
    real: 'Eyes over the ball line; shaft matches forearms.',
  },
};

export const CLUB_ORDER: ClubId[] = ['driver', 'wood', 'iron7', 'wedge', 'chip', 'putter'];

/** Resolve the setup actually shown (Fairway/Hybrid has a 5W | 4H sub-toggle). */
export function resolveSetup(id: ClubId, wood: WoodVariant = '5w'): Setup {
  const s = SETUPS[id];
  if (id !== 'wood') return s;
  if (wood === '5w') return s;
  return { ...s, model: WOODS['4h'], shaftLeanDeg: { range: [0, 2], demo: 1.5 }, ball: { from: 'leadHeel', in: -3 }, ballFromToesIn: 25, feel: 'Hit it like a 7-iron.', real: 'Shallow brush; ball 2–3 in inside {lead} heel.' };
}

// ------------------------------------------------------------------ geometry helpers (shared by 3D + copy)
export const BALL_D_IN = 1.68;
export const SHOE_LEN_IN = 11;
/** Shoe half-width at the heel (in): used to turn "inside heels" into heel centres. */
export const HEEL_HALF_IN = 1.3;

/** Ball position measured from the centre between the heels (+ toward target), in inches. */
export function ballFromCenterIn(s: Setup): number {
  return s.ball.from === 'center' ? s.ball.in : s.stanceIn / 2 + s.ball.in;
}
/** Ball position measured from the inside of the lead heel (+ toward target), in inches. */
export function ballFromLeadHeelIn(s: Setup): number {
  return ballFromCenterIn(s) - s.stanceIn / 2;
}

// ------------------------------------------------------------------ copy (generated from the numbers above)
export function sideWords(hand: Hand) {
  return hand === 'rh' ? { lead: 'left', trail: 'right' } : { lead: 'right', trail: 'left' };
}
export function fill(t: string, hand: Hand): string {
  const w = sideWords(hand);
  return t.replace(/\{lead\}/g, w.lead).replace(/\{trail\}/g, w.trail);
}
const fmtIn = (v: number) => {
  const a = Math.abs(v);
  const whole = Math.floor(a + 1e-6); const frac = a - whole;
  const f = frac < 0.13 ? '' : frac < 0.38 ? '¼' : frac < 0.63 ? '½' : frac < 0.88 ? '¾' : '';
  const w = frac >= 0.88 ? whole + 1 : whole;
  return (w === 0 && f ? '' : String(w)) + f;
};
export const inches = (v: number) => fmtIn(v) + ' in';
const rangeTxt = (r: Range, unit: string) => (r.range[0] === r.range[1] ? r.range[0] + unit : r.range[0] + '–' + r.range[1] + unit);

export interface SetupFact { key: string; label: string; value: string; detail?: string; }

export function ballText(s: Setup, hand: Hand): string {
  const w = sideWords(hand);
  const fromHeel = ballFromLeadHeelIn(s); const fromCenter = ballFromCenterIn(s);
  let t: string;
  if (Math.abs(fromHeel) < 0.3) t = 'Off the inside of your ' + w.lead + ' heel';
  else if (s.ball.from === 'leadHeel') t = inches(fromHeel) + ' inside your ' + w.lead + ' heel';
  else if (Math.abs(fromCenter) < 0.3) t = 'Middle of your stance, between your heels';
  else if (Math.abs(Math.abs(fromCenter) - BALL_D_IN) < 0.2) t = 'One ball ' + (fromCenter > 0 ? 'forward of' : 'back of') + ' center (middle of stance)';
  else t = inches(fromCenter) + ' ' + (fromCenter > 0 ? 'forward of' : 'back of') + ' center (middle of stance)';
  if (s.ball.landmark) t += ', ' + fill(s.ball.landmark, hand);
  return t;
}

export function setupFacts(s: Setup, hand: Hand, derived: { teeIn?: number; handsAheadIn?: number; handsAheadOfShaftIn?: number } = {}): SetupFact[] {
  const w = sideWords(hand);
  const wl = s.weightLead; const lead = wl.demo; const trail = 100 - lead;
  const facts: SetupFact[] = [
    { key: 'ball', label: 'Ball', value: ballText(s, hand), detail: inches(ballFromLeadHeelIn(s)) + (ballFromLeadHeelIn(s) < -0.3 ? ' from ' + w.lead + ' heel' : ' from ' + w.lead + ' heel line') },
    { key: 'stance', label: 'Stance', value: s.stanceWords, detail: 'Heels ' + inches(s.stanceIn) + ' apart (inside edges)' },
    { key: 'distance', label: 'Distance', value: 'Ball ' + inches(s.ballFromToesIn) + ' from your toes', detail: s.model.lengthIn + ' in club' + (s.chokeDownIn ? ', grip held ' + inches(s.chokeDownIn) + ' lower' : '') },
    { key: 'weight', label: 'Weight', value: lead === 50 ? 'Even on both feet' : lead > 50 ? 'More on your ' + w.lead + ' foot' : 'More on your ' + w.trail + ' foot', detail: (wl.range[0] === wl.range[1] ? lead + ' | ' + trail : wl.range[0] + '–' + wl.range[1] + '% ' + w.lead) },
    { key: 'tilt', label: 'Spine', value: s.spineTiltDeg.demo >= 7 ? 'Tilt away from the target; head behind the ball' : s.spineTiltDeg.demo >= 3 ? 'Slight tilt away from the target' : 'Shoulders nearly level', detail: rangeTxt(s.spineTiltDeg, '°') + ' tilt' },
    { key: 'lean', label: 'Shaft', value: s.id === 'putter' && s.shaftLeanDeg.demo === 0 ? 'Shaft straight up, hands over the ball' : s.shaftLeanDeg.demo === 0 ? 'Straight up: no lean' : s.shaftLeanDeg.demo >= 6 ? 'Leans clearly toward the target' : 'Leans slightly toward the target', detail: derived.handsAheadOfShaftIn !== undefined && derived.handsAheadOfShaftIn > 0.25 && s.shaftLeanDeg.demo !== 0 ? 'Hands ' + inches(derived.handsAheadOfShaftIn) + ' ahead of the clubhead' : rangeTxt(s.shaftLeanDeg, '°') + ' lean' },
    { key: 'hands', label: 'Hands', value: fill(s.hands, hand) },
    { key: 'surface', label: s.surface === 'tee' ? 'Tee' : s.surface === 'green' ? 'Eyes' : 'Turf', value: fill(s.extra, hand), detail: s.surface === 'tee' && derived.teeIn !== undefined ? 'Ball bottom ' + inches(derived.teeIn) + ' above the ground' : undefined },
  ];
  return facts;
}

/** Word-count helper used by copy tests (cue ≤ 15, feel ≤ 12). */
export const words = (t: string) => t.trim().split(/\s+/).filter(Boolean).length;
