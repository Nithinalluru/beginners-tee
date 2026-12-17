/**
 * Beginner's Tee — the 13 canonical fault cards (spec FIX-RES-03, FIX-FLOW-01/02, Coach Marcus §5.3).
 * Face/path numbers are mid-iron RH demo values, handedness-relative (see src/lib/dplane.ts header):
 * + = open / in-to-out / toward the golfer's trail side. LH mirrors automatically in the engine.
 * Copy uses {lead}/{trail} placeholders; render with fillHand(text, hand) from ./drills.ts.
 * Word limits (tests/copy.test.ts): feel ≤ 12, real ≤ 12 (spec allows 15), ignoreNoise ≤ 15, headline ≤ 8.
 */
import type { Band, DClub, ShotInput } from '../lib/dplane.ts';

export type FaultId =
  | 'slice' | 'push-slice' | 'hook' | 'push-draw' | 'push' | 'pull'
  | 'fat' | 'thin' | 'topped' | 'shank' | 'sky-ball' | 'putt-push' | 'putt-pull';
export type FaultGroup = 'curves' | 'straight' | 'contact' | 'putting';
export const FAULT_GROUPS: { id: FaultGroup; label: string }[] = [
  { id: 'curves', label: 'Curves' },
  { id: 'straight', label: 'Straight misses' },
  { id: 'contact', label: 'Contact' },
  { id: 'putting', label: 'Putting' },
];

export type DivotClue = 'behind' | 'out-to-in' | 'none' | 'after' | 'in-to-out';
export type StrikeClue = 'heel' | 'toe' | 'low' | 'crown' | 'center';
export interface Clues { divot?: DivotClue; strike?: StrikeClue; club?: DClub; }

export const DIVOT_CLUES: { id: DivotClue; label: string; note: string }[] = [
  { id: 'behind', label: 'Starts behind the ball', note: 'Grass first, then ball' },
  { id: 'out-to-in', label: 'Points {lead} of target', note: 'Club came from outside' },
  { id: 'none', label: 'No divot', note: 'Barely touched the grass' },
  { id: 'after', label: 'Starts after the ball', note: 'Points at the target' },
  { id: 'in-to-out', label: 'Points {trail} of target', note: 'Club came from inside' },
];
export const STRIKE_CLUES: { id: StrikeClue; label: string; note: string }[] = [
  { id: 'heel', label: 'Near the shaft', note: 'Heel of the face' },
  { id: 'toe', label: 'Out at the tip', note: 'Toe of the face' },
  { id: 'low', label: 'Bottom edge', note: 'Low on the face' },
  { id: 'crown', label: 'On top of the club', note: 'Paint marks on top' },
  { id: 'center', label: 'Middle', note: 'Center of the face' },
];

export interface RootCause {
  id: string;
  /** Plain-English root cause (≤ 10 words). */
  label: string;
  /** Glossary chip id for the jargon name of the cause. */
  chip?: string;
  /** Checkpoint shown in the fault-vs-fix pose ghost (small secondary label). */
  checkpoint: 'Setup' | 'Takeaway' | 'Top' | 'Transition' | 'Impact' | 'Finish' | 'Putting stroke';
  /** "Ignore the noise" line, ≤ 15 words. */
  ignoreNoise: string;
  feel: string;
  real: string;
  /** Two drill ids from src/content/drills.ts. */
  drills: [string, string];
}

export interface ResolveRule { divot?: DivotClue[]; strike?: StrikeClue[]; cause: string; }

export interface FaultCard {
  id: FaultId;
  group: FaultGroup;
  /** Plain-English ball behaviour, shown FIRST and large. */
  headline: string;
  /** One short line describing the flight shape. */
  shape: string;
  /** Jargon name, shown only as a tap-to-define chip after the headline. */
  jargon: string;
  glossaryId: string;
  /** Which clues apply to this miss (putts never take divots). */
  clues: ('divot' | 'strike')[];
  /** D-Plane inputs for the vermilion "miss" flight and the emerald "fix" flight. */
  miss: ShotInput;
  fix: ShotInput;
  /** Face/path range for the 5-flight "your miss lives here" band (FIX-RES-04). */
  band?: Band;
  /** causes[0] is the default when clues are skipped (FIX-FLOW-01). */
  causes: RootCause[];
  /** Clue-driven alternates, first match wins (Marcus "likely order"). */
  rules: ResolveRule[];
}

export const FAULTS: FaultCard[] = [
  {
    id: 'slice', group: 'curves', headline: 'Curves hard {trail}', shape: 'Starts at or {lead} of target, then bends hard {trail}.',
    jargon: 'Slice', glossaryId: 'slice', clues: ['divot', 'strike'],
    miss: { club: 'iron7', face: -2, path: -8 }, fix: { club: 'iron7', face: -1, path: 1 },
    band: { face: [-2, 2], path: [-6, -10] },
    causes: [
      { id: 'over-the-top', label: 'Shoulders start the downswing', chip: 'over-the-top', checkpoint: 'Transition',
        ignoreNoise: 'Ignore head and grip tips for now. Fix where the club travels.',
        feel: 'Swing out to {trail} field, face closed.', real: 'Path near 0°, face 2° closed to path.', drills: ['alignment-gate', 'split-hand'] },
      { id: 'setup-ball-forward', label: 'Ball too far forward, shoulders aimed {lead}', checkpoint: 'Setup',
        ignoreNoise: 'Your swing may be fine. Your setup is pre-loading the slice.',
        feel: 'Ball a touch back; shoulders feel closed.', real: 'Shoulders parallel to the target line.', drills: ['shoulder-stick', 'alignment-gate'] },
      { id: 'weak-grip', label: 'Grip leaves the clubface open', chip: 'grip-vs', checkpoint: 'Impact',
        ignoreNoise: 'Your path is okay. The face is the problem.',
        feel: 'Two knuckles showing on the {lead} hand.', real: 'Face closed to the path at impact.', drills: ['neutral-grip-check', 'split-hand'] },
    ],
    rules: [
      { divot: ['out-to-in'], cause: 'over-the-top' },
      { divot: ['after', 'none'], strike: ['heel'], cause: 'setup-ball-forward' },
      { strike: ['heel'], cause: 'setup-ball-forward' },
      { divot: ['after', 'none'], cause: 'weak-grip' },
    ],
  },
  {
    id: 'push-slice', group: 'curves', headline: 'Starts {trail}, curves further {trail}', shape: 'Leaves {trail} of target and keeps bending away.',
    jargon: 'Push-slice', glossaryId: 'push', clues: ['divot', 'strike'],
    miss: { club: 'iron7', face: 4.5, path: 1.5 }, fix: { club: 'iron7', face: 0, path: 1 },
    band: { face: [3, 6], path: [0, 3] },
    causes: [
      { id: 'open-face-no-release', label: 'Clubface stays open: the hands never turn over', chip: 'clubface', checkpoint: 'Impact',
        ignoreNoise: 'Swinging harder left makes this worse. Square the face instead.',
        feel: '{trail} palm to the ground through impact.', real: 'Face rotates square to the path.', drills: ['split-hand', 'headcover-under-arm'] },
      { id: 'body-stalls', label: 'Body stops turning, arms get stuck behind', checkpoint: 'Impact',
        ignoreNoise: 'Do not flip the hands. Keep the chest turning.',
        feel: 'Chest keeps turning to face the target.', real: 'Body rotation squares the face.', drills: ['headcover-under-arm', 'feet-together'] },
    ],
    rules: [
      { divot: ['in-to-out', 'behind'], cause: 'body-stalls' },
    ],
  },
  {
    id: 'hook', group: 'curves', headline: 'Starts {lead}, dives {lead}', shape: 'Leaves {lead} of target and curves further {lead}.',
    jargon: 'Hook', glossaryId: 'hook', clues: ['divot', 'strike'],
    miss: { club: 'iron7', face: -6, path: -2 }, fix: { club: 'iron7', face: 0, path: 0 },
    band: { face: [-4, -8], path: [-2, -6] },
    causes: [
      { id: 'strong-grip-flip', label: 'Grip turned too far, then the hands flip', chip: 'flip', checkpoint: 'Impact',
        ignoreNoise: 'Do not aim further {trail}. Calm the hands instead.',
        feel: 'Face to the sky after impact; chest keeps turning.', real: 'Face matches the path at impact.', drills: ['lead-arm', 'neutral-grip-check'] },
      { id: 'ball-back-hands-stall', label: 'Ball too far back and hands stop', checkpoint: 'Setup',
        ignoreNoise: 'Your grip may be fine. Check ball position first.',
        feel: 'Ball one ball-width forward of center.', real: 'Ball just ahead of center for a 7-iron.', drills: ['alignment-feet', 'lead-arm'] },
    ],
    rules: [
      { divot: ['in-to-out'], strike: ['toe'], cause: 'ball-back-hands-stall' },
      { divot: ['in-to-out'], cause: 'ball-back-hands-stall' },
    ],
  },
  {
    id: 'push-draw', group: 'curves', headline: 'Starts {trail}, curls back past target', shape: 'Leaves {trail}, then curves back {lead} across the target.',
    jargon: 'Push-draw', glossaryId: 'draw', clues: ['divot', 'strike'],
    miss: { club: 'iron7', face: 3, path: 8 }, fix: { club: 'iron7', face: 1, path: 3 },
    band: { face: [2, 4], path: [6, 10] },
    causes: [
      { id: 'hips-slide-arms-out', label: 'Hips slide and stall, arms swing {trail}', checkpoint: 'Transition',
        ignoreNoise: 'Do not fight it with your hands. Turn, don’t slide.',
        feel: 'Chest finishes {lead} of target.', real: 'Path swings back toward 0°.', drills: ['feet-together', 'alignment-gate'] },
      { id: 'too-far-inside', label: 'Club swung too far inside on the way back', chip: 'takeaway', checkpoint: 'Takeaway',
        ignoreNoise: 'Leave your downswing alone. Fix the first two feet back.',
        feel: 'Clubhead stays outside the hands early.', real: 'Shaft parallel to the target line halfway back.', drills: ['alignment-gate', 'nine-to-three'] },
    ],
    rules: [
      { strike: ['toe'], cause: 'too-far-inside' },
    ],
  },
  {
    id: 'push', group: 'straight', headline: 'Flies straight, but {trail} of target', shape: 'Starts {trail} and never curves back.',
    jargon: 'Push', glossaryId: 'push', clues: ['divot', 'strike'],
    miss: { club: 'iron7', face: 5, path: 5 }, fix: { club: 'iron7', face: 0, path: 0 },
    band: { face: [4, 6], path: [4, 6] },
    causes: [
      { id: 'aimed-right-stalled', label: 'Aimed {trail} and the body stalls', checkpoint: 'Setup',
        ignoreNoise: 'Your swing shape is fine. Check your aim first.',
        feel: 'Belt buckle races to the target.', real: 'Face and path both at 0°.', drills: ['alignment-feet', 'feet-together'] },
      { id: 'ball-too-far-back', label: 'Ball too far back in your stance', checkpoint: 'Setup',
        ignoreNoise: 'No swing change needed. Move the ball forward.',
        feel: 'Ball just ahead of center.', real: 'Ball meets the club before the path swings {trail}.', drills: ['alignment-feet', 'tee-line'] },
    ],
    rules: [
      { divot: ['in-to-out'], strike: ['heel'], cause: 'ball-too-far-back' },
    ],
  },
  {
    id: 'pull', group: 'straight', headline: 'Flies straight, but {lead} of target', shape: 'Starts {lead} and never curves back.',
    jargon: 'Pull', glossaryId: 'pull', clues: ['divot', 'strike'],
    miss: { club: 'iron7', face: -5, path: -5 }, fix: { club: 'iron7', face: 0, path: 0 },
    band: { face: [-4, -6], path: [-4, -6] },
    causes: [
      { id: 'shoulders-open', label: 'Shoulders aimed {lead} at address', checkpoint: 'Setup',
        ignoreNoise: 'Your hands are fine. Line up your shoulders.',
        feel: 'Shoulders feel closed at address.', real: 'Shoulders parallel to the target line.', drills: ['shoulder-stick', 'alignment-gate'] },
      { id: 'ott-square-face', label: 'Shoulders start the downswing, face matches it', chip: 'over-the-top', checkpoint: 'Transition',
        ignoreNoise: 'Leave the grip alone. Fix where the club travels.',
        feel: 'Swing out to {trail} field.', real: 'Path near 0°, face square to it.', drills: ['alignment-gate', 'pump-and-go'] },
    ],
    rules: [
      { divot: ['out-to-in'], cause: 'ott-square-face' },
    ],
  },
  {
    id: 'fat', group: 'contact', headline: 'Hits the ground first, goes nowhere', shape: 'Big clump of grass, weak short flight.',
    jargon: 'Fat / chunk', glossaryId: 'fat', clues: ['divot', 'strike'],
    miss: { club: 'iron7', face: 0, path: 0, contact: 'fat' }, fix: { club: 'iron7', face: 0, path: 0 },
    causes: [
      { id: 'pressure-stays-back', label: 'Weight stays on your back foot', checkpoint: 'Impact',
        ignoreNoise: 'Keeping your head down won’t fix this. Shift forward.',
        feel: 'Finish 90% on your {lead} foot.', real: 'Low point 3–4 inches ahead of the ball.', drills: ['towel-behind-ball', 'tee-line'] },
      { id: 'cast-flip', label: 'Wrists unhinge too early', chip: 'casting', checkpoint: 'Transition',
        ignoreNoise: 'Your weight shift is fine. Hold the wrist angle longer.',
        feel: 'Hands beat the clubhead to the ball.', real: 'Shaft leans toward the target at impact.', drills: ['nine-to-three', 'tee-line'] },
      { id: 'ball-too-forward', label: 'Ball too far forward for this club', checkpoint: 'Setup',
        ignoreNoise: 'No swing change needed. Move the ball back.',
        feel: 'Ball just ahead of center.', real: 'Ball sits before your low point.', drills: ['tee-line', 'alignment-feet'] },
    ],
    rules: [
      { divot: ['behind'], strike: ['low', 'center'], cause: 'pressure-stays-back' },
      { divot: ['out-to-in'], cause: 'cast-flip' },
      { strike: ['heel'], cause: 'ball-too-forward' },
    ],
  },
  {
    id: 'thin', group: 'contact', headline: 'Low screaming line drive', shape: 'Low, fast, runs way past the target.',
    jargon: 'Thin / skulled', glossaryId: 'thin', clues: ['divot', 'strike'],
    miss: { club: 'iron7', face: 0, path: 0, contact: 'thin' }, fix: { club: 'iron7', face: 0, path: 0 },
    causes: [
      { id: 'flip-rising', label: 'Hands flip, so the club is rising at the ball', chip: 'flip', checkpoint: 'Impact',
        ignoreNoise: 'Don’t try to lift the ball. The club’s angle lifts it.',
        feel: 'Hands beat the clubhead; hips stay back.', real: 'Shaft leans 5–10° toward the target.', drills: ['tee-line', 'chair-hips'] },
      { id: 'early-extension', label: 'Hips push toward the ball and you stand up', chip: 'early-extension', checkpoint: 'Impact',
        ignoreNoise: 'Your hands are fine. Keep your posture.',
        feel: 'Seat stays back toward the chair.', real: 'Hip depth held through impact.', drills: ['chair-hips', 'nine-to-three'] },
      { id: 'chicken-wing', label: 'Arms pull in and shorten through impact', chip: 'chicken-wing', checkpoint: 'Finish',
        ignoreNoise: 'Don’t reach for it. Let the arms extend.',
        feel: 'Arms reach for the target after impact.', real: '{lead} arm straight to 3 o’clock.', drills: ['lead-arm', 'headcover-under-arm'] },
    ],
    rules: [
      { divot: ['behind'], cause: 'flip-rising' },
      { divot: ['none'], strike: ['low'], cause: 'early-extension' },
      { strike: ['toe'], cause: 'chicken-wing' },
    ],
  },
  {
    id: 'topped', group: 'contact', headline: 'Rolls along the ground', shape: 'Never gets in the air; bounces and rolls.',
    jargon: 'Topped', glossaryId: 'topped', clues: ['divot', 'strike'],
    miss: { club: 'iron7', face: 0, path: 0, contact: 'topped' }, fix: { club: 'iron7', face: 0, path: 0 },
    causes: [
      { id: 'standing-up', label: 'You stand up during the swing', chip: 'early-extension', checkpoint: 'Impact',
        ignoreNoise: 'Not your head. Your hips and chest rising lift the club.',
        feel: 'Chest stays down through impact.', real: 'Posture held all the way to impact.', drills: ['chair-hips', 'towel-behind-ball'] },
      { id: 'hanging-back', label: 'Weight hangs back, club already rising', checkpoint: 'Impact',
        ignoreNoise: 'Don’t help it up. Let your weight move forward.',
        feel: 'Walk toward the target after the ball.', real: 'Weight moves to the {lead} foot before impact.', drills: ['step-through', 'towel-behind-ball'] },
    ],
    rules: [
      { divot: ['behind'], cause: 'hanging-back' },
    ],
  },
  {
    id: 'shank', group: 'contact', headline: 'Shoots sharply {trail} off the club’s neck', shape: 'Darts about 45° {trail}, low and weak.',
    jargon: 'Shank', glossaryId: 'shank', clues: ['strike', 'divot'],
    miss: { club: 'iron7', face: 2, path: -2, contact: 'shank' }, fix: { club: 'iron7', face: 0, path: 0 },
    causes: [
      { id: 'hands-out', label: 'Hands drift out toward the ball', checkpoint: 'Impact',
        ignoreNoise: 'Don’t pull your hands in. Keep your weight centered.',
        feel: 'Strike it off the toe.', real: 'Center strike; hands return to address.', drills: ['shank-gate', 'chair-hips'] },
      { id: 'weight-on-toes', label: 'Weight falls onto your toes', checkpoint: 'Setup',
        ignoreNoise: 'Stand a touch farther away and balance.',
        feel: 'Weight in the middle of your feet.', real: 'Balance stays over the arches all swing.', drills: ['feet-together', 'shank-gate'] },
      { id: 'over-the-top-shank', label: 'Shoulders throw the club out and across', chip: 'over-the-top', checkpoint: 'Transition',
        ignoreNoise: 'Your setup is fine. Drop the club before turning.',
        feel: '{trail} elbow drops to your hip pocket.', real: 'Shallow path from inside the ball line.', drills: ['pump-and-go', 'shank-gate'] },
    ],
    rules: [
      { divot: ['out-to-in'], cause: 'over-the-top-shank' },
      { divot: ['in-to-out', 'after'], strike: ['heel'], cause: 'weight-on-toes' },
    ],
  },
  {
    id: 'sky-ball', group: 'contact', headline: 'Pops way up, lands short', shape: 'Very high and weak off the tee.',
    jargon: 'Sky ball', glossaryId: 'sky-ball', clues: ['strike', 'divot'],
    miss: { club: 'driver', face: 0, path: -3, aoa: -5, contact: 'sky' }, fix: { club: 'driver', face: 0, path: 0, aoa: 4 },
    causes: [
      { id: 'steep-driver', label: 'Club chops down on the driver', chip: 'attack-angle', checkpoint: 'Impact',
        ignoreNoise: 'Swinging softer won’t help. Change the angle into the ball.',
        feel: '{lead} shoulder high, sweep it up.', real: 'Club rising 2–5° at impact.', drills: ['driver-tilt', 'pump-and-go'] },
      { id: 'tee-too-low', label: 'Tee too low, ball too far back', checkpoint: 'Setup',
        ignoreNoise: 'Your swing may be fine. Fix tee height first.',
        feel: 'Tee it high; ball off the {lead} heel.', real: 'Half the ball above the clubhead.', drills: ['driver-tilt', 'alignment-feet'] },
    ],
    rules: [
      { divot: ['behind', 'none'], strike: ['center', 'low'], cause: 'tee-too-low' },
    ],
  },
  {
    id: 'putt-push', group: 'putting', headline: 'Putt misses {trail}', shape: 'Rolls {trail} of the hole from the start.',
    jargon: 'Putt push', glossaryId: 'push', clues: ['strike'],
    miss: { club: 'putter', face: 1.5, path: 0 }, fix: { club: 'putter', face: 0, path: 0 },
    band: { face: [1, 2.5], path: [0, 0] },
    causes: [
      { id: 'face-open-putt', label: 'Putter face is open at impact', chip: 'clubface', checkpoint: 'Putting stroke',
        ignoreNoise: 'Not your read. The face points {trail}.',
        feel: 'Putter face looks at the target the whole stroke.', real: 'Face square to the arc at impact.', drills: ['putting-gate', 'aim-line-ball'] },
      { id: 'aim-right', label: 'Putter aimed {trail} at setup', checkpoint: 'Setup',
        ignoreNoise: 'Your stroke is fine. Check your aim.',
        feel: 'Face matches the line on the ball.', real: 'Face aimed square at the start line.', drills: ['aim-line-ball', 'putting-gate'] },
    ],
    rules: [
      { strike: ['heel'], cause: 'aim-right' },
    ],
  },
  {
    id: 'putt-pull', group: 'putting', headline: 'Putt misses {lead}', shape: 'Rolls {lead} of the hole from the start.',
    jargon: 'Putt pull', glossaryId: 'pull', clues: ['strike'],
    miss: { club: 'putter', face: -1.5, path: -1.5 }, fix: { club: 'putter', face: 0, path: 0 },
    band: { face: [-1, -2.5], path: [-1, -2.5] },
    causes: [
      { id: 'trail-hand-takes-over', label: '{trail} hand takes over the stroke', checkpoint: 'Putting stroke',
        ignoreNoise: 'Not your eyes. Your {trail} hand is steering.',
        feel: 'Listen for it to drop; {lead} wrist flat.', real: 'Shoulders rock the putter; hands stay quiet.', drills: ['lead-hand-putts', 'coin-gate'] },
      { id: 'head-moves-early', label: 'Head turns to watch too early', checkpoint: 'Putting stroke',
        ignoreNoise: 'Your grip is fine. Stay still longer.',
        feel: 'Count one after the ball leaves.', real: 'Head still until the ball is gone.', drills: ['coin-gate', 'putting-gate'] },
    ],
    rules: [
      { strike: ['toe'], cause: 'head-moves-early' },
    ],
  },
];

export const FAULT_IDS: FaultId[] = FAULTS.map((f) => f.id);
export const faultById = (id: string): FaultCard | undefined => FAULTS.find((f) => f.id === id);

// ---------------------------------------------------------------- contradiction rules (FIX-FLOW-02)
export const CONTRADICTION_PROMPT = 'These clues don’t usually go together — re-check?';
export const CONTRADICTION_ACTIONS = { change: 'Change clues', proceed: 'Continue anyway' } as const;

export interface ContradictionRule {
  id: string;
  faults?: FaultId[];
  divot?: DivotClue[];
  strike?: StrikeClue[];
  club?: DClub[];
  /** Plain-English reason, ≤ 20 words. */
  why: string;
}

const FULL_SWING: FaultId[] = ['slice', 'push-slice', 'hook', 'push-draw', 'push', 'pull', 'fat', 'thin', 'topped', 'shank', 'sky-ball'];
export const CONTRADICTIONS: ContradictionRule[] = [
  { id: 'shank-toe', faults: ['shank'], strike: ['toe'], why: 'A shank comes off the neck of the club, near the shaft — not the tip.' },
  { id: 'shank-crown', faults: ['shank'], strike: ['crown'], why: 'A shank hits the neck of the club, not the top of it.' },
  { id: 'thin-fat-center', faults: ['thin'], divot: ['behind'], strike: ['center'], why: 'A thin shot hits low on the face. Grass first plus a middle strike sounds fat.' },
  { id: 'thin-crown', faults: ['thin'], strike: ['crown'], why: 'Thin shots strike the bottom edge, not the top of the club.' },
  { id: 'topped-crown', faults: ['topped'], strike: ['crown'], why: 'A topped ball is hit by the bottom of the club, not the top.' },
  { id: 'fat-after', faults: ['fat'], divot: ['after'], why: 'Fat means grass first. A divot after the ball means you hit the ball first.' },
  { id: 'sky-iron', faults: ['sky-ball'], club: ['iron7', 'wedge', 'chip', 'putter'], why: 'Sky balls happen with a tee and a driver or wood. Irons rarely do this.' },
  { id: 'sky-low', faults: ['sky-ball'], strike: ['low'], why: 'A sky ball hits the top of the club, not the bottom edge.' },
  { id: 'putt-divot', faults: ['putt-push', 'putt-pull'], divot: ['behind', 'out-to-in', 'after', 'in-to-out'], why: 'Putts never take a divot. Did you mean a chip or full swing?' },
  { id: 'putt-crown', faults: ['putt-push', 'putt-pull'], strike: ['crown'], why: 'A putter can’t hit the ball with its top.' },
  { id: 'putt-club', faults: ['putt-push', 'putt-pull'], club: ['driver', 'fairway', 'hybrid', 'iron7', 'wedge', 'chip'], why: 'Putting misses only happen with the putter.' },
  { id: 'fullswing-putter', faults: FULL_SWING, club: ['putter'], why: 'This miss comes from a full swing, not a putt.' },
  { id: 'slice-in-to-out', faults: ['slice'], divot: ['in-to-out'], why: 'This slice starts {lead}, so the club came from outside. Your divot says inside — maybe a push-slice?' },
  { id: 'push-slice-out-to-in', faults: ['push-slice'], divot: ['out-to-in'], why: 'A push-slice swings from inside. A divot pointing {lead} suggests a regular slice.' },
  { id: 'push-draw-out-to-in', faults: ['push-draw'], divot: ['out-to-in'], why: 'A push-draw swings from inside. A divot pointing {lead} doesn’t match.' },
  { id: 'push-out-to-in', faults: ['push'], divot: ['out-to-in'], why: 'A straight push swings toward the {trail}. A divot pointing {lead} doesn’t match.' },
  { id: 'pull-in-to-out', faults: ['pull'], divot: ['in-to-out'], why: 'A straight pull swings toward the {lead}. A divot pointing {trail} doesn’t match.' },
  { id: 'hook-heel-wood', faults: ['hook'], strike: ['heel'], club: ['driver', 'fairway'], why: 'Heel hits with a wood usually curve {trail}, not {lead}. Re-check the strike mark.' },
];
