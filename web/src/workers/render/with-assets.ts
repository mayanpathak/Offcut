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
/** The members of the source the export's loop uses. */
export type ExportSource = Pick<VideoSource, "frameAtBlocking" | "rewind">;

type Layers = Pick<RenderSession, "broll_at" | "broll_report" | "render_broll">;

/** The B-roll on screen at `t`. One that cannot be read is none. */
function brollAt(session: Layers, t: OutMs): ShownBroll | null {
  try {
    return session.broll_at(t);
  } catch {
    return null;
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
  const { placed } = session.broll_report();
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
      frameAtBlocking: async (at: TimeMs) => {
        const t = asked;
        const frame = await source.frameAtBlocking(at);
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

/** How many B-rolls were not shown, or not to their end, for the export's answer; nothing when all were. */
export function missingBrolls(feed: AssetFeed | undefined): ExportedBrolls {
  const missing = feed?.failures().size ?? 0;
  return missing === 0 ? {} : { brollsMissing: missing };
}
