// V6.11 (P578; §6.5, D-1212, B3-8): the doors' way to a new background. Whatever of ours fails, the short opens.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipId, ClipInfo } from "../gen/domain";
import { useBackgroundStore } from "../state/background-store";
import { WorkerCallError } from "../workers/pool";
import type { AppFailure } from "../workers/protocol";
import type { Baked } from "../workers/render/baked";
import { openDrawn, openedAs } from "./opened-as";

const m = vi.hoisted(() => ({ loads: true, words: false, drawnMedia: vi.fn<() => Promise<unknown>>() }));
vi.mock("../config/features", () => ({
  FEATURES: {
    get words_behind() {
      return m.words;
    },
  },
}));
vi.mock("./drawn-media", () => {
  if (!m.loads) {
    throw new Error("Failed to fetch dynamically imported module");
  }
  return { drawnMedia: m.drawnMedia };
});

const clipOf = (name: string): ClipId => ({ id: name } as unknown as { id: ClipId }).id;
const CLIP = clipOf("a-clip");
const INFO = {} as ClipInfo;
const BAKED = { place: { s: 1.5, cx: 960, foot: 1080 } } as unknown as Baked;
const ID = "00112233445566ff";
const failure = (code: AppFailure["code"], detail: string) => new WorkerCallError({ code, detail, stage: "detect_scene", retryable: true });
const drawn = (): void => {
  useBackgroundStore.setState({ shown: { clipId: CLIP, background: { id: ID } } });
};

beforeEach(() => {
  vi.resetModules();
  m.loads = true;
  m.words = false;
  m.drawnMedia.mockReset().mockResolvedValue({});
  useBackgroundStore.setState({ bake: null, shown: null, broken: new Set() });
});

describe("openedAs", () => {
  // First of all: this keeps every short of the person's from opening if it is wrong.
  it("a lazy file that does not load: the short opens as today, and the store is empty", async () => {
    m.loads = false;
    drawn();
    expect(await openedAs(CLIP, INFO)).toEqual({});
    expect(useBackgroundStore.getState().shown).toBeNull();
    const open = vi.fn(() => Promise.resolve("open"));
    expect(await openDrawn(CLIP, INFO, open)).toBe("open");
    expect(open.mock.calls).toEqual([[{}]]);
  });

  it("a fault inside it, or a database that does not answer, is the same", async () => {
    m.drawnMedia.mockRejectedValue(new TypeError("no such member"));
    drawn();
    expect(await openedAs(CLIP, INFO)).toEqual({});
    expect(useBackgroundStore.getState().shown).toBeNull();
  });
});

describe("openDrawn", () => {
  it("without a background the door is asked once, with nothing more", async () => {
    const open = vi.fn(() => Promise.reject(failure("E_DECODE_VIDEO", "Demux")));
    await expect(openDrawn(CLIP, INFO, open)).rejects.toMatchObject({ failure: { detail: "Demux" } });
    expect(open.mock.calls).toEqual([[{}]]);
  });

  it("a damaged file: once more without it, told as gone, and its id is not opened again", async () => {
    m.drawnMedia.mockImplementation(() => {
      drawn();
      return Promise.resolve({ baked: BAKED });
    });
    const open = vi.fn((as: object) => ("baked" in as ? Promise.reject(failure("E_DECODE_VIDEO", "Demux")) : Promise.resolve("the original")));
    expect(await openDrawn(CLIP, INFO, open)).toBe("the original");
    expect(open.mock.calls).toEqual([[{ baked: BAKED }], [{ owed: "gone" }]]);
    expect(useBackgroundStore.getState().shown).toEqual({ clipId: CLIP, background: { id: ID }, owed: "gone" });
    expect(useBackgroundStore.getState().broken).toEqual(new Set([ID]));
  });

  // P600c (D-1203, B3-11): the finished file's cutouts are never laid over the recording.
  it("and the title takes the own room's cutouts from there on", async () => {
    m.words = true;
    const behind = (name: string) => ({ path: name, spans: [], grid: { w: 1, h: 1, at: [] } });
    m.drawnMedia.mockImplementation(() => {
      const isBroken = useBackgroundStore.getState().broken.has(ID);
      useBackgroundStore.setState({ shown: { clipId: CLIP, background: { id: ID }, ...(isBroken ? { owed: "gone" as const } : {}), behind: behind(isBroken ? "own" : "new") } });
      return Promise.resolve(isBroken ? { owed: "gone" } : { baked: BAKED });
    });
    const open = vi.fn((as: object) => ("baked" in as ? Promise.reject(failure("E_DECODE_VIDEO", "Demux")) : Promise.resolve("the original")));
    expect(await openDrawn(CLIP, INFO, open)).toBe("the original");
    expect(open.mock.calls).toEqual([[{ baked: BAKED }], [{ owed: "gone" }]]);
    expect(useBackgroundStore.getState().shown).toMatchObject({ owed: "gone", behind: { path: "own" } });
  });

  // B3-2: another tab shows it. A busy worker says nothing about the file either.
  it.each([
    ["a file that another tab holds", failure("E_STORAGE_IO", "NoModificationAllowedError")],
    ["a busy worker", failure("E_INTERNAL", "Busy")],
  ])("%s is never a reason for the second try", async (_what, error) => {
    m.drawnMedia.mockImplementation(() => {
      drawn();
      return Promise.resolve({ baked: BAKED });
    });
    const open = vi.fn(() => Promise.reject(error));
    await expect(openDrawn(CLIP, INFO, open)).rejects.toBe(error);
    expect(open).toHaveBeenCalledTimes(1);
    expect(useBackgroundStore.getState().broken.size).toBe(0);
  });

  it("the original that does not open either fails as today", async () => {
    m.drawnMedia.mockResolvedValue({ baked: BAKED });
    const second = failure("E_STORAGE_IO", "NotFoundError");
    const open = vi.fn((as: object) => Promise.reject("baked" in as ? failure("E_DECODE_VIDEO", "Demux") : second));
    await expect(openDrawn(CLIP, INFO, open)).rejects.toBe(second);
    expect(open).toHaveBeenCalledTimes(2);
  });
});
