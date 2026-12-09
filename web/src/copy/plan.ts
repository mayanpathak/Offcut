// The words of V6.2's AI plan, kept out of messages.ts, which is near its
// line limit (v6.2implementation D-491); messages.ts imports them as it
// imports long.ts. Drafts of the plan's §12: the founder approves the wording
// at checkpoint 3. P184 adds only the five kinds' names, which the visuals
// list's kind names must cover; the rest comes with its screens (P194).
// D-500: wherever §12 says Google's Gemini, DeepSeek. Open item 35: the
// settings line and row say where the words go, and never that they are not
// kept or not used for training (DeepSeek's terms state neither, D-492).

import type { EventKind } from "../gen/domain";
// V6.6b (P292): the wire params, for a row's first label.
import type { ItemParams } from "../gen/domain";

/** V6.2's five kinds, as the visuals list names them (§12's "Kind names in the list"). */
export const planKindNames = {
  emphasis: "Emphasis",
  icon_pop: "Icon",
  punch_in: "Zoom",
  emoji: "Emoji",
  hook_title: "Hook title",
  // V6.6b (v6.6bimplementation §13, D-661): catalog 4's kinds. Drafts: the founder sees them at the review pages.
  list_builder: "List",
  number_moment: "Number",
  quote_card: "Quote",
  versus: "Versus",
  definition_card: "Definition",
  step_tracker: "Steps",
  timeline: "Timeline",
  checklist: "Checklist",
  shape_frame: "Shape frame",
  transition: "Transition",
  end_card: "End card",
  // V6.6b (P321c, D-710): the text moment (K2).
  kinetic_moment: "Text moment",
} as const satisfies Partial<Record<EventKind, string>>;

/**
 * V6.6b (P292): what a row of the visuals list says a kind of catalog 4 shows: its first label (a
 * header, a term, a side, the first point, the call to action). `undefined` for a kind with no
 * label of its own, whose row then shows its words, and for every kind of before V6.6b.
 */
export function planFirstLabel(params: ItemParams): string | undefined {
  switch (params.kind) {
    case "list_builder":
      return params.params.header ?? params.params.items[0]?.label;
    case "number_moment":
      return params.params.label ?? undefined;
    case "versus":
      return params.params.left;
    case "definition_card":
      return params.params.term;
    case "step_tracker":
      return params.params.steps[0]?.label;
    case "timeline":
      return params.params.points[0]?.label;
    case "checklist":
      return params.params.items[0]?.label;
    case "end_card":
      return params.params.cta;
    case "quote_card":
    case "kinetic_moment":
    case "shape_frame":
    case "transition":
    case "number_reveal":
    case "list_reveal":
    case "from_to":
    case "keyword_pop":
    case "detected":
    case "emphasis":
    case "icon_pop":
    case "punch_in":
    case "emoji":
    case "hook_title":
      return undefined;
    default:
      return undefined;
  }
}

/**
 * The processing feed's line for each of the five kinds. Type completeness
 * only: the feed lists the detector's finds, and the detector never makes
 * these kinds (D-446).
 */
export const planFoundLines = {
  emphasis: (display: string) => `Found: ${display}`,
  icon_pop: (display: string) => `Found: ${display}`,
  punch_in: (display: string) => `Found: ${display}`,
  emoji: (display: string) => `Found: ${display}`,
  hook_title: (display: string) => `Found: ${display}`,
  // V6.6b (D-661): type completeness, as above: a model writes these kinds, the detector never.
  list_builder: (display: string) => `Found: ${display}`,
  number_moment: (display: string) => `Found: ${display}`,
  quote_card: (display: string) => `Found: ${display}`,
  versus: (display: string) => `Found: ${display}`,
  definition_card: (display: string) => `Found: ${display}`,
  step_tracker: (display: string) => `Found: ${display}`,
  timeline: (display: string) => `Found: ${display}`,
  checklist: (display: string) => `Found: ${display}`,
  shape_frame: (display: string) => `Found: ${display}`,
  transition: (display: string) => `Found: ${display}`,
  end_card: (display: string) => `Found: ${display}`,
  kinetic_moment: (display: string) => `Found: ${display}`,
} satisfies Partial<Record<EventKind, (display: string) => string>>;

/** The line told once when a clip asked for an AI plan and uses the rules (§8.2). */
const fallback = {
  unavailable: "AI plan unavailable: using the built-in rules",
  quota: "This month's AI plans are used: using the built-in rules",
  signedOut: "Sign in to get an AI-planned edit. Using the built-in rules for now.",
  offline: "You're offline: using the built-in rules",
} as const;

const regenerateFailed = "Couldn't make a new plan. Your edit is unchanged.";

/** Why "Regenerate plan" did not change the plan (§8.3: "a toast says why"). New drafts beside §12's, for CP 3. */
const regenerateWhy = {
  signed_out: "Couldn't make a new plan: sign in first. Your edit is unchanged.",
  quota: "Couldn't make a new plan: this month's AI plans are used. Your edit is unchanged.",
  offline: "Couldn't make a new plan: you're offline. Your edit is unchanged.",
} as const;

/** §12's drafts (P194). `messages.plan`. */
export const planCopy = {
  /** `plan.processing`: the processing card's fifth step while a plan is asked for (V6.3, D-521; was known issue 8). */
  processing: "Planning the edit",
  fallback,
  /** The signed-out fallback toast's action (P206a, D-501): opens the sign-in dialog over the editor. A draft. */
  signIn: "Sign in",
  /** That dialog's title, in place of the export gate's "Sign in to export". A draft. */
  signInTitle: "Sign in for an AI-planned edit",
  /** The fallback line for a reason of the clip's `planFallback`: invalid, timeout and catalog read as unavailable. */
  fallbackLine: (why: string): string =>
    why === "signed_out" ? fallback.signedOut : why === "quota" ? fallback.quota : why === "offline" ? fallback.offline : fallback.unavailable,
  regenerate: "Regenerate plan",
  regenerateFailed,
  regenerateWhy,
  /** The toast of a regeneration that changed nothing, for its reason. */
  regenerateLine: (why: string): string =>
    why === "signed_out" || why === "quota" || why === "offline" ? regenerateWhy[why] : regenerateFailed,
  settings: {
    label: "AI edit plan",
    help: "Sends the words of your transcript and their timings to DeepSeek, in China, to plan the edit. Never your audio or video.",
    /** The row of "What leaves your device", with the flag on (open item 35). */
    row: {
      data: "The words of a clip's transcript and their timings, when \"AI edit plan\" is on (signed in only)",
      leaves:
        "Yes: to our server, which sends them to DeepSeek, in China, to plan the edit, and returns the plan. Our server keeps none of them. Turn \"AI edit plan\" off and nothing is sent",
    },
  },
  extras: {
    title: "Text for your post",
    hook: "Hook",
    caption: "Post caption",
    hashtags: "Hashtags",
    copy: "Copy",
    copied: "Copied",
    /** The Copy button's name for a screen reader: what it copies. */
    copyNamed: (what: string) => `Copy ${what.toLowerCase()}`,
  },
  /** §12's Enhance and Glow drafts, for their screens (P201, P208). */
  enhance: {
    title: "Enhance",
    voice: {
      label: "Voice cleanup",
      help: "Removes noise and evens out your voice. Off: your original sound, at the same loudness.",
    },
    motion: {
      label: "Motion",
      help: "A slow camera move on every shot. Off: the shot stays still; the plan's zooms stay.",
    },
    reset: "Back to recommended",
    /** Settings' line above the button, and the line once it is pressed (P208; drafts beside §12's). */
    resetHint: "Each new clip starts with the Enhance switches as you last set them.",
    resetDone: "Done. Your next clip starts with Voice cleanup and Motion on.",
  },
  glow: "Glow",
  /** The Glow card's line (P201; a draft for checkpoint 3). */
  glowLine: "Bright and soft: white words that glow, the keyword in colour.",
} as const;
