// V6.4 (D-571, P254): `silenceOfPcm16` reads `pcm16.f32` 10 s at a time,
// never whole, and joins the pieces' profiles into the whole file's.

import { describe, expect, it } from "vitest";

import { PCM16_WINDOW, SILENCE_READ_SAMPLES, silenceOfPcm16 } from "./source-silence";

/** A file of `samples` (sample `i` is `i`), recording each read's length in samples. */
function file(samples: number, short = false) {
  const data = Float32Array.from({ length: samples }, (_, i) => i);
  const reads: number[] = [];
  return {
    reads,
    getSize: () => data.byteLength,
    read: (into: Float32Array, at: number) => {
      const from = at / 4;
      const part = data.subarray(from, from + into.length);
      into.set(part);
      reads.push(into.length);
      return short ? part.byteLength - 4 : part.byteLength;
    },
  };
}

/** A stand-in for the core's measure: one value per 160 samples, its window's first sample. */
const firstOfEach = (pcm16: Float32Array): Float32Array =>
  Float32Array.from({ length: Math.ceil(pcm16.length / PCM16_WINDOW) }, (_, k) => pcm16[k * PCM16_WINDOW] ?? 0);

describe("silenceOfPcm16 (D-571)", () => {
  it("reads 10 s at a time and joins the windows into the whole file's profile", () => {
    // 25.5 s and 70 samples: two whole reads, a short last one ending in a short window.
    const samples = 2 * SILENCE_READ_SAMPLES + 88_070;
    const f = file(samples);
    const silence = silenceOfPcm16(f, firstOfEach);
    expect(f.reads).toEqual([SILENCE_READ_SAMPLES, SILENCE_READ_SAMPLES, 88_070]);
    expect(Math.max(...f.reads)).toBeLessThan(samples);
    expect(silence.length).toBe(Math.ceil(samples / PCM16_WINDOW));
    // Window k starts at sample 160 k, across the reads' joins too.
    expect(silence[0]).toBe(0);
    expect(silence[999]).toBe(999 * PCM16_WINDOW);
    expect(silence[1_000]).toBe(SILENCE_READ_SAMPLES);
    expect(silence[silence.length - 1]).toBe((silence.length - 1) * PCM16_WINDOW);
  });

  it("gives an empty profile for an empty file and fails a short read as a storage error", () => {
    expect(silenceOfPcm16(file(0), firstOfEach).length).toBe(0);
    expect(() => silenceOfPcm16(file(1_000, true), firstOfEach)).toThrow(
      expect.objectContaining({ code: "E_STORAGE_IO", detail: "ShortRead" }),
    );
  });
});
