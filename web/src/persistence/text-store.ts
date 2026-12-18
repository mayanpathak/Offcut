// V6.7 part T (P361, F3; the founder's B6-Q5: "crop above it"): a clip's cut above the subtitles burnt
// into its source, `clips/<clipId>/text.json`, beside its path (`frame-store.ts`), so whatever removes the
// clip removes it. One number: the share of the source's height the picture is shown down to. Written
// here after the look's vision pass (`frame-clip.ts`); read, and checked, by the render worker at every
// scene it sets (`workers/render/text-top.ts`, the same shape: `{ v: 1, top }`).

import type { ClipId } from "../gen/domain";
import * as opfs from "./opfs";

/** The version of the file's shape (`workers/render/text-top.ts` reads this one only). */
export const TEXT_FILE_VERSION = 1;

/** The cut a vision pass's answer carries (`sample-frames.ts` `FrameClipText`), when it has one. */
export function topOf(framed: object): number | undefined {
  return "textTop" in framed && typeof framed.textTop === "number" ? framed.textTop : undefined;
}

/** The file's text for the cut `top`. */
export function textOf(top: number): string {
  return JSON.stringify({ v: TEXT_FILE_VERSION, top });
}

/**
 * The clip's cut after a pass: written when the pass found one, removed when it found none (a pass read
 * again sees more of the clip). Only beside the clip's other files: a clip removed while its pass ran is
 * not made again. `false` when nothing could be written or removed: the clip is then shown as the file
 * that stays says, or whole; the cut is a refinement of the picture, never a failure of the clip.
 */
export async function writeTop(clipId: ClipId, top: number | undefined): Promise<boolean> {
  try {
    const path = opfs.paths.clipText(clipId);
    if (top === undefined) {
      await opfs.remove(path);
      return true;
    }
    return await opfs.writeBeside(path, textOf(top));
  } catch {
    return false;
  }
}
