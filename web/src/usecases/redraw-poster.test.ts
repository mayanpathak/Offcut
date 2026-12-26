// V6.5 (P286; v6.5implementation D-644): a card's poster drawn again once
// the short's path is known: the short loaded as an opened short, the poster
// drawn, the session and the audio let go of, the row's mark taken off and
// the card told; and in every other case (somebody at work, no record, a
// step that fails, a stop) the poster and its mark as they were, silently,
// with the clip store empty again.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceId } from "../persistence/schema";
import { useBrandStore } from "../state/brand-store";
import * as clipStore from "../state/clip-store";
import { type ListedShort, useShortsStore } from "../state/shorts-store";

type Fakes = {
  calls: string[];
  records: Map<string, unknown>;
  transcripts: Map<string, unknown>;
  edits: Map<string, unknown>;
  rows: unknown[];
  /** What the load does: "ready" (as an opened short ends), "throws", or a function run while it loads. */
  load: "ready" | "throws" | (() => void);
  loaded: unknown[];
  /** What the poster's draw gives. */
  drawn: { posterPath?: string };
  listFails: boolean;
};

const m = vi.hoisted(
  (): Fakes => ({
  calls: [],
  records: new Map(),
  transcripts: new Map(),
  edits: new Map(),
  rows: [],
  load: "ready",
  loaded: [],
  drawn: { posterPath: "sources/s1/thumbs/2.jpg" },
  listFails: false,
  }),
);

vi.mock("../persistence/clips-repo", () => ({ get: (clipId: string) => Promise.resolve(m.records.get(clipId)) }));
vi.mock("../persistence/transcript-repo", () => ({ get: (clipId: string) => Promise.resolve(m.transcripts.get(clipId)) }));
vi.mock("../persistence/edits-repo", () => ({ get: (clipId: string) => Promise.resolve(m.edits.get(clipId)) }));
vi.mock("../persistence/shorts-repo", () => ({
  listBySource: () => (m.listFails ? Promise.reject(new Error("no database")) : Promise.resolve(m.rows)),
  posterRedrawn: (id: string, shortId: number, path: string) => {
    m.calls.push(`repo.posterRedrawn:${id}:${String(shortId)}:${path}`);
    return Promise.resolve(true);
  },
}));
vi.mock("../workers/pool", () => ({
  pool: {
    render: {
      closeSession: () => {
        m.calls.push("render.closeSession");
        return Promise.resolve();
      },
    },
    audio: { notify: (name: string) => m.calls.push(`audio.notify:${name}`) },
  },
}));
vi.mock("./load-prepared", () => ({
  loadPrepared: (clipId: string, p: unknown, run: { audioStarted: boolean; sessionOpened: boolean }) => {
    m.calls.push(`load:${clipId}:${clipStore.useClipStore.getState().status}`);
    m.loaded.push(p);
    run.audioStarted = true;
    if (m.load === "throws") {
      return Promise.reject(new Error("the voice is gone"));
    }
    if (typeof m.load === "function") {
      m.load();
      return Promise.reject(new Error("stopped"));
    }
    run.sessionOpened = true;
    clipStore.ready({ transcript: {}, prosody: {}, events: [], timeMap: {}, prog48: new Float32Array(1) } as never);
    return Promise.resolve();
  },
}));
vi.mock("./short-poster", () => ({
  drawShortPoster: (row: { shortId: number }) => {
    m.calls.push(`poster:${String(row.shortId)}:${clipStore.useClipStore.getState().status}`);
    return Promise.resolve(m.drawn);
  },
}));

// V6.10 (P552): the brand; off, as every case below but its own has it.
const flags = vi.hoisted(() => ({ brand_kit: false }));
vi.mock("../config/features", async (original) => {
  const real = await original<typeof import("../config/features")>();
  return {
    ...real,
    FEATURES: {
      ...real.FEATURES,
      get brand_kit() {
        return flags.brand_kit;
      },
    },
  };
});

const { redrawPoster, stalePosters } = await import("./redraw-poster");

const SOURCE = "s1" as SourceId;
const ROW = { sourceId: SOURCE, shortId: 2, clipId: "clip-2", state: "ready", kept: true, deleted: false, spec: {}, posterPath: "sources/s1/thumbs/2.jpg" } as unknown as ListedShort;
const signal = () => new AbortController().signal;
const status = () => clipStore.useClipStore.getState().status;

beforeEach(() => {
  m.calls.length = 0;
  m.records.clear();
  m.transcripts.clear();
  m.edits.clear();
  m.rows = [];
  m.load = "ready";
  m.loaded.length = 0;
  m.drawn = { posterPath: "sources/s1/thumbs/2.jpg" };
  m.listFails = false;
  m.records.set("clip-2", { clipInfo: { duration: 30_000 }, short: { assembly: { parts: [2] }, partFiles: ["part-2"], sourceKey: "kept out" } });
  m.transcripts.set("clip-2", { transcript: { words: [] } });
  clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
  useShortsStore.getState().clear();
  useShortsStore.getState().setRows(SOURCE, [ROW]);
});

describe("redrawPoster (D-644)", () => {
  it("loads the short as an opened short, draws its poster, lets go, takes the mark off and tells the card", async () => {
    const before = Date.now();
    expect(await redrawPoster(ROW, signal())).toBe(true);
    expect(m.calls).toEqual([
      "load:clip-2:processing",
      "poster:2:ready",
      "render.closeSession",
      "audio.notify:release",
      "repo.posterRedrawn:s1:2:sources/s1/thumbs/2.jpg",
    ]);
    // The short's shape, its parts, its stored transcript and the store's edit: nothing else of its record.
    expect(m.loaded[0]).toMatchObject({ clipInfo: { duration: 30_000 }, short: { assembly: { parts: [2] }, partFiles: ["part-2"] }, transcript: { words: [] } });
    expect((m.loaded[0] as { short: object }).short).not.toHaveProperty("sourceKey");
    expect(status()).toBe("idle");
    const row = useShortsStore.getState().rows[0];
    expect(row).toMatchObject({ shortId: 2, kept: true, posterPath: "sources/s1/thumbs/2.jpg" });
    expect(row?.posterDrawn).toBeGreaterThanOrEqual(before);
    // Nobody is shown the short.
    expect(useShortsStore.getState().open).toBeNull();
  });

  it("the short's own edit is the one loaded", async () => {
    m.edits.set("clip-2", { editState: { placement: 0.4 } });
    await redrawPoster(ROW, signal());
    expect(m.loaded[0]).toMatchObject({ edit: { placement: 0.4 } });
  });

  it("does nothing while a clip is at work, after its signal, or for a short with no record or no transcript", async () => {
    clipStore.begin("clip-9" as never, "user");
    expect(await redrawPoster(ROW, signal())).toBe(false);
    expect(clipStore.useClipStore.getState().clipId).toBe("clip-9");
    clipStore.useClipStore.setState(clipStore.useClipStore.getInitialState(), true);
    const gone = new AbortController();
    gone.abort();
    expect(await redrawPoster(ROW, gone.signal)).toBe(false);
    m.transcripts.clear();
    expect(await redrawPoster(ROW, signal())).toBe(false);
    m.transcripts.set("clip-2", { transcript: { words: [] } });
    m.records.set("clip-2", { clipInfo: { duration: 1 } });
    expect(await redrawPoster(ROW, signal())).toBe(false);
    expect(m.calls).toEqual([]);
    expect(status()).toBe("idle");
  });

  it("a load that fails leaves the poster and its mark, lets go, and empties the clip store", async () => {
    m.load = "throws";
    expect(await redrawPoster(ROW, signal())).toBe(false);
    expect(m.calls).toEqual(["load:clip-2:processing", "render.closeSession", "audio.notify:release"]);
    expect(status()).toBe("idle");
    expect(useShortsStore.getState().rows[0]?.posterDrawn).toBeUndefined();
  });

  it("stopped while it loads, it draws nothing and lets go", async () => {
    const stop = new AbortController();
    m.load = () => {
      stop.abort();
    };
    expect(await redrawPoster(ROW, stop.signal)).toBe(false);
    expect(m.calls).toEqual(["load:clip-2:processing", "render.closeSession", "audio.notify:release"]);
    expect(status()).toBe("idle");
  });

  it("a poster that could not be drawn keeps its mark", async () => {
    m.drawn = {};
    expect(await redrawPoster(ROW, signal())).toBe(false);
    expect(m.calls).toEqual(["load:clip-2:processing", "poster:2:ready", "render.closeSession", "audio.notify:release"]);
    expect(status()).toBe("idle");
  });
});

describe("stalePosters", () => {
  it("is the ready, kept-on-the-list shorts whose row says so; none when the store cannot be read", async () => {
    m.rows = [
      { shortId: 0, state: "ready", deleted: false, posterStale: true },
      { shortId: 1, state: "ready", deleted: false },
      { shortId: 2, state: "ready", deleted: true, posterStale: true },
      { shortId: 3, state: "failed", deleted: false, posterStale: true },
      { shortId: 4, state: "ready", deleted: false, posterStale: true },
    ];
    expect([...(await stalePosters(SOURCE))]).toEqual([0, 4]);
    m.listFails = true;
    expect([...(await stalePosters(SOURCE))]).toEqual([]);
  });
});

describe("V6.10 (P552, D-1128): a poster drawn with another brand", () => {
  const RED = '{"main":"#ff8877"}';
  it("is stale too, only with the flag; a row that names none had none", async () => {
    m.rows = [
      { shortId: 0, state: "ready", deleted: false },
      { shortId: 1, state: "ready", deleted: false, posterBrand: RED },
      { shortId: 2, state: "ready", deleted: false, posterBrand: "" },
      { shortId: 3, state: "copied", deleted: false },
      { shortId: 4, state: "ready", deleted: true },
    ];
    useBrandStore.setState({ drawn: { main: "#ff8877" } });
    expect([...(await stalePosters(SOURCE))]).toEqual([]);
    flags.brand_kit = true;
    expect([...(await stalePosters(SOURCE))]).toEqual([0, 2]);
    // The logo is never in a poster.
    useBrandStore.setState({ drawn: { main: "#ff8877", logo: { sha16: "00112233445566aa", w: 200, h: 60, corner: "top_left" } } });
    expect([...(await stalePosters(SOURCE))]).toEqual([0, 2]);
    useBrandStore.setState({ drawn: null });
    expect([...(await stalePosters(SOURCE))]).toEqual([1]);
    flags.brand_kit = false;
  });
});
