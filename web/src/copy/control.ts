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
