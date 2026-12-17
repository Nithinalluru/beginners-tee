/**
 * Affiliate links. Leave url empty until a program approves you; empty slots render as dashed
 * "Affiliate slot" placeholders (never as broken links). Add your tracking IDs to the URLs.
 * Programs mentioned in the launch plan: Golf Direct Now (~8%), Vice Golf (~6%), PING (~5%),
 * Bushnell (~3-6%), plus marketplaces such as Amazon Associates, Global Golf, 2nd Swing, eBay.
 * The starter-bag tool reads the same keys (see src/data/bag.ts).
 */
export const AFFILIATES = {
  boxSet: { label: 'Complete beginner box set', url: '' },
  usedIrons: { label: 'Certified used iron sets', url: '' },
  usedDriver: { label: 'Used drivers and fairway woods', url: '' },
  hybrid: { label: 'Beginner hybrids', url: '' },
  putter: { label: 'Mallet putters', url: '' },
  wedge: { label: 'Sand wedges', url: '' },
  bag: { label: 'Lightweight stand bags', url: '' },
  balls: { label: 'Recycled / lake balls', url: '' },
  glove: { label: 'Golf gloves', url: '' },
  shoes: { label: 'Spikeless golf shoes', url: '' },
  puttingMat: { label: 'Putting mats', url: '' },
  practiceNet: { label: 'Practice nets and foam balls', url: '' },
  alignmentSticks: { label: 'Alignment sticks', url: '' },
} as const satisfies Record<string, { label: string; url: string }>;

export type AffiliateKey = keyof typeof AFFILIATES;
