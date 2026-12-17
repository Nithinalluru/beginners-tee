/** First Round Survival Mode content. */
export interface Scenario {
  id: string;
  title: string;
  situation: string;
  options: { text: string; best: boolean; feedback: string }[];
}

export const BOOKING_STEPS = [
  { title: 'Choose a beginner-friendly course', body: 'Par-3 and executive courses are shorter, cheaper and full of people learning. Regular courses work too at twilight or mid-week afternoons.' },
  { title: 'Book online or call', body: 'Most courses list tee times on their website or apps like GolfNow. "1 player" means you\'re booking one spot; the course may pair you with others to fill the group of four. That is normal, not a problem.' },
  { title: 'Ask for a quiet slot', body: 'Calling is completely fine. Say: "Hi, I\'m a newer golfer playing my first round. When is it usually quiet, so I don\'t hold anyone up?" Pro shops hear this every week.' },
  { title: 'Arrive 30 minutes early', body: 'Check in at the pro shop (pay, get a cart if you want one, ask where the 1st tee is). Hit a few putts on the practice green. Be at the 1st tee 10 minutes before your time.' },
];

export const SCRIPTS = [
  { when: 'Meeting your group on the 1st tee', say: '"Hey, I\'m [name]. Heads up: I\'m pretty new, so I\'ll play ready golf and pick up if I\'m holding us up. Glad to be out here."', why: 'Setting expectations early is disarming. Regulars relax when they hear "I\'ll pick up". Most will help you.' },
  { when: 'Checking the order or tee box', say: '"Which tees are we playing? I\'ll probably play the forward ones."', why: 'Totally normal. Nobody minds players using different tees.' },
  { when: 'After a bad shot', say: '"Well, that one\'s staying here. I\'ll drop up by the green."', why: 'Light humor plus a pace-saving plan. Never apologize repeatedly: one smile and move on.' },
  { when: 'If the group behind is waiting', say: '"Want to let them play through? I don\'t mind."', why: 'Letting faster groups go ahead is good etiquette, not an admission of failure.' },
  { when: 'Someone offers swing advice', say: '"Thanks! I\'m working on one thing today, so I\'ll keep it simple, but I appreciate it."', why: 'Polite and protects you from five swing thoughts mid-round.' },
  { when: 'Not sure about a rule', say: '"Quick one: what do you usually do here if a ball goes in the water?"', why: 'Asking is respected. Casual rounds often play simple local customs.' },
];

export const PACE_RULES = [
  { rule: 'Keep up with the group in front', detail: 'Your position is behind the group ahead, not ahead of the group behind. If there\'s an open hole in front of you, speed up.' },
  { rule: 'Play ready golf', detail: 'Hit when you\'re ready and it\'s safe, instead of waiting for whoever is farthest away. The Rules of Golf actively encourage this in casual play.' },
  { rule: 'Double par, then pick up', detail: 'On a par 4, after 8 shots, pick up and drop near the green or just walk to the next tee. Write down 8 (or an X).' },
  { rule: 'One practice swing', detail: 'Do your thinking while others play. One practice swing, then go.' },
  { rule: 'Park toward the next tee', detail: 'Leave your bag or cart on the side of the green closest to the next tee so you can leave quickly.' },
  { rule: 'Mark your score at the next tee', detail: 'Not standing on the green you just finished.' },
  { rule: 'Lost ball? Three minutes max', detail: 'The Rules allow 3 minutes of searching. As a beginner, drop a new ball nearby and move on sooner.' },
  { rule: 'Aim for about 2 hours for 9 holes', detail: 'Roughly 13-15 minutes per hole on a regular course; less on a par-3 course.' },
];

export const PACKING = [
  { group: 'In the bag', items: ['7-9 clubs (no need for 14)', '6-10 balls (expect to lose some)', 'Tees (long and short)', 'Ball marker or coin', 'Divot repair tool', 'Glove', 'Towel'] },
  { group: 'Wear', items: ['Collared shirt or golf polo (check the course)', 'Trousers or golf shorts, no denim at many courses', 'Spikeless golf shoes or clean sneakers', 'Hat and sunscreen'] },
  { group: 'Bring', items: ['Water and a snack', 'Phone with a course GPS app (optional)', 'Payment and ID for the pro shop', 'Light rain jacket if the forecast is iffy'] },
];

export const PRE_ROUND_CHECKLIST = [
  { id: 'pr-booked', text: 'Tee time booked and confirmed (I know the time and course)' },
  { id: 'pr-tees', text: 'I\'ll play the forward tees' },
  { id: 'pr-dress', text: 'Checked the dress code' },
  { id: 'pr-packed', text: 'Bag packed: balls, tees, marker, divot tool, glove, towel' },
  { id: 'pr-water', text: 'Water, snack and sunscreen' },
  { id: 'pr-arrive', text: 'Leaving to arrive 30 minutes early' },
  { id: 'pr-warmup', text: 'Plan: 10 putts and a few chips before teeing off' },
  { id: 'pr-safe-club', text: 'Picked my "safe" club for the 1st tee' },
  { id: 'pr-script', text: 'Practiced my 1st-tee intro out loud' },
  { id: 'pr-pickup', text: 'I\'ll pick up at double par, no guilt' },
  { id: 'pr-breathe', text: 'I\'ll do one 4-4-6 breath before my first shot' },
  { id: 'pr-fun', text: 'My goal: keep pace, have fun, remember one great shot' },
];

export const SCENARIOS: Scenario[] = [
  {
    id: 'paired',
    title: 'Paired with three regulars',
    situation: 'You booked as a single. At the 1st tee, three people who clearly play every week introduce themselves. Your heart is pounding.',
    options: [
      { text: 'Say nothing about being new and hope they don\'t notice.', best: false, feedback: 'They\'ll notice by hole 2, and you\'ll spend the round anxious about it. Owning it up front takes the pressure off.' },
      { text: '"Hi, I\'m new, so I\'ll play ready golf and pick up if I\'m slowing us down."', best: true, feedback: 'Perfect. This is the single most calming sentence in golf. Regulars care about pace, not your score, and you just told them pace is covered.' },
      { text: 'Apologize in advance for how bad you\'ll be, several times.', best: false, feedback: 'Kind instinct, but repeated apologies make everyone uncomfortable. Say it once, cheerfully, then play.' },
    ],
  },
  {
    id: 'whiff',
    title: 'Whiff on the 1st tee',
    situation: 'You swing and miss the ball completely. Everyone is watching.',
    options: [
      { text: 'Laugh it off, take a breath, reset your routine and hit again.', best: true, feedback: 'Exactly. Everyone has whiffed. A smile and a calm reset is what experienced golfers respect. Consider teeing off with a hybrid instead of the driver.' },
      { text: 'Rush the next swing to get it over with.', best: false, feedback: 'Rushing is the main cause of a second whiff. Use your normal routine: it\'s faster in the long run.' },
      { text: 'Announce you\'re going to skip the hole.', best: false, feedback: 'No need. Hit your next shot, and if the hole gets long, pick up at double par.' },
    ],
  },
  {
    id: 'waiting',
    title: 'The group behind is waiting on every tee',
    situation: 'By hole 4 you notice the group behind is standing around on each tee watching you.',
    options: [
      { text: 'Ignore them; you paid for your tee time too.', best: false, feedback: 'True, but pace is part of the deal. If there\'s an open hole in front of you, the fix is to speed up or let them through.' },
      { text: 'Wave them through at the next tee and enjoy a calmer round.', best: true, feedback: 'Great etiquette. It takes two minutes, they\'ll thank you, and the pressure disappears.' },
      { text: 'Hurry every shot without a routine.', best: false, feedback: 'Rushing usually adds shots and time. Use ready golf and pickup instead.' },
    ],
  },
  {
    id: 'water',
    title: 'Ball in the water',
    situation: 'Your tee shot splashes into a pond crossing the fairway. You\'re not sure what to do.',
    options: [
      { text: 'Hit another from the tee until one gets over.', best: false, feedback: 'That can take ages. Use a penalty-area drop instead.' },
      { text: 'Take a 1-stroke penalty and drop behind the water on the line it crossed (or as your group plays it).', best: true, feedback: 'Right. Red or yellow stakes mark a penalty area; you add one stroke and drop. In a casual round, ask your group what they usually do.' },
      { text: 'Wade in to look for it.', best: false, feedback: 'Never worth it. Balls are cheap; your shoes and safety aren\'t.' },
    ],
  },
  {
    id: 'advice',
    title: 'Unsolicited swing tips',
    situation: 'After a slice, a playing partner offers three different swing tips at once.',
    options: [
      { text: 'Try all three on the next shot.', best: false, feedback: 'Three new thoughts mid-round almost guarantees chaos. Stick to one simple thought today.' },
      { text: '"Thanks! I\'m working on one thing today, but I appreciate it."', best: true, feedback: 'Polite and protective. Write the tips down after the round if you want to explore them on the range.' },
      { text: 'Argue that your coach says otherwise.', best: false, feedback: 'Not worth it. A friendly thanks keeps the round fun.' },
    ],
  },
];
