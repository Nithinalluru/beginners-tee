/**
 * Grip catalogue: labels, recommendation chips, pressure maps and plain-English cues.
 * Numbers follow Coach Marcus's biomechanics audit §2.2–2.4 and V3 spec SW-GRIP-04/07/08/09.
 */
import type { GripKind } from './types';

export type GripId = 'interlock' | 'overlap' | 'tenfinger' | 'reverse_overlap' | 'prayer' | 'claw' | 'left_hand_low' | 'choke_down';
export type Finger = 'thumb' | 'index' | 'middle' | 'ring' | 'pinky' | 'palm';
export type PressureMap = Record<Finger, number>;

export interface GripInfo {
  id: GripId;
  label: string;
  short: string;
  kind: GripKind;
  family: 'full' | 'putter' | 'chip';
  /** Who it's for (recommendation chip). */
  chip: string;
  /** What changes visually. */
  visual: string;
  /** Default grip pressure on the 1–10 gauge. */
  pressure: number;
  /** Default strength (-1 weak … 0 neutral … +1 strong). */
  strength: number;
  /** Relative pad pressure per finger, 0..1, for the lead (L) and trail (R) hand. */
  map: { L: PressureMap; R: PressureMap };
  cue: string;
  feel: string;
  real: string;
}

const FULL_MAP = {
  L: { thumb: 0.25, index: 0.3, middle: 1, ring: 1, pinky: 0.95, palm: 0.45 },
  R: { thumb: 0.2, index: 0.3, middle: 1, ring: 0.9, pinky: 0.15, palm: 0.15 },
};
const PUTT_MAP = {
  L: { thumb: 0.55, index: 0.35, middle: 0.55, ring: 0.55, pinky: 0.5, palm: 0.6 },
  R: { thumb: 0.55, index: 0.35, middle: 0.55, ring: 0.55, pinky: 0.5, palm: 0.6 },
};
const FULL_CUE = 'Hold it with the last three fingers of your lead hand and the middle two of your trail hand. Thumbs and index fingers just ride along. 4 out of 10.';
const PUTT_CUE = 'Equal, light pressure in both palms, 3 out of 10 or less. The handle runs up your lifelines so the wrists stay quiet.';

export const GRIPS: Record<GripId, GripInfo> = {
  interlock: {
    id: 'interlock', label: 'Interlock', short: 'Interlock', kind: 'full', family: 'full',
    chip: 'Small hands, short fingers, or beginners who feel the hands come apart (Tiger, Rory).',
    visual: 'Trail pinky slips between the lead index and middle fingers; the lead index wraps over it.',
    pressure: 4, strength: 0, map: FULL_MAP, cue: FULL_CUE,
    feel: 'Toothpaste tube, cap off.', real: 'Forearms soft enough to hinge about 90° and release.',
  },
  overlap: {
    id: 'overlap', label: 'Overlap (Vardon)', short: 'Overlap', kind: 'full', family: 'full',
    chip: 'Average to large hands. The most common style on tour.',
    visual: 'Trail pinky rests on top of the groove between the lead index and middle fingers.',
    pressure: 4, strength: 0, map: FULL_MAP, cue: FULL_CUE,
    feel: 'Toothpaste tube, cap off.', real: 'Forearms soft enough to hinge about 90° and release.',
  },
  tenfinger: {
    id: 'tenfinger', label: 'Ten-Finger (Baseball)', short: '10-Finger', kind: 'full', family: 'full',
    chip: 'Juniors, seniors, weak or arthritic hands, very slow swing speed.',
    visual: 'All 10 fingers on the handle; the trail pinky touches the lead index without linking.',
    pressure: 4, strength: 0, map: FULL_MAP, cue: FULL_CUE,
    feel: 'Toothpaste tube, cap off.', real: 'Forearms soft enough to hinge about 90° and release.',
  },
  reverse_overlap: {
    id: 'reverse_overlap', label: 'Reverse Overlap', short: 'Reverse Overlap', kind: 'putt', family: 'putter',
    chip: 'Default putting grip. Lead index lies across the trail fingers; all trail fingers on the grip.',
    visual: 'Both thumbs straight down the flat top, palms facing each other.',
    pressure: 3, strength: 0, map: PUTT_MAP, cue: PUTT_CUE,
    feel: 'Hands are hooks; shoulders rock it.', real: 'The triangle holds; the lead wrist stays flat.',
  },
  prayer: {
    id: 'prayer', label: 'Prayer / Palm-to-Palm', short: 'Prayer', kind: 'putt', family: 'putter',
    chip: 'Very neutral: palms flat and facing, thumbs stacked down the flat top.',
    visual: 'Palms face each other flat on the grip, parallel to the putter face.',
    pressure: 3, strength: 0, map: PUTT_MAP, cue: PUTT_CUE,
    feel: 'Hands are hooks; shoulders rock it.', real: 'The triangle holds; the lead wrist stays flat.',
  },
  claw: {
    id: 'claw', label: 'Claw', short: 'Claw', kind: 'putt', family: 'putter',
    chip: 'Takes the trail hand out of the stroke for players who jerk at the hole.',
    visual: 'Trail hand turned sideways; the handle rests between the thumb and the index/middle fingers.',
    pressure: 3, strength: 0,
    map: { L: PUTT_MAP.L, R: { thumb: 0.45, index: 0.4, middle: 0.4, ring: 0.1, pinky: 0.05, palm: 0.05 } },
    cue: 'Lead hand holds the putter at 3/10; the trail hand barely pinches between thumb and fingers, it only guides.',
    feel: 'Hands are hooks; shoulders rock it.', real: 'The triangle holds; the lead wrist stays flat.',
  },
  left_hand_low: {
    id: 'left_hand_low', label: 'Left-Hand-Low (Cross-Handed)', short: 'Left-Hand-Low', kind: 'putt', family: 'putter',
    chip: 'Levels the shoulders and quiets a flippy trail hand.',
    visual: 'Lead hand below the trail hand; both thumbs down the flat top.',
    pressure: 3, strength: 0, map: PUTT_MAP, cue: PUTT_CUE,
    feel: 'Hands are hooks; shoulders rock it.', real: 'The triangle holds; the lead wrist stays flat.',
  },
  choke_down: {
    id: 'choke_down', label: 'Chipping (choke down 1–2")', short: 'Chip', kind: 'full', family: 'chip',
    chip: 'Chips and short pitches: same neutral grip moved 1–2 inches down the handle.',
    visual: 'Same grip, choked down about 1.5 inches; slightly weak (about 1.5–2 knuckles).',
    pressure: 3.5, strength: -0.3, map: FULL_MAP,
    cue: 'Same fingers as a full swing but lighter, 3 to 4 out of 10. Hands stay ahead of the ball, no wrist flip.',
    feel: 'Putt it with a wedge.', real: 'Hands lead the clubhead through the strike; the shaft lean is kept at the finish.',
  },
};

export const FULL_STYLES: GripId[] = ['interlock', 'overlap', 'tenfinger'];
export const PUTTER_STYLES: GripId[] = ['reverse_overlap', 'prayer', 'claw', 'left_hand_low'];
export const ALL_GRIPS: GripId[] = [...FULL_STYLES, ...PUTTER_STYLES, 'choke_down'];
