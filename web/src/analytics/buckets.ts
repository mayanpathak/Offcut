// V6.4 (v6.4implementation D-592, TS §45.9; the founder's B7 Q6): the rough
// values the Director's events carry instead of exact ones. Each takes a
// number and gives one of its enum's members; nothing else leaves the device.

import type { LongDurationBucket, MsBucket, PartsBucket, ResolutionBucket, ShortActionKind } from "../gen/api";
import type { ShortSpec, ShortStyle } from "../gen/domain";

/** How long a stage took: under 5 s, 15 s, 30 s, 60 s, 120 s, or longer. */
export function msBucket(ms: number): MsBucket {
  if (ms < 5_000) {
    return "lt5s";
  }
  if (ms < 15_000) {
    return "lt15s";
  }
  if (ms < 30_000) {
    return "lt30s";
  }
  if (ms < 60_000) {
    return "lt60s";
  }
  return ms < 120_000 ? "lt120s" : "gte120s";
}

/** A short's parts: one, two, three, or four and more (a short has at most 8). */
export function partsBucket(parts: number): PartsBucket {
  if (parts <= 1) {
    return "one";
  }
  if (parts === 2) {
    return "two";
  }
  return parts === 3 ? "three" : "four_plus";
}

/** A long video's length: under 5, 15 or 30 minutes, or at most 45 (the long page's limit). */
export function longDurationBucket(ms: number): LongDurationBucket {
  const minute = 60_000;
  if (ms < 5 * minute) {
    return "lt5m";
  }
  if (ms < 15 * minute) {
    return "lt15m";
  }
  return ms < 30 * minute ? "lt30m" : "lte45m";
}

/** A video's size by its short side: under 720, then 720, 1080, 1440 and 2160 and over. */
export function resolutionBucket(width: number, height: number): ResolutionBucket {
  const side = Math.min(width, height);
  if (side < 720) {
    return "lt720";
  }
  if (side < 1080) {
    return "p720";
  }
  if (side < 1440) {
    return "p1080";
  }
  return side < 2160 ? "p1440" : "p2160";
}

/** The props of `short_action` for a short (TS §45.9): the action, its style and its parts (one sentence range per part). */
export function shortActionProps(
  action: ShortActionKind,
  spec: Pick<ShortSpec, "style" | "ranges">,
): { action: ShortActionKind; style: ShortStyle; parts_bucket: PartsBucket } {
  // A row is data read back from the device's store: counting it for
  // analytics must never throw into the action itself (TS §11.3).
  const ranges: unknown = spec.ranges;
  return { action, style: spec.style, parts_bucket: partsBucket(Array.isArray(ranges) ? ranges.length : 1) };
}
