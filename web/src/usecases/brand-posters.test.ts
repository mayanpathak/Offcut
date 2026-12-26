// The pictures of the list after the brand has moved (v6.10implementation D-1128, §6.5 step 5; P552). The real
// `apply-brand.ts`, pass (`frame-existing.ts`), queue (`prepare-shorts.ts`), redraw and poster, over a stand-in for
// the device's rows and for the render worker, which notes which brand each picture was drawn with.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { SourceId } from "../persistence/schema";
import type { BrandKit } from "../state/brand-store";
import type { ListedShort } from "../state/shorts-store";

const m = vi.hoisted(() => ({
  flags: { brand_kit: true, vision: true, ai_plan: false, shorts_control: false },
  /** The device's rows, by the short's id. */
  rows: new Map<number, Record<string, unknown>>(),
  /** Each picture drawn: which short, and the brand's main colour. */
  drawn: [] as { clip: string; main: string | undefined }[],
  /** Runs while a picture is drawn. */
  whileDrawing: undefined as undefined | (() => Promise<void> | void),
}));
vi.mock("../config/features", () => ({ FEATURES: m.flags }));
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../persistence/shorts-repo", () => ({
  listBySource: () => Promise.resolve(structuredClone([...m.rows.values()])),
  updateState: (_: string, shortId: number, change: object) => {
    m.rows.set(shortId, { ...m.rows.get(shortId), ...change });
    return Promise.resolve(m.rows.get(shortId));
  },
  posterRedrawn: (_: string, shortId: number, posterPath: string, posterBrand?: string) => {
    m.rows.set(shortId, { ...m.rows.get(shortId), posterPath, ...(posterBrand !== undefined && { posterBrand }) });
    return Promise.resolve(true);
  },
}));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve({ clipInfo: {}, short: { assembly: {}, partFiles: [] } }) }));
vi.mock("../persistence/transcript-repo", () => ({ get: () => Promise.resolve({ transcript: { words: [] } }) }));
vi.mock("../persistence/edits-repo", () => ({ get: () => Promise.resolve(undefined) }));
vi.mock("../persistence/brand-repo", () => ({ changeKit: () => Promise.resolve(null) }));
vi.mock("../persistence/frame-store", () => ({ read: () => Promise.resolve({ keys: [], outcome: "whole", found: [] }) }));
vi.mock("../persistence/opfs", () => ({ paths: { sourceThumb: (id: string, n: number) => `${id}/${String(n)}.jpg` }, writePoster: () => Promise.resolve() }));
vi.mock("./frame-clip", () => ({ visionOn: () => m.flags["vision"], finishStored: () => Promise.resolve("finished") }));
vi.mock("./review-update", () => ({ update: vi.fn(), undoFailedChange: vi.fn() }));
vi.mock("./run-source-pipeline", () => ({ resumeShorts: vi.fn() }));
/** As the clip pipeline, or the load of an opened short, leaves the clip store. */
async function loaded(): Promise<void> {
  const clips = await import("../state/clip-store");
  if (clips.useClipStore.getState().status === "importing") {
    clips.accepted({ duration: 1 } as never);
    clips.processing("probe_audio", false);
  }
  clips.ready({ transcript: { words: [] }, prosody: {}, events: [], timeMap: { segments: [{ kind: "source", src: { start: 0, end: 9_000 } }] }, prog48: new Float32Array(1) } as never);
}
vi.mock("./load-prepared", () => ({ loadPrepared: () => loaded() }));
vi.mock("./prepare-short", () => ({
  prepareCopied: async () => {
    await loaded();
    return { kind: "ready" };
  },
}));
vi.mock("../workers/pool", async () => {
  const { useBrandStore } = await import("../state/brand-store");
  const { useClipStore } = await import("../state/clip-store");
  return {
    pool: {
      render: {
        drawPoster: async () => {
          m.drawn.push({ clip: String(useClipStore.getState().clipId), main: useBrandStore.getState().drawn?.main });
          await m.whileDrawing?.();
          return new Blob(["jpeg"]);
        },
        closeSession: () => Promise.resolve(),
      },
      audio: { notify: () => undefined },
    },
  };
});

const { useBrandStore } = await import("../state/brand-store");
const { useClipStore } = await import("../state/clip-store");
const { useShortsStore } = await import("../state/shorts-store");
const { useSourceStore } = await import("../state/source-store");
const { applyBrand } = await import("./apply-brand");
const { finishFraming } = await import("./frame-existing");
const { prepareShorts } = await import("./prepare-shorts");
const { drawShortPoster } = await import("./short-poster");

const SOURCE = "s1" as SourceId;
const RED: BrandKit = { main: "#ff8877", font: "modern", logoOn: true, corner: "top_left" };
const GREEN: BrandKit = { ...RED, main: "#55ff55" };
const signal = () => new AbortController().signal;

/** `states` as a source's list, on the page and on the device, as a reload restores it. */
function listed(states: string[], more: object = {}): void {
  m.rows.clear();
  states.forEach((state, i) => m.rows.set(i + 1, { sourceId: SOURCE, shortId: i + 1, clipId: `clip-${String(i + 1)}`, state, kept: true, deleted: false, spec: {}, ...more }));
  restored();
}
function restored(): void {
  useSourceStore.setState({ sourceId: SOURCE, status: "shorts_ready" });
  useShortsStore.getState().clear();
  useShortsStore.getState().setRows(SOURCE, structuredClone([...m.rows.values()]) as unknown as ListedShort[]);
}
/** The brand is `kit`, and all that follows has come to rest. */
async function choose(kit: BrandKit | null): Promise<void> {
  useBrandStore.setState({ kit });
  applyBrand();
  await rest();
}
async function rest(): Promise<void> {
  for (let i = 0; i < 12; i += 1) {
    await vi.advanceTimersByTimeAsync(50);
  }
}
const colours = () => m.drawn.map(({ clip, main }) => `${clip} ${main ?? "none"}`);

beforeEach(async () => {
  vi.useFakeTimers();
  Object.assign(m.flags, { brand_kit: true, vision: true });
  useSourceStore.setState(useSourceStore.getInitialState(), true);
  useShortsStore.getState().clear();
  useClipStore.setState(useClipStore.getInitialState(), true);
  useBrandStore.setState(useBrandStore.getInitialState(), true);
  m.whileDrawing = undefined;
  // What the test before left owed.
  await choose(null);
  m.drawn.length = 0;
});

describe("the list's pictures, after a change of the brand", () => {
  it("a restored list, no short opened: every ready picture is drawn once more, one after the other; the card reads it again", async () => {
    listed(["ready", "failed", "ready", "ready"]);
    await choose(RED);
    expect(colours()).toEqual(["clip-1 #ff8877", "clip-3 #ff8877", "clip-4 #ff8877"]);
    expect(m.rows.get(1)?.["posterBrand"]).toBe('{"main":"#ff8877"}');
    expect(useShortsStore.getState().rows[0]?.posterBrand).toBe('{"main":"#ff8877"}');
    expect(useShortsStore.getState().rows.map((row) => row.posterDrawn !== undefined)).toEqual([true, false, true, true]);
    expect(useClipStore.getState().status).toBe("idle");
  });

  it("the same brand again, the logo set or moved, and a reload draw nothing", async () => {
    listed(["ready", "ready"]);
    await choose(RED);
    m.drawn.length = 0;
    await choose({ ...RED });
    await choose({ ...RED, logo: { sha16: "00112233445566aa", w: 200, h: 60 } });
    await choose({ ...RED, logo: { sha16: "00112233445566aa", w: 200, h: 60 }, corner: "top_right" });
    restored();
    await finishFraming(SOURCE, signal());
    expect(colours()).toEqual([]);
    // Without a brand again: the pictures of before.
    await choose(null);
    expect(colours()).toEqual(["clip-1 none", "clip-2 none"]);
    expect(m.rows.get(1)?.["posterBrand"]).toBe("");
  });

  it("a list made before any brand, and without one, is left alone", async () => {
    listed(["ready", "ready"]);
    await finishFraming(SOURCE, signal());
    applyBrand();
    await rest();
    expect(colours()).toEqual([]);
  });

  it("a short the queue prepares has its picture drawn once, with the brand of that moment", async () => {
    await choose(RED);
    listed(["copied", "copied"]);
    await prepareShorts(SOURCE, signal(), drawShortPoster);
    await finishFraming(SOURCE, signal());
    expect(colours()).toEqual(["clip-1 #ff8877", "clip-2 #ff8877"]);
    expect(m.rows.get(2)).toMatchObject({ state: "ready", posterBrand: '{"main":"#ff8877"}' });
  });

  it("changed twice during a pass: one pass more, and every picture ends with the last", async () => {
    listed(["ready", "ready", "ready"]);
    m.whileDrawing = async () => {
      m.whileDrawing = undefined;
      useBrandStore.setState({ kit: { ...RED, main: "#8888ff" } });
      applyBrand();
      await vi.advanceTimersByTimeAsync(300);
      useBrandStore.setState({ kit: GREEN });
      applyBrand();
      await vi.advanceTimersByTimeAsync(300);
    };
    await choose(RED);
    await rest();
    // The first was drawn before the change; the rest of its pass has the new one already.
    expect(colours()).toEqual(["clip-1 #ff8877", "clip-2 #55ff55", "clip-3 #55ff55", "clip-1 #55ff55"]);
  });

  it.each([
    ["a short is open", () => { useShortsStore.setState({ open: 1 }); }],
    ["a batch is exported", () => { useShortsStore.setState({ exporting: { phase: "choosing", shortIds: [1, 2], skipped: 0, at: 0, done: 0, failed: [] } as never }); }],
    ["more shorts are asked for", () => { useShortsStore.setState({ later: true }); }],
    ["a short is being opened", () => { useShortsStore.setState({ opening: true }); }],
    ["another video is shown", () => { useSourceStore.setState({ sourceId: "s2" as SourceId }); }],
  ])("while %s nothing is drawn; the pass that comes by itself later does it", async (_, now) => {
    listed(["ready", "ready"]);
    now();
    await choose(RED);
    expect(colours()).toEqual([]);
    useShortsStore.setState({ open: null, exporting: null, later: false, opening: false });
    useSourceStore.setState({ sourceId: SOURCE });
    await rest();
    await finishFraming(SOURCE, signal());
    expect(new Set(colours())).toEqual(new Set(["clip-1 #ff8877", "clip-2 #ff8877"]));
  });

  it("\"Start over\" stops it at the picture in hand; a new video's own \"Cancel\" stops the new one's work", async () => {
    listed(["ready", "ready", "ready"]);
    m.whileDrawing = () => {
      m.whileDrawing = undefined;
      useSourceStore.getState().clear();
      useSourceStore.setState({ sourceId: "s2" as SourceId });
    };
    await choose(RED);
    expect(colours()).toEqual(["clip-1 #ff8877"]);
    expect(useClipStore.getState().status).toBe("idle");
    // The new video's shorts are prepared under the job's own signal, and its cancel is heard.
    m.rows.set(1, { ...m.rows.get(1), sourceId: "s2", state: "copied" });
    useShortsStore.getState().setRows("s2" as SourceId, [m.rows.get(1)] as unknown as ListedShort[]);
    const job = new AbortController();
    m.whileDrawing = () => {
      job.abort();
    };
    expect(await prepareShorts("s2" as SourceId, job.signal, drawShortPoster)).toBe("stopped");
  });

  it("with the flag off no row names a brand, and nothing is drawn again", async () => {
    m.flags["brand_kit"] = false;
    listed(["copied", "ready"], { posterBrand: "an older one" });
    await prepareShorts(SOURCE, signal(), async (row) => {
      expect(await drawShortPoster(row)).toEqual({ posterPath: "s1/1.jpg" });
      return {};
    });
    m.drawn.length = 0;
    await finishFraming(SOURCE, signal());
    expect(colours()).toEqual([]);
  });

  it("a build without `vision` keeps the older pictures", async () => {
    m.flags["vision"] = false;
    listed(["ready"]);
    await choose(RED);
    expect(colours()).toEqual([]);
  });
});
