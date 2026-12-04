// V6.4 (D-586, P261): a short's poster: the time (the first spoken word plus
// 0.5 s on the program's clock), the width (360), the path
// (`sources/<sourceId>/thumbs/<shortId>.jpg`), and the calls in order (drawn,
// then written); nothing for a short not ready, or a cancelled draw.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TimeMap, Transcript } from "../gen/domain";
import type { SourceId } from "../persistence/schema";
import * as clipStore from "../state/clip-store";
import type { ListedShort } from "../state/shorts-store";

const m = vi.hoisted(() => ({
  calls: [] as string[],
  draws: [] as { atMs: number; width: number }[],
  cancelled: false,
}));

vi.mock("../workers/pool", () => ({
  pool: {
    render: {
      drawPoster: (p: { atMs: number; width: number }) => {
        m.calls.push("render.drawPoster");
        m.draws.push(p);
        return Promise.resolve(m.cancelled ? { cancelled: true } : new Blob(["jpeg"], { type: "image/jpeg" }));
      },
    },
  },
}));
vi.mock("../persistence/opfs", () => ({
  paths: { sourceThumb: (id: string, shortId: number) => `sources/${id}/thumbs/${String(shortId)}.jpg` },
  writePoster: (path: string, blob: Blob) => {
    m.calls.push(`opfs.writePoster:${path}:${blob.type}`);
    return Promise.resolve();
  },
}));

const { drawShortPoster, posterAtMs, POSTER_WIDTH } = await import("./short-poster");

const words = (...starts: number[]) => ({ words: starts.map((start_ms) => ({ text: "w", start_ms, end_ms: start_ms + 200 })) }) as unknown as Transcript;
const identity = (ms: number) => ({ segments: [{ kind: "source", src: { start: 0, end: ms } }] }) as unknown as TimeMap;
/** A map with the first second cut: the program starts at the recording's 1 s. */
const cutFirstSecond = (ms: number) => ({ segments: [{ kind: "source", src: { start: 1_000, end: ms } }] }) as unknown as TimeMap;
const ROW = { sourceId: "s1" as SourceId, shortId: 2, clipId: "short-2" } as unknown as ListedShort;

function readyClip(clipId: string, transcript: Transcript, timeMap: TimeMap): void {
  clipStore.useClipStore.setState({ status: "ready", clipId: clipId as never, transcript, timeMap });
}

beforeEach(() => {
  m.calls.length = 0;
  m.draws.length = 0;
  m.cancelled = false;
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
});

describe("posterAtMs (D-586)", () => {
  it("is the first spoken word's start plus 0.5 s, on the program's clock", () => {
    expect(posterAtMs(words(1_200, 3_000), identity(30_000))).toBe(1_700);
    expect(posterAtMs(words(1_200, 3_000), cutFirstSecond(30_000))).toBe(700);
  });

  it("with no word, the program's start plus the lead; never past the program's end", () => {
    expect(posterAtMs(words(), identity(30_000))).toBe(500);
    expect(posterAtMs(words(29_900), identity(30_000))).toBe(30_000 - 34);
  });
});

describe("drawShortPoster (D-586)", () => {
  it("draws at the poster's time, 360 wide, then writes it to the source's thumbs, and gives its path", async () => {
    readyClip("short-2", words(1_200), identity(30_000));
    expect(await drawShortPoster(ROW)).toEqual({ posterPath: "sources/s1/thumbs/2.jpg" });
    expect(m.draws).toEqual([{ atMs: 1_700, width: 360 }]);
    expect(POSTER_WIDTH).toBe(360);
    expect(m.calls).toEqual(["render.drawPoster", "opfs.writePoster:sources/s1/thumbs/2.jpg:image/jpeg"]);
  });

  it("nothing for a short that is not the clip ready in the store, or a cancelled draw", async () => {
    readyClip("short-9", words(1_200), identity(30_000));
    expect(await drawShortPoster(ROW)).toEqual({});
    expect(m.calls).toEqual([]);
    readyClip("short-2", words(1_200), identity(30_000));
    m.cancelled = true;
    expect(await drawShortPoster(ROW)).toEqual({});
    expect(m.calls).toEqual(["render.drawPoster"]);
  });
});

describe("posterAtMs with a path (V6.5, D-644)", () => {
  it("takes the first time a face was found from the lead to 3 s after it, on the program's clock", () => {
    // The lead is 1,700 on the recording's clock.
    expect(posterAtMs(words(1_200), identity(30_000), [400, 1_500, 2_400, 3_000])).toBe(2_400);
    expect(posterAtMs(words(1_200), cutFirstSecond(30_000), [2_400])).toBe(1_400);
    expect(posterAtMs(words(1_200), identity(30_000), [1_700])).toBe(1_700);
    expect(posterAtMs(words(1_200), identity(30_000), [4_700])).toBe(4_700);
  });

  it("with no face found in that time, or no times at all, it is the time of V6.4; never past the program's end", () => {
    expect(posterAtMs(words(1_200), identity(30_000), [])).toBe(1_700);
    expect(posterAtMs(words(1_200), identity(30_000), [200, 1_699, 4_701, 9_000])).toBe(1_700);
    expect(posterAtMs(words(29_000), identity(30_000), [29_990])).toBe(30_000 - 34);
  });
});
