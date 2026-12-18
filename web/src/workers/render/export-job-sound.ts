// V6.7 (v6.7implementation D-759, P344): the render worker's stereo export
// entries. They write what `exportClip` writes, with the program's right
// channel in the second plane: `prog48` is the left. The page calls them only
// with a stereo program (`start-export.ts`); every other export goes through
// `exportClip` and `exportClip720`, unchanged.

import type { JobContext } from "../rpc-worker";
import { exportClip, type WorkerState } from "./export-job";

/** What `exportClip` takes, with the right channel required. */
export type StereoExport = Parameters<typeof exportClip>[0] & { right: Float32Array };

/** `exportClip` at the worker's profile, the right channel in the second plane. */
export function exportClipSound(p: StereoExport, ctx: JobContext, w: WorkerState): ReturnType<typeof exportClip> {
  return exportClip(p, ctx, w);
}

/** `exportClip720`'s stereo twin: the same, at the profile of "Faster: 720p" (`w` is the 720p worker state). */
export function exportClipSound720(p: StereoExport, ctx: JobContext, w720: WorkerState): ReturnType<typeof exportClip> {
  return exportClip(p, ctx, w720);
}
