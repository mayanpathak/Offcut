// V6.8 (v6.8implementation §12): the words of B-roll and of the box of the
// person's own clips, apart from `messages.ts`, which is at its line limit.
// Each part comes with the prompt that shows it.

import type { AssetRefusal } from "../state/broll-store";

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

export const broll = {
  box: {
    refused,
    /** When the browser did not promise to keep them (D-862). */
    notLasting: "Your browser may remove these when the disk is full.",
  },
} as const;
