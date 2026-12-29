// V6.11 (P577; D-1178, D-1209, §6.2, §6.4): what is kept of a short's new background, and where. The files lie in
// `clips/<id>/room/`; the clip's record names them in its one member `room`, written only when they are whole.
// Whatever lies in the folder and is not named was not finished, or was replaced, and is swept: only by the tab that
// holds the short's room, and only when the record was really read. The recordings are never in that folder.

import type { ClipId, ClipInfo, PartFile } from "../gen/domain";
import type { Cutter, CutFiles, Grid, Light, PartSpan, Place, TitleRecord } from "../workers/bake/bake-protocol";
import * as clipsRepo from "./clips-repo";
import { openDb } from "./db";
import * as opfs from "./opfs";
import { type ClipRecord, DB_VERSION, STORES } from "./schema";

const VERSION = 1;

export type WallRef = { kind: "own"; sha16: string } | { kind: "ready"; name: "shelf" | "bright" };
export type BackgroundRecord = {
  /** 16 hex digits; its folder's name. */
  id: string;
  on: boolean;
  wall: WallRef;
  place: Place;
  cutter: Cutter;
  /** Of the finished files. */
  clipInfo: ClipInfo;
  /** The same `covers` and `starts_at` as the recording's. */
  partFiles: PartFile[];
  /** The bytes of each, to see a file that is gone or cut short. */
  sizes: number[];
  light: Light;
  bytes: number;
};
/** `cuts` may hold one without any background: its drawing was cancelled or failed (D-1209). The own room and the new one each keep their own title. */
export type RoomRecord = { v: 1; cuts?: Partial<Record<Cutter, CutFiles>>; background?: BackgroundRecord; titles?: { own?: TitleRecord; background?: TitleRecord } };

// ── What is a record ─────────────────────────────────────────────────────────

const SHA16 = /^[0-9a-f]{16}$/;
type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null && !Array.isArray(value);
const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isCount = (value: unknown): value is number => isNumber(value) && Number.isInteger(value) && value >= 0;
const isList = <T>(value: unknown, is: (one: unknown) => one is T): value is T[] => Array.isArray(value) && value.every(is);
const isCutter = (value: unknown): value is Cutter => value === "best" || value === "fast";

/** The guards of one clip: a path is only ever one of its own room's. */
function guards(clipId: ClipId) {
  const folder = `${opfs.paths.roomDir(clipId)}/`;
  const isPath = (value: unknown): value is string => typeof value === "string" && value.startsWith(folder) && !value.includes("..") && value.length > folder.length;
  const isShift = (value: unknown): value is [number, number] => isList(value, isNumber) && value.length === 2;
  const isCutPart = (value: unknown): value is CutFiles["parts"][number] =>
    isFields(value) && isPath(value.matte) && isPath(value.fix) && isCount(value.frames) && isCount(value.width) && isCount(value.height) && isList(value.shift, isShift);
  const isCut = (value: unknown, cutter: Cutter): value is CutFiles => isFields(value) && value.cutter === cutter && isList(value.parts, isCutPart) && value.parts.length > 0 && isCount(value.bytes);
  const isWall = (value: unknown): value is WallRef =>
    isFields(value) && ((value.kind === "own" && typeof value.sha16 === "string" && SHA16.test(value.sha16)) || (value.kind === "ready" && (value.name === "shelf" || value.name === "bright")));
  const isHead = (value: unknown): boolean => isFields(value) && isNumber(value.top) && isNumber(value.eyes) && isNumber(value.mouth) && isNumber(value.face) && value.face > 0;
  const isPlace = (value: unknown): value is Place => isFields(value) && isNumber(value.s) && value.s > 0 && isNumber(value.cx) && isNumber(value.foot) && (value.head === undefined || isHead(value.head));
  const isClipInfo = (value: unknown): value is ClipInfo =>
    isFields(value) &&
    [value.duration, value.display_width, value.display_height, value.audio_sample_rate, value.audio_channels].every(isCount) &&
    [value.rotation, value.orientation, value.video_codec_string, value.audio_codec_string].every((text) => typeof text === "string") &&
    typeof value.is_vfr === "boolean";
  const isPartFile = (value: unknown): value is PartFile =>
    isFields(value) && isPath(value.path) && isNumber(value.starts_at) && isFields(value.covers) && isNumber(value.covers.start) && isNumber(value.covers.end);
  const isLight = (value: unknown): value is Light => isList(value, isNumber) && value.length === 3;
  const isBackground = (value: unknown): value is BackgroundRecord =>
    isFields(value) &&
    typeof value.id === "string" &&
    SHA16.test(value.id) &&
    typeof value.on === "boolean" &&
    isWall(value.wall) &&
    isPlace(value.place) &&
    isCutter(value.cutter) &&
    isClipInfo(value.clipInfo) &&
    isList(value.partFiles, isPartFile) &&
    isList(value.sizes, isCount) &&
    value.sizes.length === value.partFiles.length &&
    value.sizes.length > 0 &&
    isLight(value.light) &&
    isCount(value.bytes);
  const isSpan = (value: unknown): value is PartSpan => isFields(value) && isCount(value.part) && isNumber(value.fromUs) && isNumber(value.toUs);
  const isMoment = (value: unknown): value is Grid["at"][number] => isFields(value) && isNumber(value.atMs) && typeof value.cells === "string";
  const isTitle = (value: unknown): value is TitleRecord =>
    isFields(value) &&
    typeof value.on === "boolean" &&
    isPath(value.path) &&
    isList(value.spans, isSpan) &&
    isFields(value.grid) &&
    isCount(value.grid.w) &&
    isCount(value.grid.h) &&
    isList(value.grid.at, isMoment);
  return { isCut, isBackground, isTitle };
}

/** `value` as a room, with a room's own members only; `null` for what is not one, whole. */
function asRoom(clipId: ClipId, value: unknown): RoomRecord | null {
  if (!isFields(value) || value.v !== VERSION) {
    return null;
  }
  const { isCut, isBackground, isTitle } = guards(clipId);
  const { cuts, background, titles } = value;
  const room: RoomRecord = { v: VERSION };
  if (cuts !== undefined) {
    if (!isFields(cuts)) {
      return null;
    }
    const { best, fast } = cuts;
    if ((best !== undefined && !isCut(best, "best")) || (fast !== undefined && !isCut(fast, "fast"))) {
      return null;
    }
    room.cuts = { ...(best === undefined ? {} : { best }), ...(fast === undefined ? {} : { fast }) };
  }
  if (background !== undefined) {
    if (!isBackground(background)) {
      return null;
    }
    room.background = background;
  }
  if (titles !== undefined) {
    if (!isFields(titles)) {
      return null;
    }
    const { own, background: over } = titles;
    if ((own !== undefined && !isTitle(own)) || (over !== undefined && !isTitle(over))) {
      return null;
    }
    room.titles = { ...(own === undefined ? {} : { own }), ...(over === undefined ? {} : { background: over }) };
  }
  return room;
}

// ── The record ───────────────────────────────────────────────────────────────

/** What is known of the short's new background; `undefined` for nothing, for a damaged record and for a later version's. */
export async function readRoom(clipId: ClipId): Promise<RoomRecord | undefined> {
  const record = await clipsRepo.get(clipId);
  return asRoom(clipId, record?.room) ?? undefined;
}

/** `room` as it is written: without a member that holds nothing; `undefined` when nothing is left. */
function tidy({ v, cuts, background, titles }: RoomRecord): RoomRecord | undefined {
  const [hasCuts, hasTitles] = [cuts, titles].map((held) => Object.values(held ?? {}).some((one) => one !== undefined));
  const room: RoomRecord = { v, ...(hasCuts === true ? { cuts } : {}), ...(background === undefined ? {} : { background }), ...(hasTitles === true ? { titles } : {}) };
  return Object.keys(room).length === 1 ? undefined : room;
}

/**
 * Reads the record, changes `room`, writes it, in one transaction: what another tab wrote meanwhile stays. `false`:
 * nothing was written, because the clip's record is gone or its room is a later version's.
 */
export async function changeRoom(clipId: ClipId, change: (room: RoomRecord) => RoomRecord): Promise<boolean> {
  try {
    const db = await openDb();
    const work = db.transaction(STORES.clips, "readwrite");
    const stored = await work.store.get(clipId);
    const held: unknown = stored?.value.room;
    if (stored === undefined || stored.schemaVersion > DB_VERSION || (isFields(held) && isNumber(held.v) && held.v > VERSION)) {
      await work.done;
      return false;
    }
    const room = tidy(change(asRoom(clipId, held) ?? { v: VERSION }));
    const value: ClipRecord = { ...stored.value };
    delete value.room;
    await work.store.put({ ...stored, value: room === undefined ? value : { ...value, room } }, clipId);
    await work.done;
    return true;
  } catch (error) {
    throw new opfs.OpfsError(error instanceof DOMException && error.name === "QuotaExceededError" ? "quota" : "io", error);
  }
}

/** The kept cut of `cutter`, when its files are all there and as long as they were. */
export async function wholeCut(room: RoomRecord | undefined, cutter: Cutter): Promise<CutFiles | undefined> {
  const cut = room?.cuts?.[cutter];
  const sizes = await Promise.all((cut?.parts ?? []).flatMap(({ matte, fix }) => [opfs.size(matte), opfs.size(fix)]));
  return !sizes.includes(null) && sizes.reduce<number>((sum, size) => sum + (size ?? 0), 0) === cut?.bytes ? cut : undefined;
}

/** Without the cut of `cutter`: its files are gone or cannot be read. */
export function withoutCut({ cuts, ...room }: RoomRecord, cutter: Cutter): RoomRecord {
  const other = cuts?.[cutter === "best" ? "fast" : "best"];
  return other === undefined ? room : { ...room, cuts: { [other.cutter]: other } };
}

/** With a finished cut (D-1209). Another cutter's goes when no background uses it: at most one is kept for later. */
export function withCut(room: RoomRecord, cut: CutFiles): RoomRecord {
  const used = room.background?.cutter;
  const other = used === undefined || used === cut.cutter ? undefined : room.cuts?.[used];
  return { ...room, cuts: { ...(other === undefined ? {} : { [other.cutter]: other }), [cut.cutter]: cut } };
}

/** With a finished background, in place of the one before: its cutter's cut stays, the other's goes, and so does the title over the old one; but one that was switched off stays, off (4A-11). */
export function withBackground({ v, cuts, titles }: RoomRecord, background: BackgroundRecord): RoomRecord {
  const cut = cuts?.[background.cutter];
  const off = titles?.background?.on === false ? titles.background : undefined;
  return { v, ...(cut === undefined ? {} : { cuts: { [background.cutter]: cut } }), background, ...(titles?.own === undefined && off === undefined ? {} : { titles: { ...(titles?.own === undefined ? {} : { own: titles.own }), ...(off === undefined ? {} : { background: off }) } }) };
}

/** With the title's cutouts of one of the two rooms (D-1203); the other room's stay. */
export function withTitle(room: RoomRecord, over: "own" | "background", title: TitleRecord): RoomRecord {
  return { ...room, titles: { ...room.titles, [over]: title } };
}

/** Without the background, its cuts and its title; the own room's title stays (4H-4). */
export function withoutBackground({ v, titles }: RoomRecord): RoomRecord {
  return { v, ...(titles?.own === undefined ? {} : { titles: { own: titles.own } }) };
}

// ── The folder ───────────────────────────────────────────────────────────────

/** Runs `work` with the short's room held for this tab, so that no other makes or sweeps in it; `taken` when another holds it. */
export function whileRoomHeld<T>(clipId: ClipId, work: () => Promise<T>): Promise<T | "taken"> {
  return navigator.locks.request(`offcut-room-${clipId}`, { ifAvailable: true }, async (lock) => (lock === null ? "taken" : work()));
}

/** Every file `room` names. */
function named({ cuts, background, titles }: RoomRecord): string[] {
  return [
    ...[cuts?.best, cuts?.fast].flatMap((cut) => cut?.parts.flatMap(({ matte, fix }) => [matte, fix]) ?? []),
    ...(background?.partFiles.map(({ path }) => path) ?? []),
    ...[titles?.own, titles?.background].flatMap((title) => (title === undefined ? [] : [title.path])),
  ];
}

/**
 * Removes what the record does not name, for the tab that holds the room (`whileRoomHeld`). A record that is gone, is
 * damaged or is a later version's sweeps nothing: which files it means is not known. A file that is open stays for the
 * next time; the mark of a running bake is not its business. Never the recordings: it looks nowhere but in `room/`.
 */
export async function sweepHeld(clipId: ClipId): Promise<void> {
  const record = await clipsRepo.get(clipId);
  const room = record?.room === undefined ? { v: VERSION as 1 } : asRoom(clipId, record.room);
  if (record === undefined || room === null) {
    return;
  }
  const folder = opfs.paths.roomDir(clipId);
  const files = new Set(named(room));
  const kept = new Set([...files].map((path) => path.slice(folder.length + 1).split("/")[0]));
  for (const name of await opfs.list(folder)) {
    const path = `${folder}/${name}`;
    if (path === opfs.paths.roomRunning(clipId)) {
      continue;
    }
    const gone = kept.has(name) ? (await opfs.list(path)).map((file) => `${path}/${file}`).filter((file) => !files.has(file)) : [path];
    for (const one of gone) {
      await opfs.remove(one).catch(() => undefined);
    }
  }
}

/** The sweep when a short is opened. `unfinished`: a background was being made here when the page went away. */
export async function sweepRoom(clipId: ClipId): Promise<"swept" | "unfinished" | "taken"> {
  return whileRoomHeld(clipId, async () => {
    const wasRunning = await isMarked(clipId);
    await sweepHeld(clipId);
    if (wasRunning) {
      await unmarkRunning(clipId);
    }
    return wasRunning ? "unfinished" : "swept";
  });
}

/** An empty file that says that a background is being made. */
export async function markRunning(clipId: ClipId): Promise<void> {
  await opfs.fileHandle(opfs.paths.roomRunning(clipId), { create: true });
}
export const unmarkRunning = (clipId: ClipId): Promise<void> => opfs.remove(opfs.paths.roomRunning(clipId));
const isMarked = async (clipId: ClipId): Promise<boolean> => (await opfs.size(opfs.paths.roomRunning(clipId))) !== null;

/** A background's new id: 16 hex digits. */
export const newRoomId = (): string => [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

// ── Numbers ──────────────────────────────────────────────────────────────────

/** Bits a second of the finished part, and of the cutouts with their repair planes (TE-88; a wide 1080 recording). */
const PART_RATE = 16_000_000;
const CUT_RATE = 4_000_000;
const SPARE = 1.3;

/** The bytes that must be free before a background is made: `ms` of recording, with or without a cut that is there already. */
export function roomNeeded(ms: number, hasCut: boolean): number {
  return Math.ceil((SPARE * (ms / 1000) * (PART_RATE + (hasCut ? 0 : CUT_RATE))) / 8);
}

/**
 * Where the stretch from `from` to `to`, in milliseconds of the source, lies in the part files: microseconds of each
 * file. A stretch that several files hold is found in each; one that none holds is left out.
 */
export function partTimes(files: readonly Pick<PartFile, "covers" | "starts_at">[], from: number, to: number): PartSpan[] {
  return files.flatMap(({ covers, starts_at: startsAt }, part) => {
    const [first, last] = [Math.max(from, covers.start), Math.min(to, covers.end)];
    return first < last ? [{ part, fromUs: (first - startsAt) * 1000, toUs: (last - startsAt) * 1000 }] : [];
  });
}
