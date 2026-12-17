/** Fix My Miss triage data: one plain-English cause, ONE vetted drill, one 3-minute reset. */
export interface Miss {
  id: string;
  name: string;
  emoji: string;
  looksLike: string;
  cause: string;
  causeDetail: string[];
  drillPage: string; // src/content/drills/<id>.md
  drillName: string;
  drillSummary: string;
  reset: { time: string; step: string }[];
  lessonWhen: string;
  guide?: { href: string; label: string };
}

export const MISSES: Miss[] = [
  {
    id: 'slice',
    name: 'Slice',
    emoji: '↱',
    looksLike: 'The ball starts left or straight and curves hard right (for right-handers), often losing lots of distance.',
    cause: 'The clubface is open to the path your club is swinging on, usually because of a weak grip plus an over-the-top, out-to-in swing.',
    causeDetail: [
      'Grip: if you see one knuckle or none on your lead hand, the face tends to stay open. Rotate both hands slightly away from the target until you see three.',
      'Path: starting the downswing with your shoulders throws the club outside the ball and cuts across it.',
      'Setup: aiming left to "allow for" the slice makes the out-to-in path worse.',
    ],
    drillPage: 'headcover-slice-gate',
    drillName: 'Headcover outside the ball',
    drillSummary: 'A headcover just outside and behind the ball punishes the over-the-top move. Swing from the inside to miss it.',
    reset: [
      { time: '0:00-0:30', step: 'Re-grip: see three knuckles on your lead hand, V\'s pointing at your trail shoulder.' },
      { time: '0:30-1:30', step: 'Five slow rehearsals feeling your trail elbow drop close to your side as you start down.' },
      { time: '1:30-2:30', step: 'Three half swings trying to start the ball right of your target.' },
      { time: '2:30-3:00', step: 'One breath, full routine, one normal swing. Judge the start line, not the result.' },
    ],
    lessonWhen: 'If the ball still curves 30+ yards after two weeks of the drill, one lesson to check grip and path is money well spent.',
    guide: { href: '/guides/lessons-or-youtube/', label: 'Lessons or YouTube?' },
  },
  {
    id: 'topping',
    name: 'Topping',
    emoji: '⤼',
    looksLike: 'You hit the top half of the ball and it scuttles along the ground.',
    cause: 'The bottom of your swing arrives before or above the ball, usually because you lift your chest or try to help the ball into the air.',
    causeDetail: [
      'Standing up: rising out of your posture through impact raises the club.',
      'Scooping: flipping the wrists to lift the ball makes the club bottom out early and then rise.',
      'Ball too far forward in the stance for the club you\'re using.',
    ],
    drillPage: 'tee-height-strike',
    drillName: 'Clip the tee',
    drillSummary: 'Push a tee nearly flush and clip it with half swings. Your only job is to brush the ground, which keeps you in posture.',
    reset: [
      { time: '0:00-0:30', step: 'Check ball position: middle of stance for wedges and short irons.' },
      { time: '0:30-1:30', step: 'Five practice swings brushing the grass, keeping your chest pointed down at the ball longer.' },
      { time: '1:30-2:30', step: 'Three 9-to-3 swings at 70% speed, holding your finish.' },
      { time: '2:30-3:00', step: 'Full routine, one swing, eyes on the back of the ball.' },
    ],
    lessonWhen: 'Topping is very fixable alone. If posture keeps collapsing, a lesson can check whether flexibility is the limit.',
  },
  {
    id: 'chunk',
    name: 'Chunking / fat shots',
    emoji: '⤓',
    looksLike: 'You hit the ground well before the ball. Big divot, little distance.',
    cause: 'The low point of your swing is behind the ball, usually from hanging back on your trail foot or casting the club early from the top.',
    causeDetail: [
      'Weight stays on the trail side at impact instead of moving to the lead foot.',
      'Early release: the wrists unhinge at the top, so the club bottoms out early.',
      'Ball too far forward, or reaching for the ball.',
    ],
    drillPage: 'towel-behind-the-ball',
    drillName: 'Towel behind the ball',
    drillSummary: 'A towel 4-6 inches behind the ball gives instant feedback: hit the towel and you know your low point was early.',
    reset: [
      { time: '0:00-0:30', step: 'Set 60% of your weight on your lead foot at address.' },
      { time: '0:30-1:30', step: 'Five step-through swings: finish with your trail heel up and belt buckle at the target.' },
      { time: '1:30-2:30', step: 'Three half swings with the towel behind the ball.' },
      { time: '2:30-3:00', step: 'Full routine, one swing, feel the shirt buttons over the ball at impact.' },
    ],
    lessonWhen: 'If you chunk even with half swings and weight forward, ask a pro to watch your setup and release.',
  },
  {
    id: 'shank',
    name: 'Shanks',
    emoji: '⤻',
    looksLike: 'The ball shoots almost sideways to the right (for right-handers) off the hosel, the neck of the club.',
    cause: 'The hosel, not the face, reaches the ball, usually because your weight drifts onto your toes or your hands move away from your body in the downswing.',
    causeDetail: [
      'Weight shifting onto the toes moves your body and the club closer to the ball.',
      'Standing too close at address, or reaching with the arms.',
      'An open face plus an outward path brings the hosel to the ball first.',
    ],
    drillPage: 'beyond-the-toe-shank-drill',
    drillName: 'Beyond-the-toe drill',
    drillSummary: 'An object just beyond the toe of the club punishes the outward move that causes shanks. Strike toward the toe and miss the object.',
    reset: [
      { time: '0:00-0:30', step: 'Stop hitting. Breathe. Shanks are a sequence, not a curse.' },
      { time: '0:30-1:30', step: 'Set up with weight in the middle of your feet; wiggle your toes to prove it.' },
      { time: '1:30-2:30', step: 'Three slow swings trying to hit the ball off the toe of the club.' },
      { time: '2:30-3:00', step: 'One half swing, toe-strike thought, then go back to your routine.' },
    ],
    lessonWhen: 'If shanks keep returning for more than a session or two, a single lesson usually finds the cause quickly.',
  },
  {
    id: 'three-putt',
    name: '3-putts',
    emoji: '⛳',
    looksLike: 'You get on the green and still take three or more putts.',
    cause: 'Almost always distance, not line: the first putt finishes well short or well past, leaving a nervy second putt.',
    causeDetail: [
      'Hitting with the wrists or "jabbing" makes distance inconsistent.',
      'Focusing on the line from long range instead of speed.',
      'Not reading uphill or downhill, which changes speed more than break does.',
    ],
    drillPage: 'ladder-lag-putting',
    drillName: 'Ladder lag putting',
    drillSummary: 'Putt to 10, 20 and 30 feet with the goal of stopping each ball inside a 3-foot circle. Speed control in ten minutes.',
    reset: [
      { time: '0:00-0:30', step: 'Walk halfway to the hole on long putts and look at the slope from the side.' },
      { time: '0:30-1:30', step: 'Make three practice strokes looking at the hole, not the ball.' },
      { time: '1:30-2:30', step: 'Pick a 3-foot circle around the hole as your target, not the cup.' },
      { time: '2:30-3:00', step: 'Same tempo back and through, then hold your finish until the ball stops.' },
    ],
    lessonWhen: 'Putting rarely needs a lesson early. The ladder drill twice a week solves most beginner three-putts.',
    guide: { href: '/guides/rules-of-golf-for-beginners/', label: 'Rules you need on the green' },
  },
  {
    id: 'bunker',
    name: 'Bunker panic',
    emoji: '⛱',
    looksLike: 'You either leave the ball in the sand or blade it over the green.',
    cause: 'Trying to hit the ball cleanly instead of the sand, and slowing down through impact out of fear.',
    causeDetail: [
      'Aiming at the ball: clean contact sends it screaming over the green.',
      'Decelerating: a half-hearted swing leaves the ball in the bunker.',
      'A square or closed face digs instead of sliding through the sand.',
    ],
    drillPage: 'line-in-the-sand',
    drillName: 'Line in the sand',
    drillSummary: 'Draw a line and splash sand starting at it. No ball until you can hit the line 8 of 10 times.',
    reset: [
      { time: '0:00-0:30', step: 'Open the face slightly first, then take your grip. Dig your feet in.' },
      { time: '0:30-1:30', step: 'Pick a spot 1-2 inches behind the ball; that is your target, not the ball.' },
      { time: '1:30-2:30', step: 'Make a longer, committed swing than you think: the sand slows the club.' },
      { time: '2:30-3:00', step: 'Finish your swing fully. If it stays in, take one more try, then pick up and drop out if you\'re holding up play.' },
    ],
    lessonWhen: 'A 30-minute short-game lesson is one of the best-value lessons a beginner can take.',
    guide: { href: '/guides/pace-of-play-ready-golf/', label: 'Pace-of-play: when to pick up' },
  },
];
