/**
 * Clubs content (spec §7, Coach Marcus audit §6): the starter bag, the gear catalog the 3 builders pick from,
 * complete boxed sets, Coach Marcus's "Skip for now" card, and the interactive brand/model sheets
 * ("buy the Max/SGI/HD version, avoid the Tour/blade version").
 *
 * Prices are NOT typed here. Every price comes from src/content/prices.ts (bands) and src/content/deals.ts
 * (verified listings), so the builders and the Fair-Price Checker can never disagree.
 */
import type { GearCategory } from '../lib/marketplaces.ts';
import { MODEL_PRICES, priceBand, type Band } from './prices.ts';
import { dealsForModel, type Deal } from './deals.ts';

export type Slot = 'driver' | 'hybrid' | 'irons' | 'wedge' | 'putter';
export const SLOTS: readonly Slot[] = ['driver', 'hybrid', 'irons', 'wedge', 'putter'];
export const SLOT_LABELS: Record<Slot, string> = { driver: 'Driver', hybrid: '4-Hybrid / 5-Wood', irons: 'Irons (6–PW)', wedge: '56° Sand Wedge', putter: 'Putter' };

/* ------------------------------------------- the bag (CL-BAG-01) ----------------------------------------- */
export interface BagClub { slot: Slot; name: string; loft: string; carryMen: [number, number]; carryWomenSeniors: [number, number]; why: string; buyRule: string }
/** Carry bands per Coach Marcus §6.2(2): realistic beginner numbers, not marketing numbers. */
export const BAG: readonly BagClub[] = [
  { slot: 'driver', name: '460cc Driver', loft: '10.5°–12°', carryMen: [150, 200], carryWomenSeniors: [110, 160], why: 'Biggest, most forgiving head. Learn it after the 7-iron.', buyRule: '10.5° or 12°, never under 10.5°. Max / HD / D head.' },
  { slot: 'hybrid', name: '4-Hybrid (or 5-Wood)', loft: '20°–22° (5W 18°)', carryMen: [140, 175], carryWomenSeniors: [100, 140], why: 'Easiest long club. Replaces 3-, 4- and 5-irons.', buyRule: '4H ≈ 20–22°, 5H ≈ 23–26°. Never a 3-wood.' },
  { slot: 'irons', name: '6–9 Cavity-Back Irons + PW 45°', loft: '27°–45°', carryMen: [90, 160], carryWomenSeniors: [60, 120], why: 'Wide sole and perimeter weight forgive off-center hits.', buyRule: 'Game-improvement / SGI cavity back: wide sole, thick top line, offset.' },
  { slot: 'wedge', name: '56° Sand Wedge', loft: '56° (10–14° bounce)', carryMen: [50, 80], carryWomenSeniors: [35, 60], why: 'Bunkers, chips and pitches: the one specialty wedge you need.', buyRule: '56° with 10–14° bounce. Skip the 60°.' },
  { slot: 'putter', name: 'Mallet Putter', loft: '3°', carryMen: [0, 0], carryWomenSeniors: [0, 0], why: 'Mallets stay square on off-center putts.', buyRule: 'Mallet or high-MOI, 33–35", eyes over the ball.' },
];
/** CL-BAG-04: identical everywhere. */
export const DRIVER_TIMING = 'Buy after consistent 7-iron and hybrid contact (typically month 1–2); tee off with the hybrid until then.';

/* ----------------------------------- "Skip for now" (CL-BAG-03, Marcus §6.2(1)) -------------------------- */
export interface SkipItem { id: string; item: string; instead: string; why: string }
export const SKIP_FOR_NOW: readonly SkipItem[] = [
  { id: 'three-wood', item: '3-wood', instead: '5-wood or 4-hybrid', why: 'Hard to launch off the fairway; the 5W/4H flies higher and straighter.' },
  { id: 'long-irons', item: '3, 4 and 5 irons', instead: '4-hybrid / 5-hybrid', why: 'Long irons need speed and precise contact. Hybrids forgive both.' },
  { id: 'lob-wedge', item: '60° lob wedge', instead: 'The 56° sand wedge', why: 'Beginners blade or chunk it. The 56° does everything around the green.' },
  { id: 'low-loft-driver', item: 'Driver lofts under 10.5°', instead: '10.5° or 12° driver', why: 'Low loft means low, slicing drives at beginner speed.' },
  { id: 'blades', item: 'Blades / muscle-back irons', instead: 'Cavity-back game-improvement (Max / SGI) irons', why: 'Tiny sweet spot: a mishit loses 20–30 yards.' },
  { id: 'stiff-x', item: 'Stiff or X flex', instead: 'Regular or Senior flex', why: 'Only for proven 100+ mph driver speed. Too stiff = low and right.' },
];

/* ------------------------------------------- gear catalog -------------------------------------------- */
export type Forgiveness = 1 | 2 | 3;
export interface GearItem {
  id: string;
  slot: Slot;
  category: GearCategory;
  brand: string;
  model: string;
  /** Forgiving version tag the beginner should look for. */
  version: string;
  year: number;
  condition: 'used' | 'new';
  /** 3-dot scale shown on individual heads only (CL-BAG-01). */
  forgiveness: Forgiveness;
  /** Left-handed versions are easy to find on the verified marketplaces. */
  lh: boolean;
  /** Ladies-flex / women's versions exist. */
  womens: boolean;
  /** Lighter-weight build (helps slower speeds). */
  lightweight: boolean;
  /** Search phrase used for marketplace links (fit words are appended by the wizard). */
  query: string;
  why: string;
}
const G = (g: Omit<GearItem, 'year' | 'category' | 'condition'> & { category?: GearCategory }): GearItem => {
  const p = MODEL_PRICES[g.id];
  if (!p) throw new Error('No verified price model for ' + g.id);
  return { ...g, category: p.category, year: p.year, condition: p.condition };
};

export const GEAR: readonly GearItem[] = [
  G({ id: 'drv-ping-g400-max', slot: 'driver', brand: 'Ping', model: 'G400 Max Driver', version: 'Max', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'ping g400 max driver', why: 'Ping’s first ultra-high-MOI Max head. Still rock-solid.' }),
  G({ id: 'drv-ping-g410-plus', slot: 'driver', brand: 'Ping', model: 'G410 Plus Driver', version: 'Plus (avoid LST)', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'ping g410 plus driver', why: 'Adjustable weight lets you dial out a slice.' }),
  G({ id: 'drv-ping-g425-max', slot: 'driver', brand: 'Ping', model: 'G425 Max Driver', version: 'Max', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'ping g425 max driver', why: 'One of the most forgiving drivers ever made.' }),
  G({ id: 'drv-tm-sim2-max', slot: 'driver', brand: 'TaylorMade', model: 'SIM2 Max Driver', version: 'Max (or Max D for slicers)', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'taylormade sim2 max driver', why: 'Max head, huge supply on the used market.' }),
  G({ id: 'drv-cw-mavrik-max', slot: 'driver', brand: 'Callaway', model: 'Mavrik Max Driver', version: 'Max', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'callaway mavrik max driver', why: 'Best-value Max driver: verified under $200 used.' }),
  G({ id: 'drv-cw-rogue-st-max', slot: 'driver', brand: 'Callaway', model: 'Rogue ST Max Driver', version: 'Max (or Max D)', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'callaway rogue st max driver', why: 'Recent, forgiving, and certified pre-owned from Callaway.' }),
  G({ id: 'drv-cobra-ltdx-max', slot: 'driver', brand: 'Cobra', model: 'LTDx Max Driver', version: 'Max', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'cobra ltdx max driver', why: 'Draw-biased Max head that fights a slice.' }),

  G({ id: 'hyb-ping-g410', slot: 'hybrid', brand: 'Ping', model: 'G410 Hybrid', version: 'standard G410 (4H 22°)', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'ping g410 hybrid', why: 'High-launching, very stable long-iron replacement.' }),
  G({ id: 'hyb-cw-rogue-st-max', slot: 'hybrid', brand: 'Callaway', model: 'Rogue ST Max Hybrid', version: 'Max (or Max OS)', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'callaway rogue st max hybrid', why: 'Easy launch; certified pre-owned from $57.' }),
  G({ id: 'hyb-tm-sim2-max-rescue', slot: 'hybrid', brand: 'TaylorMade', model: 'SIM2 Max Rescue', version: 'Max', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'taylormade sim2 max rescue', why: 'Rescue = TaylorMade’s hybrid. Easy off any lie.' }),
  G({ id: 'hyb-cobra-f-max', slot: 'hybrid', brand: 'Cobra', model: 'F-Max Superlite Hybrid', version: 'F-Max Superlite', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'cobra f-max hybrid', why: 'Ultralight and offset: built for slower swings.' }),

  G({ id: 'irn-ping-g410', slot: 'irons', brand: 'Ping', model: 'G410 Irons', version: 'G410 (not i-series / Blueprint)', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'ping g410 irons', why: 'Ultra-forgiving cavity back that holds resale value.' }),
  G({ id: 'irn-cw-mavrik-max', slot: 'irons', brand: 'Callaway', model: 'Mavrik Max Irons', version: 'Max (not Mavrik Pro)', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'callaway mavrik max irons', why: 'Super-game-improvement: wide sole, big offset.' }),
  G({ id: 'irn-cw-rogue-st-max', slot: 'irons', brand: 'Callaway', model: 'Rogue ST Max Irons', version: 'Max (or Max OS)', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'callaway rogue st max irons', why: 'Recent Max irons, certified pre-owned.' }),
  G({ id: 'irn-tm-sim2-max', slot: 'irons', brand: 'TaylorMade', model: 'SIM2 Max Irons', version: 'Max (or Max OS)', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'taylormade sim2 max irons', why: 'Thick top line and wide sole for easy contact.' }),
  G({ id: 'irn-cobra-f-max', slot: 'irons', brand: 'Cobra', model: 'F-Max Superlite Irons', version: 'F-Max Superlite', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'cobra f-max irons', why: 'The budget king: lightest, most offset set here.' }),

  G({ id: 'wdg-cleveland-cbx2', slot: 'wedge', brand: 'Cleveland', model: 'CBX 2 Wedge (56°)', version: 'CBX cavity back', forgiveness: 2, lh: true, womens: true, lightweight: false, query: 'cleveland cbx 2 wedge 56', why: 'Cavity-back wedge that feels like your irons.' }),
  G({ id: 'wdg-cleveland-smart-sole', slot: 'wedge', brand: 'Cleveland', model: 'Smart Sole 4 Sand Wedge', version: 'Smart Sole S', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'cleveland smart sole wedge', why: 'Wide sole that bounces out of sand and chunky lies.' }),
  G({ id: 'wdg-callaway-cb', slot: 'wedge', brand: 'Callaway', model: 'CB Wedge (56°)', version: 'CB (not Jaws Raw / Opus)', forgiveness: 2, lh: true, womens: true, lightweight: false, query: 'callaway cb wedge 56', why: 'Cavity-back forgiveness in a real wedge shape.' }),
  G({ id: 'wdg-cleveland-smart-sole-ff-new', slot: 'wedge', brand: 'Cleveland', model: 'Smart Sole Full-Face (new)', version: 'Smart Sole Full-Face', forgiveness: 3, lh: true, womens: true, lightweight: true, query: 'cleveland smart sole full face wedge', why: 'New, grooves across the whole face: forgiving on thin hits.' }),
  G({ id: 'wdg-callaway-cb12-new', slot: 'wedge', brand: 'Callaway', model: 'CB 12 Wedge (new)', version: 'CB 12', forgiveness: 2, lh: true, womens: true, lightweight: false, query: 'callaway cb 12 wedge', why: 'Newest cavity-back Callaway wedge, brand new.' }),

  G({ id: 'put-odyssey-white-hot-og-7', slot: 'putter', brand: 'Odyssey', model: 'White Hot OG #7 Putter', version: '#7 mallet', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'odyssey white hot og 7 putter', why: 'Classic soft insert in a stable fang mallet.' }),
  G({ id: 'put-odyssey-stroke-lab-7', slot: 'putter', brand: 'Odyssey', model: 'Stroke Lab Seven Putter', version: 'Seven mallet', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'odyssey stroke lab seven putter', why: 'Balanced shaft keeps tempo smooth; easy alignment.' }),
  G({ id: 'put-tm-spider-x', slot: 'putter', brand: 'TaylorMade', model: 'Spider X Putter', version: 'Spider X mallet', forgiveness: 3, lh: true, womens: true, lightweight: false, query: 'taylormade spider x putter', why: 'High-MOI mallet with a bold alignment line.' }),
];
export const gearById = (id: string) => GEAR.find((g) => g.id === id);

/* ------------------------------------------ complete boxed sets --------------------------------------- */
export interface BoxSet {
  id: string;
  brand: string;
  name: string;
  pieces: number;
  inBox: readonly string[];
  /** Iron shaft material in the standard (men's) box. Woods are always graphite. */
  ironShaft: 'steel' | 'graphite' | 'both';
  womens: boolean;
  senior: boolean;
  lh: boolean;
  tier: 1 | 2 | 3 | 4;
  note: string;
}
/** Ladder per Marcus §6.2(6): Strata → Wilson Profile / Tour Edge → Callaway Edge (Costco) → Cobra Fly-XL / TaylorMade RBZ. */
export const BOX_SETS: readonly BoxSet[] = [
  { id: 'set-strata-12', brand: 'Callaway', name: 'Strata 12-Piece Set', pieces: 12, inBox: ['Driver', '5-wood', '5-hybrid', '6–9 irons', 'PW', 'Putter', 'Stand bag', '2 headcovers'], ironShaft: 'steel', womens: true, senior: false, lh: true, tier: 1, note: 'The cheapest real set. Fine for year one; you’ll outgrow it.' },
  { id: 'set-strata-ultimate', brand: 'Callaway', name: 'Strata Ultimate 16-Piece Set', pieces: 16, inBox: ['Driver', '3-wood', '5-hybrid', '6–9 irons', 'PW', 'SW', 'Putter', 'Stand bag', '4 headcovers'], ironShaft: 'steel', womens: true, senior: false, lh: true, tier: 1, note: 'Strata with a sand wedge. Skip the 3-wood until later.' },
  { id: 'set-wilson-profile', brand: 'Wilson', name: 'Profile SGI Complete Set (with stand bag)', pieces: 14, inBox: ['Driver', '5-wood', '5-hybrid', '6–9 irons', 'PW', 'SW', 'Putter', 'Stand bag', 'Headcovers'], ironShaft: 'steel', womens: true, senior: true, lh: true, tier: 2, note: 'Super-game-improvement heads; hybrid replaces long irons.' },
  { id: 'set-tour-edge-te200', brand: 'Tour Edge', name: 'TE-200 Complete Set', pieces: 13, inBox: ['Driver', 'Fairway wood', 'Hybrid', 'Irons', 'Wedge', 'Putter', 'Bag'], ironShaft: 'steel', womens: false, senior: true, lh: false, tier: 2, note: 'Tour Edge’s current box set (replaces Bazooka / Hot Launch). Lifetime warranty.' },
  { id: 'set-callaway-edge', brand: 'Callaway', name: 'Edge 10-Piece Set (Costco)', pieces: 10, inBox: ['Driver 10.5°', '3-wood', '5-hybrid', '6–9 irons', 'PW', 'SW', 'Putter', 'Stand bag'], ironShaft: 'steel', womens: false, senior: false, lh: false, tier: 3, note: 'The benchmark beginner set. Graphite woods, steel irons (all-graphite version out of stock at check).' },
  { id: 'set-callaway-edge-cpo', brand: 'Callaway', name: 'Edge Complete Set (2024), certified pre-owned', pieces: 10, inBox: ['Driver', '3-wood', '5-hybrid', '6–9 irons', 'PW', 'SW', 'Putter', 'Stand bag'], ironShaft: 'steel', womens: false, senior: false, lh: false, tier: 3, note: 'Same Edge set, Callaway-certified used with a 90-day buy-back.' },
  { id: 'set-cobra-fly-xl', brand: 'Cobra', name: 'Fly-XL 2 Complete Set', pieces: 12, inBox: ['Driver', '5-wood', '5-hybrid', '6–9 irons', 'PW', 'SW', 'Putter', 'Cart/stand bag'], ironShaft: 'both', womens: true, senior: true, lh: false, tier: 4, note: 'Tour-brand quality and an adjustable driver.' },
  { id: 'set-tm-rbz-speedlite', brand: 'TaylorMade', name: 'RBZ SpeedLite 2 Complete Set (11-piece)', pieces: 11, inBox: ['Driver', '3-wood', '4- & 5-hybrid', '6–9 irons', 'PW', 'SW', 'Putter', 'Bag'], ironShaft: 'both', womens: true, senior: false, lh: true, tier: 4, note: 'Lightweight and easy launch. Pricey: only if budget allows.' },
];
export const boxSetById = (id: string) => BOX_SETS.find((s) => s.id === id);

/* --------------------------------- brand / model sheets (CL-BUILD-02) --------------------------------- */
export interface ModelChip {
  label: string;
  /** Linked verified model (price band + live deals). Every chip links to one: no dead chips. */
  modelId: string;
  yearsToTarget: string;
  buy: string;
  avoid: string;
}
export interface BrandSheet { brand: string; why: string; buyRule: string; avoidVersions: readonly string[]; chips: readonly ModelChip[]; redFlags: readonly string[] }

export const BRAND_SHEETS: readonly BrandSheet[] = [
  {
    brand: 'Ping', why: 'The most forgiving irons and drivers made, and they hold resale value.',
    buyRule: 'G-series “Max” / standard G heads.', avoidVersions: ['LST / LS Tec drivers (low-spin, for fast swings)', 'i-series and Blueprint irons (players’ irons / blades)'],
    chips: [
      { label: 'G425 Max', modelId: 'drv-ping-g425-max', yearsToTarget: '2021', buy: 'G425 Max driver', avoid: 'G425 LST' },
      { label: 'G410 Plus', modelId: 'drv-ping-g410-plus', yearsToTarget: '2019', buy: 'G410 Plus or SFT driver', avoid: 'G410 LST' },
      { label: 'G400 Max', modelId: 'drv-ping-g400-max', yearsToTarget: '2018', buy: 'G400 Max driver', avoid: 'G400 LST' },
      { label: 'G410 irons', modelId: 'irn-ping-g410', yearsToTarget: '2019', buy: 'G410 irons (or G425)', avoid: 'i210 / i500 / Blueprint' },
      { label: 'G410 hybrid', modelId: 'hyb-ping-g410', yearsToTarget: '2019', buy: 'G410 4H (22°)', avoid: 'G410 Crossover (a driving iron)' },
    ],
    redFlags: ['Color dot on the hosel = lie angle. Black dot is standard; ask if it’s far from black.'],
  },
  {
    brand: 'TaylorMade', why: 'Huge used supply; draw-biased “D/HD” versions fight a slice.',
    buyRule: '“Max”, “Max D”, “HD” or “OS” versions.', avoidVersions: ['SIM2 (non-Max) and LS drivers', 'P7MB / P730 blades', 'P770 / P790 players’ irons'],
    chips: [
      { label: 'SIM2 Max', modelId: 'drv-tm-sim2-max', yearsToTarget: '2021', buy: 'SIM2 Max or Max D driver', avoid: 'SIM2 (standard) / SIM2 Titanium Tour' },
      { label: 'SIM2 Max irons', modelId: 'irn-tm-sim2-max', yearsToTarget: '2021', buy: 'SIM2 Max or Max OS irons', avoid: 'P7MB, P730, P770' },
      { label: 'SIM2 Max Rescue', modelId: 'hyb-tm-sim2-max-rescue', yearsToTarget: '2021', buy: 'SIM2 Max Rescue 4 (22°)', avoid: 'Rescue “Tour” / low-lofted 2-hybrid' },
      { label: 'Spider X', modelId: 'put-tm-spider-x', yearsToTarget: '2020+', buy: 'Spider X / Spider Tour mallet', avoid: 'Small TP blade putters' },
    ],
    redFlags: ['Fake TaylorMade drivers are common on marketplaces: check the hosel serial.'],
  },
  {
    brand: 'Callaway', why: 'Most supply = best used prices, plus Callaway’s own certified pre-owned store.',
    buyRule: '“Max”, “Max D”, “Max OS” versions.', avoidVersions: ['Triple Diamond / ◆◆◆ and LS drivers', 'Apex MB / Apex Pro / X Forged irons'],
    chips: [
      { label: 'Rogue ST Max', modelId: 'drv-cw-rogue-st-max', yearsToTarget: '2022', buy: 'Rogue ST Max or Max D driver', avoid: 'Rogue ST Triple Diamond LS' },
      { label: 'Mavrik Max', modelId: 'drv-cw-mavrik-max', yearsToTarget: '2020', buy: 'Mavrik Max driver', avoid: 'Mavrik Sub Zero' },
      { label: 'Mavrik Max irons', modelId: 'irn-cw-mavrik-max', yearsToTarget: '2020', buy: 'Mavrik Max irons', avoid: 'Mavrik Pro, Apex MB' },
      { label: 'Rogue ST Max irons', modelId: 'irn-cw-rogue-st-max', yearsToTarget: '2022', buy: 'Rogue ST Max / Max OS irons', avoid: 'Rogue ST Pro' },
      { label: 'Rogue ST Max hybrid', modelId: 'hyb-cw-rogue-st-max', yearsToTarget: '2022', buy: 'Rogue ST Max / Max OS 4H', avoid: 'Rogue ST Pro hybrid' },
      { label: 'CB wedge', modelId: 'wdg-callaway-cb', yearsToTarget: '2023', buy: 'CB 56° wedge', avoid: 'Jaws Raw / Opus low-bounce 60°' },
      { label: 'Edge set', modelId: 'set-callaway-edge', yearsToTarget: '2024', buy: 'Edge 10-piece (Costco or CPO)', avoid: 'Old XR sets with worn grips' },
    ],
    redFlags: ['Callaway Pre-Owned search is broken; use its category pages (linked here).'],
  },
  {
    brand: 'Cobra', why: 'Best value of the big brands; Superlite builds suit slower swings.',
    buyRule: '“Max”, “F-Max”, “Superlite” versions.', avoidVersions: ['LTDx LS drivers', 'King Tour / MB / CB-MB irons'],
    chips: [
      { label: 'LTDx Max', modelId: 'drv-cobra-ltdx-max', yearsToTarget: '2022', buy: 'LTDx Max driver', avoid: 'LTDx LS' },
      { label: 'F-Max irons', modelId: 'irn-cobra-f-max', yearsToTarget: '2019–21', buy: 'F-Max Superlite irons', avoid: 'King Tour / MB' },
      { label: 'F-Max hybrid', modelId: 'hyb-cobra-f-max', yearsToTarget: '2019–21', buy: 'F-Max Superlite 4H/5H', avoid: 'King Tour hybrid' },
      { label: 'Fly-XL set', modelId: 'set-cobra-fly-xl', yearsToTarget: '2024', buy: 'Fly-XL 2 complete set', avoid: '—' },
    ],
    redFlags: ['“One Length” irons are fine but feel different: try before you buy.'],
  },
  {
    brand: 'Cleveland', why: 'The wedge brand built for beginners: wide soles and cavity backs.',
    buyRule: 'CBX, Smart Sole, Full-Face.', avoidVersions: ['RTX / RTZ low-bounce tour grinds', '60°+ lob wedges'],
    chips: [
      { label: 'Smart Sole 4', modelId: 'wdg-cleveland-smart-sole', yearsToTarget: '2019+', buy: 'Smart Sole 4 “S” (sand)', avoid: 'RTZ Tour Rack 60°' },
      { label: 'CBX 2', modelId: 'wdg-cleveland-cbx2', yearsToTarget: '2019+', buy: 'CBX 2 56° (12° bounce)', avoid: 'RTX low-bounce' },
      { label: 'Smart Sole Full-Face', modelId: 'wdg-cleveland-smart-sole-ff-new', yearsToTarget: 'new', buy: 'Smart Sole Full-Face S', avoid: '—' },
    ],
    redFlags: ['Worn grooves on a used wedge = no spin. Run a fingernail across them.'],
  },
  {
    brand: 'Odyssey', why: 'The best-selling putters; mallets keep off-center putts on line.',
    buyRule: '#7 / Seven / mallet heads, 33–35".', avoidVersions: ['Small blade putters until your stroke is grooved'],
    chips: [
      { label: 'White Hot OG #7', modelId: 'put-odyssey-white-hot-og-7', yearsToTarget: '2021+', buy: 'White Hot OG #7 mallet', avoid: 'Blade #1 / #2' },
      { label: 'Stroke Lab Seven', modelId: 'put-odyssey-stroke-lab-7', yearsToTarget: '2019+', buy: 'Stroke Lab Seven', avoid: 'Stroke Lab blade models' },
    ],
    redFlags: ['Length matters more than brand: 33–35" so your eyes sit over the ball.'],
  },
  {
    brand: 'Box-set brands', why: 'One purchase, everything matched: the simplest start.',
    buyRule: 'Strata → Wilson Profile / Tour Edge → Callaway Edge → Cobra Fly-XL / TaylorMade RBZ.', avoidVersions: ['No-name Amazon sets: bad shafts, random lofts, zero resale'],
    chips: [
      { label: 'Strata 12-pc', modelId: 'set-strata-12', yearsToTarget: 'current', buy: 'Strata 12 (≤ $500)', avoid: 'Junior Strata for adults' },
      { label: 'Strata Ultimate', modelId: 'set-strata-ultimate', yearsToTarget: 'current', buy: 'Strata Ultimate 16', avoid: '—' },
      { label: 'Wilson Profile SGI', modelId: 'set-wilson-profile', yearsToTarget: 'current', buy: 'Profile SGI with stand bag', avoid: 'Profile junior sizes' },
      { label: 'Tour Edge TE-200', modelId: 'set-tour-edge-te200', yearsToTarget: 'current', buy: 'TE-200 complete', avoid: '—' },
      { label: 'TaylorMade RBZ', modelId: 'set-tm-rbz-speedlite', yearsToTarget: 'current', buy: 'RBZ SpeedLite 2', avoid: '—' },
    ],
    redFlags: ['A box set should include a hybrid. If it has a 3-iron or 4-iron, keep looking.'],
  },
];

/** Universal rule (Marcus §6.2(6)). */
export const USED_RULE = '2–6 years old, max-forgiveness “Max / SGI / HD / D” version, Regular or Senior flex, standard length.';

export const RED_FLAGS: readonly { item: string; why: string }[] = [
  { item: 'Blades / muscle-backs', why: 'Tiny sweet spot. Mishits lose 20–30 yards.' },
  { item: 'X-Stiff / Tour X shafts', why: 'Built for 110+ mph. You’ll hit it low and right.' },
  { item: '20-year-old drivers (300cc, steel heads)', why: 'Half the forgiveness of a 460cc head.' },
  { item: 'No-name Amazon sets', why: 'Poor shafts, inconsistent lofts, zero resale.' },
];

export const INSPECT: readonly { id: string; name: string; tip: string }[] = [
  { id: 'crown', name: 'Crown & face dents', tip: 'Tilt under light. Sky marks on the crown are cosmetic; face dents or cracks = walk away.' },
  { id: 'grooves', name: 'Groove wear', tip: 'Run a fingernail across the 7-iron and wedge grooves. Should catch, not slide.' },
  { id: 'shaft', name: 'Shaft flex & label', tip: 'Read the flex letter (L / A / R / S). Check for rust pits or bends by sighting down it.' },
  { id: 'grip', name: 'Grip tackiness', tip: 'Shiny or cracked grips cost ~$10 each to replace. Subtract it from the price.' },
  { id: 'serial', name: 'Serial & authenticity', tip: 'Real clubs have a laser-etched serial on the hosel. Fonts and paint should be crisp.' },
  { id: 'ferrule', name: 'Ferrule & hosel', tip: 'The plastic ring at the hosel should be tight, not spinning or lifted (a sign of re-gluing).' },
];

/* ------------------------------------------- sheet helpers ------------------------------------------- */
export interface ChipDetail { chip: ModelChip; band: Band; deals: Deal[]; forgiveness?: Forgiveness }
/** Everything a tapped chip needs: fair used/new band and live verified deals. */
export function chipDetail(chip: ModelChip): ChipDetail {
  return { chip, band: priceBand(chip.modelId), deals: dealsForModel(chip.modelId), forgiveness: gearById(chip.modelId)?.forgiveness };
}
export function nameFor(modelId: string): string {
  const g = gearById(modelId);
  if (g) return g.brand + ' ' + g.model;
  const s = boxSetById(modelId);
  return s ? s.brand + ' ' + s.name : modelId;
}
