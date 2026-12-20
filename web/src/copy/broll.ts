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
  },
  box: {
    title: "Your clips and pictures",
    hint: "Optional. Name them, and Offcut shows them when you talk about them.",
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
