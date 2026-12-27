// V6.11 (P577; §6.5): the facts and the files of a short with a new background, as today's code reads a short's. Pure.
// They stand here because only `workers/` and `gen/` may make a value of a unit type.

import type { ClipInfo, DurMs, Px, SourceMs } from "../../gen/domain";
import { BAKED } from "../bake/look-numbers";
import type { ShortMedia } from "../protocol";

/** The finished files' facts: upright, their own size and codec; the sound and the length stay the recording's. */
export function bakedClipInfo(original: ClipInfo, codec: string): ClipInfo {
  return { ...original, display_width: BAKED.w as Px, display_height: BAKED.h as Px, rotation: "r0", orientation: "portrait", video_codec_string: codec };
}

/** The same parts with the finished files in place of the recording's: same `covers`, same `starts_at` (D-1171). */
export function bakedParts({ assembly, partFiles }: ShortMedia, paths: readonly string[]): ShortMedia {
  if (paths.length !== partFiles.length) {
    throw new Error(`${String(paths.length)} files for ${String(partFiles.length)} parts`);
  }
  return { assembly, partFiles: partFiles.map((part, n) => ({ ...part, path: paths[n] ?? part.path })) };
}

/** A clip that was dropped in, as a short of one part: the whole of it. */
export function wholePart({ duration }: ClipInfo, path: string): ShortMedia {
  const [start, end] = [0 as SourceMs, Number(duration) as SourceMs];
  return { assembly: { source_duration: Number(duration) as DurMs, parts: [{ src: { start, end }, role: "whole" }] }, partFiles: [{ covers: { start, end }, starts_at: start, path }] };
}
