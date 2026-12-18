/**
 * Beginner's Tee — drill library (spec DR-01..DR-05, Coach Marcus §5.3 drill audit).
 * 14 rebuilt legacy drills (with Marcus's fixes) + 5 new putting/short-game drills (DR-04)
 * + 5 small check drills that fault cards link to. Copy uses {lead}/{trail} placeholders
 * (same convention as src/content/setups.ts fill()): render with fillHand(text, hand).
 * Word limits (tested in tests/copy.test.ts): tagline/real/setup/checkpoint ≤ 15, feel ≤ 12.
 */
import type { DClub, Hand, ShotInput } from '../lib/dplane.ts';
import type { FaultId } from './faults.ts';

export type DrillCat = 'contact' | 'curves' | 'weight' | 'tempo' | 'driver' | 'short-game' | 'putting';
export const DRILL_FILTERS: { id: 'all' | DrillCat; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'contact', label: 'Contact' },
  { id: 'curves', label: 'Curves' },
  { id: 'weight', label: 'Weight shift' },
  { id: 'tempo', label: 'Tempo' },
  { id: 'driver', label: 'Driver' },
  { id: 'short-game', label: 'Short Game' },
  { id: 'putting', label: 'Putting' },
];

export type PropKind = 'towel' | 'tee' | 'alignment-stick' | 'headcover' | 'chair' | 'coin' | 'mirror' | 'marker';
export interface PropBadge { kind: PropKind; count: number; label: string; }
const P = {
  towel: (n = 1): PropBadge => ({ kind: 'towel', count: n, label: n > 1 ? 'Towels ×' + n : 'Towel' }),
  tees: (n: number): PropBadge => ({ kind: 'tee', count: n, label: 'Tees ×' + n }),
  sticks: (n: number): PropBadge => ({ kind: 'alignment-stick', count: n, label: n > 1 ? 'Alignment sticks ×' + n : 'Alignment stick' }),
  headcover: (): PropBadge => ({ kind: 'headcover', count: 1, label: 'Headcover' }),
  chair: (): PropBadge => ({ kind: 'chair', count: 1, label: 'Chair' }),
  coin: (): PropBadge => ({ kind: 'coin', count: 1, label: 'Coin' }),
  mirror: (): PropBadge => ({ kind: 'mirror', count: 1, label: 'Mirror' }),
  markers: (n: number): PropBadge => ({ kind: 'marker', count: n, label: 'Ball markers ×' + n }),
};
/** Label for the prop badge row; "No props" when the drill needs nothing. */
export const propRow = (d: Drill): string[] => (d.props.length ? d.props.map((p) => p.label) : ['No props']);

export type Stroke = 'full' | 'three-quarter' | 'half' | 'chip' | 'putt';
export interface Drill {
  id: string;
  name: string;
  /** Optional plain-English decode of a jargon drill name (V3.2, Sam §9.3.4). */
  plain?: string;
  /** One-line plain-English promise, ≤ 15 words. */
  tagline: string;
  cats: DrillCat[];
  level: 1 | 2 | 3;
  minutes: number;
  /** Rep target for the big ± counter. */
  reps: number;
  repUnit: 'swings' | 'putts' | 'chips';
  club: DClub;
  props: PropBadge[];
  /** Fault ids this drill fixes (drives the "Fixes:" chip). */
  fixes: FaultId[];
  /** Plain-English fixes chip text. */
  fixesLabel: string;
  feel: string;
  real: string;
  /** ≤ 3 visual setup steps, each ≤ 15 words (one camera keyframe each). */
  setup: string[];
  checkpoints: [string, string, string];
  /** Optional alternate version (e.g. left-hand-low). */
  variants?: { id: string; label: string }[];
  isNew?: boolean;
  preview: { stroke: Stroke; showFault?: FaultId; camera: 'face-on' | 'dtl' | 'overhead' };
  /** Fixed flight for the preview ball (shared D-Plane engine). */
  demo?: ShotInput;
}

export const DRILLS: Drill[] = [
  // ------------------------------------------------------------ 14 rebuilt legacy drills
  {
    id: 'towel-behind-ball', name: 'Towel Behind the Ball', tagline: 'Miss the towel, catch the ball first.',
    cats: ['contact', 'weight'], level: 1, minutes: 10, reps: 15, repUnit: 'swings', club: 'iron7', props: [P.towel()],
    fixes: ['fat', 'topped', 'thin'], fixesLabel: 'Fixes: fat and topped shots',
    feel: 'Hands over your {lead} thigh at impact.', real: 'Low point lands 3–4 inches past the ball.',
    setup: ['Fold a towel lengthwise.', 'Lay it 4–6 inches behind the ball on the target line.', 'Half swings first, then three-quarter swings.'],
    checkpoints: ['Towel untouched after the swing', 'Brush mark starts after the ball', 'Finish with most weight on the {lead} foot'],
    preview: { stroke: 'half', showFault: 'fat', camera: 'face-on' }, demo: { club: 'iron7', face: 0, path: 0, speedScale: 0.75 },
  },
  {
    id: 'headcover-under-arm', name: 'Headcover Under Trail Arm', tagline: 'Keep arms and chest turning together.',
    cats: ['curves'], level: 1, minutes: 10, reps: 15, repUnit: 'swings', club: 'iron7', props: [P.headcover()],
    fixes: ['push-slice', 'slice'], fixesLabel: 'Fixes: slice',
    feel: 'Your chest swings the arms.', real: '{trail} elbow stays in front of the {trail} hip.',
    setup: ['Tuck a headcover under your {trail} armpit.', 'Hit 9-to-3 swings at 70% speed.', 'Let it drop only after the ball is gone.'],
    checkpoints: ['Headcover stays in until the ball is gone', '{trail} elbow stays in front of the {trail} hip', 'Ball starts on target or slightly {trail}'],
    preview: { stroke: 'half', showFault: 'push-slice', camera: 'face-on' }, demo: { club: 'iron7', face: 0, path: 0, speedScale: 0.7 },
  },
  {
    id: 'alignment-gate', name: 'Alignment Stick Gate', tagline: 'Swing from inside a two-stick gate to kill the slice.',
    cats: ['curves'], level: 2, minutes: 15, reps: 20, repUnit: 'swings', club: 'iron7', props: [P.sticks(2)],
    fixes: ['slice', 'pull', 'push-draw'], fixesLabel: 'Fixes: slice and pull',
    feel: 'Swing out to {trail} field.', real: 'Path near 0°, face square to the target.',
    setup: ['Stick one on the ground, 2 inches outside the ball.', 'Stick two inside the ball, near your toes.', 'Swing through the gate without clipping either stick.'],
    checkpoints: ['Club never touches the outside stick', 'Divot points at the target or slightly {trail}', 'Face square, path in-to-out: starts near target, gently draws'],
    variants: [{ id: 'inside-closer', label: 'Inside stick closer (for push-draws)' }],
    preview: { stroke: 'full', showFault: 'slice', camera: 'dtl' }, demo: { club: 'iron7', face: 0, path: 2 },
  },
  {
    id: 'step-through', name: 'Step-Through Compression', plain: 'Step toward target to hit ball first', tagline: 'Walk through the shot to move weight forward.',
    cats: ['weight', 'contact'], level: 2, minutes: 10, reps: 12, repUnit: 'swings', club: 'iron7', props: [],
    fixes: ['fat', 'thin'], fixesLabel: 'Fixes: hanging back',
    feel: 'Walk toward the target as the ball leaves.', real: 'Pressure moves to the {lead} foot before impact.',
    setup: ['Normal setup with a 7-iron.', 'Swing to the finish and keep walking.', '{trail} foot steps forward past the {lead} foot.'],
    checkpoints: ['{trail} foot steps past the {lead} foot', 'Chest faces the target at the finish', 'Ball first, then a divot after it'],
    preview: { stroke: 'full', showFault: 'fat', camera: 'face-on' }, demo: { club: 'iron7', face: 0, path: 0 },
  },
  {
    id: 'nine-to-three', name: '9-to-3 L-to-L', plain: 'Half swing — hip-to-hip clock drill', tagline: 'A small, repeatable swing that builds solid contact.',
    cats: ['contact', 'tempo'], level: 1, minutes: 10, reps: 20, repUnit: 'swings', club: 'iron7', props: [],
    fixes: ['thin', 'fat'], fixesLabel: 'Fixes: inconsistent contact',
    feel: 'Make an L back and an L through.', real: 'Hands lead the clubhead at impact.',
    setup: ['8-iron, ball in the middle of your stance.', 'Swing only to 9 o’clock and 3 o’clock.', 'Pause one second in each L while learning.'],
    checkpoints: ['{lead} arm level, shaft pointing up (L)', 'Hands ahead of the clubhead at impact', 'Mirror L at 3 o’clock, chest to target'],
    preview: { stroke: 'half', camera: 'face-on' }, demo: { club: 'iron7', face: 0, path: 0, speedScale: 0.7 },
  },
  {
    id: 'pump-and-go', name: 'Pump-and-Go', tagline: 'Drop the club into place before you swing down.',
    cats: ['curves', 'driver'], level: 2, minutes: 10, reps: 12, repUnit: 'swings', club: 'iron7', props: [],
    fixes: ['slice', 'sky-ball'], fixesLabel: 'Fixes: chopping down steeply',
    feel: '{trail} elbow drops to your hip pocket.', real: 'Shallow, rising club for driver; shallow divot for irons.',
    setup: ['Swing to the top.', 'Pump down to hip height and back up twice.', 'On the third pump, swing through and hit.'],
    checkpoints: ['Hands drop straight down on each pump', 'Shaft points at the target line halfway down', 'Divot is shallow and straight'],
    preview: { stroke: 'full', showFault: 'sky-ball', camera: 'dtl' }, demo: { club: 'driver', face: 0, path: 1 },
  },
  {
    id: 'split-hand', name: 'Split-Hand Release', tagline: 'Feel the forearms turn the face over.',
    cats: ['curves'], level: 1, minutes: 10, reps: 15, repUnit: 'swings', club: 'iron7', props: [],
    fixes: ['push-slice', 'slice'], fixesLabel: 'Fixes: open clubface',
    feel: '{trail} hand rolls over, like a topspin forehand.', real: 'Face rotates square to the path at impact.',
    setup: ['Slide the {trail} hand 4–6 inches down the grip.', 'Make 9-to-3 swings.', 'Feel the forearms rotate through impact.'],
    checkpoints: ['Hands split 4–6 inches on the grip', 'Toe points up at 3 o’clock', 'Ball curves gently {lead}'],
    preview: { stroke: 'half', showFault: 'push-slice', camera: 'face-on' }, demo: { club: 'iron7', face: -1, path: 1, speedScale: 0.7 },
  },
  {
    id: 'tee-line', name: 'Tees-in-Ground Divot Line', tagline: 'Hit the tees in front of the line, not the line.',
    cats: ['contact'], level: 1, minutes: 10, reps: 15, repUnit: 'swings', club: 'iron7', props: [P.tees(3)],
    fixes: ['fat', 'thin'], fixesLabel: 'Fixes: fat and thin shots',
    feel: 'Hit down and through the tees.', real: 'Ground contact starts after the ball.',
    setup: ['Draw a line (or lay a stick) across your stance.', 'Ball on the line, three tees just in front.', 'Clip the tees, not the line.'],
    checkpoints: ['Club clips the tees in front of the line', 'No turf touched behind the line', '8 of 10 swings brush in front'],
    preview: { stroke: 'half', showFault: 'thin', camera: 'face-on' }, demo: { club: 'iron7', face: 0, path: 0, speedScale: 0.75 },
  },
  {
    id: 'feet-together', name: 'Feet-Together Balance', tagline: 'Turn around a still center at 60% speed.',
    cats: ['tempo', 'weight', 'curves'], level: 1, minutes: 10, reps: 15, repUnit: 'swings', club: 'iron7', props: [],
    fixes: ['push-draw', 'push'], fixesLabel: 'Fixes: swaying and lunging',
    feel: 'Turn in a barrel; hold the finish.', real: 'Body turns without sliding toward the target.',
    setup: ['Feet together, ball in the middle.', 'Three-quarter swings at 60% speed.', 'Hold the finish and count to three.'],
    checkpoints: ['Feet touching the whole swing', 'Finish held without stepping', 'Ball first contact at 60% speed'],
    preview: { stroke: 'three-quarter', showFault: 'push-draw', camera: 'face-on' }, demo: { club: 'iron7', face: 0, path: 0, speedScale: 0.7 },
  },
  {
    id: 'pause-top', name: 'Pause-at-Top Tempo', tagline: 'A one-beat pause stops the rush from the top.',
    cats: ['tempo'], level: 1, minutes: 10, reps: 12, repUnit: 'swings', club: 'iron7', props: [],
    fixes: ['slice'], fixesLabel: 'Fixes: rushing the downswing',
    feel: 'Pause, then the {lead} hip starts down.', real: 'Lower body leads the downswing.',
    setup: ['Normal 7-iron setup.', 'Swing to the top and say “one”.', 'Start down with the lower body.'],
    checkpoints: ['Clear one-second pause at the top', '{lead} hip moves before the hands', 'Balanced at the finish'],
    preview: { stroke: 'full', camera: 'face-on' }, demo: { club: 'iron7', face: 0, path: 0 },
  },
  {
    id: 'chair-hips', name: 'Chair Hip-Depth', tagline: 'Keep your hips back so you stop standing up.',
    cats: ['contact'], level: 1, minutes: 10, reps: 15, repUnit: 'swings', club: 'iron7', props: [P.chair()],
    fixes: ['topped', 'thin', 'shank'], fixesLabel: 'Fixes: standing up, shanks and tops',
    feel: 'Seat touches the chair through impact.', real: 'Hip depth and posture held until after impact.',
    setup: ['Put a chair (or your bag) behind you.', 'Set up so your seat just touches it.', 'Swing and keep contact through impact.'],
    checkpoints: ['Seat touches the chair at address', '{lead} glute still touching at impact', 'Chest stays down until after impact'],
    preview: { stroke: 'three-quarter', showFault: 'topped', camera: 'dtl' }, demo: { club: 'iron7', face: 0, path: 0, speedScale: 0.8 },
  },
  {
    id: 'lead-arm', name: 'Lead-Arm-Only Half Swing', tagline: 'Let the lead arm control the clubface.',
    cats: ['curves', 'contact'], level: 2, minutes: 10, reps: 15, repUnit: 'swings', club: 'wedge', props: [],
    fixes: ['hook', 'thin'], fixesLabel: 'Fixes: hooks and flips',
    feel: '{lead} arm pulls the club like cracking a whip.', real: '{lead} wrist flat at impact.',
    setup: ['Choke down on a wedge.', '{trail} hand behind your back.', 'Small 8-to-4 swings, then 9-to-3.'],
    checkpoints: ['{lead} wrist flat (not cupped) at impact', 'Club brushes the grass after the ball', '{lead} arm stays straight to 3 o’clock'],
    preview: { stroke: 'half', showFault: 'hook', camera: 'face-on' }, demo: { club: 'wedge', face: 0, path: 0, speedScale: 0.6 },
  },
  {
    id: 'driver-tilt', name: 'Driver Spine-Tilt & Tee Height', tagline: 'Tilt away, tee it high, hit up on it.',
    cats: ['driver'], level: 1, minutes: 10, reps: 10, repUnit: 'swings', club: 'driver', props: [P.tees(1)],
    fixes: ['sky-ball'], fixesLabel: 'Fixes: sky balls and pop-ups',
    feel: '{lead} shoulder high; sweep it up.', real: 'Club rising 2–5° at impact.',
    setup: ['Tee it so half the ball sits above the clubhead.', 'Ball off the inside of the {lead} heel.', '{trail} shoulder lower, head behind the ball.'],
    checkpoints: ['Half the ball above the clubhead top', 'Spine tilted away from the target', 'Tee left standing, no marks on top'],
    preview: { stroke: 'full', showFault: 'sky-ball', camera: 'face-on' }, demo: { club: 'driver', face: 0, path: 0 },
  },
  {
    id: 'toe-up-chip', name: 'Toe-Up to Toe-Up Chip', tagline: 'A small, square, quiet chipping stroke.',
    cats: ['short-game'], level: 1, minutes: 10, reps: 20, repUnit: 'chips', club: 'chip', props: [],
    fixes: ['fat', 'thin'], fixesLabel: 'Fixes: chunked and bladed chips',
    feel: 'Rock the shoulders like a putt.', real: 'Hands ahead; toe up back and through.',
    setup: ['Choke down 1–2 inches; lighter grip; open stance.', 'Ball back of center, 70% on the {lead} foot.', 'Swing hip-to-hip with a wedge.'],
    checkpoints: ['70% on the {lead} foot the whole stroke', 'Toe points up in both directions', 'Hands ahead, no wrist flip'],
    preview: { stroke: 'chip', showFault: 'fat', camera: 'face-on' }, demo: { club: 'chip', face: 0, path: 0 },
  },

  // ------------------------------------------------------------ NEW putting & short-game drills (DR-04)
  {
    id: 'shank-gate', name: 'Shank Gate', tagline: 'Miss the tee outside the toe and the shanks vanish.',
    cats: ['contact', 'short-game'], level: 2, minutes: 10, reps: 15, repUnit: 'swings', club: 'wedge', props: [P.tees(1), P.headcover()],
    fixes: ['shank'], fixesLabel: 'Fixes: shanks', isNew: true,
    feel: 'Strike it off the toe.', real: 'Center strike; hands stay on their address line.',
    setup: ['Ball down, then a tee or headcover 1 inch outside the toe.', 'Half swings with a wedge.', 'Miss the gate; contact the ball only.'],
    checkpoints: ['Tee or headcover untouched', 'Strike mark center or slightly toward the toe', 'Weight stays in the middle of your feet'],
    preview: { stroke: 'half', showFault: 'shank', camera: 'overhead' }, demo: { club: 'wedge', face: 0, path: 0, speedScale: 0.6 },
  },
  {
    id: 'putting-gate', name: 'Putting Gate', tagline: 'Two tees and a coin prove the face is square.',
    cats: ['putting'], level: 1, minutes: 10, reps: 20, repUnit: 'putts', club: 'putter', props: [P.tees(2), P.coin()],
    fixes: ['putt-push', 'putt-pull'], fixesLabel: 'Fixes: missed short putts', isNew: true,
    feel: 'Putter face looks at the target the whole stroke.', real: 'Face square to the arc at impact.',
    setup: ['Two tees just wider than the putter head.', 'Place a coin 12 inches ahead on your line.', 'Putt through the gate and over the coin.'],
    checkpoints: ['Putter never touches the tees', 'Ball rolls over the coin', 'Head and lower body stay still'],
    preview: { stroke: 'putt', showFault: 'putt-push', camera: 'overhead' }, demo: { club: 'putter', face: 0, path: 0 },
  },
  {
    id: 'lead-hand-putts', name: 'Lead-Hand-Only Putts', tagline: 'One hand on the putter quiets a jabby trail hand.',
    cats: ['putting'], level: 1, minutes: 10, reps: 20, repUnit: 'putts', club: 'putter', props: [],
    fixes: ['putt-pull'], fixesLabel: 'Fixes: pulled putts', isNew: true,
    feel: 'Listen for it to drop; {lead} wrist flat.', real: 'Shoulders rock the putter; hands stay quiet.',
    setup: ['Putt from 3 feet with the {lead} hand only.', 'Keep the {lead} wrist flat, back and through.', 'Then try {lead}-hand-low with both hands.'],
    checkpoints: ['{lead} wrist flat through the finish', 'Back and through take equal time', 'Head still until the ball is gone'],
    variants: [{ id: 'lead-hand-low', label: '{lead}-hand-low trial' }],
    preview: { stroke: 'putt', showFault: 'putt-pull', camera: 'face-on' }, demo: { club: 'putter', face: 0, path: 0, speedScale: 0.55 },
  },
  {
    id: 'ladder-lag', name: 'Ladder Lag Putting', tagline: 'Roll putts to 3, 6 and 9 feet to own your speed.',
    cats: ['putting'], level: 1, minutes: 10, reps: 15, repUnit: 'putts', club: 'putter', props: [P.markers(3)],
    fixes: ['putt-push', 'putt-pull'], fixesLabel: 'Fixes: distance control', isNew: true,
    feel: 'Longer swing, same rhythm.', real: 'Stroke length sets distance; tempo stays 1:1.',
    setup: ['Place markers at 3, 6 and 9 feet.', 'Putt one ball to each, closest first.', 'Restart if any ball rolls past the next marker.'],
    checkpoints: ['Each putt stops within a foot of its marker', 'Back and through take equal time', 'Putter stays low to the ground'],
    preview: { stroke: 'putt', camera: 'overhead' }, demo: { club: 'putter', face: 0, path: 0, speedScale: 0.8 },
  },
  {
    id: 'towel-chip', name: 'Landing-Spot Towel Chip', tagline: 'Land every chip on a towel and let it roll.',
    cats: ['short-game'], level: 1, minutes: 10, reps: 20, repUnit: 'chips', club: 'chip', props: [P.towel()],
    fixes: ['fat', 'thin'], fixesLabel: 'Fixes: chips that fly too far or too short', isNew: true,
    feel: 'Look at the towel, not the hole.', real: 'Same stroke; landing spot controls the roll.',
    setup: ['Lay a towel 3 steps onto the green.', 'Chip with a pitching wedge, hands ahead.', 'Land the ball on the towel, then let it roll.'],
    checkpoints: ['Ball lands on the towel', 'Hands ahead at impact, no flip', 'Same short finish every chip'],
    preview: { stroke: 'chip', showFault: 'thin', camera: 'face-on' }, demo: { club: 'chip', face: 0, path: 0 },
  },

  // ------------------------------------------------------------ small check drills linked from fault cards
  {
    id: 'neutral-grip-check', name: 'Neutral-Grip Check', tagline: 'Count your knuckles to stop the hook.',
    cats: ['curves'], level: 1, minutes: 5, reps: 10, repUnit: 'swings', club: 'iron7', props: [P.mirror()],
    fixes: ['hook', 'push-slice'], fixesLabel: 'Fixes: hooks from a strong grip',
    feel: 'See two knuckles on the {lead} hand.', real: '2–2.5 knuckles visible; V’s point between chin and {trail} shoulder.',
    setup: ['Grip the club facing a mirror.', 'Count the knuckles you see on your {lead} hand.', 'Turn the hands until 2–2.5 show, then swing.'],
    checkpoints: ['2–2.5 {lead} knuckles visible', 'V’s point between chin and {trail} shoulder', 'Ball flight curves less'],
    preview: { stroke: 'half', showFault: 'hook', camera: 'face-on' }, demo: { club: 'iron7', face: 0, path: 0, speedScale: 0.7 },
  },
  {
    id: 'alignment-feet', name: 'Stick at the Feet + Target Check', tagline: 'Make sure you are actually aimed at the target.',
    cats: ['curves'], level: 1, minutes: 5, reps: 10, repUnit: 'swings', club: 'iron7', props: [P.sticks(1)],
    fixes: ['push', 'pull'], fixesLabel: 'Fixes: aiming off target',
    feel: 'Toes on a railroad track beside the target.', real: 'Feet, hips and shoulders parallel to the target line.',
    setup: ['Lay a stick along your toes.', 'Step behind the ball; check the stick aims beside the target.', 'Re-aim, then hit.'],
    checkpoints: ['Stick parallel to the target line', 'Ball starts on target', 'Same aim check before every shot'],
    preview: { stroke: 'full', showFault: 'push', camera: 'dtl' }, demo: { club: 'iron7', face: 0, path: 0 },
  },
  {
    id: 'shoulder-stick', name: 'Stick Across the Chest', tagline: 'Check your shoulders are not aimed left at address.',
    cats: ['curves'], level: 1, minutes: 5, reps: 10, repUnit: 'swings', club: 'iron7', props: [P.sticks(1)],
    fixes: ['pull', 'slice'], fixesLabel: 'Fixes: pulls',
    feel: 'Shoulders feel closed at address.', real: 'Shoulders parallel to the target line.',
    setup: ['Set up, then hold a stick across your chest.', 'Check where the stick points.', 'Turn the shoulders until it matches the target line.'],
    checkpoints: ['Stick parallel to the target line', 'Ball starts on target', 'Shoulders checked every shot'],
    preview: { stroke: 'full', showFault: 'pull', camera: 'dtl' }, demo: { club: 'iron7', face: 0, path: 0 },
  },
  {
    id: 'aim-line-ball', name: 'Aim Line on the Ball', tagline: 'Draw a line on the ball and aim the face with it.',
    cats: ['putting'], level: 1, minutes: 5, reps: 10, repUnit: 'putts', club: 'putter', props: [P.mirror()],
    fixes: ['putt-push'], fixesLabel: 'Fixes: aiming the putter off line',
    feel: 'Putter face matches the line on the ball.', real: 'Face aimed square at the start line.',
    setup: ['Draw a line on the ball and aim it at the hole.', 'Set the putter face square to that line.', 'Use a putting mirror to check your eyes.'],
    checkpoints: ['Face square to the ball line', 'Eyes over or just inside the ball', 'Line rolls end over end'],
    preview: { stroke: 'putt', showFault: 'putt-push', camera: 'overhead' }, demo: { club: 'putter', face: 0, path: 0, speedScale: 0.6 },
  },
  {
    id: 'coin-gate', name: 'Coin Gate 12 Inches Ahead', tagline: 'Roll every putt over a coin to prove your start line.',
    cats: ['putting'], level: 1, minutes: 5, reps: 20, repUnit: 'putts', club: 'putter', props: [P.coin()],
    fixes: ['putt-pull', 'putt-push'], fixesLabel: 'Fixes: putts starting off line',
    feel: 'Roll it over the coin.', real: 'Ball starts on the line the face points.',
    setup: ['Place a coin 12 inches ahead on your line.', 'Putt from 4 feet.', 'Count how many roll over the coin.'],
    checkpoints: ['Ball rolls over the coin', 'Putter face square at impact', 'Head still until the ball is gone'],
    preview: { stroke: 'putt', showFault: 'putt-pull', camera: 'overhead' }, demo: { club: 'putter', face: 0, path: 0, speedScale: 0.6 },
  },
];

export const NEW_DRILL_IDS = ['shank-gate', 'putting-gate', 'lead-hand-putts', 'ladder-lag', 'towel-chip'] as const;
export const drillById = (id: string): Drill | undefined => DRILLS.find((d) => d.id === id);

/** Replace {lead}/{trail} with the side words for this handedness (matches setups.ts fill()). */
export function fillHand(t: string, hand: Hand): string {
  const lead = hand === 'rh' ? 'left' : 'right';
  const trail = hand === 'rh' ? 'right' : 'left';
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return t
    .replace(/(^|[.!?]\s+)\{lead\}/g, (_m, p: string) => p + cap(lead))
    .replace(/(^|[.!?]\s+)\{trail\}/g, (_m, p: string) => p + cap(trail))
    .replace(/\{lead\}/g, lead)
    .replace(/\{trail\}/g, trail);
}
