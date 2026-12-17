export interface BagClub { id: string; name: string; loft: string; loftDeg: number; carry: [number, number]; forgiveness: number; priority: 'Day 1' | 'Week 2' | 'Later'; why: string; tip: string; color: string; lenIn: number; }
export const BAG: BagClub[] = [
  { id: 'driver', name: 'Driver', loft: '10.5°–12°', loftDeg: 11, carry: [170, 215], forgiveness: 4, priority: 'Week 2', why: 'Max-forgiveness 460cc head with high loft. Hardest club to hit: learn it after the 7-iron.', tip: 'Buy 10.5° or 12°, never 9°. Adjustable hosel set to “Draw” helps a slice.', color: '#22A06B', lenIn: 45.5 },
  { id: 'wood', name: '5-Wood / 4-Hybrid', loft: '18°–22°', loftDeg: 20, carry: [150, 185], forgiveness: 5, priority: 'Day 1', why: 'Your “fairway finder” and long-iron replacement. Easiest long club for beginners.', tip: 'Hybrids replace 4- and 5-irons. Never buy a 3- or 4-iron.', color: '#4FC08D', lenIn: 40.5 },
  { id: 'irons', name: '6–9 Cavity-Back Irons', loft: '27°–41°', loftDeg: 33, carry: [110, 160], forgiveness: 4, priority: 'Day 1', why: 'Perimeter-weighted cavity backs spread weight to the edges, so off-center hits still fly.', tip: 'Look for a wide sole and thick top line. The 7-iron is your learning club.', color: '#E3A83B', lenIn: 37 },
  { id: 'wedges', name: 'PW & 56° Sand Wedge', loft: '45° / 56°', loftDeg: 51, carry: [50, 115], forgiveness: 3, priority: 'Day 1', why: 'Pitching wedge for full shots, 56° for bunkers and chips around the green.', tip: '56° with 10°–12° bounce is the one specialty wedge you need.', color: '#F2C94C', lenIn: 35.5 },
  { id: 'putter', name: 'Mallet Putter', loft: '3°', loftDeg: 3, carry: [0, 0], forgiveness: 5, priority: 'Day 1', why: 'A mallet is more stable than a blade on off-center putts and has alignment lines.', tip: '33–35" length. Try it: the eyes should sit over the ball.', color: '#E5534B', lenIn: 34 },
];

export interface Market { id: string; name: string; note: string; url: (q: string) => string; }
const enc = (q: string) => encodeURIComponent(q);
export const MARKETS: Market[] = [
  { id: 'callaway', name: 'Callaway Pre-Owned', note: 'Certified, trade-in program', url: (q) => 'https://www.callawaygolfpreowned.com/search?q=' + enc(q) },
  { id: '2ndswing', name: '2nd Swing', note: 'Graded condition, huge used inventory', url: (q) => 'https://www.2ndswing.com/catalogsearch/result/?q=' + enc(q) },
  { id: 'globalgolf', name: 'GlobalGolf', note: 'U-Play-It 14-day trial', url: (q) => 'https://www.globalgolf.com/search/?q=' + enc(q) },
  { id: 'sidelineswap', name: 'SidelineSwap', note: 'Player-to-player deals', url: (q) => 'https://sidelineswap.com/search?q=' + enc(q) },
  { id: 'ebay', name: 'eBay Golf', note: 'Use “Used” + Buy It Now filters', url: (q) => 'https://www.ebay.com/sch/i.html?_nkw=' + enc(q) + '&_sacat=1513&LH_ItemCondition=3000' },
];
export const COSTCO_EDGE = 'https://www.costco.com/s?keyword=callaway%20edge';

export interface Pick { slot: string; model: string; price: number; forgiveness: number; q: string; cond: 'Used' | 'New' | 'Box set'; note?: string; }
type Opt = Omit<Pick, 'slot'>;
const U = (model: string, price: number, forgiveness: number, note?: string): Opt => ({ model, price, forgiveness, q: model, cond: 'Used', note });
const N = (model: string, price: number, forgiveness: number, note?: string): Opt => ({ model, price, forgiveness, q: model, cond: 'New', note });

// Typical street prices (USD, good-to-very-good condition) used to build recommendations.
export const USED: Record<string, Opt[]> = {
  driver: [U('TaylorMade M4 Driver', 85, 4), U('Ping G400 Max Driver', 125, 5), U('Callaway Mavrik Max Driver', 140, 5), U('Ping G410 Plus Driver', 150, 5), U('Cobra LTDx Max Driver', 165, 5), U('TaylorMade SIM2 Max Driver', 170, 5), U('Callaway Rogue ST Max Driver', 200, 5), U('Ping G425 Max Driver', 230, 5)],
  wood: [U('Cobra F-Max Hybrid', 45, 5), U('TaylorMade M4 Rescue Hybrid', 60, 4), U('Ping G410 Hybrid', 95, 5), U('Callaway Rogue ST Max Hybrid', 120, 5), U('Ping G425 Hybrid', 135, 5)],
  irons: [U('Cobra F-Max Irons 6-PW', 170, 5), U('TaylorMade M4 Irons 6-PW', 220, 5), U('Callaway Mavrik Max Irons 6-PW', 280, 5), U('Ping G410 Irons 6-PW', 320, 5), U('Cobra Aerojet Max Irons 6-PW', 360, 5), U('Ping G425 Irons 6-PW', 420, 5)],
  wedges: [U('Cleveland CBX 56° Wedge', 45, 4), U('Cleveland Smart Sole 56° Wedge', 55, 5), U('Callaway Mack Daddy CB 56° Wedge', 70, 4)],
  putter: [U('Odyssey White Hot Mallet Putter', 55, 4), U('Odyssey Stroke Lab #7 Putter', 90, 5), U('TaylorMade Spider Tour Putter', 140, 5)],
  bag: [U('Used stand bag (Sun Mountain / Titleist)', 45, 3), N('Sun Mountain 2.5+ Stand Bag', 170, 3)],
};
export const BOX_SETS: Opt[] = [
  { model: 'Strata Ultimate Complete Set (16-pc)', price: 299, forgiveness: 4, q: 'Strata Ultimate complete golf set', cond: 'Box set', note: 'Only under $300. Fine for year one, outgrow fast.' },
  { model: 'Wilson Profile SGI Complete Set', price: 449, forgiveness: 4, q: 'Wilson Profile SGI complete set', cond: 'Box set', note: 'Hybrids replace long irons. Great value.' },
  { model: 'Tour Edge Bazooka / Hot Launch Box Set', price: 499, forgiveness: 5, q: 'Tour Edge Hot Launch complete set', cond: 'Box set', note: 'Very forgiving, lifetime warranty.' },
  { model: 'Callaway Edge 10-pc Set (Costco)', price: 549, forgiveness: 5, q: 'Callaway Edge golf set', cond: 'Box set', note: 'The benchmark beginner set. Watch Costco for $100 off.' },
  { model: 'Cobra Fly-XL Complete Set', price: 799, forgiveness: 5, q: 'Cobra Fly-XL complete set', cond: 'Box set', note: 'Tour-brand quality, adjustable driver.' },
  { model: 'TaylorMade RBZ SpeedLite 13-pc Set', price: 899, forgiveness: 5, q: 'TaylorMade RBZ SpeedLite complete set', cond: 'Box set', note: 'Lightweight, easy launch.' },
];
export const NEW_PIECES: Record<string, Opt[]> = {
  irons: [N('Maltby STi2 Irons 6-PW (GolfWorks)', 330, 5, 'Custom-fit budget king')],
  wedges: [N('Cleveland Smart Sole Full-Face 56°', 129, 5)],
  putter: [N('Odyssey White Hot OG Putter', 199, 4)],
};

export const SLOT_LABELS: Record<string, string> = { driver: 'Driver', wood: 'Hybrid / 5-Wood', irons: 'Irons', wedges: 'Sand Wedge', putter: 'Putter', bag: 'Bag' };

export const TIERS = [
  { id: 'kings', name: 'Forgiveness Kings', sub: 'The used sweet spot: 2–6 years old, 40–60% off', color: '#22A06B', brands: [
    { brand: 'Ping', models: ['G400', 'G410', 'G425'], why: 'Most forgiving irons ever made. Hold resale value.' },
    { brand: 'Callaway', models: ['Rogue ST Max', 'Mavrik Max', 'Edge'], why: 'Huge supply = great used prices.' },
    { brand: 'TaylorMade', models: ['SIM2 Max', 'M4', 'Stealth HD'], why: 'Draw-biased “HD/D” versions fight slices.' },
    { brand: 'Cobra', models: ['LTDx Max', 'Aerojet Max', 'F-Max'], why: 'Best value of the big brands.' },
  ] },
  { id: 'value', name: 'Best Value / Starter Sets', sub: 'New, in a box, one purchase', color: '#E3A83B', brands: [
    { brand: 'Callaway', models: ['Edge (Costco)'], why: 'Benchmark set, often on sale.' },
    { brand: 'Maltby', models: ['STi2'], why: 'Custom-fit forgiving irons at budget prices.' },
    { brand: 'Wilson', models: ['Launch Pad', 'Profile SGI'], why: 'Wide soles, super easy launch.' },
    { brand: 'Tour Edge', models: ['Hot Launch'], why: 'Lifetime warranty, very forgiving.' },
    { brand: 'Strata', models: ['Ultimate'], why: 'Only if your budget is under $300.' },
  ] },
  { id: 'red', name: 'Red Flags: Don’t Buy', sub: 'Common beginner traps', color: '#E5534B', brands: [
    { brand: 'Blades / Muscle-backs', models: ['MB', 'Forged blades'], why: 'Tiny sweet spot. Mishits lose 20–30 yards.' },
    { brand: 'X-Stiff shafts', models: ['X', 'Tour X'], why: 'Built for 115+ mph. You’ll hit it low and right.' },
    { brand: '20-year-old drivers', models: ['300cc', 'Steel heads'], why: 'Half the forgiveness of a 460cc head.' },
    { brand: 'No-name Amazon sets', models: ['Unbranded'], why: 'Poor shafts, inconsistent lofts, zero resale.' },
  ] },
];

// Used fair-price tool
export const PRICE_BASE: Record<string, { label: string; recent: number; mid: number; old: number }> = {
  driver: { label: 'Driver', recent: 260, mid: 150, old: 80 },
  wood: { label: 'Fairway wood / Hybrid', recent: 150, mid: 95, old: 50 },
  irons: { label: 'Iron set (6-PW / 5-PW)', recent: 520, mid: 330, old: 170 },
  wedge: { label: 'Wedge', recent: 95, mid: 60, old: 35 },
  putter: { label: 'Putter', recent: 170, mid: 100, old: 55 },
};
export const CONDITIONS = [
  { id: 'mint', label: 'Mint / Like new', mult: 1.18 }, { id: 'vg', label: 'Very good', mult: 1.0 }, { id: 'good', label: 'Good (light wear)', mult: 0.86 }, { id: 'fair', label: 'Fair (heavy wear)', mult: 0.68 },
];
export const INSPECT = [
  { id: 'crown', name: 'Crown & face dents', tip: 'Tilt under light. Sky marks on the crown are cosmetic; face dents or cracks = walk away.' },
  { id: 'grooves', name: 'Groove wear', tip: 'Run a fingernail across the 7-iron and wedge grooves. Should catch, not slide.' },
  { id: 'shaft', name: 'Shaft flex & label', tip: 'Read the flex letter (R / S). Check for rust pits or bends by sighting down it.' },
  { id: 'grip', name: 'Grip tackiness', tip: 'Shiny or cracked grips cost ~$10 each to replace. Subtract it from the price.' },
  { id: 'serial', name: 'Serial & authenticity', tip: 'Real clubs have a laser-etched serial on the hosel. Fonts and paint should be crisp.' },
  { id: 'ferrule', name: 'Ferrule & hosel', tip: 'The plastic ring at the hosel should be tight, not spinning or lifted (a sign of re-gluing).' },
];
export const TIMING = [
  'New models launch Jan–Feb: last year’s gear drops 20–40% the same week.',
  'Trade-in floods: March–April and after Black Friday.',
  'Late fall (Oct–Nov) is the best time for used deals in northern states.',
  'Sort “ending soonest” and use Best Offer at 15% under asking.',
];
