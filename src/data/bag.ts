import type { AffiliateKey } from './affiliates';

/**
 * Budget Starter Bag Builder data. Prices are rough US ranges as of 2026 and vary by
 * condition, region and season; the UI labels them as estimates. Check before buying.
 */
export interface BagItem {
  id: string;
  name: string;
  why: string;
  used: [number, number];
  new: [number, number];
  priority: number; // lower = buy first
  affiliate: AffiliateKey;
  lookFor: string;
}

export const CORE: BagItem[] = [
  { id: 'putter', name: 'Putter (mallet style)', why: 'You\'ll use it on every hole. Mallets are more forgiving on off-center putts.', used: [20, 50], new: [50, 120], priority: 1, affiliate: 'putter', lookFor: 'Length that lets your eyes sit over the ball; 33-35 inches suits most adults.' },
  { id: 'wedges', name: 'Pitching wedge + sand wedge', why: 'Chips, pitches and bunkers. The sand wedge (54-56°) is the one club beginners most often skip and most need.', used: [20, 50], new: [60, 130], priority: 2, affiliate: 'wedge', lookFor: 'A 54° or 56° sand wedge with a wide sole (bounce 10-14°) is easiest out of sand.' },
  { id: 'irons', name: 'Odd irons: 7 and 9 (add 5 or 6 later)', why: 'A 7-iron is the club you\'ll learn with. A half set covers the gaps for your first year.', used: [30, 80], new: [100, 220], priority: 3, affiliate: 'usedIrons', lookFor: 'Game-improvement or "SGI" cavity backs with wide soles; regular or senior flex unless you swing fast.' },
  { id: 'hybrid', name: 'One hybrid (around 4H/22-24°)', why: 'Replaces hard-to-hit long irons and doubles as your "safe" tee club.', used: [25, 60], new: [80, 170], priority: 4, affiliate: 'hybrid', lookFor: 'A hybrid labeled 4 or 5, or a 7-wood. Higher loft is easier.' },
  { id: 'driver', name: 'Driver or 3-wood (optional at first)', why: 'Nice to have, but many beginners score better teeing off with the hybrid for months.', used: [40, 100], new: [150, 350], priority: 6, affiliate: 'usedDriver', lookFor: '10.5° or higher loft, regular or senior flex. Older models from 4-6 years ago are great value.' },
  { id: 'bag', name: 'Lightweight stand bag', why: 'Carry or cart. A stand bag works for both.', used: [20, 60], new: [70, 180], priority: 5, affiliate: 'bag', lookFor: 'Working legs, intact straps and zippers. Dividers don\'t matter.' },
];

export const EXTRAS: BagItem[] = [
  { id: 'balls', name: 'Recycled or budget balls (2 dozen)', why: 'You will lose balls. Expensive balls make zero difference for you yet.', used: [15, 25], new: [20, 35], priority: 1, affiliate: 'balls', lookFor: 'Grade "B" or "practice" recycled balls, or any 2-piece distance ball.' },
  { id: 'glove', name: 'One glove (lead hand)', why: 'Helps you hold the club with lighter grip pressure.', used: [12, 20], new: [12, 20], priority: 2, affiliate: 'glove', lookFor: 'Snug with no loose fabric at the fingertips. Synthetic lasts longer.' },
  { id: 'tees-marker', name: 'Tees, ball marker, divot tool', why: 'Tiny cost, needed on day one.', used: [8, 15], new: [8, 15], priority: 3, affiliate: 'balls', lookFor: 'Mixed-length tees: long for the driver, short for irons and hybrids.' },
];

export const BOX_SET: BagItem = {
  id: 'boxset',
  name: 'Complete beginner box set (10-12 pieces + bag)',
  why: 'One purchase, matched clubs and a bag. Good value new if your budget is $350+.',
  used: [150, 250],
  new: [300, 600],
  priority: 0,
  affiliate: 'boxSet',
  lookFor: 'Package sets with a driver, a wood, a hybrid, 6-PW irons, sand wedge, putter and bag. Popular lines have included Callaway Strata, Wilson Profile and Cobra Fly-XL; compare current versions before buying.',
};

export const SKIP: { item: string; why: string }[] = [
  { item: 'A full 14-club set', why: 'Beginners can\'t tell the gap between a 5- and 6-iron yet. 7-9 clubs is plenty.' },
  { item: '2-, 3- and 4-irons', why: 'Hardest clubs to hit; a hybrid does the job better.' },
  { item: 'Lob wedge (58-60°)', why: 'Easy to blade over the green. Learn with a sand wedge first.' },
  { item: 'Custom fitting', why: 'Worth it once your swing is repeatable, usually after your first season.' },
  { item: 'Tour-level balls', why: 'Spin you can\'t use yet, at $4-5 per lost ball.' },
  { item: 'Rangefinder, GPS watch, launch monitor', why: 'Fun later. A free course app gives yardages for now.' },
  { item: 'Training-aid gadgets', why: 'A towel, two tees and an alignment stick cover almost every beginner drill.' },
];

export const USED_CHECKLIST: string[] = [
  'Grips: not slick, cracked or shiny. Regripping costs about $8-15 per club, so factor it in.',
  'Shafts: roll each shaft on a flat surface; no bends, dents or rust pitting. Check graphite for cracks near the hosel.',
  'Flex: R (regular), S (stiff), A or Senior. Most beginners want R or A; avoid X (extra stiff).',
  'Clubheads: chips and sky marks are cosmetic; dents on a driver crown or caved-in faces are not.',
  'Grooves on wedges: you should still feel them with a fingernail.',
  'Ferrules and heads: no rattles when you shake the club (a loose head or debris inside).',
  'Lengths and lie: if you\'re very tall or short (under 5\'4" or over 6\'2"), check lengths match you.',
  'Matching set: half sets from different brands are fine; just keep shaft material similar for irons.',
  'Price check: compare with used-club trade-in sites and local marketplace listings before paying.',
  'Try before you pay: if buying locally, take a few swings in a parking lot with a foam ball or a towel.',
];
