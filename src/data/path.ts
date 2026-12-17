/**
 * The Zero-to-First-Round Guided Path: 8 ordered steps (launch plan: grip, stance and setup,
 * swing and contact, putting, chipping, range practice with purpose, rules/etiquette/pace,
 * first 9 holes). Task ids are stable keys for localStorage progress - don't rename them.
 */
export interface PathTask { id: string; text: string; detail?: string }
export interface PathStep {
  n: number;
  slug: string;
  title: string;
  short: string;
  minutes: string;
  why: string;
  lessons: { heading: string; body: string }[];
  tasks: PathTask[];
  checkpoint: string;
  drills: string[]; // drill collection ids
  guides: string[]; // guide collection ids
  milestone?: string;
}

export const MILESTONES = [
  { atStep: 3, name: 'Solid Contact', note: 'You can make a short swing and hit the ball first.' },
  { atStep: 5, name: 'Short-Game Starter', note: 'You can get the ball on the green and into the hole.' },
  { atStep: 7, name: 'Course Ready', note: 'You know how to practice, what to do and how to keep pace.' },
  { atStep: 8, name: 'First 9 Holes', note: 'You played a real round. You are a golfer now.' },
];

export const PATH: PathStep[] = [
  {
    n: 1,
    slug: 'step-1',
    title: 'Grip the club',
    short: 'Grip',
    minutes: '15 min a day for 3 days, at home',
    why: 'The grip is the only contact you have with the club. Most beginner slices start here, and you can fix it in your living room before you ever pay for a bucket of balls.',
    lessons: [
      { heading: 'Lead hand first', body: 'If you are right-handed, your left hand goes on top. Lay the grip across the base of your fingers (not the palm), close your hand and look down: you should see two to three knuckles. The V between your thumb and index finger points roughly at your right shoulder.' },
      { heading: 'Trail hand covers the thumb', body: 'Your right palm covers your left thumb. Pick one connection and keep it: overlap (right pinky rests on top of the gap between left index and middle finger), interlock (right pinky hooks under the left index finger) or ten-finger. All three are used by good players; ten-finger is fine for small hands.' },
      { heading: 'Pressure: firm, not strangled', body: 'On a 1-10 scale, hold at about a 4. Tight forearms kill speed and make the face harder to square. If your knuckles go white, start again.' },
    ],
    tasks: [
      { id: 's1-lead', text: 'Place the lead hand in the fingers and see 2-3 knuckles', detail: 'Check it in a mirror or phone camera.' },
      { id: 's1-trail', text: 'Choose overlap, interlock or ten-finger and stick with it' },
      { id: 's1-pressure', text: 'Hold at grip pressure 4/10 for 10 slow practice swings' },
      { id: 's1-repeat', text: 'Take your grip from scratch 20 times in a row without looking' },
    ],
    checkpoint: 'You can take the same neutral grip 5 times in a row in under 10 seconds each, without fixing it.',
    drills: ['mirror-grip-and-setup'],
    guides: ['how-to-start-golf-as-an-adult'],
  },
  {
    n: 2,
    slug: 'step-2',
    title: 'Stance, posture and ball position',
    short: 'Setup',
    minutes: '15 min a day for 3 days, at home',
    why: 'A repeatable setup does half the work of a good swing. When you top or chunk the ball, setup is the first thing to check, not your swing.',
    lessons: [
      { heading: 'Athletic posture', body: 'Feet about shoulder-width for a mid iron. Push your hips back (like closing a car door with your backside), keep a soft flex in the knees and let your arms hang straight down from your shoulders. Your back is straight but tilted, not hunched.' },
      { heading: 'Ball position', body: 'Short irons and wedges: middle of your stance. Mid irons: one ball forward of middle. Hybrids and woods: two balls forward. Driver: off the inside of your lead heel, teed so half the ball sits above the clubface.' },
      { heading: 'Aim before you stand', body: 'Stand behind the ball, pick a target, then pick a spot a foot in front of the ball on that line. Set the clubface to that spot first, then set your feet parallel to that line, like railroad tracks.' },
    ],
    tasks: [
      { id: 's2-posture', text: 'Set athletic posture in a mirror: hips back, arms hanging' },
      { id: 's2-ball', text: 'Learn ball position for wedge, 7-iron and driver' },
      { id: 's2-aim', text: 'Practice the "intermediate spot" aim routine 10 times' },
      { id: 's2-film', text: 'Film your setup from face-on and down-the-line once' },
    ],
    checkpoint: 'From behind, your feet, hips and shoulders point parallel left of the target (for a right-hander) and the ball sits where you meant it to.',
    drills: ['mirror-grip-and-setup'],
    guides: ['how-to-start-golf-as-an-adult'],
  },
  {
    n: 3,
    slug: 'step-3',
    title: 'The swing and solid contact',
    short: 'Contact',
    minutes: '2 range visits of 45 min',
    why: 'Beginners try to hit the ball hard and far. The fastest way to improve is the opposite: small swings that hit the ball first, then the ground. Distance comes later from good contact, not effort.',
    lessons: [
      { heading: 'Start with a 9-to-3 swing', body: 'Picture a clock. Swing back until your lead arm is parallel to the ground (9 o\'clock), then through until your trail arm is parallel (3 o\'clock). This is the core of every full swing and the best contact builder there is.' },
      { heading: 'Ball first, then turf', body: 'With irons you hit down: the club meets the ball and then brushes the grass in front of it. Keep a bit more weight on your lead foot and finish with your belt buckle facing the target.' },
      { heading: 'Then add length', body: 'Once 7 out of 10 half swings make solid contact, go to three-quarter swings, then full. If contact falls apart, step back down. That is not failure; that is how good players practice.' },
    ],
    tasks: [
      { id: 's3-halfswing', text: 'Hit 30 balls with 9-to-3 swings using a 7-iron or 8-iron' },
      { id: 's3-feet', text: 'Do the feet-together drill for 20 balls' },
      { id: 's3-divot', text: 'Make 10 practice swings that brush the grass ahead of a ball line' },
      { id: 's3-7of10', text: 'Get 7 of 10 half swings airborne and roughly straight' },
    ],
    checkpoint: '7 of 10 half swings with a 7-iron get airborne and land within a rough 30-yard-wide window.',
    drills: ['feet-together-half-swings', 'towel-behind-the-ball', 'tee-height-strike'],
    guides: ['nervous-at-the-driving-range', 'lessons-or-youtube'],
    milestone: 'Solid Contact',
  },
  {
    n: 4,
    slug: 'step-4',
    title: 'Putting',
    short: 'Putting',
    minutes: '20 min, 3 times (a carpet works)',
    why: 'About 40% of a beginner\'s strokes happen on the green. Putting needs no strength, no range and no talent, so it is the quickest way to lower your score and feel competent.',
    lessons: [
      { heading: 'Setup: eyes over the ball', body: 'Ball slightly forward of center, eyes over or just inside the ball, arms hanging. Rock your shoulders like a pendulum; keep your wrists quiet.' },
      { heading: 'Speed beats line', body: 'On longer putts, your job is to get the ball within a three-foot circle of the hole. Most three-putts are caused by a first putt that comes up very short or rolls far past, not by a missed line.' },
      { heading: 'Make the short ones', body: 'Learn to hole three-footers with a start-line drill. Confidence from inside three feet makes every longer putt less stressful.' },
    ],
    tasks: [
      { id: 's4-setup', text: 'Set up with eyes over the ball and rock the shoulders 20 times' },
      { id: 's4-gate', text: 'Roll 20 putts through a tee gate from 3 feet' },
      { id: 's4-ladder', text: 'Do one round of the ladder drill (10, 20, 30 feet)' },
      { id: 's4-3ft', text: 'Hole 10 three-footers in a row' },
    ],
    checkpoint: 'You hole 8 of 10 three-footers and leave 7 of 10 thirty-footers inside a three-foot circle.',
    drills: ['tee-gate-putting', 'ladder-lag-putting'],
    guides: ['rules-of-golf-for-beginners'],
  },
  {
    n: 5,
    slug: 'step-5',
    title: 'Chipping and getting out of the sand',
    short: 'Chipping',
    minutes: '2 short-game sessions of 30 min',
    why: 'Around the green, beginners lose strokes by trying to scoop the ball into the air. A simple putting-style chip and one reliable bunker technique will save you several shots every nine holes.',
    lessons: [
      { heading: 'The basic chip', body: 'Narrow stance, ball back of center, weight 60-70% on your lead foot, hands slightly ahead of the ball. Make a putting-style stroke with firm wrists. The loft gets the ball up; you never need to lift it.' },
      { heading: 'Pick a landing spot', body: 'Choose where the ball should first land, usually a yard or two onto the green, and let it roll to the hole. Use a less-lofted club (8- or 9-iron) when there is lots of green to roll across.' },
      { heading: 'Bunkers: hit the sand, not the ball', body: 'Open the sand wedge face slightly, dig your feet in, and aim to hit the sand 1-2 inches behind the ball with a full-ish, committed swing. The sand pushes the ball out. Never decelerate.' },
    ],
    tasks: [
      { id: 's5-chip', text: 'Hit 30 basic chips to a landing towel' },
      { id: 's5-club', text: 'Chip with a 9-iron and a wedge; notice the roll difference' },
      { id: 's5-sand', text: 'Do the line-in-the-sand drill for 15 swings' },
      { id: 's5-updown', text: 'Try 10 "up and downs": a chip then putts until holed' },
    ],
    checkpoint: '6 of 10 chips from just off the green finish within 6 feet, and you can get out of a flat bunker in one or two tries.',
    drills: ['landing-towel-chipping', 'line-in-the-sand'],
    guides: ['golf-clubs-for-beginners'],
    milestone: 'Short-Game Starter',
  },
  {
    n: 6,
    slug: 'step-6',
    title: 'Range practice with purpose',
    short: 'Practice',
    minutes: '2 range visits of 45-60 min',
    why: 'Beating 100 balls with a driver feels productive but teaches very little. A plan with targets, rest and a pre-shot routine turns range time into on-course confidence.',
    lessons: [
      { heading: 'Small bucket, big intent', body: 'Hit fewer balls and give each one a target and a routine. Fifty purposeful balls beat 150 rushed ones.' },
      { heading: 'Split your time', body: 'A good beginner session: 10 min warm-up wedges, 15 min contact drill, 15 min target practice switching clubs, 10 min "play a hole" on the range (driver, iron, wedge), and 10 min short game if available.' },
      { heading: 'Build a pre-shot routine', body: 'Stand behind the ball, pick a target, take one practice swing, step in, aim, one breath out, go. The same routine on the range and course is your best antidote to nerves.' },
    ],
    tasks: [
      { id: 's6-plan', text: 'Generate your practice plan and follow it once', detail: 'Use the Practice Plan Builder.' },
      { id: 's6-routine', text: 'Use a pre-shot routine on every ball for one session' },
      { id: 's6-playhole', text: 'Play 3 imaginary holes on the range (tee shot, approach, wedge)' },
      { id: 's6-driver', text: 'Hit 10 tee shots with a hybrid or driver, teed up' },
    ],
    checkpoint: 'You can name your target for every ball, and 5 of 10 tee shots finish somewhere you could play your next shot from.',
    drills: ['three-ball-routine', 'feet-together-half-swings'],
    guides: ['nervous-at-the-driving-range', 'when-to-move-from-range-to-course'],
  },
  {
    n: 7,
    slug: 'step-7',
    title: 'Rules, etiquette and pace',
    short: 'Etiquette',
    minutes: '30 min of reading, once',
    why: 'Nobody on the course cares how well you play. They care whether you keep up, stay safe and respect the course. Learn these basics and you will fit in on day one, even with a 60 on nine holes.',
    lessons: [
      { heading: 'Safety and quiet', body: 'Never swing when someone is close or ahead within range. Yell "Fore!" loudly if your ball heads toward anyone. Stand still and quiet, out of the player\'s line of sight, while they hit.' },
      { heading: 'Ready golf and pickup', body: 'Hit when you\'re ready and it\'s safe, rather than strictly by who is farthest. Cap yourself at double par, then pick up and drop near the green. Keep up with the group in front, not ahead of the group behind.' },
      { heading: 'Care for the course', body: 'Repair your ball mark on the green, replace or fill divots, rake bunkers after you use them and keep carts off tees and greens.' },
    ],
    tasks: [
      { id: 's7-etiquette', text: 'Read the beginner etiquette guide' },
      { id: 's7-pace', text: 'Read the pace-of-play and ready-golf guide' },
      { id: 's7-rules', text: 'Learn the 6 rules that come up most (out of bounds, lost ball, penalty areas, unplayable, order, scoring)' },
      { id: 's7-scripts', text: 'Practice your 1st-tee intro script out loud once' },
    ],
    checkpoint: 'You can explain double-par pickup, ready golf and what to do when your ball goes out of bounds.',
    drills: ['three-ball-routine'],
    guides: ['golf-etiquette-for-beginners', 'pace-of-play-ready-golf', 'rules-of-golf-for-beginners', 'how-tee-times-work'],
    milestone: 'Course Ready',
  },
  {
    n: 8,
    slug: 'step-8',
    title: 'Book and survive your first 9 holes',
    short: 'First 9',
    minutes: 'One round, about 2 hours',
    why: 'The range is not the goal. A short course or quiet 9-hole twilight round is where golf becomes fun, and every beginner who plays a few holes early is far more likely to stick with it.',
    lessons: [
      { heading: 'Pick the right course and time', body: 'Choose a par-3 or executive course, or a regular course at twilight or mid-week afternoons. Call the pro shop and say: "It\'s my first round; when is it quietest?" They hear it every week.' },
      { heading: 'Play from the forward tees', body: 'Shorter tees make the game more fun and faster. Use a hybrid or iron off the tee if your driver is unreliable. Nobody is scoring your club choice.' },
      { heading: 'Your only goals', body: 'Keep pace, have fun and count your score honestly (with double-par pickup). Write down one great shot from the day. That is the one you\'ll remember.' },
    ],
    tasks: [
      { id: 's8-course', text: 'Pick a par-3, executive or quiet 9-hole course' },
      { id: 's8-book', text: 'Book a tee time (or call the pro shop and ask for a quiet slot)' },
      { id: 's8-pack', text: 'Pack using the First Round checklist' },
      { id: 's8-play', text: 'Play your first 9 holes and write down your best shot' },
    ],
    checkpoint: 'You played nine holes, kept up and want to go again.',
    drills: ['three-ball-routine'],
    guides: ['your-first-9-holes', 'how-tee-times-work', 'what-to-bring-to-your-first-round'],
    milestone: 'First 9 Holes',
  },
];

/** "First 9 Holes Ready" readiness checklist shown at the end of the path. */
export const READY_CHECKLIST: PathTask[] = [
  { id: 'r-contact', text: 'I get 7 of 10 half swings airborne' },
  { id: 'r-teeshot', text: 'I have one "safe" tee club (hybrid, 3-wood or iron) I trust' },
  { id: 'r-putt', text: 'I can two-putt from 20 feet more often than not' },
  { id: 'r-chip', text: 'I know how to chip and get out of a bunker' },
  { id: 'r-pace', text: 'I know ready golf and double-par pickup' },
  { id: 'r-safety', text: 'I know when to yell "Fore!" and where to stand' },
  { id: 'r-booked', text: 'I booked a par-3, executive or twilight 9-hole tee time' },
  { id: 'r-bag', text: 'My bag is packed: 6+ balls, tees, ball marker, divot tool, water' },
  { id: 'r-script', text: 'I know what I\'ll say on the 1st tee' },
  { id: 'r-mindset', text: 'My goal is fun and pace, not score' },
];

export const TOTAL_TASKS = PATH.reduce((sum, s) => sum + s.tasks.length, 0);
