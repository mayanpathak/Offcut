// V6.8 (v6.8implementation §6.4, D-838; P392): what the two frame loops are
// given in the place of the session and the speaker's source while a scene has
// a B-roll. The loops keep every statement; here the draw of a frame that has
// a B-roll becomes the B-roll's, with the feed's frame of it. Without one the
// loop gets the very same two objects as before V6.8.
//
// Nothing of a B-roll can fail a draw (plan §15.5): no frame, or a
// `render_broll` that throws, is the real call with the speaker's frame. A lost
// graphics device then fails there, as before.

import type { OutMs, TimeMs } from "../../gen/domain";
import type { RenderSession, ShownBroll } from "../../wasm/load-render";
import type { ExportedBrolls } from "../protocol";
import type { AssetFeed } from "./asset-feed";
import type { VideoSource } from "./video-source";

/** The members of the session both loops use (`preview-loop.ts`, `export-loop.ts`). */
export type LoopSession = Pick<RenderSession, "frame_count" | "source_at" | "render_frame">;
/** The members of the source the preview's loop uses: the real one's, always. */
export type PreviewSource = Pick<VideoSource, "frameAt" | "takeJoinStalls">;
/** The members of the source the export's loop uses. */
export type ExportSource = Pick<VideoSource, "frameAtBlocking" | "rewind">;

type Layers = Pick<RenderSession, "broll_at" | "next_broll" | "broll_report" | "render_broll">;

/** The preview opens the next B-roll's file this long before it (plan §6.4, TE-61). */
const AHEAD_MS = 2_000;
/** Between two B-rolls that touch, the first's last picture stays for at most this long. */
const HOLD_MS = 500;

/** The B-roll on screen at `t`. One that cannot be read is none. */
function brollAt(session: Layers, t: OutMs): ShownBroll | null {
  try {
    return session.broll_at(t);
  } catch {
    return null;
  }
}

/** The B-rolls the scene places. A report that cannot be read places none: the speaker throughout (P415). */
function placedOf(session: Layers): ReturnType<Layers["broll_report"]>["placed"] {
  try {
    return session.broll_report().placed;
  } catch {
    return [];
  }
}

/** Draws `t` as its B-roll. `false`: it has none to draw, and the speaker is drawn. */
function drewBroll(session: Layers, feed: AssetFeed, shown: ShownBroll, frame: VideoFrame | null, t: OutMs): boolean {
  if (frame === null) {
    return false;
  }
  try {
    session.render_broll(frame, shown.asset.rotation, t);
    return true;
  } catch (thrown) {
    // Whatever the cause, this B-roll is out as a whole from here on.
    feed.fail(shown, thrown);
    return false;
  }
}

/**
 * Opens the file of each B-roll of the scene and decodes its first frame, one
 * after another: one that fails is out before the export starts, so it is
 * missing as a whole. Answers how many are left.
 */
async function checkedBrolls(session: Layers, feed: AssetFeed, isCancelled: () => boolean): Promise<number> {
  const placed = placedOf(session);
  for (const { span } of placed) {
    const shown = isCancelled() ? null : brollAt(session, span.start);
    if (shown !== null) {
      await feed.wait(shown);
    }
  }
  return placed.filter(({ id }) => !feed.hasFailed(id)).length;
}

/**
 * What `runExport` is given: the session and the source themselves, unless the
 * scene has a B-roll that can be shown.
 */
export async function forExport(
  session: LoopSession & Layers,
  source: ExportSource,
  feed: AssetFeed | undefined,
  isCancelled: () => boolean,
): Promise<{ session: LoopSession; source: ExportSource }> {
  feed?.begin();
  if (feed === undefined || (await checkedBrolls(session, feed, isCancelled)) === 0) {
    return { session, source };
  }
  // `source_at` and `frameAtBlocking` follow each other with nothing between: the first says the time, the second waits.
  let asked = 0 as OutMs;
  let held: { readonly id: string; readonly frame: VideoFrame | null } | undefined;
  return {
    session: {
      frame_count: () => session.frame_count(),
      source_at: (t) => {
        asked = t;
        return session.source_at(t);
      },
      render_frame: (frame, t) => {
        const shown = brollAt(session, t);
        if (shown === null || held?.id !== shown.id || !drewBroll(session, feed, shown, held.frame, t)) {
          session.render_frame(frame, t);
        }
      },
    },
    source: {
      frameAtBlocking: async (at: TimeMs, lateUs?: number) => {
        const t = asked;
        const frame = await source.frameAtBlocking(at, lateUs);
        const shown = brollAt(session, t);
        held = shown === null ? undefined : { id: shown.id, frame: await feed.wait(shown) };
        return frame;
      },
      rewind: () => {
        held = undefined;
        source.rewind();
        feed.rewind();
      },
    },
  };
}

/** The file of the B-roll that comes next within `AHEAD_MS` of `t` is opened, and its first frames decoded. */
function lookAhead(session: Layers, feed: AssetFeed, t: OutMs): void {
  let next: ShownBroll | null = null;
  try {
    next = session.next_broll(t);
  } catch {
    return;
  }
  if (next !== null && next.span.start - t <= AHEAD_MS) {
    feed.openAhead(next);
  }
}

/**
 * What `runPreview` is given: the source itself, and the session itself unless
 * the scene has a B-roll. The preview never waits: until a B-roll's frame is
 * there, it is the speaker.
 */
export function forPreview(
  session: LoopSession & Layers,
  source: PreviewSource,
  feed: AssetFeed | undefined,
): { session: LoopSession; source: PreviewSource } {
  if (feed === undefined || placedOf(session).length === 0) {
    return { session, source };
  }
  feed.begin();
  /** The B-roll on the canvas, while the frame before this one was its. */
  let before: ShownBroll | undefined;
  return {
    session: {
      frame_count: () => session.frame_count(),
      source_at: (t) => session.source_at(t),
      render_frame: (frame, t) => {
        const shown = brollAt(session, t);
        if (shown === null) {
          before = undefined;
          lookAhead(session, feed, t);
        } else if (drewBroll(session, feed, shown, feed.now(shown), t)) {
          before = shown;
          return;
        } else if (before?.span.end === shown.span.start && t - shown.span.start <= HOLD_MS && !feed.hasFailed(shown.id)) {
          // By hand, two B-rolls may touch: no flash of the speaker between them while the second's file is opened.
          return;
        } else {
          before = undefined;
        }
        session.render_frame(frame, t);
      },
    },
    source,
  };
}

/**
 * The B-roll to read for where a play stopped, beside the speaker's
 * `prefetch`: a play or an edit that follows there finds its frame. With none
 * there, the file of one that comes soon is opened.
 */
export function stoppedIn(session: Layers, feed: AssetFeed | undefined, t: OutMs): ShownBroll | null {
  if (feed === undefined) {
    return null;
  }
  const shown = brollAt(session, t);
  if (shown === null) {
    lookAhead(session, feed, t);
  }
  return shown;
}

/**
 * Draws the paused picture of `t` at once: its B-roll when a frame of it is
 * there, else the speaker. Answers the B-roll whose very frame is still to be
 * read, if there is one.
 */
export function drawPaused(session: LoopSession & Layers, feed: AssetFeed | undefined, frame: VideoFrame, t: OutMs): ShownBroll | null {
  const shown = feed === undefined ? null : brollAt(session, t);
  if (feed === undefined || shown === null) {
    session.render_frame(frame, t);
    if (feed !== undefined) {
      lookAhead(session, feed, t);
    }
    return null;
  }
  const still = feed.still(shown);
  if (!drewBroll(session, feed, shown, still.frame, t)) {
    session.render_frame(frame, t);
  }
  return still.exact ? null : shown;
}

/** Draws the paused picture of `t` as its B-roll, whose frame has come; if it has not, or cannot be drawn, nothing changes. */
export function drawLateBroll(session: Layers, feed: AssetFeed, t: OutMs): boolean {
  const shown = brollAt(session, t);
  if (shown === null) {
    return false;
  }
  const { frame, exact } = feed.still(shown);
  return exact && drewBroll(session, feed, shown, frame, t);
}

/** How many B-rolls were not shown, or not to their end, for the export's answer; nothing when all were. */
export function missingBrolls(feed: AssetFeed | undefined): ExportedBrolls {
  const missing = feed?.failures().size ?? 0;
  return missing === 0 ? {} : { brollsMissing: missing };
}
