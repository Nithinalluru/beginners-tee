/**
 * Structured drill library used by the Practice Plan Builder and Fix My Miss.
 * "page" links to a full drill write-up in src/content/drills/<page>.md.
 */
export type Skill = 'setup' | 'contact' | 'slice' | 'short' | 'putting' | 'nerves';
export type Access = 'range' | 'backyard' | 'living' | 'mat';
export type Stage = 'never' | 'range' | 'rounds';

export interface Drill {
  id: string;
  name: string;
  skill: Skill;
  access: Access[];
  stages: Stage[];
  minutes: number;
  reps: string;
  target: string;
  how: string;
  page?: string;
}

export const SKILL_LABEL: Record<Skill, string> = {
  setup: 'Grip & setup',
  contact: 'Contact',
  slice: 'Ball flight / slice',
  short: 'Chipping & bunkers',
  putting: 'Putting',
  nerves: 'Routine & nerves',
};

export const ACCESS_LABEL: Record<Access, string> = {
  range: 'Driving range',
  backyard: 'Backyard',
  living: 'Living room',
  mat: 'Putting mat',
};

const ALL: Stage[] = ['never', 'range', 'rounds'];

export const DRILLS: Drill[] = [
  // Setup
  { id: 'mirror-setup', name: 'Mirror grip & setup check', skill: 'setup', access: ['living', 'backyard', 'range', 'mat'], stages: ALL, minutes: 5, reps: '10 grips + 10 setups', target: 'Same grip and posture 5 times in a row', how: 'Take your grip from scratch, set posture, check knuckles and spine tilt in a mirror or phone camera. Step away, repeat.', page: 'mirror-grip-and-setup' },
  { id: 'alignment-railroad', name: 'Railroad-track alignment', skill: 'setup', access: ['range', 'backyard'], stages: ALL, minutes: 5, reps: '2 sticks/clubs, 10 balls', target: 'Feet parallel to the stick every time', how: 'Lay one club on the ground pointing at your target and one parallel at your toes. Set up to every ball using the tracks.' },
  { id: 'slow-motion-swings', name: 'Slow-motion swings', skill: 'setup', access: ['living', 'backyard', 'range'], stages: ['never', 'range'], minutes: 5, reps: '15 swings at 25% speed', target: 'Balanced finish held for 3 seconds', how: 'Swing at a quarter of your normal speed from setup to a full finish, belt buckle facing the target. Hold the finish. In a living room, use a short iron or an alignment stick and check the ceiling.' },
  // Contact
  { id: 'feet-together', name: 'Feet-together half swings', skill: 'contact', access: ['range', 'backyard'], stages: ALL, minutes: 10, reps: '20 balls', target: '7 of 10 airborne, no loss of balance', how: 'Feet touching, 9-to-3 swings with an 8-iron. Balance forces you to swing in control and center the strike.', page: 'feet-together-half-swings' },
  { id: 'towel-behind', name: 'Towel behind the ball', skill: 'contact', access: ['range', 'backyard'], stages: ALL, minutes: 10, reps: '20 balls', target: 'Miss the towel 8 of 10 times', how: 'Lay a towel 4-6 inches behind the ball. Hit the ball without touching the towel: forces ball-first contact.', page: 'towel-behind-the-ball' },
  { id: 'tee-strike', name: 'Clip the tee', skill: 'contact', access: ['range', 'backyard', 'living'], stages: ALL, minutes: 8, reps: '20 swings', target: 'Clip the tee 8 of 10 times', how: 'Push a tee almost flush into the turf (or a mat) with no ball. Make half swings that clip the tee. Then add a ball on a low tee.', page: 'tee-height-strike' },
  { id: 'line-drill-contact', name: 'Divot line drill', skill: 'contact', access: ['range', 'backyard'], stages: ['range', 'rounds'], minutes: 8, reps: '15 swings', target: 'Divot or brush mark starts on or ahead of the line', how: 'Spray a line (or lay a tee line) on the grass. Make practice swings that brush the ground just ahead of the line, then hit balls placed on it.' },
  { id: 'towel-arms', name: 'Towel under the arms', skill: 'contact', access: ['living', 'backyard', 'range'], stages: ALL, minutes: 5, reps: '15 half swings', target: 'Towel stays put through impact', how: 'Tuck a small towel under both armpits. Make 9-to-3 swings rotating your chest; arms and body move together.' },
  // Slice
  { id: 'headcover-gate', name: 'Headcover outside the ball', skill: 'slice', access: ['range', 'backyard'], stages: ['range', 'rounds'], minutes: 10, reps: '20 balls', target: 'Never touch the headcover', how: 'Place a headcover just outside the ball and a few inches behind it. An over-the-top, out-to-in swing hits it; swing from the inside to miss it.', page: 'headcover-slice-gate' },
  { id: 'grip-strengthen', name: 'Stronger-grip check', skill: 'slice', access: ['living', 'backyard', 'range', 'mat'], stages: ALL, minutes: 5, reps: '10 grips', target: 'See 3 knuckles on your lead hand', how: 'Rotate both hands slightly away from the target on the grip until you see three knuckles. A weak grip leaves the face open: the most common beginner slice cause.' },
  { id: 'split-hand', name: 'Split-hand release swings', skill: 'slice', access: ['living', 'backyard', 'range'], stages: ['range', 'rounds'], minutes: 5, reps: '15 swings', target: 'Toe points up at waist height on the follow-through', how: 'Grip with hands 2 inches apart. Make waist-high swings letting your forearms rotate so the toe points to the sky after impact.' },
  { id: 'right-field-target', name: 'Aim-right path drill', skill: 'slice', access: ['range'], stages: ['range', 'rounds'], minutes: 10, reps: '15 balls', target: 'Start 6 of 10 balls right of a target flag', how: 'Pick a target, then try to start the ball to the right of it with a half swing (right-hander). Feeling an in-to-out path cancels the slice.' },
  // Short game
  { id: 'landing-towel', name: 'Landing towel chips', skill: 'short', access: ['range', 'backyard'], stages: ALL, minutes: 10, reps: '20 chips', target: 'Land 6 of 10 on the towel', how: 'Put a towel 2-3 yards onto the green. Chip with a putting stroke and firm wrists, landing on the towel and letting the ball roll.', page: 'landing-towel-chipping' },
  { id: 'cushion-chips', name: 'Couch-cushion chips', skill: 'short', access: ['living'], stages: ALL, minutes: 8, reps: '20 foam or wiffle balls', target: '7 of 10 land on the cushion', how: 'Chip foam or plastic balls off carpet onto a couch cushion 4-5 steps away. Hands ahead, weight forward, no scooping. Use soft practice balls only indoors.' },
  { id: 'bucket-chips', name: 'Chip into a bucket', skill: 'short', access: ['backyard'], stages: ALL, minutes: 10, reps: '25 chips', target: '5 in the bucket, all within a club length', how: 'Chip plastic or real balls (only if it\'s safe and allowed) to a laundry basket from 5, 10 and 15 yards.' },
  { id: 'line-sand', name: 'Line in the sand', skill: 'short', access: ['range'], stages: ['range', 'rounds'], minutes: 10, reps: '20 swings', target: 'Sand splashes from on or just behind the line 8 of 10 times', how: 'Draw a line in a practice bunker. Splash sand starting at the line with an open-faced wedge. Then put a ball 2 inches in front of the line.', page: 'line-in-the-sand' },
  { id: 'one-club-ladder', name: 'One-club chip ladder', skill: 'short', access: ['range', 'backyard'], stages: ['range', 'rounds'], minutes: 10, reps: '3 balls x 3 distances', target: 'Each ball finishes farther than the last', how: 'With one club, chip to 5, 10 and 15 yards by changing only the length of your stroke.' },
  // Putting
  { id: 'tee-gate', name: 'Tee-gate start line', skill: 'putting', access: ['mat', 'living', 'range'], stages: ALL, minutes: 8, reps: '20 putts from 3 ft', target: '18 of 20 through the gate', how: 'Push two tees in the ground just wider than your putter head, 6 inches ahead of the ball. Roll putts through the gate.', page: 'tee-gate-putting' },
  { id: 'ladder-lag', name: 'Ladder lag putting', skill: 'putting', access: ['range', 'mat'], stages: ALL, minutes: 10, reps: '3 balls at 10, 20, 30 ft', target: '7 of 9 inside a 3-foot circle', how: 'Putt to 10, 20 and 30 feet, aiming to stop each ball in a 3-foot circle. Change distance with stroke length, not hit harder.', page: 'ladder-lag-putting' },
  { id: 'around-clock', name: 'Around-the-clock 3-footers', skill: 'putting', access: ['range', 'mat', 'living'], stages: ALL, minutes: 8, reps: '8 balls in a circle', target: 'Hole all 8 in a row', how: 'Place 8 balls in a circle 3 feet from the hole (or a cup or coaster on carpet). Restart if you miss.' },
  { id: 'eyes-closed', name: 'Eyes-closed distance feel', skill: 'putting', access: ['mat', 'living', 'range'], stages: ['range', 'rounds'], minutes: 5, reps: '10 putts', target: 'Guess the result within 2 feet before you look', how: 'Hit a putt with your eyes closed, call "short", "long" or "good", then look. Builds feel for speed.' },
  { id: 'coin-stroke', name: 'Coin pendulum strokes', skill: 'putting', access: ['living', 'mat'], stages: ['never', 'range'], minutes: 5, reps: '20 strokes', target: 'Putter brushes the coin with no wrist flick', how: 'Put a coin on the carpet. Make shoulder-rocking strokes that brush over it, keeping the putter low and wrists quiet.' },
  // Nerves / routine
  { id: 'three-ball', name: 'Three-ball routine', skill: 'nerves', access: ['range', 'backyard'], stages: ALL, minutes: 10, reps: '3 rounds of 3 balls', target: 'Same routine, under 25 seconds, every ball', how: 'Before each ball: stand behind, pick a target, one practice swing, step in, one breath out, hit. Change club and target every ball, as on the course.', page: 'three-ball-routine' },
  { id: 'box-breathing', name: 'First-tee breathing (4-4-6)', skill: 'nerves', access: ['living', 'backyard', 'range', 'mat'], stages: ALL, minutes: 3, reps: '5 breaths', target: 'Shoulders drop, grip pressure back to 4/10', how: 'Breathe in for 4 counts, hold 4, out for 6. Do it before your routine. A longer exhale is a quick way to calm a racing heart.' },
  { id: 'play-the-course', name: 'Play a hole on the range', skill: 'nerves', access: ['range'], stages: ['range', 'rounds'], minutes: 12, reps: '3 imaginary holes', target: 'Full routine on every shot, accept the result', how: 'Pick a real hole you will play. Tee shot with your safe club, approach with an iron, then a wedge. One ball per shot, no do-overs.' },
  { id: 'audience-sim', name: 'Audience simulation', skill: 'nerves', access: ['range', 'backyard'], stages: ['range', 'rounds'], minutes: 5, reps: '5 balls', target: 'Routine stays the same with someone watching', how: 'Ask a friend to stand and watch, or film yourself. Hit 5 balls with your full routine. Being watched gets easier with reps.' },
];

export const DRILL_BY_ID: Record<string, Drill> = Object.fromEntries(DRILLS.map((d) => [d.id, d]));
