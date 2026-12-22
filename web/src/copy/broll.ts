// V6.8 (v6.8implementation §12): the words of B-roll and of the box of the
// person's own clips, apart from `messages.ts`, which is at its line limit.
// Each part comes with the prompt that shows it.

import type { AssetRefusal } from "../state/broll-store";
import type { BrollRefusal } from "../workers/protocol";

const refused: Record<AssetRefusal, string> = {
  too_long: "Too long: 2 minutes at most.",
  too_large: "Too large: 1 GB at most.",
  too_large_picture: "Too large: 20 MB at most for a picture.",
  too_many_pixels: "This video is larger than 4K. Export it in 4K or smaller first.",
  hdr: "This video is HDR. Export it as SDR first.",
  unreadable: "Offcut can't read this video. MP4 or MOV works.",
  unreadable_picture: "Offcut can't read this picture. JPEG, PNG or WebP works.",
  unknown_kind: "Offcut can't read this file. Add a video (MP4 or MOV) or a picture (JPEG, PNG or WebP).",
  no_room: "Not enough space on this computer.",
  box_full: "That's 50, the most you can keep.",
  box_heavy: "That's 10 GB, the most you can keep.",
  failed: "That did not work. Try again.",
};

const MS = 1_000;
const MINUTE = 60;

/** A clip's length, "0:12". */
function length(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / MS));
  return `${String(Math.floor(seconds / MINUTE))}:${String(seconds % MINUTE).padStart(2, "0")}`;
}

/** Why no B-roll can stand on some words (plan §8), said before a clip is chosen and on a row that is not shown. */
const noRoom: Record<BrollRefusal, string> = {
  too_short: "Too short. Choose more words.",
  too_early: "Too close to the start.",
  over_visual: "There is something else on screen here.",
  at_join: "This is where two moments meet. Choose words on one side.",
  too_many: "There is B-roll here already, or the short has the 12 it can hold.",
  not_played: "These words are cut out of the short.",
};

/** "4 seconds", "1 second", "2.5 seconds". */
function inSeconds(ms: number): string {
  const seconds = Math.round(ms / (MS / 10)) / 10;
  return `${String(seconds)} ${seconds === 1 ? "second" : "seconds"}`;
}

export const broll = {
  noRoom,
  /** A B-roll whose clip is gone, on its row and after an export (§12). */
  missing: (clips: number): string => (clips === 1 ? "1 clip is missing. You are shown instead." : `${String(clips)} clips are missing. You are shown instead.`),
  cannotOpen: (clips: number): string => (clips === 1 ? "1 clip can't be opened right now." : `${String(clips)} clips can't be opened right now.`),
  /** Under a batch on the list of shorts (D-882). */
  missingIn: (shorts: number): string =>
    shorts === 1 ? "In 1 short a clip could not be shown. You are shown instead." : `In ${String(shorts)} shorts a clip could not be shown. You are shown instead.`,
  /** By "Sign out" (D-862). */
  stay: "Your clips stay on this computer.",
  /** The Visuals tab's rows. */
  rows: {
    title: "B-roll",
    shows: (words: string, name: string): string => (words === "" ? name : `“${words}” · ${name}`),
    change: "Change",
    remove: "Remove",
  },
  /** The line in a caption word's menu. */
  here: "Add B-roll here",
  picker: {
    title: (words: string): string => `Show over “${words}”`,
    close: "Close",
    myClips: "My clips",
    start: "Where should it start?",
    startsAt: (ms: number): string => `starts at ${inSeconds(ms)}`,
    fit: "How it is shown",
    cover: "Fill the frame",
    whole: "Show the whole picture",
    add: "Add",
    done: "Done",
    another: "Choose another",
    /** The two tabs' name for a screen reader. */
    tabs: "Where the clip comes from",
    stock: "Stock",
  },
  /** Beside every search's results and on every stock clip (D-865). */
  fromPixabay: "From Pixabay",
  /** The "Stock" tab (§10). */
  stock: {
    label: "Search free stock video",
    search: "Search",
    where:
      "Your search goes through our server to Pixabay. The clip comes from Pixabay to this computer, so Pixabay sees your internet address, as any website does.",
    searching: "Searching",
    /** A result, for a screen reader: Pixabay gives no title. */
    result: (nth: number, ms: number): string => `Video ${String(nth)}, ${length(ms)}`,
    getting: "Getting the clip",
    percent: (share: number): string => `${String(share)}%`,
    cancel: "Cancel",
    unavailable: "The search got no answer. Press Search again. Your own clips work.",
    nothing: "Nothing found. Try simpler words.",
    failed: {
      cut_off: "The clip did not come through. Choose it again.",
      too_large: "This clip is too large. Choose another one.",
    },
    /** QT4 (round 1, Q9): the clip itself is at fault, and another one helps. */
    unusable: "This clip can't be used here. Choose another one.",
  },
  /** P407 (D-880): one of the AI's suggestions, below the rows, with `stock_broll`. */
  ideas: {
    title: "Suggested B-roll",
    ask: (words: string): string => `Show something over “${words}”?`,
    find: "Find a clip on Pixabay",
  },
  /** The settings page's list of what leaves (§12); the first only while the AI's part is on (`ASK_BROLL`, P412, CP 1 Q4b), the second only with `stock_broll`. */
  leaves: {
    names: { data: "Names of your clips", leaves: "With your transcript, to plan a short, while the AI plan is on. The clips never leave." },
    searches: {
      data: "Stock searches",
      leaves: "The search words, to our server and Pixabay, when you search. They may start as words from your video. Not stored.",
      /** While the AI's part is on: its suggestions search too. */
      leavesAsk: "The search words, to our server and Pixabay, when you search or click a suggestion. They may start as words from your video. Not stored.",
    },
  },
  /** The Terms' line and the Privacy Policy's section (DC-60, Y-5): approved at CP 1 (Q8). Without `stock_broll` the section has the Terms' heading. */
  legal: {
    updated: "Last updated 21 December 2026.",
    terms: { heading: "Your clips and pictures", body: ["You must have the right to use the clips and pictures you add."] },
    privacy: {
      heading: "Your clips and stock video",
      body: ["The videos and pictures you add stay in this browser. We never receive them or their file names."],
      /** P412 (CP 1 Q8): ends the first paragraph only while the AI's part is on (`ASK_BROLL`). */
      names: "The names you give them are sent with your transcript, through our server, to DeepSeek, in China, when the AI plan is on, so that it can choose one that fits.",
    },
    /** The section's second paragraph, only with `stock_broll`. */
    searches:
      "When you search for stock video, the search words go through our server to Pixabay. We do not store them. Pixabay's pictures and videos come straight from Pixabay to your browser, so Pixabay sees your internet address, as any website does.",
  },
  box: {
    title: "Your clips and pictures",
    /** P412 (CP 1 Q4b): while the AI's part is off a name only helps the person. */
    hint: "Optional. A name helps you find a clip.",
    /** While the AI's part is on (`ASK_BROLL`). */
    hintAsk: "Optional. Name them, and Offcut shows them when you talk about them.",
    add: "Add clips",
    /** While files are taken in. */
    adding: (files: number): string => (files === 1 ? "Adding a file" : `Adding ${String(files)} files`),
    cancel: "Cancel",
    /** An item's name, in the empty field and for a screen reader. */
    label: "What is this?",
    video: "Video",
    picture: "Picture",
    length,
    /** For a screen reader, where the button shows a cross only. */
    deleteItem: (item: string): string => `Delete: ${item}`,
    /** Asked only when a short shows the item (D-861). */
    used: (shorts: number): string =>
      shorts === 1 ? "1 short uses this clip. It will show you instead." : `${String(shorts)} shorts use this clip. They will show you instead.`,
    delete: "Delete",
    keep: "Keep",
    refused,
    /** When the browser did not promise to keep them (D-862). */
    notLasting: "Your browser may remove these when the disk is full.",
  },
} as const;
