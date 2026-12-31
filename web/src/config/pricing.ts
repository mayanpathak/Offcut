// The prices the site shows (PS §11). The merchant holds the amounts it
// charges; these are for display, and the server holds none.

export const PRICES_USD = {
  free: 0,
  creatorMonthly: 15,
  creatorAnnual: 144,
} as const;

/**
 * What a month's plan holds beside exports, for the price cards (P611; PS §11): requests to the AI for shorts, and
 * hours of video transcribed. The server's `plan/meter.rs` enforces them; `landing.test.ts` holds the two together.
 */
export const PLAN_LIMITS = {
  free: { requests: 3, hours: 5 },
  creator: { requests: 100, hours: 50 },
} as const;
