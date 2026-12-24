// V6.9 (v6.9implementation §12): the words of the control over which shorts a long video gives. Loaded only with
// `shorts_control` on: no file a flag-off page loads imports this one (plan §15.1, point 1). The drafts are the
// plan's; the founder approves them at CP 1.

const shorts = (count: number): string => (count === 1 ? "1 short" : `${String(count)} shorts`);

export const wishCard = {
  title: "What do you want from this video?",
  ways: {
    best: {
      name: "Best moments",
      detail: (count: number) => `${shorts(count)}, chosen for you`,
      /** Shown while the card is untouched: after a click or a key, nothing starts by itself. */
      auto: "Starts by itself when the transcript is ready.",
    },
    tell: { name: "Tell us what you want" },
    pick: { name: "I will pick them myself", detail: "No AI. You choose from the transcript." },
  },
  from: "From",
  to: "To",
  count: "How many",
  length: "How long",
  lengths: { any: "Any", under_30: "Under 30 s", from_30_to_60: "30 to 60 s", from_60_to_90: "60 to 90 s", about: "Exact" },
  /** The box beside "Exact". */
  exactSeconds: "Seconds",
  topic: "About (optional)",
  line: "Or say it in your own words",
  lineExample: "5 shorts about pricing, under 30 seconds, from the first half",
  /** What the line was read as: one label a kind, each with a small ✕. */
  labels: {
    heading: "Understood",
    count: shorts,
    capped: (count: number) => `${shorts(count)}, the most in one request`,
    about: (seconds: number) => `About ${String(seconds)} s`,
    under: (seconds: number) => `Under ${String(seconds)} s`,
    part: (from: string, to: string) => `${from} to ${to}`,
    summary: "Summary",
    remove: (label: string) => `Remove: ${label}`,
    cross: "✕",
  },
  partTooShort: "Choose a longer part: it must be at least as long as one short.",
  /** P440 (§12, "Way 2 cannot work"): one line under way 2, which is then not offered. */
  cannotAsk: {
    off: "The AI is switched off in Settings. Turn it on to ask for specific shorts.",
    signed_out: "Sign in to ask for specific shorts.",
    offline: "You are offline.",
  },
  /** On the waiting screen: the transcript is there and nothing starts by itself. */
  waiting: "The transcript is ready. Tell us what you want, or press Make shorts.",
  make: "Make shorts",
  pick: "Go to the transcript",
  pickHint: "No request is used.",
} as const;

const places = (count: number): string => (count === 1 ? "1 place" : `${String(count)} places`);
const here = (count: number): string => (count === 1 ? "here is 1" : `here are ${String(count)}`);

/**
 * P441 (plan §12, "The list of shorts"): what the list says after a request, and its buttons. The note's lines
 * come from `noteLines` as keys with numbers; these are their words. `used` follows a "none" line only while the
 * meter is on (P442), as "Nothing was used." does after a request that failed.
 */
export const listNote = {
  /** The name of the note for a screen reader. */
  heading: "About this list",
  fewer: (asked: number, got: number, topic: string | null): string =>
    topic === null
      ? `You asked for ${String(asked)}. ${got === 1 ? "Here is 1" : `Here are ${String(got)}`}.`
      : `You asked for ${String(asked)}. The video talks about "${topic}" in ${places(got)}, so ${here(got)}.`,
  none: (topic: string | null): string => (topic === null ? "Nothing in this video fits what you asked." : `This video does not talk about "${topic}".`),
  used: "This request was used.",
  picking: "No shorts yet. Pick one from the transcript, or ask for some.",
  leftLength: (count: number): string =>
    count === 1
      ? "1 was left out: it could not be cut to that length without stopping mid-thought."
      : `${String(count)} were left out: they could not be cut to that length without stopping mid-thought.`,
  leftHave: (count: number): string => (count === 1 ? "1 was left out: you already have that moment." : `${String(count)} were left out: you already have those moments.`),
  unreachable: "The AI could not be reached.",
  tooLarge: "This video is too long to ask about in one go. Choose a part of it.",
  /** The month's requests, when the page knows the number (P442). */
  limit: (requests: number | null): string =>
    `You have used this month's ${requests === null ? "" : `${String(requests)} `}requests. They come back on the 1st. You can still pick shorts yourself, or get the best moments without AI.`,
  buttons: { askMore: "Ask for more shorts", pick: "Pick a short yourself", rules: "Best moments without AI" },
} as const;

/**
 * P441 (plan §12 "What leaves the device", §15.4; DC-70): the rows the settings page's list and the Privacy
 * Policy gain with the control. Drafts: the founder approves the words at CP 1, before the flag goes on.
 */
export const controlLegal = {
  heading: "Asking for specific shorts",
  updated: "Last updated 24 December 2026.",
  rows: [
    {
      data: 'What you type in "About" or in your own words',
      leaves: 'With the transcript, to our server and to DeepSeek, when you press "Make shorts". Not stored, not logged.',
    },
    { data: 'What you choose or type on the card, before you press "Make shorts"', leaves: "Stays in this browser." },
    { data: "How much AI you used this month, as numbers", leaves: "Kept with your account; the counts are in your export; deleted with the account." },
    { data: "A search in the transcript; a short you pick by hand; its styling by the rules", leaves: "Never." },
  ],
} as const;
