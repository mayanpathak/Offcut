// V6.7 (v6.7implementation D-761, D-762; P352): your own file's import, with
// its metadata, decoder, loudness, digest and storage as doubles. Each limit
// refuses with its reason; the first 180 s are kept as one buffer (left, then
// right) under the first 16 hex digits of its SHA-256; the row holds no name;
// the same music twice is written once; too little room refuses before the
// write; without the flag nothing runs.

import { describe, expect, it } from "vitest";

import type { MusicTrackRow } from "../persistence/schema";
import { OpfsError } from "../persistence/opfs";
import type { Stereo } from "../sound/decode";
import { createImportMusic, type ImportDeps, OWN_KEEP_S, OWN_MAX_MB, OWN_MAX_MIN, OWN_MIN_S } from "./import-music";

const RATE = 48_000;

/** Two planes of `seconds`, the left a ramp and the right its negative, so their order is checked. */
function stereoOf(seconds: number): Stereo {
  const left = Float32Array.from({ length: Math.round(seconds * RATE) }, (_, i) => ((i % 1000) - 500) / 1000);
  return { left, right: left.map((x) => -x) };
}

/** A file of `bytes` and that name; the name must never be read. */
function fileOf(bytes: number, name = "My secret song.mp3"): File {
  return new File([new Uint8Array(Math.min(bytes, 64))], name, { type: "audio/mpeg" });
}

function harness(o: { seconds?: number | null; decoded?: Stereo | Error; body?: number | null; free?: number | null; writeFails?: Error } = {}) {
  const writes: { id: string; planes: Float32Array }[] = [];
  const rows = new Map<string, MusicTrackRow>();
  const calls: string[] = [];
  const deps: ImportDeps = {
    flags: { music: true },
    durationS: () => {
      calls.push("durationS");
      return Promise.resolve(o.seconds === undefined ? 120 : o.seconds);
    },
    decode: () => {
      calls.push("decode");
      const d = o.decoded ?? stereoOf(120);
      return d instanceof Error ? Promise.reject(d) : Promise.resolve(d);
    },
    bodyLufs: (left, right) => {
      calls.push(`body:${String(left.length)}:${String(right.length)}`);
      return Promise.resolve(o.body === undefined ? -14.5 : o.body);
    },
    freeBytes: () => Promise.resolve(o.free === undefined ? 10e9 : o.free),
    sha256: (bytes) => crypto.subtle.digest("SHA-256", bytes),
    write: (id, planes) => {
      if (o.writeFails !== undefined) {
        return Promise.reject(o.writeFails);
      }
      writes.push({ id, planes });
      return Promise.resolve();
    },
    rows: {
      get: (id) => Promise.resolve(rows.get(id)),
      put: (row) => {
        rows.set(row.id, row);
        return Promise.resolve();
      },
    },
    now: () => 1_700_000,
  };
  return { importMusic: createImportMusic(deps), writes, rows, calls, deps };
}

/** A file whose `size` reads as `bytes` (the content stays small). */
function sized(bytes: number): File {
  const file = fileOf(bytes);
  Object.defineProperty(file, "size", { value: bytes });
  return file;
}

describe("the limits (D-761, §8)", () => {
  it("are 40 MB, 10 minutes (TE-55 lowered 15), 5 s and 180 s kept", () => {
    expect([OWN_MAX_MB, OWN_MAX_MIN, OWN_MIN_S, OWN_KEEP_S]).toEqual([40, 10, 5, 180]);
  });

  it("over 40 MB: refused before anything is read", async () => {
    const h = harness();
    expect(await h.importMusic(sized(40 * 1_048_576 + 1))).toEqual({ refused: "too_large" });
    expect(h.calls).toEqual([]);
    expect((await harness().importMusic(sized(40 * 1_048_576)))?.constructor).toBe(Object);
  });

  it("over the limit by its metadata: refused before it is decoded", async () => {
    const h = harness({ seconds: OWN_MAX_MIN * 60 + 0.5 });
    expect(await h.importMusic(fileOf(1000))).toEqual({ refused: "too_long" });
    expect(h.calls).toEqual(["durationS"]);
    expect(await harness({ seconds: OWN_MAX_MIN * 60, decoded: stereoOf(10) }).importMusic(fileOf(1000))).toMatchObject({ known: false });
  });

  it("metadata unreadable, or a file the decoder refuses: could not be read", async () => {
    expect(await harness({ seconds: null }).importMusic(fileOf(1000))).toEqual({ refused: "unreadable" });
    expect(await harness({ seconds: Number.POSITIVE_INFINITY }).importMusic(fileOf(1000))).toEqual({ refused: "unreadable" });
    expect(await harness({ decoded: new Error("EncodingError") }).importMusic(fileOf(1000))).toEqual({ refused: "unreadable" });
  });

  it("under 5 s once decoded: too short; a silent file, whose loudness cannot be measured: could not be read", async () => {
    expect(await harness({ decoded: stereoOf(4.99) }).importMusic(fileOf(1000))).toEqual({ refused: "too_short" });
    expect(await harness({ decoded: stereoOf(5) }).importMusic(fileOf(1000))).toMatchObject({ known: false });
    expect(await harness({ body: null }).importMusic(fileOf(1000))).toEqual({ refused: "unreadable" });
  });
});

describe("what is kept (D-761, D-762)", () => {
  it("the first 180 s, left then right, under the first 16 hex digits of its SHA-256; the row has no name", async () => {
    const h = harness({ decoded: stereoOf(200) });
    const answer = await h.importMusic(fileOf(1000));
    const kept = OWN_KEEP_S * RATE;
    expect(h.calls).toEqual(["durationS", "decode", `body:${String(kept)}:${String(kept)}`]);
    expect(h.writes).toHaveLength(1);
    const [{ id, planes }] = h.writes as [{ id: string; planes: Float32Array }];
    expect(planes.length).toBe(2 * kept);
    const source = stereoOf(200);
    // Sample by sample (a deep compare of 8.6 million values is slow).
    expect(planes.subarray(0, kept).every((x, i) => x === source.left[i])).toBe(true);
    expect(planes.subarray(kept).every((x, i) => x === source.right[i])).toBe(true);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", planes.slice().buffer));
    const hex = [...digest.slice(0, 8)].map((b) => b.toString(16).padStart(2, "0")).join("");
    expect(id).toBe(hex);
    expect(id).toMatch(/^[0-9a-f]{16}$/);
    const row: MusicTrackRow = { id, durationMs: 200_000, bodyLufs: -14.5, addedAt: 1_700_000 };
    expect(answer).toEqual({ track: row, known: false });
    expect(h.rows.get(id)).toEqual(row);
    expect(JSON.stringify([...h.rows.values(), answer])).not.toMatch(/secret|\.mp3/i);
  });

  it("a short file is kept whole", async () => {
    const h = harness({ decoded: stereoOf(30) });
    await h.importMusic(fileOf(1000));
    expect(h.writes[0]?.planes.length).toBe(2 * 30 * RATE);
  });

  it("the same music again (any name) is the track already kept: nothing is written twice", async () => {
    const h = harness();
    const first = await h.importMusic(fileOf(1000, "a.mp3"));
    const again = await h.importMusic(fileOf(1000, "b.m4a"));
    expect(h.writes).toHaveLength(1);
    expect(again).toEqual({ track: (first as { track: MusicTrackRow }).track, known: true });
  });
});

describe("the room (D-761, as the export's)", () => {
  it("too little room refuses before the write, with the export's margin; no answer from the browser is no check", async () => {
    const bytes = 2 * 120 * RATE * 4;
    const short = harness({ free: bytes * 1.2 - 1 });
    expect(await short.importMusic(fileOf(1000))).toEqual({ refused: "no_room" });
    expect(short.writes).toEqual([]);
    expect(short.rows.size).toBe(0);
    expect(await harness({ free: bytes * 1.2 }).importMusic(fileOf(1000))).toMatchObject({ known: false });
    expect(await harness({ free: null }).importMusic(fileOf(1000))).toMatchObject({ known: false });
  });

  it("a write the browser refuses for quota is no room; another failure is thrown; neither leaves a row", async () => {
    const full = harness({ writeFails: new OpfsError("quota", new Error("full")) });
    expect(await full.importMusic(fileOf(1000))).toEqual({ refused: "no_room" });
    expect(full.rows.size).toBe(0);
    const broken = harness({ writeFails: new OpfsError("io", new Error("broken")) });
    await expect(broken.importMusic(fileOf(1000))).rejects.toBeInstanceOf(OpfsError);
    expect(broken.rows.size).toBe(0);
  });
});

describe("without the flag (D-726, D-762)", () => {
  it("nothing is read, decoded, written or stored", async () => {
    const h = harness();
    h.deps.flags = { music: false };
    const off = createImportMusic(h.deps);
    expect(await off(fileOf(1000))).toBeUndefined();
    expect(h.calls).toEqual([]);
    expect(h.writes).toEqual([]);
  });
});
