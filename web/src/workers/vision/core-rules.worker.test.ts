// V6.5 (P280a): the core's own rules as the vision worker calls them, on the
// real `offcut_core.wasm` (`pnpm build:wasm`; CI builds it before Vitest):
// `faceJump` and `buildFramePath` with samples of the shape the sampler makes.
// The sampler's own tests stand in for these rules; a sample the binding
// could not read would be "no jump" there and nobody would see it.

import { beforeAll, describe, expect, it, vi } from "vitest";

import type { ClipInfo, FaceSample } from "../../gen/domain";
import { loadCore } from "../../wasm/load-core";
import { readTestFile } from "../worker-test-files";

const CLIP = {
  duration: 60_000,
  display_width: 1920,
  display_height: 1080,
  rotation: "r0",
  orientation: "landscape",
  is_vfr: false,
  video_codec_string: "avc1.640028",
  audio_codec_string: "mp4a.40.2",
  audio_sample_rate: 48_000,
  audio_channels: 2,
} as unknown as ClipInfo;

/** One room, every time: the same histogram. A face 12% of the width wide at each centre given. */
function sample(at: number, faces: readonly (readonly [number, number])[]): FaceSample {
  return {
    at,
    faces: faces.map(([cx, score]) => ({ rect: { x: cx - 0.06, y: 0.2, w: 0.12, h: 0.3 }, eyes_y: 0.3, mouth_y: 0.42, score })),
    luma: [60, 60, 60, 60, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    still: 0.9,
    edges: 0.1,
  } as unknown as FaceSample;
}

beforeAll(async () => {
  const wasm = await readTestFile(new URL("../../wasm/pkg/core/offcut_core_bg.wasm", import.meta.url));
  vi.stubGlobal("fetch", () => Promise.resolve(new Response(wasm, { headers: { "Content-Type": "application/wasm" } })));
});

describe("the core's rules, through the binding", () => {
  it("faceJump: a face across the frame in a fifth of a second jumped; one that walks, or two people, did not", async () => {
    const core = await loadCore();
    expect(core.faceJump(sample(4_000, [[0.3, 0.9]]), sample(4_200, [[0.7, 0.9]]))).toBe(true);
    // A person: 3% of the width in the same time; and 40% in five seconds.
    expect(core.faceJump(sample(4_000, [[0.3, 0.9]]), sample(4_200, [[0.33, 0.9]]))).toBe(false);
    expect(core.faceJump(sample(0, [[0.3, 0.9]]), sample(5_000, [[0.7, 0.9]]))).toBe(false);
    // Two people, the detector sure of one and then of the other: the first is still where it was.
    expect(
      core.faceJump(
        sample(4_000, [
          [0.3, 0.9],
          [0.7, 0.4],
        ]),
        sample(4_200, [
          [0.3, 0.4],
          [0.7, 0.9],
        ]),
      ),
    ).toBe(false);
    // No face, and something that is not a sample at all: no jump, never a throw.
    expect(core.faceJump(sample(4_000, [[0.3, 0.9]]), sample(4_200, []))).toBe(false);
    expect(core.faceJump({} as unknown as FaceSample, sample(4_200, [[0.7, 0.9]]))).toBe(false);
  });

  it("cutBetween (P281): a face that jumped, a changed histogram, or a picture far less still than both its neighbours", async () => {
    const core = await loadCore();
    const still = (at: number, share: number): FaceSample => ({ ...sample(at, [[0.5, 0.9]]), still: share });
    expect(core.cutBetween(sample(4_000, [[0.3, 0.9]]), sample(4_200, [[0.7, 0.9]]), undefined)).toBe(true);
    expect(core.cutBetween(still(4_000, 0.9), still(4_200, 0.05), still(4_400, 0.9))).toBe(true);
    // Movement lowers the stillness of several samples; without a sample after it nothing is said; a small fall is no cut.
    expect(core.cutBetween(still(4_000, 0.9), still(4_200, 0.05), still(4_400, 0.1))).toBe(false);
    expect(core.cutBetween(still(4_000, 0.9), still(4_200, 0.05), undefined)).toBe(false);
    expect(core.cutBetween(still(4_000, 0.9), still(4_200, 0.7), still(4_400, 0.9))).toBe(false);
    // Samples seconds apart say nothing by their stillness.
    expect(core.cutBetween(still(0, 0.9), still(5_000, 0.05), still(10_000, 0.9))).toBe(false);
    expect(core.cutBetween({} as unknown as FaceSample, still(4_200, 0.05), still(4_400, 0.9))).toBe(false);
  });

  it("buildFramePath: two cameras that look alike give a cut on the first frame of the second, and no key between", async () => {
    const core = await loadCore();
    const samples: FaceSample[] = [];
    for (let i = 0; i <= 10; i += 1) {
      samples.push(sample(i * 200, [[0.3, 0.9]]));
    }
    // Every frame between 2.0 s and 2.2 s, as the sampler reads them once it has seen the jump: the cut is at 2,100 ms.
    samples.push(sample(2_033, [[0.3, 0.9]]), sample(2_067, [[0.3, 0.9]]), sample(2_100, [[0.7, 0.9]]), sample(2_133, [[0.7, 0.9]]), sample(2_167, [[0.7, 0.9]]));
    for (let i = 11; i <= 20; i += 1) {
      samples.push(sample(i * 200, [[0.7, 0.9]]));
    }
    const keys = core.buildFramePath(samples, [], CLIP);
    expect(keys.map((key) => [key.at, key.cut])).toEqual([
      [0, true],
      [2_100, true],
    ]);
    expect(keys[0]?.cx).toBeCloseTo(0.3);
    expect(keys[1]?.cx).toBeCloseTo(0.7);
    // V6.6b (QT2): a clip with no speaker's window has the same path under the finished look, key for key.
    expect(core.buildFramePathLook(samples, [], CLIP)).toEqual(keys);
    expect(core.buildFramePathLook([], [], CLIP)).toEqual([]);
  });
});
