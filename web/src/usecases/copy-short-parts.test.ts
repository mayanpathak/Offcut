// V6.4 (P259; D-583, D-593, D-601, D-603, A-21): the parts of every short
// copied from the long video while it is in hand, with fake workers: the
// calls in order, no clip-store call, the short's record keyed by its
// source, the room asked for, a failed copy on that short only, a file that
// can no longer be read, and "Continue with the shorts already kept".

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { Assembly, ClipId, ClipInfo, PartFile, SourceInfo, SourceSpan } from "../gen/domain";
import type { SourceId, SourceRecord } from "../persistence/schema";
import { useClipStore } from "../state/clip-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";
import type { Run } from "./pipeline-steps";

const m = vi.hoisted(() => ({
  calls: [] as string[],
  puts: [] as unknown[],
  updates: [] as { shortId: number; change: Record<string, unknown> }[],
  removedRows: [] as number[],
  removedDirs: [] as string[],
  free: null as number | null,
  /** The remux answer for a short's clip id (by default, a copied file). */
  remux: new Map<string, () => Promise<unknown>>(),
}));

vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  return {
    pool: {
      render: {
        shortClipInfo: () => {
          m.calls.push("render.shortClipInfo");
          return Promise.resolve({ duration: 30_000 });
        },
        planPartFiles: (p: { assembly: Assembly }) => {
          m.calls.push("render.planPartFiles");
          // Each part widened by 1 s either side: what the copy handle does.
          return Promise.resolve(p.assembly.parts.map((part) => ({ start: part.src.start - 1_000, end: part.src.end + 1_000 })));
        },
      },
      media: {
        // V6.6b (QT31): an AV1 or VP9 source's parts.
        convertRange: (p: { clipId: string; part: number; span: SourceSpan }) => {
          m.calls.push(`media.convertRange:${p.clipId}:${String(p.part)}`);
          return Promise.resolve({ file: { covers: p.span, starts_at: p.span.start, path: `clips/${p.clipId}/parts/${String(p.part)}.mp4` }, bytes: 4_000 });
        },
        remuxRange: (p: { clipId: string; part: number; span: SourceSpan }) => {
          m.calls.push(`media.remuxRange:${p.clipId}:${String(p.part)}`);
          const answer = m.remux.get(p.clipId);
          if (answer !== undefined) {
            return answer();
          }
          return Promise.resolve({ file: { covers: p.span, starts_at: p.span.start, path: `clips/${p.clipId}/parts/${String(p.part)}.mp4` }, bytes: 1_000 });
        },
      },
    },
    WorkerCallError: rpc.WorkerCallError,
  };
});
vi.mock("../persistence/clips-repo", () => ({
  put: (record: unknown) => {
    m.calls.push("clipsRepo.put");
    m.puts.push(record);
    return Promise.resolve();
  },
  hashPrefix: () => {
    m.calls.push("clipsRepo.hashPrefix");
    return Promise.resolve("from-file");
  },
  toBytes: (n: number) => n,
}));
vi.mock("../persistence/opfs", () => ({
  freeBytes: () => Promise.resolve(m.free),
  remove: (path: string) => {
    m.removedDirs.push(path);
    return Promise.resolve();
  },
  paths: { clipDir: (id: string) => `clips/${id}` },
  OpfsError: class OpfsError extends Error {},
}));
vi.mock("../persistence/shorts-repo", () => ({
  updateState: (_id: string, shortId: number, change: Record<string, unknown>) => {
    m.updates.push({ shortId, change });
    return Promise.resolve(undefined);
  },
  removeRow: (_id: string, shortId: number) => {
    m.removedRows.push(shortId);
    return Promise.resolve();
  },
}));

const { convertedBytesPerMs, copyShortParts, copyRoomBytes, copySourceShorts, isConverted, keepCopiedOnly, POSTER_ROOM_BYTES, rowsToCopy } =
  await import("./copy-short-parts");
const { WorkerCallError } = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");

const SOURCE = "s1" as SourceId;
const span = (start: number, end: number) => ({ start, end }) as unknown as SourceSpan;
const assembly = (...parts: [number, number][]) => ({ source_duration: 600_000, parts: parts.map(([a, b]) => ({ src: span(a, b), role: "body" })) }) as unknown as Assembly;
/** 600 s of video in 60 MB: 100 bytes a millisecond. */
const RECORD = {
  sourceId: SOURCE,
  sourceInfo: { duration: 600_000 } as SourceInfo,
  sourceBytes: 60_000_000,
  sourceHashPrefix: "source-prefix",
} as unknown as SourceRecord;
const file = new Blob([new Uint8Array(8)]);

function row(shortId: number, a: Assembly, state: ListedShort["state"] = "queued"): ListedShort {
  return {
    sourceId: SOURCE,
    shortId,
    spec: { id: shortId, assembly: a },
    clipId: `clip-${String(shortId)}`,
    state,
    kept: false,
    deleted: false,
  } as unknown as ListedShort;
}

const clipId = (id: string) => ({ clipId: id } as unknown as { clipId: ClipId }).clipId;
const run = (): Run => ({ stage: "probe_audio", sessionOpened: false, audioStarted: false });

beforeEach(() => {
  m.calls.length = 0;
  m.puts.length = 0;
  m.updates.length = 0;
  m.removedRows.length = 0;
  m.removedDirs.length = 0;
  m.free = null;
  m.remux.clear();
  useShortsStore.getState().clear();
});

describe("copyShortParts", () => {
  it("copies one file per planned span, then writes the record keyed by the source, with no clip-store call (A-21)", async () => {
    const before = useClipStore.getState();
    const signal = new AbortController().signal;
    const copied = await copyShortParts(
      { sourceKey: SOURCE, sourceInfo: RECORD.sourceInfo, assembly: assembly([10_000, 20_000], [40_000, 50_000]), sourceHashPrefix: "source-prefix" },
      file,
      clipId("clip-0"),
      { run: run(), signal },
    );
    expect(m.calls).toEqual(["render.shortClipInfo", "render.planPartFiles", "media.remuxRange:clip-0:0", "media.remuxRange:clip-0:1", "clipsRepo.put"]);
    expect(useClipStore.getState()).toBe(before);
    expect("files" in copied && copied.files.map((f: PartFile) => f.path)).toEqual(["clips/clip-0/parts/0.mp4", "clips/clip-0/parts/1.mp4"]);
    const record = m.puts[0] as { clipId: string; sourceHashPrefix: string; sourceBytes: number; short: Record<string, unknown> };
    expect(record.clipId).toBe("clip-0");
    expect(record.sourceHashPrefix).toBe("source-prefix");
    expect(record.sourceBytes).toBe(2_000);
    expect(record.short.sourceKey).toBe("s1");
    expect("sourceClip" in record.short).toBe(false);
  });

  it("gives the short's ClipInfo to onInfo before any part is copied", async () => {
    const seen: string[] = [];
    await copyShortParts({ sourceKey: SOURCE, sourceInfo: RECORD.sourceInfo, assembly: assembly([10_000, 20_000]) }, file, clipId("clip-0"), {
      run: run(),
      signal: new AbortController().signal,
      onInfo: (info: ClipInfo) => seen.push(`info ${String(info.duration)} after ${String(m.calls.length)} calls`),
    });
    expect(seen).toEqual(["info 30000 after 1 calls"]);
    // No prefix given: made from the file.
    expect(m.calls).toContain("clipsRepo.hashPrefix");
  });

  it("a source that cannot be read is the value it gave, and no record is written", async () => {
    m.remux.set("clip-0", () => Promise.resolve({ failed: "E_SOURCE_READ", detail: "Read" }));
    const result = await copyShortParts({ sourceKey: SOURCE, sourceInfo: RECORD.sourceInfo, assembly: assembly([10_000, 20_000]) }, file, clipId("clip-0"), {
      run: run(),
      signal: new AbortController().signal,
    });
    expect(result).toEqual({ failed: "E_SOURCE_READ", detail: "Read" });
    expect(m.puts).toEqual([]);
  });
});

describe("the copying stage", () => {
  it("D-593: the room is the planned spans at the source's bytes per ms, three sound files per short, and the posters", () => {
    // Two shorts: 12 s copied for a 10 s part; 24 s copied for two 10 s parts.
    const needed = copyRoomBytes(RECORD, [
      { spans: [span(9_000, 21_000)], parts: [span(10_000, 20_000)] },
      { spans: [span(39_000, 51_000), span(59_000, 71_000)], parts: [span(40_000, 50_000), span(60_000, 70_000)] },
    ]);
    expect(needed).toBe(POSTER_ROOM_BYTES + 36_000 * 100 + 3 * 4 * 48 * 30_000);
  });

  it("copies each short still queued in list order, and marks each row copied", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(1, assembly([40_000, 50_000])), row(0, assembly([10_000, 20_000])), row(2, assembly([70_000, 80_000]), "copied")]);
    const outcome = await copySourceShorts(RECORD, file, new AbortController().signal);
    expect(outcome).toEqual({ kind: "copied", copied: 2, failed: 0 });
    expect(m.calls.filter((c) => c.startsWith("media.remuxRange"))).toEqual(["media.remuxRange:clip-0:0", "media.remuxRange:clip-1:0"]);
    expect(m.updates).toEqual([
      { shortId: 0, change: { state: "copied" } },
      { shortId: 1, change: { state: "copied" } },
    ]);
    expect(useShortsStore.getState().rows.map((r) => r.state)).toEqual(["copied", "copied", "copied"]);
    // The source's prefix is the record's: the file is not hashed again for each short.
    expect(m.calls).not.toContain("clipsRepo.hashPrefix");
  });

  it("D-593: too little room copies nothing and says how much is needed", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, assembly([10_000, 20_000]))]);
    const needed = POSTER_ROOM_BYTES + 12_000 * 100 + 3 * 4 * 48 * 10_000;
    m.free = needed - 1;
    expect(await copySourceShorts(RECORD, file, new AbortController().signal)).toEqual({ kind: "storage_low", neededBytes: needed });
    expect(m.calls.filter((c) => c.startsWith("media.remuxRange"))).toEqual([]);
    m.free = needed;
    expect((await copySourceShorts(RECORD, file, new AbortController().signal)).kind).toBe("copied");
  });

  it("D-603: a copy that fails is that short's failure only; the others are copied", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, assembly([10_000, 20_000])), row(1, assembly([40_000, 50_000])), row(2, assembly([70_000, 80_000]))]);
    m.remux.set("clip-1", () => Promise.reject(new WorkerCallError({ code: "E_MUX", stage: "probe_audio", retryable: false })));
    m.remux.set("clip-2", () => Promise.resolve({ failed: "E_SOURCE_AUDIO", detail: "Malformed" }));
    const outcome = await copySourceShorts(RECORD, file, new AbortController().signal);
    expect(outcome).toEqual({ kind: "copied", copied: 1, failed: 2 });
    expect(useShortsStore.getState().rows.map((r) => [r.state, r.failure])).toEqual([
      ["copied", undefined],
      ["failed", "E_SOURCE_PART_COPY"],
      ["failed", "E_SOURCE_PART_COPY"],
    ]);
  });

  it("a file that can no longer be read stops the stage: what was copied stays, the rest stays queued", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, assembly([10_000, 20_000])), row(1, assembly([40_000, 50_000])), row(2, assembly([70_000, 80_000]))]);
    m.remux.set("clip-1", () => Promise.resolve({ failed: "E_SOURCE_READ", detail: "Read" }));
    expect(await copySourceShorts(RECORD, file, new AbortController().signal)).toEqual({ kind: "file_unreadable", detail: "Read" });
    expect(useShortsStore.getState().rows.map((r) => r.state)).toEqual(["copied", "queued", "queued"]);
    expect(rowsToCopy(useShortsStore.getState().rows).map((r) => r.shortId)).toEqual([1, 2]);
  });

  it("a cancel stops it between shorts, and nothing more is marked", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, assembly([10_000, 20_000])), row(1, assembly([40_000, 50_000]))]);
    const controller = new AbortController();
    m.remux.set("clip-0", () => {
      controller.abort();
      return Promise.resolve({ file: { path: "clips/clip-0/parts/0.mp4" }, bytes: 1 });
    });
    expect(await copySourceShorts(RECORD, file, controller.signal)).toEqual({ kind: "stopped" });
    expect(m.updates).toEqual([]);
    expect(m.puts).toEqual([]);
  });
});

describe("D-601: Continue with the shorts already kept", () => {
  it("drops the rows not yet copied, with what a stopped copy left of their parts, and keeps the others", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, assembly([1, 2]), "copied"), row(1, assembly([1, 2]), "failed"), row(2, assembly([1, 2])), row(3, assembly([1, 2]))]);
    expect(await keepCopiedOnly(SOURCE)).toBe(2);
    expect(m.removedRows).toEqual([2, 3]);
    expect(m.removedDirs).toEqual(["clips/clip-2", "clips/clip-3"]);
    expect(useShortsStore.getState().rows.map((r) => r.shortId)).toEqual([0, 1]);
  });

  it("with none copied, nothing changes", async () => {
    useShortsStore.getState().setRows(SOURCE, [row(0, assembly([1, 2]), "failed"), row(1, assembly([1, 2]))]);
    expect(await keepCopiedOnly(SOURCE)).toBe(0);
    expect(m.removedRows).toEqual([]);
    expect(useShortsStore.getState().rows).toHaveLength(2);
  });
});

describe("V6.6b (QT31): an AV1 or VP9 long video", () => {
  const AV1 = { duration: 600_000, video_codec: "av1", display_width: 1280, display_height: 720 } as SourceInfo;

  it("converts each planned span where an H.264 source's are copied, and keeps the record as today's", async () => {
    const copied = await copyShortParts(
      { sourceKey: SOURCE, sourceInfo: AV1, assembly: assembly([10_000, 20_000], [40_000, 50_000]), sourceHashPrefix: "source-prefix" },
      file,
      clipId("clip-0"),
      { run: run(), signal: new AbortController().signal },
    );
    expect(m.calls).toEqual(["render.shortClipInfo", "render.planPartFiles", "media.convertRange:clip-0:0", "media.convertRange:clip-0:1", "clipsRepo.put"]);
    expect("files" in copied && copied.files.map((f: PartFile) => f.path)).toEqual(["clips/clip-0/parts/0.mp4", "clips/clip-0/parts/1.mp4"]);
    expect((m.puts[0] as { sourceBytes: number }).sourceBytes).toBe(8_000);
  });

  it("only AV1 and VP9 are converted", () => {
    for (const codec of ["av1", "vp9"] as const) {
      expect(isConverted({ video_codec: codec })).toBe(true);
    }
    for (const codec of ["h264", "hevc", "pro_res", "other"] as const) {
      expect(isConverted({ video_codec: codec })).toBe(false);
    }
  });

  it("the room adds the conversion's rate to the source's bytes per ms", () => {
    const record = { ...RECORD, sourceInfo: AV1 };
    const needed = copyRoomBytes(record, [{ spans: [span(9_000, 21_000)], parts: [span(10_000, 20_000)] }]);
    // 720p: 10 Mb/s x (1280 x 720) / (1920 x 1080) = 4,444,444 b/s, 555.6 bytes a ms.
    expect(convertedBytesPerMs(AV1)).toBeCloseTo(4_444_444 / 8 / 1000, 3);
    expect(needed).toBe(Math.ceil(POSTER_ROOM_BYTES + 12_000 * (100 + convertedBytesPerMs(AV1)) + 3 * 4 * 48 * 10_000));
    expect(convertedBytesPerMs({ display_width: 320, display_height: 180 } as unknown as SourceInfo)).toBe(2_000_000 / 8 / 1000);
    expect(convertedBytesPerMs({ display_width: 7680, display_height: 4320 } as unknown as SourceInfo)).toBe(40_000_000 / 8 / 1000);
  });
});
