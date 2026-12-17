/**
 * Central site configuration. Edit this file to wire up the newsletter and affiliate links.
 * See README.md > "Plugging in beehiiv" and "Affiliate links".
 */
export const SITE = {
  name: "Beginner's Tee",
  shortName: 'Beginners Tee',
  tagline: 'The operating system for your first year of golf',
  description:
    "A calm, step-by-step path from your first grip to your first 9 holes, with free tools that plan your practice, fix your miss, calm first-tee nerves and build a budget bag.",
  url: 'https://beginnerstee.com',
  locale: 'en_US',
  newsletterName: "The Beginner's Tee Weekly",
  newsletterDay: 'Sunday morning',
  twitter: '',
};

/**
 * beehiiv. Paste values here or set PUBLIC_BEEHIIV_EMBED_URL / PUBLIC_BEEHIIV_PUBLICATION_URL
 * as environment variables in Cloudflare Pages.
 *  - embedUrl: the iframe src from beehiiv > Grow > Subscribe Forms > (form) > Get embed code.
 *    Looks like https://embeds.beehiiv.com/xxxxxxxx-xxxx-....
 *  - publicationUrl: your public beehiiv site, e.g. https://beginnerstee.beehiiv.com.
 *    Used as a no-JS fallback (POSTs to /subscribe) and for the archive link.
 */
export const BEEHIIV = {
  embedUrl: (import.meta.env.PUBLIC_BEEHIIV_EMBED_URL as string | undefined) || '',
  publicationUrl: (import.meta.env.PUBLIC_BEEHIIV_PUBLICATION_URL as string | undefined) || '',
};

export const NAV = [
  { href: '/path/', label: 'The Path' },
  { href: '/practice-plan/', label: 'Practice Plan' },
  { href: '/fix-my-miss/', label: 'Fix My Miss' },
  { href: '/first-round/', label: 'First Round' },
  { href: '/starter-bag/', label: 'Starter Bag' },
  { href: '/guides/', label: 'Guides' },
  { href: '/drills/', label: 'Drills' },
];

export const TOOLS = [
  { href: '/path/', title: 'Zero-to-First-Round Path', blurb: 'Eight ordered steps from grip to your first 9 holes. Your progress saves on this device.', icon: '01', tag: 'Start here' },
  { href: '/practice-plan/', title: 'No-Handicap Practice Plan', blurb: 'Tell us your time, where you can practice and what goes wrong. Get a 4-week drill plan.', icon: '02', tag: 'Free tool' },
  { href: '/fix-my-miss/', title: 'Fix My Miss', blurb: 'Slice, top, chunk, shank, 3-putt or bunker panic: the cause, one drill, one 3-minute reset.', icon: '03', tag: 'Triage' },
  { href: '/first-round/', title: 'First Round Survival Mode', blurb: 'Booking, strangers on the 1st tee, pace of play and exactly what to say.', icon: '04', tag: 'Nerves' },
  { href: '/starter-bag/', title: 'Budget Starter Bag', blurb: 'Set a budget from $150 to $800 and get the minimal set you actually need.', icon: '05', tag: 'Gear' },
];
