// V6.11 P566 (D-1167): what counts as a very poor recording, and what is read to say so.

import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ClipInfo } from "../gen/domain";

type Row = { sourceBytes: number; short?: object } | undefined | "broken";
const fake = vi.hoisted((): { row: Row; reads: number } => ({ row: undefined, reads: 0 }));
vi.mock("../persistence/clips-repo", () => ({
  get: () => {
    fake.reads += 1;
    return fake.row === "broken" ? Promise.reject(new Error("no database")) : Promise.resolve(fake.row);
  },
}));

const { isPoor, poorDrop } = await import("./poor-recording");
const { useClipStore } = await import("../state/clip-store");

/** The bytes of a file with this many bits a pixel at 30 frames a second. */
const bytesFor = (width: number, height: number, durationMs: number, bitsPerPixel: number, fps = 30): number =>
  (bitsPerPixel * width * height * fps * durationMs) / 1000 / 8;

/** The 14 long recordings of the test set: width, height, bytes, length in ms. Numbers only. */
const LONG: readonly (readonly [number, number, number, number])[] = [
  [1920, 1080, 91125303, 1236416],
  [1920, 1080, 160247535, 1362214],
  [1920, 1080, 110593423, 1768316],
  [1280, 720, 194623801, 1763416],
  [1920, 1080, 345000408, 1539971],
  [1920, 1080, 170416606, 1485845],
  [1920, 1080, 182964836, 1217515],
  [1280, 720, 61661839, 1047469],
  [1920, 1080, 153681783, 1603594],
  [1920, 1080, 521631698, 1274125],
  [1920, 960, 292272822, 1295116],
  [1920, 1080, 510326176, 1788424],
  [1920, 1080, 278010147, 1348870],
  [1920, 1080, 236461165, 1696845],
];

describe("a very poor recording (D-1167)", () => {
  it.each(LONG)("none of the 14 long recordings: %i x %i", (width, height, bytes, durationMs) => {
    expect(isPoor({ width, height, bytes, durationMs })).toBe(false);
  });

  it("640 x 360 is, however many bits it has", () => {
    expect(isPoor({ width: 640, height: 360, bytes: bytesFor(640, 360, 60_000, 0.01), durationMs: 60_000 })).toBe(true);
    expect(isPoor({ width: 640, height: 360, bytes: bytesFor(640, 360, 60_000, 2), durationMs: 60_000 })).toBe(true);
    // Upright: the short side is the smaller of the two.
    expect(isPoor({ width: 360, height: 640, bytes: bytesFor(360, 640, 60_000, 2), durationMs: 60_000 })).toBe(true);
  });

  it("between 480 and 720 lines the bits decide; from 720 on nothing is poor", () => {
    expect(isPoor({ width: 854, height: 480, bytes: bytesFor(854, 480, 60_000, 0.03), durationMs: 60_000 })).toBe(true);
    expect(isPoor({ width: 854, height: 480, bytes: bytesFor(854, 480, 60_000, 0.08), durationMs: 60_000 })).toBe(false);
    expect(isPoor({ width: 1280, height: 719, bytes: bytesFor(1280, 719, 60_000, 0.03), durationMs: 60_000 })).toBe(true);
    expect(isPoor({ width: 1280, height: 720, bytes: bytesFor(1280, 720, 60_000, 0.01), durationMs: 60_000 })).toBe(false);
    expect(isPoor({ width: 1920, height: 1080, bytes: bytesFor(1920, 1080, 60_000, 0.01), durationMs: 60_000 })).toBe(false);
  });

  it("a known rate is used, an unknown one counts as 30", () => {
    const at60 = bytesFor(854, 480, 60_000, 0.06, 30);
    expect(isPoor({ width: 854, height: 480, bytes: at60, durationMs: 60_000 })).toBe(false);
    expect(isPoor({ width: 854, height: 480, bytes: at60, durationMs: 60_000, fps: 60 })).toBe(true);
    expect(isPoor({ width: 854, height: 480, bytes: at60, durationMs: 60_000, fps: 0 })).toBe(false);
  });

  it("an unknown size, or no length, says nothing", () => {
    expect(isPoor({ width: 0, height: 0, bytes: 1000, durationMs: 60_000 })).toBe(false);
    expect(isPoor({ width: Number.NaN, height: 360, bytes: 1000, durationMs: 60_000 })).toBe(false);
    expect(isPoor({ width: 640, height: 360, bytes: 1000, durationMs: 0 })).toBe(false);
  });
});

describe("a dropped clip (poorDrop)", () => {
  const CLIP = "clip" as unknown as Parameters<typeof poorDrop>[0];
  const small = { display_width: 640, display_height: 360, duration: 60_000 } as ClipInfo;
  beforeEach(() => {
    fake.row = { sourceBytes: 500_000 };
    fake.reads = 0;
    useClipStore.setState(useClipStore.getInitialState(), true);
  });

  it("is read from its record", async () => {
    expect(await poorDrop(CLIP, small)).toBe(true);
    expect(await poorDrop(CLIP, { ...small, display_width: 1920, display_height: 1080 } as ClipInfo)).toBe(false);
    expect(fake.reads).toBe(2);
  });

  it("a short of a long video says nothing, and nothing is read", async () => {
    useClipStore.setState({ short: true });
    expect(await poorDrop(CLIP, small)).toBe(false);
    expect(fake.reads).toBe(0);
    // Its record says so too, where the store does not yet.
    useClipStore.setState(useClipStore.getInitialState(), true);
    fake.row = { sourceBytes: 500_000, short: {} };
    expect(await poorDrop(CLIP, small)).toBe(false);
  });

  it("no record, or one that cannot be read: no line", async () => {
    fake.row = undefined;
    expect(await poorDrop(CLIP, small)).toBe(false);
    fake.row = "broken";
    expect(await poorDrop(CLIP, small)).toBe(false);
  });
});
