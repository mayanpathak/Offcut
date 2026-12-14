// V6.7 (v6.7implementation D-733, D-755): the decoder's channel mapping, the
// pack's index and the `decoded_samples` check, on decoded buffers made here.

import { describe, expect, it } from "vitest";

import {
  DECODE_FRAME_SAMPLES,
  DECODE_RATE,
  type DecodedBuffer,
  decodeStereo,
  ITU_DOWNMIX,
  libraryMusic,
  packIndex,
  type Stereo,
  toStereo,
} from "./decode";
import { libraryTrack, SOUND_LIBRARY } from "./library";

/** A decoded buffer whose channel `c` holds `value(c, i)` at sample `i`. */
function buffer(channels: number, length: number, value: (c: number, i: number) => number, rate = DECODE_RATE): DecodedBuffer {
  const planes = Array.from({ length: channels }, (_, c) => Float32Array.from({ length }, (_v, i) => value(c, i)));
  return {
    numberOfChannels: channels,
    length,
    sampleRate: rate,
    getChannelData: (c) => {
      const plane = planes[c];
      if (plane === undefined) {
        throw new Error(`no channel ${String(c)}`);
      }
      return plane;
    },
  };
}

const close = (a: Float32Array, b: number[]): void => {
  expect(a.length).toBe(b.length);
  a.forEach((v, i) => {
    expect(v).toBeCloseTo(b[i] ?? Number.NaN, 6);
  });
};

describe("toStereo (D-755)", () => {
  it("maps one channel to the same left and right, as copies", () => {
    const mono = buffer(1, 4, (_c, i) => i / 10);
    const s = toStereo(mono);
    close(s.left, [0, 0.1, 0.2, 0.3]);
    close(s.right, [0, 0.1, 0.2, 0.3]);
    expect(s.left).not.toBe(s.right);
    expect(s.left.buffer).not.toBe(mono.getChannelData(0).buffer);
  });

  it("keeps two channels as they are", () => {
    const s = toStereo(buffer(2, 3, (c, i) => (c === 0 ? i : -i)));
    close(s.left, [0, 1, 2]);
    close(s.right, [0, -1, -2]);
  });

  it("down-mixes 5.1 (L R C LFE SL SR) with the ITU coefficients, the LFE left out", () => {
    // Each channel holds its own number in every sample: L 1, R 2, C 3, LFE 4, SL 5, SR 6.
    const s = toStereo(buffer(6, 2, (c) => c + 1));
    const left = 1 + ITU_DOWNMIX * 3 + ITU_DOWNMIX * 5;
    const right = 2 + ITU_DOWNMIX * 3 + ITU_DOWNMIX * 6;
    close(s.left, [left, left]);
    close(s.right, [right, right]);
  });
});

describe("decodeStereo", () => {
  it("hands the decoder a copy of the bytes, and refuses a decode not at 48 kHz", async () => {
    const bytes = new Uint8Array([1, 2, 3]);
    let given: ArrayBuffer | undefined;
    const s = await decodeStereo(bytes, (b) => {
      given = b;
      return Promise.resolve(buffer(1, 2, () => 0.5));
    });
    close(s.left, [0.5, 0.5]);
    expect(given).not.toBe(bytes.buffer);
    expect(bytes.length).toBe(3);
    await expect(decodeStereo(bytes, () => Promise.resolve(buffer(2, 2, () => 0, 44_100)))).rejects.toThrow("44100 Hz");
  });
});

describe("libraryMusic: the decoded_samples check (D-733)", () => {
  const track = libraryTrack("calm-acoustic");
  if (track === undefined) {
    throw new Error("calm-acoustic is in library version 1");
  }
  const of = (length: number): Stereo => ({ left: new Float32Array(length), right: new Float32Array(length) });
  const expected = track.timing.decoded_samples;

  it("keeps the manifest's timing when the lengths agree", () => {
    const d = libraryMusic(of(expected), track);
    expect(d).toMatchObject({ shiftSamples: 0, byTime: false });
    expect(d.music).toMatchObject({
      kind: "library",
      timing: {
        bpm: track.timing.bpm,
        firstDownbeatS: track.timing.first_downbeat_s,
        naturalEndS: track.timing.natural_end_s,
        bodyLufs: track.levels.body_lufs,
      },
    });
  });

  it("shifts the first downbeat and the natural end by a difference within one frame", () => {
    for (const shift of [DECODE_FRAME_SAMPLES, -480]) {
      const d = libraryMusic(of(expected + shift), track);
      expect(d).toMatchObject({ shiftSamples: shift, byTime: false });
      if (d.music.kind !== "library") {
        throw new Error("a library track");
      }
      expect(d.music.timing.firstDownbeatS).toBeCloseTo(track.timing.first_downbeat_s + shift / DECODE_RATE, 9);
      expect(d.music.timing.naturalEndS).toBeCloseTo(track.timing.natural_end_s + shift / DECODE_RATE, 9);
    }
  });

  it("fits the track by time beyond one frame, with its body loudness", () => {
    const d = libraryMusic(of(expected + DECODE_FRAME_SAMPLES + 1), track);
    expect(d).toMatchObject({ shiftSamples: DECODE_FRAME_SAMPLES + 1, byTime: true });
    expect(d.music).toMatchObject({ kind: "own", bodyLufs: track.levels.body_lufs });
  });
});

describe("packIndex", () => {
  const items = SOUND_LIBRARY.sounds.items;
  const last = items.reduce((end, s) => Math.max(end, s.offset_samples + s.length_samples), 0);
  // A pack whose every sample is its own index, so a view's first value is its offset.
  const pack: Stereo = {
    left: Float32Array.from({ length: last }, (_v, i) => i),
    right: Float32Array.from({ length: last }, (_v, i) => -i),
  };

  it("finds each of the 8 sounds at its offset, with its length, peak and loudness", () => {
    const index = packIndex(pack);
    expect(index.size).toBe(8);
    for (const s of items) {
      const sound = index.get(s.id as Parameters<typeof index.get>[0]);
      expect(sound?.left.length).toBe(s.length_samples);
      expect(sound?.left[0]).toBe(s.offset_samples);
      expect(sound?.right[s.length_samples - 1]).toBe(-(s.offset_samples + s.length_samples - 1));
      expect(sound?.peakOffsetS).toBe(s.peak_offset_s);
      expect(sound?.bodyLufs).toBe(s.body_lufs);
    }
  });

  it("leaves out a sound that does not lie inside the pack", () => {
    const short: Stereo = { left: pack.left.subarray(0, last - 1), right: pack.right.subarray(0, last - 1) };
    expect(packIndex(short).size).toBe(7);
  });
});
