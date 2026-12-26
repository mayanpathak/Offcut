// V6.4: a short's poster (v6.4implementation D-586). At the end of a short's
// preparation, while its render session is open, the render worker draws the
// program frame at its first spoken word plus 0.5 s, with its captions and
// hook title, 360 px wide, as a JPEG at 0.8; it is written to
// `sources/<sourceId>/thumbs/<shortId>.jpg` (TS §43.4) and the row keeps its
// path. The queue calls it before it closes the session (`prepare-shorts.ts`'
// `whileOpen`). A poster that cannot be made leaves the card without one.
//
// V6.5 (v6.5implementation D-644, the founder's F-6 and S2-A9): the poster
// is drawn after the short's path is known, and when the path found a face
// within 3 s after that time, the poster is taken at the first such sample,
// so the card shows the speaker, framed. With no path it is the time of V6.4.

import { FEATURES } from "../config/features";
import type { TimeMap, Transcript } from "../gen/domain";
import * as frameStore from "../persistence/frame-store";
import * as opfs from "../persistence/opfs";
import { posterKey, useBrandStore } from "../state/brand-store";
import * as clipStore from "../state/clip-store";
import type { ListedShort } from "../state/shorts-store";
import { pool } from "../workers/pool";

/** D-586: the poster's width; its height is the preview's shape. */
export const POSTER_WIDTH = 360;
/** D-586: after the first spoken word starts, so the face is mid-sentence, not mid-blink. */
export const POSTER_LEAD_MS = 500;
/** D-644: how long after the lead a sample with a face may be for the poster to wait for it. */
export const POSTER_FACE_WITHIN_MS = 3000;
/** The last frame the poster may take: one output frame before the program's end. */
const LAST_FRAME_MS = 34;

/**
 * Where the poster is taken, on the program's clock: the first word's start
 * plus `POSTER_LEAD_MS`, through the short's time map, within the program.
 * No word: the program's start plus the lead. V6.5 (D-644): `found`, the
 * recording times at which the short's path found a face, ascending: the
 * first of them from that time to `POSTER_FACE_WITHIN_MS` after it is taken
 * instead.
 */
export function posterAtMs(transcript: Pick<Transcript, "words">, timeMap: TimeMap, found: readonly number[] = []): number {
  const first = transcript.words[0];
  const lead = (first?.start_ms ?? 0) + POSTER_LEAD_MS;
  const face = found.find((at) => at >= lead && at <= lead + POSTER_FACE_WITHIN_MS);
  const at = clipStore.programAt(timeMap, face ?? lead);
  return Math.max(0, Math.min(at, clipStore.programLength(timeMap) - LAST_FRAME_MS));
}

/** D-644: where the stored path of `row`'s clip found a face; none with `vision` off, no path, or a file that cannot be read. */
async function foundOf(row: ListedShort): Promise<readonly number[]> {
  if (FEATURES.vision !== true) {
    return [];
  }
  try {
    const stored = await frameStore.read(row.clipId);
    return stored !== undefined && stored.keys.length > 0 ? stored.found : [];
  } catch {
    return [];
  }
}

/**
 * V6.4 (P263): a poster's address for the card, made from its file; `undefined`
 * when it cannot be read (the card shows none). The caller revokes it.
 */
export async function posterUrl(path: string): Promise<string | undefined> {
  const file = await opfs.getFile(path).catch(() => undefined);
  return file === undefined ? undefined : URL.createObjectURL(file);
}

/**
 * Draws and writes the poster of `row`, the short the clip store holds
 * ready with its session open. Resolves with the row's new `posterPath`, or
 * with nothing when the poster could not be made (the card shows none).
 */
export async function drawShortPoster(row: ListedShort): Promise<{ posterPath?: string; posterBrand?: string }> {
  const clip = clipStore.useClipStore.getState();
  if (clip.clipId !== row.clipId || clip.status !== "ready" || clip.transcript === undefined || clip.timeMap === undefined) {
    return {};
  }
  const { transcript, timeMap } = clip;
  // V6.10 (D-1128): the brand of the scene in the worker; it does not move while a short of the list is at work.
  const brand = FEATURES.brand_kit ? { posterBrand: posterKey(useBrandStore.getState().drawn) } : {};
  const found = await foundOf(row);
  const answer = await pool.render.drawPoster({ atMs: posterAtMs(transcript, timeMap, found), width: POSTER_WIDTH });
  if ("cancelled" in answer) {
    return {};
  }
  const path = opfs.paths.sourceThumb(row.sourceId, row.shortId);
  await opfs.writePoster(path, answer);
  return { posterPath: path, ...brand };
}
