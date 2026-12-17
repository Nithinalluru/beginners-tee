import type { Waypoint, Mods, Prop, ClubKind, MistakeId, V3 } from '../scripts/engine';

export type DrillCat = 'contact' | 'slice' | 'weight' | 'path' | 'tempo' | 'driver' | 'short';
export const DRILL_CATS: { id: 'all' | DrillCat; label: string }[] = [
  { id: 'all', label: 'All' }, { id: 'contact', label: 'Contact & Compression' }, { id: 'slice', label: 'Stop the Slice' },
  { id: 'weight', label: 'Weight Shift' }, { id: 'path', label: 'Swing Path' }, { id: 'tempo', label: 'Tempo & Balance' },
  { id: 'driver', label: 'Driver' }, { id: 'short', label: 'Short Game' },
];
export interface Drill {
  id: string; name: string; tagline: string; cats: DrillCat[]; level: 1 | 2 | 3; minutes: number; reps: number;
  fixes: string; feel: string; checkpoints: [string, string, string]; setup: string[];
  seq: Waypoint[]; club?: ClubKind; mods?: Mods; props: Prop[]; yaw: number; pitch?: number; ghost?: MistakeId; lines?: boolean; plane?: boolean;
}
const H = (pos: number, dur: number): Waypoint => ({ pos, dur });
const BALL: V3 = [1, 2.2, 66];
const HALF: Waypoint[] = [H(1, 0), H(1, 0.5), { pos: 2, dur: 0.45, ease: 'in' }, { pos: 3, dur: 0.4, ease: 'out' }, H(3, 0.2), { pos: 5.6, dur: 0.3, ease: 'in' }, { pos: 7, dur: 0.16, ease: 'linear' }, { pos: 9, dur: 0.38, ease: 'out' }, H(9, 0.8), { pos: 1, dur: 0.9 }];
const FULL: Waypoint[] = [H(1, 0), H(1, 0.6), { pos: 2, dur: 0.38, ease: 'in' }, { pos: 3, dur: 0.3, ease: 'linear' }, { pos: 4, dur: 0.32, ease: 'out' }, H(4, 0.06), { pos: 5, dur: 0.14, ease: 'in' }, { pos: 7, dur: 0.12, ease: 'linear' }, { pos: 9, dur: 0.2, ease: 'linear' }, { pos: 10, dur: 0.35, ease: 'out' }, H(10, 1.1), { pos: 1, dur: 1.0 }];
const tees = (xs: number[], z: number): Prop[] => xs.map((x) => ({ kind: 'tee', a: [x, 0, z] as V3, color: '#E3A83B' }));

export const DRILLS: Drill[] = [
  {
    id: 'towel-behind-ball', name: 'Towel Behind the Ball', tagline: 'Miss the towel, catch the ball first.', cats: ['contact', 'weight'], level: 1, minutes: 10, reps: 15,
    fixes: 'Fat & thin shots (low point behind the ball)', feel: 'Hands over your lead thigh at impact. Brush the grass in front of the ball.',
    checkpoints: ['Towel untouched after the swing', 'Divot or brush mark starts after the ball', 'Finish holding 80%+ on the lead foot'],
    setup: ['Fold a towel lengthwise', 'Lay it 4–6 inches behind the ball, on the target line', 'Half swings first, then 3/4'],
    seq: HALF, mods: { amplitude: 0.85 }, yaw: 0, pitch: 14, ghost: 'flip',
    props: [{ kind: 'towel', a: [-34, 0.4, 54], b: [-16, 0.4, 54], c: [-16, 0.4, 80], d: [-34, 0.4, 80], color: 'rgba(247,245,239,0.85)' }],
  },
  {
    id: 'headcover-under-arm', name: 'Headcover Under Trail Arm', tagline: 'Keep the arms connected to the chest turn.', cats: ['slice', 'path'], level: 1, minutes: 8, reps: 12,
    fixes: 'Over-the-top, chicken wing, disconnected arms', feel: 'Your chest swings the arms. The headcover stays pinned until after impact.',
    checkpoints: ['Headcover stays in until the ball is gone', 'Trail elbow stays in front of the trail hip', 'Ball starts on or right of target'],
    setup: ['Tuck a headcover or glove under your trail armpit', 'Hit 9-to-3 swings at 70% speed', 'Let it drop only in the follow-through'],
    seq: HALF, mods: { amplitude: 0.85 }, yaw: 90, ghost: 'overTheTop', props: [{ kind: 'headcover', color: '#E3A83B' }],
  },
  {
    id: 'alignment-gate', name: 'Alignment Stick Gate', tagline: 'Swing from inside the gate to kill the slice path.', cats: ['slice', 'path'], level: 2, minutes: 12, reps: 20,
    fixes: 'Out-to-in path, slices, pulls', feel: 'Swing out toward right field. The club approaches from inside the near stick.',
    checkpoints: ['Club never touches the outside stick', 'Divot points at or slightly right of target', 'Ball flight starts right, curves back'],
    setup: ['Stick 1 on the ground, 2 inches outside the ball, parallel to target', 'Stick 2 inside the ball, near the toes', 'Swing through the gate without clipping'],
    seq: FULL, yaw: 90, pitch: 22, ghost: 'overTheTop', plane: true,
    props: [{ kind: 'stick', a: [-70, 0.8, 80], b: [80, 0.8, 80], color: '#E3A83B' }, { kind: 'stick', a: [-70, 0.8, 50], b: [80, 0.8, 50], color: '#E5534B' }],
  },
  {
    id: 'step-through', name: 'Step-Through Compression', tagline: 'Walk through the shot like Gary Player.', cats: ['weight', 'contact'], level: 2, minutes: 10, reps: 12,
    fixes: 'Hanging back, reverse pivot, weak fades', feel: 'Your trail foot steps toward the target as the ball leaves. Pressure goes lead foot first.',
    checkpoints: ['Trail foot steps past the lead foot', 'Chest faces the target at the finish', 'Ball-first contact with a forward divot'],
    setup: ['Normal setup with a 7-iron', 'Swing to the finish and keep walking', 'Trail foot steps forward like walking to the target'],
    seq: FULL, mods: { stepThrough: true }, yaw: 0, ghost: 'hangBack', props: [],
  },
  {
    id: 'nine-to-three', name: '9-to-3 L-to-L', tagline: 'The foundation swing for pure contact.', cats: ['contact', 'tempo'], level: 1, minutes: 15, reps: 25,
    fixes: 'Flipping, inconsistent contact, overswinging', feel: 'Make an “L” on the way back and a mirror “L” through. Quiet hands, rotating chest.',
    checkpoints: ['Lead arm parallel, shaft vertical (L)', 'Hands lead the clubhead at impact', 'Mirror L at 3 o’clock, chest to target'],
    setup: ['8-iron, ball in the middle', 'Swing only to 9 o’clock and 3 o’clock', 'Pause in each L for one second while learning'],
    seq: HALF, mods: { amplitude: 0.82 }, yaw: 0, ghost: 'flip', props: [],
  },
  {
    id: 'pump-and-go', name: 'Pump-and-Go Shallowing', tagline: 'Rehearse the slot twice, then swing.', cats: ['slice', 'path'], level: 2, minutes: 10, reps: 12,
    fixes: 'Over-the-top cast, steep downswing', feel: 'From the top, the trail elbow drops to your hip pocket. Pump twice, then go.',
    checkpoints: ['Hands drop straight down on each pump', 'Shaft points at the target line at P6', 'Divot is shallow and straight'],
    setup: ['Swing to the top', 'Pump down to hip height and back up twice', 'On the third, swing through and hit'],
    seq: [H(1, 0), H(1, 0.4), { pos: 4, dur: 1.0 }, H(4, 0.3), { pos: 5.6, dur: 0.6 }, { pos: 4, dur: 0.6 }, { pos: 5.6, dur: 0.6 }, { pos: 4, dur: 0.6 }, H(4, 0.15), { pos: 5, dur: 0.16, ease: 'in' }, { pos: 7, dur: 0.12, ease: 'linear' }, { pos: 10, dur: 0.6, ease: 'out' }, H(10, 0.8), { pos: 1, dur: 0.9 }],
    yaw: 90, ghost: 'overTheTop', plane: true, props: [],
  },
  {
    id: 'split-hand', name: 'Split-Hand Release', tagline: 'Feel the forearms rotate and square the face.', cats: ['slice', 'contact'], level: 1, minutes: 8, reps: 15,
    fixes: 'Open clubface, weak blocked slices', feel: 'The trail hand rolls over the lead hand after impact, like a forehand topspin shot.',
    checkpoints: ['Hands split 4–6 inches on the grip', 'Toe points up at 3 o’clock', 'Ball flight curves gently left (draw)'],
    setup: ['Slide the trail hand 4–6 inches down the grip', 'Make 9-to-3 swings', 'Feel the forearms rotate through impact'],
    seq: HALF, mods: { amplitude: 0.8, split: 12 }, yaw: 0, ghost: 'rollInside', props: [],
  },
  {
    id: 'tee-line', name: 'Tees-in-Ground Divot Line', tagline: 'Strike the line, then the tees in front.', cats: ['contact'], level: 1, minutes: 12, reps: 20,
    fixes: 'Fat shots, thin shots, finding low point', feel: 'Hit down and through the tees. The ground gets hit after the ball.',
    checkpoints: ['Club clips the tees in front of the line', 'No contact with the turf behind the line', '8 of 10 swings brush in front'],
    setup: ['Paint or chalk a line (or lay a stick) across your stance', 'Ball on the line, row of 3 tees just in front', 'Hit the tees, not the line'],
    seq: HALF, mods: { amplitude: 0.85 }, yaw: 0, pitch: 18, ghost: 'flip',
    props: [{ kind: 'line', a: [BALL[0], 0.3, 30], b: [BALL[0], 0.3, 100], color: 'rgba(247,245,239,0.85)' }, ...tees([9, 17, 25], 66)],
  },
  {
    id: 'feet-together', name: 'Feet-Together Balance', tagline: 'If you can’t balance, you’re swinging with your arms.', cats: ['tempo', 'contact'], level: 1, minutes: 8, reps: 15,
    fixes: 'Swaying, lunging, rushing from the top', feel: 'Swing at 60% and turn around a still center. Hold the finish 3 seconds.',
    checkpoints: ['Feet touching the whole swing', 'Hold the finish without stepping', 'Ball-first contact at 60% speed'],
    setup: ['Feet together, ball in the middle', 'Three-quarter swings at 60% speed', 'Hold the finish and count to three'],
    seq: FULL, mods: { feetTogether: true, amplitude: 0.85 }, yaw: 0, ghost: 'sway', props: [],
  },
  {
    id: 'pause-top', name: 'Pause-at-Top Tempo', tagline: 'Kill the rush. Let the lower body start.', cats: ['tempo', 'weight'], level: 2, minutes: 10, reps: 12,
    fixes: 'Quick transition, casting, over-the-top', feel: 'Pause one full beat at the top, then start down with your lead hip.',
    checkpoints: ['Clear 1-second pause at the top', 'Lead hip moves before the hands', 'Still balanced at the finish'],
    setup: ['Normal 7-iron setup', 'Swing to the top and say “one”', 'Start down with the lower body'],
    seq: [H(1, 0), H(1, 0.5), { pos: 2, dur: 0.45, ease: 'in' }, { pos: 3, dur: 0.35, ease: 'linear' }, { pos: 4, dur: 0.35, ease: 'out' }, H(4, 1.1), { pos: 5, dur: 0.16, ease: 'in' }, { pos: 7, dur: 0.12, ease: 'linear' }, { pos: 10, dur: 0.55, ease: 'out' }, H(10, 0.9), { pos: 1, dur: 0.9 }],
    yaw: 0, ghost: 'cast', props: [],
  },
  {
    id: 'chair-hips', name: 'Chair Hip-Depth', tagline: 'Keep your butt on the chair through impact.', cats: ['contact', 'path'], level: 2, minutes: 10, reps: 12,
    fixes: 'Early extension, shanks, thins, standing up', feel: 'Trail glute touches the chair at the top, lead glute touches it at impact.',
    checkpoints: ['Butt touches the chair at address', 'Lead glute still touching at impact', 'Chest stays down until after impact'],
    setup: ['Put a chair (or bag) behind you', 'Set up so your butt just touches it', 'Swing and keep contact through impact'],
    seq: HALF, mods: { amplitude: 0.85 }, yaw: 90, ghost: 'earlyExtension', props: [{ kind: 'chair', a: [0, 0, -24], color: '#E3A83B' }],
  },
  {
    id: 'lead-arm', name: 'Lead-Arm-Only Half Swing', tagline: 'Train the lead side to control the face.', cats: ['contact', 'path'], level: 3, minutes: 8, reps: 15,
    fixes: 'Trail-hand dominance, flips, pulls', feel: 'The lead arm pulls the club like cracking a whip. Lead wrist flat at impact.',
    checkpoints: ['Lead wrist flat (not cupped) at impact', 'Club brushes the grass after the ball', 'Lead arm stays extended to 3 o’clock'],
    setup: ['Choke down on a wedge', 'Trail hand behind your back', 'Small 8-to-4 swings, then 9-to-3'],
    seq: HALF, club: 'wedge', mods: { amplitude: 0.7, leadOnly: true }, yaw: 0, ghost: 'flip', props: [],
  },
  {
    id: 'driver-tilt', name: 'Driver Spine-Tilt & Tee Height', tagline: 'Tilt away, tee it high, hit up on it.', cats: ['driver'], level: 1, minutes: 10, reps: 10,
    fixes: 'Sky balls, pop-ups, chopping down, slicing the driver', feel: 'Lead shoulder higher than trail at address. Sweep the ball off the tee on the way up.',
    checkpoints: ['Half the ball above the driver crown', 'Ball off the lead heel, spine tilted away', 'No tee damage, no crown marks'],
    setup: ['Tee it so half the ball sits above the crown', 'Ball off the inside of the lead heel', 'Trail shoulder lower, head behind the ball'],
    seq: FULL, club: 'driver', yaw: 0, ghost: 'overTheTop', lines: true, props: [],
  },
  {
    id: 'toe-up-chip', name: 'Toe-Up to Toe-Up Chip', tagline: 'Short game: a small, square, quiet stroke.', cats: ['short'], level: 1, minutes: 10, reps: 20,
    fixes: 'Chunked and bladed chips, flippy wrists', feel: 'Rock the shoulders like a putting stroke. Toe up back, toe up through.',
    checkpoints: ['Weight 70% lead the whole stroke', 'Toe points up in both directions', 'Hands ahead, no wrist flip'],
    setup: ['Narrow stance, ball back of center', 'Lean 70% onto your lead foot', 'Swing hip-to-hip with a wedge'],
    seq: [H(1, 0), H(1, 0.5), { pos: 2.2, dur: 0.6 }, H(2.2, 0.1), { pos: 7, dur: 0.45, ease: 'inOut' }, { pos: 8.4, dur: 0.4, ease: 'out' }, H(8.4, 0.8), { pos: 1, dur: 0.8 }],
    club: 'wedge', mods: { amplitude: 0.45 }, yaw: 0, ghost: 'flip', props: [{ kind: 'line', a: [80, 0.3, 60], b: [220, 0.3, 60], color: 'rgba(227,168,59,0.7)' }],
  },
];
