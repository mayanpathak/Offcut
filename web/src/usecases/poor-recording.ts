// V6.11 (v6.11implementation D-1167, DC-91, AC-37): whether a recording is so poor that its short will look soft too.
// Bits alone say nothing: 12 of the 14 long recordings of the test set, good videos of 1080 lines, lie under
// `POOR_BITS_PER_PIXEL`. So the picture's size decides first. Nobody is stopped; one quiet line is all that comes of it.

import type { ClipId, ClipInfo } from "../gen/domain";
import * as clipsRepo from "../persistence/clips-repo";
import { useClipStore } from "../state/clip-store";

/** A picture whose short side is under this is poor whatever its bits (the 640 x 360 found live). */
export const POOR_SHORT_SIDE = 480;
/** Under this short side the bits decide; from here on a recording is never poor. */
export const SMALL_SHORT_SIDE = 720;
/** Bits of the file, sound included, for each pixel of each frame. */
export const POOR_BITS_PER_PIXEL = 0.045;
/** The rate counted for a recording whose frames a second are not known (a dropped clip's facts have none). */
const UNKNOWN_FPS = 30;

/** Pure. `width` and `height` as shown, in either order; an unknown size or no length says nothing: not poor. */
export function isPoor(video: { width: number; height: number; bytes: number; durationMs: number; fps?: number }): boolean {
  const { width, height, bytes, durationMs } = video;
  const side = Math.min(width, height);
  if (!(side > 0) || !(durationMs > 0) || side >= SMALL_SHORT_SIDE) {
    return false;
  }
  if (side < POOR_SHORT_SIDE) {
    return true;
  }
  const fps = video.fps !== undefined && video.fps > 0 ? video.fps : UNKNOWN_FPS;
  const frames = (durationMs / 1000) * fps;
  return (bytes * 8) / (frames * width * height) < POOR_BITS_PER_PIXEL;
}

/**
 * Whether the dropped clip on the page is poor, from its record's bytes. A short of a long video answers false
 * without a read: its bytes are its parts'. A record that cannot be read says nothing.
 */
export async function poorDrop(clipId: ClipId, info: ClipInfo): Promise<boolean> {
  if (useClipStore.getState().short === true) {
    return false;
  }
  const record = await clipsRepo.get(clipId).catch(() => undefined);
  if (record === undefined || record.short !== undefined) {
    return false;
  }
  return isPoor({ width: info.display_width, height: info.display_height, bytes: record.sourceBytes, durationMs: info.duration });
}
