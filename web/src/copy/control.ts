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
  /** P448 (D-936): the choice of one summary short, offered only while `ASK_SUMMARY` is true (it is, since P451). */
  summary: { name: "One summary short", detail: "The whole video in one short, 45 to 90 seconds." },
  /**
   * P451 (the founder at CP 1, Q2: TE-70's length line failed, and the control ships with this line): under way
   * 2's controls and in the "Ask for more" form, where a topic and a length are chosen.
   */
  mayMiss: "The AI may miss places.",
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
  /** The rules' batch gave nothing new (P444). */
  have: "You already have these moments.",
  buttons: { askMore: "Ask for more shorts", pick: "Pick a short yourself", rules: "Best moments without AI" },
} as const;

/**
 * P444 (plan §12: the "Ask for more" card; "While something else runs"; "The file again"; "A later batch
 * failed"; "In place of 'no longer needed'"; D-929, D-938): a later batch of shorts on a ready list.
 */
export const moreCard = {
  title: "What else do you want from this video?",
  lineExample: "a 90-second short about pricing",
  /** Why a later batch cannot start now: one line under the buttons. */
  blocked: {
    open: "Close the short you have open first.",
    exporting: "Wait until the export is done.",
    making: "New shorts are being made.",
    clip: "A clip is being worked on.",
  },
  /** The queue ends the short in hand before the batch calls a worker. */
  waits: "Waiting for the short that is being made.",
  fileAgain: "To cut new shorts, Offcut needs the original video again.",
  chooseVideo: "Choose the video",
  differentFile: "That is a different file. Choose the same video.",
  failed: {
    copy: "The new shorts could not be cut from the video.",
    no_room: "There is not enough room on this device.",
    file: "The video could not be read.",
  },
  tryAgain: "Try again",
  /** V6.10 (P557, D-1108): over the form after a reload in the middle of a request; the second only while requests are counted. */
  cut: "The page was reloaded while new shorts were being chosen. Press Make shorts to go on.",
  cutOnce: "The same request is not counted twice.",
  /** DC-64: in place of "Your original video file is no longer needed." */
  keepFile: "Keep the original video if you want more shorts later.",
} as const;

/**
 * P442 (plan §12: Counter; "The gate, with the meter on"; "The limit"; "The money stop"; "The AI cannot be
 * asked"; D-935, AB-17, AB-20): the month's meter in words. Shown only with the meter on and its numbers read.
 */
export const meterCopy = {
  counter: (left: number, limit: number): string => `${String(left)} of ${String(limit)} requests left this month`,
  /** The second line of the account page: stylings beyond the shorts the requests brought. */
  styling: (left: number, limit: number): string => `${String(left)} of ${String(limit)} AI stylings left this month`,
  /** Beside "Make shorts", only with a request left. */
  uses: "This uses 1 of your requests.",
  /** Under the card's topic, before the click (AB-9). */
  topicUsed: "If the video never talks about it, the request is still used.",
  /** P451: with the summary chosen. A summary the AI makes too long or too short is left out, and the request counts. */
  summaryUsed: "If the AI cannot make one that fits, the request is still used.",
  /** At the gate, in place of the month's long video. */
  gate: (free: number, creator: number): string => `Free: ${String(free)} requests for shorts a month. Creator: ${String(creator)}.`,
  limit: (requests: number): string =>
    `You have used this month's ${String(requests)} requests. They come back on the 1st. You can still pick shorts yourself, or get the best moments without AI.`,
  /** The money stop (D-951): not that the requests are used. */
  stopped: "The AI is paused for this account until the 1st. You can still pick shorts yourself, edit and export.",
  /** After a request that failed, only when the count was read and did not move (D-930). */
  nothingUsed: "Nothing was used.",
} as const;

/** The plan's two numbers in the gate's sentence (D-914); the counter itself shows the server's. */
export const METER_REQUESTS = { free: 3, creator: 100 } as const;

/**
 * P441 (plan §12 "What leaves the device", §15.4; DC-70): the rows the settings page's list and the Privacy
 * Policy gain with the control. Drafts: the founder approves the words at CP 1, before the flag goes on.
 */
export const controlLegal = {
  heading: "Asking for specific shorts",
  updated: "Last updated 27 December 2026.",
  rows: [
    {
      data: 'What you type in "About" or in your own words',
      leaves: 'With the transcript, to our server and to DeepSeek, in China, when you press "Make shorts". Not stored, not logged.',
    },
    { data: 'What you choose or type on the card, before you press "Make shorts"', leaves: "Stays in this browser." },
    { data: "How much AI you used this month, as numbers", leaves: "Kept with your account; the counts are in your export; deleted with the account." },
    // V6.10 (P556, D-1107): what `review_action` and `export_done` do count.
    {
      data: "A search in the transcript; a short you pick by hand; its styling by the rules",
      leaves: "Never. Once the short is in your list, editing and exporting it are counted like any other short.",
    },
  ],
} as const;

/** P446 (plan §12 "The picker"): a short picked by hand in the transcript. Nothing of it leaves the device. */
export const pickerCopy = {
  title: "Pick a short yourself",
  help: "Click a sentence to open it, then click the first word. Do the same for the last word.",
  search: "Find a word or a phrase",
  places: (count: number): string => (count === 1 ? "1 place" : `${String(count)} places`),
  /** The search stops at its limit; the count then says that these are the first. */
  firstPlaces: (count: number): string => `The first ${String(count)} places`,
  transcript: "The transcript",
  from: "From",
  to: "To",
  timeExample: "0:00",
  seconds: (seconds: number): string => `${String(seconds)} s`,
  refused: {
    too_short: "A short is at least 15 seconds.",
    too_long: "A short is at most 90 seconds.",
    too_few_words: "Pick at least 5 words.",
    outside: "That place is outside the video.",
  },
  titleBox: "Title (optional)",
  /** P447: the door would put the short's first words in place of such a title; the picker says so before. */
  titleNumber: "A title can't hold a number you didn't say.",
  make: "Make this short",
  /** P447 (D-932): the `why` line of a short picked by hand. */
  onCard: "Picked by you",
  /** P447 (D-932, AB-10): the editor's button on a picked short whose plan is still the rules'. */
  improve: "Improve with AI",
  improveHint: "Adds emoji, zooms and a hook.",
  /** Said only while the meter is on. */
  improveUses: "Uses 1 AI styling.",
} as const;

/** V6.11 (P566, D-1167, DC-91): said once while a very poor recording starts; nobody is stopped. */
export const poorRecording = "This video is low quality, so your short will look soft too. A better recording gives a better short.";
