// V6.5 (P286; v6.5implementation D-644, the founder's F-6): the poster of a
// framed short is taken where its stored path found a face, within 3 s after
// the time of V6.4; with `vision` off, no path, a path with no key or a file
// that cannot be read it is drawn at the time of V6.4. And the first-run
// note's state (D-647): on while the worker says the files are fetched for
// the first time, off when the call ends, however it ends.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TimeMap, Transcript } from "../gen/domain";
import type { SourceId } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import type { ListedShort } from "../state/shorts-store";
import { useVisionStore } from "../state/vision-store";

type Fakes = {
  flags: { vision: boolean };
  draws: { atMs: number; width: number }[];
  stored: unknown;
  reads: string[];
  readFails: boolean;
  /** The warm call in flight: its progress and its end, in the test's hands (a slow fetch). */
  warm: { progress: () => void; end: (ok: boolean) => void } | undefined;
  warms: number;
};

const m = vi.hoisted((): Fakes => ({ flags: { vision: true }, draws: [], stored: undefined, reads: [], readFails: false, warm: undefined, warms: 0 }));

vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../workers/pool", () => ({
  pool: {
    render: {
      drawPoster: (p: { atMs: number; width: number }) => {
        m.draws.push(p);
        return Promise.resolve(new Blob(["jpeg"], { type: "image/jpeg" }));
      },
    },
    vision: {
      warm: (_p: unknown, o: { onProgress?: (p: unknown) => void }) => {
        m.warms += 1;
        return new Promise((resolve, reject) => {
          m.warm = {
            progress: () => o.onProgress?.({ type: "progress", stage: "model", done: 0, total: 1 }),
            end: (ok) => {
              if (ok) {
                resolve({ ready: true, fetched: true });
              } else {
                reject(new Error("the worker is gone"));
              }
            },
          };
        });
      },
    },
  },
}));
vi.mock("../persistence/opfs", () => ({
  paths: { sourceThumb: (id: string, shortId: number) => `sources/${id}/thumbs/${String(shortId)}.jpg` },
  writePoster: () => Promise.resolve(),
}));
vi.mock("../persistence/frame-store", () => ({
  read: (clipId: string) => {
    m.reads.push(clipId);
    return m.readFails ? Promise.reject(new Error("no file system")) : Promise.resolve(m.stored);
  },
}));

const { drawShortPoster } = await import("./short-poster");
const { warmVision } = await import("./frame-clip");

const words = (...starts: number[]) => ({ words: starts.map((start_ms) => ({ text: "w", start_ms, end_ms: start_ms + 200 })) }) as unknown as Transcript;
const identity = (ms: number) => ({ segments: [{ kind: "source", src: { start: 0, end: ms } }] }) as unknown as TimeMap;
const ROW = { sourceId: "s1" as SourceId, shortId: 2, clipId: "short-2" } as unknown as ListedShort;
const KEY = { at: 0, cx: 0.4, cut: true };

beforeEach(() => {
  m.flags.vision = true;
  m.draws.length = 0;
  m.stored = undefined;
  m.reads.length = 0;
  m.readFails = false;
  m.warm = undefined;
  m.warms = 0;
  useVisionStore.getState().setFirstRun(false);
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
  clipStore.useClipStore.setState({ status: "ready", clipId: "short-2" as never, transcript: words(1_200), timeMap: identity(30_000) });
});

describe("drawShortPoster with a path (D-644)", () => {
  it("draws where the short's path first found a face within 3 s after the time of V6.4", async () => {
    m.stored = { keys: [KEY], outcome: "ok", found: [300, 2_600, 3_400] };
    expect(await drawShortPoster(ROW)).toEqual({ posterPath: "sources/s1/thumbs/2.jpg" });
    expect(m.reads).toEqual(["short-2"]);
    expect(m.draws).toEqual([{ atMs: 2_600, width: 360 }]);
  });

  it.each<[string, () => void]>([
    ["the path found no face in that time", () => (m.stored = { keys: [KEY], outcome: "ok", found: [300, 9_000] })],
    ["the path has no key (nothing to follow)", () => (m.stored = { keys: [], outcome: "ok", found: [2_600] })],
    ["the short has no stored path", () => (m.stored = undefined)],
    ["its file cannot be read", () => (m.readFails = true)],
  ])("draws at the time of V6.4 when %s", async (_why, given) => {
    given();
    expect(await drawShortPoster(ROW)).toEqual({ posterPath: "sources/s1/thumbs/2.jpg" });
    expect(m.draws).toEqual([{ atMs: 1_700, width: 360 }]);
  });

  it("with `vision` off the path's file is not even read", async () => {
    m.flags.vision = false;
    m.stored = { keys: [KEY], outcome: "ok", found: [2_600] };
    await drawShortPoster(ROW);
    expect(m.reads).toEqual([]);
    expect(m.draws).toEqual([{ atMs: 1_700, width: 360 }]);
  });
});

describe("the first-run note's state (D-647)", () => {
  const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

  it("is on from the worker's word that the files are fetched for the first time until the fetch ends", async () => {
    warmVision();
    expect(m.warms).toBe(1);
    // A warm cache says nothing: no note.
    expect(useVisionStore.getState().firstRun).toBe(false);
    m.warm?.progress();
    expect(useVisionStore.getState().firstRun).toBe(true);
    // The fetch is slow: the note stays.
    await settled();
    expect(useVisionStore.getState().firstRun).toBe(true);
    m.warm?.end(true);
    await settled();
    expect(useVisionStore.getState().firstRun).toBe(false);
  });

  it("is taken back when the fetch fails, and never shown with `vision` off", async () => {
    warmVision();
    m.warm?.progress();
    m.warm?.end(false);
    await settled();
    expect(useVisionStore.getState().firstRun).toBe(false);
    m.flags.vision = false;
    warmVision();
    expect(m.warms).toBe(1);
  });
});
