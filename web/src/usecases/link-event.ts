// How a pasted link ended, as one usage event (docs/link section 6.4, DC-45): codes and buckets, and nothing of the
// video's identity (D-800). A link that was handed over waits here for what became of its captions, which the
// pipeline knows a little later (`captions-windows.ts`).

import { longDurationBucket } from "../analytics/buckets";
import { track } from "../analytics/client";
import type { LinkCaptionsVerdict, LinkDurationBucket, LinkImportCode } from "../gen/api";

const MINUTE_MS = 60_000;

/** What was known of the link's video when it ended: its size once Start was pressed, its length once it was found. */
export type LinkFacts = { height?: 1080 | 720; durationMs?: number; trimmed: boolean };

let handed: LinkFacts | undefined;

/** The whole video's length, also when only its first part is used. */
export function linkDurationBucket(ms: number): LinkDurationBucket {
  if (ms <= 45 * MINUTE_MS) {
    return longDurationBucket(ms);
  }
  return ms <= 90 * MINUTE_MS ? "lte90m" : "gt90m";
}

function props({ height, durationMs, trimmed }: LinkFacts) {
  return {
    ...(height !== undefined && { height: height === 1080 ? ("p1080" as const) : ("p720" as const) }),
    ...(durationMs !== undefined && { duration_bucket: linkDurationBucket(durationMs) }),
    trimmed,
  };
}

export function linkFailed(facts: LinkFacts, code: LinkImportCode): void {
  track({ name: "link_import", props: { outcome: "failed", code, captions: "unknown", ...props(facts) } });
}

export function linkCancelled(facts: LinkFacts): void {
  track({ name: "link_import", props: { outcome: "cancelled", captions: "unknown", ...props(facts) } });
}

/** The video is the page's. The event goes with the first `captionsSettled` after this. */
export function linkHanded(facts: LinkFacts): void {
  handed = facts;
}

/** What became of the captions of the link that was handed over last; nothing when none waits. */
export function captionsSettled(captions: LinkCaptionsVerdict): void {
  if (handed !== undefined) {
    const facts = handed;
    handed = undefined;
    track({ name: "link_import", props: { outcome: "handed", captions, ...props(facts) } });
  }
}
