import type { MistakeId, PinDef, Waypoint, ClubKind } from '../scripts/engine';

export interface Checkpoint { n: number; anchor: PinDef['anchor']; offset?: [number, number]; at: number; title: string; feel: string; real: string; }
export interface Stage {
  id: string; num: number; short: string; title: string; pRange: string; goal: string;
  seq: Waypoint[]; amplitude?: number; club?: ClubKind; yaw: number; overlay?: 'grip' | 'ballpos';
  mistake: { id: MistakeId; name: string; looksLike: string; causes: string };
  checkpoints: Checkpoint[];
  telemetry: string[];
}

const hold = (pos: number, dur: number): Waypoint => ({ pos, dur });
export const STAGES: Stage[] = [
  {
    id: 'grip', num: 1, short: 'Grip', title: 'Grip & Pressure', pRange: 'P0 → P1', yaw: 0, overlay: 'grip',
    goal: 'Neutral grip, light pressure. Both hand V’s point at your trail shoulder.',
    seq: [hold(1, 0), hold(1, 1.6), { pos: 1.18, dur: 0.55 }, { pos: 1, dur: 0.55 }, { pos: 1.18, dur: 0.55 }, { pos: 1, dur: 0.55 }, hold(1, 0.8)],
    mistake: { id: 'reach', name: 'Death grip & reaching', looksLike: 'Arms lock out and the hands push away from the body.', causes: 'Squeezing at 8/10 tightens forearms and shoulders, so the club can’t hinge or release.' },
    checkpoints: [
      { n: 1, anchor: 'handL', offset: [46, 4], at: 1, title: 'Lead-hand V → trail shoulder', feel: 'Like the handle is in your fingers and you could hang it from your last three fingers.', real: 'The V between thumb and index finger points between your chin and trail shoulder, 2–3 knuckles visible.' },
      { n: 2, anchor: 'handT', offset: [-38, 16], at: 1, title: 'Pressure 4/10', feel: 'Like holding a tube of toothpaste with the cap off: no squeeze-out.', real: 'Forearms stay soft so the wrists can hinge ~90° and the face can square itself.' },
      { n: 3, anchor: 'elL', offset: [46, -34], at: 1, title: 'Arms hang, not reach', feel: 'Arms feel heavy, like they’re hanging off your shoulders.', real: 'Hands sit about a fist-and-a-half from your thighs, under your chin.' },
    ],
    telemetry: ['hinge', 'lead'],
  },
  {
    id: 'setup', num: 2, short: 'Setup', title: 'Athletic Setup', pRange: 'P0 → P1', yaw: 90, overlay: 'ballpos',
    goal: 'Hinge from the hips, soft knees, spine tilted slightly away from target.',
    seq: [hold(0, 0), hold(0, 0.8), { pos: 1, dur: 1.4 }, hold(1, 1.8), { pos: 0, dur: 1.1 }],
    mistake: { id: 'posture', name: 'Squat & stand tall', looksLike: 'Knees bent like sitting in a chair, chest too upright.', causes: 'No hip hinge means no room for the arms: you’ll stand up through the ball (thins and shanks).' },
    checkpoints: [
      { n: 1, anchor: 'pelvis', offset: [-40, -8], at: 1, title: 'Hip hinge 35–40°', feel: 'Butt pushes back like closing a car door with your hips.', real: 'Spine tilts forward ~38° from the hips, not from the shoulders.' },
      { n: 2, anchor: 'kneeT', offset: [-36, 8], at: 1, title: 'Soft knees', feel: 'Ready-position knees like guarding in basketball.', real: 'Knees flex ~20° and sit over the balls of your feet.' },
      { n: 3, anchor: 'head', offset: [36, -20], at: 1, title: 'Arms hang under the shoulders', feel: 'Chin up, back flat, arms dangle straight down.', real: 'From down-the-line, a line drops from shoulder through the hands to the balls of the feet.' },
    ],
    telemetry: ['bend', 'lead'],
  },
  {
    id: 'takeaway', num: 3, short: 'Takeaway', title: 'One-Piece Takeaway', pRange: 'P1 → P2', yaw: 90,
    goal: 'Move the triangle (arms + chest) together until the shaft is parallel and toe-up.',
    seq: [hold(1, 0), hold(1, 0.5), { pos: 2, dur: 1.2 }, hold(2, 1.1), { pos: 1, dur: 1.0 }],
    mistake: { id: 'rollInside', name: 'Handsy roll-inside', looksLike: 'Hands whip the club behind you, face rolls open.', causes: 'Arms move without the chest. Club gets stuck behind, then you throw it over the top.' },
    checkpoints: [
      { n: 1, anchor: 'shL', offset: [36, -18], at: 2, title: 'Triangle intact', feel: 'Chest turns the club away. Hands feel passive, like they’re just along for the ride.', real: 'Arms and shoulders form a triangle that hasn’t changed shape at P2.' },
      { n: 2, anchor: 'toeTip', offset: [-12, -34], at: 2, title: 'Toe-up clubface', feel: 'Leading edge points to the sky like a handshake.', real: 'At shaft-parallel the clubface matches your spine angle, toe pointing up.' },
      { n: 3, anchor: 'handL', offset: [30, 30], at: 2, title: 'Hands outside, club over them', feel: 'Club stays in front of your chest.', real: 'From down-the-line the clubhead covers the hands: not inside, not outside.' },
    ],
    telemetry: ['shoulder', 'hip', 'lead'],
  },
  {
    id: 'half', num: 4, short: '9→3', title: '9-to-3 Half Swing', pRange: 'P3 → P9', yaw: 0, amplitude: 0.82,
    goal: 'Lead arm at 9 o’clock, trail arm at 3 o’clock. The foundation swing: learn contact here.',
    seq: [hold(1, 0), hold(1, 0.5), { pos: 2, dur: 0.45, ease: 'in' }, { pos: 3, dur: 0.4, ease: 'out' }, hold(3, 0.25), { pos: 5.6, dur: 0.3, ease: 'in' }, { pos: 7, dur: 0.16, ease: 'linear' }, { pos: 9, dur: 0.38, ease: 'out' }, hold(9, 0.9), { pos: 1, dur: 0.9 }],
    mistake: { id: 'flip', name: 'Flip / scoop', looksLike: 'Hands stop at the ball and the clubhead passes them.', causes: 'Trying to help the ball up. Low point moves behind the ball: fat, thin, high weak shots.' },
    checkpoints: [
      { n: 1, anchor: 'handL', offset: [-34, -20], at: 3, title: 'L at 9 o’clock', feel: 'Lead arm and shaft make an “L”, thumbs pointing up.', real: 'Lead arm parallel to the ground with ~90° of wrist hinge.' },
      { n: 2, anchor: 'handL', offset: [36, 18], at: 7, title: 'Hands lead at impact', feel: 'Your hands beat the clubhead to the ball. Hit it with the logo of your glove.', real: 'Shaft leans 5–10° toward the target, lead wrist flat.' },
      { n: 3, anchor: 'handT', offset: [30, -26], at: 9, title: 'L at 3 o’clock', feel: 'Mirror image L. Trail arm straight, club pointing up.', real: 'Trail arm parallel, chest facing the target, ~85% on the lead foot.' },
    ],
    telemetry: ['hinge', 'lean', 'lead'],
  },
  {
    id: 'top', num: 5, short: 'Top', title: 'Top of Backswing', pRange: 'P4', yaw: 0,
    goal: 'Full shoulder turn over a stable trail leg. Load 75% into the trail side.',
    seq: [hold(1, 0), hold(1, 0.5), { pos: 2, dur: 0.6, ease: 'in' }, { pos: 3, dur: 0.45, ease: 'linear' }, { pos: 4, dur: 0.5, ease: 'out' }, hold(4, 1.6), { pos: 1, dur: 1.1 }],
    mistake: { id: 'reversePivot', name: 'Reverse pivot', looksLike: 'Upper body leans toward the target at the top.', causes: 'Lifting the arms instead of turning. Weight ends up on the wrong foot: you’ll fall back through impact.' },
    checkpoints: [
      { n: 1, anchor: 'shL', offset: [40, -10], at: 4, title: 'Shoulders turn 90°', feel: 'Your back faces the target. Lead shoulder under your chin.', real: 'Shoulders ~90°, hips ~45°. That gap (X-factor) is your power.' },
      { n: 2, anchor: 'elT', offset: [-42, 12], at: 4, title: 'Trail elbow points down', feel: 'Like holding a tray of drinks with your trail hand.', real: 'Trail elbow bends ~90° and points at the ground, not behind you.' },
      { n: 3, anchor: 'kneeT', offset: [-38, 14], at: 4, title: '75% trail pressure', feel: 'Pressure into your trail heel and inside of the trail thigh, not the outside of the foot.', real: 'Trail knee keeps its flex; the pelvis turns, it doesn’t slide.' },
    ],
    telemetry: ['shoulder', 'hip', 'xFactor', 'lead'],
  },
  {
    id: 'transition', num: 6, short: 'Transition', title: 'Transition & Slot', pRange: 'P4 → P6', yaw: 90,
    goal: 'Lower body starts down first; the hands drop into the slot, inside the ball line.',
    seq: [hold(4, 0), hold(4, 0.7), { pos: 5, dur: 0.75, ease: 'inOut' }, { pos: 6, dur: 0.6, ease: 'inOut' }, hold(6, 1.3), { pos: 4, dur: 1.0 }],
    mistake: { id: 'overTheTop', name: 'Over-the-top cast', looksLike: 'Shoulders and hands fire first; club moves out over the ball line.', causes: 'The #1 slice cause. Out-to-in path = slices and pulls.' },
    checkpoints: [
      { n: 1, anchor: 'hipL', offset: [44, 10], at: 5, title: 'Lead hip bumps first', feel: 'Step on a bug with your lead foot before the arms move.', real: 'Pressure shifts to the lead side while the back is still facing the target.' },
      { n: 2, anchor: 'handL', offset: [-44, -8], at: 5.4, title: 'Hands drop in the slot', feel: 'Trail elbow drops into your trail pocket.', real: 'Hands fall straight down, shaft shallows. The club is under the backswing plane.' },
      { n: 3, anchor: 'hosel', offset: [-20, -34], at: 6, title: 'Shaft parallel to target line', feel: 'Clubhead feels like it’s behind you.', real: 'At P6 the shaft points at the target line, the hands are inside the ball.' },
    ],
    telemetry: ['shoulder', 'hip', 'lead'],
  },
  {
    id: 'impact', num: 7, short: 'Impact', title: 'Impact & Compression', pRange: 'P6 → P7', yaw: 0,
    goal: 'Hands ahead, shaft leaning forward, 80% on the lead foot. The divot starts after the ball.',
    seq: [hold(5, 0), hold(5, 0.5), { pos: 7, dur: 1.4, ease: 'inOut' }, hold(7, 1.4), { pos: 8, dur: 0.7 }, hold(8, 0.5), { pos: 5, dur: 1.0 }],
    mistake: { id: 'earlyExtension', name: 'Early extension', looksLike: 'Hips thrust toward the ball and the chest stands up.', causes: 'Loses the posture you set at address. Leads to thins, blocks, hooks and shanks.' },
    checkpoints: [
      { n: 1, anchor: 'handL', offset: [40, -14], at: 7, title: 'Forward shaft lean', feel: 'Hands are over your lead thigh when the club hits the ball.', real: 'Shaft leans 5–10° toward the target. This delofts and compresses the ball.' },
      { n: 2, anchor: 'hipL', offset: [44, -12], at: 7, title: 'Hips open 35°', feel: 'Belt buckle already turning to the target.', real: 'Hips ~35–45° open while shoulders are nearly square.' },
      { n: 3, anchor: 'ball', offset: [30, -30], at: 7, title: 'Ball first, then turf', feel: 'Hit down on it, like trapping the ball against the ground.', real: 'Low point is 2–4 inches in front of the ball. Divot starts after the ball.' },
    ],
    telemetry: ['lean', 'hip', 'lead'],
  },
  {
    id: 'finish', num: 8, short: 'Finish', title: 'Balanced Finish', pRange: 'P1 → P10', yaw: 0,
    goal: 'Full swing to a held finish: belt buckle at the target, trail heel up, club over the shoulder.',
    seq: [hold(1, 0), hold(1, 0.6), { pos: 2, dur: 0.38, ease: 'in' }, { pos: 3, dur: 0.3, ease: 'linear' }, { pos: 4, dur: 0.32, ease: 'out' }, hold(4, 0.06), { pos: 5, dur: 0.14, ease: 'in' }, { pos: 7, dur: 0.12, ease: 'linear' }, { pos: 9, dur: 0.2, ease: 'linear' }, { pos: 10, dur: 0.35, ease: 'out' }, hold(10, 1.4), { pos: 1, dur: 1.0 }],
    mistake: { id: 'hangBack', name: 'Hanging back', looksLike: 'Weight stays on the trail foot, chest leans away from the target.', causes: 'Trying to lift the ball. The swing bottoms out early: fat, thin and weak flips.' },
    checkpoints: [
      { n: 1, anchor: 'pelvis', offset: [44, 6], at: 10, title: 'Belt buckle at target', feel: 'Hips face the target and you could hold this pose for a photo.', real: 'Hips rotate ~90°, chest even further: fully unwound.' },
      { n: 2, anchor: 'toeT', offset: [-38, -10], at: 10, title: 'Trail heel up, on the toe', feel: 'Only your trail toe touches the ground.', real: '95% of pressure is on the lead foot. The trail shoe shows its sole.' },
      { n: 3, anchor: 'handL', offset: [36, -26], at: 10, title: 'Club over lead shoulder', feel: 'Hold the finish for 3 seconds without wobbling.', real: 'Hands high, elbows soft, club resting behind your neck. Balance = good sequencing.' },
    ],
    telemetry: ['hip', 'shoulder', 'lead'],
  },
];
