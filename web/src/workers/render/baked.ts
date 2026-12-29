// V6.11 (P577, P578; §6.5): the facts, the files, the frame keys and the edit of a short with a new background, as
// today's code reads a short's. Pure.
// They stand here because only `workers/` and `gen/` may make a value of a unit type.

import type { ClipInfo, DurMs, EditState, FaceZone, FrameKey, Px, SourceMs } from "../../gen/domain";
import type { Place } from "../bake/bake-protocol";
import { BAKED, hairRowOf, PLACE } from "../bake/look-numbers";
import type { ShortMedia } from "../protocol";

/** What a session of a short with a new background opens in place of its recording. `source`: the recording as it is shown, in pixels. */
export type Baked = { clipInfo: ClipInfo; media: ShortMedia; place: Place; source: { w: number; h: number } };
/** Why the own room is drawn although a background is on: no Creator plan now, or its files cannot be opened. */
export type Owed = "plan" | "gone";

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

/** The face of `zone` where the place puts it: shares of the finished picture's height, held inside it, as one share outside would throw away the whole path. A face above or below the picture is none. */
function bakedZone({ eyes_y, mouth_y, height }: FaceZone, { place: { s, foot }, source: { h } }: Baked): FaceZone | null {
  const row = (share: number): number => 1 - ((foot - share * h) * s) / BAKED.h;
  const isOutside = (share: number): boolean => share < 0 || share > 1;
  const [eyes, mouth] = [row(eyes_y), row(mouth_y)];
  if (isOutside(eyes) && isOutside(mouth)) {
    return null;
  }
  const held = (share: number): number => Math.min(1, Math.max(0, share));
  return { eyes_y: held(eyes), mouth_y: held(mouth), height: held((height * h * s) / BAKED.h) };
}

/** The eyes' and the mouth's bands of a zone as high as the picture reach this far above and below their rows (`face_zones.rs`). */
const EYES_REACH = 0.06;

/**
 * The one face of the whole short, where the captions have no room under the mouth (D-1226): its "eyes" begin with the
 * hair, so today's rule puts the captions on the wall above it; and it is as high as the picture, so that no card finds
 * room between the hair and the mouth.
 */
function lowZone({ place, source: { h } }: Baked): FaceZone | null {
  const hair = hairRowOf(place);
  if (hair === undefined || place.head === undefined) {
    return null;
  }
  const mouth = bakedZone({ eyes_y: place.head.eyes / h, mouth_y: place.head.mouth / h, height: 1 }, { place, source: { h } } as Baked)?.mouth_y ?? 1;
  return { eyes_y: Math.min(1, (hair + PLACE.hairTouch) / BAKED.h + EYES_REACH), mouth_y: mouth, height: 1 };
}

/**
 * The recording's keys as the finished picture's: always the whole of it, with the face where it now is (D-1174,
 * D-1175). A path without any face gets the head that the cutout showed; none at all, one key (D-1226).
 */
export function bakedKeys(keys: readonly FrameKey[], baked: Baked): FrameKey[] {
  const { place, source } = baked;
  const low = lowZone(baked);
  const isFaceless = keys.every(({ zone }) => zone === null);
  const found = isFaceless && place.head !== undefined ? bakedZone({ eyes_y: place.head.eyes / source.h, mouth_y: place.head.mouth / source.h, height: place.head.face / source.h }, baked) : null;
  const all = keys.length === 0 && (low ?? found) !== null ? [{ at: 0 as FrameKey["at"], cut: true, zone: null }] : keys;
  return all.map(({ at, cut, zone }) => ({ at, cx: 0.5, cut, layout: { kind: "single" }, zone: low ?? (zone === null ? found : bakedZone(zone, baked)) }));
}

/** `edit` as a session draws it: a finished picture has nothing beside it to move to. The same object when nothing is baked. */
export function drawnIn({ baked }: { baked?: Baked }, edit: EditState): EditState {
  return baked === undefined ? edit : { ...edit, crop_offset: 0 };
}
