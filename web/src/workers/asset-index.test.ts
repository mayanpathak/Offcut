// V6.8 (QT1, D-885): films in pieces, built here byte by byte, given one index
// and read by the app's own reader (the real render module): every frame's
// bytes, time and key mark. Real films, Pixabay's five that were refused among
// them, were compared picture by picture when this was written (Entry 452).

import { beforeAll, describe, expect, it, vi } from "vitest";

import { loadRender, type RenderApi } from "../wasm/load-render";
import { giveOneIndex } from "./asset-index";
import { readTestFile } from "./worker-test-files";

let api: RenderApi;
beforeAll(async () => {
  const wasm = await readTestFile(new URL("../wasm/pkg/render/offcut_render_bg.wasm", import.meta.url));
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(wasm, { headers: { "Content-Type": "application/wasm" } })));
  vi.stubGlobal("OffscreenCanvas", class {});
  vi.stubGlobal("ImageBitmap", class {});
  api = await loadRender();
});

/** A file in memory, as the private storage's handle reads and writes it. `room`: the most it may hold. */
class Stored {
  constructor(
    public bytes: Uint8Array,
    readonly room = Number.POSITIVE_INFINITY,
  ) {}
  getSize(): number {
    return this.bytes.length;
  }
  read(into: Uint8Array, { at = 0 }: { at?: number } = {}): number {
    const part = this.bytes.subarray(at, at + into.length);
    into.set(part);
    return part.length;
  }
  write(piece: Uint8Array, { at = 0 }: { at?: number } = {}): number {
    const fits = piece.subarray(0, Math.max(0, this.room - at));
    const grown = new Uint8Array(Math.max(this.bytes.length, at + fits.length));
    grown.set(this.bytes);
    grown.set(fits, at);
    this.bytes = grown;
    return fits.length;
  }
  close(): void {
    // Nothing is held.
  }
}
const asFile = (bytes: Uint8Array, room?: number): Stored & FileSystemSyncAccessHandle => new Stored(bytes, room) as Stored & FileSystemSyncAccessHandle;

const join = (...parts: readonly ArrayLike<number>[]): Uint8Array => Uint8Array.from(parts.flatMap((part) => Array.from(part)));
const u32 = (...values: number[]): number[] => values.flatMap((value) => [value >>> 24, (value >>> 16) & 255, (value >>> 8) & 255, value & 255]);
const box = (kind: string, ...parts: readonly ArrayLike<number>[]): Uint8Array => {
  const body = join(...parts);
  return join(u32(body.length + 8), Array.from(kind, (letter) => letter.charCodeAt(0)), body);
};
const zeros = (n: number): number[] => Array<number>(n).fill(0);
/** H.264 at 640x360, as x264 describes it. */
const AVCC = "0164001effe1001a6764001eacd940a02ff970110000030001000003003c0f162d9601000668ebe3cb22c0fdf8f800".match(/../gu)?.map((hex) => Number.parseInt(hex, 16)) ?? [];
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
/** Ticks a second, of the film and of the picture. */
const FILM = 1_000;
const SCALE = 30_000;

function track(id: number, handler: "vide" | "soun", stsz = 0): Uint8Array {
  const entry =
    handler === "vide"
      ? box("avc1", zeros(6), [0, 1], zeros(16), [640 >> 8, 640 & 255, 360 >> 8, 360 & 255], zeros(50), box("avcC", AVCC))
      : box("mp4a", zeros(6), [0, 1], zeros(8), [0, 2, 0, 16], zeros(4), u32(48_000 * 65_536));
  const tables = [box("stts", u32(0, 0)), box("stsc", u32(0, 0)), box("stsz", u32(0, 0, stsz)), box("stco", u32(0, 0))];
  return box(
    "trak",
    box("tkhd", u32(3, 0, 0, id, 0, 0), zeros(16), MATRIX, u32(640 * 65_536, 360 * 65_536)),
    box("edts", box("elst", u32(0, 1, 0, 2_000, 0x10000))),
    box("mdia", box("mdhd", u32(0, 0, 0, SCALE, 0, 0)), box("hdlr", u32(0, 0), Array.from(handler, (letter) => letter.charCodeAt(0)), zeros(13)), box("minf", box("vmhd", zeros(12)), box("stbl", box("stsd", u32(0, 1), entry), ...tables))),
  );
}
const trex = (id: number, length = 0, size = 0, flags = 0): Uint8Array => box("trex", u32(0, id, 1, length, size, flags));
const film = (...inMoov: Uint8Array[]): Uint8Array => join(box("ftyp", Array.from("isom", (letter) => letter.charCodeAt(0)), u32(512)), box("moov", box("mvhd", u32(0, 0, 0, FILM, 0), zeros(80)), ...inMoov));

const NOT_KEY = 0x1_0000;
type F = { size: number; length: number; shift: number; key: boolean };
/** Eight frames a piece: a key, then frames shown out of order, each of a length of its own. */
const frames = (seed: number): F[] => Array.from({ length: 8 }, (_, n) => ({ size: 5 + ((n * 7 + seed) % 11), length: 1_000 + (n % 3), shift: n === 0 ? 2_000 : ((n * 3) % 4) * 1_000 - 1_000, key: n === 0 }));
const dataOf = (list: readonly F[], seed: number): number[] => list.flatMap(({ size }, n) => Array<number>(size).fill((seed * 40 + n) & 255));
const lengthOf = (list: readonly F[]): number => list.reduce((sum, { length }) => sum + length, 0);

/** A run that says everything of each frame. */
const trun = (list: readonly F[], offset: number): Uint8Array => box("trun", u32(0x0100_0f01, list.length, offset), ...list.map(({ size, length, shift, key }) => u32(length, size, key ? 0 : NOT_KEY, shift)));
const tfdt = (time: number): Uint8Array => box("tfdt", u32(0x0100_0000, 0, time));

/** Two pieces as Pixabay's clips have them: counted from the piece. */
function pieces(gap = 0): { bytes: Uint8Array; all: F[]; data: number[][] } {
  const start = 60_000;
  let bytes = join(film(track(1, "vide"), box("mvex", trex(1))), box("sidx", zeros(24)));
  const all: F[] = [];
  const data: number[][] = [];
  for (const n of [0, 1]) {
    const list = frames(n);
    const time = start + lengthOf(all) + n * gap;
    const moof = (offset: number): Uint8Array => box("moof", box("mfhd", u32(0, n + 1)), box("traf", box("tfhd", u32(0x2_0000, 1)), tfdt(time), trun(list, offset)));
    bytes = join(bytes, moof(moof(0).length + 8), box("mdat", dataOf(list, n)));
    all.push(...list);
    list.forEach(({ size }, k) => data.push(Array<number>(size).fill((n * 40 + k) & 255)));
  }
  return { bytes, all, data };
}

/** What the app reads of a film: its size and length, and every frame. */
function read(file: FileSystemSyncAccessHandle) {
  const { width, height, duration } = api.describeAsset(file);
  const demuxer = api.openPartDemuxer(file);
  try {
    const all = Array.from({ length: demuxer.video_sample_count() }, (_, n) => {
      const { data, ptsUs, isKeyframe } = demuxer.read_video_sample(n);
      return { data: Array.from(data), ptsUs, isKeyframe };
    });
    return { width, height, duration, all };
  } finally {
    demuxer.free();
  }
}

function refusal(file: FileSystemSyncAccessHandle): unknown {
  try {
    return api.describeAsset(file);
  } catch (thrown) {
    return (thrown as { detail?: unknown }).detail;
  }
}

/** The times of `all` in microseconds from the first frame shown, frame `held` being shown `gap` ticks longer. */
function timesOf(all: readonly F[], held = -1, gap = 0): number[] {
  let at = 0;
  const shown = all.map(({ length, shift }, n) => {
    const time = at + shift;
    at += length + (n === held ? gap : 0);
    return time;
  });
  const first = Math.min(...shown);
  return shown.map((time) => Math.floor(((time - first) * 1_000_000) / SCALE));
}

describe("a film in pieces", () => {
  it("is refused as it is, and read whole once it has one index: every frame's bytes, time and key mark", () => {
    const { bytes, all, data } = pieces();
    const file = asFile(bytes);
    expect(refusal(file)).toBe("Fragmented");
    expect(giveOneIndex(file)).toBe(true);
    const got = read(file);
    expect(got).toMatchObject({ width: 640, height: 360, duration: Math.round((lengthOf(all) * 1_000) / SCALE) });
    expect(got.all.map((frame) => frame.data)).toEqual(data);
    expect(got.all.map((frame) => frame.ptsUs)).toEqual(timesOf(all));
    expect(got.all.map((frame) => frame.isKeyframe)).toEqual(all.map(({ key }) => key));
  });

  it("keeps its picture where it was: eight bytes change, and the index comes after the end", () => {
    const { bytes } = pieces();
    const file = asFile(bytes);
    giveOneIndex(file);
    const changed = [...bytes.keys()].filter((at) => file.bytes[at] !== bytes[at]);
    const moov = 16;
    expect(changed.every((at) => at >= moov && at < moov + 8)).toBe(true);
    expect(file.bytes.length).toBeGreaterThan(bytes.length);
    expect(giveOneIndex(file), "and that is done once").toBe(false);
  });

  it("with a gap between two pieces shows the frame before it for longer", () => {
    const { bytes, all } = pieces(3_000);
    const file = asFile(bytes);
    expect(giveOneIndex(file)).toBe(true);
    expect(read(file).all.map((frame) => frame.ptsUs)).toEqual(timesOf(all, 7, 3_000));
  });

  it("with sound beside it, data in a row and only what differs said: the picture's frames alone", () => {
    // The sound's part comes first and says no place: the picture's data follows it.
    const sound = [1, 2, 3, 4, 5, 6];
    const picture = [9, 9, 9, 9, 8, 8, 8, 8, 7, 7, 7, 7];
    const moof = (offset: number): Uint8Array =>
      box(
        "moof",
        box("mfhd", u32(0, 1)),
        box("traf", box("tfhd", u32(0, 2)), box("trun", u32(1, 2, offset))),
        // The picture's length comes with its part, its size from the film; the first frame's mark from the run.
        box("traf", box("tfhd", u32(8, 1, 1_000)), box("trun", u32(4, 3, 0))),
      );
    const bytes = join(film(track(2, "soun"), track(1, "vide"), box("mvex", trex(2, 1_024, 3), trex(1, 0, 4, NOT_KEY))), moof(moof(0).length + 8), box("mdat", sound, picture));
    const file = asFile(bytes);
    expect(giveOneIndex(file)).toBe(true);
    const got = read(file);
    expect(got.duration).toBe(100);
    expect(got.all).toEqual([
      { data: [9, 9, 9, 9], ptsUs: 0, isKeyframe: true },
      { data: [8, 8, 8, 8], ptsUs: 33_333, isKeyframe: false },
      { data: [7, 7, 7, 7], ptsUs: 66_666, isKeyframe: false },
    ]);
  });
});

describe("left exactly as it was", () => {
  const whole = pieces().bytes;
  const part = (cut: number): Uint8Array => whole.slice(0, whole.length - cut);
  const list = frames(0);
  const piece = (offset = 0): Uint8Array => box("moof", box("traf", box("tfhd", u32(0x2_0000, 1)), trun(list, offset)));
  it.each([
    ["a film with one index", film(track(1, "vide"))],
    ["one cut off inside its last frames", part(20)],
    ["one cut off inside its last index", part(150)],
    ["one with frames in its first index too", join(film(track(1, "vide", 4), box("mvex", trex(1))), piece())],
    ["one without a picture", join(film(track(1, "soun"), box("mvex", trex(1))), piece())],
    ["one whose frames are said to stand past its end", join(film(track(1, "vide"), box("mvex", trex(1))), piece(10_000))],
    ["one that begins with a frame that needs another", join(film(track(1, "vide"), box("mvex", trex(1))), box("moof", box("traf", box("tfhd", u32(0x2_0000, 1)), trun([{ size: 1, length: 1, shift: 0, key: false }], 0))))],
    ["one that says more frames than it can have", join(film(track(1, "vide"), box("mvex", trex(1))), box("moof", box("traf", box("tfhd", u32(0x2_0000, 1)), box("trun", u32(0x100, 0xffff_ffff)))))],
    ["two films in pieces joined end to end", join(...[0, 1].flatMap(() => [film(track(1, "vide"), box("mvex", trex(1))), piece()]))],
    [
      "one whose sound claims frames without end",
      join(
        film(track(1, "vide"), track(2, "soun"), box("mvex", trex(1), trex(2, 1, 0))),
        box("moof", box("traf", box("tfhd", u32(0x2_0000, 1)), trun(list, 0)), box("traf", box("tfhd", u32(0x2_0000, 2)), ...Array.from({ length: 11 }, () => box("trun", u32(0, 20_000))))),
      ),
    ],
    ["no film at all", Uint8Array.from({ length: 400 }, (_, n) => (n * 37) & 255)],
    ["an empty file", new Uint8Array()],
  ])("%s", (_what, bytes) => {
    const file = asFile(bytes.slice());
    expect(giveOneIndex(file)).toBe(false);
    expect(file.bytes).toEqual(bytes);
  });
});

it("a disk without room for the index says so, and the film is what it was", () => {
  const { bytes } = pieces();
  const file = asFile(bytes, bytes.length + 10);
  expect(() => giveOneIndex(file)).toThrow(expect.objectContaining({ name: "QuotaExceededError" }) as Error);
  expect(file.bytes.slice(0, bytes.length)).toEqual(bytes);
});
