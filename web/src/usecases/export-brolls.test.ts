// What an export says of a B-roll it could not show, and that it is then not
// kept (v6.8implementation §6.4, §15.5, D-861, D-882; P399): `startExport`
// itself over a fake worker and storage, with the worker's answer whole, with
// clips missing, and inside a batch of the list of shorts.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { Broll, EditState } from "../gen/domain";
import { FEATURES } from "../config/features";
import { brandExport } from "../copy/brand";
import { backgroundExport, backgroundFailed } from "../copy/background";
import { useBackgroundStore } from "../state/background-store";
import { useBrandStore } from "../state/brand-store";
import { useBrollStore } from "../state/broll-store";
import { useClipStore } from "../state/clip-store";
import { useEntitlementStore } from "../state/entitlement-store";
import * as exportStore from "../state/export-store";
import { useShortsStore } from "../state/shorts-store";
import { useUiStore } from "../state/ui-store";

interface Fakes {
  answer: object;
  kept: string[];
  box: Set<string>;
  asked: number;
  boxFails: boolean;
  token: string;
}
const m = vi.hoisted((): Fakes => ({
  answer: {},
  kept: [],
  box: new Set(),
  asked: 0,
  boxFails: false,
  token: "",
}));
vi.mock("../config/features", async (original) => {
  const real = await original<typeof import("../config/features")>();
  return { ...real, FEATURES: { ...real.FEATURES, brand_kit: true } };
});
vi.mock("../analytics/client", () => ({ track: () => undefined }));
vi.mock("../workers/pool", async () => {
  const rpc = await vi.importActual<typeof import("../workers/rpc")>("../workers/rpc");
  const now = <T>(call: () => Promise<T>): Promise<T> => call();
  return {
    WorkerCallError: rpc.WorkerCallError,
    whenFree: now,
    whenReleased: now,
    pool: {
      cancel: () => Promise.resolve("cancelled"),
      render: {
        exportProfile: () => Promise.resolve({ kind: "creator", width: 1080, height: 1920, watermark: false, video_bitrate: 1, audio_bitrate: 1 }),
        exportClip: () => Promise.resolve({ opfsPath: "exports/one.mp4", summary: { voice_cleaned: true, captions_emphasized: 1, visual_moments: 2 }, stageTimings: [], ...m.answer }),
      },
    },
  };
});
vi.mock("./control-preview", () => ({ lockForExport: () => Promise.resolve(), unlockAfterExport: () => undefined, reloadPreview: () => Promise.resolve() }));
vi.mock("../persistence/render-cache-repo", () => ({
  RENDERER_VERSION: "test",
  cacheKey: () => Promise.resolve("key"),
  lookup: () => Promise.resolve(undefined),
  clear: () => Promise.resolve(),
  heldBytes: () => Promise.resolve(0),
  put: (key: string) => Promise.resolve(void m.kept.push(key)),
}));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve({ sourceHashPrefix: "source" }), toBytes: (n: number) => n }));
vi.mock("../persistence/entitlement-repo", () => ({ get: () => Promise.resolve({ token: m.token, storedAt: 0 }), put: () => Promise.resolve() }));
vi.mock("../persistence/receipt-outbox", () => ({ enqueue: () => Promise.resolve(), flushOutbox: () => Promise.resolve() }));
vi.mock("../persistence/assets-repo", () => ({
  get: (id: string) => {
    m.asked += 1;
    return m.boxFails ? Promise.reject(new Error("no database")) : Promise.resolve(m.box.has(id) ? { id } : undefined);
  },
}));
vi.mock("../persistence/opfs", () => ({
  OpfsError: class extends Error {},
  paths: { exportsRoot: () => "exports", exportTmp: () => "t", exportFinal: () => "f" },
  remove: () => Promise.resolve(),
  getFile: () => Promise.resolve(new File(["film"], "stored")),
  readProgram: () => Promise.resolve(new Float32Array(4)),
  freeBytes: () => Promise.resolve(null),
}));

const { startExport } = await import("./start-export");

const CLIP = "clip-1" as unknown as Parameters<typeof startExport>[0];
const EDIT = { word_edits: {}, event_overrides: {}, style: "clean", crop_offset: 0, caption_position: 1, highlight_numbers: true } as unknown as EditState;
const row = (id: string, asset: string, off = false): Broll => ({ id, at: { kind: "words", start: 0, end: 1 }, asset: { id: asset }, fit: "cover", by: "person", ...(off && { off }) }) as unknown as Broll;
const toasts = (): string[] => useUiStore.getState().toasts.map(({ message }) => message);
const firstShorts = useShortsStore.getState();

/** One export to its end, in which `missing` B-rolls gave way to the speaker. */
async function exported(missing: number | undefined, broll: Broll[], box: string[]): Promise<void> {
  m.answer = missing === undefined ? {} : { brollsMissing: missing };
  m.box = new Set(box);
  useClipStore.setState({ edit: { ...EDIT, ...(broll.length > 0 && { broll }) } });
  await startExport(CLIP, { deliver: () => Promise.resolve() });
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(exportStore.useExportStore.getState().status).toBe("done");
}

beforeEach(() => {
  const now = Math.floor(Date.now() / 1_000);
  m.token = `${btoa(JSON.stringify({ v: 1, sub: "me", plan: "creator", free_exports_remaining: 3, period_end: now + 9_000, iat: now, exp: now + 9_000 }))}.signature`;
  m.kept = [];
  m.asked = 0;
  m.boxFails = false;
  useEntitlementStore.setState(useEntitlementStore.getInitialState(), true);
  exportStore.useExportStore.setState(exportStore.useExportStore.getInitialState(), true);
  useUiStore.setState({ toasts: [] });
  useBrollStore.getState().fellBack(0);
  useClipStore.setState(
    {
      ...useClipStore.getInitialState(),
      status: "ready",
      clipId: CLIP,
      clipInfo: { duration: 20_000 },
      transcript: { words: [], sentences: [], numbers: [], model_version: "test" },
      events: [],
      plan: { format: 1, items: [], cuts: [] },
      timeMap: { segments: [] },
      edit: EDIT,
    } as never,
    true,
  );
});
afterEach(() => {
  useShortsStore.setState(firstShorts, true);
});

describe("an export and its B-rolls", () => {
  it("whole: kept, nothing said, and the box is not asked", async () => {
    await exported(undefined, [row("a", "city")], ["city"]);
    expect(m.kept).toEqual(["key"]);
    expect(toasts()).toEqual([]);
    expect(m.asked).toBe(0);
  });

  it("a deleted clip: one line, not kept, and the next export tries again", async () => {
    await exported(1, [row("a", "city"), row("b", "coffee")], ["coffee"]);
    expect(m.kept).toEqual([]);
    expect(toasts()).toEqual(["1 clip is missing. You are shown instead."]);
    await exported(undefined, [row("a", "city")], ["city"]);
    expect(m.kept).toEqual(["key"]);
  });

  it("one deleted clip over two places is one clip; one switched off is not counted", async () => {
    await exported(2, [row("a", "city"), row("b", "city"), row("c", "gym", true)], []);
    expect(toasts()).toEqual(["1 clip is missing. You are shown instead."]);
  });

  it("a clip that is here and could not be opened, or a box that cannot be read", async () => {
    await exported(1, [row("a", "city")], ["city"]);
    expect(toasts()).toEqual(["1 clip can't be opened right now."]);
    m.boxFails = true;
    await exported(2, [row("a", "city"), row("b", "gym")], []);
    expect(toasts()).toEqual(["2 clips can't be opened right now."]);
    expect(m.kept).toEqual([]);
  });

  it("in a batch the list of shorts says it, not the editor; after the batch the editor does", async () => {
    useShortsStore.setState({ exporting: { phase: "running" } } as never);
    await exported(1, [row("a", "city")], []);
    await exported(3, [row("a", "gym")], []);
    expect(useBrollStore.getState().fell).toBe(2);
    expect(toasts()).toEqual([]);
    expect(m.kept).toEqual([]);
    useShortsStore.setState({ exporting: { phase: "done" } } as never);
    await exported(1, [row("a", "city")], []);
    expect(toasts()).toEqual(["1 clip is missing. You are shown instead."]);
  });
});

describe("an export and the person's logo (V6.10, P549)", () => {
  /** One export to its end, with this answer beside its file. */
  async function without(answer: object, broll: Broll[] = []): Promise<void> {
    await exported(undefined, broll, []);
    m.kept = [];
    useUiStore.setState({ toasts: [] });
    m.answer = answer;
    await startExport(CLIP, { deliver: () => Promise.resolve() });
    await vi.waitFor(() => {
      expect(exportStore.useExportStore.getState().status).toBe("done");
    });
    await new Promise((resolve) => setTimeout(resolve, 20));
  }

  it("a logo that is gone: said once, not kept, and the next export tries again", async () => {
    await without({ logoMissing: true });
    expect([toasts(), m.kept]).toEqual([[brandExport.noLogo], []]);
    await exported(undefined, [], []);
    expect(m.kept).toEqual(["key"]);
  });

  it("a B-roll and the logo missing in one file: both are said", async () => {
    await without({ logoMissing: true, brollsMissing: 1 }, [row("a", "city")]);
    expect(toasts().sort()).toEqual(["1 clip is missing. You are shown instead.", brandExport.noLogo].sort());
    expect(m.kept).toEqual([]);
  });

  it("in a batch the list counts the files, and the editor says nothing", async () => {
    useBrandStore.setState({ logosLost: 0 });
    useShortsStore.setState({ exporting: { phase: "running" } } as never);
    await without({ logoMissing: true });
    await without({ logoMissing: true });
    expect([useBrandStore.getState().logosLost, toasts(), m.kept]).toEqual([2, [], []]);
  });

  // V6.11 (P578b, D-1177): the own room in a video that should have had the new one is never given without a word.
  it("a background that could not be opened: said once, not kept, and the next export tries again", async () => {
    Object.assign(FEATURES, { new_background: true });
    await without({ roomMissing: true });
    expect([toasts(), m.kept]).toEqual([[backgroundExport.missing], []]);
    await exported(undefined, [], []);
    expect(m.kept).toEqual(["key"]);
  });

  // V6.11 (P600c, D-1202): a fault put the title in front of the person.
  it("a title that could not stand behind: said once, not kept, and the next export tries again", async () => {
    Object.assign(FEATURES, { words_behind: true });
    await without({ titleInFront: true });
    expect([toasts(), m.kept]).toEqual([[backgroundFailed.title], []]);
    await exported(undefined, [], []);
    expect(m.kept).toEqual(["key"]);
    // P601: in a batch it is counted for the line in its bar.
    useBackgroundStore.setState({ titlesLost: 0 });
    useShortsStore.setState({ exporting: { phase: "running" } } as never);
    await without({ titleInFront: true });
    expect([useBackgroundStore.getState().titlesLost, toasts()]).toEqual([1, []]);
  });

  it("and in a batch it is counted, apart from the logos", async () => {
    useBrandStore.setState({ logosLost: 0 });
    useBackgroundStore.setState({ roomsLost: 0 });
    useShortsStore.setState({ exporting: { phase: "waiting" } } as never);
    await without({ roomMissing: true });
    await without({ roomMissing: true, logoMissing: true });
    expect([useBackgroundStore.getState().roomsLost, useBrandStore.getState().logosLost, toasts(), m.kept]).toEqual([2, 1, [], []]);
  });
});
