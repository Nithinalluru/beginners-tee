import type { MistakeId, Waypoint } from '../scripts/engine';

export interface Flight { start: number; curve: number; apex: number; carry: number; roll: number; ground?: boolean; turf?: boolean; }
export interface Miss { id: string; name: string; short: string; desc: string; flight: Flight; color: string; clues: ('divot' | 'strike')[]; resolve: (divot: string, strike: string) => string; }
export const STRAIGHT: Flight = { start: 0, curve: 0, apex: 28, carry: 150, roll: 8 };

export const MISSES: Miss[] = [
  { id: 'slice', name: 'Banana Slice', short: 'Slice', desc: 'Starts straight or left, curves hard right.', color: '#E5534B', flight: { start: -4, curve: 38, apex: 26, carry: 140, roll: 6 }, clues: ['divot', 'strike'],
    resolve: (d, s) => (d === 'outToIn' || s === 'heel' ? 'ott' : 'openFace') },
  { id: 'pull', name: 'Pull / Pull-Hook', short: 'Pull', desc: 'Starts left, dives further left.', color: '#E3A83B', flight: { start: -9, curve: -16, apex: 22, carry: 145, roll: 12 }, clues: ['divot', 'strike'],
    resolve: (d) => (d === 'outToIn' ? 'ott' : 'closedFace') },
  { id: 'chunk', name: 'Chunk / Fat', short: 'Fat', desc: 'Heavy turf before the ball, weak short pop.', color: '#B9854B', flight: { start: 1, curve: 2, apex: 9, carry: 55, roll: 4, turf: true }, clues: ['divot', 'strike'],
    resolve: (d) => (d === 'behind' ? 'hangBack' : d === 'outToIn' ? 'ott' : 'flip') },
  { id: 'thin', name: 'Thin / Skulled', short: 'Thin', desc: 'Low screaming bullet off the bottom groove.', color: '#7FB7E8', flight: { start: 1, curve: 3, apex: 5, carry: 110, roll: 40 }, clues: ['divot', 'strike'],
    resolve: (d) => (d === 'behind' ? 'flip' : 'earlyExt') },
  { id: 'shank', name: 'Hosel Shank', short: 'Shank', desc: 'Darts 45° right off the hosel.', color: '#F07FA8', flight: { start: 42, curve: 4, apex: 6, carry: 50, roll: 10 }, clues: ['strike', 'divot'],
    resolve: (d) => (d === 'outToIn' ? 'ott' : 'earlyExt') },
  { id: 'push', name: 'Straight Push', short: 'Push', desc: 'Starts right, stays right.', color: '#B79CF0', flight: { start: 9, curve: 1, apex: 26, carry: 148, roll: 8 }, clues: ['divot', 'strike'],
    resolve: (d) => (d === 'inToOut' || d === 'after' ? 'stuck' : 'earlyExt') },
  { id: 'sky', name: 'Driver Sky Ball', short: 'Sky', desc: 'Super high, short, off the crown.', color: '#9BE8C8', flight: { start: -2, curve: 4, apex: 52, carry: 120, roll: 2 }, clues: ['strike', 'divot'],
    resolve: () => 'steep' },
  { id: 'top', name: 'Topped Grounder', short: 'Top', desc: 'Rolls along the grass, never gets airborne.', color: '#F2C94C', flight: { start: 0, curve: 0, apex: 0.6, carry: 0, roll: 70, ground: true }, clues: ['divot', 'strike'],
    resolve: (d) => (d === 'behind' ? 'hangBack' : 'earlyExt') },
];

export const CLUES = {
  divot: {
    q: 'What does your divot (or brush mark) look like?',
    opts: [
      { id: 'behind', name: 'Starts behind the ball', note: 'Turf first, then ball' },
      { id: 'outToIn', name: 'Angled left of target', note: 'Points out-to-in' },
      { id: 'graze', name: 'No divot / shallow graze', note: 'Barely touched the grass' },
      { id: 'after', name: 'Starts after the ball', note: 'Straight, toward target' },
      { id: 'inToOut', name: 'Angled right of target', note: 'Points in-to-out' },
    ],
  },
  strike: {
    q: 'Where is the strike mark on the face?',
    opts: [
      { id: 'heel', name: 'Heel / hosel', note: 'Near the shaft' },
      { id: 'toe', name: 'Toe', note: 'Out at the end' },
      { id: 'low', name: 'Bottom groove', note: 'Low on the face' },
      { id: 'crown', name: 'Crown / top line', note: 'Ball-mark on top' },
      { id: 'center', name: 'Center', note: 'Right on the sweet spot' },
    ],
  },
} as const;

export interface Cause {
  id: string; name: string; rootCause: string; ignore: string; feel: string; drills: [string, string];
  ghost: MistakeId; yaw: number; seq: Waypoint[];
  fault: { path: number; face: number; low: number }; fix: { path: number; face: number; low: number };
  body: string;
}
const W = (pos: number, dur: number, ease?: Waypoint['ease']): Waypoint => ({ pos, dur, ease });
const DOWN: Waypoint[] = [W(4, 0), W(4, 0.6), W(5, 0.7), W(7, 0.7), W(8.5, 0.6), W(8.5, 0.8), W(4, 1.1)];
export const CAUSES: Record<string, Cause> = {
  ott: { id: 'ott', name: 'Over-the-Top Swing Path', rootCause: 'Your shoulders start the downswing, so the club moves out and across the ball (out-to-in).',
    ignore: 'Ignore “aim more left” and “grip stronger” band-aids. The fix is the downswing sequence: hips first, hands drop.',
    feel: 'Trail elbow drops into your trail pocket before you turn.', drills: ['pump-and-go', 'alignment-gate'], ghost: 'overTheTop', yaw: 90, seq: DOWN,
    fault: { path: -9, face: 4, low: 1 }, fix: { path: 2, face: 0, low: 3 }, body: 'Hands move out toward the ball at P5 (coral) instead of dropping inside (emerald).' },
  openFace: { id: 'openFace', name: 'Open Clubface at Impact', rootCause: 'The face is open to your path at impact: a weak grip and no forearm rotation.',
    ignore: 'Your path might be fine. Stop swinging left to fight it. Square the face first.',
    feel: 'Trail palm faces the ground through impact, like a topspin forehand.', drills: ['split-hand', 'nine-to-three'], ghost: 'rollInside', yaw: 90,
    seq: [W(1, 0), W(1, 0.6), W(2, 1.1), W(2, 0.9), W(1, 0.9)],
    fault: { path: 0, face: 8, low: 2 }, fix: { path: 1, face: 0, low: 3 }, body: 'Rolling the face open in the takeaway (coral) leaves it open at impact.' },
  closedFace: { id: 'closedFace', name: 'Closed Clubface (Flip & Roll)', rootCause: 'Your hands flip and roll over through impact, shutting the face left of the target.',
    ignore: 'Don’t weaken your grip yet. Keep the hands ahead and let the body rotate the face.',
    feel: 'Lead wrist flat, hands ahead: chest keeps turning so the hands don’t have to.', drills: ['lead-arm', 'nine-to-three'], ghost: 'flip', yaw: 0, seq: DOWN,
    fault: { path: -3, face: -8, low: -1 }, fix: { path: 0, face: 0, low: 3 }, body: 'Hands stall and the club passes them (coral) instead of leading (emerald).' },
  hangBack: { id: 'hangBack', name: 'Weight Stays Back', rootCause: 'Pressure never moves to your lead foot, so the low point of the swing is behind the ball.',
    ignore: 'Ignore “keep your head down” and “stay behind it”. Move your pressure forward.',
    feel: 'Finish with 90% on your lead foot and the trail toe barely touching.', drills: ['step-through', 'towel-behind-ball'], ghost: 'hangBack', yaw: 0,
    seq: [W(4, 0), W(4, 0.5), W(7, 1.4), W(10, 1.0), W(10, 0.9), W(4, 1.1)],
    fault: { path: 0, face: 3, low: -4 }, fix: { path: 0, face: 0, low: 3 }, body: 'Body hangs on the trail side through impact (coral) instead of rotating onto the lead side.' },
  flip: { id: 'flip', name: 'Flip / Scoop at Impact', rootCause: 'You try to help the ball up, so the wrists flip and the club bottoms out early.',
    ignore: 'Ignore “hit up on it” for irons. Loft gets the ball up. You hit down.',
    feel: 'Hands beat the clubhead to the ball: hit it with the logo on your glove.', drills: ['nine-to-three', 'tee-line'], ghost: 'flip', yaw: 0,
    seq: [W(5, 0), W(5, 0.5), W(7, 1.4), W(7, 1.1), W(8, 0.7), W(5, 1.0)],
    fault: { path: 0, face: 2, low: -3 }, fix: { path: 0, face: 0, low: 3 }, body: 'Shaft leans back with hands behind the ball (coral) vs. forward shaft lean (emerald).' },
  earlyExt: { id: 'earlyExt', name: 'Early Extension (Standing Up)', rootCause: 'Your hips move toward the ball in the downswing and your chest stands up.',
    ignore: 'Not a “head up” problem. Your posture changes. Keep your hips back.',
    feel: 'Lead glute stays back against an imaginary wall through impact.', drills: ['chair-hips', 'lead-arm'], ghost: 'earlyExtension', yaw: 90,
    seq: [W(4, 0), W(4, 0.5), W(5.5, 0.8), W(7, 0.9), W(8.5, 0.8), W(8.5, 0.8), W(4, 1.1)],
    fault: { path: 3, face: 4, low: 1 }, fix: { path: 1, face: 0, low: 3 }, body: 'Pelvis thrusts toward the ball (coral). Hands have no room and the strike moves to the hosel or bottom groove.' },
  stuck: { id: 'stuck', name: 'Stalled Body (Club Stuck Behind)', rootCause: 'Your hips slide and stop turning, so the arms swing out to the right with nowhere to go.',
    ignore: 'Don’t aim left. Keep the body turning through impact so the club can come around.',
    feel: 'Belt buckle races to the target. Finish with your chest left of the target.', drills: ['feet-together', 'headcover-under-arm'], ghost: 'sway', yaw: 0,
    seq: [W(1, 0), W(1, 0.5), W(4, 1.3), W(4, 0.5), W(7, 0.7), W(10, 0.8), W(10, 0.7), W(1, 1.0)],
    fault: { path: 9, face: 7, low: 2 }, fix: { path: 2, face: 0, low: 3 }, body: 'Hips slide away from the target (coral) instead of turning in place.' },
  steep: { id: 'steep', name: 'Steep Chop with the Driver', rootCause: 'You chop down on a driver: spine tilted toward the target and ball/tee too low.',
    ignore: 'Not a club problem. Set up to hit UP on the ball: tilt away, tee it high, ball forward.',
    feel: 'Lead shoulder high at address. Sweep the ball off the tee on the way up.', drills: ['driver-tilt', 'pump-and-go'], ghost: 'overTheTop', yaw: 90, seq: DOWN,
    fault: { path: -6, face: 2, low: 4 }, fix: { path: 2, face: 0, low: -3 }, body: 'Steep, outside downswing (coral) vs. a shallow sweeping approach (emerald).' },
};
