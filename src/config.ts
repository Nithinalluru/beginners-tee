/**
 * Capital One outside-work constraint (spec NN-8): no affiliate tags, ads, paid tiers, email capture,
 * custom domain or App Store wrapper. Placeholder monetization slots stay hidden while this is false.
 * Flipping it is the user's decision after outside-work approval.
 */
export const MONETIZATION_ENABLED = false as const;
