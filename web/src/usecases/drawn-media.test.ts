// V6.11 (P578; §6.5, D-1212): what a session opens: the original, or the finished files of the new background.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo } from "../gen/domain";
import type { BackgroundRecord } from "../persistence/room-files";
import { broke, undecoded, useBackgroundStore } from "../state/background-store";

type Held = { flag: boolean; room: unknown; record: unknown; sizes: Record<string, number | undefined> };
const m = vi.hoisted((): Held => ({ flag: true, room: undefined, record: undefined, sizes: {} }));
vi.mock("../config/features", () => ({
  FEATURES: {
    get new_background() {
      return m.flag;
    },
  },
}));
vi.mock("../persistence/room-files", () => ({ readRoom: () => Promise.resolve(m.room) }));
vi.mock("../persistence/clips-repo", () => ({ get: () => Promise.resolve(m.record) }));
vi.mock("../persistence/opfs", () => ({
  size: (path: string) => Promise.resolve(m.sizes[path] ?? null),
  paths: { clipSource: (id: string) => `clips/${id}/source` },
}));
const { drawnMedia } = await import("./drawn-media");

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("a-clip");
const INFO = { duration: 14_000, display_width: 1920, display_height: 1080 } as unknown as ClipInfo;
const FINISHED = { duration: 14_000, display_width: 1088, display_height: 1920 };
const ID = "00112233445566ff";
const ASSEMBLY = { source_duration: 60_000, parts: [{ src: { start: 40_000, end: 48_000 }, role: "hook" }, { src: { start: 8_000, end: 14_000 }, role: "body" }] };
const PARTS = [0, 1].map((n) => ({ path: `clips/a-clip/room/${ID}/${String(n)}.mp4`, starts_at: n * 100, covers: { start: n * 100, end: n * 100 + 50 } }));
const PLACE = { s: 1.5, cx: 960, foot: 1080 };
const background = (more: Partial<BackgroundRecord> = {}) => ({ id: ID, on: true, place: PLACE, clipInfo: FINISHED, partFiles: PARTS, sizes: [700, 900], ...more });
const shown = () => useBackgroundStore.getState().shown;
const BAKED = { clipInfo: FINISHED, media: { assembly: ASSEMBLY, partFiles: PARTS }, place: PLACE, source: { w: 1920, h: 1080 } };

beforeEach(() => {
  useBackgroundStore.setState({ bake: null, shown: null, broken: new Set() });
  m.flag = true;
  m.room = { v: 1, background: background() };
  m.record = { short: { assembly: ASSEMBLY, partFiles: [] } };
  m.sizes = { [PARTS[0]?.path ?? ""]: 700, [PARTS[1]?.path ?? ""]: 900 };
});

describe("drawnMedia", () => {
  it("a short with a background that is on and whole opens its files", async () => {
    expect(await drawnMedia(CLIP, INFO)).toEqual({ baked: BAKED });
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID } });
  });

  it("a clip that was dropped in opens as one part, the whole of it", async () => {
    m.record = {};
    const { baked } = await drawnMedia(CLIP, INFO);
    expect(baked?.media.assembly).toEqual({ source_duration: 14_000, parts: [{ src: { start: 0, end: 14_000 }, role: "whole" }] });
  });

  it.each([
    ["nothing was ever made", undefined],
    ["only a cut is there", { v: 1, cuts: {} }],
    ["it is switched off", { v: 1, background: background({ on: false }) }],
  ])("%s: the original, and nothing is owed", async (_what, room) => {
    m.room = room;
    expect(await drawnMedia(CLIP, INFO)).toEqual({});
    expect(shown()).toEqual({ clipId: CLIP, background: null });
  });

  it("with the flag off, the original, whatever the record holds", async () => {
    m.flag = false;
    expect(await drawnMedia(CLIP, INFO)).toEqual({});
    expect(shown()).toEqual({ clipId: CLIP, background: null });
  });

  it.each([
    ["gone", undefined],
    ["cut short", 899],
    ["empty", 0],
  ])("a file that is %s: the original, the background's id kept, and it is owed", async (_what, size) => {
    m.sizes[PARTS[1]?.path ?? ""] = size;
    expect(await drawnMedia(CLIP, INFO)).toEqual({ owed: "gone" });
    // D-1176: the id stays in what is shown, so that no saved copy is handed over in its place.
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID }, owed: "gone" });
  });

  it("an id that failed once opens the original until a new one is made", async () => {
    await drawnMedia(CLIP, INFO);
    broke(ID);
    expect(shown()).toEqual({ clipId: CLIP, background: { id: ID }, owed: "gone" });
    expect(await drawnMedia(CLIP, INFO)).toEqual({ owed: "gone" });
    m.room = { v: 1, background: background({ id: "ffeeddccbbaa0099" }) };
    expect(await drawnMedia(CLIP, INFO)).toEqual({ baked: BAKED });
  });

  it("a picture that cannot be decoded while it is open is a failure of its file; any other failure is not", async () => {
    await drawnMedia(CLIP, INFO);
    undecoded({ code: "E_GPU_LOST", stage: "preview", retryable: true });
    undecoded(undefined);
    expect(await drawnMedia(CLIP, INFO)).toEqual({ baked: BAKED });
    undecoded({ code: "E_DECODE_VIDEO", stage: "preview", retryable: true });
    expect(await drawnMedia(CLIP, INFO)).toEqual({ owed: "gone" });
  });

  it("the original's own damage says nothing about a background", async () => {
    m.room = undefined;
    await drawnMedia(CLIP, INFO);
    undecoded({ code: "E_DECODE_VIDEO", stage: "preview", retryable: true });
    expect(useBackgroundStore.getState().broken.size).toBe(0);
  });
});
