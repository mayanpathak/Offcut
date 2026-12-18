// V6.7 (v6.7implementation D-733, D-755): one decoder for all music. The
// page's `OfflineAudioContext(2, …, 48000).decodeAudioData` decodes a library
// track, the pack of sounds and your own file at 48 kHz. It resamples but
// keeps the file's channel count, so this file maps one channel to the same
// left and right, keeps two, and down-mixes more with the ITU coefficients
// (ITU-R BS.775: centre and surrounds at −3 dB, LFE left out). A library
// track's length is compared with the manifest's `decoded_samples`: within
// one AAC frame its timing shifts by the difference; beyond, it is fitted by
// time, as your own file is (D-739).

import type { CueSound } from "../gen/domain";
import type { MixMusic, MixSound } from "../wasm/load-core";
import type { LibrarySound, LibraryTrackFile, SoundLibrary } from "./library";
import { SOUND_LIBRARY } from "./library";

/** The rate every decode gives, the mixer's (D-755). */
export const DECODE_RATE = 48_000;
/** One AAC frame: a decode that differs from the manifest's by at most this is shifted, not refitted (D-733). */
export const DECODE_FRAME_SAMPLES = 1024;
/** ITU-R BS.775's down-mix weight of the centre and the surrounds into left and right (−3 dB). */
export const ITU_DOWNMIX = Math.SQRT1_2;

/** What a decode gives: the parts of an `AudioBuffer` this file reads. */
export type DecodedBuffer = Pick<AudioBuffer, "numberOfChannels" | "length" | "sampleRate" | "getChannelData">;

/** Two planes of the same length at 48 kHz. */
export type Stereo = { left: Float32Array<ArrayBuffer>; right: Float32Array<ArrayBuffer> };

/** Decodes a file's bytes at 48 kHz. A file that cannot be decoded rejects. */
export type Decoder = (bytes: ArrayBuffer) => Promise<DecodedBuffer>;

/** The page's decoder: an offline context at 48 kHz, which resamples (D-755). */
export const browserDecoder: Decoder = (bytes) => new OfflineAudioContext(2, 1, DECODE_RATE).decodeAudioData(bytes);

/** A plane's copy, as the planes a worker is handed are its own. */
function copyOf(plane: Float32Array): Float32Array<ArrayBuffer> {
  return new Float32Array(plane);
}

/** `into += weight × from`, sample by sample. */
function addInto(into: Float32Array, from: Float32Array, weight: number): void {
  for (let i = 0; i < into.length; i += 1) {
    into[i] = (into[i] ?? 0) + weight * (from[i] ?? 0);
  }
}

/**
 * The left and right weights of each channel past the first two, in the
 * channel order of the Web Audio API: 3 is L R C; 4 is L R SL SR; 5 is
 * L R C SL SR; 6 is L R C LFE SL SR; past six, the extra channels are
 * further surround pairs, and an unpaired last one is a centre.
 */
function weightsOf(channels: number): [number, number][] {
  const centre: [number, number] = [ITU_DOWNMIX, ITU_DOWNMIX];
  const lfe: [number, number] = [0, 0];
  const surroundLeft: [number, number] = [ITU_DOWNMIX, 0];
  const surroundRight: [number, number] = [0, ITU_DOWNMIX];
  const named: [number, number][] =
    channels === 3
      ? [centre]
      : channels === 4
        ? [surroundLeft, surroundRight]
        : channels === 5
          ? [centre, surroundLeft, surroundRight]
          : [centre, lfe, surroundLeft, surroundRight];
  const extra = channels - 2 - named.length;
  for (let i = 0; i < extra; i += 1) {
    named.push(i === extra - 1 && extra % 2 === 1 ? centre : i % 2 === 0 ? surroundLeft : surroundRight);
  }
  return named;
}

/** A decoded buffer as two planes: one channel to both, two kept, more down-mixed (D-755). */
export function toStereo(buffer: DecodedBuffer): Stereo {
  const channels = buffer.numberOfChannels;
  const first = buffer.getChannelData(0);
  if (channels === 1) {
    return { left: copyOf(first), right: copyOf(first) };
  }
  const left = copyOf(first);
  const right = copyOf(buffer.getChannelData(1));
  if (channels === 2) {
    return { left, right };
  }
  weightsOf(channels).forEach(([toLeft, toRight], i) => {
    const plane = buffer.getChannelData(i + 2);
    if (toLeft !== 0) {
      addInto(left, plane, toLeft);
    }
    if (toRight !== 0) {
      addInto(right, plane, toRight);
    }
  });
  return { left, right };
}

/** A file's bytes decoded to two planes at 48 kHz. */
export async function decodeStereo(bytes: Uint8Array<ArrayBuffer>, decoder: Decoder = browserDecoder): Promise<Stereo> {
  // `decodeAudioData` detaches the buffer it is given: it gets a copy, and the caller keeps its bytes.
  const buffer = await decoder(bytes.slice().buffer);
  if (buffer.sampleRate !== DECODE_RATE) {
    throw new Error(`the decoder gave ${String(buffer.sampleRate)} Hz, not ${String(DECODE_RATE)}`);
  }
  return toStereo(buffer);
}

/** A library track as the mixer takes it, with how its decode compared with the manifest's. */
export type DecodedTrack = {
  music: MixMusic;
  /** The decoded length less the manifest's `decoded_samples`. */
  shiftSamples: number;
  /** Beyond one frame: the track is fitted by time, as your own file (D-733, D-739). */
  byTime: boolean;
};

/**
 * A library track's decoded planes with its timing (D-733): the manifest's
 * when the lengths agree; shifted by the difference when it is within one
 * frame (a browser that trims AAC's priming differently); beyond that the
 * track is fitted by time, as your own file is.
 */
export function libraryMusic(stereo: Stereo, track: LibraryTrackFile): DecodedTrack {
  const shiftSamples = stereo.left.length - track.timing.decoded_samples;
  const bodyLufs = track.levels.body_lufs;
  if (Math.abs(shiftSamples) > DECODE_FRAME_SAMPLES) {
    return { music: { kind: "own", ...stereo, bodyLufs }, shiftSamples, byTime: true };
  }
  const shiftS = shiftSamples / DECODE_RATE;
  return {
    music: {
      kind: "library",
      ...stereo,
      timing: {
        bpm: track.timing.bpm,
        firstDownbeatS: track.timing.first_downbeat_s + shiftS,
        naturalEndS: track.timing.natural_end_s + shiftS,
        bodyLufs,
      },
    },
    shiftSamples,
    byTime: false,
  };
}

/** The pack's sounds, as the cue list names them (`CueSound`). */
const CUE_SOUNDS: readonly CueSound[] = ["whoosh-soft", "whoosh-fast", "punch-hit", "pop", "pop-soft", "click", "ding", "swish-tiny"];

function isCueSound(id: string): id is CueSound {
  return (CUE_SOUNDS as readonly string[]).includes(id);
}

/** One sound of the pack: its planes (views into the pack) and what the mixer reads of it. */
export type PackSound = Pick<MixSound, "left" | "right" | "bodyLufs" | "peakOffsetS">;

/**
 * The pack's index: each sound of the manifest at its offset and length in
 * the decoded pack. A sound the cue list does not name, or that does not lie
 * inside the pack, is left out.
 */
export function packIndex(pack: Stereo, library: SoundLibrary = SOUND_LIBRARY): Map<CueSound, PackSound> {
  const index = new Map<CueSound, PackSound>();
  const fits = (s: LibrarySound): boolean =>
    Number.isInteger(s.offset_samples) &&
    Number.isInteger(s.length_samples) &&
    s.offset_samples >= 0 &&
    s.length_samples > 0 &&
    s.offset_samples + s.length_samples <= pack.left.length;
  for (const s of library.sounds.items) {
    if (!isCueSound(s.id) || !fits(s)) {
      continue;
    }
    const end = s.offset_samples + s.length_samples;
    index.set(s.id, {
      left: pack.left.subarray(s.offset_samples, end),
      right: pack.right.subarray(s.offset_samples, end),
      bodyLufs: s.body_lufs,
      peakOffsetS: s.peak_offset_s,
    });
  }
  return index;
}
