// The landing page's words and its prices' (designimplementation D-321).
// `messages.ts` imports both, as `messages.landing` and `messages.pricing`, so
// every caller and test reads them as before. The rules at the top of
// `messages.ts` hold here too (INV-15): no number is typed into a sentence; a
// count or a price comes from `LIMITS`, `PRICES_USD` or a named constant.
//
// Every claim is true on the day it ships (rule 2.4): what works today is
// said plainly, and what is not live carries "Coming soon", with no date. The
// brand's lines follow its flag, so they change with the switch (V6.10, D-1146),
// and so do those of the new background and of the title behind the head
// (V6.11, DC-93): first "On the way", then under what Offcut does today.

import { FEATURES } from "../config/features";
import { PLAN_LIMITS } from "../config/pricing";
import { type LIMITS, SHORTS_LIMITS, SOURCE_LIMITS } from "../gen/domain";

const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const TWO_DIGITS = 10;

// The long path's own limit, of a file and of a video that came by a link.
const LONG_VIDEO_HOURS = SOURCE_LIMITS.MAX_SOURCE_DURATION / MS_PER_SECOND / SECONDS_PER_MINUTE / MINUTES_PER_HOUR;

// V6.11 (DC-93). Each is one card, on the way or live, and a line of the prices once it is live.
const NEW_BACKGROUNDS = { title: "New backgrounds", line: "Put a clean room behind you, made on your computer." };
const TITLE_BEHIND = { title: "Your title behind you", line: "The opening title stands behind your head." };
const CARDS = [
  { card: NEW_BACKGROUNDS, isLive: FEATURES.new_background },
  { card: TITLE_BEHIND, isLive: FEATURES.words_behind },
];
const LIVE = CARDS.filter(({ isLive }) => isLive).map(({ card }) => card);
const COMING = CARDS.filter(({ isLive }) => !isLive).map(({ card }) => card);
/** With nothing left on its way the section does not say that something is. */
const IS_ALL_LIVE = COMING.length === 0 && FEATURES.brand_kit;

/** What Free sees in the preview, after "Every feature above". */
function previewed(): string {
  const seen = [
    ...(FEATURES.brand_kit ? ["your brand"] : []),
    ...(FEATURES.new_background ? ["new backgrounds"] : []),
    ...(FEATURES.words_behind ? ["the title behind you"] : []),
  ];
  const last = seen.pop();
  if (last === undefined) {
    return "Every feature above";
  }
  const list = seen.length === 0 ? last : `${seen.join(", ")} and ${last}`;
  return LIVE.length === 0 ? `Every feature above, ${list} in the preview` : `Every feature above; ${list} as a preview`;
}

/** A plan's monthly limits on its price card, for whoever buys it (P611; PS §11): with the meter's flag, as the limits are. */
function monthly({ requests, hours }: { requests: number; hours: number }): string[] {
  return FEATURES.shorts_control
    ? [
        `${String(requests)} AI requests a month, each for up to ${String(SHORTS_LIMITS.MAX_SHORTS_PER_SOURCE)} shorts`,
        `${String(hours)} hours of video transcribed a month`,
      ]
    : [];
}

/** "00:07": a section's place on the page, written as a short's timecode (D-317). */
function timecode(seconds: number): string {
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const rest = seconds % SECONDS_PER_MINUTE;
  const pad = (n: number) => `${n < TWO_DIGITS ? "0" : ""}${String(n)}`;
  return `${pad(minutes)}:${pad(rest)}`;
}

/** A section's eyebrow: its timecode and its label. */
function eyebrow(seconds: number, label: string): { time: string; label: string } {
  return { time: timecode(seconds), label };
}

export const landingCopy = {
  // --- Kept from V1-V6, word for word (the tests read them) ---------------------
  hero: "Say it once. Post it finished.",
  subhead:
    "Drop in a raw talking-head clip. Offcut cleans your voice, writes word-by-word captions and animates the numbers and lists you say, then exports a vertical short ready to post.",
  supportedBrowsers: "Works in Chrome or Edge on Windows and Mac.",
  privacyLine: "Your video stays on your computer.",
  whatLeavesLink: "What leaves your device",
  // The unsupported page's caption under the hero clip (D-324).
  demoCaption: "What Offcut makes: a raw take in, a finished short out.",
  // The update list (D-328): the same form and wire as the old waitlist.
  updatesHeading: "Hear when the next features open.",

  // --- The page (designimplementation §6) ---------------------------------------
  /** The word of `hero` the caption pill rests on (M1). */
  heroRestsOn: "finished.",
  wordmark: "Offcut",
  homeLink: "Offcut, back to the top",
  nav: {
    label: "Sections",
    features: "Features",
    how: "How it works",
    pricing: "Pricing",
    soon: IS_ALL_LIVE ? "What else" : "Coming soon",
    /** V6.5 (D-645; the founder's F-10): the top bar's way to the long page, and its hint. */
    long: "Long → Shorts",
    longHint: "Make shorts from a long video",
  },
  // The founder at CP 4 (P211a, 2026-11-13): "Start creating", was "Start free".
  cta: { startFree: "Start creating", howItWorks: "See how it works" },
  /** V6.2 (P206a, D-501): the top bar's way to the account page. Drafts for the founder. */
  account: { signIn: "Sign in", open: "Account" },
  eyebrows: {
    hero: eyebrow(0, "Raw take in"),
    beforeAfter: eyebrow(4, "Before → after"),
    features: eyebrow(7, "What it does"),
    how: eyebrow(21, "How it works"),
    try: eyebrow(30, "Your clip"),
    privacy: eyebrow(38, "On your computer"),
    pricing: eyebrow(44, "Pricing"),
    soon: eyebrow(50, IS_ALL_LIVE ? "What else" : "Coming soon"),
    updates: eyebrow(56, "Stay close"),
    final: eyebrow(60, "Your turn"),
  },
  heroChips: ["Voice cleaned", "Captions, word by word", "Numbers counted up"],
  marquee: [
    "Word-by-word captions",
    "Voice cleanup",
    "Big numbers",
    "Lists",
    "Before → after",
    "Emphasis",
    "9:16 framing",
    "1080p export",
    "Runs in your browser",
  ],
  beforeAfter: {
    heading: "Raw take in. Finished short out.",
    lead: "The same take, only better to watch.",
    steps: ["Transcribed in seconds", "Voice cleaned", "Captions and visuals added"],
  },
  features: {
    heading: "Everything a talking-head short needs. Nothing it doesn't.",
    lead: "Every card below works today.",
    cards: {
      captions: {
        title: "Captions that follow your voice",
        body: "Word by word, timed to your speech, written in seconds in the cloud or on your computer if you prefer. Eleven styles, Clean, Bold and Mono among them. Numbers can take the accent colour.",
        chips: ["Clean", "Bold", "Mono"],
      },
      visuals: {
        title: "Visuals for what you say",
        body: "Say a number, a list or a before-and-after, and Offcut animates it. Turn any of them off.",
        chips: ["Big number", "List", "Before → after", "Emphasis"],
      },
      voice: {
        title: "A cleaner voice",
        body: "Noise reduced, levels evened out and loudness set for phones. Pauses can be trimmed, and every cut can be restored.",
        chips: [],
      },
      framing: {
        title: "Vertical, framed your way",
        body: "Portrait clips pass straight through. Landscape clips are cropped to 9:16, and you pick the crop. Captions go top, middle or bottom, or wherever you drag them.",
        chips: [],
      },
      editor: {
        title: "Fix any word in a click",
        body: "Correct a word, change every copy of it at once, or hide it. Live preview with sound, undo and redo, and keyboard shortcuts.",
        chips: [],
      },
      transcription: {
        title: "Transcribed on your computer",
        body: "A speech model runs in your browser. It downloads once, the first time.",
        chips: [],
      },
      export: {
        title: "Ready to post",
        body: "An MP4 in 1080p on Creator, or 720p with a small watermark on Free, rendered on your computer. Then a short summary of what we changed.",
        chips: ["1080p", "720p", "MP4"],
      },
      account: {
        title: "Sign in with a link",
        body: "No password: we email you a link. See your plan, take your data, or delete your account at any time.",
        chips: [],
      },
    },
    // What the small illustrations of the cards show (decoration, hidden from readers).
    editorMock: { line: "Post it", before: "fished.", after: "finished." },
    transcriptMock: ["say", "it", "once"],
    mailChip: "Your sign-in link",
    fileChip: "short.mp4",
  },
  how: {
    heading: "No timeline to learn.",
    lead: "Offcut makes the edit. You check it, then download it.",
    steps: [
      { title: "Drop", body: "Drop a clip, or try the sample." },
      { title: "Review", body: "Fix a word, pick a style, move the captions." },
      { title: "Export", body: "Download an MP4 ready to post." },
    ],
  },
  try: {
    heading: "Try it now.",
    limits: (limits: Pick<typeof LIMITS, "MAX_CLIP_DURATION">) =>
      `Up to ${String(limits.MAX_CLIP_DURATION / MS_PER_SECOND)} seconds, in English, one speaker. MP4 or MOV.`,
  },
  privacy: {
    heading: "Your video is never uploaded.",
    facts: [
      "It is edited, rendered and exported in your browser, on your computer.",
      "No third-party trackers.",
      "Every anonymous event we count is listed.",
    ],
    fullList: "See the full list",
  },
  soon: {
    heading: IS_ALL_LIVE ? "What else Offcut does." : "Where Offcut is going.",
    lead: "Built in the open, one release at a time.",
    chip: "Coming soon",
    /** What is live and has no card of its own above (DC-89). */
    today: {
      title: "Also in Offcut today",
      items: [
        {
          title: "Long videos",
          line: `Shorts from one long video, up to ${String(LONG_VIDEO_HOURS)} hours: a file or a YouTube link.`,
        },
        {
          title: "An edit plan from your words",
          line: "Emphasis, emoji, a title, a post caption and hashtags, planned from your transcript.",
        },
        { title: "Pauses trimmed", line: "Dead air shortened, never your words. Every cut is shown and can be restored." },
        { title: "Framing that follows you", line: "A speaker who moves stays in frame." },
        {
          title: "The finished look",
          line: "Cards for quotes, comparisons, steps and checklists; an opening title, a progress bar and an end card.",
        },
        { title: "Music", line: "Offcut's library or your own track, lowered by itself under your voice, and sound cues." },
        {
          title: "B-roll and layouts",
          line: "Your own pictures and clips, or free stock, placed where you say it, and screen-and-face layouts.",
        },
        ...LIVE,
      ],
    },
    /** With the brand live this is empty, and the page draws no such group: its line is in Creator's list then. */
    next: {
      title: "Next",
      items: FEATURES.brand_kit ? [] : [{ title: "Brand kit", line: "Your logo, colours and font on every short." }],
    },
    later: {
      title: "On the way",
      items: COMING,
    },
    footnote: IS_ALL_LIVE ? "What ships next, and when, may change." : "In development. What ships, and when, may change.",
  },
  final: { line: "Your next short is one take away.", restsOn: "away." },
  footer: { line: "Speech-driven vertical shorts, made in your browser.", legal: "Legal", settingsLink: "Settings" },
  playClip: "Play the clip",
  // One description per clip, for a reader that cannot see it (D-326).
  clipLabels: {
    hero: "A raw talking-head take becomes a vertical short with clean captions.",
    beforeAfter: "A landscape take on the left, the finished vertical short on the right.",
    captionStyles: "The same caption in three styles: Clean, Bold and Mono.",
    visuals: "A spoken number, a list and a before-and-after, each animated on screen.",
    howItWorks: "The Offcut editor: a clip dropped in, a word fixed, an MP4 downloaded.",
    privacy: "The video stays inside the browser.",
  },
};

// The landing page's prices (PS §11). Free has a way in; Creator's button goes
// to the account page, where its two offers are (P611: on sale since the
// founding release, v6implementation D-303).
export const pricingCopy = {
  heading: "Pricing",
  lead: "Start on Free with a free account. Move to Creator any time, and cancel any time.",
  free: {
    name: "Free",
    price: (usd: number) => `$${String(usd)}`,
    features: (limits: Pick<typeof LIMITS, "FREE_EXPORTS_PER_MONTH">) => [
      `${String(limits.FREE_EXPORTS_PER_MONTH)} exports a month`,
      "720p, with a small watermark",
      ...monthly(PLAN_LIMITS.free),
    ],
    everything: previewed(),
  },
  creator: {
    name: "Creator",
    price: (monthlyUsd: number, annualUsd: number) => `$${String(monthlyUsd)}/month or $${String(annualUsd)}/year`,
    features: [
      "Unlimited exports",
      "1080p, no watermark",
      ...monthly(PLAN_LIMITS.creator),
      ...(FEATURES.brand_kit ? ["Your logo, colours and font"] : []),
      ...LIVE.map(({ title }) => title),
    ],
    tag: "For regular posting",
    buy: "Get Creator",
  },
  merchant: "Prices are in US dollars and include tax. Creator renews by itself until you cancel. Dodo Payments, our merchant of record, handles payment and tax, and may show the price in your own currency.",
};
