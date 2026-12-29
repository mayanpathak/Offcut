// App (docs/app §8.1, AP-25): what Home's large card shows: what is really there, and nothing that is gone. A clip in the
// editor first, then the long video. A single clip does not outlive the page, so it is never promised after a restart.

import type { ClipStatus } from "../../state/machines/clip-machine";
import type { SourceStatus } from "../../state/machines/source-machine";
import type { ListedShort } from "../../state/shorts-store";
import { phoneWords } from "../../copy/phone-words";

export type HomeCard = {
  title: string;
  line: string;
  /** Work is going on: it says so with a moving mark. */
  working: boolean;
  /** A short's own picture, by its file. Without it the picture of the video taken last stands there. */
  posterPath?: string;
  /** Where "Continue" leads. */
  to: "clip" | "long";
};

export type HomeFacts = {
  clip: ClipStatus;
  clipMs: number | undefined;
  source: SourceStatus;
  resumable: boolean;
  rows: readonly ListedShort[];
  /** The long video stays whole (D-1041): nothing is said of shorts. */
  one?: boolean;
};

const CLIP_WORKING: readonly ClipStatus[] = ["importing", "accepted", "processing"];
const SOURCE_WORKING: readonly SourceStatus[] = ["probing", "extracting_audio", "transcribing", "directing", "copying_parts", "preparing_shorts"];

export function homeCard({ clip, clipMs, source, resumable, rows, one = false }: HomeFacts): HomeCard | null {
  const words = phoneWords.home;
  if (clip !== "idle") {
    const working = CLIP_WORKING.includes(clip);
    const state = working ? (one ? phoneWords.oneVideo.making : words.working) : clip === "failed" || clip === "rejected" ? words.stopped : words.ready;
    const length = clipMs === undefined ? "" : `${words.seconds(Math.max(1, Math.round(clipMs / 1000)))} · `;
    return { title: words.opened, line: `${length}${state}`, working, to: "clip" };
  }
  const ready = rows.filter((row) => row.state === "ready" && !row.deleted);
  if (source === "shorts_ready" && ready[0] !== undefined) {
    const [first] = ready;
    return { title: one ? words.opened : first.spec.title, line: one ? words.ready : words.shorts(ready.length), working: false, to: "long", ...(first.posterPath !== undefined && { posterPath: first.posterPath }) };
  }
  const title = one ? words.opened : words.longTitle;
  if (SOURCE_WORKING.includes(source)) {
    return { title, line: one ? phoneWords.oneVideo.making : words.longWorking, working: true, to: "long" };
  }
  if (source === "idle" && !resumable) {
    return null;
  }
  // Refused before it was begun: Home's own sheet says why, and there is nothing to go on with.
  if (source === "rejected" || source === "cancelled") {
    return null;
  }
  const line = source === "paused" ? words.longPaused : source === "failed" || (one && source === "shorts_ready") ? words.stopped : words.longWaiting;
  return { title, line, working: false, to: "long" };
}
