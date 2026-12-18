export type ClubId = 'driver' | 'iron' | 'putter';
export type CameraView = 'face' | 'dtl' | 'orbit';
export type CheckpointId = 'setup' | 'top' | 'impact' | 'finish';
export type GripId = 'interlock' | 'reverseOverlap';

export interface CheckpointSpec {
  id: CheckpointId;
  label: string;
  t: number;
}

export const CHECKPOINTS: readonly CheckpointSpec[] = [
  { id: 'setup', label: 'Setup', t: 0.0 },
  { id: 'top', label: 'Top', t: 0.36 },
  { id: 'impact', label: 'Impact', t: 0.68 },
  { id: 'finish', label: 'Finish', t: 1.0 },
] as const;

export interface ClubSpec {
  id: ClubId;
  label: string;
  ballX: number; // meters along target line (+ = toward target / lead heel)
  ballZ: number; // meters away from golfer
  teeHeight: number; // meters (0 = on turf)
  shaftLength: number; // meters
  lieDeg: number;
  ballMarkerLabel: string;
  cues: Record<CheckpointId, string>;
}

export const CLUBS: Record<ClubId, ClubSpec> = {
  driver: {
    id: 'driver',
    label: 'Driver',
    ballX: 0.19,
    ballZ: 0.0,
    teeHeight: 0.054,
    shaftLength: 1.14,
    lieDeg: 56,
    ballMarkerLabel: 'Lead heel',
    cues: {
      setup: 'Ball inside lead heel, spine tilted slightly behind.',
      top: 'Full shoulder turn, trail hip loaded, wide arc.',
      impact: 'Sweep upward through the ball, head behind.',
      finish: 'Belt buckle faces target, balanced on lead foot.',
    },
  },
  iron: {
    id: 'iron',
    label: 'Iron',
    ballX: 0.05,
    ballZ: 0.0,
    teeHeight: 0.0,
    shaftLength: 0.94,
    lieDeg: 62,
    ballMarkerLabel: 'Forward of center',
    cues: {
      setup: 'Ball just ahead of center, balanced posture.',
      top: 'Lead shoulder under chin, quiet lower body.',
      impact: 'Hands lead the face, compress ball then turf.',
      finish: 'Chest to target, trail heel off the turf.',
    },
  },
  putter: {
    id: 'putter',
    label: 'Putter',
    ballX: 0.08,
    ballZ: 0.0,
    teeHeight: 0.0,
    shaftLength: 0.86,
    lieDeg: 70,
    ballMarkerLabel: 'Under lead eye',
    cues: {
      setup: 'Eyes over the ball, arms hanging relaxed.',
      top: 'Shoulders rock smoothly back, wrists stay quiet.',
      impact: 'Square face through the gate, smooth stroke.',
      finish: 'Hold the finish, watch the ball roll true.',
    },
  },
};

export interface GripCheckpoint {
  id: string;
  title: string;
  cue: string;
  spotX: number; // percentage 0..100 for subtle indicator dot
  spotY: number;
}

export interface GripSpec {
  id: GripId;
  label: string;
  subtitle: string;
  fileStem: string;
  checkpoints: readonly [GripCheckpoint, GripCheckpoint, GripCheckpoint];
}

export const GRIPS: Record<GripId, GripSpec> = {
  interlock: {
    id: 'interlock',
    label: 'Full Swing',
    subtitle: 'Interlock Grip',
    fileStem: 'grip-interlock',
    checkpoints: [
      {
        id: 'heel-pad',
        title: 'Lead Heel Pad',
        cue: 'Run the handle diagonally across your lead fingers, locked beneath the heel pad.',
        spotX: 34,
        spotY: 42,
      },
      {
        id: 'pinky-lock',
        title: 'Pinky Interlock',
        cue: 'Hook your trail pinky gently with your lead index so both hands move as one.',
        spotX: 52,
        spotY: 56,
      },
      {
        id: 'matched-vs',
        title: 'Vs to Trail Shoulder',
        cue: 'Point both thumb-and-index Vs softly toward your trail shoulder at address.',
        spotX: 66,
        spotY: 36,
      },
    ],
  },
  reverseOverlap: {
    id: 'reverseOverlap',
    label: 'Putter',
    subtitle: 'Reverse Overlap',
    fileStem: 'grip-putter',
    checkpoints: [
      {
        id: 'palm-lifeline',
        title: 'Palm Lifeline',
        cue: 'Set the grip higher into both lifelines to quiet unwanted wrist hinge.',
        spotX: 36,
        spotY: 46,
      },
      {
        id: 'lead-index',
        title: 'Lead Index Down',
        cue: 'Rest your lead index finger lightly down across your trail fingers.',
        spotX: 54,
        spotY: 60,
      },
      {
        id: 'thumbs-flat',
        title: 'Thumbs Flat',
        cue: 'Align both thumbs straight down the flat top of the putter grip.',
        spotX: 62,
        spotY: 32,
      },
    ],
  },
};

export interface DrillSpec {
  slug: string;
  title: string;
  focus: string;
  club: string;
  feelCue: string;
  checkpoints: readonly [string, string, string];
  repGoal: string;
  hasLocalVideoDefault?: boolean;
}

export const DRILLS: readonly DrillSpec[] = [
  {
    slug: 'drill-putting-gate',
    title: 'Putting Gate',
    focus: 'Start line & square face',
    club: 'Putter',
    feelCue: 'Rock your shoulders like a pendulum so the ball rolls cleanly through the tee gate without brushing either side.',
    checkpoints: [
      'Set two tees just wider than the ball, 12 inches ahead',
      'Keep your eyes still until the ball clears the gate',
      'Match backstroke length to follow-through length',
    ],
    repGoal: '10 in a row through the gate',
    hasLocalVideoDefault: true,
  },
  {
    slug: 'drill-9-to-3',
    title: '9-to-3 Half Swing',
    focus: 'Crisp center contact',
    club: '7-Iron',
    feelCue: 'Swing waist-high to waist-high while rotating your chest through the ball for solid, compressed contact.',
    checkpoints: [
      'Stop the shaft parallel to the ground at 9 o’clock',
      'Shift pressure into your lead foot before impact',
      'Finish with arms extended and chest facing target at 3 o’clock',
    ],
    hasLocalVideoDefault: true,
    repGoal: '15 crisp half-swings before full shots',
  },
  {
    slug: 'drill-towel-connection',
    title: 'Towel Connection',
    focus: 'Arms & torso in sync',
    club: 'Short Iron',
    feelCue: 'Pin a folded towel lightly under both armpits so your arms and chest turn together as one connected unit.',
    checkpoints: [
      'Tuck a small towel across your chest under both arms',
      'Turn your shoulders together without letting elbows separate',
      'Keep the towel pinned through impact into a compact finish',
    ],
    hasLocalVideoDefault: true,
    repGoal: '12 connected swings without dropping the towel',
  },
  {
    slug: 'drill-alignment-sticks',
    title: 'Alignment Sticks',
    focus: 'Square aim & ball position',
    club: 'All Clubs',
    feelCue: 'Build parallel railroad tracks on the turf so your feet, hips, and shoulders aim squarely on every rep.',
    checkpoints: [
      'Lay one stick along your toe line parallel to the target',
      'Place a second stick perpendicular to verify ball position',
      'Step in from behind the ball to lock your target line',
    ],
    hasLocalVideoDefault: true,
    repGoal: '20 deliberate setups resetting between balls',
  },
  {
    slug: 'drill-step-through',
    title: 'Step-Through Strike',
    focus: 'Athletic weight transfer',
    club: 'Driver & Irons',
    feelCue: 'Let your trail foot step forward toward the target after impact so momentum carries you cleanly through the ball.',
    checkpoints: [
      'Start with feet slightly narrower than your normal stance',
      'Shift pressure onto your lead heel as the downswing starts',
      'Step your trail foot cleanly past your lead foot at finish',
    ],
    hasLocalVideoDefault: true,
    repGoal: '10 fluid step-through swings in rhythm',
  },
  {
    slug: 'drill-chip-ladder',
    title: 'Chipping Ladder',
    focus: 'Landing-spot distance control',
    club: 'Wedge',
    feelCue: 'Land each chip softly into progressively farther zones using a quiet-wrist brush along the turf.',
    checkpoints: [
      'Set 60% of your weight onto your lead foot at address',
      'Focus on a landing spot on the green, not the hole',
      'Climb three rungs: 10 ft, 20 ft, then 30 ft',
    ],
    hasLocalVideoDefault: true,
    repGoal: 'Land 2 balls cleanly in each of the 3 rungs',
  },
] as const;

export interface CreditItem {
  role: string;
  title: string;
  author: string;
  license: string;
  url?: string;
}

export const CREDITS: readonly CreditItem[] = [
  {
    role: 'Driver 3D Model',
    title: 'Callaway Maverik golf driver',
    author: 'Paul Ekins',
    license: 'CC-BY',
    url: 'https://sketchfab.com/3d-models/callaway-maverik-golf-driver-978d0740dc514c8695bbb02f4083f0e3',
  },
  {
    role: 'Iron / Wedge 3D Model',
    title: 'Golf wedge iron',
    author: 'jollygolf',
    license: 'CC-BY',
    url: 'https://sketchfab.com/3d-models/golf-wedge-iron-567173a89da94e628a30bacb1ef1469f',
  },
  {
    role: 'Putter 3D Model',
    title: 'Ping putter 1a model',
    author: 'Ronnit',
    license: 'CC-BY',
    url: 'https://sketchfab.com/3d-models/ping-putter-1a-model-167db97584da4b5bbf2636490591c1cd',
  },
  {
    role: 'HDRI Environment',
    title: 'Meadow 2',
    author: 'Poly Haven',
    license: 'CC0',
    url: 'https://polyhaven.com/a/meadow_2',
  },
  {
    role: 'Character & Mocap',
    title: 'Remy & Golf Motion Capture',
    author: 'Adobe Mixamo',
    license: 'Mixamo',
  },
] as const;
