/** Setup words used on the Swing tab (tap-to-define). Plain English, ≤ 20 words each.
 * Kept separate from the full glossary (src/content/glossary.ts) so the Swing studio ships independently. */
export interface SetupTerm { id: string; term: string; def: string; }
export const SETUP_TERMS: SetupTerm[] = [
  { id: 'lead', term: 'Lead side', def: 'The side closer to the target. Left for right-handers, right for left-handers.' },
  { id: 'trail', term: 'Trail side', def: 'The side farther from the target. Right for right-handers, left for left-handers.' },
  { id: 'face-on', term: 'Face-on', def: 'Looking at you from the front, like a friend standing across the ball.' },
  { id: 'dtl', term: 'Down the line', def: 'Looking from behind you, straight toward the target.' },
  { id: 'spine-tilt', term: 'Spine tilt', def: 'Your upper body leans slightly away from the target, so the trail shoulder sits lower.' },
  { id: 'shaft-lean', term: 'Shaft lean', def: 'How far the club handle tips toward the target compared with the clubhead.' },
  { id: 'toe-line', term: 'Toe line', def: 'An imaginary line across the tips of both shoes.' },
  { id: 'choke', term: 'Choke down', def: 'Hold lower on the grip for more control and a slightly shorter club.' },
];
export const setupTermById = (id: string) => SETUP_TERMS.find((t) => t.id === id);
