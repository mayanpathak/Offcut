// V6.11 (P600c; v6.11implementation D-1197, D-1202, D-1203, §6.8): the opening title behind the person, in the loops of the
// render worker. The page names the title's cutouts beside the edit; their file is read here, whole and packed, before a
// scene is set. The scene says whether the title can stand behind; then each frame is drawn with the cutout of its own time
// in its own file.
//
// All or nothing: a file that does not read, a second that was not cut out, a device that refuses the pass or a draw that
// throws puts the title in front for its whole time (`fall`), and never for a frame: an export in which that happens
// between two pictures is drawn again from its first (`titleBroke`). Nothing here can fail a preview or an
// export. A scene without a title behind gets the very same session and source as before.

import { type EditState, LIMITS, type OutMs, type TimeMs } from "../../gen/domain";
import { getFile } from "../../persistence/opfs";
import type { RenderSession, TitlePlace } from "../../wasm/load-render";
import type { TitleRecord } from "../bake/bake-protocol";
import { type PlaneFrame, unpackPlane, unpackPlanes } from "../bake/runs";
import type { ExportedBrolls } from "../protocol";
import { recorded } from "./preview-loop";
import type { ExportSource, LoopSession, PreviewSource } from "./with-assets";

/** The title's cutouts as the edit names them. Workers may not import `state`, so the type is here. */
export type DrawnBehind = Omit<TitleRecord, "on">;
type WithBehind = EditState & { behind?: DrawnBehind };

/** What is asked of the session here. */
export type BehindSession = Pick<RenderSession, "title_behind" | "is_behind_at" | "behind_ready" | "render_behind" | "frame_count" | "source_at" | "source_position">;

/** Why the title that was to stand behind was taken to the front here; the scene's own reasons are the session's. */
export type Fell = "unreadable" | "refused" | "other_seconds";

/** A level of the file as a byte: 15 is the person, whole. */
const LEVEL = 17;
const PAIR = 3;
/** A picture whose own cutout is missing takes the nearest one, at most this far away. */
const NEAR_US = 50_000;
/** A moment this near to the end of a cut stretch is in it: the map counts in whole milliseconds. */
const EDGE_US = 2_000;

type Held = {
  /** What the page named, whole: cutouts made anew for a new background lie at the same path. */
  name: string;
  w: number;
  h: number;
  /** Of each file, its cutouts by time. */
  byFile: Map<string, PlaneFrame[]>;
  files: string[];
  /** The one that is unpacked. */
  cutout: Uint8Array;
  shown: PlaneFrame | undefined;
};

let held: Held | undefined;
/** What the page asked for with the last scene, also when it was taken to the front. */
let asked: DrawnBehind | undefined;
let fell: Fell | undefined;
/** The title fell to the front while the pictures were drawn, between two of them. */
let broke = false;
/** The cutouts were read for an export only: the scene that is kept has none. */
let isForExport = false;
/** A development build's device that refuses the pass, until the short is closed. */
let refuses = false;
export function refuseBehind(): void {
  refuses = true;
}

export const withoutBehind = (edit: EditState): EditState => {
  const plain: WithBehind = { ...edit };
  delete plain.behind;
  return plain;
};

/** The file's cutouts, still packed, their levels as bytes; `undefined` for a file that is none. */
async function read(path: string, name: string): Promise<Held | undefined> {
  const planes = unpackPlanes(new Uint8Array(await (await getFile(path)).arrayBuffer()));
  if (planes === null || planes.frames.length === 0) {
    return undefined;
  }
  const { width: w, height: h, files } = planes;
  const byFile = new Map<string, PlaneFrame[]>(files.map((file) => [file, []]));
  for (const { data, ...frame } of planes.frames) {
    const bytes = data.slice();
    for (let i = 0; i < bytes.length; i += PAIR) {
      bytes[i] = (bytes[i] ?? 0) * LEVEL;
    }
    byFile.get(files[frame.part] ?? "")?.push({ ...frame, data: bytes });
  }
  byFile.forEach((frames) => frames.sort((a, b) => a.timeUs - b.timeUs));
  return { name, w, h, byFile, files, cutout: new Uint8Array(w * h), shown: undefined };
}

/** Before a `set_scene`: the cutouts that the edit names, read. Answers the edit, without them when they cannot be. The same object when it names none. */
export async function giveCutouts(edit: EditState & { behind?: DrawnBehind }): Promise<EditState> {
  const { behind } = edit;
  asked = behind;
  fell = undefined;
  if (behind === undefined) {
    held = undefined;
    return edit;
  }
  const name = JSON.stringify(behind);
  if (held?.name !== name) {
    held = await read(behind.path, name).catch(() => undefined);
  }
  if (held === undefined) {
    fell = "unreadable";
    return withoutBehind(edit);
  }
  return edit;
}

/** For an export: a file that could not be read for the preview is tried once more. One that was read and failed at a picture is not. */
export async function giveAgain(edit: EditState): Promise<EditState> {
  broke = false;
  if (fell !== "unreadable" || held !== undefined || asked === undefined) {
    return edit;
  }
  const given = await giveCutouts({ ...edit, behind: asked });
  isForExport = held !== undefined;
  return given;
}

/** After an export: what was read for it alone is gone, and the next one reads it again, or says that it could not. */
export function afterGivenAgain(): void {
  if (isForExport) {
    [held, fell, isForExport] = [undefined, fell ?? "unreadable", false];
  }
}

/** Whether the title went to the front in the middle of the export's pictures: then all are drawn again, with it in front (D-1202). */
export const titleBroke = (): boolean => broke;

/** `work` with other cutouts in the place of the scene's, which are there again after it, also after a throw. */
export async function lent<T>(work: () => Promise<T>): Promise<T> {
  const before = [held, asked, fell] as const;
  try {
    return await work();
  } finally {
    [held, asked, fell] = before;
  }
}

/** With the session: everything that was read. */
export function forgetCutouts(): void {
  [held, asked, fell] = [undefined, undefined, undefined];
  refuses = false;
}

/** The title in front from here on, until the next scene of the page. `drop` sets the scene without it at once. */
function fall(why: Fell, drop: () => void): void {
  fell = why;
  drop();
}

/** Whether the title of the scene stands behind the person. Without cutouts the session is not even asked. */
const isBehind = (session: BehindSession): boolean => held !== undefined && session.title_behind() === "behind";

/** Whether every moment of the title's time was cut out: only the scene knows which seconds it shows. */
function covered(session: BehindSession): boolean {
  const spans = asked?.spans ?? [];
  for (let n = 0; n < session.frame_count(); n += 1) {
    const t = Math.floor((n * 1000) / LIMITS.OUTPUT_FPS) as OutMs;
    if (!session.is_behind_at(t)) {
      return true;
    }
    const pos = session.source_at(t);
    const at = pos === null ? null : session.source_position(recorded(pos));
    const part = at === null ? -1 : (held?.files.indexOf(at.path) ?? -1);
    const us = Number(at?.at ?? 0) * 1000;
    if (part < 0 || !spans.some((span) => span.part === part && us >= span.fromUs - EDGE_US && us <= span.toUs + EDGE_US)) {
      return false;
    }
  }
  return true;
}

/** After a `set_scene`, and after a canvas is attached: a title that cannot be behind for all of its time goes to the front. */
export function settleBehind(session: BehindSession, drop: () => void): void {
  if (!isBehind(session)) {
    return;
  }
  if (refuses || !session.behind_ready()) {
    fall("refused", drop);
  } else if (!covered(session)) {
    fall("other_seconds", drop);
  }
}

/** The cutout of the picture at `timeUs` of `file`: its own, else the nearest, else the one before it that is unpacked. `null`: none of that file. */
function cutoutOf(file: string, timeUs: number): Held | null {
  const frames = held?.byFile.get(file) ?? [];
  if (held === undefined || frames.length === 0) {
    return null;
  }
  let near = frames[0] as PlaneFrame;
  for (const frame of frames) {
    if (Math.abs(frame.timeUs - timeUs) <= Math.abs(near.timeUs - timeUs)) {
      near = frame;
    }
  }
  if (Math.abs(near.timeUs - timeUs) > NEAR_US) {
    return held.shown !== undefined && frames.includes(held.shown) ? held : null;
  }
  if (near !== held.shown) {
    held.shown = unpackPlane(near.data, held.cutout) ? near : undefined;
  }
  return held.shown === undefined ? null : held;
}

/** The file that `t` is read from. */
function fileAt(session: BehindSession, t: OutMs): string {
  const pos = session.source_at(t);
  return (pos === null ? null : session.source_position(recorded(pos)))?.path ?? "";
}

/**
 * Draws `t` with its title behind the person. `false`: it has none there, or it fell to the front just now; then the
 * caller draws it as ever. `file`: where the picture is from, when that is known.
 */
export function drewBehind(session: BehindSession, frame: VideoFrame, t: OutMs, drop: () => void, file?: string): boolean {
  if (held === undefined || !session.is_behind_at(t)) {
    return false;
  }
  const cut = cutoutOf(file ?? fileAt(session, t), frame.timestamp);
  if (cut === null) {
    // It should be there: the scene was checked against the seconds that were cut out.
    fall("unreadable", drop);
    broke = true;
    return false;
  }
  try {
    session.render_behind(frame, cut.cutout, cut.w, cut.h, t);
    return true;
  } catch {
    // Whatever the cause: a lost graphics device fails in the caller's own draw then, as before.
    fall("refused", drop);
    broke = true;
    return false;
  }
}

/** Which file each picture came from: one that is drawn late may be of the part before (B-17). */
type From = WeakMap<VideoFrame, string>;

function noted<F extends VideoFrame | null>(session: BehindSession, from: From, at: TimeMs, frame: F): F {
  const path = frame === null ? undefined : session.source_position(at)?.path;
  if (frame !== null && path !== undefined) {
    from.set(frame, path);
  }
  return frame;
}

const inLoop = (session: BehindSession, loop: LoopSession, from: From, drop: () => void): LoopSession => ({
  frame_count: () => loop.frame_count(),
  source_at: (t) => loop.source_at(t),
  render_frame: (frame, t) => {
    if (!drewBehind(session, frame, t, drop, from.get(frame))) {
      loop.render_frame(frame, t);
    }
  },
});

/** What the preview's loop is given: `given` itself, unless the title of the scene stands behind the person. `drop`: sets the scene without it. */
export function matteInPreview(session: BehindSession, given: { session: LoopSession; source: PreviewSource }, drop: () => void): { session: LoopSession; source: PreviewSource } {
  if (!isBehind(session)) {
    return given;
  }
  const from: From = new WeakMap();
  const { source } = given;
  return {
    session: inLoop(session, given.session, from, drop),
    source: { frameAt: (at, lateUs) => noted(session, from, at, source.frameAt(at, lateUs)), takeJoinStalls: () => source.takeJoinStalls() },
  };
}

/** The same for the export's loop. */
export function matteInExport(session: BehindSession, given: { session: LoopSession; source: ExportSource }, drop: () => void): { session: LoopSession; source: ExportSource } {
  if (!isBehind(session)) {
    return given;
  }
  const from: From = new WeakMap();
  const { source } = given;
  return {
    session: inLoop(session, given.session, from, drop),
    source: { frameAtBlocking: async (at, lateUs) => noted(session, from, at, await source.frameAtBlocking(at, lateUs)), rewind: () => source.rewind() },
  };
}

/** Where the title of the open short stands, and if it is not behind the person, why (`titleState`). `not_asked`: no cutouts, or no title. */
export type TitleState = TitlePlace | Fell;
export const titleStateOf = (session: BehindSession): TitleState => fell ?? (held === undefined ? "not_asked" : session.title_behind());

/** For an export's answer: the title was to stand behind and stands in front, because of a fault. What the rule decides is no fault. */
export function titleInFront(): Pick<ExportedBrolls, "titleInFront"> {
  return fell === "unreadable" || fell === "refused" ? { titleInFront: true } : {};
}
